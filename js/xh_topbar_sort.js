//  XiaoHei 家族 · 顶栏按钮顺序统一器（2026-12-23）
// ══════════════════════════════════════════════════════════════════════
//  背景：5 个顶栏元素（4 颗按钮组 + 显存/内存监控块）各自轮询 app.menu.settingsGroup
//    出现后调 `settingsGroupEl.before(自己的元素)`。往同一个位置反复 insertBefore 时，
//    后插入的紧贴设置齿轮、先插入的被往外挤 ⇒ 最终顺序 = 各脚本挂载完成时间倒序，
//    谁先挂完不固定，监控块又会插在按钮中间把按钮劈成两半（用户 2026-12-23 反馈）。
//  做法：等 settingsGroup 出现后给它父容器挂 MutationObserver，只要自家元素顺序
//    偏离期望就重排（已对齐就什么都不做，不会自激）。
//  期望顺序（左 → 右）：
//     ① 显存/内存监控块（.xhm-topgroup，永远最左，不夹在按钮中间）
//     ② 小黑爪印（data-xh-btn="settings"） ③ 帮助 help ④ 工作流 wf ⑤ 模型管理器 modelboard
//     然后才是官方设置齿轮 / 其他插件的按钮。
//  只动自家元素、只占用自家元素原本所在的槽位，不搬动其他插件的元素。
//  零 Python 改动、零依赖。

const { app } = window.comfyAPI.app;

const ORDER = ["hud", "settings", "help", "wf", "modelboard"];

/** 取容器直接子元素里属于 XiaoHei 顶栏的元素，按出期望的 key。 */
function kindOf(el) {
  if (!el || el.nodeType !== 1) return "";
  if (el.classList && el.classList.contains("xhm-topgroup")) return "hud";
  const k = el.dataset && el.dataset.xhBtn;
  if (k && (k === "settings" || k === "help" || k === "wf" || k === "modelboard")) return k;
  return "";
}

function collectOwn(container) {
  const arr = [];
  for (const c of container.children) {
    const k = kindOf(c);
    if (k) arr.push({ el: c, key: k });
  }
  return arr;
}

function sortOwn(container) {
  try {
    const own = collectOwn(container);
    if (own.length < 2) return;
    const desired = own.slice().sort((a, b) => ORDER.indexOf(a.key) - ORDER.indexOf(b.key));
    let same = true;
    for (let i = 0; i < own.length; i++) {
      if (own[i].el !== desired[i].el) { same = false; break; }
    }
    if (same) return;
    // 锚点：最后一个自家元素之后的兄弟（通常是官方设置组）；没有就插到末尾。
    const ownSet = new Set(own.map((x) => x.el));
    const kids = container.children;
    let lastOwnIdx = -1;
    for (let i = 0; i < kids.length; i++) if (ownSet.has(kids[i])) lastOwnIdx = i;
    const anchor = lastOwnIdx >= 0 ? (kids[lastOwnIdx].nextElementSibling || null) : null;
    for (const d of desired) {
      container.insertBefore(d.el, anchor);
    }
  } catch (e) { /* 忽略，绝不影响顶栏可用 */ }
}

(function bootTopbarSort() {
  if (window.__xhTopbarSort) return;
  window.__xhTopbarSort = true;

  let observed = null;
  let mo = null;
  let tries = 0;

  function attach() {
    const sg = app && app.menu && app.menu.settingsGroup && app.menu.settingsGroup.element;
    const container = sg && sg.parentElement;
    if (!container) {
      if (tries++ < 120) setTimeout(attach, 250);
      return;
    }
    if (observed !== container) {
      if (mo) { try { mo.disconnect(); } catch (e) {} }
      observed = container;
      mo = new MutationObserver(() => { sortOwn(container); });
      try { mo.observe(container, { childList: true }); } catch (e) {}
    }
    sortOwn(container);
    // 兜底：头 20 秒内每 500ms 查一次（防止某些挂载点在 observer 之外改 DOM）
    let n = 0;
    const iv = setInterval(() => {
      sortOwn(container);
      if (++n >= 40) clearInterval(iv);
    }, 500);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", attach);
  else attach();
})();
