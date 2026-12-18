// 多路开关（XiaoHei）· 行名字的行内编辑浮层（Classic 画布双击触发）。
// 1:1 复刻 ComfyUI-Pixaroma / js/switch/editor.mjs，只改状态键与中英对照。
//
// 在画布上方浮一个临时 DOM <input type="text">，盖在该行标签区域。同一时间只开一个。
//   Enter / 失焦 → 提交：写进 node.properties.xhSwitchState.labels[slotIdx1]；空值删键
//   Esc          → 取消
//   开另一个编辑器时自动提交上一个

import { app } from "../../../scripts/app.js";
import { t } from "./i18n.mjs";

const STATE_PROP = "xhSwitchState";
const BRAND = "#E8A33C";

let activeEditor = null;

function commit(state) {
  if (!state || state._committed) return;
  state._committed = true;
  const { node, slotIdx, input } = state;
  if (!input.isConnected) { cleanup(state); return; }
  const value = input.value.trim();
  const sw = node.properties[STATE_PROP] || (node.properties[STATE_PROP] = {});
  if (!sw.labels) sw.labels = {};
  if (value) sw.labels[slotIdx] = value;
  else delete sw.labels[slotIdx];
  cleanup(state);
  node.graph?.setDirtyCanvas?.(true, true);
}

function cancel(state) {
  if (!state || state._committed) return;
  state._committed = true;
  cleanup(state);
}

function cleanup(state) {
  if (!state) return;
  if (state.windowKeyHandler) {
    window.removeEventListener("keydown", state.windowKeyHandler, true);
  }
  if (state.blurHandler) state.input.removeEventListener("blur", state.blurHandler);
  state.input.remove();
  if (activeEditor === state) activeEditor = null;
}

// rect: 屏幕像素 { x, y, w, h }。
export function openLabelEditor(node, slotIdx /* 1 起始 */, rect) {
  if (activeEditor) commit(activeEditor);

  const initial = node.properties?.[STATE_PROP]?.labels?.[slotIdx] || "";

  // 字体跟画布上的文字一致（画布 12px × 缩放），否则缩放越大框越大字越小。
  const scale = app.canvas?.ds?.scale || 1;
  const fontPx = 12 * scale;
  const padX = 6 * scale;
  const borderPx = Math.max(1, 2 * scale);

  const input = document.createElement("input");
  input.type = "text";
  input.value = initial;
  input.placeholder = t("editorPlaceholder");
  input.style.cssText = [
    "position: fixed",
    `left: ${rect.x}px`,
    `top: ${rect.y}px`,
    `width: ${rect.w}px`,
    `height: ${rect.h}px`,
    "z-index: 10000",
    "background: #1f1f1f",
    "color: #d8d8d8",
    `border: ${borderPx}px solid var(--pix-acc,${BRAND})`,
    "border-radius: 3px",
    `padding: 0 ${padX}px`,
    `font: ${fontPx}px 'Segoe UI', -apple-system, BlinkMacSystemFont, sans-serif`,
    "outline: none",
    "box-sizing: border-box",
    "line-height: 1",
  ].join("; ");

  document.body.appendChild(input);

  const state = { node, slotIdx, input, _committed: false };

  // window 捕获阶段 keydown：在 ComfyUI 画布监听之前吃掉按键，
  // 防止打字时触发 Ctrl+Z / 方向键 / R/T 等画布快捷键。只拦目标是本输入框的事件。
  state.windowKeyHandler = (e) => {
    if (e.target !== input) return;
    e.stopImmediatePropagation();
    if (e.key === "Enter") {
      e.preventDefault();
      commit(state);
    } else if (e.key === "Escape") {
      e.preventDefault();
      cancel(state);
    }
  };

  state.blurHandler = () => commit(state);

  window.addEventListener("keydown", state.windowKeyHandler, true);

  activeEditor = state;

  // 延后聚焦与 blur 监听：打开它的 mouseDown 还在传播，
  // 同步 focus 会被传播链把焦点抢回画布 ⇒ 立刻 blur ⇒ 同一 tick 内自提交消失。
  setTimeout(() => {
    if (!input.isConnected) return;
    input.focus();
    input.select();
    input.addEventListener("blur", state.blurHandler);
  }, 0);
}

// 删节点时把属于它的编辑器关掉，避免 DOM <input> 留在 body 里。
export function cancelEditorForNode(node) {
  if (activeEditor && activeEditor.node === node) {
    cancel(activeEditor);
  }
}
