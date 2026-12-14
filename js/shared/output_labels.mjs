// 输出端口显示名 —— 跟着家族语言按钮走
//
// 后端的 RETURN_NAMES 是**英文契约**（家族统一：image / mask / width / height …），
// 中文界面靠这一层覆盖 node.outputs[i].name。
//
// 三件事都要处理：
//   ① 新建节点 —— nodeCreated 时钉一次；
//   ② 老工作流 —— JSON 里存着当年的 outputs，LGraphNode.configure 会把它
//      盖回来，所以 onConfigure 之后要再钉一次；
//   ③ 切语言 —— onLangChanged 时再钉一次（各节点自己挂）。
//
// 只改显示用的 name。连线按序号配对（links 存 slot index），改名不动任何连线。

import { currentLang } from "../xh_ui_kit.js";

const LABELS = {
  XHLoadImage: {
    zh: ["图片", "遮罩", "输出宽", "输出高", "文件名", "原始宽", "原始高"],
    en: ["image", "mask", "width", "height", "filename", "original_width", "original_height"],
  },
  XHLoadImageMini: {
    zh: ["图片", "图片信息"],
    en: ["image", "image_info"],
  },
  XHLoadImageWithMask: {
    zh: ["图片", "遮罩"],
    en: ["image", "mask"],
  },
};

export function xhLabelOutputs(node) {
  if (!node) return;
  const pack = LABELS[node.comfyClass || node.type];
  if (!pack) return;
  const names = currentLang() === "zh" ? pack.zh : pack.en;
  const outs = node.outputs || [];
  let changed = false;
  for (let i = 0; i < outs.length && i < names.length; i++) {
    const o = outs[i];
    if (!o || o.name === names[i]) continue;
    o.name = names[i];
    changed = true;
  }
  if (changed) node.setDirtyCanvas?.(true, true);
}
