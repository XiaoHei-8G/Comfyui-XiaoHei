// XiaoHei 家族 · 主题预设（配色色相 / 与明暗正交）
// ════════════════════════════════════════════════════════════════════════
// 6 套预设 + 1 自定义色板。选一个 ⇒ 写一组 --xh-* CSS 变量 ⇒ 全包联动。
// 明暗（跟随/深色/浅色，LS=XH.Help.theme）与本模块正交：
//   预设管"什么色相"，明暗管"深壳还是浅壳"；每套预设自带 dark/light 两版明度。
//
// 零 import：本模块只依赖 window/localStorage/document，避免与 xh_ui_kit.js
// 循环依赖（后者会 import 本模块的取色函数）。ComfyUI 按字母序加载 js/*.js，
// 本文件加载晚于 xh_ui_kit/xh_brand/xh_settings_panel，但那几处都是**运行时**
// 读 window.XH_THEME，故时序安全。
//
// 契约：变量名一个不改（--xh-primary / --xh-brand / --xh-rest / --pix-acc …），
// 只改注入的值。粉丝手动选色的节点（node.color 有值）不受主题切换影响。

(function () {
  "use strict";
  if (typeof window === "undefined") return;

  var LS_PRESET = "XH.Theme.preset";   // 2026-11-19 起默认 pine（松绿），新粉丝拿到就是松绿
  var LS_CUSTOM = "XH.Theme.custom";   // JSON: { "main": "#RRGGBB" }
  var LS_MODE = "XH.Help.theme";       // 明暗开关（settings_panel.js 的既有键）
  // 2026-12-14：标题栏**质感**开关（与色相/明暗都正交）。
  //   "gloss" = 金属光泽（默认）｜"flat" = 扁平纯色。
  //   只写 html[data-xh-gloss] 一个属性，具体渐变由 xh_ui_kit.js 的 XH_TITLE_CSS 接管 ——
  //   本模块不新增任何色值（三段明暗全部复用预设自带的 title/main/light）。
  var LS_GLOSS = "XH.Theme.gloss";
  //  2026-12-16 质感六选一（与色相/明暗正交）：
  //    flat 扁平｜matte 柔光｜gloss 光泽｜glass 玻璃｜outline 描边｜neon 霓虹
  //    ⛔ 底色仍由节点自身 color/bgcolor 决定，这里只挂 html[data-xh-tex] 交给 XH_TITLE_CSS；
  //    LS_GLOSS 保留为老存档兼容键（读不到新键时按它迁移）。
  var LS_TEXTURE = "XH.Theme.texture";
  var TEXTURES = ["flat", "matte", "gloss", "glass", "outline", "neon",
    "holo", "obsidian", "crt", "clay", "paper", "pixel", "comic", "y2k", "industrial",
    "cel", "mahou", "jirai", "sakura",
    "gal", "kawaii", "acrylic", "vox",
    "aurora", "gborder", "hud", "blueprint",
    "sponge", "iron", "xian", "wukong", "pirate", "naruto", "dbz", "poke", "kny", "tj"];
  //  2026-12-16 质感范围（原「光泽范围」，所有质感共用）："xh" 仅 XiaoHei 节点｜"all" 官方节点也跟随。
  var LS_GLOSS_SCOPE = "XH.Theme.glossScope";
  //  2026-12-16 质感染色开关（只对「可染款」生效，默认关 = 保留各款签名色）：
  //    on ⇒ html[data-xh-tex-tint="1"]，XH_TITLE_CSS 里把 vox/aurora/gborder/hud/blueprint
  //    的签名强调色换成 --xh-tex-acc（当前配色主色），底色骨架/纹理结构不变。
  var LS_TINT = "XH.Theme.textureTint";
  //  色相行为分档（与面板图例、tooltip、状态行共用这一份真源）：
  //    follow 跟随配色｜half 半跟随（节点体跟色，标题/按钮签名色）｜fixed 固定签名色
  var TEX_COLOR_MODE = {
    flat: "follow", matte: "follow", gloss: "follow", glass: "follow",
    outline: "follow", neon: "follow",
    clay: "half", pixel: "half",
    holo: "fixed", obsidian: "fixed", crt: "fixed", paper: "fixed", comic: "fixed",
    y2k: "fixed", industrial: "fixed",
    cel: "fixed", mahou: "fixed", jirai: "fixed", sakura: "fixed",
    gal: "fixed", kawaii: "fixed", acrylic: "fixed", vox: "fixed",
    aurora: "fixed", gborder: "fixed", hud: "fixed", blueprint: "fixed",
    sponge: "fixed", iron: "fixed", xian: "fixed", wukong: "fixed", pirate: "fixed",
    naruto: "fixed", dbz: "fixed", poke: "fixed", kny: "fixed", tj: "fixed",
  };
  //  可染款：签名色已变量化，开染色后跟随当前配色，且不失风格骨架。
  var TINTABLE = ["vox", "aurora", "gborder", "hud", "blueprint"];
  var EVT = "xh-theme-preset-change";

  // ── 颜色工具 ──────────────────────────────────────────────────────────
  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
  function hex2rgb(hex) {
    var m = String(hex || "").replace("#", "");
    if (m.length === 3) m = m.split("").map(function (c) { return c + c; }).join("");
    if (!/^[0-9a-f]{6}$/i.test(m)) return null;
    return [parseInt(m.slice(0, 2), 16), parseInt(m.slice(2, 4), 16), parseInt(m.slice(4, 6), 16)];
  }
  function rgb2hex(r, g, b) {
    return "#" + [r, g, b].map(function (x) {
      return clamp(Math.round(x), 0, 255).toString(16).padStart(2, "0");
    }).join("");
  }
  function darken(hex, f) {
    var c = hex2rgb(hex); if (!c) return hex;
    return rgb2hex(c[0] * f, c[1] * f, c[2] * f);
  }
  function lighten(hex, f) {
    var c = hex2rgb(hex); if (!c) return hex;
    return rgb2hex(c[0] + (255 - c[0]) * f, c[1] + (255 - c[1]) * f, c[2] + (255 - c[2]) * f);
  }
  function mix(a, b, t) {
    var x = hex2rgb(a), y = hex2rgb(b); if (!x || !y) return a;
    return rgb2hex(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t);
  }
  function relLum(hex) {
    var c = hex2rgb(hex); if (!c) return 0;
    var f = c.map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2];
  }
  function contrast(a, b) {
    var la = relLum(a), lb = relLum(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  }
  // WCAG：主色上该用深墨字还是白字（取对比度高的一边，底线 4.5:1）
  function pickOn(bg) {
    if (!hex2rgb(bg)) return "#1c1c1c";
    return contrast(bg, "#1c1c1c") >= contrast(bg, "#ffffff") ? "#1c1c1c" : "#ffffff";
  }

  // ── 6 套预设（每套 dark/light 两版明度）────────────────────────────────
  //  2026-11-19 用户拍板：经典黑金 / 深蓝 / 暖灰金三个删掉，换 QQ蓝 / 石墨灰 /
  //    勃艮第 / 鸢尾紫；**默认 = 松绿**（新粉丝拿到手就是松绿）。
  //  main   = --xh-primary 瞬时信号 / 按钮底 / 高亮
  //  title  = 节点标题栏 + --xh-rest 常态主操作底
  //  light  = 高亮浅版（描边、图标点亮）
  //  deep   = 浅色主题标题栏/深一档主色
  //  ⚠ 所有 main 都经 WCAG 校验：按钮字色由 pickOn() 自动取对比度 ≥4.5 的一边。
  var PRESETS = {
    pine: {
      name: "松绿",
      dark:  { main: "#2E7D5B", title: "#0D3527", light: "#52B788", deep: "#236B4A" },
      light: { main: "#236B4A", title: "#124A36", light: "#2E7D5B", deep: "#1B5338" },
    },
    navy: {
      name: "藏青",
      dark:  { main: "#2E5C8A", title: "#12263F", light: "#6B9AC4", deep: "#224A72" },
      light: { main: "#224A72", title: "#12263F", light: "#2E5C8A", deep: "#1A3B5C" },
    },
    qqblue: {
      name: "QQ蓝",
      // 腾讯官方品牌书 QQ Blue = #12B7F5 (RGB 18/183/245, PANTONE 2995 C)。
      //  亮蓝白字仅 2.3:1 ⇒ pickOn 自动切深字 7.4:1；浅色版压深到 #0879A8（白字 4.87:1）。
      dark:  { main: "#12B7F5", title: "#0A6E9C", light: "#6FD4FF", deep: "#0A86B8" },
      light: { main: "#0879A8", title: "#0A6E9C", light: "#12B7F5", deep: "#07688F" },
    },
    graphite: {
      name: "石墨灰",
      // Tailwind slate-600，冷中性灰，VS Code / Figma 深色 UI 同系，久看不累。
      dark:  { main: "#475569", title: "#1E293B", light: "#94A3B8", deep: "#334155" },
      light: { main: "#334155", title: "#1E293B", light: "#475569", deep: "#1E293B" },
    },
    burgundy: {
      name: "勃艮第",
      // Burgundy 酒红，比正红沉稳，出版 / 学术 / 设计圈的高级强调色。
      dark:  { main: "#8C2F39", title: "#4A1E24", light: "#C46874", deep: "#6E222B" },
      light: { main: "#6E222B", title: "#4A1E24", light: "#8C2F39", deep: "#52181E" },
    },
    iris: {
      name: "鸢尾紫",
      // 靛紫，JetBrains 系 IDE 常用强调紫，比纯紫专业不妖。
      dark:  { main: "#6154C7", title: "#2B2559", light: "#9B8FE8", deep: "#4A3FA0" },
      light: { main: "#4A3FA0", title: "#2B2559", light: "#6154C7", deep: "#3A316E" },
    },
  };

  function readCustom() {
    try {
      var j = JSON.parse(localStorage.getItem(LS_CUSTOM) || "null");
      if (j && hex2rgb(j.main)) return j.main;
    } catch (e) {}
    return null;
  }
  function customPreset() {
    var main = readCustom() || "#6F00FF";
    return {
      name: "自定义",
      dark:  { main: main, title: darken(main, 0.30), light: lighten(main, 0.28), deep: darken(main, 0.78) },
      light: { main: darken(main, 0.78), title: darken(main, 0.30), light: main, deep: darken(main, 0.86) },
    };
  }
  function getPreset(id) {
    if (id === "custom") return customPreset();
    return PRESETS[id] || PRESETS.pine;
  }
  function getActiveId() {
    try {
      var v = localStorage.getItem(LS_PRESET);
      if (v === "custom" || PRESETS[v]) return v;
    } catch (e) {}
    // 2026-11-19：新粉丝无存档 ⇒ 松绿（不再是已删除的经典黑金）
    return "pine";
  }

  // 明暗模式：与 settings_panel.js 的 XH.Help.theme 同一份真源
  function isLightMode() {
    try {
      var m = localStorage.getItem(LS_MODE) || "auto";
      if (m === "light") return true;
      if (m === "dark") return false;
      if (document.body && document.body.classList) {
        if (document.body.classList.contains("xh-light")) return true;
        if (document.body.classList.contains("xh-dark")) return false;
      }
      var v = (getComputedStyle(document.documentElement).getPropertyValue("--node-component-header-surface") || "").trim();
      if (!v) return false;
      var mm = /rgba?\(([^)]+)\)/.exec(v);
      if (!mm) return /^#e|^#f/i.test(v);
      var p = mm[1].split(",").map(function (x) { return parseFloat(x); });
      return (0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2]) / 255 > 0.5;
    } catch (e) { return false; }
  }

  // 2026-12-16：质感六选一。默认 gloss（新粉丝装完第一眼就是金属标题栏）。
  //   老存档只有 XH.Theme.gloss=flat/gloss ⇒ 自动迁移。
  function readTexture() {
    try {
      var v = localStorage.getItem(LS_TEXTURE);
      if (TEXTURES.indexOf(v) >= 0) return v;
      var old = localStorage.getItem(LS_GLOSS);
      if (old === "flat") return "flat";
      return "gloss";
    } catch (e) { return "gloss"; }
  }
  function readGloss() {
    return readTexture() === "gloss";
  }
  function readGlossScope() {
    try { return localStorage.getItem(LS_GLOSS_SCOPE) === "all" ? "all" : "xh"; } catch (e) { return "xh"; }
  }
  function readTint() {
    try { return localStorage.getItem(LS_TINT) === "1"; } catch (e) { return false; }
  }

  var state = { id: "pine", light: false, colors: null, gloss: true, texture: "gloss", glossScope: "xh", tint: false };

  // 写出当前生效的一整组 CSS 变量（变量名一律不动）
  function apply() {
    var id = getActiveId();
    var light = isLightMode();
    var tex = readTexture();
    var gloss = tex === "gloss";
    var glossScope = readGlossScope();
    var tint = readTint();
    var p = getPreset(id);
    var s = light ? p.light : p.dark;
    var onMain = pickOn(s.main);
    var set = function (k, v) { try { document.documentElement.style.setProperty(k, v); } catch (e) {} };

    set("--xh-primary", s.main);
    set("--xh-on-primary", onMain);
    set("--xh-on-primary-dim", pickOn(mix(s.main, light ? "#ffffff" : "#1c1c1c", 0.68)));
    set("--xh-brand", s.main);
    set("--xh-brand-tx", onMain);
    set("--xh-brand-text", light ? s.deep : s.light);
    set("--xh-rest", s.title);
    set("--xh-on-rest", "#ffffff");
    set("--xh-rest-bd", "rgba(255,255,255,.28)");
    set("--xh-accent-light", s.light);
    //  2026-12-14：标题栏光泽层的强度（明暗两档）。浅色主题底色本来就亮，
    //    再叠 30% 白会过曝、金字看不清 ⇒ 白光减到 14%、压黑减到 12%。
    set("--xh-gloss-w", light ? "0.16" : "0.40");
    set("--xh-gloss-d", light ? "0.11" : "0.30");
    // 复刻节点共用的 accent 契约变量（名字是契约，只换值）
    set("--pix-acc", s.main);
    //  标题**字**色：预设可指定（如黑底金字）；留空 ⇒ paintVueHeader 自动黑白。
    //    2026-11-19 起默认松绿，6 套预设都不指定 ⇒ 一律走自动黑白。
    if (s.titleFg) set("--xh-title-fg", s.titleFg);
    else try { document.documentElement.style.removeProperty("--xh-title-fg"); } catch (e) {}

    //  2026-12-14 质感：只挂一个属性，让 XH_TITLE_CSS 里那条规则决定标题栏怎么画。
    //    ⛔ 不动 node.color / node.bgcolor —— 那两个会写进工作流 JSON，
    //    改了粉丝用老存档打开就变样了。这里纯 CSS 层，存档零字节变化。
    try {
      var de = document.documentElement;
      // data-xh-gloss 保留给旧光泽规则 / 旧探针（仅 gloss 时挂）
      if (gloss) de.setAttribute("data-xh-gloss", "1");
      else de.removeAttribute("data-xh-gloss");
      // 新六质感统一入口：flat 不挂（零 CSS 生效，等同纯扁平）
      if (tex === "flat") de.removeAttribute("data-xh-tex");
      else de.setAttribute("data-xh-tex", tex);
      if (light) de.setAttribute("data-xh-light", "1");
      else de.removeAttribute("data-xh-light");
      if (glossScope === "all") de.setAttribute("data-xh-gloss-scope", "all");
      else de.removeAttribute("data-xh-gloss-scope");
      // 质感染色：只挂属性；是否生效由 CSS 按 data-xh-tex 是否可染款决定
      if (tint) de.setAttribute("data-xh-tex-tint", "1");
      else de.removeAttribute("data-xh-tex-tint");
    } catch (e) {}

    state = {
      id: id,
      light: light,
      gloss: gloss,
      texture: tex,
      glossScope: glossScope,
      tint: tint,
      colors: {
        main: s.main, title: s.title, light: s.light, deep: s.deep,
        onMain: onMain,
        titleFg: s.titleFg || null,
        lightMain: p.light.main, darkMain: p.dark.main,
        lightTitle: p.light.title, darkTitle: p.dark.title,
      },
    };
    // 2026-11-17：xh_brand.js 监听的是 document，这里必须 dispatch 到 document
    //（window 也发一份，兼容别的监听方）。之前只发 window ⇒ 节点标题栏不刷新。
    try { document.dispatchEvent(new CustomEvent(EVT, { detail: state })); } catch (e) {}
    try { window.dispatchEvent(new CustomEvent(EVT, { detail: state })); } catch (e) {}
    return state;
  }

  function setPreset(id) {
    if (id !== "custom" && !PRESETS[id]) return false;
    try { localStorage.setItem(LS_PRESET, id); } catch (e) {}
    apply();
    return true;
  }
  function setCustom(main) {
    if (!hex2rgb(main)) return false;
    try { localStorage.setItem(LS_CUSTOM, JSON.stringify({ main: main })); } catch (e) {}
    try { localStorage.setItem(LS_PRESET, "custom"); } catch (e) {}
    apply();
    return true;
  }

  /** 2026-12-14：老接口（true=光泽 / false=扁平），保留兼容。 */
  function setGloss(on) {
    return setTexture(on ? "gloss" : "flat");
  }

  /** 2026-12-16：切质感（flat/matte/gloss/glass/outline/neon）。纯 CSS 属性切换，整包立刻生效。 */
  function setTexture(name) {
    if (TEXTURES.indexOf(name) < 0) return false;
    try { localStorage.setItem(LS_TEXTURE, name); } catch (e) {}
    apply();
    return true;
  }

  /** 2026-12-16：光泽范围（"xh" 仅 XiaoHei 节点 / "all" 官方节点也跟随）。纯 CSS 属性切换。 */
  function setGlossScope(scope) {
    try { localStorage.setItem(LS_GLOSS_SCOPE, scope === "all" ? "all" : "xh"); } catch (e) {}
    apply();
    return true;
  }

  /** 2026-12-16：质感染色开关（on=true 可染款跟随当前配色；默认关=签名色）。 */
  function setTint(on) {
    try { localStorage.setItem(LS_TINT, on ? "1" : "0"); } catch (e) {}
    apply();
    return true;
  }

  var API = {
    PRESETS: PRESETS,
    EVT: EVT,
    LS_PRESET: LS_PRESET,
    LS_CUSTOM: LS_CUSTOM,
    LS_TINT: LS_TINT,
    setTint: setTint,
    tint: function () { return readTint(); },
    TINTABLE: TINTABLE,
    TEX_COLOR_MODE: TEX_COLOR_MODE,
    apply: apply,
    setPreset: setPreset,
    setCustom: setCustom,
    setGloss: setGloss,
    gloss: function () { return readGloss(); },
    LS_TEXTURE: LS_TEXTURE,
    TEXTURES: TEXTURES,
    setTexture: setTexture,
    texture: function () { return readTexture(); },
    LS_GLOSS_SCOPE: LS_GLOSS_SCOPE,
    setGlossScope: setGlossScope,
    glossScope: function () { return readGlossScope(); },
    getActiveId: getActiveId,
    getActiveName: function () { return getPreset(getActiveId()).name; },
    isLightMode: isLightMode,
    colors: function () { return state.colors; },
    // 给 xh_ui_kit.js 的 XH_BRAND getter 用（保持品牌对象随预设变化）
    //  2026-11-19：兜底色跟默认预设松绿对齐，避免极端时序下闪一下金色。
    main: function () { return state.colors ? state.colors.main : "#2E7D5B"; },
    lightMain: function () { return state.colors ? state.colors.lightMain : "#236B4A"; },
    title: function () { return state.colors ? state.colors.title : "#0D3527"; },
    titleFg: function () { return state.colors ? state.colors.titleFg : null; },
    accentLight: function () { return state.colors ? state.colors.light : "#52B788"; },
    textDark: function () { return state.colors ? state.colors.light : "#52B788"; },
    textLight: function () { return state.colors ? state.colors.deep : "#236B4A"; },
    pickOn: pickOn,
    darken: darken, lighten: lighten, mix: mix,
  };
  // ── 原生控件 / 折叠箭头：只在家族节点内把官方 CSS 变量接到主题 ──────────
  // 2026-11-17：用户抽查分段表发现「自循环」蓝色开关和标题栏折叠小三角不跟主题。
  // 根因：Nodes 2.0 的布尔开关是 PrimeVue ToggleSwitch，轨道写 bg-primary（官方 --primary）；
  // 折叠三角是官方 NodeHeader 的 <i>，paintVueHeader() 会按背景对比度刷成灰/白。
  // 两者都不读 --xh-*。这里只作用域到 data-xh-family="1" 的节点，官方节点零影响。
  // 手动选过「节点按键颜色」的 .xh-has-accent 继续走 xh_node_toolbar.js 的 --xh-acc，主题不抢。
  var THEME_CONTROL_CSS = `
[data-xh-family="1"]:not(.xh-has-accent) {
  --primary: var(--xh-primary, #E8A33C);
  --color-primary: var(--xh-primary, #E8A33C);
  --primary-hover: var(--xh-accent-light, var(--xh-primary, #E8A33C));
  --primary-foreground: var(--xh-on-primary, #1c1c1c);
  --primary-fg: var(--xh-on-primary, #1c1c1c);
}
[data-xh-family="1"]:not(.xh-has-accent) [role="switch"][data-state="checked"] > span,
[data-xh-family="1"]:not(.xh-has-accent) [role="switch"][aria-checked="true"] > span,
[data-xh-family="1"]:not(.xh-has-accent) [role="switch"][data-state="checked"] > *,
[data-xh-family="1"]:not(.xh-has-accent) [role="switch"][aria-checked="true"] > * {
  background-color: var(--xh-primary, #E8A33C) !important;
  border-color: var(--xh-primary, #E8A33C) !important;
}
[data-xh-family="1"]:not(.xh-has-accent) [role="switch"][data-state="checked"] > span > span,
[data-xh-family="1"]:not(.xh-has-accent) [role="switch"][aria-checked="true"] > span > span {
  background-color: #ffffff !important;
}
[data-xh-family="1"] .lg-node-header [data-testid="node-collapse-button"] i {
  color: var(--xh-acc, var(--xh-accent-light, var(--xh-primary, #E8A33C))) !important;
  background-color: var(--xh-acc, var(--xh-accent-light, var(--xh-primary, #E8A33C))) !important;
}
[data-xh-family="1"] .lg-node-header [data-testid="node-collapse-button"] svg {
  color: var(--xh-acc, var(--xh-accent-light, var(--xh-primary, #E8A33C))) !important;
}
`;
  function installThemeControlCss() {
    try {
      if (typeof document === "undefined" || !document.head) return;
      var st = document.getElementById("xh-theme-native-controls");
      if (!st) {
        st = document.createElement("style");
        st.id = "xh-theme-native-controls";
        document.head.appendChild(st);
      }
      if (st.textContent !== THEME_CONTROL_CSS) st.textContent = THEME_CONTROL_CSS;
    } catch (e) {}
  }
  installThemeControlCss();

  window.XH_THEME = API;

  // 明暗切换后 settings_panel 会重发事件；重新按新明暗写深浅版（正交）
  try {
    document.addEventListener("xh-help-theme-change", function () { apply(); });
  } catch (e) {}
  // 启动即应用一次（读取粉丝已存的预设）
  apply();
})();
