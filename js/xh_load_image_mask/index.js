// 加载图像(带遮罩) XiaoHei —— 节点界面（前端壳）
//
// 背景：这个节点原先（复刻 BlueBox 的那一版）没有自己的界面，只挂着一个
// 原生下拉框：「图必须先手工丢进 input 才能选」，上传、拖入、粘贴、预览、
// 自有文件夹、前后翻都没有 —— 所以一直没人用。
//
// 这一层补的就是这些。它**只负责挑图 + 预览**，不动后端算法：
// 重采样 / 缩放没有（这个节点的后端本来就没有缩放），遮罩来源仍然是后端
// 那套「mask_file → 同名 _mask → alpha → 全零」。
//
// 挑图的能力全部复用「加载图片 XiaoHei」那套 class-agnostic 的实现
// （../xh_load_image/api.mjs 只认 node._pixLiImageWidget 这个字段），所以
// 上传接口、剪贴板、拖入、文件夹弹窗、防缓存都不用重写。

import { app } from "../../../scripts/app.js";
import { pixApiUrl } from "../shared/api_url.mjs";
import { installResizeFloor } from "../shared/index.mjs";
import { isGraphLoading } from "../shared/graph_loading.mjs";
import { isVueNodes } from "../shared/nodes2.mjs";
import { t } from "../xh_load_image/i18n.mjs";
import { xhI18n, xhApplyI18n } from "../shared/i18n_dom.mjs";
import { onLangChanged } from "../xh_ui_kit.js";
import { labelFromNodeTitle } from "../shared/widget_label.mjs";
import { xhIconHTML } from "../xh_ui_kit.js";
import { themeAccent } from "../shared/node_settings.mjs";
import {
  setSelectedImage, updateNativePreview, pickAndUploadFile,
  pasteFromClipboard, installLoaderPaste, uploadImageToInput,
  splitFilenameSubfolder, splitTypeAnnotation,
} from "../xh_load_image/api.mjs";
import { openImageDropdown, injectCSS as injectLiCSS } from "../xh_load_image/ui.mjs";
import { isFolderCopy, folderContext, folderCounter, stepFolder, primeFolderListing } from "../xh_load_image/folders.mjs";

const CLASS = "XHLoadImageWithMask";
const WIDGET = "xh_load_mask_ui";
const MIN_W = 250;
const DEFAULT_W = 286;
const DEFAULT_H = 340;

const ICONS = {
  upload: xhIconHTML("上传", { size: 16, color: "current" }),
  paste:  xhIconHTML("clipboard-paste", { size: 16, color: "current" }),
};

function injectCSS() {
  if (document.getElementById("xh-lmask-css")) return;
  const s = document.createElement("style");
  s.id = "xh-lmask-css";
  s.textContent = `
    .xhm-root { width:100%; box-sizing:border-box; position:relative;
      font-family: var(--font-sans, ui-sans-serif, system-ui, sans-serif); font-size:11px; }
    .xhm-inner { display:flex; flex-direction:column; gap:6px; padding:2px 0 4px; box-sizing:border-box; }
    .xhm-toolbar { display:flex; align-items:stretch; gap:6px; flex:0 0 auto; }
    .xhm-upload { flex:1 1 auto; min-width:100px; display:flex; align-items:center; justify-content:center; gap:8px;
      background:rgba(255,255,255,.05); border:1px solid rgba(255,255,255,.14); border-radius:7px;
      color:var(--xhm-acc,#E8A33C); height:32px;
      font:600 12px ui-sans-serif, system-ui, sans-serif; cursor:pointer;
      transition:background .1s, border-color .1s, color .1s; }
    .xhm-upload .lbl { color:#dcdce0; transition:color .1s; }
    .xhm-upload:hover { background:var(--xhm-acc,#E8A33C); border-color:var(--xhm-acc,#E8A33C); color:#fff; }
    .xhm-upload:hover .lbl { color:#fff; }
    .xhm-ibtn { width:32px; height:32px; flex:0 0 auto; display:flex; align-items:center; justify-content:center;
      background:rgba(255,255,255,.05); border:1px solid rgba(255,255,255,.14); border-radius:7px;
      color:#c2c2c8; cursor:pointer; transition:background .1s, border-color .1s, color .1s; }
    .xhm-ibtn:hover { background:var(--xhm-acc,#E8A33C); border-color:var(--xhm-acc,#E8A33C); color:#fff; }
    .xhm-toolbar :is(svg,.xh-icon-mask) { pointer-events:none; }
    .xhm-filerow { display:flex; gap:6px; align-items:stretch; flex:0 0 auto; }
    .xhm-nav { flex:0 0 auto; width:28px; background:#1d1d1d; border:1px solid #444; border-radius:4px;
      color:var(--xhm-acc,#E8A33C); cursor:pointer; display:flex; align-items:center; justify-content:center;
      user-select:none; transition:border-color .08s; }
    .xhm-nav:hover:not(.disabled) { border-color:var(--xhm-acc,#E8A33C); }
    .xhm-nav.disabled { opacity:.3; cursor:default; }
    .xhm-dd { flex:1; min-width:0; background:#1d1d1d; border:1px solid #444; border-radius:4px;
      padding:6px 9px; color:#ccc; cursor:pointer; display:flex; justify-content:space-between;
      align-items:center; user-select:none; gap:6px; }
    .xhm-dd:hover { border-color:var(--xhm-acc,#E8A33C); }
    .xhm-dd .name { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .xhm-dd .counter { color:#777; font-size:9px; flex-shrink:0; font-variant-numeric:tabular-nums; }
    .xhm-dd .arrow { color:var(--xhm-acc,#E8A33C); display:flex; align-items:center; }
    .xhm-view { flex:1 1 auto; min-height:120px; display:flex; align-items:center; justify-content:center;
      background:#151515; border:1px dashed #3a3a3a; border-radius:5px; overflow:hidden; }
    .xhm-view.has { border-style:solid; border-color:#333; }
    .xhm-view img { display:block; max-width:100%; max-height:260px; object-fit:contain; }
    .xhm-view .ph { color:#777; font-size:10px; padding:12px; text-align:center; line-height:1.6; }
  `;
  document.head.appendChild(s);
}

function ibtn(kind, title) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "xhm-ibtn";
  b.title = title;
  b.innerHTML = ICONS[kind];
  return b;
}

function buildRoot() {
  const root = document.createElement("div");
  root.className = "xhm-root";
  const inner = document.createElement("div");
  inner.className = "xhm-inner";

  const bar = document.createElement("div");
  bar.className = "xhm-toolbar";
  const up = document.createElement("button");
  up.type = "button";
  up.className = "xhm-upload";
  up.dataset.role = "upload";
  up.innerHTML = ICONS.upload + '<span class="lbl"></span>';
  xhI18n(up.querySelector(".lbl"), () => t().upload);
  const paste = ibtn("paste");
  xhI18n(paste, () => t().pasteTip, "title");
  paste.dataset.role = "paste";
  bar.append(up, paste);

  const fileRow = document.createElement("div");
  fileRow.className = "xhm-filerow";
  const prev = document.createElement("button");
  prev.type = "button"; prev.className = "xhm-nav"; prev.dataset.role = "prev";
  xhI18n(prev, () => t().prevTip, "title");
  prev.innerHTML = xhIconHTML("chevron-left", { size: 15, color: "current" });
  const dd = document.createElement("div");
  dd.className = "xhm-dd"; dd.dataset.role = "dropdown";
  dd.innerHTML = '<span class="name"></span>'
    + '<span class="counter" data-role="counter"></span>'
    + '<span class="arrow">' + xhIconHTML("chevron-down", { size: 13, color: "current" }) + '</span>';
  const next = document.createElement("button");
  next.type = "button"; next.className = "xhm-nav"; next.dataset.role = "next";
  xhI18n(next, () => t().nextTip, "title");
  next.innerHTML = xhIconHTML("chevron-right", { size: 15, color: "current" });
  fileRow.append(prev, dd, next);

  const view = document.createElement("div");
  view.className = "xhm-view";
  const ph = document.createElement("div");
  ph.className = "ph";
  xhI18n(ph, () => t().maskEmptyHint, "html");
  view.appendChild(ph);

  inner.append(bar, fileRow, view);
  root.appendChild(inner);
  return { root, inner, view, ph };
}

function applyAccent(node) {
  const inner = node._xhmInner;
  if (!inner) return;
  const acc = themeAccent?.() || null;
  if (acc) {
    inner.style.setProperty("--xhm-acc", acc);
    inner.style.setProperty("--pix-acc", acc);   // 共享的选图弹窗读这个
  }
}

// ── 预览 ──────────────────────────────────────────────────────────────────
function setPreview(node) {
  const view = node._xhmView;
  if (!view) return;
  const w = node._pixLiImageWidget;
  const value = w?.value || "";
  const old = view.querySelector("img");
  if (!value) {
    old?.remove();
    view.classList.remove("has");
    if (!view.querySelector(".ph")) view.appendChild(node._xhmPh);
    return;
  }
  const { name, type } = splitTypeAnnotation(value);
  const { subfolder, filename } = splitFilenameSubfolder(name);
  const src = pixApiUrl(
    `/view?filename=${encodeURIComponent(filename)}`
    + `&type=${encodeURIComponent(type)}`
    + `&subfolder=${encodeURIComponent(subfolder)}`
    + `&t=${Date.now()}`
  );
  const img = old || document.createElement("img");
  img.alt = t().previewAlt;
  img.decoding = "async";
  img.onload = () => {
    // 图真的到了才把占位那行撤掉
    view.querySelector(".ph")?.remove();
    view.classList.add("has");
    node.setDirtyCanvas?.(true, true);
  };
  img.onerror = () => {
    img.remove();
    view.classList.remove("has");
    if (!view.querySelector(".ph")) view.appendChild(node._xhmPh);
  };
  img.src = src;
  if (!old) {
    view.appendChild(img);
    node._xhmPh?.remove();
  }
}

// ── 下拉框 / 计数 / 箭头 ──────────────────────────────────────────────────
function refreshDropdown(node) {
  const root = node._xhmRoot;
  if (!root) return;
  const w = node._pixLiImageWidget;
  const ddName = root.querySelector('[data-role="dropdown"] .name');
  const counter = root.querySelector('[data-role="counter"]');
  const value = w?.value || "";
  if (ddName) ddName.textContent = value ? splitFilenameSubfolder(value).filename : t().noImage;

  const fromFolder = folderContext(node);
  const ddEl = root.querySelector('[data-role="dropdown"]');
  if (ddEl) ddEl.title = fromFolder ? `${fromFolder.folder}\n${fromFolder.file}` : "";

  const values = (w?.options?.values || []).filter((v) => !isFolderCopy(v));
  if (counter) {
    if (fromFolder) {
      counter.textContent = folderCounter(node);
      if (!counter.textContent) primeFolderListing(node, () => refreshDropdown(node));
    } else if (value && values.length > 1) {
      const idx = values.indexOf(value);
      counter.textContent = idx >= 0 ? `${idx + 1} / ${values.length}` : "";
    } else counter.textContent = "";
  }
  const disabled = !fromFolder && values.length < 2;
  root.querySelector('[data-role="prev"]')?.classList.toggle("disabled", disabled);
  root.querySelector('[data-role="next"]')?.classList.toggle("disabled", disabled);
}

function refreshFace(node) {
  refreshDropdown(node);
  setPreview(node);
}

function pickByOffset(node, offset) {
  const w = node._pixLiImageWidget;
  if (!w) return;
  if (stepFolder(node, offset)) return;
  const values = (w.options?.values || []).filter((v) => !isFolderCopy(v));
  if (!values.length) return;
  const cur = values.indexOf(w.value);
  const next = cur < 0
    ? (offset > 0 ? 0 : values.length - 1)
    : ((cur + offset) % values.length + values.length) % values.length;
  setSelectedImage(node, values[next]);
}

let _activeNode = null;

// ── 隐藏原生的 image 下拉（保留 mask_file 输入框）────────────────────────
function hideImageWidget(node) {
  let imageWidget = null;
  for (const w of (node.widgets || [])) {
    if (!w) continue;
    if (w.name !== "image") continue;
    imageWidget = w;
    w.hidden = true;
    w.computeSize = () => [0, -4];
    if (!w.options) w.options = {};
    w.options.canvasOnly = true;
    if (w.element) w.element.style.display = "none";
  }
  // image 这个 combo 会自动长出一个输入槽，禁止往里接线（图只能靠挑）
  for (let i = (node.inputs?.length || 0) - 1; i >= 0; i--) {
    if (node.inputs[i]?.name !== "image") continue;
    if (node.inputs[i].link != null) { try { node.disconnectInput(i); } catch (_e) {} }
    node.removeInput(i);
  }
  // 原生 widget 的 DOM 在 Nodes 2.0 下挂在别的层，同样藏掉（mask_file 除外）
  requestAnimationFrame(() => {
    for (const w of (node.widgets || [])) {
      if (!w || w.name === WIDGET || w.name === "mask_file") continue;
      const el = w.element || w.inputEl;
      if (el) el.style.display = "none";
    }
  });
  return imageWidget;
}

function setupNode(node) {
  injectCSS();
  injectLiCSS();   // 选图弹窗的样式（没有完整加载图片节点时也要有）

  const imageWidget = hideImageWidget(node);
  node._pixLiImageWidget = imageWidget;

  const { root, inner, view, ph } = buildRoot();
  node._xhmRoot = root;
  node._xhmInner = inner;
  node._xhmView = view;
  node._xhmPh = ph;
  node._xhmAccentOff = null;
  applyAccent(node);
  // 主题切换后配色要跟上
  const onTheme = () => applyAccent(node);
  window.addEventListener("xh-theme-preset-change", onTheme);
  node._xhmThemeOff = () => window.removeEventListener("xh-theme-preset-change", onTheme);

  const measureH = () => {
    let total = 0;
    for (const child of inner.children) {
      const st = getComputedStyle(child);
      if (st.display === "none" || st.position === "absolute") continue;
      total += child.offsetHeight;
    }
    return Math.max(180, Math.round((total + 12) / 4) * 4);
  };
  node._xhmMeasure = measureH;

  const widget = node.addDOMWidget(WIDGET, "custom", root, {
    getValue: () => null,
    setValue: () => {},
    getMinHeight: measureH,
    getMaxHeight: measureH,
    margin: 0,
    serialize: false,
  });
  labelFromNodeTitle(node, widget);
  node._xhmWidget = widget;
  node._xhmFloorOff = installResizeFloor(root, () => 180);

  // 切中英文：按钮字、提示、下拉占位都跟着换
  node._xhmLangOff = onLangChanged(() => {
    xhApplyI18n(root);
    refreshFace(node);
    node.setDirtyCanvas?.(true, true);
  }, { tag: "XiaoHei.LoadImageWithMask.Lang" });

  if (!node.size || node.size[0] < DEFAULT_W) node.size[0] = DEFAULT_W;
  if (!node.size[1] || node.size[1] < DEFAULT_H) node.size[1] = DEFAULT_H;

  node._xhmOnSelected = () => { _activeNode = node; };
  node._xhmOnDeselected = () => { if (_activeNode === node) _activeNode = null; };
  node._pixLiOnFilenameChanged = () => refreshFace(node);
  node._pixLiOnImageLoaded = () => refreshFace(node);

  // ── 上传 / 粘贴 / 拖入 ──
  root.querySelector('[data-role="upload"]')?.addEventListener("click", async (e) => {
    e.stopPropagation();
    try { const saved = await pickAndUploadFile(node); if (saved) refreshFace(node); }
    catch (err) { console.error("[加载图像(带遮罩)] 上传失败", err); alert(t().uploadFailed(err.message)); }
  });
  root.querySelector('[data-role="paste"]')?.addEventListener("click", async (e) => {
    e.stopPropagation();
    try { const saved = await pasteFromClipboard(node); if (saved) refreshFace(node); }
    catch (err) { console.error("[加载图像(带遮罩)] 粘贴失败", err); alert(t().pasteFailed(err.message)); }
  });
  root.addEventListener("dragover", (e) => {
    if (!e.dataTransfer?.types?.includes("Files")) return;
    e.preventDefault(); e.stopPropagation();
  });
  root.addEventListener("drop", async (e) => {
    e.preventDefault(); e.stopPropagation();
    const file = e.dataTransfer?.files?.[0];
    if (!file || !file.type.startsWith("image/")) return;
    try { await uploadImageToInput(node, file); refreshFace(node); }
    catch (err) { console.error("[加载图像(带遮罩)] 拖入失败", err); alert(t().uploadFailed(err.message)); }
  });

  // ── 下拉 / 箭头 ──
  const dd = root.querySelector('[data-role="dropdown"]');
  dd?.addEventListener("click", (e) => {
    e.stopPropagation();
    openImageDropdown(node, dd, () => refreshFace(node));
  });
  const prevBtn = root.querySelector('[data-role="prev"]');
  const nextBtn = root.querySelector('[data-role="next"]');
  prevBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!prevBtn.classList.contains("disabled")) pickByOffset(node, -1);
  });
  nextBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!nextBtn.classList.contains("disabled")) pickByOffset(node, +1);
  });

  // widget 值被别处改（原生下拉、Mask Editor）也要跟上
  if (imageWidget) {
    const orig = imageWidget.callback;
    imageWidget.callback = function () {
      const ret = orig?.apply(this, arguments);
      if (imageWidget.value) node._pixLiSelectedFilename = imageWidget.value;
      refreshFace(node);
      return ret;
    };
  }

  queueMicrotask(() => {
    refreshFace(node);
    applyAccent(node);
    const want = node._pixLiImageWidget?.value;
    if (want) { try { updateNativePreview(node, want); } catch (_e) {} }
    if (isVueNodes()) {
      requestAnimationFrame(() => { try { node.setSize?.([node.size[0], Math.max(node.size[1] || 0, measureH())]); } catch (_e) {} });
    }
  });
}

app.registerExtension({
  name: "XiaoHei.LoadImageWithMask",

  beforeRegisterNodeDef(nodeType, nodeData) {
    if (nodeData.name !== CLASS) return;
    if (nodeType.prototype._xhmPatched) return;
    nodeType.prototype._xhmPatched = true;

    const _origResize = nodeType.prototype.onResize;
    nodeType.prototype.onResize = function (size) {
      if (!isVueNodes() && this.size[0] < MIN_W) this.size[0] = MIN_W;
      return _origResize?.apply(this, arguments);
    };

    const _origSel = nodeType.prototype.onSelected;
    const _origDes = nodeType.prototype.onDeselected;
    nodeType.prototype.onSelected = function () { this._xhmOnSelected?.(); return _origSel?.apply(this, arguments); };
    nodeType.prototype.onDeselected = function () { this._xhmOnDeselected?.(); return _origDes?.apply(this, arguments); };

    const _origConfigure = nodeType.prototype.onConfigure;
    nodeType.prototype.onConfigure = function () {
      const r = _origConfigure?.apply(this, arguments);
      queueMicrotask(() => {
        const w = this._pixLiImageWidget;
        if (w?.value) {
          this._pixLiSelectedFilename = w.value;
          refreshFace(this);
          try { updateNativePreview(this, w.value); } catch (_e) {}
        } else refreshFace(this);
      });
      return r;
    };

    const _origRemoved = nodeType.prototype.onRemoved;
    nodeType.prototype.onRemoved = function () {
      document.querySelector(".pix-li-popup")?._pixClose?.();
      try { this._xhmLangOff?.(); } catch (_e) {}
      this._xhmLangOff = null;
      try { this._xhmFloorOff?.(); } catch (_e) {}
      try { this._xhmThemeOff?.(); } catch (_e) {}
      if (_activeNode === this) _activeNode = null;
      return _origRemoved?.apply(this, arguments);
    };
  },

  nodeCreated(node) {
    if (node.comfyClass !== CLASS) return;
    // 端口中文名（后端 RETURN_NAMES 已是中文，这里兜老工作流里的英文）
    import("../shared/output_labels.mjs").then((m) => m.xhLabelOutputs(node)).catch(() => {});
    setupNode(node);
  },
});

// Ctrl+V 粘贴到当前选中的这个节点
installLoaderPaste(() => _activeNode, {
  afterUpload: (node, saved) => { if (saved) refreshFace(node); },
  onError: (err) => console.error("[加载图像(带遮罩)] 粘贴失败", err),
});

window.addEventListener("keydown", (e) => {
  if (!_activeNode) return;
  if (e.key !== "PageUp" && e.key !== "PageDown") return;
  const tag = (e.target?.tagName || "").toUpperCase();
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.target?.isContentEditable) return;
  e.preventDefault(); e.stopPropagation();
  pickByOffset(_activeNode, e.key === "PageUp" ? -1 : +1);
}, true);
