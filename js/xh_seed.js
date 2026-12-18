// XiaoHei-种子 · 家族前端
//
// ① 复刻 rgthree-comfy Seed 的**核心机制**（2026-10-09 逐行核对源码 py/seed.py + web/comfyui/seed.ts）：
//    种子在「前端排队瞬间」就被换成真种子——
//      · 包一层 api.queuePrompt：提交前扫 prompt.output 里所有 XHSeed 节点，
//        seed ∈ {-1 每次随机, -2 上次+1, -3 上次-1} ⇒ 算出真种子，**同时改**：
//          ① API prompt 的 inputs.seed（真正执行的值）
//          ② 工作流存档 widgets_values（出图元数据里记录的是真种子，可复现）
//          ③ 工作流存档 properties.last_seed（重启后" 用上次"仍可用，比 rgthree 多的）
//      · 子图内的种子节点也支持（output key 形如 "实例id:内部id"，取末段匹配）。
//      · 存档里永远是 -1（= 每次随机），下次出图又是新种子；后端只做兜底（见 controls/seed.py）。
//
// ② 界面（2026-10-09 按 XiaoHei 家族规范重写）：
//      · 标准工具条（中/EN + ）→ 唯一实现在 web/xh_ui_kit.js
//      · 中英双语三张表（nodes / widgets / slots）+ 语言桥（切一个节点，全家跟着切）
//      · 三个功能键改成 **DOM 真按钮**（家族配色）：
//          按下 = scale(0.93) + 压暗回弹；点完 = 按钮上闪 " 值"；
//          再叠一条**状态条闪烁**（绿底 +  文案），1.6s 后自动回落。
//           不再用 LiteGraph 的 addWidget("button") —— canvas 画的按钮点下去没有任何视觉反馈。
//      · **常驻状态条**：随时能看到"现在到底是什么种子"（-1 每次随机 / 固定 123456 / 上次+1 …），
//        排队成功后还会闪 " 本次出图用：xxxxxx"（真种子，可直接抄去复现）。
//      · 载入存档后的恢复逻辑挂 onConfigure（onNodeCreated 时 widgets 还是默认值）。
//
// 铁律：只改 label / title 不改 name；DOM 控件一律 serialize:false；
//        父容器/包裹层拦截事件只用**冒泡**，绝不用捕获（2026-10-09 血案：捕获会把按钮自己的 handler 掐死）。
const { app } = window.comfyAPI.app;

import { ensureLangBridge, onLangChanged, releaseButtons, currentLang, lockDomWidgetHeight, xhIconHTML } from "./xh_ui_kit.js";

ensureLangBridge();
const NODE_TYPE = "XHSeed";

// ---- 文案表（家族规范：nodes / widgets / slots 三张 + ui 自用文案）----
const XH_I18N = {
    zh: {
        nodes: { XHSeed: "种子 XiaoHei" },
        widgets: { seed: "种子" },
        slots: { SEED: "种子" },
        ui: {
            segRandom: "随机",
            segInc: "每次+1",
            segDec: "每次−1",
            segFixed: "固定",
            btnRoll: "新随机",
            btnLast: "用上次",
            btnCopy: "复制",
            tipSegRandom: "随机模式：每次出图都换新种子（-1）",
            tipSegInc: "递增模式：每次出图用上次真种子 +1（-2，同官方 increment）",
            tipSegDec: "递减模式：每次出图用上次真种子 -1（-3，同官方 decrement）",
            tipSegFixed: "固定模式：每次出图都用这个种子（可复现）",
            tipRoll: "摇一个新随机数并固定下来",
            tipLast: "把上一次实际用过的种子填回来",
            tipCopy: "复制当前种子（随机模式下复制的是上次真正跑过的种子）",
            tipHist: "最近跑过的种子（最多 10 条）",
            tipInput: "直接改数字；-1=每次随机，-2=上次+1，-3=上次-1",
            tipUp: "种子 +1（-1/-2/-3 会先按语义解析成具体数字再加）",
            tipDown: "种子 -1（-1/-2/-3 会先按语义解析成具体数字再减）",
            noLast: "还没有上次种子（先跑一次图）",
            stRandom: "每次出图都随机",
            stRandomLast: "每次随机 · 上次 {v}",
            stInc: "上次种子 +1",
            stDec: "上次种子 -1",
            stIncNone: "首次将随机起头，之后每次 +1",
            stDecNone: "首次将随机起头，之后每次 -1",
            stFixed: "固定种子 · 可复现",
            used: "本次出图用 {v}",
            fixedTo: "已固定为 {v}",
            copied: "已复制：{v}",
            copyFail: "复制失败",
            histTitle: "最近跑过的种子",
            histYest: "昨天",
            histEmpty: "还没有记录，跑一次图就会记下（最多留 10 条）",
            histClear: "清空",
            histCleared: "已清空历史",
            histCopyTip: "复制这个种子",
            histUseTip: "点一下用这个种子",
        },
    },
    en: {
        nodes: { XHSeed: "Seed XiaoHei" },
        widgets: { seed: "seed" },
        slots: { SEED: "SEED" },
        ui: {
            segRandom: "Random",
            segInc: "+1",
            segDec: "−1",
            segFixed: "Fixed",
            btnRoll: "Roll",
            btnLast: "Use last",
            btnCopy: "Copy",
            tipSegRandom: "Random mode: a fresh seed every run (-1)",
            tipSegInc: "Increment mode: each run uses last seed + 1 (-2, like official increment)",
            tipSegDec: "Decrement mode: each run uses last seed - 1 (-3, like official decrement)",
            tipSegFixed: "Fixed mode: every run uses this seed (repeatable)",
            tipRoll: "Roll a new random number and lock it as fixed",
            tipLast: "Put back the seed actually used last time",
            tipCopy: "Copy the current seed (in Random mode it copies the seed that really ran)",
            tipHist: "Recent seeds (last 10)",
            tipInput: "Type a number: -1 = random each run, -2 = last + 1, -3 = last - 1",
            tipUp: "Seed +1 (-1 / -2 / -3 resolves to a concrete number first)",
            tipDown: "Seed -1 (-1 / -2 / -3 resolves to a concrete number first)",
            noLast: "No last seed yet (run once first)",
            stRandom: "Random every run",
            stRandomLast: "Random · last {v}",
            stInc: "Last seed + 1",
            stDec: "Last seed - 1",
            stIncNone: "First run random, then +1 each run",
            stDecNone: "First run random, then -1 each run",
            stFixed: "Fixed seed · repeatable",
            used: "Used {v}",
            fixedTo: "Locked to {v}",
            copied: "Copied: {v}",
            copyFail: "Copy failed",
            histTitle: "Recent seeds",
            histYest: "Yest.",
            histEmpty: "No records yet - run once to start (keeps the last 10)",
            histClear: "Clear",
            histCleared: "History cleared",
            histCopyTip: "Copy this seed",
            histUseTip: "Click to use this seed",
        },
    },
};

function uiText(lang) {
    const p = XH_I18N[lang] || XH_I18N.zh;
    return p.ui;
}
function t(lang, kind, key) {
    const pack = XH_I18N[lang] || XH_I18N.zh;
    return (pack[kind] && pack[kind][key]) || null;
}

// ---- 特殊种子（与后端 controls/seed.py 逐字一致）----
const SEED_RANDOM = -1;
const SEED_INCREMENT = -2;
const SEED_DECREMENT = -3;
const SPECIALS = [SEED_RANDOM, SEED_INCREMENT, SEED_DECREMENT];
const MAX_SEED = 1125899906842624; // 2^50，与 rgthree / 后端一致

// 跑过的种子记录（第 1 次、第 2 次…），存 node.properties，跟存档一起走。
// seed_history 保持纯数字数组（后端 controls/seed.py 也写这个字段，格式不能动）；
// seed_history_at 是纯前端的平行字段 { "种子": epochMs }，只记时间，缺了照常显示。
const HIST_PROP = "seed_history";
const HIST_AT_PROP = "seed_history_at";
const HIST_MAX = 10;

/** 清掉历史里的非法项：只认真正的数字（null/""/"abc" 这类一律丢，绝不能被 Number() 变成 0）。 */
function cleanHist(raw) {
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((x) => typeof x === "number" && Number.isFinite(x) && !SPECIALS.includes(x))
        .map((x) => Math.floor(x))
        .slice(0, HIST_MAX);
}

/** 合并一条记录进历史：最新的在最前，同值去重，最多 HIST_MAX 条。 */
function mergeHistory(raw, seed) {
    const cur = cleanHist(raw);
    const s = Number(seed);
    if (typeof seed !== "number" || !Number.isFinite(s) || SPECIALS.includes(s)) return cur;
    const v = Math.floor(s);
    if (cur[0] === v) return cur;
    return [v, ...cur.filter((n) => n !== v)].slice(0, HIST_MAX);
}

function getHistory(node) {
    return mergeHistory(node && node.properties ? node.properties[HIST_PROP] : null, NaN);
}

/** 历史里的时间表 { "种子": epochMs }；非法/缺失一律当空表。 */
function getHistAt(node) {
    const raw = node && node.properties ? node.properties[HIST_AT_PROP] : null;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
    const out = {};
    for (const k of Object.keys(raw)) {
        const v = raw[k];
        if (typeof v === "number" && Number.isFinite(v) && v > 0) out[k] = v;
    }
    return out;
}

/** 给某条历史打上时间戳（最近一次使用时间）；顺手裁掉已不在历史里的键，防字段越存越大。 */
function touchHistAt(props, seed) {
    if (!props) return;
    const m = (props[HIST_AT_PROP] && typeof props[HIST_AT_PROP] === "object" && !Array.isArray(props[HIST_AT_PROP])) ? props[HIST_AT_PROP] : {};
    const hist = Array.isArray(props[HIST_PROP]) ? props[HIST_PROP] : [];
    const keep = new Set(hist.map((x) => String(x)));
    const next = {};
    for (const k of Object.keys(m)) {
        const v = m[k];
        if (typeof v === "number" && Number.isFinite(v) && keep.has(k)) next[k] = v;
    }
    const key = String(seed);
    if (keep.has(key)) next[key] = Date.now();
    props[HIST_AT_PROP] = next;
}

function pushHistory(node, seed) {
    if (!node) return;
    const next = mergeHistory(getHistory(node), seed);
    if (!next.length) return;
    if (!node.properties) node.properties = {};
    node.properties[HIST_PROP] = next;
    touchHistAt(node.properties, seed);
}

function randSeed() {
    let s = Math.floor(Math.random() * MAX_SEED);
    if (SPECIALS.includes(s)) s = 0; // 撞上特殊值就给 0（照抄 rgthree）
    return s;
}

// ── 活实例登记（排队后要刷新界面状态；子图内部节点也能被 onNodeCreated 登记到）──
const live = new Set();

function findWfNode(workflow, idStr) {
    if (!workflow) return null;
    for (const n of workflow.nodes || []) {
        if (String(n.id) === idStr) return n;
    }
    for (const sg of ((workflow.definitions || {}).subgraphs) || []) {
        for (const n of sg.nodes || []) {
            if (String(n.id) === idStr) return n;
        }
    }
    return null;
}

function patchPrompt(prompt) {
    const output = prompt && prompt.output;
    if (!output) return;
    for (const key of Object.keys(output)) {
        const entry = output[key];
        if (!entry || entry.class_type !== "XHSeed") continue;
        const inputs = entry.inputs;
        if (!inputs || inputs.seed === undefined) continue;
        const cur = Number(inputs.seed);

        const idStr = key.includes(":") ? key.slice(key.lastIndexOf(":") + 1) : key;
        const wfNode = findWfNode(prompt.workflow, idStr);

        // 固定种子：不改 inputs（本来就是真值），只把"这次确实用了这个值"记进历史。
        // 同值连跑只留一条，所以刷图不会把列表灌满；不打 flash，免得每跑一次就闪一下。
        if (!SPECIALS.includes(cur)) {
            if (wfNode) {
                if (!wfNode.properties) wfNode.properties = {};
                wfNode.properties.last_seed = cur;
                wfNode.properties[HIST_PROP] = mergeHistory(wfNode.properties[HIST_PROP], cur);
                touchHistAt(wfNode.properties, cur);
            }
            for (const n of live) {
                if (String(n.id) !== idStr) continue;
                if (!n.properties) n.properties = {};
                n.properties.last_seed = cur;
                pushHistory(n, cur);
                updateLastBtn(n);
                if (_histPanel && _histPanel.style.display !== "none" && _histNode === n) renderHist(n);
            }
            continue;
        }

        const last = wfNode && wfNode.properties ? wfNode.properties.last_seed : undefined;

        // 照抄 rgthree 的 getSeedToUse：±1 只有在"上次是真种子"时才生效，否则退回随机
        let s;
        if (cur === SEED_INCREMENT && typeof last === "number" && !SPECIALS.includes(last)) s = last + 1;
        else if (cur === SEED_DECREMENT && typeof last === "number" && !SPECIALS.includes(last)) s = last - 1;
        else s = randSeed();
        if (!Number.isFinite(s) || SPECIALS.includes(s)) s = randSeed();
        s = Math.max(-MAX_SEED, Math.min(MAX_SEED, Math.floor(s)));

        // ① API prompt：真正执行的种子
        inputs.seed = s;
        // ② 工作流存档：元数据可复现
        if (wfNode) {
            if (Array.isArray(wfNode.widgets_values)) {
                const i = wfNode.widgets_values.findIndex((v) => Number(v) === cur);
                if (i >= 0) wfNode.widgets_values[i] = s;
            }
            if (!wfNode.properties) wfNode.properties = {};
            wfNode.properties.last_seed = s;
            // 同一条也记进存档里的历史列表（出图元数据/工作流里都带着第 1、2、3 次）
            wfNode.properties[HIST_PROP] = mergeHistory(wfNode.properties[HIST_PROP], s);
            touchHistAt(wfNode.properties, s);
        }
        // ③ 界面反馈：状态条闪 " 本次出图用：xxx" + 「用上次」按钮点亮
        for (const n of live) {
            if (String(n.id) === idStr && typeof n.__xhSeedGotSeed === "function") {
                try { n.__xhSeedGotSeed(s); } catch (e) {}
            }
        }
    }
}

// ── 拦截排队（只包一层，防重复包裹）──
const apiNS = window.comfyAPI && window.comfyAPI.api;
const api = apiNS && apiNS.api;
if (!api) {
    console.warn("[XiaoHei-种子] 拿不到 comfyAPI.api，随机种子回退为后端兜底模式");
} else if (!api.__xhSeedHooked) {
    api.__xhSeedHooked = true;
    const origQueuePrompt = api.queuePrompt;
    api.queuePrompt = async function (index, prompt, ...args) {
        try { patchPrompt(prompt); } catch (e) { console.warn("[XiaoHei-种子] 换种子失败:", e); }
        return origQueuePrompt.call(this, index, prompt, ...args);
    };
}

// ══════════════ 界面：大数字 + 随机/固定分段 + 动作胶囊 + 状态条（家族 DOM 控件）══════════════
//  照 Pixaroma Seed 的「大数字 = 真种子 / Random｜Fixed 分段 / 紧凑动作键」思路，
//  外壳全部重做成 XH 家族胶囊槽 + 主题变量 + 家族图标库；种子机制（-1/-2/-3、双写、
//  last_seed、seed_history、IS_CHANGED、后端兜底）一行不动。

const STYLE_ID = "xh-seed-ui-css";
const UI_HEIGHT = 120;

function ensureSeedStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const st = document.createElement("style");
    st.id = STYLE_ID;
    //  质感主题（cel/paper/pixel…）会给 .bg-node button 整体套皮肤并写 !important。
    //  本面板是「胶囊槽」复合控件，基础键必须保持透明底 + 自身状态色，所以用
    //  更高优先级的选择器把按钮皮肤拉回主题变量（槽/字/主色仍然吃主题变量）。
    const keyStrong = 'html[data-xh-tex] .lg-node[data-xh-family] .bg-node .xhseed-ui button.xhseed-key';
    st.textContent = `
.xhseed-ui{display:flex;flex-direction:column;gap:4px;width:100%;box-sizing:border-box;padding:1px 0 0;font-family:var(--font-sans,ui-sans-serif,system-ui,"Segoe UI",sans-serif);color:var(--foreground,#fff);user-select:none;-webkit-user-select:none;}
.xhseed-slot{display:flex;align-items:center;box-sizing:border-box;width:100%;background-color:var(--secondary,#262729);border:1px solid color-mix(in srgb,var(--border,#494a50) 68%,transparent);border-radius:10px;}
.xhseed-numslot{height:36px;padding:2px 3px;gap:2px;transition:border-color .15s,box-shadow .15s;}
.xhseed-ui:focus-within .xhseed-numslot{border-color:color-mix(in srgb,var(--xh-primary,#E8A33C) 55%,var(--border,#494a50));box-shadow:0 0 0 1px color-mix(in srgb,var(--xh-primary,#E8A33C) 18%,transparent);}
.xhseed-input{flex:1 1 auto;min-width:0;height:100%;box-sizing:border-box;margin:0;border:0!important;outline:0!important;background-color:transparent!important;background-image:none!important;box-shadow:none!important;padding:0 2px!important;color:var(--foreground,#fff)!important;text-align:center;font-family:inherit!important;font-weight:700;font-variant-numeric:tabular-nums;font-feature-settings:"tnum";letter-spacing:.2px;line-height:1;border-radius:7px;cursor:text;transition:background-color .15s,box-shadow .15s;-webkit-appearance:none;appearance:none;}
.xhseed-input:focus{background-color:color-mix(in srgb,var(--xh-primary,#E8A33C) 8%,transparent)!important;box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--xh-primary,#E8A33C) 42%,transparent)!important;}
.xhseed-ic{display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;line-height:0;}
.xhseed-ic .xh-icon-mask,.xhseed-key .xh-icon-mask{display:inline-block;flex:0 0 auto;}
.xhseed-lbl{display:inline-block;line-height:1;overflow:hidden;text-overflow:ellipsis;}
.xhseed-key,${keyStrong}{display:inline-flex!important;align-items:center!important;justify-content:center!important;gap:4px!important;height:22px!important;min-height:0!important;min-width:24px!important;box-sizing:border-box!important;margin:0!important;padding:0 6px!important;flex:0 0 auto;border:1px solid transparent!important;border-radius:7px!important;background-color:transparent!important;background-image:none!important;color:var(--muted-foreground,#8a8a8a)!important;font-family:inherit!important;font-size:11px!important;font-weight:600!important;line-height:1!important;letter-spacing:0!important;text-transform:none!important;text-shadow:none!important;box-shadow:none!important;filter:none!important;transform:none!important;outline:0!important;white-space:nowrap!important;cursor:pointer!important;appearance:none!important;-webkit-appearance:none!important;transition:background-color .15s,color .15s,transform .08s!important;}
.xhseed-key:hover:not(:disabled),${keyStrong}:hover:not(:disabled){background-color:color-mix(in srgb,var(--foreground,#fff) 7%,transparent)!important;color:var(--foreground,#fff)!important;}
.xhseed-key:active:not(:disabled),${keyStrong}:active:not(:disabled){transform:scale(.93)!important;}
.xhseed-key:disabled,${keyStrong}:disabled{opacity:.38!important;cursor:not-allowed!important;}
.xhseed-key.is-ready{color:var(--foreground,#fff)!important;}
.xhseed-key.is-ok,${keyStrong}.is-ok{color:var(--xh-primary,#E8A33C)!important;}
.xhseed-key.xhseed-step,${keyStrong}.xhseed-step{width:28px!important;padding:0!important;height:30px!important;border-radius:8px!important;}
.xhseed-mode{height:26px;padding:1px 3px;gap:3px;}
.xhseed-acts{height:26px;padding:1px 3px;gap:3px;}
.xhseed-seg,${keyStrong}.xhseed-seg{flex:1 1 0!important;min-width:0!important;padding:0 4px!important;}
.xhseed-seg.is-on,${keyStrong}.xhseed-seg.is-on{background-color:color-mix(in srgb,var(--xh-primary,#E8A33C) 16%,transparent)!important;color:var(--xh-primary,#E8A33C)!important;box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--xh-primary,#E8A33C) 38%,transparent)!important;}
.xhseed-seg.is-on:hover:not(:disabled),${keyStrong}.xhseed-seg.is-on:hover:not(:disabled){background-color:color-mix(in srgb,var(--xh-primary,#E8A33C) 18%,transparent)!important;color:var(--xh-primary,#E8A33C)!important;}
.xhseed-act,${keyStrong}.xhseed-act{flex:1 1 auto!important;min-width:0!important;padding:0 4px!important;overflow:hidden!important;}
.xhseed-act.xhseed-act-icon,${keyStrong}.xhseed-act.xhseed-act-icon{flex:0 0 28px!important;padding:0!important;}
.xhseed-status{display:flex;align-items:center;justify-content:center;gap:4px;height:18px;min-width:0;padding:0 4px;box-sizing:border-box;border-radius:6px;font-size:10.5px;font-weight:600;line-height:1;color:var(--muted-foreground,#8a8a8a);white-space:nowrap;overflow:hidden;cursor:pointer;transition:background-color .15s,color .15s;}
.xhseed-status:hover{background-color:color-mix(in srgb,var(--foreground,#fff) 6%,transparent);color:var(--foreground,#fff);}
.xhseed-status.is-flash{color:var(--xh-primary,#E8A33C);}
.xhseed-status .xhseed-st-ico{display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;line-height:0;opacity:.85;}
.xhseed-st-tx{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-variant-numeric:tabular-nums;}
.xhseed-hist{position:fixed;z-index:2147483000;display:none;box-sizing:border-box;width:268px;padding:8px;border-radius:10px;background-color:var(--xh-surface,#1c1c1c);color:var(--xh-text,#e8e8e8);border:1px solid var(--xh-border,#333);box-shadow:0 12px 32px rgba(0,0,0,.5);font-family:var(--font-sans,ui-sans-serif,system-ui,"Segoe UI",sans-serif);}
.xhseed-hist-head{display:flex;align-items:center;gap:6px;margin-bottom:6px;padding:0 2px;}
.xhseed-hist-title{flex:1 1 auto;min-width:0;font-size:11.5px;font-weight:700;color:var(--xh-primary,#E8A33C);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.xhseed-hist-clear{display:inline-flex;align-items:center;gap:3px;height:22px;padding:0 6px;border:1px solid color-mix(in srgb,var(--xh-border,#333) 85%,transparent);border-radius:6px;background-color:transparent;color:var(--xh-sub,#8a8a8a);font-family:inherit;font-size:10.5px;cursor:pointer;}
.xhseed-hist-clear:hover:not(:disabled){color:var(--xh-text,#e8e8e8);background-color:color-mix(in srgb,var(--xh-text,#e8e8e8) 7%,transparent);}
.xhseed-hist-clear:disabled{opacity:.38;cursor:not-allowed;}
.xhseed-hist-body{display:flex;flex-direction:column;gap:2px;max-height:300px;overflow-y:auto;overflow-x:hidden;}
.xhseed-hist-empty{font-size:11px;line-height:1.65;color:var(--xh-sub,#8a8a8a);padding:3px 4px;}
.xhseed-hist-row{display:flex;align-items:center;gap:6px;padding:4px 5px;border-radius:7px;border:1px solid transparent;cursor:pointer;transition:background-color .15s,border-color .15s;}
.xhseed-hist-row:hover{background-color:color-mix(in srgb,var(--xh-primary,#E8A33C) 8%,transparent);}
.xhseed-hist-row.is-cur{background-color:color-mix(in srgb,var(--xh-primary,#E8A33C) 14%,transparent);border-color:color-mix(in srgb,var(--xh-primary,#E8A33C) 34%,transparent);}
.xhseed-hist-row.is-cur:hover{background-color:color-mix(in srgb,var(--xh-primary,#E8A33C) 16%,transparent);}
.xhseed-hist-idx{flex:0 0 14px;text-align:right;font-size:10px;color:var(--xh-sub,#8a8a8a);font-variant-numeric:tabular-nums;}
.xhseed-hist-val{flex:1 1 auto;min-width:0;font-size:11.5px;font-weight:600;color:var(--xh-text,#e8e8e8);font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;letter-spacing:.1px;}
.xhseed-hist-time{flex:0 0 auto;font-size:10px;font-weight:600;line-height:1;color:var(--xh-sub,#8a8a8a);font-variant-numeric:tabular-nums;white-space:nowrap;letter-spacing:0;}
.xhseed-hist-row.is-cur .xhseed-hist-val{color:var(--xh-primary,#E8A33C);}
.xhseed-hist-cp{flex:0 0 auto!important;width:24px!important;height:20px!important;min-width:24px!important;padding:0!important;border-radius:5px!important;color:var(--xh-sub,#8a8a8a)!important;}
.xhseed-hist .xhseed-key:hover:not(:disabled){color:var(--xh-text,#e8e8e8)!important;}
`;
    document.head.appendChild(st);
}

/** 清空非法历史项：只认真正的数字（null/""/"abc" 这类一律丢，绝不能被 Number() 变成 0）。 */
function seedValue(node) {
    const v = Number(node && node.seedWidget ? node.seedWidget.value : NaN);
    return Number.isFinite(v) ? v : SEED_RANDOM;
}

function clampSeed(n) {
    return Math.max(-MAX_SEED, Math.min(MAX_SEED, Math.trunc(n)));
}

/** 状态条常驻文案：现在是什么模式；随机态顺手把「上次真种子」带出来。 */
function statusText(node) {
    const L = uiText(currentLang());
    const v = seedValue(node);
    const last = node.properties ? node.properties.last_seed : undefined;
    const hasLast = typeof last === "number" && !SPECIALS.includes(last);
    if (v === SEED_RANDOM) return hasLast ? L.stRandomLast.replace("{v}", last) : L.stRandom;
    if (v === SEED_INCREMENT) return hasLast ? L.stInc : L.stIncNone;
    if (v === SEED_DECREMENT) return hasLast ? L.stDec : L.stDecNone;
    return L.stFixed;
}

/** 剪贴板：优先 navigator.clipboard；http://局域网IP 这类非安全上下文回退 execCommand。 */
function copyText(text, cb) {
    const legacy = () => {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.cssText = "position:fixed;top:0;left:0;opacity:0;pointer-events:none;";
        let ok = false;
        try {
            document.body.appendChild(ta);
            ta.focus();
            ta.select();
            ok = document.execCommand("copy");
        } catch (e) {
            ok = false;
        } finally {
            ta.remove();
        }
        cb(ok);
    };
    try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(() => cb(true)).catch(legacy);
            return;
        }
    } catch (e) {}
    legacy();
}

/** 要复制的值：数字态=当前值；随机/-2/-3 态=本次（上次）真种子；两样都没有就原样给 -1。 */
function seedToCopy(node) {
    const v = seedValue(node);
    const last = node.properties ? node.properties.last_seed : undefined;
    const hasLast = typeof last === "number" && !SPECIALS.includes(last);
    if (!SPECIALS.includes(v)) return v;
    if (hasLast) return last;
    return v;
}

/** 微调 1：数字态直接 ±1；-1/-2/-3 先按语义解析成具体数字（没有上次就先摇一个），落地成固定值。 */
function stepSeed(node, dir) {
    const L = uiText(currentLang());
    const v = seedValue(node);
    const last = node.properties ? node.properties.last_seed : undefined;
    const hasLast = typeof last === "number" && !SPECIALS.includes(last);
    let base;
    if (v === SEED_INCREMENT) base = hasLast ? last + 1 : null;
    else if (v === SEED_DECREMENT) base = hasLast ? last - 1 : null;
    else if (v === SEED_RANDOM) base = hasLast ? last : null;
    else base = v;
    if (base == null) base = randSeed();
    const next = clampSeed(base + dir);
    setSeed(node, next);
    flashStatus(node, L.fixedTo.replace("{v}", next), 1600);
}

/** 数字放不下就收字号：16 位真种子在 240 宽节点里也不能截断。 */
function fitNumFont(input, s) {
    const n = String(s).length;
    const size = n <= 12 ? 20 : n === 13 ? 18 : n === 14 ? 17 : n === 15 ? 16 : n === 16 ? 15 : n === 17 ? 14 : 13;
    input.style.fontSize = size + "px";
}

function icon(name, size) {
    return xhIconHTML(name, { size: size || 13, color: "current" });
}

function mkSeedBtn(cls, iconName, iconSize, label) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "xhseed-key" + (cls ? " " + cls : "");
    // 本面板按钮自管图案（图标走 xhIconHTML）与文案 ⇒ 豁免 xh_icon_fill.js 的全页兜底扫：
    // 否则 EN 的 "+1" 会被 SYMBOL_EDGE 当成 Unicode 图案装饰，文字被洗成 " 1"。
    b.dataset.xhIconDone = "1";
    if (iconName) {
        const ic = document.createElement("span");
        ic.className = "xhseed-ic";
        ic.innerHTML = icon(iconName, iconSize || 13);
        b.appendChild(ic);
    }
    if (label) {
        const sp = document.createElement("span");
        sp.className = "xhseed-lbl";
        sp.textContent = label;
        b.appendChild(sp);
    }
    return b;
}

function flashIcon(btn, ok, ms) {
    if (!btn) return;
    const ic = btn.querySelector(".xhseed-ic");
    if (!ic) return;
    if (!btn._xhIconOrig) btn._xhIconOrig = ic.innerHTML;
    ic.innerHTML = icon(ok ? "check" : "x", 13);
    btn.classList.toggle("is-ok", !!ok);
    clearTimeout(btn._xhFlashT);
    btn._xhFlashT = setTimeout(() => {
        ic.innerHTML = btn._xhIconOrig || ic.innerHTML;
        btn.classList.remove("is-ok");
        btn._xhFlashT = 0;
    }, ms || 1000);
}

function setAria(el, txt) {
    try { el.setAttribute("aria-label", txt || ""); } catch (e) {}
}

/** 「用上次」按钮：没有上次种子就禁用。 */
function updateLastBtn(node) {
    const b = node && node._xhSeedBtns && node._xhSeedBtns.last;
    if (!b) return;
    const L = uiText(currentLang());
    const last = node.properties ? node.properties.last_seed : undefined;
    const ok = typeof last === "number" && !SPECIALS.includes(last);
    b.disabled = !ok;
    b.classList.toggle("is-ready", ok);
    b.title = ok ? L.tipLast + "  ·  " + last : L.noLast;
    setAria(b, b.title);
}

function refreshStatus(node) {
    const ui = node && node._xhSeedUI;
    if (!ui) return;
    try {
        const L = uiText(currentLang());
        const v = seedValue(node);
        if (!ui.input._xhEditing) {
            const s = String(v);
            if (ui.input.value !== s) ui.input.value = s;
            fitNumFont(ui.input, s);
        }
        const isRandom = v === SEED_RANDOM;
        const isInc = v === SEED_INCREMENT;
        const isDec = v === SEED_DECREMENT;
        const isFixed = !SPECIALS.includes(v);
        ui.segRandom.classList.toggle("is-on", isRandom);
        ui.segInc.classList.toggle("is-on", isInc);
        ui.segDec.classList.toggle("is-on", isDec);
        ui.segFixed.classList.toggle("is-on", isFixed);
        for (const [b, on] of [[ui.segRandom, isRandom], [ui.segInc, isInc], [ui.segDec, isDec], [ui.segFixed, isFixed]]) {
            if (b) b.setAttribute("aria-pressed", on ? "true" : "false");
        }
        updateLastBtn(node);
        if (ui.copy) {
            const copied = seedToCopy(node);
            ui.copy.title = L.tipCopy + "  ·  " + copied;
            setAria(ui.copy, ui.copy.title);
        }
        const f = node._xhSeedFlash;
        if (f && Date.now() < f.until) {
            ui.statusTx.textContent = f.msg;
            ui.status.classList.add("is-flash");
        } else {
            if (f) node._xhSeedFlash = null;
            ui.statusTx.textContent = statusText(node);
            ui.status.classList.remove("is-flash");
        }
        node.setDirtyCanvas && node.setDirtyCanvas(true, true);
    } catch (e) {}
}

/** 状态条闪一下（点按钮 / 排队后都用它当「事情办成了」的信号）。 */
function flashStatus(node, msg, ms) {
    if (!node || !node._xhSeedUI) return;
    node._xhSeedFlash = { msg, until: Date.now() + (ms || 1600) };
    clearTimeout(node._xhSeedFlashT);
    refreshStatus(node);
    node._xhSeedFlashT = setTimeout(() => { node._xhSeedFlash = null; refreshStatus(node); }, (ms || 1600) + 80);
}

function setSeed(node, v) {
    if (!node) return;
    if (node.seedWidget) node.seedWidget.value = v;
    const ui = node._xhSeedUI;
    if (ui && ui.input && ui.input._xhEditing) {
        ui.input._xhEditing = false;
        try { ui.input.blur(); } catch (e) {}
    }
    refreshStatus(node);
    if (_histPanel && _histPanel.style.display !== "none" && _histNode === node) renderHist(node);
    try { node.setDirtyCanvas && node.setDirtyCanvas(true, true); } catch (e) {}
}

function commitInput(node) {
    const ui = node && node._xhSeedUI;
    if (!ui) return;
    const raw = String(ui.input.value == null ? "" : ui.input.value).trim();
    ui.input._xhEditing = false;
    if (!/^[+-]?\d+$/.test(raw)) { refreshStatus(node); return; }
    const n = Number(raw);
    if (!Number.isFinite(n)) { refreshStatus(node); return; }
    const v = clampSeed(n);
    if (v !== seedValue(node)) setSeed(node, v);
    else refreshStatus(node);
}

/** 语言切换 / 载入后：把按钮文字、提示、状态条一起刷成当前语言。 */
function refreshUI(node) {
    if (!node) return;
    const L = uiText(currentLang());
    const ui = node._xhSeedUI;
    const bs = node._xhSeedBtns;
    if (ui) {
        ui.input.title = L.tipInput;
        const seedLabel = t(currentLang(), "widgets", "seed") || "seed";
        setAria(ui.input, seedLabel);
        if (bs) {
            for (const [k, tip] of [["down", L.tipDown], ["up", L.tipUp]]) {
                const b = bs[k];
                if (!b) continue;
                b.title = tip;
                setAria(b, tip);
            }
            ui.segRandom.textContent = L.segRandom;
            ui.segInc.textContent = L.segInc;
            ui.segDec.textContent = L.segDec;
            ui.segFixed.textContent = L.segFixed;
            ui.segRandom.title = L.tipSegRandom;
            ui.segInc.title = L.tipSegInc;
            ui.segDec.title = L.tipSegDec;
            ui.segFixed.title = L.tipSegFixed;
            setAria(ui.segRandom, L.tipSegRandom);
            setAria(ui.segInc, L.tipSegInc);
            setAria(ui.segDec, L.tipSegDec);
            setAria(ui.segFixed, L.tipSegFixed);
            bs.roll.title = L.tipRoll;
            setAria(bs.roll, L.tipRoll);
            bs.hist.title = L.tipHist;
            setAria(bs.hist, L.tipHist);
            bs.copy.title = L.tipCopy;
            setAria(bs.copy, L.tipCopy);
            if (bs.copy.querySelector(".xhseed-lbl")) bs.copy.querySelector(".xhseed-lbl").textContent = L.btnCopy;
            if (bs.roll.querySelector(".xhseed-lbl")) bs.roll.querySelector(".xhseed-lbl").textContent = L.btnRoll;
            if (bs.last && bs.last.querySelector(".xhseed-lbl")) bs.last.querySelector(".xhseed-lbl").textContent = L.btnLast;
        }
        if (ui.status) ui.status.title = L.tipHist;
    }
    // 语言切换时把正在闪的旧语言提示清掉，免得中英混排
    node._xhSeedFlash = null;
    // 历史浮层正开着就按新语言重画（「昨天 / Yest.」和时间标签跟着切）
    if (_histPanel && _histPanel.style.display !== "none" && _histNode === node) {
        try { renderHist(node); } catch (e) {}
    }
    refreshStatus(node);
}

// ── 种子记录浮层（点状态条 / 历史键弹出；读 node.properties.seed_history）──
// 单例元素挂 document.body —— DOM widget 的容器会裁切溢出，浮层必须跳出节点。
let _histPanel = null;
let _histNode = null;

function ensureHistPanel() {
    if (_histPanel) return _histPanel;
    const p = document.createElement("div");
    p.className = "xhseed-hist";
    const head = document.createElement("div");
    head.className = "xhseed-hist-head";
    const title = document.createElement("div");
    title.className = "xhseed-hist-title";
    const clear = document.createElement("button");
    clear.type = "button";
    clear.className = "xhseed-hist-clear";
    clear.onclick = (e) => {
        e.stopPropagation();
        const n = _histNode;
        if (n) {
            if (!n.properties) n.properties = {};
            n.properties[HIST_PROP] = [];
            n.properties[HIST_AT_PROP] = {};
        }
        renderHist(n);
        refreshStatus(n);
        flashStatus(n, uiText(currentLang()).histCleared, 1200);
    };
    head.append(title, clear);
    const body = document.createElement("div");
    body.className = "xhseed-hist-body";
    p.append(head, body);
    // 浮层内的任何操作都不能漏到画布（否则点一下就把节点拖走了）
    ["pointerdown", "mousedown", "click", "dblclick", "wheel"].forEach((ev) =>
        p.addEventListener(ev, (e) => e.stopPropagation())
    );
    document.body.appendChild(p);
    _histPanel = p;
    return p;
}

/** 把列表按当前节点重画（每次打开都重画，不必缓存） */
function renderHist(node) {
    const p = ensureHistPanel();
    if (!p) return;
    const L = uiText(currentLang());
    p.querySelector(".xhseed-hist-title").textContent = L.histTitle;
    const cl = p.querySelector(".xhseed-hist-clear");
    cl.innerHTML = icon("trash-2", 11) + '<span class="xhseed-hlbl"></span>';
    const clLbl = cl.querySelector(".xhseed-hlbl");
    if (clLbl) clLbl.textContent = L.histClear;
    cl.title = L.histClear;
    setAria(cl, L.histClear);

    const body = p.querySelector(".xhseed-hist-body");
    body.innerHTML = "";
    if (!node) return;
    const hist = getHistory(node);
    cl.disabled = hist.length === 0;

    if (!hist.length) {
        const empty = document.createElement("div");
        empty.className = "xhseed-hist-empty";
        empty.textContent = L.histEmpty;
        body.appendChild(empty);
        return;
    }

    const cur = seedValue(node);
    const at = getHistAt(node);
    hist.forEach((s, i) => {
        const row = document.createElement("div");
        row.className = "xhseed-hist-row" + (s === cur ? " is-cur" : "");

        const idx = document.createElement("div");
        idx.className = "xhseed-hist-idx";
        idx.textContent = String(i + 1);

        const val = document.createElement("div");
        val.className = "xhseed-hist-val";
        val.textContent = String(s);
        val.title = String(s);

        // 时间：（今天）HH:MM / 昨天 / MM-DD / YY-MM-DD；老记录没时间戳就不显示
        const ts = at[String(s)];
        const hasTs = typeof ts === "number" && Number.isFinite(ts) && ts > 0;
        let timeEl = null;
        if (hasTs) {
            timeEl = document.createElement("div");
            timeEl.className = "xhseed-hist-time";
            timeEl.textContent = fmtHistTime(ts, L.histYest);
            timeEl.title = fmtHistFull(ts);
        }
        row.title = L.histUseTip + "  ·  " + s + (hasTs ? "  ·  " + fmtHistFull(ts) : "");

        const cp = mkSeedBtn("xhseed-hist-cp", "copy", 12);
        cp.title = L.histCopyTip;
        setAria(cp, L.histCopyTip);
        cp.onclick = (e) => {
            e.stopPropagation();
            copyText(String(s), (ok) => {
                flashIcon(cp, ok, 900);
                flashStatus(node, ok ? L.copied.replace("{v}", s) : L.copyFail, 1400);
            });
        };

        row.onclick = (e) => {
            e.stopPropagation();
            setSeed(node, s);
            hideHist();
            flashStatus(node, L.fixedTo.replace("{v}", s), 1800);
        };

        row.append(idx, val);
        if (timeEl) row.append(timeEl);
        row.append(cp);
        body.appendChild(row);
    });
}

function pad2(n) { return n < 10 ? "0" + n : String(n); }
function sameYmd(a, b) { return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }

/** 历史行的小时间标签：今天 HH:MM，昨天「昨天」/Yest.，今年 MM-DD，跨年 YY-MM-DD（完整时间在 title）。 */
function fmtHistTime(ts, yestLabel) {
    const d = new Date(ts), now = new Date();
    if (sameYmd(d, now)) return pad2(d.getHours()) + ":" + pad2(d.getMinutes());
    const yest = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    if (sameYmd(d, yest)) return yestLabel || "昨天";
    const md = pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
    return d.getFullYear() === now.getFullYear() ? md : pad2(d.getFullYear() % 100) + "-" + md;
}

function fmtHistFull(ts) {
    const d = new Date(ts);
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()) + " " + pad2(d.getHours()) + ":" + pad2(d.getMinutes()) + ":" + pad2(d.getSeconds());
}

const _histDocDown = (e) => {
    if (!_histPanel || _histPanel.style.display === "none") return;
    if (_histPanel.contains(e.target)) return;
    // 点在「开它的那根状态条 / 历史键」上不算外部 —— 交给它们自己的 click 去做开/关切换
    const anchor = _histNode && _histNode._xhSeedStatusEl;
    if (anchor && anchor.contains(e.target)) return;
    const hb = _histNode && _histNode._xhSeedBtns && _histNode._xhSeedBtns.hist;
    if (hb && hb.contains(e.target)) return;
    hideHist();
};
const _histDocKey = (e) => { if (e.key === "Escape") hideHist(); };

function showHist(node) {
    const p = ensureHistPanel();
    _histNode = node;
    renderHist(node);
    p.style.visibility = "hidden";
    p.style.display = "block";
    // getBoundingClientRect 是缩放后的屏幕坐标，配 position:fixed 在任何画布缩放下都准
    const anchor = (node && node._xhSeedStatusEl) || (node && node._xhSeedUI && node._xhSeedUI.root);
    const r = anchor ? anchor.getBoundingClientRect() : { left: 200, right: 420, top: 200, bottom: 226 };
    const pw = p.offsetWidth, ph = p.offsetHeight;
    const vw = window.innerWidth || 1200, vh = window.innerHeight || 800;
    const left = Math.max(6, Math.min(r.left, vw - pw - 6));
    let top = r.bottom + 6;
    if (top + ph > vh - 6) top = Math.max(6, r.top - ph - 6);
    p.style.left = left + "px";
    p.style.top = top + "px";
    p.style.visibility = "visible";
    document.addEventListener("pointerdown", _histDocDown, true);
    document.addEventListener("keydown", _histDocKey, true);
}

function hideHist() {
    if (_histPanel) _histPanel.style.display = "none";
    _histNode = null;
    document.removeEventListener("pointerdown", _histDocDown, true);
    document.removeEventListener("keydown", _histDocKey, true);
}

function toggleHist(node) {
    if (_histPanel && _histPanel.style.display !== "none" && _histNode === node) hideHist();
    else showHist(node);
}

/** 原生 seed 控件（Vue 行）藏掉：我们的面板就是它的界面，value 仍留在 widgets 里照常存档。
 *  与 xh_audio_load.js 的 setWidgetHiddenVis 同一套写法：w.hidden（Vue 主机制）+
 *  computeSize/getMinHeight/computeLayoutSize/draw/mouse（老画布兜底）+ element display:none。 */
function hideNativeSeedWidget(w) {
    if (!w || w._xhSeedNativeHidden) return;
    w._xhSeedNativeHidden = true;
    try { w.hidden = true; } catch (e) {}
    try { w.computeSize = () => [0, -4]; } catch (e) {}
    try { w.getMinHeight = () => 0; } catch (e) {}
    try { w.computeLayoutSize = () => ({ minHeight: 0, maxHeight: 0, minWidth: 0, maxWidth: 1e6 }); } catch (e) {}
    try { w.draw = () => {}; } catch (e) {}
    try { w.mouse = () => false; } catch (e) {}
    if (w.element) { try { w.element.style.display = "none"; } catch (e) {} }
}

function makeSeedUI(node) {
    ensureSeedStyle();
    const L = uiText(currentLang());

    const root = document.createElement("div");
    root.className = "xhseed-ui";

    // ① 大数字槽：[−] [真种子] [+]
    const numSlot = document.createElement("div");
    numSlot.className = "xhseed-slot xhseed-numslot";
    const down = mkSeedBtn("xhseed-step", "minus", 14);
    down.title = L.tipDown;
    setAria(down, L.tipDown);
    const input = document.createElement("input");
    input.type = "text";
    input.inputMode = "numeric";
    input.autocomplete = "off";
    input.spellcheck = false;
    input.className = "xhseed-input";
    input.value = String(seedValue(node));
    input.title = L.tipInput;
    fitNumFont(input, input.value);
    const up = mkSeedBtn("xhseed-step", "plus", 14);
    up.title = L.tipUp;
    setAria(up, L.tipUp);

    down.onclick = (e) => { e.stopPropagation(); stepSeed(node, -1); };
    up.onclick = (e) => { e.stopPropagation(); stepSeed(node, +1); };

    input.addEventListener("focus", () => {
        input._xhEditing = true;
        requestAnimationFrame(() => { try { input.select(); } catch (e) {} });
    });
    input.addEventListener("blur", () => { input._xhEditing = false; });
    input.addEventListener("keydown", (e) => {
        e.stopPropagation();
        if (e.key === "Enter") { e.preventDefault(); input.blur(); }
        else if (e.key === "Escape") {
            e.preventDefault();
            input._xhCancel = true;
            input._xhEditing = false;
            input.blur();
            refreshStatus(node);
            setTimeout(() => { input._xhCancel = false; }, 0);
        }
    });
    input.addEventListener("change", () => {
        if (input._xhCancel) { input._xhCancel = false; refreshStatus(node); return; }
        commitInput(node);
    });
    numSlot.append(down, input, up);

    // ② 模式分段：随机 | 每次+1 | 每次−1 | 固定（对应官方 control_after_generate 四模式）
    const modeSlot = document.createElement("div");
    modeSlot.className = "xhseed-slot xhseed-mode";
    const segRandom = mkSeedBtn("xhseed-seg", null, 0, L.segRandom);
    const segInc = mkSeedBtn("xhseed-seg", null, 0, L.segInc);
    const segDec = mkSeedBtn("xhseed-seg", null, 0, L.segDec);
    const segFixed = mkSeedBtn("xhseed-seg", null, 0, L.segFixed);
    segRandom.title = L.tipSegRandom;
    segInc.title = L.tipSegInc;
    segDec.title = L.tipSegDec;
    segFixed.title = L.tipSegFixed;
    setAria(segRandom, L.tipSegRandom);
    setAria(segInc, L.tipSegInc);
    setAria(segDec, L.tipSegDec);
    setAria(segFixed, L.tipSegFixed);
    segRandom.onclick = (e) => {
        e.stopPropagation();
        setSeed(node, SEED_RANDOM);
    };
    segInc.onclick = (e) => {
        e.stopPropagation();
        setSeed(node, SEED_INCREMENT);
    };
    segDec.onclick = (e) => {
        e.stopPropagation();
        setSeed(node, SEED_DECREMENT);
    };
    segFixed.onclick = (e) => {
        e.stopPropagation();
        const v = seedValue(node);
        if (!SPECIALS.includes(v)) return;
        const last = node.properties ? node.properties.last_seed : undefined;
        const hasLast = typeof last === "number" && !SPECIALS.includes(last);
        // 从递增/递减切过来就按当前语义落地（-2 → last+1，-3 → last-1），别差 1
        let s;
        if (v === SEED_INCREMENT && hasLast) s = last + 1;
        else if (v === SEED_DECREMENT && hasLast) s = last - 1;
        else s = hasLast ? last : randSeed();
        setSeed(node, clampSeed(s));
    };
    modeSlot.append(segRandom, segInc, segDec, segFixed);

    // ③ 动作胶囊：[新随机] [历史] [用上次] [复制]
    const actSlot = document.createElement("div");
    actSlot.className = "xhseed-slot xhseed-acts";
    const roll = mkSeedBtn("xhseed-act", "dices", 13, L.btnRoll);
    roll.title = L.tipRoll;
    setAria(roll, L.tipRoll);
    roll.onclick = (e) => {
        e.stopPropagation();
        const s = randSeed();
        setSeed(node, s);
        flashStatus(node, L.fixedTo.replace("{v}", s), 1800);
    };
    const hist = mkSeedBtn("xhseed-act xhseed-act-icon", "history", 13);
    hist.title = L.tipHist;
    setAria(hist, L.tipHist);
    hist.onclick = (e) => { e.stopPropagation(); toggleHist(node); };
    const last = mkSeedBtn("xhseed-act", "undo-2", 13, L.btnLast);
    last.onclick = (e) => {
        e.stopPropagation();
        const lv = node.properties ? node.properties.last_seed : undefined;
        if (typeof lv === "number" && !SPECIALS.includes(lv)) {
            setSeed(node, lv);
            flashStatus(node, L.fixedTo.replace("{v}", lv), 1800);
        } else {
            flashStatus(node, L.noLast, 1800);
        }
    };
    const copy = mkSeedBtn("xhseed-act", "copy", 13, L.btnCopy);
    copy.onclick = (e) => {
        e.stopPropagation();
        const v = seedToCopy(node);
        copyText(String(v), (ok) => {
            flashIcon(copy, ok, 900);
            flashStatus(node, ok ? L.copied.replace("{v}", v) : L.copyFail, 1600);
        });
    };
    actSlot.append(roll, hist, last, copy);

    // ④ 状态行（可点开历史；左侧小钟表图案暗示可点）
    const status = document.createElement("div");
    status.className = "xhseed-status";
    status.title = L.tipHist;
    const stIco = document.createElement("span");
    stIco.className = "xhseed-st-ico";
    stIco.innerHTML = icon("history", 11);
    const statusTx = document.createElement("span");
    statusTx.className = "xhseed-st-tx";
    statusTx.textContent = statusText(node);
    status.append(stIco, statusTx);
    status.onclick = (e) => { e.stopPropagation(); toggleHist(node); };

    root.append(numSlot, modeSlot, actSlot, status);

    // 冒泡阶段拦截（绝不用捕获 —— 捕获会掐死输入框 / 按钮自己的 handler）
    ["pointerdown", "mousedown", "dblclick", "click", "keydown", "wheel"].forEach((ev) =>
        root.addEventListener(ev, (e) => e.stopPropagation())
    );

    node._xhSeedUI = { root, input, down, up, segRandom, segInc, segDec, segFixed, roll, hist, last, copy, status, statusTx };
    node._xhSeedBtns = { random: segRandom, inc: segInc, dec: segDec, fixed: segFixed, roll, hist, last, copy, down, up };
    node._xhSeedStatusEl = status;
    node._xhSeedStatusTx = statusTx;

    let w = null;
    try {
        w = node.addDOMWidget("xh_seed_ui", "custom", root, {
            serialize: false,
            hideOnZoom: false,
            getMinHeight: () => UI_HEIGHT,
        });
    } catch (e) {
        console.warn("[XiaoHei-种子] 面板挂载失败:", e);
    }
    if (w) {
        // 序列化加固（同 makeXHToolbar）：新前端会无视 options.serialize=false
        try {
            w.serialize = false;
            if (w.options) w.options.serialize = false;
            w.serializeValue = () => undefined;
        } catch (e) {}
        lockDomWidgetHeight(w, UI_HEIGHT);
    }
    refreshStatus(node);
    return w;
}

// ---- 中/EN ----
function applyLang(node, lang) {
    if (!node) return;
    lang = lang || currentLang();
    try {
        const want = t(lang, "nodes", NODE_TYPE);
        const zhT = XH_I18N.zh.nodes[NODE_TYPE];
        const enT = XH_I18N.en.nodes[NODE_TYPE];
        if (want && (!node.title || node.title === zhT || node.title === enT)) node.title = want;

        if (node.widgets) {
            for (const w of node.widgets) {
                if (!w || !w.name) continue;
                const lb = t(lang, "widgets", w.name);
                if (lb) w.label = lb;
            }
        }

        const applySlots = (arr) => {
            if (!arr) return;
            for (const s of arr) {
                const lb = t(lang, "slots", s && s.name);
                if (lb) s.label = lb;
            }
        };
        applySlots(node.inputs);
        applySlots(node.outputs);

        try {
            node.graph?.trigger?.("node:slot-label:changed", { nodeId: node.id, slotType: 1 });
            node.graph?.trigger?.("node:slot-label:changed", { nodeId: node.id, slotType: 2 });
        } catch (e) {}
        refreshUI(node);
        try { node.setDirtyCanvas && node.setDirtyCanvas(true, true); } catch (e) {}
    } catch (e) {
        console.warn("[XiaoHei-种子] 应用语言失败:", e);
    }
}

function nodesOfType() {
    try {
        return (app.graph?.nodes || app.graph?._nodes || []).filter((n) => n.type === NODE_TYPE);
    } catch (e) { return []; }
}
function applyLangToAll() {
    const lang = currentLang();
    for (const n of nodesOfType()) applyLang(n, lang);
    try { app.graph?.setDirtyCanvas?.(true, true); } catch (e) {}
}

app.registerExtension({
    name: "XH.Seed",

    async beforeRegisterNodeDef(nodeType, nodeData) {
        if (nodeData.name !== NODE_TYPE) return;

        const origOnCreated = nodeType.prototype.onNodeCreated;
        nodeType.prototype.onNodeCreated = function () {
            const r = origOnCreated ? origOnCreated.apply(this, arguments) : undefined;
            const node = this;
            try {
                node.serialize_widgets = true;

                // ① 不挂空工具条：本节点内容区工具条没有按钮（中/EN 走官方选中工具条），
                //    makeXHToolbar 现在也不再创建 中/EN 键 ⇒ 挂了只会多一条 28px 空白行。
                //    （xh_image_tools_lang.js 的自动工具条也已把 XHSeed 排除，见该文件。）
                node._xhLangBtn = null;

                // ② 处理自带 widget：删掉 control_after_generate（它会把 -1 改写成随机数，抢我们的活）
                for (let i = (node.widgets || []).length - 1; i >= 0; i--) {
                    const w = node.widgets[i];
                    if (w.name === "control_after_generate") node.widgets.splice(i, 1);
                    else if (w.name === "seed") node.seedWidget = w;
                }
                if (node.seedWidget) {
                    node.seedWidget.value = SEED_RANDOM; // 默认 -1 = 每次随机（同 rgthree）
                    hideNativeSeedWidget(node.seedWidget); // 原生种子行藏掉，界面由下方自定义面板接管
                    // 手改数字也要刷新状态条（只包一层，不覆盖原回调）
                    if (!node.seedWidget._xhSeedHooked) {
                        node.seedWidget._xhSeedHooked = true;
                        const origCb = node.seedWidget.callback;
                        node.seedWidget.callback = function () {
                            const rr = origCb ? origCb.apply(this, arguments) : undefined;
                            refreshStatus(node);
                            return rr;
                        };
                    }
                }

                // ③ 大数字 + 随机/固定分段 + 动作胶囊 + 状态条（单个 DOM 面板，serialize:false）
                makeSeedUI(node);
                // Vue 节点可能在 onNodeCreated 之后才挂载原生控件元素，补一次 DOM 兜底
                setTimeout(() => { try { if (node.seedWidget) hideNativeSeedWidget(node.seedWidget); if (node.seedWidget && node.seedWidget.element) node.seedWidget.element.style.display = "none"; } catch (e) {} }, 0);

                // ④ 排队拿到真种子后的界面反馈
                node.__xhSeedGotSeed = (s) => {
                    if (!node.properties) node.properties = {};
                    node.properties.last_seed = s;
                    pushHistory(node, s);          // 第 1 次、第 2 次…都留档（最多 10 条）
                    updateLastBtn(node);
                    // 列表正开着就实时补上这一条，不用关掉重开
                    if (_histPanel && _histPanel.style.display !== "none" && _histNode === node) renderHist(node);
                    flashStatus(node, uiText(currentLang()).used.replace("{v}", s), 2600);
                    try { node.setDirtyCanvas && node.setDirtyCanvas(true, true); } catch (e) {}
                };

                live.add(node);
                const origOnRemoved = node.onRemoved;
                node.onRemoved = function () {
                    live.delete(node);
                    return origOnRemoved ? origOnRemoved.apply(this, arguments) : undefined;
                };

                applyLang(node);
            } catch (e) {
                console.warn("[XiaoHei-种子] 界面创建失败:", e);
            }
            return r;
        };

        //  载入 / 切换工作流后恢复（onNodeCreated 时 widgets 还是默认值）
        const origOnConfigure = nodeType.prototype.onConfigure;
        nodeType.prototype.onConfigure = function () {
            const r = origOnConfigure ? origOnConfigure.apply(this, arguments) : undefined;
            try {
                if (!this.seedWidget) {
                    this.seedWidget = (this.widgets || []).find((w) => w && w.name === "seed");
                }
                if (this.seedWidget) {
                    hideNativeSeedWidget(this.seedWidget);
                    if (this.seedWidget.element) this.seedWidget.element.style.display = "none";
                }
                refreshUI(this);
            } catch (e) {}
            return r;
        };

        const origOnRemoved = nodeType.prototype.onRemoved;
        nodeType.prototype.onRemoved = function () {
            releaseButtons(this);
            live.delete(this);
            if (_histNode === this) hideHist();
            return origOnRemoved ? origOnRemoved.apply(this, arguments) : undefined;
        };
    },

    async setup() {
        // 语言变更 + 工作流载入重刷 —— 统一走 kit（见 web/xh_ui_kit.js）
        onLangChanged(() => applyLangToAll());
    },
});
