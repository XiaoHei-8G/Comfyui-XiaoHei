// XiaoHei-标签提示词 · 节点前端
// 1:1 学 ComfyUI-Pixaroma / js/prompt/index.js（MIT）的四件事：
//   ① addDOMWidget 挂一整块 DOM（透明 textarea + 高亮层 + 按钮排）；
//   ② 状态存 node.properties.tagPromptState，不进 widgets_values；
//   ③ 齿轮 / 标签库 / 预览都作用在当前节点上，库靠打开时传入的回调写回；
//   ④ 包装 app.graphToPrompt，点「运行」那一刻才把 @/*/# 展开并塞进隐藏输入。
import { app } from "../../../scripts/app.js";
import { xhIconHTML, isSizeLike, onLangChanged } from "../xh_ui_kit.js";
import { applyAdaptiveCanvasOnly, isVueNodes } from "../shared/nodes2.mjs";
import { installResizeFloor } from "../shared/resize_floor.mjs";
import { installNativeTextMenu } from "../shared/native_text_menu.mjs";
import { installFamilyButtonPress } from "../shared/button_press.mjs";
import { exposePromptWidget } from "../shared/prompt_assistant_compat.mjs";
import { registerNodeSettings } from "../shared/node_settings.mjs";
import { createTagField } from "./field.mjs";
import { openTagEditor } from "./editor.mjs";
import { openTagSettings, closeTagSettingsFor, readState, writeState, getDefaultOrder } from "./settings.mjs";
import { createTagHistory, ensureHistoryUid } from "./history.mjs";
import { openHistoryPanel, closeHistoryPanel, historyOpenFor } from "./history_panel.mjs";
import { openXhTextEditor, closeXhTextEditor, xhTextEditorOpen } from "../shared/xh_text_editor.mjs";
import { injectXhFx, setXhFx } from "../shared/xh_fx.mjs";
import { previewExpand, runExpand, hasTokens } from "./expand.mjs";
import { subscribe, reloadLibrary, flushLibrary } from "./library.mjs";

const CLASS = "XH_TagPrompt";
const CSS_ID = "xh-tag-prompt-css";
// 尺寸规矩（1:1 学 Pixaroma js/prompt/index.js）：
//   · 根节点必须 width/height:100%，否则前端把 DOM widget 容器撑高时，我们的内容还是原来那点高；
//   · 输入框 / 预览用 flex:1 吃掉多出来的高度，按钮排与脚注 flex:0 0 auto 永远贴着底；
//   · addDOMWidget 只给「最小高度」，绝不写死 computeSize（家族 lockDomWidgetHeight 是给
//     固定高度按钮控件用的，套到这里就会把节点拉高出来的空间全部空着 —— 2026-11-12 事故）。
const DEFAULT_W = 470, DEFAULT_H = 260;
const MIN_W = 440, MIN_H = 210, WIDGET_MIN_H = 200;
const CSS = `
.xh-tp{display:flex;flex-direction:column;gap:7px;padding:8px 10px;box-sizing:border-box;
  width:100%;height:100%;min-height:0;overflow:hidden;
  color:var(--foreground,#fff);font:12px var(--font-family,sans-serif)}
.xh-tp > .xh-tag-wrap{flex:2 1 0;min-height:96px}
.xh-tp-bar{display:flex;gap:5px;flex-wrap:wrap;align-items:center;flex:0 0 auto}
.xh-tp-btn{background:var(--secondary,#262729);color:var(--foreground,#fff);
  border:1px solid var(--border,#494a50);border-radius:5px;padding:5px 9px;font-size:11.5px;cursor:pointer}
.xh-tp-btn:hover{border-color:var(--xh-primary,#E8A33C)}
.xh-tp-btn.on{background:var(--xh-primary,#E8A33C);border-color:var(--xh-primary,#E8A33C);
  color:var(--background,#171718);font-weight:600}
.xh-tp-btn.gear,.xh-tp-btn.ico{width:30px;height:28px;display:inline-flex;align-items:center;
  justify-content:center;padding:0}
/* 没东西可退时变灰，且 hover 不再亮边（2026-12-11 撤销/重做） */
.xh-tp-btn:disabled{opacity:.34;cursor:default}
.xh-tp-btn:disabled:hover{border-color:var(--border,#494a50)}
/* 按钮按用途分组：一道 1px 竖线比拉大间距省地方，也不会在换行时断成两截 */
.xh-tp-sep{flex:none;width:1px;height:16px;background:var(--border,#494a50);margin:0 2px;opacity:.8}
.xh-tp-btn.push{margin-left:auto}
.xh-tp-prev{display:none;flex:1 1 0;min-height:30px;
  background:var(--secondary,#262729);border:1px solid var(--border,#494a50);
  border-radius:5px;padding:7px 9px;font-size:11.5px;white-space:pre-wrap;overflow-wrap:break-word;
  overflow:auto;opacity:.9}
.xh-tp-prev.on{display:block}
.xh-tp-prev .lab{display:block;opacity:.6;font-size:11px;margin-bottom:4px}
.xh-tp-foot{font-size:11px;opacity:.55;flex:0 0 auto}
.xh-tp-foot.warn{color:var(--xh-primary,#E8A33C);opacity:.95}
/* 输入框右上角的「放大」：常显但很淡，鼠标移上去才亮（2026-12-11 用户拍板） */
.xh-tag-exp{position:absolute;top:4px;right:4px;z-index:3;width:18px;height:18px;
  display:inline-flex;align-items:center;justify-content:center;padding:0;cursor:pointer;
  border-radius:4px;border:1px solid transparent;background:transparent;
  color:var(--foreground,#fff);opacity:.45;transition:opacity .12s,border-color .12s,background .12s}
.xh-tag-exp:hover{opacity:.95;border-color:var(--border,#494a50);
  background:color-mix(in srgb,var(--foreground,#fff) 10%,transparent)}
.xh-tag-exp:active{opacity:1}
`;
function injectCSS() {
  injectXhFx();                     // 家族统一动效（转圈 / 扫光），幂等
  if (document.getElementById(CSS_ID)) return;
  const s = document.createElement("style"); s.id = CSS_ID; s.textContent = CSS;
  document.head.appendChild(s);
}
function btn(label, title) {
  const b = document.createElement("button");
  b.type = "button"; b.className = "xh-tp-btn"; b.textContent = label; b.title = title;
  return b;
}
// 🔴 按钮文案走家族语言中枢（2026-11-21 用户拍板）：「替换」实为读剪贴板写入 ⇒ 改名「粘贴」。
//    这几个按钮以前硬编码中文，切英文纹丝不动 —— 与局部重绘同一个病根，这里一并根治。
const BTN_LANG = {
  undo:  { zh: ["", "撤销上一步（Ctrl+Z）"], en: ["", "Undo the last change (Ctrl+Z)"] },
  redo:  { zh: ["", "重做刚撤销的一步（Ctrl+Y）"], en: ["", "Redo the step you just undid (Ctrl+Y)"] },
  hist:  { zh: ["", "历史记录：点任意一条回到那一版"], en: ["", "History: click a version to restore it"] },
  copy:  { zh: ["复制", "把整个提示词复制到剪贴板"], en: ["Copy", "Copy the whole prompt to the clipboard"] },
  paste: { zh: ["粘贴", "用剪贴板里的文字覆盖整个提示词"], en: ["Paste", "Replace the whole prompt with text from the clipboard"] },
  clear: { zh: ["清空", "清空提示词（清空后还能撤销）"], en: ["Clear", "Clear the prompt (you can still undo it)"] },
  tags:  { zh: ["标签库", "打开标签库：新建、修改、插入标签"], en: ["Tag library", "Open the tag library: create, edit, insert tags"] },
  prev:  { zh: ["预览", "在下方显示真正会送出去的字"], en: ["Preview", "Show the text that will actually be sent below"] },
  gear:  { zh: ["", "打开本节点的设置"], en: ["", "Open this node's settings"] },
  expand:{ zh: ["", "放大编辑：在更大的窗口里写长提示词"], en: ["", "Expand: edit long prompts in a bigger window"] },
};
const L = (zh, en) => (window.XH_LANG === "en" ? en : zh);
const FOOT_TEXT = () => L(
  "XiaoHei · 标签只存本机，分享工作流请用标签库里的导出",
  "XiaoHei · Tags stay on this machine; use Export in the tag library to share",
);
function mkBtn(key) {
  const pair = L(BTN_LANG[key].zh, BTN_LANG[key].en);
  const b = btn(pair[0], pair[1]);
  b.dataset.xhTpLang = key;
  return b;
}
function applyBtnLang() {
  const visit = (g) => {
    for (const n of (g?._nodes || g?.nodes || [])) {
      const r = n?._xhTagRoot;
      if (r?.root) {
        for (const b of r.root.querySelectorAll(".xh-tp-btn[data-xh-tp-lang]")) {
          const rec = BTN_LANG[b.dataset.xhTpLang];
          if (!rec) continue;
          // 图标按钮里装的是 SVG，动 textContent 会把图案冲掉；
          // 它的 title 带步数，统一交给 updateBtns() 按当前语言重算。
          if (b.dataset.xhTpIcon === "1") continue;
          const pair = L(rec.zh, rec.en);
          b.textContent = pair[0];
          b.title = pair[1];
        }
        if (r.foot && !r.foot.classList.contains("warn")) r.foot.textContent = FOOT_TEXT();
        r.updateBtns?.();
      }
      const inner = n?.subgraph || n?.graph || n?._graph;
      if (inner && inner !== g) visit(inner);
    }
  };
  visit(app.graph);
}
onLangChanged(applyBtnLang, { tag: "XiaoHei.TagPrompt.BtnLang" });

registerNodeSettings(CLASS, {
  title: "标签提示词",
  ownMenuItem: true,
  menuLabel: "标签提示词设置",
  open: (node) => openTagSettings(node, () => renderPreview(node)),
});

function syncFromState(node) {
  const r = node._xhTagRoot;
  if (!r) return;
  const text = readState(node).text;
  r.field.setValue(text);
  r.prevBtn.classList.toggle("on", readState(node).showExpanded);
  // 存档文字第一次进框时对齐历史：历史空就静默当「当前」，不产生一条空记录；
  // 历史里是别的文字（换过工作流）则记一条，别把旧历史吞掉。
  if (!r.histSeeded) { r.histSeeded = true; r.hist?.seed(text); r.updateBtns?.(); }
  renderPreview(node);
}

function renderPreview(node) {
  const r = node._xhTagRoot;
  if (!r) return;
  const st = readState(node);
  const text = r.field.getValue();
  const last = node._xhTagLastRun;
  const show = st.showExpanded && (hasTokens(text) || !!last);
  r.prev.classList.toggle("on", show);
  if (!show) { r.prev.textContent = ""; return; }
  const body = last && last.src === text ? last.out : previewExpand(text).out;
  r.prev.innerHTML = "";
  const lab = document.createElement("span"); lab.className = "lab";
  lab.textContent = last && last.src === text ? "上次运行真正送出去的字" : "展开预览（随机项还没抽，点「运行」才定）";
  r.prev.append(lab, document.createTextNode(body));
}

export function setupNode(node) {
  injectCSS();
  if (node._xhTagRoot) return;
  reloadLibrary();

  const root = document.createElement("div"); root.className = "xh-tp";
  // 右键文本框给系统四项菜单（剪切/复制/粘贴/全选），别弹节点菜单。
  installNativeTextMenu(root);
  installFamilyButtonPress();
  // ── 撤销 / 重做 / 历史：先建栈，再建框（框的 onChange 要往栈里记） ─────────
  //    复制节点会把 properties 一起抄走，ensureHistoryUid 检测到同号会换个新的。
  const siblings = app.graph?._nodes || app.graph?.nodes || [];
  const hist = createTagHistory(node, ensureHistoryUid(node, siblings));
  // 用户手打标记：true = 框里是键盘敲的（原生撤销管），false = 程序刚写入过（我们的栈管）。
  // Ctrl+Z 只在 false 时接管，否则交还浏览器，免得打字中途一按就跳回上一个完整版本。
  let typed = false;
  const field = createTagField((text) => {
    writeState(node, { text });
    renderPreview(node);
    typed = true;              // 键盘输入：不记历史（照 Prompt-Assistant：失焦才记完整版）
    updateBtns();
  });
  const prev = document.createElement("div"); prev.className = "xh-tp-prev";

  // ── 右上角「放大」：常显很淡，点开进大窗口写长文本（2026-12-11 用户拍板） ──────
  //    弹窗里复用同一个 createTagField ⇒ @标签高亮与补全照常工作；
  //    改动实时回写主框，关闭时落一条完整历史（弹窗里改错也能 Ctrl+Z 撤回来）。
  const expandBtn = document.createElement("button");
  expandBtn.type = "button";
  expandBtn.className = "xh-tag-exp";
  expandBtn.dataset.xhTpLang = "expand";
  expandBtn.dataset.xhTpIcon = "1";
  expandBtn.innerHTML = xhIconHTML("maximize-2", { size: 11, color: "current" });
  expandBtn.addEventListener("click", (e) => {
    e.preventDefault(); e.stopPropagation();
    if (xhTextEditorOpen()) { closeXhTextEditor(); return; }
    hist.flush(field.getValue());
    openXhTextEditor({
      nodeTitle: L("标签提示词 XiaoHei", "Tag Prompt XiaoHei"),
      readText: () => field.getValue(),
      makeField: createTagField,
      onEdit: (text) => {
        field.setValue(text);
        writeState(node, { text });
        renderPreview(node);
        typed = true;               // 弹窗里也是键盘输入：不逐字记历史
        updateBtns();
      },
      onClose: (text) => {
        if (hist.record(text, "input")) updateBtns();
        typed = false;
        try { field.ta.focus(); field.ta.setSelectionRange(text.length, text.length); } catch { /* 焦点抢不到不影响内容 */ }
      },
    });
  });
  field.root.appendChild(expandBtn);

  const applyText = (text) => {
    field.setValue(text);
    writeState(node, { text });
    renderPreview(node);
    typed = false;             // 程序写入：接下来按 Ctrl+Z 归我们的栈管
    updateBtns();
  };

  const foot = document.createElement("div"); foot.className = "xh-tp-foot";
  foot.textContent = FOOT_TEXT();
  let footTimer = null;
  // 清空后脚注短暂变成「已清空 N 字 · 点撤销找回」，不弹窗确认（有撤销就不该再拦一道）
  function flashCleared(n) {
    clearTimeout(footTimer);
    foot.textContent = n
      ? L(`已清空 ${n} 字 · 点撤销（Ctrl+Z）还能找回`, `Cleared ${n} chars · press Undo (Ctrl+Z) to bring it back`)
      : L("本来就是空的", "It was already empty");
    foot.classList.add("warn");
    footTimer = setTimeout(() => { foot.classList.remove("warn"); foot.textContent = FOOT_TEXT(); }, 3600);
  }

  const bar = document.createElement("div"); bar.className = "xh-tp-bar";
  function iconBtn(key, icon) {
    const b = mkBtn(key);
    b.className = "xh-tp-btn ico";
    b.dataset.xhTpIcon = "1";
    b.innerHTML = xhIconHTML(icon, { size: 14, color: "current" });
    return b;
  }
  const undoBtn = iconBtn("undo", "撤销");
  const redoBtn = iconBtn("redo", "重做");
  const histBtn = iconBtn("hist", "历史");
  // 家族统一动效试水（2026-12-11）：hover 转一整圈，配方同官方顶栏「智能代理」入口。
  // 为什么选「历史」而不是齿轮：齿轮是 8 重对称，转 360° 视觉上像原地抖一下；
  // history 图标（圆环＋左上箭头＋指针）非对称，转起来一眼能看见。
  setXhFx(histBtn, "spin");

  function updateBtns() {
    const s = hist.steps();
    undoBtn.disabled = s.back === 0;
    redoBtn.disabled = s.forward === 0;
    undoBtn.title = s.back
      ? L(`撤销上一步（Ctrl+Z）· 可退 ${s.back} 步`, `Undo (Ctrl+Z) · ${s.back} step(s) back`)
      : L("没有可撤销的了", "Nothing left to undo");
    redoBtn.title = s.forward
      ? L(`重做（Ctrl+Y）· 可前进 ${s.forward} 步`, `Redo (Ctrl+Y) · ${s.forward} step(s) forward`)
      : L("没有可重做的了", "Nothing left to redo");
    histBtn.title = L("历史记录：点任意一条回到那一版", "History: click a version to restore it");
    expandBtn.title = L(BTN_LANG.expand.zh[1], BTN_LANG.expand.en[1]);
  }
  // 打字停顿 0.8 秒才真正落一条快照；落定后要再刷一次按钮，否则刚打完字按钮还灰着
  hist.setOnSettle(updateBtns);

  const doUndo = () => {
    const t = hist.undo(field.getValue());
    if (t == null) { updateBtns(); return; }
    applyText(t);
    try { field.ta.focus(); field.ta.setSelectionRange(t.length, t.length); } catch { /* 焦点抢不到不影响内容 */ }
  };
  const doRedo = () => {
    const t = hist.redo(field.getValue());
    if (t == null) { updateBtns(); return; }
    applyText(t);
    try { field.ta.focus(); field.ta.setSelectionRange(t.length, t.length); } catch { /* 同上 */ }
  };
  undoBtn.addEventListener("click", doUndo);
  redoBtn.addEventListener("click", doRedo);
  histBtn.addEventListener("click", () => {
    if (historyOpenFor(node)) { closeHistoryPanel(); return; }
    hist.flush(field.getValue());
    updateBtns();
    openHistoryPanel({
      anchor: histBtn, node, hist,
      onPick: (text) => { applyText(text); try { field.ta.focus(); } catch { /* 忽略 */ } },
    });
  });

  // 接管 Ctrl+Z / Ctrl+Y：只在「程序刚写入过」（清空 / 粘贴 / 标签插入 / 恢复）时接管。
  // 🔴 手打过程中一律交还浏览器原生撤销（照 Prompt-Assistant：它压根不接管 Ctrl+Z）——
  //    否则「打了半句按 Ctrl+Z」会整段跳回上一个版本，比不接管更吓人。
  field.ta.addEventListener("keydown", (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    if (typed) return;
    const k = String(e.key).toLowerCase();
    if (k === "z" && !e.shiftKey) { e.preventDefault(); e.stopPropagation(); doUndo(); }
    else if ((k === "z" && e.shiftKey) || k === "y") { e.preventDefault(); e.stopPropagation(); doRedo(); }
  }, true);
  // 光标离开框 = 一次动作结束，记一条完整版本（照 Prompt-Assistant 的 blur 记录）
  field.ta.addEventListener("blur", () => {
    if (hist.record(field.getValue(), "input")) typed = false;
    updateBtns();
  });

  const copy = mkBtn("copy");
  copy.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(field.getValue()); } catch { /* 权限不给就算了 */ }
  });
  const paste = mkBtn("paste");
  paste.addEventListener("click", async () => {
    try {
      const t = await navigator.clipboard.readText();
      const before = field.getValue();
      if (before.trim()) hist.record(before, "input");   // 覆盖前先把旧版留住
      field.setValue(t); writeState(node, { text: t }); renderPreview(node);
      hist.record(t, "paste"); typed = false; updateBtns();
    } catch { /* 同上 */ }
  });
  const clear = mkBtn("clear");
  clear.addEventListener("click", () => {
    const before = field.getValue();
    if (before.trim()) hist.record(before, "input");     // 清空前先把旧版留住
    field.setValue(""); writeState(node, { text: "" }); renderPreview(node);
    hist.record("", "clear");                            // 空锚点：不进列表，但撤销能回来
    typed = false;
    updateBtns();
    flashCleared(before.length);
  });
  const tags = mkBtn("tags");
  tags.addEventListener("click", () => openTagEditor({
    onInsert: (name, sym) => {
      const before = field.getValue();
      field.insert(name, sym);
      const now = field.getValue();
      if (now !== before) hist.record(now, "tag");
      typed = false; updateBtns();
    },
  }));
  const prevBtn = mkBtn("prev");
  prevBtn.addEventListener("click", () => {
    const next = !readState(node).showExpanded;
    writeState(node, { showExpanded: next });
    prevBtn.classList.toggle("on", next);
    renderPreview(node);
  });
  const gear = mkBtn("gear");
  gear.className = "xh-tp-btn gear";
  gear.dataset.xhTagGear = "1";
  gear.dataset.xhTpIcon = "1";
  gear.innerHTML = xhIconHTML("设置", { size: 14, color: "current" });
  gear.addEventListener("click", () => openTagSettings(node, () => renderPreview(node)));

  // 顺序（2026-12-11 定）：历史类 | 剪贴板类 | 面板与视图 …… 破坏性的「清空」与设置靠右，
  // 免得手滑把粘贴点成清空。
  const sep1 = document.createElement("span"); sep1.className = "xh-tp-sep";
  const sep2 = document.createElement("span"); sep2.className = "xh-tp-sep";
  clear.classList.add("push");
  bar.append(undoBtn, redoBtn, histBtn, sep1, copy, paste, sep2, tags, prevBtn, clear, gear);
  root.append(field.root, prev, bar, foot);

  const w = node.addDOMWidget("xh_tag_ui", "custom", root, {
    getValue: () => null, setValue: () => {},
    getMinHeight: () => WIDGET_MIN_H, margin: 4, serialize: false,
  });
  // canvasOnly 随渲染器切换动态求值（家族 shared/nodes2.mjs），两种前端都能撑满。
  applyAdaptiveCanvasOnly(w);
  // 让第三方「提示词小助手」认出主文本框：只补 widget 外观属性，不增删 widget。
  exposePromptWidget(node, w, () => field.ta);
  // 🔴 拖动下限必须是常量。旧版用 measureRootContent 量「当前 DOM 高度」，
  //    而输入框 / 展开预览都是 flex:1 会被节点拉高的元素：拉到 700px 时下限
  //    跟着变成 698px，官方 resize 一读就等于「最小尺寸=当前尺寸」，节点再也
  //    缩不回去（2026-11-12 Edge 真机实测 210→225 / 700→698）。
  //    「显示展开预览」开关打开还会再多吃一块高度，让这个下限更大。
  //    现在固定成 WIDGET_MIN_H，内容放不下由各处自己滚动，尺寸只听用户拖拽。
  const uninstallFloor = installResizeFloor(root, () => WIDGET_MIN_H);
  // 🔴 只在「比下限还小」时补默认值。以前无条件写 470×260，会把用户拖过的尺寸抢回去，
  //    刷新 / 读档后节点又缩回原样（2026-11-12 与「拉高不跟随」一起修）。
  if (isSizeLike(node.size)) {
    if (node.size[0] < MIN_W) node.size[0] = DEFAULT_W;
    if (node.size[1] < MIN_H) node.size[1] = DEFAULT_H;
  }

  const unsub = subscribe(() => { field.refresh(); renderPreview(node); });
  const prevRemoved = node.onRemoved;
  node.onRemoved = function (...a) {
    unsub?.(); flushLibrary(); closeTagSettingsFor(node);
    if (historyOpenFor(node)) closeHistoryPanel();
    if (xhTextEditorOpen()) closeXhTextEditor(true);  // 放大窗开着时删节点：静默收起，别再往死节点写
    hist.destroy();            // 栈停掉：留着未落盘的定时器会往已删节点里写
    uninstallFloor?.();
    field.destroy();
    node._xhPaBridge?.dispose?.();
    node._xhPaBridge = null;
    try { return prevRemoved?.apply(this, a); } catch { return undefined; }
  };

  node._xhTagRoot = { root, field, prev, prevBtn, gear, foot, hist, undoBtn, redoBtn, histBtn, updateBtns };
  // 新节点取一次全局默认顺序；configure() 之后再用 microtask + 下一拍把存档读回来。
  if (node.properties?.tagPromptState?.order == null) writeState(node, { order: getDefaultOrder() });
  queueMicrotask(() => syncFromState(node));
  setTimeout(() => syncFromState(node), 0);
}

// ── 点「运行」那一刻：展开 @/*/# 并注入隐藏输入 ───────────────────────────
function findNodes(promptId) {
  const out = new Map();
  const visit = (graph, prefix) => {
    if (!graph) return;
    for (const n of (graph._nodes || graph.nodes || [])) {
      if (!n) continue;
      const full = prefix + String(n.id);
      if (n.comfyClass === CLASS || n.type === CLASS) out.set(full, n);
      const inner = n.subgraph || n.graph || n._graph;
      if (inner && inner !== graph) visit(inner, full + ":");
    }
  };
  visit(app.graph, "");
  return out.get(String(promptId)) || null;
}

if (!app._xhTagPromptPatched) {
  app._xhTagPromptPatched = true;
  const origFn = app.graphToPrompt;
  const orig = (...a) => origFn.apply(app, a);
  app.graphToPrompt = async function (...args) {
    const result = await orig(...args);
    try {
      const prompt = result?.output;
      if (!prompt || typeof prompt !== "object") return result;
      for (const [key, entry] of Object.entries(prompt)) {
        if (!entry || entry.class_type !== CLASS) continue;
        const node = findNodes(key);
        if (!node) { console.warn("[XiaoHei] 标签提示词节点没匹配上，隐藏输入保持原样：", key); continue; }
        const st = readState(node);
        const expanded = runExpand(st.text).out;
        node._xhTagLastRun = { src: st.text, out: expanded };
        queueMicrotask(() => renderPreview(node));
        entry.inputs = entry.inputs || {};
        // 🔴 只放执行数据；showExpanded 这类外观设置绝不进来，改一下不该触发重跑。
        entry.inputs.TagPromptState = JSON.stringify({ text: expanded, order: st.order, sep: st.sep });
      }
    } catch (err) {
      console.error("[XiaoHei] 标签提示词 graphToPrompt 钩子出错：", err);
    }
    return result;
  };
}

// 工作流加载完成后，把存档里的文字回灌到 DOM 里（configure 晚于 nodeCreated）。
if (!app._xhTagLoadPatched) {
  app._xhTagLoadPatched = true;
  const origFn = app.loadGraphData;
  if (typeof origFn === "function") {
    app.loadGraphData = function (...args) {
      const r = origFn.apply(app, args);
      setTimeout(() => {
        try {
          for (const n of (app.graph?._nodes || [])) if (n?.comfyClass === CLASS) syncFromState(n);
        } catch { /* 图还没建好就跳过，nodeCreated 那两拍会补上 */ }
      }, 0);
      return r;
    };
  }
}

app.registerExtension({
  name: "XiaoHei.TagPrompt",
  beforeRegisterNodeDef(nodeType, nodeData) {
    if (nodeData?.name !== CLASS) return;
    const origResize = nodeType.prototype.onResize;
    nodeType.prototype.onResize = function (size) {
      // 只挡「拖得太小挤爆按钮排」，拉大一律放行；Vue(Nodes 2.0) 的下限交给
      // installResizeFloor 在拖动那一刻钉，这里只管经典渲染器（照 Pixaroma 原版）。
      if (!isVueNodes()) {
        if (isSizeLike(size)) {
          if (size[0] < MIN_W) size[0] = MIN_W;
          if (size[1] < MIN_H) size[1] = MIN_H;
        }
        if (isSizeLike(this.size)) {
          if (this.size[0] < MIN_W) this.size[0] = MIN_W;
          if (this.size[1] < MIN_H) this.size[1] = MIN_H;
        }
      }
      return origResize?.apply(this, arguments);
    };
  },
  nodeCreated(node) { if (node.comfyClass === CLASS) setupNode(node); },
});
