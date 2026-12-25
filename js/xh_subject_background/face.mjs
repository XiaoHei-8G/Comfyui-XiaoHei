import { L, applyI18nDOM } from "../xh_prompt_presets/i18n.mjs";
import { xhIconHTML } from "../xh_ui_kit.js";
// Subject and Background: the node face. ONE DOM widget, both renderers; the two boxes share the body and grow with
// the node. Tokens: the pixaroma-ui skill; the buttons look like the ones on Prompt Presets.
// 字号跟随 ComfyUI 的 Textarea font size，但倍率上限 1.4x（详见 xh_prompt_presets/face.mjs）：
// 24px 最大档下 2.4x 会让 12px 的框变 28.8px 字，与 48px 框高冲突 ⇒ 叠字。
const tSize = (px) => `calc(clamp(10px, var(--comfy-textarea-font-size, 10px), 14px) * ${px} / 10 * var(--pix-text-zoom, 1))`;

// Both blocks at their smallest (a name row + one line of text each), all of it BELOW the output dots (the user,
// 2026-12-17: two identical blocks, no staircase). Keep it 130: nodes saved with the first layout must still fit.
export const WIDGET_MIN_H = 130;

const A = "var(--pix-acc, var(--xh-primary, #E8A33C))";
const CSS = `
.pix-sbg-root{box-sizing:border-box;width:100%;height:100%;min-height:0;display:flex;flex-direction:column;
  padding:0 8px;font-family:inherit;font-size:11px;color:var(--foreground);overflow:visible;clip-path:inset(-8px 0 0 0)}
/* the free space under the last box: it gives way first on the smallest node */
.pix-sbg-root::after{content:"";flex:0 1 8px;min-height:0}
.pix-sbg-row{display:flex;align-items:center;gap:4px;height:22px;flex:0 0 auto;margin-bottom:3px}
.pix-sbg-ta + .pix-sbg-row{margin-top:6px}
/* Classic puts 10 px of margin above a widget: take 8 back, so the gap under the outputs looks like the one between the
   two blocks (the user, 12-17). Nodes 2.0 is already that close. */
.pix-sbg-row:first-child{margin-top:-8px}
.lg-node .pix-sbg-row:first-child,[data-testid="app-mode-widget-item"] .pix-sbg-row:first-child{margin-top:0}
.pix-sbg-name{flex:1 1 auto;min-width:0;color:var(--foreground);font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pix-sbg-ta{display:block;flex:1 1 0;min-height:4em;width:100%;box-sizing:border-box;margin:0;padding:4px 7px;resize:none;
  background:var(--secondary);border:1px solid var(--border);border-radius:4px;color:var(--foreground);font-family:inherit;font-size:${tSize(12)};
  line-height:1.35;outline:none;overflow-y:auto}
.pix-sbg-ta:focus{border-color:${A}}
.pix-sbg-ta::placeholder{color:var(--muted-foreground)}
[data-testid="app-mode-widget-item"] .pix-sbg-ta{flex:0 0 auto;min-height:64px}
.pix-sbg-btn{flex:0 0 auto;width:24px;height:22px;padding:0;display:inline-flex;align-items:center;justify-content:center;
  border:1px solid var(--border);background:var(--secondary);border-radius:4px;cursor:pointer;font-size:12px;line-height:1}
.pix-sbg-btn.is-copy{color:var(--muted-foreground)}
.pix-sbg-btn.is-copy:hover{border-color:${A};color:var(--foreground)}
.pix-sbg-btn.is-paste{color:${A}}
.pix-sbg-btn.is-paste:hover{border-color:${A}}
.pix-sbg-btn.is-clear{color:var(--muted-foreground)}
.pix-sbg-btn.is-clear:hover{border-color:${A};color:var(--foreground)}
.pix-sbg-btn:disabled,.pix-sbg-btn:disabled:hover{opacity:.4;cursor:default;border-color:var(--border);color:var(--muted-foreground)}
.pix-sbg-btn.is-flashing,.pix-sbg-btn.is-flashing:hover{background:${A};border-color:${A};color:var(--xh-on-primary, #fff)}
`;

let cssDone = false;
export function injectCSS() {
  if (cssDone) return;
  cssDone = true;
  const s = document.createElement("style");
  s.id = "xh-sbg-css";
  s.textContent = CSS;
  document.head.appendChild(s);
}

// 图标全部走 XiaoHei 自有图标库（24 网格 / 2px / currentColor），⛔ 上游手写 SVG 与字符图案。
const I = (name, size = 12) => xhIconHTML(name, { size, color: "current" });
const COPY_SVG = I("copy", 12);
const PASTE_SVG = I("clipboard-paste", 12);
const CLEAR_SVG = I("x", 12);

function button(cls, title, aria, html) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "pix-sbg-btn " + cls;
  b.title = title;
  b.setAttribute("aria-label", aria);
  b.innerHTML = html;
  return b;
}

function box(label, hint) {
  const row = document.createElement("div");
  row.className = "pix-sbg-row";
  const name = document.createElement("span");
  name.className = "pix-sbg-name";
  name.textContent = label;
  const copy = button("is-copy", L("复制文字"), L("复制 ") + label, COPY_SVG);
  const paste = button("is-paste", L("用剪贴板内容替换文字"), L("粘贴到 ") + label, PASTE_SVG);
  const clear = button("is-clear", L("清空输入框"), L("清空 ") + label, CLEAR_SVG);
  row.append(name, copy, paste, clear);
  const ta = document.createElement("textarea");
  ta.className = "pix-sbg-ta";
  ta.placeholder = hint;
  ta.setAttribute("aria-label", label);
  return { row, ta, copy, paste, clear };
}

export function buildFace() {
  const root = document.createElement("div");
  root.className = "pix-sbg-root";
  const boxes = {
    subject: box(L("主体"), L("画面里有什么，例如：窗台上的小橘猫")),
    background: box(L("背景"), L("可选，例如：阳光窗边、纯蓝背景")),
  };
  for (const b of Object.values(boxes)) root.append(b.row, b.ta);
  return { root, boxes };
}

export function flash(btn) {
  clearTimeout(btn._pixFlashT);
  btn.classList.add("is-flashing");
  btn._pixFlashT = setTimeout(() => btn.classList.remove("is-flashing"), 700);
}
