// XiaoHei · VRAM / RAM monitor (pure frontend extension, not a node).
// Data: GET /xh/sysmon/stats (read-only backend snapshot: psutil + official model_management + cached nvidia-smi).
// Fallback when the backend route is not registered: official /system_stats (VRAM + RAM only; CPU/GPU/TEMP cells auto-hide).
import { CSS } from "./style.mjs";
import { SYSMON_EN } from "./i18n.mjs";
import { panelLang, onPanelLang } from "../shared/panel_lang.mjs";

const { app } = window.comfyAPI.app;
const NS = "XH.SysMon";
const GROUP = "显存监控";
const POS_TOP = "顶栏 HUD 叠加条";
const POS_TOP_LEGACY = ["顶栏液位横条", "顶栏胶囊"];
const POS_FLOAT = "画布左下角浮层";
const POS_FLOAT_TL = "画布左上角浮层";
const POS_OFF = "关闭";
const METRIC_KEYS = ["cpu", "ram", "gpu", "vram", "temp"];
const ALL_METRICS = METRIC_KEYS.join(",");
const TOP_KEYS = ["vram", "ram", "cpu", "temp", "vmem"];
const ALL_TOP = TOP_KEYS.join(",");
const TOP_CHIP_ZH = { vram: "显存", ram: "内存", cpu: "CPU", temp: "温度", vmem: "虚拟内存" };
const TOP_CHIP_EN = { vram: "GPU", ram: "RAM", cpu: "CPU", temp: "TEMP", vmem: "VMEM" };
function topChip(k) { return (panelLang() === "en" ? TOP_CHIP_EN : TOP_CHIP_ZH)[k] || k; }
const REFRESH_MS = 2500;
const WINDOW_MS = 60000;
const GAP_MS = Math.max(6000, REFRESH_MS * 2.5); // 超过这么久没采样就把曲线断开，不补斜线
const VRAM_HOT = 0.85;
const TEMP_HOT = 83;
// 身份色 + 三色报警（2026-12-23，参考 LiteMonitor 三档报警与任务管理器/活动监视器的指标配色：
// 常态各格条用各自身份色区分；越接近阈值后统一让位给状态色报警，名称始终中性浅字不抢色）。
// 常态安全档 = 各自身份色；达告警阈值 70% 起统一转琥珀（预警）；达阈值统一转橙红（吃紧）+ 红框呼吸。
// 阈值与量程 [hot, max]：显存 85%/100，内存 90%/100，CPU 90%/100，温度 83°C/100°C，虚拟内存 90%/100。
const HOT_AT = { vram: [85, 100], ram: [90, 100], cpu: [90, 100], temp: [83, 100], vmem: [90, 100] };
const WARN_RATIO = 0.7;                // 达告警阈值 70% 转琥珀（显存约 60%、内存/CPU 约 63%、温度约 58°C、虚拟内存约 63%）
const ID_OF = {
  vram: [76, 214, 154],   // 显存：青绿 #4CD69A
  ram: [69, 207, 230],    // 内存：天青 #45CFE6
  cpu: [124, 155, 255],   // CPU：蓝紫 #7C9BFF
  temp: [255, 134, 184],  // 温度：粉 #FF86B8
  vmem: [192, 140, 255],  // 虚拟内存：淡紫 #C08CFF
};
const BAR_WARN = [255, 204, 77];       // 预警：统一琥珀 #FFCC4D
const BAR_HOT = [255, 90, 60];         // 吃紧：统一橙红 #FF5A3C
const rgbOf = (c) => "rgb(" + c.join(",") + ")";
function heatOfKind(k, v) {
  const hr = HOT_AT[k];
  if (!hr || v == null || !isFinite(Number(v))) return null;
  const x = Number(v), hot = hr[0], max = hr[1];
  const warn = hot * WARN_RATIO;
  let c, danger = 0, stage = 0, p = 0;
  if (x < warn) {
    stage = 0; c = ID_OF[k] || [76, 214, 154];
  } else if (x < hot) {
    stage = 1; c = BAR_WARN;
    p = (x - warn) / Math.max(1e-6, hot - warn);
  } else {
    danger = Math.min(1, (x - hot) / Math.max(1, max - hot));
    c = BAR_HOT;
    stage = danger >= 0.5 ? 3 : 2;
  }
  let beat = "", spin = "";
  if (stage === 1) {
    beat = (2.1 - 0.5 * p).toFixed(2) + "s";
  } else if (stage === 2) {
    const q = Math.min(1, danger / 0.5);
    beat = (1.4 - 0.35 * q).toFixed(2) + "s";
    spin = (2.0 - 0.6 * q).toFixed(2) + "s";
  } else if (stage === 3) {
    const q = Math.min(1, (danger - 0.5) / 0.5);
    beat = (1.05 - 0.45 * q).toFixed(2) + "s";
    spin = (1.4 - 0.75 * q).toFixed(2) + "s";
  }
  return { rgb: rgbOf(c), danger: danger, hot: x >= hot, warn: x >= warn, stage: stage, beat: beat, spin: spin };
}

const SORT_ORDER = 80;
const GB = 1024 * 1024 * 1024;

function L(zh) { return panelLang() === "en" ? (SYSMON_EN[zh] || zh) : zh; }
function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function ico(name, size) {
  try {
    if (typeof window.XH_iconHTML === "function") return window.XH_iconHTML(name, { size: size || 12, color: "current" });
  } catch (e) { /* icon library not ready */ }
  return "";
}
function fmtGB(bytes) {
  const n = Number(bytes);
  if (bytes == null || !isFinite(n)) return "--";
  return (n / GB).toFixed(1);
}
function fmtTotalGB(bytes) {
  const n = Number(bytes);
  if (!isFinite(n) || n <= 0) return "--";
  const g = n / GB;
  return Math.abs(g - Math.round(g)) < 0.4 ? String(Math.round(g)) : g.toFixed(1);
}
function clampPct(v) {
  const n = Number(v);
  return isFinite(n) ? Math.max(0, Math.min(100, n)) : 0;
}
function fmtPct(v) {
  const n = Number(v);
  return isFinite(n) ? String(Math.round(n)) : "--";
}
function speedParts(bps) {
  const n = Number(bps);
  if (bps == null || !isFinite(n) || n < 0) return { n: "--", u: "MB/s" };
  if (n < 1024 * 1024) return { n: String(Math.round(n / 1024)), u: "KB/s" };
  const mb = n / (1024 * 1024);
  if (mb < 1024) return { n: mb >= 100 ? String(Math.round(mb)) : mb.toFixed(1), u: "MB/s" };
  return { n: (mb / 1024).toFixed(2), u: "GB/s" };
}
function fmtSpeed(bps) {
  const p = speedParts(bps);
  return p.n + " " + p.u;
}
function niceCeil(v) {
  const x = Number(v);
  if (!(x > 0) || !isFinite(x)) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(x)));
  const n = x / p;
  const s = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return s * p;
}
function cleanGpuName(raw) {
  const s = String(raw || "")
    .replace(/^\s*cuda:\d+\s*/i, "")
    .replace(/\s*:\s*[A-Za-z_]+\s*$/, "")
    .trim();
  return s || "GPU";
}

const CFG = { enabled: true, position: POS_TOP, metrics: ALL_METRICS, topItems: "vram", topPct: false, effects: true };

function rawGet(id) {
  try {
    const em = app.extensionManager && app.extensionManager.setting;
    if (em && typeof em.get === "function") {
      const v = em.get(id);
      if (v !== undefined && v !== null) return v;
    }
  } catch (e) { /* ignore */ }
  try {
    const st = app.ui && app.ui.settings;
    if (st && typeof st.getSettingValue === "function") {
      const v = st.getSettingValue(id);
      if (v !== undefined && v !== null) return v;
    }
  } catch (e) { /* ignore */ }
  return undefined;
}
function rawSet(id, val) {
  try {
    const em = app.extensionManager && app.extensionManager.setting;
    if (em && typeof em.set === "function") { em.set(id, val); return; }
  } catch (e) { /* ignore */ }
  try {
    const st = app.ui && app.ui.settings;
    if (st && typeof st.setSettingValue === "function") st.setSettingValue(id, val);
  } catch (e) { /* ignore */ }
}
function normPos(v) {
  if (POS_TOP_LEGACY.indexOf(v) >= 0) return POS_TOP; // 旧存档（液位横条 / 胶囊）平滑升级为 HUD 叠加条
  return (v === POS_FLOAT || v === POS_FLOAT_TL || v === POS_TOP || v === POS_OFF) ? v : POS_TOP;
}
function normMetrics(v) {
  let arr = [];
  if (Array.isArray(v)) arr = v;
  else if (typeof v === "string") arr = v.split(",");
  else if (v != null) arr = [String(v)];
  const set = {};
  for (let s of arr) {
    s = String(s || "").trim().toLowerCase();
    if (s === "cpu") set.cpu = 1;
    else if (s === "ram" || s === "memory") set.ram = 1;
    else if (s === "gpu") set.gpu = 1;
    else if (s === "vram") set.vram = 1;
    else if (s === "temp" || s === "temperature") set.temp = 1;
  }
  return METRIC_KEYS.filter((k) => set[k]).join(",");
}
function normTopItems(v) {
  let arr = [];
  if (Array.isArray(v)) arr = v;
  else if (typeof v === "string") arr = v.split(",");
  else if (v != null) arr = [String(v)];
  const set = {};
  for (let x of arr) {
    x = String(x || "").trim().toLowerCase();
    if (x === "vram" || x === "gpu" || x === "显存") set.vram = 1;
    else if (x === "ram" || x === "mem" || x === "memory" || x === "内存") set.ram = 1;
    else if (x === "cpu" || x === "处理器") set.cpu = 1;
    else if (x === "temp" || x === "temperature" || x === "温度") set.temp = 1;
    else if (x === "vmem" || x === "swap" || x === "虚拟内存") set.vmem = 1;
  }
  const out = TOP_KEYS.filter((k) => set[k]);
  return out.length ? out.join(",") : "vram";
}
function loadCFG() {
  const g = (id, d) => {
    const v = rawGet(id);
    return (v === undefined || v === null || v === "") ? d : v;
  };
  CFG.enabled = g(`${NS}.enabled`, true) !== false;
  CFG.position = normPos(g(`${NS}.position`, POS_TOP));
  CFG.metrics = normMetrics(g(`${NS}.metrics`, ALL_METRICS));
  const topRaw = rawGet(`${NS}.topItems`);
  if (topRaw === undefined || topRaw === null) {
    // 迁移旧开关「顺带显示内存」：开着 = 显存 + 内存；没开过 = 只显存
    CFG.topItems = normTopItems(rawGet(`${NS}.showMem`) === true ? "vram,ram" : "vram");
  } else {
    CFG.topItems = normTopItems(topRaw);
  }
  CFG.topPct = g(`${NS}.topPct`, false) === true;
  CFG.effects = g(`${NS}.effects`, true) !== false;
}
// ── Settings (single source of truth: DEFS; also exposed to XiaoHei's own panel) ──
const DEFS = [
  {
    id: `${NS}.enabled`, name: "显存 / 内存常显", type: "boolean", defaultValue: true,
    group: GROUP, icon: "活动",
    description: "只读监控：顶栏 HUD 叠加条 / 画布浮层常显硬件占用，样式参考游戏性能 HUD（半透明黑底、每格中性名称 + 一个数字 + 按身份色/报警档色的整块填充条按占用比例从左往右延伸，每格还有独立压力光环）。显示哪些格在「顶栏显示项」里多选：显存、内存、CPU、温度、虚拟内存，可同时显示 1~5 格，每格独立描边分段、整格独立填充。悬停 0.3 秒或点一下弹出加大的详情卡（参考任务管理器「性能」页：五联读数、显存大号主图带网格和警戒线、内存 / CPU / GPU / 温度四张近 60 秒迷你走势卡、显存 / 内存 / GPU 详情读数三栏）。中文界面名称显示为显存/内存/CPU/温度/虚拟内存，英文界面为 GPU/RAM/CPU/TEMP/VMEM。纯悬浮 UI，不写进工作流、不占节点位置；窗口切到后台自动暂停轮询。",
    descriptionEn: "Read-only monitor: shows hardware usage as a top-bar game-HUD style overlay or a canvas overlay (translucent dark plate, neutral metric names, one number per cell, and a full-cell fill bar growing left to right by usage in each cell's identity color or alert color, plus a per-cell pressure halo). Pick which cells appear under \u201cTop Bar Items\u201d: VRAM, RAM, CPU, temperature, virtual memory; 1 to 5 cells side by side, separated by black gaps, each with its own fill. Hover 0.3 s or click for the enlarged detail card (Task Manager Performance style: five readings, a large VRAM chart with grid and warning line, four 60 s mini trend tiles for RAM / CPU / GPU / Temp, and three detail columns for VRAM / RAM / GPU). Overlay UI only: not saved in workflows; polling pauses in background tabs.",
    onChange: (v) => { CFG.enabled = v !== false; applyVisibility(); },
  },
  {
    id: `${NS}.position`, name: "显示位置", type: "combo",
    options: [POS_TOP, POS_FLOAT, POS_FLOAT_TL, POS_OFF], defaultValue: POS_TOP,
    group: GROUP, icon: "显示器",
    description: "四选一，同一份数据源即时切换，不用重启也不用刷新：顶栏 HUD 叠加条（默认，宽度随所选格子自适应）/ 画布左下角浮层 / 画布左上角浮层（纵向罗列，始终清晰常亮；左上角贴在画布顶部工具条下方）/ 关闭（都不显示）。",
    descriptionEn: "Four choices, switched instantly on the same data source: Top Bar HUD Overlay (default, width adapts to the selected cells) / Canvas Bottom-Left Overlay (vertical stack, always visible) / Canvas Top-Left Overlay (vertical stack, always visible; sits just below the canvas top toolbar) / Off (hidden everywhere).",
    onChange: (v) => { CFG.position = normPos(v); applyVisibility(); },
  },
  {
    id: `${NS}.metrics`, name: "详情卡 · 五联读数", type: "chips",
    options: METRIC_KEYS, optionLabels: { cpu: "CPU", ram: "内存", gpu: "GPU", vram: "显存", temp: "温度" },
    defaultValue: ALL_METRICS,
    group: GROUP, icon: "滑块",
    description: "详情卡五联读数里要显示哪几格；全选 = 五格。GPU 占用与温度需要后端读到 N 卡数据（nvidia-smi），读不到时那两格自动隐藏，不填 0 或假数据。刷新频率与主监控共用（每 2.5 秒）。",
    descriptionEn: "Which cells to show in the detail card's five readings; all selected = five cells. GPU usage and temperature need NVIDIA data from the backend; when unavailable those two cells hide instead of showing 0 or fake data. Shares the 2.5 s poll.",
    onChange: (v) => { CFG.metrics = normMetrics(v); repaint(); },
  },
  {
    id: `${NS}.topItems`, name: "顶栏显示项", type: "chips",
    options: TOP_KEYS, optionLabels: { vram: "显存", ram: "内存", cpu: "CPU", temp: "温度", vmem: "虚拟内存" },
    defaultValue: "vram",
    group: GROUP, icon: "滑块",
    description: "顶栏 HUD 叠加条 / 画布浮层里显示哪些格，可多选；顺序固定为显存 → 内存 → CPU → 温度 → 虚拟内存，至少保留一格。名称统一中性浅灰白（不抢色），颜色交给填充条：常态各格用各自身份色区分（显存青绿、内存天青、CPU 蓝紫、温度粉、虚拟内存淡紫）；接近阈值（达 70%）统一转琥珀预警，达到阈值统一转橙红（显存 ≥85%、内存 ≥90%、CPU ≥90%、温度 ≥83°C、虚拟内存 ≥90%，每格还独立围一圈压力光环：轻松时只留淡身份色边框安静不动，有压力（预警档）整圈呼吸，吃紧时光弧绕圈，越满转得越快越亮）。CPU / 温度需后端读到数据，虚拟内存取 Windows 页面文件（需重启 ComfyUI 让后端返回），读不到的格自动隐藏。旧的「顺带显示内存」开关会自动迁移。",
    descriptionEn: "Which cells appear in the top-bar HUD overlay or canvas overlay; multi-select, fixed order VRAM -> RAM -> CPU -> Temp -> Virtual Memory, at least one cell. Names are neutral light gray-white so color belongs to the fill bars: each cell keeps its identity color at rest (VRAM teal-green, RAM sky-cyan, CPU blue-violet, Temp pink, VMEM lavender); at 70% of its threshold the bar turns shared amber, and at the threshold it turns shared orange-red (VRAM >= 85%, RAM >= 90%, CPU >= 90%, Temp >= 83 C or VMEM >= 90%), each cell also has its own pressure halo: quiet faint identity border when relaxed, a full-ring breath when warning, a rotating arc once hot that spins and glows harder the fuller it gets. CPU / Temp need backend data; VMEM reads the Windows page file (restart ComfyUI so the backend returns it); unavailable cells hide automatically. The old \u201cAlso Show RAM\u201d switch migrates automatically.",
    onChange: (v) => { CFG.topItems = normTopItems(v); repaint(); },
  },
  {
    id: `${NS}.topPct`, name: "顶栏数字显示百分比", type: "boolean", defaultValue: false,
    group: GROUP, icon: "percent",
    description: "顶栏 HUD 每格的数字格式：关掉 = 显示已用/总量（如 1.1/8G），打开 = 显示百分比（如 13%）。只影响显存 / 内存 / 虚拟内存三格；CPU 本来只有百分比、温度只有摄氏度，这两格始终按各自单位显示。整格填充条始终按占用比例从左往右延伸，与数字格式无关；详情卡里两种数值照常都有。",
    descriptionEn: "Number format of each top-bar HUD cell: Off = used/total (e.g. 1.1/8G), On = percentage (e.g. 13%). Only affects the VRAM / RAM / VMEM cells; CPU only has a percentage and Temp only has degrees Celsius, so those two always keep their own unit. The full-cell fill bar always follows usage regardless of format; the detail card always shows both.",
    onChange: (v) => { CFG.topPct = v === true; repaint(); },
  },
  {
    id: `${NS}.effects`, name: "跑图时高亮 · 吃紧提示", type: "boolean", defaultValue: true,
    group: GROUP, icon: "闪电",
    description: "跑图时显存那格的填充块轻微呼吸、整条底部间歇扫光一次；填充条常态按各自身份色（显存青绿、内存天青、CPU 蓝紫、温度粉、虚拟内存淡紫），达阈值 70% 统一转琥珀预警、达阈值统一转橙红（显存 ≥ 85%、内存 ≥ 90%、CPU ≥ 90%、温度 ≥ 83°C 或虚拟内存 ≥ 90% 时每格光环绕圈且越满转得越快越亮），回落后退回各自身份色和安静边框。关掉后任何状态都不动、不变档色，只保留各自身份色。",
    descriptionEn: "While running, the VRAM cell's fill breathes slightly and a light sweep runs along the bottom. Fill bars keep their identity colors at rest (VRAM teal-green, RAM sky-cyan, CPU blue-violet, Temp pink, VMEM lavender); at 70% of a threshold they turn shared amber, at the threshold shared orange-red (VRAM >= 85%, RAM >= 90%, CPU >= 90%, Temp >= 83 C or VMEM >= 90%), each cell's halo breathes at warning and rotates once hot, spinning and glowing faster the fuller it gets, then falls back to its identity color and quiet border. When off, no motion and no alert color changes, only identity colors remain.",
    onChange: (v) => { CFG.effects = v !== false; repaint(); },
  },
];

function officialDef(def) {
  const base = { ...def, category: ["XiaoHei", GROUP, def.name], sortOrder: SORT_ORDER, tooltip: def.description };
  if (def.type === "chips") {
    base.type = "text";
    base.defaultValue = def.defaultValue || (Array.isArray(def.options) ? def.options.join(",") : "");
    base.tooltip = def.description + " 多选值用英文逗号分隔：" + (Array.isArray(def.options) ? def.options.join(",") : "");
  }
  return base;
}
function alreadyRegistered(id) {
  try {
    const store = app.extensionManager && app.extensionManager.setting && app.extensionManager.setting.settings;
    if (store && Object.prototype.hasOwnProperty.call(store, id)) return true;
  } catch (e) { /* ignore */ }
  return false;
}
function exposeDefs() {
  try {
    const list = window.XH_SETTING_DEFS || (window.XH_SETTING_DEFS = []);
    if (!list.some((d) => String((d && d.id) || "").startsWith(NS + "."))) {
      for (const d of DEFS) list.push(d);
    }
  } catch (e) { /* ignore */ }
}
function registerOfficial() {
  const Sset = app.ui && app.ui.settings;
  if (!Sset || typeof Sset.addSetting !== "function") return;
  for (const def of DEFS) {
    if (alreadyRegistered(def.id)) continue;
    try { Sset.addSetting(officialDef(def)); }
    catch (e) { console.warn("[XiaoHei-SysMon] 设置注册失败:", def.id, e); }
  }
}
// ── Runtime state ──
const S = {
  running: false, mode: "live", snap: null,
  peaks: { vram: 0, ram: 0, cpu: 0, util: 0, temp: 0, vmem: 0 }, hist: [],
  lastOk: 0, ageTimer: null,
  fetching: false, pollTimer: null, popOpen: false, popPinned: false,
  hoverTimer: null, closeTimer: null, anchor: null, boundApi: null,
};
const EL = { cells: {} };

function makeSnap(raw, legacy) {
  const devices = Array.isArray(raw && raw.devices) ? raw.devices : [];
  let dev = null;
  for (const d of devices) {
    if (d && String(d.type || "").toLowerCase() === "cuda" && Number(d.vram_total != null ? d.vram_total : d.total) > 0) { dev = d; break; }
  }
  if (!dev) {
    for (const d of devices) {
      if (d && Number(d.vram_total != null ? d.vram_total : d.total) > 0) { dev = d; break; }
    }
  }
  if (!dev && devices.length) dev = devices[0];

  let vram = null;
  if (dev) {
    const total = Number(dev.total != null ? dev.total : dev.vram_total) || 0;
    const avail = Number(dev.avail != null ? dev.avail : dev.vram_free) || 0;
    const usedRaw = dev.used != null ? Number(dev.used) : (dev.vram_used != null ? Number(dev.vram_used) : NaN);
    const used = Math.max(0, isFinite(usedRaw) ? usedRaw : (total - avail));
    if (total > 0) {
      vram = {
        total, avail: Math.max(0, avail), used,
        pct: clampPct((used / total) * 100),
        torchCache: dev.torchCache != null && isFinite(Number(dev.torchCache)) ? Number(dev.torchCache) : null,
        reserveGb: raw && raw.reserveGb != null && isFinite(Number(raw.reserveGb)) ? Number(raw.reserveGb) : null,
      };
    }
  }

  let ram = null;
  if (raw && raw.ram && Number(raw.ram.total) > 0) {
    const total = Number(raw.ram.total);
    const avail = Number(raw.ram.avail != null ? raw.ram.avail : raw.ram.total - raw.ram.used) || 0;
    const used = raw.ram.used != null ? Number(raw.ram.used) : (total - avail);
    ram = { total, used: Math.max(0, used), avail: Math.max(0, avail), pct: clampPct((Math.max(0, used) / total) * 100) };
  } else if (raw && raw.system && Number(raw.system.ram_total) > 0) {
    const total = Number(raw.system.ram_total);
    const avail = Math.max(0, Number(raw.system.ram_free) || 0);
    const used = Math.max(0, total - avail);
    ram = { total, used, avail, pct: clampPct((used / total) * 100) };
  }

  let vmem = null;
  if (raw && raw.swap && Number(raw.swap.total) > 0) {
    const total = Number(raw.swap.total);
    const used = raw.swap.used != null ? Math.max(0, Number(raw.swap.used)) : 0;
    const avail = raw.swap.free != null ? Math.max(0, Number(raw.swap.free)) : Math.max(0, total - used);
    vmem = { total, used, avail, pct: clampPct((used / total) * 100) };
  }

  let cpu = null;
  if (raw && raw.cpu && raw.cpu.pct != null && isFinite(Number(raw.cpu.pct))) cpu = clampPct(raw.cpu.pct);

  let util = null, temp = null, power = null;
  if (dev) {
    if (dev.util != null && isFinite(Number(dev.util))) util = clampPct(dev.util);
    if (dev.temp != null && isFinite(Number(dev.temp))) temp = Number(dev.temp);
    if (dev.power != null && isFinite(Number(dev.power))) power = Number(dev.power);
  }
  const procUsed = raw && raw.proc && raw.proc.used != null && isFinite(Number(raw.proc.used)) ? Number(raw.proc.used) : null;
  // nvidia-smi 整卡口径（含其他程序占用的显存）与功耗上限；后端没返回就为 null
  const cardUsed = dev && dev.cardUsed != null && isFinite(Number(dev.cardUsed)) ? Number(dev.cardUsed) : null;
  const cardTotal = dev && dev.cardTotal != null && isFinite(Number(dev.cardTotal)) ? Number(dev.cardTotal) : null;
  const powerLimit = dev && dev.powerLimit != null && isFinite(Number(dev.powerLimit)) ? Number(dev.powerLimit) : null;
  let cores = null;
  if (raw && raw.cpu && Array.isArray(raw.cpu.cores) && raw.cpu.cores.length) {
    cores = raw.cpu.cores.map((v) => (v != null && isFinite(Number(v))) ? clampPct(v) : null);
  }
  // 磁盘（2026-12-23）：各固定盘卷容量 + 整机读写速率；后端没返回就为 null
  let disks = null;
  if (raw && raw.disks && Array.isArray(raw.disks.volumes) && raw.disks.volumes.length) {
    const vs = [];
    for (const v of raw.disks.volumes) {
      if (!v || typeof v !== "object") continue;
      const total = Number(v.total) || 0;
      if (total <= 0) continue;
      const used = Math.max(0, Number(v.used) || 0);
      const freeRaw = v.free != null ? Number(v.free) : (total - used);
      vs.push({
        dev: String(v.dev || ""),
        total, used,
        free: Math.max(0, isFinite(freeRaw) ? freeRaw : Math.max(0, total - used)),
        pct: clampPct(v.pct != null ? Number(v.pct) : (used / total) * 100),
      });
    }
    if (vs.length) {
      disks = {
        volumes: vs,
        readBps: raw.disks.readBps != null && isFinite(Number(raw.disks.readBps)) ? Number(raw.disks.readBps) : null,
        writeBps: raw.disks.writeBps != null && isFinite(Number(raw.disks.writeBps)) ? Number(raw.disks.writeBps) : null,
      };
    }
  }

  return {
    ts: (raw && Number(raw.ts)) || Date.now(),
    legacy: !!legacy,
    cpu, ram, vmem, procUsed,
    gpuName: dev ? cleanGpuName(dev.name) : "",
    vram, util, temp, power, powerLimit, cardUsed, cardTotal, cores, disks,
  };
}

function ingest(raw, legacy) {
  if (!raw || typeof raw !== "object") return;
  const sn = makeSnap(raw, legacy);
  S.snap = sn;
  S.lastOk = Date.now();
  S.mode = legacy ? "legacy" : "live";
  if (sn.vram) S.peaks.vram = Math.max(S.peaks.vram || 0, sn.vram.used);
  if (sn.ram) S.peaks.ram = Math.max(S.peaks.ram || 0, sn.ram.used);
  if (sn.cpu != null) S.peaks.cpu = Math.max(S.peaks.cpu || 0, sn.cpu);
  if (sn.util != null) S.peaks.util = Math.max(S.peaks.util || 0, sn.util);
  if (sn.temp != null) S.peaks.temp = Math.max(S.peaks.temp || 0, sn.temp);
  if (sn.vmem && sn.vmem.pct != null) S.peaks.vmem = Math.max(S.peaks.vmem || 0, sn.vmem.pct);
  // 近 60 秒多指标历史（2026-12-23 详情卡升级：主图 + 四张迷你走势卡各自取自己的序列；磁盘读写曲线也走这里）
  const t = sn.ts;
  const hasIo = !!(sn.disks && (sn.disks.readBps != null || sn.disks.writeBps != null));
  if (sn.vram || sn.ram || sn.cpu != null || sn.util != null || sn.temp != null || sn.vmem || hasIo) {
    const point = {
      t,
      vram: sn.vram ? sn.vram.pct : null,
      ram: sn.ram ? sn.ram.pct : null,
      cpu: sn.cpu,
      util: sn.util,
      temp: sn.temp,
      vmem: sn.vmem ? sn.vmem.pct : null,
      dread: sn.disks ? sn.disks.readBps : null,
      dwrite: sn.disks ? sn.disks.writeBps : null,
    };
    const last = S.hist[S.hist.length - 1];
    if (!last || t > last.t) S.hist.push(point);
    else if (last) Object.assign(last, point, { t: last.t });
    const cut = t - WINDOW_MS;
    while (S.hist.length && S.hist[0].t < cut) S.hist.shift();
    if (S.hist.length > 240) S.hist.splice(0, S.hist.length - 240);
  }
  repaint();
}
// ── Polling ──
function wantPoll() { return !!(CFG.enabled && CFG.position !== POS_OFF); }
async function poke() {
  if (!wantPoll() || S.fetching) return;
  if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
  S.fetching = true;
  let ok = false;
  try {
    const r = await fetch("/xh/sysmon/stats", { cache: "no-store" });
    if (r && r.ok) {
      const j = await r.json();
      if (j && j.ok !== false) { ingest(j, false); ok = true; }
    }
  } catch (e) { /* backend route not ready yet -> fallback below */ }
  if (!ok) {
    try {
      const r2 = await fetch("/system_stats", { cache: "no-store" });
      if (r2 && r2.ok) {
        const j2 = await r2.json();
        if (j2 && Array.isArray(j2.devices)) ingest(j2, true);
      }
    } catch (e) { /* keep last snapshot */ }
  }
  S.fetching = false;
}
function startPoll() {
  if (S.pollTimer) return;
  S.pollTimer = setInterval(() => { poke(); }, REFRESH_MS);
  poke();
}
function stopPoll() {
  if (S.pollTimer) { clearInterval(S.pollTimer); S.pollTimer = null; }
}

// ── Run-state events (ComfyUI api) ──
function getApi() {
  const cands = [
    (typeof window !== "undefined" && window.app) ? window.app.api : null,
    window.comfyAPI && window.comfyAPI.api && window.comfyAPI.api.api,
    window.comfyAPI && window.comfyAPI.app && window.comfyAPI.app.app && window.comfyAPI.app.app.api,
  ];
  for (const c of cands) {
    if (c && typeof c.addEventListener === "function") return c;
  }
  return null;
}
function bindRunEvents() {
  const a = getApi();
  if (!a) return false;
  if (S.boundApi === a) return true;
  S.boundApi = a;
  try {
    a.addEventListener("execution_start", () => { S.running = true; repaint(); });
    a.addEventListener("executing", (e) => {
      const d = e && e.detail;
      S.running = !(d === null || d === undefined || d === "");
      repaint();
    });
    for (const ev of ["execution_success", "execution_error", "execution_interrupted"]) {
      a.addEventListener(ev, () => { S.running = false; repaint(); });
    }
    return true;
  } catch (e) { return false; }
}
// ── DOM ──
function injectCSS() {
  if (document.getElementById("xh-sysmon-css")) return;
  const st = document.createElement("style");
  st.id = "xh-sysmon-css";
  st.textContent = CSS;
  document.head.appendChild(st);
}

function bindCardHover(el, anchorFn) {
  el.addEventListener("pointerenter", () => {
    clearCloseTimer();
    if (S.popOpen) return;
    clearHoverTimer();
    S.hoverTimer = setTimeout(() => {
      S.hoverTimer = null;
      if (!S.popOpen) openPop(false, anchorFn());
    }, 300);
  });
  el.addEventListener("pointerleave", () => {
    clearHoverTimer();
    if (S.popOpen && !S.popPinned) scheduleClose();
  });
  el.addEventListener("click", (e) => {
    e.stopPropagation();
    togglePinned(anchorFn());
  });
  el.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); togglePinned(anchorFn()); }
    else if (e.key === "Escape") closePop(true);
  });
}

// 游戏 HUD 叠加条：每个指标一格（底层 xhm-fill 按身份色/报警档色的整块玻璃填充条按占用%向右延伸；上层中性浅字名称 chip + 一个数字，z-index 更高不被遮挡）。
// 不再带中文标签（chip 已表明身份）与并排百分比（整格填充已表达比例）；数字格式由「顶栏数字显示百分比」切换。
function unitHtml(kind) {
  return '<div class="xhm-unit xhm-unit-' + kind + '" hidden>' +
    '<span class="xhm-fill"></span>' +
    '<span class="xhm-chip">' + esc(topChip(kind)) + '</span>' +
    '<span class="xhm-v"></span>' +
  '</div>';
}
function bindUnit(unit) {
  return {
    el: unit,
    fill: unit.querySelector(".xhm-fill"),
    chip: unit.querySelector(".xhm-chip"),
    v: unit.querySelector(".xhm-v"),
  };
}
function bindUnits(root) {
  const out = {};
  const nodes = root.querySelectorAll(".xhm-unit");
  TOP_KEYS.forEach((k, i) => { if (nodes[i]) out[k] = bindUnit(nodes[i]); });
  return out;
}

function buildPill() {
  const host = document.createElement("div");
  host.className = "xhm-topgroup xhm-hidden";
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "xhm-pill";
  btn.setAttribute("aria-haspopup", "dialog");
  btn.innerHTML = '<span class="xhm-units">' + TOP_KEYS.map(unitHtml).join("") + '</span>';
  host.appendChild(btn);
  EL.pillHost = host;
  EL.pill = btn;
  EL.pillUnits = bindUnits(btn);
  bindCardHover(btn, () => btn);
}

function buildFloat() {
  const el = document.createElement("div");
  el.className = "xhm-float xhm-hidden";
  el.setAttribute("role", "button");
  el.setAttribute("tabindex", "0");
  el.setAttribute("aria-haspopup", "dialog");
  el.innerHTML = '<span class="xhm-units">' + TOP_KEYS.map(unitHtml).join("") + '</span>';
  EL.float = el;
  EL.floatUnits = bindUnits(el);
  bindCardHover(el, () => el);
  document.body.appendChild(el);
}
// 画布浮层（左下 / 左上）：贴画布容器左缘（左侧栏右缘 + 8px），随侧栏展开/折叠跟位。
// 左下：CSS bottom 76px，让开 ComfyUI 官方左下角 N:/V:/FPS 渲染信息。
// 左上：贴画布顶部浮动工具条（面包屑 + 视图下拉）下方，top = 侧栏顶 + 180px（54 顶栏 + 172 工具条 + 约 8 间距）。
function placeFloat() {
  const el = EL.float;
  if (!el) return;
  let edge = 0, railTop = null, railSeen = false;
  try {
    // 新版侧栏可能是 overlay 浮在画布上（画布容器 left 仍为 0），所以先量左侧栏右缘，
    // 再和画布容器左缘取较大者，浮层贴在两者之外。
    const rail = document.querySelector(".side-tool-bar-container");
    if (rail) {
      railSeen = true;
      const rr = rail.getBoundingClientRect();
      if (rr.width > 8 && rr.width < 300 && rr.height > 100) {
        edge = Math.max(edge, rr.right);
        if (rr.top >= 0 && rr.top < 200) railTop = rr.top;
      }
    }
    const box = document.querySelector(".graph-canvas-container");
    if (box) {
      const br = box.getBoundingClientRect();
      if (br.width > 50 && br.left < 400 && br.left > edge) edge = br.left;
    }
  } catch (e) { /* keep default */ }
  // 侧栏还没挂载（edge=0 且 rail 元素都找不到）时不写 left，保留 CSS 兜底 64px，避免首帧 8px 闪跳；
  // 侧栏确实不存在（收起了）或已量到才写。
  const left = Math.round(edge) + 8;
  const lv = left + "px";
  if (edge > 0 || railSeen) {
    if (el.style.left !== lv) el.style.left = lv;
  }
  if (CFG.position === POS_FLOAT_TL) {
    // 贴住画布顶部浮动工具条那一行（「应用 / 图形」按钮组）的下沿 +12px。
    // 只量 .floating-panel 按钮组本身，不再量包着它的 gutter 容器：后者会让里面可展开的面板
    // （Comfy Agent 输入/资产栏等，高度 40 → 160）撑高到 222，浮层就跟着 114 → 234 上下乱跳。
    // 按钮组在宽/窄布局里始终是 top 62~102，所以锚点稳定。
    let barBottom = 0;
    try {
      for (const e of document.querySelectorAll('[class*="floating-panel"]')) {
        const r = e.getBoundingClientRect();
        if (r.top >= 30 && r.top < 150 && r.height > 16 && r.height <= 64 && r.width > 40) {
          barBottom = Math.max(barBottom, r.bottom);
        }
      }
    } catch (e) { /* ignore */ }
    const top = barBottom > 0 ? barBottom + 12 : (railTop != null ? railTop + 60 : 114);
    const tv = Math.round(top) + "px";
    if (el.style.top !== tv) el.style.top = tv;
    if (el.style.bottom !== "auto") el.style.bottom = "auto";
  } else if (el.style.top || el.style.bottom) {
    el.style.top = "";
    el.style.bottom = "";
  }
  // 侧栏 DOM 晚于扩展 setup 出现：edge 还是 0 时有限重试（最多 12×300ms），出现即纠正。
  if (edge <= 0) {
    const n = placeFloat._n || 0;
    if (n < 12 && !placeFloat._t) {
      placeFloat._t = setTimeout(() => { placeFloat._t = 0; placeFloat._n = n + 1; placeFloat(); }, 300);
    }
  } else placeFloat._n = 0;
}
function watchFloatRail() {
  if (typeof ResizeObserver === "undefined" || watchFloatRail._ro) return;
  try {
    const box = document.querySelector(".graph-canvas-container");
    if (!box) return;
    watchFloatRail._ro = new ResizeObserver(() => placeFloat());
    watchFloatRail._ro.observe(box);
  } catch (e) { /* ignore */ }
}
function metricLabel(k) {
  if (k === "cpu") return "CPU";
  if (k === "ram") return L("内存");
  if (k === "gpu") return "GPU";
  if (k === "vram") return L("显存");
  return L("温度");
}

function buildPop() {
  const el = document.createElement("div");
  el.className = "xhm-pop";
  el.setAttribute("role", "dialog");
  const cellsHtml = METRIC_KEYS.map((k) => {
    let cls = "xhm-fc";
    if (k === "vram") cls += " xhm-cur";
    if (k === "temp") cls += " xhm-tempc";
    return '<div class="' + cls + '" data-mk="' + k + '">' +
      '<span class="xhm-lk">' + esc(metricLabel(k)) + '</span>' +
      '<span class="xhm-fv"></span><span class="xhm-fbar"><i></i></span></div>';
  }).join("");
  const tile = (k, label) =>
    '<div class="xhm-tile xhm-t-' + k + '" data-tile="' + k + '">' +
      '<div class="xhm-thd"><i class="xhm-tdot"></i><span class="xhm-tl">' + esc(label) + '</span><span class="xhm-tv"></span></div>' +
      '<svg class="xhm-tsp" viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true">' +
        '<line class="xhm-twarn" x1="0" x2="100" y1="0" y2="0"></line>' +
        '<path class="xhm-tspa"></path><path class="xhm-tspl"></path><circle class="xhm-tspd" r="2"></circle>' +
      '</svg>' +
      '<div class="xhm-tsub"></div>' +
    '</div>';
  const row = (f, label) =>
    '<div class="xhm-drow" data-f="' + f + '"><span>' + esc(label) + '</span><b></b></div>';
  const grp = (g, label, rows) =>
    '<div class="xhm-dgrp" data-g="' + g + '"><div class="xhm-dgh"><i></i><span>' + esc(label) + '</span></div>' + rows + '</div>';
  const gridLines = [0.25, 0.5, 0.75].map((f) => {
    const y = (9 + f * 78).toFixed(1);
    return '<line class="xhm-sp-grid" x1="0" x2="432" y1="' + y + '" y2="' + y + '"></line>';
  }).join("");
  el.innerHTML =
    '<div class="xhm-chd">' +
      '<span class="xhm-chtt"><span class="xhm-cht"></span><span class="xhm-chtag" hidden></span></span>' +
      '<span class="xhm-cacts">' +
        '<button type="button" class="xhm-gbtn" data-xhm-act="reset">' + ico("重置", 12) + '<span>' + esc(L("重置峰值")) + '</span></button>' +
        '<button type="button" class="xhm-gbtn xhm-on" data-xhm-act="hide" title="' + esc(L("关闭整个监控（可在设置里重新开启）")) + '">' + ico("隐藏", 12) + '<span>' + esc(L("关闭监控")) + '</span></button>' +
      '</span>' +
    '</div>' +
    '<div class="xhm-five">' + cellsHtml + '</div>' +
    '<div class="xhm-hero">' +
      '<div class="xhm-hero-top">' +
        '<div class="xhm-hero-main">' +
          '<div class="xhm-hlab"><i></i><span>' + esc(L("显存")) + '</span></div>' +
          '<div class="xhm-big"></div>' +
          '<div class="xhm-sb"></div>' +
        '</div>' +
        '<div class="xhm-hero-hpct"><span></span><small>%</small></div>' +
      '</div>' +
      '<div class="xhm-chartbox">' +
        '<div class="xhm-crow"><span class="xhm-cl">' + esc(L("显存 · 近 60 秒")) + '</span><span class="xhm-cr"></span></div>' +
        '<div class="xhm-plot">' +
          '<div class="xhm-yax" aria-hidden="true"><span class="xhm-yhi"></span><span class="xhm-ymid"></span><span class="xhm-ylo"></span></div>' +
          '<svg class="xhm-spark" viewBox="0 0 432 92" preserveAspectRatio="none" aria-hidden="true">' +
            '<defs><linearGradient id="xhm-sp-grad" x1="0" y1="0" x2="0" y2="1">' +
              '<stop offset="0" class="xhm-sp-g0"></stop><stop offset="1" class="xhm-sp-g1"></stop>' +
            '</linearGradient></defs>' +
            gridLines +
            '<line class="xhm-sp-warn" x1="0" x2="432" y1="0" y2="0"></line>' +
            '<path class="xhm-sp-area"></path><path class="xhm-sp-line"></path>' +
            '<circle class="xhm-sp-dot" r="3"></circle>' +
          '</svg>' +
        '</div>' +
        '<div class="xhm-xaxis"><span>-60s</span><span>-30s</span><span>' + esc(L("现在")) + '</span></div>' +
      '</div>' +
    '</div>' +
    '<div class="xhm-tiles">' +
      tile("ram", metricLabel("ram")) +
      tile("cpu", "CPU") +
      tile("gpu", "GPU") +
      tile("temp", metricLabel("temp")) +
    '</div>' +
    '<div class="xhm-cores" hidden>' +
      '<div class="xhm-coh"><i class="xhm-tdot"></i><span class="xhm-cot"></span><span class="xhm-cov"></span></div>' +
      '<div class="xhm-cob"></div>' +
    '</div>' +
    '<div class="xhm-det">' +
      grp("vram", L("显存详情"), row("vram-used", L("已用")) + row("vram-free", L("可用")) + row("vram-peak", L("峰值")) + row("vram-torch", L("Torch 缓存")) + row("vram-reserve", L("预留"))) +
      grp("ram", L("内存详情"), row("ram-used", L("已用")) + row("ram-free", L("可用")) + row("ram-proc", L("进程")) + row("ram-vmem", L("页面文件"))) +
      grp("gpu", L("GPU 详情"), row("gpu-util", L("利用率")) + row("gpu-temp", L("温度")) + row("gpu-power", L("功耗")) + row("gpu-card", L("整卡占用")) + row("gpu-other", L("其他程序"))) +
    '</div>' +
    '<div class="xhm-disks" hidden>' +
      '<div class="xhm-dkh"><i></i><span class="xhm-dkt"></span><span class="xhm-dki"></span></div>' +
      '<div class="xhm-dkbig">' +
        '<div class="xhm-dkb xhm-dk-br"><span class="xhm-dklb">' + esc(L("读取")) + '</span><b class="xhm-dkn"></b><small class="xhm-dku"></small></div>' +
        '<div class="xhm-dkb xhm-dk-bw"><span class="xhm-dklb">' + esc(L("写入")) + '</span><b class="xhm-dkn"></b><small class="xhm-dku"></small></div>' +
      '</div>' +
      '<div class="xhm-dkchart">' +
        '<svg class="xhm-dksvg" viewBox="0 0 432 62" preserveAspectRatio="none" aria-hidden="true">' +
          '<line class="xhm-dkg" x1="0" x2="432" y1="17.5" y2="17.5"></line>' +
          '<line class="xhm-dkg" x1="0" x2="432" y1="31" y2="31"></line>' +
          '<line class="xhm-dkg" x1="0" x2="432" y1="44.5" y2="44.5"></line>' +
          '<path class="xhm-dk-lr"></path><path class="xhm-dk-lw"></path>' +
          '<circle class="xhm-dk-dr" r="2.6"></circle><circle class="xhm-dk-dw" r="2.6"></circle>' +
        '</svg>' +
      '</div>' +
      '<div class="xhm-dxaxis"><span>-60s</span><span>-30s</span><span>' + esc(L("现在")) + '</span></div>' +
      '<div class="xhm-dkl"></div>' +
    '</div>' +
    '<div class="xhm-cft"><span class="xhm-cftl"></span><span class="xhm-age"></span>' +
      '<button type="button" class="xhm-gbtn xhm-st" data-xhm-act="settings">' + ico("设置", 12) + '<span>' + esc(L("设置")) + '</span></button>' +
    '</div>';
  EL.pop = el;
  EL.cht = el.querySelector(".xhm-cht");
  EL.chtag = el.querySelector(".xhm-chtag");
  EL.five = el.querySelector(".xhm-five");
  EL.vBig = el.querySelector(".xhm-hero .xhm-big");
  EL.vSub = el.querySelector(".xhm-hero .xhm-sb");
  EL.vPct = el.querySelector(".xhm-hero-hpct");
  EL.vPctN = EL.vPct ? EL.vPct.querySelector("span") : null;
  EL.chartbox = el.querySelector(".xhm-chartbox");
  EL.cr = el.querySelector(".xhm-cr");
  EL.sparkLine = el.querySelector(".xhm-sp-line");
  EL.sparkArea = el.querySelector(".xhm-sp-area");
  EL.sparkDot = el.querySelector(".xhm-sp-dot");
  EL.sparkWarn = el.querySelector(".xhm-sp-warn");
  EL.sparkGrids = Array.prototype.slice.call(el.querySelectorAll(".xhm-sp-grid"));
  EL.yHi = el.querySelector(".xhm-yhi");
  EL.yMid = el.querySelector(".xhm-ymid");
  EL.yLo = el.querySelector(".xhm-ylo");
  EL.tileWrap = el.querySelector(".xhm-tiles");
  EL.cores = el.querySelector(".xhm-cores");
  EL.coresBox = el.querySelector(".xhm-cob");
  EL.coresTitle = el.querySelector(".xhm-cot");
  EL.coresVal = el.querySelector(".xhm-cov");
  EL.disks = el.querySelector(".xhm-disks");
  EL.dkTitle = el.querySelector(".xhm-dkt");
  EL.dkInfo = el.querySelector(".xhm-dki");
  EL.dkList = el.querySelector(".xhm-dkl");
  EL.dkRead = el.querySelector(".xhm-dk-br");
  EL.dkWrite = el.querySelector(".xhm-dk-bw");
  EL.dkLineR = el.querySelector(".xhm-dk-lr");
  EL.dkLineW = el.querySelector(".xhm-dk-lw");
  EL.dkDotR = el.querySelector(".xhm-dk-dr");
  EL.dkDotW = el.querySelector(".xhm-dk-dw");
  EL.age = el.querySelector(".xhm-age");
  EL.tiles = {};
  for (const k of ["ram", "cpu", "gpu", "temp"]) {
    const t = el.querySelector('[data-tile="' + k + '"]');
    if (t) EL.tiles[k] = {
      el: t, tv: t.querySelector(".xhm-tv"), sub: t.querySelector(".xhm-tsub"),
      line: t.querySelector(".xhm-tspl"), area: t.querySelector(".xhm-tspa"), dot: t.querySelector(".xhm-tspd"),
      warn: t.querySelector(".xhm-twarn"),
    };
  }
  EL.groups = {};
  for (const g of ["vram", "ram", "gpu"]) {
    const ge = el.querySelector('.xhm-dgrp[data-g="' + g + '"]');
    if (ge) EL.groups[g] = ge;
  }
  EL.rows = {};
  for (const r of el.querySelectorAll(".xhm-drow")) {
    const f = r.getAttribute("data-f");
    if (f) EL.rows[f] = { el: r, b: r.querySelector("b") };
  }
  EL.cftL = el.querySelector(".xhm-cftl");
  EL.cells = {};
  for (const k of METRIC_KEYS) {
    const c = el.querySelector('[data-mk="' + k + '"]');
    if (c) EL.cells[k] = { el: c, fv: c.querySelector(".xhm-fv"), bar: c.querySelector(".xhm-fbar i") };
  }
  el.addEventListener("pointerenter", () => { clearCloseTimer(); });
  el.addEventListener("pointerleave", () => { if (!S.popPinned) scheduleClose(); });
  el.addEventListener("click", (e) => {
    const b = e.target && e.target.closest ? e.target.closest("[data-xhm-act]") : null;
    if (!b || !el.contains(b)) return;
    const act = b.getAttribute("data-xhm-act");
    if (act === "reset") {
      resetPeaks();
      const sp = b.querySelector("span");
      if (sp) {
        if (!sp.getAttribute("data-orig")) sp.setAttribute("data-orig", sp.textContent);
        sp.textContent = L("已重置");
        if (resetPeaks._t) clearTimeout(resetPeaks._t);
        resetPeaks._t = setTimeout(() => {
          resetPeaks._t = 0;
          try { const o = sp.getAttribute("data-orig"); if (o) sp.textContent = o; } catch (err) { /* ignore */ }
        }, 1400);
      }
    }
    else if (act === "hide") hideMonitor();
    else if (act === "settings") {
      closePop(true);
      try { if (typeof window.XH_openSettingsPanel === "function") window.XH_openSettingsPanel(true); } catch (err) { /* ignore */ }
    }
  });
  document.body.appendChild(el);
}

function rebuildPop() {
  const old = EL.pop;
  const wasOpen = S.popOpen;
  buildPop();
  if (old && old.parentNode) old.parentNode.removeChild(old);
  if (wasOpen && EL.pop) {
    EL.pop.classList.add("xhm-show");
    paintPop();
    positionPop();
  }
}
// ── Painting ──
function paintUnit(isFloat) {
  const sn = S.snap;
  const host = isFloat ? EL.float : EL.pill;
  const units = isFloat ? EL.floatUnits : EL.pillUnits;
  if (!host || !units) return;
  const sel = (CFG.topItems || "vram").split(",");
  const show = (k) => sel.indexOf(k) >= 0;
  const vr = sn && sn.vram;
  const ram = sn && sn.ram;
  const cpu = sn && sn.cpu != null ? sn.cpu : null;
  const temp = sn && sn.temp != null ? Number(sn.temp) : null;
  const vmem = sn && sn.vmem;
  const ready = !!sn;
  const avail = { vram: !!vr, ram: !!ram, cpu: cpu != null, temp: temp != null, vmem: !!vmem };

  const heatVal = (k) => (k === "vram" ? (vr ? vr.pct : null) : k === "ram" ? (ram ? ram.pct : null) : k === "cpu" ? cpu : k === "temp" ? temp : k === "vmem" ? (vmem ? vmem.pct : null) : null);
  const hotOf = (k) => {
    if (!CFG.effects) return false;
    const hr = HOT_AT[k];
    const v = heatVal(k);
    return !!(hr && v != null && isFinite(Number(v)) && Number(v) >= hr[0]);
  };
  const pairs = (used, total) => esc(fmtGB(used)) + "<small>/" + esc(fmtTotalGB(total)) + "G</small>";
  const pctHtml = (p) => (isFinite(Number(p)) ? fmtPct(p) + "<small>%</small>" : "--");
  // 显存 / 内存 / 虚拟内存按设置二选一：已用/总量 或 百分比；CPU 只有百分比、温度只有摄氏度。
  const amount = (used, total, pct) => (CFG.topPct ? pctHtml(pct) : pairs(used, total));
  const vals = {
    vram: vr ? amount(vr.used, vr.total, vr.pct) : "--",
    ram: ram ? amount(ram.used, ram.total, ram.pct) : "--",
    cpu: cpu != null ? pctHtml(cpu) : "--",
    temp: temp != null ? String(Math.round(temp)) + "<small>°C</small>" : "--",
    vmem: vmem ? amount(vmem.used, vmem.total, vmem.pct) : "--",
  };
  const bars = {
    vram: vr ? clampPct(vr.pct) : 0,
    ram: ram ? clampPct(ram.pct) : 0,
    cpu: cpu != null ? clampPct(cpu) : 0,
    temp: temp != null ? clampPct(temp) : 0,
    vmem: vmem ? clampPct(vmem.pct) : 0,
  };

  let shown = 0, anyHot = false;
  for (const k of TOP_KEYS) {
    const u = units[k];
    if (!u) continue;
    const on = show(k) && (!ready || avail[k]);
    u.el.hidden = !on;
    u.el.classList.toggle("xhm-sep", on && shown > 0);
    if (!on) {
      u.el.classList.remove("xhm-warn", "xhm-hot", "xhm-crit");
      u.el.style.removeProperty("--xhm-beat");
      u.el.style.removeProperty("--xhm-spin");
      continue;
    }
    if (u.chip) u.chip.textContent = topChip(k);
    u.v.innerHTML = vals[k];
    const hot = hotOf(k);
    if (hot) anyHot = true;
    u.fill.style.width = clampPct(bars[k]) + "%";
    // per-cell pressure halo: --xhm-bar (bar + ring color), --xhm-beat (breath), --xhm-spin (arc rotation)
    const ht = CFG.effects ? heatOfKind(k, heatVal(k)) : null;
    u.el.classList.toggle("xhm-warn", !!ht && ht.stage === 1);
    u.el.classList.toggle("xhm-hot", !!ht && ht.stage >= 2);
    u.el.classList.toggle("xhm-crit", !!ht && ht.stage === 3);
    const st = u.el.style;
    const setVar = (name, val) => {
      if (val) { if (st.getPropertyValue(name) !== val) st.setProperty(name, val); }
      else if (st.getPropertyValue(name)) st.removeProperty(name);
    };
    setVar("--xhm-bar", ht ? ht.rgb : "");
    setVar("--xhm-beat", ht ? ht.beat : "");
    setVar("--xhm-spin", ht ? ht.spin : "");
    shown++;
  }

  host.classList.toggle("xhm-duo", shown > 1);
  host.classList.toggle("xhm-hot", anyHot);
  host.classList.toggle("xhm-run", !!(CFG.effects && S.running && CFG.enabled));
  host.setAttribute("aria-label", (shown > 1 || show("vram") === false) ? L("系统监控") : L("显存监控"));
  if (isFloat) {
    host.classList.toggle("xhm-lit", !!(S.popOpen || (CFG.effects && S.running)));
  }
}
function seriesRuns(key) {
  // 把某指标的历史切成若干连续段：null 缺数或采样间隔超过 GAP_MS 就断开，不把两点硬连成假斜线。
  const runs = [];
  let cur = null, lastT = null;
  for (const p of S.hist) {
    const raw = p[key];
    const ok = raw != null && isFinite(Number(raw));
    if (!ok) {
      if (cur && cur.length) runs.push(cur);
      cur = null; lastT = null;
      continue;
    }
    const t = p.t, v = Number(raw);
    if (cur && lastT != null && t - lastT > GAP_MS) { runs.push(cur); cur = []; }
    if (!cur) cur = [];
    cur.push({ t, v });
    lastT = t;
  }
  if (cur && cur.length) runs.push(cur);
  return runs;
}
function computeDomain(key, runs) {
  let mn = Infinity, mx = -Infinity;
  for (const r of runs) for (const p of r) { if (p.v < mn) mn = p.v; if (p.v > mx) mx = p.v; }
  if (!isFinite(mn)) return { lo: 0, hi: 100 };
  const isTemp = key === "temp";
  const step = isTemp ? 5 : 10, pad = isTemp ? 4 : 8, maxV = isTemp ? 110 : 100;
  let lo = Math.max(0, Math.floor((mn - pad) / step) * step);
  let hi = Math.min(maxV, Math.ceil((mx + pad) / step) * step);
  const minSpan = 20;
  if (hi - lo < minSpan) {
    hi = Math.min(maxV, lo + minSpan);
    if (hi - lo < minSpan) lo = Math.max(0, hi - minSpan);
  }
  return { lo, hi };
}
function sparkPaths(key, w, h, padT, padB, padX, now, dom) {
  const runs = seriesRuns(key);
  if (!runs.length) return null;
  const d0 = dom || { lo: 0, hi: 100 };
  const span = Math.max(1e-6, d0.hi - d0.lo);
  const X = (t) => padX + (w - 2 * padX) * Math.max(0, Math.min(1, (t - (now - WINDOW_MS)) / WINDOW_MS));
  const Y = (v) => padT + (1 - Math.max(0, Math.min(1, (v - d0.lo) / span))) * (h - padT - padB);
  let d = "", area = "", last = null, lastT = -Infinity;
  for (const run of runs) {
    const pts = run.map((p) => [X(p.t), Y(p.v)]);
    if (pts.length >= 2) {
      const seg = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ");
      d += (d ? " " : "") + seg;
      area += (area ? " " : "") + seg + " L" + pts[pts.length - 1][0].toFixed(1) + " " + h.toFixed(1) + " L" + pts[0][0].toFixed(1) + " " + h.toFixed(1) + " Z";
    }
    const lp = run[run.length - 1];
    if (lp.t >= lastT) { lastT = lp.t; last = [pts[pts.length - 1][0], pts[pts.length - 1][1]]; }
    else if (!last) { last = [pts[0][0], pts[0][1]]; }
  }
  if (!last) return null;
  return { d: d || "M" + last[0].toFixed(1) + " " + last[1].toFixed(1), area, last, lastT, dom: d0 };
}
function applySpark(lineEl, areaEl, dotEl, g, fresh) {
  if (!lineEl) return;
  if (!g) {
    lineEl.setAttribute("d", "");
    if (areaEl) areaEl.setAttribute("d", "");
    if (dotEl) dotEl.classList.add("xhm-none");
    return;
  }
  lineEl.setAttribute("d", g.d);
  if (areaEl) areaEl.setAttribute("d", g.area || "");
  if (dotEl) {
    if (fresh === false) dotEl.classList.add("xhm-none");
    else {
      dotEl.classList.remove("xhm-none");
      dotEl.setAttribute("cx", g.last[0].toFixed(1));
      dotEl.setAttribute("cy", g.last[1].toFixed(1));
    }
  }
}
function drawSpark(vr) {
  const now = S.hist.length ? S.hist[S.hist.length - 1].t : Date.now();
  const w = 432, h = 92, padT = 9, padB = 5, padX = 4;
  const runs = seriesRuns("vram");
  const dom = computeDomain("vram", runs);
  const g = sparkPaths("vram", w, h, padT, padB, padX, now, dom);
  applySpark(EL.sparkLine, EL.sparkArea, EL.sparkDot, g, !!g && (Date.now() - g.lastT <= GAP_MS * 1.6));
  const Y = (v) => padT + (1 - Math.max(0, Math.min(1, (v - dom.lo) / Math.max(1e-6, dom.hi - dom.lo)))) * (h - padT - padB);
  // 网格线跟着量程走（25 / 50 / 75% 位置），Y 轴标签按实际域放
  for (let i = 0; i < (EL.sparkGrids ? EL.sparkGrids.length : 0); i++) {
    const f = [0.25, 0.5, 0.75][i];
    const y = (padT + (1 - f) * (h - padT - padB)).toFixed(1);
    EL.sparkGrids[i].setAttribute("y1", y);
    EL.sparkGrids[i].setAttribute("y2", y);
  }
  const setY = (el, v) => {
    if (!el) return;
    el.textContent = Math.round(v) + "%";
    el.style.top = (Y(v) / h * 100).toFixed(1) + "%";
  };
  setY(EL.yHi, dom.hi);
  setY(EL.yMid, (dom.lo + dom.hi) / 2);
  setY(EL.yLo, dom.lo);
  const warnV = VRAM_HOT * 100;
  const warnOn = warnV >= dom.lo && warnV <= dom.hi;
  if (EL.sparkWarn) {
    if (warnOn) {
      const yWarn = Y(warnV).toFixed(1);
      EL.sparkWarn.setAttribute("y1", yWarn);
      EL.sparkWarn.setAttribute("y2", yWarn);
      EL.sparkWarn.style.visibility = "";
    } else {
      EL.sparkWarn.style.visibility = "hidden";
    }
  }
  return { dom, warnOn };
}
const TILE_THR = { ram: 90, cpu: 90, gpu: 90, temp: 83 };
function paintPop() {
  if (!EL.pop || !S.popOpen) return;
  const sn = S.snap;
  const vr = sn && sn.vram;
  const hot = !!(CFG.effects && vr && vr.pct != null && vr.pct >= VRAM_HOT * 100);
  if (sn && sn.gpuName) {
    EL.cht.textContent = sn.gpuName.toUpperCase() + (vr ? " · " + fmtTotalGB(vr.total) + " GB" : "");
  } else {
    EL.cht.textContent = L("未检测到显卡");
  }
  if (EL.chtag) {
    EL.chtag.hidden = !S.running;
    EL.chtag.textContent = S.running ? L("跑图中") : "";
  }
  const vals = {
    cpu: sn && sn.cpu != null ? { val: sn.cpu, unit: "%", bar: clampPct(sn.cpu) } : null,
    ram: sn && sn.ram ? { val: sn.ram.pct, unit: "%", bar: clampPct(sn.ram.pct) } : null,
    gpu: sn && sn.util != null ? { val: sn.util, unit: "%", bar: clampPct(sn.util) } : null,
    vram: vr && vr.pct != null ? { val: vr.pct, unit: "%", bar: clampPct(vr.pct) } : null,
    temp: sn && sn.temp != null ? { val: sn.temp, unit: "°C", bar: clampPct(sn.temp) } : null,
  };
const sel = CFG.metrics ? CFG.metrics.split(",") : [];
  const visible = [];
  for (const k of METRIC_KEYS) {
    const cell = EL.cells[k];
    if (!cell) continue;
    const show = sel.indexOf(k) >= 0 && !!vals[k];
    cell.el.hidden = !show;
    cell.el.classList.remove("xhm-last");
    if (!show) { cell.el.classList.remove("xhm-cur", "xhm-fhot"); continue; }
    visible.push(k);
    const v = vals[k];
    cell.fv.innerHTML = esc(k === "temp" ? String(Math.round(v.val)) : fmtPct(v.val)) + "<small>" + esc(v.unit) + "</small>";
    cell.bar.style.width = clampPct(v.bar) + "%";
    const ht = CFG.effects ? heatOfKind(k, v.val) : null;
    cell.el.classList.toggle("xhm-fhot", !!(ht && ht.hot));
  }
  if (EL.five) {
    EL.five.style.gridTemplateColumns = "repeat(" + Math.max(visible.length, 1) + ",1fr)";
    EL.five.hidden = visible.length === 0;
  }
  const focus = visible.indexOf("vram") >= 0 ? "vram" : visible[0];
  const lastKey = visible[visible.length - 1];
  for (const x of METRIC_KEYS) {
    const cell = EL.cells[x];
    if (!cell) continue;
    cell.el.classList.toggle("xhm-cur", x === focus && !cell.el.hidden);
    cell.el.classList.toggle("xhm-last", x === lastKey);
  }
if (vr) {
    EL.vBig.innerHTML = esc(fmtGB(vr.used)) + "<small>/ " + esc(fmtTotalGB(vr.total)) + " GB</small>";
    EL.vSub.textContent = L("可用") + " " + fmtGB(vr.avail) + " GB · " + L("峰值") + " " + fmtGB(S.peaks.vram) + " GB";
    if (EL.vPctN) EL.vPctN.textContent = fmtPct(vr.pct);
  } else {
    EL.vBig.textContent = "--";
    EL.vSub.textContent = "";
    if (EL.vPctN) EL.vPctN.textContent = "--";
  }
  if (EL.vPct) EL.vPct.classList.toggle("xhm-hot", hot);

  const chartOn = !!(vr && vr.pct != null);
  if (EL.chartbox) EL.chartbox.hidden = !chartOn;
  if (chartOn) {
    const dr = drawSpark(vr);
    if (EL.cr) {
      let txt = dr && dr.warnOn
        ? L("虚线 = 85% 警戒") + " " + fmtGB(vr.total * VRAM_HOT) + " GB"
        : (dr ? L("量程") + " " + Math.round(dr.dom.lo) + "–" + Math.round(dr.dom.hi) + "%" : "");
      if (S.hist.length < 8) txt += (txt ? " · " : "") + L("采样中");
      EL.cr.textContent = txt;
    }
  }

  const now = S.hist.length ? S.hist[S.hist.length - 1].t : Date.now();
  const ram = sn && sn.ram;
  const cpu = sn ? sn.cpu : null;
  const util = sn ? sn.util : null;
  const temp = sn ? sn.temp : null;
  const power = sn ? sn.power : null;
  const setTile = (k, on, vHtml, sub, seriesKey, svgW, svgH) => {
    const t = EL.tiles && EL.tiles[k];
    if (!t) return;
    t.el.hidden = !on;
    if (!on) return;
    t.tv.innerHTML = vHtml;
    t.sub.textContent = sub || "";
    const g = sparkPaths(seriesKey, svgW, svgH, 3, 3, 1, now, null);
    applySpark(t.line, t.area, t.dot, g, !!g && (Date.now() - g.lastT <= GAP_MS * 1.6));
    if (t.warn) {
      const thr = TILE_THR[k] || 90;
      const wy = (3 + (1 - Math.min(100, thr) / 100) * (svgH - 6)).toFixed(1);
      t.warn.setAttribute("y1", wy);
      t.warn.setAttribute("y2", wy);
    }
  };
  setTile("ram", !!ram,
    ram ? fmtPct(ram.pct) + "<small>%</small>" : "",
    ram ? (L("已用") + " " + fmtGB(ram.used) + " / " + fmtTotalGB(ram.total) + " GB") : "",
    "ram", 100, 28);
  setTile("cpu", cpu != null,
    cpu != null ? fmtPct(cpu) + "<small>%</small>" : "",
    cpu != null ? (L("峰值") + " " + fmtPct(S.peaks.cpu) + "%") : "",
    "cpu", 100, 28);
  setTile("gpu", util != null,
    util != null ? fmtPct(util) + "<small>%</small>" : "",
    util != null ? (power != null ? L("功耗") + " " + Math.round(power) + " W" : L("峰值") + " " + fmtPct(S.peaks.util) + "%") : "",
    "util", 100, 28);
  setTile("temp", temp != null,
    temp != null ? String(Math.round(temp)) + "<small>°C</small>" : "",
    temp != null ? (L("阈值") + " " + TEMP_HOT + "°C") : "",
    "temp", 100, 28);
  if (EL.tileWrap) EL.tileWrap.hidden = !(ram || cpu != null || util != null || temp != null);
const setRow = (f, txt) => {
    const r = EL.rows && EL.rows[f];
    if (!r) return;
    r.el.hidden = txt == null || txt === "";
    if (!r.el.hidden) r.b.textContent = txt;
  };
  setRow("vram-used", vr ? fmtGB(vr.used) + " / " + fmtTotalGB(vr.total) + " GB" : null);
  setRow("vram-free", vr ? fmtGB(vr.avail) + " GB" : null);
  setRow("vram-peak", vr ? fmtGB(S.peaks.vram) + " GB" : null);
  setRow("vram-torch", vr && vr.torchCache != null ? fmtGB(vr.torchCache) + " GB" : null);
  setRow("vram-reserve", vr && vr.reserveGb != null ? (Math.round(vr.reserveGb * 100) / 100) + " GB" : null);
  setRow("ram-used", ram ? fmtGB(ram.used) + " / " + fmtTotalGB(ram.total) + " GB" : null);
  setRow("ram-free", ram ? fmtGB(ram.avail) + " GB" : null);
  setRow("ram-proc", sn && sn.procUsed != null ? fmtGB(sn.procUsed) + " GB" : null);
  setRow("ram-vmem", sn && sn.vmem ? fmtGB(sn.vmem.used) + " / " + fmtTotalGB(sn.vmem.total) + " GB" : null);
  setRow("gpu-util", util != null ? fmtPct(util) + "%" : null);
  setRow("gpu-temp", temp != null ? Math.round(temp) + " °C" : null);
  setRow("gpu-power", power != null ? Math.round(power) + " W" + (sn && sn.powerLimit != null ? " / " + Math.round(sn.powerLimit) + " W" : "") : null);
  setRow("gpu-card", sn && sn.cardUsed != null && sn.cardTotal != null ? fmtGB(sn.cardUsed) + " / " + fmtTotalGB(sn.cardTotal) + " GB" : null);
  const otherApp = sn && sn.cardUsed != null && vr ? Math.max(0, sn.cardUsed - vr.used) : null;
  setRow("gpu-other", otherApp != null ? fmtGB(otherApp) + " GB" : null);
  if (EL.groups) {
    if (EL.groups.vram) EL.groups.vram.hidden = !vr;
    if (EL.groups.ram) EL.groups.ram.hidden = !ram && !(sn && sn.vmem) && !(sn && sn.procUsed != null);
    if (EL.groups.gpu) EL.groups.gpu.hidden = util == null && temp == null && power == null;
  }

  const parts = [];
  if (sn && sn.vmem) parts.push(L("虚拟内存") + " " + fmtGB(sn.vmem.used) + "/" + fmtTotalGB(sn.vmem.total) + "G");
  if (vr && vr.torchCache != null) parts.push(L("Torch 缓存") + " " + fmtGB(vr.torchCache) + " GB");
  if (vr && vr.reserveGb != null) parts.push(L("预留") + " " + (Math.round(vr.reserveGb * 100) / 100) + " GB");
  if (!parts.length) parts.push(sn && sn.legacy ? L("官方 /system_stats") : "");
  EL.cftL.textContent = parts.filter(Boolean).join(" · ");

  // CPU 分核条（后端 psutil percpu=True；没有就整块隐藏）
  if (EL.cores) {
    const cs = sn && Array.isArray(sn.cores) && sn.cores.length ? sn.cores : null;
    EL.cores.hidden = !cs;
    if (cs) {
      if (EL.coresTitle) EL.coresTitle.textContent = L("CPU 核心");
      if (EL.coresVal) {
        const nums = cs.filter((x) => x != null);
        const mx = nums.length ? Math.max.apply(null, nums) : null;
        EL.coresVal.textContent = cs.length + " " + L("核") + (mx != null ? " · " + L("最高") + " " + fmtPct(mx) + "%" : "");
      }
      if (EL.coresBox) {
        if (EL.coresBox.children.length !== cs.length) {
          let h = "";
          for (let i = 0; i < cs.length; i++) h += '<i class="xhm-corb"></i>';
          EL.coresBox.innerHTML = h;
        }
        for (let i = 0; i < cs.length; i++) {
          const b = EL.coresBox.children[i];
          const c = cs[i] == null ? null : clampPct(cs[i]);
          b.style.height = (c == null ? 8 : Math.max(8, Math.round(c))) + "%";
          const ht = (c != null && CFG.effects) ? heatOfKind("cpu", c) : null;
          b.style.background = rgbOf(ht && ht.hot ? BAR_HOT : (ht && ht.warn ? BAR_WARN : ID_OF.cpu));
          b.style.opacity = c == null ? "0.25" : (0.45 + 0.55 * c / 100).toFixed(2);
          b.title = (i + 1) + " · " + (c == null ? "--" : fmtPct(c) + "%");
        }
      }
    }
  }

  // 磁盘（2026-12-23 强化动态效果）：大号读/写读数 + 近 60 秒读写双线曲线 + 各固定盘剩余空间条
  if (EL.disks) {
    const dsk = sn && sn.disks;
    const vols = dsk && Array.isArray(dsk.volumes) && dsk.volumes.length ? dsk.volumes : null;
    const hasIo = !!(dsk && (dsk.readBps != null || dsk.writeBps != null));
    EL.disks.hidden = !vols && !hasIo;
    if (!EL.disks.hidden) {
      if (EL.dkTitle) EL.dkTitle.textContent = L("磁盘");
      const rp = speedParts(dsk ? dsk.readBps : null);
      const wp = speedParts(dsk ? dsk.writeBps : null);
      const setBig = (box, p) => {
        if (!box) return;
        const n = box.querySelector(".xhm-dkn");
        const u = box.querySelector(".xhm-dku");
        if (n) n.textContent = p.n;
        if (u) u.textContent = p.u;
      };
      setBig(EL.dkRead, rp);
      setBig(EL.dkWrite, wp);
      // 双线曲线：读/写共用「0 ~ niceCeil(最大样本)」量程，至少 1 MB/s，避免静止时量程塌成 0
      const rr = seriesRuns("dread"), wr = seriesRuns("dwrite");
      let mx = 0;
      for (const run of rr) for (const p of run) if (p.v > mx) mx = p.v;
      for (const run of wr) for (const p of run) if (p.v > mx) mx = p.v;
      const hi = niceCeil(Math.max(mx / 1048576, 1)) * 1048576;
      const dom = { lo: 0, hi };
      const nowMs = S.hist.length ? S.hist[S.hist.length - 1].t : Date.now();
      const gr = sparkPaths("dread", 432, 62, 4, 4, 2, nowMs, dom);
      const gw = sparkPaths("dwrite", 432, 62, 4, 4, 2, nowMs, dom);
      applySpark(EL.dkLineR, null, EL.dkDotR, gr, !!gr && (Date.now() - gr.lastT <= GAP_MS * 1.6));
      applySpark(EL.dkLineW, null, EL.dkDotW, gw, !!gw && (Date.now() - gw.lastT <= GAP_MS * 1.6));
      if (EL.dkInfo) {
        EL.dkInfo.textContent = L("磁盘 · 近 60 秒") + " · " + L("量程") + " 0–" + fmtSpeed(hi);
      }
      if (EL.dkList) {
        EL.dkList.hidden = !vols;
        if (vols) {
          if (EL.dkList.children.length !== vols.length) {
            let h = "";
            for (let i = 0; i < vols.length; i++) {
              h += '<div class="xhm-dkrow"><span class="xhm-dkdev"></span><span class="xhm-dkbar"><i></i></span><span class="xhm-dkval"></span></div>';
            }
            EL.dkList.innerHTML = h;
          }
          for (let i = 0; i < vols.length; i++) {
            const v = vols[i];
            const rowEl = EL.dkList.children[i];
            if (!rowEl || rowEl.children.length < 3) continue;
            const devEl = rowEl.children[0];
            const barEl = rowEl.children[1].firstElementChild;
            const valEl = rowEl.children[2];
            devEl.textContent = v.dev || "?";
            const pct = clampPct(v.pct);
            if (barEl) barEl.style.width = pct + "%";
            const lowFree = v.total > 0 && (v.free / v.total) * 100 < 10;
            rowEl.classList.toggle("xhm-dkwarn", lowFree);
            valEl.textContent = L("可用") + " " + fmtGB(v.free) + " GB · " + fmtPct(pct) + "%";
            rowEl.title = (v.dev || "") + " · " + L("已用") + " " + fmtGB(v.used) + " / " + fmtTotalGB(v.total) + " GB";
          }
        }
      }
    }
  }
  updateAge();
}
function updateAge() {
  if (!EL.pop || !EL.age) return;
  const last = S.lastOk || 0;
  const nowMs = Date.now();
  const age = last ? Math.max(0, Math.round((nowMs - last) / 1000)) : 0;
  const stale = !last || (nowMs - last) > REFRESH_MS * 2.6;
  EL.age.textContent = !last ? L("尚无数据")
    : stale ? L("已 {n} 秒未更新").replace("{n}", age)
    : age <= 1 ? L("刚刚更新") : L("更新于 {n} 秒前").replace("{n}", age);
  EL.age.classList.toggle("xhm-age-stale", stale);
  EL.pop.classList.toggle("xhm-stale", stale && !!S.snap);
}
function startAgeTick() {
  stopAgeTick();
  S.ageTimer = setInterval(() => {
    if (!S.popOpen) { stopAgeTick(); return; }
    updateAge();
  }, 1000);
}
function stopAgeTick() {
  if (S.ageTimer) { clearInterval(S.ageTimer); S.ageTimer = null; }
}

function repaint() {
  try { paintUnit(false); paintUnit(true); paintPop(); placeFloat(); } catch (e) { /* never break the app */ }
}
// ── Popover control ──
function clearHoverTimer() {
  if (S.hoverTimer) { clearTimeout(S.hoverTimer); S.hoverTimer = null; }
}
function clearCloseTimer() {
  if (S.closeTimer) { clearTimeout(S.closeTimer); S.closeTimer = null; }
}
function scheduleClose() {
  clearCloseTimer();
  if (S.popPinned) return;
  S.closeTimer = setTimeout(() => { S.closeTimer = null; if (!S.popPinned) closePop(true); }, 260);
}
function positionPop() {
  if (!S.popOpen || !EL.pop) return;
  const a = S.anchor && S.anchor.getBoundingClientRect ? S.anchor.getBoundingClientRect() : null;
  const vw = window.innerWidth, vh = window.innerHeight;
  const pw = EL.pop.offsetWidth || 468, ph = EL.pop.offsetHeight || 520;
  let left = 8, top = 8;
  if (a) {
    left = a.right - pw;
    top = a.bottom + 8;
    if (top + ph > vh - 8) top = a.top - ph - 8;
  }
  left = Math.max(8, Math.min(left, vw - pw - 8));
  top = Math.max(8, Math.min(top, vh - ph - 8));
  EL.pop.style.left = left + "px";
  EL.pop.style.top = top + "px";
}
function openPop(pinned, anchor) {
  if (!EL.pop || !CFG.enabled || CFG.position === POS_OFF) return;
  clearHoverTimer();
  clearCloseTimer();
  S.popPinned = !!pinned;
  S.anchor = anchor || ((CFG.position === POS_FLOAT || CFG.position === POS_FLOAT_TL) ? EL.float : EL.pill);
  S.popOpen = true;
  paintPop();
  EL.pop.classList.add("xhm-show");
  positionPop();
  startAgeTick();
  paintUnit(true);
}
function closePop(force) {
  clearCloseTimer();
  if (!S.popOpen) return;
  if (S.popPinned && !force) return;
  S.popOpen = false;
  S.popPinned = false;
  stopAgeTick();
  if (EL.pop) EL.pop.classList.remove("xhm-show");
  if (EL.float) EL.float.classList.toggle("xhm-lit", !!(CFG.effects && S.running));
}
function togglePinned(anchor) {
  clearHoverTimer();
  clearCloseTimer();
  if (S.popOpen && S.popPinned) { closePop(true); return; }
  openPop(true, anchor);
}
function resetPeaks() {
  const sn = S.snap;
  S.peaks = {
    vram: sn && sn.vram ? sn.vram.used : 0,
    ram: sn && sn.ram ? sn.ram.used : 0,
    cpu: sn && sn.cpu != null ? sn.cpu : 0,
    util: sn && sn.util != null ? sn.util : 0,
    temp: sn && sn.temp != null ? sn.temp : 0,
    vmem: sn && sn.vmem && sn.vmem.pct != null ? sn.vmem.pct : 0,
  };
  S.hist = [];
  if (sn && (sn.vram || sn.ram || sn.cpu != null || sn.util != null || sn.temp != null || sn.vmem)) {
    S.hist.push({
      t: sn.ts || Date.now(),
      vram: sn.vram ? sn.vram.pct : null,
      ram: sn.ram ? sn.ram.pct : null,
      cpu: sn.cpu,
      util: sn.util,
      temp: sn.temp,
      vmem: sn.vmem ? sn.vmem.pct : null,
    });
  }
  repaint();
}

function hideMonitor() {
  CFG.enabled = false;
  rawSet(`${NS}.enabled`, false);
  applyVisibility();
}
function applyVisibility() {
  const on = !!CFG.enabled;
  const pos = CFG.position;
  const top = on && pos === POS_TOP;
  const flt = on && (pos === POS_FLOAT || pos === POS_FLOAT_TL);
  if (EL.pillHost) EL.pillHost.classList.toggle("xhm-hidden", !top);
  if (EL.float) {
    EL.float.classList.toggle("xhm-hidden", !flt);
    EL.float.classList.toggle("xhm-float-tl", pos === POS_FLOAT_TL);
  }
  closePop(true);
  if (on && pos !== POS_OFF) startPoll(); else stopPoll();
  placeFloat();
  watchFloatRail();
  repaint();
}
function mountPill() {
  if (EL.pillHost && EL.pillHost.parentNode) return true;
  const sg = app.menu && app.menu.settingsGroup && app.menu.settingsGroup.element;
  if (!sg) {
    if ((mountPill._t || 0) < 40) {
      mountPill._t = (mountPill._t || 0) + 1;
      setTimeout(mountPill, 250);
    }
    return false;
  }
  mountPill._t = 0;
  sg.before(EL.pillHost);
  return true;
}
app.registerExtension({
  name: "XH.SysMon",
  async setup() {
    injectCSS();
    loadCFG();
    buildPill();
    buildFloat();
    buildPop();
    exposeDefs();
    registerOfficial();
    mountPill();
    applyVisibility();
    if (!bindRunEvents()) {
      let n = 0;
      const iv = setInterval(() => {
        if (bindRunEvents() || ++n > 40) clearInterval(iv);
      }, 250);
    }
    window.addEventListener("xh-theme-preset-change", () => {
      repaint();
      if (S.popOpen) positionPop();
    });
    window.addEventListener("resize", () => { placeFloat(); if (S.popOpen) positionPop(); });
    window.addEventListener("scroll", () => { if (S.popOpen) positionPop(); }, true);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && wantPoll()) poke();
    });
    document.addEventListener("pointerdown", (e) => {
      if (!S.popOpen) return;
      const t = e.target;
      if (EL.pop && EL.pop.contains(t)) return;
      if (EL.pill && EL.pill.contains(t)) return;
      if (EL.float && EL.float.contains(t)) return;
      closePop(true);
    }, true);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && S.popOpen) closePop(true);
    });
    onPanelLang(() => {
      rebuildPop();
      repaint();
      if (S.popOpen) positionPop();
    });
  },
});










