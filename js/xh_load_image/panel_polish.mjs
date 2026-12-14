// Per-mode panel post-processors for 小黑·加载图片. Adapted from
// js/image_resize/index.js; class names use the .pix-li-* family that the
// scoped CSS in ui.mjs targets. Keeps Image Resize untouched.

import { t } from "./i18n.mjs";

// 取当前语言下的内嵌标签（不缓存，切语言后下一次构建就是新语言）
const inlineLabel = (mode) => ({
  max_mp: t().inlineMaxMp,
  longest_side: t().inlineLongest,
  scale_factor: t().inlineScale,
}[mode]);

// Single-input modes: drop the section header, move the name INTO the input.
export function applyInlineLabel(panel, mode) {
  const label = inlineLabel(mode);
  if (!label) return;
  panel.querySelector(".pix-li-panel-label")?.remove();
  const num = panel.querySelector(".pix-li-numinput");
  if (!num || num.querySelector(".pix-li-inline-label")) return;
  const lab = document.createElement("span");
  lab.className = "pix-li-inline-label";
  lab.textContent = label;
  num.insertBefore(lab, num.firstChild);
  num.classList.add("pix-li-num-labeled");
}

// Fit/Crop (W × H): W/H labels inside inputs, drop redundant size text, reflow
// into two columns (W/H/swap stacked left, aspect rect right).
export function applyWHLayout(panel) {
  const fields = [...panel.querySelectorAll(".pix-li-wh-field")];
  const tags = [t().tagW, t().tagH];
  fields.forEach((f, i) => {
    f.querySelector(".pix-li-wh-label")?.remove();
    const num = f.querySelector(".pix-li-numinput");
    if (num && !num.querySelector(".pix-li-inline-label")) {
      const lab = document.createElement("span");
      lab.className = "pix-li-inline-label";
      lab.textContent = tags[i] || "";
      num.insertBefore(lab, num.firstChild);
      num.classList.add("pix-li-num-labeled");
    }
  });
  panel.querySelector(".pix-li-wh-rect-label")?.remove();

  const row = panel.querySelector(".pix-li-wh-row");
  const swap = panel.querySelector(".pix-li-swap");
  const preview = panel.querySelector(".pix-li-wh-preview");
  if (row && fields.length === 2 && preview && !panel.querySelector(".pix-li-wh-grid")) {
    const grid = document.createElement("div");
    grid.className = "pix-li-wh-grid";
    const col = document.createElement("div");
    col.className = "pix-li-wh-col";
    col.append(fields[0], fields[1]);
    if (swap) col.append(swap);
    grid.append(col, preview);
    row.replaceWith(grid);
  }
}

// Crop-to-fill extras: Fill/Crop scale toggle + 3×3 anchor picker.
export function applyCoverControls(node, panel, readState, writeState, onChange) {
  const state = readState(node);

  const swap = panel.querySelector(".pix-li-swap");
  if (swap && !panel.querySelector(".pix-li-fillcrop")) {
    const row = document.createElement("div");
    row.className = "pix-li-swaprow";
    const toggle = document.createElement("div");
    toggle.className = "pix-li-fillcrop";
    const fillOpt = document.createElement("div");
    fillOpt.textContent = t().fillMode; fillOpt.dataset.cropScale = "1";
    fillOpt.title = t().fillModeTip;
    const cropOpt = document.createElement("div");
    cropOpt.textContent = t().cropMode; cropOpt.dataset.cropScale = "0";
    cropOpt.title = t().cropModeTip;
    const scaleOn = state.crop_scale !== false;
    fillOpt.classList.toggle("active", scaleOn);
    cropOpt.classList.toggle("active", !scaleOn);
    toggle.append(fillOpt, cropOpt);
    swap.replaceWith(row);
    row.append(swap, toggle);
    toggle.addEventListener("click", (e) => {
      const opt = e.target.closest("[data-crop-scale]");
      if (!opt) return;
      const on = opt.dataset.cropScale === "1";
      writeState(node, { ...readState(node), crop_scale: on });
      fillOpt.classList.toggle("active", on);
      cropOpt.classList.toggle("active", !on);
      onChange?.();
    });
  }

  const preview = panel.querySelector(".pix-li-wh-preview");
  if (preview && !panel.querySelector(".pix-li-anchor")) {
    const ANCHORS = [
      "top-left", "top", "top-right",
      "left", "center", "right",
      "bottom-left", "bottom", "bottom-right",
    ];
    // 九宫格锚点提示：值是 top-left / center 这类契约串，只有显示走语言表
    const ANCHOR_NAMES = {
      "top-left": t().anchorTopLeft, "top": t().anchorTop, "top-right": t().anchorTopRight,
      "left": t().anchorLeft, "center": t().anchorCenter, "right": t().anchorRight,
      "bottom-left": t().anchorBottomLeft, "bottom": t().anchorBottom, "bottom-right": t().anchorBottomRight,
    };
    const cur = state.crop_anchor || "center";
    const grid = document.createElement("div");
    grid.className = "pix-li-anchor";
    grid.title = t().anchorHint;
    for (const a of ANCHORS) {
      const cell = document.createElement("div");
      cell.className = "pix-li-anchor-cell" + (a === cur ? " active" : "");
      cell.dataset.anchor = a;
      cell.title = ANCHOR_NAMES[a] || a;
      grid.appendChild(cell);
    }
    preview.replaceWith(grid);
    grid.addEventListener("click", (e) => {
      const cell = e.target.closest(".pix-li-anchor-cell");
      if (!cell) return;
      writeState(node, { ...readState(node), crop_anchor: cell.dataset.anchor });
      for (const c of grid.children) c.classList.toggle("active", c === cell);
      onChange?.();
    });
  }
}
