// ╔═══════════════════════════════════════════════════════════════╗
// ║  XiaoHei 家族 · 统一动效（XH FX）                              ║
// ║  配方取自 ComfyUI 官方顶栏「智能代理」入口按钮（前端 1.61.17）：║
// ║    · group-hover:rotate-360 + duration-500   → ① 转一圈        ║
// ║    · agent-shimmer-outline / agent-shimmer-sweep → ② 边框扫光  ║
// ║  官方原样抄过来，只把 ::after 的 `--color-foreground` 换成     ║
// ║  通用 `--foreground`（同一套官方 CSS 变量，深/浅色都跟）。      ║
// ╚═══════════════════════════════════════════════════════════════╝
//
// 用法（给任意按钮加一个类即可，零 JS 逻辑）：
//   <button class="xh-fx-spin">      → 鼠标放上去，里面的 svg 转一整圈
//   <button class="xh-fx-shimmer">   → 边框扫两次光后自动停（不常驻、不烦人）
//       ⚠ 元素必须自己「已定位」才能把光贴在自己边上：
//         · 本来就是 position:absolute / fixed 的（如右上角放大按钮）→ 直接加，够了
//         · 普通 static 按钮 → 再加一个 .xh-fx-host（给 position:relative）
//         这个类**故意不碰 position**，否则会把 absolute 元素拽回文档流（2026-12-11 踩过）。
//
// 只对 DOM 元素生效。画布 canvas 上自绘的东西吃不到 mask，别往那儿套。

let _injected = false;

const CSS_ID = "xh-fx-css";

const CSS = `
/* ① 转一圈：平时 0.3s 缓出回位，hover 时 0.5s 匀速转满 360°
      （= 官方 transition-transform duration-300 ease-out + group-hover:rotate-360 group-hover:duration-500）
      🔴 2026-12-11 踩过：家族图标**不是 svg** —— xhIconHTML 吐的是
         <span class="xh-icon-mask" style="mask-image:url('…svg')">，所以只盯着 svg 元素写选择器
         在真机上一行都不命中（用户原话「没有任何效果」）。
      家族现有四种图标载体，一律覆盖：
         svg               = 手写 / 复刻件里的真矢量
         .xh-icon-mask     = xhIconHTML（顶栏、工具条、标签提示词那一排）
         .pix-as-dir-icon  = 复刻件（音频工作室等）走 pixAsset 的 CSS 变量图
         img               = 少数直接写成 img 标签的按钮 */
.xh-fx-spin :is(svg,.xh-icon-mask,.pix-as-dir-icon,img){transition:transform .3s cubic-bezier(0,0,.2,1);will-change:transform}
.xh-fx-spin:hover :is(svg,.xh-icon-mask,.pix-as-dir-icon,img){transform:rotate(360deg);transition-duration:.5s;transition-timing-function:linear}
/* inline 元素吃不到 transform —— pix-as-dir-icon 的 CSS 只给了宽高没给 display，兜一下 */
.xh-fx-spin .pix-as-dir-icon{display:inline-block;transform-origin:center center}
/* 系统开了「减少动效」就不转（官方 motion-reduce:transition-none） */
@media (prefers-reduced-motion: reduce){
  .xh-fx-spin :is(svg,.xh-icon-mask,.pix-as-dir-icon,img){transition:none}
  .xh-fx-spin:hover :is(svg,.xh-icon-mask,.pix-as-dir-icon,img){transform:none}
}

/* ② 边框扫光：一条 16% 宽的白光沿 1px 边线扫过，3s 一轮
      节奏 = 0→30% 扫过去、45% 回起点、剩下 55% 静止 ⇒ 「刷一下、停一下」 */
@keyframes xh-fx-sweep{
  0%{background-position:150%;animation-timing-function:ease-in-out}
  30%{background-position:-50%;animation-timing-function:ease-in}
  45%,to{background-position:150%}
}
/* 🔴 只画光，**不碰 position** —— 官方 .agent-shimmer-outline 也压根没设 position。
      2026-12-11 踩过：这里写 position:relative 会把已经 absolute 的放大按钮拽回文档流，
      按钮从右上角跳到输入框左上角。需要相对定位的元素自己加 .xh-fx-host。 */
.xh-fx-host{position:relative}
.xh-fx-shimmer::after{
  content:"";position:absolute;inset:0;padding:1px;border-radius:inherit;
  background:linear-gradient(115deg,transparent 42%,var(--foreground,#fff) 50%,transparent 58%);
  background-size:200%;pointer-events:none;
  -webkit-mask-image:linear-gradient(#000 0 0),linear-gradient(#000 0 0);
          mask-image:linear-gradient(#000 0 0),linear-gradient(#000 0 0);
  -webkit-mask-clip:content-box,border-box; mask-clip:content-box,border-box;
  -webkit-mask-composite:xor;  mask-composite:exclude;
  /* --xh-fx-times 控制扫几轮；默认 2 轮后自动停（both 保住「无光」终态） */
  animation:3s xh-fx-sweep var(--xh-fx-times,2) both;
}
@media (prefers-reduced-motion: reduce){
  .xh-fx-shimmer::after{animation:none;opacity:0}
}
`;

export function injectXhFx() {
  if (_injected || document.getElementById(CSS_ID)) { _injected = true; return; }
  _injected = true;
  const s = document.createElement("style");
  s.id = CSS_ID;
  s.textContent = CSS;
  document.head.appendChild(s);
}

/** 给元素加类（幂等）。顺手确保 CSS 已注入 —— 调用方不需要记着先 injectXhFx()。 */
export function setXhFx(el, name, on = true) {
  injectXhFx();
  if (!el) return;
  const cls = name === "spin" ? "xh-fx-spin" : name === "shimmer" ? "xh-fx-shimmer" : "";
  if (!cls) return;
  el.classList.toggle(cls, !!on);
}
