// 框选布局 XiaoHei - the controls both surfaces share (the node face and
// the big view): the shape chip, undo / redo / clear, and the numbered list of
// boxes with their type switch, words and description.
//
// Built ONCE per surface; sync() only flips classes and text, so a click never
// rebuilds the button it came from. The list is the one thing rebuilt, and only
// on a structural change (a box added, deleted, retyped, reordered, undone),
// never while typing - a rebuild would steal the field's focus mid-word.

import { passComfyShortcut } from "../shared/text_shortcuts.mjs";
import { followSpellcheck } from "../shared/spellcheck.mjs";
import { MAX_DESC, MAX_TEXT, inkOn, objTag, readState, rgbaOf } from "./core.mjs";
import {
  clearBoxes, deleteBox, redo, refresh, reorderBox, select, setField, setType, uiState, undo,
} from "./actions.mjs";
import { canvasDims } from "./source.mjs";

const svg = (inner) => `<svg viewBox="0 0 24 24" aria-hidden="true">${inner}</svg>`;
const S = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';

const ICON_UNDO = svg(`<path d="M9 7L4 12l5 5M4 12h9a6 6 0 010 12h-2" ${S} transform="translate(0,-3)"/>`);
const ICON_REDO = svg(`<path d="M15 7l5 5-5 5M20 12h-9a6 6 0 000 12h2" ${S} transform="translate(0,-3)"/>`);
const ICON_CLEAR = svg(`<path d="M5 7h14M9 7V5h6v2M7 7l1 13h8l1-13" ${S}/>`);
const ICON_EXPAND = svg(`<path d="M4 10V4h6M20 14v6h-6M4 4l6 6M20 20l-6-6" ${S}/>`);
const ICON_UP = svg(`<path d="M6 15l6-6 6 6" ${S}/>`);
const ICON_DOWN = svg(`<path d="M6 9l6 6 6-6" ${S}/>`);

const FROM_TITLE = {
  picture: "画布形状跟随背景图片。",
  own: "画布形状取自 width 和 height。",
  wired: "画布形状取自接进来的 width 和 height。",
  run: "接进来的宽度或高度要运行后才读得到，画布先按上次运行的尺寸显示。",
  unknown: "接进来的宽度或高度运行前读不到，画布先按节点自己的数值显示；框是按画布比例存的，运行一次后位置一样准确。",
};

function btn(cls, title, html) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = cls;
  b.title = title;
  if (html) b.innerHTML = html;
  return b;
}

/** The canvas-shape chip. Returns sync(). */
export function buildShapeChip(host) {
  const chip = document.createElement("span");
  chip.className = "xh-lyb-chip";
  host.appendChild(chip);
  return (node) => {
    const d = canvasDims(node);
    const text = `${Math.round(d.w)} × ${Math.round(d.h)}`;
    if (chip.textContent !== text) chip.textContent = text;
    chip.classList.toggle("warn", d.from === "unknown");
    chip.title = FROM_TITLE[d.from] || "";
  };
}

/** Undo / Redo / Clear, plus the optional Expand and Gear. Returns sync(). */
export function buildActions(node, host, { onExpand = null, onGear = null } = {}) {
  const u = btn("xh-lyb-btn", "撤销上一步（大画面里也能按 Ctrl+Z）", ICON_UNDO);
  const r = btn("xh-lyb-btn", "重做（大画面里 Ctrl+Y）", ICON_REDO);
  const c = btn("xh-lyb-btn", "清空所有框", ICON_CLEAR);
  u.addEventListener("click", (e) => { e.stopPropagation(); undo(node); });
  r.addEventListener("click", (e) => { e.stopPropagation(); redo(node); });
  c.addEventListener("click", (e) => { e.stopPropagation(); clearBoxes(node); });
  host.append(u, r, c);
  if (onExpand) {
    const x = btn("xh-lyb-btn", "打开大画面，慢慢画", ICON_EXPAND);
    x.addEventListener("click", (e) => { e.stopPropagation(); onExpand(); });
    host.appendChild(x);
  }
  if (onGear) {
    const g = btn("xh-lyb-btn xh-lyb-gear", "设置", "");
    g.addEventListener("click", (e) => { e.stopPropagation(); onGear(); });
    host.appendChild(g);
  }
  return () => {
    const ui = uiState(node);
    u.disabled = !ui.undo.length;
    r.disabled = !ui.redo.length;
    c.disabled = !readState(node).boxes.length;
  };
}

/** Auto-grow any text field so long Chinese sentences wrap inside the box
 *  instead of scrolling sideways out of sight. Keeps Enter as "done editing". */
function fitArea(ta, min, max) {
  ta.style.height = "auto";
  ta.style.height = Math.min(max, Math.max(min, ta.scrollHeight + 2)) + "px";
}

function field(cls, placeholder, title, value, max, onInput) {
  const inp = document.createElement("textarea");
  inp.className = cls;
  inp.rows = 1;
  inp.placeholder = placeholder;
  inp.title = title;
  inp.value = value || "";
  inp.maxLength = max;
  followSpellcheck(inp);
  const fit = () => fitArea(inp, 24, 96);
  inp.addEventListener("input", () => { onInput(inp.value); fit(); });
  inp.addEventListener("keydown", (e) => {
    // Ctrl+S / Ctrl+Enter still reach ComfyUI (the value is already saved on
    // every keystroke); every other key stays in the field.
    if (passComfyShortcut(e, inp)) return;
    e.stopPropagation();
    if ((e.key === "Enter" && !e.shiftKey) || e.key === "Escape") { e.preventDefault(); inp.blur(); }
  });
  requestAnimationFrame(fit);
  return inp;
}

/** The big view's description: several lines, growing with the text. Enter
 *  finishes like a one-line field (a description is one paragraph). */
function area(placeholder, title, value, max, onInput) {
  const ta = document.createElement("textarea");
  ta.className = "xh-lyb-desc xh-lyb-area";
  ta.placeholder = placeholder;
  ta.title = title;
  ta.value = value || "";
  ta.maxLength = max;
  ta.rows = 2;
  followSpellcheck(ta);
  const fit = () => fitArea(ta, 44, 140);
  ta.addEventListener("input", () => { onInput(ta.value); fit(); });
  ta.addEventListener("keydown", (e) => {
    if (passComfyShortcut(e, ta)) return;
    e.stopPropagation();
    if ((e.key === "Enter" && !e.shiftKey) || e.key === "Escape") { e.preventDefault(); ta.blur(); }
  });
  requestAnimationFrame(fit);
  return ta;
}

/** The numbered boxes, one row each. Rebuilt on structural changes only. */
export function renderList(node, host, { big = false } = {}) {
  const keep = host.scrollTop;     // a rebuild must not jump back to the top
  host.replaceChildren();
  const boxes = readState(node).boxes;
  const sel = uiState(node).sel;
  if (!boxes.length) {
    const h = document.createElement("div");
    h.className = "xh-lyb-hint";
    h.textContent = "在画布上拖动画一个框，再写框里放什么。";
    host.appendChild(h);
    return;
  }
  boxes.forEach((b, i) => {
    const row = document.createElement("div");
    row.className = "xh-lyb-row" + (i === sel ? " sel" : "");
    row.dataset.index = String(i);

    const badge = document.createElement("span");
    badge.className = "xh-lyb-badge";
    badge.textContent = String(i + 1);
    badge.style.background = rgbaOf(i);
    badge.style.color = inkOn(i);
    badge.title = `框 ${i + 1}：FLUX.3 提示词里写 ${objTag(i)} 把文字和它连起来（MOSS 不用标签）`;

    const kind = btn("xh-lyb-kind" + (b.type === "text" ? " text" : ""),
      b.type === "text"
        ? "文字框：写死具体文字，比如招牌、标题。点击切回物体框。"
        : "物体框：画面里的东西。点击切成文字框，写要写死的文字。",
      "");
    kind.textContent = b.type === "text" ? "文字" : "物体";
    kind.addEventListener("click", (e) => {
      e.stopPropagation();
      const toText = b.type !== "text";
      setType(node, i, toText ? "text" : "obj");
      // the list was just rebuilt: the words are the next thing to type
      if (toText) focusRow(host, i);
    });

    const words = b.type === "text"
      ? field("xh-lyb-words", "要写死的文字",
        "这个框里要写死的文字，模型会照着拼出来。",
        b.text, MAX_TEXT, (v) => setField(node, i, "text", v))
      : null;
    const descArgs = [b.type === "text" ? "它长什么样" : "这里放什么",
      b.type === "text"
        ? "文字长什么样：字体、颜色、写在哪。可选。"
        : "这个框里画什么，比如一只带绿叶的红苹果。一句生动的描述效果最好。",
      b.desc, MAX_DESC, (v) => setField(node, i, "desc", v)];
    const del = btn("xh-lyb-del", "删除这个框", "×");
    del.addEventListener("click", (e) => { e.stopPropagation(); deleteBox(node, i); });

    row.append(badge, kind);
    if (big) {
      // two lines: the box's controls, then a description box that has room
      row.classList.add("big");
      if (words) row.appendChild(words);
      else {
        const tag = document.createElement("span");
        tag.className = "xh-lyb-tag";
        tag.textContent = objTag(i);
        tag.title = "FLUX.3：在提示词里写这个标签，就能把描述绑到这个框。MOSS 不用标签。";
        row.appendChild(tag);
      }
      const up = btn("xh-lyb-mini", "上移：这个框的编号减一（画得更靠后）", ICON_UP);
      const dn = btn("xh-lyb-mini", "下移：这个框的编号加一（画得更靠前）", ICON_DOWN);
      up.disabled = i === 0;
      dn.disabled = i === boxes.length - 1;
      up.addEventListener("click", (e) => { e.stopPropagation(); reorderBox(node, i, i - 1); });
      dn.addEventListener("click", (e) => { e.stopPropagation(); reorderBox(node, i, i + 1); });
      row.append(up, dn, del, area(...descArgs));
    } else {
      if (words) row.appendChild(words);
      row.append(field("xh-lyb-desc", ...descArgs), del);
    }

    row.addEventListener("focusin", () => select(node, i));
    row.addEventListener("pointerenter", () => { uiState(node).hover = i; refresh(node, false); });
    row.addEventListener("pointerleave", () => {
      if (uiState(node).hover === i) { uiState(node).hover = -1; refresh(node, false); }
    });
    host.appendChild(row);
  });
  host.scrollTop = keep;
}

/** Mark the selected row without rebuilding the list. */
export function syncListSelection(node, host) {
  const sel = uiState(node).sel;
  for (const row of host.querySelectorAll(".xh-lyb-row")) {
    row.classList.toggle("sel", Number(row.dataset.index) === sel);
  }
}

/** A box was drawn or clicked: show its row and put the caret in it (the
 *  words for a text box, else the description). preventScroll, because a plain
 *  focus() also scrolls every ancestor, the graph canvas included. */
export function focusRow(host, index, scroller = null) {
  const row = host.querySelector(`.xh-lyb-row[data-index="${index}"]`);
  if (!row) return;
  const inp = row.querySelector(".xh-lyb-words") || row.querySelector(".xh-lyb-desc");
  if (scroller) {
    // The big view: the list never scrolls there, its side panel does (a
    // drawn box 12 left the caret in a row below the panel's edge). Only that
    // panel moves, never an ancestor. Again on the next frame: the row's
    // description box grows to its text one frame after it is built.
    const reveal = () => {
      const rr = row.getBoundingClientRect();
      const sr = scroller.getBoundingClientRect();
      if (rr.top < sr.top) scroller.scrollTop -= sr.top - rr.top + 8;
      else if (rr.bottom > sr.bottom) scroller.scrollTop += rr.bottom - sr.bottom + 8;
    };
    reveal();
    requestAnimationFrame(() => requestAnimationFrame(reveal));
  } else {
    const top = row.offsetTop - host.offsetTop;
    if (top < host.scrollTop || top + row.offsetHeight > host.scrollTop + host.clientHeight) {
      host.scrollTop = Math.max(0, top - 4);
    }
  }
  try { inp?.focus({ preventScroll: true }); } catch {}
}

/** The one-line reminder of how boxes reach the prompt. The tags are FLUX.3's
 *  only: MOSS-Image Layout Prompt adds the boxes itself, and a tag typed into a
 *  MOSS prompt lands in its caption as junk (a Discord report, 2026-10-27).
 *  Kept short on purpose: 250 px wide, the line has 280 at MIN_W (nowrap). */
export function buildFooter(host) {
  const f = document.createElement("div");
  f.className = "xh-lyb-foot";
  f.innerHTML = "FLUX.3 提示词：<b>&lt;obj_1&gt;</b>、<b>&lt;obj_2&gt;</b>…　MOSS：不写标签。";
  f.title = "FLUX.3 Layout Prompt 会把每个标签前后的文字和它对应的框绑在一起。"
    + "MOSS-Image Layout Prompt 会自己把框加进提示词，所以别写标签："
    + "直接描述整幅画面就好。";
  host.appendChild(f);
  return f;
}
