//  XiaoHei 家族 · 节点配色面板（「节点外观」）
// ══════════════════════════════════════════════════════════════════════
//  2026-12-16 改版（方案 B · 色环工坊）：
//    · 三段色带（标题栏 / 节点体 / 按键）选当前要改的颜色
//    · 色环 + 中央 SV 方块（自绘 canvas）+ HEX 输入
//    · 我的收藏（localStorage，兼容旧 XH.NodeColors.Favorites）+ 8 类 72 套方案卡
//    · iOS 式材质：毛玻璃底、系统蓝 #0A84FF 选中、白底深字主按钮
//  与 XiaoHei 自己的关系：
//    · 面板对**任何节点**开放（官方节点也能配）
//    · XiaoHei 家族另有「全家族自动配色」（xh_brand.js），手动色优先级更高
//    · 自带颜色管理的节点 ⇒ 通过它暴露的 setNodeColor() 走（否则被它自己的 _refresh 覆盖）
//
// 零 Python 改动、零第三方依赖。

import { installTitleAutoColor, refreshVueTitles, helpIconHTML, xhIconHTML } from "./xh_ui_kit.js";
import { iXHNode, isVueNodes } from "./xh_undo_remount.js";
import { refreshNode } from "./xh_brand.js";
//  2026-11-11：按键配色从选中工具条孤儿命令融合进本面板「按键」页签，
//   真逻辑（applyBtnColor 等）由 xh_node_toolbar.js export 复用。
import { applyBtnColor, repaintBtnColor, normalizeHex, nodeHasButtons } from "./xh_node_toolbar.js";
// 2026-11-25：「按键」页签的初值要取节点当前**实际**强调色（accentOf：手选 > 每类
// 默认 > 主题预设），不能只看 xhBtnColor —— 没手选过时它是空，色号条会显示空白。
import { accentOf } from "./shared/node_settings.mjs";

const { app } = window.comfyAPI.app;
const BRAND = "#ffffff";


/* ══════════════════════════════════════════════════════════════════════
   原版 CSS（搬运）
   ══════════════════════════════════════════════════════════════════════ */

function injectCSS() {
  if (document.getElementById('xh-node-colors-css')) return;
  const s = document.createElement('style');
  s.id = 'xh-node-colors-css';
  s.textContent = `
.xh-nc-modal {
  background: #1c1c1c;
  color: #e0e0e0;
  border: 1px solid #333;
  border-radius: 8px;
  box-shadow: 0 8px 32px rgba(0,0,0,0.6);
  font: 13px system-ui, sans-serif;
}
.xh-nc-modal.xh-nc-pal2 {
  --xh-nc-acc: #0A84FF;
  width: 336px;
  max-width: 96vw;
  max-height: 90vh;
  display: flex;
  flex-direction: column;
  padding: 13px 13px 11px;
  color: #e9eaee;
  background: rgba(28, 28, 30, 0.88);
  -webkit-backdrop-filter: blur(28px) saturate(180%);
  backdrop-filter: blur(28px) saturate(180%);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 20px;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.09), 0 0 0 1px rgba(0, 0, 0, 0.5), 0 26px 60px rgba(0, 0, 0, 0.62);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif;
  font-size: 11px;
}
.xh-nc-pal2 .xh-nc-pal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 0;
  cursor: move;
}
.xh-nc-pal2 .xh-nc-pal-title { font-size: 13.5px; font-weight: 600; letter-spacing: 0.01em; color: #f2f3f5; }
.xh-nc-pal2 .xh-nc-pal-close {
  width: 22px; height: 22px; border-radius: 7px; border: none; background: transparent;
  color: #8b8f98; display: inline-flex; align-items: center; justify-content: center;
  cursor: pointer; padding: 0; transition: background 0.12s, color 0.12s;
}
.xh-nc-pal2 .xh-nc-pal-close:hover { background: rgba(255,255,255,0.08); color: #fff; }
.xh-nc-pal2-sub { font-size: 9.5px; color: #8b8f98; margin: 1px 0 0; }

/* ── 三段色带 ── */
.xh-nc-band {
  display: flex; height: 32px; border-radius: 9px; overflow: hidden;
  border: 1px solid rgba(255,255,255,0.08); margin-top: 9px; flex: 0 0 auto;
}
.xh-nc-bseg {
  flex: 1; min-width: 0; border: none; cursor: pointer; position: relative;
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px;
  background: var(--c); color: var(--fg); font-size: 9px; font-weight: 600; padding: 0;
  transition: filter 0.15s; font-family: inherit;
}
.xh-nc-bseg em { font-style: normal; font: 400 7px/1 ui-monospace, Consolas, monospace; opacity: 0.72; letter-spacing: 0.03em; }
.xh-nc-bseg:hover { filter: brightness(1.08); }
.xh-nc-bseg.on { box-shadow: inset 0 -2px 0 var(--xh-nc-acc); }
.xh-nc-bseg.on::before { content: ""; position: absolute; inset: 0; background: rgba(255,255,255,0.06); pointer-events: none; }

/* ── 取色台：macOS 色盘（左） + 我的收藏（右，2 列小卡） ── */
.xh-nc-stage { display: flex; align-items: flex-start; gap: 10px; margin-top: 10px; flex: 0 0 auto; }
.xh-nc-wheelcol { flex: 0 0 130px; display: flex; flex-direction: column; align-items: center; }

.xh-nc-mac { display: flex; flex-direction: column; align-items: center; width: 130px; }
.xh-nc-mac-wheelwrap { position: relative; width: 130px; height: 130px; flex: 0 0 auto; }
canvas.xh-nc-mac-wheel {
  display: block; width: 130px; height: 130px; border-radius: 50%; cursor: crosshair; touch-action: none;
  box-shadow: 0 6px 16px rgba(0,0,0,0.5);
}
.xh-nc-mac-dot {
  position: absolute; width: 13px; height: 13px; border-radius: 50%; border: 2px solid #fff;
  box-shadow: 0 0 0 1px rgba(0,0,0,0.55), 0 2px 5px rgba(0,0,0,0.5);
  transform: translate(-50%, -50%); pointer-events: none;
}
.xh-nc-mac-bright {
  position: relative; width: 130px; height: 10px; border-radius: 5px; margin-top: 8px;
  box-shadow: inset 0 0 0 1px rgba(255,255,255,0.14); cursor: pointer; touch-action: none;
  background: linear-gradient(90deg, #000, #888);
}
.xh-nc-mac-knob {
  position: absolute; top: 50%; left: 50%; width: 13px; height: 13px; border-radius: 50%; background: #fff;
  transform: translate(-50%, -50%); box-shadow: 0 1px 4px rgba(0,0,0,0.55); pointer-events: none;
}

.xh-nc-favcol { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; height: 148px; }
.xh-nc-favhead { display: flex; justify-content: space-between; align-items: center; margin: 0 0 5px; font-size: 9.5px; color: #8b8f98; flex: 0 0 auto; }
.xh-nc-favhead b { font-weight: 500; color: #63666e; font-size: 8.5px; font-variant-numeric: tabular-nums; }
.xh-nc-favgrid {
  flex: 1 1 auto; min-height: 0; overflow-y: auto; overflow-x: hidden;
  display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px; align-content: start; padding-right: 2px;
}
.xh-nc-favgrid::-webkit-scrollbar { width: 5px; }
.xh-nc-favgrid::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.14); border-radius: 99px; }
.xh-nc-addtile {
  height: 28px; border-radius: 8px; border: 1px dashed rgba(255,255,255,0.26);
  background: transparent; color: #a4a7af; cursor: pointer; padding: 0;
  display: flex; align-items: center; justify-content: center; gap: 2px;
  font-family: inherit; font-size: 8px; transition: all 0.12s;
}
.xh-nc-addtile:hover { border-color: var(--xh-nc-acc); color: #8EC5FF; background: rgba(10,132,255,0.08); }
.xh-nc-addtile b { font-size: 10px; font-weight: 400; line-height: 1; }
.xh-nc-addtile.ok { border-style: solid; border-color: var(--xh-nc-acc); color: #8EC5FF; }
.xh-nc-favempty {
  grid-column: 1 / -1; border: 1px dashed rgba(255,255,255,0.14); border-radius: 8px;
  padding: 10px 6px; font-size: 9px; color: #7c808a; text-align: center; line-height: 1.5;
}

/* ── HEX 行 ── */
.xh-nc-hexrow { display: flex; align-items: center; gap: 6px; margin-top: 9px; flex: 0 0 auto; }
.xh-nc-hexfield {
  flex: 1; min-width: 0; display: flex; align-items: center; gap: 6px; height: 26px; padding: 0 8px;
  border-radius: 8px; background: rgba(255,255,255,0.045); border: 1px solid rgba(255,255,255,0.09);
  transition: all 0.15s; margin: 0;
}
.xh-nc-hexfield span { font-size: 8px; letter-spacing: 0.1em; color: #7c808a; font-weight: 600; }
.xh-nc-hexfield input {
  flex: 1; min-width: 0; background: transparent; border: none; outline: none; color: #f1f2f4;
  font: 500 10.5px/1 ui-monospace, Consolas, monospace; letter-spacing: 0.03em; text-transform: uppercase;
}
.xh-nc-hexfield:focus-within {
  border-color: rgba(10,132,255,0.65); background: rgba(10,132,255,0.07); box-shadow: 0 0 0 3px rgba(10,132,255,0.22);
}
.xh-nc-linkbtn {
  flex: 0 0 auto; width: 26px; height: 26px; border-radius: 8px; border: 1px solid rgba(255,255,255,0.09);
  background: rgba(255,255,255,0.045); color: #9a9da6; display: inline-flex; align-items: center;
  justify-content: center; cursor: pointer; padding: 0; transition: all 0.12s;
}
.xh-nc-linkbtn:hover { color: #fff; background: rgba(255,255,255,0.09); }
.xh-nc-linkbtn.on { background: #fff; color: #111; border-color: #fff; }
.xh-nc-editing { font-size: 9.5px; color: #8b8f98; white-space: nowrap; }
.xh-nc-editing b { color: #e9eaee; font-weight: 600; }

/* ── 滚动区：配色方案（3 列，与设置面板一致） ── */
.xh-nc-pal2-scroll {
  flex: 1 1 auto; min-height: 0; max-height: 206px; overflow-y: auto; overflow-x: hidden; margin-top: 9px; padding-right: 2px;
}
.xh-nc-pal2-scroll::-webkit-scrollbar { width: 5px; }
.xh-nc-pal2-scroll::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.14); border-radius: 99px; }
.xh-nc-sechead { display: flex; justify-content: space-between; align-items: center; margin: 0 0 6px; font-size: 9.5px; color: #8b8f98; }
.xh-nc-sechint { color: #63666e; font-size: 8.5px; }
.xh-nc-cats { display: flex; gap: 3px; flex-wrap: wrap; margin: 0 0 7px; }
.xh-nc-cat {
  background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.07); color: #9a9da6;
  font-size: 8.5px; padding: 1.5px 6px; border-radius: 99px; cursor: pointer; transition: all 0.12s;
  line-height: 1.35; font-family: inherit;
}
.xh-nc-cat:hover { color: #e9eaee; }
.xh-nc-cat.on { background: #e9eaee; color: #16171b; border-color: transparent; font-weight: 600; }
.xh-nc-themegrid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }

/* ── 节点色卡（沿用 XiaoHei 设置色卡风格：标题栏渐变 / 节点体 / 右下按键块 / 白点） ── */
.xh-nc-tcard, .xh-nc-favtile {
  position: relative; display: block; width: 100%; padding: 0; text-align: left;
  border-radius: 8px; overflow: hidden; border: 1px solid rgba(255,255,255,0.10);
  background: #101114; font-family: inherit; isolation: isolate; cursor: pointer;
  transition: transform 0.12s, border-color 0.12s;
}
.xh-nc-tcard:hover, .xh-nc-favtile:hover { transform: translateY(-1px); border-color: rgba(255,255,255,0.24); }
.xh-nc-tcard.on, .xh-nc-favtile.on { outline: 2px solid var(--xh-nc-acc); outline-offset: 1px; }
.xh-nc-ch {
  display: block; position: relative; height: 14px;
  background: linear-gradient(152deg,
    color-mix(in srgb, var(--t, #333) 68%, #fff) 0%,
    var(--t, #333) 46%,
    color-mix(in srgb, var(--t, #333) 74%, #000) 100%);
}
.xh-nc-ch::after { content: ""; position: absolute; inset: 0; box-shadow: inset 0 1px 0 rgba(255,255,255,0.24), inset 0 -1px 0 rgba(0,0,0,0.20); }
.xh-nc-ch i { position: absolute; right: 5px; top: 50%; transform: translateY(-50%); width: 4.5px; height: 4.5px; border-radius: 50%; background: rgba(255,255,255,0.80); box-shadow: 0 1px 2px rgba(0,0,0,0.35); }
.xh-nc-cb {
  display: block; position: relative; height: 32px; padding: 4px 6px 0;
  background: linear-gradient(180deg,
    color-mix(in srgb, var(--b, #181818) 86%, #fff) 0%,
    var(--b, #181818) 46%,
    color-mix(in srgb, var(--b, #181818) 80%, #000) 100%);
  box-shadow: inset 0 1px 0 rgba(255,255,255,0.12);
}
.xh-nc-cn { display: block; font-size: 9.5px; font-weight: 700; color: #fff; line-height: 1.1; text-shadow: 0 1px 2px rgba(0,0,0,0.5); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.xh-nc-cx { display: block; font-size: 7px; color: rgba(255,255,255,0.50); margin-top: 1.5px; font-family: ui-monospace, Consolas, monospace; letter-spacing: 0.2px; }
.xh-nc-ck {
  position: absolute; right: 5px; bottom: 5px; width: 18px; height: 6px; border-radius: 3px;
  background: linear-gradient(180deg, color-mix(in srgb, var(--a, #888) 72%, #fff) 0%, var(--a, #888) 100%);
  box-shadow: 0 1px 2px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.45);
}

/* 收藏小卡（同一组件缩一档） */
.xh-nc-favtile .xh-nc-ch { height: 8px; }
.xh-nc-favtile .xh-nc-ch i { width: 3px; height: 3px; right: 3.5px; }
.xh-nc-favtile .xh-nc-cb { height: 20px; padding: 0; }
.xh-nc-favtile .xh-nc-cn { display: none; }
.xh-nc-favtile .xh-nc-cx { display: none; }
.xh-nc-favtile .xh-nc-ck { width: 10px; height: 4px; right: 3px; bottom: 3px; border-radius: 2px; }
.xh-nc-favdel {
  position: absolute; top: 2px; right: 2px; width: 13px; height: 13px; border-radius: 50%; border: none;
  background: rgba(0,0,0,0.6); color: #fff; font-size: 7px; line-height: 1; display: none;
  align-items: center; justify-content: center; cursor: pointer; padding: 0; z-index: 2;
}
.xh-nc-favtile:hover .xh-nc-favdel { display: flex; }

/* ── 底栏 ── */
.xh-nc-pal2-foot {
  display: flex; justify-content: space-between; align-items: center; margin-top: 8px;
  padding-top: 8px; border-top: 1px solid rgba(255,255,255,0.07); flex: 0 0 auto;
}
.xh-nc-pal2-foot .xh-nc-foot-left { display: flex; align-items: center; gap: 4px; }
.xh-nc-ghostbtn {
  display: inline-flex; align-items: center; gap: 5px; background: transparent; border: none;
  color: #a4a7af; font-size: 10px; padding: 5px 7px; border-radius: 7px; cursor: pointer;
  transition: all 0.12s; font-family: inherit;
}
.xh-nc-ghostbtn:hover { color: #fff; background: rgba(255,255,255,0.06); }
.xh-nc-primary {
  border: none; background: #F5F5F7; color: #0B0C0E; font-weight: 600; font-size: 10.5px;
  padding: 6px 16px; border-radius: 8px; cursor: pointer; transition: all 0.12s;
  box-shadow: inset 0 1px 0 rgba(255,255,255,0.9), 0 1px 2px rgba(0,0,0,0.4); font-family: inherit;
}
.xh-nc-primary:hover { background: #FFFFFF; transform: translateY(-1px); }
.xh-nc-primary:active { transform: translateY(0) scale(0.985); }
`;
  document.head.appendChild(s);
}

function hexToRgb(hex) {
  const m = /^#?([0-9a-fA-F]{6})$/.exec(String(hex || "").trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}


function darkBodyFor(hex) {
  const c = hexToRgb(hex) || { r: 36, g: 36, b: 36 };
  const mix = (ch) => Math.round(0.85 * 0x24 + 0.15 * ch);
  const to2 = (n) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, "0");
  return "#" + to2(mix(c.r)) + to2(mix(c.g)) + to2(mix(c.b));
}

/* ══════════════════════════════════════════════════════════════════════
   配色方案（8 类 72 套，每套 = 标题色 t / 节点体 b / 按键色 a）
   ══════════════════════════════════════════════════════════════════════ */
const XH_THEME_CATS = ["日常", "Apple", "大师", "莫兰迪", "传统", "极光", "霓虹", "浅色"];
const XH_THEME_SETS = [
  // 日常 · 深色 12 套
  { cat: "日常", name: "松墨", t: "#0D3527", b: "#1B211E", a: "#3DDC97" },
  { cat: "日常", name: "竹青", t: "#23402B", b: "#1D221E", a: "#7BCF63" },
  { cat: "日常", name: "青瓷", t: "#0E3A3C", b: "#1A2325", a: "#2DD4BF" },
  { cat: "日常", name: "群青", t: "#16295C", b: "#1A1F2B", a: "#6C8CFF" },
  { cat: "日常", name: "黛蓝", t: "#14324F", b: "#1B222B", a: "#4DA3FF" },
  { cat: "日常", name: "暮紫", t: "#2F2352", b: "#211F2B", a: "#A78BFA" },
  { cat: "日常", name: "胭脂", t: "#4F1D32", b: "#261D22", a: "#FB7185" },
  { cat: "日常", name: "赭石", t: "#4E2B18", b: "#241F1C", a: "#F59E0B" },
  { cat: "日常", name: "琥珀", t: "#46370F", b: "#221F1A", a: "#FACC15" },
  { cat: "日常", name: "橄榄", t: "#333D17", b: "#20221C", a: "#A3E635" },
  { cat: "日常", name: "石墨", t: "#35373D", b: "#1F2024", a: "#E5E7EB" },
  { cat: "日常", name: "檀木", t: "#3E2C20", b: "#221E1B", a: "#D9A066" },
  // Apple · 钛金与系统色 12 套
  { cat: "Apple", name: "原色钛", t: "#3A3A3C", b: "#1C1C1E", a: "#C7C7CC" },
  { cat: "Apple", name: "沙漠钛", t: "#4A3B2C", b: "#211C17", a: "#D9B382" },
  { cat: "Apple", name: "远峰蓝", t: "#24425C", b: "#141C24", a: "#7AB8E8" },
  { cat: "Apple", name: "暗夜紫", t: "#30273C", b: "#17141C", a: "#B39DFF" },
  { cat: "Apple", name: "苍岭绿", t: "#243A2E", b: "#141C17", a: "#6FCF97" },
  { cat: "Apple", name: "午夜色", t: "#16181D", b: "#0D0E11", a: "#5AC8FA" },
  { cat: "Apple", name: "红色", t: "#4A1416", b: "#1F1213", a: "#FF453A" },
  { cat: "Apple", name: "蓝色", t: "#1C2E44", b: "#131A23", a: "#0A84FF" },
  { cat: "Apple", name: "橙色", t: "#4A2A14", b: "#211811", a: "#FF9F0A" },
  { cat: "Apple", name: "星光", t: "#E9E2D6", b: "#F7F3EC", a: "#C28B4A" },
  { cat: "Apple", name: "粉色", t: "#F2D7DC", b: "#FBF1F3", a: "#D9537A" },
  { cat: "Apple", name: "黄色", t: "#F2E4B8", b: "#FBF6E6", a: "#C99A1E" },
  // 大师 · 名画里的配色 12 套
  { cat: "大师", name: "星夜 · 梵高", t: "#1B2C5B", b: "#181C2B", a: "#F2C94C" },
  { cat: "大师", name: "睡莲 · 莫奈", t: "#1F3E46", b: "#1A2224", a: "#EFA9C4" },
  { cat: "大师", name: "日出 · 莫奈", t: "#33454E", b: "#20262A", a: "#F28C4B" },
  { cat: "大师", name: "神奈川 · 北斋", t: "#15365A", b: "#18212B", a: "#BFE3F2" },
  { cat: "大师", name: "珍珠 · 维米尔", t: "#2C2A22", b: "#1D1C18", a: "#D8CFAE" },
  { cat: "大师", name: "金吻 · 克里姆特", t: "#3B2A12", b: "#201B13", a: "#D9A441" },
  { cat: "大师", name: "呐喊 · 蒙克", t: "#222A43", b: "#171A22", a: "#F26B3A" },
  { cat: "大师", name: "红室 · 马蒂斯", t: "#7A2220", b: "#2B1918", a: "#4E86B8" },
  { cat: "大师", name: "夜巡 · 伦勃朗", t: "#2A2118", b: "#181410", a: "#D4A24C" },
  { cat: "大师", name: "向日葵 · 梵高", t: "#4A3610", b: "#231C0F", a: "#F2B632" },
  { cat: "大师", name: "红黄蓝 · 蒙德里安", t: "#2B2B2E", b: "#161618", a: "#E63B2E" },
  { cat: "大师", name: "芭蕾 · 德加", t: "#2B3442", b: "#1A2029", a: "#E8B4C0" },
  // 莫兰迪 · 低饱和高级灰 6 套
  { cat: "莫兰迪", name: "雾灰", t: "#3C4046", b: "#22252A", a: "#8FA3B8" },
  { cat: "莫兰迪", name: "豆沙", t: "#4A3A3E", b: "#262224", a: "#C08B8B" },
  { cat: "莫兰迪", name: "芦苇", t: "#454233", b: "#24231F", a: "#C4B48A" },
  { cat: "莫兰迪", name: "苍蓝", t: "#2E3B45", b: "#1F2428", a: "#7FA6BF" },
  { cat: "莫兰迪", name: "苔绿", t: "#374237", b: "#20241F", a: "#8FB08F" },
  { cat: "莫兰迪", name: "烟紫", t: "#3D3647", b: "#222028", a: "#A99BC1" },
  // 传统 · 中国传统色 6 套
  { cat: "传统", name: "朱砂", t: "#6B1F1A", b: "#2A1D1C", a: "#FF6B4A" },
  { cat: "传统", name: "石青", t: "#123C4A", b: "#192327", a: "#38B6D6" },
  { cat: "传统", name: "藤黄", t: "#4C3A0D", b: "#221F18", a: "#F5C842" },
  { cat: "传统", name: "松花", t: "#3C4A1F", b: "#20221A", a: "#C3DD6B" },
  { cat: "传统", name: "紫檀", t: "#3E1E28", b: "#231B1F", a: "#D96C86" },
  { cat: "传统", name: "黛", t: "#262B3E", b: "#1B1D25", a: "#8193D6" },
  // 极光 · 编辑器主题 12 套
  { cat: "极光", name: "Nord", t: "#2B3442", b: "#1F242D", a: "#88C0D0" },
  { cat: "极光", name: "Tokyo Night", t: "#1E2340", b: "#161926", a: "#7AA2F7" },
  { cat: "极光", name: "Catppuccin", t: "#2A273F", b: "#1E1D2B", a: "#CBA6F7" },
  { cat: "极光", name: "Dracula", t: "#2C2A3E", b: "#1D1B29", a: "#BD93F9" },
  { cat: "极光", name: "Rosé Pine", t: "#2A273F", b: "#191724", a: "#EBBCBA" },
  { cat: "极光", name: "Gruvbox", t: "#3B3327", b: "#211E1B", a: "#FABD2F" },
  { cat: "极光", name: "Kanagawa", t: "#252A3A", b: "#161821", a: "#7E9CD8" },
  { cat: "极光", name: "Solarized", t: "#003847", b: "#00212B", a: "#2AA198" },
  { cat: "极光", name: "One Dark", t: "#282C34", b: "#1B1E24", a: "#61AFEF" },
  { cat: "极光", name: "Monokai", t: "#2E2E28", b: "#1C1C18", a: "#A6E22E" },
  { cat: "极光", name: "Ayu Mirage", t: "#1F2A33", b: "#12191F", a: "#FFCC66" },
  { cat: "极光", name: "Everforest", t: "#2D353B", b: "#1E2328", a: "#A7C080" },
  // 霓虹 · 高饱和电子 6 套
  { cat: "霓虹", name: "赛博紫", t: "#241A3D", b: "#16121F", a: "#3EF2E0" },
  { cat: "霓虹", name: "电光青", t: "#0F2F33", b: "#0F1719", a: "#29F1E1" },
  { cat: "霓虹", name: "毒液绿", t: "#16301A", b: "#101A12", a: "#8CFF3D" },
  { cat: "霓虹", name: "熔岩红", t: "#3A1418", b: "#1C1214", a: "#FF4D5E" },
  { cat: "霓虹", name: "霓虹粉", t: "#3A1533", b: "#1E131C", a: "#FF5FD2" },
  { cat: "霓虹", name: "酸橙", t: "#2D2F0D", b: "#191A11", a: "#EFFF4D" },
  // 浅色 · 纸感亮色 6 套
  { cat: "浅色", name: "月白", t: "#DDE6F0", b: "#F1F4F8", a: "#3B6FD4" },
  { cat: "浅色", name: "宣纸", t: "#ECE3D2", b: "#F7F3EA", a: "#C2542E" },
  { cat: "浅色", name: "雾青", t: "#D6E4DE", b: "#EEF4F1", a: "#1F8A70" },
  { cat: "浅色", name: "樱粉", t: "#F2DDE3", b: "#FAF0F3", a: "#D9537A" },
  { cat: "浅色", name: "奶油", t: "#F5EBDD", b: "#FFF8EE", a: "#D08B3E" },
  { cat: "浅色", name: "浅灰", t: "#E4E4E6", b: "#F4F4F5", a: "#3A3A40" },
];

//  2026-12-16：方案中英显示名。极光组是编辑器主题专名（Nord/Dracula…），中文模式给中文译名、悬停看原名；
//    其余中文名方案在英文模式下给英文名。存储/比较只用颜色值，name 不进存档，随便换显示。
const XH_NC_NAME_EN = {
  "松墨": "Pine Ink", "竹青": "Bamboo", "青瓷": "Celadon", "群青": "Ultramarine", "黛蓝": "Indigo Blue",
  "暮紫": "Dusk Purple", "胭脂": "Rouge", "赭石": "Ochre", "琥珀": "Amber", "橄榄": "Olive",
  "石墨": "Graphite", "檀木": "Sandalwood",
  "原色钛": "Natural Titanium", "沙漠钛": "Desert Titanium", "远峰蓝": "Blue Titanium", "暗夜紫": "Deep Purple",
  "苍岭绿": "Green Titanium", "午夜色": "Midnight", "红色": "Red", "蓝色": "Blue", "橙色": "Orange",
  "星光": "Starlight", "粉色": "Pink", "黄色": "Yellow",
  "星夜 · 梵高": "Starry Night", "睡莲 · 莫奈": "Water Lilies", "日出 · 莫奈": "Impression, Sunrise",
  "神奈川 · 北斋": "Great Wave", "珍珠 · 维米尔": "Girl with a Pearl", "金吻 · 克里姆特": "The Kiss",
  "呐喊 · 蒙克": "The Scream", "红室 · 马蒂斯": "Red Room", "夜巡 · 伦勃朗": "Night Watch",
  "向日葵 · 梵高": "Sunflowers", "红黄蓝 · 蒙德里安": "Mondrian", "芭蕾 · 德加": "Dancers",
  "雾灰": "Mist Gray", "豆沙": "Bean Rose", "芦苇": "Reed", "苍蓝": "Pale Blue", "苔绿": "Moss Green", "烟紫": "Smoke Purple",
  "朱砂": "Cinnabar", "石青": "Azurite", "藤黄": "Gamboge", "松花": "Pine Bud", "紫檀": "Rosewood", "黛": "Dai Indigo",
  "赛博紫": "Cyber Purple", "电光青": "Electric Cyan", "毒液绿": "Venom Green", "熔岩红": "Lava Red",
  "霓虹粉": "Neon Pink", "酸橙": "Acid Lime",
  "月白": "Moon White", "宣纸": "Rice Paper", "雾青": "Mist Green", "樱粉": "Cherry Blossom",
  "奶油": "Cream", "浅灰": "Light Gray",
};
const XH_NC_NAME_ZH = {
  "Nord": "北境", "Tokyo Night": "东京夜", "Catppuccin": "卡普奇诺", "Dracula": "德古拉", "Rosé Pine": "玫瑰松",
  "Gruvbox": "格鲁夫", "Kanagawa": "神奈川", "Solarized": "日光", "One Dark": "暗夜", "Monokai": "莫诺凯",
  "Ayu Mirage": "幻梦", "Everforest": "常青林",
};
function xhNcName(n) {
  if (xhMenuLang() === "en") return XH_NC_NAME_EN[n] || n;
  return XH_NC_NAME_ZH[n] || n;
}

/* ── 我的收藏（localStorage；兼容旧格式 {title, body} 与带 null 的定长数组） ── */
const FAVS_KEY = "XH.NodeColors.Favorites";
const FAV_MAX = 24;
function readFavs() {
  try {
    const raw = JSON.parse(localStorage.getItem(FAVS_KEY) || "[]");
    if (!Array.isArray(raw)) return [];
    const out = [];
    for (const f of raw) {
      if (!f) continue;
      const t = normalizeHex(f.title), b = normalizeHex(f.body);
      if (!t || !b) continue;
      const o = { title: t, body: b };
      const a = normalizeHex(f.btn);
      if (a) o.btn = a;
      out.push(o);
    }
    return out;
  } catch (_e) { return []; }
}
function writeFavs(arr) {
  try { localStorage.setItem(FAVS_KEY, JSON.stringify(arr)); } catch (_e) {}
}

/* ── 颜色换算（色环用） ── */
function xhNcHsv(hex) {
  const c = hexToRgb(hex);
  if (!c) return null;
  const r = c.r / 255, g = c.g / 255, b = c.b / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d) {
    if (mx === r) h = ((g - b) / d) % 6;
    else if (mx === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60; if (h < 0) h += 360;
  }
  return { h, s: mx ? d / mx : 0, v: mx };
}
function xhNcHex(h, s, v) {
  h = ((h % 360) + 360) % 360;
  const c = v * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = v - c;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const t = (n) => Math.max(0, Math.min(255, Math.round(n * 255))).toString(16).padStart(2, "0").toUpperCase();
  return "#" + t(r + m) + t(g + m) + t(b + m);
}
function xhNcFg(hex) {
  const c = hexToRgb(hex);
  if (!c) return "#F5F6F8";
  const L = (0.299 * c.r + 0.587 * c.g + 0.114 * c.b) / 255;
  return L > 0.62 ? "#111318" : "#F5F6F8";
}

/* ── macOS 色盘：角度 = 色相、半径 = 饱和度（圆心白 → 外圈纯色），下方一条亮度滑杆 ── */
function xhNcRgb(h, s, v) {
  h = ((h % 360) + 360) % 360;
  const c = v * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = v - c;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}
function makeNodeColorWheel({ initial, onChange }) {
  const root = document.createElement("div");
  root.className = "xh-nc-mac";
  const wrap = document.createElement("div");
  wrap.className = "xh-nc-mac-wheelwrap";
  const wc = document.createElement("canvas");
  wc.className = "xh-nc-mac-wheel";
  const dot = document.createElement("span");
  dot.className = "xh-nc-mac-dot";
  wrap.appendChild(wc); wrap.appendChild(dot);
  const bar = document.createElement("div");
  bar.className = "xh-nc-mac-bright";
  const knob = document.createElement("span");
  knob.className = "xh-nc-mac-knob";
  bar.appendChild(knob);
  root.appendChild(wrap); root.appendChild(bar);

  const SIZE = 130, R = 62;
  let cur = xhNcHsv(initial) || { h: 150, s: 0.7, v: 0.5 };
  let savedH = cur.h;
  let discCache = null, discDpr = 0;

  function ensureDisc(dpr) {
    if (discCache && discDpr === dpr) return;
    const px = Math.round(SIZE * dpr);
    discCache = document.createElement("canvas");
    discCache.width = px; discCache.height = px;
    const ctx = discCache.getContext("2d");
    const img = ctx.createImageData(px, px);
    const cx = px / 2, cy = px / 2, rr = R * dpr;
    for (let y = 0; y < px; y++) {
      for (let x = 0; x < px; x++) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
        const r = Math.sqrt(dx * dx + dy * dy);
        const i = (y * px + x) * 4;
        if (r > rr + 1) { img.data[i + 3] = 0; continue; }
        const h = ((Math.atan2(dx, -dy) * 180 / Math.PI) + 360) % 360;
        const sat = Math.min(1, r / rr);
        const c = xhNcRgb(h, sat, 1);
        img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2];
        img.data[i + 3] = Math.round(Math.min(1, Math.max(0, rr - r + 1)) * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
    discDpr = dpr;
  }

  function paint() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const px = Math.round(SIZE * dpr);
    if (wc.width !== px) { wc.width = px; wc.height = px; }
    const ctx = wc.getContext("2d");
    ensureDisc(dpr);
    ctx.clearRect(0, 0, px, px);
    ctx.drawImage(discCache, 0, 0);
    const ang = cur.h * Math.PI / 180;
    const rr = cur.s * R;
    dot.style.left = (SIZE / 2 + Math.sin(ang) * rr) + "px";
    dot.style.top = (SIZE / 2 - Math.cos(ang) * rr) + "px";
    bar.style.background = "linear-gradient(90deg, #000 0%, " + xhNcHex(cur.h, cur.s, 1) + " 100%)";
    knob.style.left = (cur.v * 100) + "%";
    knob.style.background = xhNcHex(cur.h, cur.s, cur.v);
  }

  function emit() {
    cur.h = ((cur.h % 360) + 360) % 360;
    if (cur.s > 0.004) savedH = cur.h;
    paint();
    onChange(xhNcHex(cur.h, cur.s, cur.v));
  }

  function updWheel(e) {
    const r = wc.getBoundingClientRect();
    if (!r.width) return;
    const x = (e.clientX - r.left) * (SIZE / r.width) - SIZE / 2;
    const y = (e.clientY - r.top) * (SIZE / r.height) - SIZE / 2;
    const d = Math.min(1, Math.hypot(x, y) / R);
    cur.s = d;
    if (d > 0.004) cur.h = ((Math.atan2(x, -y) * 180 / Math.PI) + 360) % 360;
    else cur.h = savedH;
    emit();
  }
  function updBright(e) {
    const r = bar.getBoundingClientRect();
    if (!r.width) return;
    cur.v = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    emit();
  }

  let drag = null;
  wc.addEventListener("pointerdown", (e) => {
    drag = "w"; try { wc.setPointerCapture(e.pointerId); } catch (_e) {}
    updWheel(e); e.preventDefault();
  });
  wc.addEventListener("pointermove", (e) => { if (drag === "w") { e.preventDefault(); updWheel(e); } });
  const endDrag = () => { drag = null; };
  wc.addEventListener("pointerup", endDrag);
  wc.addEventListener("pointercancel", endDrag);
  bar.addEventListener("pointerdown", (e) => {
    drag = "b"; try { bar.setPointerCapture(e.pointerId); } catch (_e) {}
    updBright(e); e.preventDefault();
  });
  bar.addEventListener("pointermove", (e) => { if (drag === "b") { e.preventDefault(); updBright(e); } });
  bar.addEventListener("pointerup", endDrag);
  bar.addEventListener("pointercancel", endDrag);

  function setColor(hex) {
    const c = xhNcHsv(hex);
    if (!c) return;
    cur.s = c.s; cur.v = c.v;
    if (c.s > 0.004) { cur.h = c.h; savedH = c.h; } else cur.h = savedH;
    paint();
  }

  paint();
  return { el: root, setColor, destroy() {} };
}

/* 节点色卡内容（方案卡与收藏小卡共用）：标题栏渐变 + 节点体 + 右下按键块 + 白点 */
function fillNodeCard(card, t, b, a, name, hexText) {
  if (t) card.style.setProperty("--t", t);
  if (b) card.style.setProperty("--b", b);
  if (a) card.style.setProperty("--a", a);
  const ch = document.createElement("span"); ch.className = "xh-nc-ch";
  ch.appendChild(document.createElement("i"));
  const cb = document.createElement("span"); cb.className = "xh-nc-cb";
  const cn = document.createElement("span"); cn.className = "xh-nc-cn"; cn.textContent = name || "";
  cb.appendChild(cn);
  if (hexText) {
    const cx = document.createElement("span"); cx.className = "xh-nc-cx";
    cx.textContent = String(hexText).toUpperCase();
    cb.appendChild(cx);
  }
  if (a) { const ck = document.createElement("span"); ck.className = "xh-nc-ck"; cb.appendChild(ck); }
  card.appendChild(ch); card.appendChild(cb);
}

function makePalShell(titleText) {
  injectCSS();
  const modal = document.createElement("div");
  modal.className = "xh-nc-modal xh-nc-pal";
  modal.style.position = "fixed";
  modal.style.zIndex = "10000";
  modal.style.left = "-9999px";
  modal.style.top = "0px";

  const header = document.createElement("div");
  header.className = "xh-nc-pal-header";
  const titleEl = document.createElement("div");
  titleEl.className = "xh-nc-pal-title";
  titleEl.textContent = titleText;
  const closeX = document.createElement("button");
  closeX.type = "button";
  closeX.className = "xh-nc-pal-close";
  //  2026-11-13 家族图标统一：Unicode ✕ → 图标库「关闭」→ x。
  closeX.innerHTML = xhIconHTML("关闭", { size: 12, color: "current" });
  closeX.title = xhMenuT("关闭", "Close");
  header.appendChild(titleEl);
  header.appendChild(closeX);
  modal.appendChild(header);

  document.body.appendChild(modal);

  // Cleanups registered by the caller (e.g. picker.destroy() to release the
  // shared picker's window mousemove/mouseup listeners) run once on close.
  const cleanups = [];
  let closed = false;
  function close() {
    if (closed) return;
    closed = true;
    document.removeEventListener("pointerdown", onDocDown, true);
    window.removeEventListener("keydown", onKey, true);
    for (const fn of cleanups) { try { fn(); } catch (_e) {} }
    if (modal.parentNode) modal.remove();
  }
  closeX.addEventListener("click", close);
  function onDocDown(e) { if (!modal.contains(e.target) && !e.target.closest(".xh-help-backdrop")) close(); }
  function onKey(e) {
    if (document.querySelector(".xh-help-backdrop")) return; // help popup open → it handles Esc
    if (e.key === "Escape") { e.stopImmediatePropagation(); e.preventDefault(); close(); }
  }
  // Defer the outside-pointerdown listener so the click that opened the
  // popup doesn't immediately close it (Load Image popup pattern).
  setTimeout(() => document.addEventListener("pointerdown", onDocDown, true), 0);
  window.addEventListener("keydown", onKey, true);

  makeDraggable(modal, header);

  return {
    modal, close,
    place: (rect) => placeBeside(modal, rect),
    onClose: (fn) => { if (typeof fn === "function") cleanups.push(fn); },
  };
}

// Drag the panel by its header so the user can move it off whatever it
// overlaps. Pointer capture keeps the drag smooth and stops the
// outside-pointerdown close from firing mid-drag.
function makeDraggable(modal, handle) {
  handle.style.cursor = "move";
  let sx = 0, sy = 0, sl = 0, st = 0, dragging = false;
  handle.addEventListener("pointerdown", (e) => {
    if (e.target.closest(".xh-nc-pal-close")) return;
    dragging = true;
    sx = e.clientX; sy = e.clientY;
    const r = modal.getBoundingClientRect();
    sl = r.left; st = r.top;
    try { handle.setPointerCapture(e.pointerId); } catch (_) {}
    e.preventDefault();
    e.stopPropagation();
  });
  handle.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    e.stopPropagation();
    modal.style.left = (sl + e.clientX - sx) + "px";
    modal.style.top = (st + e.clientY - sy) + "px";
  });
  const end = (e) => {
    dragging = false;
    try { handle.releasePointerCapture(e.pointerId); } catch (_) {}
  };
  handle.addEventListener("pointerup", end);
  handle.addEventListener("pointercancel", end);
}

// Position the panel beside a screen rect (the node/group): to its right,
// flipping to the left or clamping into the viewport as needed. No rect →
// center it.
function placeBeside(modal, rect) {
  const vw = window.innerWidth, vh = window.innerHeight;
  const mw = modal.offsetWidth, mh = modal.offsetHeight;
  const gap = 12, pad = 8;
  if (!rect) {
    modal.style.left = Math.max(pad, (vw - mw) / 2) + "px";
    modal.style.top = Math.max(pad, (vh - mh) / 2) + "px";
    return;
  }
  let left = rect.right + gap;
  if (left + mw > vw - pad) left = rect.left - gap - mw; // flip to the left
  if (left < pad) left = Math.max(pad, vw - mw - pad);   // last resort: pin right
  let top = rect.top;
  if (top + mh > vh - pad) top = vh - mh - pad;
  if (top < pad) top = pad;
  modal.style.left = left + "px";
  modal.style.top = top + "px";
}

// Screen-pixel rect of a node (DOM in Nodes 2.0, geometry math in legacy).
function getNodeScreenRect(node) {
  if (isVueNodes() && node?.id != null) {
    const el = document.querySelector('[data-node-id="' + node.id + '"]');
    if (el) return el.getBoundingClientRect();
  }
  const c = app.canvas;
  const ds = c?.ds, canvasEl = c?.canvas;
  if (!ds || !canvasEl || !node?.pos || !node?.size) return null;
  const cr = canvasEl.getBoundingClientRect();
  const titleH = (window.LiteGraph && window.LiteGraph.NODE_TITLE_HEIGHT) || 30;
  const scale = ds.scale || 1, off = ds.offset || [0, 0];
  const left = cr.left + (node.pos[0] + off[0]) * scale;
  const top = cr.top + (node.pos[1] - titleH + off[1]) * scale;
  const width = node.size[0] * scale;
  const height = (node.size[1] + titleH) * scale;
  return { left, top, right: left + width, bottom: top + height, width, height };
}

// Screen-pixel rect of a group (canvas-painted in both renderers → math).
function getGroupScreenRect(group) {
  const c = app.canvas;
  const ds = c?.ds, canvasEl = c?.canvas;
  if (!ds || !canvasEl) return null;
  const b = group?._bounding
    || (group?.pos && group?.size ? [group.pos[0], group.pos[1], group.size[0], group.size[1]] : null);
  if (!b) return null;
  const cr = canvasEl.getBoundingClientRect();
  const scale = ds.scale || 1, off = ds.offset || [0, 0];
  const left = cr.left + (b[0] + off[0]) * scale;
  const top = cr.top + (b[1] + off[1]) * scale;
  const width = b[2] * scale, height = b[3] * scale;
  return { left, top, right: left + width, bottom: top + height, width, height };
}

function palToolBtn(text, onClick) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "xh-nc-btn";
  b.textContent = text;
  b.addEventListener("click", onClick);
  return b;
}




function makXHHelpBtn() {
  //  2026-10-28：原来这里是个「?」问号按钮，弹一个临时浮层。
  //   用户原话：「我们不叫问号，不用这个问号的图像，我们用灯泡…我不想用那个 EMOJI」
  //   「而之前我们的是这个笑脸儿，把这个笑脸儿换成灯泡儿」
  //   ⇒ 改成**手绘描边灯泡 SVG**（kit 的共享件），点击**跳到「灯泡」帮助浏览器**的
  //     「节点配色」专题页 —— 和 Pixaroma 的 ? 按钮（openHelpFor 跳帮助浏览器）一个路子。
  const b = document.createElement("button");
  b.type = "button";
  b.title = xhMenuT("打开帮助：节点配色说明", "Open help: Node colors");
  b.style.cssText = "width:26px;height:26px;flex:0 0 auto;border-radius:50%;" +
    "background:#ffffff;color:#1c1c1c;border:none;cursor:pointer;" +
    "display:inline-flex;align-items:center;justify-content:center;line-height:1;";
  b.innerHTML = helpIconHTML();
  b.addEventListener("click", (e) => {
    e.stopPropagation();
    try {
      if (window.XHHelp && typeof window.XHHelp.openTopic === "function") {
        window.XHHelp.openTopic("colors");
      }
    } catch (_e) { /* 帮助浏览器还没起来就算了 */ }
  });
  return b;
}
const XH_NC_SEG_LABEL = { title: "标题栏", body: "节点体", btn: "按键" };
//  2026-12-16：节点配色面板整面板中英双语（跟 window.XH_LANG，与设置面板/右键菜单同一真源）。
const XH_NC_SEG_LABEL_EN = { title: "Title Bar", body: "Body", btn: "Buttons" };
function xhNcL(key) { return xhMenuLang() === "en" ? XH_NC_SEG_LABEL_EN[key] : XH_NC_SEG_LABEL[key]; }
const XH_NC_CAT_EN = { "日常": "Daily", "Apple": "Apple", "大师": "Masters", "莫兰迪": "Morandi", "传统": "Classic", "极光": "Aurora", "霓虹": "Neon", "浅色": "Light" };
function xhNcCat(c) { return xhMenuLang() === "en" ? (XH_NC_CAT_EN[c] || c) : c; }

function openNodeColorsPalette(targets, node) {
  const suffix = targets.length > 1
    ? xhMenuT(`（${targets.length} 个节点）`, ` (${targets.length} nodes)`)
    : "";
  const { modal, close, place, onClose } = makePalShell(xhMenuT(`节点外观${suffix}`, `Node Appearance${suffix}`));
  modal.classList.add("xh-nc-pal2");

  const head = modal.querySelector(".xh-nc-pal-header");
  const sub = document.createElement("div");
  sub.className = "xh-nc-pal2-sub";
  sub.textContent = xhMenuT("一套颜色，三处一起换", "One palette, three parts together");
  if (head) head.after(sub);

  const applied = captureColors(node);
  let titleHex = applied.title, bodyHex = applied.body;
  let target = "title";
  let linked = false;
  const hasBtns = nodeHasButtons(node);
  let btnHex = normalizeHex(node?.properties?.xhBtnColor) || normalizeHex(accentOf(node)) || null;
  const applyBtnNow = () => { for (const n of targets) applyBtnColor(n, btnHex); };
  const applyNow = () => applyColors(targets, titleHex, bodyHex);

  // ── 三段色带：标题栏 / 节点体 / 按键 ──
  const band = document.createElement("div");
  band.className = "xh-nc-band";
  const segs = {};
  for (const key of ["title", "body", "btn"]) {
    if (key === "btn" && !hasBtns) continue;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "xh-nc-bseg";
    const sp = document.createElement("span"); sp.textContent = xhNcL(key);
    const em = document.createElement("em");
    b.appendChild(sp); b.appendChild(em);
    b.addEventListener("click", () => selectTarget(key));
    band.appendChild(b);
    segs[key] = { b, em };
  }
  modal.appendChild(band);

  const colorOf = (k) => (k === "btn" ? btnHex : k === "body" ? bodyHex : titleHex);

  // ── 色环 + 中央 SV 方块 ──
  const wheel = makeNodeColorWheel({
    initial: titleHex,
    onChange: (hex) => {
      if (target === "btn") { btnHex = hex; applyBtnNow(); syncAll({ fromPicker: true }); return; }
      if (target === "title") { titleHex = hex; if (linked) bodyHex = darkBodyFor(hex); }
      else { bodyHex = hex; if (linked) { linked = false; syncLink(); } }
      applyNow();
      syncAll({ fromPicker: true });
    },
  });
  const stage = document.createElement("div"); stage.className = "xh-nc-stage";
  const wheelCol = document.createElement("div"); wheelCol.className = "xh-nc-wheelcol";
  wheelCol.appendChild(wheel.el);
  stage.appendChild(wheelCol);
  modal.appendChild(stage);
  onClose(() => wheel.destroy());

  // ── HEX 行 + 联动 ──
  const hexRow = document.createElement("div"); hexRow.className = "xh-nc-hexrow";
  const hexField = document.createElement("label"); hexField.className = "xh-nc-hexfield";
  const hexKey = document.createElement("span"); hexKey.textContent = "HEX";
  const hexInput = document.createElement("input");
  hexInput.type = "text"; hexInput.spellcheck = false; hexInput.maxLength = 7; hexInput.autocomplete = "off";
  hexInput.setAttribute("aria-label", xhMenuT("颜色 HEX", "Color HEX"));
  hexField.appendChild(hexKey); hexField.appendChild(hexInput);
  hexInput.addEventListener("mousedown", (e) => e.stopPropagation());
  hexInput.addEventListener("pointerdown", (e) => e.stopPropagation());
  hexInput.addEventListener("input", () => { const v = normalizeHex(hexInput.value); if (v) commitHex(v); });
  hexInput.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); hexInput.blur(); } });
  hexInput.addEventListener("blur", () => {
    const v = normalizeHex(hexInput.value);
    hexInput.value = v ? v.toUpperCase() : (colorOf(target) || "").toUpperCase();
  });
  hexRow.appendChild(hexField);

  const linkBtn = document.createElement("button");
  linkBtn.type = "button";
  linkBtn.className = "xh-nc-linkbtn";
  linkBtn.title = xhMenuT("联动标题与节点体（节点体 = 标题加深）", "Link title and body (body = darker title)");
  linkBtn.innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.07 0l2.83-2.83a5 5 0 0 0-7.07-7.07L11.1 4.83"/><path d="M14 11a5 5 0 0 0-7.07 0L4.1 13.83a5 5 0 0 0 7.07 7.07l1.73-1.73"/></svg>';
  linkBtn.addEventListener("click", () => {
    linked = !linked;
    if (linked) { bodyHex = darkBodyFor(titleHex); applyNow(); syncAll(); }
    syncLink();
  });
  hexRow.appendChild(linkBtn);

  const editing = document.createElement("span"); editing.className = "xh-nc-editing";
  const editingB = document.createElement("b");
  editing.append(xhMenuT("正在编辑：", "Editing: "), editingB);
  hexRow.appendChild(editing);
  modal.appendChild(hexRow);

  function syncLink() {
    linkBtn.classList.toggle("on", linked);
    linkBtn.style.display = target === "btn" ? "none" : "";
  }

  // ── 我的收藏（色环右侧竖列，小图预览；点小图套用，✕ / 右键删除） ──
  const favCol = document.createElement("div"); favCol.className = "xh-nc-favcol";
  const favHead = document.createElement("div"); favHead.className = "xh-nc-favhead";
  const favTitle = document.createElement("span"); favTitle.textContent = xhMenuT("我的收藏", "Favorites");
  const favCount = document.createElement("b");
  favHead.appendChild(favTitle); favHead.appendChild(favCount);
  favCol.appendChild(favHead);
  const favGrid = document.createElement("div"); favGrid.className = "xh-nc-favgrid";
  favCol.appendChild(favGrid);
  stage.appendChild(favCol);

  // ── 滚动区：配色方案 ──
  const scroll = document.createElement("div"); scroll.className = "xh-nc-pal2-scroll";
  modal.appendChild(scroll);

  const preHead = document.createElement("div"); preHead.className = "xh-nc-sechead";
  const preTitle = document.createElement("span"); preTitle.textContent = xhMenuT("配色方案", "Color Themes");
  const preHint = document.createElement("span"); preHint.className = "xh-nc-sechint"; preHint.textContent = xhMenuT("整套套用 · 悬停看名", "Apply whole set · hover for name");
  preHead.appendChild(preTitle); preHead.appendChild(preHint);
  scroll.appendChild(preHead);
  const cats = document.createElement("div"); cats.className = "xh-nc-cats";
  scroll.appendChild(cats);
  const themeGrid = document.createElement("div"); themeGrid.className = "xh-nc-themegrid";
  scroll.appendChild(themeGrid);

  let curCat = XH_THEME_CATS[0];

  function buildCard({ t, b, a, name, tip, onPick, onDelete }) {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "xh-nc-tcard";
    card.dataset.xhIconDone = "1";
    card.title = tip || name;
    fillNodeCard(card, t, b, a, name, t);
    card.dataset.t = String(t || "").toLowerCase();
    card.dataset.b = String(b || "").toLowerCase();
    card.dataset.a = String(a || "").toLowerCase();
    if (onDelete) {
      const del = document.createElement("span");
      del.className = "xh-nc-favdel"; del.textContent = "✕"; del.title = xhMenuT("删除收藏", "Remove favorite");
      del.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); onDelete(); });
      card.appendChild(del);
    }
    card.addEventListener("click", onPick);
    return card;
  }

  function applyTheme(p) {
    titleHex = p.t; bodyHex = p.b;
    if (hasBtns && p.a) { btnHex = p.a; applyBtnNow(); }
    applyNow();
    syncAll();
  }
  function applyFav(f) {
    titleHex = f.title; bodyHex = f.body;
    if (hasBtns && f.btn) { btnHex = f.btn; applyBtnNow(); }
    applyNow();
    syncAll();
  }

  let addTileEl = null;
  function saveCurrent() {
    const arr = readFavs();
    const item = { title: titleHex, body: bodyHex };
    if (hasBtns && btnHex) item.btn = btnHex;
    const dup = arr.some((f) => f.title === item.title && f.body === item.body && (f.btn || "") === (item.btn || ""));
    if (!dup) {
      arr.push(item);
      if (arr.length > FAV_MAX) arr.shift();
      writeFavs(arr);
    }
    renderFavs();
    const t = addTileEl;
    if (t) {
      t.add.classList.add("ok");
      t.plus.textContent = "✓";
      t.lab.textContent = dup ? xhMenuT("已在收藏里", "Already saved") : xhMenuT("已收藏", "Saved");
      clearTimeout(t._t);
      t._t = setTimeout(() => {
        if (!t.add.isConnected) return;
        t.add.classList.remove("ok");
        t.plus.textContent = "＋";
        t.lab.textContent = xhMenuT("保存", "Save");
      }, 1300);
    }
  }

  function renderFavs() {
    favGrid.innerHTML = "";
    const favs = readFavs();
    favCount.textContent = favs.length ? `${favs.length} / ${FAV_MAX}` : "";
    const add = document.createElement("button");
    add.type = "button"; add.className = "xh-nc-addtile";
    add.dataset.xhIconDone = "1";   // 别被 xh_icon_fill 的全页图标 sweep 清空重排（它是 "＋" 开头）
    add.title = xhMenuT("把当前配色存进收藏", "Save current colors to favorites");
    const plus = document.createElement("b"); plus.textContent = "＋";
    const lab = document.createElement("span"); lab.textContent = xhMenuT("保存", "Save");
    add.appendChild(plus); add.appendChild(lab);
    add.addEventListener("click", saveCurrent);
    favGrid.appendChild(add);
    addTileEl = { add, plus, lab, _t: 0 };
    if (!favs.length) {
      const e = document.createElement("div"); e.className = "xh-nc-favempty";
      e.textContent = xhMenuT("点 ＋ 把当前配色存进来", "Tap ＋ to save current colors");
      favGrid.appendChild(e);
      return;
    }
    favs.forEach((f, i) => {
      const tile = document.createElement("button");
      tile.type = "button"; tile.className = "xh-nc-favtile";
      tile.dataset.xhIconDone = "1";   // 别被 xh_icon_fill sweep 清掉小图（里面有 ✕ 符号）
      tile.title = xhMenuT(`收藏 ${i + 1} — 点击套用，悬停右上角 ✕ 或右键删除`, `Favorite ${i + 1} — click to apply, hover ✕ or right-click to remove`);
      tile.dataset.t = String(f.title || "").toLowerCase();
      tile.dataset.b = String(f.body || "").toLowerCase();
      tile.dataset.a = String(f.btn || "").toLowerCase();
      //  2026-12-16 用户拍板：收藏小图不写字（收藏 1/2/3… 没必要，肉眼认颜色就行），
      //    纯图案 + 缩到 3 列，一次能多看 6 个。
      fillNodeCard(tile, f.title, f.body, f.btn, "", null);
      const del = document.createElement("span");
      del.className = "xh-nc-favdel"; del.textContent = "✕"; del.title = xhMenuT("删除收藏", "Remove favorite");
      del.addEventListener("click", (e) => {
        e.preventDefault(); e.stopPropagation();
        const a = readFavs(); a.splice(i, 1); writeFavs(a); renderFavs(); syncAll();
      });
      tile.appendChild(del);
      tile.addEventListener("click", () => applyFav(f));
      tile.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        const a = readFavs(); a.splice(i, 1); writeFavs(a); renderFavs(); syncAll();
      });
      favGrid.appendChild(tile);
    });
  }

  function renderCats() {
    cats.innerHTML = "";
    for (const c of XH_THEME_CATS) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "xh-nc-cat" + (c === curCat ? " on" : "");
      b.dataset.xhIconDone = "1";
      b.textContent = xhNcCat(c);
      b.addEventListener("click", () => { curCat = c; renderCats(); renderThemes(); });
      cats.appendChild(b);
    }
  }

  function renderThemes() {
    themeGrid.innerHTML = "";
    for (const p of XH_THEME_SETS) {
      if (p.cat !== curCat) continue;
      const dn = xhNcName(p.name);
      const tip = dn === p.name ? p.name : `${dn} · ${p.name}`;
      themeGrid.appendChild(buildCard({
        t: p.t, b: p.b, a: p.a, name: dn, tip: tip,
        onPick: () => applyTheme(p),
      }));
    }
    markActive();
  }

  function markActive() {
    const t = String(titleHex || "").toLowerCase(), b = String(bodyHex || "").toLowerCase();
    const btn = hasBtns ? String(btnHex || "").toLowerCase() : "";
    for (const el of themeGrid.children) {
      const hit = el.dataset.t === t && el.dataset.b === b && (!hasBtns || !el.dataset.a || el.dataset.a === btn);
      el.classList.toggle("on", hit);
    }
    for (const el of favGrid.children) {
      if (!el.classList || !el.classList.contains("xh-nc-favtile")) continue;
      const hit = el.dataset.t === t && el.dataset.b === b && (!el.dataset.a || el.dataset.a === btn);
      el.classList.toggle("on", hit);
    }
  }

  function commitHex(v) {
    if (target === "btn") { btnHex = v; applyBtnNow(); }
    else if (target === "title") { titleHex = v; if (linked) bodyHex = darkBodyFor(v); applyNow(); }
    else { bodyHex = v; if (linked) { linked = false; syncLink(); } applyNow(); }
    syncAll({ fromInput: true });
  }

  function selectTarget(key) {
    if (key === target) return;
    target = key;
    if (target === "btn" && !btnHex) btnHex = normalizeHex(accentOf(node)) || "#0A84FF";
    syncAll();
  }

  function syncAll(opts) {
    opts = opts || {};
    for (const key of Object.keys(segs)) {
      const raw = colorOf(key);
      const hex = raw || "#1c1c1e";
      const seg = segs[key];
      seg.b.style.setProperty("--c", hex);
      seg.b.style.setProperty("--fg", xhNcFg(hex));
      seg.em.textContent = raw ? raw.toUpperCase() : "—";
      seg.b.classList.toggle("on", key === target);
      seg.b.title = xhNcL(key);
    }
    editingB.textContent = xhNcL(target);
    if (!opts.fromInput && document.activeElement !== hexInput) {
      hexInput.value = (colorOf(target) || "").toUpperCase();
    }
    if (!opts.fromPicker) wheel.setColor(colorOf(target) || "#ffffff");
    syncLink();
    markActive();
  }

  // ── 底栏 ──
  const foot = document.createElement("div"); foot.className = "xh-nc-pal2-foot";
  const footLeft = document.createElement("div"); footLeft.className = "xh-nc-foot-left";
  const resetBtn = document.createElement("button");
  resetBtn.type = "button"; resetBtn.className = "xh-nc-ghostbtn";
  resetBtn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/></svg>' + xhMenuT("恢复默认", "Reset");
  resetBtn.addEventListener("click", () => {
    resetColors(targets);
    for (const n of targets) applyBtnColor(n, null);
    const c = captureColors(node);
    titleHex = c.title; bodyHex = c.body; btnHex = null;
    syncAll();
  });
  footLeft.appendChild(resetBtn);
  footLeft.appendChild(makXHHelpBtn());
  const doneBtn = document.createElement("button");
  doneBtn.type = "button"; doneBtn.className = "xh-nc-primary"; doneBtn.textContent = xhMenuT("完成", "Done");
  doneBtn.addEventListener("click", close);
  foot.appendChild(footLeft); foot.appendChild(doneBtn);
  modal.appendChild(foot);

  renderFavs();
  renderCats();
  renderThemes();
  syncAll();
  place(getNodeScreenRect(node));
}



// ══════════════════════════════════════════════════════════════════════
// XiaoHei 侧：取色/应用/复位 + 右键菜单 + 快捷键
// ══════════════════════════════════════════════════════════════════════
//
//  2026-11-06：选中节点上方的官方浮动工具条里**不再放节点配色调色板**。
//    原因：工具条上已有 xh_node_toolbar.js 的「按键颜色」调色板，两颗并排看着一样；
//    节点配色在「更多选项 / 右键菜单  节点配色」和 Shift+\ 快捷键里都有，功能不丢。
//    ⇒ 删掉工具条图标件 + COLOR_CMD + getSelectionToolboxCommands，其余逻辑原样保留。

const OPEN_CMD = "XH.OpenColors";
const CLIP_KEY = "XH.NodeColorClipboard";

// ══════════════════════════════════════════════════════════════════════
//  2026-11-13 右键菜单图标：家族统一改用**官方 MDI 字体图标**
// ──────────────────────────────────────────────────────────────────────
//  为什么不塞进 content：官方 treeUtil-DQP-z4_o.js 的 ContextMenu.addItem 会把含标签的
//  content 先过 DOMPurify：ALLOWED_TAGS 只有 span/b/i/em/strong、ALLOWED_ATTR 只有 style，
//  style 内 CSS 属性又只准 display/color/background-color/padding-left/border-left
//  ⇒ <svg> / <img> / class / mask 全被剥光。Vue「更多选项」菜单更直接把 content 当纯文本 label。
//  所以 content 保持纯文字，图标在**菜单 DOM 出现后由我们自己 createElement 插进去**
//  （自己建的 DOM 不过 sanitizer）。图标源 = 官方全局已加载的 Material Design Icons 7.4.47。
//  自家 2350 枚 Lucide SVG（js/xh_icons/）版权没问题，但这一格塞不进；节点内 UI / 浮层照常用。
// ══════════════════════════════════════════════════════════════════════
//  2026-12-16：右键菜单跟随家族中英切换（window.XH_LANG，与选中工具条 中/EN 同一真源）。
function xhMenuLang() {
    try {
        const l = window.XH_LANG || localStorage.getItem("xh_node_lang") || "zh";
        return l === "en" ? "en" : "zh";
    } catch (e) { return "zh"; }
}
function xhMenuT(zh, en) { return xhMenuLang() === "en" ? en : zh; }

const MENU_ICONS = {
    "节点配色": "mdi-palette",
    "复制节点颜色": "mdi-content-copy",
    "粘贴节点颜色": "mdi-content-paste",
    "恢复默认配色": "mdi-backup-restore",
    //  2026-12-16：右键菜单按节点身份换文案（各自回各自默认色），图标同一枚；别名键让 xhMenuIconFor 认得出。
    "恢复小黑默认配色": "mdi-backup-restore",
    "恢复官方默认配色": "mdi-backup-restore",
    "恢复各自默认配色": "mdi-backup-restore",
    //  2026-12-16：英文菜单文案别名（菜单跟语言切到 EN 时图标照样认得出）。
    "Node Colors": "mdi-palette",
    "Copy Node Colors": "mdi-content-copy",
    "Paste Node Colors": "mdi-content-paste",
    "Reset Default Colors": "mdi-backup-restore",
    "Reset to XiaoHei Default": "mdi-backup-restore",
    "Reset to Official Default": "mdi-backup-restore",
    "Reset Each to Default": "mdi-backup-restore",
};
const MENU_ICON_CSS_ID = "xh-menu-icon-css";

/** 按菜单文字找图标；兼容多选后缀「（N 个节点）」。 */
function xhMenuIconFor(text) {
    const s = String(text || "").trim();
    for (const label of Object.keys(MENU_ICONS)) {
        if (s === label || s.startsWith(label + "（") || s.startsWith(label + " (")) return MENU_ICONS[label];
    }
    return null;
}

function xhInjectMenuIconCSS() {
    if (document.getElementById(MENU_ICON_CSS_ID)) return;
    const st = document.createElement("style");
    st.id = MENU_ICON_CSS_ID;
    st.textContent = `
.xh-menu-icon.mdi {
  display: inline-block;
  width: 16px; height: 16px;
  margin-right: 8px;
  font-size: 16px; line-height: 16px;
  vertical-align: -3px;
  pointer-events: none;
  flex-shrink: 0;
  color: var(--xh-primary, #E8A33C);
  color: color-mix(in srgb, var(--xh-primary, #E8A33C) 78%, currentColor);
}
`;
    document.head.appendChild(st);
}

/** 给单个菜单项前面插一枚官方图标，幂等。 */
function xhDecorateMenuEntry(el, hintedIcon) {
    if (!el || el.dataset.xhMenuIcon || el.querySelector(".xh-menu-icon")) return;
    // 传统 LiteGraph 菜单把整个菜单项对象挂在 el.value 上，最稳；Vue 菜单只能按文字认。
    // 任何一路给脏值都继续往下找，别把整项图标吞掉。
    const valid = (v) => typeof v === "string" && /^mdi-[a-z0-9-]+$/.test(v);
    const icon = valid(hintedIcon) ? hintedIcon
               : valid(el.value?.xhIcon) ? el.value.xhIcon
               : xhMenuIconFor(el.textContent);
    if (!valid(icon)) return;
    const i = document.createElement("i");
    i.className = "mdi " + icon + " xh-menu-icon";
    i.setAttribute("aria-hidden", "true");
    el.insertBefore(i, el.firstChild);
    el.dataset.xhMenuIcon = icon;
}

/** 菜单是「用完即毁」的动态 DOM ⇒ 观察 body 下新增节点，两套渲染器一并覆盖。 */
function xhInstallMenuIcons() {
    xhInjectMenuIconCSS();
    if (window.__xhMenuIconsInstalled) return;
    window.__xhMenuIconsInstalled = true;

    const scan = (root) => {
        if (!root || root.nodeType !== 1) return;
        const SEL = ".litemenu-entry, [role='menuitem']";
        try {
            if (root.matches?.(SEL)) xhDecorateMenuEntry(root);
            for (const el of root.querySelectorAll?.(SEL) || []) xhDecorateMenuEntry(el);
        } catch (e) { /* 单项失败不影响其它菜单 */ }
    };

    const start = () => {
        scan(document.body);
        // 一帧内多次 DOM 变动合并成一次扫描：画布/日志频繁增删节点也不拖慢界面。
        const pending = new Set();
        let scheduled = false;
        const flush = () => {
            scheduled = false;
            for (const n of pending) scan(n);
            pending.clear();
        };
        const mo = new MutationObserver((records) => {
            for (const r of records) for (const n of r.addedNodes) pending.add(n);
            if (!scheduled && pending.size) {
                scheduled = true;
                (window.requestAnimationFrame || ((f) => setTimeout(f, 16)))(flush);
            }
        });
        mo.observe(document.body, { childList: true, subtree: true });
    };
    if (document.body) start();
    else document.addEventListener("DOMContentLoaded", start, { once: true });
}

// ══════════════════════════════════════════════════════════════════════
//  多选右键补家族项（2026-12-13 用户实报：框选一堆节点右键，「节点配色」没了）
// ──────────────────────────────────────────────────────────────────────
//  根因（comfyui_frontend 实测 GraphView-*.js）：
//    collectNodeMenu(node) 里第一行就是
//      `if (!node || selectedItems.length !== 1 || …) return 内部菜单;`
//    —— **只有「恰好选中 1 个节点」时才去问扩展**的 getNodeMenuItems。
//    框选 N 个再右键 ⇒ 扩展项（节点配色/粘贴/恢复默认）一个都进不来。
//  ⛔ 不改别人的前端 bundle：那是 pip 包的静态文件，升级即丢，还要每次重打；
//     实测放宽判定后多选也未必合并（内部还有别的闸），不值得赌。
//  ✅ 改成「菜单 DOM 出现后把项补进去」：官方给不给都行，缺就补。
//     · 只补缺 —— 菜单里已有「节点配色」就绝不重复（单选走官方那条）；
//     · 项结构照抄同菜单里最后一项的 class（reka 新菜单 / legacy 老菜单两套都认）；
//     · 点击后先关菜单再执行：reka 只认自身 keydown(Escape) 或外部 pointerdown。
function xhInstallMenuExtraItems() {
    if (window.__xhMenuExtraInstalled) return;
    window.__xhMenuExtraInstalled = true;

    const MENU_SEL = "[data-reka-menu-content], .litecontextmenu";
    const ITEM_SEL = "[role='menuitem'], .litemenu-entry";

    //  右键那一刻的状态（菜单弹出来以后 canvas 的选择可能已被改写，不能现读）
    let ctx = null;
    document.addEventListener("contextmenu", (e) => {
        try {
            const dom = (e.target && e.target.closest && e.target.closest("[data-node-id]")) || null;
            const byDom = dom ? (app.graph?._nodes || []).find((n) => String(n.id) === dom.dataset.nodeId) : null;
            const anc = byDom || (window.LiteGraph && window.LiteGraph.active_node) || null;
            let targets = selectedNodes();
            if (!targets.length && anc) targets = [anc];
            //  onNode：右键是不是落在**节点身上**（Nodes 2.0 的节点 DOM 带 data-node-id）。
            //  画布空白处右键也会弹菜单，那时框选的节点仍然「选中」，只靠 targets 判断会把
            //  节点配色塞进画布菜单（对谁配色都说不清）⇒ 必须记下来。
            ctx = { targets, anchor: anc || targets[0] || null, onNode: !!dom, at: Date.now() };
        } catch (err) { ctx = null; }
    }, true);

    const closeMenu = (menu) => {
        try { menu.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); } catch (e) { /* 忽略 */ }
        setTimeout(() => {
            try { document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true })); } catch (e) { /* 忽略 */ }
        }, 0);
    };

    const patchMenu = (menu) => {
        if (!menu || menu.__xhMenuPatched) return;
        menu.__xhMenuPatched = true;
        if (/节点配色|Node Colors/.test(menu.textContent || "")) return;      //  官方已给（单选那条路）⇒ 别重复
        const st = ctx;
        if (!st || !st.targets.length || Date.now() - st.at > 4000) return;   //  画布菜单 / 过期菜单
        const mtext = menu.textContent || "";
        //  🔴 空白画布右键也会弹菜单，那时框选的节点仍处于选中态，只靠 targets 判断会把
        //     「节点配色」塞进画布菜单（对谁配色说不清）。画布菜单里有「添加节点/添加组」
        //     （Add Node / Add Group，i18n zh 同义），节点菜单里**绝不会有** ⇒ 只认这一个正向特征，
        //     不去要求「右键必须落在节点 DOM 上」，这样旧版画布自绘菜单也不会被误伤。
        if (/添加节点|添加组|Add Node|Add Group/.test(mtext)) return;
        const items = Array.from(menu.querySelectorAll(ITEM_SEL));
        if (!items.length) return;
        const isReka = menu.hasAttribute("data-reka-menu-content");
        const tmpl = items[items.length - 1];
        const suffix = st.targets.length > 1
            ? xhMenuT(`（${st.targets.length} 个节点）`, ` (${st.targets.length} nodes)`) : "";

        const mk = (label, icon, fn) => {
            let el;
            if (isReka) {
                el = document.createElement("div");
                el.className = tmpl.className;                     //  样式照抄，宽度/高度/内边距全一致
                el.setAttribute("role", "menuitem");
                el.setAttribute("tabindex", "-1");
                const row = document.createElement("div");
                row.className = "flex w-full items-center gap-2";
                const ic = document.createElement("i");
                ic.className = "mdi " + icon + " xh-menu-icon";
                ic.setAttribute("aria-hidden", "true");
                //  🔴 必须保留 .xh-menu-icon（否则装饰器会再插一个图标 ⇒ 双图标），
                //     但把 margin-right 清掉：父级已经是 gap-2(8px)，再叠 8px 会让
                //     家族项的文字比官方项右移 8px（截图实测对不齐）。
                ic.style.cssText = "width:16px;height:16px;margin-right:0;font-size:16px;line-height:16px;flex:none;vertical-align:-3px;";
                const sp = document.createElement("span");
                sp.className = "flex-1";
                sp.textContent = label;
                row.appendChild(ic); row.appendChild(sp);
                el.appendChild(row);
            } else {
                el = document.createElement("div");
                el.className = "litemenu-entry";
                el.textContent = label;
            }
            el.dataset.xhMenuExtra = "1";
            el.addEventListener("click", (ev) => {
                ev.preventDefault();
                ev.stopPropagation();
                closeMenu(menu);
                setTimeout(() => { try { fn(); } catch (e) { /* 忽略 */ } }, 0);
            });
            return el;
        };

        const list = [
            mk(`${xhMenuT("节点配色", "Node Colors")}${suffix}`, MENU_ICONS["节点配色"], () => openNodeColorsPalette(st.targets, st.anchor)),
            mk(xhMenuT("复制节点颜色", "Copy Node Colors"), MENU_ICONS["复制节点颜色"], () => { writeClip(captureColors(st.anchor)); notifyGraphChangedSafe(); }),
        ];
        if (readClip()) {
            list.push(mk(`${xhMenuT("粘贴节点颜色", "Paste Node Colors")}${suffix}`, MENU_ICONS["粘贴节点颜色"], () => {
                const c = readClip();
                if (c) { applyColors(st.targets, c.title, c.body); notifyGraphChangedSafe(); }
            }));
        }
        list.push(mk(`${resetDefaultLabel(st.targets)}${suffix}`, MENU_ICONS["恢复默认配色"], () => {
            resetColors(st.targets); notifyGraphChangedSafe();
        }));

        //  插在官方「颜色」项前面（语义最近）；没有颜色项就接到末尾
        const colorItem = items.find((el) => /^(颜色|Colors)$/.test((el.textContent || "").trim()));
        if (colorItem) for (const el of list) menu.insertBefore(el, colorItem);
        else for (const el of list) menu.appendChild(el);
    };

    const start = () => {
        const pending = new Set();
        let scheduled = false;
        const flush = () => {
            scheduled = false;
            for (const n of pending) {
                if (!n || n.nodeType !== 1) continue;
                try {
                    if (n.matches?.(MENU_SEL)) patchMenu(n);
                    for (const m of n.querySelectorAll?.(MENU_SEL) || []) patchMenu(m);
                } catch (e) { /* 单个菜单失败不影响别的 */ }
            }
            pending.clear();
        };
        const mo = new MutationObserver((records) => {
            for (const r of records) for (const n of r.addedNodes) pending.add(n);
            if (!scheduled && pending.size) {
                scheduled = true;
                (window.requestAnimationFrame || ((f) => setTimeout(f, 16)))(flush);
            }
        });
        mo.observe(document.body, { childList: true, subtree: true });
    };
    if (document.body) start();
    else document.addEventListener("DOMContentLoaded", start, { once: true });
}

/** 节点当前生效的颜色（显式覆盖 → 类默认 → LiteGraph 主题默认）。 */
function captureColors(node) {
  const dt = (typeof window.LiteGraph !== "undefined" && window.LiteGraph.NODE_DEFAULT_COLOR) || "#1d1d1d";
  const db = (typeof window.LiteGraph !== "undefined" && window.LiteGraph.NODE_DEFAULT_BGCOLOR) || "#2a2a2a";
  return {
    title: node?.color || node?.constructor?.color || dt,
    body: node?.bgcolor || node?.constructor?.bgcolor || db,
  };
}

/** 把标题栏色 + 节点体色刷到一批节点。 */
function applyColors(nodes, titleHex, bodyHex) {
  for (const n of nodes) {
    if (!n) continue;
    //  自带颜色管理的节点会用自己的 _refresh 重写 color/bgcolor
    //   ⇒ 必须走它暴露的 setNodeColor 入口，否则会被下一次刷新覆盖掉。
    let handled = false;
    try {
      if (typeof n.setNodeColor === "function") { n.setNodeColor(titleHex); handled = true; }
    } catch (e) { handled = false; }
    if (!handled) {
      n.color = titleHex;
      n.bgcolor = bodyHex;
    }
    n.__xhAutoColorHex = null;          // 手动色，不再算「自动色」
    try { installTitleAutoColor(n); } catch (e) {}
  }
  try { refreshVueTitles(); } catch (e) {}
  try { app.graph?.setDirtyCanvas?.(true, true); } catch (e) {}
  try { app.canvas?.setDirty?.(true, true); } catch (e) {}
}

/**
 * 复位：清掉手动色。
 *  Nodes 2.0 里 node.color / node.bgcolor 是**响应式 accessor**，
 *   `delete` 会把 accessor 本身删掉 ⇒ Vue 节点不再重渲染、之后所有赋值都变非响应式
 *   ⇒ 颜色静默失效直到刷新页面。必须**赋 undefined** 走 setter。
 * XiaoHei 节点清完后再让品牌钩子按分类补回默认色；官方节点回主题默认色。
 */
/**
 * 「恢复默认配色」按节点身份换说法（2026-12-16）：行为不变（各回各自出厂默认），
 * 只把菜单文案写明，免得用户疑惑「为什么官方节点恢复出来是灰的、小黑节点恢复出来是主题色」。
 *   全是 XiaoHei → 恢复小黑默认配色（= 小黑设置里的配色方案）
 *   全是官方     → 恢复官方默认配色（= ComfyUI 官方默认色）
 *   多选混合     → 恢复各自默认配色（各回各家）
 */
function resetDefaultLabel(nodes) {
  const xs = (nodes || []).filter(Boolean);
  if (!xs.length) return xhMenuT("恢复默认配色", "Reset Default Colors");
  const fam = xs.map((n) => { try { return !!iXHNode(n); } catch (e) { return false; } });
  if (fam.every(Boolean)) return xhMenuT("恢复小黑默认配色", "Reset to XiaoHei Default");
  if (fam.every((x) => !x)) return xhMenuT("恢复官方默认配色", "Reset to Official Default");
  return xhMenuT("恢复各自默认配色", "Reset Each to Default");
}

function resetColors(nodes) {
  for (const n of nodes) {
    if (!n) continue;
    n.color = undefined;
    n.bgcolor = undefined;
    n.__xhAutoColorHex = null;
    try {
      if (typeof n.setNodeColor === "function") { n.setNodeColor(null); continue; }
    } catch (e) { /* 落回通用分支 */ }
    if (iXHNode(n)) {
      try { refreshNode(n); } catch (e) {}
    } else {
      try { installTitleAutoColor(n); } catch (e) {}
    }
  }
  try { refreshVueTitles(); } catch (e) {}
  try { app.graph?.setDirtyCanvas?.(true, true); } catch (e) {}
}

/** 多选时一次改所有选中节点；否则只改右键的那个。 */
function getTargetNodes(currentNode) {
  const sel = app.canvas?.selected_nodes;
  if (sel) {
    const nodes = Object.values(sel).filter(Boolean);
    if (nodes.length > 1 && currentNode && nodes.includes(currentNode)) return nodes;
  }
  return currentNode ? [currentNode] : [];
}

/** 当前选中的节点（工具条按钮 / 快捷键用）。
 *  两个来源会**指向同一批节点**（selected_nodes 是 LiteGraph 节点、selectedItems 是 DTO）
 *  ⇒ 必须按 id 去重，否则 2 个节点会数成 4 个（菜单里「（4 个节点）」就是这么来的）。 */
function selectedNodes() {
  const c = app.canvas;
  if (!c) return [];
  const byId = new Map();
  const push = (n) => {
    if (!n || typeof n !== "object") return;
    const k = (n.id != null) ? "i" + n.id : (n.comfyClass ? "c" + n.comfyClass : null);
    if (!k || byId.has(k)) return;
    byId.set(k, n);
  };
  if (c.selected_nodes) for (const it of Object.values(c.selected_nodes)) push(it);
  if (c.selectedItems) for (const it of c.selectedItems) push(it);
  return Array.from(byId.values());
}

// ── 会话剪贴板（复制/粘贴颜色）──
let colorClipboard = null;   // { title, body }
function readClip() {
  if (colorClipboard) return colorClipboard;
  try {
    const raw = localStorage.getItem(CLIP_KEY);
    if (raw) { const o = JSON.parse(raw); if (o && typeof o.title === "string") { colorClipboard = o; return o; } }
  } catch (e) { /* 忽略 */ }
  return null;
}
function writeClip(pair) {
  colorClipboard = pair;
  try { localStorage.setItem(CLIP_KEY, JSON.stringify(pair)); } catch (e) {}
}

app.registerExtension({
  name: "XH.NodeStyle",

  setup() {
    injectCSS();
    xhInstallMenuIcons();   // 右键菜单四项的官方 MDI 图标（DOM 后注入，绕开菜单 HTML 白名单）
    xhInstallMenuExtraItems();   // 多选右键时把「节点配色」等补进菜单（官方多选不问扩展）
  },

  commands: [
    {
      id: OPEN_CMD,
      label: "打开节点配色面板",
      function: () => {
        const nodes = selectedNodes();
        if (nodes.length) openNodeColorsPalette(nodes, nodes[0]);
      },
    },
  ],

  // Shift+\\ 快捷键（走官方 keybinding 系统 ⇒ 可在设置里改键）。
  //  单反斜杠 "\" 已被 Pixaroma 占用，两包同装会报 "Keybinding on \ already exists" ⇒ 这里用 Shift+\
  keybindings: [
    { combo: { key: "\\", shift: true }, commandId: OPEN_CMD },
  ],

  //  2026-11-06：不再实现 getSelectionToolboxCommands ⇒ 工具条上不再多出一颗调色板。
  //    节点配色统一从右键菜单「 节点配色」/ 更多选项 / Shift+\ 进（功能不丢）。

  // 右键菜单四项的图标统一由 MENU_ICONS + xhDecorateMenuEntry 注入（官方 MDI 字体图标）。

  // 节点右键菜单 —— 对**任何节点**开放（官方节点也能配）。
  getNodeMenuItems(node) {
    if (!node) return [];
    const targets = getTargetNodes(node);
    const suffix = targets.length > 1
      ? xhMenuT(`（${targets.length} 个节点）`, ` (${targets.length} nodes)`) : "";
    const items = [
      null,
      {
        content: `${xhMenuT("节点配色", "Node Colors")}${suffix}`,
        xhIcon: MENU_ICONS["节点配色"],
        callback: () => openNodeColorsPalette(targets, node),
      },
      {
        content: xhMenuT("复制节点颜色", "Copy Node Colors"),
        xhIcon: MENU_ICONS["复制节点颜色"],
        callback: () => { writeClip(captureColors(node)); notifyGraphChangedSafe(); },
      },
    ];
    if (readClip()) {
      items.push({
        content: `${xhMenuT("粘贴节点颜色", "Paste Node Colors")}${suffix}`,
        xhIcon: MENU_ICONS["粘贴节点颜色"],
        callback: () => {
          const c = readClip();
          if (!c) return;
          applyColors(targets, c.title, c.body);
          notifyGraphChangedSafe();
        },
      });
    }
    items.push({
      content: `${resetDefaultLabel(targets)}${suffix}`,
      xhIcon: MENU_ICONS["恢复默认配色"],
      callback: () => { resetColors(targets); notifyGraphChangedSafe(); },
    });
    return items;
  },
});

/** 颜色改了要通知 ComfyUI 记一次（否则工作流不标脏）。动态 import 避免循环依赖。 */
function notifyGraphChangedSafe() {
  try {
    import("./xh_graph_changed.js").then((m) => m.notifyGraphChanged?.()).catch(() => {});
  } catch (e) { /* 忽略 */ }
}

// 对外暴露（调试台 / 别的脚本可调）
try {
  window.XHNodeColors = {
    openColorPanel: (targets, node) => openNodeColorsPalette(targets, node || targets[0]),
    applyColors, resetColors, captureColors,
  };
} catch (e) { /* 忽略 */ }
