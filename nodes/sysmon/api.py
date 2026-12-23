"""XiaoHei 显存 / 内存监控 —— 只读硬件快照。

GET /xh/sysmon/stats

取数方式直接借鉴两个成熟实现，不自己发明：
  · ComfyUI 官方 /system_stats（server.py）：显存总量 / 可用 =
      comfy.model_management.get_total_memory / get_free_memory
    used = total - free（与官方面板同口径；torch_vram_free 就是 Torch 里还没用掉的缓存块）。
  · Crystools（crystian/ComfyUI-Crystools，MIT）：psutil.cpu_percent(interval=None) +
    psutil.virtual_memory() 取 CPU% 与系统内存。
  · Pixaroma Monitor（ComfyUI-Pixaroma，MIT）：N 卡额外指标（GPU 占用 % / 温度 / 功耗）走
    nvidia-smi 后台缓存刷新（请求线程绝不等子进程）、CUDA_VISIBLE_DEVICES 物理索引映射、
    "[N/A]" 这类非数字回 None、连续失败就本轮进程不再轮询。

读不到的字段一律回 None（前端自动隐藏那格），绝不填 0 或假数据。
"""

import os
import shutil
import subprocess
import threading
import time

from aiohttp import web

ROUTE_PREFIX = "/xh/sysmon"

# ── nvidia-smi ────────────────────────────────────────────────────────────
# 列顺序与解析位置一一对应，别单独改其中一边。
_SMI_FIELDS = (
    "index",
    "name",
    "utilization.gpu",
    "memory.used",
    "memory.total",
    "temperature.gpu",
    "power.draw",
    "power.max_limit",  # 笔记本上 power.limit 常回 [N/A]，max_limit 才有值（如 140W）
)
_SMI_ARGS = ("--query-gpu=" + ",".join(_SMI_FIELDS), "--format=csv,noheader,nounits")
_MIB = 1024 * 1024

# 缓存：nvidia-smi 一次调用约 30~120ms，绝不放进请求路径里等。
_SMI_TTL = 1.5         # 秒，超过这个年龄才考虑触发后台刷新
_SMI_MAX_FAILS = 3     # 连续失败几次就本次进程不再试（无 N 卡 / A 卡 / 驱动坏了）
_SMI_LOCK = threading.Lock()
_SMI = {"rows": [], "at": 0.0, "busy": False, "fails": 0, "off": False, "path": None}
_registered = False


def _num(text):
    """nvidia-smi 的数字字段；'[N/A]' '[Not Supported]' 之类一律 None。"""
    s = (text or "").strip()
    if not s or s.startswith("["):
        return None
    try:
        return float(s)
    except (TypeError, ValueError):
        return None


def _parse_smi(text):
    """把 nvidia-smi 的 CSV 行解析成 [{index,name,util,memUsed,memTotal,temp,power}]。"""
    out = []
    for raw in (text or "").splitlines():
        line = raw.strip()
        if not line:
            continue
        parts = [p.strip() for p in line.split(",")]
        if len(parts) < len(_SMI_FIELDS):
            continue
        try:
            idx = int(float(parts[0]))
        except (TypeError, ValueError):
            continue
        mem_used = _num(parts[3])
        mem_total = _num(parts[4])
        out.append({
            "index": idx,
            "name": parts[1] or "GPU",
            "util": _num(parts[2]),
            "memUsed": None if mem_used is None else int(mem_used * _MIB),
            "memTotal": None if mem_total is None else int(mem_total * _MIB),
            "temp": _num(parts[5]),
            "power": _num(parts[6]),
            "powerLimit": _num(parts[7]),
        })
    return out


def _parse_visible(env_value):
    """CUDA_VISIBLE_DEVICES → 逻辑索引→物理索引列表；没设 = None，未知映射 = []。"""
    if env_value is None:
        return None
    s = str(env_value).strip()
    if not s:
        return None
    out = []
    for tok in s.split(","):
        tok = tok.strip()
        try:
            i = int(tok)
        except (TypeError, ValueError):
            return []
        if i < 0:
            return []
        out.append(i)
    return out


def _smi_exe():
    p = _SMI.get("path")
    if p is None:
        p = shutil.which("nvidia-smi") or ""
        _SMI["path"] = p
    return p or None


def _smi_refresh():
    """后台线程：跑一次 nvidia-smi 并写缓存。任何异常都不能让 busy 卡死。"""
    rows = None
    try:
        exe = _smi_exe()
        if exe:
            kwargs = {}
            flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)  # Windows 不闪黑框
            if flags:
                kwargs["creationflags"] = flags
            proc = subprocess.run(
                [exe, *_SMI_ARGS], capture_output=True, text=True, timeout=4.0, **kwargs
            )
            if proc.returncode == 0:
                rows = _parse_smi(proc.stdout)
    except Exception:
        rows = None
    with _SMI_LOCK:
        _SMI["busy"] = False
        if rows:
            _SMI["rows"] = rows
            _SMI["at"] = time.monotonic()
            _SMI["fails"] = 0
        else:
            _SMI["fails"] += 1
            if _SMI["fails"] >= _SMI_MAX_FAILS:
                _SMI["off"] = True
                _SMI["rows"] = []


def _smi_rows():
    """当前缓存的 nvidia-smi 行；过期就在后台起一次刷新（不等它）。"""
    with _SMI_LOCK:
        if _SMI["off"]:
            return []
        stale = (time.monotonic() - _SMI["at"]) >= _SMI_TTL
        start = stale and not _SMI["busy"]
        if start:
            _SMI["busy"] = True
        rows = list(_SMI["rows"])
    if start:
        try:
            threading.Thread(target=_smi_refresh, name="xh-sysmon-smi", daemon=True).start()
        except Exception:
            with _SMI_LOCK:
                _SMI["busy"] = False
    return rows


# ── 设备 / 显存（官方 model_management 口径）─────────────────────────────
def _pct(used, total):
    try:
        u, t = float(used), float(total)
    except (TypeError, ValueError):
        return None
    if not t > 0:
        return None
    u = max(0.0, min(u, t))
    return (u / t) * 100.0


def _torch_devices():
    """每个 torch 设备的显存，同 /system_stats；主设备排第一。"""
    out = []
    try:
        import comfy.model_management as mm
    except Exception:
        return out
    try:
        try:
            devs = list(mm.get_all_torch_devices())
        except Exception:
            devs = [mm.get_torch_device()]
        primary = mm.get_torch_device()
        if primary in devs:
            devs = [primary] + [d for d in devs if d != primary]
        else:
            devs = [primary] + devs
    except Exception:
        return out
    for d in devs:
        try:
            total, torch_total = mm.get_total_memory(d, torch_total_too=True)
            free, torch_free = mm.get_free_memory(d, torch_free_too=True)
            out.append({
                "name": mm.get_torch_device_name(d),
                "type": getattr(d, "type", "cuda"),
                "index": getattr(d, "index", None),
                "total": int(total),
                "used": int(total) - int(free),
                "avail": int(free),
                # Torch 占住但还没用的缓存块（torch_free = reserved - active）
                "torchCache": int(torch_free),
                "torchTotal": int(torch_total),
            })
        except Exception:
            continue
    return out


def _attach_extras(devices, smi_rows, visible=None):
    """把 nvidia-smi 的占用 / 温度 / 功耗按物理索引贴到设备上；对不上就不贴。"""
    by_index = {}
    for row in smi_rows or []:
        if row.get("index") is not None:
            by_index.setdefault(int(row["index"]), row)
    devices = devices or []
    out = []
    for dev in devices:
        d = dict(dev)
        idx = d.get("index")
        phys = None
        if isinstance(idx, int):
            if visible is None:
                phys = idx
            elif visible and 0 <= idx < len(visible):
                phys = visible[idx]
        row = by_index.get(phys) if isinstance(phys, int) else None
        if (
            row is None
            and isinstance(idx, int)
            and visible == []
            and len(devices) == 1
            and len(by_index) == 1
        ):
            row = next(iter(by_index.values()))
        if row:
            d["util"] = row.get("util")
            d["temp"] = row.get("temp")
            d["power"] = row.get("power")
            d["powerLimit"] = row.get("powerLimit")
            if row.get("memUsed") is not None and row.get("memTotal"):
                d["cardUsed"] = row["memUsed"]
                d["cardTotal"] = row["memTotal"]
        out.append(d)
    return out


def _reserve_gb():
    """启动参数 --reserve-vram（GB）；没设回 None。"""
    try:
        import comfy.cli_args as cli
        v = getattr(cli.args, "reserve_vram", None)
        return None if v is None else float(v)
    except Exception:
        return None


_last_disk_io = None  # (ts, read_bytes, write_bytes) 上次磁盘 IO 累计值


def _disks():
    """磁盘（2026-12-23）：固定盘卷容量 + 整机读写速率。
    Windows 上 psutil.disk_io_counters() 是物理盘汇总，拿不到单卷速率，所以读写只给总速率。"""
    global _last_disk_io
    out = {}
    try:
        import psutil
        vols = []
        for p in psutil.disk_partitions(all=False):
            fst = (p.fstype or "").lower()
            opts = (p.opts or "").lower()
            if not fst or "cdrom" in opts:
                continue
            try:
                u = psutil.disk_usage(p.mountpoint)
            except Exception:
                continue
            if int(u.total) <= 0:
                continue
            dev = p.mountpoint or ""
            if dev.endswith("\\") and len(dev) >= 2:
                dev = dev[:2]
            vols.append({
                "dev": dev,
                "total": int(u.total),
                "used": int(u.used),
                "free": int(u.free),
                "pct": _pct(u.used, u.total),
            })
        if vols:
            vols.sort(key=lambda v: v["dev"].lower())
            out["volumes"] = vols
        now = time.time()
        io0 = _last_disk_io
        io = psutil.disk_io_counters()
        if io is not None:
            _last_disk_io = (now, int(io.read_bytes), int(io.write_bytes))
            if io0 and now > io0[0] and (now - io0[0]) <= 30:
                dt = now - io0[0]
                rb = int(io.read_bytes) - io0[1]
                wb = int(io.write_bytes) - io0[2]
                if rb >= 0 and wb >= 0:
                    out["readBps"] = int(rb / dt)
                    out["writeBps"] = int(wb / dt)
    except Exception:
        pass
    return out


def collect():
    """同步收集一份快照（纯只读）。"""
    out = {"ok": True, "ts": int(time.time() * 1000)}
    try:
        import psutil

        # pcpu 第一次调用没有参照点（回 0.0）；register 时已经预热一次，
        # 以后每次调用报的都是「距上次调用」这段区间，正好等于轮询间隔。
        cpu_entry = {"pct": float(psutil.cpu_percent(interval=None))}
        try:
            # 每个逻辑核心的占用（与总占用共用同一次采样窗口）
            perc = psutil.cpu_percent(interval=None, percpu=True)
            if isinstance(perc, (list, tuple)) and perc:
                cpu_entry["cores"] = [round(float(x), 1) for x in perc]
        except Exception:
            pass
        out["cpu"] = cpu_entry
        vm = psutil.virtual_memory()
        ram_used = int(vm.total - vm.available)
        out["ram"] = {
            "total": int(vm.total),
            "used": ram_used,
            "avail": int(vm.available),
            "pct": _pct(ram_used, vm.total),
        }
        # 虚拟内存 = Windows 页面文件（psutil.swap_memory）；没开页面文件 total=0 → 不返回该项
        try:
            sw = psutil.swap_memory()
            if int(sw.total) > 0:
                sw_used = int(sw.used)
                out["swap"] = {
                    "total": int(sw.total),
                    "used": sw_used,
                    "free": int(sw.free),
                    "pct": _pct(sw_used, sw.total),
                }
        except Exception:
            pass
        try:
            rss = int(psutil.Process().memory_info().rss)
            out["proc"] = {"used": rss, "pct": _pct(rss, vm.total)}
        except Exception:
            pass
    except Exception:
        pass

    rows = _smi_rows()
    devices = _torch_devices()
    if devices:
        out["devices"] = _attach_extras(
            devices, rows, _parse_visible(os.environ.get("CUDA_VISIBLE_DEVICES"))
        )
    elif rows:
        # CPU 回退模式 / torch 没枚举到设备，但驱动看得到卡：直接用 smi 行
        out["devices"] = [{
            "name": r.get("name") or "GPU",
            "type": "cuda",
            "index": r.get("index"),
            "total": r.get("memTotal") or 0,
            "used": r.get("memUsed") or 0,
            "avail": max(0, (r.get("memTotal") or 0) - (r.get("memUsed") or 0)),
            "util": r.get("util"),
            "temp": r.get("temp"),
            "power": r.get("power"),
            "powerLimit": r.get("powerLimit"),
            "cardUsed": r.get("memUsed"),
            "cardTotal": r.get("memTotal"),
            "torchCache": None,
        } for r in rows]

    for d in out.get("devices", []):
        d["pct"] = _pct(d.get("used"), d.get("total"))
    disks = _disks()
    if disks:
        out["disks"] = disks
    out["reserveGb"] = _reserve_gb()
    return out


def register():
    global _registered
    if _registered:
        return
    try:
        from server import PromptServer
    except Exception as e:
        print(f"[XiaoHei-SysMon] 找不到 server 模块：{e}")
        return
    inst = getattr(PromptServer, "instance", None)
    if inst is None:
        print("[XiaoHei-SysMon] PromptServer 还没就绪，路由未注册")
        return
    _registered = True
    routes = inst.routes

    # 预热 CPU 采样（第一次调用无参照点）
    try:
        import psutil
        psutil.cpu_percent(interval=None)
        psutil.cpu_percent(interval=None, percpu=True)
    except Exception:
        pass

    @routes.get(f"{ROUTE_PREFIX}/stats")
    async def api_sysmon_stats(request):
        try:
            return web.json_response(collect(), headers={"Cache-Control": "no-store"})
        except Exception as e:  # noqa: BLE001
            return web.json_response({"ok": False, "error": str(e)}, status=500)

    print("[XiaoHei]  /xh/sysmon/stats 显存监控路由已注册")
