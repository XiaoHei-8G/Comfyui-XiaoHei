// 多路开关（XiaoHei）— XHSwitch 前端入口。
// 1:1 复刻 ComfyUI-Pixaroma / js/switch/index.js（MIT），改动：
//   · 类名 / 隐藏输入 / 状态属性 / 内部字段全部换成 XH 前缀（xh-sw-* / xhSwitchState / XHSwitchState / _xhSw*）
//   · 读档窗口守卫改用家族共享的 isGraphLoading()（shared/graph_loading.mjs，同样包了 app.loadGraphData）
//   · 文案走 i18n.mjs（中/EN 跟随家族语言桥）；帮助与配色入口走家族 shared/help + node_settings
//
// 这是 N 进 1 的多路开关：每行一个开关，点亮哪一行就把哪一行的值原样送出去。
// 渲染沿用 Image Compare / 原版 Switch 的模式：onDrawForeground 在跟 LiteGraph 原生输入圆点
// 相同的 Y 上画行内容，onMouseDown 命中同一批矩形后改状态；Nodes 2.0 则由 vue_list.mjs
// 铺一排行 DOM widget（圆点直接落在行上）。
//
// 状态存在 node.properties.xhSwitchState，提交时由下方 graphToPrompt 钩子注入隐藏输入
// XHSwitchState（家族一键分辨率同款 Pattern #9）。

import { app } from "../../../scripts/app.js";
import { api } from "../../../scripts/api.js";
import {
  setupNode, restoreFromProperties,
  handleConnect, handleDisconnect, setActiveRow,
  refreshSlotLabels, legacyBodyHeight,
  STATE_PROP,
} from "./core.mjs";
import { drawSwitchRows, hitToggle, hitLabel, labelScreenRect } from "./render.mjs";
import { openLabelEditor, cancelEditorForNode } from "./editor.mjs";
import { buildSwitchVueList, teardownSwitchVueList } from "./vue_list.mjs";
import { isVueNodes } from "../shared/nodes2.mjs";
import { onRendererChange, refreshVueNodeSlots } from "../shared/renderer_switch.mjs";
import { registerNodeAccent } from "../shared/node_settings.mjs";
import { refuseRowPromotion } from "../shared/subgraph_wire.mjs";
import { isGraphLoading } from "../shared/graph_loading.mjs";
import { registerNodeHelp } from "../shared/help.mjs";
import { onLangEvent, currentLang } from "../xh_ui_kit.js";
import { t, I18N } from "./i18n.mjs";

const CLASS = "XHSwitch";
const HIDDEN_INPUT_NAME = "XHSwitchState";

// 渲染器切换时重建单个节点的界面：只在用户真的切换设置信号时跑，不在读档路径上。
function applyRenderer(node, vue) {
  try {
    if (vue) {
      // 记住经典渲染下用户调过的高度；Vue 会按自己的布局给高度，不记这一笔的话
      // 一来一回（2.0 再切回来）会把用户调高的节点悄悄缩回最小值。
      node._xhSwLegacyH = node.size?.[1];
      buildSwitchVueList(node);
    } else {
      teardownSwitchVueList(node);
      const min = legacyBodyHeight(node);
      const h = Math.max(min, node._xhSwLegacyH || 0);
      if (node.setSize) node.setSize([node.size[0], h]);
      else node.size[1] = h;
      // 核心把每个输入停在了 Nodes 2.0 行控件的位置上；经典 Switch 不存位置，
      // LiteGraph 自己会把圆点叠回我们画的行上 —— 删掉，不去算。
      for (const slot of node.inputs || []) if (slot && slot.pos) delete slot.pos;
    }
    refreshSlotLabels(node);
    if (vue) refreshVueNodeSlots(node);
    node.setDirtyCanvas?.(true, true);
  } catch (err) {
    console.warn("[XiaoHei] 多路开关：渲染器重建失败", err);
  }
}

app.registerExtension({
  name: "XiaoHei.Switch",

  async beforeRegisterNodeDef(nodeType, nodeData) {
    if (nodeData.name !== CLASS) return;
    if (nodeType.prototype._xhSwitchPatched) return; // 热重载守卫
    nodeType.prototype._xhSwitchPatched = true;

    // Nodes 2.0 的子图控件列表里不提供把行控件提升出去（外面没有控件可画，Run 会送 ""）；
    // 从外面拖线进来仍然正常。
    refuseRowPromotion(nodeType, "xhsw_row_");

    // ── 创建 ─────────────────────────────────────────────────────────────
    const _origCreated = nodeType.prototype.onNodeCreated;
    nodeType.prototype.onNodeCreated = function () {
      _origCreated?.apply(this, arguments);
      setupNode(this);
      // Nodes 2.0：造 DOM 行列表（每个输入一行），并设成 node._xhSwRefresh，
      // core.mjs 在每次槽位 / 状态变化时调用。经典渲染走 onDrawForeground 在画布上画行。
      if (isVueNodes()) buildSwitchVueList(this);
      // 渲染器可以在不刷新页面的情况下切换：跟着重建，否则会空掉（经典→2.0）或重影（2.0→经典）。
      this._xhSwRendererOff = onRendererChange((vue) => applyRenderer(this, vue));
      // 延后恢复，让工作流 JSON 的 node.properties 先填好再读（Vue Compat #8）。
      queueMicrotask(() => restoreFromProperties(this));
    };

    // ── 存档：把渲染用的 widget 标记挡在文件外面 ──────────────────────────
    // Nodes 2.0 里每个输入被标成 widget-backed（vue_list.mjs），LiteGraph 会把
    // 这个标记写进工作流（inputAsSerialisable 输出 `widget: {name}`），
    // 会让存档变样、传到经典渲染器时把我们自己画的圆点藏掉、还会把干净流程标成已修改。
    // 标记纯粹是渲染期的事（读档时 syncRowWidgets 会重建），所以从序列化副本里剥掉。
    // onSerialize 而不是 serialize() 包装：前端 1.53 起图存档走 store 不调 node.serialize()（Vue Compat #29）。
    const _onSerialize = nodeType.prototype.onSerialize;
    nodeType.prototype.onSerialize = function (o) {
      const r = _onSerialize?.apply(this, arguments);
      if (o?.inputs) {
        for (const inp of o.inputs) {
          if (!inp) continue;
          if (inp.widget) delete inp.widget;
          if ("_widget" in inp) delete inp._widget;
        }
      }
      return r;
    };

    // ── 删除 ─────────────────────────────────────────────────────────────
    const _origRemoved = nodeType.prototype.onRemoved;
    nodeType.prototype.onRemoved = function () {
      cancelEditorForNode(this);
      this._xhSwRendererOff?.();
      this._xhSwRendererOff = null;
      if (this._xhSwRestoreTimer) {
        clearTimeout(this._xhSwRestoreTimer);
        this._xhSwRestoreTimer = null;
        this._xhSwRestoring = false;
      }
      if (this._xhPendingDisconnects?.size) {
        for (const timerId of this._xhPendingDisconnects.values()) {
          clearTimeout(timerId);
        }
        this._xhPendingDisconnects.clear();
      }
      return _origRemoved?.apply(this, arguments);
    };

    // ── Configure 闸门（必须包 `configure` 本身，不能只挂 onConfigure 钩子）──
    // LiteGraph 在 configure() 最末尾才调 onConfigure，此时它早已恢复 node.inputs
    // 并替每个槽位重放了 onConnectionsChange。所以闸门要包在 configure 外层，
    // 在重放之前就升起，handleConnect 才不会把行列表级联到 32 个上限。
    const _origConfigureFn = nodeType.prototype.configure;
    nodeType.prototype.configure = function () {
      this._xhSwitchConfiguring = true;
      try {
        if (typeof _origConfigureFn !== "function") {
          console.error("[多路开关] node configure() 缺失，保存的状态没有恢复");
          return undefined;
        }
        return _origConfigureFn.apply(this, arguments);
      } finally {
        this._xhSwitchConfiguring = false;
        // 粘贴 / Ctrl+D / Alt 克隆走 _deserializeItems：先加节点 + configure，
        // 之后（同一 tick 内）再重连所有线。_xhSwRestoring 撑过这一波，
        // 让重连把行补回来但不抢走复制时选中的激活行；0ms 定时器在 tick 结束时放下。
        this._xhSwRestoring = true;
        clearTimeout(this._xhSwRestoreTimer);
        this._xhSwRestoreTimer = setTimeout(() => {
          this._xhSwRestoring = false;
          this._xhSwRestoreTimer = null;
        }, 0);
      }
    };

    // ── Configure 钩子（在 configure 内部跑，上面的闸门还升着）──────────────
    const _origConfigure = nodeType.prototype.onConfigure;
    nodeType.prototype.onConfigure = function (info) {
      const r = _origConfigure?.apply(this, arguments);
      // 同步规范化：properties 与 inputs 都已恢复，清理赶在下一次绘制之前，
      // 不会闪一下 32 个原生槽。
      restoreFromProperties(this);
      return r;
    };

    // ── 连线变化 ──────────────────────────────────────────────────────────
    // configure 窗口内、或整图读档窗口内（isGraphLoading：loadGraphData 之后
    // 图级别的连线重放）都不改状态 —— 后者正是重载 / 切标签时激活行被重置的根因。
    const _origOnConnectionsChange = nodeType.prototype.onConnectionsChange;
    nodeType.prototype.onConnectionsChange = function (
      type, slotIndex, isConnected, link, ioSlot
    ) {
      if (type === 1 /* INPUT */ && !this._xhSwitchConfiguring && !isGraphLoading()) {
        if (isConnected) handleConnect(this, slotIndex + 1);
        else handleDisconnect(this, slotIndex + 1);
      }
      return _origOnConnectionsChange?.apply(this, arguments);
    };

    // ── 绘制（经典渲染器）─────────────────────────────────────────────────
    // onDrawForeground 收到的 ctx 已平移过，(0,0) = 节点 body 左上角。
    const _origDraw = nodeType.prototype.onDrawForeground;
    nodeType.prototype.onDrawForeground = function (ctx) {
      if (_origDraw) _origDraw.call(this, ctx);
      if (this.flags?.collapsed) return;
      if (isVueNodes()) return; // Nodes 2.0 由 DOM 行列表渲染
      drawSwitchRows(this, ctx);
    };

    // ── 点击（经典渲染器）─────────────────────────────────────────────────
    // pos 是节点 body 局部 [x, y]，与绘制矩形同一坐标系。
    const _origDown = nodeType.prototype.onMouseDown;
    nodeType.prototype.onMouseDown = function (e, pos) {
      if (!this.flags?.collapsed && !isVueNodes()) {
        const inputs = this.inputs;
        if (inputs) {
          const w = this.size[0];

          // 先命中开关；setActiveRow 自己处理未接线 / 尾部空行 / 已激活（互斥 no-op）。
          for (let i = 0; i < inputs.length; i++) {
            if (hitToggle(pos, w, i)) {
              setActiveRow(this, i + 1);
              return true;
            }
          }

          // 标签区域：左键点整行 = 激活这一行（路由这一路）；改名挪到双击。
          for (let i = 0; i < inputs.length; i++) {
            if (hitLabel(pos, w, i)) {
              setActiveRow(this, i + 1);
              return true;
            }
          }
        }
      }
      if (_origDown) return _origDown.call(this, e, pos);
    };

    // 双击行标签改名（左键单击是激活）。
    const _origDbl = nodeType.prototype.onDblClick;
    nodeType.prototype.onDblClick = function (e, pos) {
      if (!this.flags?.collapsed && !isVueNodes() && this.inputs) {
        const w = this.size[0];
        for (let i = 0; i < this.inputs.length; i++) {
          if (hitLabel(pos, w, i)) {
            openLabelEditor(this, i + 1, labelScreenRect(this, i + 1));
            return true;
          }
        }
      }
      if (_origDbl) return _origDbl.call(this, e, pos);
    };
  },

  // 语言切换：刷新所有本类型节点的行文字、槽位标签、输出标签（画布与 2.0 都要）。
  setup() {
    onLangEvent(() => {
      try {
        const seen = new Set();
        const visit = (graph) => {
          if (!graph || seen.has(graph)) return;
          seen.add(graph);
          for (const n of graph._nodes || graph.nodes || []) {
            if (!n) continue;
            if (n.comfyClass === CLASS || n.type === CLASS) {
              try {
                if (n.flags?.collapsed !== undefined) {
                  refreshSlotLabels(n);
                  n._xhSwRefresh?.();
                  n.graph?.trigger?.("node:slot-label:changed", { nodeId: n.id, slotType: 1 });
                  n.graph?.trigger?.("node:slot-label:changed", { nodeId: n.id, slotType: 2 });
                  n.setDirtyCanvas?.(true, true);
                }
              } catch (_e) { /* one bad node must not stop the rest */ }
            }
            const inner = n.subgraph || n.graph || n._graph;
            if (inner && inner !== graph) visit(inner);
          }
        };
        visit(app.graph);
      } catch (e) {
        console.warn("[多路开关] 语言刷新失败:", (e && e.message) || e);
      }
    }, { tag: "xh-switch" });
  },
});

// ── app.graphToPrompt 钩子（子图安全）────────────────────────────────────
// 提交时把激活行号注入隐藏输入 XHSwitchState。
function buildSwitchNodeIndex() {
  const index = new Map();
  const visit = (graph) => {
    if (!graph) return;
    const nodes = graph._nodes || graph.nodes || [];
    for (const n of nodes) {
      if (!n) continue;
      if (n.comfyClass === CLASS || n.type === CLASS) {
        index.set(String(n.id), n);
      }
      const inner = n.subgraph || n.graph || n._graph;
      if (inner && inner !== graph) visit(inner);
    }
  };
  visit(app.graph);
  return index;
}

function findSwitchNode(index, promptId) {
  const sId = String(promptId);
  if (index.has(sId)) return index.get(sId);
  const tail = sId.includes(":") ? sId.slice(sId.lastIndexOf(":") + 1) : null;
  if (tail && index.has(tail)) return index.get(tail);
  return null;
}

// ─────────────────────────────────────────────────────────────────────────────
// 两个钩子分工不同：
//   graphToPrompt  -> 只注入 XHSwitchState。运行和「导出 (API)」都会走它。
//   api.queuePrompt -> 只在浏览器真正提交任务时，剪掉非激活行的连线。
//
// 为什么分开：剪线曾放在 graphToPrompt 里，结果导出 (API) 也被剪了 —— 导出的 JSON
// 只剩激活的那一路，再也没法把 XHSwitchState 改指到别的行（ComfyUI 报 input_1 没提供）。
// 现在导出带全部接线 + XHSwitchState，可自由手改后无头提交。
//
// 选哪一路执行不再是剪线的功劳：后端每个 input_N 都是 lazy，check_lazy_status()
// 只向 ComfyUI 要激活那一行 —— 服务端保证，API 提交也成立。剪线只留给浏览器运行当
// 优化：把没用的分支挡在 prompt 外，不进缓存签名、不进校验（没下的模型不会让运行失败）。
// ─────────────────────────────────────────────────────────────────────────────

// 解析某条 Switch 的激活行；解析不到活节点返回 null（不认识的旧 prompt / 子图 id 没对上）。
// activeIndex 0 = 还没接线 → 回落 1，让 Python 抛出清楚的「没接线」提示。
function switchActiveIndex(index, id) {
  const node = findSwitchNode(index, id);
  if (!node) return null;
  return node.properties?.[STATE_PROP]?.activeIndex || 1;
}

const _origGraphToPrompt_fn = app.graphToPrompt;
const _origGraphToPrompt = (...a) => _origGraphToPrompt_fn.apply(app, a);
app.graphToPrompt = async function (...args) {
  const result = await _origGraphToPrompt(...args);
  // 失败放行：这里抛错会把 ComfyUI 自己的 graphToPrompt 一起打挂、整个流程没法跑。
  try {
    const out = result?.output;
    if (out) {
      let index = null;
      for (const id in out) {
        const entry = out[id];
        if (!entry || entry.class_type !== CLASS) continue;
        if (!index) index = buildSwitchNodeIndex();
        entry.inputs = entry.inputs || {};
        entry.inputs[HIDDEN_INPUT_NAME] = String(switchActiveIndex(index, id) ?? 1);
      }
    }
  } catch (e) {
    console.error("[多路开关] 状态注入失败，prompt 原样送出", e);
  }
  return result;
};

// 提交时剪线。api.queuePrompt(number, {output, workflow}, options) 是浏览器运行
// （普通运行、执行节点、各种排队循环）的唯一漏斗。...args 原样转发。
if (!api._xhSwQueueWrapped) {
  api._xhSwQueueWrapped = true;
  const _origQueuePrompt_fn = api.queuePrompt;
  const _origQueuePrompt = (...a) => _origQueuePrompt_fn.apply(api, a);
  api.queuePrompt = async function (...args) {
    try {
      const out = args[1]?.output;
      if (out) {
        let index = null;
        for (const id in out) {
          const entry = out[id];
          if (!entry || entry.class_type !== CLASS) continue;
          if (!index) index = buildSwitchNodeIndex();
          const activeIdx = switchActiveIndex(index, id);
          // null = 解析不到活节点，不知道哪行激活 → 一根都不剪，别猜第 1 行误删真线。
          if (activeIdx == null || !entry.inputs) continue;
          for (const inputName of Object.keys(entry.inputs)) {
            if (!inputName.startsWith("input_")) continue;
            const slot = Number(inputName.slice("input_".length));
            if (!Number.isFinite(slot) || slot !== activeIdx) {
              delete entry.inputs[inputName];
            }
          }
        }
      }
    } catch (e) {
      // 剪线失败绝不能挡住运行 —— 后端的 lazy 已经保证只算激活那一路。
      console.warn("[多路开关] 剪掉未激活输入失败:", (e && e.message) || e);
    }
    return _origQueuePrompt(...args);
  };
}

// 配色入口（右键「节点配色」/ 选中工具条齿轮）。
registerNodeAccent(CLASS, { title: I18N.zh.menuTitle });

// 帮助入口（选中工具条的问号 / 帮助浏览器）。
registerNodeHelp(CLASS, {
  title: t("helpTitle"),
  tagline: t("helpTagline"),
  sections: [
    { heading: t("helpWhatHeading"), body: t("helpWhatBody") },
    { heading: t("helpUseHeading"), body: t("helpUseBody") },
    { heading: t("helpGrowHeading"), body: t("helpGrowBody") },
    { heading: t("helpLazyHeading"), body: t("helpLazyBody") },
  ],
  footer: t("helpFooter", 32),
});

// 语言模块加载时语言桥可能还没建，这里只读一次 currentLang 使 import 不闲置（无副作用）。
void currentLang;
