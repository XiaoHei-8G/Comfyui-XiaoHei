// 小黑·保存图片 — floating right-click settings panel (Run Timer
// pattern: free-floating themed panel beside the node, draggable by its
// header, closes on outside click / Esc). Holds the settings that would
// clutter the node face: JPG quality, workflow embedding, save-on-every-run.

import { readState, writeState } from "./state.mjs";
import { injectCSS, el } from "./ui.mjs";
import { t } from "./i18n.mjs";
import { onLangChanged } from "../xh_ui_kit.js";
import { xhIconHTML } from "../xh_ui_kit.js";
import {
  followNode,
  placeBeside,
  getNodeScreenRect,
  makeDraggable as _makeDraggable,
} from "../shared/node_panel.mjs";

// keep the old call shape (panel, handle) so the call site below is untouched
const makeDraggable = (panel, handle) =>
  _makeDraggable(panel, handle, {
    onUserMove: () => { _userMoved = true; },
    ignoreSelector: ".pix-si-px",
  });

let _panel = null;
let _panelNode = null;
let _onChange = null;
let _userMoved = false; // has the user dragged the panel somewhere deliberately?
let _panelLangOff = null;   // 面板开着时切语言：整套重建，字跟着换

// The panel's placement, its follow-the-node loop and its drag all moved to
// js/shared/node_panel.mjs on 2026-08-10 so Save Video uses the same copy. The
// two bug fixes they carry (the lost-pointerup guard and the subgraph-safe
// getNodeById) are documented there; this file keeps only its own singleton
// state and its own rows.
let _stopFollow = null;

function startFollowing(panel, node) {
  _stopFollow = followNode(panel, node, {
    isCurrent: () => _panel === panel,
    isUserMoved: () => _userMoved,
  });
}

function stopFollowing() {
  _stopFollow?.();
  _stopFollow = null;
}

function outsideClose(e) {
  if (!_panel) return;
  if (_panel.contains(e.target)) return;
  if (e.target.closest?.(".xh-cp-popup, .xh-cp-modal-backdrop")) return;  // the colour picker
  closeSettingsPanel();
}
function escClose(e) {
  if (e.key === "Escape" && _panel) {
    e.stopPropagation();
    closeSettingsPanel();
  }
}

export function closeSettingsPanel() {
  try { _panelLangOff?.(); } catch (_e) { /* 已解绑 */ }
  _panelLangOff = null;
  stopFollowing();
  if (_panel) {
    try {
      _panel.remove();
    } catch {}
  }
  _panel = null;
  _panelNode = null;
  _onChange = null;
  // Reset on CLOSE, not on open: resetting on open would make one dragged
  // panel teach the next one to sit still where the node is not.
  _userMoved = false;
  document.removeEventListener("pointerdown", outsideClose, true);
  document.removeEventListener("keydown", escClose, true);
}

// onRemoved hook: only close the panel when it belongs to the deleted node.
export function closeSettingsPanelFor(node) {
  if (_panelNode === node) closeSettingsPanel();
}

function switchRow(node, key, label, sub) {
  const row = el("div", "pix-si-prow");
  const sw = el("span", "pix-si-sw" + (readState(node)[key] ? " on" : ""));
  sw.setAttribute("role", "switch");
  sw.setAttribute("aria-checked", String(!!readState(node)[key]));
  sw.tabIndex = 0;
  const toggle = () => {
    const st = readState(node);
    st[key] = !st[key];
    writeState(node, st);
    sw.classList.toggle("on", st[key]);
    sw.setAttribute("aria-checked", String(!!st[key]));
    if (_onChange) _onChange();
  };
  sw.addEventListener("click", toggle);
  sw.addEventListener("keydown", (e) => {
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      toggle();
    }
  });
  const txt = el("div");
  txt.appendChild(el("div", "pix-si-plab", label));
  txt.appendChild(el("div", "pix-si-psub", sub));
  row.appendChild(sw);
  row.appendChild(txt);
  return row;
}

export function openSettingsPanel(node, onChange) {
  closeSettingsPanel();
  injectCSS();
  _onChange = onChange || null;
  const panel = el("div", "pix-si-panel");
  _panel = panel;
  _panelNode = node;

  const head = el("div", "pix-si-phead");
  const headText = el("span", null, t().settingsTitle);
  head.appendChild(headText);
  const x = el("button", "pix-si-px", "");
  x.innerHTML = xhIconHTML("关闭", { size: 12, color: "current" });
  x.type = "button";
  x.onclick = closeSettingsPanel;
  head.appendChild(x);
  panel.appendChild(head);
  makeDraggable(panel, head);

  const body = el("div", "pix-si-pbody");

  // Date style — what the + Date chip inserts (regional order)
  const dWrap = el("div");
  const dRow = el("div", "pix-si-prow");
  dRow.appendChild(el("span", "pix-si-plab", t().dateStyle));
  const dSeg = el("div", "pix-si-seg");
  const styles = ["yyyy-MM-dd", "dd-MM-yyyy", "MM-dd-yyyy"];
  const dBtns = styles.map((fmt) => {
    const b = el("button", null, fmt);
    b.type = "button";
    b.style.fontSize = "11px";
    b.style.padding = "4px 8px";
    b.classList.toggle("on", (readState(node).dateStyle || "yyyy-MM-dd") === fmt);
    b.addEventListener("click", () => {
      const st = readState(node);
      st.dateStyle = fmt;
      writeState(node, st);
      dBtns.forEach((x) => x.classList.toggle("on", x === b));
      if (_onChange) _onChange();
    });
    dSeg.appendChild(b);
    return b;
  });
  dRow.appendChild(dSeg);
  dWrap.appendChild(dRow);
  dWrap.appendChild(el("div", "pix-si-psub", t().dateStyleHint));
  body.appendChild(dWrap);

  // Counter digits — %counter% zero-padding
  const cWrap = el("div");
  const cRow = el("div", "pix-si-prow");
  cRow.appendChild(el("span", "pix-si-plab", t().counterDigits));
  const cSl = el("input", "pix-si-qsl");
  cSl.type = "range";
  cSl.min = "1";
  cSl.max = "8";
  cSl.step = "1";
  cSl.value = String(readState(node).counterDigits ?? 3);
  const cVal = el("span", "pix-si-qval", "0".repeat(parseInt(cSl.value, 10) || 3) );
  cVal.style.minWidth = "58px";
  cSl.addEventListener("input", () => {
    const n = Math.max(1, Math.min(8, parseInt(cSl.value, 10) || 3));
    cVal.textContent = "0".repeat(n);
    const st = readState(node);
    st.counterDigits = n;
    writeState(node, st);
    if (_onChange) _onChange();
  });
  cRow.appendChild(cSl);
  cRow.appendChild(cVal);
  cWrap.appendChild(cRow);
  cWrap.appendChild(el("div", "pix-si-psub", t().counterDigitsHint));
  body.appendChild(cWrap);

  // JPG / WebP quality (one slider - both are lossy, and nobody wants two)
  const qWrap = el("div");
  const qRow = el("div", "pix-si-prow");
  qRow.appendChild(el("span", "pix-si-plab", t().quality));
  const qSl = el("input", "pix-si-qsl");
  qSl.type = "range";
  qSl.min = "1";
  qSl.max = "100";
  qSl.step = "1";
  qSl.value = String(readState(node).quality ?? 100);
  const qVal = el("span", "pix-si-qval", qSl.value);
  qSl.addEventListener("input", () => {
    qVal.textContent = qSl.value;
    const st = readState(node);
    st.quality = Math.max(1, Math.min(100, parseInt(qSl.value, 10) || 100));
    writeState(node, st);
    if (_onChange) _onChange();
  });
  qRow.appendChild(qSl);
  qRow.appendChild(qVal);
  qWrap.appendChild(qRow);
  qWrap.appendChild(el("div", "pix-si-psub", t().qualityHint));
  body.appendChild(qWrap);

  body.appendChild(
    switchRow(
      node,
      "webpLossless",
      t().webpLossless,
      t().webpLosslessHint
    )
  );

  body.appendChild(
    switchRow(
      node,
      "print300",
      t().print300,
      t().print300Hint
    )
  );

  body.appendChild(
    switchRow(
      node,
      "embedWorkflow",
      t().embedWorkflow,
      t().embedWorkflowHint
    )
  );

  body.appendChild(
    switchRow(
      node,
      "civitaiMeta",
      t().civitai,
      t().civitaiHint
    )
  );

  body.appendChild(
    switchRow(
      node,
      "inputSubfolders",
      t().keepFolders,
      t().keepFoldersHint
    )
  );

  body.appendChild(
    switchRow(
      node,
      "hideBarWhenFolded",
      t().hideBarFolded,
      t().hideBarFoldedHint
    )
  );

  // ── which buttons the node face shows ──
  // Asked for directly: Open Folder is not useful on every system, and someone
  // who only saves PNG + WebP does not want a JPG button in the way.
  const bWrap = el("div");
  bWrap.appendChild(el("div", "pix-si-plab", t().buttonsOnNode));
  bWrap.appendChild(
    el("div", "pix-si-psub", t().buttonsOnNodeHint)
  );
  const BTNS = [
    ["showOpen", t().open],
    ["showCopy", t().copy],
    ["showFolder", t().folder],
    ["showPng", "PNG"],
    ["showWebp", "WebP"],
    ["showJpg", "JPG"],
  ];
  const grid = el("div", "pix-si-bgrid");
  const chips = [];
  for (const [key, label] of BTNS) {
    const c = el("button", "pix-si-bchip", label);
    c.type = "button";
    c.classList.toggle("on", readState(node)[key] !== false);
    c.title = t().showBtn(label);
    c.addEventListener("click", () => {
      const st = readState(node);
      const next = st[key] === false; // clicking an OFF chip turns it back on
      // Never let the last format be switched off: the face would have no way
      // to change format at all. Same rule the face's visibleFormats() keeps.
      const fmtKeys = ["showPng", "showJpg", "showWebp"];
      if (!next && fmtKeys.includes(key) && fmtKeys.filter((k) => st[k] !== false).length <= 1) return;
      st[key] = next;
      writeState(node, st);
      c.classList.toggle("on", next);
      if (_onChange) _onChange();
    });
    grid.appendChild(c);
    chips.push(c);
  }
  bWrap.appendChild(grid);
  body.appendChild(bWrap);

  // 2026-12-11：面板底部原「按键颜色」块（shared createAccentSection）已删除。
  // 与 xh_free_vram / xh_numberpick / 轻量加载图片同批：家族配色只保留右键
  // 「节点配色 → 按键」一个入口（改的是同一份 accent，两个入口会让用户以为其中一个坏了），
  // 而且那块文案是英文（Button colour / This node only…），也是中文化漏网。

  panel.appendChild(body);
  document.body.appendChild(panel);

  // 切中英文：把整个面板重建一次（openSettingsPanel 开头会先关掉旧的）。
  // 语言派发用的是回调副本，正在执行中解绑自己是安全的。
  _panelLangOff = onLangChanged(() => {
    if (_panel !== panel) return;
    const cb = _onChange;
    openSettingsPanel(node, cb);
  }, { tag: "XiaoHei.SaveImage.Settings.Lang" });
  placeBeside(panel, getNodeScreenRect(node));
  startFollowing(panel, node);
  const _p = panel;
  setTimeout(() => {
    if (_panel !== _p) return; // closed within the same tick
    document.addEventListener("pointerdown", outsideClose, true);
    document.addEventListener("keydown", escClose, true);
  }, 0);
}
