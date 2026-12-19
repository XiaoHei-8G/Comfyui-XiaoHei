// 分辨率 小黑（XiaoHei）— 节点前端。
//
// 一个节点、三个页签（常用档 / 比例×像素 / 我的收藏），输出 width / height。
// 2026-12-17：「拖拽」页签已移除（使用率低），旧存档 tab="drag" 由 core.normalizeState 自动退到 比例×像素 · 手填宽高。
// 状态全部放在 node.properties.xhResolutionHubState（core.mjs 的读写），
// 由 app.graphToPrompt 钩子注入隐藏输入 XHResolutionHubState。
// 「我的收藏」的设置浮动面板在 panel.mjs，这里只负责节点本体与齿轮入口。

import { app } from "/scripts/app.js";
import {
  hideJsonWidget, applyAdaptiveCanvasOnly, installCanvasZoomPassthrough,
  installNativeTextMenu, installNodeAccent, accentOf,
  registerNodeHelp, registerNodeSettings, notifyGraphChanged, installResizeFloor,
} from "../shared/index.mjs";
import { currentLang, onLangChanged, XH_GEAR_SVG } from "../xh_ui_kit.js";
import {
  CLASS, WIDGET_H, TABS, SIZES, PRESET_ORDER, DEFAULT_PER_RATIO,
  ASPECT_RATIOS, RATIO_LABELS_ZH, CUSTOM_ASPECT, MULT_OPTIONS,
  MAX_SIZES,
  clampDim, fmtRatioNum, commonPow2, alignTier, ALIGN_CAP, orient, snapDim, ratioStr,
  currentResult, normalizeState, readState, writeState,
  isStarredPair,
  safeMathEval, kLabelOf, HIDDEN_INPUT, DEFAULT_STATE,
} from "./core.mjs";
import { t } from "./i18n.mjs";
import { openListPanel, closeListPanelFor } from "./panel.mjs";

const NODE_W = 256;
// 两个输出端口 + 标题栏边距：DOM 控件之外节点本体固定占的高（与旧节点同口径）
const CHROME_H = 46;
const NODE_H = WIDGET_H + CHROME_H;

const TAB_KEYS = {
  preset: ["tabPreset", "tabPresetTip"],
  ratio: ["tabRatio", "tabRatioTip"],
  list: ["tabList", "tabListTip"],
};
const STAR_SVG = '<svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4 6.1 20.5l1.2-6.5L2.5 9.4l6.6-.9z"/></svg>';

// 2026-12-17：参数行改成官方那套加减/箭头步进器（− 1.00 + / ‹ 宽高比 ›），不再只给空输入框。
const STEP_ICONS = {
  minus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14M12 5v14"/></svg>',
  prev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>',
  next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>',
};
// 与官方一致：百万像素按两位小数步进（0.01 MP），单点 0.01，长按后逐级加速
const MP_STEP = 0.01;

// ── 样式 ─────────────────────────────────────────────────────────────────────

function injectCSS() {
  if (document.getElementById("xh-hub-css")) return;
  const css = `
    .hub-root {
      --acc: var(--pix-acc, #E8A33C);
      --acc-tx: #1a1a1a;
      width: 100%; box-sizing: border-box; padding: 8px;
      background: #1d1d1d; border-radius: 4px; color: #ddd;
      font-family: var(--font-sans, ui-sans-serif, system-ui, "Microsoft YaHei", sans-serif);
      font-size: 11px; line-height: 1.3;
      display: flex; flex-direction: column; gap: 8px; height: 100%;
      overflow: hidden;
      user-select: none; -webkit-user-select: none;
    }
    .hub-root *, .hub-root *::before, .hub-root *::after { box-sizing: border-box; }
    .hub-root :where(button) {
      font-family: inherit; color: inherit; background: none; border: 0;
      padding: 0; margin: 0; cursor: pointer; outline: none;
      appearance: none; -webkit-appearance: none;
    }

    /* 顶部页签 */
    .hub-tabs { display: flex; gap: 4px; height: 25px; flex: 0 0 25px; }
    .hub-tab {
      position: relative;
      flex: 1 1 auto; min-width: 0; height: 25px; display: flex; align-items: center; justify-content: center;
      padding: 0 4px; border-radius: 5px; font-size: 10.5px; white-space: nowrap; overflow: hidden;
      text-overflow: ellipsis; color: #a9aeb5; background: rgba(255,255,255,.045);
      border: 1px solid rgba(255,255,255,.09); cursor: pointer;
      transition: background .08s, border-color .08s, color .08s;
    }
    .hub-tab:hover { color: #d7dbe0; border-color: rgba(255,255,255,.2); }
    .hub-tab.on {
      position: relative; isolation: isolate;
      background: rgba(255,255,255,.015);
      border-color: color-mix(in srgb, var(--acc) 55%, transparent);
      color: color-mix(in srgb, var(--acc) 38%, #ffffff); font-weight: 600;
    }
    /* 选中态：间歇扫光（三件套之一）—— conic 弧光沿 2px 边框环绕一圈，3.4s 周期、前 55% 静默
       顶部页签 .hub-tab.on 与「我的收藏」竖版/横版 .hub-pill.on 共用同一套扫光 */
    @property --hubAng { syntax: "<angle>"; inherits: false; initial-value: 0deg; }
    .hub-tab.on::before, .hub-pill.on::before {
      content: ""; position: absolute; inset: -1px; border-radius: 6.5px; padding: 2px;
      background: conic-gradient(from var(--hubAng),
        transparent 0 52%, color-mix(in srgb, var(--acc) 55%, transparent) 68%,
        var(--acc) 80%, #fff8e6 84%, var(--acc) 88%,
        color-mix(in srgb, var(--acc) 55%, transparent) 94%, transparent 100%);
      -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
      -webkit-mask-composite: xor;
      mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
      mask-composite: exclude;
      animation: hubSweep 3.4s linear infinite; pointer-events: none; z-index: 0;
    }
    @keyframes hubSweep { 0%, 55% { --hubAng: 0deg; } 100% { --hubAng: 360deg; } }

    /* 常驻读数条：大字宽×高静止（数值变时换片一次）；右侧小字做无缝胶片带（从左往右慢滑） */
    .hub-result {
      display: flex; align-items: center; gap: 8px; padding: 1px 2px 2px;
      flex: none; min-height: 26px; overflow: hidden;
    }
    .hub-wh {
      position: relative; flex: none; height: 20px; font-size: 18px; font-weight: 800;
      letter-spacing: .1px; line-height: 20px; font-variant-numeric: tabular-nums; white-space: nowrap;
      text-shadow: 0 1px 1px rgba(0,0,0,.45);
    }
    .hub-wh > span { display: block; white-space: nowrap; }
    .hub-wh .cur, .hub-wh .prev { color: #f9fafb; }
    .hub-wh .prev { position: absolute; left: 0; top: 0; }
    .hub-wh.swap .cur { animation: hubWhIn .26s cubic-bezier(.22,1,.36,1) both; }
    .hub-wh.swap .prev { animation: hubWhOut .26s cubic-bezier(.22,1,.36,1) both; }
    @keyframes hubWhIn { from { opacity: 0; transform: translateX(12px); } to { opacity: 1; transform: none; } }
    @keyframes hubWhOut { from { opacity: 1; transform: none; } to { opacity: 0; transform: translateX(-14px); } }
    .hub-ticker {
      position: relative; flex: 1 1 auto; min-width: 0; height: 16px; overflow: hidden;
      -webkit-mask-image: linear-gradient(90deg, transparent 0, #000 9px, #000 calc(100% - 9px), transparent 100%);
      mask-image: linear-gradient(90deg, transparent 0, #000 9px, #000 calc(100% - 9px), transparent 100%);
    }
    .hub-ticker-track {
      display: flex; width: max-content; height: 16px; align-items: center; white-space: nowrap;
      font-size: 10px; color: #8c9199; line-height: 16px; font-variant-numeric: tabular-nums;
      will-change: transform; animation: hubTickerRoll 13s linear infinite;
    }
    .hub-ticker-track > span { flex: none; padding-right: 18px; white-space: nowrap; }
    .hub-ticker-track b { color: var(--acc); font-weight: 600; }
    .hub-ticker:hover .hub-ticker-track { animation-play-state: paused; }
    /* 三段等宽首尾相接：从 -33.333%（恰好一段）滑回 0，从左往右、无缝 */
    @keyframes hubTickerRoll { from { transform: translateX(calc(-100% / 3)); } to { transform: translateX(0); } }
    @media (prefers-reduced-motion: reduce) {
      .hub-tab.on::before, .hub-pill.on::before { animation: none; }
      .hub-ticker-track { animation: none; transform: none; }
      .hub-wh.swap .cur, .hub-wh.swap .prev { animation: none; }
    }

    .hub-body { flex: 1 1 322px; min-height: 322px; display: flex; flex-direction: column; gap: 6px; }

    /* 常用档：比例 3×3 + 8 行尺寸 */
    .hub-grid3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px; flex: none; }
    .hub-rbtn {
      position: relative;
      height: 25px; display: flex; align-items: center; justify-content: center; border-radius: 5px;
      background: #26282b; border: 1px solid #36393d; color: #c8ccd1; font-size: 11.5px;
      font-variant-numeric: tabular-nums; white-space: nowrap; cursor: pointer;
      transition: background .08s, border-color .08s, color .08s;
    }
    .hub-rbtn:hover { border-color: color-mix(in srgb, var(--acc) 65%, #444); color: #fff; }
    .hub-rbtn.on {
      background: color-mix(in srgb, var(--acc) 13%, transparent);
      border-color: color-mix(in srgb, var(--acc) 60%, transparent);
      color: color-mix(in srgb, var(--acc) 45%, #ffffff); font-weight: 600;
    }

    .hub-slist {
      background: rgba(0,0,0,.28); border: 1px solid #313337; border-radius: 6px;
      overflow-y: auto; overflow-x: hidden; flex: 1 1 auto; min-height: 0;
      padding: 4px;
    }
    .hub-listwrap { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; overflow: hidden; border-radius: 6px; }
    .hub-listwrap::-webkit-scrollbar { width: 6px; }
    .hub-listwrap::-webkit-scrollbar-thumb { background: #4a4a4a; border-radius: 3px; }
    /* 2026-12-17：行改成三栏（左比例小字 / 中尺寸 / 右倍数小字）；圆角行 + 列表内边距，悬停放大不被滚动容器裁掉 */
    .hub-row {
      position: relative; height: 26px; display: grid;
      grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; column-gap: 4px;
      padding: 0 4px; border-radius: 5px;
      font-size: 11.5px; color: #a6abb2;
      cursor: pointer; font-variant-numeric: tabular-nums; white-space: nowrap;
    }
    .hub-row + .hub-row { margin-top: 1px; }
    .hub-size { justify-self: center; text-align: center; }
    .hub-ratio {
      justify-self: start; min-width: 0; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
      font-size: 9px; font-weight: 400; letter-spacing: .2px; color: #7f858d;
    }
    .hub-meta { justify-self: end; display: inline-flex; align-items: center; gap: 3px; min-width: 0; }
    .hub-row:hover { background: rgba(255,255,255,.055); color: #ffffff; }
    .hub-row:hover .hub-ratio { color: #aeb3ba; }
    .hub-row.on {
      background: color-mix(in srgb, var(--acc) 15%, transparent);
      color: color-mix(in srgb, var(--acc) 45%, #ffffff); font-weight: 600;
    }
    .hub-row.on:hover { background: color-mix(in srgb, var(--acc) 19%, transparent); }
    .hub-row.on .hub-ratio { color: color-mix(in srgb, var(--acc) 55%, #b9bec5); }
    /* 2026-12-17：倍数徽章改「对齐档」（最高 64，与设置里的 8/16/32/64 对齐），档位用亮度/主色分级 */
    .hub-badge {
      flex: none; font-size: 9px; line-height: 1; padding: 2px 4px; border-radius: 3px;
      background: rgba(255,255,255,.07); color: #8d9299; font-weight: 400; pointer-events: none;
      letter-spacing: .1px;
    }
    .hub-badge.lv64 { color: color-mix(in srgb, var(--acc) 38%, #ffffff); background: color-mix(in srgb, var(--acc) 15%, transparent); }
    .hub-badge.lv32 { color: #d5dae0; background: rgba(255,255,255,.1); }
    .hub-badge.lv16 { color: #b3b8bf; background: rgba(255,255,255,.075); }
    .hub-badge.lv8  { color: #8d9299; background: rgba(255,255,255,.055); }
    .hub-badge.lvlow { color: #70757c; background: rgba(255,255,255,.04); }
    .hub-row.on .hub-badge { background: rgba(0,0,0,.28); color: #d5dae0; }
    .hub-row.on .hub-badge.lv64 { color: color-mix(in srgb, var(--acc) 45%, #ffffff); background: rgba(0,0,0,.3); }
    .hub-star {
      flex: none; width: 11px; height: 11px; pointer-events: none;
      color: var(--acc); display: inline-flex; align-items: center; justify-content: center;
    }
    .hub-star svg { width: 11px; height: 11px; display: block; fill: currentColor; }

    /* 2026-12-17：家族常用悬停「突出」——上浮微放大 + 主题色光圈投影（与工作流浏览器 .xhwb-row:hover 同参数）
       悬停必须弱于选中：选中靠主色底 + 扫光 / 加粗，悬停只加 1px 光圈与 1px 上浮 */
    .hub-tab, .hub-rbtn, .hub-pill, .hub-gear, .hub-row {
      transition: transform .18s cubic-bezier(.2, .8, .3, 1), box-shadow .18s ease,
                  background .12s ease, border-color .12s ease, color .12s ease;
    }
    .hub-tab:hover, .hub-rbtn:hover, .hub-pill:hover, .hub-gear:hover, .hub-row:hover {
      transform: translateY(-1px) scale(1.02);
      z-index: 2;
    }
    .hub-row:hover {
      box-shadow: 0 4px 14px color-mix(in srgb, var(--acc) 20%, transparent),
                  0 0 0 1px color-mix(in srgb, var(--acc) 42%, transparent);
    }
    /* 按钮的光圈改由 ::after 画：质感主题会给 family 节点内 button 强制套 inset 光泽投影（!important），
       button 自身的 box-shadow 会被压掉，伪元素不受这条规则影响 */
    .hub-tab::after, .hub-rbtn::after, .hub-pill::after, .hub-gear::after {
      content: ""; position: absolute; inset: -1px; border-radius: 6px; pointer-events: none;
      box-shadow: 0 0 0 1px color-mix(in srgb, var(--acc) 46%, transparent),
                  0 4px 14px color-mix(in srgb, var(--acc) 22%, transparent);
      opacity: 0; transition: opacity .16s ease; z-index: 1;
    }
    .hub-tab::after { inset: 0; box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--acc) 50%, transparent); }
    .hub-tab:hover::after, .hub-rbtn:hover::after, .hub-pill:hover::after, .hub-gear:hover::after { opacity: 1; }

    /* 表单行（比例×像素 / 拖拽下拉） */
    .hub-field { display: flex; align-items: center; gap: 6px; height: 26px; flex: none; min-width: 0; }
    .hub-flabel {
      width: 86px; flex: 0 0 86px; font-size: 11.5px; color: #c6cbd1;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    .hub-fbox {
      flex: 1; min-width: 0; height: 26px; position: relative; display: flex; align-items: center; gap: 4px;
      background: #26282b; border: 1px solid #3d4045; border-radius: 5px; padding: 0 7px;
      font-size: 12px; color: #ffffff;
    }
    .hub-fbox:hover { border-color: #4a4e54; }
    .hub-fbox:focus-within { border-color: var(--acc); }
    /* 不生效的控件（手填宽高模式下的宽高比 / MP）：整体变灰，一眼知道不参与计算 */
    .hub-fbox.dis, .hub-fbox.dis:hover { opacity: .42; border-color: #323438; background: #222427; cursor: default; }
    .hub-fbox.dis input, .hub-fbox.dis .hub-selval, .hub-fbox.dis .hub-arrow { color: #8c9197; }
    .hub-fbox input {
      flex: 1; min-width: 0; width: 100%; height: 100%; background: transparent; border: 0; outline: 0;
      color: #ffffff; font: inherit; font-size: 12px; padding: 0; text-align: left;
      font-variant-numeric: tabular-nums; user-select: text; -webkit-user-select: text;
    }
    .hub-fbox .hub-prefix { flex: none; font-size: 10px; color: #aeb3ba; white-space: nowrap; }
    .hub-selectbox { padding-right: 18px; overflow: hidden; cursor: pointer; }
    .hub-selval {
      flex: 1; min-width: 0; text-align: left; white-space: nowrap; overflow: hidden;
      text-overflow: ellipsis; font-size: 12px; color: #ffffff; pointer-events: none;
    }
    .hub-arrow {
      position: absolute; right: 7px; top: 50%; transform: translateY(-50%);
      color: #a5aab1; font-size: 9px; pointer-events: none;
    }
    .hub-select {
      position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0;
      cursor: pointer; border: 0; padding: 0; margin: 0; font-size: 12px;
    }
    .hub-select option { background: #26282b; color: #e2e5e9; }
    /* 步进器（对官方 Resolution Selector 习惯：− 值 + / ‹ 值 ›） */
    .hub-stepbox { padding: 0 2px; gap: 0; }
    .hub-step {
      flex: 0 0 21px; width: 21px; height: 22px; display: flex; align-items: center; justify-content: center;
      padding: 0; border: 0; border-radius: 4px; background: transparent; color: #a9aeb5; cursor: pointer;
      line-height: 0; -webkit-tap-highlight-color: transparent;
    }
    .hub-step svg { width: 11px; height: 11px; display: block; pointer-events: none; }
    .hub-step:hover { background: rgba(255,255,255,.08); color: #f0f2f4; }
    .hub-step:active { background: rgba(255,255,255,.15); }
    .hub-step:disabled { opacity: .3; pointer-events: none; }
    .hub-stepval {
      flex: 1; min-width: 0; text-align: center; white-space: nowrap; overflow: hidden;
      text-overflow: ellipsis; font-size: 12px; color: #ffffff; pointer-events: none;
      font-variant-numeric: tabular-nums;
    }
    .hub-stepbox .hub-select { left: 23px; right: 23px; width: auto; }
    .hub-fbox input.hub-mpin { text-align: center; }
    .hub-fbox.dis .hub-stepval { color: #8c9197; }
    .hub-pair { display: flex; gap: 6px; flex: 1; min-width: 0; }
    .hub-pair .hub-fbox { flex: 1; }

    /* 二段开关 */
    .hub-seg { display: flex; gap: 4px; height: 24px; flex: none; margin-top: 2px; }
    .hub-segbtn {
      flex: 1; min-width: 0; height: 24px; display: flex; align-items: center; justify-content: center;
      border-radius: 5px; font-size: 10.5px; padding: 0 2px; white-space: nowrap; overflow: hidden;
      text-overflow: ellipsis; background: rgba(255,255,255,.04);
      border: 1px solid rgba(255,255,255,.09); color: #b9bec5; cursor: pointer;
    }
    .hub-segbtn:hover { color: #e2e5e9; }
    .hub-segbtn.on {
      background: color-mix(in srgb, var(--acc) 16%, transparent);
      border-color: color-mix(in srgb, var(--acc) 70%, transparent);
      color: color-mix(in srgb, var(--acc) 45%, #ffffff); font-weight: 600;
    }

    /* 预览卡：比例框做视觉锚，只留一行小字说明（解说文案收进悬停提示） */
    .hub-prevhost { display: flex; flex-direction: column; gap: 6px; min-height: 0; flex: 1 1 auto; }
    .hub-prevnote {
      display: flex; flex-direction: column; gap: 7px; align-items: center; justify-content: center; padding: 8px;
      background: rgba(255,255,255,.035); border: 1px solid rgba(255,255,255,.065); border-radius: 6px;
      flex: 1 1 auto; min-height: 64px; min-width: 0;
    }
    .hub-prevrect-wrap {
      flex: 1 1 0; width: 100%; min-height: 24px; min-width: 0;
      display: flex; align-items: center; justify-content: center;
    }
    .hub-prevrect { border: 1px solid rgba(86,197,255,.62); background: rgba(86,197,255,.10); border-radius: 3px; max-width: 100%; max-height: 100%; }
    .hub-prevcap { flex: none; font-size: 10px; color: #8e949c; letter-spacing: .2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }

    /* 我的收藏 */
    .hub-szhead { display: flex; gap: 5px; align-items: stretch; height: 26px; flex: none; }
    .hub-pill {
      position: relative;
      flex: 1; min-width: 0; height: 26px; display: flex; align-items: center; justify-content: center;
      border-radius: 5px; background: rgba(255,255,255,.05); border: 1px solid rgba(255,255,255,.12);
      color: #a9aeb5; font-size: 11px; cursor: pointer;
    }
    .hub-pill:hover { color: #e2e5e9; border-color: color-mix(in srgb, var(--acc) 58%, transparent); }
    .hub-pill.on {
      position: relative; isolation: isolate;
      background: color-mix(in srgb, var(--acc) 14%, transparent);
      border-color: color-mix(in srgb, var(--acc) 62%, transparent);
      color: color-mix(in srgb, var(--acc) 45%, #ffffff); font-weight: 600;
    }
    .hub-gear {
      position: relative;
      width: 30px; flex: 0 0 30px; height: 26px; display: flex; align-items: center; justify-content: center;
      border-radius: 5px; background: rgba(255,255,255,.05); border: 1px solid rgba(255,255,255,.12);
      color: #b9bec4; cursor: pointer; line-height: 0;
    }
    .hub-gear svg { width: 13px; height: 13px; display: block; }
    .hub-gear:hover { border-color: var(--acc); color: #fff; }
    .hub-hint { margin-top: 2px; text-align: center; font-size: 10.5px; color: #74797f; line-height: 1.4; flex: none; }
    @media (prefers-reduced-motion: reduce) {
      .hub-tab, .hub-rbtn, .hub-pill, .hub-gear, .hub-row { transition: none; }
      .hub-tab::after, .hub-rbtn::after, .hub-pill::after, .hub-gear::after { transition: none; }
      .hub-tab:hover, .hub-rbtn:hover, .hub-pill:hover, .hub-gear:hover, .hub-row:hover { transform: none; }
    }
  `;
  const s = document.createElement("style");
  s.id = "xh-hub-css";
  s.textContent = css;
  document.head.appendChild(s);
}

// ── 小工具 ───────────────────────────────────────────────────────────────────

function h(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

// 浅底配深字 / 深底配白字（与 mock 的橙底深字一致；阈值 0.35 让 #E8A33C 走深字）
function contrastText(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || "").trim());
  if (!m) return "#1a1a1a";
  const hh = m[1];
  const lin = (c) => {
    const n = parseInt(c, 16) / 255;
    return n <= 0.03928 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
  };
  const L = 0.2126 * lin(hh.slice(0, 2)) + 0.7152 * lin(hh.slice(2, 4)) + 0.0722 * lin(hh.slice(4, 6));
  return L > 0.35 ? "#1a1a1a" : "#ffffff";
}

function fmtMP(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n.toFixed(2) : "1.00";
}

function makeSelectBox({ act, value, options, title }) {
  const box = h("div", "hub-fbox hub-selectbox");
  const valEl = h("span", "hub-selval");
  const sel = document.createElement("select");
  sel.className = "hub-select";
  sel.dataset.act = act;
  if (title) sel.title = title;
  let curLabel = "";
  for (const [v, label] of options) {
    const o = document.createElement("option");
    o.value = v;
    o.textContent = label;
    if (v === value) { o.selected = true; curLabel = label; }
    sel.appendChild(o);
  }
  valEl.textContent = curLabel || String(value);
  sel.value = value;
  sel.addEventListener("change", () => {
    const o = sel.options[sel.selectedIndex];
    valEl.textContent = o ? o.textContent : "";
  });
  const arrow = h("span", "hub-arrow", "▼");
  box.append(valEl, arrow, sel);
  if (title) box.title = title;
  return box;
}

// 官方同款步进行：左右按钮 + 中间值（宽高比是 ‹ › 循环换档，倍数对齐是 − + 逐档 +4，点中间展开全部）
function stepButton(act, dir, tip) {
  const b = h("button", "hub-step");
  b.type = "button";
  b.dataset.step = act;
  b.dataset.dir = String(dir);
  b.tabIndex = -1;
  if (tip) { b.title = tip; b.setAttribute("aria-label", tip); }
  const chevron = act === "aspect";
  b.innerHTML = dir < 0
    ? (chevron ? STEP_ICONS.prev : STEP_ICONS.minus)
    : (chevron ? STEP_ICONS.next : STEP_ICONS.plus);
  return b;
}

function makeStepBox({ act, value, options, title, prevTip, nextTip, clamp }) {
  const box = h("div", "hub-fbox hub-stepbox");
  const valEl = h("span", "hub-stepval");
  valEl.dataset.stepval = act;
  const labels = new Map(options.map(([v, lb]) => [String(v), lb]));
  const cur = String(value);
  valEl.textContent = labels.get(cur) ?? cur;
  const prev = stepButton(act, -1, prevTip);
  const next = stepButton(act, 1, nextTip);
  if (clamp) {
    const idx = options.findIndex(([v]) => String(v) === cur);
    if (idx <= 0) prev.disabled = true;
    if (idx < 0 || idx >= options.length - 1) next.disabled = true;
  }
  box.append(prev, valEl, next);
  if (act === "aspect" || act === "multiple") {
    // 中间点一下仍可展开全部官方档（倍数对齐 31 档也走这里；透明原生下拉只盖中间值区域，不挡左右箭头）
    const sel = document.createElement("select");
    sel.className = "hub-select";
    sel.dataset.act = act;
    if (title) sel.title = title;
    for (const [v, label] of options) {
      const o = document.createElement("option");
      o.value = v;
      o.textContent = label;
      if (v === value) o.selected = true;
      sel.appendChild(o);
    }
    sel.value = value;
    sel.addEventListener("change", () => {
      valEl.textContent = labels.get(sel.value) ?? sel.value;
    });
    box.appendChild(sel);
  }
  if (title) box.title = title;
  return box;
}

function markDirty(node) {
  try { node?.setDirtyCanvas?.(true, true); } catch {}
  try { app.graph?.setDirtyCanvas?.(true, true); } catch {}
}

// ── 渲染 ─────────────────────────────────────────────────────────────────────

function bindRoot(node, root) {
  if (!root || root._xhHubBound) return;
  root._xhHubBound = true;
  root.addEventListener("click", (e) => onRootClick(node, e));
  root.addEventListener("change", (e) => onRootChange(node, e));
  root.addEventListener("input", (e) => onRootInput(node, e));
  root.addEventListener("keydown", (e) => onRootKeydown(node, e));
  root.addEventListener("pointerdown", (e) => onRootPointerDown(node, e));
}

function rootFor(node) {
  let root = node._xhHubRoot;
  if (root && root.isConnected) return root;
  const w = (node.widgets || []).find((x) => x && x.name === "resolution_hub_ui");
  const el = w?.element;
  if (el) {
    if (el.classList?.contains?.("hub-root")) root = el;
    else root = el.querySelector?.(".hub-root") || root;
  }
  if (root) node._xhHubRoot = root;
  return root || null;
}

// ── 常驻读数条（页签下方固定一行：大号宽×高 + 小字胶片带）──────────────────────

function aspectFullLabel(st) {
  const zh = currentLang() === "zh";
  if (st.ratio_aspect === CUSTOM_ASPECT) {
    const name = zh ? (RATIO_LABELS_ZH[CUSTOM_ASPECT] || t("aspect")) : "Custom";
    return `${name} ${fmtRatioNum(st.custom_w)}:${fmtRatioNum(st.custom_h)}`;
  }
  return zh
    ? (RATIO_LABELS_ZH[st.ratio_aspect] || String(st.ratio_aspect).split(" ")[0])
    : String(st.ratio_aspect);
}

function resultText(st) {
  const tab = st.tab || "preset";
  const r = currentResult({ ...st, tab });
  const mp = (r.w * r.h) / (1024 * 1024);
  const over = mp > 33.0;
  const mpText = `${mp.toFixed(2)} MP`;
  const parts = [];
  if (tab === "ratio") {
    const mult = Math.max(1, Math.round(Number(r.mult) || st.multiple || 8));
    parts.push(`×${mult}`);
    parts.push(r.mode === "manual" ? t("modeManual") : aspectFullLabel(st));
    parts.push(t("snapSuffix", mult));
  } else if (tab === "list") {
    const snap = Number(st.snap) || 0;
    if (snap > 0) parts.push(`×${snap}`);
    parts.push(t("listTag", st.orientation === "landscape" ? "landscape" : "portrait"));
    if (snap > 0) parts.push(t("snapSuffix", snap));
  } else {
    const zh = currentLang() === "zh";
    parts.push(zh ? (RATIO_LABELS_ZH[st.preset_ratio] || String(st.preset_ratio)) : String(st.preset_ratio));
    parts.push(`≈${kLabelOf(r.w, r.h)}`);
  }
  if (over) parts.push(t("overMP"));
  const wh = `${r.w} × ${r.h}`;
  return { wh, mpText, parts, sig: [mpText, ...parts].join("|") };
}

function tickerSpan(res) {
  const sp = document.createElement("span");
  const b = document.createElement("b");
  b.textContent = res.mpText;
  sp.appendChild(b);
  for (const p of res.parts) {
    if (!p) continue;
    sp.appendChild(document.createTextNode(` · ${p}`));
  }
  return sp;
}

function buildResultBar(node, st, prevWh) {
  const res = resultText(st);
  const bar = h("div", "hub-result");
  const whEl = h("span", "hub-wh");
  const cur = h("span", "cur", res.wh);
  whEl.appendChild(cur);
  // 数值一变：旧值左出、新值右入（0.26s，仅一次）；平时大字完全静止
  if (prevWh && prevWh !== res.wh) {
    whEl.appendChild(h("span", "prev", prevWh));
    whEl.classList.add("swap");
  }
  whEl.addEventListener("animationend", () => {
    if (!whEl.classList.contains("swap")) return;
    whEl.classList.remove("swap");
    whEl.querySelector(".prev")?.remove();
  });
  const ticker = h("div", "hub-ticker");
  const track = h("div", "hub-ticker-track");
  track.dataset.sig = res.sig;
  for (let i = 0; i < 3; i++) {
    const sp = tickerSpan(res);
    if (i) sp.setAttribute("aria-hidden", "true");
    track.appendChild(sp);
  }
  ticker.appendChild(track);
  bar.append(whEl, ticker);
  node._xhHubWhShown = res.wh;
  return bar;
}

// 输入 / 拖拽过程中原地刷新读数条（不重建 DOM、不丢焦点）；live 更新不播换片动画
function updateResult(node, st, opts = {}) {
  const root = rootFor(node);
  const bar = root?.querySelector(".hub-result");
  if (!bar) return;
  const res = resultText(st);
  const whEl = bar.querySelector(".hub-wh");
  const cur = whEl?.querySelector(".cur");
  if (cur && cur.textContent !== res.wh) {
    const old = node._xhHubWhShown;
    if (opts.animate !== false && old && old !== res.wh && cur.textContent === old) {
      whEl.querySelector(".prev")?.remove();
      whEl.appendChild(h("span", "prev", old));
      whEl.classList.remove("swap");
      void whEl.offsetWidth;
      whEl.classList.add("swap");
    }
    cur.textContent = res.wh;
  }
  node._xhHubWhShown = res.wh;
  const track = bar.querySelector(".hub-ticker-track");
  if (track && track.dataset.sig !== res.sig) {
    track.dataset.sig = res.sig;
    track.textContent = "";
    for (let i = 0; i < 3; i++) {
      const sp = tickerSpan(res);
      if (i) sp.setAttribute("aria-hidden", "true");
      track.appendChild(sp);
    }
  }
}

function buildTabs(node, st) {
  const bar = h("div", "hub-tabs");
  for (const id of TABS) {
    const [labelKey, tipKey] = TAB_KEYS[id] || [id, id];
    const b = h("button", "hub-tab" + (st.tab === id ? " on" : ""), t(labelKey));
    b.type = "button";
    b.dataset.tab = id;
    b.title = t(tipKey);
    bar.appendChild(b);
  }
  return bar;
}

// 2026-12-17：对齐档徽章（8/16/32/64 四档，最高封顶 64；1/2/4 弱化显示，奇数显示「未对齐」）
function alignBadge(w, hh) {
  if (!(w > 0) || !(hh > 0)) return null;
  const tier = alignTier(w, hh);
  const k = commonPow2(w, hh);
  const lv = tier >= ALIGN_CAP ? "lv64" : tier >= 32 ? "lv32" : tier >= 16 ? "lv16" : tier >= 8 ? "lv8" : "lvlow";
  const text = k < 1 ? t("multiBadgeUnaligned") : t("multiBadge", tier);
  const tip = tier >= ALIGN_CAP
    ? t("multiTipCap", w, hh, ALIGN_CAP)
    : tier >= 32
      ? t("multiTipOk", w, hh, tier)
      : tier >= 8 ? t("multiTipLow", w, hh, tier) : t("multiTipWeak", w, hh);
  return { el: h("span", "hub-badge " + lv, text), tip };
}

function buildPreset(node, st, body) {
  const grid = h("div", "hub-grid3");
  for (const rid of PRESET_ORDER) {
    const b = h("button", "hub-rbtn" + (st.preset_ratio === rid ? " on" : ""), rid);
    b.type = "button";
    b.dataset.presetRatio = rid;
    grid.appendChild(b);
  }
  body.appendChild(grid);

  const list = h("div", "hub-slist");
  const sizes = SIZES[st.preset_ratio] || SIZES["1:1"];
  sizes.forEach(([w, hh], i) => {
    const active = st.preset_w === w && st.preset_h === hh;
    const row = h("div", "hub-row" + (active ? " on" : ""));
    row.dataset.presetRow = String(i);
    row.dataset.w = String(w);
    row.dataset.h = String(hh);
    // 三栏：左栏留空（顶部已选比例，不重复显示）、中栏尺寸、右栏实际倍数小字
    row.appendChild(h("span", "hub-ratio"));
    row.appendChild(h("span", "hub-size", `${w} × ${hh}`));
    const meta = h("span", "hub-meta");
    const badge = alignBadge(w, hh);
    if (badge) { row.title = badge.tip; meta.appendChild(badge.el); }
    row.appendChild(meta);
    list.appendChild(row);
  });
  body.appendChild(list);
}

function aspectOptions() {
  const zh = currentLang() === "zh";
  return Object.keys(ASPECT_RATIOS).map((k) => [k, zh ? (RATIO_LABELS_ZH[k] || k) : k]);
}

function buildRatio(node, st, body) {
  const manual = st.ratio_mode === "manual";
  // 宽高比（官方同款 ‹ 值 › 步进；手填宽高模式下不参与计算 → 变灰禁用）
  const fAspect = h("div", "hub-field");
  const aspectBox = makeStepBox({
    act: "aspect",
    value: st.ratio_aspect,
    options: aspectOptions(),
    title: t("aspectTip"),
    prevTip: t("stepPrev"),
    nextTip: t("stepNext"),
  });
  if (manual) {
    aspectBox.classList.add("dis");
    const sel = aspectBox.querySelector("select");
    if (sel) sel.disabled = true;
    aspectBox.querySelectorAll(".hub-step").forEach((b) => { b.disabled = true; });
  }
  fAspect.append(h("span", "hub-flabel", t("aspect")), aspectBox);
  body.appendChild(fAspect);

  // 自定义宽高比（仅选「自定义 (Custom)」时出现）
  if (st.ratio_aspect === CUSTOM_ASPECT) {
    const fCustom = h("div", "hub-field");
    const spacer = h("span", "hub-flabel", "");
    spacer.setAttribute("aria-hidden", "true");
    const pair = h("div", "hub-pair");
    for (const [key, act, val, tip] of [
      ["customW", "custom-w", st.custom_w, t("customTipW")],
      ["customH", "custom-h", st.custom_h, t("customTipH")],
    ]) {
      const box = h("div", "hub-fbox");
      box.appendChild(h("span", "hub-prefix", t(key)));
      const inp = document.createElement("input");
      inp.type = "text";
      inp.inputMode = "decimal";
      inp.spellcheck = false;
      inp.autocomplete = "off";
      inp.dataset.act = act;
      inp.value = fmtRatioNum(val);
      inp.title = tip;
      box.appendChild(inp);
      pair.appendChild(box);
    }
    fCustom.append(spacer, pair);
    body.appendChild(fCustom);
  }

  // 百万像素 (MP)（官方同款 − 值 + 步进：每次 0.01 MP，长按连加）
  const fMP = h("div", "hub-field");
  const mpBox = h("div", "hub-fbox hub-stepbox");
  const mpMinus = stepButton("mp", -1, t("mpMinus"));
  const mpPlus = stepButton("mp", 1, t("mpPlus"));
  const mpInput = document.createElement("input");
  mpInput.type = "text";
  mpInput.inputMode = "decimal";
  mpInput.spellcheck = false;
  mpInput.autocomplete = "off";
  mpInput.className = "hub-mpin";
  mpInput.dataset.act = "mp";
  mpInput.value = fmtMP(st.megapixels);
  mpInput.title = t("mpTip");
  if (manual) {
    mpBox.classList.add("dis");
    mpInput.readOnly = true;
    mpInput.tabIndex = -1;
    mpMinus.disabled = true;
    mpPlus.disabled = true;
  }
  mpBox.append(mpMinus, mpInput, mpPlus);
  fMP.append(h("span", "hub-flabel", t("mp")), mpBox);
  body.appendChild(fMP);

  // 倍数对齐（官方同款 − 值 + 步进：8 ~ 128、步进 4，共 31 档）
  const fMult = h("div", "hub-field");
  fMult.append(
    h("span", "hub-flabel", t("multiple")),
    makeStepBox({
      act: "multiple",
      value: String(st.multiple),
      options: MULT_OPTIONS.map((v) => [String(v), String(v)]),
      title: t("multipleTip"),
      prevTip: t("multMinus"),
      nextTip: t("multPlus"),
      clamp: true,
    })
  );
  body.appendChild(fMult);

  // 二段开关：按比例算 / 手填宽高
  const seg = h("div", "hub-seg");
  for (const [mode, key] of [["formula", "modeFormula"], ["manual", "modeManual"]]) {
    const b = h("button", "hub-segbtn" + (st.ratio_mode === mode ? " on" : ""), t(key));
    b.type = "button";
    b.dataset.tabseg = mode;
    seg.appendChild(b);
  }
  body.appendChild(seg);

  // 手填宽高（仅手动模式）
  if (st.ratio_mode === "manual") {
    const row = h("div", "hub-field");
    const spacer = h("span", "hub-flabel", "");
    spacer.setAttribute("aria-hidden", "true");
    const pair = h("div", "hub-pair");
    for (const [key, act, val] of [
      ["width", "manual-w", st.manual_w],
      ["height", "manual-h", st.manual_h],
    ]) {
      const box = h("div", "hub-fbox");
      box.appendChild(h("span", "hub-prefix", t(key)));
      const inp = document.createElement("input");
      inp.type = "text";
      inp.inputMode = "decimal";
      inp.spellcheck = false;
      inp.autocomplete = "off";
      inp.dataset.act = act;
      inp.value = String(Math.round(Number(val) || 0));
      inp.title = t("mathTip");
      box.appendChild(inp);
      pair.appendChild(box);
    }
    row.append(spacer, pair);
    body.appendChild(row);
  }

  // 预览（条 + 小卡）— 输入时单独重画这一块，不动输入框（焦点不丢）
  const host = h("div", "hub-prevhost");
  body.appendChild(host);
  paintRatioPreview(host, st);
}

function paintRatioPreview(host, st) {
  if (!host) return;
  const r = currentResult({ ...st, tab: "ratio" });
  host.innerHTML = "";

  const note = h("div", "hub-prevnote");
  // 解说文案收进悬停提示（页面上只留比例框 + 一行小字）
  note.title = r.mode === "manual"
    ? `${t("notManualMath")} · ${t("notManualSnap", r.mult)}`
    : `${t("notRatioFixed")} · ${t("notRatioMath")}`;
  const rw = h("div", "hub-prevrect-wrap");
  const rect = h("div", "hub-prevrect");
  const aspect = r.w / Math.max(1, r.h);
  // 比例框按卡片实际可用尺寸等比撑满（节点拉高/拉宽时跟着长；封顶避免拉伸后过大）
  const fitRect = () => {
    const availW = Math.max(12, rw.clientWidth - 8);
    const availH = Math.max(12, rw.clientHeight - 4);
    const capW = Math.min(availW, 360);
    const capH = Math.min(availH, 260);
    let pw, ph;
    if (capW / capH > aspect) { ph = capH; pw = Math.max(4, Math.round(capH * aspect)); }
    else { pw = capW; ph = Math.max(4, Math.round(capW / aspect)); }
    rect.style.width = pw + "px";
    rect.style.height = ph + "px";
  };
  fitRect();
  rw.appendChild(rect);

  const cap = h("div", "hub-prevcap", r.mode === "manual" ? t("modeManual") : aspectFullLabel(st));
  note.append(rw, cap);
  host.appendChild(note);
  try { host._xhRectRO?.disconnect(); } catch {}
  if (typeof ResizeObserver === "function") {
    const ro = new ResizeObserver(() => fitRect());
    ro.observe(rw);
    host._xhRectRO = ro;
  }
  requestAnimationFrame(fitRect);
}

function buildList(node, st, body) {
  const head = h("div", "hub-szhead");
  for (const [o, key, tipKey] of [
    ["portrait", "listPortrait", "tallTip"],
    ["landscape", "listLandscape", "wideTip"],
  ]) {
    const b = h("button", "hub-pill" + (st.orientation === o ? " on" : ""), t(key));
    b.type = "button";
    b.dataset.orient = o;
    b.title = t(tipKey);
    head.appendChild(b);
  }
  const gear = h("button", "hub-gear");
  gear.type = "button";
  gear.dataset.action = "open-panel";
  gear.title = t("listGearTip");
  gear.innerHTML = XH_GEAR_SVG;
  head.appendChild(gear);
  body.appendChild(head);

  const wrap = h("div", "hub-listwrap");
  const list = h("div", "hub-slist");
  st.sizes.forEach((pair, i) => {
    let [w, hh] = orient(pair, st.orientation);
    w = clampDim(snapDim(w, st.snap));
    hh = clampDim(snapDim(hh, st.snap));
    const row = h("div", "hub-row" + (i === st.selected ? " on" : ""));
    row.dataset.listIdx = String(i);
    // 三栏：左比例小字（如 3:4）、中尺寸、右实际倍数小字 + 推荐星标
    row.appendChild(h("span", "hub-ratio", ratioStr(w, hh)));
    row.appendChild(h("span", "hub-size", `${w} × ${hh}`));
    const meta = h("span", "hub-meta");
    if (isStarredPair(st, pair)) {
      const star = h("span", "hub-star");
      star.title = t("recommended");
      star.innerHTML = STAR_SVG;
      meta.appendChild(star);
    }
    const badge = alignBadge(w, hh);
    if (badge) { row.title = badge.tip; meta.appendChild(badge.el); }
    row.appendChild(meta);
    list.appendChild(row);
  });
  wrap.appendChild(list);
  body.appendChild(wrap);
  body.appendChild(h("div", "hub-hint", t("listHint", MAX_SIZES)));
}

function render(node) {
  const root = rootFor(node);
  if (!root) return;
  bindRoot(node, root);

  const st = readState(node);
  const acc = accentOf(node) || "#E8A33C";
  root.style.setProperty("--acc-tx", contrastText(acc));
  applySlotLabels(node);

  try { root.querySelector(".hub-prevhost")?._xhRectRO?.disconnect(); } catch {}
  const prevWh = node._xhHubWhShown || "";
  root.innerHTML = "";
  root.appendChild(buildTabs(node, st));
  root.appendChild(buildResultBar(node, st, prevWh));
  const body = h("div", "hub-body");
  if (st.tab === "ratio") buildRatio(node, st, body);
  else if (st.tab === "list") buildList(node, st, body);
  else buildPreset(node, st, body);
  root.appendChild(body);
}

function updateRatioPreview(node) {
  const root = rootFor(node);
  const host = root?.querySelector(".hub-prevhost");
  const st = readState(node);
  updateResult(node, st, { animate: false });
  if (!host) return;
  paintRatioPreview(host, st);
}

// ── 交互 ─────────────────────────────────────────────────────────────────────

function commit(node, patch, opts = {}) {
  const st = readState(node);
  const next = writeState(node, { ...st, ...patch });
  notifyGraphChanged();
  if (opts.rerender !== false) render(node);
  markDirty(node);
  return next;
}

function switchTab(node, tab) {
  if (!TABS.includes(tab)) return;
  const st = readState(node);
  if (st.tab === tab) return;
  commit(node, { tab });
}

function onPanelChanged(node) {
  render(node);
  notifyGraphChanged();
  markDirty(node);
}

function openPanel(node) {
  openListPanel(node, () => onPanelChanged(node));
}

// ── 步进器（官方习惯：− 百万像素 + / ‹ 宽高比 › / − 倍数对齐 +）──────────────

function stepParam(node, act, dir, times = 1) {
  if (!act || !dir) return false;
  const st = readState(node);
  if (act === "mp") {
    if (st.ratio_mode === "manual") return false;
    const cur = Math.max(0.1, Math.min(100, Number(st.megapixels) || 1));
    const next = Math.max(0.1, Math.min(100, Math.round((cur + dir * MP_STEP * times) * 100) / 100));
    if (Math.abs(next - cur) < 1e-9) return false;
    writeState(node, { ...st, megapixels: next });
    notifyGraphChanged();
    const root = rootFor(node);
    const inp = root?.querySelector('input[data-act="mp"]');
    if (inp) inp.value = fmtMP(next);
    updateRatioPreview(node);
    markDirty(node);
    return true;
  }
  if (act === "multiple") {
    const list = MULT_OPTIONS;
    let i = list.indexOf(Number(st.multiple));
    if (i < 0) i = 0;
    const ni = Math.max(0, Math.min(list.length - 1, i + dir));
    if (ni === i) return false;
    commit(node, { tab: "ratio", multiple: list[ni] });
    return true;
  }
  if (act === "aspect") {
    if (st.ratio_mode === "manual") return false;
    const keys = Object.keys(ASPECT_RATIOS);
    let i = keys.indexOf(st.ratio_aspect);
    if (i < 0) i = 0;
    const ni = (i + dir + keys.length) % keys.length;
    commit(node, { tab: "ratio", ratio_aspect: keys[ni] });
    return true;
  }
  return false;
}

const STEP_HOLD_DELAY = 380;
const STEP_HOLD_REPEAT = 85;

function stopStepHold(node) {
  const s = node?._xhHubStep;
  if (!s) return;
  node._xhHubStep = null;
  clearTimeout(s.timer);
  clearInterval(s.interval);
  window.removeEventListener("pointerup", s.onUp, true);
  window.removeEventListener("pointercancel", s.onUp, true);
  window.removeEventListener("blur", s.onUp, true);
  if (s.repeated) {
    // 长按松手后的那次 click 不再单独加一步
    node._xhHubStepBlock = true;
    clearTimeout(node._xhHubStepBlockT);
    node._xhHubStepBlockT = setTimeout(() => { node._xhHubStepBlock = false; }, 420);
  }
}

function startStepHold(node, btn) {
  const act = btn.dataset.step;
  const dir = Number(btn.dataset.dir) || 0;
  if (!act || !dir) return;
  stopStepHold(node);
  const s = { act, dir, repeated: false, timer: 0, interval: 0 };
  s.onUp = () => stopStepHold(node);
  window.addEventListener("pointerup", s.onUp, true);
  window.addEventListener("pointercancel", s.onUp, true);
  window.addEventListener("blur", s.onUp, true);
  s.timer = setTimeout(() => {
    s.repeated = true;
    let ticks = 0;
    const tick = () => {
      const root = rootFor(node);
      const fresh = root?.querySelector(`[data-step="${s.act}"][data-dir="${s.dir}"]`);
      // 0.01 的单步很细：长按后逐级加速（×1 → ×5 → ×10），单点仍严格 0.01
      const times = s.act === "mp" ? (ticks < 4 ? 1 : ticks < 10 ? 5 : 10) : 1;
      if (!fresh || fresh.disabled || stepParam(node, s.act, s.dir, times) === false) {
        stopStepHold(node);
      }
    };
    tick();
    const rate = () => {
      if (!node._xhHubStep || node._xhHubStep !== s) return;
      clearInterval(s.interval);
      s.interval = setInterval(() => {
        ticks++;
        tick();
        if (ticks === 14) rate(); // 连按一阵后提速
      }, ticks >= 14 ? 55 : STEP_HOLD_REPEAT);
    };
    rate();
  }, STEP_HOLD_DELAY);
  node._xhHubStep = s;
}

function onRootClick(node, e) {
  const el = e.target instanceof Element ? e.target : e.target?.parentElement;
  if (!el) return;

  const stepBtn = el.closest("[data-step]");
  if (stepBtn) {
    e.stopPropagation();
    if (node._xhHubStepBlock) { node._xhHubStepBlock = false; return; }
    if (!stepBtn.disabled) stepParam(node, stepBtn.dataset.step, Number(stepBtn.dataset.dir) || 0);
    return;
  }
  const tabBtn = el.closest("[data-tab]");
  if (tabBtn) {
    e.stopPropagation();
    switchTab(node, tabBtn.dataset.tab);
    return;
  }
  const ratioBtn = el.closest("[data-preset-ratio]");
  if (ratioBtn) {
    e.stopPropagation();
    const id = ratioBtn.dataset.presetRatio;
    if (!SIZES[id]) return;
    const d = DEFAULT_PER_RATIO[id] || SIZES[id][0];
    commit(node, { tab: "preset", preset_ratio: id, preset_w: d[0], preset_h: d[1] });
    return;
  }
  const presetRow = el.closest("[data-preset-row]");
  if (presetRow) {
    e.stopPropagation();
    const w = parseInt(presetRow.dataset.w, 10);
    const hh = parseInt(presetRow.dataset.h, 10);
    if (!Number.isFinite(w) || !Number.isFinite(hh)) return;
    commit(node, { tab: "preset", preset_w: w, preset_h: hh });
    return;
  }
  const pill = el.closest("[data-orient]");
  if (pill) {
    e.stopPropagation();
    commit(node, { tab: "list", orientation: pill.dataset.orient });
    return;
  }
  const gearBtn = el.closest('[data-action="open-panel"]');
  if (gearBtn) {
    e.stopPropagation();
    openPanel(node);
    return;
  }
  const row = el.closest("[data-list-idx]");
  if (row) {
    e.stopPropagation();
    const idx = parseInt(row.dataset.listIdx, 10);
    if (Number.isFinite(idx)) commit(node, { tab: "list", selected: idx });
    return;
  }
  const seg = el.closest("[data-tabseg]");
  if (seg) {
    e.stopPropagation();
    const mode = seg.dataset.tabseg;
    const st = readState(node);
    if (st.ratio_mode === mode) return;
    const patch = { tab: "ratio", ratio_mode: mode };
    if (mode === "manual") {
      const cur = currentResult({ ...st, tab: "ratio" });
      patch.manual_w = cur.w;
      patch.manual_h = cur.h;
    }
    commit(node, patch);
    return;
  }
}

function normalizeInput(node, el) {
  const act = el.dataset?.act;
  if (!act) return;
  let st = readState(node);
  if (act === "mp") {
    el.value = fmtMP(st.megapixels);
  } else if (act === "custom-w") {
    el.value = fmtRatioNum(st.custom_w);
  } else if (act === "custom-h") {
    el.value = fmtRatioNum(st.custom_h);
  } else if (act === "manual-w" || act === "manual-h") {
    const r = currentResult({ ...st, tab: "ratio" });
    if (act === "manual-w") {
      st = writeState(node, { ...st, manual_w: r.w });
      el.value = String(r.w);
    } else {
      st = writeState(node, { ...st, manual_h: r.h });
      el.value = String(r.h);
    }
    notifyGraphChanged();
    updateRatioPreview(node);
    markDirty(node);
  }
}

function onRootChange(node, e) {
  const el = e.target;
  if (!el) return;
  if (el.tagName === "INPUT") { normalizeInput(node, el); return; }
  if (el.tagName !== "SELECT") return;
  const act = el.dataset.act;
  if (!act) return;
  e.stopPropagation();

  if (act === "aspect") {
    commit(node, { tab: "ratio", ratio_aspect: el.value });
    return;
  }
  if (act === "multiple") {
    const m = Number(el.value);
    commit(node, { tab: "ratio", multiple: Number.isFinite(m) ? m : 8 });
  }
}

function onRootInput(node, e) {
  const el = e.target;
  if (!el || el.tagName !== "INPUT") return;
  const act = el.dataset?.act;
  if (!act) return;
  const v = safeMathEval(el.value);
  const st = readState(node);
  if (act === "mp") {
    if (!Number.isFinite(v) || v <= 0) return;
    writeState(node, { ...st, megapixels: v });
  } else if (act === "custom-w" || act === "custom-h") {
    if (!Number.isFinite(v) || v <= 0) return;
    writeState(node, { ...st, [act === "custom-w" ? "custom_w" : "custom_h"]: v });
  } else if (act === "manual-w" || act === "manual-h") {
    if (!Number.isFinite(v) || v <= 0) return;
    writeState(node, { ...st, [act === "manual-w" ? "manual_w" : "manual_h"]: v });
  } else {
    return;
  }
  notifyGraphChanged();
  updateRatioPreview(node);
  markDirty(node);
}

function stepManual(node, act, dir) {
  const st = readState(node);
  const step = Math.max(1, Number(st.multiple) || 8);
  const base = act === "manual-w" ? st.manual_w : st.manual_h;
  const next = clampDim(base + dir * step);
  const patch = act === "manual-w" ? { manual_w: next } : { manual_h: next };
  writeState(node, { ...st, ...patch });
  const root = rootFor(node);
  const inp = root?.querySelector(`input[data-act="${act}"]`);
  if (inp) inp.value = String(next);
  notifyGraphChanged();
  updateRatioPreview(node);
  markDirty(node);
}

function onRootKeydown(node, e) {
  const tgt = e.target;
  if (!tgt) return;
  const tag = tgt.tagName;
  if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") {
    e.stopPropagation();
    if (tag === "INPUT" && e.key === "Enter") {
      e.preventDefault();
      tgt.blur();
      return;
    }
    if (tag === "INPUT" && tgt.dataset.act === "mp" && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
      e.preventDefault();
      stepParam(node, "mp", e.key === "ArrowUp" ? 1 : -1);
      return;
    }
    if (tag === "INPUT" && (tgt.dataset.act === "manual-w" || tgt.dataset.act === "manual-h")) {
      if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        e.preventDefault();
        stepManual(node, tgt.dataset.act, e.key === "ArrowUp" ? 1 : -1);
      }
    }
  }
}

function onRootPointerDown(node, e) {
  const tgt = e.target;
  const stepBtn = tgt?.closest?.("[data-step]");
  if (stepBtn) {
    if (stepBtn.disabled) return;
    e.stopPropagation();
    startStepHold(node, stepBtn);
    return;
  }
}

// ── 端口名与语言 ─────────────────────────────────────────────────────────────

function applySlotLabels(node) {
  const labels = { width: t("slotWidth"), height: t("slotHeight") };
  let changed = false;
  for (const s of node.outputs || []) {
    const lb = labels[s.name];
    if (lb && s.label !== lb) { s.label = lb; changed = true; }
  }
  if (changed) {
    try { node.graph?.trigger?.("node:slot-label:changed", { nodeId: node.id, slotType: 1 }); } catch {}
    try { node.setDirtyCanvas?.(true, true); } catch {}
  }
}

function buildHelp() {
  return {
    title: t("helpTitle"),
    tagline: t("helpTagline"),
    sections: [
      { heading: t("helpTabsHeading"), defs: t("helpTabsDefs") },
      { heading: t("helpOutHeading"), body: t("helpOutBody") },
      { heading: t("helpCompatHeading"), body: t("helpCompatBody") },
    ],
    footer: t("helpFooter"),
  };
}

// ── 节点挂载 ─────────────────────────────────────────────────────────────────

function setupHubNode(node) {
  hideJsonWidget(node.widgets, HIDDEN_INPUT);
  node.size = [NODE_W, NODE_H];

  const root = document.createElement("div");
  root.className = "hub-root";

  const widget = node.addDOMWidget("resolution_hub_ui", "custom", root, {
    getValue: () => readState(node),
    setValue: () => {},
    getMinHeight: () => WIDGET_H,
    margin: 4,
    serialize: false,
  });
  applyAdaptiveCanvasOnly(widget);
  installCanvasZoomPassthrough(root);
  installNativeTextMenu(root);
  installNodeAccent(node, root);
  bindRoot(node, root);
  // 2026-12-17：节点可拖角/边放大缩小（之前 resizable=false + 固定高，用户反馈「拖角放大不了」）。
  // 下限用常量 WIDGET_H（家庭约定：⛔ 量当前 DOM 高度，否则拉高后下限跟着涨、缩不回去）。
  node._xhHubFloorOff = installResizeFloor(root, () => WIDGET_H, () => {
    // 松手后把宽度兜回 240：再窄页签文字全变「比例…」了（Vue 对宽度没有拖动中下限）。
    try { if (node.size && node.size[0] < 240) node.setSize([240, node.size[1]]); } catch {}
  });

  node._xhHubRoot = root;
  node._xhHubWidget = widget;
  applySlotLabels(node);

  // 等 configure() 灌完存档状态再首绘（Vue Compat #8）
  queueMicrotask(() => {
    render(node);
    requestAnimationFrame(() => { try { applySlotLabels(node); } catch {} });
  });
}

app.registerExtension({
  name: "XiaoHei.ResolutionHub",

  beforeRegisterNodeDef(nodeType, nodeData) {
    if (nodeData?.name !== CLASS) return;
    if (nodeType.prototype._xhHubPatched) return;
    nodeType.prototype._xhHubPatched = true;

    injectCSS();

    const _configure = nodeType.prototype.onConfigure;
    nodeType.prototype.onConfigure = function () {
      const r = _configure?.apply(this, arguments);
      if (this._xhHubRoot) render(this);
      applySlotLabels(this);
      return r;
    };

    const _removed = nodeType.prototype.onRemoved;
    nodeType.prototype.onRemoved = function () {
      closeListPanelFor(this);
      try { this._xhHubFloorOff?.(); } catch {}
      this._xhHubFloorOff = null;
      try { stopStepHold(this); } catch {}
      clearTimeout(this._xhHubStepBlockT);
      this._xhHubStepBlock = false;
      return _removed?.apply(this, arguments);
    };
  },

  nodeCreated(node) {
    if (node.comfyClass !== CLASS) return;
    setupHubNode(node);
  },

  setup() {
    onLangChanged(() => {
      try { registerNodeHelp(CLASS, buildHelp()); } catch {}
      const seen = new Set();
      const visit = (graph) => {
        if (!graph || seen.has(graph)) return;
        seen.add(graph);
        for (const n of graph._nodes || graph.nodes || []) {
          if (!n) continue;
          if ((n.comfyClass === CLASS || n.type === CLASS) && n._xhHubRoot) {
            try { render(n); } catch {}
            try { applySlotLabels(n); } catch {}
          }
          const inner = n.subgraph || n.graph || n._graph;
          if (inner && inner !== graph) visit(inner);
        }
      };
      visit(app.graph);
    }, { tag: "xh-resolution-hub" });
  },

  getNodeMenuItems(node) {
    if (node?.comfyClass !== CLASS) return [];
    return [
      { content: t("menuSettings"), callback: () => openPanel(node) },
    ];
  },
});

// ── 帮助 / 设置注册 ──────────────────────────────────────────────────────────
registerNodeHelp(CLASS, buildHelp());

registerNodeSettings(CLASS, {
  title: () => t("panelTitle"),
  onChange: (node) => { try { render(node); } catch {} },
  ownMenuItem: true,
  open: (node) => openPanel(node),
  closeFor: (node) => closeListPanelFor(node),
});

// ── graphToPrompt：注入隐藏输入 XHResolutionHubState ─────────────────────────
// 只注入、不裁剪（Export (API) 复用同一份输出）；找不到节点用默认状态兜底。
function buildIndex() {
  const index = new Map();
  const seen = new Set();
  const visit = (graph) => {
    if (!graph || seen.has(graph)) return;
    seen.add(graph);
    for (const n of graph._nodes || graph.nodes || []) {
      if (!n) continue;
      if (n.comfyClass === CLASS || n.type === CLASS) index.set(String(n.id), n);
      const inner = n.subgraph || n.graph || n._graph;
      if (inner && inner !== graph) visit(inner);
    }
  };
  visit(app.graph);
  return index;
}

function findNode(index, id) {
  const s = String(id);
  if (index.has(s)) return index.get(s);
  const tail = s.includes(":") ? s.slice(s.lastIndexOf(":") + 1) : null;
  return tail && index.has(tail) ? index.get(tail) : null;
}

const _origGraphToPrompt_fn = app.graphToPrompt;
const _origGraphToPrompt = (...a) => _origGraphToPrompt_fn.apply(app, a);
app.graphToPrompt = async function (...args) {
  const result = await _origGraphToPrompt(...args);
  try {
    const out = result?.output;
    if (out) {
      let index = null;
      for (const id in out) {
        const entry = out[id];
        if (!entry || entry.class_type !== CLASS) continue;
        if (!index) index = buildIndex();
        const node = findNode(index, id);
        const state = node ? readState(node) : normalizeState({});
        entry.inputs = entry.inputs || {};
        entry.inputs[HIDDEN_INPUT] = JSON.stringify(state || DEFAULT_STATE);
      }
    }
  } catch (e) {
    console.error("[XiaoHei] 分辨率 小黑：状态注入失败，已原样提交; prompt sent unchanged", e);
  }
  return result;
};

export { openPanel };
