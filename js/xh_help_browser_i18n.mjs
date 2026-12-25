// XiaoHei · 小黑帮助 中→英对照表 + 专题页英文正文（2026-12-17）
//   界面框架 / 分类名 / 专题标题走 dict + rules；指南专题的正文单独放 TOPIC_EN_HELP。
//   节点自身的名称与说明来自后端 /object_info（中文文档），英文模式下保留原文；
//   复刻节点的说明本来就自带英文原文（wnDesc 按语言取）。

// ---- 分类名（侧栏父类 / 子类 / 完整 cat / groupLabel 共用）----
const PARENT_EN = {
  "XiaoHei 指南": "XiaoHei Guide",
  "分镜": "Storyboard",
  "图像": "Image",
  "视频": "Video",
  "提示词": "Prompt",
  "逻辑与数值": "Logic & Numbers",
  "模型与身份": "Model & Identity",
  "音频": "Audio",
  "工具": "Tools",
  "小黑家族": "XiaoHei Family",
  "指南": "Guide",
};
const SUB_EN = {
  "图像缓存中转": "Image Cache Relay",
  "视频加载与保存": "Video Load & Save",
  "合成拼接与对比": "Compose & Compare",
  "帧与切片": "Frames & Slicing",
  "H3核心与加速": "H3 Core & Acceleration",
  "帧传播与改帧": "Frame Propagation",
  "尺寸缩放裁切": "Resize & Crop",
  "批量对比与信息": "Compare & Info",
  "排版宫格": "Layout & Grid",
  "调色修复上色": "Color · Restore · Colorize",
  "遮罩与抠图": "Mask & Cutout",
  "绘画手绘": "Drawing & Sketch",
  "局部重绘与改图": "Inpaint & Edit",
  "图像输入输出": "Image I/O",
  "角色身份": "Character Identity",
  "模型权重": "Model Weights",
  "提示词工具": "Prompt Tools",
  "文案标签预览": "Captions, Tags & Preview",
  "GTA6 风格": "GTA6 Style",
  "风格预设": "Style Presets",
  "数值逻辑": "Numeric Logic",
  "数学": "Math",
  "循环": "Loop",
  "滑块": "Slider",
  "存取": "Get / Set",
  "系统与流程控制": "System & Flow Control",
  "镜头色彩与卡点": "Lens, Color & Beat Sync",
  "尺寸与采样": "Size & Sampling",
  "遮罩与区域": "Mask & Region",
  "高级": "Advanced",
};

/** 分类显示名 → 英文（父类 / 子类 / 完整 "父/子" 都认）。 */
export function hbCatEn(cat) {
  const s = String(cat || "");
  if (!s) return s;
  if (PARENT_EN[s]) return PARENT_EN[s];
  if (SUB_EN[s]) return SUB_EN[s];
  const m = /^([^/]+)\/(.+)$/.exec(s);
  if (m) {
    const p = PARENT_EN[m[1]] || m[1];
    const sub = SUB_EN[m[2]] || m[2];
    return p + " / " + sub;
  }
  return s;
}

// 当前帮助索引里的全部完整分类（父/子；单级分类直接是父名）
const FULL_CATS = [
  "视频/图像缓存中转", "视频/视频加载与保存", "视频/合成拼接与对比", "视频/帧与切片",
  "视频/H3核心与加速", "视频/帧传播与改帧",
  "图像/尺寸缩放裁切", "图像/批量对比与信息", "图像/排版宫格", "图像/调色修复上色",
  "图像/遮罩与抠图", "图像/绘画手绘", "图像/局部重绘与改图", "图像/图像输入输出",
  "模型与身份/角色身份", "模型与身份/模型权重",
  "提示词/提示词工具", "提示词/文案标签预览", "提示词/GTA6 风格", "提示词/风格预设",
  "逻辑与数值/数值逻辑", "逻辑与数值/数学", "逻辑与数值/循环", "逻辑与数值/滑块", "逻辑与数值/存取",
  "工具/系统与流程控制", "工具/镜头色彩与卡点", "工具/尺寸与采样", "工具/遮罩与区域",
];
const GROUP_LABEL_EN = { "小黑家族": "XiaoHei Family" };
for (const cat of FULL_CATS) {
  const m = /^([^/]+)\/(.+)$/.exec(cat);
  if (m) GROUP_LABEL_EN["XiaoHei/" + cat] = "XiaoHei/" + (PARENT_EN[m[1]] || m[1]) + "/" + (SUB_EN[m[2]] || m[2]);
}
GROUP_LABEL_EN["XiaoHei/音频"] = "XiaoHei/Audio";
GROUP_LABEL_EN["XiaoHei/指南"] = "XiaoHei/Guide";
GROUP_LABEL_EN["XiaoHei/分镜"] = "XiaoHei/Storyboard";
GROUP_LABEL_EN["XiaoHei/其他"] = "XiaoHei/Other";

export function hbGroupLabelEn(label) {
  const s = String(label || "");
  if (GROUP_LABEL_EN[s]) return GROUP_LABEL_EN[s];
  const m = /^XiaoHei\/(.+)$/.exec(s);
  if (m) return "XiaoHei/" + hbCatEn(m[1]).replace(/ \/ /g, "/");
  return s;
}

export const HB_EN = {
  // ---- 窗口外框 ----
  "XiaoHei 帮助": "XiaoHei Help",
  "关闭": "Close",
  "返回": "Back",
  "前进": "Forward",
  "搜索组件、功能或问题...": "Search components, features, or questions...",
  "首页": "Home",
  " 首页": " Home",
  "正在载入组件清单…": "Loading component index…",
  "复刻件 · 已中文化": "Replica · Localized",
  "复刻件": "Replica",

  // ---- 首页 ----
  "我们的初心": "Our Mission",
  "我们做这套插件最朴素的念头：让 ComfyUI 真正好用在中国玩家手里":
    "The simple idea behind this plugin: making ComfyUI truly great for Chinese users",
  "让 ComfyUI 真正好用在中国玩家手里。中文说明、符合直觉的操作，把常用功能顶到手边。":
    "Making ComfyUI truly great for Chinese users: Chinese docs, intuitive controls, and the features you use most right at hand.",
  "查看完整初心 →": "Read the full mission →",

  // ---- 专题标题 / 摘要 ----
  "节点配色": "Node Colors",
  "右键任意节点 →  节点配色：可拖动的浮动调色面板":
    "Right-click any node → Node Colors: a draggable floating color panel",
  "快捷键与面板入口": "Shortcuts & Panels",
  "XiaoHei 的面板入口都在顶栏这一排": "All XiaoHei panel entries live in this top-bar row",
  "设置项说明": "Settings Reference",
  "XiaoHei 设置里每一项的完整说明、默认值与取值范围": "Full docs, defaults and ranges for every XiaoHei setting",
  "交流反馈": "Feedback",
  "有问题、有想法，都能在这儿找到小黑": "Questions or ideas? Reach XiaoHei here",

  // ---- 详情页 / 预览卡 ----
  "加到画布": "Add to Canvas",
  "复制文字": "Copy Text",
  "这个组件还没有单独的说明文字。": "This component has no standalone description yet.",
  "完整参数说明可以直接看画布上这个节点下方的官方提示，或用鼠标悬停在参数名上。":
    "For full parameter docs, check the tooltips below this node on the canvas, or hover over a parameter name.",
  "可选": "optional",
  "（此节点无端口 / 控件）": "(This node has no ports / widgets)",
  "二维码随包，换码只改这一处，不用联网。": "The QR image ships with the plugin; replacing it only edits one place and needs no network.",

  // ---- 徽章栏（帮助窗口底部）----
  "版本": "Version",
  "待开放": "Soon",
  "仓库": "Repo",
  "哔哩哔哩": "Bilibili",
  "交流群": "Community",
  "找小黑帮忙": "Ask XiaoHei",
  "微信": "WeChat",
  "有问题，来群里聊聊": "Questions? Chat with us",
  "交流反馈 · 悬停或点一下看微信": "Feedback · hover or click to see WeChat",
  "有问题、有想法，欢迎加微信聊聊": "Questions or ideas? Welcome to chat on WeChat",
  "用着有想法、遇到问题，欢迎微信聊聊\n图片随包，不联网": "Ideas or problems? Chat with us on WeChat\nImage ships with the plugin, works offline",
  "群入口见主页置顶专栏（长期更新，换群不改链接）": "Group entry is in the pinned column on our homepage (always updated; the link stays the same)",
  "打开 GitHub 仓库": "Open GitHub repository",
  "仓库还没建好，位置先留着": "Repository not ready yet — spot reserved",
  "打开 B 站主页": "Open Bilibili homepage",
  "未读到后端版本号（后端未重启？）": "Could not read backend version (restarted?)",
  "没读到版本号\n重开一次设置面板试试": "No version number\nTry reopening the settings panel",
  "GitHub 暂未开放\n位置先留着，建好会在这里更新": "GitHub not public yet\nSpot reserved; this will update when ready",
  "交流反馈 · 二维码就在下面": "Feedback · QR code below",
};

// 分类名自动进 dict（父 / 子 / 完整）
for (const k of Object.keys(PARENT_EN)) HB_EN[k] = PARENT_EN[k];
for (const k of Object.keys(SUB_EN)) HB_EN[k] = SUB_EN[k];
for (const k of FULL_CATS) HB_EN[k] = hbCatEn(k);
for (const k of Object.keys(GROUP_LABEL_EN)) HB_EN[k] = GROUP_LABEL_EN[k];

export const HB_RULES = [
  [/^所有 XiaoHei 组件（共 (\d+) 个）$/, (s, m) => `All XiaoHei Components (${m[1]})`],
  [/^找到 (\d+) 个结果$/, (s, m) => `${m[1]} results`],
  [/^没有找到匹配 "(.*)" 的组件。$/, (s, m) => `No components match "${m[1]}".`],
  [/^分类：(.+?)　类型：(.+)$/, (s, m) => `Category: ${hbCatEn(m[1])}  Type: ${m[2]}`],
  [/^(\S+) · (XiaoHei\/.+|小黑家族)$/, (s, m) => `${m[1]} · ${hbGroupLabelEn(m[2])}`],
];

// ---- 设置项说明页的英文正文（settingsHelpHtml 用；放在 _i18n 文件里，不参与前端漏翻扫描）----
export const SETTINGS_HELP_EN = {
  lead: (n) => `<p>There are <b>${n}</b> settings in total. The settings panel only shows feature names; what each one does and how to set it is all on this page. ` +
        `Click the small <b>?</b> circle after a name in the settings panel to open this page right at that item.</p>`,
  foot: `This page reads the setting definitions directly — changing a description or adding a setting needs no edits here.`,
};

// ---- 「XiaoHei 指南」三个固定专题页的英文正文 ----
export const TOPIC_EN_HELP = {
  about: `
<div class="xhhelp-desc">
<div class="xhhelp-hero">
  <span class="xhhelp-hero-ic xhhelp-emoji" data-e="🌏" aria-hidden="true"></span>
  <div><div class="xhhelp-hero-t">XiaoHei is our node &amp; plugin pack for ComfyUI — and the simplest way to put why we built it:<br>to make ComfyUI truly great in the hands of Chinese users.</div></div>
</div>
<div class="xhhelp-h"><span class="xhhelp-emoji" data-e="🧭" aria-hidden="true"></span><span class="xhhelp-h-t">Three things we set out to do</span></div>
<ul>
<li>🗣️ <b>Chinese docs</b>: many tools follow the English community's conventions — jargon-heavy and unfamiliar. We want explanations you can read at a glance.</li>
<li>🖱️ <b>Intuitive controls</b>: start from how Chinese users actually work, without forcing unfamiliar habits on you.</li>
<li>🧰 <b>Hide the complex, surface the common</b>: tuck complex parameters away and keep everyday features within reach — we didn't want to make just another node pack.</li>
</ul>
<div class="xhhelp-h"><span class="xhhelp-emoji" data-e="🎁" aria-hidden="true"></span><span class="xhhelp-h-t">This help window is for you too</span></div>
<p>This help window, the hints under every node, every line of introduction — all of it exists so you <b>spend less time digging through docs and more time actually creating</b>.</p>
<div class="xhhelp-note">💬 If it feels right, tell us in Feedback; if something feels off, say so too — it will keep getting better for you.</div>
<div class="xhhelp-h"><span class="xhhelp-emoji" data-e="🌱" aria-hidden="true"></span><span class="xhhelp-h-t">Where we are now</span></div>
<ul>
<li>This plugin is still in its <b>early stages</b>. With limited time and energy, some nodes are not finished yet, some features are still missing, and the UI is bound to have rough edges — <b>we see them too</b>.</li>
<li>We'll keep grinding forward: finishing node features, smoothing the workflow, writing clearer docs. Future versions will keep improving, one solid step at a time.</li>
<li>If a node doesn't feel good or something gets in your way, come tell us in Feedback — <b>every piece of feedback becomes part of what gets better in the next version</b>.</li>
</ul>
<div class="xhhelp-note">🙏 Thanks for your patience, and thanks for growing this with us.</div>
</div>`,
  colors: `
<div class="xhhelp-desc">
<div class="xhhelp-h"><span class="xhhelp-emoji" data-e="🚪" aria-hidden="true"></span><span class="xhhelp-h-t">How to open</span></div>
<ul>
<li>Right-click <b>any node</b> (XiaoHei or official) → <b>🎨 Node Colors</b></li>
<li>With a node selected, the floating toolbar also has a palette button</li>
<li>Shortcut <code>Shift + \\</code> (configurable in Settings → Shortcuts)</li>
</ul>
<div class="xhhelp-h"><span class="xhhelp-emoji" data-e="🎛️" aria-hidden="true"></span><span class="xhhelp-h-t">Using the panel</span></div>
<ul>
<li><b>Drag the title bar</b> to move the panel out of the way; click outside or press <code>Esc</code> to close</li>
<li>Drag in the big square to pick a color (saturation + value); drag the right-hand slider for hue; the hex box below accepts <code>#rrggbb</code></li>
<li><b>Title bar / Node body</b>: switch which layer the picker edits</li>
<li>Click the <b>small swatch</b> in front of either hex box to copy the hex code</li>
<li>Click the <b>chain</b> between the two hex boxes to link them (the body follows the header color); editing the body manually breaks the link</li>
<li><b>Favorites</b> at top right: click “+” to save the current colors; click a swatch to apply it, right-click to delete (stored locally, survives restarts)</li>
<li><b>Presets</b> at the bottom: 45 ready-made palettes — one click applies them</li>
<li><b>Reset to default</b>: XiaoHei nodes return to their category defaults, official nodes to the theme default</li>
<li>With several nodes selected, one change edits the whole batch; colors are saved into the workflow file and travel with it</li>
</ul>
<div class="xhhelp-note">💡 <b>Also</b>: XiaoHei colors nodes <b>automatically by category</b> (tools slate / image sky blue / video indigo / audio magenta / math tomato red…). Manual colors take priority and automatic colors never overwrite them. Automatic coloring can be turned off in Settings.</div>
</div>`,
  shortcuts: `
<div class="xhhelp-desc">
<div class="xhhelp-h"><span class="xhhelp-emoji" data-e="🧭" aria-hidden="true"></span><span class="xhhelp-h-t">What's on the top bar</span></div>
<ul>
<li>🐾 <b>Paw</b>: XiaoHei Settings panel (animated links, per-feature switches, appearance, top-bar buttons)</li>
<li>❓ <b>? circle</b>: the window you're reading — docs for every XiaoHei component + guides</li>
<li>🗂️ <b>Workflow icon</b> (the connected-nodes glyph): XiaoHei Workflow Browser (find your own workflows / drag them onto the canvas)</li>
</ul>
<div class="xhhelp-h"><span class="xhhelp-emoji" data-e="🙈" aria-hidden="true"></span><span class="xhhelp-h-t">Want to hide a button?</span></div>
<p>All top-bar buttons can be hidden individually in <b>XiaoHei Settings → Top Bar Buttons</b> (only the button is hidden; features and shortcuts keep working). The full description of each item is in the “Settings Reference” topic of this help.</p>
<div class="xhhelp-note">💡 If you hide the <b>paw</b> too, bring the panel back via <b>Open XiaoHei Settings Panel</b> in the same place.</div>
<p>The four buttons share <b>one style</b>: the base follows the official ComfyUI theme, and hover or an open panel lights up family yellow.</p>
</div>`,
};
