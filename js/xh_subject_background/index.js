import { L, setLangRerender } from "../xh_prompt_presets/i18n.mjs";
import { currentLang } from "../xh_ui_kit.js";
// Subject and Background XiaoHei: two text boxes, two outputs, for feeding several Prompt Presets nodes with the
// same subject and background. Patterns: .claude/patterns/subject-background.md.
import { app } from "../../../scripts/app.js";
import {
  applyAdaptiveCanvasOnly, installCanvasZoomPassthrough, installNativeTextMenu, installNodeAccent, registerNodeAccent,
  notifyGraphChanged, isVueNodes,
} from "../shared/index.mjs";
import { isGraphLoading } from "../shared/graph_loading.mjs";
import { capComputeSizeInNodes2, growToCoreMinHeight } from "../shared/core_min_size.mjs";
import { followSpellcheck } from "../shared/spellcheck.mjs";
import { passComfyShortcut } from "../shared/text_shortcuts.mjs";
import { labelFromNodeTitle } from "../shared/widget_label.mjs";
import { injectCSS, buildFace, flash, WIDGET_MIN_H } from "./face.mjs";
import { installHelpI18n } from "./help.mjs";

const CLASS = "XHSubjectBackground";
const PROP = "xhSubjectBackground";
const KEYS = ["subject", "background"];
const MIN_W = 240;
const DEFAULT_W = 340;
const DEFAULT_H = 260;

installHelpI18n(CLASS);
registerNodeAccent(CLASS, { title: "主体与背景" });

function toast(detail, severity = "info") {
  try {
    app.extensionManager?.toast?.add({ severity, summary: "主体与背景", detail, life: 4000 });
  } catch (_e) { /* a missing toast never breaks the node */ }
}

// Always a fresh { subject, background } of plain strings; never writes (VC#18).
function readState(node) {
  const raw = node?.properties?.[PROP];
  return Object.fromEntries(KEYS.map((k) => [k, typeof raw?.[k] === "string" ? raw[k] : ""]));
}

function writeBox(node, key, value) {
  const st = readState(node);
  if (st[key] === value) return;
  st[key] = value;
  if (!node.properties) node.properties = {};
  node.properties[PROP] = st;
}

function render(node) {
  const F = node._pixSbg;
  if (!F) return;
  const st = readState(node);
  for (const k of KEYS) {
    const { ta, copy, clear } = F.boxes[k];
    if (ta.value !== st[k]) ta.value = st[k];
    copy.disabled = clear.disabled = !ta.value;
  }
}

function wireBox(node, key) {
  const { ta, copy, paste, clear } = node._pixSbg.boxes[key];
  followSpellcheck(ta);
  const set = (v) => { writeBox(node, key, v); render(node); notifyGraphChanged(); };
  ta.addEventListener("input", () => { writeBox(node, key, ta.value); copy.disabled = clear.disabled = !ta.value; });
  ta.addEventListener("change", () => notifyGraphChanged());
  ta.addEventListener("keydown", (e) => { if (passComfyShortcut(e, ta, { arrows: true })) return; e.stopPropagation(); });
  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(ta.value);
      flash(copy);
    } catch (_e) {
      ta.focus();
      ta.select();
      toast(L("浏览器不允许复制，文字已选中：按 Ctrl+C"), "warn");
    }
  });
  paste.addEventListener("click", async () => {
    try {
      if (!navigator.clipboard?.readText) throw new Error(L("无剪贴板"));
      const txt = (await navigator.clipboard.readText()).replace(/\r\n?/g, "\n").trim();
      // empty = an empty clipboard OR a picture on it: never wipe the box for that (UI#2)
      if (!txt) { toast(L("没有可粘贴的文字")); return; }
      set(txt);
      flash(paste);
    } catch (_e) {
      ta.focus();
      toast(L("浏览器不允许读取剪贴板，请点进输入框按 Ctrl+V"), "warn");
    }
  });
  clear.addEventListener("click", () => { set(""); ta.focus(); });
}

const SLOT_LABELS = {
  zh: { subject: "主体", background: "背景" },
  en: { subject: "subject", background: "background" },
};
function applySlotLabels(node) {
  if (!node) return;
  const pack = SLOT_LABELS[currentLang() === "en" ? "en" : "zh"];
  for (const arr of [node.inputs, node.outputs]) {
    for (const s of arr || []) {
      const lb = pack[s.name];
      if (lb && s.label !== lb) s.label = lb;
    }
  }
  try {
    node.graph?.trigger?.("node:slot-label:changed", { nodeId: node.id, slotType: 1 });
    node.graph?.trigger?.("node:slot-label:changed", { nodeId: node.id, slotType: 2 });
  } catch (_) {}
  node.setDirtyCanvas?.(true, true);
}

setLangRerender(() => {
  for (const n of app.graph?._nodes || []) {
    applySlotLabels(n);
    if (n?._pixSbg) render(n);
  }
});

app.registerExtension({
  name: "XiaoHei.SubjectBackground",
  beforeRegisterNodeDef(nodeType, nodeData) {
    if (nodeData.name !== CLASS) return;
    capComputeSizeInNodes2(nodeType);

    const origCreated = nodeType.prototype.onNodeCreated;
    nodeType.prototype.onNodeCreated = function () {
      const r = origCreated?.apply(this, arguments);
      const node = this;
      // a saved node gets its own size back in configure()
      if (node.size[0] < DEFAULT_W) node.size[0] = DEFAULT_W;
      if (node.size[1] < DEFAULT_H) node.size[1] = DEFAULT_H;
      const bornInLoad = isGraphLoading();
      applySlotLabels(node);
      queueMicrotask(() => {
        injectCSS();
        applySlotLabels(node);
        node._pixSbg = buildFace();
        const root = node._pixSbg.root;
        installCanvasZoomPassthrough(root);
        installNativeTextMenu(root);
        installNodeAccent(node, root);
        const widget = node.addDOMWidget("texts", "xh_subject_background", root, {
          serialize: false,
          getMinHeight: () => WIDGET_MIN_H,   // a CONSTANT (VC#18): never the live content
        });
        applyAdaptiveCanvasOnly(widget);
        labelFromNodeTitle(node, widget);   // App mode shows the node's title, not the widget's name
        for (const k of KEYS) wireBox(node, k);
        // A fresh drop only: core's own height, so the first Ctrl+Z cannot grow it (VC#28)
        if (!bornInLoad && !isGraphLoading() && !isVueNodes()) growToCoreMinHeight(node);
        render(node);
      });
      return r;
    };

    const origConfigure = nodeType.prototype.onConfigure;
    nodeType.prototype.onConfigure = function () {
      const r = origConfigure?.apply(this, arguments);
      applySlotLabels(this);
      render(this);
      return r;
    };

    const origResize = nodeType.prototype.onResize;
    nodeType.prototype.onResize = function (size) {
      if (!isVueNodes() && !isGraphLoading() && size[0] < MIN_W) size[0] = MIN_W;
      return origResize?.apply(this, arguments);
    };

    const origRemoved = nodeType.prototype.onRemoved;
    nodeType.prototype.onRemoved = function () {
      this._pixSbg = null;
      return origRemoved?.apply(this, arguments);
    };
  },
});

// ---- Run: the two texts travel in the prompt as the hidden state (VC#9), nodes inside subgraphs included ----
function nodeIndex() {
  const index = new Map();
  const visit = (graph) => {
    for (const n of graph?._nodes || graph?.nodes || []) {
      if (!n) continue;
      if (n.comfyClass === CLASS || n.type === CLASS) index.set(String(n.id), n);
      if (n.subgraph && n.subgraph !== graph) visit(n.subgraph);
    }
  };
  visit(app.graph);
  return index;
}

const origGraphToPrompt = app.graphToPrompt;
app.graphToPrompt = async function (...args) {
  const result = await origGraphToPrompt.apply(this, args);
  try {
    let index = null;
    for (const [id, entry] of Object.entries(result?.output || {})) {
      if (entry?.class_type !== CLASS) continue;
      index ??= nodeIndex();
      const node = index.get(id) || index.get(id.slice(id.lastIndexOf(":") + 1));   // "12:5" = node 5 in subgraph 12
      if (!node) continue;
      entry.inputs = { ...entry.inputs, XHSubjectBackgroundState: JSON.stringify(readState(node)) };
    }
  } catch (e) {
    console.error("XiaoHei.SubjectBackground: graphToPrompt hook failed", e);
  }
  return result;
};
