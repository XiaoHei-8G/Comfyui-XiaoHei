// 主体与背景 XiaoHei · 帮助（中文；英文原文见 help_i18n.mjs）。
import { currentLang, onLangChanged } from "../xh_ui_kit.js";
import { registerNodeHelp } from "../shared/help.mjs";
import { SUBJECT_BACKGROUND_HELP as EN } from "./help_i18n.mjs";

export const SUBJECT_BACKGROUND_HELP = {
  title: "主体与背景 XiaoHei",
  tagline: "主体和背景只写一次，同时喂给多个风格。",
  sections: [
    {
      heading: "它是干什么的",
      body:
        "两个文本框，各有一个输出。专为「提示词预设 XiaoHei」配套：把 subject 连到两个或更多提示词预设节点的 subject，background 连到 background，所有风格就共用同一段主体和背景。在这里改一次文字，全部跟着变。\n\n"
        + "两个输出都是纯文本，也能接进任意文本输入。",
    },
    {
      heading: "两个输入框",
      defs: [
        ["主体", "画面里有什么：窗台上的小橘猫、穿黄雨衣的老灯塔看守人。"],
        ["背景", "在哪里或纯色：雪林里、纯蓝背景。建议以 in / on / at 开头，提示词读起来更自然。可选：留空时由各风格自己决定纯色或贴合氛围的场景；主体已写地点时也不额外加背景。"],
      ],
      bullets: [
        "每个框上方三个按钮：复制文字、粘贴剪贴板内容（会替换原文字）、红叉清空。",
        "把节点拉大，两个输入框会一起变高。",
      ],
    },
    {
      heading: "对比风格，或混搭两种",
      body:
        "对比：把这个节点连进多个提示词预设节点，每个节点各挑一种风格，一次出多张对照图。\n\n"
        + "一张图里混搭两种风格：只需要一个提示词预设节点，点它上面的「+ 混搭第二种风格」即可。",
    },
  ],
};

export function installHelpI18n(classType) {
  const apply = (lang) => registerNodeHelp(classType, lang === "en" ? EN : SUBJECT_BACKGROUND_HELP);
  apply(currentLang());
  onLangChanged(apply, { tag: "XiaoHei.SubjectBackground.Help", priority: 950 });
}
