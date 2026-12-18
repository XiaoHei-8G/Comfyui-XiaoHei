// 多路开关（XiaoHei）— 槽位管理与状态助手。
// 1:1 复刻 ComfyUI-Pixaroma / js/switch/core.mjs，只改接线标识与家族规范化：
//   state 属性: switchState → xhSwitchState（node.properties.xhSwitchState）
//   class_type: PixaromaSwitch → XHSwitch
// 绘制在 onDrawForeground（index.js 打补丁），点击在 onMouseDown。
// 无自定义 widget；不覆盖 slot.pos。
//
// 状态形状：node.properties.xhSwitchState = { activeIndex, labels, visibleCount }
//   activeIndex  - 当前激活槽位的 1 起始下标（0 = 无）
//   labels       - { [槽位下标1]: 名字字符串 }
//   visibleCount - 当前显示的输入槽数量

import { app } from "../../../scripts/app.js";
import { notifyRouterChanged } from "../shared/router_changed.mjs";
import { ROW_H, TOP_PAD } from "./render.mjs";
import { isVueNodes } from "../shared/nodes2.mjs";
import { t } from "./i18n.mjs";

export const STATE_PROP = "xhSwitchState";
export const MAX_INPUTS = 32;

// LiteGraph / Vue 在输入圆点旁显示的名字。
//  - Classic：零宽空格（非空且看不见），这样 LiteGraph 不会在自绘行文字上再压一层原生标签。
//  - Nodes 2.0：真正的名字（家族语言化「输入 N」/「input N」），因为 Vue 会在圆点旁渲染
//    slot.label（InputSlot.vue），而那边我们不画东西，空着像没做完。**不**用上游类型：
//    类型会在读档连线解析后变化，把工作流标脏；类型显示在行里（vue_list.mjs）。
export function slotDisplayLabel(node, slotIdx1) {
  return isVueNodes() ? t("inputN", slotIdx1) : "\u200b";
}

// 给每个输入槽重新应用 slotDisplayLabel（差异门控：没变就不写，
// 免得一个保存干净的流程在打开时被标成「已修改」）。断线后调用，
// 让按序号生成的标签跟上槽位前移。
export function refreshSlotLabels(node) {
  if (!node.inputs) return;
  for (let i = 0; i < node.inputs.length; i++) {
    const lbl = slotDisplayLabel(node, i + 1);
    if (node.inputs[i].label !== lbl) node.inputs[i].label = lbl;
  }
  const out = node.outputs?.[0];
  const outLbl = t("slotOutput");
  if (out && out.label !== outLbl) out.label = outLbl;
}

const SLOT_NAME = (i) => `input_${i}`; // 1 起始

// LiteGraph 默认节点高度公式：body 高 = TOP_PAD + slotCount * ROW_H + BOT_PAD
// 这里 BOT_PAD 留 8，节点底部不顶死。
const BOT_PAD = 8;
const DEFAULT_W = 260;
// 新拖出来的节点最小 body 高度；configure() 会用存档里的 node.size 覆盖，老流程保原尺寸。
const MIN_BODY_H = 60;

function defaultState() {
  return { activeIndex: 0, labels: {}, visibleCount: 1 };
}

export function readState(node) {
  if (!node.properties) node.properties = {};
  if (!node.properties[STATE_PROP]) {
    node.properties[STATE_PROP] = defaultState();
  }
  return node.properties[STATE_PROP];
}

export function isSlotConnected(node, slotIdx1) {
  const slot = node.inputs?.[slotIdx1 - 1];
  return slot != null && slot.link != null;
}

// 清掉 Python INPUT_TYPES 自动造出来的全部原生输入槽（倒序走，避免下标偏移）。
function clearNativeInputs(node) {
  if (!node.inputs) return;
  for (let i = node.inputs.length - 1; i >= 0; i--) {
    node.removeInput(i);
  }
}

// 幂等的槽位规范化 —— onNodeCreated 和 onConfigure（撤销恢复路径）都能安全调用。保证：
//   - 恰好存在 `target` 个槽，且连续命名 input_1..input_N；
//   - 槽 label 正确（Classic 零宽空格 / 2.0「输入 N」）；
//   - state.visibleCount === node.inputs.length；
//   - 节点高度匹配槽数量。
//
// target = max(已接线数 + 1 个尾部空行, 1)，封顶 MAX_INPUTS。
export function normalizeSlots(node) {
  if (!node.inputs) return;
  const state = readState(node);

  // 调整前后的槽数量；只有槽数真的变了才改节点高度（普通读档不该动 node.size，
  // 否则会把干净工作流标成「已修改」——issue #39）。
  const beforeLen = node.inputs.length;

  // 数一下现在有几根活线。
  let connected = 0;
  for (const s of node.inputs) {
    if (s.link != null) connected++;
  }

  // 目标槽数：已接线数 + 1 个尾部空行，封顶 MAX_INPUTS。
  // 不用 state.visibleCount —— 它可能来自老快照（比如旧版本存档里 32 个槽）。
  const target = Math.min(
    Math.max(connected + (connected < MAX_INPUTS ? 1 : 0), 1),
    MAX_INPUTS,
  );

  // 删掉尾部多余的空槽，停在最后一个已接线的槽。
  while ((node.inputs.length || 0) > target) {
    const last = node.inputs[node.inputs.length - 1];
    if (last && last.link != null) break;
    node.removeInput(node.inputs.length - 1);
  }

  // 不够就往尾部补空槽。
  while ((node.inputs.length || 0) < target) {
    addInputSlot(node, node.inputs.length + 1);
  }

  // 重设每个槽的名字与显示标签；只在真的不同时才写（重复赋同一个字符串在部分
  // LiteGraph 分支里仍算改过槽位，会无端把流程标脏）。
  for (let i = 0; i < node.inputs.length; i++) {
    const nm = SLOT_NAME(i + 1);
    if (node.inputs[i].name !== nm) node.inputs[i].name = nm;
    const lbl = slotDisplayLabel(node, i + 1);
    if (node.inputs[i].label !== lbl) node.inputs[i].label = lbl;
  }
  const out = node.outputs?.[0];
  if (out) {
    const outLbl = t("slotOutput");
    if (out.label !== outLbl) out.label = outLbl;
  }

  if (state.visibleCount !== node.inputs.length) state.visibleCount = node.inputs.length;
  const w = Math.max(node.size[0] || 0, DEFAULT_W);
  if (node.size[0] !== w) node.size[0] = w;
  // 只有槽数量真的变了才调高度（连线 / 断线 / 新拖出节点）；
  // 普通读档保存的高度说了算，不碰。
  if (node.inputs.length !== beforeLen) {
    const h = computeNodeHeight(node.inputs.length);
    if (node.size[1] !== h) node.size[1] = h;
  }

  // 清理永远指不到任何行的名字键：非数字、小于 1、超出 MAX_INPUTS。
  // 有意**不**按 node.inputs.length 清理：clone()（复制粘贴 / Ctrl+D / Alt 拖拽）
  // 会先把节点的链接全部置空再 configure，这里会一下看到「没线」的节点、裁到只剩一行，
  // 把第 2 行往后的名字全删掉（粘贴回来只剩第一个名字的根因）。行随后由落地的线重建，
  // 渲染只读当前存在行的 labels[row]，多出来的键无害。
  // typeof 检查防止手改 / 外来流程把 labels 存成非对象时 delete 直接崩。
  if (state.labels && typeof state.labels === "object") {
    for (const key in state.labels) {
      const k = parseInt(key, 10);
      if (!Number.isFinite(k) || k < 1 || k > MAX_INPUTS) {
        delete state.labels[key];
      }
    }
  }

  // 只在 activeIndex 真的没设（0 / undefined / 超出当前槽数）时才自动找回；
  // 有效范围里的值一律信任（那是用户保存的意图）。
  // 不要在这里加 `inputs[i].link != null` 检查：读档时 LiteGraph 可能还没回填 link，
  // 旧实现会在每次重载时把保存的 activeIndex=2 抢改成 1。
  // connected > 0 这一半是复制粘贴修复的另一半：一根线都没有时槽数还不能作准
  // （clone 先清空所有链接再恢复），此时把 activeIndex 清零会让粘贴回来的开关
  // 路由到「最后接上的那一行」而不是复制时选的那一行。
  const currentActive = state.activeIndex;
  const inRange = currentActive >= 1 && currentActive <= node.inputs.length;
  const onEmptyTrailing =
    inRange &&
    currentActive === node.inputs.length &&
    node.inputs[currentActive - 1]?.link == null;
  if ((!inRange || onEmptyTrailing) && connected > 0) {
    let firstConnected = 0;
    for (let i = 0; i < node.inputs.length; i++) {
      if (node.inputs[i]?.link != null) {
        firstConnected = i + 1;
        break;
      }
    }
    state.activeIndex = firstConnected; // 一根都没接则为 0
  }

  updateOutputType(node);
  app.graph?.setDirtyCanvas?.(true, true);
  node._xhSwRefresh?.(); // 重新渲染 Nodes 2.0 DOM 行（经典渲染下是 no-op）
}

// 追加一个输入槽。Classic 下 label 为零宽空格，抑制 LiteGraph 原生标签渲染，
// 同时 input 名字（input_N）保持完整供 Python 路由。
function addInputSlot(node, idx1) {
  const slot = node.addInput(SLOT_NAME(idx1), "*");
  slot.label = slotDisplayLabel(node, idx1);
  return slot;
}

// 与自绘布局匹配的节点高度。
function computeNodeHeight(slotCount) {
  return TOP_PAD + slotCount * ROW_H + BOT_PAD;
}

// 经典画布布局需要的高度（含新拖出节点的舒适下限）。
export function legacyBodyHeight(node) {
  return Math.max(computeNodeHeight(node.inputs?.length || 1), MIN_BODY_H);
}

// 新节点创建时调用（index.js 的 onNodeCreated）：清掉 32 个自动槽再规范化。
export function setupNode(node) {
  clearNativeInputs(node);
  normalizeSlots(node);
  node.size[1] = Math.max(node.size[1], MIN_BODY_H);
}

// onConfigure 之后调用（读档 / 撤销恢复）。
export function restoreFromProperties(node) {
  normalizeSlots(node);
}

// 解析某一行（1 起始）上游输出类型；未接线 / 链路断了返回 null。
export function getUpstreamType(node, slotIdx1) {
  const slot = node.inputs?.[slotIdx1 - 1];
  const linkId = slot?.link;
  if (linkId == null) return null;
  let link = node.graph?.links?.[linkId];
  if (!link && typeof node.graph?.links?.get === "function") {
    link = node.graph.links.get(linkId);
  }
  if (!link) return null;
  const upstream = node.graph?.getNodeById?.(link.origin_id);
  const upType = upstream?.outputs?.[link.origin_slot]?.type;
  return upType || null;
}

// 让输出槽类型跟随激活行的上游类型；无激活 / 解析不到时回落 "*"。
// 激活行接了线但上游类型还解不出（读档中、节点未就位）时保留已存类型，不改成 "*"。
export function updateOutputType(node) {
  const state = readState(node);
  const out = node.outputs?.[0];
  if (!out) return;
  const hasActiveLink =
    state.activeIndex >= 1 && node.inputs?.[state.activeIndex - 1]?.link != null;
  const upType = hasActiveLink ? getUpstreamType(node, state.activeIndex) : null;
  if (upType) {
    if (out.type !== upType) out.type = upType;
  } else if (!hasActiveLink) {
    if (out.type !== "*") out.type = "*";
  }
}

// 把某一行设为激活（互斥：同时只有一行激活）。未接线 / 尾部空行 / 已是激活时 no-op。
export function setActiveRow(node, slotIdx1) {
  const inputs = node.inputs || [];
  const slot = inputs[slotIdx1 - 1];
  const connected = slot != null && slot.link != null;
  const isTrailing = !connected && slotIdx1 === inputs.length;
  if (!connected || isTrailing) return false;
  const state = readState(node);
  if (state.activeIndex === slotIdx1) return false;
  state.activeIndex = slotIdx1;
  updateOutputType(node);
  app.graph?.setDirtyCanvas?.(true, true);
  node._xhSwRefresh?.();
  // 告诉那些「显示接进来是什么」的下游节点：活分支换了。只在用户点击触发的
  // 真实变化里发（上面 no-op 早退保证不会误发）。
  notifyRouterChanged(node);
  return true;
}

export function handleConnect(node, slotIdx1) {
  const state = readState(node);

  // 换线检测：这个槽刚排了断线，立刻取消 —— 用户往已接线的槽拖了新线，
  // 槽位保持不动换上新线。
  let wasReplace = false;
  if (node._xhPendingDisconnects?.has(slotIdx1)) {
    clearTimeout(node._xhPendingDisconnects.get(slotIdx1));
    node._xhPendingDisconnects.delete(slotIdx1);
    wasReplace = true;
  }

  // configure 之后那一波连线重放不是用户操作，是节点自己的线回来了。
  // 粘贴 / Ctrl+D / Alt 拖拽克隆都是先 add + configure，再在同一 tick 里重连所有线；
  // 这些连线上必须把行补回来（clone 清空链接时行被裁掉了），但不能抢走激活行，
  // 否则粘贴回来的开关路由的是最后接上那一行。_xhSwRestoring 由 index.js 的
  // configure 包装器在 tick 结束时放下。
  if (!node._xhSwRestoring) state.activeIndex = slotIdx1;

  // 只有「新连到尾部空行」才长行；换线不长（保持槽数）。
  if (!wasReplace) {
    const isLast = slotIdx1 === (node.inputs?.length || 0);
    if (isLast && (node.inputs?.length || 0) < MAX_INPUTS) {
      addInputSlot(node, (node.inputs?.length || 0) + 1);
      state.visibleCount = node.inputs.length;
      node.size[1] = computeNodeHeight(state.visibleCount);
    }
  }

  updateOutputType(node);
  app.graph?.setDirtyCanvas?.(true, true);
  node._xhSwRefresh?.();
}

export function handleDisconnect(node, slotIdx /* 1 起始 */) {
  if (!node._xhPendingDisconnects) node._xhPendingDisconnects = new Map();
  if (node._xhPendingDisconnects.has(slotIdx)) {
    clearTimeout(node._xhPendingDisconnects.get(slotIdx));
  }
  const timer = setTimeout(() => {
    node._xhPendingDisconnects.delete(slotIdx);
    actuallyDisconnect(node, slotIdx);
  }, 0);
  node._xhPendingDisconnects.set(slotIdx, timer);
}

function actuallyDisconnect(node, slotIdx /* 1 起始 */) {
  // 节点在延迟回调前被删了就直接退出。
  if (!node.graph) return;

  const state = readState(node);
  const wasActive = state.activeIndex === slotIdx;
  const slotCount = node.inputs?.length || 0;

  // 1. 删槽，后面的槽自动前移一格。
  if (slotIdx >= 1 && slotIdx <= slotCount) {
    node.removeInput(slotIdx - 1);
  }

  // 2. 剩下的槽重命名，序号保持连续。
  if (node.inputs) {
    for (let i = 0; i < node.inputs.length; i++) {
      node.inputs[i].name = `input_${i + 1}`;
    }
  }

  // 3. 名字表跟着前移。
  const oldLabels = state.labels || {};
  const newLabels = {};
  for (const key in oldLabels) {
    const k = parseInt(key, 10);
    if (!Number.isFinite(k)) continue;
    if (k < slotIdx) newLabels[k] = oldLabels[key];
    else if (k > slotIdx) newLabels[k - 1] = oldLabels[key];
  }
  state.labels = newLabels;

  // 4. 激活行连锁处理。
  const inputs = node.inputs || [];
  if (wasActive) {
    const above = slotIdx - 1;
    const below = slotIdx;
    if (above >= 1 && inputs[above - 1]?.link != null) {
      state.activeIndex = above;
    } else if (below >= 1 && below <= inputs.length && inputs[below - 1]?.link != null) {
      state.activeIndex = below;
    } else {
      state.activeIndex = 0; // 没有已接线的行了，下次运行 Python 会明确报错
    }
  } else if (state.activeIndex > slotIdx) {
    // 激活行前移了一格。
    state.activeIndex -= 1;
  }

  // 5. 维持「尾部始终留一个空行」。
  const last = inputs[inputs.length - 1];
  if (inputs.length === 0) {
    addInputSlot(node, 1);
  } else if (last && last.link != null && inputs.length < MAX_INPUTS) {
    addInputSlot(node, inputs.length + 1);
  }

  // 6. 更新 visibleCount 与高度。
  state.visibleCount = node.inputs?.length || 1;
  node.size[1] = computeNodeHeight(state.visibleCount);

  updateOutputType(node);
  refreshSlotLabels(node);

  // 7. 重绘。
  node.graph?.setDirtyCanvas?.(true, true);
  node._xhSwRefresh?.();
}
