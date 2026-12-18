//  XiaoHei 提示词表 · 前端（「中/EN」+「 文件夹」两个按钮）
// 2026-09-30：框数改成节点自己的参数 —— 纯前端折叠，不写文件、不重建画布、同类节点互不干扰。
//
// 家族规范（照抄 Comfyui-XH_H3MemorySaver/web/xh_memsaver_lang.js）：
//   * Nodes 2.0 / Vue 节点模式下用 node.addDOMWidget(name, "custom", <button>) 挂原生 HTML 按钮
//   * 语言键统一 xh_node_lang，全家族共享；只改 widget.label，绝不改 widget.name
//   * 语言按钮放默认位置（底部），不 unshift —— 避免破坏 widgets_values 下标
//
//  前提：本包 __init__.py 必须声明 WEB_DIRECTORY = "web"，否则本文件不会被加载。
//
// 框数机制（2026-09-30 起：纯前端折叠，不写文件、不重建画布）：
//   · num_slots 是节点自己的参数（存在工作流里，实例级）；后端固定声明 32 个框，前端按 num_slots 折叠/展开。
//   · 改 num_slots 只做本地显隐（w.hidden + computeSize + element.style.display 三保险），秒生效。
//   · 同类节点互不干扰，框数随工作流走。
//
//    不做前端 widget 增删/显隐 —— 那条路在 Vue 节点模式下不可靠（已实测废弃）。
// 2026-10-16：「 应用框数」按钮删除 —— 改数字早就是实时生效，按钮 100% 冗余
//   （后端 /xh_chainprompt/set_slots 路由同轮清理，register_routes 已成空函数）。
const { app } = window.comfyAPI.app;
const { api } = window.comfyAPI.api;
import { openXhTextEditor, closeXhTextEditor, xhTextEditorOpen } from "./shared/xh_text_editor.mjs";
import { installResizeFloor } from "./shared/resize_floor.mjs";
import { ensureLangBridge, makeXHToolbar, onLangChanged, releaseButtons, lockDomWidgetHeight, forceCompactOnSpawn, isSizeLike, makeGearBtn, makeBarBtn, paintBarBtn, BAR_COLORS, xhPinFamilyIndex, xhApplyNamedWidgetValues, xhSanitizeWidgetTypes, xhSanitizeFamilyTypes, xhDecorateButton, xhIconHTML, xhTextareaFloorH, xhTextareaRowH, pinWidgetToTop } from "./xh_ui_kit.js";

// ① 语言桥：window.XH_LANG 变 accessor —— 赋值即写 localStorage + 广播 xh:lang-changed
ensureLangBridge();
// ② 家族同步：按钮换字由 kit 全局负责；本节点的标题/标签/端口名换字走 onLangChanged（见文件底部 setup）
// ---- 节点自身配色（与 XH_LoraStack / XH_Slider / XH_Toolbox 分组控制 同一套：去官方重复色，12 色高辨识度 + 自定义取色器）----

const NODE_TYPE = "XH_ChainPromptSelector";
const NODE_TYPE2 = "XH_DynamicPromptJoin";   // 2026-10-13 新增：动态提示词联结
const MIN_SLOTS = 1;
const MAX_SLOTS = 32;
const DEFAULT_SLOTS = 1;   // 与后端 DEFAULT_PROMPT_SLOTS 保持一致：num_slots 读不到时的兜底（2026-10-13 由 5 改 1：拖出来只给 1 框，要几段自己加）

//  2026-12-10 ComfyUI 前端 1.61+ 新增「多行框顶部工具栏」后，框的最小高度不再由我们说算。
//   官方源码（comfyui_frontend_package/static/assets/textareaFloor-*.js）：
//     var $ = { headerHeight:24, visibleLines:2, lineHeight:1.5, paddingBottom:8 };
//     textareaMinHeight() = 24 + 2*1.5*字号 + 8
//     withTextareaFloor()：kind==='growable' 时 minHeight = Math.max(我们的值, 上面这个地板)
//   ⇒ 每个多行框 = 24px 工具栏（复制 / 展开按钮 + 字数）+ 2 行正文 + 8px 内边距。
//    我们多年把框压到 58px（旧前端没有工具栏那一层），新前端里就变成
//    「行 58px、内容 95~104px」⇒ 每行向下溢出 43px，后一个框被前一个盖住
//    ⇒ 用户看到的「按键叠在一起、每个框上下高度还不一样」。
//   ⇒ 改成按官方地板算，字号跟设置 Comfy.TextareaWidget.FontSize 走，不再写死 58。
//  实现在 xh_ui_kit.js：xhTextareaFloorH() / xhTextareaRowH()（全家族共用一份，改一处全家族生效）。

// Join（动态联结）输入口上限 —— 与后端 XH_DynamicPromptJoin.MAX_INPUTS 保持一致
const JOIN_MAX_INPUTS = 12;
const JOIN_KEEP_INPUTS = 2;  // 常驻口数（prompt_0 / prompt_1）

// 参数 widget 的固定顺序（排在所有 prompt_N 之后）—— 必须与后端 INPUT_TYPES 的声明顺序一致
//  follow_loop_turn / all_segments 都是 2026-10-01 新增的，**故意放在最后**：
//    这样老存档的 widgets_values（…, loop, num_slots）前几项仍然对得上，
//    不会把 num_slots 的值错读成新参数。
const XH_I18N = {
    zh: {
        nodes: {
            XH_ChainPromptSelector: "提示词表 XiaoHei",
            XH_DynamicPromptJoin: "提示词联结(动态) XiaoHei",
        },
        widgets: {
            num_slots: "框数（改数字实时生效）",
            //  2026-10-29 用户定案：循环索引类参数统一「索引（原名）」格式 + 置顶。
            start_index: "索引（起始段）",
            restart_index: "重置序号（改动→从头跑）",
            loop: "循环（段号用完→绕回第1段）",
            follow_loop_turn: "自动跟随循环轮次（循环体内零接线）",
            all_segments: "自循环·跑全部段（不接循环也能一次出N段）",
            source: "数据来源（文本框 / 文件夹）",
            prompt_folder: "文件夹路径（点右侧 ▸ 选，或粘贴后回车）",
            start_offset: "起始偏移（工具条「▶ 起点」按钮写的就是它；已隐藏，别手填）",
        },
        folderOk: " 已关联：%d 段",
        folderFail: " 关联失败：%s",
        pickFolder: "选文件夹…（路径填好后回车 = 自动读取段数）",
        //  2026-12-12 目录浏览器（点 📁 弹自己的面板，不走系统对话框）
        pickerTitle: "选择提示词文件夹",
        pickerUp: "上一级",
        pickerEmpty: "这一层没有子文件夹",
        pickerUse: "用这个文件夹",
        pickerCount: (n) => `本层 ${n} 个 txt`,
        pickerLoading: "读取中…",
        pickerDrives: "盘符",
        pickerFilter: "过滤文件夹名…",
        pickerNoMatch: "没有匹配的文件夹",
        pickerSegs: (n) => `${n} 段`,
        pickerNeedRestart: "目录接口还没就绪：请完全重启一次 ComfyUI（只刷页面不算），再点这个图标",
        needPaste: "请直接把路径粘到框里",
        folderOkAny: "已关联（出图时读取）",
        gearHide: "收起参数（只留提示词框）",
        gearShow: "展开参数设置",
        startBtn: (n) => ` 起点 ${n}`,
        startTip: "起点段：点开选从第几段开始跑（选过就以它为准，盖过「索引（起始段）」连线；选第 1 段 = 恢复跟线）",
        startSet: (n) => `从第 ${n} 段开始`,
        //  2026-12-12：前导空格是「请 xhDecorateButton 上图案」的开关（见 kit 的 XH_BTN_ICON_WORDS），
        //    清 → 垃圾桶、撤 → 撤销箭头。⛔ 别 trim 掉，去掉就退回纯文字方块。
        clear: " 清",
        undoLabel: " 撤",
        clearTip: "清空全部提示词框（可撤销）",
        undo: "撤销清空 —— 恢复清空前的内容",
        cleared: (n) => `已清空 ${n} 段`,
        restored: (n) => `已恢复 ${n} 段`,
        nothingToClear: "本来就是空的",
        slotCopy: "复制这一段（只复制正文）",
        slotPaste: "粘贴到这一段（整段覆盖；Ctrl+Z 可撤回）",
        slotClear: "只清空这一段（Ctrl+Z 可撤回）",
        slotExpand: "放大编辑这一段",
        slotChars: (n) => `${n} 字`,
        slotPlaceholder: (n) => `输入或粘贴第 ${n} 段提示词`,
        //  工具条右侧摘要：告诉用户「这节点一共几段、装了多少字」，不用逐段去数
        //  2026-12-12：节点 270 宽时「5 段 · 15883 字」会被省略号截掉尾巴 ⇒ 去空格瘦身成
        //    「5段·15883字」（省 4 个字符宽，正好放得下）。
        slotSummary: (n, c) => `${n}段·${c}字`,
        //  路径框右键小菜单（2026-12-12 用户拍板：右键要能粘贴，不要弹节点菜单）
        pasteItem: "粘贴",
        copyPathItem: "复制路径",
        selectAllItem: "全选",
        clearPathItem: "清空路径",
        pasteTip: "粘贴剪贴板里的路径（直接覆盖旧路径）",
        pathPlaceholder: "文件夹路径（粘贴或点右侧选）",
        //  文件夹模式的摘要：段数来自目录里的文件数，跟「框数」无关，
        //    ⛔ 别再显示「共 N 段 · M 字」（那是文本框模式的口径，2026-12-12 用户实测发现对不上）
        sumFolderIdle: "未关联",
        sumFolderLinked: (n) => `已关联 ${n} 段`,
        //  模式标签（工具条右格那颗带流光的 pill）：短句进 pill，全句进 title。
        //  为什么 pill 装短句：节点窄到 320 时，全句「已启用文本框模式」8 个字会把摘要挤成省略号。
        modeText: "文本框",
        modeFolder: "文件夹",
        modeTextFull: "已启用文本框模式",
        modeFolderFull: "已启用文件夹模式",
        //  2026-12-12：数据来源改成节点上的**分段开关**（文本框 / 文件夹），这两句是格子文字；
        //    「数据来源」下拉从此只在代码里存在（值照样存，界面永久隐藏）。
        srcTabText: "文本框",
        srcTabFolder: "文件夹",
        srcTabTextTip: "文本框模式：每段提示词自己写，段数 = 框数",
        srcTabFolderTip: "文件夹模式：读目录里的 .txt/.md 当段，按文件名排序（只能出帧）",
        srcSwitchTip: "切换数据来源（在下面展开的参数里继续设置）",
        // 文件夹模式的「调用顺序」预览（2026-12-12 补：以前这两句是写死的中文，切英文不跟着变）
        orderHead: (n) => `调用顺序（第1段起）：${n} 段`,
        orderItem: (k, nm) => `第${k}段  ${nm}`,
        //  文件夹模式但还没选目录时的空态提示（以前这种情况预览整块 display:none ⇒ 节点一片空白）
        orderEmpty: "点右侧小图标选文件夹（或粘贴路径后回车），这里会列出读取到的段顺序",
        //  运行态（后端 send_sync 推送真实段号，见 nodes.py::_push_progress）
        //  🔴 2026-12-13 用户：「正在跑的时候没有动态」⇒ 行首的"●"由**会转的环**替代，
        //     所以文案里的 ● 必须去掉（留着就是「双点」：一个死的 + 一个转的）。
        runSeg: (i, t) => `正在跑 第 ${i}/${t} 段`,
        runBatch: (t) => `批量输出 共 ${t} 段`,
        // 框内四颗按钮的**显示文字**（2026-12-12 用户拍板：对标标签提示词，用汉字不用图案）
        btnCopy: "复制",
        btnPaste: "粘贴",
        btnExpand: "放大",
        btnClear: "清除",
        slotEmpty: "这一段是空的",
        pasteFail: "剪贴板读不到（浏览器拒绝授权）",
        promptLabel: (i) => `第 ${i} 段提示词`,
        joinLabel: (i) => `提示词${i}`,
        joinDelimiter: "间隔符（相邻两段之间；填 \\n = 换行拼接）",
        joinStatus: (n) => ` 已接 ${n} 路（接满自动加下一路）`,
        slots: {
            prompt: "提示词",
            segment_index: "段序号",
            prompt_list: "全部段(列表)",
        },
        btns: {
            fetchDefs: "⏳ 拉取定义…",
            rebuild: "⏳ 重建画布…",
        },
        fail: "设置失败，请查看 ComfyUI 后端控制台日志。",
    },
    en: {
        nodes: {
            XH_ChainPromptSelector: "ChainPrompt Selector XiaoHei",
            XH_DynamicPromptJoin: "Prompt Join (Dynamic) XiaoHei",
        },
        widgets: {
            num_slots: "Slots (live)",
            start_index: "Index (start segment)",
            restart_index: "Restart (change to rewind)",
            loop: "Loop (rewind after last segment)",
            follow_loop_turn: "Auto-follow loop turn (no wiring in loop body)",
            all_segments: "Self-loop · run all segments (no external loop)",
            source: "Source (text box / folder)",
            prompt_folder: "Folder path ( pick on the right, or paste + Enter)",
            start_offset: "Start offset (written by the ▶ Start button; hidden — set it from the button)",
        },
        folderOk: " Linked: %d segments",
        folderFail: " Link failed: %s",
        pickFolder: "Pick folder… (Enter after typing a path = read segments)",
        pickerTitle: "Pick prompt folder",
        pickerUp: "Up",
        pickerEmpty: "No subfolders here",
        pickerUse: "Use this folder",
        pickerCount: (n) => `${n} txt here`,
        pickerLoading: "Loading…",
        pickerDrives: "Drives",
        pickerFilter: "Filter folder names…",
        pickerNoMatch: "No matching folder",
        pickerSegs: (n) => `${n} seg`,
        pickerNeedRestart: "Folder API not loaded yet — fully restart ComfyUI (page refresh is not enough), then try again",
        needPaste: "Paste the path into the box",
        folderOkAny: "Linked (read at run time)",
        gearHide: "Collapse params (keep prompt boxes only)",
        gearShow: "Expand params",
        startBtn: (n) => ` From ${n}`,
        startTip: "Start segment: pick the first segment to run (overrides wired start_index; pick #1 to follow the wire again)",
        startSet: (n) => `Start at #${n}`,
        clear: " Clear",
        undoLabel: " Undo",
        clearTip: "Clear all prompt boxes (undoable)",
        undo: "Undo clear - restore previous content",
        cleared: (n) => `Cleared ${n} segments`,
        restored: (n) => `Restored ${n} segments`,
        nothingToClear: "Already empty",
        slotCopy: "Copy this segment only",
        slotPaste: "Paste over this segment (Ctrl+Z to undo)",
        slotClear: "Clear this segment only (Ctrl+Z to undo)",
        slotExpand: "Expand: edit this segment in a bigger window",
        slotChars: (n) => `${n} ch`,
        slotPlaceholder: (n) => `Type or paste prompt #${n}`,
        slotSummary: (n, c) => `${n} segs · ${c} ch`,
        pasteItem: "Paste",
        copyPathItem: "Copy path",
        selectAllItem: "Select all",
        clearPathItem: "Clear path",
        pasteTip: "Paste the path from clipboard (overwrites the old one)",
        pathPlaceholder: "Folder path (paste or pick on the right)",
        sumFolderIdle: "Folder · not linked",
        sumFolderLinked: (n) => `Folder · ${n} linked`,
        modeText: "Textbox",
        modeFolder: "Folder",
        modeTextFull: "Textbox mode enabled",
        modeFolderFull: "Folder mode enabled",
        srcTabText: "Text",
        srcTabFolder: "Folder",
        srcTabTextTip: "Textbox mode: write each segment yourself, count = number of boxes",
        srcTabFolderTip: "Folder mode: read .txt/.md files in a directory as segments (sorted by name; frames only)",
        srcSwitchTip: "Switch source (continue in the params below)",
        orderHead: (n) => `Playback order (from #1): ${n} segments`,
        orderItem: (k, nm) => `#${k}  ${nm}`,
        orderEmpty: "Click the folder icon on the right (or paste a path + Enter) — the segment order will show up here",
        runSeg: (i, t) => `running #${i}/${t}`,
        runBatch: (t) => `batch: ${t} segments`,
        btnCopy: "Copy",
        btnPaste: "Paste",
        btnExpand: "Big",
        btnClear: "Clear",
        slotEmpty: "This segment is empty",
        pasteFail: "Cannot read the clipboard (permission denied)",
        promptLabel: (i) => `Segment ${i}`,
        joinLabel: (i) => `Prompt ${i}`,
        joinDelimiter: "Delimiter (between segments; \\n = newline)",
        joinStatus: (n) => ` ${n} wired (auto-spawns next slot)`,
        slots: {
            prompt: "prompt",
            segment_index: "Segment Index",
            prompt_list: "all segments (list)",
        },
        btns: {
            fetchDefs: "⏳ Fetching defs…",
            rebuild: "⏳ Rebuilding canvas…",
        },
        fail: "Failed. Check the ComfyUI backend console log.",
    },
};

// ===== 全局语言状态：由文件顶部的 ensureLangBridge() 统一安装（访问器 + 广播）=====
// 此处不再直接赋值；直接 `window.XH_LANG = x` 会走 setter → 写 localStorage + 广播，家族自动同步。

// 「中/EN」按钮的收集 Map 已于 2026-10-05 移除 —— 换字工作统一交给 xh_ui_kit 的全局集合。

function pack() {
    return XH_I18N[window.XH_LANG] || XH_I18N.zh;
}

// ---------------------------------------------------------------- 基础判定
function normalizeType(type) {
    return typeof type === "string" ? type.replace(/^[^\w]+/, "") : type;
}

function isMyNode(type) {
    return typeof type === "string" && normalizeType(type) === NODE_TYPE;
}

function isPromptName(name) {
    return typeof name === "string" && /^prompt_\d+$/.test(name);
}

function promptIndexOf(w) {
    return Number(String(w.name).replace(/\D/g, ""));
}

// 输入 / 输出端口名本地化：只改 label，绝不改 name（后端按 name 找端口）。
// Nodes 2.0 端口标签走快照渲染，改完必须显式触发重建（官方 Subgraph 改名同机制）。
function applySlotLabels(node, dict) {
    if (!node || !dict) return;
    const apply = (arr) => {
        for (const s of arr || []) {
            const lb = s && dict[s.name];
            if (lb) s.label = lb;
        }
    };
    apply(node.inputs);
    apply(node.outputs);
    try {
        node.graph?.trigger?.("node:slot-label:changed", { nodeId: node.id, slotType: 1 });
        node.graph?.trigger?.("node:slot-label:changed", { nodeId: node.id, slotType: 2 });
    } catch (e) {}
}

// ---------------------------------------------------------------- 语言 / 标签
function applyLangToNode(node) {
    if (!node || !isMyNode(node.type)) return;
    const p = pack();
    try {
    // 0. 工具条按钮的**文字 + 悬浮提示**全部跟随语言（文件夹 / 复制 / 清·撤 / 提示）
    try { refreshBarBtnLabels(node); } catch (e) {}
        // 1. 标题（只在还是默认显示名时改，保留用户自定义标题）
        const zhName = XH_I18N.zh.nodes.XH_ChainPromptSelector;
        const enName = XH_I18N.en.nodes.XH_ChainPromptSelector;
        if (!node.title || node.title === zhName || node.title === enName) {
            node.title = p.nodes.XH_ChainPromptSelector;
        }
        // 2. 参数标签 —— 只改 label，绝不改 name（后端按 name 取参数）
        for (const w of node.widgets || []) {
            if (!w || !w.name) continue;
            if (isPromptName(w.name)) {
                w.label = p.promptLabel(promptIndexOf(w) + 1); // 1 起
            } else if (w.name === "source") {
                w.label = p.widgets.source;
            } else if (w.name === "prompt_folder") {
                w.label = p.widgets.prompt_folder;
            } else if (p.widgets[w.name]) {
                w.label = p.widgets[w.name];
            }
        }
        // 3. 输出端口名（只改 label，绝不改 name；Nodes 2.0 需显式触发重建）
        applySlotLabels(node, p.slots);
    } catch (e) {
        console.warn("[XiaoHei-ChainPrompt] 应用语言失败:", e);
    }
    // 4. label 文字变了（第 N 段 ↔ Segment N）⇒ 徽章要重新定位/重上色
    try { paintSlotBadges(node); } catch (e) {}
    // 5. 🔴 工具条右格的模式 pill + 摘要也要换字（2026-12-12 补）：
    //    它俩是新加的文案，不走 widgets.label，上面那圈循环碰不到 ⇒ 不补这句，
    //    切英文后 pill 还写着「已启用文本框」。
    try { renderToolbarSummary(node); } catch (e) {}
    //  2026-12-12：分段开关的两格文字也要换（它同样不走 widgets.label）
    try { paintModeSwitch(node); } catch (e) {}
}

function applyLangToAll() {
    try {
        for (const n of (app.graph ? app.graph._nodes || [] : [])) {
            if (isJoinNode(n.type)) applyLangToJoinNode(n);
            else applyLangToNode(n);
        }
        if (app.graph) app.graph.setDirtyCanvas(true, true);
    } catch (e) {}
}

// ---------------------------------------------------------------- 索引参数置顶（2026-10-29）
//  家族铁律：凡带循环能力的节点，循环索引参数一律排**第一位**，
//    label 统一成「索引（原名）」。本节点的循环索引 = start_index（起始段）。
//
//  置顶表在 kit 里（xh_ui_kit.js 的 XH_INDEX_FIRST）—— 家族唯一数据源，
//    这里不再各写一份；本函数只是转调，保留是为了在 onNodeCreated/onConfigure
//    两处都能写得很清楚。
function pinIndexWidgets(node, info) {
    try { xhPinFamilyIndex(node, info); } catch (e) {}
}

// ---------------------------------------------------------------- 「中/EN」按钮
// 自建的 createLangBtn / addDomLangBtn / updateAllLangBtns 已于 2026-10-05 移除，
// 一律用 xh_ui_kit 的 makeXHToolbar（内含唯一的「中/EN」+「」实现）。


// ---------------------------------------------------------------- 框数工具
// 2026-09-30 起框数改为纯前端折叠（见 applySlotVisibility），不再重排 widgets_values / 重建画布，故删除旧 remapWidgetsValues。

// ---------------------------------------------------------------- 框数折叠（2026-09-30 大改）
// 框数从「后端公共文件」改成「本节点自己的参数」——
//   ① 同一工作流放两个该节点**不再互相干扰**（原来改一个另一个也变）；
//   ② 不需要写文件 / 重新拉节点定义 / 重建画布 ⇒ **秒生效**，也不会丢画布上未保存的改动；
//   ③ 框数存在工作流里 ⇒ 发给别人时框数跟着走（原来对方看到的是他自己那份文件的值）。
/** 按 num_slots 折叠 / 展开提示词框（只作用于本节点，纯本地）。返回声明总数。
 *  三保险隐藏，覆盖 ComfyUI 新旧前端：
 *    ① w.hidden        —— graph / DOM 节点模式下前端按此隐藏（逻辑层）
 *    ② w.computeSize   —— canvas 模式下高度 -4 不绘制（经典 litegraph 折叠）
 *    ③ w.element.style.display —— DOM 已挂载时直接隐藏元素（兜底）
 */
function applySlotVisibility(node) {
    const n = readSlotsFromNode(node);
    //  记住「上一次真正生效过的框数」：Vue 的回调里 w.value 常常**先被改成新值**
    //  再调 callback，所以不能在回调开头读 w.value 当旧值（那是新值，动画不会触发）。
    node._xh_cp_last_slots = n;
    let seen = 0;
    for (const w of node.widgets || []) {
        if (!w || !/^prompt_\d+$/.test(w.name || "")) continue;
        seen++;
        const show = seen <= n;
        // 还原上一轮可能覆盖的 computeSize
        if (show) {
            if (w._xh_cp_collapsed) {
                w._xh_cp_collapsed = false;
                const o = w._xh_cp_orig_fns || {};
                //  原方法多半是**原型上继承来的**：恢复时「有就赋值、没有就删掉 own 属性」，
                //    绝不写 own undefined —— 那会遮蔽原型方法，控件高度直接崩。
                const restore = (k) => {
                    try { if (o[k] === undefined) { delete w[k]; } else { w[k] = o[k]; } } catch (e) {}
                };
                restore("computeSize");
                restore("getMinHeight");
                restore("draw");
                restore("mouse");
                try { if (o.hasLayout) w.computeLayoutSize = o.computeLayoutSize; else delete w.computeLayoutSize; } catch (e) {}
                w._xh_cp_orig_fns = null;
            }
        } else {
            if (!w._xh_cp_collapsed) {
                // 记下原函数，展开时还原（照家族标准 xh_audio_load.js 的 setWidgetHiddenVis）
                w._xh_cp_orig_fns = {
                    computeSize: w.computeSize,
                    getMinHeight: w.getMinHeight,
                    hasLayout: "computeLayoutSize" in w,
                    computeLayoutSize: w.computeLayoutSize,
                    draw: w.draw,
                    mouse: w.mouse,
                };
                w._xh_cp_collapsed = true;
            }
            //  2026-10-29 修「旧版画布模式下节点无限向下延伸」（用户实测：节点自己越变越长）：
            //    老画布模式的前端在 _arrangeWidgets 里把节点高度设成**所有控件高度之和**，
            //    只设 w.hidden / computeSize 不够 —— 隐藏框的 getMinHeight 与
            //    computeLayoutSize 仍会被算进去 ⇒ 31 个折叠框各占一行高度 ⇒ 节点高几千像素。
            //    家族标准写法（xh_segment_table.js 2026-10-21 真机实锤 / xh_audio_load.js 同款）：
            //      computeSize=[0,-4] + getMinHeight=0 + computeLayoutSize 钉成 0 高
            //      + w.hidden + element display:none
            try { w.computeSize = () => [0, -4]; } catch (e) {}
            try { w.getMinHeight = () => 0; } catch (e) {}
            try { w.computeLayoutSize = () => ({ minHeight: 0, maxHeight: 0, minWidth: 0, maxWidth: 1e6 }); } catch (e) {}
            try { w.draw = () => {}; } catch (e) {}
            try { w.mouse = () => false; } catch (e) {}
        }
        // 主机制：逻辑隐藏（graph / DOM 模式）
        w.hidden = !show;
        // DOM 兜底：直接操作已挂载元素
        if (w.element) {
            try { w.element.style.display = show ? "" : "none"; } catch (e) {}
        }
    }
    //  2026-10-13 紧凑框高：ComfyUI 多行文本框默认 ~90px 太占地方，显示中的框统一压到 58px。
    //    DOM（inputEl.style.height）+ canvas（computeSize 包装）双保险；
    //    只压**显示中**的框，折叠框走原有折叠机制互不干扰；用户手动拖高框 → inputEl 会被用户改，此处只在钩子触发时重设。
    for (const w of node.widgets || []) {
        if (!w || !/^prompt_\d+$/.test(w.name || "") || w.hidden) continue;
        if (!w._xh_cp_compact) {
            w._xh_cp_compact = true;
            const prevCs = w.computeSize;                 // 可能是原始函数，也可能是折叠还原后的函数
            w.computeSize = function () {
                const base = prevCs ? prevCs.apply(this, arguments) : [0, 90];
                //  2026-12-10：base[1] 是旧前端给的 90px，新前端里框的自然高是
                //    工具栏 24 + 2 行正文 + 内边距 + 上下边框 ⇒ 必须抬到 xhTextareaRowH()，
                //    否则行固定不动、框自己往下长（就是重叠的来源）。
                return [base[0], Math.max(xhTextareaRowH(), Math.min(base[1], 480))];
            };
        }
        //  2026-10-13 修复①（默认爆高）：去掉 addMultilineWidget 默认的 [400,200] minNodeSize 地板
        //    （否则节点最小宽 400 / 高 200 被强制撑大），宽对齐家族 270 上限。
        try {
            if (w.options && Array.isArray(w.options.minNodeSize) &&
                (w.options.minNodeSize[0] !== 270 || w.options.minNodeSize[1] !== xhTextareaRowH())) {
                w.options.minNodeSize = [270, xhTextareaRowH()];
            }
        } catch (e) {}
        //  2026-10-13 修复②（工具条下大空白，用户复测 v1.9.22 反馈）：
        //    上一版给 computeLayoutSize 钉死 {minHeight:58, maxHeight:58} → 走 fixed 分支后，
        //    用户拖大节点时多余竖向空间**没人认领**，distributeSpace 分不出去 → 工具条和提示词框之间留一大条空白，
        //    且拖得越大空白越大。
        //    正确做法：minHeight:58 + **有限 maxHeight:480**（可增长但封顶； 2026-10-24 修无限拉长：缺 maxHeight 会被 distributeSpace 当 maxSize=∞ 无限吃空间，节点高与控件高互相喂），
        //    多余竖向空间全部由提示词框吸收 → 拖大节点时「只有提示词框跟着变大」（用户要的正是这个行为）。
        try {
            if (!w._xh_cp_layout_grow) {
                w._xh_cp_layout_grow = true;
                w.computeLayoutSize = () => ({ minHeight: xhTextareaRowH(), maxHeight: 480, minWidth: 0, maxWidth: 1e6 });
            }
        } catch (e) {}
        //  2026-10-13 修复③：上一版 inputEl 内联 height:58px 会压过 DomWidget.vue 给的 h-full 类
        //    （内联优先级更高），导致框永远 58px、吸不了空间 → 空白依旧。
        //    改成 min-height:58px 兜底 + 清掉内联 height，让 h-full 生效 → 框填满分到的行高。
        if (w.inputEl) {
            try {
                w.inputEl.style.minHeight = Math.max(0, xhTextareaFloorH() - 32) + "px";   // 地板 - (工具栏24 + 内边距8)
                if (w.inputEl.style.height === "58px") w.inputEl.style.height = "";
            } catch (e) {}
        }
    }
    try {
        //  2026-10-01 修复：这里原来是把节点尺寸强行设成 computeSize() 的结果（已删除），
        //    computeSize() 是按内容算的「最小自然尺寸」，setSize 会把**宽高一起**重置，
        //    于是用户手动拖大的节点一改框数就缩回原形（用户实测反馈）。
        //    折叠只是显示层的事，**节点尺寸归用户**，这里只重绘、不碰 size。
        node.setDirtyCanvas?.(true, true);
        node.graph?.setDirtyCanvas?.(true, true);
    } catch (e) {}
    // 框数变化会重建 label ⇒ 重上色
    try { paintSlotBadges(node); } catch (e) {}
    //  2026-10-29：框数变了 ⇒ Vue(Nodes 2.0) 模式要把新高度写回 node.size
    //    （旧版画布由前端 _arrangeWidgets 自己累加算；Vue 模式没人写回 ⇒ 会停在旧高度、框溢出）
    //    同时重算 grid 行高（框数变了，提示词框行的高度也要跟着变）。
    const ordEl = node._xh_cp_order_el;
    try { applyCpFillCss(node, ordEl); } catch (e) {}
    try { syncCpSizeFromDom(node); } catch (e) {}
    setTimeout(() => { try { applyCpFillCss(node, ordEl); syncCpSizeFromDom(node); watchCpDomSize(node); } catch (e) {} }, 150);
    setTimeout(() => { try { applyCpFillCss(node, ordEl); syncCpSizeFromDom(node); watchCpDomSize(node); } catch (e) {} }, 500);
    return seen;
}

// ---------------------------------------------------------------- 段号彩色徽章（2026-10-19 用户要求：每框左上角一个带底色的段号小图标）
// 做法：**只给原生 label 元素上色**（圆角药丸 + 深底色 + 白字），不改 DOM 结构、不动布局。
//   · 定位：以 w.inputEl 为锚 → 向上找 `.lg-node-widget` 行 → 行内找「文本 === w.label」的**叶子元素**
//   · 找不到就跳过（宁可不显示，也不乱盖别人的控件）
//   · Vue Nodes 会异步挂载/重建 ⇒ 在 applySlotVisibility、语言切换、载入后多时机重刷
//    画布（非 Vue）模式下控件由 canvas 绘制、没有 DOM label ⇒ 本功能不生效，属正常。
//  与「XiaoHei-图片列表」(js/xh_image_list.js) 和「音频列表」(js/xh_audio_load.js) 的 RANK_COLORS
//    **完全一致**，别各写一套：第 1=金 #e6b800 / 第 2=银 #a6a2a1 / 第 3=铜 #cd7f32 / 第 4 起=灰 #8a8a8a
//  🔴 2026-12-12：色相不动（三节点契约），状态改由「填充方式」表达 —— 见 paintSlotBadgeState。
const SLOT_COLORS = ["#e6b800", "#a6a2a1", "#cd7f32"];
const SLOT_COLOR_DEFAULT = "#8a8a8a";

/** 空白归一化：Vue 模板里可能混入 nbsp / 多个空格，直接全等比会失配。 */
function normText(s) {
    return String(s == null ? "" : s).replace(/\s+/g, " ").trim();
}

// ---------------------------------------------------------------- 逐框自绘皮肤（2026-12-12 用户定案 B 方案）
// 为什么做这件事：每个提示词框上面那串「第 N 段提示词」+ 右上角按钮，全是官方 WidgetTextarea 渲染的。
//   我们以前只能给它染色，改不了内容；官方 1.61 起自己在右上角加了「复制 / 展开」，我们的那颗
//   被压住（2026-12-10 只能让位删掉）。现在要加「粘贴 / 清除」，再跟着官方 DOM 走就是第三次被它打断。
// 定案做法：**原生 widget 一个都不动，只把它的显示层换掉** ——
//   ① 值仍然存在 prompt_N.value 里 ⇒ 序列化、粉丝老工作流、后端文件夹模式、纯 API 调用全都不变；
//   ② 官方容器 div[data-part="widget-textarea"] 的边框 / 底色 / 高度 / computeLayoutSize /
//      框数折叠 / 拖拽下限**一律继续用官方实现**，我们只往里盖一层 absolute 的自己的界面；
//   ③ 官方自己的子元素（label 行 + 官方 textarea）隐藏掉，换成「六边形段号 + 自绘 textarea +
//      四颗按钮 + 字数」。
//   ⛔ 绝不新建 addDOMWidget 来装这些框：那会绕过官方行高与 computeLayoutSize，等于把
//      「拉高不跟随 / 拉高缩不回 / 旧画布无限增长 / Vue 网格 1fr」那套尺寸铁律全部重写一遍（都踩过）。
//   ⛔ 绝不改后端 INPUT_TYPES：prompt_0..31 是硬契约，粉丝老工作流的值全在里面。
//   兜底：找不到官方容器（老画布模式 / 官方改结构）就整框放弃自绘，退回旧的「label 染色 + 复制按钮」，
//      宁可观感旧，也不硬塞出一层盖住别人控件的浮层。
const SLOT_BADGE_HEX = "M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z";

function ensureSlotSkinStyle() {
    //  以「标签是否真的在 DOM 里」为准，而不是用一个布尔标志 —— 标志为真但标签被清掉时，
    //  旧写法会永远不再注入（hover 规则集体消失，排查半天）。
    if (document.getElementById("xh-cp-skin-style")) return;
    const st = document.createElement("style");
    st.id = "xh-cp-skin-style";
    //  只留 :hover / :focus 这类**内联样式表达不了**的两条；布局与配色全部走元素内联 style。
    //  为什么不用 class 规则：实测（2026-12-12 无头真机）官方自己的 `.lg-node-widget span` 等
    //  规则特异性比我们的单类高，会把 display / flex / color 逐个盖掉（徽章塌成 4px、数字变灰）。
    //  内联样式优先级最高，彻底绕开这场特异性拉扯。
    //  ⚠️ 2026-12-12 用户反馈「鼠标放上去不亮不暗不回弹」：
    //    根因是**只有「框 hover」才把整排从 .5 拉到 1**，鼠标一进框就拉到 1 了，
    //    再挪到某一颗按钮上没有任何增量 —— 体感就是"完全没反应"。
    //    改法：常态就 0.85 基本可见；单颗 hover 走「金边 + 提亮 + 放大 1.08」，:active 回弹 0.94。
    //    三条都必须 !important：按钮的 background/border 是内联写的，普通声明压不住。
    st.textContent =
        ".__xh_cp_skin:hover .__xh_cp_btns,.__xh_cp_skin:focus-within .__xh_cp_btns," +
        "[data-xh-cp-skin]:hover .__xh_cp_btns,[data-xh-cp-skin]:focus-within .__xh_cp_btns{opacity:.92 !important}" +
        ".__xh_cp_skin .__xh_cp_txt:hover,[data-xh-cp-skin] .__xh_cp_txt:hover{opacity:1 !important;" +
        "border-color:var(--xh-primary,#E8A33C) !important;" +
        "filter:brightness(1.45) !important;transform:scale(1.08) !important}" +
        ".__xh_cp_skin .__xh_cp_txt:active,[data-xh-cp-skin] .__xh_cp_txt:active{transform:scale(.94) !important;" +
        "filter:brightness(1.2) !important}" +
        //  🔴 2026-12-12「拖动时框溢出节点」的真正病根：
        //    Vue 重渲染会**把行上的内联 min-height / flex 整个洗掉**（实测：拖到最矮时行只有 54px，
        //    textarea 的 74px 地板顶出来 20px/框 ⇒ 一路溢到节点外面）。applyCpFlexFill 的幂等
        //    重设只在我们的时机跑，追不上 Vue 每一帧的重渲染 ⇒ 必须有**不依赖内联**的兜底。
        //    用结构选择器（:has 命中有我们皮肤的框行），只作用于本节点，不碰别的节点。
        ".lg-node-widgets > .lg-node-widget:has(.__xh_cp_skin)," +
        ".lg-node-widgets > .lg-node-widget:has([data-xh-cp-skin]){min-height:var(--xh-cp-row-min,74px) !important;" +
        "flex:1 1 0 !important}" +
        ".lg-node-widgets > .lg-node-widget:has(.__xh_cp_skin) > *," +
        ".lg-node-widgets > .lg-node-widget:has([data-xh-cp-skin]) > *{align-self:stretch !important}" +
        //  2026-12-12 空框提示：内联样式管不到 ::placeholder，只能走 CSS。
        //    透明度压到 .45：够读出来，又不会跟真·正文（.dd 白）混淆。
        ".__xh_cp_ta::placeholder{color:var(--muted-foreground,#8a8a8a) !important;opacity:.45 !important}" +
        //  🔴 2026-12-12 用户报「节点有时候变得特别素：段号六边形、按钮集体消失，退回官方原样」。
        //    根因：官方那堆东西（第 N 段提示词 label / 原生 textarea / 原生两颗按钮）是用
        //    **内联 display:none** 藏的，而 Vue 重渲染会整体覆盖元素的 style 属性 ⇒ 内联被洗掉 ⇒
        //    官方东西全部复活，把我们自绘层挤成"素"的样子。
        //    致命点：这种洗刷**只改 attributes、不产生 childList**，watchSlotBadges 的
        //    MutationObserver(childList) 完全抓不到，1 秒轮询当时也没有重挂皮肤 ⇒ 一直素下去。
        //    修法：不靠内联，改成 data 属性 + !important（Vue 不碰未知 data-*，CSS 优先于内联）。
        "[data-xh-cp-hide]{display:none !important}" +
        //  🔴 官方还把「第 N 段提示词」这段标题渲染成 bar 里的**裸文本节点**（不是元素），
        //    所以 `for (el of bar.children)` 永远遍历不到、display 也压不住 ——
        //    用户截图里"框顶多出一行第 1 段提示词"就是它。font-size:0 让文本节点宽度归零，
        //    我们自己的元素（段号 10px / 字数 9.5px / 按钮 11px）全是内联字号，不受影响。
        "[data-xh-cp-bar]{gap:0 !important;column-gap:0 !important;font-size:0 !important;line-height:0 !important}" +
        "[data-xh-cp-skin]{overflow:hidden !important;min-width:0 !important}" +
        //  🔴 2026-12-12 运行态：正在跑的那一段，段号六边形套一圈呼吸光环。
        //    为什么放这里：用户的眼睛在看框，不在工具条；节点缩得很小时，光环比小字显眼得多。
        //    color-mix 让光环自动跟主题（松绿 / 藏青 / QQ蓝 / 石墨 / 勃艮第 / 鸢尾紫都能对上）。
        "@keyframes xh-cp-breathe{0%,100%{box-shadow:0 0 0 1px color-mix(in srgb,var(--xh-primary,#E8A33C) 45%,transparent)}" +
        "50%{box-shadow:0 0 0 2px color-mix(in srgb,var(--xh-primary,#E8A33C) 95%,transparent)," +
        "0 0 9px color-mix(in srgb,var(--xh-primary,#E8A33C) 55%,transparent)}}" +
        ".__xh_cp_badge.is-running{border-radius:50%;animation:xh-cp-breathe 1.3s ease-in-out infinite !important}" +
        ".__xh_cp_badge.is-running > b{filter:brightness(1.2)}" +
        //  🔴 2026-12-12 模式 pill 的「间歇描边流光」（用户指定：像官方智能代理那个点，
        //    静止一会儿 → 光贴着边框跑一圈 → 灭掉 → 再来）。
        //    做法：conic-gradient 的起始角用 @property 声明成 <angle> 才能插值 ⇒ 角度动画；
        //    再用双层 mask 挖空中心，只留 1px 边框 ⇒ 光只出现在边上，不糊住文字。
        //    ⛔ 不用 filter/blur 做发光：一帧要重绘整块，正是之前「抽搐」的老路。
        //    降级：浏览器不认 @property 时角度不插值，只剩整体淡入淡出，仍然可读、不报错。
        "@property --xh-cp-ang{syntax:'<angle>';inherits:false;initial-value:0deg}" +
        "@keyframes xh-cp-sweep{0%,55%{--xh-cp-ang:0deg;opacity:0}" +
        "60%{opacity:1}94%{opacity:1}100%{--xh-cp-ang:360deg;opacity:0}}" +
        //  🔴 三个参数都是真机调出来的，别凭感觉改小：
        //    ① 环宽 2.5px —— 1px 时整圈只是均匀细边，渐变没有任何可辨部位（第一版就是这毛病）；
        //    ② 弧长 ~80deg —— 24deg 在 62px 宽的小 pill 上只占 3~4 个像素，等于一个静止的亮点；
        //    ③ 核心必须**提亮**：用主色本身不够，松绿/藏青/石墨在深色底上都偏暗，
        //       和静态边框分不开。所以 45% 主色 + 55% foreground（深色主题下 foreground 是白），
        //       实际渲染出来是一段接近白的高亮，跑过的轨迹才看得见。浅色主题下它会自动变深，
        //       在浅底上照样有对比 —— 不写死任何色值。
        ".__xh_cp_pill::after{content:'';position:absolute;inset:-2px;border-radius:6px;padding:2.5px;" +
        "background:conic-gradient(from var(--xh-cp-ang,0deg),transparent 0deg," +
        "color-mix(in srgb,var(--xh-primary,#E8A33C) 65%,transparent) 26deg," +
        "color-mix(in srgb,var(--xh-primary,#E8A33C) 45%,var(--foreground,#fff)) 52deg," +
        "color-mix(in srgb,var(--xh-primary,#E8A33C) 65%,transparent) 78deg,transparent 108deg);" +
        "-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);" +
        "-webkit-mask-composite:xor;" +
        "mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);" +
        "mask-composite:exclude;" +
        "pointer-events:none;opacity:0;animation:xh-cp-sweep 3.4s linear infinite}" +
        //  🔴 2026-12-16 用户反馈「加框咯噔一下、不稳当」+「框数折叠有时没收进去」。
        //    高度跳跃的真相：Nodes 2.0 的节点根高度来自 --node-height / min-height，
        //    只 transition:height 无效（min-height 仍瞬跳）⇒ 必须两个一起过渡。
        //    只在 cpMarkAnimatedHeight() 挂 data 属性的短暂窗口里开过渡：
        //    用户自己拖节点时不开，避免跟手变粘。
        "@keyframes xh-cp-slot-in{from{opacity:0;transform:translateY(-6px) scale(.985)}" +
        "to{opacity:1;transform:none}}" +
        ".lg-node[data-xh-cp-anim=\"1\"]{transition:height 300ms cubic-bezier(.22,.8,.25,1)," +
        "min-height 300ms cubic-bezier(.22,.8,.25,1) !important}" +
        ".lg-node[data-xh-cp-anim=\"1\"] .lg-node-widgets > [data-xh-cp-enter=\"1\"]{" +
        "animation:xh-cp-slot-in 260ms cubic-bezier(.22,.8,.25,1) both !important}" +
        "@media(prefers-reduced-motion:reduce){" +
        ".lg-node[data-xh-cp-anim=\"1\"]," +
        ".lg-node[data-xh-cp-anim=\"1\"] .lg-node-widgets > [data-xh-cp-enter=\"1\"]{" +
        "transition:none !important;animation:none !important}}";
    try { document.head.appendChild(st); } catch (e) {}
    document.__xh_cp_skin_style = true;
}

/** 用 execCommand 替换整段：**故意走浏览器原生编辑**，这样「粘贴 / 清除」都进 textarea 自己的
 *  undo 栈，用户按 Ctrl+Z 就能撤回 —— 不用我们给每个框再搭一套单段历史。
 *  ⛔ 别图省事写 ta.value = x：那样原生 undo 栈断掉，用户按 Ctrl+Z 什么都回不来。 */
function replaceWholeSlot(ta, text) {
    try {
        ta.focus();
        ta.setSelectionRange(0, ta.value.length);
        if (document.execCommand("insertText", false, text)) {
            // 插入完把光标收到末尾：不然整段一直挂着全选高亮，看着像"还没确认"。
            try { ta.setSelectionRange(ta.value.length, ta.value.length); } catch (e) {}
            return true;
        }
    } catch (e) {}
    try {
        ta.value = text;
        ta.dispatchEvent(new Event("input", { bubbles: true }));
        try { ta.setSelectionRange(text.length, text.length); } catch (e) {}
    } catch (e) { return false; }
    return true;
}

/** 值写回原生 widget —— 这是**唯一**的真源，自绘框只是个显示器。 */
function commitSlotValue(node, w, ta) {
    const v = ta.value;
    try { w.value = v; } catch (e) {}
    // 官方（已隐藏的）textarea 的 DOM 值也同步一下：它是 v-model 受控的，
    //   留着旧值会在 Vue 重排时被重新渲染回来，看起来像"打完字自己退回去"。
    try { if (w.inputEl && w.inputEl !== ta) w.inputEl.value = v; } catch (e) {}
    try { if (ta.__xhCnt) ta.__xhCnt.textContent = pack().slotChars(v.length); } catch (e) {}
    //  段号状态：从「空」打第一个字的那一下变成实心（内部值没变就 return，逐字符输入零多余写入）
    try { paintSlotBadgeState(ta.__xhCtl); } catch (e) {}
    //  工具条摘要同步（内部有 120ms 刹车，逐字符输入不会打爆）
    try { updateToolbarSummary(node); } catch (e) {}
}

/** 框内**汉字按钮**（2026-12-12 用户拍板：对标标签提示词 XiaoHei，不画图案，直接写字）。
 *  尺寸仍守框顶那 24px 行：高 18px、字 10.5px、左右各 5px 内边距 ⇒ 两个字约 33px，
 *  四颗合计约 138px，比原来的四颗图案键（约 80px）宽，但换来「一眼看懂」。
 *  ⛔ 别用 makeBarBtn：那是工具条的 12px 大按钮，塞进 24px 行会被裁。 */
function slotTextBtn(label, title, onClick, extraCls) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "__xh_cp_btn __xh_cp_txt" + (extraCls ? " " + extraCls : "");
    b.__xhSlotOwn = true;
    // 外观**对齐标签提示词 XiaoHei 的按钮**（用户 2026-12-12 点名要的那个样子）：
    //   深底 + 1px 实边 + 5px 圆角，hover 时边框转主题色 —— 不再是无边框裸文字。
    b.style.cssText = "height:19px;min-width:19px;padding:0 5px;display:inline-flex;" +
        "align-items:center;justify-content:center;border-radius:5px;border:1px solid var(--border,#494a50);" +
        "background:var(--secondary,#262729);cursor:pointer;flex:none;box-sizing:border-box;" +
        "color:var(--foreground,#fff);" +
        "font-family:var(--font-sans,ui-sans-serif,system-ui,sans-serif);font-size:11px;" +
        "line-height:1;font-weight:600;white-space:nowrap;user-select:none;-webkit-user-select:none;" +
        "transition:transform .1s ease-out,filter .12s,border-color .12s,color .12s;" +
        (extraCls === "__xh_cp_gap" ? "margin-right:5px;" : "");
    b.textContent = label;
    b.title = title;
    b.addEventListener("pointerdown", (e) => e.stopPropagation(), true);
    b.addEventListener("click", (e) => {
        e.stopPropagation(); e.preventDefault();
        try { onClick(b); } catch (err) { console.warn("[XiaoHei-ChainPrompt] 段按钮失败:", err); }
    });
    return b;
}

/** 接管一个框：**复用官方那 24px 工具栏行**，把里面的「第 N 段提示词 + 官方两颗按钮」
 *  换成「六边形段号 + 字数 + 我们四颗按钮」，正文区用我们自己的 textarea 填满剩下的高度。
 *  ⛔ 关键是**不新增任何高度**：官方这一行本来就在（我们只换内容），
 *    所以 8 个框加起来也不会把节点撑高，更不会把按钮压到正文上（上一版浮层就压了，真机截图抓到）。 */
function buildSlotSkin(node, w, idx, box, bar) {
    // 🔴 2026-12-12：这一行以前漏了 —— `ensureSlotSkinStyle()` 只定义、**从来没有调用点**，
    //    于是 style 标签压根没插进页面，hover 提亮 / 按下回弹 / 悬停金边全都形同不存在
    //    （用户报「鼠标放上去不亮不暗不回弹」就是它）。放这里 = 第一个框渲染时必然注入一次。
    ensureSlotSkinStyle();
    //  官方这一行是 `padding:0 12px; gap:8px`，实测内容宽只剩 220px（box 246 - 24 padding），
    //  英文 `Copy Paste Big Clear` 合计 164 + 段号 18 + 字数 39 + 3 个 8px 间隙 = 245 ⇒ 「Clear」被切。
    //  gap 归零（官方那两坨内容我们已藏掉，这一行只服务自己），间距交给 margin。
    try { bar.style.columnGap = "0px"; bar.style.gap = "0px"; } catch (e) {}
    // ① 段号六边形：色相沿用「图片列表 / 音频列表」那一套（金 / 银 / 铜 / 灰）——
    //   这是家族契约色（xh_image_list.js / xh_audio_load.js 的 RANK_COLORS），三个节点必须一致；
    //   ⛔ 别换成 --xh-primary，否则换主题时三者对不上。
    //   🔴 但**填充方式**由「这段有没有内容」决定（见 paintSlotBadgeState）：
    //   空 = 只有轮廓、有内容 = 实心。以前不管空不空都是实心块，于是「第 2 段银、第 4 段起灰」
    //   在深色底上被读成「这段已被禁用」（用户 2026-12-12 反馈，8 段时尤其明显）。
    //   颜色表达序号、填充表达有无内容，两个维度分开，就不会互相误读。
    const col = idx < SLOT_COLORS.length ? SLOT_COLORS[idx] : SLOT_COLOR_DEFAULT;
    const badge = document.createElement("span");
    badge.className = "__xh_cp_badge";
    badge.__xhSlotOwn = true;
    badge.__xhCol = col;
    badge.__xhSlotIdx = idx;      // 运行态高亮靠它对应「第几段」
    badge.style.cssText = "width:18px;height:18px;display:inline-flex;align-items:center;justify-content:center;" +
        "flex:none;position:relative;overflow:visible;box-sizing:border-box";
    badge.innerHTML =
        '<svg viewBox="0 0 24 24" width="18" height="18" stroke-width="1.1" stroke-linejoin="round" ' +
        'style="position:absolute;left:0;top:0;width:18px;height:18px;display:block">' +
        '<path d="' + SLOT_BADGE_HEX + '"/></svg>' +
        '<b style="position:relative;z-index:1;display:block;font-family:var(--font-sans,ui-sans-serif);' +
        'font-weight:600;line-height:1;text-align:center;font-size:' + (idx >= 9 ? 8.5 : 10) + 'px">' +
        (idx + 1) + "</b>";

    const spacer = document.createElement("span");
    spacer.className = "__xh_cp_spacer";
    spacer.__xhSlotOwn = true;
    spacer.style.cssText = "display:block;flex:1 1 auto;min-width:0;height:0";

    const cnt = document.createElement("span");
    cnt.className = "__xh_cp_cnt";
    cnt.__xhSlotOwn = true;
    //  布局：`① 17 字 ……… 复制 粘贴 放大 清除` —— 字数紧跟段号、flex:none 不被压缩；
    //  按钮靠 spacer 推到最右。⛔ 别把字数放在 spacer 之后：那样它会跟按钮抢空间，
    //  被压成「1..」（2026-12-12 英文态实锤），而按钮又被挤出框（「Clear」→「Cle」）。
    cnt.style.cssText = "display:inline-block;font-size:9.5px;line-height:1;flex:none;margin:0 5px 0 4px;" +
        "color:var(--muted-foreground,#8a8a8a);font-variant-numeric:tabular-nums;pointer-events:none;white-space:nowrap";

    const copyB = slotTextBtn(pack().btnCopy, pack().slotCopy, async (b) => {
        const v = ta.value;
        if (!v.trim()) { pulseButton(b, { text: "—", ok: false }); return; }
        try {
            await navigator.clipboard.writeText(v);
            pulseButton(b, { text: "✓", ok: true });
        } catch (e) { pulseButton(b, { text: "×", ok: false }); }
    });

    const pasteB = slotTextBtn(pack().btnPaste, pack().slotPaste, async (b) => {
        let t = null;
        try { t = await navigator.clipboard.readText(); } catch (e) { t = null; }
        //  把「读不到」和「读到空」分开报：前者是浏览器权限，后者是剪贴板真没内容，
        //    两种情况都**绝不能**默默把这一段清掉（用户会以为自己的提示词丢了）。
        if (t == null) { b.title = pack().pasteFail; pulseButton(b, { text: "×", ok: false }); return; }
        if (!String(t).length) { b.title = pack().slotEmpty; pulseButton(b, { text: "空", ok: false }); return; }
        replaceWholeSlot(ta, t);
        b.title = pack().slotPaste;
        pulseButton(b, { text: "✓", ok: true });
    });

    const expandB = slotTextBtn(pack().btnExpand, pack().slotExpand, () => {
        if (xhTextEditorOpen()) { try { closeXhTextEditor(); } catch (e) {} return; }
        openXhTextEditor({
            nodeTitle: pack().nodes.XH_ChainPromptSelector,
            label: pack().promptLabel(idx + 1),
            readText: () => ta.value,
            onEdit: (text) => { ta.value = String(text ?? ""); commitSlotValue(node, w, ta); },
        });
    }, "__xh_cp_gap");

    // 清除放最右（破坏性最强，跟前三个隔开 5px），跟工具条「清空全部」的排法一致。
    const clearB = slotTextBtn(pack().btnClear, pack().slotClear, (b) => {
        if (!ta.value) { pulseButton(b, { text: "—", ok: false }); return; }
        replaceWholeSlot(ta, "");
        pulseButton(b, { text: "✓", color: "#E53935", ok: false });
    });

    const btns = document.createElement("div");
    btns.className = "__xh_cp_btns";
    btns.__xhSlotOwn = true;
    //  三档亮度（用户 2026-12-12：「平时太亮，跟文本框不搭，鼠标放上去才亮」）：
    //    常态 .38（退到背景里，读正文时不抢眼）→ 框内悬停 .92（浮出来）→ 单颗悬停 1 + 金边 + 放大。
    //  ⛔ 别调到 .85 以上：不是「亮」不准，而是**整排汉字按钮的深底+边框在 .85 时几乎等同正文白度**，
    //     8 个框叠在一起就是一排排亮块，把提示词内容压下去了。
    btns.style.cssText = "display:flex;align-items:center;gap:2px;flex:none;opacity:.38;transition:opacity .16s";
    btns.append(copyB, pasteB, expandB, clearB);

    // ② 正文：自己的 textarea，吃满工具栏下面的全部高度
    const ta = document.createElement("textarea");
    ta.className = "__xh_cp_ta";
    ta.spellcheck = false;
    ta.__xhSlotOwn = true;
    ta.style.cssText = "flex:1 1 0;min-height:0;height:auto;width:100%;box-sizing:border-box;resize:none;" +
        "border:none;outline:none;display:block;background:transparent;" +
        "color:var(--node-foreground,var(--foreground,#ddd));" +
        "font-family:var(--font-sans,ui-sans-serif,system-ui,sans-serif);font-size:12px;line-height:1.5;" +
        "padding:3px 8px 6px;overflow:auto;tab-size:4";
    //  2026-12-12：空框里什么都不显示，新用户面对三块深色空框不知道要填什么。
    //    placeholder 由浏览器原生只在 value 为空时绘制，不影响取值、不进序列化。
    //    官方框架会把**行 label**当标题渲染，但不会抓 textarea 的 placeholder 去当行头（已实测）。
    try { ta.placeholder = pack().slotPlaceholder(idx + 1); } catch (e) {}
    try { ta.__xhIdx = idx; } catch (e) {}
    try { ta.value = String(w.value ?? ""); } catch (e) {}
    ta.addEventListener("input", () => commitSlotValue(node, w, ta));
    // 画布的 Ctrl+A / Ctrl+Z / 空格拖拽这些监听挂在 window 上，必须在本框里截住，
    //   否则全选会变成"选中整张画布的节点"（家族所有自绘 textarea 都这么处理）。
    ta.addEventListener("keydown", (e) => e.stopPropagation());
    ta.addEventListener("pointerdown", (e) => e.stopPropagation());
    ta.addEventListener("blur", () => {
        try { w.callback?.(w.value, node.graph, node, [0, 0], null); } catch (e) {}
        try { node.setDirtyCanvas?.(true, true); } catch (e) {}
    });

    cnt.textContent = pack().slotChars(ta.value.length);
    ta.__xhCnt = cnt;

    bar.append(badge, cnt, spacer, btns);
    //  🔴 官方那一行靠 [data-xh-cp-bar] 压死 gap；box 靠 [data-xh-cp-skin] 压死 overflow。
    //    为什么用 data 而不是 class：Vue 重渲染 patch class 时会**整体覆盖** class 属性，
    //    我们加的 class 会丢；data-* 不在 Vue 的 patch 清单里，洗不掉。
    try { bar.setAttribute("data-xh-cp-bar", "1"); } catch (e) {}
    box.appendChild(ta);
    box.classList.add("__xh_cp_skin");
    try { box.setAttribute("data-xh-cp-skin", "1"); } catch (e) {}

    const ctl = { ta, cnt, badge, copy: copyB, paste: pasteB, expand: expandB, clear: clearB };
    //  ta → ctl 反向引用：commitSlotValue 拿到 textarea 后要刷新段号状态（它只有 ta）
    ta.__xhCtl = ctl;
    //  初始状态必须在这里刷：badge 创建时 ta 还不存在，没法判断空不空
    try { paintSlotBadgeState(ctl); } catch (e) {}
    return ctl;
}

/** 语言切换后只改文字，不重建 DOM（重建会把用户正在打的字和光标弄丢）。 */
function applySlotSkinLang(ctl) {
    if (!ctl) return;
    try {
        const p = pack();
        // 汉字按钮：切中英文时**按钮上的字也要换**（图案版没这问题，文字版不换的话
        //   英文界面里还会写着「复制」，那就是 i18n 漏项）。
        const pairs = [
            [ctl.copy, p.btnCopy, p.slotCopy],
            [ctl.paste, p.btnPaste, p.slotPaste],
            [ctl.expand, p.btnExpand, p.slotExpand],
            [ctl.clear, p.btnClear, p.slotClear],
        ];
        for (let i = 0; i < pairs.length; i++) {
            const b = pairs[i][0];
            if (!b) continue;
            //  🔴 2026-12-12「节点啪啪闪」的两个致命细节，缺一个就自激：
            //    ① `textContent = 同一个字符串` **也会清空并重建子节点** ⇒ 产生 childList 记录
            //       ⇒ 触发 watchSlotBadges 的 observer ⇒ 120ms 后再重绘 ⇒ 无限循环。
            //    ② title 同理（属性写入照样产生 mutation 记录）。
            //    所以一律「值变了才写」，稳态下本函数零 DOM 写入。
            const wantTitle = pairs[i][2];
            if (wantTitle != null && b.title !== wantTitle) b.title = wantTitle;
            if (!b._xh_cp_pulsing) {                              // 闪反馈期间不抢字
                const wantText = pairs[i][1];
                if (wantText != null && b.textContent !== wantText) b.textContent = wantText;
            }
        }
        const wantCnt = p.slotChars(String(ctl.ta.value || "").length);
        if (ctl.cnt && ctl.cnt.textContent !== wantCnt) ctl.cnt.textContent = wantCnt;
        //  placeholder 也得跟着语言走 —— 否则英文界面里空框还挂着「输入或粘贴第 1 段提示词」
        if (ctl.ta) {
            const i = Number(ctl.ta.__xhIdx);
            if (Number.isFinite(i)) {
                const wantPh = p.slotPlaceholder(i + 1);
                if (ctl.ta.placeholder !== wantPh) ctl.ta.placeholder = wantPh;
            }
        }
        //  段号实心 / 空心也跟着刷（粘贴、清空、载入老工作流都走这里；内部值没变就 return，零写入）
        paintSlotBadgeState(ctl);
    } catch (e) {}
}

/**
 * 段号状态：**有内容 = 实心色块**（数字取深色），**空 = 只剩轮廓**（数字同色、整块压暗）。
 * 为什么用「填充方式」而不是换颜色：金 / 银 / 铜 / 灰是三节点契约色（图片列表、音频列表共用
 * RANK_COLORS），⛔ 不能为了表达状态去改色相；而「实心 / 空心」本身就是通用语义（填了 / 没填）。
 * 这样颜色只表示「第几段」，填充只表示「有没有写」，两个维度不再互相误读。
 * 🔴 必须「状态没变就不写」：本函数在每次输入、每次重绘时都会被调。
 */
function paintSlotBadgeState(ctl) {
    if (!ctl || !ctl.badge) return;
    const badge = ctl.badge;
    const filled = String(ctl.ta?.value ?? "").trim().length > 0;
    if (badge.__xhFilled === filled) return;
    badge.__xhFilled = filled;
    const col = badge.__xhCol || SLOT_COLOR_DEFAULT;
    const svg = badge.querySelector("svg");
    if (svg) {
        svg.style.fill = filled ? col : "transparent";
        svg.style.stroke = col;
    }
    const t = badge.querySelector("b");
    //  实心时数字取深色（#141414 在金银铜灰四色上都 ≥4:1）；空心时数字直接用段号色。
    if (t) t.style.color = filled ? "#141414" : col;
    badge.style.opacity = filled ? "1" : ".72";
}

function repaintSlotBadge(ctl, idx) {
    if (!ctl || !ctl.badge) return;
    ctl.badge.__xhCol = idx < SLOT_COLORS.length ? SLOT_COLORS[idx] : SLOT_COLOR_DEFAULT;
    const t = ctl.badge.querySelector("b");
    if (t) { t.textContent = String(idx + 1); t.style.fontSize = (idx >= 9 ? 8.5 : 10) + "px"; }
    ctl.badge.__xhFilled = null;   // 段号变 ⇒ 颜色也变 ⇒ 强制重刷一次填充
    paintSlotBadgeState(ctl);
}

// ---------------------------------------------------------------- 运行态：正在跑第几段（2026-12-12）
//  数据源 = 后端推送：nodes.py::_push_progress → PromptServer.send_sync("xh-cp-run", {node,index,total,batch})
//  为什么必须由后端给：段号要经过「跳过空框 / 文件夹自然排序 / 起跑偏移 / 循环轮次」四项运算，
//    前端复刻一遍必然对不上（这也是分段表当初的结论）。
//  ⚠️ 与「分段表」同一个坑：window.comfyAPI.api **只是命名空间壳**，没有 addEventListener；
//     真实例在 comfyAPI.api.api / app.api / app.api 后面。拿壳挂监听会被 try 吞掉 ⇒ 一次都收不到。
let _xhCpRunApi = null;

function cpLiveApi() {
    const cands = [
        (typeof window !== "undefined" && window.app) ? window.app.api : null,
        window.comfyAPI && window.comfyAPI.api && window.comfyAPI.api.api,
        window.comfyAPI && window.comfyAPI.app && window.comfyAPI.app.app && window.comfyAPI.app.app.api,
        (typeof app !== "undefined" && app) ? app.api : null,
    ];
    for (const c of cands) if (c && typeof c.addEventListener === "function") return c;
    return null;
}

/** 正在跑的那一段：段号六边形套呼吸光环（文件夹模式没有徽章 ⇒ 什么都不做，只靠摘要文字）。 */
function paintRunningBadge(node) {
    try {
        if (!node || node.id == null) return;
        const root = document.querySelector('.lg-node[data-node-id="' + node.id + '"]');
        if (!root) return;
        const run = node._xh_cp_running;
        const target = (run && !run.batch && run.index > 0) ? (run.index - 1) : -1;
        for (const b of root.querySelectorAll(".__xh_cp_badge")) {
            const on = Number(b.__xhSlotIdx) === target;
            const has = b.classList.contains("is-running");
            if (on !== has) b.classList.toggle("is-running", on);   // 值没变不写
        }
    } catch (e) {}
}

function cpSetRunning(node, info) {
    if (!node) return;
    const cur = node._xh_cp_running;
    if (cur && info && cur.index === info.index && cur.total === info.total && cur.batch === info.batch) return;
    node._xh_cp_running = info;
    try { renderToolbarSummary(node); } catch (e) {}
    try { paintRunningBadge(node); } catch (e) {}
    try { paintRunningLine(node); } catch (e) {}
}

/** 2026-12-13（用户：正在跑的时候没有动态）——「调用顺序」清单里正在跑的那一行点亮：
 *  文件夹模式没有段号徽章（paintRunningBadge 无处可落），整段跑下来清单纹丝不动。
 *  这里按 run.index 给对应行加 `.__xh_cp_runline`（主色淡底 + 内描边 + 前景白 + 600），
 *  每换一段高亮就往下跳一行 ⇒ 不用盯着工具条也知道现在跑到哪。
 *  ⛔ 不给它挂动画：同屏常驻动效只留工具条那颗转环，这里靠「跳行」表达变化。 */
function paintRunningLine(node) {
    const el = node && node._xh_cp_order_el;
    if (!el) return;
    const run = node && node._xh_cp_running;
    const target = (run && !run.batch && Number(run.index) > 0) ? (Number(run.index) - 1) : -1;
    const kids = Array.from(el.children);
    for (let i = 1; i < kids.length; i++) {          // kids[0] 是「调用顺序」标题行
        const on = (i - 1) === target;
        const has = kids[i].classList.contains("__xh_cp_runline");
        if (on !== has) kids[i].classList.toggle("__xh_cp_runline", on);   // 值没变不写
    }
}

/** 跑完 / 报错 / 中断：把画布上所有本节点的运行态复位（不然会一直停在「正在跑」）。 */
function cpClearRunning() {
    try {
        const list = (app && app.graph) ? (app.graph._nodes || app.graph.nodes || []) : [];
        for (const n of list) {
            if (!n || !n._xh_cp_running) continue;
            n._xh_cp_running = null;
            try { renderToolbarSummary(n); } catch (e) {}
            try { paintRunningBadge(n); } catch (e) {}
            try { paintRunningLine(n); } catch (e) {}
        }
    } catch (e) {}
}

/** 挂监听；api 还没就绪就返回 false，由 setup() 的每秒轮询重试。 */
function cpBindRunEvents() {
    const api = cpLiveApi();
    if (!api) return false;
    if (_xhCpRunApi === api) return true;
    try {
        api.addEventListener("xh-cp-run", (ev) => {
            const d = (ev && ev.detail !== undefined && ev.detail !== null) ? ev.detail : ev;
            if (!d || typeof d !== "object") return;
            const nid = parseInt(String(d.node != null ? d.node : ""), 10);   // 循环体 ID "2_391" ⇒ 2
            let node = null;
            try {
                const list = (app.graph._nodes || app.graph.nodes || []);
                node = list.find((n) => n && Number(n.id) === nid && isMyNode(n.type)) || null;
                if (!node) {
                    //  id 对不上（循环体 id 变形 / 子图）⇒ 广播给画布上唯一的那个
                    const mine = list.filter((n) => n && isMyNode(n.type));
                    if (mine.length === 1) node = mine[0];
                }
            } catch (e) {}
            if (!node) return;
            cpSetRunning(node, { index: Number(d.index) || 0, total: Number(d.total) || 0, batch: !!d.batch });
        });
        for (const e of ["execution_success", "execution_error", "execution_interrupted"]) {
            api.addEventListener(e, () => cpClearRunning());
        }
        _xhCpRunApi = api;
        return true;
    } catch (e) {
        return false;
    }
}

/** 渲染一个框的自绘层。返回 true = 本轮已由我们接管（调用方应跳过旧的 label 染色）。 */
function skinOneSlot(node, w) {
    // ① 官方容器定位：Vue 下每行带 data-widget-name，最可靠（不依赖 inputEl，也不靠文本匹配）
    let box = null;
    try {
        const root = (node.element && node.element.isConnected) ? node.element
            : document.querySelector('[data-node-id="' + node.id + '"]');
        if (root) {
            const row = root.querySelector('[data-widget-name="' + CSS.escape(String(w.name)) + '"]');
            if (row) box = row.querySelector('[data-part="widget-textarea"]');
        }
    } catch (e) {}
    if (!box) {
        try { box = w.inputEl?.closest?.('[data-part="widget-textarea"]') || null; } catch (e) {}
    }
    if (!box) return false;                       // 老画布 / 官方改结构 ⇒ 放弃自绘，走旧观感

    // ② 必须找到官方那条 24px 工具栏行（actions 的父元素）。找不到就不接管 ——
    //    宁可口径旧，也不要再出现「按钮浮在正文上压字」那种布局。
    const actions = box.querySelector('[data-part="widget-textarea-actions"]');
    const bar = actions ? actions.parentElement : null;
    if (!bar) return false;

    //  🔴 缓存必须校验「活着的 DOM」：box 被 Vue 复用时缓存还在，但它里面的 ta / 徽章
    //    可能已经被换掉/移走 ⇒ 看起来"接管了"，屏幕上其实是官方原样（用户报的「变素」之一）。
    let skin = box.__xhSlotSkin;
    if (skin && (!skin.ctl || !skin.ctl.ta || !skin.ctl.ta.isConnected || skin.ctl.ta.parentElement !== box)) {
        try { delete box.__xhSlotSkin; } catch (e) {}
        skin = null;
    }
    if (!skin) {
        const ctl = buildSlotSkin(node, w, idxOfSlot(w), box, bar);
        box.style.overflow = "hidden";
        try { box.style.minWidth = "0"; } catch (e) {}
        try { box.setAttribute("data-xh-cp-skin", "1"); } catch (e) {}
        skin = box.__xhSlotSkin = { ctl, idx: idxOfSlot(w) };
    }
    //  属性每轮补一次：Vue 万一重建了这些官方元素，data 标记会跟着新元素一起丢掉。
    try { box.setAttribute("data-xh-cp-skin", "1"); } catch (e) {}
    try { bar.setAttribute("data-xh-cp-bar", "1"); } catch (e) {}

    // ③ 官方自己的东西（label 行文字、官方复制/展开两颗、官方 textarea）一律只藏不删：
    //    官方组件照常跑它自己的逻辑，Vue 重渲染也不会崩；我们的元素带 __xhSlotOwn 标记，每轮跳过。
    try {
        //  ⛔ 别只写内联 display:none —— Vue 重渲染 patch style 时会把整条 style 属性覆盖掉，
        //    官方 label / 原生 textarea / 原生按钮就全复活了（2026-12-12 「变素」的真凶）。
        //    data 属性 + CSS !important 才是洗不掉的；内联只作视觉上的立即生效。
        for (const el of Array.from(box.children)) {
            if (el.__xhSlotOwn || el === bar) continue;
            try { el.setAttribute("data-xh-cp-hide", "1"); } catch (e) {}
            if (el.style.display !== "none") el.style.display = "none";
        }
        for (const el of Array.from(bar.children)) {
            if (el.__xhSlotOwn) continue;
            try { el.setAttribute("data-xh-cp-hide", "1"); } catch (e) {}
            if (el.style.display !== "none") el.style.display = "none";
        }
    } catch (e) {}

    // ④ 段号会变（改框数 / 重排）⇒ 每轮对一次
    const idx = idxOfSlot(w);
    if (skin.idx !== idx) { skin.idx = idx; repaintSlotBadge(skin.ctl, idx); }

    // ⑤ 值可能被老工作流 configure / 撤销清空写回过 ⇒ 每轮对一次
    //    （没变就不动、正在输入就不动，避免打断）
    try {
        const now = String(w.value ?? "");
        if (skin.ctl.ta.value !== now && document.activeElement !== skin.ctl.ta) {
            skin.ctl.ta.value = now;
            skin.ctl.cnt.textContent = pack().slotChars(now.length);
        }
    } catch (e) {}

    applySlotSkinLang(skin.ctl);
    return true;
}

function idxOfSlot(w) { return promptIndexOf(w); }

/** 给所有提示词框上自绘层。返回本轮成功接管的 widget 名字集合。 */
function skinPromptSlots(node) {
    const done = new Set();
    if (!node || !Array.isArray(node.widgets)) return done;
    for (const w of node.widgets) {
        if (!isPromptName(w.name)) continue;
        try { if (skinOneSlot(node, w)) done.add(w.name); } catch (e) {}
    }
    return done;
}

function paintSlotBadges(node) {
    if (!node || !Array.isArray(node.widgets)) return;
    //  🔴 刹车：重绘最快 150ms 一次（无头复现不出的自激靠这里兜住，见 cpBrake 注释）
    if (!cpBrake(node, "_xh_cp_paint_at", 150, () => paintSlotBadges(node))) return;

    //  2026-12-12 先上自绘层：成功的框整块换成我们的界面，下面那套「label 染色 + 复制按钮」跳过。
    let skinned = new Set();
    try { skinned = skinPromptSlots(node); } catch (e) {}

    // ① 节点根元素：node.element 优先，退到 data-node-id
    let nodeEl = null;
    try {
        nodeEl = (node.element && node.element.isConnected) ? node.element : null;
        if (!nodeEl) nodeEl = document.querySelector(`[data-node-id="${node.id}"]`);
    } catch (e) {}

    // ② 一次遍历建「文本 → 最贴近文本的元素」索引
    //    为什么不只认叶子：Vue 可能把「第 1 段提示词」拆成多个 span / 文本节点，
    //    此时任何单个叶子都不等于完整 label，必须选 textContent 全等且**子元素最少**的那层。
    const index = new Map();
    if (nodeEl) {
        for (const e of nodeEl.querySelectorAll("*")) {
            const t = normText(e.textContent);
            if (!t || t.length > 40) continue;
            const kids = e.querySelectorAll("*").length;
            const prev = index.get(t);
            if (!prev || kids < (prev._xh_kids ?? 1e9)) {
                e._xh_kids = kids;
                index.set(t, e);
            }
        }
    }

    let hit = 0;
    for (const w of node.widgets) {
        if (!isPromptName(w.name)) continue;
        if (skinned.has(w.name)) continue;        // 已被自绘层接管：官方 label 已隐藏，不用再染色
        const want = normText(w.label);
        if (!want) continue;

        // ③ 首选整节点索引（不依赖 inputEl —— 这是上一版失效的根因）
        let target = index.get(want) || null;

        // ④ 回退：本行容器内再找一次
        if (!target && w.inputEl) {
            const row = w.inputEl.closest?.(".lg-node-widget") || null;
            if (row) {
                let best = null, bestKids = -1;
                for (const e of row.querySelectorAll("*")) {
                    if (normText(e.textContent) !== want) continue;
                    const kids = e.querySelectorAll("*").length;
                    if (bestKids === -1 || kids < bestKids) { best = e; bestKids = kids; }
                }
                target = best;
            }
        }
        if (!target) continue;
        hit++;

        // 顺手把「行容器」记下来：右上角的复制按钮要靠它定位（inputEl 在 Vue 下可能没有）
        try { w._xh_cp_row = target.closest?.(".lg-node-widget") || null; } catch (e) {}

        //  降级路径（自绘层没接管时，给官方原生 label 上个底色）。
        //  ⚠️ 以前这里也用金 / 银 / 铜 / 灰做 pill 底色，深色底上一块中性灰 label 会被读成
        //    「这段被禁用了」；而且降级路径本来就画不出「空心 / 实心」的区分，所以直接跟主题色走。
        const st = target.style;
        st.display = "inline-block";
        st.background = "color-mix(in srgb, var(--xh-primary,#E8A33C) 20%, transparent)";
        st.color = "var(--xh-primary,#E8A33C)";
        st.borderRadius = "999px";
        //  上下不留 padding + 收窄行高：整体高度**不超过原生 label**，否则会压住下面第一行提示词
        st.padding = "0 6px";
        st.fontSize = "10.5px";
        st.fontWeight = "600";
        st.lineHeight = "1.3";
        st.whiteSpace = "nowrap";
        st.opacity = "1";
        st.marginBottom = "1px";
        st.verticalAlign = "top";
    }

    // 徽章定位完成后，再补「每框右上角复制」—— 它复用上面算出来的行容器
    try { paintSlotCopyBtns(node); } catch (e) {}

    node._xh_cp_badge_hits = hit;
    //  🔴 2026-12-12「节点一直在闪、啪啪地闪」的根治点：
    //    本函数会写按钮的 title / textContent（applySlotSkinLang）与徽章样式，
    //    而 watchSlotBadges 用 MutationObserver(childList, subtree) 监听同一个节点根。
    //    textContent 赋值 ⇒ childList 记录 ⇒ observer ⇒ 120ms 后再次调用本函数 ⇒ 无限自激
    //    （实测每 ~130ms 闪一次，4 颗按钮 + 字数标跟着一起闪）。
    //    **重绘完立刻吞掉自己刚产生的记录**（takeRecords 清空待派发队列），循环就此断开。
    //    ⚠️ 以后往这里加任何 DOM 写入，都必须保留这行；能「值没变就不写」更好。
    try { node._xh_badge_observer?.takeRecords?.(); } catch (e) {}
    // 摘要也跟着重算：清空全部 / 粘贴 / 切语言 / 加载老工作流都会走到这里，
    //   而它写 textContent 自己也会产生记录 ⇒ 函数内部自己再吞一次（见 updateToolbarSummary）。
    try { updateToolbarSummary(node); } catch (e) {}
    // 诊断：只在**一次都没命中**时报一次，方便排查（不刷屏）
    if (!hit && !node._xh_badge_warned) {
        node._xh_badge_warned = true;
        try {
            console.warn("[XiaoHei-ChainPrompt] 段号徽章未命中", {
                节点DOM: !!nodeEl,
                控件有inputEl: (node.widgets || []).some((w) => w && w.inputEl),
                前三个label: (node.widgets || []).filter((w) => w && isPromptName(w.name)).slice(0, 3).map((w) => w.label),
                节点内文本样本: [...index.keys()].slice(0, 12),
            });
        } catch (e) {}
    }
}

// ---------------------------------------------------------------- 每框右上角「复制这一段」（2026-10-19）
// 为什么是右上角：**右下角被第三方「提示词小助手」的按钮占了**，硬塞会撞车（且别人没装那个插件时布局还不一样）。
// 交互：默认透明，鼠标移进这一行才淡入；点一下变 ✓ 闪一下。
function ensureCopyBtnStyle() {
    if (document.__xh_cp_copy_style) return;
    const st = document.createElement("style");
    st.id = "xh-cp-copy-style";
    st.textContent =
        ".__xh_cp_row:hover .__xh_cp_copy1{opacity:1 !important;pointer-events:auto !important;}" +
        ".__xh_cp_row:hover .__xh_cp_copy1:hover{background:#DCD8FB !important;}";
    document.head.appendChild(st);
    document.__xh_cp_copy_style = true;
}

/** 复制单个框的正文（不带「第 N 段」标题）。 */
async function copyOnePrompt(w) {
    const v = String(w?.value ?? "");
    if (!v.trim()) return false;
    try {
        if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(v);
        } else {
            const ta = document.createElement("textarea");
            ta.value = v;
            ta.style.position = "absolute";
            ta.style.left = "-9999px";
            document.body.appendChild(ta);
            ta.select();
            document.execCommand("copy");
            document.body.removeChild(ta);
        }
        return true;
    } catch (e) {
        console.warn("[XiaoHei-ChainPrompt] 单段复制失败:", e);
        return false;
    }
}

/** 给每个提示词行插一颗「复制」小按钮（幂等：已插过只更新 title）。 */
function paintSlotCopyBtns(node) {
    if (!node || !Array.isArray(node.widgets)) return;
    ensureCopyBtnStyle();

    for (const w of node.widgets) {
        if (!isPromptName(w.name)) continue;
        //  行容器优先用徽章那一步算出的 `_xh_cp_row`（Vue 下原生 widget 可能没有 inputEl，
        //    这正是「复制按钮没出现」的根因）。inputEl 只作回退。
        let row = (w._xh_cp_row && w._xh_cp_row.isConnected) ? w._xh_cp_row : null;
        if (!row) {
            try { row = w.inputEl?.closest?.(".lg-node-widget") || null; } catch (e) {}
        }
        if (!row || !row.appendChild) continue;

        //  2026-12-10 用户反馈「官方自己也加了复制按钮，我们那颗压在上面」。
        //    真机实测：官方 1.61+ 每个多行框顶部自带 24px 工具栏，
        //    右上角就是「复制到剪贴板」(18×18) + 「展开」(18×18)；
        //    我们 2026-10-19 画的那颗 top:1px/right:6px、42×15 正好盖住这两个，
        //    重叠 16×14 / 18×14 像素，两层按钮抢事件 ⇒ 视觉上糊成一坨。
        //  规则：**官方有就一律不画，并拔掉我们以前插的残留**（热更新/旧 DOM 场景）；
        //        官方没有（老版本 ComfyUI 没有工具栏）才补我们这颗，低版本粉丝不丢功能。
        //  ⛔ 判断只用 aria-label / title 里的「复制 / Copy」：官方中文界面 aria-label="复制到剪贴板"，
        //     英文界面是 Copy…；第三方「提示词小助手」用的是 title「历史/撤销…」不带复制，不会误判。
        //     ⚠️ 前端是多语言的，日/俄/西/法界面 aria-label 不是中文也不是英文 ⇒ 只匹配中英会误判成
        //     「官方没有」，又把我们这颗画上去叠一遍。所以关键词覆盖常见语言。
        const COPY_WORDS = /复制|拷贝|copy|コピー|複製|копир|copiar|copier|kopieren|kopiuj/i;
        let officialCopy = null;
        for (const b of row.querySelectorAll("[aria-label],button[title]")) {
            const tag = String(b.getAttribute("aria-label") || b.getAttribute("title") || "");
            if (COPY_WORDS.test(tag)) { officialCopy = b; break; }
        }
        if (officialCopy) {
            row.querySelectorAll(".__xh_cp_copy1").forEach((b) => { try { b.remove(); } catch (e) {} });
            continue;
        }

        const existed = row.querySelector(".__xh_cp_copy1");
        if (existed) {
            //  值没变就不写（属性写入同样产生 mutation 记录，能不写就不写）
            const t2 = pack().slotCopy;
            if (t2 != null && existed.title !== t2) existed.title = t2;
            continue;
        }

        row.classList.add("__xh_cp_row");
        try {
            const pos = getComputedStyle(row).position;
            if (!pos || pos === "static") row.style.position = "relative";
        } catch (e) {}

        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "__xh_cp_copy1";
        //  2026-11-13 家族图标统一：行内复制按钮补上图标库「复制」，反馈不再用 Unicode ✓。
        btn.innerHTML = xhIconHTML("复制", { size: 11, color: "current" }) + " 复制";
        btn.title = pack().slotCopy;
        // 方案 B：行内小按钮同源配色（暗底 #252525 + 1px rgba(255,255,255,.10)），
        // 只保留"行内小号"的尺寸差异（17px / 10px 字），不再自成一套淡紫皮。
        btn.style.cssText =
            "position:absolute;top:1px;right:6px;z-index:6;height:17px;padding:0 6px;" +
            "border-radius:4px;border:1px solid " + BAR_COLORS.BORDER + ";" +
            "background:" + BAR_COLORS.SURFACE + ";color:" + BAR_COLORS.TEXT + ";" +
            "font-size:10px;line-height:1;font-weight:600;cursor:pointer;opacity:0;pointer-events:none;" +
            "display:inline-flex;align-items:center;justify-content:center;gap:2px;" +
            "transition:opacity .12s,background .12s,border-color .12s;";
        btn.addEventListener("pointerdown", (e) => e.stopPropagation(), true);
        btn.addEventListener("click", async (e) => {
            e.stopPropagation();
            const ok = await copyOnePrompt(w);
            pulseButton(btn, ok
                ? { html: xhIconHTML("勾选", { size: 12, color: "current" }), ok: true }
                : { text: "空", ok: false });
        });
        row.appendChild(btn);
    }
}

/** 绑定 / 重绑 DOM 监听，并在必要时重上色。
 *   渲染器切换（Nodes 2.0 ↔ 经典）会把**整个节点 DOM 换掉** ⇒ 旧 observer 跟着旧元素一起失效。
 *     所以这里要检测「根元素是不是换了」，换了就断开旧监听、绑新的、并补一次上色。
 *  只监听 childList（增删节点）；只改 style 的属性不会自激。
 *  🔴 但**改 textContent 会**（文本节点被替换 = childList 变更）⇒ 任何往节点里写文字的
 *     重绘函数，结束时必须 `observer.takeRecords()`（见 paintSlotBadges 末尾）。
 *     2026-12-12 就是因为漏了这条，节点每 130ms 自激重绘一次、满屏闪。 */
// ---------------------------------------------------------------- 皮肤存活自检（2026-12-12）
//  用户报「节点有时候变得特别素：段号六边形、按钮全没了，退回官方原样，时有时无」。
//  两条独立成因，这条兜底同时覆盖：
//    ① 官方元素的 display:none 是**内联**写的，Vue patch style 会整体覆盖 ⇒ 官方东西复活。
//       这种变化只动 attributes、不产生 childList，MutationObserver 抓不到。
//       主修法 = ensureSlotSkinStyle 里的 [data-xh-cp-hide]{display:none !important}。
//    ② Vue 直接重建行 DOM ⇒ 我们 append 的 textarea / 徽章 / 按钮全没。observer 能抓到，
//       但那次回调可能正撞上 150ms 刹车、或节点根被换掉 ⇒ 不能只靠它。
//  ⛔ 本函数必须极轻：一次 querySelectorAll 计数，齐了就立刻返回（稳态零写、零重排）。
function cpSkinSelfCheck(node) {
    if (!node || !isMyNode(node.type)) return false;
    let folderMode = false;
    try {
        folderMode = (typeof node._xh_cp_folder_mode === "boolean")
            ? node._xh_cp_folder_mode : cpIsFolderMode(node);
    } catch (e) {}
    if (folderMode) return false;                 // 文件夹模式没有框，不需要皮肤
    let root = null;
    try {
        root = (node.element && node.element.isConnected) ? node.element
            : document.querySelector('.lg-node[data-node-id="' + node.id + '"]');
    } catch (e) {}
    if (!root) return false;
    let want = 0;
    try { want = Math.max(0, Math.min(32, Number(readSlotsFromNode(node)) || 0)); } catch (e) {}
    if (!want) return false;
    //  「活着」= 在文档里 + 挂在我们的皮肤容器里（只看数量会被残留节点骗过去）
    let alive = 0;
    for (const ta of root.querySelectorAll(".__xh_cp_ta")) {
        if (ta.isConnected && ta.parentElement && ta.parentElement.hasAttribute?.("data-xh-cp-skin")) alive++;
    }
    if (alive >= want) return false;              // 齐了：稳态直接返回
    try { skinPromptSlots(node); } catch (e) {}
    try { paintSlotBadges(node); } catch (e) {}
    return true;
}

function watchSlotBadges(node) {
    if (typeof MutationObserver === "undefined") return;
    let el = null;
    try {
        el = (node.element && node.element.isConnected) ? node.element
            : document.querySelector(`[data-node-id="${node.id}"]`);
    } catch (e) {}
    if (!el) return;

    // 根元素没换、且已绑定 ⇒ 什么都不用做（每秒轮询走的就是这条快路径）
    if (node._xh_badge_observer && node._xh_badge_watch_el === el) return;

    try { node._xh_badge_observer?.disconnect?.(); } catch (e) {}
    node._xh_badge_observer = null;
    node._xh_badge_watch_el = el;

    const mo = new MutationObserver(() => {
        if (node._xh_badge_timer) return;
        node._xh_badge_timer = setTimeout(() => {
            node._xh_badge_timer = null;
            try { paintSlotBadges(node); } catch (e) {}
            //  兜底：万一 paintSlotBadges 抛异常提前返回、没走到末尾的 takeRecords，
            //  这里再清一次，保证不会残留记录喂出下一轮。
            try { mo.takeRecords(); } catch (e) {}
        }, 120);
    });
    try {
        mo.observe(el, { childList: true, subtree: true });
        node._xh_badge_observer = mo;
    } catch (e) {}

    // 新 DOM 是全新的、没有样式 ⇒ 立刻补一次
    try { paintSlotBadges(node); } catch (e) {}
}

/** 多时机重刷（DOM 挂载 / Vue 重建都是异步的，越晚越保险）。 */
function scheduleSlotBadges(node) {
    for (const d of [0, 80, 260, 800, 1600, 3000]) {
        setTimeout(() => {
            try { paintSlotBadges(node); } catch (e) {}
            try { watchSlotBadges(node); } catch (e) {}
        }, d);
    }
}

/** 2026-12-16：只在「程序改高度」的短窗口里给节点开高度过渡。
 *  用户拖尺寸时不挂，避免过渡把拖拽跟手感拖慢。 */
function cpMarkAnimatedHeight(node, ms) {
    try {
        const root = document.querySelector(`.lg-node[data-node-id="${node.id}"]`);
        if (!root) return;
        root.dataset.xhCpAnim = "1";
        clearTimeout(node._xh_cp_anim_t);
        node._xh_cp_anim_t = setTimeout(() => {
            try { delete root.dataset.xhCpAnim; } catch (e) {}
        }, ms || 380);
    } catch (e) {}
}

/** 新框入场：Vue 挂载是异步的，60/180/400ms 各补一次；只动新增的那几行。
 *  用 data 属性而不是内联 style —— Vue 重渲染会洗掉内联，但不碰未知 data-*。 */
function cpMarkEnterSlots(node, fromIndex) {
    try {
        const root = document.querySelector(`.lg-node[data-node-id="${node.id}"]`);
        const cont = root && root.querySelector(".lg-node-widgets");
        if (!cont || getComputedStyle(cont).display !== "contents") return;
        let i = 0;
        for (const row of cont.children) {
            //  新框在 Vue 里先以官方 textarea 出现，自绘皮肤晚 300~800ms 才挂上；
            //  只认 .__xh_cp_skin 会错过入场时机，所以两种都要认。
            if (!row.querySelector("textarea,.__xh_cp_skin")) continue;
            if (!row.getClientRects().length) continue;
            if (i >= fromIndex && !row.dataset.xhCpEnter) {
                row.dataset.xhCpEnter = "1";
                setTimeout(() => { try { delete row.dataset.xhCpEnter; } catch (e) {} }, 420);
            }
            i++;
        }
    } catch (e) {}
}

/** 给 num_slots 挂 callback：改完数字**不用点按钮**就当场折叠/展开（纯本地）。 */
function bindSlotAutoApply(node) {
    if (node._xh_cp_slot_bound) return;
    const w = (node.widgets || []).find((x) => x && x.name === "num_slots");
    if (!w) return;
    const orig = w.callback;
    w.callback = function (...args) {
        //  旧值必须取「上次生效的框数」，不能读 w.value —— 回调触发时它往往已是新值。
        const before = (typeof node._xh_cp_last_slots === "number") ? node._xh_cp_last_slots : readSlotsFromNode(node);
        const r = typeof orig === "function" ? orig.apply(this, args) : undefined;
        try {
            //  2026-12-16：先把「程序改高度」的过渡窗口挂上，再让 applySlotVisibility 写尺寸。
            //    顺序反了的话尺寸已经跳到新值，CSS transition 抓不到起点 ⇒ 还是"咯噔"。
            cpMarkAnimatedHeight(node, 460);
            applySlotVisibility(node);
            setTimeout(() => compactNodeSize(node), 30);
            const after = readSlotsFromNode(node);
            if (after > before) {
                //  Vue 挂载新框的时机不可预测（实测 100~800ms 都可能），多档补挂入场动画。
                //  只动新出现的那几行，旧框不重播，免得整节点闪一下。
                for (const d of [40, 140, 340]) {
                    setTimeout(() => {
                        try { cpMarkAnimatedHeight(node, 460); cpMarkEnterSlots(node, before); } catch (e) {}
                    }, d);
                }
            }
        } catch (e) {}
        return r;
    };
    node._xh_cp_slot_bound = true;
}

function readSlotsFromNode(node) {
    let n = NaN;
    for (const w of node.widgets || []) {
        if (w && w.name === "num_slots") { n = Number(w.value); break; }
    }
    if (!Number.isFinite(n)) n = DEFAULT_SLOTS;
    return Math.max(MIN_SLOTS, Math.min(Math.round(n), MAX_SLOTS));
}

// 「 应用框数」按钮已于 2026-10-16 删除：改 num_slots 数字就是实时生效（纯前端折叠），
// 按钮与 bindSlotAutoApply 的 callback 做的是同一套动作，100% 冗余；
// 后端 /xh_chainprompt/set_slots 路由同轮清理（register_routes 已成空函数）。

// ---------------------------------------------------------------- 「 文件夹」按钮（2026-10-12，与图片列表一致）
// 选了文件夹 → 节点只记路径（prompt_folder 控件），出图时才读 .txt/.md；画布零负担、不卡。
let _xh_cp_dirinput = null;     // 隐藏的「选择文件夹」输入（webkitdirectory），全局复用一份
let _xh_cp_last_node = null;    // 系统选择器关闭后，知道把路径写回哪个节点

// 路径清洗（ 2026-10-12，照抄图片列表）：资源管理器/浏览器/Git-Bash 各种粘法都认
function cleanPath(s) {
    let p = String(s || "").trim();
    if (!p) return "";
    const isUNC = p.startsWith("\\\\");
    if ((p.startsWith('"') && p.endsWith('"')) || (p.startsWith("'") && p.endsWith("'")))
        p = p.slice(1, -1).trim();
    p = p.replace(/^file:\/\/\/?/i, "");
    const m = p.match(/^\/([a-zA-Z])\/(.*)$/);
    if (m) p = `${m[1].toUpperCase()}:/${m[2]}`;
    p = p.replace(/\\/g, "/").replace(/\/+$/, "");
    if (!isUNC) p = p.replace(/\/{2,}/g, "/");
    if (/^[a-zA-Z]:$/.test(p)) p += "/";
    return p;
}

// 系统「选择文件夹」对话框：Chromium / Electron 都支持 webkitdirectory
/** @deprecated 2026-12-12 —— 已由 `openFolderPicker()` 取代。
 *  保留但**不再调用**：`<input type=file webkitdirectory>` 依赖 `File.path`，
 *  而 Electron 32+ 已移除该属性（改走 webUtils，只能在预加载脚本里调）⇒ 桌面版选完
 *  只剩文件名，绝对路径为空，路径框永远填不进去。留在这儿只为记录踩过的坑。 */
function ensureDirInput() {
    if (_xh_cp_dirinput) return _xh_cp_dirinput;
    const inp = document.createElement("input");
    inp.type = "file";
    inp.webkitdirectory = true;
    inp.multiple = true;
    inp.style.display = "none";
    inp.addEventListener("change", (e) => {
        e.stopPropagation();
        const files = Array.from(inp.files || []);
        inp.value = "";
        if (!files.length) return;
        const node = _xh_cp_last_node;
        // 绝对路径：Electron（桌面版）直接挂在 File.path 上；纯浏览器沙箱拿不到 → 提示改用粘贴
        let abs = "", first = null;
        for (const f of files) {
            const pp = f.path || f.__electronPath || "";
            if (pp) { first = f; abs = pp; break; }
        }
        if (!abs) {
            console.warn("[XiaoHei-ChainPrompt] 无法读取文件夹绝对路径，请在「文件夹路径」框粘贴路径");
            if (node) flashPickIcon(node, " " + (pack().needPaste || "请直接把路径粘到框里"), false);
            return;
        }
        // webkitdirectory 把子目录文件一起返回 ⇒ 按 webkitRelativePath 往上退到「你选的那个文件夹」
        const segs = String(first.webkitRelativePath || "").split("/").filter(Boolean).length;
        const depth = segs > 0 ? segs - 1 : 1;
        let dir = abs;
        for (let i = 0; i < depth; i++) dir = dir.replace(/[/\\][^/\\]*$/, "");
        if (node) scanFolder(node, dir);
    });
    document.body.appendChild(inp);
    _xh_cp_dirinput = inp;
    return inp;
}

//  2026-10-19（晚）预览框填充 —— CSS 轨道方案（无头浏览器真机验证通过）：
//    DOM 结构固定为 pe → wrap(flex列) → row(lg-node-widget) → grid(lg-node-widgets)，
//    grid 的 inline gridTemplateRows 是 `min-content auto min-content`。把最后一行（预览行）
//    改写成 `minmax(0,1fr)` + grid/wrap 给 flex:1 ⇒ 预览行吃掉节点全部剩余高度，
//    节点底不再留白；内容超高时 pe（overflow:auto）内部滚动。幂等，每次 layout 重申一遍，
//    防 Vue 重渲染把 inline 样式洗回去。返回 true=已应用（Vue 路径），false=结构不匹配（legacy 回退）。
/** 当前可见的提示词框个数（框数 = num_slots，折叠后剩下的）。 */
function cpVisibleBoxCount(node) {
    let n = 0;
    for (const w of (node.widgets || [])) {
        if (w && /^prompt_\d+$/.test(w.name || "") && !w.hidden) n++;
    }
    return n;
}

//  ===== 节点缩小下限（Nodes 2.0）============================================
//  2026-12-12 用户：「使劲把节点缩小，到极限后里面的文本框会往下突出到节点外面，
//  怎么解决？是控制节点的极限缩小，还是改文本框？」
//  ⇒ 答案：卡**节点**（文本框要放文字 + 那排汉字按钮，压到 0 就没法用了）。
//
//  根因（Nodes 2.0 实测）：拖动下限 = 前端实时「把节点塌到最矮」量出的内容高。
//    框行是 flex:1 1 0 + minHeight 60 ⇒ 塌缩时撑不住，多余内容溢出显示到节点框外。
//
//  两道闸：
//    ① 拖动中 —— installResizeFloor 在 pointerdown（capture，先于前端测量）就把
//       body 的 min-height 钉成「内容最矮高度」⇒ 前端那次塌缩测量读到真下限，拖不下去；
//    ② 静止/读档 —— cpGuardNodeMinH 量 body 溢出多少就把 node.size[1] 抬多少
//       （老存档里存过小高度也能自动修正；每帧只抬不缩，收敛后 no-op）。
//  框行能压到的最小高 = 官方 textarea 自己的地板（工具栏 24 + 2×1.5×字号 + 内边距 8，字号14 ⇒ 74）。
//  ⛔ 别再写 60：60 比 textarea 的地板矮 ⇒ 内容顶出来，就是「框溢出到节点外」的直接来源。
function cpRowMinH() { try { return xhTextareaFloorH(); } catch (e) { return 74; } }

/**
 * 🔴🔴 2026-12-12 熔断刹车（用户报「一直在闪 / 抽搐」，无头环境复现不出来 ⇒ 上硬刹车）。
 *
 *  思路：不管**是谁**、**哪条链路**把重绘刷成了高频，同一节点同类重绘都不允许快于 gapMs。
 *  - 窗口内的请求**不丢弃**：安排一次补跑，保证状态最终一致（不会出现"改了不生效"）。
 *  - 返回 true 立刻跑；返回 false 表示已排队，调用方直接 return。
 *
 *  为什么不能只靠"找到那个环"：Vue 版本 / 装了什么插件 / 节点在什么状态，组合太多，
 *  真机上看得到、无头里复现不出的环必须用刹车兜住 —— 宁可慢 150ms，也不能癫痫。
 */
function cpBrake(node, key, gapMs, run) {
    try {
        const now = Date.now();
        //  🔴 2026-12-12 真机抓到：补跑**永远跑不到重活**，还在空转。
        //    原因：调用方传进来的 run 都是 `() => 同一个带刹车的函数`，于是定时器里
        //    ① 先把 node[key] 刷成 now ② 再调 run ③ run 又进 cpBrake，now-last≈0 ⇒ 又被拦
        //    ④ 再排一个 timer ⇒ 每 120/150ms 无限空转，真正的 DOM 更新一次都没发生。
        //    表现：摘要停在第一次的值（用户实测「共 4 段 · 14 字」写完第 2、3 段都不动）。
        //    修法：补跑时打一个「本次放行」标记，同一个 key 直接返回 true，让 run 真正执行。
        if (node.__xhBrakePass === key) { node[key] = now; return true; }
        const last = node[key] || 0;
        if (now - last >= gapMs) { node[key] = now; return true; }
        const tk = key + "_t";
        if (!node[tk]) {
            node[tk] = setTimeout(() => {
                node[tk] = 0;
                node[key] = Date.now();
                node.__xhBrakePass = key;
                try { run(); } catch (e) {}
                finally { node.__xhBrakePass = 0; }
            }, Math.max(30, gapMs - (now - last)));
        }
        return false;
    } catch (e) { return true; }
}

/** 取节点 body（`.lg-node-widgets` 的父，flex-column，自带 padding: 4px 0 12px）与行容器 cont。
 *  只认 Nodes 2.0（cont 是 display:contents ⇒ cont.children 才是真正的行）。
 *  ⚠️ 层级坑（2026-12-12 实测）：body.children 只有 cont 一个子项（display:contents），
 *     想数「行」必须遍历 cont.children，遍历 body.children 只会得到 1 个。 */
function cpDomParts(node) {
    try {
        //  ⛔ 别用 `w.element`：Nodes 2.0 上它指向一个**不在树里**的模板节点（实测 closest 为 null）。
        //     一律查真 DOM：节点根 → 第一个可见 textarea → 往上找 `.lg-node-widgets`。
        const root = document.querySelector(`.lg-node[data-node-id="${node.id}"]`);
        if (!root) return null;
        const ta = [...root.querySelectorAll("textarea")].find((t) => t.getClientRects().length);
        const cont = ta && ta.closest ? ta.closest(".lg-node-widgets") : null;
        if (!cont) return null;
        if (getComputedStyle(cont).display !== "contents") return null;   // 旧画布模式不掺和
        return { body: cont.parentElement, cont };
    } catch (e) { return null; }
}

/** 内容最矮高度：每个可见框行算 CP_ROW_MIN_H，其余行按自然高（scrollHeight 抗压缩）。 */
function cpContentMinH(node, parts) {
    const p = parts || cpDomParts(node);
    if (!p || !p.body || !p.cont) return 0;
    let h = 0;
    const hasOrder = !!(node._xh_cp_order || []).length;
    const orderEl = node._xh_cp_order_el;
    for (const row of p.cont.children) {
        if (!row.getClientRects().length) continue;
        if (row.querySelector(".__xh_cp_skin")) { h += cpRowMinH(); continue; }
        if (orderEl && row.contains(orderEl)) { if (hasOrder) h += Math.max(row.offsetHeight, row.scrollHeight); continue; }
        h += Math.max(row.offsetHeight, row.scrollHeight);
    }
    try {
        const cs = getComputedStyle(p.body);
        h += (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
    } catch (e) {}
    return Math.round(h);
}

/**
 * 静止态护栏：内容装不下时把节点抬到装得下。
 * 用 body 的 scrollHeight - clientHeight 判溢出（框行 min-height 生效时，子项会溢出 body，
 * 而 body 自己的 clientHeight 还是节点给的那个高度）。只抬不缩 ⇒ 收敛，不会喂出增长环。
 */
function cpGuardNodeMinH(node) {
    try {
        if (!node || !isVueMode()) return false;
        //  🔴 刹车：改 node.size 会触发 ResizeObserver → syncCpSizeFromDom 又改 size，
        //    两个目标值不一致时就是「高度来回抽」⇒ 最快 260ms 一次，且和 sync 用同档间隔。
        if (!cpBrake(node, "_xh_cp_guard_at", 260, () => cpGuardNodeMinH(node))) return false;
        const p = cpDomParts(node);
        if (!p || !p.body || !p.body.isConnected) return false;
        //  ⛔ 不能用「当前高 + 溢出量」：DOM 是异步更新的，同一次事件里重复调用会把溢出量
        //    反复叠加（实测 120px 被连抬到 622px）。改成「内容最矮高 + 非 body 部分（标题栏）」
        //    ⇒ 一次算准、绝对幂等。
        const contentH = cpContentMinH(node, p);
        if (!(contentH > 0)) return false;
        const bodyH = p.body.getBoundingClientRect().height;
        const cur = Math.round(node.size[1]);
        const chromeH = Math.max(0, Math.round(cur - bodyH));   // 标题栏 + 边框
        const want = contentH + chromeH;
        if (cur + 2 >= want) return false;
        node._xh_cp_auto_sizing = true;
        try {
            node.size[1] = want;
        } finally { node._xh_cp_auto_sizing = false; }
        node._xh_cp_pinnedH = want;      // 让 syncCpSizeFromDom 认为这是「我们钉的」，不算用户拖过
        node.setDirtyCanvas?.(true, true);
        return true;
    } catch (e) { return false; }
}

/**
 * 挂拖动下限（幂等）。装不上（DOM 没就绪）就下次再试。
 */
function installCpResizeFloor(node) {
    try {
        if (!node || !isVueMode()) return false;
        const p = cpDomParts(node);
        if (!p || !p.body) return false;
        //  渲染器切换（Nodes 2.0 ↔ 经典）会把节点 DOM 整个重建 ⇒ body 换人，旧监听必须换绑。
        if (node._xh_cp_floorOff && node._xh_cp_floorRootEl === p.body) return true;
        try { node._xh_cp_floorOff?.(); } catch (e) {}
        node._xh_cp_floorRootEl = p.body;
        node._xh_cp_floorOff = installResizeFloor(
            p.body,
            () => cpContentMinH(node, p),
            //  松手后补一刀：万一下限没拦住（Vue 的塌缩测量有版本差异），立刻把节点抬到装得下。
            () => { try { cpGuardNodeMinH(node); } catch (e) {} });
        return true;
    } catch (e) { return false; }
}

/**
 * 🔴 2026-12-12 用户：「拖高节点，只有下面的空白在变长，文本框固定不变。希望三个框平均放大、最后一个贴到底。」
 *
 * 根因（无头真机实测，前端 1.61.x）：
 *   `lg-node-widgets` 现在是 `display:contents`（**没有 grid 盒子**），
 *   它那几行 widget 直接成为节点身体 `flex flex-col` 的子项，且**每一行都是 `flex:0 0 auto`**。
 *   ⇒ 旧的 `gridTemplateRows = minmax(...)` 一个字都写不进去（网格不存在），
 *     多出来的高度没有任何子项认领 ⇒ 全变成底部空白。
 *
 * 正解（本函数）：
 *   ① 含 textarea 的行 → `flex:1 1 0` + minHeight 保底 ⇒ 剩余高度**按 1fr 平分给每个框行**；
 *   ② 框所在的那层官方 cell 是 `self-center`（垂直居中，永远只有内容那么高）⇒ 必须 `align-self:stretch`
 *      + height:100%，框才会真的顶满行高（只改行 flex 不够，实测框仍 104px）；
 *   ③ 预览行（最后一个 DOM widget）**没内容时整行 display:none** —— 不这么做，最后一个框下面
 *      永远压着一条 120px 的空行，贴不到底；
 *   ④ 幂等：每次 layout 重申一遍，防 Vue 重渲染把 inline 样式洗回去。
 */
function applyCpFlexFill(node, pe) {
    try {
        //  🔴 刹车：本函数会写一堆内联 style（行 flex/min-height、body padding、CSS 变量），
        //    而这些 style 写入会喂给监听 class/style 的观察器（标题栏配色那套）⇒ 有回环风险。
        //    被限流时**返回 true**：表示「Vue 路径已经在管」，绝不能让调用方退回 legacy 去盖像素。
        if (!cpBrake(node, "_xh_cp_fill_at", 120, () => applyCpFlexFill(node, pe))) return true;
        const cont = pe && pe.closest ? pe.closest(".lg-node-widgets") : null;
        if (!cont) return false;
        //  只认现代前端（display:contents）。旧画布模式这里会退回 applyCpFillCss 的 grid 老路。
        if (getComputedStyle(cont).display !== "contents") return false;
        //  下限 = textarea 自身地板（74），不是 xhTextareaRowH 的 76：76 再 +2px 会给行留一道缝，
        //  但行高必须 ≥ 内容地板，否则 textarea 顶出行外 ⇒ 框溢出节点（2026-12-12 用户截图）。
        //  ⚠️ 框能压到这条地板就够，**节点**不允许再矮（见 cpContentMinH / installCpResizeFloor）。
        const minH = cpRowMinH();
        //  CSS 兜底规则读这个变量（Vue 重渲染会把行上的内联 min-height 洗掉，见 ensureSlotSkinStyle）
        try {
            const v = minH + "px";
            const de = document.documentElement;
            if (de.style.getPropertyValue("--xh-cp-row-min") !== v) de.style.setProperty("--xh-cp-row-min", v);
        } catch (e) {}
        //  文件夹模式即使预览为空，这一行也必须留着（显示空态提示），否则节点中间一片空白。
        const hasOrder = !!(node._xh_cp_order || []).length || cpIsFolderMode(node);
        //  官方身体容器自带 `padding: 4px 0 12px`：底部 12px 时最后一个框下面能看出明显空白，
        //  但钉成 0px 又**太贴**（2026-12-12 用户：「一点点儿空隙也不给它留吗」）。
        //  ⇒ 取 6px：比官方小一半，视觉上是「收边」而不是「断层」，又不会让人误以为框被切掉。
        const body = cont.parentElement;
        if (body && body.style.paddingBottom !== "6px") body.style.paddingBottom = "6px";
        //  先数一遍**真正可见**的框行：文件夹模式下框全 display:none，不能把它们算进平分池，
        //  否则 1fr 会被一堆不可见的行摊薄（有 display:none 时 flex 无效，但逻辑上容易出错）。
        let boxes = 0;
        for (const row of cont.children) {
            if (!row.getClientRects().length) continue;
            if (row.querySelector(".__xh_cp_skin")) boxes++;
        }
        for (const row of cont.children) {
            const box = row.querySelector(".__xh_cp_skin");
            const visible = row.getClientRects().length > 0;
            if (box && visible) {
                if (row.style.flex !== "1 1 0") row.style.flex = "1 1 0";
                if (row.style.minHeight !== minH + "px") row.style.minHeight = minH + "px";
                const cell = box.parentElement;   //  官方 `grid ... self-center` 那层
                //  ⛔ 只改 alignSelf，**别写 height:100%**：实测（2026-12-12 真机）写了之后
                //    节点缩回原宽度时这一格宽度会塌成内容宽（270 节点 → 框只剩 153px）。
                if (cell && cell.style.alignSelf !== "stretch") cell.style.alignSelf = "stretch";
            } else if (row.contains(pe)) {
                //  预览行：空 ⇒ 整行消失（让最后一个框贴底）；有内容 ⇒ 固定回它自己的高度。
                const want = hasOrder ? "" : "none";
                if (row.style.display !== want) row.style.display = want;
                //  文件夹模式（没有可见框、只有预览）⇒ 预览行自己吃满剩余高度（沿用旧行为）。
                const solo = boxes === 0 && hasOrder;
                const wantFlex = solo ? "1 1 0" : "0 0 auto";
                if (row.style.flex !== wantFlex) row.style.flex = wantFlex;
                const inner = cpOrderCell(pe);   // 官方 self-center 那层（不是拖拽把手！）
                if (solo) {
                    if (inner && inner.style.minHeight !== "0") inner.style.minHeight = "0";
                    /*  🔴 2026-12-12 用户指着两条红箭头问「这两处空白不合理」：
                     *    预览行 flex:1 确实分到了 594px，**但官方 cell 是 `self-center`**
                     *    （垂直居中、永远只有内容那么高）⇒ 91px 的框浮在 594px 行中间，
                     *    上面 250px、下面 250px 全是空 ⇒ 看着像节点漏画了一块。
                     *    参数一折叠，这一行更高 ⇒ 两处空白同时变大（正好是用户第二张图）。
                     *  正解：独占剩余高度时把 cell 掰成 stretch，预览框 height:100% 顶到底——
                     *    上下两处空白一次性消失，变成「一个从参数区直通底部的列表容器」。
                     *  ⚠️ 必须同时解掉 computeSize 里钉的 maxHeight:120px，否则撑到 120 就停。 */
                    if (inner && inner.style.alignSelf !== "stretch") inner.style.alignSelf = "stretch";
                    if (pe.style.height !== "100%") pe.style.height = "100%";
                    if (pe.style.maxHeight !== "none") pe.style.maxHeight = "none";
                } else if (inner && inner.style.alignSelf === "stretch") {
                    //  回到框模式（或预览收起）⇒ 还原官方居中 + 120px 上限，别把 MAX 120 留给长列表
                    inner.style.alignSelf = "";
                    pe.style.height = "";
                    pe.style.maxHeight = "120px";
                }
            }
        }
        //  DOM 就绪 ⇒ 挂「拖不下去」下限（幂等）+ 修正当前装不下的高度（读档存过矮存档）
        try { installCpResizeFloor(node); } catch (e) {}
        try { cpGuardNodeMinH(node); } catch (e) {}
        return boxes > 0 || (boxes === 0 && hasOrder);
    } catch (e) { return false; }
}

function applyCpFillCss(node, pe) {
    //  现代前端（display:contents）走 flex 平分这条；成功就不进下面的 grid 老路。
    if (applyCpFlexFill(node, pe)) {
        node._xh_cp_fill_css = true;
        return true;
    }
    try {
        const wrap = pe.parentElement;
        const row = wrap && wrap.parentElement;
        const grid = row && row.parentElement;
        if (!wrap || !row || !grid || !grid.style) return false;
        // 结构校验：必须是 Vue 的 widget 网格（class 含 lg-node-widgets）且预览行是最后一行
        const rowOk = /lg-node-widget/.test(String(row.className || ""));
        const gridOk = /lg-node-widgets/.test(String(grid.className || ""));
        const lastOk = row === grid.lastElementChild;
        const tracks = String(grid.style.gridTemplateRows || "").split(/\s+/).filter(Boolean);
        if (!rowOk || !gridOk || !lastOk || tracks.length !== grid.children.length) return false;
        // 预览可见（文件夹模式且有段）才吃满；否则恢复 min-content，剩余高度让回上面的 auto 文本行
        const visible = pe.style.display !== "none" && !!(node._xh_cp_order || []).length;
        const want = tracks.slice();
        want[want.length - 1] = visible ? "minmax(0,1fr)" : "min-content";
        //  2026-10-29 修「Nodes 2.0 模式下节点框巨长（实测 400×2018）」：
        //    Vue 网格铁律（前端 settingStore 源码；kit 2026-10-16 注释已实锤）：
        //    **只要 widget 网格里有一行是 `auto`，整个网格 flex:1 撑满节点身体，
        //    多出的高度就全灌进那个多行框**（textarea 在前端的 shouldExpand 名单里）。
        //    提示词表构造期算出的虚高 1880px（32 框 × 58）全进了 prompt_0
        //    ⇒ 节点变成 2018px 的长条（实测 grid 计算行高 = 28px 1880px 0px）。
        //    正解：**掐死 auto 行**（改成 min-content，行高由内容决定）。
        //    无头浏览器真机实测：第2行 auto→min-content 后该行 1880px ⇒ 64px（=一个框 58px）。
        for (let i = 0; i < want.length - 1; i++) {
            if (want[i] === "auto") want[i] = "min-content";
        }
        //  2026-10-29 补：min-content 会把**多个**提示词框压扁（实测 8 框时每框只剩 ~43px，
        //    应为 58px）⇒ 含 textarea 的那一行改成「框数 × 62px」明确高度，
        //    上限 480px（用户把节点拖大时框跟着长，但不会无限长）。
        //  2026-12-10：62 这个数来自「旧前端一框 58px + 4px 间距」，新前端一框地板是
        //    xhTextareaFloorH()（字号 24 时 = 104px），照旧写 62 会压扁。改成按框高算。
        try {
            const rows = [...grid.children];
            const boxH = cpVisibleBoxCount(node) * xhTextareaRowH();
            const capH = Math.max(boxH, 480);
            for (let i = 0; i < rows.length - 1; i++) {
                if (!rows[i].querySelector || !rows[i].querySelector("textarea")) continue;
                want[i] = `minmax(${boxH}px, ${capH}px)`;
            }
        } catch (e2) {}
        const gtr = want.join(" ");
        if (grid.style.gridTemplateRows !== gtr) grid.style.gridTemplateRows = gtr;
        if (!visible) return false;
        if (grid.style.flex !== "1 1 0") { grid.style.flex = "1 1 0"; grid.style.minHeight = "0"; }
        if (wrap.style.flex !== "1 1 0") { wrap.style.flex = "1 1 0"; wrap.style.minHeight = "0"; }
        if (pe.style.height !== "100%") { pe.style.height = "100%"; pe.style.maxHeight = "none"; }
        node._xh_cp_fill_css = true;   //  粘性标记：Vue 路径成功过一次就锁定（见调用处的回退门控）
        return true;
    } catch (e) { return false; }
}

/**
 *  2026-10-29「Nodes 2.0 模式下节点框巨长」的第二个补丁：**掐死 grid 的 auto 行**。
 *
 * 背景（无头浏览器真机实测，不是猜的）：
 *   · Vue 渲染的 widget 网格 inline `gridTemplateRows = "min-content auto min-content"`；
 *   · Vue 网格铁律：只要有一行是 `auto`，整个网格 flex:1 撑满节点身体，
 *     多出的高度全灌进多行框（textarea 在前端 shouldExpand 名单里）
 *     ⇒ 提示词表构造期的虚高 1880px（32 框 × 58）全进 prompt_0
 *     ⇒ 节点变成 400×2018 的长条（实测 grid 计算行高 = 28px 1880px 0px）。
 *   · 把第 2 行 auto 改成 min-content 后，该行 1880px ⇒ 64px（正好一个框 58px）。
 *
 *  网格是 Vue 渲染后才存在的，而 addDomToolbar 跑在 onNodeCreated（DOM 还没建），
 *   所以必须**排延迟重试**（kit 的 forceCompactOnSpawn 同款思路：+120/+350/+700…ms）。
 */
/**
 *  2026-10-29 补上 Vue(Nodes 2.0) 模式缺失的最后一环：**把高度写回 node.size**。
 *
 * 实测（无头浏览器真机）：
 *   · 旧版画布：前端 `_arrangeWidgets` 自己累加 computeSize 并 setSize ⇒ 框数一变高度自动跟上（实测 8 框 → 718px）；
 *   · Vue 模式：**没人写回** —— 框数 1→8 时 computeSize 已正确算出 726px、DOM 实测 637px，
 *     但 node.size 死死停在 292px ⇒ 8 个提示词框溢出成一坨。
 *   ⇒ Vue 模式必须由我们自己把「DOM 实测高度」钉进 size。
 *
 * 护栏（借用 kit 的 spawnSize 思路）：
 *   只有「当前高度还是我们上次钉的那个」才允许再钉 ⇒ 用户手动拖过节点后**绝不抢尺寸**。
 */
function syncCpSizeFromDom(node) {
    try {
        if (!node || !isVueMode()) return false;
        //  🔴 刹车：本函数由 ResizeObserver 驱动，而它自己又改 node.size ⇒ 天然有回环风险
        //    （改 size → 节点 DOM 高变 → RO 再触发 → 再算 computeSize …）。
        //    与 cpGuardNodeMinH 同档间隔，两个目标值互相拉扯时也不会被抽成高频。
        if (!cpBrake(node, "_xh_cp_sync_at", 260, () => syncCpSizeFromDom(node))) return false;

        // ── 目标高度 = computeSize() 的内容高度
        //    实测：w.hidden 改完后 computeSize **立刻**就是对的（8 框 → 726 / 1 框 → 292），
        //    与旧版画布模式的前端算法同源（实测旧版 8 框 = 718，两边基本对齐）。
        //    不用 DOM 实测高度当目标：DOM 在 Vue 重渲染完成前还是旧值，会把节点钉小、框溢出。
        let target = 0;
        try {
            const cs = node.computeSize ? node.computeSize() : null;
            if (cs && isSizeLike(cs) && cs[1] > 40) target = Math.round(cs[1]);
        } catch (e) {}

        if (target > 40) {
            const curH = Math.round(node.size[1]);
            const pinned = node._xh_cp_pinnedH;
            // 护栏：pinned 存在且与当前高度不符 ⇒ 用户手动拖过 ⇒ **绝不抢尺寸**
            const userMoved = (pinned !== undefined) && (curH !== pinned);
            if (!userMoved && curH !== target) {
                node._xh_cp_auto_sizing = true;
                node.size[1] = target;
                node._xh_cp_auto_sizing = false;
                node.setDirtyCanvas?.(true, true);
                node.graph?.setDirtyCanvas?.(true, true);
            }
            node._xh_cp_pinnedH = target;
        }

        // ── 宽度：钉到家族统一的 270（构造期 addMultilineWidget 默认给 400，太宽）
        const curW = Math.round(node.size[0]);
        if (node._xh_cp_pinnedW === undefined) {
            if (curW > 270) {
                node._xh_cp_auto_sizing = true;
                node.size[0] = 270;
                node._xh_cp_auto_sizing = false;
                node.setDirtyCanvas?.(true, true);
            }
            node._xh_cp_pinnedW = 270;
        }
        return true;
    } catch (e) { return false; }
}

/**
 * 用 ResizeObserver 持续盯着节点 DOM 高度 —— Vue 重渲染完成的那一刻自动把新高度钉进 size。
 * 为什么必须用观察器：Vue 改框数后重渲染 DOM 的时机**不可预测**（实测 150ms / 500ms 都可能还没渲染完），
 * 定时重试会漏；而 ResizeObserver 在 DOM 高度真的变了的那一刻才回调，一次不漏。
 *  不会死循环：实测 node.size[1] 与 DOM 根高度**恒差 2px**（292↔290、639↔637），
 *   钉完 size[1]=domH+2 ⇒ DOM 高度不变 ⇒ RO 不再触发 ⇒ 收敛。
 */
function watchCpDomSize(node) {
    try {
        if (!node || node._xh_cp_ro) return;
        const el = document.querySelector(`[data-node-id="${node.id}"]`);
        if (!el || typeof ResizeObserver === 'undefined') return;
        const ro = new ResizeObserver(() => { try { syncCpSizeFromDom(node); } catch (e) {} });
        ro.observe(el);
        node._xh_cp_ro = ro;
    } catch (e) {}
}

function scheduleCpGridFix(node, pe) {
    if (!node || !pe) return;
    for (const d of [80, 200, 420, 800, 1400, 2200]) {
        setTimeout(() => {
            try { applyCpFillCss(node, pe); } catch (e) {}
            try { syncCpSizeFromDom(node); } catch (e2) {}
            try { watchCpDomSize(node); } catch (e3) {}
        }, d);
    }
}

/** 预览行（包着预览 div 的那一行）自己显不显示 —— 直接写行内 style，**不依赖 applyCpFlexFill**。
 *  🔴 为什么必须单独干这件事（2026-12-12 真机排查）：`applyCpFlexFill` 带了 120ms 刹车，
 *    切模式那一瞬间它正被上游反复调用，我们这次请求被挡下 ⇒ 行上的 `display:none`
 *    （文本框模式、预览为空时写的）就再没人改回来。实测：手动设回 `""` 后行立刻 277×502、
 *    内容正常；光调 applyCpFlexFill 则一直 0×0、节点中间一片空白。
 */
/** 找预览 widget 外面那层**官方 cell**（class 含 `self-center`）。
 *  🔴 不能写 `row.firstElementChild` —— 行里第一个孩子是左边那条 12px 拖拽把手
 *    （`z-10 flex items-stretch w-3`），真机实测：把 alignSelf 写到把手上，框还是居中浮着。 */
function cpOrderCell(el) {
    try {
        let p = el && el.parentElement;
        for (let i = 0; i < 4 && p; i++) {
            if (/self-center/.test(String(p.className || ""))) return p;
            if (p.classList && p.classList.contains("lg-node-widget")) break;
            p = p.parentElement;
        }
    } catch (e) {}
    return null;
}

function showCpOrderRow(el, show) {
    try {
        const row = el && el.closest ? el.closest(".lg-node-widget") : null;
        if (!row) return;
        const want = show ? "" : "none";
        if (row.style.display !== want) row.style.display = want;
        /*  🔴 2026-12-12 用户：「文件夹模式这两处空白不合理」。
         *  真相（真机实测，不是观感问题）：预览行 flex:1 确实分到 594px，但官方那层
         *  `grid ... self-center` 是**垂直居中**、永远只有内容高 ⇒ 91px 的框浮在 594 里，
         *  上下各 ~250px 空白；参数一折叠这行更高，两块空白同时变大。
         *  ⇒ 只有当「一个可见的提示词框都没有」（纯文件夹模式）时才 stretch 顶到底：
         *     有框的时候预览只是底部一条小尾巴，绝不能让它吃高度。
         *  ⚠️ 这里的内联样式会被 Vue 重渲染洗掉 ⇒ 1s 轮询里再补一次（cpOrderRowSelfHeal）。 */
        const solo = show && cpOrderSoloBoxes(row) === 0;
        if (show && row.style.flex !== "1 1 0") row.style.flex = "1 1 0";
        if (!show && row.style.flex !== "0 0 auto") row.style.flex = "0 0 auto";
        const cell = cpOrderCell(el);
        if (cell) {
            const aWant = solo ? "stretch" : "";
            if (cell.style.alignSelf !== aWant) cell.style.alignSelf = aWant;
        }
    } catch (e) {}
}

/** 数这一行所在网格里**可见**的提示词框行（没 skin 的行 = 工具条/开关/参数，不算）。 */
function cpOrderSoloBoxes(row) {
    try {
        const cont = row && row.closest ? row.closest(".lg-node-widgets") : null;
        if (!cont) return 0;
        let n = 0;
        for (const r of cont.children) {
            if (r === row) continue;
            if (!r.getClientRects().length) continue;
            if (r.querySelector && r.querySelector(".__xh_cp_skin")) n++;
        }
        return n;
    } catch (e) { return 0; }
}

/** 1s 轮询自愈：Vue 重渲染会把「行 flex / cell alignSelf / 预览 height」全部洗回默认，
 *  洗完就没人再拉 ⇒ 又变成「小框浮在中间」或「框缩回 120px、底下留一大片」。
 *  这里只做几次比较 + 最多 3 次写入，稳态零开销。 */
function cpOrderRowSelfHeal(node) {
    try {
        const el = node && node._xh_cp_order_el;
        if (!el || el.style.display === "none") return;
        const row = el.closest ? el.closest(".lg-node-widget") : null;
        if (!row) return;
        if (cpOrderSoloBoxes(row) > 0) return;      // 有框 ⇒ 预览是底部小条，不参与拉伸
        showCpOrderRow(el, true);
        if (el.style.height !== "100%") el.style.height = "100%";
        if (el.style.maxHeight !== "none") el.style.maxHeight = "none";
    } catch (e) {}
}

function renderCpOrderPreview(node) {
    const el = node && node._xh_cp_order_el;
    if (!el) return;
    const order = (node._xh_cp_order || []);
    //  🔴 文件夹模式 + 还没关联目录：**不能**把整块 display:none。
    //    2026-12-12 真机实测（用户报「文件夹模式下记得某些功能消失了」）：那样节点中间会剩
    //    一大片纯黑空白（711px 高只剩一条工具条），看起来就像功能被拿掉了。
    //    改成一行空态提示，并让这一行吃满剩余高度（见 applyCpFlexFill 的 hasOrder 判据）。
    const folderMode = cpIsFolderMode(node);
    if (!order.length) {
        if (folderMode) {
            const wantHint = pack().orderEmpty || "";
            if (el.dataset.xhOrderEmpty !== wantHint || !el.firstElementChild) {
                el.dataset.xhOrderEmpty = wantHint;
                el.textContent = "";            // 值变了才重建（稳态零写入，别每帧刷）
                const hint = document.createElement("div");
                hint.style.cssText = "font-size:11px;line-height:1.6;text-align:center;" +
                    "color:var(--muted-foreground,#8a8a8a);opacity:.85;max-width:270px";
                hint.textContent = wantHint;
                el.appendChild(hint);
            }
            el.style.display = "flex";
            el.style.alignItems = "center";
            el.style.justifyContent = "center";
            //  空态时把这一块**撑满**：否则只剩下行中间一枚小胶囊，下面还是几百像素纯黑空白，
            //    节点看起来仍然像"什么都没了"（这就是用户最初反馈的观感）。
            //    有列表时再还原成 120px 上限（见下面分支），保证长列表能滚。
            if (el.style.height !== "100%") el.style.height = "100%";
            if (el.style.maxHeight !== "none") el.style.maxHeight = "none";
            showCpOrderRow(el, true);
            try { applyCpFlexFill(node, el); } catch (e) {}
            //  摘要跟模式走：「文件夹 · 未关联」—— 走无刹车版本（状态切换必须立刻反映）
            try { renderToolbarSummary(node); } catch (e) {}
            return;
        }
        el.textContent = "";
        el.style.display = "none";
        showCpOrderRow(el, false);
        //  摘要切回文本框口径（「共 N 段 · M 字」），否则会一直挂着「文件夹 · 已关联 N 段」
        try { renderToolbarSummary(node); } catch (e) {}
        //  预览空了要把**整行**收掉（否则最后一个提示词框下面压着 120px 空行，贴不到底）——
        //    applyCpFlexFill 里按 hasOrder 决定该行 display。
        try { applyCpFlexFill(node, el); } catch (e) {}
        return;
    }
    //  有内容：撤掉空态的居中（否则整张清单会被垂直居中，长列表顶部被裁）
    try { delete el.dataset.xhOrderEmpty; } catch (e) {}
    el.style.display = "block";
    el.style.alignItems = "";
    el.style.justifyContent = "";
    //  还原 120px 上限（空态时为了撑满设成了 none）—— 列表超出就在框内滚动
    //  🔴 2026-12-12：**文件夹模式例外**。原来这里无条件写回 120px，等于把
    //    showCpOrderRow / applyCpFlexFill 刚做的「顶到底」当场抹掉 ⇒ 用户看到的小框浮在中间、
    //    上下两处空白（两处都量到 ~250px）。纯文件夹模式（一个框都没有）必须保留 100% 撑满。
    const soloNow = (() => { try { const r = el.closest(".lg-node-widget"); return !!r && cpOrderSoloBoxes(r) === 0; } catch (e) { return false; } })();
    if (soloNow) {
        if (el.style.height !== "100%") el.style.height = "100%";
        if (el.style.maxHeight !== "none") el.style.maxHeight = "none";
    } else {
        if (el.style.height !== "") el.style.height = "";
        if (el.style.maxHeight !== "120px") el.style.maxHeight = "120px";
    }
    showCpOrderRow(el, true);
    el.innerHTML = "";
    const head = document.createElement("div");
    head.style.cssText = "color:#a6a2a1;margin-bottom:2px;";
    head.textContent = (pack().orderHead || ((n) => `调用顺序（第1段起）：${n} 段`))(order.length);
    el.appendChild(head);
    order.forEach((nm, k) => {
        const s = document.createElement("div");
        s.style.cssText = "white-space:nowrap;overflow:hidden;text-overflow:ellipsis;";
        s.textContent = (pack().orderItem || ((k2, nm2) => `第${k2}段  ${nm2}`))(k + 1, nm);
        el.appendChild(s);
    });
    // 渲染完立刻应用 CSS 填充（gridTemplateRows 是活样式，改完即生效，无需等下一次拖拽）
    applyCpFillCss(node, el);
    //  清单整个重建过了 ⇒ 把「正在跑那行」的高亮补回去（否则换段/自愈一次就丢）
    try { paintRunningLine(node); } catch (e) {}
    //  摘要跟模式走：「文件夹 · 已关联 N 段」
    try { renderToolbarSummary(node); } catch (e) {}
}

/** 扫描结果反馈：路径行右侧那颗小图标闪一下（绿=成功 / 红=失败）+ 用 title 说清结果。
 *  2026-12-12 改：工具条上的「 文件夹」大按钮删了（切模式由「数据来源」下拉负责，功能重叠），
 *    现在路径行右侧一颗 20px 图标 = 选目录，回车/失焦 = 自动扫描 ⇒ 反馈就落在这颗图标上。 */
function flashPickIcon(node, text, ok) {
    if (!node) return;
    const btn = node._xh_cp_pick_icon;
    const msg = String(text || "").trim();
    if (!btn) {
        //  图标还没挂上（参数区收起时路径行根本不渲染）⇒ 至少把结果说给控制台 + 存起来，
        //    等图标挂上时用 title 显示，别让用户以为什么都没发生。
        try { node._xh_cp_lastScanMsg = msg; } catch (e) {}
        return;
    }
    try {
        node._xh_cp_lastScanMsg = msg;
        btn.title = msg || pack().pickFolder;
        btn.style.color = ok ? "#7ee787" : "#ff8a80";
        btn.style.borderColor = ok ? "rgba(126,231,135,.55)" : "rgba(255,138,128,.55)";
    } catch (e) {}
    setTimeout(() => {
        try {
            btn.style.color = "";
            btn.style.borderColor = "";
            btn.title = pack().pickFolder;
        } catch (e2) {}
    }, 2500);
}

// 关联文件夹：写路径 + 切 source=文件夹 + 折叠提示词框；优先用后端路由拿段数预览，失败也能用
async function scanFolder(node, dir) {
    const pWidget = (node.widgets || []).find((w) => w && w.name === "prompt_folder");
    const sWidget = (node.widgets || []).find((w) => w && w.name === "source");
    dir = cleanPath(dir);
    if (!dir || !pWidget) return;
    try {
        const resp = await api.fetchApi(`/xh/promptlist/list?dir=${encodeURIComponent(dir)}`);
        const j = await resp.json().catch(() => ({}));
        if (j.ok) {
            pWidget.value = dir;
            if (sWidget) sWidget.value = "文件夹";
            applyFolderVisibility(node);
            node._xh_cp_order = j.order || [];   //  存调用顺序供预览
            renderCpOrderPreview(node);
            flashPickIcon(node, (pack().folderOk || " 已关联：%d 段").replace("%d", String(j.nonempty)), true);
            return;
        }
        // 路由通但文件夹无效：仍写入 + 切模式（出图时后端再明确报错）
        //  2026-10-20：关联失败也要清掉旧调用顺序，别让上一个文件夹的段列表继续挂着
        pWidget.value = dir;
        if (sWidget) sWidget.value = "文件夹";
        node._xh_cp_order = [];
        applyFolderVisibility(node);
        flashPickIcon(node, (pack().folderFail || " 关联失败：%s").replace("%s", j.error || ("HTTP " + resp.status)), false);
    } catch (e) {
        // 路由不可用（未重启/老服务端）⇒ 仍写路径 + 切模式，出图时后端读
        //  2026-10-20：拿不到段数 ⇒ 调用顺序预览置空（不显示上一个文件夹的顺序）
        pWidget.value = dir;
        if (sWidget) sWidget.value = "文件夹";
        node._xh_cp_order = [];
        applyFolderVisibility(node);
        flashPickIcon(node, " " + (pack().folderOkAny || "已关联（出图时读取）"), true);
    }
}

// ---------------------------------------------------------------- 数据来源分段开关（2026-12-12 用户拍板）
//
// 用户原话：「单独在这个节点上设置一个他俩选择的选项，有一个可按的按钮 —— 选文件夹模式，
//   下面就弹出填文件夹路径的；选文本框模式，就弹出填文本框需要的设置；不是对应模式就隐藏」。
//
// 实现三条铁律：
//   ① `source` 下拉**永久隐藏**，但 widget 本体留着、值照存 ⇒ 老工作流的 widgets_values
//      位序一格不动（删控件 = 后面全体前移 = 用户所有存档错位，这个坑家族踩过）。
//   ② 开关是独立的 DOM widget，排在**工具条下一行**。DOM widget 的顺序 = widgets 数组顺序，
//      所以先 unshift 开关再 unshift 工具条 ⇒ 钉成 [工具条, 开关, …参数…]。
//   ③ 三种控件的显隐**只在 applyParamModeVisibility 一处收口**（source 永久藏 /
//      num_slots 只在文本框模式 / prompt_folder 只在文件夹模式），⛔ 别在别处再写一份并行逻辑 ——
//      2026-12-12 已经因为「两份显隐逻辑打架」出过「预览说文件夹、摘要说共 12 段」的自相矛盾。

/** 按当前模式 + 参数区展开状态，重排 source / num_slots / prompt_folder 的显隐（纯视觉，值不动）。
 *  ⚠️ 必须在 setParamsCollapsed 的 PARAM_KEYS 循环**之后**再调一次：那圈循环会把
 *     PARAM_KEYS 里所有控件一律设成 visible，而 source 这三种的规则比它更细。 */
function applyParamModeVisibility(node) {
    if (!node) return;
    const folder = cpIsFolderMode(node);
    const collapsed = paramsCollapsed(node);
    const put = (name, hide) => {
        const w = (node.widgets || []).find((x) => x && x.name === name);
        if (!w) return;
        try {
            w.hidden = !!hide;
            // DOM 兜底（Vue Nodes 下已挂载的元素不会自己跟着 w.hidden 走）
            if (w.element) w.element.style.display = hide ? "none" : "";
        } catch (e) {}
    };
    put("source", true);                          // 已被分段开关取代，永久隐藏
    put("num_slots", folder || collapsed);        // 框数只对文本框有意义
    put("prompt_folder", !folder || collapsed);   // 路径只在文件夹模式且参数展开时出现
}

/** 分段开关本体：两格等宽按钮（图标 + 中文），选中格 = 主色淡底 + 主色字（与工具条模式 pill 同源）。 */
function makeModeSwitch(node) {
    const wrap = document.createElement("div");
    wrap.className = "__xh_cp_modeswitch";
    wrap.__xhSlotOwn = true;
    wrap.style.cssText =
        "display:flex;align-items:center;gap:6px;width:100%;height:26px;box-sizing:border-box;" +
        "padding:0 4px;background:transparent;";
    const mk = (icon) => {
        const b = document.createElement("button");
        b.type = "button";
        b.style.cssText =
            "flex:1 1 0;min-width:0;height:22px;box-sizing:border-box;padding:0 8px;" +
            "display:inline-flex;align-items:center;justify-content:center;gap:5px;overflow:hidden;" +
            "font-family:var(--font-sans,ui-sans-serif,system-ui,sans-serif);" +
            "font-size:11px;line-height:1;";
        //  🔴 文字 span 必须带自己的 class 再取：xhIconHTML 返回的<b>图标本身就是
        //    `<span class="xh-icon-mask">`</b>，`querySelector("span")` 会抓到图标、
        //    把 mask 的清空掉，然后字写进图标 span 里 ⇒ 两格只剩色块没有文字（真机踩过）。
        b.innerHTML = xhIconHTML(icon, { size: 12, color: "current" }) +
            '<span class="__xh_cp_modetx" style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"></span>';
        b.__xhTx = b.querySelector(".__xh_cp_modetx");
        // 画布里全是拖拽手势：按钮不吃事件就会带着节点跑
        ["pointerdown", "mousedown", "dblclick", "keydown", "click"].forEach((ev) =>
            b.addEventListener(ev, (e) => e.stopPropagation())
        );
        return b;
    };
    const textBtn = mk("文字光标");
    const folderBtn = mk("文件夹");
    textBtn.onclick = (e) => { e.stopPropagation(); setSourceMode(node, false); };
    folderBtn.onclick = (e) => { e.stopPropagation(); setSourceMode(node, true); };
    wrap.append(textBtn, folderBtn);
    wrap.__xhBtns = [textBtn, folderBtn];
    return wrap;
}

/** 上色 + 换字（语言切换、模式切换、载入工作流都要跑；幂等）。
 *  🔴 必须先 paintBarBtn 再覆写 flex/font-size —— 它用 cssText 整体重写，写在前面的会被冲掉。 */
function paintModeSwitch(node) {
    const el = node && node._xh_cp_mode_el;
    if (!el || !el.__xhBtns) return;
    const p = pack();
    const folder = cpIsFolderMode(node);
    const labels = [p.srcTabText || "文本框", p.srcTabFolder || "文件夹"];
    const tips = [p.srcTabTextTip || "", p.srcTabFolderTip || ""];
    el.title = p.srcSwitchTip || "";
    el.__xhBtns.forEach((b, i) => {
        const on = (i === 1) === folder;
        try { paintBarBtn(b, "neutral"); } catch (e) {}
        b.style.flex = "1 1 0";
        b.style.minWidth = "0";
        b.style.height = "22px";
        b.style.fontSize = "11px";
        //  选中 = 主色 16% 底 + 46% 描边 + **前景字**（工具条格同款，跟随主题预设）
        //  🔴 2026-12-12 用户拍板改「前景字」：原来字色写 var(--xh-primary)，
        //    深色预设（勃艮第 1.72:1 / 石墨 1.80:1）在淡底上根本读不出来，
        //    用户原话「不敢给节点换颜色，换了这字更看不清」。颜色只留在底和描边。
        b.style.background = on
            ? "color-mix(in srgb, var(--xh-primary,#E8A33C) 16%, transparent)"
            : "transparent";
        b.style.borderColor = on
            ? "color-mix(in srgb, var(--xh-primary,#E8A33C) 46%, transparent)"
            : "color-mix(in srgb, var(--border,#494a50) 80%, transparent)";
        b.style.color = on
            ? "var(--foreground,#fff)"
            : "color-mix(in srgb, var(--muted-foreground,#8a8a8a) 42%, var(--foreground,#fff))";
        b.style.fontWeight = on ? "700" : "600";
        if (b.__xhTx) b.__xhTx.textContent = labels[i];
        b.title = tips[i];
        b.setAttribute("aria-pressed", on ? "true" : "false");
    });
}

/** 点开关 → 写 source 值 → 走既有的显隐链路（后端一行不动）。 */
function setSourceMode(node, folder) {
    if (!node) return;
    const val = folder ? "文件夹" : "文本框";
    const sw = (node.widgets || []).find((w) => w && w.name === "source");
    const cur = sw ? String(sw.value) : (cpIsFolderMode(node) ? "文件夹" : "文本框");
    if (cur === val) {
        // 已经是这个模式：只补一次显隐（用户可能点的是「确认」），不重复走回调
        try { node._xh_cp_folder_mode = !!folder; } catch (e) {}
        applyFolderVisibility(node);
        paintModeSwitch(node);
        return;
    }
    //  🔴 强制值 + 缓存标记一起写：Vue 的受控值可能在下一个 tick 把 widget.value 回写成旧值，
    //    而 DOM 已经按新值画完了 ⇒ 只读 value 会被「按旧值收回去」，表现就是「点了没反应」。
    //    （同一个坑 2026-12-12 在摘要/预览上出现过，见 cpIsFolderMode 注释。）
    node._xh_cp_force_source = val;
    try { node._xh_cp_folder_mode = !!folder; } catch (e) {}
    if (sw) {
        const old = sw.value;
        try { sw.value = val; } catch (e) {}
        // 走官方通道告诉前端「值变了」（core 用它清 Missing Inputs 标记，Vue 用它同步受控值）
        try { node.onWidgetChanged?.(sw.name, val, old, sw); } catch (e) {}
        try { if (typeof sw.callback === "function") sw.callback(val, node); } catch (e) {}
    }
    // 切到文件夹却没展开参数 ⇒ 路径行根本不在 DOM 里，用户看不到输入框
    if (folder && paramsCollapsed(node)) {
        try { setParamsCollapsed(node, false); } catch (e) {}
    }
    try { applyFolderVisibility(node); } catch (e) {}
    // 60ms：Vue 稳定后清掉强制值；**只有在真值仍不一致时**才补写一次并重走显隐 ——
    //   无条件再调一次 applyFolderVisibility 会再改一遍 hidden，Vue 每改一次就重建参数行，
    //   连着两次重建正是「参数行忽然空掉一瞬」的来源（实测）。
    setTimeout(() => {
        try {
            node._xh_cp_force_source = null;
            if (sw && String(sw.value) !== val) {
                const old = sw.value;
                sw.value = val;
                try { node.onWidgetChanged?.(sw.name, val, old, sw); } catch (e) {}
                applyFolderVisibility(node);
            }
        } catch (e) {}
    }, 60);
    try { paintModeSwitch(node); } catch (e) {}
    //  切模式 = **结构**变了（32 个提示词框 ↔ 一块调用顺序面板），内容高度差几百像素。
    //    不跟着收一次，用户拖高过的节点就会「5 行内容 + 上下两处大空白」（2026-12-12 截图）。
    //    只压高度、只在这一刻强制；打字改框数等日常操作仍遵守「用户拖过就不动」。
    try { compactNodeSize(node, true); } catch (e) {}
}

/** 当前是不是「文件夹」数据源模式。
 *  判据优先级：① applyFolderVisibility 记下的缓存标记（同一渲染周期内权威，预览与摘要必须一致）
 *              ② source widget 的当前值（首次/未渲染时兜底）
 *  🔴 为什么要有 ①（2026-12-12 实测）：直接写 `w.value` 再调 callback 时，Vue 的受控值可能
 *    把 widget.value 回写成旧值，而 DOM 已经按新值渲染完了 —— 于是「预览显示空态提示
 *    （说明它认文件夹）、摘要却显示共 N 段（说明它认文本框）」这种自相矛盾。同一周期内
 *    两者都读这个标记就不会打架。用户真正点下拉时 value 会正常更新，两条判据一致。
 */
function cpIsFolderMode(node) {
    if (node && typeof node._xh_cp_folder_mode === "boolean") return node._xh_cp_folder_mode;
    const w = ((node && node.widgets) || []).find((x) => x && x.name === "source");
    return !!w && String(w.value) === "文件夹";
}

// 文件夹模式 → 隐藏全部 32 个提示词框；文本框模式 → 按本节点框数还原（applySlotVisibility）
function applyFolderVisibility(node) {
    //  ⛔ 这里**必须**直接从 widget 值算，不能调 cpIsFolderMode：那个函数会先读缓存标记，
    //    那样一旦进了文件夹模式就再也翻不回文本框（缓存自我确认死锁）。
    const sw = ((node && node.widgets) || []).find((x) => x && x.name === "source");
    //  2026-12-12：分段开关点下去的那 60ms 内，`_xh_cp_force_source` 比 widget.value 权威
    //    （Vue 受控值会晚一拍回写，见 setSourceMode 注释）。平时它恒为 null，走原路径。
    const forced = node && node._xh_cp_force_source;
    const folderMode = forced ? (String(forced) === "文件夹")
                             : (!!sw && String(sw.value) === "文件夹");
    //  把结论钉下来：后面 renderCpOrderPreview / updateToolbarSummary 都读这个标记，
    //    保证「预览说文件夹、摘要说共 N 段」这种自相矛盾不会出现（见 cpIsFolderMode 注释）。
    try { node._xh_cp_folder_mode = folderMode; } catch (e) {}
    let anyPrompt = false;
    for (const w of node.widgets || []) {
        if (!w || !isPromptName(w.name)) continue;
        anyPrompt = true;
        if (folderMode) {
            w.hidden = true;
            if (w.element) { try { w.element.style.display = "none"; } catch (e) {} }
        } else {
            //  🔴 切回文本框必须把这层内联 display 一起还原。只把 w.hidden 置回 false 不够：
            //    Vue 有时不替我们清内联样式，结果框一直不出现（2026-12-12 真实测到：切回后
            //    `.__xh_cp_ta` 数量为 0、节点只剩工具条）。
            if (w.element) { try { w.element.style.display = ""; } catch (e) {} }
        }
    }
    if (!folderMode && anyPrompt) {
        applySlotVisibility(node);
        //  🔴 从文件夹切回来时，Vue 会**重新挂载**这些行 —— 旧 DOM 连同我们 append 的 textarea、
        //    徽章、按钮一起消失。所以必须重挂皮肤 + 重画段号；而它的挂载时机不确定，
        //    单次调用追不上 ⇒ 多档延时兜底（幂等，重复跑无副作用）。
        for (const d of [80, 320, 900]) {
            setTimeout(() => { try { skinPromptSlots(node); paintSlotBadges(node); } catch (e) {} }, d);
        }
    }
    //  2026-10-20 修用户报的 bug：切回文本框模式，「调用顺序」预览要跟着一起消失
    //   （旧代码只管 32 个提示词框的显隐，_xh_cp_order 旧值原样挂着，预览一直显示旧段列表）
    if (!folderMode) node._xh_cp_order = [];
    try { renderCpOrderPreview(node); } catch (e) {}
    //  2026-12-12：三种参数控件（source / num_slots / prompt_folder）的显隐统一在这里收口；
    //    开关的选中格也要同步（scanFolder 走的是同一条路，所以它也自动跟着变）。
    try { applyParamModeVisibility(node); } catch (e) {}
    try { paintModeSwitch(node); } catch (e) {}
    try { node.setDirtyCanvas?.(true, true); node.graph?.setDirtyCanvas?.(true, true); } catch (e) {}
    //  模式切换后内容整块换掉（32 个框 ↔ 路径行 + 调用顺序预览）⇒ 高度重算一次就够。
    //    ⛔ 别在这里排多档 syncCpSizeFromDom：它每次都改 node.size ⇒ Vue 重建整套参数行，
    //    连着排三次就是「连拆三次」，实测会让参数行短暂变空壳（组件重建被下一次重建打断）。
    //    真正的收敛靠 watchCpDomSize 的 ResizeObserver（DOM 高度真变了才回调一次）。
    setTimeout(() => { try { syncCpSizeFromDom(node); watchCpDomSize(node); } catch (e) {} }, 360);
    //  切到文件夹模式 ⇒ 路径行刚被挂回来，📁 / 📋 要**立刻**补挂（别等 1s 轮询，用户第一眼就找不到图标）。
    //    Vue 重挂参数行的时机不确定 ⇒ 多档延时兜底，幂等。
    if (folderMode) {
        for (const d of [120, 400, 900]) {
            setTimeout(() => { try { bindFolderAutoScan(node); ensurePathPickIcon(node); } catch (e) {} }, d);
        }
    }
}

function bindSourceAutoApply(node) {
    if (node._xh_cp_source_bound) return;
    const w = (node.widgets || []).find((x) => x && x.name === "source");
    if (!w) return;
    const orig = w.callback;
    w.callback = function (...args) {
        const r = typeof orig === "function" ? orig.apply(this, args) : undefined;
        try { applyFolderVisibility(node); } catch (e) {}
        return r;
    };
    node._xh_cp_source_bound = true;
}

/** 路径行右侧的 20px「选文件夹」小图标（2026-12-12 用户拍板 B 方案：工具条不再留大按钮）。
 *
 *  为什么以前是工具条上的大按钮：「选目录」被当成主操作；其实切模式由「数据来源」下拉负责，
 *  工具条上那颗纯属重复入口（用户原话：「数据来源选了文件夹、路径填了，不就自动成文件夹了吗」）。
 *
 *  现在：图标挂在「文件夹路径」这一行的右端 —— 点它弹系统目录选择器；路径框本身
 *  **回车 / 失焦自动扫描**（见 bindFolderAutoScan），所以「手打/粘贴路径」也能带出段数与调用顺序。
 *
 *  ⚠️ 为什么这里要「找 DOM」而不是直接 `w.element`：Nodes 2.0 里普通文字 widget 不暴露 element，
 *     而且参数区默认收起（该行根本不存在）⇒ 必须延迟/轮询挂载，拿不到就下次再试（软失败，不炸）。 */
function createPathPickIcon(node) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.style.cssText =
        "width:20px;height:20px;padding:0;display:inline-flex;align-items:center;justify-content:center;" +
        "border:1px solid var(--border,#494a50);border-radius:4px;background:var(--secondary,#262729);" +
        "color:var(--foreground,#fff);cursor:pointer;flex:0 0 auto;box-sizing:border-box;" +
        "transition:filter .12s,border-color .12s,color .12s;";
    btn.title = pack().pickFolder;
    try {
        btn.innerHTML = xhIconHTML("folder-open", { size: 13, color: "current" });
    } catch (e) { btn.textContent = "📁"; }
    btn.addEventListener("pointerdown", (e) => e.stopPropagation(), true);
    btn.addEventListener("mousedown", (e) => e.stopPropagation(), true);
    btn.addEventListener("click", (e) => {
        e.stopPropagation();
        _xh_cp_last_node = node;
        node._xh_cp_pick_icon = btn;
        //  2026-12-12：改走自建目录浏览器。系统 <input type=file webkitdirectory> 在
        //  Electron 32+ 拿不到 File.path（绝对路径），选完等于没选 —— 见 openFolderPicker 注释。
        try { openFolderPicker(node, btn); } catch (err) {
            console.warn("[XiaoHei-ChainPrompt] 目录浏览器打不开，请改用粘贴路径", err);
        }
    });
    return btn;
}

// ---------------------------------------------------------------- 目录浏览器（2026-12-12）
//
// 用户实测：「点文件夹小图标 → 弹出上传 → 点上传之后，文件夹路径框没有任何反应」。
// 根因：系统目录选择用的是 <input type=file webkitdirectory>（见下方 ensureDirInput），
//   而 Electron 32+ 移除了 `File.path` ⇒ 选完只剩文件名、拿不到绝对路径 ⇒ 只能退回
//   「请自己粘贴」那条分支。这不是偶发 bug，是平台限制，永远修不好，所以换实现。
// 解法：路径不由浏览器给 —— 走后端 /xh/promptlist/browse 只读列目录，自己画面板。
//   · 只读、只列目录、txt 计数与 /list 同一套白名单；
//   · 从当前路径框的值起步（无效则退回 ComfyUI/input）；
//   · 选定后走 scanFolder() **同一条通道** ⇒ 填路径 + 切文件夹模式 + 扫段数 + 弹徽章，零分叉。

const CP_BROWSER_ID = "__xh_cp_browser";
let _xh_cp_browse_seq = 0;

function closeFolderPicker() {
    _xh_cp_browse_seq++;                       //  作废在飞的请求
    const el = document.getElementById(CP_BROWSER_ID);
    if (!el) return;
    try { el.__xh_cleanup && el.__xh_cleanup(); } catch (e) {}
    try { el.remove(); } catch (e) {}
}

/** 请求一层目录。路径无效时后端会附上默认目录 ⇒ 自动降级重试一次，别把手填一半的路径卡死。 */
async function cpBrowseDir(dir) {
    const url = "/xh/promptlist/browse" + (dir ? `?dir=${encodeURIComponent(dir)}` : "");
    const a = cpLiveApi() || (typeof api !== "undefined" ? api : null);
    if (!a || typeof a.fetchApi !== "function") throw new Error("API 未就绪，请稍后重试");
    const resp = await a.fetchApi(url);
    const j = await resp.json().catch(() => ({}));
    if (!j.ok) {
        //  路径无效时后端会附上默认目录 ⇒ 自动降级重试一次
        if (j.dir && cleanPath(j.dir) !== cleanPath(dir || "")) return cpBrowseDir(j.dir);
        //  404 = 老服务端（没这个路由）⇒ 说人话，别丢一个 "HTTP 404" 让人去猜
        if (resp.status === 404) throw new Error(pack().pickerNeedRestart || "目录接口未就绪，请完全重启 ComfyUI");
        throw new Error(j.error || ("HTTP " + resp.status));
    }
    return j;
}

function cpBrowserCss() {
    if (document.getElementById("__xh_cp_browser_css")) return;
    const st = document.createElement("style");
    st.id = "__xh_cp_browser_css";
    st.textContent = `
/*  🔴 行必须 flex:none —— 列表是 overflow-y:auto 的 column flex 容器，
      子项默认 flex-shrink:1，目录一多（C:\\ 有 27 项）就被压扁成十几像素、
      文字互相叠在一起（2026-12-12 用户截图报障）。撑不下要的是滚动，不是压扁。 */
#${CP_BROWSER_ID} .xhb-list>*{flex:0 0 auto;}
#${CP_BROWSER_ID} .xhb-row{display:flex;align-items:center;gap:6px;height:24px;min-height:24px;flex:0 0 24px;box-sizing:border-box;padding:0 6px;border-radius:6px;cursor:pointer;white-space:nowrap;overflow:hidden;}
#${CP_BROWSER_ID} .xhb-row:hover{background:color-mix(in srgb,var(--foreground,#fff) 8%,transparent);}
#${CP_BROWSER_ID} .xhb-row:active{background:color-mix(in srgb,var(--foreground,#fff) 14%,transparent);}
#${CP_BROWSER_ID} .xhb-name{overflow:hidden;text-overflow:ellipsis;flex:1 1 auto;min-width:0;}
/*  「这层有几个提示词」徽章：装的段数才是用户真正要认的东西，目录名认不认识无所谓 */
#${CP_BROWSER_ID} .xhb-cnt{flex:none;font-size:9.5px;font-weight:700;line-height:1;padding:3px 5px;border-radius:5px;
  font-variant-numeric:tabular-nums;color:var(--foreground,#fff);
  background:color-mix(in srgb,var(--xh-primary,#2E7D5D) 18%,transparent);
  box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--xh-primary,#2E7D5D) 45%,transparent);}
#${CP_BROWSER_ID} .xhb-filter{height:24px;flex:none;width:100%;box-sizing:border-box;padding:0 7px;border-radius:6px;
  border:1px solid var(--border,#494a50);background:var(--background,#171718);color:var(--foreground,#fff);
  font:11.5px var(--font-sans,ui-sans-serif,system-ui,sans-serif);outline:none;}
#${CP_BROWSER_ID} .xhb-filter:focus{border-color:color-mix(in srgb,var(--xh-primary,#2E7D5D) 70%,var(--border,#494a50));}
#${CP_BROWSER_ID} .xhb-filter::placeholder{color:var(--muted-foreground,#8a8a8a);}
#${CP_BROWSER_ID} .xhb-list{flex:1 1 auto;min-height:58px;max-height:min(46vh,260px);overflow-y:auto;overflow-x:hidden;display:flex;flex-direction:column;gap:1px;padding-right:2px;align-content:flex-start;}
#${CP_BROWSER_ID} .xhb-btn{height:22px;padding:0 8px;border-radius:6px;border:1px solid transparent;background:transparent;color:var(--foreground,#fff);font:600 11.5px var(--font-sans,ui-sans-serif,system-ui,sans-serif);cursor:pointer;display:inline-flex;align-items:center;gap:4px;flex:none;font-family:inherit;}
#${CP_BROWSER_ID} .xhb-btn:hover{background:color-mix(in srgb,var(--foreground,#fff) 8%,transparent);}
#${CP_BROWSER_ID} .xhb-use{background:color-mix(in srgb,var(--xh-primary,#2E7D5D) 24%,transparent)!important;border-color:color-mix(in srgb,var(--xh-primary,#2E7D5D) 72%,transparent)!important;color:var(--foreground,#fff)!important;padding:0 10px!important;}
#${CP_BROWSER_ID} .xhb-use:hover{background:color-mix(in srgb,var(--xh-primary,#2E7D5D) 34%,transparent)!important;}
@media (prefers-reduced-motion:reduce){#${CP_BROWSER_ID} *{transition:none!important;animation:none!important;}}
`;
    document.head.appendChild(st);
}

function cpPlacePanel(panel, r) {
    if (!panel || !r) return;
    const W = panel.offsetWidth || 302;
    const H = panel.offsetHeight || 330;
    let left = Math.round(r.right - W);
    left = Math.max(8, Math.min(left, window.innerWidth - W - 8));
    let top = Math.round(r.bottom + 6);
    if (top + H > window.innerHeight - 8) top = Math.max(8, Math.round(r.top - H - 6));
    panel.style.left = left + "px";
    panel.style.top = top + "px";
}

async function openFolderPicker(node, anchor) {
    if (document.getElementById(CP_BROWSER_ID)) { closeFolderPicker(); return; }   // 再点一次 = 收起
    cpBrowserCss();
    const p = pack();
    const w = (node.widgets || []).find((x) => x && x.name === "prompt_folder");
    const startVal = cleanPath(w && w.value ? w.value : "");

    const panel = document.createElement("div");
    panel.id = CP_BROWSER_ID;
    panel.style.cssText =
        "position:fixed;z-index:100002;width:302px;display:flex;flex-direction:column;gap:6px;box-sizing:border-box;" +
        "background:var(--secondary,#262729);border:1px solid var(--border,#494a50);border-radius:10px;" +
        "box-shadow:0 12px 34px rgba(0,0,0,.55);padding:9px;" +
        "font:12px var(--font-sans,ui-sans-serif,system-ui,sans-serif);color:var(--foreground,#fff);";
    document.body.appendChild(panel);
    cpPlacePanel(panel, anchor ? anchor.getBoundingClientRect() : null);

    const onDown = (e) => { if (!panel.contains(e.target)) closeFolderPicker(); };
    const onKey = (e) => { if (e.key === "Escape") closeFolderPicker(); };
    setTimeout(() => {
        //  延迟挂：打开这一下的 pointerdown 不能把自己关掉
        if (document.getElementById(CP_BROWSER_ID)) {
            document.addEventListener("pointerdown", onDown, true);
            document.addEventListener("keydown", onKey, true);
        }
    }, 0);
    panel.__xh_cleanup = () => {
        document.removeEventListener("pointerdown", onDown, true);
        document.removeEventListener("keydown", onKey, true);
    };

    const cur = { j: null };

    const showMsg = (msg, isErr) => {
        panel.innerHTML = "";
        const d = document.createElement("div");
        d.textContent = msg;
        d.style.cssText = "padding:16px 8px;font-size:11.5px;text-align:center;line-height:1.6;color:" +
            (isErr ? "#ff8a80" : "var(--muted-foreground,#8a8a8a)");
        panel.appendChild(d);
    };

    const mkIcon = (name, color) => {
        const ic = document.createElement("span");
        ic.style.cssText = "display:inline-flex;align-items:center;flex:none;color:" + color + ";";
        try { ic.innerHTML = xhIconHTML(name, { size: 12, color: "current" }); } catch (e) {}
        return ic;
    };

    const render = (j) => {
        panel.innerHTML = "";
        cur.j = j;

        // 标题 + 关闭
        const hdr = document.createElement("div");
        hdr.style.cssText = "display:flex;align-items:center;gap:6px;height:20px;flex:none;";
        const ttl = document.createElement("span");
        ttl.textContent = p.pickerTitle || "选择提示词文件夹";
        ttl.style.cssText = "flex:1 1 auto;min-width:0;font-weight:600;font-size:11.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;";
        const xb = document.createElement("button");
        xb.type = "button"; xb.className = "xhb-btn"; xb.dataset.act = "close"; xb.title = "Esc";
        xb.style.cssText = "height:18px;padding:0 4px;";
        xb.appendChild(mkIcon("x", "var(--muted-foreground,#8a8a8a)"));
        hdr.appendChild(ttl); hdr.appendChild(xb);
        panel.appendChild(hdr);

        // 当前路径 + 上一级
        const prow = document.createElement("div");
        prow.style.cssText = "display:flex;align-items:center;gap:4px;height:24px;flex:none;" +
            "background:var(--background,#171718);border:1px solid var(--border,#494a50);border-radius:6px;padding:0 4px;box-sizing:border-box;";
        const up = document.createElement("button");
        up.type = "button"; up.className = "xhb-btn"; up.dataset.act = "up"; up.title = p.pickerUp || "上一级";
        //  🔴 用「↑ + 文字」而不是只放图标：12px 的 arrow-up mask 在深底上太细，
        //     而且按钮一旦只剩图标就是个 20px 的空洞，第一眼不知道能点。文字永远看得见。
        up.style.cssText = "height:18px;padding:0 5px;font-size:10.5px;gap:3px;";
        up.textContent = "↑ " + (p.pickerUp || "上一级");
        if (!j.parent) { up.disabled = true; up.style.opacity = ".32"; up.style.cursor = "default"; }
        const ptxt = document.createElement("span");
        ptxt.textContent = j.dir;
        ptxt.title = j.dir;
        ptxt.style.cssText = "flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:10.5px;color:var(--muted-foreground,#8a8a8a);font-variant-numeric:tabular-nums;";
        prow.appendChild(up); prow.appendChild(ptxt);
        panel.appendChild(prow);

        // 子目录列表
        //  2026-12-13 用户：「点文件夹出来的导航全是英文，第一眼就懵」——
        //    那些英文是硬盘上的真实目录名（翻译了就点错），所以这里做的是「降噪 + 指路」：
        //    · 上面一个过滤框（几十上百项时输两个字母就收窄）；
        //    · 每行右侧徽章「N 段」= 这个目录里直接放着几个 .txt/.md（有徽章的基本就是提示词文件夹）；
        //    · 系统/隐藏目录由后端滤掉（$Recycle.Bin、System Volume Information 之类不再挤满第一屏）。
        const filter = document.createElement("input");
        filter.type = "text";
        filter.className = "xhb-filter";
        filter.placeholder = p.pickerFilter || "过滤文件夹名…";
        panel.appendChild(filter);

        const list = document.createElement("div");
        list.className = "xhb-list";
        const cols = [];           //  {row, key} 供过滤用
        const mkRow = (icon, text, path, segs) => {
            const row = document.createElement("div");
            row.className = "xhb-row"; row.dataset.act = "dir"; row.dataset.path = path; row.title = path;
            row.appendChild(mkIcon(icon, "var(--muted-foreground,#8a8a8a)"));
            const nm = document.createElement("span");
            nm.className = "xhb-name"; nm.textContent = text;
            row.appendChild(nm);
            if (segs > 0) {
                const bd = document.createElement("span");
                bd.className = "xhb-cnt";
                bd.textContent = (typeof p.pickerSegs === "function") ? p.pickerSegs(segs) : `${segs} 段`;
                row.appendChild(bd);
            }
            cols.push({ row, key: String(text || "").toLowerCase() });
            return row;
        };
        //  到根（parent=null）时列盘符，否则 Windows 用户永远出不了 C 盘
        if (!j.parent && (j.roots || []).length > 1) {
            (j.roots || []).forEach((rp) => list.appendChild(mkRow("hard-drive", rp, rp)));
            const hr = document.createElement("div");
            hr.style.cssText = "height:1px;background:var(--border,#494a50);margin:3px 2px;opacity:.6;flex:none;";
            list.appendChild(hr);
        }
        (j.dirs || []).forEach((d) => list.appendChild(mkRow("folder", d.name, d.path, d.txt)));
        const nomatch = document.createElement("div");
        nomatch.textContent = p.pickerNoMatch || "没有匹配的文件夹";
        nomatch.style.cssText = "display:none;padding:12px 6px;font-size:11px;color:var(--muted-foreground,#8a8a8a);text-align:center;";
        if (!(j.dirs || []).length) {
            const empty = document.createElement("div");
            empty.textContent = p.pickerEmpty || "这一层没有子文件夹";
            empty.style.cssText = "padding:12px 6px;font-size:11px;color:var(--muted-foreground,#8a8a8a);text-align:center;";
            list.appendChild(empty);
        } else {
            list.appendChild(nomatch);
        }
        panel.appendChild(list);

        filter.addEventListener("input", () => {
            const q = filter.value.trim().toLowerCase();
            let shown = 0;
            for (const c of cols) {
                const hit = !q || c.key.indexOf(q) >= 0;
                if (c.row.style.display !== (hit ? "" : "none")) c.row.style.display = hit ? "" : "none";
                if (hit) shown++;
            }
            nomatch.style.display = (q && !shown) ? "" : "none";
        });
        //  🔴 过滤框里按 Enter 必须吞掉：ComfyUI 全局 Enter = Queue Prompt，
        //     用户在过滤框打个回车就开始出图，那是灾难。Esc 交给面板自己的关闭监听。
        filter.addEventListener("keydown", (e) => {
            if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); }
        });
        //  打开/进目录就把光标放过滤框里：想找哪个文件夹直接打字，不用先点一下
        setTimeout(() => { try { filter.focus({ preventScroll: true }); } catch (e) {} }, 30);

        // 底部：本层 txt 数 + 用它
        const ftr = document.createElement("div");
        ftr.style.cssText = "display:flex;align-items:center;gap:6px;height:24px;flex:none;";
        const cnt = document.createElement("span");
        cnt.textContent = (typeof p.pickerCount === "function") ? p.pickerCount(j.txt || 0) : `${j.txt || 0} txt`;
        cnt.style.cssText = "flex:1 1 auto;min-width:0;font-size:10px;color:var(--muted-foreground,#8a8a8a);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;";
        const use = document.createElement("button");
        use.type = "button"; use.className = "xhb-btn xhb-use"; use.dataset.act = "use";
        use.textContent = "✓ " + (p.pickerUse || "用这个文件夹");
        ftr.appendChild(cnt); ftr.appendChild(use);
        panel.appendChild(ftr);
    };

    const load = async (dir) => {
        const my = ++_xh_cp_browse_seq;
        showMsg(p.pickerLoading || "读取中…");
        let j;
        try { j = await cpBrowseDir(dir); }
        catch (e) {
            if (my === _xh_cp_browse_seq) showMsg(String((e && e.message) || e), true);
            return;
        }
        if (my !== _xh_cp_browse_seq || !document.getElementById(CP_BROWSER_ID)) return;
        render(j);
        cpPlacePanel(panel, anchor ? anchor.getBoundingClientRect() : null);
    };

    panel.addEventListener("click", (e) => {
        const el = e.target && e.target.closest ? e.target.closest("[data-act]") : null;
        if (!el || !panel.contains(el)) return;
        e.stopPropagation();
        e.preventDefault();
        const act = el.dataset.act;
        if (act === "close") { closeFolderPicker(); return; }
        if (act === "up") { if (cur.j && cur.j.parent) load(cur.j.parent); return; }
        if (act === "dir") { if (el.dataset.path) load(el.dataset.path); return; }
        if (act === "use") {
            const dir = cur.j && cur.j.dir;
            closeFolderPicker();
            if (dir) scanFolder(node, dir);       //  同一条通道：填路径 + 切模式 + 扫段
        }
    });

    await load(startVal || "");
}

// ---------------------------------------------------------------- 路径框三件套（2026-12-12 用户拍板）
//
// 用户原话：「文件夹模式往里面填路径比较麻烦，经常需要左键选中拖拽然后去删除，你有什么好方法吗？
//   添加一个粘贴的按钮？其二是点右键弹的是这个节点的右键菜单，不是正常的复制粘贴那些东西」。
//
// 三条改动（都在路径框那一行，后端零改动）：
//   ① **点框即全选** —— 一次点击 = 整段选中，Ctrl+V 直接覆盖，再也不用手拖删除。
//   ② **右键还给路径框** —— Nodes 2.0 给每个 widget 都绑了 widgetContextMenu()
//      （preventDefault + stopPropagation + 弹节点菜单），在 input 上用捕获阶段掐掉它，
//      弹我们自己的四项小菜单（粘贴 / 复制路径 / 全选 / 清空）。
//      ⛔ 不放行浏览器原生菜单：桌面版是 Electron，原生编辑菜单不保证存在，自己画才可控。
//   ③ **📋 粘贴键** —— 挂在 📁 左边，一下 = 读剪贴板 → 覆盖路径 → 自动扫段数，全程不碰键盘。

/** 让任意小按钮闪一下反馈（绿=成功 / 红=失败）。与 flashPickIcon 同套观感。 */
function flashAnyBtn(btn, text, ok) {
    if (!btn) return;
    try {
        const old = btn.title;
        btn.title = text;
        btn.style.color = ok ? "#7ee787" : "#ff8a80";
        btn.style.borderColor = ok ? "rgba(126,231,135,.55)" : "rgba(255,138,128,.55)";
        setTimeout(() => {
            try {
                btn.style.color = "";
                btn.style.borderColor = "";
                btn.title = old || "";
            } catch (e) {}
        }, 2500);
    } catch (e) {}
}

/** 把一段文本当路径写进去：写 widget 值 + 写 input 显示 + 走扫描（写值顺序与 scanFolder 一致）。 */
function applyFolderText(node, input, raw) {
    const dir = cleanPath(raw);
    if (!dir) return;
    const w = (node.widgets || []).find((x) => x && x.name === "prompt_folder");
    if (w) w.value = dir;
    try { if (input) input.value = dir; } catch (e) {}
    scanFolder(node, dir);
}

/** 读剪贴板 → 填路径。读取失败（Electron 权限 / 非安全上下文）⇒ 退回「全选 + 提示按 Ctrl+V」。 */
async function pasteFolderPath(node, input) {
    let txt = "";
    try {
        if (navigator.clipboard && navigator.clipboard.readText) {
            txt = await navigator.clipboard.readText();
        }
    } catch (e) { txt = ""; }
    if (!txt || !String(txt).trim()) {
        try { input.focus(); input.select(); } catch (e) {}
        flashAnyBtn(node._xh_cp_paste_btn,
            "读不到剪贴板，已全选 —— 按 Ctrl+V 粘贴", false);
        return;
    }
    applyFolderText(node, input, txt);
    flashAnyBtn(node._xh_cp_paste_btn,
        (pack().folderOkAny || "已关联（出图时读取）"), true);
}

/** 路径框右键小菜单：粘贴 / 复制路径 / 全选 / 清空。 */
function openPathMenu(node, input, x, y) {
    try {
        if (input._xh_cp_menu) { input._xh_cp_menu.remove(); input._xh_cp_menu = null; }
        const menu = document.createElement("div");
        input._xh_cp_menu = menu;
        menu.style.cssText =
            "position:fixed;z-index:99999;min-width:126px;padding:4px;box-sizing:border-box;" +
            "background:var(--secondary,#262729);border:1px solid var(--border,#494a50);" +
            "border-radius:8px;box-shadow:0 8px 22px rgba(0,0,0,.45);" +
            "font-family:var(--font-sans,ui-sans-serif,system-ui,sans-serif);font-size:12px;" +
            "color:var(--foreground,#fff);";
        const mkItem = (label, fn, danger) => {
            const it = document.createElement("div");
            it.textContent = label;
            it.style.cssText =
                "height:26px;line-height:26px;padding:0 9px;border-radius:5px;cursor:pointer;" +
                "white-space:nowrap;user-select:none;-webkit-user-select:none;" +
                "color:" + (danger ? "color-mix(in srgb,#ff8a80 62%,var(--foreground,#fff))"
                                   : "color-mix(in srgb,var(--muted-foreground,#8a8a8a) 30%,var(--foreground,#fff))") + ";";
            it.addEventListener("pointerdown", (e) => { e.stopPropagation(); }, true);
            it.addEventListener("mouseenter", () => {
                it.style.background = danger
                    ? "color-mix(in srgb,#ff8a80 16%,transparent)"
                    : "color-mix(in srgb,var(--foreground,#fff) 9%,transparent)";
            });
            it.addEventListener("mouseleave", () => { it.style.background = "transparent"; });
            it.addEventListener("click", (e) => {
                e.stopPropagation();
                closePathMenu(input);
                fn();
            });
            return it;
        };
        const sep = document.createElement("div");
        sep.style.cssText = "height:1px;margin:3px 6px;background:color-mix(in srgb,var(--border,#494a50) 70%,transparent);";
        menu.append(
            mkItem(pack().pasteItem || "粘贴", () => { pasteFolderPath(node, input); }),
            mkItem(pack().copyPathItem || "复制路径", () => {
                try { navigator.clipboard.writeText(String(input.value || "")); } catch (e) {}
            }),
            mkItem(pack().selectAllItem || "全选", () => { try { input.focus(); input.select(); } catch (e) {} }),
            sep,
            mkItem(pack().clearPathItem || "清空路径", () => {
                const w = (node.widgets || []).find((x) => x && x.name === "prompt_folder");
                if (w) w.value = "";
                try { input.value = ""; } catch (e) {}
                node._xh_cp_order = [];
                try { renderCpOrderPreview(node); } catch (e) {}
            }, true)
        );
        document.body.appendChild(menu);
        // 出界收回：菜单贴在鼠标处，超出视口就往回挪
        const r = menu.getBoundingClientRect();
        const vw = window.innerWidth, vh = window.innerHeight;
        menu.style.left = Math.max(4, Math.min(x, vw - r.width - 6)) + "px";
        menu.style.top = Math.max(4, Math.min(y, vh - r.height - 6)) + "px";
        // 点别处 / Esc 关闭（捕获阶段，先于画布的 pointerdown 生效）
        setTimeout(() => {
            const onDown = (e) => {
                if (menu.contains(e.target)) return;
                closePathMenu(input);
            };
            const onKey = (e) => { if (e.key === "Escape") closePathMenu(input); };
            input._xh_cp_menu_off = () => {
                document.removeEventListener("pointerdown", onDown, true);
                document.removeEventListener("keydown", onKey, true);
            };
            document.addEventListener("pointerdown", onDown, true);
            document.addEventListener("keydown", onKey, true);
        }, 0);
    } catch (e) {}
}

function closePathMenu(input) {
    try {
        if (input._xh_cp_menu_off) { input._xh_cp_menu_off(); input._xh_cp_menu_off = null; }
        if (input._xh_cp_menu) { input._xh_cp_menu.remove(); input._xh_cp_menu = null; }
    } catch (e) {}
}

/** 给路径框绑上「聚焦全选 + 右键小菜单」。按 input 元素本身做幂等标记：
 *  行被 Vue 重建（元素换新）时旧标记自然失效 ⇒ 新 input 自动重绑。 */
function bindFolderInputExtras(node, input) {
    try {
        if (!input || input._xh_cp_extras) return;
        input._xh_cp_extras = true;
        //  ① 点框即全选：一次点击整段选中 ⇒ Ctrl+V 直接覆盖（不必再拖拽删旧路径）
        input.addEventListener("focus", () => {
            try { input.select(); } catch (e) {}
        });
        //  ② 右键：捕获阶段掐掉 Nodes 2.0 的 widgetContextMenu，换成我们的小菜单
        input.addEventListener("contextmenu", (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (e.stopImmediatePropagation) e.stopImmediatePropagation();
            openPathMenu(node, input, e.clientX, e.clientY);
        }, true);
    } catch (e) {}
}

/** 📋 粘贴键（路径框右侧、📁 左边）。 */
function createPasteBtn(node) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.style.cssText =
        "width:20px;height:20px;padding:0;display:inline-flex;align-items:center;justify-content:center;" +
        "border:1px solid var(--border,#494a50);border-radius:4px;background:var(--secondary,#262729);" +
        "color:var(--foreground,#fff);cursor:pointer;flex:0 0 auto;box-sizing:border-box;" +
        "transition:filter .12s,border-color .12s,color .12s;";
    btn.title = pack().pasteTip || "粘贴剪贴板里的路径（直接覆盖旧路径）";
    try {
        btn.innerHTML = xhIconHTML("clipboard-paste", { size: 13, color: "current" });
    } catch (e) { btn.textContent = "📋"; }
    btn.addEventListener("pointerdown", (e) => e.stopPropagation(), true);
    btn.addEventListener("mousedown", (e) => e.stopPropagation(), true);
    btn.addEventListener("click", (e) => {
        e.stopPropagation();
        node._xh_cp_paste_btn = btn;
        const found = cpFolderRowEl(node);
        pasteFolderPath(node, found ? found.input : null);
    });
    return btn;
}

/** 找「文件夹路径」那一行。
 *  2026-12-12 实测（Nodes 2.0，前端 1.61）：路径框的 `placeholder` 是**空的**（placeholder 文案被
 *    Vue 拿去做行内 label 了），所以按 placeholder 找一律落空。可靠特征只剩**行内的标签文字**。
 *  行结构：INPUT(absolute,撑满) → DIV(ml-auto…) → DIV(relative isolate flex …，textContent=标签) ← 就是它
 *  ⇒ 从 input 往上爬，第一个 textContent 含「文件夹路径 / Folder path」的祖先 = 行容器。
 *  返回 { input, row } 或 null（参数区收起时整行不存在）。 */
function cpFolderRowEl(node) {
    try {
        const root = document.querySelector(`.lg-node[data-node-id="${node.id}"]`);
        if (!root) return null;
        for (const inp of root.querySelectorAll("input")) {
            let row = inp.parentElement;
            for (let i = 0; i < 4 && row; i++) {
                if (/文件夹路径|Folder path/i.test(row.textContent || "")) return { input: inp, row };
                row = row.parentElement;
            }
        }
        return null;
    } catch (e) { return null; }
}

/** 路径行外观改造（真机诊断 2026-12-12）：把原生 label 藏掉，让 input 成为唯一可见元素。
 *
 *  🔴 用户原话：「这个框好像只有我红色框起来的地方能够输入东西，左边那好像是假的一样」。
 *  🔴 实测行结构（前端 1.61 真机 elementFromPoint 探针）：
 *      label[absolute inset-0 -z-10]        ← 整行命中区（for=<input id>，点了只会转发 focus）
 *      label[data-part="widget-label"]      ← 可见文案「文件夹路径（…）」，**flex-1 + z-10**
 *      div.ml-auto > input                  ← w-full + absolute，**整行都被上面的 label 盖住**
 *    ⇒ 全行 0.06~0.85 的点击全都落在 label 上，input 只有「标签尾部 → 两颗图标之间」那一小条
 *      露在外面（就是用户圈出来的红框）；打进去的字也会被 label 压住看不见。
 *  ✅ 解法：label 藏掉、placeholder 顶替它的文案 ⇒ input 独自铺满整行，点哪儿都能落光标。
 *     段号/其它行不受影响：CSS 只作用于 .xh-cp-pathrow。
 *  ⚠️ 别改成 inline display:none 就结束 —— Vue 重渲染会整体覆盖 style，所以配一条 !important 的 CSS，
 *     类名每轮补（ensurePathPickIcon 每秒跑一次，稳态只做一次 classList.contains）。
 *  ⚠️ 藏了 label 也不会弄丢「找行」逻辑：cpFolderRowEl 用的是 textContent，display:none 的字仍在 textContent 里。 */
function ensurePathRowSkin(row, input) {
    try {
        if (document.head && !document.getElementById("xh-cp-pathrow-css")) {
            const st = document.createElement("style");
            st.id = "xh-cp-pathrow-css";
            st.textContent = `
.xh-cp-pathrow>label[data-part="widget-label"]{display:none!important;}
/*  🔴 藏了 label 行高会塌：原生 32px = 标签行高 16 + 上下 py-2；label 一没，content 0 ⇒ 行变 16px
 *     （真机实测 32 → 16）。这里的 min-height 就是把原生高度补回去，别改成 height（会咬死多行）。 */
.xh-cp-pathrow{min-height:32px!important;}
.xh-cp-pathrow>label[data-testid="widget-row-hit-area"]{cursor:text!important;}
.xh-cp-pathrow>div>input{cursor:text!important;}
`;
            document.head.appendChild(st);
        }
    } catch (e) {}
    try {
        if (row && !row.classList.contains("xh-cp-pathrow")) row.classList.add("xh-cp-pathrow");
    } catch (e) {}
    try {
        const ph = (pack().pathPlaceholder) || "文件夹路径（粘贴或点右侧选）";
        if (input.placeholder !== ph) input.placeholder = ph;
        //  左内边距与其它参数行对齐（原生 label 用的是 pl-3 = 12px）；右边留给两颗图标
        if (input.style.paddingLeft !== "12px") input.style.paddingLeft = "12px";
    } catch (e) {}
}

/** 幂等挂图标：挂过就不重复挂；行被 Vue 重建过（元素换了）就重挂。 */
function ensurePathPickIcon(node) {
    try {
        const found = cpFolderRowEl(node);
        if (!found) return false;
        const { input, row } = found;
        if (!row) return false;
        //  ⓪ 行外观：藏 label + 补 placeholder（每轮都跑，稳态只有一次 contains 判断）
        ensurePathRowSkin(row, input);
        //  ① 先绑三件套（幂等，按 input 元素打标记；行被 Vue 重建 ⇒ 新 input 自动重绑）
        bindFolderInputExtras(node, input);
        //  ② 再挂图标：行没变就到此为止（但要保证两颗都还在）
        const iconOk = node._xh_cp_pick_icon && node._xh_cp_pick_icon.parentElement === row;
        const pasteOk = node._xh_cp_paste_btn && node._xh_cp_paste_btn.parentElement === row;
        if (iconOk && pasteOk) return true;
        //  行容器要能定位 absolute（实测该层本来就是 relative，这里只是兜底）
        if (getComputedStyle(row).position === "static") row.style.position = "relative";
        //  📋 粘贴（左）· 📁 选目录（右）—— 两颗按钮固定占右侧 3px / 26px 两个槽位
        let pbtn = node._xh_cp_paste_btn;
        if (!pbtn) pbtn = node._xh_cp_paste_btn = createPasteBtn(node);
        pbtn.style.position = "absolute";
        pbtn.style.right = "26px";
        pbtn.style.top = "50%";
        pbtn.style.transform = "translateY(-50%)";
        pbtn.style.zIndex = "3";
        if (!pasteOk) row.appendChild(pbtn);
        let btn = node._xh_cp_pick_icon;
        if (!btn) btn = node._xh_cp_pick_icon = createPathPickIcon(node);
        btn.style.position = "absolute";
        btn.style.right = "3px";
        btn.style.top = "50%";
        btn.style.transform = "translateY(-50%)";
        btn.style.zIndex = "3";
        if (!iconOk) row.appendChild(btn);
        //  给输入框留出两颗图标的宽度，别让路径文字压在图标下面
        try { input.style.paddingRight = "48px"; } catch (e) {}
        btn.title = node._xh_cp_lastScanMsg || pack().pickFolder;
        return true;
    } catch (e) { return false; }
}

/** 「文件夹路径」框：回车 / 失焦 ⇒ 自动扫描（手打或粘贴路径也能带出段数 + 调用顺序）。
 *  2026-12-12 B 方案：以前只有工具条按钮会扫描，手填路径什么都不发生（用户看不出目录里有几段）。 */
function bindFolderAutoScan(node) {
    try {
        const found = cpFolderRowEl(node);
        if (!found) return;                    //  参数区收起时这行不存在 ⇒ 下次再试
        const { input } = found;
        //  🔴 幂等标记必须打在 **input 元素**上（不是 node 上）：Vue 重建这一行会换掉 input，
        //    打在 node 上的话新 input 永远拿不到 Enter/失焦监听（原来就是这个坑）。
        if (!input._xh_cp_scan_bound) {
            const fire = () => {
                const w = (node.widgets || []).find((x) => x && x.name === "prompt_folder");
                const dir = cleanPath(w?.value || input.value || "");
                if (dir) scanFolder(node, dir);
            };
            input.addEventListener("keydown", (e) => {
                if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); fire(); }
            });
            input.addEventListener("blur", () => { try { fire(); } catch (e) {} });
            input._xh_cp_scan_bound = true;
        }
        node._xh_cp_path_scan_bound = true;
        ensurePathPickIcon(node);
    } catch (e) {}
}

// ----------------------------------------------------------------  一键收起 / 展开 8 个参数（2026-10-19，复刻「加载视频」的齿轮按钮）
// 为什么要它：2026-10-19 把参数从「提示词框下面」上提到「工具条下面」，8 行参数会占掉一截高度；
//             不喜欢的人点一下  就只剩「工具条 + 提示词框」，需要改参数再展开。
//
// 隐藏机制：给目标控件打官方受支持的 legacy facade `w.hidden` ——
//   前端源码里它就是 suppression.byExtension：既不绘制、也不参与布局算高
//   （getLayoutWidgets / isWidgetRowVisible 都会跳过），**与序列化无关** ⇒ 值照样存、照样参与执行。
//   （与 xh_video_load.js 的 setCollapsed 同套思路）
//
// 状态存在 node.properties —— 不占 widgets_values、不影响存档位序，随工作流走。
//  必须与后端 INPUT_TYPES 的**声明顺序逐字一致**（2026-10-19 定稿）：
//    ① 数据源 → ② 起跑 → ③ 循环 → ④ 调试
const PARAM_KEYS = [
    "num_slots", "source", "prompt_folder",           // ① 数据源
    "start_index", "start_offset",                    // ② 起跑（两个必须相邻）
    "loop", "follow_loop_turn", "all_segments",       // ③ 循环
    "restart_index",                                  // ④ 调试
];

//  永久隐藏的参数（2026-10-20，用户提问「起跑偏移输入框还有必要吗」→ 定：藏起来，只留按钮）
//    理由：它和工具条的「▶ 起跑 N」按钮**写的是同一个数值**（按钮选第 N 段 ⇒ 偏移 = N-1），
//    两个入口干一件事 = 用户困惑；而且它平时就在折叠区里看不见，日常唯一入口本来就是按钮。
//  **widget 本体绝不能删**：它在 widgets_values 里占一个位置，
//    删了 ⇒ 后面所有参数往前挪一格 ⇒ 用户所有老工作流打开就全部错位。
//    只用 w.hidden 隐藏（与序列化无关，值照样存、照样参与执行）。
const ALWAYS_HIDDEN_PARAMS = new Set(["start_offset"]);

/** 把 ALWAYS_HIDDEN_PARAMS 里的控件强制藏起来（齿轮展开时也要藏）。 */
function hideAlwaysHiddenParams(node) {
    for (const name of ALWAYS_HIDDEN_PARAMS) {
        const w = (node.widgets || []).find((x) => x && x.name === name);
        if (!w) continue;
        try {
            w.hidden = true;
            // DOM 兜底：Vue Nodes 下已挂载的元素直接 display:none（与 setParamsCollapsed 同套路）
            if (w.element) w.element.style.display = "none";
        } catch (e) {}
    }
}

// 历史布局用的参数顺序（迁移用，别改）
const LEGACY_KEYS_V1_V2 = [
    "start_index", "restart_index", "loop", "num_slots",
    "follow_loop_turn", "all_segments", "source", "prompt_folder",
];
// 布局版本号：存在 node.properties.xh_cp_layout（随工作流走）
const LAYOUT_VERSION = 4;

/** 当前是否收起（默认收起，除非显式存过 false）。 */
function paramsCollapsed(node) {
    try {
        const p = node.properties || (node.properties = {});
        return p.xh_cp_collapsed !== false;
    } catch (e) {
        return true;
    }
}

/** 收起 / 展开 8 个参数区（纯视觉，值不动）。 */
function setParamsCollapsed(node, collapsed) {
    try {
        const p = node.properties || (node.properties = {});
        p.xh_cp_collapsed = !!collapsed;
    } catch (e) {}
    for (const name of PARAM_KEYS) {
        const w = (node.widgets || []).find((x) => x && x.name === name);
        if (!w) continue;
        try {
            w.hidden = !!collapsed;
            // DOM 兜底：Vue Nodes 下已挂载的元素直接设 display（与 applySlotVisibility 同套路）
            if (w.element) w.element.style.display = collapsed ? "none" : "";
        } catch (e) {}
    }
    // 展开态下仍要藏 ALWAYS_HIDDEN_PARAMS（上面循环刚把它们设成可见，这里盖回去）
    hideAlwaysHiddenParams(node);
    //  2026-12-12：source / num_slots / prompt_folder 的规则比「全展开」更细
    //    （source 永远藏、num_slots 只在文本框、prompt_folder 只在文件夹），必须压在循环之后。
    try { applyParamModeVisibility(node); } catch (e) {}
    paintGearBtn(node);
    //  2026-12-16：折叠/展开也给一个短暂的尺寸过渡窗口（只在代码改高度时开，不粘鼠标）。
    cpMarkAnimatedHeight(node, 460);
    try { node.setDirtyCanvas?.(true, true); } catch (e) {}
    try { node.graph?.setDirtyCanvas?.(true, true); } catch (e) {}
    // 收起后节点变矮 —— 只收不放大，且用户手动拖过尺寸就一律不碰（函数内部自保护）
    setTimeout(() => { try { compactNodeSize(node); } catch (e) {} }, 20);
    //  🔴 2026-12-16「框数那栏有时没收进去、要多按一下」的真修：
    //    compactNodeSize 被 _xh_cp_user_resized 挡住时，参数行虽然 hidden 了，
    //    节点高度仍停在展开时的旧值 ⇒ Vue 把空出来的高度全灌给提示词框，看着就是没折。
    //    syncCpSizeFromDom 走另一条护栏（只认 pinnedH），能在这种情况下把高度收回去；
    //    同时重刷那三行参数的显隐与 body padding（Vue 重渲染会洗掉内联 display / padding）。
    for (const d of [30, 180, 420]) {
        setTimeout(() => {
            try { cpMarkAnimatedHeight(node, 460); } catch (e) {}
            try { applyParamModeVisibility(node); } catch (e) {}
            try { applyCpFillCss(node, node._xh_cp_order_el); } catch (e) {}
            try { syncCpSizeFromDom(node); } catch (e) {}
        }, d);
    }
    //  展开后「文件夹路径」那一行才存在 ⇒ 立刻补挂小图标 + 绑定回车/失焦扫描
    //    （Vue 渲染比这里晚，所以既排延迟也在 setup 轮询里兜底）
    for (const d of [120, 400, 900]) {
        setTimeout(() => { try { bindFolderAutoScan(node); ensurePathPickIcon(node); } catch (e) {} }, d);
    }
}

/**
 * 刷新齿轮外观：收起=亮蓝（点开展），展开=绿（点收起），一眼分辨状态。
 *  2026-10-20 齿轮统一：外观全部委托 kit.makeGearBtn 的 _xhGearSet（自带 titleFn），
 *   本文件只负责「当前折叠状态」这一个事实，不再自己写颜色 / 尺寸 / 图标。
 */
function paintGearBtn(node) {
    const btn = node._xh_cp_gear_btn;
    if (!btn) return;
    if (btn._xhGearSet) btn._xhGearSet(paramsCollapsed(node));
    else btn.title = paramsCollapsed(node) ? pack().gearShow : pack().gearHide;
    //  2026-12-12：折叠键**不参与**激活染色 —— 槽里同时挂三块淡主色（折叠 + 起跑 + 模式标签）
    //    读起来就是「全部选中」。展开/收起只靠三角方向（▾ / ▸）表达，这是通用语义，不需要颜色喊。
    try { btn.classList.remove("xh-cp-on"); } catch (e) {}
}

function createGearBtn(node) {
    //  家族统一齿轮（kit.makeGearBtn）：粗壮实心图标 + 亮蓝/绿状态色 + 26×22 + 全事件拦截
    const btn = makeGearBtn({
        collapsed: paramsCollapsed(node),
        titleFn: (col) => (col ? pack().gearShow : pack().gearHide),
        onToggle: (col) => setParamsCollapsed(node, col),
    });
    node._xh_cp_gear_btn = btn;
    paintGearBtn(node);
    return btn;
}

// ----------------------------------------------------------------  旧档迁移（2026-10-19 布局改动的连坐）
/**
 * 2026-10-19 把参数从「提示词框之后」挪到「之前」 ⇒ widgets_values 的**位置顺序**变了：
 *   · 旧顺序：[0..31] = prompt_0..prompt_31 ，[32..39] = 8 个参数（你现在的老工作流就是这套）
 *   · 新顺序：[0..7]  = 8 个参数         ，[8..39] = prompt_0..prompt_31
 * 不迁就会出现「提示词被塞进起始段」这种整档错位，所以必须迁。
 *
 * 两道保险，按可靠性从高到低：
 *   ① saved.widgets_values_named —— **按名字**回填，与顺序无关（最可靠，「加载视频」节点同款做法）
 *   ② 类型判别：旧格式 widgets_values[0] 一定是**字符串**（第 1 段提示词）；
 *      新格式 widgets_values[0] 一定是**数字**（start_index）⇒ 能一眼认出，按名字重排
 *   ③ 两条都没命中 = 本身就是新格式 ⇒ 什么都不做
 *
 * @returns {boolean} 是否真的发生过迁移
 */
// ----------------------------------------------------------------  一键清空（2026-10-19 新增，带**撤销缓冲**）
/**
 * 为什么不是单纯清空：几十段提示词误点一下就没了、且**不可恢复** —— 代价太大。
 * 所以这里做成「清空 = 把内容暂存进回收站」，按钮当场变 ↩（绿），再点一下**全部恢复**。
 *
 * 缓冲存在 `node.properties.xh_cp_trash`（不占 widgets_values）：
 *   · 随工作流存档 ⇒ 清空后**关掉重开仍能撤销**，安全感拉满；
 *   · 撤销后立刻 `delete`，不留垃圾。
 *
 *  清的是**全部 32 个框**（含被「框数」折叠隐藏的） —— 否则折叠区还藏着旧内容，
 *    你以为清干净了，一跑又多出几段。这与「只清当前显示范围」的区别要跟用户说清楚。
 */
/** 框里是否还有任何内容（trim 后非空）。 */
function hasAnyPromptContent(node) {
    const list = (node.widgets || []).filter((w) => w && isPromptName(w.name));
    for (const w of list) {
        if (String(w.value ?? "").trim() !== "") return true;
    }
    return false;
}

/**
 * 「↩ 撤销」当前是否处于**可执行**状态。
 *
 *  判据 = 有备份 **且 当前所有提示词框都是空的**（两个条件缺一不可）。
 *
 *  旧版只判「有没有备份」—— 那是 2026-10-19 埋的真 BUG（双向丢数据）：
 *   用户 4 段 → 点清空（备份存下）→ 重新输入 3 段新提示词 → 再点那颗按钮
 *   ⇒ 旧版走 restore 分支，把**旧内容原样盖掉新内容**，然后 `delete trash`
 *   ⇒ 新内容永久丢失、想找回旧内容也没了，两头都没了。
 *   根因：restore 是**无条件覆盖** `w.value = trash[i]`，完全不看框里现在有什么。
 *
 *  正解：只要用户在清空之后动过笔（哪怕只填了 1 段），那次撤销的前提就不成立
 *   —— 备份自动失效、按钮当场退回「清」。此后再点 = 清空**当前**内容（新内容进备份），
 *   语义跟"回收站"一致，也不存在任何覆盖风险。
 */
function isUndoArmed(node) {
    if (!node || !node.properties || !Array.isArray(node.properties.xh_cp_trash)) return false;
    return !hasAnyPromptContent(node);
}

function clearAllPrompts(node) {
    const list = (node.widgets || []).filter((w) => w && /^prompt_\d+$/.test(w.name || ""));
    if (!list.length) return 0;
    // 只把「有内容」的框记进缓冲；全空就不制造无意义的 trash 字段
    const hasContent = list.some((w) => (w.value ?? "") !== "");
    if (!hasContent) return 0;

    try {
        const p = node.properties || (node.properties = {});
        p.xh_cp_trash = list.map((w) => (w.value ?? ""));
    } catch (e) {}

    let n = 0;
    for (const w of list) {
        try {
            if ((w.value ?? "") !== "") n++;
            w.value = "";
            if (w.inputEl) {
                try { w.inputEl.value = ""; } catch (e) {}
            }
        } catch (e) {}
    }
    try { node.setDirtyCanvas?.(true, true); } catch (e) {}
    try { node.graph?.setDirtyCanvas?.(true, true); } catch (e) {}
    return n;
}

/** 撤销上一次清空：把回收站内容原样写回各个提示词框。 */
function restoreClearedPrompts(node) {
    let trash = null;
    try {
        const p = node.properties || {};
        trash = p.xh_cp_trash || null;
    } catch (e) {}
    if (!Array.isArray(trash)) return 0;
    const list = (node.widgets || []).filter((w) => w && /^prompt_\d+$/.test(w.name || ""));
    if (!list.length) return 0;
    let n = 0;
    for (const w of list) {
        const i = promptIndexOf(w);
        if (i < 0 || i >= trash.length) continue;
        //  双保险：绝不覆盖用户后来输入的内容。
        //    isUndoArmed() 已经在按钮层挡住这条路，这里再挡一次 ——
        //    万一将来有人新增了别的调用点，也不会重演"覆盖 + 删备份"的双向丢失。
        if (String(w.value ?? "").trim() !== "") continue;
        try {
            w.value = trash[i] ?? "";
            if (w.inputEl) {
                try { w.inputEl.value = trash[i] ?? ""; } catch (e) {}
            }
            if ((trash[i] ?? "") !== "") n++;
        } catch (e) {}
    }
    try { delete node.properties.xh_cp_trash; } catch (e) {}
    try { node.setDirtyCanvas?.(true, true); } catch (e) {}
    try { node.graph?.setDirtyCanvas?.(true, true); } catch (e) {}
    return n;
}

/** 造一颗工具条按钮；外观统一，返回 button。 */
//  2026-10-20 工具条皮肤统一（方案 B）：原私有 makeBarBtn 已删，改用 kit 的
//   makeBarBtn()（暗底 #252525 + 1px 半透明白描边 + 字重 600）——家族唯一实现。


// ----------------------------------------------------------------  家族统一的「强烈反馈」
/**
 * 点按钮**必须**看得见 —— 小按钮 + 深色画布，变化太弱用户根本感知不到
 * （2026-10-19 用户实测原话：「我点下去没有什么反馈，我感受不到」）。
 *
 * 所以一次点击叠 **4 层反馈**：
 *   ① 按钮文字直接变结果（如「已复制 4 段!」）
 *   ② 底色在「常态色 ↔ 结果色」之间闪 3 下
 *   ③ 整颗按钮缩放弹跳一下
 *   ④ 节点标题栏整条染色 0.9s（视线在节点上也能看到）
 *
 * @param btn    按钮元素
 * @param opts.text   临时文字（可不填）
 * @param opts.ok     true=绿（成功）/ false=红（危险）
 * @param opts.color 自定义结果色（优先级最高）
 */
function pulseButton(btn, opts = {}) {
    if (!btn) return;
    //  2026-11-13 修：原来只存 textContent，按钮上若带家族图标（mask span 没有文本），
    //    闪完恢复会把图案抹掉 ⇒ 复制按钮点一次就变空白。改存完整 innerHTML。
    const oldHTML = btn.innerHTML;
    const oldBg = btn.style.background;
    const oldBorder = btn.style.borderColor;
    const oldTransition = btn.style.transition;
    const color = opts.color || (opts.ok !== false ? "#4BA14B" : "#E53935");

    btn._xh_cp_pulsing = true;
    if (opts.html) btn.innerHTML = opts.html;
    else if (opts.text) btn.textContent = opts.text;

    // ③ 弹跳（汉字按钮本来就宽，1.35 倍会甩出框外 ⇒ 压到 1.12）
    btn.style.transition = "transform .12s ease-out, background .12s, border-color .12s";
    btn.style.transform = (btn.classList && btn.classList.contains("__xh_cp_txt")) ? "scale(1.12)" : "scale(1.35)";
    //  ⛔ 结束要写空串、不能写 scale(1)：写 scale(1) 也是内联值，会永久压住 CSS 的 :hover scale(1.08)。
    setTimeout(() => { btn.style.transform = ""; }, 150);

    // ② 底色闪 3 下
    let i = 0;
    const t = setInterval(() => {
        i++;
        const show = i % 2 === 1;
        btn.style.background = show ? color : oldBg;
        btn.style.borderColor = show ? color : oldBorder;
        if (i >= 6) {
            clearInterval(t);
            btn.style.background = oldBg;
            btn.style.borderColor = oldBorder;
            btn.style.transition = oldTransition;
            btn.innerHTML = oldHTML;      //  必须恢复原内容（含图标），否则永久停在「已复制 4 段!」
            btn._xh_cp_pulsing = false;
        }
    }, 140);
}


function createClearBtn(node) {
    const btn = makeBarBtn(pack().clear, pack().clearTip);
    btn.addEventListener("click", async (e) => {
        e.stopPropagation();
        //  判据含"当前是否为空"，不是只看备份在不在（见 isUndoArmed 注释）
        const armed = isUndoArmed(node);
        if (armed) {
            const n = restoreClearedPrompts(node);
            pulseButton(btn, { text: pack().restored(n), ok: true });
        }
        else {
            const n = clearAllPrompts(node);
            const ok = n > 0;
            pulseButton(btn, { text: ok ? pack().cleared(n) : pack().nothingToClear, ok });
        }
        paintClearBtn(node);
    });
    node._xh_cp_clear_btn = btn;
    paintClearBtn(node);
    return btn;
}

/** 刷新  外观：有待撤销内容 → 绿 ↩；否则 → 常态 。 */
function paintClearBtn(node) {
    const btn = node._xh_cp_clear_btn;
    if (!btn) return;
    if (btn._xh_cp_pulsing) return;          // 闪烁进行中 ⇒ 别抢，等它恢复
    const armed = isUndoArmed(node);
    //  现在 paintClearBtn 会被 1 秒轮询调用 ⇒ 状态没变就直接返回，别每秒重写一次 DOM。
    //    签名带上文案，语言切换时 label 变了自然会重刷（不用额外手动清标记）。
    const label = armed ? pack().undoLabel : pack().clear;
    const sig = label + "|" + (armed ? "a" : "n");
    if (btn._xh_cp_clear_sig === sig) return;
    btn._xh_cp_clear_sig = sig;
    //  2026-12-12：⛔ 不再裸写 textContent —— 那会把图案一起冲掉。
    //    走家族 xhDecorateButton：文案带前导空格 ⇒ 自动配「清→垃圾桶 / 撤→撤销箭头」。
    if (!xhDecorateButton(btn, label)) btn.textContent = label;
    btn.title = armed ? pack().undo : pack().clearTip;
    // 方案 B：淡紫 #EEEDFE 白底 + 0.5px 边框 → 统一暗底 + 1px 描边；有得撤销时用 active 档。
    paintBarBtn(btn, armed ? "active" : "neutral");
    //  2026-12-12 槽内状态（CSS 见 ensureCpCapsuleStyle）：
    //    可撤销 = 激活格（淡主色）；平时 = 危险键（hover 泛红，仍是最右那颗，不易误点）。
    try {
        btn.classList.toggle("xh-cp-on", armed);
        btn.classList.toggle("xh-cp-danger", !armed);
    } catch (e) {}
}

// ---------------------------------------------------------------- ▶ 起跑段（2026-10-19）
// 解决：循环体里原来「起始段」被忽略，想从第 4 段接着跑只能断线 + 手填数字。
// 现在改成「点按钮选段号」——不碰线、不填数字；选过就以它为准（后端 start_index > 0 时覆盖连线）。
/** 读当前起跑偏移（`start_offset`，0-based：0=第1段）。
 *   读的是**独立的偏移参数**，不是 start_index —— 这样「起始段」口接了线也不会被覆盖。 */
function startIndexOf(node) {
    const w = (node.widgets || []).find((x) => x && x.name === "start_offset");
    const v = Number(w?.value);
    return Number.isFinite(v) ? Math.max(0, Math.round(v)) : 0;
}

/** 刷新按钮：选过（>0）高亮绿 = 已接管连线；显示 1 时为蓝 = 跟线/默认。 */
function paintStartBtn(node) {
    const btn = node._xh_cp_start_btn;
    if (!btn || btn._xh_cp_pulsing) return;
    const i = startIndexOf(node);
    //  2026-11-13：文案里清理 emoji 留下的前导空格 → 家族「播放」图标（起跑）。
    if (!xhDecorateButton(btn, pack().startBtn(i + 1))) btn.textContent = pack().startBtn(i + 1);
    btn.title = pack().startTip;
    const active = i > 0;
    // 方案 B：同paintClearBtn—— neutral / active 两档，与全家族同源。
    paintBarBtn(btn, active ? "active" : "neutral");
    //  2026-12-12 槽内状态：起跑段 > 1（已接管连线）= 激活格
    try { btn.classList.toggle("xh-cp-on", active); } catch (e) {}
}

/** 写入起跑偏移（0-based），并让画布/工作流感知到改动。 */
function setStartIndex(node, idx) {
    const w = (node.widgets || []).find((x) => x && x.name === "start_offset");
    if (!w) return false;
    try {
        w.value = Math.max(0, Math.round(idx));
        w.callback?.(w.value);
    } catch (e) {}
    try { node.setDirtyCanvas?.(true, true); } catch (e) {}
    paintStartBtn(node);
    return true;
}

/** 弹出选段面板：点哪段就从哪段起跑。 */
function openStartPicker(node, anchor) {
    document.querySelectorAll(".__xh_cp_picker").forEach((el) => el.remove());

    const n = Math.max(1, Math.min(readSlotsFromNode(node), MAX_SLOTS));
    const cur = startIndexOf(node);

    const panel = document.createElement("div");
    panel.className = "__xh_cp_picker";
    panel.style.cssText =
        "position:fixed;z-index:100001;background:#252525;border:1px solid #3a3a3a;border-radius:10px;" +
        "padding:10px;box-shadow:0 10px 30px rgba(0,0,0,.55);display:grid;" +
        "grid-template-columns:repeat(4,minmax(56px,1fr));gap:6px;max-width:280px;";

    for (let i = 0; i < n; i++) {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = `第${i + 1}段`;
        const active = i === cur;
        b.style.cssText =
            "padding:6px 4px;border-radius:6px;font-size:12px;cursor:pointer;white-space:nowrap;" +
            `border:1px solid ${active ? "#8a8a8a" : "#333333"};` +
            //  2026-10-29：激活=官方白键 #e8e8e8 ⇒ **必须配深墨字**，写死 #fff 会白底白字。
            `background:${active ? "#e8e8e8" : "#252525"};color:${active ? "#1c1c1c" : "#e8e8e8"};`;
        b.onmouseenter = () => { if (!active) b.style.background = "#3a3a3a"; };
        b.onmouseleave = () => { if (!active) b.style.background = "#252525"; };
        b.addEventListener("click", (ev) => {
            ev.stopPropagation();
            if (setStartIndex(node, i)) pulseButton(anchor, { ok: true });
            panel.remove();
        });
        panel.appendChild(b);
    }

    const r = anchor.getBoundingClientRect();
    panel.style.left = Math.max(8, Math.min(r.left, window.innerWidth - 296)) + "px";
    panel.style.top = Math.round(r.bottom + 6) + "px";
    document.body.appendChild(panel);

    const close = (ev) => {
        if (panel.contains(ev.target)) return;
        panel.remove();
        document.removeEventListener("pointerdown", close, true);
    };
    setTimeout(() => document.addEventListener("pointerdown", close, true), 0);
}

function createStartBtn(node) {
    const btn = makeBarBtn(pack().startBtn(startIndexOf(node) + 1), pack().startTip);
    btn.addEventListener("click", (e) => {
        e.stopPropagation();
        openStartPicker(node, btn);
    });
    node._xh_cp_start_btn = btn;
    paintStartBtn(node);
    return btn;
}

/** 工具条按钮文字跟随中/EN（文件夹 / 清·撤 / 提示）。
 *  pulse 期间不抢 —— 等它自己闪完恢复，否则字会闪到一半被改掉。 */
function refreshBarBtnLabels(node) {
    try {
        const p = pack();
        //  路径行小图标的 title 也要跟语言走（图标本身没文字）
        if (node._xh_cp_pick_icon) node._xh_cp_pick_icon.title = node._xh_cp_lastScanMsg || p.pickFolder;
        // 每段框那四颗小按钮的 title / 字数单位也一起刷新（自绘层，不重建 DOM）
        try {
            for (const w of node.widgets || []) {
                if (!w || !/^prompt_\d+$/.test(w.name || "")) continue;
                const box = w.inputEl?.closest?.('[data-part="widget-textarea"]');
                const skin = box?.__xhSlotSkin;
                if (skin) applySlotSkinLang(skin.ctl);
            }
        } catch (e) {}
        paintGearBtn(node);      // 齿轮的 title（收起/展开提示）
        paintStartBtn(node);     // ▶ 起跑 N（文字随语言）
        paintClearBtn(node);     // 清空/撤销：文字 + 底色 + title 一起刷
    } catch (e) {}
}

function migrateLegacyWidgetsValues(node, saved) {
    if (!node || !Array.isArray(node.widgets) || !saved) return false;
    const paramByName = {};
    const promptByName = {};
    for (const w of node.widgets) {
        if (!w) continue;
        if (PARAM_KEYS.indexOf(w.name) !== -1) paramByName[w.name] = w;
        else if (/^prompt_\d+$/.test(w.name || "")) promptByName[w.name] = w;
    }
    if (!Object.keys(paramByName).length && !Object.keys(promptByName).length) return false;

    const assign = (bag, key, val) => {
        const w = bag[key];
        if (w && val !== undefined) {
            try { w.value = val; return true; } catch (e) {}
        }
        return false;
    };

    // ① 按名字回填（顺序无关，最优解）
    const named = saved.widgets_values_named;
    if (named && typeof named === "object") {
        let hit = 0;
        for (const k of PARAM_KEYS) if (assign(paramByName, k, named[k])) hit++;
        for (let i = 0; i < MAX_SLOTS; i++) {
            if (assign(promptByName, `prompt_${i}`, named[`prompt_${i}`])) hit++;
        }
        //  2026-10-29：named 里**可能缺**新加的参数（v1 老档就没有 source / start_offset 等）
        //    ⇒ 它们保留着官方 positional 错位灌进来的空串 ⇒ 必须清洗一次。
        sanitizeParamTypes(node);
        if (hit) return true;
    }

    // ② 位置数组迁移
    //     关键：v3（[8参数,offset,32提示词]）和 v4（新四组顺序）的**类型模式完全一样**，
    //       光看类型认不出来 ⇒ 必须靠 `saved.properties.xh_cp_layout` 版本号区分。
    //    布局史：
    //      v1 [32提示词, 8参数]                长度40  wv[0]=字符串
    //      v2 [8参数, 32提示词]                长度40  wv[0]=数字
    //      v3 [8参数, offset, 32提示词]        长度41  wv[0]=数字 & wv[8]=数字
    //      v4 [数据源3, 起跑2, 循环3, 调试1, 32提示词]  ← 当前
    const wv = saved.widgets_values;
    if (!Array.isArray(wv) || wv.length < 33) {
        //  2026-10-29：连 positional 都不够长（v1 老档只有 38 项）⇒ 也走一次兜底清洗，
        //    否则官方错位灌进来的空串会留在 start_offset / source 上 ⇒ 后端校验直接拒绝执行。
        return sanitizeParamTypes(node);
    }

    const layoutVer = Number((saved.properties && saved.properties.xh_cp_layout) || 0);

    // v4：已经是最新布局 —— 前端按位置就赋对了，这里按名字再兜一遍（幂等）
    if (layoutVer === LAYOUT_VERSION) {
        for (let i = 0; i < PARAM_KEYS.length; i++) assign(paramByName, PARAM_KEYS[i], wv[i]);
        for (let i = 0; i < MAX_SLOTS; i++) assign(promptByName, `prompt_${i}`, wv[PARAM_KEYS.length + i]);
        sanitizeParamTypes(node);
        return true;
    }

    // v1：最老（提示词在前、参数在后）
    if (typeof wv[0] !== "number") {
        let moved = false;
        for (let i = 0; i < LEGACY_KEYS_V1_V2.length; i++) {
            if (assign(paramByName, LEGACY_KEYS_V1_V2[i], wv[32 + i])) moved = true;
        }
        for (let i = 0; i < MAX_SLOTS; i++) assign(promptByName, `prompt_${i}`, wv[i]);
        sanitizeParamTypes(node);
        return moved;
    }

    // v3：参数在前 + offset 在第 9 格（wv[8] 是数字，而 prompt_0 一定是字符串）
    if (wv.length >= 41 && typeof wv[8] === "number") {
        let moved = false;
        for (let i = 0; i < LEGACY_KEYS_V1_V2.length; i++) {
            if (assign(paramByName, LEGACY_KEYS_V1_V2[i], wv[i])) moved = true;
        }
        if (assign(paramByName, "start_offset", wv[8])) moved = true;
        for (let i = 0; i < MAX_SLOTS; i++) assign(promptByName, `prompt_${i}`, wv[9 + i]);
        sanitizeParamTypes(node);
        return moved;
    }

    // v2：参数在前、没有 offset
    let moved = false;
    for (let i = 0; i < LEGACY_KEYS_V1_V2.length; i++) {
        if (assign(paramByName, LEGACY_KEYS_V1_V2[i], wv[i])) moved = true;
    }
    for (let i = 0; i < MAX_SLOTS; i++) assign(promptByName, `prompt_${i}`, wv[8 + i]);
    sanitizeParamTypes(node);
    return moved;
}

/**
 *  参数类型兜底清洗（2026-10-29 用户报「start_offset 无法转换为 INT」血案）
 *
 * 背景（真实后端日志铁证）：
 *   Failed to convert an input value to a INT value: start_offset, , invalid literal for int() with base 10: ''
 *   Value not in list: source: '' not in ['文本框', '文件夹']
 *
 * 成因链：
 *   ① 老存档（v1 布局）的 `widgets_values_named` 里**没有** source / prompt_folder /
 *      start_offset / all_segments 这几个键（那时它们还不存在）；
 *   ② 官方读档 `namedValuesRestore` 默认**关**（LiteGraphGlobal.ts:378）⇒ 走 **positional**；
 *      positional 是「按 widgets 数组下标」灌值（official LGraphNode.ts:1265-1280），
 *      而 v1 存档的 positional 顺序 = [32提示词, 8参数]，与当前 widgets 数组顺序**完全错位**；
 *   ③ XiaoHei 的按名回填只修 named 里**有的**键 ⇒ 这 4 个参数保留官方错位灌进来的空串；
 *   ④ 空串不是合法 INT / 不是合法 COMBO 选项 ⇒ 后端 `validate_inputs` 直接拒绝执行。
 *
 *  修法：任何参数只要拿到「空串 / 类型不对 / 非法选项」，一律回落到**后端默认值**。
 *    这跟已有的 `sanitizeIntWidgets` 是同思路，但覆盖全部参数类型（含 COMBO / 隐藏参数）。
 *
 *  只清「非法值」，**不碰合法值** ⇒ 用户真正填的东西绝不会丢。
 */
const PARAM_DEFAULTS = {
    num_slots: DEFAULT_SLOTS,
    source: "文本框",
    prompt_folder: "",
    start_index: 0,
    start_offset: 0,
    loop: false,
    follow_loop_turn: true,
    all_segments: false,
    restart_index: 0,
};
/** COMBO 参数的合法选项（与后端 INPUT_TYPES 一致）。 */
const PARAM_COMBO_OPTIONS = {
    source: ["文本框", "文件夹"],
};

/** 把非法/缺失的参数值回落到默认值（走家族通用实现，见 web/xh_ui_kit.js）。 */
function sanitizeParamTypes(node) {
    return xhSanitizeWidgetTypes(node, PARAM_DEFAULTS, PARAM_COMBO_OPTIONS);
}
//  家族登记表里也有一份同样的默认值（XH_TYPE_DEFAULTS.XH_ChainPromptSelector），
//    两处必须一致 —— 审计脚本 xh_type_audit.py 会对账，改一处必须同步另一处。

/** 工具条右侧摘要「共 N 段 · X 字」。
 *  段数 = 节点当前真实有几个提示词槽（跟「框数」参数同步），字数 = 所有槽字符数合计。
 *  ⚠️ 必须走 cpBrake：commitSlotValue 每敲一个字符都会调一次，120ms 内合并成一帧，
 *     否则打字时每帧都写一次 textContent ⇒ 又喂出 childList ⇒ 又是「啪啪闪」。
 *  ⚠️ 写完立刻 takeRecords：本函数是文本写入方，也是 observer 的被监听方，
 *     不自吞记录就等于自己给自己点火（跟 paintSlotBadges 末尾同一套防空转手法）。 */
/** 真正重算摘要并写入（**无刹车**，幂等：值没变不写）。给「状态必须立刻反映」的路径用。 */
/** 取摘要格里的两段：模式 pill + 文字。任一缺失就返回 null（尚未建好）。 */
function _cpSumParts(node) {
    const el = node && node._xh_cp_sum_el;
    if (!el) return null;
    const pill = el.querySelector(".__xh_cp_pill");
    const txt = el.querySelector(".__xh_cp_sumtxt");
    if (!pill || !txt) return null;
    return { el, pill, txt };
}

/** 写文字：值没变就不写。同值赋 textContent 也会清空重建子节点 ⇒ 回喂 MutationObserver ⇒ 闪。 */
function _cpSetText(el, v) {
    if (!el) return;
    const sv = String(v == null ? "" : v);
    if (el.textContent !== sv) el.textContent = sv;
}

function renderToolbarSummary(node) {
    const parts = _cpSumParts(node);
    if (!parts) return;
    const folder = cpIsFolderMode(node);

    //  ① 模式 pill：短句 + title 全句（窄节点装不下全句，硬装会把摘要挤成省略号）
    _cpSetText(parts.pill, folder ? pack().modeFolder : pack().modeText);
    const full = folder ? pack().modeFolderFull : pack().modeTextFull;
    if (parts.pill.title !== full) parts.pill.title = full;

    //  ② 右半段：运行态 > 文件夹口径 > 文本框口径（三选一，优先级不变）
    const run = node._xh_cp_running;
    let txt = "", color = "";
    if (run) {
        //  段号来自后端推送（nodes.py::_push_progress），不是前端猜的 —— 空框跳过、
        //  文件夹排序、起跑偏移、循环轮次这些都由后端算完才告诉我们。
        txt = run.batch
            ? (pack().runBatch || ((t) => `批量输出 共 ${t} 段`))(run.total)
            : (pack().runSeg || ((i, t) => `正在跑 第 ${i}/${t} 段`))(run.index, run.total);
        //  ⚠️ 运行态的字色**不写在 inline**：摘要格有一条 `color:TX_INFO !important` 的
        //     信息层规则（见 CSS），!important 压得过 inline ⇒ 原来写的主色从来没生效过
        //     （真机实测：color 一直是 0.679 灰）。改由 `.xh-cp-sum-run` 在 CSS 里写
        //     `--foreground !important`：主色不当字色（深预设 1.7~2.6:1 会糊），
        //     状态重量交给字重 600 + 转环，字永远走前景色 ⇒ 六套预设通吃。
        color = "";
    } else if (folder) {
        //  🔴 文件夹模式的段数 = 目录里的文件数，跟「框数」毫无关系。
        const n = (node._xh_cp_order || []).length;
        txt = n ? pack().sumFolderLinked(n) : pack().sumFolderIdle;
    } else {

        //  🔴 段数**绝不能**数 widgets 里有几个 prompt_N —— 后端硬声明了 prompt_0…prompt_31，
        //     那样会写「共 32 段」（真机实测踩到）。真正生效的是「框数」参数的值。
        let span = 0;
        for (const w of (node.widgets || [])) {
            if (w && w.name === "num_slots") { span = Math.round(Number(w.value)) || 0; break; }
        }
        let all = 0;
        for (const w of (node.widgets || [])) if (w && isPromptName(w.name)) all++;
        if (!(span > 0)) span = all;
        span = Math.min(span, all);

        let chars = 0;
        for (const w of (node.widgets || [])) {
            if (!w || !isPromptName(w.name)) continue;
            if (promptIndexOf(w) >= span) continue;       // 超出「框数」的槽不算
            chars += String(w.value ?? "").length;
        }
        txt = pack().slotSummary(span, chars);
    }
    _cpSetText(parts.txt, txt);
    //  运行态用主色，其它情况交还给 muted（清空内联让 CSS 继承摘要格的字色）
    if (parts.txt.style.color !== color) parts.txt.style.color = color;

    /*  2026-12-13 用户：「正在跑的时候没有动态呀」。原来是纯文字 + 一个静止的 ●，
     *  跑了 5 段全程一动不动（文件夹模式没有段号徽章，连那圈呼吸光环也吃不到）。
     *  定案 = 家族动效词汇里的【匀速长转】：行首换成 9px 的环（留 90° 缺口）1.3s 匀速转，
     *    另加「换段弹一次」（0.62s，一次性，复用徽章那颗 pop）—— 转=还在跑，弹=又进了一段。
     *  ⛔ 不叠「扫光/呼吸」：同屏只许一个常驻动效，转环已经是干活中的最强信号。 */
    const running = !!run;
    if (parts.txt.classList.contains("xh-cp-sum-run") !== running) {
        parts.txt.classList.toggle("xh-cp-sum-run", running);
        //  运行态把「文本框/文件夹」pill 收起来（跟「已关联 N 段」让位同一套理由）：
        //  摘要格只有 ~137px，pill(~40) + 转环(9) + 「正在跑 第 2/5 段」一定截断成
        //  「第 2/5 …」——真机截图实测「段」被吃掉。运行中模式信息是冗余的：
        //  下面那排「文本框 / 文件夹」按钮本身亮着，pill 让位不丢信息。
        parts.el.classList.toggle("xh-cp-run", running);
    }
    if (running) {
        //  换段才弹：同一段反复重排（resize / 打字 / 轮询自愈）不重放
        const segKey = run.batch ? -1 : (Number(run.index) || 0);
        if (node._xh_cp_run_seg !== segKey) {
            node._xh_cp_run_seg = segKey;
            parts.txt.classList.remove("xh-cp-sum-pop");
            try { void parts.txt.offsetWidth; } catch (e) {}   // 强制 reflow 才能重放同一动画
            parts.txt.classList.add("xh-cp-sum-pop");
            clearTimeout(node._xh_cp_pop_timer);
            node._xh_cp_pop_timer = setTimeout(() => {
                try { parts.txt.classList.remove("xh-cp-sum-pop"); } catch (e) {}
            }, 900);
        }
    } else {
        node._xh_cp_run_seg = undefined;
    }

    /*  2026-12-12（用户：文件夹模式关联后「已关联 N 段」这几个字太暗淡，要凸显）
     *  为什么不是单纯「加亮」：这一格是**信息层**，只提亮字色最多从 6.4:1 到 12:1，
     *    在 10px 小字上观感只强一档，而且和旁边的「文件夹」pill 还是同一档视觉重量。
     *  定案 = **状态胶囊**（connected badge），四件事一起上：
     *    ① 主色 15% 淡底 + 40% 主色内描边 ⇒ 在槽里浮出一格，属于"颜色只在底和描边上"；
     *    ② 字走 --foreground + 700 ⇒ 12~14:1，换任何预设都不糊；
     *    ③ 行首 5px 主色实心圆点 + 2px 淡光晕 ⇒ 绿色状态灯语义（已连接），不加字也看得懂；
     *    ④ 关联成功那一刻圆点整块弹一次（0.62s，一次性，**不循环**），
     *       与家族「间歇扫光」同口径：事件一次，不常驻。
     *  ⛔ 未关联（未关联）保持灰字、无底无边 —— 没内容就不该抢眼。
     *  ⛔ 运行态让位给「正在跑 第 i/N 段」，不挂徽章（同屏两个强状态会打架）。 */
    const folderN = folder ? (node._xh_cp_order || []).length : 0;
    const linked = !!folderN && !run;
    if (parts.txt.classList.contains("xh-cp-sum-linked") !== linked) {
        parts.txt.classList.toggle("xh-cp-sum-linked", linked);
        //  同一时刻把「文件夹」pill 收起（宽度不够，见 ensureCpCapsuleStyle 里的注释）
        parts.el.classList.toggle("xh-cp-linked", linked);
    }
    if (linked) {
        //  只在 0 → N 的跃迁上弹一次；同一个 N 反复重排（打字、resize）不重放。
        const prev = node._xh_cp_linked_n || 0;
        if (prev !== folderN) {
            parts.txt.classList.remove("xh-cp-sum-pop");
            try { void parts.txt.offsetWidth; } catch (e) {}   // 强制 reflow 才能重放同一动画
            parts.txt.classList.add("xh-cp-sum-pop");
            clearTimeout(node._xh_cp_pop_timer);
            node._xh_cp_pop_timer = setTimeout(() => {
                try { parts.txt.classList.remove("xh-cp-sum-pop"); } catch (e) {}
            }, 900);
        }
    } else if (!running) {
        //  ⚠️ 必须带 !running：运行态刚在上面给换段加过 pop，这里若无条件 remove，
        //     同一次调用就把它自己擦掉（真机实测：换段后 class 里没有 xh-cp-sum-pop）。
        parts.txt.classList.remove("xh-cp-sum-pop");
    }
    node._xh_cp_linked_n = linked ? folderN : 0;
    try { node._xh_badge_observer?.takeRecords?.(); } catch (e) {}
}

/** 高频路径入口（逐字符输入）：带 120ms 刹车，避免每个按键都重算。
 *  🔴 注意：**状态切换**（切数据源模式、扫描完目录）不许走这个 —— 实测会被刹车吞掉
 *     （刹车只保证「120ms 内最多一次」，被挡那次的补跑并不总能落到正确的时机），
 *     于是摘要会停在旧口径（真机：切到文件夹后还写着「共 N 段 · M 字」）。
 *     那种场景直接调 renderToolbarSummary。
 */
function updateToolbarSummary(node) {
    if (!node || !node._xh_cp_sum_el) return;
    if (!cpBrake(node, "_xh_cp_sum_at", 120, () => updateToolbarSummary(node))) return;
    renderToolbarSummary(node);
}

/**
 * 2026-12-12 用户拍板第二档：整条工具条做成「胶囊槽」，与下面「文本框 / 文件夹」同构。
 *
 * 为什么改（真机采样，不是凭感觉）：
 *   参数区面板 = #313235，而 kit 的中性键底色取的是**画布色** #171718 ⇒ 比面板暗一档，
 *   读起来是「在面板上抠了两个洞」；折叠键又反过来是白键 #E8E8E8 ⇒ 像贴了张白纸。
 *   一排三颗：白纸 + 两个洞，与下面「槽底 + 淡染」的两格开关完全是两套语言。
 *
 * 改法（槽 + 平格 + 只有激活才染色）：
 *   槽   = var(--secondary) 凹一档，1px 描边，圆角 10（与两格开关同半径）
 *   格   = 透明底 / 透明边 / 圆角 7 / 灰字；hover 才淡染一档
 *   激活 = 淡主色底 + 主色字 + inset 主色描边（参数展开 / 起跑>1 / 可撤销）
 *   ⛔ 只作用于本节点：class 只加在本节点的 bar 上，kit 的全局按钮样式一个都没改。
 */
function ensureCpCapsuleStyle() {
    if (typeof document === "undefined" || document.getElementById("xh-cp-capsule-css")) return;
    const DANGER = BAR_COLORS.DANGER_BG;   // 家族语义红，⛔ 别在 CSS 里另造一个红
    //  2026-12-12（用户拍板「亮一些」）：槽内字色的**唯一真源**，两处都从这两个常量来，
    //    ⛔ 别在下面或 paintModeSwitch 里另写一份色值。
    //    实测（深色槽底 #262729）：官方 --muted-foreground #8a8a8a 只有 4.33:1，
    //    12px/11px 小字肉眼就是"灰扑扑的暗"；混 58% 前景 → #cecece ≈ 9.4:1。
    const TX_BTN = `color-mix(in srgb,var(--muted-foreground,#8a8a8a) 42%,var(--foreground,#fff))`;
    const TX_INFO = `color-mix(in srgb,var(--muted-foreground,#8a8a8a) 70%,var(--foreground,#fff))`;
    const st = document.createElement("style");
    st.id = "xh-cp-capsule-css";
    st.textContent = `
.__xh_cp_bar{
  background:var(--secondary,#262729)!important;
  border:1px solid color-mix(in srgb,var(--border,#494a50) 62%,transparent)!important;
  border-radius:10px!important;padding:1px 3px!important;gap:3px!important;
  flex-wrap:nowrap!important;
}
.__xh_cp_bar>button{
  height:22px!important;min-width:24px!important;padding:0 6px!important;
  border-radius:7px!important;border-color:transparent!important;
  background:transparent!important;box-shadow:none!important;
  color:${TX_BTN}!important;
  font-weight:500!important;filter:none!important;
}
.__xh_cp_bar>button:hover{
  background:color-mix(in srgb,var(--foreground,#fff) 7%,transparent)!important;
  color:var(--foreground,#fff)!important;filter:none!important;
}
/*  2026-12-12 用户拍板「亮一些」（档 A）：选中格不用主色当字色。
 *  🔴 为什么：主色字在 16% 淡底上的对比度实测 —— 松绿 2.56 / 藏青 1.94 / 石墨 1.80 /
 *    勃艮第 1.72 / 鸢尾紫 2.26（只有 QQ蓝 4.90 勉强过），用户原话「我都不敢给这个节点
 *    换颜色了，它会让这个字更看不清」。⇒ 颜色只留在「底 + 内描边」，字一律走前景色，
 *    换任何预设都是 12.8~14:1。⛔ 以后别再把 --xh-primary 写进这里的 color。 */
.__xh_cp_bar>button.xh-cp-on{
  background:color-mix(in srgb,var(--xh-primary,#2E7D5D) 16%,transparent)!important;
  color:var(--foreground,#fff)!important;
  box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--xh-primary,#2E7D5D) 46%,transparent)!important;
}
.__xh_cp_bar>button.xh-cp-on:hover{
  background:color-mix(in srgb,var(--xh-primary,#2E7D5D) 26%,transparent)!important;
}
.__xh_cp_bar>button.xh-cp-danger:hover{
  background:color-mix(in srgb,${DANGER} 18%,transparent)!important;
  color:color-mix(in srgb,${DANGER} 62%,var(--foreground,#fff))!important;
}
.__xh_cp_bar .__xh_cp_pill{
  border-radius:5px!important;background:transparent!important;
  border-color:color-mix(in srgb,var(--border,#494a50) 90%,transparent)!important;
  color:${TX_BTN}!important;
}
/*  摘要 = 信息层，刻意比按钮（操作层）再暗一档 ⇒ 阶梯：摘要 < 按钮 < 激活。
 *  ⛔ 必须 !important：__xh_cp_sumtxt 的颜色是内联写的（见 addDomToolbar）。 */
.__xh_cp_bar .__xh_cp_sumtxt{ color:${TX_INFO}!important; }
/*  2026-12-12 文件夹「已关联 N 段」= 状态胶囊（用户：这几个字太暗淡，要凸显）。
 *  只改「已关联」这一态；「未关联」照旧灰字，无底无边。
 *  颜色依旧只出现在「底 + 内描边 + 圆点」，字永远走前景色 ⇒ 六套预设通吃。 */
.__xh_cp_bar .__xh_cp_sumtxt.xh-cp-sum-linked{
  color:var(--foreground,#fff)!important;
  font-weight:700!important;
  font-size:10.5px!important;
  letter-spacing:.2px;
  height:16px;line-height:16px;
  padding:0 5px;
  border-radius:5px;
  background:color-mix(in srgb,var(--xh-primary,#2E7D5D) 15%,transparent)!important;
  box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--xh-primary,#2E7D5D) 40%,transparent);
}
.__xh_cp_bar .__xh_cp_sumtxt.xh-cp-sum-linked::before{
  content:"";display:inline-block;width:5px;height:5px;border-radius:50%;
  margin-right:4px;vertical-align:1px;
  background:color-mix(in srgb,var(--xh-primary,#2E7D5D) 90%,var(--foreground,#fff));
  box-shadow:0 0 0 2px color-mix(in srgb,var(--xh-primary,#2E7D5D) 16%,transparent);
  animation:xh-cp-dot-breathe 2.6s ease-in-out infinite;
}
/*  圆点呼吸 = 家族「整框呼吸」的微型版：只动 box-shadow 两档，2.6s，缓入缓出。
 *  为什么允许它常驻（别的动效都要求「事件一次」）：它只有 5px，是**状态灯**语义，
 *  同屏唯一（pill 在这一态已让位），不跟任何动效打架；慢到 2.6s 才不会有心跳感。 */
/*  2026-12-13 运行态（用户：正在跑的时候没有动态）——【匀速长转】的转环：
 *  9px 的环，conic-gradient 画满 270° ⇒ 留 90° 缺口，肉眼才看得出「在转」；
 *  中间用 radial-gradient 蒙版挖空成环（border 画不出缺口，必须渐变 + mask）。
 *  display:inline-block 是刻意的：inline 元素吃不到 transform（弹一下就没效果），
 *  而 inline-block 仍然保留 text-overflow:ellipsis（窄节点上照旧省略成「正在跑 第 2/…」）。 */
.__xh_cp_bar .__xh_cp_sumtxt.xh-cp-sum-run{
  display:inline-block;max-width:100%;
  /*  必须 !important：上面那条信息层规则带 !important（!important 压得过 inline），
   *  不写这条，运行态的字就永远停在 0.679 的灰上（真机实测过）。 */
  color:var(--foreground,#fff)!important;
  font-weight:600!important;
}
.__xh_cp_bar .__xh_cp_sumtxt.xh-cp-sum-run::before{
  content:"";display:inline-block;flex:none;
  width:9px;height:9px;margin-right:5px;vertical-align:-1px;border-radius:50%;
  background:conic-gradient(from 0deg,
    var(--xh-primary,#2E7D5D) 0deg 270deg,
    transparent 270deg 360deg);
  -webkit-mask:radial-gradient(circle at 50% 50%, transparent 0 2.3px, #000 2.6px);
  mask:radial-gradient(circle at 50% 50%, transparent 0 2.3px, #000 2.6px);
  animation:xh-cp-run-spin 1.3s linear infinite;
}
@keyframes xh-cp-run-spin{
  from{transform:rotate(0deg);}
  to  {transform:rotate(360deg);}
}
/*  运行中「调用顺序」里正在跑的那一行（见 paintRunningLine）：
 *  只动颜色（主色淡底 + 40% 内描边 + 前景白），⛔ 不挂动画 —— 变化靠「每段往下跳一行」。
 *  padding/margin 一正一负 ⇒ 点亮时文字横向位置不变，不会「闪一下跳位」。 */
.__xh_cp_runline{
  background:color-mix(in srgb,var(--xh-primary,#2E7D5D) 16%,transparent)!important;
  box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--xh-primary,#2E7D5D) 40%,transparent);
  border-radius:4px;
  color:var(--foreground,#fff)!important;
  font-weight:600;
  padding:0 3px;margin:0 -3px;
}
@keyframes xh-cp-dot-breathe{
  0%,100%{box-shadow:0 0 0 2px color-mix(in srgb,var(--xh-primary,#2E7D5D) 16%,transparent);}
  50%    {box-shadow:0 0 0 3.5px color-mix(in srgb,var(--xh-primary,#2E7D5D) 26%,transparent);}
}
@keyframes xh-cp-sum-pop{
  0%{transform:scale(1);}
  34%{transform:scale(1.085);}
  68%{transform:scale(.995);}
  100%{transform:scale(1);}
}
.__xh_cp_bar .__xh_cp_sumtxt.xh-cp-sum-pop{animation:xh-cp-sum-pop .62s cubic-bezier(.22,1,.36,1) 1;}
/*  关联后让位：节点默认宽只有 270，工具条里齿轮 + 起跑 + 清已经吃掉一半，
 *  剩给摘要的只有 ~107px；「文件夹」pill(~40) + 徽章(需 74) 一定截断（真机实测
 *  scrollW 74 / clientW 57 = 「段」被吃掉）。
 *  ⇒ 已关联时 pill 让出位置：这两块本来就是同一件事的两种说法（文件夹模式 / 已关联 N 段），
 *    徽章信息更全，模式还有下面那格「文件夹」亮着，不丢信息。
 *    视觉上正好读成「pill 变身成徽章」，跟 0→N 那一下弹动同一个时机。 */
.__xh_cp_bar .__xh_cp_sum.xh-cp-linked>.__xh_cp_pill{display:none!important;}
/*  运行态同样让位（宽度预算见 renderToolbarSummary 的注释）：模式 pill 收起后，
 *  「正在跑 第 i/N 段」才装得下最后那个「段」字。 */
.__xh_cp_bar .__xh_cp_sum.xh-cp-run>.__xh_cp_pill{display:none!important;}
@media (prefers-reduced-motion:reduce){
  .__xh_cp_bar>button{transition:none!important;}
  .__xh_cp_bar .__xh_cp_sumtxt.xh-cp-sum-pop{animation:none!important;}
  .__xh_cp_bar .__xh_cp_sumtxt.xh-cp-sum-linked::before{animation:none!important;}
  /*  转环也停：但缺口还在 ⇒ 读成「一圈留了个口的环」而不是「卡住的实心点」 */
  .__xh_cp_bar .__xh_cp_sumtxt.xh-cp-sum-run::before{animation:none!important;}
}
`;
    document.head.appendChild(st);
}

// ---------------------------------------------------------------- 工具栏（单行横排：齿轮 · ▶ 起跑 · 摘要 · 清）
// 按钮由 makeXHToolbar 合成【一个】DOM widget（家族唯一实现，见 web/xh_ui_kit.js），
// 行高再锁 28px。2026-10-19 起：工具条下面直接接 8 个参数（可用  收起），再下面是提示词框（沉底、吸收多余空间）。
function addDomToolbar(node) {
    if (node._xh_cp_toolbar) return;
    if (typeof node.addDOMWidget !== "function") return;

    if (!node._xh_cp_gear_btn) node._xh_cp_gear_btn = createGearBtn(node);
    if (!node._xh_cp_start_btn) node._xh_cp_start_btn = createStartBtn(node);
    if (!node._xh_cp_clear_btn) node._xh_cp_clear_btn = createClearBtn(node);

    // 标准工具条（中/EN + 齿轮）—— 家族唯一实现，额外挂：
    //     齿轮(收参数) · ▶ 起跑段 ·  清空
    //  2026-12-12 用户拍板删「 文件夹」大按钮：切「文件夹模式」由「数据来源」下拉负责，
    //    那颗按钮只是重复入口。选目录改为「文件夹路径」行右侧 20px 小图标，
    //    回车/失焦自动扫描（见 bindFolderAutoScan / createPathPickIcon）。
    //    顺序刻意把**破坏性最强**的「清空」放最右，减少误点。
    //  2026-12-12：删掉「复制全部」那颗 —— 每段框右上角已有「复制这一段」，
    //    而它当初存在的理由是「清空前把内容抄一份到剪贴板」，可清空本来就有内部备份 + 撤销，
    //    这层保险完全多余（用户拍板：没用，删）。
    //  2026-10-20 齿轮统一：** 排工具条最左**（prependNodes），家族 4 个齿轮节点一致
    const { bar, widget } = makeXHToolbar(node, {
        widgetName: "xh_cp_toolbar",
        prependNodes: [
            node._xh_cp_gear_btn,
        ],
        appendNodes: [
            node._xh_cp_start_btn,
            node._xh_cp_clear_btn,
        ],
    });
    //  2026-12-12 胶囊槽：把这一排整体做成一个凹槽（与下面两格开关同构），
    //    按钮退成槽内的「平格」，只有激活态才淡主色。样式全在本节点 CSS 里，kit 不动。
    try {
        bar.classList.add("__xh_cp_bar");
        ensureCpCapsuleStyle();
    } catch (e) {}

    // 锁定工具栏行高（28px，与 kit 一致）：
    //  2026-10-14 修正 —— 之前写 `{minHeight:30,maxHeight:30}` 只在**画布模式**有效；
    //    Vue Nodes 的行高只看 `hasLayoutSize = !!computeLayoutSize`，DOM widget 基类自带它，
    //    照旧是 auto 行 → 吃空白。必须连 computeLayoutSize 一起撤（见 lockDomWidgetHeight）。
    lockDomWidgetHeight(widget, 28);

    //  2026-12-12 数据来源分段开关（用户拍板）：「文本框 | 文件夹」两格常驻在工具条正下方。
    //    为什么不塞进工具条：那行只有 28px，已经放了齿轮 + 起跑 + 摘要 + 清，
    //    再塞两格按钮会把摘要挤成省略号（节点默认宽只有 270）。
    //    开关的 ★ 状态由 cpIsFolderMode 决定，点它 = 写 source 值 + 走既有显隐链路（后端零改动）。
    if (!node._xh_cp_mode_el) {
        const el = makeModeSwitch(node);
        node._xh_cp_mode_el = el;
        try {
            const mw = node.addDOMWidget("xh_cp_mode", "custom", el, {
                serialize: false,
                hideOnZoom: false,
                getMinHeight: () => 26,
            });
            node._xh_cp_mode_widget = mw;
            // 同工具条的序列化加固：新前端不认 options.serialize=false，
            // 会把空值写进 widgets_values 让后面的值整体错位（见 makeXHToolbar 注释）。
            try {
                if (mw) {
                    mw.serialize = false;
                    if (mw.options) mw.options.serialize = false;
                    mw.serializeValue = () => undefined;
                }
            } catch (e) {}
            lockDomWidgetHeight(mw, 26);
            //  顺序 = widgets 数组顺序：先 unshift 开关（跑到最前），再 unshift 工具条（压回第一）
            //  ⇒ 最终 [工具条, 开关, …参数…]，开关稳稳贴在工具条下一行。
            pinWidgetToTop(node, mw);
            pinWidgetToTop(node, widget);
        } catch (e) {
            console.warn("[XiaoHei-ChainPrompt] 模式开关挂载失败:", e);
        }
        try { paintModeSwitch(node); } catch (e) {}
    }
    //  2026-12-12 工具条右侧那片空白的处置：
    //    以前四颗按钮全左对齐，右边空半行，「清」又紧贴着「起跑」。
    //    现在 ① 摘要 span 用 `flex:1 1 0` 吃掉全部中间空间 ⇒ 「清」被自然挤到最右端
    //        （离「起跑」最远 = 破坏性操作不易误点，跟框内「清除」排法一致）；
    //         ② 空白处显示实时摘要「共 N 段 · X 字」，不逐段数也知道装了多少。
    //    ⚠️ 摘要必须 `min-width:0 + overflow:hidden + nowrap`：工具条是 flex-wrap + 固定 28px
    //       高 + overflow:hidden，一旦换行就会被裁掉半截（比省略号难看）。
    if (!node._xh_cp_sum_el) {
        //  🔴 2026-12-12 用户要「一眼看出现在是文本框还是文件夹模式，字四周有一圈光跑一圈」。
        //    这一格原来是纯文字摘要（text-align:right），现在改成 flex 两段：
        //      [模式 pill：带间歇描边流光] + [摘要文字]
        //    ⛔ 之后**不许**再对 sum 写 textContent —— 那会把 pill 和文字一起清掉，
        //       只会剩下纯文本，流光标签当场消失（这个文件的 .textContent 坑踩过三次了）。
        const sum = document.createElement("span");
        sum.className = "__xh_cp_sum";
        sum.__xhSlotOwn = true;
        sum.style.cssText =
            "flex:1 1 0;min-width:0;overflow:hidden;display:flex;align-items:center;" +
            "justify-content:flex-end;gap:5px;padding:0 2px;" +
            "font-family:var(--font-sans,ui-sans-serif,system-ui,sans-serif);" +
            "font-size:10px;line-height:1;" +
            "font-variant-numeric:tabular-nums;";

        const pill = document.createElement("span");
        pill.className = "__xh_cp_pill";
        pill.__xhSlotOwn = true;
        //  流光本体是 ::after（见 ensureSlotSkinStyle 的 xh-cp-sweep），这里只管盒子 + 静态描边。
        //  pointer-events:auto —— 目的只有一个：让 title 里的全句提示能 hover 出来；
        //    它底下没有可点元素（摘要区在「清」左边、按钮右边），不会挡操作。
        pill.style.cssText =
            "display:inline-flex;align-items:center;flex:none;position:relative;" +
            "box-sizing:border-box;height:17px;min-height:17px;padding:0 5px;border-radius:4px;" +
            "white-space:nowrap;border:1px solid color-mix(in srgb,var(--xh-primary,#E8A33C) 28%,transparent);" +
            "background:color-mix(in srgb,var(--xh-primary,#E8A33C) 12%,transparent);" +
            "color:var(--xh-primary,#E8A33C);font-size:9.5px;line-height:1;" +
            "pointer-events:auto;";

        const sumTxt = document.createElement("span");
        sumTxt.className = "__xh_cp_sumtxt";
        sumTxt.__xhSlotOwn = true;
        sumTxt.style.cssText =
            "min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" +
            "color:var(--muted-foreground,#8a8a8a);font-variant-numeric:tabular-nums;";

        sum.append(pill, sumTxt);
        node._xh_cp_sum_el = sum;
        if (node._xh_cp_clear_btn) {
            try { node._xh_cp_clear_btn.style.marginLeft = "0px"; } catch (e) {}
            bar.insertBefore(sum, node._xh_cp_clear_btn);   // 摘要排在「清」左边
        } else {
            bar.appendChild(sum);
        }
        try { renderToolbarSummary(node); } catch (e) {}
    }

    //  2026-10-19 调用顺序预览：文件夹模式下节点实际出图顺序，与资源管理器对照核对
    //  2026-10-19（晚）第二版 —— 无头浏览器真机实锤：Vue 前端 widget 网格的行轨道是
    //    `min-content auto min-content`，预览行 = min-content = 内容自身高度，
    //    「返回像素值」对 Vue 行高**完全无效**（getMinHeight 只喂 computeSize，不喂网格），
    //    拖大节点多出的高度全灌进 auto 行和底部 ⇒ 用户看到的「框列满、节点底留大空白」。
    //     真解法：把最后一行轨道改写成 `minmax(0,1fr)` —— 预览行吃掉节点全部剩余高度，
    //    内容超出就框内滚动。已在真机验证：800→538 / 1000→718 / 420→196 且 scrollable，
    //    且 Vue 不会改写我们写的 inline gridTemplateRows。computeSize 返回固定估值兜底
    //    （legacy 画布模式走旧公式，见 applyCpFillCss 失败分支）。
    if (!node._xh_cp_order_el) {
        const pe = document.createElement("div");
        //  2026-12-12 配色统一：这里原先写死蓝色（#bcd / rgba(58,123,213) / rgba(120,170,255)），
        //    是全家族唯一一处「不跟主题预设」的界面 —— 切到松绿 / 藏青 / 鸢尾紫时那块蓝格外突兀。
        //    现在底色 = 主题主色 10%、描边 26%（color-mix 自动跟随明暗与色相），字色走官方 muted。
        pe.style.cssText =
            "font-size:10px;line-height:1.35;color:var(--muted-foreground,#a6a2a1);" +
            "background:color-mix(in srgb, var(--xh-primary,#E8A33C) 10%, transparent);" +
            "border:1px solid color-mix(in srgb, var(--xh-primary,#E8A33C) 26%, transparent);" +
            "border-radius:4px;padding:3px 6px;" +
            "box-sizing:border-box;overflow:auto;white-space:normal;";
        node._xh_cp_order_el = pe;
        const pw = node.addDOMWidget("xh_cp_order", "custom", pe, { serialize: false });
        try { pw.serializeValue = () => undefined; } catch (e) {}
        lockDomWidgetHeight(pw, () => {
            //  🔴🔴 2026-12-12「节点抽搐、一直闪」的真凶（用户连报两次）：
            //    这里以前第一句是 `applyCpFillCss(node, pe)` —— 而 computeSize 是**前端每次布局
            //    都会调用**的测量函数（Nodes 2.0 一帧能调好几次）。在测量函数里改一堆内联样式
            //    ⇒ 样式变 ⇒ 浏览器重排 ⇒ 前端再调 computeSize ⇒ 再改样式 …… **逐帧自激**。
            //    无头环境渲染稀疏、rAF 被限流，所以测不出来；真机上就是肉眼可见的抽搐。
            //    ⇒ 测量函数必须**纯**：只读标记、只返回数字，绝不碰 DOM / 样式。
            //      样式应用交给 scheduleCpGridFix 的多时机 + onResize（那才是"用户动了才跑"）。
            if (!pe._xh_cp_max_h) {
                pe._xh_cp_max_h = 1;
                try {
                    pe.style.maxHeight = "120px";
                    pe.style.height = "";
                } catch (e) {}
            }
            return node._xh_cp_fill_css ? 150 : 120;
        });
        renderCpOrderPreview(node);
        //  2026-10-29：网格建好后掐死 auto 行 + 钉住节点高度（Nodes 2.0 巨长修复）
        scheduleCpGridFix(node, pe);
    }

    node._xh_cp_toolbar = bar;

    // 恢复 / 应用参数折叠状态（默认收起；存在 node.properties，不占 widgets_values）
    try { setParamsCollapsed(node, paramsCollapsed(node)); } catch (e) {}
}

/** 把节点高度收缩到内容实际高度（消掉底部大空白；只收缩不放大）。
 *   2026-10-01 修复（用户反馈：改框数会把手动拖大的节点缩回原形）：
 *     ① **一旦用户手动拖拽过尺寸（onResize 且非本程序触发），就永久不再自动动它** —— 尺寸归用户；
 *     ② **只改高度，绝不碰宽度**；
 *     ③ 打开工作流（onConfigure）**根本不调用本函数**，一律尊重存档里的尺寸。 */
//  2026-10-29 尺寸铁律（家族定案，见 xh_audio_load.js / xh_video_load.js 的 docstring，
//    前端 1.55.14 源码级确认）：
//      · **Nodes 2.0（Vue）模式：DOM 才是尺寸唯一真源，绝不能自己 setSize** ——
//        自己 setSize 会和 DOM 回写互相喂 ⇒ **增长环**（用户实测：节点自己在变长）。
//      · **老画布模式**：官方自己在 _arrangeWidgets 里 setSize，我们照做。
// 所以本节点所有「自己改 node.size」的动作，一律只在老画布模式下生效。
function isVueMode() {
    try { return !!window.LiteGraph?.vueNodesMode; } catch (e) { return false; }
}

/** @param {boolean} [forceFit] 切数据源模式专用：绕过「用户拖过就不动」的护栏。
 *  理由：文本框 ↔ 文件夹是**结构性**变化（32 个框 ↔ 一块面板），内容高度差 300~500px，
 *  不跟着收就会像 2026-12-12 用户截图那样：一个 875px 高的节点里塞 5 行预览，
 *  上下各空一大片。只改高度、只在这一刻强制；平时（打字、改框数）依旧一寸不动。 */
function compactNodeSize(node, forceFit) {
    if (!node) return;
    if (node._xh_cp_user_resized && !forceFit) return;  // 用户调过 → 一个像素都不动
    //  🔴 2026-12-12 修「收起参数后节点高度不回收、下面留一大片空白」：
    //    原来第一行是 `if (isVueMode()) return;` —— Vue 模式下这个函数整个是空操作，
    //    所以收起 8 行参数后 DOM 变矮了、`node.size` 还停在旧高度，底部就是一块纯黑。
    //    Vue 的高度只能由 node.size 驱动（DOM 只是结果），所以这里直接按 computeSize() 钉回去：
    //      · 改 size 期间挂 `_xh_cp_auto_sizing` 上锁，否则 onResize 会把它当「用户拖过」，
    //        从此这台节点再也不许自动收缩（3916 行那个判据）。
    //      · 连改两档延时：展开/收起会引发 Vue 重渲染，computeSize 要等 widget 的 hidden 落定。
    //      · 旧护栏 `pinned !== curH` 在这里**不能用**：上一轮增长环可能已经把高度抬高了，
    //        那样会被误判成「用户拖过」而永远不缩 —— 改成钉完就校准 pinnedH。
    if (isVueMode()) {
        const force = () => {
            try {
                if (node._xh_cp_user_resized && !forceFit) return;
                const cs = node.computeSize ? node.computeSize() : null;
                if (!cs || !isSizeLike(cs) || cs[1] <= 40) return;
                const target = Math.round(cs[1]);
                if (Math.round(node.size[1]) !== target) {
                    node._xh_cp_auto_sizing = true;
                    node.size[1] = target;
                    node._xh_cp_auto_sizing = false;
                    node.setDirtyCanvas?.(true, true);
                    node.graph?.setDirtyCanvas?.(true, true);
                }
                node._xh_cp_pinnedH = target;
            } catch (e) {}
        };
        force();
        setTimeout(force, 220);
        setTimeout(force, 560);
        return;
    }
    const fix = () => {
        try {
            if (node._xh_cp_user_resized && !forceFit) return;
            const cs = node.computeSize ? node.computeSize() : null;
            if (cs && isSizeLike(node.size) && node.size[1] > cs[1]) {
                node._xh_cp_auto_sizing = true;   // 上锁：本次改尺寸不是用户干的，别被 onResize 误判
                node.size[1] = cs[1];             // 只压高度；宽度原样保留
                node._xh_cp_auto_sizing = false;
                node.setDirtyCanvas?.(true, true);
                node.graph?.setDirtyCanvas?.(true, true);
            }
        } catch (e) {}
    };
    fix();
    setTimeout(fix, 200); // DOM 挂载 / 布局稳定后再收一次
}

// ---------------------------------------------------------------- 「 节点颜色」按钮
// 自建的 addDomColorBtn / createColorBtn 已于 2026-10-05 移除 —— 用 xh_ui_kit 的 makeColorBtn（makeXHToolbar 内含）。


// ---------------------------------------------------------------- INT widget 非法值兜底
// start_index / restart_index / num_slots 被用户清空后 value 会变成 ""/NaN，
// 提交时前端弹「无法转换为 INT」。序列化 / 载入前统一钳回合法值（2026-09-30 用户踩到）。
const INT_PARAM_NAMES = new Set(["start_index", "restart_index", "num_slots"]);

function sanitizeIntWidgets(node) {
    for (const w of node.widgets || []) {
        if (!w || !INT_PARAM_NAMES.has(w.name)) continue;
        const raw = typeof w.value === "string" ? w.value.trim() : w.value;
        const n = Number(raw);
        if (typeof raw !== "number" && (raw === "" || !Number.isFinite(n))) {
            // 空串 / 非法值 → 钳回默认（num_slots 用固定的 DEFAULT_SLOTS，绝不能回退到"数现有框数=32"）
            w.value = w.name === "num_slots" ? DEFAULT_SLOTS : 0;
            if (w.inputEl) w.inputEl.value = w.value;
        } else if (typeof w.value === "string") {
            // 合法数字但存成了字符串（如 "2"）→ 转回数字，避免类型校验不一致
            w.value = Math.round(n);
            if (w.inputEl) w.inputEl.value = w.value;
        }
    }
}

// ================================================================ XiaoHei-提示词联结(动态) 2026-10-13
// 效果：把「提示词2」接上线 → 立刻蹦出「提示词3」空口；再接再蹦（上限 12）。
//       末尾多余空口自动收回（常驻前 2 口）。后端 optional 已预定义 prompt_2..prompt_11，
//       前端 addInput 的名字与后端 key 逐字一致 ⇒ 提交/校验不会炸。

function isJoinNode(type) {
    return typeof type === "string" && normalizeType(type) === NODE_TYPE2;
}

function isJoinPromptName(name) {
    return typeof name === "string" && /^prompt_\d+$/.test(name);
}

/** 收集本节点的 prompt 输入口 [{inp, idx}]（idx = node.inputs 里的真实下标）。 */
function joinPromptPorts(node) {
    const out = [];
    for (let i = 0; i < (node.inputs || []).length; i++) {
        const inp = node.inputs[i];
        if (inp && isJoinPromptName(inp.name)) out.push({ inp, idx: i });
    }
    return out;
}

/** 端口名 → 序号（prompt_3 → 3）。 */
function joinPortIndex(name) {
    return Number(String(name).replace(/\D/g, ""));
}

// Join 的 slots 本地化表（prompt_0..prompt_11 → 提示词1..提示词12），按需生成
function joinSlotsDict() {
    const p = pack();
    const d = {};
    for (let i = 0; i < JOIN_MAX_INPUTS; i++) d[`prompt_${i}`] = p.joinLabel(i + 1);
    d.delimiter = p.joinDelimiter;
    return d;
}

/** Join 节点语言应用：标题 + 端口 label（只改 label，绝不改 name）+ 状态条文案。 */
function applyLangToJoinNode(node) {
    if (!node || !isJoinNode(node.type)) return;
    const p = pack();
    try {
        const zhName = XH_I18N.zh.nodes.XH_DynamicPromptJoin;
        const enName = XH_I18N.en.nodes.XH_DynamicPromptJoin;
        if (!node.title || node.title === zhName || node.title === enName) {
            node.title = p.nodes.XH_DynamicPromptJoin;
        }
        const dict = joinSlotsDict();
        applySlotLabels(node, dict);
        // 间隔符 widget label
        for (const w of node.widgets || []) {
            if (w && w.name === "delimiter") w.label = p.joinDelimiter;
        }
        // 状态条（常驻预览条，文案随语言刷新 —— 每帧重绘类文本的死角规矩，见 skill §7.2）
        if (node._xh_join_status) {
            const wired = joinPromptPorts(node).filter((t) => t.inp.link != null).length;
            node._xh_join_status.textContent = p.joinStatus(wired);
        }
    } catch (e) {
        console.warn("[XiaoHei-Join] 应用语言失败:", e);
    }
}

/**  核心动态逻辑：对齐输入口（增长 / 收缩）。幂等，随便重复调用。
 *  增长：所有口都接上线且未到上限 → 追加下一个空口（蹦出提示）。
 *  收缩：末尾连续空口 > 1 → 收回到只留 1 个空口（且常驻前 2 口）。
 *  只在 link==null 的口上 remove ⇒ 不会拉断任何连线、不会触发断线事件死循环。 */
function syncJoinInputs(node) {
    if (!node || !isJoinNode(node.type)) return;
    let changed = false;
    try {
        let ports = joinPromptPorts(node);
        // ---- 收缩：末尾连续空口只留一个 ----
        let trailingEmpty = 0;
        for (let k = ports.length - 1; k >= 0; k--) {
            if (ports[k].inp.link == null) trailingEmpty++;
            else break;
        }
        while (trailingEmpty > 1 && ports.length > JOIN_KEEP_INPUTS) {
            const last = ports[ports.length - 1];
            if (last.inp.link != null) break;         // 保险：绝不删有线口
            node.removeInput(last.idx);
            ports.pop();
            trailingEmpty--;
            changed = true;
        }
        // ---- 增长：全接满 → 蹦出下一个空口 ----
        const allWired = ports.length > 0 && ports.every((t) => t.inp.link != null);
        if (allWired && ports.length < JOIN_MAX_INPUTS) {
            const nextIdx = ports.length;             // 现有 prompt 口数 = 下一个口序号（0 起）
            const name = `prompt_${nextIdx}`;
            const inp = node.addInput(name, "STRING");
            if (inp) inp.label = joinSlotsDict()[name] || name;
            ports.push({ inp, idx: nextIdx });
            changed = true;
        }
    } catch (e) {
        console.warn("[XiaoHei-Join] 动态口同步失败:", e);
    }
    if (changed) {
        try {
            const p = pack();
            if (node._xh_join_status) {
                const wired = joinPromptPorts(node).filter((t) => t.inp.link != null).length;
                node._xh_join_status.textContent = p.joinStatus(wired);
            }
            node.setDirtyCanvas?.(true, true);
            node.graph?.setDirtyCanvas?.(true, true);
        } catch (e) {}
    }
}

/** Join 工具条：家族标准 makeXHToolbar（中/EN + ），行高锁 30px。 */
function addJoinToolbar(node) {
    if (node._xh_join_toolbar) return;
    if (typeof node.addDOMWidget !== "function") return;
    const { bar, widget } = makeXHToolbar(node, { widgetName: "xh_join_toolbar" });
    // 行高锁 28px（画布 + Vue 双模式；见 lockDomWidgetHeight 注释）
    lockDomWidgetHeight(widget, 28);
    node._xh_join_toolbar = bar;
}

/** 常驻状态条：显示当前已接几路（照 xh_resolution 预览条惯例，含 onConfigure 重刷）。 */
function addJoinStatusLine(node) {
    if (node._xh_join_status) return;
    if (typeof node.addDOMWidget !== "function") return;
    const el = document.createElement("div");
    el.style.cssText = `
        font-size: 11px; line-height: 16px; color: #9ae6a4;
        background: rgba(39,174,96,0.10); border-radius: 4px;
        padding: 2px 8px; margin: 0; user-select: none; pointer-events: none;
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    `;
    const widget = node.addDOMWidget("xh_join_status", "custom", el, { serialize: false });
    try { widget.serializeValue = () => undefined; } catch (e) {}
    node._xh_join_status = el;
    //  2026-10-13 修复（用户反馈：状态条随节点拖高被撑成一大片空绿条）：
    //    状态条没写 computeSize，基类自带 computeLayoutSize（读 getMinHeight）→ 布局引擎把它当「可生长」，
    //    节点被拖高后的多余竖向空间全灌进状态条。显式钉死固定高度，不再吸空间；
    //     2026-10-14 补：只写 computeSize 对 **Vue Nodes 无效**（行仍按 hasLayoutSize 判成 auto）⇒
    //    必须连 computeLayoutSize 一起撤（lockDomWidgetHeight 内部已做）。
    //    并紧贴工具条（功能键）下方（index 1），满足「跟功能键贴合」的需求。
    lockDomWidgetHeight(widget, 20);
    try {
        const i = node.widgets.indexOf(widget);
        if (i > 1) { node.widgets.splice(i, 1); node.widgets.splice(1, 0, widget); }
    } catch (e) {}
    const p = pack();
    const wired = joinPromptPorts(node).filter((t) => t.inp.link != null).length;
    el.textContent = p.joinStatus(wired);
}

/** 给 Join 节点上全部 patch（onNodeCreated / onConnectionsChange / onConfigure / onRemoved）。 */
function patchJoinNodeType(nodeType) {
    if (nodeType.prototype.__xh_join_patched) return;
    nodeType.prototype.__xh_join_patched = true;

    const origOnCreated = nodeType.prototype.onNodeCreated;
    nodeType.prototype.onNodeCreated = function () {
        const r = origOnCreated ? origOnCreated.apply(this, arguments) : undefined;
        try {
            applyLangToJoinNode(this);
            addJoinToolbar(this);
            addJoinStatusLine(this);
            syncJoinInputs(this);       // 新节点：补 label + 首次对齐
        } catch (e) {
            console.warn("[XiaoHei-Join] onNodeCreated 失败:", e);
        }
        return r;
    };

    //  连线事件：连接 / 断开都全量对齐一次（幂等）。LiteGraph 先改数据再回调，
    //    所以这里读到的 input.link 已经是最新状态。
    const origOnConn = nodeType.prototype.onConnectionsChange;
    nodeType.prototype.onConnectionsChange = function (type, slot, isConnect, linkInfo) {
        const r = origOnConn ? origOnConn.apply(this, arguments) : undefined;
        try {
            if (type === 1) syncJoinInputs(this);   // 1 = INPUT 事件
        } catch (e) {}
        return r;
    };

    const origOnConfigure = nodeType.prototype.onConfigure;
    nodeType.prototype.onConfigure = function () {
        const r = origOnConfigure ? origOnConfigure.apply(this, arguments) : undefined;
        try {
            // 存档恢复：动态口的数量随存档 inputs 走，这里只补 label + 对齐 + 语言
            applyLangToJoinNode(this);
            addJoinToolbar(this);
            addJoinStatusLine(this);
            syncJoinInputs(this);
        } catch (e) {}
        return r;
    };

    const origOnRemoved = nodeType.prototype.onRemoved;
    nodeType.prototype.onRemoved = function () {
        try { releaseButtons(this); } catch (e) {}
        return origOnRemoved ? origOnRemoved.apply(this, arguments) : undefined;
    };
}

// ---------------------------------------------------------------- 注册
app.registerExtension({
    name: "XH.ChainPrompt",

    async beforeRegisterNodeDef(nodeType, nodeData) {
        // 2026-10-13：动态联结节点走独立 patch（逻辑互不掺和）
        if (nodeData.name === NODE_TYPE2) {
            patchJoinNodeType(nodeType);
            return;
        }
        if (nodeData.name !== NODE_TYPE) return;
        // 防止同一 class 被重复包裹（registerNodes 会重建 class，新 class 上标记不存在，正好重新包一次）
        if (nodeType.prototype.__xh_cp_patched) return;
        nodeType.prototype.__xh_cp_patched = true;

        const origOnCreated = nodeType.prototype.onNodeCreated;
        nodeType.prototype.onNodeCreated = function () {
            const r = origOnCreated ? origOnCreated.apply(this, arguments) : undefined;
            try {
                //  2026-10-16：折叠前先记下构造期写进 node.size 的虚高值（实测 1994）。
                //    前端在 LiteGraph.createNode 里就按全部 32 个 prompt 框算好尺寸，
                //    我们的折叠在它之后才跑 ⇒ node.size 不缩 + 网格把 1600px 全灌进 prompt_0。
                const spawnH = isSizeLike(this.size) ? this.size[1] : null;
                // 打布局版本号：新节点直接是新布局，以后读档靠它决定要不要迁移
                try {
                    this.properties = this.properties || {};
                    this.properties.xh_cp_layout = LAYOUT_VERSION;
                } catch (e) {}
                applyLangToNode(this);
                //  2026-10-29：循环索引参数置顶（家族铁律）
                pinIndexWidgets(this);
                addDomToolbar(this);
                bindSlotAutoApply(this);
                bindSourceAutoApply(this);
                for (const d of [600, 1200, 2200]) {
                    setTimeout(() => { try { bindFolderAutoScan(this); } catch (e) {} }, d);
                }
                applySlotVisibility(this);   // 按本节点存的「框数」折叠/展开（纯本地）
                applyFolderVisibility(this); // 文件夹模式 → 隐藏 32 个提示词框
                //  2026-10-13 初始紧凑宽度：默认宽度被超长中文 widget 标签撑到 ~370px 太宽。
                //    只对**新建**节点压一次（用户拖过 / 存档恢复走 onConfigure，一概不碰）。
                if (!isVueMode()) {
                    if (isSizeLike(this.size) && this.size[0] > 270) {
                        this.size[0] = 270;
                    }
                    compactNodeSize(this);   // 新节点收紧一次；用户一旦手动拖过尺寸，之后再不自动动它
                }
                //  2026-10-16 强制收缩（用户复测没修好再次点名）：构造期虚高 + ur 误触发
                //    让上面的 compactNodeSize 永久罢工，这里带 spawnH 护栏直接钉回内容高度。
                //  2026-10-29 修正：**Vue(Nodes 2.0) 模式也要跑**。
                //    之前误判「Vue 模式自己 setSize = 喂增长环」把它禁了 ⇒ 反而让节点
                //    永远停在构造期的虚高值（实测 400×2018）。
                //    kit 2026-10-16 无头真机实锤：带锁单次写回就能钉住，**不存在无限反馈环**
                //    （真正的增长环是 xh_cp_order 的 legacy computeSize 自反馈，已单独修掉）。
                forceCompactOnSpawn(this, {
                    maxExcess: 400,
                    spawnSize: spawnH,
                    lockKeys: ["_xh_cp_auto_sizing"],
                    userKeys: ["_xh_cp_user_resized"],
                });
                // 段号彩色徽章：DOM 异步挂载，多时机重刷
                try { scheduleSlotBadges(this); } catch (e) {}
            } catch (e) {
                console.warn("[XiaoHei-ChainPrompt] onNodeCreated 失败:", e);
            }
            return r;
        };

        const origOnConfigure = nodeType.prototype.onConfigure;
        nodeType.prototype.onConfigure = function () {
            const r = origOnConfigure ? origOnConfigure.apply(this, arguments) : undefined;
            try {
                //  2026-10-19：旧档（参数排在 32 个 prompt 之后）迁移到新顺序。
                //    必须跑在所有「按名字取值」的逻辑之前，否则后续读到的全是错位的值。
                try {
                    const _saved = arguments[0];
                    migrateLegacyWidgetsValues(this, _saved);
                    // 迁移完打上版本号（旧档下次打开就不用再迁）
                    try {
                        this.properties = this.properties || {};
                        this.properties.xh_cp_layout = LAYOUT_VERSION;
                    } catch (e) {}
                    //  双保险：前端「把 widgets_values 回填到控件」的时机各版本不统一，
                    //    有的在 onConfigure 之前、有的在之后。延迟再迁一次即可覆盖两种情况；
                    //    按名字赋值 ⇒ 幂等，重复执行无害。
                    setTimeout(() => {
                        try {
                            migrateLegacyWidgetsValues(this, _saved);
                            sanitizeIntWidgets(this);
                        } catch (e) {}
                    }, 60);
                } catch (e) {}
                sanitizeIntWidgets(this);
                applyLangToNode(this);
                //  2026-10-29：循环索引参数置顶（家族铁律）+ 按名字回填（重排安全网）
                pinIndexWidgets(this, arguments[0]);
                addDomToolbar(this);
                bindSlotAutoApply(this);
                bindSourceAutoApply(this);
                for (const d of [600, 1200, 2200]) {
                    setTimeout(() => { try { bindFolderAutoScan(this); } catch (e) {} }, d);
                }
                const savedH = isSizeLike(this.size) ? this.size[1] : 0;
                applySlotVisibility(this);   // 打开工作流时按存下来的「框数」折叠
                applyFolderVisibility(this); // 文件夹模式 → 隐藏 32 个提示词框
                //  2026-10-13 修复：旧版 flex 撑爆 bug 会把节点尺寸写大并存入工作流，
                //    重开时若仍「尊重存档尺寸」就会一直保持巨高。判定：
                //    · 存档高度远超内容高度（> +150px）⇒ 几乎肯定是 bug 留下的 inflated 尺寸，重开即收回内容高度；
                //    · 用户在 +150px 以内手动拖大的仍保留（不动）；+40~+150 也视为用户意图保留。
                try {
                    const cs = this.computeSize ? this.computeSize() : null;
                    if (cs && savedH > cs[1] + 150) this._xh_cp_user_resized = false;
                    else if (cs && savedH > cs[1] + 40) this._xh_cp_user_resized = true;
                } catch (e2) {}
                // 收回到内容高度（仅当未被判定为用户手动拖大时；compactNodeSize 内部自保护）
                //  2026-10-29：Vue(Nodes 2.0) 模式不自己 setSize（DOM 才是唯一真源，
                //    自己写会喂成增长环）⇒ 下面这两步只在老画布模式做。
                if (!isVueMode()) {
                    try { compactNodeSize(this); } catch (e2) {}
                }
                //  2026-10-16 强制收缩（读档路径）：构造期就把 size 算成虚高值，Vue 挂载后
                //    可能再次写回 ⇒ compactNodeSize 收一次不够。spawnH 护栏保证只缩
                //    「还等于读档时那个虚高值」的情况，用户存档里合法拖大的尺寸绝不动。
                //  2026-10-29 修正：**Vue(Nodes 2.0) 模式同样要跑**
                //    （理由同 onNodeCreated 处：禁掉它反而让节点停在构造期虚高值 400×2018）。
                forceCompactOnSpawn(this, {
                    maxExcess: 400,
                    spawnSize: savedH,
                    lockKeys: ["_xh_cp_auto_sizing"],
                    userKeys: ["_xh_cp_user_resized"],
                });
                // 段号彩色徽章：读档后 label 可能重建，多时机重刷
                try { scheduleSlotBadges(this); } catch (e) {}
            } catch (e) {}
            return r;
        };

        //  2026-10-01 新增：识别「用户手动拖拽尺寸」。
        //    只要 onResize 不是我们程序自己（_xh_cp_auto_sizing）触发的，就认定用户在调，
        //    从此 compactNodeSize 一律让路 —— 用户拖多大就是多大，改框数不会再缩回去。
        const origOnResize = nodeType.prototype.onResize;
        nodeType.prototype.onResize = function (size) {
            const r = origOnResize ? origOnResize.apply(this, arguments) : undefined;
            try {
                if (!this._xh_cp_auto_sizing) this._xh_cp_user_resized = true;
            } catch (e) {}
            return r;
        };

        // 序列化（保存 / 提交队列）前把非法 INT 值钳回 —— 拦「无法转换为 INT」弹窗
        const origOnSerialize = nodeType.prototype.onSerialize;
        nodeType.prototype.onSerialize = function (o) {
            try { sanitizeIntWidgets(this); } catch (e) {}
            return origOnSerialize ? origOnSerialize.apply(this, arguments) : o;
        };

        const origOnRemoved = nodeType.prototype.onRemoved;
        nodeType.prototype.onRemoved = function () {
            try {
                releaseButtons(this);
            } catch (e) {}
            //  拖动下限的 window 监听必须拆（否则删节点后全局 pointerdown 还在跑）
            try { this._xh_cp_floorOff?.(); } catch (e) {}
            try { this._xh_cp_floorOff = null; } catch (e) {}
            // 徽章的 DOM 监听要断开，否则删节点后还挂着（内存泄漏）
            try {
                this._xh_badge_observer?.disconnect?.();
                this._xh_badge_observer = null;
            } catch (e) {}
            return origOnRemoved ? origOnRemoved.apply(this, arguments) : undefined;
        };
    },

    async nodeCreated(node) {
        if (isJoinNode(node.type)) { try { applyLangToJoinNode(node); } catch (e) {} return; }
        if (!isMyNode(node.type)) return;
        try { applyLangToNode(node); } catch (e) {}
    },

    async loadedGraphNode(node) {
        if (isJoinNode(node.type)) { try { applyLangToJoinNode(node); } catch (e) {} return; }
        if (!isMyNode(node.type)) return;
        try { applyLangToNode(node); } catch (e) {}
    },

    async setup() {
        // 语言变更 + 工作流载入重刷 —— 统一走 kit（等价实现，见 web/xh_ui_kit.js）
        onLangChanged(() => applyLangToAll());
        //  渲染器切换（Nodes 2.0 ↔ 经典）会重建**全部**节点 DOM：样式没了、observer 也失效。
        //    这里每秒比对一次根元素引用（只是一次引用比较，开销可忽略），换了就重绑 + 重上色。
        //  🔴 400ms 快通道：只做「皮肤还在不在」的计数判断（防「变素」）。
        //    为什么单独一条而不并进下面 1 秒那条：1 秒太慢，素一下会被用户看见（他已经在骂了）；
        //    而下面那条里 bindFolderAutoScan 每次要扫 DOM 找行，400ms 跑太重。
        //    cpSkinSelfCheck 内部只做一次 querySelectorAll，齐了立刻返回。
        setInterval(() => {
            try {
                for (const n of (app.graph ? app.graph._nodes || [] : [])) {
                    if (!isMyNode(n.type)) continue;
                    cpSkinSelfCheck(n);
                }
            } catch (e) {}
        }, 400);
        setInterval(() => {
            try {
                for (const n of (app.graph ? app.graph._nodes || [] : [])) {
                    if (!isMyNode(n.type)) continue;
                    watchSlotBadges(n);
                    //  🔴 皮肤存活自检：防「节点变素」（段号 / 按钮集体消失退回官方原样）。
                    //    内部先做一次计数比较，齐了立即返回 ⇒ 稳态无开销。
                    try { cpSkinSelfCheck(n); } catch (e) {}
                    //  清空按钮的「清 / ↩ 撤」两态取决于**用户有没有重新打字**，
                    //    而打字没有事件可挂（Vue 渲染器连 inputEl 都不保证有）⇒ 走轮询。
                    //    paintClearBtn 内部有签名去重，稳态下不会碰 DOM。
                    try { paintClearBtn(n); } catch (e) {}
                    //  预览行「顶到底」自愈：Vue 重渲染会把行 flex / cell alignSelf / 预览高度
                    //    洗回默认 ⇒ 变成「小框浮在中间、上下两处空白」（用户 2026-12-12 反馈）。
                    //    内部先数可见框行，有框就立刻返回，稳态零开销。
                    try { cpOrderRowSelfHeal(n); } catch (e) {}
                    //  路径行的「选文件夹」小图标 + 回车/失焦扫描：参数区收起时那行不存在，
                    //    展开/渲染都是异步的 ⇒ 跟着这轮轮询挂（两个函数内部都幂等，稳态零开销）。
                    try { bindFolderAutoScan(n); } catch (e) {}
                    try { ensurePathPickIcon(n); } catch (e) {}
                    //  运行态事件监听：api 实例可能比本模块晚就绪 ⇒ 跟着轮询补挂（幂等）
                    try { cpBindRunEvents(); } catch (e) {}
                }
            } catch (e) {}
        }, 1000);
    },
});

// 调试口（家族惯例）：把几个纯渲染函数挂到 window，方便无头真机直接验证函数行为，
// 绕过「脚本改 widget.value 会被 Vue 受控值回写」这个测试噪音。对正常使用无影响。
try {
    window.__xh_cp_debug = {
        cpIsFolderMode, renderCpOrderPreview, updateToolbarSummary,
        applyFolderVisibility, paintSlotBadges, skinPromptSlots, showCpOrderRow,
        pack, renderToolbarSummary, cpSetRunning, cpClearRunning, paintRunningBadge, paintRunningLine,
        cpSkinSelfCheck, watchSlotBadges,
        openFolderPicker, closeFolderPicker,   // 目录浏览器（调试/自动化入口）
    };
} catch (e) {}
