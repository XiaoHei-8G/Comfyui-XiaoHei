// 轻量加载图片 XiaoHei — 显示文案中英对照
//
// 复用「加载图片」那张表（占位、模式名、报错、算法名都在那儿），这里只补
// 这个节点自己的几条：按钮、齿轮、标题。
//
// 契约串不翻：class_type XHLoadImageMini、隐藏输入 LoadImageMiniState、
// 状态属性 loadImagePixState、mode 取值。

import { I18N as BASE } from "../xh_load_image/i18n.mjs";
import { currentLang } from "../xh_ui_kit.js";

const EXTRA = {
  zh: {
    upload: "上传",
    pasteTip: "从剪贴板粘贴（Ctrl+V）",
    gearTip: "尺寸与设置",
    prevTip: "上一张（PageUp）",
    nextTip: "下一张（PageDown）",
    gearTitle: "轻量加载图片",
    gearPanelTitle: "轻量加载图片设置",
    close: "关闭",
    done: "完成",
    // ── 帮助面板 ──
    help: {
      title: "轻量加载图片 XiaoHei",
      tagline: "节点表面只有一张图和一颗齿轮，缩放全收进设置面板。",
      sections: [
        {
          heading: "它做什么",
          body:
            "精简版的加载图片。上传、拖入、粘贴、下拉选文件都在；缩放套件和「加载图片」完全一样，只是收进齿轮面板，节点上保持干净。\n\n" +
            "只输出图片和一个小小的信息包（宽、高、文件名这些）。",
        },
        {
          heading: "齿轮里有什么",
          defs: [
            ["最大百万像素", "限制总像素量，超了等比缩下来。"],
            ["最长边", "把长边顶到指定像素，另一边跟着等比。"],
            ["按比例", "整张图乘一个倍数。"],
            ["装进框内", "缩到整张图都放进 宽×高，不裁剪。"],
            ["裁切填满", "缩放到正好铺满 宽×高，多出来的裁掉，锚点决定留哪边。"],
            ["匹配比例", "把图裁 / 补成目标宽高比。"],
            ["文件夹", "在这里加自己的图片文件夹，和 input 并排显示。"],
          ],
        },
        {
          heading: "用法",
          bullets: [
            "想快速换图：把文件拖到节点上，或者 Ctrl+V 粘贴。",
            "遮罩编辑器照常可用，画完的遮罩从 mask 输出。",
            "需要多帧、透明通道之外的花样，换回完整版「加载图片」。",
          ],
        },
      ],
      footer: "为什么是轻量：节点上只留最常动的图和按钮，参数不抢地方。",
    },
  },
  en: {
    upload: "Upload",
    pasteTip: "Paste from the clipboard (Ctrl+V)",
    gearTip: "Size & settings",
    prevTip: "Previous (PageUp)",
    nextTip: "Next (PageDown)",
    gearTitle: "Load Image Mini",
    gearPanelTitle: "Load Image Mini settings",
    close: "Close",
    done: "Done",
    help: {
      title: "Load Image Mini XiaoHei",
      tagline: "One picture and one gear on the face; every resize control lives in the settings panel.",
      sections: [
        {
          heading: "What it does",
          body:
            "The slim version of Load Image. Upload, drop, paste and the file dropdown are all here; the resize kit is identical to Load Image's, just tucked into the gear panel so the face stays clean.\n\n" +
            "It outputs the picture and one small info bundle (width, height, filename and so on).",
        },
        {
          heading: "What is behind the gear",
          defs: [
            ["Max megapixels", "Caps the total pixel count; anything over is scaled down proportionally."],
            ["Longest side", "Pushes the longest side to this many pixels; the other side follows."],
            ["Scale by", "Multiplies the whole picture by one factor."],
            ["Fit inside", "Shrinks until the whole picture fits inside W×H, no cropping."],
            ["Crop to fill", "Scales to exactly fill W×H and trims the excess; the anchor decides which part stays."],
            ["Match ratio", "Crops / pads to the target aspect ratio."],
            ["Folder", "Add your own picture folders here; they show up next to input."],
          ],
        },
        {
          heading: "How to use",
          bullets: [
            "To swap pictures fast: drop a file on the node, or press Ctrl+V.",
            "Mask Editor works as usual; the mask you paint comes out of mask.",
            "Need multi-frame or anything beyond transparency? Switch to the full Load Image.",
          ],
        },
      ],
      footer: "Why it is slim: only the picture and the buttons you touch all the time stay on the face - the parameters get out of the way.",
    },
  },
};

export function t() {
  const lang = currentLang() === "zh" ? "zh" : "en";
  return { ...BASE[lang], ...EXTRA[lang] };
}
