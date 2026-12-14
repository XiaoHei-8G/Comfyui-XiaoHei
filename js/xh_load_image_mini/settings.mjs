// 小黑·轻量加载图片 - the floating gear panel (Outpaint / Sizes / Save
// Image pattern: a themed panel beside the node, dragged by its header, closed
// on an outside click or Esc). It hosts Load Image's OWN resize UI - the mode
// chips (minus Pad), the per-mode controls, and the snap / resample / upscaling
// row - imported verbatim so the two loaders can never drift. The node face
// stays minimal; everything lives here.
//
// 2026-12-11：面板底部原「按键颜色」色块 + 「设为默认色 / 所有 XiaoHei 节点」两颗按钮
// 已删除。原因与 xh_free_vram / xh_numberpick / xh_save_image 同批：家族配色统一走
// 右键「节点配色 → 按键」，齿轮面板再放一个改同一份数据的入口 ⇒ 用户会以为其中一个
// 是坏的；而且那块文案是英文（The accent for this node），中文化也漏。

import { app } from "../../../scripts/app.js";
import { isVueNodes } from "../shared/nodes2.mjs";
import { injectCSS as injectLiCSS, renderGlobalControls } from "../xh_load_image/ui.mjs";
import { buildModePanel } from "../xh_load_image/resize_modes.mjs";
import { applyInlineLabel, applyWHLayout, applyCoverControls } from "../xh_load_image/panel_polish.mjs";
import { buildFoldersSection } from "../xh_load_image/folders.mjs";
import { xhIconHTML, XH_GEAR_SVG } from "../xh_ui_kit.js";
import { BRAND, STATE_PROP, accentOf, readState, writeState } from "./core.mjs";
import { t } from "./i18n.mjs";
import { onLangChanged } from "../xh_ui_kit.js";

// Mode chips, in Load Image's order but WITHOUT Pad (Outpaint owns padding now).
// 按当前语言现取（切语言重开面板就是新语言）。
function modeChips() {
  const L = t();
  return [
    { id: "off",          label: L.modeOff,     title: L.modeOffTip },
    { id: "max_mp",       label: L.modeMaxMp,   title: L.modeMaxMpTip },
    { id: "longest_side", label: L.modeLongest, title: L.modeLongestTip },
    { id: "scale_factor", label: L.modeScale,   title: L.modeScaleTip },
    { id: "fit_inside",   label: L.modeFit,     title: L.modeFitTip },
    { id: "cover",        label: L.modeCover,   title: L.modeCoverTip },
    { id: "match_ratio",  label: L.modeRatio,   title: L.modeRatioTip },
  ];
}
let _panel = null;
let _panelNode = null;
let _onChange = null;
let _panelLangOff = null;   // 面板开着时切语言：重建内容，不换位置

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function injectCSS() {
  if (document.getElementById("xh-lmset-css")) return;
  const s = document.createElement("style");
  s.id = "xh-lmset-css";
  // No backtick / CSS unicode escape inside this literal.
  s.textContent = `
    .pix-lmset { position:fixed; z-index:10010; width:320px; max-width:94vw; background:#1a1a1a;
      border:1px solid #4a4a4a; border-radius:10px; box-shadow:0 18px 50px rgba(0,0,0,0.6);
      color:#d8d8d8; font:12px var(--font-sans, ui-sans-serif, system-ui, sans-serif); overflow:hidden; }
    .pix-lmset-t { display:flex; align-items:center; gap:8px; padding:10px 12px; background:#232323;
      border-bottom:1px solid #333; cursor:grab; user-select:none; color:var(--acc,${BRAND}); }
    .pix-lmset-t .x { margin-left:auto; color:#8a8a8a; cursor:pointer; padding:0 4px; }
    .pix-lmset-t .x:hover { color:#fff; }
    .pix-lmset-b { padding:12px; display:flex; flex-direction:column; gap:12px; max-height:66vh; overflow-y:auto; }
    .pix-lmset-lab { font-size:12px; color:#9a9a9a; }
    /* Host the reused Load Image body on a .pix-li-root so its Image-Resize
       design-language overrides apply exactly as they do on the real node. */
    .pix-lmset-resize.pix-li-root { background:transparent; padding:0; display:flex;
      flex-direction:column; gap:9px; }
    /* 7 mode chips: flex-wrap so they fill each row (4 + 3) with no trailing
       gap, rather than a fixed 4-col grid that leaves an empty cell. */
    .pix-lmset-chips { display:flex; flex-wrap:wrap; gap:5px; }
    .pix-lmset-chips > .pix-li-chip { flex:1 1 64px; min-width:64px; box-sizing:border-box; }
    .pix-lmset-acc { display:flex; align-items:center; gap:10px; }
    .pix-lmset-sw { width:30px; height:22px; border-radius:5px; border:1px solid #555; cursor:pointer; flex:none; }
    .pix-lmset-sw:hover { border-color:#fff; }
    .pix-lmset-f { display:flex; gap:8px; align-items:center; padding:10px 12px; border-top:1px solid #333; background:#1f1f1f; }
    .pix-lmset-btn { border:1px solid #444; background:rgba(255,255,255,0.04); color:#d8d8d8; border-radius:5px;
      padding:6px 12px; font:12px var(--font-sans, ui-sans-serif, system-ui, sans-serif); cursor:pointer; }
    .pix-lmset-btn:hover { border-color:var(--acc,${BRAND}); color:#fff; }
    .pix-lmset-push { margin-left:auto; }
  `;
  document.head.appendChild(s);
}

function getNodeScreenRect(node) {
  if (isVueNodes() && node && node.id != null) {
    const e = document.querySelector(`[data-node-id="${node.id}"]`);
    if (e) return e.getBoundingClientRect();
  }
  const c = app.canvas;
  const ds = c && c.ds;
  const cv = c && c.canvas;
  if (!ds || !cv || !node?.pos || !node?.size) return null;
  const cr = cv.getBoundingClientRect();
  const titleH = window.LiteGraph?.NODE_TITLE_HEIGHT || 30;
  const sc = ds.scale || 1;
  const off = ds.offset || [0, 0];
  const left = cr.left + (node.pos[0] + off[0]) * sc;
  const top = cr.top + (node.pos[1] - titleH + off[1]) * sc;
  return { left, top, right: left + node.size[0] * sc, bottom: top + (node.size[1] + titleH) * sc };
}

function placeBeside(panel, rect) {
  const vw = window.innerWidth, vh = window.innerHeight;
  const mw = panel.offsetWidth, mh = panel.offsetHeight;
  const gap = 12, pad = 8;
  if (!rect) {
    panel.style.left = Math.max(pad, (vw - mw) / 2) + "px";
    panel.style.top = Math.max(pad, (vh - mh) / 2) + "px";
    return;
  }
  let left = rect.right + gap;
  if (left + mw > vw - pad) left = rect.left - gap - mw;
  if (left < pad) left = Math.max(pad, vw - mw - pad);
  let top = rect.top;
  if (top + mh > vh - pad) top = vh - mh - pad;
  if (top < pad) top = pad;
  panel.style.left = left + "px";
  panel.style.top = top + "px";
}

function makeDraggable(panel, handle) {
  handle.addEventListener("pointerdown", (e) => {
    if (e.target.closest(".x")) return;
    e.preventDefault();
    const r = panel.getBoundingClientRect();
    const ox = e.clientX - r.left, oy = e.clientY - r.top;
    // Both defences against a LOST pointerup (convention #20, the same pair as
    // js/shared/node_panel.mjs): when the release never arrives (pointer left
    // the window, capture taken) the panel followed the cursor until a click.
    try { handle.setPointerCapture(e.pointerId); } catch { /* not fatal */ }
    let done = false;
    const move = (ev) => {
      if (!panel.isConnected) return up();
      if (!(ev.buttons & 1)) return up(); // we missed the release
      panel.style.left = Math.max(0, Math.min(window.innerWidth - panel.offsetWidth, ev.clientX - ox)) + "px";
      panel.style.top = Math.max(0, Math.min(window.innerHeight - panel.offsetHeight, ev.clientY - oy)) + "px";
    };
    const up = () => {
      if (done) return; // idempotent: the guard above can call this too
      done = true;
      try { handle.releasePointerCapture(e.pointerId); } catch { /* already gone */ }
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
      handle.removeEventListener("lostpointercapture", up);
    };
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
    handle.addEventListener("lostpointercapture", up);
  });
}

function outsideClose(e) {
  if (!_panel) return;
  if (_panel.contains(e.target)) return;
  // The reused resize UI opens its own popups (resample, ratio colour, etc.) and
  // the accent picker - clicks inside those must not close the panel.
  if (e.target.closest?.(".xh-cp-popup, .xh-cp-modal-backdrop, .pix-li-rs-popup, .pix-li-popup")) return;
  closeMiniSettings();
}
function escClose(e) {
  if (e.key === "Escape" && _panel) {
    if (document.querySelector(".xh-cp-popup, .xh-cp-modal-backdrop, .pix-li-rs-popup, .pix-li-popup")) return;
    e.stopPropagation();
    closeMiniSettings();
  }
}

export function closeMiniSettings() {
  try { _panelLangOff?.(); } catch (_e) { /* 已解绑 */ }
  _panelLangOff = null;
  if (_panel) { try { _panel.remove(); } catch (_e) { /* already gone */ } }
  _panel = null;
  _panelNode = null;
  _onChange = null;
  document.removeEventListener("pointerdown", outsideClose, true);
  document.removeEventListener("keydown", escClose, true);
}

export function closeMiniSettingsFor(node) {
  if (_panelNode === node) closeMiniSettings();
}

// ctx = { onChange() } - onChange refreshes the node face (cards + accent).
export function openMiniSettings(node, ctx) {
  closeMiniSettings(); // single-open guard
  injectLiCSS();        // the shared .pix-li-* control styles
  injectCSS();
  _onChange = ctx?.onChange || null;
  _panelNode = node;

  const fire = () => { _onChange?.(); };

  const panel = el("div", "pix-lmset");
  // --acc colours the panel's own parts; the reused Load Image resize controls
  // read --pix-acc, and a panel on <body> inherits neither from the node.
  const paintAccent = (a) => { panel.style.setProperty("--acc", a); panel.style.setProperty("--pix-acc", a); };
  paintAccent(accentOf(node));

  const title = el("div", "pix-lmset-t");
  const gi = el("span", null, "");
  gi.innerHTML = XH_GEAR_SVG;
  gi.style.cssText = "display:inline-flex;width:15px;height:15px;align-items:center;justify-content:center;margin-right:6px;";
  const titleText = el("span", null, t().gearPanelTitle);
  title.append(gi, titleText);
  const x = el("span", "x", "");
  x.innerHTML = xhIconHTML("关闭", { size: 12, color: "current" });
  x.title = t().close;
  x.addEventListener("click", closeMiniSettings);
  title.appendChild(x);

  const body = el("div", "pix-lmset-b");
  const foot = el("div", "pix-lmset-f");

  function renderBody() {
    body.innerHTML = "";
    const state = readState(node);

    // Host the reused Load Image body pieces under a .pix-li-root so the
    // Image-Resize design-language overrides apply.
    const resize = el("div", "pix-lmset-resize pix-li-root");

    // ── mode chips (no Pad) ──
    const chips = el("div", "pix-lmset-chips");
    for (const c of modeChips()) {
      const chip = el("div", "pix-li-chip" + (state.mode === c.id ? " active" : ""), c.label);
      chip.title = c.title;
      chip.addEventListener("click", () => {
        if (readState(node).mode === c.id) return;
        writeState(node, { ...readState(node), mode: c.id });
        renderBody();   // structural change - rebuild the mode panel
        fire();
      });
      chips.appendChild(chip);
    }
    resize.appendChild(chips);

    // ── per-mode panel (imported from Load Image) ──
    // Input dims for the cover/fit preview - from node.imgs OR the fetched
    // preview image (restored-workflow case), matching the node face's
    // currentImage() so the preview isn't blank on a restored node.
    const srcImg = node.imgs?.[0]?.naturalWidth ? node.imgs[0]
      : (node._pixLmPreviewImgEl?.naturalWidth ? node._pixLmPreviewImgEl : null);
    const live = srcImg ? { w: srcImg.naturalWidth, h: srcImg.naturalHeight } : null;
    // onChange is NON-destructive: refresh the face only, never rebuild the
    // panel (or a focused numeric input would be destroyed mid-edit - Load
    // Image Pattern #5).
    const panelEl = buildModePanel(state.mode, node, state, writeState, () => fire(),
      STATE_PROP, { previewMaxW: 148, previewMaxH: 100, cropOnly: true, inputDims: live, oneLine: true });
    if (panelEl) {
      applyInlineLabel(panelEl, state.mode);
      if (state.mode === "fit_inside" || state.mode === "cover") applyWHLayout(panelEl);
      if (state.mode === "cover") applyCoverControls(node, panelEl, readState, writeState, () => fire());
      panelEl.querySelector(".pix-li-panel-label")?.remove();
      resize.appendChild(panelEl);
    }

    // ── snap / resample / upscaling (imported from Load Image) ──
    resize.appendChild(renderGlobalControls(node, state, writeState, () => fire()));

    body.appendChild(resize);

    // ── your own picture folders (shared with Load Image; per person) ──
    body.appendChild(buildFoldersSection());
  }

  renderBody();

  // ── footer ──
  const done = el("button", "pix-lmset-btn pix-lmset-push", t().done);
  done.addEventListener("click", closeMiniSettings);
  foot.append(done);

  panel.append(title, body, foot);
  document.body.appendChild(panel);

  // 切中英文：面板开着就原地换字（重建 body，保留拖动位置）
  try { _panelLangOff?.(); } catch (_e) { /* 旧监听已没了 */ }
  _panelLangOff = onLangChanged(() => {
    if (_panel !== panel) return;
    titleText.textContent = t().gearPanelTitle;
    done.textContent = t().done;
    x.title = t().close;
    renderBody();
  }, { tag: "XiaoHei.LoadImageMini.Settings.Lang" });

  placeBeside(panel, getNodeScreenRect(node));
  makeDraggable(panel, title);

  setTimeout(() => {
    if (!_panel) return;
    document.addEventListener("pointerdown", outsideClose, true);
    document.addEventListener("keydown", escClose, true);
  }, 0);
  _panel = panel;
}
