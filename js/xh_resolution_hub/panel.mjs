// 分辨率 小黑 · 「我的收藏」浮动设置面板
// 交互照搬原尺寸清单的设置面板（齿轮 / 右键「清单设置」/ 选择工具条齿轮打开）：
// 添加、删除、拖动排序、标星推荐、一键常用尺寸、对齐倍数。数据写回总管 state。

import { app } from "/scripts/app.js";
import { isVueNodes } from "../shared/nodes2.mjs";
import { accentOf } from "../shared/index.mjs";
import { xhIconHTML, XH_GEAR_SVG } from "../xh_ui_kit.js";
import {
  readState, writeState, addSize, removeSize, reorderSize, addCommonSizes,
  sanitizePair, isStarredPair, toggleStarAt, MAX_SIZES, SNAP_OPTIONS,
  snapDim, clampDim,
} from "./core.mjs";
import { t } from "./i18n.mjs";

const STAR_SVG = '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4 6.1 20.5l1.2-6.5L2.5 9.4l6.6-.9z"/></svg>';

let _panel = null;
let _panelNode = null;
let _onChange = null;

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function injectCSS() {
  if (document.getElementById("xh-hub-panel-css")) return;
  const s = document.createElement("style");
  s.id = "xh-hub-panel-css";
  s.textContent = `
    .hub-pnl { position:fixed; z-index:10010; width:322px; max-width:94vw; background:#1a1a1a;
      border:1px solid #4a4a4a; border-radius:10px; box-shadow:0 18px 50px rgba(0,0,0,0.6);
      color:#d8d8d8; font:12px var(--font-sans, ui-sans-serif, system-ui, "Microsoft YaHei", sans-serif); overflow:hidden; }
    .hub-pnl-t { display:flex; align-items:center; gap:8px; padding:10px 12px; background:#232323;
      border-bottom:1px solid #333; cursor:grab; user-select:none; color:var(--acc,#E8A33C); }
    .hub-pnl-t .x { margin-left:auto; color:#8a8a8a; cursor:pointer; padding:0 4px; display:inline-flex; }
    .hub-pnl-t .x:hover { color:#fff; }
    .hub-pnl-b { padding:12px; display:flex; flex-direction:column; gap:12px; max-height:62vh; overflow-y:auto; }

    .hub-pnl-add { display:flex; align-items:center; gap:8px; }
    .hub-pnl-add input { flex:1; min-width:0; box-sizing:border-box; background:#161616;
      border:1px solid #4a4a4a; border-radius:6px; color:#fff; text-align:center;
      font:13px var(--font-sans, ui-sans-serif, system-ui, sans-serif); padding:8px 6px; outline:none;
      font-variant-numeric:tabular-nums; }
    .hub-pnl-add input:focus { border-color:var(--acc,#E8A33C); }
    .hub-pnl-add .x { color:#888; flex:0 0 auto; }
    .hub-pnl-addbtn { flex:0 0 auto; background:var(--acc,#E8A33C); color:var(--acc-tx,#1a1a1a); border:0; border-radius:6px;
      padding:9px 14px; font:600 12px var(--font-sans, ui-sans-serif, system-ui, sans-serif); cursor:pointer; }
    .hub-pnl-addbtn:hover { filter:brightness(1.08); }
    .hub-pnl-addbtn:disabled { opacity:.4; cursor:default; filter:none; }

    .hub-pnl-addmsg { font-size:11px; color:var(--acc,#E8A33C); text-align:center;
      opacity:0; max-height:0; overflow:hidden; margin-top:-8px; transition:opacity .12s, max-height .12s, margin-top .12s; }
    .hub-pnl-addmsg.show { opacity:1; max-height:20px; margin-top:0; }
    @keyframes hub-pnl-flash {
      0%   { box-shadow:inset 0 0 0 2px var(--acc,#E8A33C); background:rgba(255,255,255,0.12); }
      100% { box-shadow:inset 0 0 0 0 transparent; background:rgba(255,255,255,0.02); }
    }
    .hub-pnl-row.flash { animation:hub-pnl-flash .75s ease; }

    .hub-pnl-list { background:rgba(0,0,0,0.28); border-radius:6px; padding:4px; display:flex; flex-direction:column; gap:2px; }
    .hub-pnl-row { display:flex; align-items:center; gap:8px; padding:7px 8px; border-radius:5px; color:#cfcfcf;
      background:rgba(255,255,255,0.02); }
    .hub-pnl-row.drop-above { box-shadow:inset 0 2px 0 var(--acc,#E8A33C); }
    .hub-pnl-row.drop-below { box-shadow:inset 0 -2px 0 var(--acc,#E8A33C); }
    .hub-pnl-row .grip { color:#666; cursor:grab; flex:0 0 auto; font-size:13px; line-height:1; }
    .hub-pnl-row .v { flex:1; text-align:center; font-variant-numeric:tabular-nums; }
    .hub-pnl-row .v .orig { color:#9a9a9a; }
    .hub-pnl-row .v .arr { color:#6e6e6e; margin:0 4px; font-size:10px; }
    .hub-pnl-row .v .snapped { color:#ffffff; font-weight:600; }
    .hub-pnl-row .del { color:#888; cursor:pointer; flex:0 0 auto; font-size:13px; line-height:1; display:inline-flex; }
    .hub-pnl-row .del:hover { color:#e0604a; }
    .hub-pnl-row .star { flex:0 0 auto; width:15px; height:15px; cursor:pointer; margin-right:16px; color:#5a5a5a;
      display:inline-flex; align-items:center; justify-content:center; }
    .hub-pnl-row .star svg { width:13px; height:13px; display:block; fill:currentColor; }
    .hub-pnl-row .star:hover { color:#8a8a8a; }
    .hub-pnl-row .star.on { color:var(--acc,#E8A33C); }
    .hub-pnl-row .star.on:hover { color:var(--acc,#E8A33C); opacity:.8; }

    .hub-pnl-field { display:flex; flex-direction:column; gap:5px; }
    .hub-pnl-lab { font-size:12px; color:#9a9a9a; }
    .hub-pnl-note { font-size:11px; line-height:1.5; color:#9a9a9a; }
    .hub-pnl-note.chg { color:color-mix(in srgb, var(--acc,#E8A33C) 55%, #ffffff); }
    .hub-pnl-seg { display:flex; gap:4px; }
    .hub-pnl-seg button { flex:1; text-align:center; padding:6px 2px; border-radius:5px;
      background:rgba(255,255,255,0.05); border:1px solid rgba(255,255,255,0.14); color:#a8a8a8;
      font:11px var(--font-sans, ui-sans-serif, system-ui, sans-serif); cursor:pointer; }
    .hub-pnl-seg button:hover { color:#ddd; }
    .hub-pnl-seg button.on { background:var(--acc,#E8A33C); border-color:var(--acc,#E8A33C); color:var(--acc-tx,#1a1a1a); font-weight:600; }

    .hub-pnl-f { display:flex; gap:8px; flex-wrap:wrap; padding:10px 12px; border-top:1px solid #333; background:#1f1f1f; }
    .hub-pnl-btn { border:1px solid #444; background:rgba(255,255,255,0.04); color:#d8d8d8; border-radius:5px;
      padding:6px 12px; font:12px var(--font-sans, ui-sans-serif, system-ui, sans-serif); cursor:pointer; }
    .hub-pnl-btn:hover { border-color:var(--acc,#E8A33C); color:#fff; }
    .hub-pnl-common { background:color-mix(in srgb, var(--acc,#E8A33C) 16%, transparent);
      border:1px solid color-mix(in srgb, var(--acc,#E8A33C) 60%, transparent); color:var(--acc,#E8A33C);
      border-radius:6px; padding:9px; font:12px var(--font-sans, ui-sans-serif, system-ui, sans-serif); cursor:pointer; width:100%;
      display:flex; align-items:center; justify-content:center; gap:7px; }
    .hub-pnl-common:hover { filter:brightness(1.1); }
    .hub-pnl-common:disabled { opacity:.4; cursor:default; filter:none; }
    .hub-pnl-push { margin-left:auto; }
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
  const width = node.size[0] * sc;
  const height = (node.size[1] + titleH) * sc;
  return { left, top, right: left + width, bottom: top + height, width, height };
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
    const move = (ev) => {
      if (!panel.isConnected) return up();
      panel.style.left = Math.max(0, Math.min(window.innerWidth - panel.offsetWidth, ev.clientX - ox)) + "px";
      panel.style.top = Math.max(0, Math.min(window.innerHeight - panel.offsetHeight, ev.clientY - oy)) + "px";
    };
    const up = () => {
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", up, true);
    };
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", up, true);
  });
}

function outsideClose(e) {
  if (!_panel) return;
  if (_panel.contains(e.target)) return;
  if (e.target.closest?.(".xh-cp-popup, .xh-cp-modal-backdrop")) return;
  closeListPanel();
}
function escClose(e) {
  if (e.key === "Escape" && _panel) {
    if (document.querySelector(".xh-cp-popup, .xh-cp-modal-backdrop")) return;
    e.stopPropagation();
    closeListPanel();
  }
}

export function closeListPanel() {
  if (_panel) { try { _panel.remove(); } catch {} }
  _panel = null;
  _panelNode = null;
  _onChange = null;
  document.removeEventListener("pointerdown", outsideClose, true);
  document.removeEventListener("keydown", escClose, true);
}

export function closeListPanelFor(node) {
  if (_panelNode === node) closeListPanel();
}

export function openListPanel(node, onChange) {
  closeListPanel();
  injectCSS();
  _onChange = onChange || null;
  _panelNode = node;

  const panel = el("div", "hub-pnl");
  const acc = accentOf(node) || "#E8A33C";
  panel.style.setProperty("--acc", acc);
  try {
    // 按钮上的字色跟 accentTextColor 同一套（浅底配深字）
    const rr = /^#?([0-9a-f]{6})$/i.exec(String(acc).trim());
    if (rr) {
      const h = rr[1];
      const f = (c) => { const n = parseInt(c, 16) / 255; return n <= 0.03928 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4); };
      const L = 0.2126 * f(h.slice(0, 2)) + 0.7152 * f(h.slice(2, 4)) + 0.0722 * f(h.slice(4, 6));
      panel.style.setProperty("--acc-tx", L > 0.5 ? "#1c1c1c" : "#ffffff");
    }
  } catch {}

  const title = el("div", "hub-pnl-t");
  const gi = el("span", null, "");
  gi.innerHTML = XH_GEAR_SVG;
  gi.style.cssText = "display:inline-flex;width:15px;height:15px;align-items:center;justify-content:center;margin-right:6px;";
  title.append(gi, el("span", null, t("panelTitle")));
  const x = el("span", "x", "");
  x.innerHTML = xhIconHTML("关闭", { size: 12, color: "current" });
  x.addEventListener("click", closeListPanel);
  title.appendChild(x);

  const body = el("div", "hub-pnl-b");
  const foot = el("div", "hub-pnl-f");

  const fire = () => { try { _onChange?.(); } catch {} };

  let dragFrom = -1;
  let addMsgEl = null;
  let addMsgTimer = null;

  function showAddMsg(text) {
    if (!addMsgEl) return;
    addMsgEl.textContent = text;
    addMsgEl.classList.add("show");
    clearTimeout(addMsgTimer);
    addMsgTimer = setTimeout(() => addMsgEl?.classList.remove("show"), 1800);
  }
  function flashRow(idx) {
    const row = body.querySelector(`.hub-pnl-row[data-idx="${idx}"]`);
    if (!row) return;
    try { row.scrollIntoView({ block: "nearest" }); } catch {}
    row.classList.remove("flash");
    void row.offsetWidth;
    row.classList.add("flash");
    setTimeout(() => row.classList.remove("flash"), 780);
  }

  function buildBody() {
    body.innerHTML = "";
    const st = readState(node);

    // ── 添加一个尺寸 ──
    const add = el("div", "hub-pnl-add");
    const wIn = el("input"); wIn.type = "text"; wIn.value = "1024"; wIn.title = t("addTipW");
    const hIn = el("input"); hIn.type = "text"; hIn.value = "1536"; hIn.title = t("addTipH");
    wIn.addEventListener("keydown", (e) => e.stopPropagation());
    hIn.addEventListener("keydown", (e) => e.stopPropagation());
    const addBtn = el("button", "hub-pnl-addbtn", t("add"));
    addBtn.disabled = st.sizes.length >= MAX_SIZES;
    const doAdd = () => {
      const [w, h] = sanitizePair(wIn.value, hIn.value);
      const res = addSize(node, w, h);
      if (res.ok) {
        fire();
        buildBody();
      } else if (res.reason === "duplicate") {
        fire(); // 选中项可能已经移到那一行
        buildBody();
        flashRow(res.index);
        showAddMsg(t("addDup"));
      } else if (res.reason === "max") {
        showAddMsg(t("addFull", MAX_SIZES));
      }
    };
    addBtn.addEventListener("click", doAdd);
    for (const inp of [wIn, hIn]) {
      inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); doAdd(); } });
    }
    add.append(wIn, el("span", "x", "×"), hIn, addBtn);
    body.appendChild(add);
    addMsgEl = el("div", "hub-pnl-addmsg");
    body.appendChild(addMsgEl);

    // ── 尺寸列表（拖动排序、星标、删除；开启对齐时显示「原值 → 取整后」） ──
    const snappedPair = (pair) => {
      const sw = clampDim(snapDim(pair[0], st.snap));
      const sh = clampDim(snapDim(pair[1], st.snap));
      return [sw, sh];
    };
    const changedPairs = [];
    const list = el("div", "hub-pnl-list");
    st.sizes.forEach((pair, i) => {
      const row = el("div", "hub-pnl-row");
      row.dataset.idx = String(i);

      const grip = el("span", "grip", "⋮⋮");
      grip.draggable = true;
      grip.addEventListener("dragstart", (e) => {
        dragFrom = i;
        try { e.dataTransfer.setData("text/plain", String(i)); e.dataTransfer.effectAllowed = "move"; } catch {}
      });

      const v = el("span", "v");
      const [sw, sh] = snappedPair(pair);
      if (sw !== pair[0] || sh !== pair[1]) {
        changedPairs.push({ from: pair, to: [sw, sh] });
        v.append(
          el("span", "orig", `${pair[0]} × ${pair[1]}`),
          el("span", "arr", "→"),
          el("span", "snapped", `${sw} × ${sh}`),
        );
      } else {
        v.textContent = `${pair[0]} × ${pair[1]}`;
      }

      const starOn = isStarredPair(st, pair);
      const star = el("span", "star" + (starOn ? " on" : ""));
      star.innerHTML = STAR_SVG;
      star.title = starOn ? t("starOnTip") : t("starOffTip");
      star.addEventListener("click", (e) => {
        e.stopPropagation();
        if (toggleStarAt(node, i)) { fire(); buildBody(); }
      });

      const del = el("span", "del", "");
      del.innerHTML = xhIconHTML("删除", { size: 12, color: "current" });
      del.title = st.sizes.length > 1 ? t("removeSize") : t("keepOne");
      del.addEventListener("click", (e) => {
        e.stopPropagation();
        if (removeSize(node, i)) { fire(); buildBody(); }
      });

      row.addEventListener("dragover", (e) => {
        if (dragFrom < 0) return;
        e.preventDefault();
        const r = row.getBoundingClientRect();
        const below = (e.clientY - r.top) > r.height / 2;
        row.classList.toggle("drop-below", below);
        row.classList.toggle("drop-above", !below);
      });
      row.addEventListener("dragleave", () => row.classList.remove("drop-above", "drop-below"));
      row.addEventListener("drop", (e) => {
        e.preventDefault();
        row.classList.remove("drop-above", "drop-below");
        if (dragFrom < 0 || dragFrom === i) { dragFrom = -1; return; }
        const r = row.getBoundingClientRect();
        let to = (e.clientY - r.top) > r.height / 2 ? i + 1 : i;
        if (dragFrom < to) to -= 1;
        if (reorderSize(node, dragFrom, to)) { fire(); buildBody(); }
        dragFrom = -1;
      });

      row.append(grip, v, star, del);
      list.appendChild(row);
    });
    body.appendChild(list);

    // ── 对齐倍数 ──
    const snapField = el("div", "hub-pnl-field");
    snapField.appendChild(el("div", "hub-pnl-lab", t("snapLabel")));
    const seg = el("div", "hub-pnl-seg");
    for (const v of SNAP_OPTIONS) {
      const b = el("button", v === (st.snap || 0) ? "on" : null, v === 0 ? t("snapOff") : String(v));
      b.title = v === 0 ? t("snapNoteOff") : t("snapBtnTip", v);
      b.addEventListener("click", () => {
        writeState(node, { ...readState(node), snap: v });
        fire();
        buildBody();
      });
      seg.appendChild(b);
    }
    snapField.appendChild(seg);
    // 动没动静一眼看到：关 / 本来就都对齐 / 有几个尺寸会取整（带一个例子）
    let noteText, noteChg = false;
    if (!st.snap) {
      noteText = t("snapNoteOff");
    } else if (!changedPairs.length) {
      noteText = t("snapNoteSame", st.snap);
    } else {
      const c0 = changedPairs[0];
      noteText = t("snapNoteSome", st.snap, changedPairs.length, st.sizes.length,
        `${c0.from[0]}×${c0.from[1]} → ${c0.to[0]}×${c0.to[1]}`);
      noteChg = true;
    }
    snapField.appendChild(el("div", "hub-pnl-note" + (noteChg ? " chg" : ""), noteText));
    body.appendChild(snapField);
  }

  buildBody();

  // ── 底栏 ──
  const common = el("button", "hub-pnl-common", t("addCommon"));
  common.disabled = readState(node).sizes.length >= MAX_SIZES;
  common.addEventListener("click", () => {
    addCommonSizes(node);
    fire();
    buildBody();
    common.disabled = readState(node).sizes.length >= MAX_SIZES;
  });

  const done = el("button", "hub-pnl-btn hub-pnl-push", t("done"));
  done.addEventListener("click", closeListPanel);

  foot.append(done);

  const commonWrap = el("div", "hub-pnl-f");
  commonWrap.style.borderTop = "1px solid #333";
  commonWrap.appendChild(common);

  panel.append(title, body, commonWrap, foot);
  document.body.appendChild(panel);

  placeBeside(panel, getNodeScreenRect(node));
  makeDraggable(panel, title);

  setTimeout(() => {
    if (!_panel) return;
    document.addEventListener("pointerdown", outsideClose, true);
    document.addEventListener("keydown", escClose, true);
  }, 0);
  _panel = panel;
}
