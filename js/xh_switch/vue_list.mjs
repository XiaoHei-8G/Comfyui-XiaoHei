// 多路开关（XiaoHei）· Nodes 2.0 行列表（每行一个 DOM widget，输入圆点落在行上）。
// 1:1 复刻 ComfyUI-Pixaroma / js/switch/vue_list.mjs，只改类名 / 控件名 / 中英对照。
//
// 圆点怎么落到行上（ComfyUI 前端 >= ~1.45，已对照前端源码实测）：
//   * NodeSlots.vue 用 `nonWidgetedInputs()` 画左上角圆点列 —— 凡是带 `widget` 标记的
//     输入都不进那一列。带标记的输入从列里消失。
//   * NodeWidgets.vue 把每个控件渲染成三列子网格行，第一列就是真的 <InputSlot dot-only>，
//     在该控件带 `slotMetadata` 时出现。那个圆点是真槽位（下标、连线交互、位置跟踪都对），
//     不是装饰。
//   * useGraphNodeManager.buildSlotMetadata() 同时按 `input.name` 和 `input.widget.name`
//     建槽位元数据索引，safeWidgetMapper 把它挂到同名控件上。
// ⇒ 每个输入造一个 DOM widget，名字与该输入的 `widget` 标记一致，Vue 就把圆点画在
//   控件自己那一行 —— 跟经典布局一样。
//
// 经典渲染器不受影响：那边不造任何 widget（行由 render.mjs 用 canvas 画在圆点 Y 上），
// index.js 的 onSerialize 把 `widget` 标记从存档里剥掉，两个渲染器保存的文件一致。
//
// 响应式注意：Nodes 2.0 里 node.inputs / node.widgets 是装在活节点上的 shallowReactive
// 数组，push/remove widget 会触发重渲染，但改数组里某个槽位的字段（如 slot.widget）不会。
// 所以标记完槽位后整体重新赋值 node.inputs 强制重读。

import { readState, getUpstreamType, setActiveRow } from "./core.mjs";
import { passComfyShortcut } from "../shared/text_shortcuts.mjs";
import { applyAdaptiveCanvasOnly, keepRowWhenWired } from "../shared/nodes2.mjs";
import { installNodeAccent } from "../shared/node_settings.mjs";
import { removeNodeWidget } from "../shared/remove_widget.mjs";
import { lockDomWidgetHeight } from "../xh_ui_kit.js";
import { t } from "./i18n.mjs";

const BRAND = "#E8A33C";
const ROW_MIN_H = 24; // 与 24px 槽位圆点行高一致
const WIDGET_TYPE = "xh_switch_row";
const ROW_WIDGET_NAME = (idx1) => `xhsw_row_${idx1}`;

function injectCSS() {
  if (document.getElementById("xh-switch-css")) return;
  const s = document.createElement("style");
  s.id = "xh-switch-css";
  s.textContent = `
    /* margin-block: 前端 1.61 起每行线终点画在该行量到的高度中点，但行本身按圆点列高度
       （--node-widget-height，24px）画。22px 的盒会让每行的线终点往上一行偏 2px（第 19 行的
       线落到第 18 行）。用 margin 把量到的高度补成与圆点列一致；可见盒仍 22px。max(0px)：
       浏览器字号小时圆点列比盒矮，行就按盒高撑开，负 margin 只会让两行贴上。 */
    .xh-sw-row {
      display:flex; align-items:center; gap:8px; min-height:${ROW_MIN_H - 2}px;
      margin-block:max(0px, calc((var(--node-widget-height, ${ROW_MIN_H}px) - ${ROW_MIN_H - 2}px) / 2));
      box-sizing:border-box; border-radius:6px; padding:0 8px;
      border:1px solid rgba(255,255,255,0.12); background:rgba(255,255,255,0.04);
      cursor:pointer; user-select:none;
    }
    .xh-sw-row:hover { border-color:rgba(255,255,255,0.30); }
    .xh-sw-row.active { border-color:var(--pix-acc,${BRAND}); background:color-mix(in srgb, var(--pix-acc,${BRAND}) 12%, transparent); }
    .xh-sw-row.active:hover { border-color:var(--pix-acc,${BRAND}); }
    .xh-sw-row.trailing { cursor:default; opacity:0.5; border-style:dashed; }
    .xh-sw-row.trailing:hover { border-color:rgba(255,255,255,0.12); }
    .xh-sw-num { flex:none; min-width:50px; color:rgba(255,255,255,0.55); font:12px 'Segoe UI',-apple-system,sans-serif; white-space:nowrap; }
    .xh-sw-label {
      flex:1; min-width:0; color:#d8d8d8; font:12px 'Segoe UI',-apple-system,sans-serif;
      white-space:nowrap; overflow:hidden; text-overflow:ellipsis;
    }
    .xh-sw-row.trailing .xh-sw-label { color:#aaa; font-style:italic; }
    /* 可改名的行名字框：没悬停/聚焦时像普通文字，一排行不会显得全是输入框。 */
    .xh-sw-name {
      flex:1; min-width:0; box-sizing:border-box; height:18px;
      background:transparent; border:1px solid transparent; border-radius:4px;
      color:#d8d8d8; font:12px 'Segoe UI',-apple-system,sans-serif;
      padding:1px 4px; outline:none; cursor:text; text-overflow:ellipsis;
    }
    .xh-sw-name:hover { border-color:rgba(255,255,255,0.18); }
    .xh-sw-name:focus { border-color:var(--pix-acc,${BRAND}); background:#1d1d1d; }
    .xh-sw-name::placeholder { color:#888; }
    .xh-sw-toggle {
      position:relative; width:28px; height:14px; border-radius:7px; flex:none; box-sizing:border-box;
      border:1px solid rgba(255,255,255,0.18); background:rgba(255,255,255,0.06);
    }
    .xh-sw-row.active .xh-sw-toggle { border-color:var(--pix-acc,${BRAND}); background:var(--pix-acc,${BRAND}); }
    .xh-sw-knob { position:absolute; top:2px; left:2px; width:8px; height:8px; border-radius:50%; background:#ccc; transition:left .1s ease; }
    .xh-sw-row.active .xh-sw-knob { left:16px; background:#fff; }
    .xh-sw-row.trailing .xh-sw-toggle { visibility:hidden; }

    /* Vue 在悬停或已接线前把控件行的圆点画成 opacity 0。我们的行就是输入本身，
       所以每颗圆点都要一直显示 —— 否则空行看起来不像能接线的地方。 */
    .lg-node-widget:has(.xh-sw-row) > div:first-child { opacity:1 !important; }
  `;
  document.head.appendChild(s);
}

// 保证 node.widgets 恰好每个输入槽对应一个行控件，并给每个输入带上指向行控件的
// `widget` 标记（正是这个标记把圆点从顶列挪到行上）。
function syncRowWidgets(node) {
  const inputs = node.inputs || [];
  const rows = node._xhSwRows || (node._xhSwRows = []);

  // 槽位变少：从尾部删掉多余行（行控件按位置对应，尾部删除即可，名字不用改）。
  while (rows.length > inputs.length) {
    removeNodeWidget(node, rows.pop());
  }

  // 槽位变多：补上新行。
  while (rows.length < inputs.length) {
    const el = document.createElement("div");
    el.className = "xh-sw-row";
    installNodeAccent(node, el); // 配色跟随本节点的强调色
    const w = node.addDOMWidget(ROW_WIDGET_NAME(rows.length + 1), WIDGET_TYPE, el, {
      serialize: false, // options.serialize -> 不进 API prompt
      getMinHeight: () => ROW_MIN_H,
    });
    // widget.serialize（顶层）是 LGraphNode.serialize() 读的另一个标记，管工作流存档。
    // 不设的话每行会各占 widgets_values 一格，存档内容随行数变。
    w.serialize = false;
    applyAdaptiveCanvasOnly(w);
    // 家族锁高：钉死行高 24px（1.61.17 起 computeSize 优先；顺带抹掉 computeLayoutSize）。
    lockDomWidgetHeight(w, ROW_MIN_H);
    // 前端 1.55 起接线的输入会隐藏它的控件；每一行都有用，不能被隐藏。
    keepRowWhenWired(w);
    rows.push(w);
  }

  // 绑定 槽位 -> 行控件：`_widget` 是 litegraph 的直接绑定；`widget` 是两个渲染器都读的标记。
  let changed = false;
  for (let i = 0; i < inputs.length; i++) {
    const slot = inputs[i];
    const w = rows[i];
    if (!slot || !w) continue;
    const name = ROW_WIDGET_NAME(i + 1);
    if (slot.widget?.name !== name) {
      slot.widget = { name };
      changed = true;
    }
    if (slot._widget !== w) slot._widget = w;
  }

  // shallowReactive 只跟踪数组本身、看不到槽位里刚写的字段，整体重新赋值强制重读。
  if (changed) node.inputs = inputs.slice();
}

// 按当前槽位与状态重画每行内容。
function renderRows(node) {
  const inputs = node.inputs || [];
  const rows = node._xhSwRows || [];
  const state = readState(node);
  const activeIndex = state.activeIndex ?? 0; // 1 起始；0 = 无
  const labels = state.labels ?? {};

  for (let i = 0; i < rows.length && i < inputs.length; i++) {
    const rowEl = rows[i].element;
    if (!rowEl) continue;

    const slotIdx1 = i + 1;
    const slot = inputs[i];
    const connected = slot != null && slot.link != null;
    const isTrailing = !connected && slotIdx1 === inputs.length;
    const isActive = connected && activeIndex === slotIdx1;

    rowEl.className =
      "xh-sw-row" + (isActive ? " active" : "") + (isTrailing ? " trailing" : "");
    rowEl.innerHTML = "";

    // 左：固定的行号（跟 Python 路由用的槽名 input_N 对应）。
    const numEl = document.createElement("span");
    numEl.className = "xh-sw-num";
    numEl.textContent = t("inputN", slotIdx1);

    const custom = labels[slotIdx1];
    const type = connected ? getUpstreamType(node, slotIdx1) : null;
    const usefulType = type && type !== "*" ? type : null;

    // 已接线的行给可编辑名字框；尾部空行给暗一点的「(空)」。
    let labelEl;
    if (connected && !isTrailing) {
      labelEl = document.createElement("input");
      labelEl.type = "text";
      labelEl.className = "xh-sw-name";
      labelEl.maxLength = 64;
      labelEl.spellcheck = false;
      labelEl.value = custom || "";
      labelEl.placeholder = usefulType ? usefulType.toLowerCase() : t("placeholderName");
      labelEl.title = t("nameTip");
      labelEl.addEventListener("keydown", (e) => {
        // Ctrl/Cmd+S + Ctrl/Cmd+Enter 放行给 ComfyUI；失焦会把名字先提交（UI#44）
        if (passComfyShortcut(e, labelEl, { blur: true })) return;
        e.stopPropagation(); // 打字不要触发画布快捷键
        if (e.key === "Enter") { e.preventDefault(); labelEl.blur(); }
        else if (e.key === "Escape") {
          e.preventDefault();
          labelEl.value = readState(node).labels?.[slotIdx1] || "";
          labelEl.blur();
        }
      });
      const commitName = () => {
        const v = labelEl.value.trim();
        const st = readState(node);
        if (!st.labels) st.labels = {};
        if (v) st.labels[slotIdx1] = v;
        else delete st.labels[slotIdx1];
        // 与经典画布读的同一份 state.labels：这里起的名字在经典渲染下也看得到。
        // 不在这里重绘（会把正在输入的光标顶掉）。
        node.graph?.setDirtyCanvas?.(true, true);
      };
      labelEl.addEventListener("change", commitName);
      labelEl.addEventListener("blur", commitName);
    } else {
      labelEl = document.createElement("span");
      labelEl.className = "xh-sw-label";
      // 尾部空行可能带着等线的名字（粘贴时恢复了复制过来的行名），
      // 经典画布会把它暗着显示出来；这里保持一致。
      labelEl.textContent = isTrailing
        ? (custom || t("empty"))
        : (usefulType ? usefulType.toLowerCase() : "");
      labelEl.title = labelEl.textContent;
    }

    const toggleEl = document.createElement("span");
    toggleEl.className = "xh-sw-toggle";
    const knob = document.createElement("span");
    knob.className = "xh-sw-knob";
    toggleEl.appendChild(knob);

    rowEl.append(numEl, labelEl, toggleEl);

    rowEl.onclick = null;
    rowEl.title = "";
    if (connected && !isTrailing) {
      rowEl.title = t("rowTip");
      rowEl.onclick = (e) => {
        if (e.target === labelEl) return; // 点名字框 = 改名，不是激活
        e.stopPropagation();
        setActiveRow(node, slotIdx1);
      };
    }
  }
}

// 为 Nodes 2.0 造行控件并接上 core.mjs 每次槽位 / 状态变化后调用的刷新钩子。
export function buildSwitchVueList(node) {
  injectCSS();
  const refresh = () => {
    syncRowWidgets(node);
    renderRows(node);
  };
  node._xhSwRefresh = refresh;
  refresh();
  return { render: refresh };
}

// 撤销 buildSwitchVueList：删掉全部行控件与 `widget` 标记，回到经典形态
// （圆点在左上列，行由 render.mjs 在 canvas 上画）。
export function teardownSwitchVueList(node) {
  // 先读再删：removeWidget 会顺手清掉已绑定输入的标记，下面那个改判会看不见。
  let changed = (node.inputs || []).some((slot) => slot && slot.widget);
  const rows = node._xhSwRows || [];
  for (const w of rows) removeNodeWidget(node, w);
  node._xhSwRows = [];
  node._xhSwRefresh = null;

  // 去掉标记，让 NodeSlots.vue 把圆点放回顶列，经典渲染也不会看到多余的 widget 字段。
  for (const slot of node.inputs || []) {
    if (!slot) continue;
    if (slot.widget) changed = true;
    if ("widget" in slot) delete slot.widget;
    if ("_widget" in slot) delete slot._widget;
  }
  if (changed && node.inputs) node.inputs = node.inputs.slice();
}
