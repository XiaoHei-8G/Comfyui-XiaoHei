// 多路开关（XiaoHei）· 经典画布渲染（Classic 渲染器用；Nodes 2.0 走 vue_list.mjs 的 DOM 行）。
// 1:1 复刻 ComfyUI-Pixaroma / js/switch/render.mjs，只改名与接中英对照。
//
// 所有坐标都是节点 body 局部坐标（0,0 = body 左上角，onDrawForeground 收到的原点）。
//
// LiteGraph 把输入圆点画在 body 局部 Y：
//   dotY(i) = TOP_PAD + i * ROW_H + ROW_H/2    (i = 0 起始槽位下标)
// 其中 TOP_PAD = 4、ROW_H = 20 与 LiteGraph 默认的 NODE_SLOT_HEIGHT = 20、
// body 顶部 4px 内边距一致。所以 dotY(0) = 14、dotY(1) = 34 ……
// 行文字和开关用同一个公式，跟输入圆点落在同一条水平带上。

import { app } from "../../../scripts/app.js";
// 与 core.mjs 循环引用（core 从这里取 ROW_H / TOP_PAD）；ESM 下安全，因为两边都只在
// 函数体内读绑定、模块顶层不读——如果以后挪到顶层用，会静默变成 undefined。
import { getUpstreamType } from "./core.mjs";
import { accentOf } from "../shared/node_settings.mjs";
import { t } from "./i18n.mjs";

const BRAND = "#E8A33C";
// 正在画的节点强调色：canvas 读不到 CSS 变量，几个小绘制函数又不收 node 参数，
// 所以在 drawSwitchRows 入口按节点设一次。绘制是按节点同步跑完的，不会残留。
let _acc = BRAND;

export const ROW_H = 20; // 与 LiteGraph NODE_SLOT_HEIGHT 一致
export const TOP_PAD = 4; // 与 LiteGraph body 顶部内边距一致

const TOGGLE_W = 28;
const TOGGLE_H = 14;
const TOGGLE_R = 7; // 开关胶囊圆角
const KNOB_R = 4; // 内部圆钮半径
const PAD_RIGHT = 70; // 右边留白：躲开 LiteGraph 第 1 行的输出列（输出标签 + 圆点约 70px）
const DOT_GUTTER = 28; // 左边给输入圆点留的位置，同时越过 LiteGraph 的拖线命中区
// （圆点附近约 20-25px 内的点击会被 LG 拦走，到不了 node.onMouseDown）

// 行中心 Y（0 起始槽位下标）。
export function rowCenterY(slotIdx0) {
  return TOP_PAD + slotIdx0 * ROW_H + ROW_H / 2;
}

// 开关胶囊的矩形（body 局部坐标）。slotIdx0 = 0 起始。
export function toggleRect(nodeWidth, slotIdx0) {
  const cy = rowCenterY(slotIdx0);
  return {
    x: nodeWidth - PAD_RIGHT - TOGGLE_W,
    y: cy - TOGGLE_H / 2,
    w: TOGGLE_W,
    h: TOGGLE_H,
  };
}

function inside(pos, r) {
  return (
    pos[0] >= r.x && pos[0] <= r.x + r.w &&
    pos[1] >= r.y && pos[1] <= r.y + r.h
  );
}

// 供 index.js 做点击命中断定。
export function hitToggle(pos, nodeWidth, slotIdx0) {
  return inside(pos, toggleRect(nodeWidth, slotIdx0));
}

// 标签区域的矩形（body 局部坐标）：从圆点留白之后到开关左侧。
export function labelRect(nodeWidth, slotIdx0) {
  const cy = rowCenterY(slotIdx0);
  const left = DOT_GUTTER + 4;
  const right = nodeWidth - PAD_RIGHT - TOGGLE_W - 6;
  return {
    x: left,
    y: cy - ROW_H / 2,
    w: Math.max(0, right - left),
    h: ROW_H,
  };
}

// 命中标签区域。
export function hitLabel(pos, nodeWidth, slotIdx0) {
  return inside(pos, labelRect(nodeWidth, slotIdx0));
}

// 把某一行（1 起始槽位）的标签区域从 body 局部坐标换算到屏幕像素，
// 给 editor.mjs 把 DOM <input> 浮层贴到正确位置。
export function labelScreenRect(node, slotIdx1) {
  const slotIdx0 = slotIdx1 - 1;
  const r = labelRect(node.size?.[0] || 260, slotIdx0);

  const nodeX = r.x;
  const nodeY = r.y;
  const nodeW = r.w;
  const nodeH = r.h;

  const ds = app.canvas?.ds;
  const scale = ds?.scale || 1;
  const offsetX = ds?.offset?.[0] || 0;
  const offsetY = ds?.offset?.[1] || 0;
  const canvasEl = app.canvas?.canvas;
  const canvasRect = canvasEl ? canvasEl.getBoundingClientRect() : { left: 0, top: 0 };
  const baseLeft = canvasRect.left + offsetX * scale;
  const baseTop = canvasRect.top + offsetY * scale;
  return {
    x: baseLeft + (node.pos[0] + nodeX) * scale,
    y: baseTop + (node.pos[1] + nodeY) * scale,
    w: nodeW * scale,
    h: nodeH * scale,
  };
}

// 画一个开关胶囊。
function drawToggle(ctx, nodeWidth, slotIdx0, on, disabled) {
  const r = toggleRect(nodeWidth, slotIdx0);
  ctx.save();
  if (disabled) ctx.globalAlpha = 0.35;

  // 关：半透明白底，跟随节点自定义底色；开：不透明强调色，任何底色上都醒目。
  ctx.beginPath();
  ctx.fillStyle = on ? _acc : "rgba(255,255,255,0.06)";
  ctx.strokeStyle = on ? _acc : "rgba(255,255,255,0.18)";
  ctx.lineWidth = 1;
  const rad = TOGGLE_R;
  const t0 = r.y, b = r.y + r.h, l = r.x, ri = r.x + r.w;
  ctx.moveTo(l + rad, t0);
  ctx.arcTo(ri, t0, ri, b, rad);
  ctx.arcTo(ri, b, l, b, rad);
  ctx.arcTo(l, b, l, t0, rad);
  ctx.arcTo(l, t0, ri, t0, rad);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 圆钮
  ctx.beginPath();
  ctx.fillStyle = on ? "#fff" : "#ccc";
  const knobX = on ? (ri - TOGGLE_R) : (l + TOGGLE_R);
  const knobY = r.y + r.h / 2;
  ctx.arc(knobX, knobY, KNOB_R, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

// 画一行的标签文字。slotIdx0 = 0 起始。
// placeholderType：接了线但没起名字时显示的上游类型名（如 "STRING"）。
function drawLabel(ctx, nodeWidth, slotIdx0, text, dim, placeholderType) {
  const cy = rowCenterY(slotIdx0);
  const lx = DOT_GUTTER + 4;
  const maxW = nodeWidth - PAD_RIGHT - TOGGLE_W - 8 - lx;

  ctx.save();

  if (dim) ctx.globalAlpha = 0.45;
  const hasUserText = text && text.length > 0;
  // "*" 是通配符，显示给用户没有意义，退回通用占位文字
  const usefulType =
    placeholderType && placeholderType !== "*" ? placeholderType : null;
  let display, color;
  if (hasUserText) {
    display = text;
    color = "#d8d8d8";
  } else if (dim) {
    display = t("empty");
    color = "#aaa";
  } else if (usefulType) {
    display = usefulType;
    color = "#d8d8d8";
  } else {
    display = t("labelFallback");
    color = "#5a5a5a";
  }

  ctx.fillStyle = color;
  ctx.font = "12px 'Segoe UI', -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";

  let painted = display;
  if (ctx.measureText(painted).width > maxW) {
    while (painted.length > 1 && ctx.measureText(painted + "...").width > maxW) {
      painted = painted.slice(0, -1);
    }
    painted += "...";
  }
  ctx.fillText(painted, lx, cy);
  ctx.restore();
}

// 画全部行（onDrawForeground 调用）。
export function drawSwitchRows(node, ctx) {
  _acc = accentOf(node); // 下面的绘制函数都读它
  const inputs = node.inputs;
  if (!inputs || inputs.length === 0) return;
  const w = node.size[0];
  const state = node.properties?.xhSwitchState;
  const activeIndex = state?.activeIndex ?? 0; // 1 起始；0 = 无
  const labels = state?.labels ?? {};

  for (let i = 0; i < inputs.length; i++) {
    const slotIdx1 = i + 1;
    const slot = inputs[i];
    const connected = slot != null && slot.link != null;
    const isTrailing = !connected && slotIdx1 === inputs.length;
    const on = connected && activeIndex === slotIdx1;

    const labelTxt = labels[slotIdx1] || "";
    const placeholderType = connected ? getUpstreamType(node, slotIdx1) : null;
    drawLabel(ctx, w, i, labelTxt, isTrailing, placeholderType);
    drawToggle(ctx, w, i, on, isTrailing);
  }
}
