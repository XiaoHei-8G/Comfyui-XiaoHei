// 加载图片 —— 帮助文案。
//
// 内容本身在 i18n.mjs 的 `help` 里（中英两套）。这里用 getter 透出去：
// 帮助面板每次打开都会现读一遍，所以切了语言再点「?」就是新语言。
// 参数说明讲效果，选项值（max_mp / center / png …）是工作流契约，不翻。

import { t } from "./i18n.mjs";

export const LOAD_IMAGE_HELP = {
  get title() { return t().help.title; },
  get tagline() { return t().help.tagline; },
  get sections() { return t().help.sections; },
  get footer() { return t().help.footer; },
};
