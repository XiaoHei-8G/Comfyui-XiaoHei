// 家族共享：DOM 文案的「跟着语言切换走」钩子
//
// 为什么要有它：家族的语言按钮（xh_ui_kit.js 的 currentLang / onLangChanged）
// 一切换，节点上所有写死的字都得跟着换。逐个元素手写 refresh 很容易漏，
// 所以这里把「元素 → 取值函数」登记下来，切语言时遍历子树统一重刷一次：
// 不重建 DOM、不丢焦点、不打断正在输入的输入框。
//
// 用法：
//   import { xhI18n } from "../shared/i18n_dom.mjs";
//   xhI18n(el("div", "cls"), () => t().someKey);              // 写 textContent
//   xhI18n(btn, () => t().btnTip, "title");                   // 写任意属性
//   xhI18n(input, () => t().ph, "placeholder");
//   xhI18n(box, () => `<b>${t().x}</b>`, "html");             // 需要图标时用 html
//
// 切语言时由各模块调一次 xhApplyI18n(node._xxxRoot)。

const registry = new WeakMap();

function write(el, attr, value) {
  if (value == null) return;
  if (attr === "text") el.textContent = value;
  else if (attr === "html") el.innerHTML = value;
  else el.setAttribute(attr, value);
}

export function xhI18n(el, getter, attr = "text") {
  if (!el || typeof getter !== "function") return el;
  let list = registry.get(el);
  if (!list) {
    list = [];
    registry.set(el, list);
  }
  const hit = list.find((r) => r.attr === attr);
  if (hit) hit.getter = getter;
  else list.push({ attr, getter });
  write(el, attr, getter());
  return el;
}

export function xhApplyI18n(root) {
  if (!root) return;
  const walk = (el) => {
    const list = registry.get(el);
    if (list) for (const r of list) write(el, r.attr, r.getter());
    for (const c of el.children) walk(c);
  };
  walk(root);
}
