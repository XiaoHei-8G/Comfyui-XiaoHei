// XiaoHei · 放大编辑弹层（全家族共用）
// 作用：节点里那个小多行框点「放大」→ 弹一个居中的大窗口写长文本 → 实时回写。
//
// 为什么不直接调官方那个：
//   官方实现是打包产物里的 showTextEditor（static/assets/textareaFloor-*.js），
//   没有挂到 window.comfyAPI（那边只有老式 ComfyDialog），chunk 文件名带 hash，
//   硬 import 会随官方每次升级断链。所以自己画一份，视觉/快捷键对齐官方弹窗
//   （size lg · 可最大化 · 等宽字体 · Esc 关闭 · 底部字数）。
//
// 设计要点：
//   · 只做「显示 + 关闭 + 最大化」，业务一律走回调：readText / onEdit / onClose；
//   · 传 makeField 就能复用家族自己的输入框（标签提示词的 @高亮与补全照常工作）；
//   · 实时回写，关闭时再通知一次（调用方拿它落一条历史）；
//   · 遮罩 11900 < 标签补全浮层 12000，补全浮层不会被遮罩压住。
import { xhIconHTML } from "../xh_ui_kit.js";

const CSS_ID = "xh-text-editor-css";
const CSS = `
.xh-te-mask{position:fixed;inset:0;z-index:11900;background:rgba(0,0,0,.55);
  display:flex;align-items:center;justify-content:center;padding:20px}
.xh-te{display:flex;flex-direction:column;width:min(92vw,880px);height:min(82vh,720px);
  box-sizing:border-box;overflow:hidden;border-radius:10px;border:1px solid var(--border,#494a50);
  background:var(--background,#171718);color:var(--foreground,#fff);
  box-shadow:0 18px 60px rgba(0,0,0,.5);font:12px var(--font-family,sans-serif)}
.xh-te.max{width:calc(100vw - 16px);height:calc(100vh - 16px)}
.xh-te-h{display:flex;align-items:center;gap:8px;flex:0 0 auto;padding:7px 9px 7px 12px;
  border-bottom:1px solid var(--border,#494a50);background:var(--secondary,#262729)}
.xh-te-t{min-width:0;font-size:12.5px;font-weight:600;white-space:nowrap;
  overflow:hidden;text-overflow:ellipsis}
.xh-te-a{display:flex;gap:4px;flex:none;margin-left:auto}
.xh-te-b{width:22px;height:22px;display:inline-flex;align-items:center;justify-content:center;
  padding:0;cursor:pointer;border-radius:5px;border:1px solid transparent;
  background:transparent;color:var(--foreground,#fff)}
.xh-te-b:hover{background:color-mix(in srgb,var(--foreground,#fff) 12%,transparent);
  border-color:var(--border,#494a50)}
.xh-te-body{display:flex;flex:1 1 auto;min-height:0;padding:10px 12px}
.xh-te-body > *{flex:1 1 auto;min-width:0;min-height:0}
.xh-te-body .xh-tag-wrap{height:100%;min-height:0}
/* 弹窗里没有右上角放大按钮，右侧不必再给它留 24px 避让位 */
.xh-te-body .xh-tag-wrap .xh-tag-back,
.xh-te-body .xh-tag-wrap .xh-tag-ta{padding-right:10px}
.xh-te-f{display:flex;align-items:center;gap:8px;flex:0 0 auto;padding:6px 12px;
  border-top:1px solid var(--border,#494a50);font-size:11px;opacity:.6}
.xh-te-f .n{font-variant-numeric:tabular-nums}
.xh-te-f .k{margin-left:auto;white-space:nowrap}
.xh-te-ta{display:block;width:100%;height:100%;box-sizing:border-box;resize:none;
  padding:8px 10px;border-radius:5px;border:1px solid var(--border,#494a50);
  background:var(--secondary,#262729);color:var(--foreground,#fff);outline:none;
  font:12px/1.55 var(--font-family,monospace)}
.xh-te-ta:focus{border-color:var(--xh-primary,#E8A33C)}
`;
function injectCSS() {
  if (document.getElementById(CSS_ID)) return;
  const s = document.createElement("style"); s.id = CSS_ID; s.textContent = CSS;
  document.head.appendChild(s);
}
const L = (zh, en) => (window.XH_LANG === "en" ? en : zh);

/** 没传 makeField 时的兜底：一个朴素 textarea，行为跟弹层其余部分一致。 */
function defaultField(onChange) {
  const root = document.createElement("div");
  root.style.cssText = "display:flex;flex:1 1 auto;min-height:0";
  const ta = document.createElement("textarea");
  ta.className = "xh-te-ta";
  ta.spellcheck = false;
  ta.addEventListener("input", () => onChange?.(ta.value));
  root.appendChild(ta);
  return {
    root, ta,
    getValue: () => ta.value,
    setValue: (v) => { ta.value = typeof v === "string" ? v : ""; },
    destroy: () => root.remove(),
  };
}

let _open = null;

/** 有没有弹窗开着（同一时间只允许一个）。 */
export function xhTextEditorOpen() { return !!_open; }

/** 强制关掉（节点被删时用，不走 onClose 的历史落盘也可以）。 */
export function closeXhTextEditor(silent = false) {
  const o = _open;
  if (!o) return;
  _open = null;
  if (o.onKey) { try { window.removeEventListener("keydown", o.onKey, true); } catch { /* 已移除 */ } }
  let text = "";
  try { text = o.field?.getValue?.() ?? ""; } catch { /* 取不到就当空 */ }
  try { o.field?.destroy?.(); } catch { /* 已经没了 */ }
  try { o.mask.remove(); } catch { /* 同上 */ }
  if (!silent) { try { o.onClose?.(text); } catch (e) { console.error("[XiaoHei] 放大编辑关闭回调出错：", e); } }
}

/**
 * 打开放大编辑窗。
 * @param {object} opts
 * @param {string} opts.nodeTitle  节点显示名（标题左半）
 * @param {string} [opts.label]    输入名（标题右半，可空）
 * @param {() => string} opts.readText  当前文本
 * @param {(text:string) => void} [opts.onEdit]  每次改动即时回调
 * @param {(text:string) => void} [opts.onClose] 关闭时回调一次（落历史用）
 * @param {(onChange:(t:string)=>void) => object} [opts.makeField] 自定义输入框工厂
 */
export function openXhTextEditor(opts = {}) {
  injectCSS();
  closeXhTextEditor(true);          // 已经开着的先静默关掉，免得叠两层
  const { nodeTitle = "", label = "", readText, onEdit, onClose, makeField } = opts;

  const mask = document.createElement("div"); mask.className = "xh-te-mask";
  const panel = document.createElement("div"); panel.className = "xh-te";
  const head = document.createElement("div"); head.className = "xh-te-h";
  const ttl = document.createElement("div"); ttl.className = "xh-te-t";
  ttl.textContent = label ? `${nodeTitle} · ${label}` : nodeTitle;
  if (ttl.textContent) ttl.title = ttl.textContent;

  const acts = document.createElement("div"); acts.className = "xh-te-a";
  const maxBtn = document.createElement("button");
  maxBtn.type = "button"; maxBtn.className = "xh-te-b";
  maxBtn.innerHTML = xhIconHTML("maximize", { size: 13, color: "current" });
  maxBtn.title = L("最大化 / 还原", "Maximize / restore");
  const closeBtn = document.createElement("button");
  closeBtn.type = "button"; closeBtn.className = "xh-te-b";
  closeBtn.innerHTML = xhIconHTML("x", { size: 13, color: "current" });
  closeBtn.title = L("关闭（Esc）", "Close (Esc)");
  acts.append(maxBtn, closeBtn);
  head.append(ttl, acts);

  const body = document.createElement("div"); body.className = "xh-te-body";
  const foot = document.createElement("div"); foot.className = "xh-te-f";
  const count = document.createElement("span"); count.className = "n";
  const hint = document.createElement("span"); hint.className = "k";
  hint.textContent = L("Esc 关闭 · 关闭时记一条历史", "Esc to close · history is saved on close");
  foot.append(count, hint);

  const field = (typeof makeField === "function" ? makeField : defaultField)((text) => {
    paintCount();
    try { onEdit?.(text); } catch (e) { console.error("[XiaoHei] 放大编辑回写出错：", e); }
  });
  body.appendChild(field.root);

  function paintCount() {
    let n = 0;
    try { n = String(field.getValue() ?? "").length; } catch { n = 0; }
    count.textContent = L(`${n} 字`, `${n} chars`);
  }

  panel.append(head, body, foot);
  mask.appendChild(panel);

  const close = () => closeXhTextEditor();
  closeBtn.addEventListener("click", close);
  maxBtn.addEventListener("click", () => panel.classList.toggle("max"));
  // 点遮罩空白关掉；点面板内部不关（否则拖动选中文字松手到外面就没了）
  mask.addEventListener("pointerdown", (e) => { if (e.target === mask) close(); });

  const onKey = (e) => {
    if (e.key !== "Escape" || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault(); e.stopPropagation();
    close();
  };

  document.body.appendChild(mask);
  // 初始化内容要在挂进 DOM 之后：高亮层的 syncColumns() 要量真实宽度
  const init = typeof readText === "function" ? readText() : "";
  try { field.setValue(init); } catch { /* 工厂没实现就跳过 */ }
  paintCount();

  _open = { mask, field, onClose, onKey };
  window.addEventListener("keydown", onKey, true);

  // 焦点交给输入框，光标落到末尾，接着写不用再点一下
  queueMicrotask(() => {
    try {
      const ta = field.ta;
      if (ta) { ta.focus(); const n = ta.value.length; ta.setSelectionRange(n, n); }
    } catch { /* 焦点抢不到不影响内容 */ }
  });

  return close;
}
