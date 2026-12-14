// 保存图片 —— 帮助文案。
//
// 内容在 i18n.mjs 的 `help` 里（中英两套），用 getter 透出去：帮助面板每次
// 打开现读，切语言后点「?」就是新语言。变量语法原样保留（那是契约）。

import { t } from "./i18n.mjs";

export const SAVE_IMAGE_HELP = {
  get title() { return t().help.title; },
  get tagline() { return t().help.tagline; },
  get sections() { return t().help.sections; },
  get footer() { return t().help.footer; },
};
