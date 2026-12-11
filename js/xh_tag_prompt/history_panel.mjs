// XiaoHei-标签提示词 · 历史记录弹层（2026-12-11）
// 点按钮排上的「历史」在下面（空间不够就翻到上面）弹一块列表：
//   第 1 行 = 当前内容，其余 = 过去版本（最近的在上）；点任意一行立刻回到那一版。
// 🔴 定位照 js/xh_lorastack.js 的教训：先量上下各剩多少空间再决定朝哪开，
//    高度收成「行高整数倍」，绝不出现半行 / 只露一个头。
// 🔴 ComfyUI 禁用 window.confirm：清空历史用「再点一次确认」，不弹原生窗。
import { formatSnapTime, snapSummary, kindLabel } from "./history.mjs";

const CSS_ID = "xh-tag-hist-css";
const CSS = `
.xh-tagh{position:fixed;z-index:11060;display:flex;flex-direction:column;overflow:hidden;
  background:var(--secondary,#262729);color:var(--foreground,#fff);
  border:1px solid var(--border,#494a50);border-radius:8px;
  box-shadow:0 16px 44px rgba(0,0,0,.5);font:12px var(--font-family,sans-serif)}
.xh-tagh-h{flex:none;display:flex;align-items:center;gap:8px;padding:7px 10px;
  border-bottom:1px solid var(--border,#494a50)}
.xh-tagh-h .ttl{font-weight:600;font-size:11.5px}
.xh-tagh-h .cnt{font-size:11px;opacity:.62}
.xh-tagh-h .clr{margin-left:auto;font-size:11px;opacity:.7;cursor:pointer;padding:1px 4px;border-radius:4px}
.xh-tagh-h .clr:hover{opacity:1;background:color-mix(in srgb,var(--xh-primary,#E8A33C) 20%,transparent)}
.xh-tagh-h .clr.arm{color:var(--xh-primary,#E8A33C);opacity:1}
.xh-tagh-l{flex:1 1 auto;min-height:0;overflow:auto;overflow-x:hidden}
.xh-tagh-r{display:flex;align-items:center;gap:8px;padding:0 10px;height:30px;cursor:pointer;
  border-bottom:1px solid color-mix(in srgb,var(--border,#494a50) 55%,transparent);box-sizing:border-box}
.xh-tagh-r:last-child{border-bottom:0}
.xh-tagh-r:hover{background:color-mix(in srgb,var(--xh-primary,#E8A33C) 15%,transparent)}
.xh-tagh-r.cur{background:color-mix(in srgb,var(--xh-primary,#E8A33C) 10%,transparent);cursor:default}
.xh-tagh-r.cur:hover{background:color-mix(in srgb,var(--xh-primary,#E8A33C) 10%,transparent)}
.xh-tagh-r .bar{flex:none;width:2px;height:14px;border-radius:1px;background:transparent}
.xh-tagh-r.cur .bar{background:var(--xh-primary,#E8A33C)}
.xh-tagh-r .tm{flex:none;width:58px;font-size:11px;opacity:.62;
  font-variant-numeric:tabular-nums;white-space:nowrap}
.xh-tagh-r .tx{flex:1 1 auto;min-width:0;font-size:11.5px;white-space:nowrap;overflow:hidden;
  text-overflow:ellipsis}
.xh-tagh-r .tx.empty{opacity:.5}
.xh-tagh-r .n{flex:none;width:34px;text-align:right;font-size:11px;opacity:.55;
  font-variant-numeric:tabular-nums}
.xh-tagh-r .k{flex:none;font-size:10px;opacity:.6;border:1px solid color-mix(in srgb,var(--border,#494a50) 80%,transparent);
  border-radius:4px;padding:0 5px;line-height:15px;white-space:nowrap}
.xh-tagh-r .tag{flex:none;font-size:10.5px;color:var(--xh-primary,#E8A33C);
  border:1px solid color-mix(in srgb,var(--xh-primary,#E8A33C) 55%,transparent);
  border-radius:4px;padding:0 5px;line-height:15px}
.xh-tagh-f{flex:none;display:flex;align-items:center;gap:8px;padding:0 10px;
  height:28px;box-sizing:border-box;
  border-top:1px solid var(--border,#494a50);font-size:11px;opacity:.62}
.xh-tagh-f .hint{flex:1 1 auto;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.xh-tagh-f .clr{flex:none;margin-left:auto;font-size:11px;opacity:.75;cursor:pointer;
  padding:1px 5px;border-radius:4px;white-space:nowrap}
.xh-tagh-f .clr:hover{opacity:1;background:color-mix(in srgb,var(--border,#494a50) 60%,transparent)}
.xh-tagh-f .clr.arm{color:var(--xh-primary,#E8A33C);opacity:1;
  background:color-mix(in srgb,var(--xh-primary,#E8A33C) 20%,transparent)}
.xh-tagh-f .kbd{flex:none;border:1px solid var(--border,#494a50);border-radius:4px;
  padding:0 5px;line-height:15px;font-size:10.5px;opacity:.9;white-space:nowrap}
`;
function injectCSS() {
  if (document.getElementById(CSS_ID)) return;
  const s = document.createElement("style"); s.id = CSS_ID; s.textContent = CSS;
  document.head.appendChild(s);
}
const L = (zh, en) => (window.XH_LANG === "en" ? en : zh);

let _panel = null, _anchor = null, _node = null, _hist = null, _onPick = null;
let _away = null, _esc = null, _closeOnScroll = null;

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

export function closeHistoryPanel() {
  if (_panel) { try { _panel.remove(); } catch { /* 已没了 */ } }
  _panel = null; _anchor = null; _onPick = null; _hist = null; _node = null;
  if (_away) document.removeEventListener("pointerdown", _away, true);
  if (_esc) document.removeEventListener("keydown", _esc, true);
  if (_closeOnScroll) window.removeEventListener("wheel", _closeOnScroll, true);
  _away = _esc = _closeOnScroll = null;
}
export function historyOpenFor(node) { return !!_panel && _node === node; }

function rowOf(rec) {
  const row = el("div", "xh-tagh-r" + (rec.current ? " cur" : ""));
  row.appendChild(el("span", "bar"));
  row.appendChild(el("span", "tm", formatSnapTime(rec.t, window.XH_LANG)));
  const tx = el("span", "tx");
  const sum = snapSummary(rec.text, 60);
  if (sum) tx.textContent = sum;
  else {
    // 空版本不列在历史里，只有「当前正好是空的」这一种情况会看到 —— 顺手告诉用户怎么找回
    tx.textContent = rec.current
      ? L("（空）· 按 Ctrl+Z 找回上一版", "(empty) · press Ctrl+Z to restore the last version")
      : L("（空）", "(empty)");
    tx.classList.add("empty");
  }
  row.appendChild(tx);
  const kl = kindLabel(rec.kind);
  if (kl) row.appendChild(el("span", "k", kl));
  row.appendChild(el("span", "n", String(rec.text.length)));
  if (rec.current) row.appendChild(el("span", "tag", L("当前", "now")));
  return row;
}

function paint() {
  if (!_panel || !_hist) return;
  const listHost = _panel.querySelector(".xh-tagh-l");
  listHost.innerHTML = "";
  const items = _hist.list();
  for (const rec of items) {
    const row = rowOf(rec);
    if (!rec.current) {
      row.title = L("点这一行立刻回到这一版", "Click to restore this version");
      row.addEventListener("click", () => {
        // 先把框里未落盘的编辑交给 pick 记一笔（不丢），再挪指针
        const cur = _node?._xhTagRoot?.field?.getValue?.();
        const text = _hist.pick(rec.index, cur);
        // 🔴 先取回调再关面板：closeHistoryPanel() 会把 _onPick 一起置空，
        //    顺序反了就等于「页面关了、字没灌回去」（2026-12-11 真机抓到的 bug）。
        const cb = _onPick;
        closeHistoryPanel();
        if (text != null) cb?.(text);
      });
    }
    listHost.appendChild(row);
  }
  const cnt = _panel.querySelector(".cnt");
  if (cnt) cnt.textContent = L(`· ${items.length} 条 · 最多 50`, `· ${items.length} · max 50`);
}

export function openHistoryPanel({ anchor, node, hist, onPick }) {
  closeHistoryPanel();
  injectCSS();
  _anchor = anchor; _node = node; _hist = hist; _onPick = onPick || null;

  const panel = el("div", "xh-tagh");
  const head = el("div", "xh-tagh-h");
  head.append(el("span", "ttl", L("历史记录", "History")), el("span", "cnt", ""));
  const body = el("div", "xh-tagh-l");
  // 清空历史放在脚注最右（原来在标题栏右上角，和关闭位挨着，误触两次就真清了）
  const clr = el("span", "clr", L("清空历史", "Clear history"));
  let armed = false, armTimer = null;
  clr.addEventListener("click", () => {
    if (!armed) {
      armed = true;
      clr.classList.add("arm");
      clr.textContent = L("再点一次确定清空", "Click again to clear");
      armTimer = setTimeout(() => {
        armed = false; clr.classList.remove("arm");
        clr.textContent = L("清空历史", "Clear history");
      }, 3000);
      return;
    }
    clearTimeout(armTimer);
    armed = false; clr.classList.remove("arm");
    clr.textContent = L("清空历史", "Clear history");
    // 清完把框里当前内容留成唯一一条（照 Prompt-Assistant，列表不会变空）
    _hist?.clearAll?.(_node?._xhTagRoot?.field?.getValue?.());
    paint();
  });
  const foot = el("div", "xh-tagh-f");
  foot.append(el("span", "hint", L("点任意一条回到那一版 · 恢复也能再撤销", "Click a row to restore · the restore can be undone")));
  foot.append(clr);
  foot.appendChild(el("span", "kbd", "Ctrl+Z"));
  panel.append(head, body, foot);
  document.body.appendChild(panel);
  _panel = panel;
  paint();

  // ── 定位：先看上下各有多少地方，再决定朝哪开，高度收成行高整数倍 ──────
  const r = anchor.getBoundingClientRect();
  const rowH = 30, headH = 32, footH = 28, BORD = 2;   // BORD = 上下各 1px 边框
  const want = BORD + headH + footH + Math.min(8, _hist.list().length) * rowH;
  const below = window.innerHeight - r.bottom - 10;
  const above = r.top - 10;
  const openUp = below < want && above > below;
  const room = Math.max(120, (openUp ? above : below) - 6);
  let h = Math.min(want, room, 356);
  // 收成整行：底部不留半行，否则最后一行只露一个头
  const listRoom = h - BORD - headH - footH;
  if (listRoom > rowH) h = BORD + headH + footH + Math.max(rowH, Math.floor(listRoom / rowH) * rowH);
  // 宽：跟节点在屏幕上的宽度走（不是按钮宽度 —— 按钮只有 30px，会把脚注挤到换行）。
  const nodeEl = _node?._xhTagRoot?.root;
  const nodeW = nodeEl?.getBoundingClientRect?.().width || 0;
  const w = Math.round(Math.max(340, Math.min(560, nodeW || r.width + 20)));
  panel.style.width = w + "px";
  panel.style.height = Math.round(h) + "px";
  panel.style.left = Math.round(Math.max(8, Math.min(r.left, window.innerWidth - w - 8))) + "px";
  if (openUp) {
    panel.style.bottom = Math.round(window.innerHeight - r.top + 6) + "px";
    panel.style.top = "";
  } else {
    panel.style.top = Math.round(r.bottom + 6) + "px";
    panel.style.bottom = "";
  }

  // 点别处 / Esc / 滚轮滚画布 → 关掉（滚轮不跟着节点跑，免得错位）
  _away = (e) => {
    if (_panel && (_panel.contains(e.target) || e.target === anchor || anchor?.contains?.(e.target))) return;
    closeHistoryPanel();
  };
  _esc = (e) => {
    if (!_panel || e.key !== "Escape") return;
    if (document.querySelector(".xh-tag-ac")) return; // 补全浮层先关
    e.preventDefault(); e.stopPropagation();
    closeHistoryPanel();
  };
  _closeOnScroll = (e) => { if (_panel && !_panel.contains(e.target)) closeHistoryPanel(); };
  setTimeout(() => {
    if (!_panel) return;
    document.addEventListener("pointerdown", _away, true);
    document.addEventListener("keydown", _esc, true);
    window.addEventListener("wheel", _closeOnScroll, true);
  }, 0);
  return panel;
}
