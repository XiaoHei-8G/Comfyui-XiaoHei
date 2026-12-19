// 分辨率 小黑（XiaoHei）— 中英对照表。
// 契约串（tab id: preset/ratio/list、ratio_aspect 官方存档值、state key）不翻译。

import { currentLang } from "../xh_ui_kit.js";

export const I18N = {
  zh: {
    nodeTitle: "分辨率 小黑",

    // 页签
    tabPreset: "常用档",
    tabRatio: "比例×像素",
    tabList: "我的收藏",
    tabPresetTip: "常用档：点比例，再点常用精确尺寸",
    tabRatioTip: "比例×像素：按宽高比 × 百万像素计算，或手填宽高（支持算式）",
    tabListTip: "我的收藏：自己维护的一组常用尺寸（竖横翻转、星标推荐、对齐）",

    // 端口
    slotWidth: "宽",
    slotHeight: "高",

    // 常用档
    multiBadge: (n) => `${n}倍数`,
    multiBadgeUnaligned: "未对齐",
    multiTipLow: (w, h, n) => `${w}×${h}：宽高都是 ${n} 的倍数，低于 32 对齐（仍可直接选用）`,
    multiTipWeak: (w, h) => `${w}×${h}：不能被 8 整除，未对齐（仍可直接选用）`,
    multiTipOk: (w, h, n) => `${w}×${h}：宽高都是 ${n} 的倍数`,
    multiTipCap: (w, h, n) => `${w}×${h}：宽高都能被 ${n} 整除（对齐最高档 ${n}，更高也按 ${n} 显示）`,

    // 读数条胶片带
    snapSuffix: (n) => `${n} 倍数对齐`,
    listTag: (o) => (o === "landscape" ? "横版" : "竖版"),

    // 比例×像素
    aspect: "宽高比",
    mp: "百万像素",
    multiple: "倍数对齐",
    stepPrev: "上一个宽高比",
    stepNext: "下一个宽高比",
    aspectTip: "点左右箭头换宽高比（循环）；点中间展开全部 13 档",
    mpMinus: "减少 0.01 MP",
    mpPlus: "增加 0.01 MP",
    multMinus: "降低一档倍数对齐",
    multPlus: "提高一档倍数对齐",
    customW: "宽比",
    customH: "高比",
    customTipW: "自定义宽比（正数，例如 3）",
    customTipH: "自定义高比（正数，例如 7）",
    modeFormula: "按比例算",
    modeManual: "手填宽高",
    width: "宽",
    height: "高",
    mathTip: "支持算式：1024+128、512*2、(1024+128)/2",
    mpTip: "目标总像素（百万像素，0.1 ~ 100）；1.00 MP ≈ 1024×1024。超过 33MP 显存吃紧会提示。",
    multipleTip: "把结果对齐到这个数的整数倍（8 ~ 128，步进 4；点中间值展开全部 31 档）",
    overMP: "超33MP",
    notRatioFixed: "总面积固定，换比例自动重算",
    notRatioMath: "“手填宽高”里可直接输入 1024+128",
    notManualMath: "支持算式：1024+128、512*2",
    notManualSnap: (m) => `按对齐步长 ×${m} 取整，方向键可微调`,

    // 我的收藏
    listPortrait: "竖版",
    listLandscape: "横版",
    tallTip: "竖版：高 ≥ 宽",
    wideTip: "横版：宽 ≥ 高",
    listGearTip: "收藏设置 — 添加、删除、排序、推荐、对齐",
    listHint: (n) => `点齿轮管理收藏/对齐 · 星标 = 推荐`,
    recommended: "推荐尺寸",
    menuSettings: "收藏设置",

    // 收藏设置面板
    panelTitle: "收藏设置",
    add: "添加",
    addDup: "已在收藏中",
    addFull: (n) => `收藏已满（最多 ${n} 个）`,
    starOnTip: "已推荐 — 点击取消",
    starOffTip: "标记为推荐（节点上显示星标）",
    removeSize: "删除这个尺寸",
    keepOne: "至少保留一个尺寸",
    snapLabel: "把宽高对齐到倍数",
    snapOff: "关",
    snapBtnTip: (n) => `按最近的 ${n} 的倍数取整输出，不改收藏原值`,
    snapNoteOff: "关：按收藏里的原始宽高输出",
    snapNoteSame: (n) => `已开启：收藏里的尺寸本来就都是 ${n} 的倍数，输出不变`,
    snapNoteSome: (n, changed, total, ex) => `已开启：${total} 个尺寸里 ${changed} 个会就近取整（如 ${ex}）；只影响输出，不改收藏原值`,
    addCommon: "＋ 常用尺寸（512 到 2048）",
    done: "完成",
    addTipW: "宽度（像素）",
    addTipH: "高度（像素）",

    // 帮助
    helpTitle: "分辨率 小黑",
    helpTagline: "三个选尺寸的方式合到一个节点的三个页签里：常用档 / 比例×像素 / 我的收藏，输出统一 width / height。",
    helpTabsHeading: "三个页签",
    helpTabsDefs: [
      ["常用档", "点比例（1:1、16:9、9:16……），再点该比例下的 8 个常用精确尺寸。每行右侧是「对齐档」：宽高都能被 8 / 16 / 32 / 64 整除，最高只显示 64 倍数（如 2048×2048 显示 64 倍数、1280×720 显示 16 倍数）；低于 32 的会注明，仍可直接选用。"],
      ["比例×像素", "按「宽高比 × 百万像素」计算，换比例时总像素固定、清晰度不忽高忽低。三个参数都用官方同款步进器：宽高比左右箭头循环换档（点中间展开全部）、百万像素 − / + 每次 0.01 MP（两位小数，长按加速）、倍数对齐 − / + 按官方同款步进 8→128、每次 +4（共 31 档，点中间值可展开全部档位）。下方「手填宽高」可切到精确宽高输入（支持 1024+128、512*2 算式），按对齐倍数取整。比例支持官方 8 档 + 4:5 / 9:21 / 16:10 / 2:1 与自定义宽高比。"],
      ["我的收藏", "自己维护常用尺寸：齿轮里添加 / 删除 / 拖动排序 / 标星推荐 / 一键常用尺寸；节点上竖版、横版可随时翻转。对齐倍数 关 / 8 / 16 / 32 / 64 只把输出就近取整到该倍数，不改收藏原值；设置面板会列出「原值 → 取整后」并提示这次有几个尺寸会变，本身已对齐的尺寸不会变。最多 40 条。"],
    ],
    helpOutHeading: "输出",
    helpOutBody: "两个 INT：width（宽）、height（高）。当前激活哪个页签，就输出哪个页签选中的宽高；切换页签会立刻改变输出。",
    helpCompatHeading: "与旧节点的关系",
    helpCompatBody: "原来的「一键分辨率」「分辨率选择器」「尺寸清单」「拖拽定尺寸」已合并进本节点——其中「拖拽」页签因实际使用率低已移除，现在是常用档 / 比例×像素 / 我的收藏 三个页签，选尺寸够用；旧节点也已从节点库删除。旧工作流里的旧节点请删掉换成「分辨率 小黑」，在对应页签重选尺寸即可（旧存档若停在拖拽页签，会自动落到「比例×像素 · 手填宽高」并沿用原尺寸）。「尺寸建议」保持独立，和「按百万像素缩放」配合使用。",
    helpFooter: "状态随工作流保存与恢复；单节点最多 40 条自定义尺寸。",
  },
  en: {
    nodeTitle: "Resolution XiaoHei",

    tabPreset: "Presets",
    tabRatio: "Ratio×MP",
    tabList: "My Favorites",
    tabPresetTip: "Presets: pick a ratio, then a common exact size",
    tabRatioTip: "Ratio×MP: aspect ratio × megapixels, or manual W×H (math allowed)",
    tabListTip: "My Favorites: your own saved sizes (flip portrait/landscape, star, snap)",

    slotWidth: "width",
    slotHeight: "height",

    multiBadge: (n) => `${n}-align`,
    multiBadgeUnaligned: "Unaligned",
    multiTipLow: (w, h, n) => `${w}×${h}: both sides are multiples of ${n} only (below 32-align; still selectable)`,
    multiTipWeak: (w, h) => `${w}×${h}: not a multiple of 8 (unaligned; still selectable)`,
    multiTipOk: (w, h, n) => `${w}×${h}: both sides are multiples of ${n}`,
    multiTipCap: (w, h, n) => `${w}×${h}: both sides are multiples of ${n} (top tier ${n}; higher also shown as ${n})`,

    snapSuffix: (n) => `snap ×${n}`,
    listTag: (o) => (o === "landscape" ? "Landscape" : "Portrait"),

    aspect: "Aspect ratio",
    mp: "Megapixels",
    multiple: "Snap multiple",
    stepPrev: "Previous aspect ratio",
    stepNext: "Next aspect ratio",
    aspectTip: "Use the arrows to cycle ratios; click the value to open all 13 options",
    mpMinus: "Decrease by 0.01 MP",
    mpPlus: "Increase by 0.01 MP",
    multMinus: "Lower snap multiple",
    multPlus: "Higher snap multiple",
    customW: "W ratio",
    customH: "H ratio",
    customTipW: "Custom width ratio (positive number, e.g. 3)",
    customTipH: "Custom height ratio (positive number, e.g. 7)",
    modeFormula: "From ratio",
    modeManual: "Manual W×H",
    width: "W",
    height: "H",
    mathTip: "Math allowed: 1024+128, 512*2, (1024+128)/2",
    mpTip: "Target total pixels (megapixels, 0.1 ~ 100); 1.00 MP ≈ 1024×1024. Over 33MP is flagged.",
    multipleTip: "Round the result to a multiple of this number (8 to 128, step 4; click the value for all 31 options)",
    overMP: "Over 33MP",
    notRatioFixed: "Total pixels stay fixed when you change ratio",
    notRatioMath: "Switch to Manual W×H to type 1024+128",
    notManualMath: "Math allowed: 1024+128, 512*2",
    notManualSnap: (m) => `Snapped to ×${m}; arrow keys nudge`,

    listPortrait: "Portrait",
    listLandscape: "Landscape",
    tallTip: "Portrait: height ≥ width",
    wideTip: "Landscape: width ≥ height",
    listGearTip: "Favorites settings — add, remove, reorder, star, snap",
    listHint: (n) => `Gear: favorites, snap, star = recommended`,
    recommended: "Recommended",
    menuSettings: "Favorites settings",

    panelTitle: "Favorites settings",
    add: "Add",
    addDup: "Already in favorites",
    addFull: (n) => `Favorites list is full (max ${n})`,
    starOnTip: "Recommended — click to unmark",
    starOffTip: "Mark as recommended (shows a star on the node)",
    removeSize: "Remove this size",
    keepOne: "Keep at least one size",
    snapLabel: "Snap width and height to multiple of",
    snapOff: "Off",
    snapBtnTip: (n) => `Round output to the nearest multiple of ${n} (favorites unchanged)`,
    snapNoteOff: "Off: outputs the raw sizes saved in favorites",
    snapNoteSame: (n) => `On: favorites are already multiples of ${n}, output unchanged`,
    snapNoteSome: (n, changed, total, ex) => `On: ${changed} of ${total} sizes are rounded (e.g. ${ex}); output only, favorites stay as saved`,
    addCommon: "＋ Add common sizes (512 to 2048)",
    done: "Done",
    addTipW: "Width (pixels)",
    addTipH: "Height (pixels)",

    helpTitle: "Resolution Hub",
    helpTagline: "Three ways to pick a size in one node's three tabs: Presets / Ratio×MP / My Favorites, outputting width / height.",
    helpTabsHeading: "The three tabs",
    helpTabsDefs: [
      ["Presets", "Pick a ratio (1:1, 16:9, 9:16…) then one of its 8 common exact sizes. The badge on each row is its align tier: both sides divisible by 8 / 16 / 32 / 64, capped at 64 (2048×2048 shows 64-align, 1280×720 shows 16-align); rows below 32 are noted but remain selectable."],
      ["Ratio×MP", "Computes from aspect ratio × megapixels, keeping total pixels fixed when the ratio changes. All three use official-style steppers: ratio arrows cycle (click the value for all options), megapixels − / + steps by 0.01 MP (two decimals, hold to accelerate), snap multiple − / + steps 8→128 by 4 (31 levels, click the value for all options). Switch to Manual W×H for exact dimensions (math like 1024+128 or 512*2 allowed), snapped to the multiple. Supports the 8 official ratios + 4:5 / 9:21 / 16:10 / 2:1 and a custom ratio."],
      ["My Favorites", "Maintain your own sizes: add / remove / drag-reorder / star / add common sizes in the gear panel; flip portrait/landscape on the node. Snap off / 8 / 16 / 32 / 64 only rounds the output to the nearest multiple — saved favorites stay unchanged; the panel lists “original → snapped” and how many sizes change, so already-aligned sizes show no change. Up to 40 entries."],
    ],
    helpOutHeading: "Output",
    helpOutBody: "Two INTs: width and height. Whichever tab is active decides the output; switching tabs changes the output immediately.",
    helpCompatHeading: "Relation to the old nodes",
    helpCompatBody: "The old Resolution Quick, Resolution Selector, Sizes and Drag Resolution nodes are merged into this node's tabs — the Drag tab was removed since it saw little real use (Presets / Ratio×MP / My Favorites cover size picking), and the old nodes were removed from the node library. If an old workflow still contains one, delete it and replace it with Resolution Hub, then pick the size in the matching tab (an old save stuck on the Drag tab falls back to Ratio×MP · Manual W×H with the same dimensions). Resolution Suggest stays separate, paired with Resize Megapixels.",
    helpFooter: "State saves and restores with the workflow; up to 40 custom sizes per node.",
  },
};

export function t(key, ...args) {
  const table = I18N[currentLang()] || I18N.zh;
  const v = table[key] ?? I18N.zh[key] ?? key;
  return typeof v === "function" ? v(...args) : v;
}
