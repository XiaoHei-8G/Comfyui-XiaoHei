//  XiaoHei · 设置面板（顶栏「 设置」按钮 + 整齐化分组面板）
//
// 复刻 Pixaroma 设置面板的整齐感（你截图里那种）：
//   分组标题 → 每项「名称 + i 信息入口 + 右侧控件 + 分隔线」。
//    2026-11-10 用户要求「简化掉、去掉去掉」：每项下面那一大坨灰色小字说明**整行删掉**，
//      只留功能主名字；完整说明统一搬到顶栏「? 问号帮助」的「设置项说明」专题页，
//      点名字后的「i」信息图标会直接打开 XiaoHei 说明并定位到这一项。
//
// 数据来源：window.XH_SETTING_DEFS（由 xh_animated_links.js 暴露，含 group + description）。
//    零 Python 改动：SETTING_DEFS 是唯一真源，这里只读取 + 渲染 + 写回。
//    description 现在**只**在问号帮助里渲染（xh_help_browser.js 的 settingsHelpHtml），本面板不再显示。
// 读写：走 ComfyUI 官方设置存储 app.extensionManager.setting.get/set，
//   与原生设置面板完全同步（改了也持久化），并兜底手动触发 def.onChange。
// 配色：复用 web/xh_ui_kit.js 注入的 window.XH_BAR_COLORS，取不到用内联兜底。

const { app } = window.comfyAPI.app;
const NS = "XH.SettingsPanel";

// ═══════════════════════════════════════════════════════════
//  中英双语（2026-12-16）：设置面板自身文案跟 window.XH_LANG 走（与中/EN 键、工具条同一真源）。
//    SETTING_DEFS 里的分组 / 名称 / 说明（xh_animated_links.js、xh_zz_topbar_visibility.js）
//    仍是中文唯一真源；英文只在渲染时按原中文查表，查不到就回退中文。
// ═══════════════════════════════════════════════════════════
function spLang() {
  try {
    const l = window.XH_LANG || localStorage.getItem("xh_node_lang") || "zh";
    return l === "en" ? "en" : "zh";
  } catch (e) { return "zh"; }
}
function spT(zh, en) { return spLang() === "en" ? en : zh; }
const SP_EN = {
  // ---- 分组 ----
  "顶栏按钮": "Top Bar Buttons",
  "图案与文字": "Patterns & Text",
  "连线": "Connections",
  "其他": "Other",
  // ---- 配色预设名 / 质感名 ----
  "松绿": "Pine Green", "藏青": "Navy", "QQ蓝": "QQ Blue", "石墨灰": "Graphite",
  "勃艮第": "Burgundy", "鸢尾紫": "Iris", "自定义": "Custom",
  "蒂芙尼蓝": "Tiffany Blue", "群青蓝": "Ultramarine", "爱马仕橙": "Hermès Orange",
  "香槟金": "Champagne Gold", "樱花粉": "Sakura Pink", "摩卡棕": "Mocha Brown",
  "取消所有配色方案": "Clear All Color Schemes", "官方原色": "Official Defaults",
  "扁平": "Flat", "柔光": "Soft Glow", "光泽": "Gloss", "玻璃": "Glass", "描边": "Outline", "霓虹": "Neon",
"全息镭射": "Holographic", "暗黑金属": "Obsidian Metal",
  "复古终端": "CRT Terminal", "黏土软胶": "Clay", "纸艺手账": "Paper",
  "8-bit 像素": "8-bit Pixel", "漫画波普": "Comic Pop", "Y2K 铬金属": "Y2K Chrome", "工业机能": "Industrial",
  "赛璐璐": "Cel-shade", "魔法少女": "Mahou Shoujo", "地雷系": "Jirai Goth", "和风樱花": "Sakura Wa",
  "Galgame 对话": "Visual Novel", "痛系卡哇伊": "Kawaii Pastel", "谷子亚克力": "Acrylic Foil", "电波歌姬": "Vocaloid Cyber",
  "流体极光": "Aurora Flow", "渐变描边": "Gradient Border", "机甲 HUD": "Sci-fi HUD", "蓝图线框": "Blueprint",
  "双色描边": "Dual Stroke", "呼吸光环": "Breathing Halo", "脉冲扫描线": "Pulse Scanline",
  "金属拉丝": "Brushed Metal", "液态流光": "Liquid Flow", "数据网格": "Data Grid",
  "蒸汽波": "Vaporwave", "千禧水滴": "Frutiger Aero", "Win95 复古视窗": "Retro Win95",
  "中式梦核": "Dreamcore", "水墨宣纸": "Ink Wash Paper", "酸性设计": "Acid Graphics",
  "蒸汽朋克": "Steampunk", "暗黑学院": "Dark Academia", "孟菲斯": "Memphis", "孔版印刷": "Risograph",
  "黑白漫画网点": "Manga Halftone", "奇幻 RPG 羊皮卷": "Fantasy RPG Scroll", "充气果冻": "Jelly Inflatable",
  "青花瓷": "Blue Porcelain", "故障": "Glitch", "吉卜力水彩": "Ghibli Watercolor",
  "基础": "Basic", "风格": "Style", "二次元": "ACG", "边框": "Frame", "动画": "Anime",
  "海绵宝宝": "SpongeBob", "钢铁侠": "Iron Man", "凡人修仙传": "Xianxia", "大闹天宫": "Wukong",
  "海贼王": "One Piece", "火影忍者": "Naruto", "龙珠": "Dragon Ball", "宝可梦": "Pokémon",
  "鬼灭之刃": "Kimetsu", "猫和老鼠": "Tom & Jerry",
    "斗罗大陆": "Soul Land", "魔道祖师": "Mo Dao Zu Shi", "天官赐福": "Heaven Official's Blessing", "雾山五行": "Fog Hill of Five Elements", "时光代理人": "Link Click", "狐妖小红娘": "Fox Spirit Matchmaker", "一人之下": "Under One Person", "罗小黑战记": "The Legend of Luo Xiaohei", "灵笼": "Incarnation", "白蛇缘起": "White Snake", "大鱼海棠": "Big Fish & Begonia", "刺客伍六七": "Scissor Seven", "画江湖之不良人": "The Outcast", "镖人": "Blades of the Guardians", "秦时明月": "The Legend of Qin", "凹凸世界": "Aotu World",
  // ---- 质感色相行为（2026-12-16）----
  "可染": "Tint", "跟随配色": "Follows Palette", "半跟随": "Half-follow", "固定签名色": "Fixed Signature",
  "质感染色": "Texture Tint", "签名色": "Signature", "当前款": "This Texture",
  // ---- 全部节点颜色（2026-12-19）----
  "全部节点颜色": "All-Node Color", "尊重节点自身颜色": "Respect Node Colors", "统一为一色": "Unify to One Color",
  "官方节点保留自带的标题栏颜色；没设色的跟随主题主色": "Official nodes keep their own title-bar colors; uncolored ones follow the theme's main color",
  "官方节点也统一用主题主色（节点按键色仍优先）": "Official nodes also use the theme's main color (per-node button accent still wins)",
  "当前质感是固定签名色，不读取节点自身颜色": "This texture uses fixed signature colors and ignores node colors",
  "所有节点共用同一主色，节点按键色仍优先": "All nodes share one main color; per-node button accent still wins",
  "设过标题色的节点用自己的颜色，其余跟随主题": "Nodes with their own title color keep it; others follow the theme",
  // ---- 下拉选项（值仍是中文，只换显示）----
  "虚线流动": "Dashed Flow", "光点巡游": "Light Dots", "呼吸脉冲": "Breathing Pulse",
  "小球巡游": "Orbiting Balls", "箭头巡游": "Arrows", "电流传输": "Electric Flow",
  "贪吃蛇": "Snake", "吃豆人": "Pac-Man", "Pac-Man 幽灵": "Pac-Man Ghost",
  "小老鼠": "Little Mouse", "文字流动": "Flowing Text",
  "卡扣+电流": "Click + Current", "卡扣": "Click", "通电": "Power On", "滋啦": "Zap", "脉冲": "Pulse",
  // ---- 顶栏按钮 ----
  "顶栏「小狗爪」": 'Top Bar "Paw" Button',
  "顶栏「工作流」图标": 'Top Bar "Workflows" Button',
  "顶栏「帮助」图标": 'Top Bar "Help" Button',
  "顶栏「模型管理器」图标": 'Top Bar "Model Manager" Button',
  "XiaoHei 设置面板的入口按钮（顶栏显示自家图标库的小黑爪印图案，琥珀金门面底）。":
    "Entry button for the XiaoHei Settings panel (shows XiaoHei's paw icon on an amber base).",
  "XiaoHei 工作流浏览器的入口按钮（顶栏用自家图标库的工作流图案，一眼看出翻目录找工作流）。快捷键 Alt+W 仍然可用。":
    "Entry button for the XiaoHei Workflow Browser (workflow icon). Shortcut Alt+W still works.",
  "XiaoHei 帮助浏览器的入口按钮（顶栏用自家图标库的「帮助」圆圈问号图案，里面是所有组件说明 + 使用指南）。快捷键 Alt+H 仍然可用。":
    "Entry button for the XiaoHei Help Browser (circle question-mark icon: all component docs + guides). Shortcut Alt+H still works.",
  "XiaoHei 模型管理器的入口按钮（顶栏用自家图标库的「boxes」盒子图案）。点它弹出全屏面板：浏览本地模型 / 标注收藏 / 预览图 / 资源库。快捷键 Ctrl+Shift+M 仍然可用。":
    "Entry button for the XiaoHei Model Manager (boxes icon). Opens a full-screen panel to browse local models, mark favorites, view previews and the asset library. Shortcut Ctrl+Shift+M still works.",
  // ---- 连线流动设置项 ----
  "图案颜色": "Pattern Color",
  "蛇 / 吃豆人 / 文字 三种图案统一使用的颜色。必须写成 6 位十六进制（如 #8a8a8a，# 不能省）；留空或填了非法值 = 跟随连线本身的颜色。改完立刻生效，不用刷新页面。":
    "Shared color for snake / Pac-Man / text patterns. Use a 6-digit hex (e.g. #8a8a8a; the # is required); empty or invalid = follow the link's own color. Applies immediately, no refresh needed.",
  "流动文字": "Flowing Text Content",
  "关注小黑不迷路": "Follow XiaoHei so you don't miss out",
  "选用「文字」风格时，连线上流动的文字内容。只在风格=文字时可见，其他风格下改它没有效果。留空会回退到默认值「关注小黑不迷路」。":
    "Text shown along links when the Flowing Text style is selected. Visible only with that style; empty falls back to the default text.",
  "连线流动": "Animated Links",
  "总开关：只有开了它，下面那几项（风格 / 速度 / 线宽 / 不透明度）才会生效。关掉只是停止绘制动画，接线本身完全不受影响；下面的设置值都会保留，随时开回来。":
    "Master switch: style / speed / width / opacity only apply when this is on. Turning it off just stops the animation — connections stay intact and all values are kept.",
  "执行发光": "Execution Glow",
  "工作流运行时，给「当前正在执行的节点」所连接的连线加一圈发光（光晕）。关掉后执行时只剩变白加粗高亮，不再有光晕。需先开「连线流动」才看得到。":
    "While a workflow runs, adds a glow around links connected to the currently executing node. When off, you only get the white bold highlight. Requires Animated Links to be on.",
  "不透明度": "Opacity",
  "整条流动线及其图案的透明度：0.1 几乎看不见，1 完全实心。只影响XiaoHei 画的这一层，官方连线本身（没开流动时的那条线）不参与。":
    "Opacity of the animated layer and its pattern: 0.1 is almost invisible, 1 is fully solid. Only affects XiaoHei's overlay, not the original link line.",
  "线宽（像素）": "Line Width (px)",
  "连线的粗细（像素），1~16。图案（蛇 / 吃豆人 / 文字）的大小跟着它一起放大缩小，所以调粗线时图案也会变大。":
    "Link thickness in pixels, 1–16. Pattern size (snake / Pac-Man / text) scales with it.",
  "速度（像素/秒）": "Speed (px/s)",
  "流动速度 = 每秒在连线上前进多少像素。0 = 静止不动；40 = 正常；10~30 = 慢速；120+ = 飞快。":
    "Animation speed in pixels per second. 0 = static; 40 = normal; 10–30 = slow; 120+ = very fast.",
  "风格": "Style",
  "流动风格：虚线流动 / 蛇 / 吃豆人 / 文字 等。只决定图案长什么样；想改图案颜色用「图案颜色」，想改快慢用「速度（像素/秒）」。":
    "Animation style: dashed flow / snake / Pac-Man / text, etc. Only changes the pattern; see Pattern Color and Speed for color and pace.",
  "执行发光颜色": "Execution Glow Color",
  "工作流运行时，当前正在执行节点的连线所发出的光晕颜色。留空或填非法值 = 跟随连线本身颜色；填 6 位十六进制（如 #00e5ff）则固定发光颜色。改完立刻生效。":
    "Glow color for links attached to the executing node. Empty or invalid = follow the link's own color; a 6-digit hex (e.g. #00e5ff) fixes the glow color. Applies immediately.",
  "执行发光大小": "Execution Glow Size",
  "光晕半径（像素）。0 = 不发光（等同关掉「执行发光」）；14 = 默认柔和光晕；30+ = 明显大光晕。只影响执行时那根线，平时不动。":
    "Glow radius in pixels. 0 = no glow (same as disabling Execution Glow); 14 = default soft glow; 30+ = large glow. Only applies while executing.",
  "接线特效": "Connection FX",
  "拖线时把最近的可连接端口放大发光，松手接上时炸一圈火花。纯视觉，不改接线逻辑；关掉即恢复原样。":
    "While dragging a link, the nearest connectable port grows and glows; on release a ring of sparks bursts out. Visual only; turn off to restore the original behavior.",
  "接线音效": "Connection Sound",
  "接上连线时那一声的样式。卡扣+电流 = 咔哒一声再带一点电流尾音（推荐，最耐听）；卡扣 = 纯机械插入；通电 = 低频上扫 + 嗡鸣；滋啦 = 老的电弧声；脉冲 = 三连短音，最轻。全部实时合成，无音频文件。":
    "Sound style when a link connects. Click + Current = a click with a slight electric tail (recommended); Click = pure mechanical insert; Power On = low sweep + hum; Zap = classic arc crackle; Pulse = three short beeps, lightest. All synthesized in real time, no audio files.",
  "接线特效大小": "Connection FX Size",
  "端口光晕、流动粒子、电弧整体的尺寸倍数。1.0 ≈ 原始尺寸；2.2 = 默认（比原始大一倍多）；3.0 = 很夸张。改完立刻生效。":
    "Overall size multiplier for port glow, flowing particles and arcs. 1.0 ≈ original; 2.2 = default (more than double); 3.0 = very exaggerated. Applies immediately.",
  "接线音效音量": "Connection Sound Volume",
  "接上连线时那声「滋啦」的音量（%）。0 = 静音。音效由浏览器实时合成，不需要任何音频文件，也不占体积。":
    "Volume (%) of the connection sound. 0 = muted. Sounds are synthesized in the browser in real time — no audio files needed.",
  // ---- 显存监控（2026-12-20）----
  "显存监控": "VRAM / RAM Monitor",
  "显存 / 内存常显": "VRAM / RAM Monitor",
  "显示位置": "Display Position",
  "详情卡 · 五联读数": "Details · Five Readings",
  "顺带显示内存": "Also Show RAM",
  "顶栏显示项": "Top Bar Items",
  "顶栏数字显示百分比": "Top Bar Number as Percentage",
  "虚拟内存": "Virtual Memory",
  "跑图时高亮 · 吃紧提示": "Highlight While Running · Warning",
  "顶栏胶囊": "Top Bar Pill",
  "顶栏液位横条": "Top Bar Liquid Bar",
  "顶栏 HUD 叠加条": "Top Bar HUD Overlay",
  "画布左下角浮层": "Canvas Bottom-Left Overlay",
  "画布左上角浮层": "Canvas Top-Left Overlay",
  "关闭": "Off",
  "内存": "RAM",
  "显存": "VRAM",
  "温度": "Temp",
};
function spTr(zh) {
  if (spLang() !== "en") return zh;
  return SP_EN[zh] || zh;
}
//  2026-12-17：帮助浏览器的「设置项说明」专题页也切英文，复用这张唯一对照表（不再抄第二份）。
try {
  window.XH_SP_EN = SP_EN;
  window.XH_SP_TR = spTr;
} catch (e) { /* 忽略 */ }
function spDefDesc(def) {
  const raw = (def && def.description) || "";
  if (spLang() !== "en") return raw;
  if (def && def.descriptionEn) return def.descriptionEn;
  const suf = "（只藏按钮，功能和快捷键照常）";
  if (raw.endsWith(suf)) {
    const base = raw.slice(0, -suf.length);
    return (SP_EN[base] || base) + " (hides the button only; its function and shortcut still work)";
  }
  return SP_EN[raw] || raw;
}

// ═══════════════════════════════════════════════════════════
//  主题管理（设置面板自己管理，不依赖 Help Browser）
// ═══════════════════════════════════════════════════════════
//  2026-11-08：**这里是 XiaoHei 全部 `--xh-*` 界面变量的唯一真源**。
//    `xh_ui_kit.js: syncXhCssVars()` 已改为「只补缺、不覆盖」， 不许再往 :root
//    无条件写 --xh-surface / --xh-text / --xh-border 等 —— 那会让亮色主题变成
//    「白底 + 深色主题的浅字」，字全看不清（粉丝踩过坑）。
//  2026-10-29：整套换成 **官方中性黑白灰**（上一版官方深紫+黄跟用户本机界面不符）。
//    色值按用户本机 ComfyUI 真实像素取：面板 #1C1C1C / 卡 #252525 / 分隔 #333 / 字 #e8e8e8。
//  2026-11-08：`--xh-primary` 统一为琥珀金 #E8A33C（⏱ 瞬时信号色，不是常态按钮底；
//    常态按钮走 --xh-rest（主题标题色））。`--xh-on-primary` 由 applyTheme 按 WCAG 实时算 ⇒ 金底深墨字。
const LS_KEY_THEME = "XH.Help.theme";
const THEME_MODES = ["auto", "dark", "light"];
const THEMES = {
  dark: {
    "--xh-surface":  "#1c1c1c", "--xh-side": "#141414", "--xh-card": "#252525",
    "--xh-border":   "#333333", "--xh-text": "#e8e8e8", "--xh-sub": "#8a8a8a",
    "--xh-text-strong": "#ffffff", "--xh-input": "#141414", "--xh-second": "#8a8a8a",
    "--xh-primary":  "#E8A33C", "--xh-hover": "rgba(255,255,255,.08)",
    //  主色**上面**该用什么字色：运行时按 WCAG 算（金是亮色 ⇒ 深墨字）。
    "--xh-on-primary": "#1c1c1c", "--xh-danger": "#e05858",
    "--xh-title-bg": "rgba(255,255,255,.05)", "--xh-bar-bg": "rgba(0,0,0,.25)",
    "--xh-foot-bg":  "rgba(0,0,0,.25)", "--xh-shadow": "rgba(0,0,0,.7)",
    "--xh-input-bg": "#141414", "--xh-chip-bg": "rgba(255,255,255,.06)",
    "--xh-overlay":  "rgba(255,255,255,.08)",
  },
  // light 主题 = 完整亮色一套（白底深字）。 缺任何一个变量都会出现「半深半浅」。
  light: {
    "--xh-surface":  "#f7f7f7", "--xh-side": "#eeeeee", "--xh-card": "#ffffff",
    "--xh-border":   "rgba(0,0,0,.12)", "--xh-text": "#1c1c1c", "--xh-sub": "#6b6b6b",
    "--xh-text-strong": "#1c1c1c", "--xh-input": "#ffffff", "--xh-second": "#5f5f5f",
    "--xh-primary":  "#E8A33C", "--xh-hover": "rgba(0,0,0,.06)",
    "--xh-on-primary": "#1c1c1c", "--xh-danger": "#c93a3a",
    "--xh-title-bg": "rgba(0,0,0,.03)", "--xh-bar-bg": "rgba(0,0,0,.04)",
    "--xh-foot-bg":  "rgba(0,0,0,.04)", "--xh-shadow": "rgba(0,0,0,.12)",
    "--xh-input-bg": "#ffffff", "--xh-chip-bg": "rgba(0,0,0,.04)",
    "--xh-overlay":  "rgba(0,0,0,.05)",
  }
};
/**
 *  主题判定 = **亮度比较法**（2026-10-29 重写，抄 Pixaroma `shared/light_theme.mjs`
 * 的三档证据链；那条注释里记录的翻车史和我们 2026-10-28 踩的是同一个坑）。
 *
 * 历史（别再退回去）：
 *   ① 最早 auto 走 `prefers-color-scheme`（**操作系统**偏好）⇒ 系统浅色 + ComfyUI 深色
 *      ⇒ 面板跑成 light，深底没生效（截图里一块白底 + 淡黄分组条）。
 *   ② 改成看 `<html class="dark-theme">` ⇒ 这个 class 来自调色板的 **optional** 字段
 *      `light_theme`（colorPaletteSchema: z.boolean().optional()），只要该 watcher 没跑、
 *      调色板 id 解析失败、或这个布尔跟它自己的颜色打架，class 就**不存在** ⇒ 深色界面被判成浅色。
 *       这个信号**两个方向都会错**：深色没 class、浅色也可能带 class。
 *
 *  现在的判据只认**调色板自己写出来的颜色**，不看任何标志位：
 *   1. `<html>` 上的 `--bg-color` vs `--fg-color` 做亮度比较（colorPaletteService 从调色板
 *      写成 inline 自定义属性，**与 class 无关**）。纯比较、无阈值 ⇒ 中灰调色板也不会判错。
 *   2. 拿不到 ⇒ 只比较 `<body>` 的**背景**亮度对 0.5（文字色不能用：core 的文字样式也挂在
 *      dark-theme class 上，class 一丢 body 的 color 就变黑 ⇒ "深底更深字"会被误判成浅色）。
 *   3. 都拿不到 ⇒ **DARK**。本包全按深色画的，读不出页面就绝不许刷成浅色。
 *    最后这档**不许**退回系统偏好 —— 那是 ① 号坑的入口。
 */
function parseCssColor_(s) {
  s = String(s || "").trim();
  if (!s) return null;
  if (s[0] === "#") {
    const h = s.slice(1);
    if (h.length !== 6 && h.length !== 8) return null;
    if (!/^[0-9a-f]+$/i.test(h)) return null;
    const n = (i) => parseInt(h.slice(i, i + 2), 16);
    return [n(0), n(2), n(4), h.length === 8 ? n(6) / 255 : 1];
  }
  const m = /rgba?\(([^)]+)\)/i.exec(s);
  if (!m) return null;
  const p = m[1].split(/[\s,\/]+/).filter(Boolean).map(Number);
  if (p.length < 3 || p.some((v) => !isFinite(v))) return null;
  return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
}
/** WCAG 相对亮度。只用来**两两比较**，永远不跟固定阈值比。 */
function lum_(c) {
  const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
}
function officialTheme() {
  try {
    const hs = getComputedStyle(document.documentElement);
    const bg = parseCssColor_(hs.getPropertyValue("--bg-color"));
    const fg = parseCssColor_(hs.getPropertyValue("--fg-color"));
    if (bg && fg) return lum_(bg) > lum_(fg) ? "light" : "dark";
    if (document.body) {
      const bbg = parseCssColor_(getComputedStyle(document.body).backgroundColor);
      if (bbg && bbg[3] > 0.5) return lum_(bbg) > 0.5 ? "light" : "dark";
    }
  } catch (e) { /* 落到兜底 */ }
  return "dark";
}
/** pickOnColor 的本地兜底（kit 还没加载时用）。逻辑与 kit 里一致。 */
function pickOnColorFallback(bgHex) {
  const m = String(bgHex || "").replace("#", "").trim();
  const v = m.length === 3 ? m.split("").map((c) => c + c).join("") : m;
  if (!/^[0-9a-f]{6}$/i.test(v)) return "#1c1c1c";
  const lin = (u) => (u <= 0.03928 ? u / 12.92 : Math.pow((u + 0.055) / 1.055, 2.4));
  const c = [0, 2, 4].map((i) => lin(parseInt(v.slice(i, i + 2), 16) / 255));
  const L = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const onBlack = (L + 0.05) / 0.05, onWhite = 1.05 / (L + 0.05);
  if (onBlack >= onWhite) return onBlack >= 4.5 ? "#000000" : "#1c1c1c";
  return onWhite >= 4.5 ? "#ffffff" : "#1c1c1c";
}

/** 把 fg 按比例混进 bg（模拟 color-mix(fg X%, bg)）⇒ 算出稀释后的实际底色。 */
function mixWithBg(fg, bg, ratio) {
  const px = (h) => {
    const m = String(h || "").replace("#", "").trim();
    const v = m.length === 3 ? m.split("").map((c) => c + c).join("") : m;
    if (!/^[0-9a-f]{6}$/i.test(v)) return null;
    return [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16));
  };
  const a = px(fg), b = px(bg);
  if (!a || !b) return fg;
  const out = a.map((c, i) => Math.round(c * ratio + b[i] * (1 - ratio)));
  return "#" + out.map((c) => c.toString(16).padStart(2, "0")).join("");
}

function resolveTheme(mode) {
  if (mode === "auto") return officialTheme();
  return mode === "light" ? "light" : "dark";
}
function applyTheme(mode) {
  const actual = resolveTheme(mode);
  const vars = THEMES[actual];
  const root = document.documentElement;
  for (const k in vars) {
    //  2026-11-17 配色预设化：主色一组变量交给 XH_THEME 注入，
    //    THEMES 里写死的金色不再是真源（明暗只管中性壳色，配色管色相 ⇒ 正交）。
    if (k === "--xh-primary" || k === "--xh-on-primary") continue;
    root.style.setProperty(k, vars[k]);
  }
  //  先落 body class：主题预设的 isLightMode() 要读它判断深/浅版，顺序不能反。
  document.body.classList.remove("xh-light", "xh-dark");
  document.body.classList.add("xh-" + actual);
  //  主色变量由主题预设模块按当前明暗写深浅版（它监听 xh-help-theme-change）。
  //    模块未加载时兜底：仍按 THEMES 写死值 + WCAG 算字色，界面不会缺色。
  const T = (typeof window !== "undefined") ? window.XH_THEME : null;
  if (T) {
    try { T.apply(); } catch (e) {}
  } else {
    try {
      const pick = (window.XH_pickOnColor || pickOnColorFallback);
      const prim = vars["--xh-primary"];
      root.style.setProperty("--xh-primary", prim);
      root.style.setProperty("--xh-on-primary", pick(prim));
      root.style.setProperty("--xh-on-primary-dim", pick(mixWithBg(prim, vars["--xh-surface"], 0.32)));
    } catch (e) { /* 忽略 */ }
  }
  try { document.dispatchEvent(new CustomEvent("xh-help-theme-change")); } catch (e) {}
  return actual;
}

//  auto 模式下要**跟着官方主题切换**而变（用户在 ComfyUI 设置里换主题，XiaoHei 面板要同步）。
//    官方换主题时会重写 <html> 上的 ~40 个 inline 自定义属性（--bg-color / --fg-color …），
//    也可能改 class ⇒ **两个都得盯**（只盯 class 会在 class 缺失的调色板上完全失灵）。
//    core 是一次 setProperty 一个变量，会连着触发几十次 ⇒ 合并成一次重算（60ms 节流），
//    否则每次换主题都要重画面板几十遍。
function watchOfficialTheme() {
  const root = document.documentElement;
  if (!root || typeof MutationObserver === "undefined") return;
  const cur = localStorage.getItem(LS_KEY_THEME) || "auto";
  if (cur !== "auto") return;             // 用户手动指定了 ⇒ 不许自动改
  let last = officialTheme();
  let scheduled = false;
  const recompute = () => {
    const now = officialTheme();
    if (now === last) return;
    last = now;
    applyTheme("auto");
    renderBody();                        // 主题变了，控件要重画（颜色在 HTML 里）
  };
  try {
    new MutationObserver(() => {
      if (scheduled) return;
      scheduled = true;
      setTimeout(() => { scheduled = false; recompute(); }, 60);
    }).observe(root, { attributes: true, attributeFilter: ["class", "style", "data-theme"] });
  } catch (e) { /* 忽略 */ }
}
function cycleThemeMode() {
  const cur = localStorage.getItem(LS_KEY_THEME) || "auto";
  const idx = THEME_MODES.indexOf(cur);
  const next = THEME_MODES[(idx + 1) % THEME_MODES.length];
  localStorage.setItem(LS_KEY_THEME, next);
  applyTheme(next);
  return next;
}
// 启动时立即应用主题
(function initTheme() {
  const m = localStorage.getItem(LS_KEY_THEME) || "auto";
  applyTheme(m);
})();

/** 读 Help Browser 设置的 CSS 变量；读不到用兜底。 */
function colors() {
  const root = document.documentElement;
  const v = (n, f) => root.style.getPropertyValue(n).trim() || f;
  return {
    //  2026-10-29：兜底值同步成官方中性黑白灰（原来还留着老深紫体系的半透明白描边）。
    SURFACE:  v("--xh-surface",  "#252525"),
    BORDER:   v("--xh-border",   "#333333"),
    TEXT:     v("--xh-text",     "#e8e8e8"),
    PRIMARY:  v("--xh-primary",  "#e8e8e8"),
    SUB:      v("--xh-sub",      "#8a8a8a"),
    //  输入框 / 下拉框底色：**必须跟着主题走**（dark 深 #141414 / light 白 #ffffff）。
    //    以前这里写死 `rgba(0,0,0,.3)` ⇒ light 主题下变成「深底 + 深墨字」= 完全看不见。
    //    同理暗色下若把底色写浅、字色又是近白，也会「白底白字」。底与字必须成对取主题值。
    INPUT_BG: v("--xh-input-bg", "#141414"),
  };
}

/** 轮询等 DOM 容器出现（ComfyUI 是 SPA，顶栏不一定在脚本执行时已存在）。 */
function waitFor(sel, cb, tries = 0) {
  const el = document.querySelector(sel);
  if (el) return cb(el);
  if (tries > 200) return;
  setTimeout(() => waitFor(sel, cb, tries + 1), 100);
}

const STATE = { panel: null, open: false };

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])
  );
}

// ----------------------------- 读 / 写 设置值 -----------------------------
function getVal(def) {
  try {
    const s = app.extensionManager && app.extensionManager.setting;
    if (s && typeof s.get === "function") {
      const v = s.get(def.id);
      if (v !== undefined && v !== null) return v;
    }
  } catch (e) { /* 读不到就用默认值 */ }
  return def.defaultValue;
}

function applySetting(def, val) {
  try {
    const s = app.extensionManager && app.extensionManager.setting;
    if (s && typeof s.set === "function") s.set(def.id, val);
  } catch (e) {
    console.error("[XiaoHei.Settings] 写入失败:", def.id, e);
  }
  // 兜底：手动触发 onChange，确保 CFG 立刻更新（个别版本 set 不回调）
  if (typeof def.onChange === "function") {
    try { def.onChange(val); } catch (e) { /* 单项错误不阻断 */ }
  }
}

// ----------------------------- 顶栏按钮 -----------------------------
//  2026-10-27 修复"挤在右上角"：同 xh_workflow_browser.js —— 前端 1.57
//   已删 #comfyui-topbar，改用 Pixaroma 同款官方挂点 app.menu.settingsGroup。
//
//  2026-10-28 13:20 用户暴怒定案：「三颗顶栏按钮要风格一致、同样效果 ——
//   工作流那个图标怎么不是黄的？跟那个问号一样会变化成黄色，XiaoHei 也是。」
//    根因：**本文件按字母序先注入了 <style id="xh-tb-btn-css">**，
//      把 xh_workflow_browser_v12.js 那份（打开变黄）直接挤掉
//      ⇒ 本文件这份（打开变淡紫 #8a8a8a）独占 ⇒ 工作流和 XiaoHei 都是紫的，只有问号是黄的。
//    修法：样式真源搬到 xh_ui_kit.js 的 ensureToolbarButtonCSS（整个页面只注一次），
//      三颗按钮共用 .xh-tb / .xh-tb-open。**本文件不再注入任何顶栏按钮样式。**
function ensureToolbarButtonCSS() {
  try {
    if (typeof window !== "undefined" && typeof window.XH_ensureToolbarButtonCSS === "function") {
      window.XH_ensureToolbarButtonCSS();
    }
  } catch (e) { /* 忽略 */ }
}

/** 统一真源的「造顶栏按钮」—— 本文件不 import kit（见文件头注释），改从 window 取。 */
function makeToolbarButton(html, title, onClick) {
  try {
    if (typeof window !== "undefined" && typeof window.XH_makeToolbarButton === "function") {
      return window.XH_makeToolbarButton(html, title, onClick);
    }
  } catch (e) { /* 兜底 */ }
  // 兜底：kit 还没就绪时手工造一个同 class 的按钮（样式由 kit 后续注入）
  const btn = document.createElement("button");
  btn.className = "comfyui-button " + ((typeof window !== "undefined" && window.XH_TB_CLASS) || "xh-tb");
  if (html != null) btn.innerHTML = html;
  if (title) btn.title = title;
  if (typeof onClick === "function") btn.onclick = onClick;
  return btn;
}

/** 统一真源的「打开态」开关。 */
function setToolbarButtonOpen(btn, open) {
  try {
    if (typeof window !== "undefined" && typeof window.XH_setToolbarButtonOpen === "function") {
      window.XH_setToolbarButtonOpen(btn, open);
      return;
    }
  } catch (e) { /* 兜底 */ }
  try {
    if (btn) btn.classList.toggle((typeof window !== "undefined" && window.XH_TB_OPEN_CLASS) || "xh-tb-open", !!open);
  } catch (e) { /* 忽略 */ }
}

function mountToolbarButton() {
  ensureToolbarButtonCSS();
  if (window.__xhSettingsInjected) return;
  const C = colors();
  const settingsGroupEl = app.menu && app.menu.settingsGroup && app.menu.settingsGroup.element;
  if (!settingsGroupEl) {
    if (mountToolbarButton._tries == null) mountToolbarButton._tries = 0;
    if (++mountToolbarButton._tries > 20) {
      console.warn("[XiaoHei] 顶栏挂载失败：app.menu.settingsGroup 一直没出现（设置按钮未挂上）");
      return;
    }
    setTimeout(mountToolbarButton, 250);
    return;
  }
  window.__xhSettingsInjected = true;
  const group = document.createElement("div");
  group.className = "comfyui-button-group";
  group.dataset.xhBtn = "settings";
  //  2026-10-28 13:20：走**统一真源** makeToolbarButton（.xh-tb），
  //    三颗按钮（XiaoHei / 帮助 / 工作流）共用同一份样式 ⇒ 不可能再一个紫一个黄。
  //  2026-10-28：齿轮 emoji → 「XH」文字（用户：「齿轮图标我想换成XH」）。
  //    齿轮是通用符号、而且 Pixaroma 顶栏也有齿轮 ⇒ 两包同装分不清谁是谁；
  //    「XH」是家族门面，独家。工作流浏览器那颗按钮改用官方的「工作流」节点图图标。
  //  2026-11-11：门面从「XiaoHei」文字换成自家图标库的「小黑爪印」。
  //    仍是设置面板入口、仍是全家族唯一的琥珀金底，招牌地位一行没动；
  //    只是跟另外三颗统一成同一套 24 网格 / 2px / 20px 的自家图案
  //    （尺寸真源是 kit 的 XH_TB_ICON_SIZE，这里不写死，免得四颗又分叉）。
  const iconHTML = (typeof window !== "undefined" && typeof window.XH_iconHTML === "function")
    ? window.XH_iconHTML("小黑爪印", { color: "current" })
    : '<span class="xh-icon-mask">XiaoHei</span>';
  const btn = makeToolbarButton(iconHTML, "XiaoHei 设置", () => togglePanel());
  try { btn.setAttribute("aria-label", "XiaoHei 设置"); } catch (e) {}
  btn.dataset.xhTbSettings = "1";
  //  2026-11-15 用户：「不要让它一直显现出我们的黄色，点它的时候它才显示」。
  //    ⇒ 拆掉常态品牌色：既不挂 .xh-tb-brand，也⛔ 不写 inline style 主色
  //      （panel_extension.md §2 明令：inline style 写死主色 = 一直亮 + 外观跟官方不一致）。
  //    现在跟另外三颗完全同款：常态官方灰（--secondary 底 + --foreground 的浅色爪印），
  //    hover / :active 亮一下家族黄；点开设置面板由 togglePanel() 里的
  //    setToolbarButtonOpen() 挂 .xh-tb-open 保持家族黄，关面板自动退回官方灰。
  //    图案是 CSS mask + currentColor，底色一变爪印自动翻深墨，不用另配一套图标。
  //    门面身份靠「小黑爪印」图案本身，⛔ 不靠常亮底色抢视觉焦点。
  group.appendChild(btn);
  settingsGroupEl.before(group);
  window.__xhSettingsTbBtn = btn;
}

/**
 *  2026-11-10：设置面板里每一项的小字说明全部删掉，说明的唯一入口 = 顶栏「? 问号帮助」。
 *  - 不给 defId：打开「设置项说明」专题首页（右上角「? 全部说明」）。
 *  - 给 defId：打开专题后自动滚到该项并高亮（每项名字后面的小圆「?」）。
 *   帮助浮窗 z-index 已提到 10001（在设置面板 9999 之上），所以**不关设置面板**，
 *     避免用户把顶栏「XiaoHei」按钮藏起来后面板叫不回来。
 *  兼容兜底：旧版帮助没有 openSettings 时退到 openTopic / open，绝不静默没反应。
 */
function openSettingHelp(defId) {
  try {
    const h = window.XHHelp;
    if (h && typeof h.openSettings === "function") return h.openSettings(defId);
    if (h && typeof h.openTopic === "function") return h.openTopic("settings");
    if (h && typeof h.open === "function") return h.open();
  } catch (e) { /* 帮助扩展还没加载：不阻断设置面板 */ }
  return false;
}

// 悬停浮窗：设置项「i」信息图标，鼠标放上去直接浮出该项的说明（不再跳问号帮助）。
let _xhTipEl = null;
let _xhTipDefs = null;
let _xhTipSticky = false;

function hideXHSettingTip() {
  if (_xhTipEl && _xhTipEl.parentNode) _xhTipEl.remove();
  _xhTipEl = null; _xhTipSticky = false;
}
function showXHSettingTip(def, el) {
  hideXHSettingTip();
  if (!def || !def.description) return;
  const C = colors();
  const tip = document.createElement("div");
  tip.style.cssText =
    "position:fixed;z-index:10000;max-width:300px;max-height:220px;overflow:auto;" +
    "padding:10px 12px;border-radius:8px;border:1px solid " + C.BORDER +
    ";background:" + C.SURFACE + ";color:" + C.TEXT +
    ";box-shadow:0 6px 20px rgba(0,0,0,.35);" +
    "font-size:13px;line-height:1.5;font-family:-apple-system,Segoe UI,Roboto,sans-serif;pointer-events:none;";
  const h = document.createElement("div");
  h.style.cssText = "font-weight:700;margin-bottom:4px;color:" + C.PRIMARY + ";";
  h.textContent = spTr(def.name);
  const p = document.createElement("div");
  p.textContent = spDefDesc(def);
  tip.appendChild(h); tip.appendChild(p);
  document.body.appendChild(tip);
  const r = el.getBoundingClientRect();
  const tw = tip.offsetWidth, th = tip.offsetHeight;
  let left = r.right + 8;
  if (left + tw > window.innerWidth - 8) left = r.left - tw - 8;
  if (left < 8) left = 8;
  let top = r.top + r.height / 2 - th / 2;
  if (top < 8) top = 8;
  if (top + th > window.innerHeight - 8) top = window.innerHeight - th - 8;
  tip.style.left = left + "px";
  tip.style.top = top + "px";
  _xhTipEl = tip;
}
function toggleXHSettingTip(def, el) {
  if (_xhTipEl && _xhTipSticky) { hideXHSettingTip(); return; }
  showXHSettingTip(def, el);
  _xhTipSticky = true;
  // 点浮窗之外的任何地方关闭（触屏友好）
  setTimeout(() => {
    document.addEventListener("mousedown", function closeOnce(ev) {
      if (_xhTipEl && !_xhTipEl.contains(ev.target) && ev.target !== el && !el.contains(ev.target)) {
        hideXHSettingTip();
        document.removeEventListener("mousedown", closeOnce, true);
      }
    }, true);
  }, 0);
}

// ----------------------------- 面板 -----------------------------
function buildPanel() {
  const C = colors();
  const root = document.createElement("div");
  root.id = "xh-sp-root";
  root.style.cssText =
    "position:fixed;inset:0;z-index:9999;display:none;align-items:center;justify-content:center;" +
    "background:rgba(0,0,0,.45);font-family:-apple-system,Segoe UI,Roboto,sans-serif;";
  // 图标助手：走自家图标库（window.XH_iconHTML），color:current 继承文字色
  const xhIco = (name) => (typeof window !== "undefined" && typeof window.XH_iconHTML === "function")
    ? window.XH_iconHTML(name, { size: 14, color: "current" }) : "";

  root.innerHTML =
    //  2026-12-12 A 档：配色色卡的悬停「左扩散」（照官方开始页卡片，skill §13.98）。
    //    光斑用伪元素 + z-index:-1 压在按钮底色之上、色块/文字之下；
    //    --xh-pal-tint 由每个按钮内联写入（= 该预设的主色），所以扩散出来的
    //    就是「这个预设自己的颜色」—— 悬停即预览，不是统一刷一层金。
    //  2026-12-14 色卡改「整块渐变大卡」后，卡片底色不再透明 ⇒ 原 z-index:-1 的
    //    光斑被卡底盖住（等于失效）。改成叠在卡面之上、文字之下的白色光斑：
    //    卡本身已经是该预设的主色，再刷一层主色只会糊，白光才有「被照亮」的感觉。
    //    §13.98 铁律：悬停必须弱于选中态 ⇒ 白光 30%、不加缩放。
    '<style>' +
    '#xh-sp-root .xh-sp-pal-cell{transition:box-shadow .22s ease}' +
    '#xh-sp-root .xh-sp-pal-cell::before{content:"";position:absolute;inset:0;z-index:1;border-radius:9px;' +
    'background:radial-gradient(80% 160% at 12% 0%,rgba(255,255,255,.32),transparent 70%);' +
    'transform:scale(.5);transform-origin:12% 0%;opacity:0;pointer-events:none;' +
    'transition:transform .5s cubic-bezier(.22,1,.36,1),opacity .28s ease}' +
    '#xh-sp-root .xh-sp-pal-cell:hover::before,#xh-sp-root .xh-sp-pal-cell:focus-visible::before{transform:scale(2.4);opacity:1}' +
    '#xh-sp-root .xh-sp-pal-cell:hover{box-shadow:inset 0 0 0 1px rgba(255,255,255,.38),0 4px 14px rgba(0,0,0,.30)}' +
    '#xh-sp-root .xh-sp-pal-cell:focus-visible{outline:none}' +
    '@media (prefers-reduced-motion:reduce){#xh-sp-root .xh-sp-pal-cell::before{transition:none}}' +
    '</style>' +
    '<div id="xh-sp-box" style="width:min(640px,92vw);max-height:86vh;background:' + C.SURFACE +
    ";border:1px solid " + C.BORDER + ";border-radius:12px;display:flex;flex-direction:column;overflow:hidden;color:" + C.TEXT + ';">' +
    '  <div id="xh-sp-head" style="display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid ' + C.BORDER + ';">' +
    //  2026-10-28：去掉标题里的  齿轮 emoji —— 顶栏入口已改成「XiaoHei」文字，
    //    面板标题再挂齿轮就跟外边对不上（用户：「跟外边那个图标要一致，名字要一致」）。
    //  标题只保留「XiaoHei 设置」，前面的 XiaoHei 徽章已按用户要求移除。
    //  2026-11-17：标题跟随当前配色预设（CSS 变量实时生效，切预设无需重建面板头）。
    //    用 --xh-accent-light（各预设的亮一档主色）而非 --xh-primary：深蓝/藏青主色偏暗，
    //    直接当深底上的标题字会发闷，亮一档才清晰；fallback 经典金。
    '    <span style="font-weight:700;font-size:15px;letter-spacing:.5px;color:var(--xh-accent-light,var(--xh-primary,#E8A33C));">' + spT("XiaoHei 设置", "XiaoHei Settings") + '</span>' +
    //  2026-11-10：标题后面那行「（与 ComfyUI 原生设置同步）」也是小字 ⇒ 一并去掉。
    //    详细说明的唯一入口改成右上角「? 全部说明」（跳问号帮助的「设置项说明」专题）。
    '    <div style="margin-left:auto;display:flex;gap:8px;align-items:center;">' +
    '      <button id="xh-sp-lang" data-xh-icon-done="1" style="height:28px;padding:0 10px;border-radius:6px;border:1px solid ' + C.BORDER + ';background:transparent;color:' + C.TEXT + ';cursor:pointer;display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:700;line-height:1;"></button>' +
    '      <button id="xh-sp-help" style="height:28px;padding:0 12px;border-radius:6px;border:1px solid ' + C.BORDER + ';background:transparent;color:' + C.TEXT + ';cursor:pointer;display:inline-flex;align-items:center;gap:5px;" title="' + spT("看全部设置项的完整说明（打开问号帮助）", "View full documentation for all settings (opens Help)") + '">' + xhIco("circle-help") + ' ' + spT("全部说明", "All Docs") + '</button>' +
    '      <button id="xh-sp-theme" style="height:28px;padding:0 10px;border-radius:6px;border:1px solid ' + C.BORDER + ';background:transparent;color:' + C.TEXT + ';cursor:pointer;font-size:14px;line-height:1;" title="主题：跟随 ComfyUI（点击切换：跟随 / 深色 / 浅色）"></button>' +
    '      <button id="xh-sp-close" style="height:28px;padding:0 12px;border-radius:6px;border:1px solid ' + C.BORDER + ';background:transparent;color:' + C.TEXT + ';cursor:pointer;">' + spT("关闭", "Close") + '</button>' +
    '    </div>' +
    "  </div>" +
    '  <div id="xh-sp-body" style="overflow:auto;padding:8px 16px 16px;"></div>' +
    "</div>";
  document.body.appendChild(root);

  // 主题切换按钮逻辑（设置面板自己管理主题，不依赖 Help Browser）
  const themeBtn = root.querySelector("#xh-sp-theme");
  function updateThemeBtn() {
    const m = localStorage.getItem(LS_KEY_THEME) || "auto";
    if (m === "dark")        { themeBtn.innerHTML = xhIco("moon");    themeBtn.title = spT("当前：暗色主题（点击切亮色）", "Theme: Dark (click for Light)"); }
    else if (m === "light")  { themeBtn.innerHTML = xhIco("sun");     themeBtn.title = spT("当前：亮色主题（点击切自动）", "Theme: Light (click for Auto)"); }
    else                     { themeBtn.innerHTML = xhIco("monitor"); themeBtn.title = spT("当前：跟随系统（点击切暗色）", "Theme: Follow system (click for Dark)"); }
  }
  updateThemeBtn();
  themeBtn.onclick = () => { cycleThemeMode(); updateThemeBtn(); };
  // 切主题时重建设置面板 DOM（因为 buildPanel 用 colors() 写死了 inline style）
  document.addEventListener("xh-help-theme-change", () => {
    // 删掉旧面板，下次打开或保持打开都会用新 CSS 变量重建
    const wasOpen = STATE.open;
    if (STATE.panel) { STATE.panel.remove(); STATE.panel = null; }
    if (wasOpen) { buildPanel(); togglePanel(true); }
  });

  // 中/EN 语言键（2026-12-16）：与选中工具条的中/EN 同一真源 window.XH_LANG，点一下全家族一起切（含设置面板自身文案）。
  const langBtn = root.querySelector("#xh-sp-lang");
  function paintLangBtn() {
    try { document.documentElement.setAttribute("data-xh-lang", spLang()); } catch (e) {}
    if (!langBtn) return;
    const zh = spLang() === "zh";
    const on = 'style="color:var(--xh-primary,#E8A33C);"';
    const off = 'style="opacity:.55;"';
    langBtn.innerHTML = (zh ? '<span ' + on + '>中</span><span style="opacity:.35;">/</span><span ' + off + '>EN</span>'
                            : '<span ' + off + '>中</span><span style="opacity:.35;">/</span><span ' + on + '>EN</span>');
    langBtn.title = zh ? "界面语言：中文（点击切换为 English）" : "Language: English (click to switch to 中文)";
  }
  paintLangBtn();
  langBtn.onclick = () => {
    const next = spLang() === "zh" ? "en" : "zh";
    // 语言桥已装（访问器）时赋值会自动广播 xh:lang-changed；
    // 万一桥没装（比如只加载了设置面板），赋值只是普通属性 ⇒ 手动补一次广播，
    // 模型管理器 / 工作流浏览器 / 小黑帮助才都能收到切换。
    const hadBridge = !!(Object.getOwnPropertyDescriptor(window, "XH_LANG") || {}).set;
    try { window.XH_LANG = next; } catch (e) {}
    if (!hadBridge) {
      try { window.dispatchEvent(new CustomEvent("xh:lang-changed", { detail: { lang: next } })); } catch (e) {}
    }
    // 兜底：语言桥没装时手动落盘，再手动刷新
    if (spLang() !== next) { try { localStorage.setItem("xh_node_lang", next); } catch (e) {} }
    if (window.__xhSpLangAt !== spLang()) { window.addEventListener("xh:lang-changed", refreshLangOnce); refreshLangOnce(); }
  };
  // 语言切换：面板若存在（开着或只是建好）就整块重建，标题/按钮/分组/行名/浮窗全部换成新语言。
  function refreshLangOnce() {
    window.removeEventListener("xh:lang-changed", refreshLangOnce);
    try { window.__xhSpLangAt = spLang(); } catch (e) {}
    hideXHSettingTip();
    if (STATE.panel) {
      const wasOpen = STATE.open;
      try { STATE.panel.remove(); } catch (e) {}
      STATE.panel = null;
      buildPanel();
      if (wasOpen) togglePanel(true);
      else STATE.panel.style.display = "none";
    }
  }
  window.__xhSpLangAt = spLang();
  if (!window.__xhSpLangListener) {
    window.__xhSpLangListener = true;
    window.addEventListener("xh:lang-changed", () => { try { refreshLangOnce(); } catch (e) {} });
  }
  root.addEventListener("click", (e) => {
    if (e.target === root) togglePanel(false);
  });
  root.querySelector("#xh-sp-close").onclick = () => togglePanel(false);
  root.querySelector("#xh-sp-help").onclick = () => openSettingHelp();
  STATE.panel = root;
}

function togglePanel(force) {
  if (!STATE.panel) buildPanel();
  STATE.open = typeof force === "boolean" ? force : !STATE.open;
  STATE.panel.style.display = STATE.open ? "flex" : "none";
  // 顶栏按钮同步：开着 = 亮家族黄，关着 = 回常态（统一真源，三颗按钮同一套）
  try {
    const tb = window.__xhSettingsTbBtn || document.querySelector("[data-xh-tb-settings]");
    setToolbarButtonOpen(tb, !!STATE.open);
  } catch (e) { /* 忽略 */ }
  if (STATE.open) renderBody();
}

/** 生成单个控件（按 type 分支）。 */
function genCtrl(def, cur) {
  const C = colors();
  if (def.type === "boolean") {
    const wrap = document.createElement("label");
    wrap.style.cssText = "display:inline-flex;align-items:center;gap:8px;cursor:pointer;user-select:none;font-size:13px;";
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = !!cur;
    cb.style.cssText = "width:16px;height:16px;accent-color:" + C.PRIMARY + ";cursor:pointer;";
    const span = document.createElement("span");
    span.textContent = cb.checked ? spT("开", "On") : spT("关", "Off");
    span.style.cssText = "min-width:18px;opacity:.8;";
    cb.onchange = () => { applySetting(def, cb.checked); span.textContent = cb.checked ? spT("开", "On") : spT("关", "Off"); };
    wrap.appendChild(cb);
    wrap.appendChild(span);
    return wrap;
  }
  if (def.type === "combo" && Array.isArray(def.options)) {
    const sel = document.createElement("select");
    //  底色改用 C.INPUT_BG（跟着主题）：写死深色会让 light 主题变成「深底 + 深墨字」。
    sel.style.cssText = "height:28px;min-width:150px;background:" + C.INPUT_BG + ";color:" + C.TEXT + ";border:1px solid " + C.BORDER + ";border-radius:6px;padding:0 6px;font-size:13px;";
    def.options.forEach((o) => {
      const op = document.createElement("option");
      op.value = o; op.textContent = spTr(o);
      //  展开后的下拉项**必须显式给底色和字色**：
      //    option 会继承 select 的字色（暗色主题下是近白 #e8e8e8），
      //    但展开的下拉面板由**浏览器/系统**绘制（通常白底），不吃 select 的 background
      //    ⇒ 白底 + 近白字 = 一点开就什么都看不见（用户 2026-10-29 报的就是这个）。
      //    Windows 上 option 的 background/color 是可控的，这里显式成对设上。
      op.style.background = C.INPUT_BG;
      op.style.color = C.TEXT;
      if (o === cur) op.selected = true;
      sel.appendChild(op);
    });
    sel.onchange = () => applySetting(def, sel.value);
    return sel;
  }
  if (def.type === "chips" && Array.isArray(def.options)) {
    const wrap = document.createElement("div");
    wrap.style.cssText = "display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap;justify-content:flex-end;";
    const curArr = (Array.isArray(cur) ? cur : String(cur == null ? "" : cur).split(",")).map((s) => String(s).trim()).filter(Boolean);
    const pick = new Set(curArr);
    const lab = (o) => (def.optionLabels && def.optionLabels[o]) || o;
    def.options.forEach((o) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = spTr(lab(o));
      const paint = () => {
        const on = pick.has(o);
        b.style.cssText = "height:26px;padding:0 10px;border-radius:999px;cursor:pointer;font-size:12px;font-family:inherit;" +
          "border:1px solid " + (on ? C.PRIMARY : C.BORDER) + ";" +
          "background:" + (on ? "color-mix(in srgb, " + C.PRIMARY + " 16%, transparent)" : "transparent") + ";" +
          "color:" + (on ? C.TEXT : C.SUB) + ";";
        b.setAttribute("aria-pressed", on ? "true" : "false");
      };
      paint();
      b.onclick = () => {
        if (pick.has(o)) pick.delete(o); else pick.add(o);
        paint();
        applySetting(def, def.options.filter((k) => pick.has(k)).join(","));
      };
      wrap.appendChild(b);
    });
    return wrap;
  }
  if (def.type === "slider" && def.attrs) {
    const wrap = document.createElement("div");
    wrap.style.cssText = "display:inline-flex;align-items:center;gap:8px;";
    const r = document.createElement("input");
    r.type = "range";
    r.min = def.attrs.min; r.max = def.attrs.max; r.step = def.attrs.step || 1;
    r.value = cur;
    r.style.cssText = "width:160px;accent-color:" + C.PRIMARY + ";";
    const num = document.createElement("span");
    num.style.cssText = "min-width:42px;text-align:right;font-size:12px;opacity:.85;font-variant-numeric:tabular-nums;";
    num.textContent = cur;
    r.oninput = () => { num.textContent = r.value; applySetting(def, Number(r.value)); };
    wrap.appendChild(r); wrap.appendChild(num);
    return wrap;
  }
  // text（含颜色 hex 的情况加一个原生取色器联动）。
  //  用 def.isColor 显式标记（见 SETTING_DEFS 的 图案颜色 / 执行发光颜色），
  //  不再只看 defaultValue 是不是 6 位 hex —— 否则「执行发光颜色」默认空（=跟随连线色）会被误判成纯文本、丢掉取色器。
  const isColor = !!def.isColor || (typeof def.defaultValue === "string" && /^#[0-9a-fA-F]{6}$/.test(def.defaultValue));
  const wrap = document.createElement("div");
  wrap.style.cssText = "display:inline-flex;align-items:center;gap:8px;";
  const inp = document.createElement("input");
  inp.type = "text";
  inp.value = cur == null ? "" : cur;
  //  同 select：底色走 C.INPUT_BG，别写死深色（light 主题会变深底深字）。
  inp.style.cssText = "height:28px;min-width:170px;background:" + C.INPUT_BG + ";color:" + C.TEXT + ";border:1px solid " + C.BORDER + ";border-radius:6px;padding:0 8px;font-size:13px;";
  inp.onchange = () => applySetting(def, inp.value);
  wrap.appendChild(inp);
  if (isColor) {
    const cp = document.createElement("input");
    cp.type = "color";
    // 默认值是空（如执行发光颜色=跟随连线色）时，色块先显示一个占位色，避免原生取色器退化成纯黑；
    // 真值仍由 inp 里的 hex 决定，不影响「留空=跟随」的语义。
    const _colorFallback = /^#[0-9a-fA-F]{6}$/.test(def.defaultValue) ? def.defaultValue : "#00e5ff";
    cp.value = /^#[0-9a-fA-F]{6}$/.test(inp.value) ? inp.value : _colorFallback;
    cp.style.cssText = "width:30px;height:28px;border:1px solid " + C.BORDER + ";border-radius:6px;background:transparent;cursor:pointer;padding:2px;";
    cp.oninput = () => { inp.value = cp.value; applySetting(def, cp.value); };
    inp.oninput = () => { if (/^#[0-9a-fA-F]{6}$/.test(inp.value)) cp.value = inp.value; };
    wrap.appendChild(cp);
  }
  return wrap;
}

// ════════════════════════════════════════════════════════════════════════
//  配色方案选择器（12 预设 + 自定义，与明暗正交；2026-11-19 默认松绿）
//    2026-12-19 用户要求：色卡缩小、预设扩到 12 款（上排原 6 款 / 下排 6 款经典大师色）。
//    色值真源在 xh_theme_presets.js（window.XH_THEME）；这里只渲染 + 绑定。
//    所有色号都从 XH_THEME.PRESETS 读，不在这里写死颜色。
// ════════════════════════════════════════════════════════════════════════
const _xhPaletteIco = (name, size) =>
  (typeof window !== "undefined" && typeof window.XH_iconHTML === "function")
    ? window.XH_iconHTML(name, { size: size || 14, color: "current" }) : "";

function renderPaletteScopeRow(C, T) {
  const cur = (typeof T.paletteScope === "function") ? T.paletteScope() : "xh";
  const btn = (val, label, isOn, tip) =>
    '<button type="button" class="xh-sp-pal-scope-cell" data-pal-scope="' + val + '" data-xh-icon-done="1"' +
    ' title="' + tip + '"' +
    ' style="flex:0 1 auto;height:24px;padding:0 10px;border-radius:6px;cursor:pointer;' +
    'font-size:11px;font-family:inherit;white-space:nowrap;' +
    'color:' + (isOn ? C.TEXT : C.SUB) + ';' +
    'border:1.5px solid ' + (isOn ? C.PRIMARY : C.BORDER) + ';' +
    'background:' + (isOn ? 'color-mix(in srgb,' + C.PRIMARY + ' 22%,transparent)' : 'transparent') + ';">' +
    label + '</button>';
  const tXh = spT("仅 XiaoHei 节点", "XiaoHei nodes only");
  const tAll = spT("含官方节点", "Include official nodes");
  const tipXh = spT("默认：配色方案只作用于 XiaoHei 节点，官方节点保持原样", "Default: the color scheme applies to XiaoHei nodes only; official nodes stay unchanged");
  const tipAll = spT("开启后官方节点标题栏与底色也跟随当前配色方案（纯界面层，不改节点自带颜色、不写进工作流；关掉立刻还原）", "Official nodes also follow the current color scheme (title bar and base; pure UI layer, node colors untouched, not saved into workflows; turning off restores immediately)");
  const note = cur === "all"
    ? spT("官方节点已跟随配色 · 关掉即还原官方原色", "Official nodes follow the palette; turn off to restore their own colors")
    : spT("只换 XiaoHei 节点；官方节点保持自家颜色", "XiaoHei nodes only; official nodes keep their own colors");
  return '  <div style="display:flex;align-items:center;gap:8px;margin-top:9px;flex-wrap:wrap;">' +
    '    <span style="font-size:12px;color:' + C.TEXT + ';flex:0 0 auto;">' + spT("配色范围", "Color Scope") + '</span>' +
    btn("xh", tXh, cur !== "all", tipXh) +
    btn("all", tAll, cur === "all", tipAll) +
    '    <span style="font-size:10.5px;line-height:15px;color:' + C.SUB + ';flex:1 1 130px;min-width:0;">' + note + '</span>' +
    '  </div>';
}

function renderPaletteBlock(C) {
  const T = (typeof window !== "undefined") ? window.XH_THEME : null;
  if (!T) return "";
  const active = T.getActiveId();
  //  2026-12-16：质感六选一（扁平/柔光/光泽/玻璃/描边/霓虹），没有则回退老的二分开关。
  const curTex = (typeof T.texture === "function")
    ? T.texture()
    : ((typeof T.gloss === "function" && T.gloss()) ? "gloss" : "flat");
  //  2026-12-19：12 款配色 = 上排原 6 款 + 下排 6 款经典大师色（6 列 × 2 行）。
  const order = ["pine", "navy", "qqblue", "graphite", "burgundy", "iris",
    "tiffany", "ultramarine", "hermes", "champagne", "sakura", "mocha"];
  //  2026-12-16 用户拍板：设置面板的配色色卡跟右键「节点外观」的迷你节点卡统一 ——
  //    上方标题条（预设标题色渐变 + 白点）/ 下方节点体（派生深色 + 名称 + 色号）/ 右下按键块（预设主色）。
  //    结构、渐变公式与 xh_node_style.js 的 .xh-nc-ch/.xh-nc-cb/.xh-nc-ck 保持一致，
  //    只是卡片更宽更高，字号放大一档。色值仍全部来自 XH_THEME.PRESETS（节点体色按公式派生）。
  const mkCell = (o) => {
    const bodyHex = _xhMixHex(o.t, "#1A1B1E", 0.72);
    //  2026-12-19 用户要求色卡缩小：6 列 2 行，主卡 78→54px 高，标题条 19→13，色条 24×7→15×4。
    const h = o.h || 54;
    const tb = o.full ? 15 : 13;
    return '<button type="button" class="xh-sp-pal-cell" data-pal="' + o.id + '" data-xh-icon-done="1" ' +
      'title="' + esc(spTr(o.name)) + '" ' +
      'style="position:relative;isolation:isolate;overflow:hidden;display:block;box-sizing:border-box;' +
      (o.full ? 'grid-column:1 / -1;' : '') + 'height:' + h + 'px;padding:0;cursor:pointer;text-align:left;' +
      'border-radius:9px;background:#101114;' +
      '--xh-pal-tint:' + o.a + ';' +
      'border:' + (o.on ? '2px solid ' + C.PRIMARY : (o.dashed ? '1px dashed rgba(255,255,255,.22)' : '1px solid rgba(255,255,255,.10)')) + ';">' +
      // 标题条
      '<span style="position:relative;z-index:2;display:block;height:' + tb + 'px;' +
      'background:linear-gradient(152deg,color-mix(in srgb,' + o.t + ' 68%,#fff) 0%,' + o.t + ' 46%,color-mix(in srgb,' + o.t + ' 74%,#000) 100%);' +
      'box-shadow:inset 0 1px 0 rgba(255,255,255,.24),inset 0 -1px 0 rgba(0,0,0,.20);">' +
      (o.icon
        ? '<i style="position:absolute;right:8px;top:50%;transform:translateY(-50%);display:inline-flex;color:rgba(255,255,255,.85);">' + _xhPaletteIco(o.ico || "pipette", 11) + '</i>'
        : '<i style="position:absolute;right:6px;top:50%;transform:translateY(-50%);width:4px;height:4px;border-radius:50%;background:rgba(255,255,255,.80);box-shadow:0 1px 2px rgba(0,0,0,.35);"></i>') +
      '</span>' +
      // 节点体
      '<span style="position:relative;z-index:2;display:block;height:' + (h - tb) + 'px;box-sizing:border-box;' +
      'padding:' + (o.full ? '3px 10px 0' : '3px 8px 0') + ';' +
      'background:linear-gradient(180deg,color-mix(in srgb,' + bodyHex + ' 86%,#fff) 0%,' + bodyHex + ' 46%,color-mix(in srgb,' + bodyHex + ' 80%,#000) 100%);' +
      'box-shadow:inset 0 1px 0 rgba(255,255,255,.12);">' +
      '<span style="display:block;font-size:' + (o.full ? 11.5 : 11) + 'px;font-weight:700;color:#fff;line-height:1.15;' +
      'text-shadow:0 1px 2px rgba(0,0,0,.5);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + esc(spTr(o.name)) + '</span>' +
      '<span style="display:block;font-size:' + (o.full ? 8 : 7.5) + 'px;color:rgba(255,255,255,.50);margin-top:1px;' +
      'font-family:ui-monospace,Consolas,monospace;letter-spacing:.2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + esc(o.hex) + '</span>' +
      '<span style="position:absolute;right:' + (o.full ? 8 : 6) + 'px;bottom:6px;width:' + (o.full ? 20 : 15) + 'px;height:' + (o.full ? 5 : 4) + 'px;border-radius:3px;' +
      'background:linear-gradient(180deg,color-mix(in srgb,' + o.a + ' 72%,#fff) 0%,' + o.a + ' 100%);' +
      'box-shadow:0 1px 2px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.45);"></span>' +
      '</span>' +
      '</button>';
  };
  let cells = "";
  order.forEach((id) => {
    const p = T.PRESETS[id];
    if (!p) return;
    cells += mkCell({
      id, name: p.name, on: id === active,
      t: p.dark.title, a: p.dark.main, hex: p.dark.title,
    });
  });
  const customOn = active === "custom";
  const customMain = (function () {
    try { const j = JSON.parse(localStorage.getItem(T.LS_CUSTOM) || "null"); return (j && j.main) || "#6F00FF"; }
    catch (e) { return "#6F00FF"; }
  })();
  // 自定义也有「标题条」：公式与 xh_theme_presets.js 的 buildScheme 一致（title = main × 0.30），
  //   ⛔ 别在这里改系数，否则色卡预览和真实应用后的标题栏对不上。
  const customTitle = _xhShadeHex(customMain, 0.30);
  cells += mkCell({
    id: "custom", name: spT("自定义", "Custom"), on: customOn, full: true, dashed: !customOn, icon: true,
    t: customTitle, a: customMain, hex: customMain, h: 52,
  });
  //  2026-12-19：取消所有配色方案（= 不套用任何 XH 配色，回 ComfyUI 官方原色）。
  //    色值真源 = XH_THEME.PRESETS.official（官方 azure-600 强调蓝 + charcoal-600 次级面），
  //    这里照旧只读 PRESETS，不写死颜色。质感 / 明暗是独立维度，取消配色不动它们。
  const officialOn = active === "official";
  const pOfficial = T.PRESETS.official || {};
  const officialMain = (pOfficial.dark && pOfficial.dark.main) || "#0b8ce9";
  const officialTitle = (pOfficial.dark && pOfficial.dark.title) || "#262729";
  cells += mkCell({
    id: "official", name: spT("取消所有配色方案", "Clear All Color Schemes"),
    on: officialOn, full: true, dashed: !officialOn, icon: true, ico: "ban",
    t: officialTitle, a: officialMain, hex: spT("官方原色", "Official Defaults"), h: 48,
  });

  return '<div style="margin-top:6px;padding:10px 12px;border-radius:9px;border:1px solid ' + C.BORDER + ';' +
    'background:color-mix(in srgb,' + C.PRIMARY + ' 6%,transparent);">' +
    '  <div style="display:flex;align-items:center;gap:6px;margin-bottom:9px;color:' + C.TEXT + ';font-weight:700;font-size:13px;">' +
    '    <span style="display:inline-flex;color:' + C.PRIMARY + ';">' + _xhPaletteIco("palette", 15) + '</span>' + spT("配色方案", "Color Scheme") +
    '    <span style="margin-left:auto;font-weight:400;font-size:11px;color:' + C.SUB + ';">' + spT("选一个，全家族一起变", "Pick one — applies to the whole family") + '</span>' +
    '  </div>' +
    '  <div style="display:grid;grid-template-columns:repeat(6,1fr);gap:7px;">' + cells + '</div>' +
    //  2026-12-20 配色范围：仅 XiaoHei 节点 / 含官方节点（纯 CSS 属性，规则在 xh_ui_kit.js）
    renderPaletteScopeRow(C, T) +
    //  2026-12-14 质感行（与色相正交）：色相管「什么色」，质感管「怎么上色」。
    //    ⛔ 不并入色卡 —— 否则会把「光泽」当成一种颜色。
    //    两格本身就是微缩样品，用当前预设色渲染，点一下整包立刻生效，无需重画节点。
    (function () {
      const curTitle = (typeof T.title === "function") ? T.title() : "#0D3527";
      const curMain = (typeof T.main === "function") ? T.main() : "#2E7D5B";
      const curLight = (typeof T.accentLight === "function") ? T.accentLight() : "#52B788";
      //  2026-12-16 质感六选一：扁平 / 柔光 / 光泽 / 玻璃 / 描边 / 霓虹。
      //    每格小样用当前预设色当场画（不是静态图），选中的 2px 主色边框。
      //    描边/霓虹底色固定深墨（与真机节点体一致）；官方节点跟随规则见范围行 tooltip。
      const holoBg = "linear-gradient(108deg, #ffd1e8 0%, #c7b8ff 17%, #8fe8ff 34%, #b8ffd9 50%, #fff2b0 66%, #ffb8d9 83%, #c7b8ff 100%)";
      const texDefs = [
        { id: "flat",    group: "base", name: "扁平", bg: curTitle, fg: "#fff", ts: "0 1px 2px rgba(0,0,0,.65)", bs: "none" },
        { id: "matte",   group: "base", name: "柔光", fg: "#fff", ts: "0 1px 2px rgba(0,0,0,.65)", bs: "none",
          bg: "radial-gradient(130% 150% at 50% -35%, rgba(255,255,255,.20) 0%, rgba(255,255,255,.05) 42%, rgba(255,255,255,0) 68%), linear-gradient(180deg," + curTitle + " 0%," + curTitle + " 100%)" },
        { id: "gloss",   group: "base", name: "光泽", bg: _xhMetalBar(curTitle, curMain, curLight), fg: "#fff", ts: "0 1px 2px rgba(0,0,0,.65)", bs: "none" },
        { id: "glass",   group: "base", name: "玻璃", fg: "#fff", ts: "0 1px 2px rgba(0,0,0,.65)", bs: "inset 0 0 0 1px rgba(255,255,255,.22)",
          bg: "linear-gradient(180deg, rgba(255,255,255,.34) 0%, rgba(255,255,255,.08) 46%, rgba(0,0,0,.14) 100%), linear-gradient(112deg, transparent 26%, rgba(255,255,255,.26) 39%, transparent 56%), " + curTitle },
        { id: "outline", group: "base", name: "描边", bg: "#0d1112", fg: curLight, ts: "none", bs: "inset 0 0 0 1px " + curMain },
        { id: "neon",    group: "base", name: "霓虹", bg: "#06090a", fg: curLight, ts: "0 0 6px " + curMain, bs: "inset 0 0 0 1px " + curMain + ", inset 0 0 8px " + curMain },
        { id: "holo",    group: "style", name: "全息镭射", fg: "#14151b", ts: "0 1px 0 rgba(255,255,255,.55)", bs: "inset 0 0 0 1px rgba(255,255,255,.35)", bg: holoBg },
        { id: "obsidian", group: "style", name: "暗黑金属", fg: "#e8edf2", ts: "0 1px 0 #000",
          bs: "inset 0 1px 0 rgba(255,255,255,.2), inset 0 0 0 1px #3a4149",
          bg: "repeating-linear-gradient(115deg, rgba(255,255,255,.06) 0 1px, transparent 1px 4px), linear-gradient(155deg, #2a3038 0%, #111418 50%, #1d2228 100%)" },
        { id: "crt",     group: "style", name: "复古终端", fg: "#7dffa8", ts: "0 0 6px rgba(90,255,150,.85)", bs: "inset 0 0 0 1px #2a7a4c",
          bg: "repeating-linear-gradient(180deg, rgba(0,0,0,.25) 0 1px, transparent 1px 3px), #03110a" },
        { id: "clay",    group: "style", name: "黏土软胶", fg: "#fff", ts: "0 1px 1px rgba(0,0,0,.25)",
          bs: "inset 2px 3px 6px rgba(255,255,255,.4), inset -3px -4px 6px rgba(20,12,80,.3)",
          bg: "linear-gradient(160deg, color-mix(in srgb, " + curMain + " 82%, #fff) 0%, color-mix(in srgb, " + curMain + " 70%, #2a2470) 100%)" },
        { id: "paper",   group: "style", name: "纸艺手账", fg: "#4a3a22", ts: "none", bs: "inset 0 0 0 1px #cbb995",
          bg: "repeating-linear-gradient(0deg, rgba(120,95,55,.06) 0 1px, transparent 1px 4px), #f6efdd" },
        { id: "pixel",   group: "style", name: "8-bit 像素", fg: "#fff", ts: "1px 1px 0 #07080c", bs: "inset 0 0 0 2px #07080c, 2px 2px 0 #07080c",
          bg: "repeating-conic-gradient(rgba(255,255,255,.22) 0 25%, transparent 0 50%) 0 0/6px 6px, linear-gradient(180deg, " + curMain + " 0 46%, #1b2030 46% 100%)" },
        { id: "comic",   group: "style", name: "漫画波普", fg: "#0b0b0b", ts: "1px 1px 0 rgba(255,255,255,.5)", bs: "inset 0 0 0 2px #0b0b0b",
          bg: "radial-gradient(rgba(11,11,11,.16) 1px, transparent 1.3px) 0 0/8px 8px, #ffd23f" },
        { id: "y2k",     group: "style", name: "Y2K 铬金属", fg: "#0d1a33", ts: "0 1px 0 #fff", bs: "inset 0 0 0 1px #23304d",
          bg: "linear-gradient(180deg, rgba(255,255,255,.82), rgba(160,200,255,.42) 45%, rgba(60,90,140,.45) 52%, rgba(180,215,255,.6)), linear-gradient(150deg, #f7fbff 0%, #9fb4d8 22%, #fff 40%, #6f86ad 60%, #e9f3ff 78%, #8aa2c8 100%)" },
        { id: "industrial", group: "style", name: "工业机能", fg: "#111", ts: "none", bs: "inset 0 0 0 1px #d6d7d9",
          bg: "repeating-linear-gradient(-45deg, #ff5a1f 0 6px, #111 6px 12px) 0 0/100% 5px no-repeat, #f2f2f0" },
        { id: "cel",     group: "acg", name: "赛璐璐", fg: "#fff", ts: "1.5px 1.5px 0 #101018", bs: "inset 0 0 0 2px #101018",
          bg: "linear-gradient(135deg, transparent 62%, rgba(255,170,200,.4) 62%, rgba(255,170,200,.4) 78%, transparent 78%), #ff7aa8" },
        { id: "mahou",   group: "acg", name: "魔法少女", fg: "#fff", ts: "0 0 6px rgba(255,255,255,.85)", bs: "inset 0 0 0 1px #fff",
          bg: "linear-gradient(155deg, rgba(255,160,215,.95), rgba(160,120,255,.95))" },
        { id: "jirai",   group: "acg", name: "地雷系", fg: "#ffd0e2", ts: "0 0 6px rgba(255,79,139,.7)", bs: "inset 0 0 0 1px #ff4f8b",
          bg: "radial-gradient(rgba(255,79,139,.18) 1px, transparent 1.3px) 0 0/8px 8px, #17121a" },
        { id: "sakura",  group: "acg", name: "和风樱花", fg: "#fff6ea", ts: "none", bs: "inset 0 0 0 1px #d9a86a",
          bg: "radial-gradient(circle at 90% 20%, rgba(244,167,185,.6) 0 4px, transparent 5px), #b73b34" },
        { id: "gal",     group: "acg", name: "Galgame 对话", fg: "#ffe0f0", ts: "0 1px 2px rgba(40,20,80,.5)", bs: "inset 0 0 0 1px rgba(255,255,255,.7)",
          bg: "linear-gradient(180deg, #2e285c, #5c3678)" },
        { id: "kawaii",  group: "acg", name: "痛系卡哇伊", fg: "#fff", ts: "0 1px 0 rgba(200,70,130,.55)", bs: "inset 0 0 0 2px #fff",
          bg: "radial-gradient(rgba(255,255,255,.4) 1.2px, transparent 1.5px) 0 0/9px 9px, #ff9ecb" },
        { id: "acrylic", group: "acg", name: "谷子亚克力", fg: "#2c2140", ts: "0 1px 0 rgba(255,255,255,.6)", bs: "inset 0 0 0 1px rgba(255,255,255,.8)",
          bg: "linear-gradient(108deg, #ffd1e8 0%, #c7b8ff 22%, #a8ecff 42%, #bfffe0 58%, #fff2b0 78%, #ffd1e8 100%)" },
        { id: "vox",     group: "acg", name: "电波歌姬", fg: "#b9fff5", ts: "0 0 6px rgba(57,243,224,.75)", bs: "inset 0 0 0 1px #39f3e0",
          bg: "radial-gradient(rgba(57,243,224,.2) 1px, transparent 1.2px) 0 0/8px 8px, #0a1820" },
        { id: "aurora",  group: "edge", name: "流体极光", fg: "#f0f6ff", ts: "0 0 6px rgba(140,180,255,.6)", bs: "inset 0 0 0 1px rgba(160,200,255,.35)",
          bg: "radial-gradient(40% 60% at 15% 25%, rgba(64,255,170,.8), transparent 70%), radial-gradient(45% 60% at 82% 18%, rgba(120,90,255,.85), transparent 70%), radial-gradient(45% 55% at 68% 88%, rgba(255,90,180,.6), transparent 70%), #0c1020" },
        { id: "gborder", group: "edge", name: "渐变描边", fg: "#fff", ts: "none", bs: "inset 0 0 0 2px #7c5cff",
          bg: "linear-gradient(#101116, #101116) padding-box, linear-gradient(135deg, #7c5cff, #22d3ee 45%, #ff3d81) border-box" },
        { id: "hud",     group: "edge", name: "机甲 HUD", fg: "#d8fbff", ts: "0 0 6px rgba(0,229,255,.6)", bs: "inset 0 0 0 1px #00e5ff",
          bg: "linear-gradient(90deg, rgba(0,229,255,.22), transparent 65%), #0c161c" },
        { id: "blueprint", group: "edge", name: "蓝图线框", fg: "#d5f2ff", ts: "none", bs: "inset 0 0 0 1px dashed rgba(150,220,255,.75)",
          bg: "linear-gradient(rgba(120,200,255,.12) 1px, transparent 1px) 0 0/8px 8px, linear-gradient(90deg, rgba(120,200,255,.12) 1px, transparent 1px) 0 0/8px 8px, rgba(10,40,60,.8)" },
        { id: "duo",     group: "edge",  name: "双色描边", fg: curLight, ts: "none", bs: "inset 0 0 0 1.5px " + curMain,
          bg: "#0d1014" },
        { id: "halo",    group: "edge",  name: "呼吸光环", fg: curLight, ts: "0 0 6px " + curMain, bs: "inset 0 0 0 1px " + curMain,
          bg: "#0a0f14" },
        { id: "scan",    group: "style", name: "脉冲扫描线", fg: curLight, ts: "none", bs: "inset 0 0 0 1px " + curMain,
          bg: "repeating-linear-gradient(115deg, transparent 0 6px, rgba(255,255,255,.10) 6px 7px), #0a0e11" },
        { id: "brushed", group: "style", name: "金属拉丝", fg: "#f2f5f8", ts: "0 1px 0 rgba(0,0,0,.6)", bs: "inset 0 1px 0 rgba(255,255,255,.35)",
          bg: "linear-gradient(180deg, #3a4047, #23272c)" },
        { id: "flow",    group: "style", name: "液态流光", fg: curLight, ts: "0 0 6px " + curMain, bs: "inset 0 0 0 1.5px " + curMain,
          bg: "linear-gradient(110deg, transparent 20%, " + curMain + " 50%, transparent 80%), #070b10" },
        { id: "grid",    group: "edge",  name: "数据网格", fg: curLight, ts: "none", bs: "inset 0 0 0 1px " + curMain,
          bg: "linear-gradient(rgba(255,255,255,.12) 1px, transparent 1px) 0 0/8px 8px, #070d14" },
        { id: "vapor", group: "style", name: "蒸汽波", fg: "#fff", ts: "0 0 5px rgba(255,113,206,.8)", bs: "inset 0 0 0 1px #01cdfe",
          bg: "linear-gradient(90deg, #ff71ce, #b967ff 55%, #01cdfe)" },
        { id: "aero", group: "style", name: "千禧水滴", fg: "#05324c", ts: "0 1px 0 rgba(255,255,255,.8)", bs: "inset 0 0 0 1px rgba(255,255,255,.9)",
          bg: "linear-gradient(180deg, #ffffff 0%, #bfe9fb 42%, #39b1e3 52%, #7fd6f4 100%)" },
        { id: "win95", group: "style", name: "Win95 复古视窗", fg: "#fff", ts: "none", bs: "inset -1px -1px 0 #808080, inset 1px 1px 0 #fff",
          bg: "linear-gradient(90deg, #000080, #1084d0)" },
        { id: "dream", group: "style", name: "中式梦核", fg: "#fbf7ea", ts: "1px 1px 0 #22353a", bs: "inset 0 0 0 1px #8fa3a3",
          bg: "linear-gradient(180deg, #52747d, #3c5a62)" },
        { id: "ink", group: "style", name: "水墨宣纸", fg: "#1b1a17", ts: "none", bs: "inset 0 0 0 1px #b9ad93",
          bg: "linear-gradient(180deg, #f8f3e5, #efe7d3)" },
        { id: "acid", group: "style", name: "酸性设计", fg: "#0a0a0a", ts: "none", bs: "inset 0 0 0 1px #c8ff00",
          bg: "linear-gradient(90deg, #c8ff00, #00ffd0)" },
        { id: "steam", group: "style", name: "蒸汽朋克", fg: "#f5e3b8", ts: "0 1px 0 #000", bs: "inset 0 0 0 1px #c69a4f",
          bg: "linear-gradient(180deg, #c69a4f, #5c4220 58%, #2e1f10)" },
        { id: "goth", group: "style", name: "暗黑学院", fg: "#d9c08a", ts: "0 1px 0 #000", bs: "inset 0 0 0 1px #8a7645",
          bg: "linear-gradient(180deg, #2a1d24, #141a17)" },
        { id: "mem", group: "style", name: "孟菲斯", fg: "#111", ts: "none", bs: "inset 0 0 0 2px #111",
          bg: "#ffd23f" },
        { id: "riso", group: "style", name: "孔版印刷", fg: "#fffdf5", ts: "2px 2px 0 #2d5bff", bs: "2px 2px 0 #2d5bff",
          bg: "#ff4f8b" },
        { id: "manga", group: "acg", name: "黑白漫画网点", fg: "#fff", ts: "none", bs: "inset 0 0 0 2px #111",
          bg: "#111" },
        { id: "rpg", group: "style", name: "奇幻 RPG 羊皮卷", fg: "#e0c078", ts: "0 1px 0 #000", bs: "inset 0 0 0 1px #7a5c2e",
          bg: "linear-gradient(180deg, #5e401e, #3a2510)" },
        { id: "jelly", group: "style", name: "充气果冻", fg: "#fff", ts: "0 1px 1px rgba(90,40,150,.5)", bs: "inset 4px 5px 8px rgba(255,255,255,.7), inset -4px -6px 8px rgba(80,30,140,.3)",
          bg: "linear-gradient(160deg, #ff96cd, #9a8cff 55%, #6cc4ff)" },
        { id: "porc", group: "style", name: "青花瓷", fg: "#17458f", ts: "0 1px 0 #fff", bs: "inset 0 0 0 1.5px #2b5fb0",
          bg: "linear-gradient(180deg, #f9fcff, #d5e5f7)" },
        { id: "glitch", group: "style", name: "故障", fg: "#fff", ts: "2px 0 #ff005a, -2px 0 #00fff0", bs: "inset 0 0 0 1px #00fff0",
          bg: "#101014" },
        { id: "ghibli", group: "acg", name: "吉卜力水彩", fg: "#fffdf2", ts: "0 1px 1px rgba(60,90,50,.5)", bs: "inset 0 0 0 1px #7ea262",
          bg: "linear-gradient(90deg, #7ea262, #a9c88a)" },
        { id: "sponge",  group: "ip", name: "海绵宝宝", fg: "#24334a", ts: "none", bs: "inset 0 0 0 2px #1b1b1b",
          bg: "radial-gradient(circle at 20% 35%, #e0b62e 0 3px, transparent 4px), #ffe14d" },
        { id: "iron",    group: "ip", name: "钢铁侠", fg: "#ffe9c4", ts: "0 0 6px rgba(255,190,90,.6)", bs: "inset 0 0 0 1px #e8b045",
          bg: "linear-gradient(180deg, #c8202a 0%, #6d0b12 56%, #16151a 56%, #0d0e13 100%)" },
        { id: "xian",    group: "ip", name: "凡人修仙传", fg: "#f4e3b0", ts: "0 1px 2px rgba(0,0,0,.6)", bs: "inset 0 0 0 1px rgba(122,214,190,.6)",
          bg: "linear-gradient(90deg, #1f5f58 0%, #102a30 60%, #0a1c22 100%)" },
        { id: "wukong",  group: "ip", name: "大闹天宫", fg: "#ffe9b0", ts: "1px 1px 0 #6e1a12", bs: "inset 0 0 0 1px #d9a441",
          bg: "linear-gradient(180deg, #d0402f 0 46%, #f3e2bd 46% 100%)" },
        { id: "pirate",  group: "ip", name: "海贼王", fg: "#ffe9b5", ts: "1px 1px 0 #5e130d", bs: "inset 0 0 0 1px #d9a441",
          bg: "linear-gradient(180deg, #c8372b 0 46%, #0e2740 46% 100%)" },
        { id: "naruto",  group: "ip", name: "火影忍者", fg: "#231405", ts: "none", bs: "inset 0 0 0 1px #ff9a2e",
          bg: "linear-gradient(180deg, #ff9d33 0 46%, #17233a 46% 100%)" },
        { id: "dbz",     group: "ip", name: "龙珠", fg: "#ffe14d", ts: "1px 1px 0 #102f63", bs: "inset 0 0 0 1px #16233f",
          bg: "linear-gradient(180deg, #2f72c9 0 46%, #ff9a2b 46% 100%)" },
        { id: "poke",    group: "ip", name: "宝可梦", fg: "#fff", ts: "1px 1px 0 #8e1a13", bs: "inset 0 0 0 1px #1f2a3a",
          bg: "linear-gradient(180deg, #ef4136 0 46%, #f6f8fc 46% 100%)" },
        { id: "kny",     group: "ip", name: "鬼灭之刃", fg: "#eafff8", ts: "0 0 6px rgba(120,230,210,.55)", bs: "inset 0 0 0 1px #2b8f7c",
          bg: "repeating-conic-gradient(#111c1c 0 25%, #192b29 0 50%) 0 0/10px 10px, #121c1c" },
        { id: "tj",      group: "ip", name: "猫和老鼠", fg: "#fff3d6", ts: "1px 1px 0 #6b1f12", bs: "inset 0 0 0 1px #3b2318",
          bg: "linear-gradient(180deg, #cf4d33 0 46%, #f5e5ba 46% 100%)" },
        { id: "douluo", group: "ip", name: "斗罗大陆", fg: "#fff2c4", ts: "none", bs: "inset 0 0 0 1.5px #e0b84a",
          bg: "linear-gradient(90deg, #142c63, #2c5cc9 50%, #142c63)" },
        { id: "mdzs", group: "ip", name: "魔道祖师", fg: "#f5e6d8", ts: "none", bs: "inset 0 0 0 1.5px #8f1f2b",
          bg: "linear-gradient(90deg, #1a070c, #5c0f1a 52%, #1a070c)" },
        { id: "tgcf", group: "ip", name: "天官赐福", fg: "#ffe9b8", ts: "none", bs: "inset 0 0 0 1.5px #d9b25f",
          bg: "linear-gradient(90deg, #7c1420, #b32030 55%, #7c1420)" },
        { id: "foghill", group: "ip", name: "雾山五行", fg: "#fff3d6", ts: "none", bs: "inset 0 0 0 1.5px #1c1a17",
          bg: "linear-gradient(90deg, #b3241a, #e0621f 55%, #1a1614)" },
        { id: "linkclick", group: "ip", name: "时光代理人", fg: "#ffffff", ts: "none", bs: "inset 0 0 0 1.5px #f08a2c",
          bg: "linear-gradient(90deg, #f08a2c 0 46%, #1c66d6 46% 100%)" },
        { id: "hfl", group: "ip", name: "狐妖小红娘", fg: "#fff7e6", ts: "none", bs: "inset 0 0 0 1.5px #d8a24a",
          bg: "linear-gradient(90deg, #c8203c, #e64a63 50%, #c8203c)" },
        { id: "yrz", group: "ip", name: "一人之下", fg: "#c8fff6", ts: "none", bs: "inset 0 0 0 1.5px #3bc6c0",
          bg: "linear-gradient(90deg, #0a2f3a, #125a63 55%, #0a2f3a)" },
        { id: "lxh", group: "ip", name: "罗小黑战记", fg: "#eafff1", ts: "none", bs: "inset 0 0 0 1.5px #4fe08a",
          bg: "linear-gradient(90deg, #123322, #1b5236 50%, #123322)" },
        { id: "linglong", group: "ip", name: "灵笼", fg: "#e8f3ff", ts: "none", bs: "inset 0 0 0 1.5px #8c8a7a",
          bg: "linear-gradient(90deg, #e0b53a 0 10px, #1b2a3d 10px 100%)" },
        { id: "baishe", group: "ip", name: "白蛇缘起", fg: "#f0fffb", ts: "none", bs: "inset 0 0 0 1.5px #7fbfb5",
          bg: "linear-gradient(90deg, #124a4a, #1e6e66 55%, #124a4a)" },
        { id: "dayu", group: "ip", name: "大鱼海棠", fg: "#fff0e0", ts: "none", bs: "inset 0 0 0 1.5px #e2603c",
          bg: "linear-gradient(90deg, #b8331f, #e2603c 55%, #5a1620)" },
        { id: "wlj", group: "ip", name: "刺客伍六七", fg: "#ffe66b", ts: "none", bs: "inset 0 0 0 1.5px #101014",
          bg: "linear-gradient(90deg, #2a1030, #7a1a5c 55%, #2a1030)" },
        { id: "bld", group: "ip", name: "画江湖之不良人", fg: "#f2d48a", ts: "none", bs: "inset 0 0 0 1.5px #b8893a",
          bg: "linear-gradient(90deg, #2a0d0b, #6b1a14 55%, #2a0d0b)" },
        { id: "biaoren", group: "ip", name: "镖人", fg: "#f2dfc4", ts: "none", bs: "inset 0 0 0 1.5px #1a1310",
          bg: "linear-gradient(90deg, #1a0f0b, #7a1e14 55%, #1a0f0b)" },
        { id: "qsm", group: "ip", name: "秦时明月", fg: "#f0e6c8", ts: "none", bs: "inset 0 0 0 1.5px #b8893a",
          bg: "linear-gradient(90deg, #0b1526, #1c3350 55%, #0b1526)" },
        { id: "aotu", group: "ip", name: "凹凸世界", fg: "#14131a", ts: "none", bs: "inset 0 0 0 1.5px #14131a",
          bg: "linear-gradient(90deg, #ffd23a, #ffb01f)" },
      ];
      const texGroups = [
        { key: "base",  label: "基础" },
        { key: "style", label: "风格" },
        { key: "acg",   label: "二次元" },
        { key: "edge",  label: "边框" },
        { key: "ip",    label: "动画" },
      ];
      //  2026-12-16 质感色相行为分档（方案一/二）：
      //    真源在 xh_theme_presets.js 的 TEX_COLOR_MODE / TINTABLE；
      //    胶囊带状态点（实心=跟随配色 / 半实心=半跟随 / 空心=固定签名色），
      //    可染款带「可染」尾标，下方有染色开关与当前款说明（名单真源 TINTABLE）。
      const texModeMap = (T && T.TEX_COLOR_MODE) || {};
      const tintables = (T && T.TINTABLE) || [];
      const tintOn = (T && typeof T.tint === "function") ? T.tint() : false;
      const curTintable = tintables.indexOf(curTex) >= 0;
      const modeDot = (mode) => {
        if (mode === "follow") return 'background:' + curMain + ';';
        if (mode === "half") return 'background:linear-gradient(90deg,' + curMain + ' 50%,rgba(128,128,128,.5) 50%);';
        return 'background:transparent;box-shadow:inset 0 0 0 1.5px currentColor;opacity:.65;';
      };
      const mkTexCell = (d) => {
        const on = curTex === d.id;
        const mode = texModeMap[d.id] || "follow";
        const canTint = tintables.indexOf(d.id) >= 0;
        const modeTip = mode === "follow" ? spT("跟随配色方案", "follows the color scheme")
          : mode === "half" ? spT("半跟随：节点体跟配色，标题/按钮固定签名色", "half-follow: body follows the palette; header/buttons keep signature colors")
          : spT("固定签名色：不随配色方案变化", "fixed signature palette: does not follow the color scheme");
        const tip = spTr(d.name) + " · " + modeTip + (canTint ? spT("；可染色（开染色后跟随配色）", "; tintable (follows palette when Tint is on)") : "");
        return '<button type="button" class="xh-sp-gloss-cell" data-tex="' + d.id + '" data-tex-mode="' + mode + '" data-xh-icon-done="1"' +
          ' title="' + tip + '"' +
          ' style="flex:0 0 auto;height:27px;padding:0 10px;border-radius:6px;cursor:pointer;overflow:hidden;' +
          'font-size:11px;font-family:inherit;white-space:nowrap;display:inline-flex;align-items:center;gap:4px;' +
          'color:' + d.fg + ';text-shadow:' + d.ts + ';' +
          'border:2px solid ' + (on ? C.PRIMARY : C.BORDER) + ';' +
          'box-shadow:' + d.bs + ';' +
          'background:' + d.bg + ';">' +
          '<span aria-hidden="true" style="display:inline-block;width:6px;height:6px;border-radius:50%;flex:0 0 auto;' + modeDot(mode) + '"></span>' +
          spTr(d.name) +
          (canTint ? '<span style="font-size:9px;line-height:1;opacity:.82;margin-left:1px;">' + spTr("可染") + '</span>' : '') +
          '</button>';
      };
      const scopeRow = curTex !== "flat" ? (function () {
        //  2026-12-16 质感范围（原光泽范围）：所有非扁平质感共用。
        //    官方节点：柔光/玻璃照常跟随；描边仅深色主题；霓虹自动降为描边（不外发光）。
        const curScope = (typeof T.glossScope === "function") ? T.glossScope() : "xh";
        const scopeTipAll = (curTex === "outline" || curTex === "neon")
          ? spT("官方节点：深色主题下跟随（霓虹自动降为描边，不外发光），浅色主题不跟随",
                "Official nodes: follows in dark theme (Neon falls back to Outline, no outer glow); not applied in light theme")
          : spT("官方节点也应用当前质感", "Also apply the current texture to official nodes");
        const mkScope = (val, label, isOn, tip) =>
          '<button type="button" class="xh-sp-scope-cell" data-scope="' + val + '" data-xh-icon-done="1"' +
          ' title="' + tip + '"' +
          ' style="flex:0 1 auto;height:24px;padding:0 10px;border-radius:6px;cursor:pointer;' +
          'font-size:11px;font-family:inherit;white-space:nowrap;' +
          'color:' + (isOn ? C.TEXT : C.SUB) + ';' +
          'border:1.5px solid ' + (isOn ? C.PRIMARY : C.BORDER) + ';' +
          'background:' + (isOn ? 'color-mix(in srgb,' + C.PRIMARY + ' 18%,transparent)' : 'transparent') + ';">' +
          label + '</button>';
        return '  <div style="display:flex;align-items:center;gap:8px;margin-top:8px;">' +
          '    <span style="font-size:12px;color:' + C.TEXT + ';flex:0 0 auto;">' + spT("质感范围", "Texture Scope") + '</span>' +
          mkScope("xh", spT("仅 XiaoHei 节点", "XiaoHei nodes only"), curScope !== "all", spT("只作用于 XiaoHei 节点，官方节点保持原样", "Applies to XiaoHei nodes only; official nodes stay unchanged")) +
          mkScope("all", spT("含官方节点", "Include official nodes"), curScope === "all", scopeTipAll) +
          '  </div>';
      })() : "";
      //  2026-12-19 全部节点颜色（仅质感范围=含官方节点时出现）：
      //    默认「尊重节点自身颜色」= 官方节点保留 node.color；「统一为一色」= 旧的一色皮肤。
      //    固定签名色质感（不消费 --xh-tex-acc）下按钮置灰并说明。
      const curScopeForUnify = (typeof T.glossScope === "function") ? T.glossScope() : "xh";
      const unifyOn = (typeof T.texUnify === "function") ? T.texUnify() : false;
      const followsAccent = (T && T.TEX_COLOR_MODE && T.TEX_COLOR_MODE[curTex] !== "fixed") || (curTintable && tintOn);
      const unifyRow = (curTex !== "flat" && curScopeForUnify === "all") ? (function () {
        const dis = !followsAccent;
        const mkUnify = (val, label, isOn, tip) =>
          '<button type="button" class="xh-sp-unify-cell" data-unify="' + val + '" data-xh-icon-done="1"' + (dis ? ' disabled' : '') +
          ' title="' + tip + '"' +
          ' style="flex:0 1 auto;height:24px;padding:0 10px;border-radius:6px;cursor:' + (dis ? 'not-allowed' : 'pointer') + ';' +
          'font-size:11px;font-family:inherit;white-space:nowrap;opacity:' + (dis ? '.45' : '1') + ';' +
          'color:' + (isOn && !dis ? C.TEXT : C.SUB) + ';' +
          'border:1.5px solid ' + (isOn && !dis ? C.PRIMARY : C.BORDER) + ';' +
          'background:' + (isOn && !dis ? 'color-mix(in srgb,' + C.PRIMARY + ' 18%,transparent)' : 'transparent') + ';">' +
          label + '</button>';
        const ownTip = spT("官方节点保留自带的标题栏颜色；没设色的跟随主题主色", "Official nodes keep their own title-bar colors; uncolored ones follow the theme's main color");
        const uniTip = spT("官方节点也统一用主题主色（节点按键色仍优先）", "Official nodes also use the theme's main color (per-node button accent still wins)");
        const disTip = spT("当前质感是固定签名色，不读取节点自身颜色", "This texture uses fixed signature colors and ignores node colors");
        return '  <div style="display:flex;align-items:center;gap:8px;margin-top:6px;flex-wrap:wrap;">' +
          '    <span style="font-size:12px;color:' + C.TEXT + ';flex:0 0 auto;">' + spT("全部节点颜色", "All-Node Color") + '</span>' +
          mkUnify("own", spT("尊重节点自身颜色", "Respect Node Colors"), !unifyOn, dis ? disTip : ownTip) +
          mkUnify("on", spT("统一为一色", "Unify to One Color"), unifyOn, dis ? disTip : uniTip) +
          '    <span style="font-size:10.5px;line-height:15px;color:' + C.SUB + ';flex:1 1 120px;min-width:0;">' +
            (dis ? disTip : (unifyOn
              ? spT("所有节点共用同一主色，节点按键色仍优先", "All nodes share one main color; per-node button accent still wins")
              : spT("设过标题色的节点用自己的颜色，其余跟随主题", "Nodes with their own title color keep it; others follow the theme"))) +
          '</span>' +
          '  </div>';
      })() : "";
      //  2026-12-16 染色开关行（只对可染款生效，名单真源 TINTABLE；不可染时按钮置灰并说明）。
      const mkTint = (val, label, isOn) =>
        '<button type="button" class="xh-sp-tint-cell" data-tint="' + val + '" data-xh-icon-done="1"' +
        (curTintable ? '' : ' disabled') +
        ' title="' + (curTintable
          ? spT("染色：只换强调色系，保留深底骨架与纹理", "Tint: swaps accent colors only; keeps the dark base and texture")
          : spT("当前质感不是可染款（尾标「可染」的质感才可染色）", "Not a tintable texture (only textures tagged Tint can follow the palette)")) + '"' +
        ' style="flex:0 1 auto;height:24px;padding:0 10px;border-radius:6px;cursor:' + (curTintable ? 'pointer' : 'not-allowed') + ';' +
        'font-size:11px;font-family:inherit;white-space:nowrap;opacity:' + (curTintable ? '1' : '.45') + ';' +
        'color:' + (isOn ? C.TEXT : C.SUB) + ';' +
        'border:1.5px solid ' + (isOn ? C.PRIMARY : C.BORDER) + ';' +
        'background:' + (isOn ? 'color-mix(in srgb,' + C.PRIMARY + ' 18%,transparent)' : 'transparent') + ';">' +
        label + '</button>';
      const tintRow = '  <div style="display:flex;align-items:center;gap:8px;margin-top:6px;flex-wrap:wrap;">' +
        '    <span style="font-size:12px;color:' + C.TEXT + ';flex:0 0 auto;">' + spT("质感染色", "Texture Tint") + '</span>' +
        mkTint("off", spT("签名色", "Signature"), !tintOn) +
        mkTint("on", spT("跟随配色", "Follows Palette"), tintOn) +
        '    <span style="font-size:10.5px;color:' + C.SUB + ';">' +
          (curTintable
            ? spT("仅换强调色，保留底色与纹理", "Accents only — base and texture stay")
            : spT("仅尾标「可染」的质感可染", "Only textures tagged Tint can tint")) +
        '</span>' +
        '  </div>';
      //  当前款色相行为说明行。
      const curMode = texModeMap[curTex] || "follow";
      const modeNote = curMode === "follow"
        ? spT("跟随配色方案：上方点哪个配色，节点立刻跟着变", "Follows the color scheme: switching the palette above recolors the nodes instantly")
        : curMode === "half"
        ? spT("半跟随：节点体跟配色方案，标题栏与按钮保留固定签名色", "Half-follow: node body follows the palette; header and buttons keep their signature colors")
        : (curTintable && tintOn)
        ? spT("固定签名色 + 已开染色：强调色跟随配色方案，深底骨架与纹理不变", "Fixed signature palette with Tint ON: accents follow the palette; dark base and texture stay")
        : curTintable
        ? spT("固定签名色，不随配色方案变化；它是可染款，开上方「质感染色」可让强调色跟随配色", "Fixed signature palette — does not follow the scheme. Tintable: turn on Texture Tint above to make its accents follow the palette")
        : spT("固定签名色（风格靠这套颜色撑着），不随配色方案变化", "Fixed signature palette (the look depends on these colors); does not follow the scheme");
      const statusRow = '  <div style="display:flex;align-items:flex-start;gap:8px;margin-top:6px;">' +
        '    <span style="font-size:12px;color:' + C.TEXT + ';flex:0 0 auto;">' + spT("当前款", "This Texture") + '</span>' +
        '    <span style="font-size:10.5px;line-height:16px;color:' + C.SUB + ';flex:1 1 0;min-width:0;">' + modeNote + '</span>' +
        '  </div>';
      const legendDot = (mode) =>
        '<span aria-hidden="true" style="display:inline-block;width:6px;height:6px;border-radius:50%;margin-right:3px;color:' + C.TEXT + ';' + modeDot(mode) + '"></span>';
      const legendRow = '  <div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-top:6px;font-size:10.5px;color:' + C.SUB + ';">' +
        '<span>' + legendDot("follow") + spT("跟随配色", "Follows Palette") + '</span>' +
        '<span>' + legendDot("half") + spT("半跟随", "Half-follow") + '</span>' +
        '<span>' + legendDot("fixed") + spT("固定签名色", "Fixed Signature") + '</span>' +
        '<span style="opacity:.85;">' + spT("尾标「可染」的质感可开启染色跟随配色", "Textures tagged Tint can follow the palette when Tint is on") + '</span>' +
        '</div>';
      const groupRows = texGroups.map((g) => {
        const cells = texDefs.filter((d) => d.group === g.key).map(mkTexCell).join("");
        if (!cells) return "";
        return '<div style="display:flex;align-items:flex-start;gap:6px;margin-top:' + (g.key === "base" ? "0" : "5px") + ';">' +
          '<span style="font-size:10px;line-height:27px;color:' + C.SUB + ';flex:0 0 32px;width:32px;">' + spTr(g.label) + '</span>' +
          '<div style="display:flex;flex-wrap:wrap;gap:4px;flex:1 1 0;min-width:0;">' + cells + '</div>' +
          '</div>';
      }).join("");
      return '  <div style="display:flex;align-items:flex-start;gap:8px;margin-top:9px;">' +
        '    <span style="font-size:12px;line-height:27px;color:' + C.TEXT + ';flex:0 0 auto;">' + spT("质感", "Texture") + '</span>' +
        '    <div style="flex:1 1 0;min-width:0;">' + groupRows + '</div>' +
        '  </div>' + scopeRow + unifyRow + tintRow + statusRow + legendRow;
    })() +
    '  <div id="xh-sp-custom-row" style="' + (customOn ? '' : 'display:none;') + 'margin-top:10px;padding-top:9px;border-top:1px solid ' + C.BORDER + ';display:' + (customOn ? 'flex' : 'none') + ';align-items:center;gap:10px;flex-wrap:wrap;">' +
    '    <span style="font-size:12px;color:' + C.TEXT + ';">' + spT("主色", "Main Color") + '</span>' +
    '    <input type="color" id="xh-sp-custom-color" value="' + esc(customMain) + '" style="width:38px;height:28px;padding:0;border:1px solid ' + C.BORDER + ';border-radius:5px;background:transparent;cursor:pointer;">' +
    '    <span style="font-size:11px;color:' + C.SUB + ';">' + spT("标题栏 / 按钮 / 高亮 / 字色自动配好，实时预览", "Title bar / buttons / highlights / text colors auto-derived — live preview") + '</span>' +
    '    <button type="button" id="xh-sp-custom-apply" style="height:28px;padding:0 12px;border-radius:6px;border:1px solid ' + C.PRIMARY + ';background:' + C.PRIMARY + ';color:' + (window.XH_THEME ? window.XH_THEME.pickOn(mainColorSafe(C.PRIMARY)) : '#1c1c1c') + ';cursor:pointer;font-size:12px;">' + spT("应用", "Apply") + '</button>' +
    '  </div>' +
    '</div>';
}
function mainColorSafe(hex) { return /^#[0-9a-f]{6}$/i.test(String(hex)) ? hex : "#E8A33C"; }

//  2026-12-14 标题栏质感：色卡上那条 10px 标题条 + 质感行的小样，都用同一套公式渲染，
//    保证「色卡里看到的」= 「节点标题栏实际长的」。参数顺序 (title, main, light)。
//    ⛔ 这是预览专用的本地公式，真机渲染在 xh_ui_kit.js 的 XH_TITLE_CSS 里（黑白叠层），
//      两边观感对齐即可 —— 底色色相来自同一对 title/main，明暗结构一致。
function _xhMetalBar(title, main, light) {
  return 'linear-gradient(180deg,rgba(255,255,255,.34) 0%,rgba(255,255,255,.06) 34%,rgba(0,0,0,.20) 100%),' +
    'linear-gradient(96deg,' + title + ' 0%,' + light + ' 22%,' + main + ' 48%,' + title + ' 100%)';
}
// 往白混 k（0~1），给自定义色板凑一个「light」色，别去改 presets 的公式。
function _xhLiftHex(hex, k) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ""));
  if (!m) return "#8b8f96";
  const n = parseInt(m[1], 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
    .map((v) => Math.max(0, Math.min(255, Math.round(v + (255 - v) * k))));
  return "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
}
// 与 xh_theme_presets.js 的 darken() 同一公式（逐通道 × f），只给自定义色卡算标题条色。
//  ⛔ 别换成 color-mix：系数一偏，色卡预览就和应用后的真实标题栏对不上。
function _xhShadeHex(hex, f) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ""));
  if (!m) return "#171718";
  const n = parseInt(m[1], 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(v * f))));
  return "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
}
// 两色混合：k = b 的权重（0~1）。给节点体色用（标题色向中性深色靠 72%）。
function _xhMixHex(a, b, k) {
  const ma = /^#?([0-9a-f]{6})$/i.exec(String(a || ""));
  const mb = /^#?([0-9a-f]{6})$/i.exec(String(b || ""));
  if (!ma || !mb) return a || b || "#1A1B1E";
  const na = parseInt(ma[1], 16), nb = parseInt(mb[1], 16);
  const ch = (x, sh) => (x >> sh) & 255;
  const mix = (sh) => Math.round(ch(na, sh) * (1 - k) + ch(nb, sh) * k);
  return "#" + [16, 8, 0].map((sh) => mix(sh).toString(16).padStart(2, "0")).join("");
}

function bindPaletteBlock() {
  const body = document.querySelector("#xh-sp-body");
  if (!body) return;
  const T = (typeof window !== "undefined") ? window.XH_THEME : null;
  if (!T) return;
  body.querySelectorAll(".xh-sp-pal-cell").forEach((btn) => {
    btn.onclick = () => {
      const id = btn.getAttribute("data-pal");
      if (id === "custom") {
        // 展开自定义行；若还没选过自定义色，先用当前主色打底
        const row = body.querySelector("#xh-sp-custom-row");
        if (row) row.style.display = "flex";
        return;
      }
      T.setPreset(id);
      renderBody();
    };
  });
  //  2026-12-20 配色范围格：切纯 CSS 作用域，重渲染只为刷选中框与说明。
  body.querySelectorAll(".xh-sp-pal-scope-cell").forEach((btn) => {
    btn.onclick = () => {
      const sc = btn.getAttribute("data-pal-scope") === "all" ? "all" : "xh";
      if (typeof T.setPaletteScope === "function") { T.setPaletteScope(sc); renderBody(); }
    };
  });
  const applyBtn = body.querySelector("#xh-sp-custom-apply");
  if (applyBtn) {
    applyBtn.onclick = () => {
      const input = body.querySelector("#xh-sp-custom-color");
      if (input && T.setCustom(input.value)) renderBody();
    };
  }
  //  2026-12-16 质感格六选一：写 XH.Theme.texture，重渲染面板只为把选中框与范围行刷对。
  body.querySelectorAll(".xh-sp-gloss-cell").forEach((btn) => {
    btn.onclick = () => {
      const tex = btn.getAttribute("data-tex") || "flat";
      if (typeof T.setTexture === "function") { T.setTexture(tex); renderBody(); }
      else if (typeof T.setGloss === "function") { T.setGloss(tex === "gloss"); renderBody(); }
    };
  });
  //  2026-12-16 光泽范围格：切纯 CSS 作用域，重渲染只为刷选中框与展开/收起这一行。
  body.querySelectorAll(".xh-sp-scope-cell").forEach((btn) => {
    btn.onclick = () => {
      const sc = btn.getAttribute("data-scope") === "all" ? "all" : "xh";
      if (typeof T.setGlossScope === "function") { T.setGlossScope(sc); renderBody(); }
    };
  });
  //  2026-12-16 质感染色开关：可染款把签名强调色切到当前配色（不可染时按钮 disabled 不响应）。
  body.querySelectorAll(".xh-sp-tint-cell").forEach((btn) => {
    btn.onclick = () => {
      if (btn.disabled) return;
      const on = btn.getAttribute("data-tint") === "on";
      if (typeof T.setTint === "function") { T.setTint(on); renderBody(); }
    };
  });
  //  2026-12-19 全部节点颜色：尊重节点自身色 / 统一为一色。
  body.querySelectorAll(".xh-sp-unify-cell").forEach((btn) => {
    btn.onclick = () => {
      if (btn.disabled) return;
      const on = btn.getAttribute("data-unify") === "on";
      if (typeof T.setTexUnify === "function") { T.setTexUnify(on); renderBody(); }
    };
  });
}

function renderBody() {
  const body = document.querySelector("#xh-sp-body");
  if (!body) return;
  const C = colors();
  const defs = (typeof window !== "undefined" && window.XH_SETTING_DEFS) || [];
  if (!defs.length) {
    body.innerHTML = '<div style="padding:24px;color:#8a8a8a;">' +
      spT("未找到XiaoHei 设置项定义（xh_animated_links.js 未加载？）", "XiaoHei setting definitions not found (is xh_animated_links.js loaded?)") + '</div>';
    return;
  }
  // 按 group 聚合
  const groups = {};
  defs.forEach((d) => {
    const g = d.group || "其他";
    if (!groups[g]) groups[g] = [];
    groups[g].push(d);
  });

  //  2026-10-28 用户要求：「我希望把这设置放在整个这个XiaoHei 设置顶部，这三个设置开不开放放在顶部」。
  //   ⇒ 「顶栏按钮」组（开不开放三个顶栏入口）**排第一**，一打开面板第一眼就看到。
  //   实现 = 重排 Object.keys 的顺序（JS 对象按插入序遍历），不改任何定义来源。
  const TOP_FIRST = "顶栏按钮";
  let groupKeys = Object.keys(groups);
  if (groupKeys.includes(TOP_FIRST)) {
    groupKeys = [TOP_FIRST].concat(groupKeys.filter((k) => k !== TOP_FIRST));
  }

  // 分组标题前缀图标（走自家图标库；color:current 继承标题色，主题切换自动跟着变）
  const XH_GROUP_ICONS = {
    "顶栏按钮": "sliders-horizontal",
    "图案与文字": "type",
    "连线": "workflow",
    "显存监控": "活动",
  };
  const xhGroupIco = (grp) => {
    const name = XH_GROUP_ICONS[grp] || "settings";
    try {
      return (typeof window !== "undefined" && typeof window.XH_iconHTML === "function")
        ? window.XH_iconHTML(name, { size: 14, color: "current" }) : "";
    } catch (e) { return ""; }
  };

  //  配色方案选择器：6 预设 + 自定义，与明暗正交（默认松绿）。
  let html = renderPaletteBlock(C);
  groupKeys.forEach((g) => {
    // 分组标题条：深紫主题下用极淡的紫底 + 主色左边框；浅色主题下用淡紫底。
    //  别写死半透明黄 —— 浅色主题下会变成一块脏兮兮的淡黄饼。
    html += '<div style="margin-top:14px;padding:6px 10px;border-radius:6px;background:var(--xh-title-bg,rgba(255,255,255,.05));' +
      'border-left:2px solid ' + C.PRIMARY + ';' +
      'color:' + C.TEXT + ';font-weight:700;font-size:13px;letter-spacing:.3px;">' +
      '<span style="display:inline-flex;align-items:center;margin-right:6px;opacity:.92;">' + xhGroupIco(g) + '</span>' +
      esc(spTr(g)) + "</div>";
    groups[g].forEach((def) => {
      //  2026-11-10 用户要求：只留功能主名字 + 右侧控件。
      //    名字后面的「i」信息图标：悬停直接浮出该项说明小浮窗（不再跳问号帮助）。
      //    description 仍是 SETTING_DEFS 里的唯一真源，悬停浮窗直接读它渲染，不重复维护。
      //  2026-11-19 用户要求：顶栏按钮那几行名称前放家族图库对应图案（行首一眼认出是哪颗按钮）。
      //    def.icon 是家族图库语义名，由 BUTTONS push 进来；没有 icon 的项保持原样（纯文字）。
      //    data-xh-icon-done=1 豁免 xh_icon_fill.js 全页 sweep（中文+图案混排会被清空重排）。
      const rowIco = def.icon
        ? '<span data-xh-icon-done="1" style="display:inline-flex;flex:none;margin-right:8px;opacity:.9;vertical-align:-2px;color:' + C.PRIMARY + ';">' +
          _xhPaletteIco(def.icon, 15) + '</span>'
        : '';
      html +=
        '<div style="display:flex;align-items:center;gap:12px;padding:8px 10px;border-bottom:1px solid ' + C.BORDER + ';">' +
        '  <div style="flex:1;min-width:0;font-weight:600;font-size:14px;" data-xh-icon-done="1">' + rowIco + esc(spTr(def.name)) +
        '    <button type="button" data-xh-help="' + esc(def.id) + '" ' +
        '      style="margin-left:6px;width:18px;height:18px;padding:0;border:none;background:transparent;color:' + C.TEXT + ';cursor:pointer;opacity:.55;display:inline-flex;align-items:center;justify-content:center;">' +
        '      ' + (typeof window !== "undefined" && typeof window.XH_iconHTML === "function"
          ? window.XH_iconHTML("信息", { size: 14, color: "current" })
          : '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>') + '</button>' +
        "  </div>" +
        '  <div style="flex:none;display:flex;align-items:center;min-height:28px;" data-ctrl="' + esc(def.id) + '"></div>' +
        "</div>";
    });
  });
  body.innerHTML = html;

  // 2026-11-17 配色方案选择器事件绑定
  try { bindPaletteBlock(); } catch (e) { console.error("[XiaoHei] 配色选择器绑定失败", e); }

  // 逐个注入控件（DOM 操作，避免事件被字符串化丢失）
  defs.forEach((def) => {
    const holder = body.querySelector('[data-ctrl="' + CSS.escape(def.id) + '"]');
    if (holder) holder.appendChild(genCtrl(def, getVal(def)));
  });
  // 每项名字后的「i」信息图标：悬停直接浮出该项的说明小浮窗（不再跳问号帮助）。
  //  用 data 属性直接读 id（含点号），别拿它拼 CSS 选择器。
  if (!_xhTipDefs) { _xhTipDefs = {}; defs.forEach((d) => { _xhTipDefs[d.id] = d; }); }
  body.querySelectorAll("[data-xh-help]").forEach((b) => {
    const def = _xhTipDefs[b.getAttribute("data-xh-help")];
    if (!def) return;
    b.addEventListener("mouseenter", () => showXHSettingTip(def, b));
    b.addEventListener("mouseleave", () => { if (!_xhTipSticky) hideXHSettingTip(); });
    b.addEventListener("click", (e) => { e.stopPropagation(); toggleXHSettingTip(def, b); });
  });
}

// CSS.escape 兜底（极老版本可能没有）
if (typeof CSS === "undefined" || typeof CSS.escape !== "function") {
  window.CSS = window.CSS || {};
  window.CSS.escape = (s) => String(s).replace(/[^a-zA-Z0-9_\u00a0-\uffff-]/g, (c) => "\\" + c);
}

app.registerExtension({
  name: NS,
  setup() {
    mountToolbarButton();
    // auto 模式下跟着官方主题走（用户切 ComfyUI 主题 ⇒ XiaoHei 面板同步换色）
    try { watchOfficialTheme(); } catch (e) { /* 忽略 */ }
  },
});

//  2026-10-29：对外开一个「把 XiaoHei 设置面板叫出来」的入口。
//    起因（用户原话）：「我点那个关闭了，关闭之后我就不知道怎么把它打开了……
//    所以这里就需要一个跟外面同步的，如果外面不知道怎么办，我就在这里找啊，再把它给打开。」
//    ⇒ 顶栏「XiaoHei」按钮一旦在设置里被藏起来，就再没有别的路能打开本面板；
//      官方设置面板里的那颗「打开 XiaoHei 设置面板」按钮走的就是这个函数。
if (typeof window !== "undefined") {
  window.XH_openSettingsPanel = (open) => {
    try { togglePanel(open === false ? false : true); return true; }
    catch (e) { return false; }
  };
}
