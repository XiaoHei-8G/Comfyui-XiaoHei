import { L, catName, applyI18nDOM } from "./i18n.mjs";
import { xhIconHTML } from "../xh_ui_kit.js";
// Prompt Presets XiaoHei: the node face. ONE DOM widget, both renderers.
// 2026-12-24 四段式改版（高保真草图 pp_ui_redesign_sketch.html 定稿）：
//   ① 找（全宽搜索 + 收藏/最近/分类快捷） ② 看（橘猫主视觉预设卡）
//   ③ 调（主体/背景，操作按钮悬停显现） ④ 出（成品提示词标题 + 直达复制）
//   折叠策略条收纳 显示/输出 双开关、运行策略与混搭入口；功能一个没删，契约与双开关真源不动。
// 字号跟随 ComfyUI 的 Textarea font size，但倍率上限 1.4x（24px 档不挤压）：
const tSize = (px) => `calc(clamp(10px, var(--comfy-textarea-font-size, 10px), 14px) * ${px} / 10 * var(--pix-text-zoom, 1))`;
import { POPUP_CSS } from "./popup.mjs";

// 四段式内容与标题栏合计约 668px；前端拖拽实时下限读的是这个常量（不是 root.style.minHeight），
// 抬到 580 后实时下限 ≈ 580 + 标题栏 90 = 670，拖到底就停住，松手不再往上弹。
export const WIDGET_MIN_H = 580;

let cssDone = false;
export function injectCSS() {
  if (cssDone) return;
  cssDone = true;
  const s = document.createElement("style");
  s.id = "xh-presets-css";
  s.textContent = FACE_CSS + POPUP_CSS;
  document.head.appendChild(s);
}

const A = "var(--pix-acc, var(--xh-primary, #E8A33C))";
const FACE_CSS = `
.pix-presets-root{position:relative;box-sizing:border-box;width:100%;height:100%;display:flex;flex-direction:column;gap:8px;
  padding:10px 12px 12px;font-family:inherit;font-size:11px;color:var(--foreground);overflow:visible;min-height:0}
.pix-presets-root > *{flex-shrink:0}
/* 四段分组卡：与官方变量同色系，凹一档，不引入自造色值 */
.pix-presets-sec{display:grid;gap:8px;padding:8px 10px;border:1px solid var(--border);border-radius:10px;background:var(--secondary);min-width:0}
.pix-presets-q{flex:1 1 auto;min-width:0;height:30px;box-sizing:border-box;display:flex;align-items:center;gap:8px;
  padding:0 10px;background:var(--background);border:1px solid var(--border);border-radius:8px;cursor:text}
.pix-presets-q:focus-within{border-color:${A}}
.pix-presets-q-ic{flex:0 0 auto;color:var(--muted-foreground);line-height:0;display:inline-flex}
.pix-presets-q-ic svg{width:14px;height:14px}
.pix-presets-q input{flex:1 1 auto;width:0;min-width:0;height:100%;margin:0;padding:0;background:none;border:0;outline:none;
  color:var(--foreground);font-family:var(--font-sans, ui-sans-serif, system-ui, sans-serif);font-variant-numeric:tabular-nums;
  font-size:${tSize(11)}}
.pix-presets-q input::placeholder{color:var(--muted-foreground)}
.pix-presets-quick{display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0}
.pix-presets-chip{display:inline-flex;align-items:center;gap:5px;height:22px;padding:0 9px;box-sizing:border-box;
  border:1px solid var(--border);border-radius:999px;background:transparent;color:var(--muted-foreground);font:inherit;
  font-size:${tSize(10)};white-space:nowrap;cursor:pointer}
.pix-presets-chip:hover{color:var(--foreground);border-color:${A}}
.pix-presets-chip.is-on{color:var(--foreground);border-color:var(--foreground)}
.pix-presets-chip .pix-presets-chip-ic{line-height:0;display:inline-flex}
.pix-presets-chip .pix-presets-chip-ic svg{width:11px;height:11px}
.pix-presets-chip-cat{margin-left:auto;border-radius:7px;background:var(--background);cursor:pointer;user-select:none}
.pix-presets-chip-cat .pix-presets-chip-ic svg{width:10px;height:10px}
.pix-presets-combo-l{flex:1 1 auto;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pix-presets-dot{display:none;flex:0 0 auto;width:6px;height:6px;border-radius:50%;background:${A}}
.pix-presets-dot.is-mine{background:var(--foreground)}
.pix-presets-dot.is-edited{background:var(--muted-foreground)}
.pix-presets-rnd{display:none;flex:0 0 auto;color:${A};line-height:0}
.pix-presets-rnd svg{width:13px;height:13px}
.pix-presets-combo.is-random .pix-presets-rnd{display:inline-flex}
.pix-presets-combo.is-random .pix-presets-dot{display:none}
/* ② 看：主视觉预设卡（橘猫配图提到卡片级） */
.pix-presets-hero{display:grid;grid-template-columns:120px minmax(0,1fr);gap:12px;align-items:stretch}
.pix-presets-pic{position:relative;width:120px;height:120px;border-radius:8px;overflow:hidden;background:var(--background);
  border:1px solid var(--border);cursor:zoom-in;display:flex;align-items:center;justify-content:center;
  color:var(--muted-foreground);font-size:10px;text-align:center;line-height:1.3;box-sizing:border-box}
.pix-presets-pic img{width:100%;height:100%;object-fit:cover;display:block;transition:transform .35s cubic-bezier(.22,1,.36,1)}
.pix-presets-pic:hover img{transform:scale(1.08)}
/* 混搭＝左右双联卡：两张橘猫各占一列，中间 4px 缝 + 家族「+」徽章（替换原版对角斜切） */
.pix-presets-pic.is-mix{display:grid;grid-template-columns:1fr 1fr;gap:4px}
.pix-presets-pic.is-mix img{width:100%;height:100%;object-fit:cover;object-position:center}
.pix-presets-pic.is-mix:hover img{transform:none}
.pix-presets-dual-plus{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:2;
  width:18px;height:18px;border-radius:50%;background:var(--secondary);border:1px solid var(--border);
  color:${A};display:flex;align-items:center;justify-content:center;pointer-events:none;box-shadow:0 1px 4px rgba(0,0,0,.35)}
.pix-presets-dual-plus svg{width:10px;height:10px}
.pix-presets-pic-zoom{position:absolute;right:6px;bottom:6px;width:22px;height:22px;border-radius:6px;
  background:rgba(0,0,0,.55);border:1px solid var(--border);display:flex;align-items:center;justify-content:center;
  opacity:0;transition:opacity .2s;pointer-events:none}
.pix-presets-pic:hover .pix-presets-pic-zoom{opacity:1}
.pix-presets-pic-zoom svg{width:12px;height:12px}
.pix-presets-hero-r{display:grid;align-content:space-between;gap:8px;min-width:0}
.pix-presets-hero-top{display:flex;align-items:center;gap:6px;min-width:0}
.pix-presets-hero-cat{flex:0 0 auto;color:var(--muted-foreground);font-size:${tSize(10)};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:56px}
.pix-presets-hero-name{flex:1 1 auto;min-width:0;display:flex;align-items:center;gap:5px;cursor:pointer;user-select:none;
  font-size:${tSize(15)};font-weight:600;color:var(--foreground);white-space:nowrap}
.pix-presets-hero-name:hover .pix-presets-combo-l{color:${A}}
.pix-presets-hero-name .pix-presets-combo-a{line-height:0;display:inline-flex;color:var(--muted-foreground)}
.pix-presets-hero-name .pix-presets-combo-a svg{width:10px;height:10px}
.pix-presets-arrow{flex:0 0 auto;width:22px;height:22px;padding:0;display:inline-flex;align-items:center;justify-content:center;
  border:1px solid var(--border);border-radius:6px;background:transparent;color:var(--muted-foreground);cursor:pointer;font:inherit}
.pix-presets-arrow:hover{border-color:${A};color:var(--foreground)}
.pix-presets-arrow svg{width:12px;height:12px}
.pix-presets-star{flex:0 0 auto;width:26px;height:26px;padding:0;display:inline-flex;align-items:center;justify-content:center;
  border:1px solid var(--border);border-radius:7px;background:transparent;color:var(--muted-foreground);cursor:pointer;font:inherit}
.pix-presets-star:hover{border-color:${A};color:var(--foreground)}
.pix-presets-star.is-on{border-color:${A};color:${A}}
.pix-presets-star svg{width:13px;height:13px}
/* 胶囊槽统一口径 §13.100：凹面板一档 + 圆角 10；格透明灰字圆角 7 高 22；
   只有激活态淡主色 16% + inset 描边。同屏只允许一个淡主色格（策略条内用中性描边变体）。 */
.pix-presets-slot{display:flex;align-items:center;gap:2px;padding:2px;background:var(--background);
  border:1px solid var(--border);border-radius:10px;min-width:0;box-sizing:border-box}
/* 特异性对齐家族光泽规则 [data-xh-gloss="1"] .lg-node[data-xh-family="1"] .bg-node button (0,4,1)，
   后者给所有节点按钮强加了 !important 渐变与内发光；这里同特异性且本样式后插入，才能压回胶囊槽口径。 */
.pix-presets-root.pix-presets-root .pix-presets-slot.pix-presets-slot button{flex:1 1 0;min-width:0;height:22px;padding:0 8px;
  border:1px solid transparent;border-radius:7px;background:transparent !important;background-image:none !important;
  box-shadow:none !important;color:var(--muted-foreground);font:inherit;font-size:${tSize(11)};white-space:nowrap;cursor:pointer;
  display:inline-flex;align-items:center;justify-content:center;gap:5px}
.pix-presets-root.pix-presets-root .pix-presets-slot.pix-presets-slot button:hover{color:var(--foreground)}
.pix-presets-root.pix-presets-root .pix-presets-slot.pix-presets-slot button.is-sel,
.pix-presets-root.pix-presets-root .pix-presets-slot.pix-presets-slot button.is-active{
  background:color-mix(in srgb, ${A} 16%, transparent) !important;background-image:none !important;
  box-shadow:inset 0 0 0 1px ${A} !important;color:var(--foreground) !important}
.pix-presets-root.pix-presets-root .pix-presets-slot.pix-presets-slot button:disabled{
  opacity:.35;cursor:default;background:transparent !important;box-shadow:none !important}
.pix-presets-mode-row{display:flex;align-items:center;gap:6px;min-width:0}
.pix-presets-mode-row .pix-presets-slot{flex:1 1 auto}
.pix-presets-mini{height:26px;padding:0 10px;box-sizing:border-box;border:1px solid var(--border);border-radius:7px;
  background:transparent;color:var(--muted-foreground);font:inherit;font-size:${tSize(11)};display:inline-flex;
  align-items:center;justify-content:center;gap:5px;white-space:nowrap;cursor:pointer;min-width:0;overflow:hidden;text-overflow:ellipsis}
.pix-presets-mini:hover{border-color:${A};color:var(--foreground)}
.pix-presets-mini .pix-presets-mini-ic{line-height:0;display:inline-flex;flex:0 0 auto}
.pix-presets-mini .pix-presets-mini-ic svg{width:11px;height:11px}
.pix-presets-mini-add{border-style:dashed;color:${A}}
.pix-presets-mini-add:hover{color:${A}}
.pix-presets-mini-add[hidden]{display:none}
.pix-presets-mixadd-text{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pix-presets-best,.pix-presets-mix{color:var(--muted-foreground);font-size:${tSize(10)};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pix-presets-best[hidden],.pix-presets-mix[hidden]{display:none}
.pix-presets-mix{display:flex;gap:4px;align-items:center;padding:2px 0}
.pix-presets-mixlab{flex:0 0 auto;color:${A};font-weight:600;white-space:nowrap}
.pix-presets-mix .pix-presets-combo{flex:1 1 auto;min-width:0;height:22px;box-sizing:border-box;display:flex;align-items:center;gap:6px;
  padding:0 8px;background:var(--background);border:1px solid var(--border);border-radius:7px;color:var(--foreground);cursor:pointer;user-select:none}
.pix-presets-mix .pix-presets-combo:hover{border-color:${A}}
.pix-presets-mix.is-off .pix-presets-mixlab,.pix-presets-mix.is-off .pix-presets-combo-l{color:var(--muted-foreground)}
.pix-presets-mix.is-off .pix-presets-combo-l{font-style:italic}
.pix-presets-mix.is-edit{opacity:.45;cursor:default}
.pix-presets-mix.is-edit > *{pointer-events:none}
.pix-presets-mix.is-edit .pix-presets-btn:disabled{opacity:1}
.pix-presets-btn{height:22px;min-width:24px;box-sizing:border-box;padding:0 8px;display:inline-flex;align-items:center;
  justify-content:center;gap:4px;background:var(--secondary);border:1px solid var(--border);border-radius:7px;color:var(--muted-foreground);cursor:pointer;
  user-select:none;font:inherit;white-space:nowrap}
.pix-presets-btn:hover{border-color:${A};color:var(--foreground)}
.pix-presets-btn.is-on{color:${A}}
.pix-presets-btn.is-sel{background:${A};border-color:${A};color:#fff}
.pix-presets-btn.is-flashing{background:${A};border-color:${A};color:var(--xh-on-primary, #fff)}
.pix-presets-btn:disabled{opacity:.4;cursor:default;border-color:var(--border);color:var(--muted-foreground)}
.pix-presets-icon{padding:0;width:24px;font-size:13px}
/* ③ 调：主体 / 背景（标签与悬停显现的操作按钮同行，输入框独立整行，24px 字号档 0 重叠） */
.pix-presets-fields{display:grid;grid-template-columns:max-content minmax(0,1fr) auto;column-gap:6px;row-gap:4px;align-items:center;min-height:0}
.pix-presets-field{display:contents}
.pix-presets-flabel{max-width:96px;color:var(--muted-foreground);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pix-presets-field-top{display:flex;align-items:center;justify-content:space-between;gap:6px;min-height:20px}
.pix-presets-fcell{position:relative;height:2em;min-width:0;font-size:${tSize(11)}}
.pix-presets-finput{position:absolute;left:0;top:0;width:100%;height:2em;box-sizing:border-box;margin:0;padding:3px 6px;
  resize:none;overflow:hidden;white-space:pre;line-height:1.3;background:var(--background);border:1px solid var(--border);border-radius:8px;
  color:var(--foreground);font-family:var(--font-sans, ui-sans-serif, system-ui, sans-serif);font-variant-numeric:tabular-nums;
  font-size:${tSize(11)};outline:none}
.pix-presets-finput:focus{border-color:${A}}
.pix-presets-finput.is-open{z-index:6;white-space:pre-wrap;word-break:break-word;overflow-y:auto;
  box-shadow:0 6px 18px rgba(0,0,0,.55)}
.pix-presets-finput:disabled{color:var(--muted-foreground);font-style:italic}
.pix-presets-fbtns{display:flex;gap:4px;flex:0 0 auto}
.pix-presets-freset{flex:0 0 auto;width:22px;height:22px;padding:0;display:inline-flex;align-items:center;
  justify-content:center;border:1px solid var(--border);background:var(--background);color:var(--muted-foreground);border-radius:7px;cursor:pointer;
  font-size:12px;line-height:1}
.pix-presets-freset:hover{border-color:${A};color:var(--foreground)}
.pix-presets-freset:disabled{opacity:.4;cursor:default;border-color:var(--border);color:var(--muted-foreground)}
.pix-presets-freset.is-flashing{background:${A};border-color:${A};color:var(--xh-on-primary, #fff)}
.pix-presets-freset[hidden]{display:none}
/* Subject + Background：两行独立网格，标签+操作在上、输入框在下 */
.pix-presets-fields.is-big{display:flex;flex-direction:column;align-items:stretch;gap:8px}
.pix-presets-fields.is-big .pix-presets-field{display:grid;gap:3px}
.pix-presets-fields.is-big .pix-presets-flabel{max-width:none;font-size:${tSize(11)};line-height:1.3}
.pix-presets-fields.is-big .pix-presets-fbtns{opacity:.55;transition:opacity .18s}
.pix-presets-fields.is-big .pix-presets-field:hover .pix-presets-fbtns,
.pix-presets-fields.is-big .pix-presets-field:focus-within .pix-presets-fbtns{opacity:1}
.pix-presets-fields.is-big .pix-presets-freset{width:20px;height:20px;border-radius:6px}
.pix-presets-fields.is-big .pix-presets-fcell{height:3.3em}
.pix-presets-fields.is-big .pix-presets-finput{height:3.3em;padding:6px 9px;white-space:pre-wrap;word-break:break-word}
.pix-presets-fcell.is-more::after{content:"…";position:absolute;right:1px;bottom:1px;left:1px;height:1.3em;line-height:1.3;
  padding:0 6px 3px 0;text-align:right;color:${A};font-weight:700;pointer-events:none;
  background:linear-gradient(var(--background),var(--background)) bottom/100% 3px no-repeat,
  linear-gradient(90deg,rgba(0,0,0,0) calc(100% - 46px),var(--background) calc(100% - 26px)) top/100% 14px no-repeat;
  border-radius:0 0 7px 7px}
.pix-presets-freset.is-paste:not(:disabled):not(.is-flashing){color:${A}}
.pix-presets-freset.is-paste:not(:disabled):not(.is-flashing):hover{border-color:${A}}
.pix-presets-freset.is-clear:not(:disabled){color:var(--muted-foreground)}
.pix-presets-freset.is-clear:not(:disabled):hover{border-color:${A};color:var(--foreground)}
.pix-presets-finput.is-wired:disabled{color:${A};font-style:normal;border-style:dashed;border-color:${A}}
.pix-presets-wired{color:${A}}
/* ④ 出：成品提示词标题 + 直达复制 */
.pix-presets-out-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.pix-presets-out-title{display:flex;align-items:center;gap:6px;color:var(--muted-foreground);font-size:${tSize(11)}}
.pix-presets-out-title svg{width:12px;height:12px;color:${A}}
.pix-presets-copy-btn{height:22px;padding:0 9px;box-sizing:border-box;border:1px solid var(--border);border-radius:7px;
  background:transparent;color:var(--muted-foreground);font:inherit;font-size:${tSize(11)};display:inline-flex;
  align-items:center;justify-content:center;gap:5px;white-space:nowrap;cursor:pointer}
.pix-presets-copy-btn:hover{border-color:${A};color:var(--foreground)}
.pix-presets-copy-btn svg{width:11px;height:11px}
.pix-presets-langbar{display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0}
.pix-presets-langhint{display:flex;align-items:center;gap:6px;color:var(--muted-foreground);font-size:${tSize(10)};line-height:1.3}
.pix-presets-langhint[hidden]{display:none}
.pix-presets-langhint button{height:18px;padding:0 6px;box-sizing:border-box;border:1px solid var(--border);
  border-radius:5px;background:transparent;color:${A};font:inherit;font-size:${tSize(10)};white-space:nowrap;cursor:pointer}
.pix-presets-langhint button:hover{border-color:${A}}
[data-testid="app-mode-widget-item"] .pix-presets-root .pix-presets-prev{flex:1 1 auto !important}
.pix-presets-prev{flex:1 1 0 !important;min-height:62px;box-sizing:border-box;padding:8px 10px;background:var(--background);
  border:1px solid var(--border);border-radius:8px;color:var(--foreground);
  font-family:var(--font-sans, ui-sans-serif, system-ui, sans-serif);font-variant-numeric:tabular-nums;font-size:${tSize(11)};
  line-height:1.45;overflow-y:auto;white-space:pre-wrap;word-break:break-word;user-select:text;cursor:text}
.pix-presets-prev.is-warn{color:var(--muted-foreground)}
.pix-presets-prev .pix-presets-note{display:block;margin-bottom:4px;color:${A}}
.pix-presets-upd{display:flex;align-items:center;gap:6px;padding:3px 6px;border-radius:6px;background:var(--secondary);
  border:1px solid var(--border);color:var(--foreground);font-size:${tSize(10)}}
.pix-presets-upd[hidden]{display:none}
.pix-presets-upd span{flex:1 1 auto}
/* 折叠策略条：收纳显示/输出双开关、运行策略、混搭入口，功能一个没删；
   展开态按钮一律中性描边，避免同屏出现第二个淡主色格。 */
.pix-presets-strategy{border:1px solid var(--border);border-radius:10px;background:var(--secondary);overflow:hidden}
.pix-presets-strategy-h{display:flex;align-items:center;gap:8px;height:30px;padding:0 10px;cursor:pointer;
  color:var(--muted-foreground);font-size:${tSize(11)};user-select:none}
.pix-presets-strategy-h:hover{color:var(--foreground)}
.pix-presets-strategy-chev{line-height:0;display:inline-flex;color:var(--muted-foreground)}
.pix-presets-strategy-chev svg{width:12px;height:12px}
.pix-presets-strategy-t{flex:0 0 auto;color:var(--foreground);white-space:nowrap}
.pix-presets-strategy-sum{flex:1 1 auto;min-width:0;text-align:right;margin-left:auto;font-size:${tSize(10)};
  color:var(--muted-foreground);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pix-presets-strategy-b{display:none;padding:8px 10px 10px;border-top:1px solid var(--border)}
.pix-presets-strategy.is-open .pix-presets-strategy-b{display:grid;gap:8px}
.pix-presets-strategy-line{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.pix-presets-k{flex:0 0 auto;font-size:${tSize(11)};color:var(--muted-foreground);min-width:28px}
.pix-presets-root.pix-presets-root .pix-presets-strategy .pix-presets-slot.pix-presets-slot button.is-sel,
.pix-presets-root.pix-presets-root .pix-presets-strategy .pix-presets-slot.pix-presets-slot button.is-active{
  background:transparent !important;background-image:none !important;box-shadow:none !important;
  border-color:var(--border) !important;color:var(--foreground) !important;font-weight:500}
.pix-presets-big{position:fixed;inset:0;z-index:10040;background:rgba(0,0,0,.72);display:flex;align-items:center;
  justify-content:center}
.pix-presets-big-in{background:var(--secondary);border:1px solid var(--border);border-radius:8px;box-shadow:0 18px 50px rgba(0,0,0,.6);
  padding:14px;display:flex;flex-direction:column;gap:10px;width:min(560px,92vw);max-height:92vh;box-sizing:border-box;
  font-family:var(--font-sans, ui-sans-serif, system-ui, sans-serif);color:var(--foreground);font-size:13px}
.pix-presets-big-pic{width:100%;aspect-ratio:1;max-height:60vh;object-fit:contain;background:#111;border-radius:6px}
.pix-presets-big-two{position:relative;display:grid;grid-template-columns:1fr 1fr;gap:8px;align-items:start}
.pix-presets-big-two .pix-presets-dual-plus{width:26px;height:26px}
.pix-presets-big-two .pix-presets-dual-plus svg{width:13px;height:13px}
.pix-presets-big-two-lab{display:grid;grid-template-columns:1fr 1fr;gap:8px;color:var(--muted-foreground);
  font-size:11px;text-align:center;line-height:1.4}
.pix-presets-big-t{font-weight:600;font-size:15px}
.pix-presets-big-c{color:var(--muted-foreground);font-size:12px}
.pix-presets-big-x{white-space:pre-wrap;font-family:var(--font-sans, ui-sans-serif, system-ui, sans-serif);font-variant-numeric:tabular-nums;font-size:12px;background:var(--background);border:1px solid var(--border);
  border-radius:4px;padding:8px;max-height:24vh;overflow:auto;user-select:text}
.pix-presets-big-b{display:flex;gap:8px;justify-content:flex-end}
.pix-presets-big-b button{height:28px;min-width:86px;box-sizing:border-box;border-radius:4px;border:1px solid var(--border);
  background:var(--secondary);color:var(--foreground);cursor:pointer;font:inherit}
.pix-presets-big-b button:hover{border-color:${A}}
.pix-presets-big-b button.is-primary{background:${A};border-color:${A};color:#fff}
.pix-presets-big-b button.is-flashing{background:${A};border-color:${A};color:var(--xh-on-primary, #fff)}
/* 家族光泽样式给所有节点按钮强加了 !important 渐变与内发光；本节点统一走平面胶囊槽/中性轻按钮，
   用同等上下文 + 更高特异性只清掉渐变与内发光，保留胶囊槽激活态自己的 inset 主色描边。 */
[data-xh-gloss="1"] .lg-node[data-xh-family="1"] .bg-node .pix-presets-root button{background-image:none !important}
[data-xh-gloss="1"] .lg-node[data-xh-family="1"] .bg-node .pix-presets-root .pix-presets-mini,
[data-xh-gloss="1"] .lg-node[data-xh-family="1"] .bg-node .pix-presets-root .pix-presets-arrow,
[data-xh-gloss="1"] .lg-node[data-xh-family="1"] .bg-node .pix-presets-root .pix-presets-star,
[data-xh-gloss="1"] .lg-node[data-xh-family="1"] .bg-node .pix-presets-root .pix-presets-copy-btn,
[data-xh-gloss="1"] .lg-node[data-xh-family="1"] .bg-node .pix-presets-root .pix-presets-freset,
[data-xh-gloss="1"] .lg-node[data-xh-family="1"] .bg-node .pix-presets-root .pix-presets-chip,
[data-xh-gloss="1"] .lg-node[data-xh-family="1"] .bg-node .pix-presets-root .pix-presets-btn{box-shadow:none !important}
/* 480–559px 紧凑档：宽度受限时缩图、胶囊换行、收窄标签；与 480px 宽度硬下限配合，绝不叠字裁切。 */
.pix-presets-root.is-compact .pix-presets-hero{grid-template-columns:96px minmax(0,1fr);gap:10px}
.pix-presets-root.is-compact .pix-presets-pic{width:96px;height:96px}
.pix-presets-root.is-compact .pix-presets-quick{row-gap:4px}
.pix-presets-root.is-compact .pix-presets-chip-cat{margin-left:0}
.pix-presets-root.is-compact .pix-presets-hero-cat{max-width:42px}
.pix-presets-root.is-compact .pix-presets-hero-name{font-size:${tSize(13)}}
.pix-presets-root.is-compact .pix-presets-mode-row{flex-wrap:wrap}
.pix-presets-root.is-compact .pix-presets-mixlab{font-size:${tSize(10)}}
@media (prefers-reduced-motion: reduce){
  .pix-presets-pic img{transition:none}
  .pix-presets-pic:hover img{transform:none}
  .pix-presets-fields.is-big .pix-presets-fbtns,.pix-presets-pic-zoom{transition:none}
}
`;

/* 图标全部走 XiaoHei 自有图标库（24 网格 / 2px / currentColor），⛔ 上游手写 SVG 与字符图案。 */
const I = (name, size = 12) => xhIconHTML(name, { size, color: "current" });
export const PASTE_SVG = I("clipboard-paste", 12);
export const CLEAR_SVG = I("x", 12);
export const RESET_SVG = I("rotate-ccw", 12);
export const STAR_SVG = I("star", 13);
const COPY_SVG = I("copy", 11);
const SWAP_SVG = I("arrow-left-right", 12);
const DICE_SVG = I("dices", 13);
const SEARCH_SVG = I("search", 14);
const CHEV_DOWN = I("chevron-down", 10);
const CHEV_LEFT = I("chevron-left", 12);
const CHEV_RIGHT = I("chevron-right", 12);
export const PLUS_SVG = I("plus", 11);
const LAYERS_SVG = I("layers", 11);
const CLOCK_SVG = I("clock", 11);
const SPARKLES_SVG = I("sparkles", 12);
const MAXIMIZE_SVG = I("maximize-2", 12);

const h = (tag, cls, attrs = {}) => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "text") el.textContent = v;
    else if (k === "html") el.innerHTML = v;
    else el.setAttribute(k, v);
  }
  return el;
};

const chip = (cls, icon, text, title) => {
  const b = h("button", "pix-presets-chip " + cls, { title, type: "button" });
  b.append(h("span", "pix-presets-chip-ic", { html: icon, "aria-hidden": "true" }), h("span", "", { text }));
  return b;
};

export function buildFace() {
  const root = h("div", "pix-presets-root");

  // ① 找：全宽搜索置顶 + 收藏 / 最近 / 分类
  const find = h("div", "pix-presets-sec pix-presets-find");
  const q = h("label", "pix-presets-q", { title: L("搜索全部预设：按名称或效果（铅笔、霓虹、胶片…）") });
  const qi = h("input", "", { type: "search", placeholder: L("搜索全部：铅笔、霓虹、胶片…"),
    "aria-label": L("搜索全部预设"), spellcheck: "false", autocomplete: "off" });
  q.append(h("span", "pix-presets-q-ic", { html: SEARCH_SVG, "aria-hidden": "true" }), qi);
  const quick = h("div", "pix-presets-quick");
  const qFav = chip("pix-presets-qfav", STAR_SVG, L("收藏"), L("只看收藏的预设"));
  const qRecent = chip("pix-presets-qrecent", CLOCK_SVG, L("最近"), L("只看最近用过的预设"));
  const cat = h("div", "pix-presets-chip pix-presets-chip-cat", { role: "button", tabindex: "0", title: L("分类"), "aria-label": L("分类") });
  cat.append(h("span", "pix-presets-combo-l"), h("span", "pix-presets-chip-ic", { html: CHEV_DOWN, "aria-hidden": "true" }));
  quick.append(qFav, qRecent, cat);
  find.append(q, quick);

  // ② 看：橘猫主视觉预设卡
  const hero = h("div", "pix-presets-sec pix-presets-hero");
  const pic = h("div", "pix-presets-pic", { title: L("点击查看大图与完整文字"), role: "button", "aria-label": L("大图") });
  pic.append(h("span", "pix-presets-pic-zoom", { html: MAXIMIZE_SVG, "aria-hidden": "true" }));
  const heroR = h("div", "pix-presets-hero-r");
  const top = h("div", "pix-presets-hero-top");
  const catShort = h("span", "pix-presets-hero-cat");
  const prev = h("button", "pix-presets-arrow", { title: L("上一个预设"), "aria-label": L("上一个预设"), html: CHEV_LEFT, type: "button" });
  const preset = h("div", "pix-presets-combo pix-presets-hero-name", { role: "button", tabindex: "0", title: L("预设（输入可搜索全部分类）"), "aria-label": L("预设") });
  const rnd = h("span", "pix-presets-rnd", { html: DICE_SVG, "aria-hidden": "true" });
  preset.append(h("span", "pix-presets-dot"), rnd, h("span", "pix-presets-combo-l"), h("span", "pix-presets-combo-a", { html: CHEV_DOWN, "aria-hidden": "true" }));
  const next = h("button", "pix-presets-arrow", { title: L("下一个预设"), "aria-label": L("下一个预设"), html: CHEV_RIGHT, type: "button" });
  const fav = h("button", "pix-presets-star", { title: L("加入收藏"), "aria-label": L("收藏按钮"), html: STAR_SVG, type: "button" });
  top.append(catShort, preset, prev, next, fav);

  const modeRow = h("div", "pix-presets-mode-row");
  const seg = h("div", "pix-presets-slot", { role: "group", "aria-label": L("模式") });
  const bT2i = h("button", "", { text: L("文生图"), title: L("从文字生成新图"), type: "button" });
  const bEdit = h("button", "", { text: L("编辑"), title: L("用编辑模型改图（Klein、Qwen Edit、Kontext…）"), type: "button" });
  seg.append(bT2i, bEdit);
  modeRow.append(seg);

  const actRow = h("div", "pix-presets-mode-row");
  const browse = h("button", "pix-presets-mini", { title: L("打开图库：所有预设带配图、可搜索、可建自己的预设"), type: "button" });
  browse.append(h("span", "pix-presets-mini-ic", { html: LAYERS_SVG, "aria-hidden": "true" }), h("span", "", { text: L("浏览图库") }));
  const mixAdd = h("button", "pix-presets-mini pix-presets-mini-add pix-presets-mixadd", {
    title: L("混搭两种风格在一张图里：第一种负责画，第二种给颜色和氛围"), type: "button" });
  mixAdd.append(h("span", "pix-presets-mini-ic", { html: PLUS_SVG, "aria-hidden": "true" }), h("span", "pix-presets-mixadd-text", { text: L("混搭") }));
  actRow.append(browse, mixAdd);
  heroR.append(top, modeRow, actRow);
  hero.append(pic, heroR);

  const best = h("div", "pix-presets-best");   // "Best for people and animals"
  best.hidden = true;

  // 混搭已启用时的第二风格行（默认隐藏）
  const mix = h("div", "pix-presets-mix");
  const mixSel = h("div", "pix-presets-combo", { role: "button", tabindex: "0", "aria-label": L("第二种风格") });
  const mixRnd = h("span", "pix-presets-rnd", { "aria-hidden": "true", html: DICE_SVG });
  mixSel.append(h("span", "pix-presets-dot"), mixRnd, h("span", "pix-presets-combo-l"), h("span", "pix-presets-combo-a", { html: CHEV_DOWN, "aria-hidden": "true" }));
  const mixDice = h("button", "pix-presets-btn pix-presets-icon", { title: L("每次运行随机挑一个第二风格"),
    "aria-label": L("随机第二风格"), "aria-pressed": "false", html: DICE_SVG, type: "button" });
  const mixSwap = h("button", "pix-presets-btn pix-presets-icon", { title: L("交换两种风格：第一种负责画，第二种给颜色和氛围"), "aria-label": L("交换两种风格"), html: SWAP_SVG, type: "button" });
  const mixX = h("button", "pix-presets-btn pix-presets-icon", { title: L("移除第二种风格"), "aria-label": L("移除第二种风格"), html: CLEAR_SVG, type: "button" });
  mix.append(h("span", "pix-presets-mixlab", { text: L("混搭") }), mixSel, mixDice, mixSwap, mixX);
  mix.hidden = true;

  // ③ 调：主体 / 背景（renderFields 按字段数填装）
  const tune = h("div", "pix-presets-sec pix-presets-tune");
  const fields = h("div", "pix-presets-fields");
  tune.append(fields);

  // ④ 出：成品提示词标题 + 直达复制
  const out = h("div", "pix-presets-sec pix-presets-out");
  const outHead = h("div", "pix-presets-out-head");
  const outTitle = h("span", "pix-presets-out-title");
  outTitle.append(h("span", "", { html: SPARKLES_SVG, "aria-hidden": "true" }), h("span", "", { text: L("成品提示词"), "data-i18n": "成品提示词" }));
  const copy = h("button", "pix-presets-copy-btn", { title: L("复制成品提示词（可给 ChatGPT、Gemini 等工具）"), "aria-label": L("复制提示词"), type: "button" });
  copy.append(h("span", "", { html: COPY_SVG, "aria-hidden": "true" }), h("span", "pix-presets-copy-text", { text: L("复制") }));
  outHead.append(outTitle, copy);
  const pv = h("div", "pix-presets-prev", { title: L("成品提示词") });
  const langHint = h("div", "pix-presets-langhint", { hidden: "hidden" });
  langHint.append(h("span", "", { text: L("中文便于阅读，出图建议英文原文") }));
  const copyRaw = h("button", "", { text: L("复制英文原文"), title: L("复制英文原文，可直接用于生成"), type: "button" });
  langHint.append(copyRaw);
  out.append(outHead, pv, langHint);

  const upd = h("div", "pix-presets-upd");
  upd.hidden = true;
  const updT = h("span", "", { text: L("此预设已有更新版本。") });
  const updUse = h("button", "pix-presets-btn", { text: L("用新版"), title: L("采用该预设改进后的文字"), type: "button" });
  upd.append(updT, updUse);

  // 折叠策略条：显示 / 输出双开关 + 运行策略 + 混搭入口（功能一个没删）
  const strategy = h("div", "pix-presets-strategy");
  const strategyH = h("div", "pix-presets-strategy-h", { role: "button", tabindex: "0", "aria-expanded": "false", "aria-label": L("语言 · 混搭 · 运行策略") });
  const strategyChev = h("span", "pix-presets-strategy-chev", { html: CHEV_RIGHT, "aria-hidden": "true" });
  const strategyT = h("span", "pix-presets-strategy-t", { text: L("语言 · 混搭 · 运行策略"), "data-i18n": "语言 · 混搭 · 运行策略" });
  const strategySum = h("span", "pix-presets-strategy-sum");
  strategyH.append(strategyChev, strategyT, strategySum);
  const strategyB = h("div", "pix-presets-strategy-b");

  const slot = (tip, opts) => {
    const s = h("div", "pix-presets-slot", { title: tip });
    const btns = opts.map(([v, text]) => {
      const b = h("button", "", { text, "data-v": v, "aria-pressed": "false", type: "button" });
      s.append(b);
      return b;
    });
    return [s, btns];
  };
  const langLine = h("div", "pix-presets-strategy-line pix-presets-langbar");
  const [sDisp, dDisplay] = slot(L("只管节点与图库里提示词正文怎么显示；「跟随」随界面中/EN 自动变"),
    [["follow", L("跟随")], ["zh", "中"], ["en", "EN"]]);
  const [sOut, dOutput] = slot(L("只管复制 / 输出时给中文还是英文；默认英文，不影响出图"),
    [["en", "EN"], ["zh", "中"]]);
  langLine.append(h("span", "pix-presets-k", { text: L("显示"), "data-i18n": "显示" }), sDisp,
    h("span", "pix-presets-k", { text: L("输出"), "data-i18n": "输出" }), sOut);

  const runLine = h("div", "pix-presets-strategy-line");
  const run = h("div", "pix-presets-slot pix-presets-run", { role: "group", "aria-label": L("运行") });
  const rOne = h("button", "", { text: L("仅当前"), title: L("每次运行都用当前显示的预设"), type: "button" });
  const rRnd = h("button", "", { text: L("随机"), title: L("每次运行从列表随机挑一个并留在节点上"), type: "button" });
  const rAll = h("button", "", { text: L("全部"), title: L("一次运行按列表逐个生成每张图"), type: "button" });
  run.append(rOne, rRnd, rAll);
  runLine.append(h("span", "pix-presets-k", { text: L("运行"), "data-i18n": "运行" }), run);

  const mixLine = h("div", "pix-presets-strategy-line");
  const mixAdd2 = h("button", "pix-presets-mini pix-presets-mini-add pix-presets-mixadd", {
    title: L("混搭两种风格在一张图里：第一种负责画，第二种给颜色和氛围"), type: "button" });
  mixAdd2.append(h("span", "pix-presets-mini-ic", { html: PLUS_SVG, "aria-hidden": "true" }),
    h("span", "pix-presets-mixadd-text", { text: L("挑第二个风格") }));
  mixLine.append(h("span", "pix-presets-k", { text: L("混搭"), "data-i18n": "混搭" }), mixAdd2);
  strategyB.append(langLine, runLine, mixLine);
  strategy.append(strategyH, strategyB);

  root.append(find, hero, best, mix, tune, out, upd, strategy);
  applyI18nDOM(root);
  return {
    root, q, qi, qFav, qRecent, cat, catShort, prev, preset, next, pic,
    mixAdd, mix, mixSel, mixDice, mixSwap, mixX, mixAdd2,
    bT2i, bEdit, fields, best, browse, fav, copy, rOne, rRnd, rAll, upd, updT, updUse,
    pv, sDisp, sOut, dDisplay, dOutput, langHint, copyRaw,
    strategy, strategyH, strategyChev, strategySum, strategyB,
  };
}

/** 语言切换时重刷 buildFace() 里一次性写死的静态按钮文字（中文态 / 英文态）。 */
export function paintStaticLabels(P) {
  if (!P) return;
  for (const el of P.root.querySelectorAll("[data-i18n]")) el.textContent = L(el.dataset.i18n);
  P.qi.placeholder = L("搜索全部：铅笔、霓虹、胶片…");
  P.q.title = L("搜索全部预设：按名称或效果（铅笔、霓虹、胶片…）");
  P.qi.setAttribute("aria-label", L("搜索全部预设"));
  P.qFav.title = L("只看收藏的预设");
  P.qFav.lastChild.textContent = L("收藏");
  P.qRecent.title = L("只看最近用过的预设");
  P.qRecent.lastChild.textContent = L("最近");
  P.cat.title = L("分类");
  P.cat.setAttribute("aria-label", L("分类"));
  P.preset.title = L("预设（输入可搜索全部分类）");
  P.preset.setAttribute("aria-label", L("预设"));
  P.prev.title = L("上一个预设");
  P.prev.setAttribute("aria-label", L("上一个预设"));
  P.next.title = L("下一个预设");
  P.next.setAttribute("aria-label", L("下一个预设"));
  P.bT2i.textContent = L("文生图");
  P.bT2i.title = L("从文字生成新图");
  P.bEdit.textContent = L("编辑");
  P.bEdit.title = L("用编辑模型改图（Klein、Qwen Edit、Kontext…）");
  P.browse.title = L("打开图库：所有预设带配图、可搜索、可建自己的预设");
  P.browse.lastChild.textContent = L("浏览图库");
  P.mixAdd.title = L("混搭两种风格在一张图里：第一种负责画，第二种给颜色和氛围");
  P.mixAdd.querySelector(".pix-presets-mixadd-text").textContent = P.mixAdd.disabled ? (P.mixAdd._why || L("混搭")) : L("混搭");
  P.mixAdd2.title = P.mixAdd.title;
  P.mixAdd2.querySelector(".pix-presets-mixadd-text").textContent = L("挑第二个风格");
  P.fav.title = L("加入收藏");
  P.fav.setAttribute("aria-label", L("收藏按钮"));
  P.copy.title = L("复制成品提示词（可给 ChatGPT、Gemini 等工具）");
  P.copy.setAttribute("aria-label", L("复制提示词"));
  P.copy.querySelector(".pix-presets-copy-text").textContent = L("复制");
  P.rOne.textContent = L("仅当前");
  P.rOne.title = L("每次运行都用当前显示的预设");
  P.rRnd.textContent = L("随机");
  P.rRnd.title = L("每次运行从列表随机挑一个并留在节点上");
  P.rAll.title = L("一次运行按列表逐个生成每张图");
  P.updT.textContent = L("此预设已有更新版本。");
  P.updUse.textContent = L("用新版");
  P.updUse.title = L("采用该预设改进后的文字");
  P.sDisp.title = L("只管节点与图库里提示词正文怎么显示；「跟随」随界面中/EN 自动变");
  P.sOut.title = L("只管复制 / 输出时给中文还是英文；默认英文，不影响出图");
  P.dDisplay[0].textContent = L("跟随");
  P.strategyH.setAttribute("aria-label", L("语言 · 混搭 · 运行策略"));
  P.strategyT.textContent = L("语言 · 混搭 · 运行策略");
  P.langHint.querySelector("span").textContent = L("中文便于阅读，出图建议英文原文");
  P.copyRaw.textContent = L("复制英文原文");
  P.copyRaw.title = L("复制英文原文，可直接用于生成");
}

export function flash(btn, label) {
  if (label && !btn._pixLabel) btn._pixLabel = [...btn.childNodes];
  clearTimeout(btn._pixFlashT);
  btn.classList.add("is-flashing");
  if (label) btn.textContent = label;
  btn._pixFlashT = setTimeout(() => {
    btn.classList.remove("is-flashing");
    if (btn._pixLabel) { btn.replaceChildren(...btn._pixLabel); btn._pixLabel = null; }
  }, 700);
}
