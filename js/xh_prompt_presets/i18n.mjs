// 提示词预设 XiaoHei · 中英双语表（zh 中文在界面文案里，en 在这里）。
// 走家族 currentLang() / onLangChanged()（js/xh_ui_kit.js），切语言时重画节点与图库。
import { currentLang, onLangChanged } from "../xh_ui_kit.js";
import { NAME_ZH, SUB_ZH, BEST_ZH, AKA_ZH } from "./names_zh.mjs";

export const ZH_EN = {
  "空白：": "empty: ",
  "空白：纯色背景": "empty: plain background",
  "空白：贴合氛围的场景": "empty: a place that fits the mood",
  "重命名与模板": "Rename and templates",
  "模板": "Templates",
  "暂无收藏。点卡片上的星标即可加入收藏。": "No favorites yet. Click the star on a card to add one.",
  "没有隐藏的预设。左侧列表里可以重新显示隐藏分类。": "No hidden presets. A hidden category is in the list on the left.",
  "这里还没有内容。": "Nothing here.",
  "编辑（生成你自己的副本）": "Edit (makes your own copy)",
  "分类名称": "Category name",
  "恢复原始": "Back to original",
  "文生图模板": "Text to image template",
  "编辑模板": "Edit template",
  "主体示例": "Subject example",
  "取消": "Cancel",
  "创建": "Create",
  "全选": "All",
  "全不选": "None",
  "同名且同文字的条目会始终跳过。": "Same name AND same words are always skipped.",
  // 节点主体
  "搜索全部预设：按名称或效果（铅笔、霓虹、胶片…）": "Search every preset of every category by name or look (pencil, neon, film...)",
  "搜索全部：铅笔、霓虹、胶片…": "Search all: pencil, neon, film ...",
  "搜索全部预设": "Search all presets",
  "分类": "Category",
  "上一个预设": "Previous preset",
  "预设（输入可搜索全部分类）": "Preset (type to search every category)",
  "预设": "Preset",
  "下一个预设": "Next preset",
  "+ 混搭第二种风格": "+ Mix with a second style",
  "当前列表": "this list",
  "画面里有什么，例如：窗台上的小橘猫": "What the picture shows, for example: a little orange cat on a windowsill",
  "可选，例如：阳光窗边、纯蓝背景": "Optional, for example: by a sunny window, on a plain blue background",
  "第二种风格": "Second style",
  "每次运行随机挑一个第二风格": "Pick a random second style on every Run",
  "随机第二风格": "Random second style",
  "交换两种风格：第一种负责画，第二种给颜色和氛围": "Swap the two styles: the first one draws, the second gives colors and mood",
  "交换两种风格": "Swap the two styles",
  "移除第二种风格": "Take the second style out",
  "混搭": "Mix with",
  "① 画法": "1 · Style & Drawing",
  "② 色彩氛围": "2 · Color & Mood",
  "点击查看大图与完整文字": "Click for a big view with the full text",
  "大图": "Big view",
  "模式": "Mode",
  "文生图": "Text to image",
  "从文字生成新图": "Make a new picture from text",
  "编辑": "Edit",
  "用编辑模型改图（Klein、Qwen Edit、Kontext…）": "Change a picture you give an edit model (Klein, Qwen Edit, Kontext...)",
  "浏览图库": "Browse",
  "打开图库：所有预设带配图、可搜索、可建自己的预设": "Open the gallery: every preset with its picture, search, your own presets",
  "加入收藏": "Add to Favorites",
  "移出收藏": "Remove from Favorites",
  "收藏按钮": "Favorite",
  "更多操作": "More",
  "更多操作：": "More actions for ",
  "适合：": "Best for ",
  "已有更新": "ours updated",
  "预设": "Preset",
  "每次运行从{a}随机挑一个；上次：{b}\n点此另选；「仅当前」可固定为当前预设": "Picked at random on every Run, from {a}. The last pick: {b}\nClick to pick another; This one keeps the last pick",
  "{a}（{b}）\n点此另选；输入关键字可搜索全部分类": "{a} ({b})\nClick to pick another; type to search every category",
  "复制提示词": "Copy prompt",
  "复制": "Copy",
  "提示词": "prompt",
  "复制成品提示词（可给 ChatGPT、Gemini 等工具）": "Copy the finished prompt (for ChatGPT, Gemini or any other tool)",
  "运行": "Run",
  "仅当前": "This one",
  "每次运行都用当前显示的预设": "Every Run uses the preset shown",
  "固定上次随机结果，每次运行都用它": "Keep the last random pick and use it on every Run",
  "随机": "Random",
  "每次运行从列表随机挑一个并留在节点上": "Each Run picks a random preset from the list and keeps it on the node",
  "全部": "All",
  "一次运行按列表逐个生成每张图": "One Run makes a picture with every preset of the list, one after another",
  "此预设已有更新版本。": "This preset has a newer version.",
  "用新版": "Use the new one",
  "采用该预设改进后的文字": "Take the improved text of this preset",
  "成品提示词": "The finished prompt",
  "已复制": "Copied",
  "暂无配图": "No picture yet",
  "混搭两种风格在一张图里：第一种负责画，第二种给颜色和氛围": "Mix two styles in one picture: this one draws, the second gives the colors and the mood",
  "混搭仅支持文生图，编辑模式只用一种风格": "Mix with works in Text to image. Edit uses one style.",
  "每次运行随机挑一个第二风格": "Pick a random second style on every Run",
  "两种风格相同": "Both styles are the same",
  "已经选过第一种风格了，换一个": "That is already the first style. Pick another one.",
  "此预设不能混搭": "This preset cannot be mixed",
  "它的文字在风格词前后自带句子，插不进第二种风格": "Its text has its own sentence around the style, with no place for a second one",
  "关闭骰子后才能交换两种风格": "Turn the dice off to swap the two styles",
  "浏览器不允许复制，请选中文字按 Ctrl+C": "The browser did not allow copying. Select the text and press Ctrl+C.",
  "浏览器不允许读取剪贴板，请点进输入框按 Ctrl+V": "The browser did not allow reading the clipboard. Click in the box and press Ctrl+V.",
  "没有可粘贴的文字": "There is no text to paste.",
  "恢复示例文字": "Back to the example text",
  "搜索全部分类": "Search every category",
  "搜索第二种风格": "Search the second style",
  "挑选分类": "Pick a category",
  "挑选预设": "Pick a preset",
  "全部预设": "All presets",
  "最近使用": "Recent",
  "★ 收藏": "★ Favorites",
  "从列表中随机": "Random from ",
  "（未使用）": " (not used)",
  "载入预设失败，正在重试…": "The presets could not be loaded. Trying again...",
  "正在载入预设…": "Loading the presets...",
  "预设库加载失败": "library load failed",
  "无法保存预设": "Could not save your presets",
  "预设文件读不出来，修好或移走前不会覆盖保存": "Your presets file could not be read, so nothing is saved until it is fixed or moved.",
  "预设未能载入，暂时无法保存": "The presets could not be loaded, so nothing can be saved yet.",
  "预设库": "Prompt Presets",
  "用图库浏览…": "Browse with pictures...",
  "按回车选第一个": "press Enter for the first one",
  "忽略重音符号，acuarela 也能找到 acuarela": "acuarela" ,
  // 图库
  "提示词预设图库": "Prompt Presets gallery",
  "搜索": "Search",
  "搜索全部分类（名称、风格词）": "Search every category (name, style words)",
  "卡片大小": "Picture size",
  "新建自己的预设": "Make your own preset",
  "从别人分享的文件导入预设": "Add presets from a file someone shared",
  "把你的预设（或一个分类）导出到文件": "Save your presets (or one category) to a file",
  "关闭": "Close",
  "关闭 (Esc)": "Close (Esc)",
  "更多": "More",
  "全部预设": "All presets",
  "我的": "Mine",
  "收藏": "Favorites",
  "隐藏": "Hidden",
  "最近": "Recent",
  "自带": "Ours",
  "复制文字": "Copy the text",
  "删除": "Delete",
  "删除分类": "Delete category",
  "上移": "Move up",
  "下移": "Move down",
  "显示": "Show",
  "再次显示": "Show again",
  "显示分类": "Show category",
  "隐藏分类": "Hide category",
  "分类已删除。": "Category deleted.",
  "再次显示。": "Shown again.",
  "已隐藏，在左侧「隐藏」里。": "hidden. It is under Hidden on the left.",
  "仅该分类": "Only the category",
  "分类顺序": "Category order",
  "预设顺序": "Preset order",
  "自带顺序": "Our order",
  "按字母": "A-Z",
  "我的顺序": "My order",
  "原序": "Our order",
  "复制为自己的预设": "Duplicate as my preset",
  "恢复原版": "Back to original",
  "恢复自带原版。": "Back to our original.",
  "使用": "Use it",
  "打开": "Open",
  "暂无收藏。点卡片上的星即可添加。": "No favorites yet. Click the star on a card to add one.",
  "没有隐藏的预设。隐藏的分类在左侧列表里。": "No hidden presets. A hidden category is in the list on the left.",
  "这里什么都没有。": "Nothing here.",
  "载入中…": "Loading...",
  "此预设已隐藏，请先再次显示（右键卡片）。": "This preset is hidden. Show it again first (right-click it).",
  "该分类已隐藏，请先显示分类（右键分类）。": "Its category is hidden. Show the category first (right-click it).",
  "最知名、效果最强的排前面，相近的放一起，年代按十年排序": "The best known and strongest first, similar ones together, eras in decade order",
  "本分类每个预设在风格词前后使用的文字": "The words around the style phrase, for every preset of this category",
  "你的那份「」": "Your copy of ",
  "导入没有新内容（已存在）": "Nothing new to import ( already there).",
  "已有": "already there",
  "保留两者": "Keep both",
  "替换我的": "Replace mine",
  "跳过": "Skip it",
  "新分类": "New category",
  "新预设": "New preset",
  "我的风格": "My styles",
  "无配图": "No picture",
  "填写分类名称。": "Give the category a name.",
  "填写新分类名称。": "Give the new category a name.",
  "填写预设名称。": "Give the preset a name.",
  "选一个分类。": "Pick a category.",
  "填写风格词或自己的文字。": "Write the style words or an own text.",
  "这个文件不是浏览器能打开的图片。": "That file is not a picture this browser can open.",
  "文件太大（超过 30 MB）。": "That file is too big (more than 30 MB).",
  "这不是提示词预设文件。": "That is not a Prompt Presets file.",
  "这不是预设文件（不是 JSON）。": "That is not a presets file (not JSON).",
  "浏览器不允许复制。": "The browser did not allow copying.",
  "缩小后图片仍然太大。": "The picture is too big even after shrinking.",
  "已保存：": "Saved: ",
  "已复制：": "Copied: ",
  "筛选": "Filter",
  "主体": "Subject",
  "背景": "Background",
  "主体与背景": "Subject and Background",
  "主体与背景 XiaoHei": "Subject and Background XiaoHei",
  "提示词预设 XiaoHei": "Prompt Presets XiaoHei",
  "清空输入框": "Empty the box",
  "清空": "Clear",
  "复制文字": "Copy the text",
  "粘贴到": "Paste into ",
  "用剪贴板内容替换文字": "Replace the text with what you copied",
  "主体：画面里有什么，例如：窗台上的小橘猫": "Subject: what the picture shows, for example: a little orange cat on a windowsill",
  "背景：在哪里，可选，例如：阳光窗边、纯蓝背景": "Background: where it is, optional, for example: by a sunny window, or: on a plain blue background",
  "浏览器不允许复制，文字已选中：按 Ctrl+C": "The browser did not allow copying. The text is selected: press Ctrl+C.",
  "浏览器不允许读取剪贴板，请点进输入框按 Ctrl+V": "The browser did not allow reading the clipboard. Click in the box and press Ctrl+V.",
  "没有可粘贴的文字": "There is no text to paste.",
  " 副本": " copy",
  "模板：": "Templates: ",
  "导入：": "Import: ",
  "浏览器不允许复制。": "The browser did not allow copying.",
  "每次运行都用 {a}，混搭 {b}。\n上次运行的提示词：": "Every Run uses {a}, mixed with {b}.\nPrompt of the last Run:",
  "已开启：每次运行从 {a} 随机抽一个第二风格。\n点击改为保留 {b}": "On: a random second style from {a} on every Run.\nClick to keep {b} instead",
  "恢复示例文字": "Back to the example text for ",
  "只在文生图模式下才能混搭": "Mixing works in Text to image only",
  "编辑提示词不能混搭": "Edit prompts cannot be mixed",
  "这个预设不能混搭": "This preset cannot be mixed",
  "两种风格相同": "Both styles are the same",
  "第二种风格已有自己的整句文字": "The second style has its own sentence now",
  "勾选要加入的内容。导入的预设会变成你的，自带的不受影响。": "Tick what to add. Imported presets become yours; ours never change.",
  "文件里还有这些内容。如果这是你自己的备份，可以勾选一起导入：只新增，不覆盖已有内容。": "Also in this file. Tick these when it is your own backup: they are added to what you have, nothing of yours is replaced.",
  "当已有同名预设时": "When a preset with the same name is already there",
  "本分类的每个预设都遵循这些文字。{style} 是预设的风格词，{subject} 是主体输入框；其他 {word} 会在节点上变成一个输入框。文生图时背景框紧跟在 {subject} 后面；写 {background} 可改变位置。预设自带文字时以自带为准。": "Every preset of this category follows these words. {style} is the preset's style words, {subject} the Subject box; any other {word} becomes a box on the node. In Text to image the Background box goes right after {subject}; write {background} to put it somewhere else. A preset with its own text keeps it.",
  // 提示词显示 / 输出双开关
  "输出": "Output",
  "跟随": "Follow",
  "只管节点与图库里提示词正文怎么显示；「跟随」随界面中/EN 自动变": "Only changes how prompt text looks on the node and in the gallery. Follow tracks the interface language.",
  "只管复制 / 输出时给中文还是英文；默认英文，不影响出图": "Only changes whether Copy gives Chinese or English. English by default; never affects generation.",
  "中文便于阅读，出图建议英文原文": "Chinese is for reading. Use the English original for generation.",
  "复制英文原文": "Copy English original",
  "复制英文原文，可直接用于生成": "Copy the English original, ready for generation",
  // 四段式界面（找 / 看 / 调 / 出）与折叠策略条
  "只看收藏的预设": "Show only your favorites",
  "只看最近用过的预设": "Show only recently used presets",
  "语言 · 混搭 · 运行策略": "Language · Mix · Run strategy",
  "挑第二个风格": "Pick a second style",
};

// 数据文件 presets.json 里的分组 / 分类名（技术契约 id 不动，只换显示）
export const CAT_ZH = {
  "Art styles": "艺术风格",
  "Photo looks": "照片质感",
  "Edit prompts": "编辑提示词",
  "Featured Styles": "精选风格",
  "Painting": "绘画",
  "Art movements": "艺术流派",
  "Drawing": "素描与线稿",
  "Illustration": "插画",
  "Printmaking": "版画",
  "World and ancient art": "世界与古典艺术",
  "Sculpture and carving": "雕塑与雕刻",
  "Crafts and textiles": "工艺与织物",
  "3D, toys and miniatures": "3D、玩具与微缩",
  "Animation and cartoons": "动画与卡通",
  "Comics and manga": "漫画与国漫",
  "Games and pixel": "游戏与像素",
  "Graphic design and posters": "平面设计与海报",
  "Retro eras": "复古年代",
  "Sci-fi, fantasy and cinema": "科幻、奇幻与电影",
  "Special effects and materials": "特效与材质",
  "Mine": "我的",
  "★ Favorites": "★ 收藏",
  "Recent": "最近使用",
  "All presets": "全部预设",
  "Pixaroma": "XiaoHei",
};

export function L(s) {
  const lang = currentLang();
  if (lang !== "en") return s;
  return ZH_EN[s] ?? s;
}

/** 分类显示名：中文态翻成中文，英文态还原上游原名。 */
export function catName(s) {
  if (s === "Pixaroma") return "XiaoHei";   // 上游分组名是数据契约，显示层一律 XiaoHei
  if (currentLang() !== "zh") return s;
  return CAT_ZH[s] ?? s;
}

/** 风格名 / 副标题 / 适合说明：中文态显示中文，英文态还原英文原名（数据契约与提示词正文不动）。 */
export function styleName(s) {
  return currentLang() === "zh" ? (NAME_ZH[s] ?? s) : s;
}
export function styleSub(s) {
  return currentLang() === "zh" ? (SUB_ZH[s] ?? BEST_ZH[s] ?? AKA_ZH[s] ?? s) : s;
}
export function styleBest(s) {
  return currentLang() === "zh" ? (BEST_ZH[s] ?? s) : s;
}
/** 名称 + 分类的通用显示名（弹窗项可能是风格名也可能是分类名）。 */
export function displayName(s) {
  return styleName(catName(s));
}

/** 节点面 / 图库 / 弹窗里的静态 DOM 文案双语刷新（配合 L() 使用）。 */
export function applyI18nDOM(root) {
  if (!root || currentLang() !== "zh") return;
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = walk.nextNode())) {
    const v = n.nodeValue;
    if (v && CAT_ZH[v.trim()]) n.nodeValue = v.replace(v.trim(), CAT_ZH[v.trim()]);
  }
  for (const el of root.querySelectorAll?.("[title],[placeholder],[aria-label]") || []) {
    for (const a of ["title", "placeholder", "aria-label"]) {
      const v = el.getAttribute(a);
      if (v && CAT_ZH[v.trim()]) el.setAttribute(a, v.replace(v.trim(), CAT_ZH[v.trim()]));
    }
  }
}

const _onLang = new Set();
export function setLangRerender(fn) {
  if (typeof fn === "function") _onLang.add(fn);
}

onLangChanged(() => {
  for (const fn of _onLang) {
    try { fn(); } catch (e) { console.warn("[XiaoHei.PromptPresets] 语言重刷失败", e); }
  }
}, { tag: "XiaoHei.PromptPresets", priority: 900 });
