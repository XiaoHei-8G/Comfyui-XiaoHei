// 多路开关（XiaoHei）— 家族规范化：显示文案中英对照表。
// 1:1 复刻自 Pixaroma Switch 的行列表界面（原版硬编码英文），这里接家族语言桥。
// 契约串（class_type XHSwitch、state 属性 xhSwitchState、隐藏输入 XHSwitchState、
// 行控件名 xhsw_row_N、输入名 input_N）一律不翻译，只换显示层。

import { currentLang } from "../xh_ui_kit.js";

export const I18N = {
  zh: {
    // 节点面（core / render / vue_list / editor）
    inputN: (n) => `输入 ${n}`,
    empty: "(空)",
    placeholderName: "名字",
    labelFallback: "标签…",
    nameTip: "给这一路起个名字（不填就显示线的类型）",
    rowTip: "点这一行：把这一路的值送出去（点名字框是改名）",
    editorPlaceholder: "标签",
    slotOutput: "输出",
    menuTitle: "多路开关",
    helpTitle: "多路开关",
    helpTagline: "接进来几路线，挑一路原样送出去。",
    helpWhatHeading: "它能做什么",
    helpWhatBody: "把一个节点接进来的很多路输入，按你点中的那一行，只把这一路的值原样送到输出口。" +
      "什么线都能接：模型、CLIP、图像、文字、音频……",
    helpUseHeading: "怎么用",
    helpUseBody: "把各路接进节点左边的输入口。点某一行（或那一行右边的小开关）把它设为「当前激活」，" +
      "这一路的值就流出去；同一时间只有一行是激活的。亮起的那一行就是现在生效的那一路。",
    helpGrowHeading: "自动长行与改名",
    helpGrowBody: "接一根线，底部自动多出一行空位等着下一根线；拔掉一根线，对应那一行收起（后面的行自动往前补）。" +
      "每行可以双击改名，也可以直接点行里的名字框输入 —— 名字跟着工作流一起保存。",
    helpLazyHeading: "没被选中的路不会运行",
    helpLazyBody: "只有激活的那一行会被执行，其余分支直接跳过：不会多花时间，就算别的分支缺少模型也不会报错。" +
      "如果激活的那一行没接线，运行时会提示「当前激活的那一行没有接线」。",
    helpFooter: (n) => `最多接 ${n} 路。`,
    // 输出类型显示（跟随激活行的上游类型，无需翻译）
  },
  en: {
    inputN: (n) => `input ${n}`,
    empty: "(empty)",
    placeholderName: "name",
    labelFallback: "Label...",
    nameTip: "Type a name to label this input (defaults to its type)",
    rowTip: "Click to route this input through (the name field renames it)",
    editorPlaceholder: "Label",
    slotOutput: "output",
    menuTitle: "Multi-Way Switch",
    helpTitle: "Multi-Way Switch",
    helpTagline: "Wire several inputs, pick one, and pass it straight through.",
    helpWhatHeading: "What it does",
    helpWhatBody: "Wires any number of inputs into the node and passes the value of the row you pick " +
      "straight through to the output, unchanged. Works with any wire type: MODEL, CLIP, IMAGE, STRING, AUDIO...",
    helpUseHeading: "How to use it",
    helpUseBody: "Wire your sources into the inputs on the left. Click a row (or its toggle) to make it the active " +
      "one - that row's value flows out. Only one row is active at a time, and the lit row is the one in effect.",
    helpGrowHeading: "Growing rows and renaming",
    helpGrowBody: "Connect a wire and an empty trailing row appears for the next one. Disconnect a wire and its row " +
      "is removed (rows below shift up). Double-click a row to rename it, or just type in the name field - names " +
      "are saved with the workflow.",
    helpLazyHeading: "Unselected branches do not run",
    helpLazyBody: "Only the active row's branch is evaluated; the rest are skipped. That saves time and means a " +
      "missing model in a branch you are not using cannot fail the run. If the active row has no wire, the run " +
      "stops with a clear message saying the active row is not connected.",
    helpFooter: (n) => `Up to ${n} inputs.`,
  },
};

export function t(key, ...args) {
  const table = I18N[currentLang()] || I18N.zh;
  const v = table[key] ?? I18N.zh[key] ?? key;
  return typeof v === "function" ? v(...args) : v;
}
