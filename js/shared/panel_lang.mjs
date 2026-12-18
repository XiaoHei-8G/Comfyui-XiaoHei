//  XiaoHei · 面板中英双语的公共底座（2026-12-17）
//
//  解决什么：设置面板里的「中 / EN」以前只切了设置面板自己，模型管理器 /
//  工作流浏览器 / 小黑帮助三个面板仍写死中文。这个模块给三处共用一套：
//    ① 读同一个真源：window.XH_LANG（访问器由 xh_ui_kit.ensureLangBridge 装）→ localStorage xh_node_lang
//    ② 字典翻译：中文原文 → 英文（查不到就原样返回，绝不吞字）
//    ③ DOM 自动翻译：给一个面板根节点，把里面所有中文文本节点 / title / placeholder /
//       aria-label 自动换成英文，并记住「中文原文」⇒ 切回中文能原样还原、不丢动态内容。
//       用 MutationObserver 跟随后续 innerHTML / textContent 的增量渲染，不用每个 render 都手写翻译。
//    ④ 切语言事件：onPanelLang(fn) 监听 `xh:lang-changed`（并顺手保证语言桥已装）。
//
//  注意：写进 DOM 的源码尽量保持中文原文（模板照旧写中文），由这里统一翻；
//  只有「弹到 body 上、不在观察范围内」的临时元素（toast / 确认框 / 右键菜单）才显式 tr()。

import { ensureLangBridge } from "../xh_ui_kit.js";

/** 当前面板语言："zh" | "en"（与设置面板 spLang() 同一判据）。 */
export function panelLang() {
  try {
    const l = window.XH_LANG || localStorage.getItem("xh_node_lang") || "zh";
    return l === "en" ? "en" : "zh";
  } catch (e) { return "zh"; }
}

/** 调用处临时取词：pt("中文", "English")。 */
export function pt(zh, en) { return panelLang() === "en" ? en : zh; }

/**
 * 造一个翻译函数 tr(zhText)。
 * @param {Object} dict   精确对照表：{ "中文原文": "English" }
 * @param {Array}  rules  兜底规则：[RegExp, "替换 $1"] 或 [RegExp, (s, match) => 结果]
 * 顺序：空/非英文模式 → 原文；精确命中 dict；逐条 rules（test → replace / fn）；原文。
 * 文本节点带首尾空白/换行时：先精确查、再用 trim 后的核心查 dict（保留首尾空白）。
 */
export function makeTr(dict, rules) {
  const has = Object.prototype.hasOwnProperty;
  const list = (rules || []).map((r) => {
    const [re, rep] = r;
    return [re instanceof RegExp ? re : new RegExp(re), rep];
  });
  const find = (s) => {
    if (!s) return undefined;
    if (has.call(dict, s)) return dict[s];
    for (const [re, rep] of list) {
      if (re.global) re.lastIndex = 0;
      if (!re.test(s)) continue;
      if (re.global) re.lastIndex = 0;
      if (typeof rep === "function") {
        const m = s.match(re);
        if (m) { const r = rep(s, m); if (r !== undefined) return r; }
        continue;
      }
      return re.global ? s.replace(re, rep) : s.replace(re, rep);
    }
    return undefined;
  };
  return function tr(src) {
    const s = src == null ? "" : String(src);
    if (!s) return s;
    if (panelLang() !== "en") return s;
    let out = find(s);
    if (out !== undefined) return out;
    let core = "";
    try { core = s.trim(); } catch (e) { core = s; }
    if (core && core !== s) {
      out = find(core);
      if (out !== undefined) return s.replace(core, out);
    }
    // 文本节点常被拆成「A · <span>B</span>」：把末尾的 › / · 分隔符暂存，译完再拼回
    if (core) {
      const m = /^(.*?)(\s*[·›]\s*)$/.exec(core);
      if (m && m[1]) {
        out = find(m[1].trim());
        if (out !== undefined) return s.replace(core, out + m[2]);
      }
    }
    return s;
  };
}

// ---- DOM 自动翻译 ---------------------------------------------------------
const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "TEXTAREA", "INPUT", "CODE", "PRE"]);
const ATTRS = ["title", "placeholder", "aria-label", "alt"];
const textRec = new WeakMap();   // Text -> { src, out }
const attrRec = new WeakMap();   // Element -> { attr: { src, out } }

function trTextNode(node, tr) {
  const cur = node.nodeValue;
  if (cur == null) return;
  let r = textRec.get(node);
  // 脚本改了文字（cur !== 上次写出去的值）⇒ 以当前值为新原文
  if (!r || cur !== r.out) { r = { src: cur, out: cur }; textRec.set(node, r); }
  const next = tr(r.src);
  if (next !== cur) {
    node.nodeValue = next;
    r.out = next;
  } else {
    r.out = cur;
  }
}

function trAttr(el, attr, tr) {
  if (!el || !el.hasAttribute || !el.hasAttribute(attr)) return;
  const cur = el.getAttribute(attr);
  let recs = attrRec.get(el);
  if (!recs) { recs = {}; attrRec.set(el, recs); }
  let r = recs[attr];
  if (!r || cur !== r.out) { r = { src: cur, out: cur }; recs[attr] = r; }
  const next = tr(r.src);
  if (next !== cur) el.setAttribute(attr, next);
  r.out = next;
}

function skipEl(el) {
  if (!el || el.nodeType !== 1) return false;
  if (SKIP_TAGS.has(el.tagName)) return true;
  try { if (el.dataset && el.dataset.xhNoI18n === "1") return true; } catch (e) {}
  return false;
}

/** 把 root 子树里所有中文 UI 文案按 tr 翻成当前语言（或还原中文原文）。 */
export function localizeTree(root, tr) {
  if (!root) return;
  const walk = (node) => {
    if (node.nodeType === 3) { trTextNode(node, tr); return; }
    if (node.nodeType === 11) { for (let c = node.firstChild; c; c = c.nextSibling) walk(c); return; }
    if (node.nodeType !== 1) return;
    //  属性（placeholder / title / aria-label / alt）先翻：INPUT / TEXTAREA 只跳过子节点，不跳过自身属性。
    for (const a of ATTRS) {
      if (node.hasAttribute && node.hasAttribute(a)) trAttr(node, a, tr);
    }
    if (skipEl(node)) return;
    for (let c = node.firstChild; c; c = c.nextSibling) walk(c);
  };
  walk(root);
}

/** 挂上自动翻译 + MutationObserver；返回 observer（一般不用手动断开，面板根节点常驻）。 */
export function observeI18n(root, tr) {
  if (!root) return null;
  localizeTree(root, tr);
  const mo = new MutationObserver((muts) => {
    for (const m of muts) {
      if (m.type === "childList") {
        for (const n of m.addedNodes) localizeTree(n, tr);
      } else if (m.type === "characterData") {
        trTextNode(m.target, tr);
      } else if (m.type === "attributes") {
        if (ATTRS.indexOf(m.attributeName) >= 0) trAttr(m.target, m.attributeName, tr);
      }
    }
  });
  mo.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  try { ensureLangBridge(); } catch (e) {}
  return mo;
}

/** 订阅语言切换（并保证语言桥已装）；返回取消函数。 */
export function onPanelLang(fn) {
  try { ensureLangBridge(); } catch (e) {}
  const h = () => {
    try { fn(panelLang()); }
    catch (e) { console.warn("[XiaoHei] panel lang handler failed:", e); }
  };
  window.addEventListener("xh:lang-changed", h);
  return () => window.removeEventListener("xh:lang-changed", h);
}
