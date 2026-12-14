// XiaoHei 计时器 - Nodes 2.0 兼容（修复版 + 中英文切换）
//
//  2026-11-02 修「归零」三连（用户实测：切工作流再切回来 / 进子图再出来 / 队列没跑完也归零）
//   根因 A：计时状态只挂在 JS 实例字段（_startTime / _running）上。
//           官方前端载入工作流是「销毁重建」节点实例
//           （LGraph.configure → clear() → LiteGraph.createNode() → node.configure() → onNodeCreated 重跑），
//           实例字段必丢；能跨实例活着的只有 node.properties（官方 LGraphNode.configure 会把它恢复回来，
//           且 serialize 时会写回工作流 JSON）。
//   根因 B：后端 execution.py 的 execution_start / execution_success 是「每条 prompt 一次」
//           （都写在 execute_async 里）⇒ 批量队列里第 2 条一开始就把表清零、
//           第 1 条一跑完就把表停了 ⇒ 表显示的其实只是「最后一条 prompt 的耗时」。
//   修法：① 状态双载体（内存 Map + node.properties）+ onConfigure 里续表
//         ② execution_start 不重置「已经在跑」的表
//         ③ execution_success 改成「队列排空才停」，批量队列显示整轮总耗时
const { app } = window.comfyAPI.app;
const { api } = window.comfyAPI.api;
import { onLangEvent, ensureLangBridge, makeXHToolbar, releaseButtons , paintBarBtn, xhIconHTML} from "./xh_ui_kit.js";
import { xhSpeak, xhWarmup } from "./xh_speech.js";

// ① 语言桥：window.XH_LANG 变 accessor —— 赋值即写 localStorage + 广播 xh:lang-changed
ensureLangBridge();
// ② 家族同步：别的 XiaoHei 节点切语言时，所有计时器跟着切（本节点是自绘 DOM）
onLangEvent((e) => {
    const lang = (e.detail && e.detail.lang) || window.XH_LANG || "zh";
    try {
        forEachTimer((n) => {
            n._lang = lang;
            if (LABELS[lang]) n.title = LABELS[lang].title;
            // 「中/EN」按钮的换字由 kit 的全局集合负责，这里不再自己刷
            if (n._resetBtn && LABELS[lang]) n._resetBtn.textContent = LABELS[lang].reset;
            if (n._remindBtn && LABELS[lang]) {
                n._remindBtn.innerHTML = xhIconHTML("bell", { size: 14, color: "current" }) +
                    "<span>" + LABELS[lang].remind + "</span>";
                try { RemindPanel.syncBtn(n, timerState(n)); } catch (e3) {}
            }
            try { SkinPanel.syncBtn(n); } catch (e4) {}
        });
        // 风格浮层开着的话也跟着换名字
        try { if (SkinPanel.el && SkinPanel.el.style.display !== "none") SkinPanel.render(); } catch (e5) {}
        // 提醒浮层面板开着的话也跟着刷文案
        try { if (typeof refreshRemindPanel === "function") refreshRemindPanel(); } catch (err2) {}
        app.graph?.setDirtyCanvas?.(true, true);
    } catch (err) {}
});

// ---- 节点自身配色（与 XH_LoraStack / XH_Slider / XH_Toolbox 分组控制 同一套：去官方重复色，12 色高辨识度 + 自定义取色器）----

const NODE_TYPE = "XHTimer";
let _timerListenersBound = false;

// 中英文文字
const LABELS = {
    zh: { title: "计时器 XiaoHei", reset: " 重置", remind: " 提醒", remindTitle: "定时提醒", remindOn: "已开启，每", remindOff: "已关闭", every: "每隔", minute: "分钟", hint: "每满设定分钟播报一次", hintStop: "跑完自动播报总用时（无需开关）", quick: "快捷", preview: "试听",
        skin: " 风格", skinTitle: "数字风格" },
    en: { title: "Timer XiaoHei", reset: " Reset", remind: " Remind", remindTitle: "Time reminder", remindOn: "On, every", remindOff: "Off", every: "Every", minute: "min", hint: "Announces at each interval", hintStop: "Auto-announces total time on finish (no toggle)", quick: "Quick", preview: "Test",
        skin: " Style", skinTitle: "Digit style" },
};

// ---- 数字风格（2026-12-14）--------------------------------------------------
//  用户：「数字太单调了，加几个风格」→ 定 8 档。
//  设计约束（都是他自己立的规矩，改风格不能破）：
//   ① 必须亮堂清楚 —— 所以全部 8 档的字面亮度都 ≥ 7:1（main 检查表见 nightly 日志）。
//      ⛔ 不做空心描边霓虹（细笔画缩小即糊）、⛔ 不做七段码（形状廉价，已撤过一次）。
//   ② 只换「字的材质」，不动字号/厚度/布局 —— 字号逻辑一行不改，厚度改由 CSS 变量驱动。
//   ③ 老工作流没有 skin 字段 ⇒ 默认 white = 现在这一版，打开完全不变。
//  三族：金属（white/gold/silver，渐变 + 字外厚度）、荧光（amber/green/blue/red，
//        自身发光 + 底板强制压黑）、极简（plain，纯平面）。
const SKINS = ["white", "gold", "silver", "amber", "green", "blue", "red", "plain"];
const SKIN_DEFAULT = "white";
//  荧光档：必须给深底，否则浅色主题下钢面板是中灰、荧光对比度掉到 2:1 看不清
const SKIN_GLOW = new Set(["amber", "green", "blue", "red"]);
//  字色不透明的金属档：靠 drop-shadow 做厚度（color 动画管不到它们）
const SKIN_METAL = new Set(["gold", "silver"]);

const SKIN_NAMES = {
    zh: { white: "亮白立体", gold: "熔金浮雕", silver: "钛钢冷银", amber: "荧光琥珀", green: "荧光翠绿", blue: "荧光冰蓝", red: "警示血红", plain: "素白平面" },
    en: { white: "Bright 3D", gold: "Molten gold", silver: "Cold steel", amber: "Amber glow", green: "Green glow", blue: "Ice blue glow", red: "Alert red", plain: "Flat white" },
};

// ---- 语音播报（计时器完成 / 定时提醒 共用）--------------------------------
//  数字每次都变，没法预生成音频文件 ⇒ 用浏览器 speechSynthesis 现场念中文。
//  只在本地 ComfyUI 跑图时触发：RunningHub 云端不经过本机浏览器。
//  浏览器要求先有用户交互才能播音；“点运行/点铃铛”本身就是交互，天然满足。
const SPEAK = {
    _last: 0,
    unlocked: false,
    unlock() {
        if (this.unlocked || !("speechSynthesis" in window)) return;
        try {
            // 预热：首次真实点击时同步唤醒浏览器语音引擎（走家族共享队列）。
            //  跑完播报是几十秒后的异步触发，不在用户手势栈里，Chrome 可能静默拦。
            xhWarmup();
            this.unlocked = true;
        } catch (e) {}
    },
    // 中文数字（播报用，≤99 够用）
    //  ⚠️“两”只用在单独的 2（两分钟）；复合数里必须念“二”（十二/三十二，不是十两/三十两）
    cnNum(n) {
        n = Math.max(0, Math.round(n));
        const d = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九"];
        if (n === 2) return "两";
        if (n < 10) return d[n];
        if (n < 20) return "十" + (n % 10 ? d[n % 10] : "");
        const t = Math.floor(n / 10), o = n % 10;
        return d[t] + "十" + (o ? d[o] : "");
    },
    // 定时提醒：“已运行两分钟” / “已运行十分钟”
    running(nMin) {
        this.say("已运行" + this.cnNum(nMin) + "分钟");
    },
    // 完成播报：“用时三十二秒零一” / “用时一分零五秒”
    finish(ms) {
        const v = Math.max(0, ms | 0);
        const totalSec = Math.floor(v / 1000);
        const cs = Math.floor((v % 1000) / 10);
        const mm = Math.floor(totalSec / 60);
        const ss = totalSec % 60;
        let txt = "用时";
        if (mm > 0) txt += this.cnNum(mm) + "分";
        if (ss > 0 || mm > 0) txt += this.cnNum(ss) + "秒";
        else txt += "零秒";
        if (cs > 0) {
            // 百分秒逐位念：01 → 零一，12 → 一二（避免听成“十二秒”）
            const dg = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九"];
            txt += dg[Math.floor(cs / 10)] + dg[cs % 10];
        }
        this.say(txt);
    },
    say(txt) {
        if (!txt || !("speechSynthesis" in window)) return;
        // 播报交给家族共享队列排队：不再自己 cancel，避免掐掉其他模块的播报。
        //  （原注释里的「桌宠」已于 2026-11-19 从家族分离。）
        //  防抖交给队列的 FIFO + 完成播报的 finishAnnounced 去重，这里不按时间吞消息。
        try { xhSpeak(txt, { rate: 1, pitch: 1 }); } catch (e) {}
    },
};

// ---- 状态载体（2026-11-02）----------------------------------------------------
//  为什么不能只放 JS 实例字段：官方前端载入工作流会「销毁重建」节点实例，实例字段必丢。
//  为什么不能只放 node.properties：工作流状态在切换时可能是「快照」，存档里的值不一定是最新。
//    ⇒ 双载体：内存 Map（key = 所属图 id : 节点 id，跨实例稳定、跨工作流不串号）
//               + node.properties.xh_timer（同一个对象引用 ⇒ 保存工作流时一起带走，刷新页面也还在）。
const ST_KEY = "xh_timer";
const _MEM = new Map(); // key: `${graphId}:${nodeId}` → 状态对象

// 取节点的稳定键：所属图 id + 节点 id（图 id 来自工作流 JSON 的 id 字段，切换工作流不会串）
function stateKey(node) {
    try {
        const gid = node.graph && node.graph.id;
        const nid = node.id;
        if (gid === undefined || gid === null) return null;
        if (nid === undefined || nid === null || nid === -1) return null;
        return `${gid}:${nid}`;
    } catch (e) {
        return null;
    }
}

// 取（并补齐）本节点的状态对象；内存里的优先于存档里的
function timerState(node) {
    if (!node) return null;
    if (!node.properties) node.properties = {};
    const key = stateKey(node);
    let st = key ? _MEM.get(key) : null;
    if (!st) {
        const propSt = node.properties[ST_KEY];
        st = (propSt && typeof propSt === "object" && !Array.isArray(propSt))
            ? propSt
            : { running: false, startMs: 0, elapsedMs: 0 };
        if (typeof st.running !== "boolean") st.running = false;
        if (typeof st.startMs !== "number" || !isFinite(st.startMs)) st.startMs = 0;
        if (typeof st.elapsedMs !== "number" || !isFinite(st.elapsedMs)) st.elapsedMs = 0;
        // 定时提醒配置（2026-11-19）：随 node.properties 存档，刷新/切工作流都还在
        if (typeof st.remindOn !== "boolean") st.remindOn = false;
        if (typeof st.remindMin !== "number" || !isFinite(st.remindMin) || st.remindMin < 1) st.remindMin = 1;
        st.remindMin = Math.max(1, Math.min(120, Math.round(st.remindMin)));
        // 本轮已播报到第几个整分钟（防同一分钟重复播）——不存档语义，切实例后从档恢复也行
        if (typeof st.remindedN !== "number" || !isFinite(st.remindedN)) st.remindedN = 0;
        if (typeof st.finishAnnounced !== "boolean") st.finishAnnounced = false;
    }
    node.properties[ST_KEY] = st;   // 回写 ⇒ 与内存里的是同一个对象，保存工作流时一起走
    if (key) {
        _MEM.set(key, st);
        if (_MEM.size > 500) {       // 防无限增长（老条目没用了就清一批）
            const it = _MEM.keys();
            for (let i = 0; i < 100; i++) {
                const k = it.next();
                if (k.done) break;
                _MEM.delete(k.value);
            }
        }
    }
    return st;
}

// 毫秒 → mm:ss:cc（cc = 百分秒）
function fmtElapsed(ms) {
    const v = ms > 0 ? ms : 0;
    const s = Math.floor(v / 1000);
    const cs = Math.floor((v % 1000) / 10);
    const mm = String(Math.floor(s / 60)).padStart(2, "0");
    const ss = String(s % 60).padStart(2, "0");
    const cc = String(cs).padStart(2, "0");
    return `${mm}:${ss}:${cc}`;
}

//  2026-12-13 分层排版：把毫秒拆成三段（分 / 秒 / 厘秒）+ 整秒数。
//    整秒数给「冒号节拍」判进位用（只有真的跨秒才跳一次）。
function splitElapsed(ms) {
    const v = ms > 0 ? ms : 0;
    const s = Math.floor(v / 1000);
    return [
        String(Math.floor(s / 60)).padStart(2, "0"),
        String(s % 60).padStart(2, "0"),
        String(Math.floor((v % 1000) / 10)).padStart(2, "0"),
        s,
    ];
}

//  整秒进位时让两个冒号跳一下（0.26s 一次性）。
//    同颗连跳要重放 ⇒ remove → 强制 reflow → add（与按钮扫光同一套写法）。
function colonTick(node) {
    const p = node && node._parts;
    if (!p || !p.c1) return;
    try {
        p.c1.classList.remove("xh-tm-tick");
        //  remove → 强制 reflow → add：同一颗冒号连续两秒都能重放（El 有 offsetWidth，直接用）
        void (p.c1.getBoundingClientRect ? p.c1.getBoundingClientRect().width : 0);
        p.c1.classList.add("xh-tm-tick");
    } catch (e) {}
}

// ---- ⓪ 读数显示（2026-12-13 v7：段码 → 亮白立体字）----------------------------
//   演化轨迹（用户逐轮回话，每一轮都否掉了上一版）：
//     v5 段码（用户给微波炉屏截图，要「电子表那种数字」）
//     → 用户：「没有那种高级感，想要金属光泽」
//     → 用户：「如果不清晰、不清楚的话，那也不太好，计时器就是让人看的，要亮堂堂的」
//     → v7：段码整块撤掉，回到系统字体，亮度优先、立体靠字外暗部。
//
//   v7 三条判据（都是算出来/量出来的，不是喜好）：
//   ① 段码撤掉：段码的视觉语义是「微波炉/闹钟/体重秤」= 廉价家电读数。
//      形状自带廉价感，材质镀多亮都救不回来（等于给家电镀铬，出来是玩具）。
//   ② 立体的暗部只能放**字外**：上沿 1px 压暗 + 下沿厚度 + 外部软影。
//      放字内（渐变/内阴影）必然吃掉亮度 —— 实测抛光铬最暗处只剩 1.8:1，
//      亮白字是 14:1。计时器要读秒，亮度不能让。
//   ③ 厚度按字号比例算（0.035em，夹 1~3px）：字号是动态的（11~90px），
//      写死 2px 在大节点上细到看不见、在小节点上会把字糊死。
//
//   金属质感交给底板（.xh-tm-steel：横向拉丝纹 + 上沿高光），字只负责亮。
//  🔴 2026-12-14 01:15 取消字号硬上限（原 MAX_FONT = 68）：
//    用户要「拖拽放大时数字跟着放大」，v6/v7 那个「真仪表固定读数」的规矩作废。
//    现在字号完全由容器尺寸决定 ⇒ fs = min(h × 0.78, (w − 10) / 2.55)，
//    两条公式本身就是安全边界（高度不顶框、宽度不溢出），不需要再补一个上限。
//    默认 270×170 算出来 ≈ 71px（原 68），拉大节点数字就跟着长。
//  四位数字 + 冒号 + 字距 ≈ 2.5em（tabular 数字 advance 约 0.556em，冒号区约 0.35em）。
//  取 2.55 留一点余量：宁可字略小，也别挤到溢出。
const LAYOUT_W = 2.55;

//  建整套显示：4 个数字 + 冒号。返回 { box, mm:[2], ss:[2], colon }
function buildReadout() {
    const box = document.createElement("div");
    box.className = "xh-tm-lcd";
    const mk = () => {
        const el = document.createElement("span");
        el.className = "xh-tm-dg";
        el.textContent = "0";        // 首帧必须有值：新拖出来的节点不能是四个空格
        return { el, txt: "0" };
    };
    const mm = [mk(), mk()];
    const ss = [mk(), mk()];
    const colon = document.createElement("span");
    colon.className = "xh-tm-lcd-colon";
    colon.appendChild(document.createElement("i"));
    colon.appendChild(document.createElement("i"));
    //  顺序：分 分 : 秒 秒
    box.appendChild(mm[0].el);
    box.appendChild(mm[1].el);
    box.appendChild(colon);
    box.appendChild(ss[0].el);
    box.appendChild(ss[1].el);
    return { box, mm, ss, colon };
}

//  写一位数（幂等：文本没变就不碰 DOM —— _render 每 10ms 调一次）
function setDigit(ref, ch) {
    if (!ref || ref.txt === ch) return;
    ref.txt = ch;
    ref.el.textContent = ch;
}

// 收集图里（含所有子图）的全部计时器节点 —— 子图里的节点不在 app.graph.nodes 里
function collectTimerNodes(graph, out, seen) {
    if (!graph || seen.has(graph)) return out;
    seen.add(graph);
    const nodes = graph.nodes || graph._nodes || [];
    for (const n of nodes) {
        if (n && n.type === NODE_TYPE) out.push(n);
    }
    const subs = graph.subgraphs;
    try {
        if (Array.isArray(subs)) {
            for (const g of subs) collectTimerNodes(g, out, seen);
        } else if (subs && typeof subs.forEach === "function") {
            subs.forEach((g) => collectTimerNodes(g, out, seen));   // 新前端是 Map
        }
    } catch (e) {}
    return out;
}

// 对图上所有计时器节点执行 fn（graph.nodes 在旧前端上叫 _nodes，两个都兜住）
function forEachTimer(fn) {
    let list = [];
    try {
        list = collectTimerNodes(app.graph, [], new Set());
    } catch (err) {
        const nodes = (app.graph && (app.graph.nodes || app.graph._nodes)) || [];
        list = nodes.filter((n) => n && n.type === NODE_TYPE);
    }
    for (const n of list) {
        try { fn(n); } catch (e) {}
    }
}

// ---- ⑫ 本轮分段用时（2026-12-13 用户：想看采样、解码各用了多久）------------
//  日志里为什么没有：后端 main.py 只打一行 "Prompt executed in 12.34 seconds"（**无分段**）。
//  分段只能前端自己量：`executing` 事件在**每个节点开始前**发一次，
//    于是「上一个节点的用时」= 下一个 executing 的到达时刻 − 上一个的开始时刻。
//  🔴 缓存节点不发 executing（ComfyUI 在 `execution_cached` 里一次性列出被跳过的 id）
//     ⇒ 必须单独计数并标注。否则第二次跑同一工作流时「编码 0.0s」会被读成「瞬间跑完」。
//  ⚠️ 只在本地跑图有效：RunningHub 云端不往本机浏览器发这些事件。
//  ⛔ 不要拿 tqdm 的 "8.1s/it" 当本步耗时：那是滑动平均，不是真实值。
//  ⛔ 不要用 progress_state 求节点耗时：那条消息里只有 value/max/state，**没有时间字段**。
const TIPS = {
    zh: {
        hd: "本轮", running: "进行中", idle: "还没跑过",
        idleHint: "跑一次工作流，这里列出各段用时",
        runHint: "第一个节点跑完就会出现明细",
        allCached: "全部命中缓存",
        noNodes: "这一轮没有节点执行",
        cached: "缓存跳过", nodes: "个节点", slowest: "最慢",
        step: "步", total: "总时长", other: "其他",
    },
    en: {
        hd: "This run", running: "Running", idle: "No run yet",
        idleHint: "Run once, stage timings show here",
        runHint: "Appears after the first node finishes",
        allCached: "Fully cached",
        noNodes: "No node ran this round",
        cached: "cached", nodes: "nodes", slowest: "slowest",
        step: "steps", total: "Total", other: "Other",
    },
};

//  归类：只做「人能一眼看懂的段」，不罗列 30 个节点。
//  🔴 顺序就是优先级：VAE 编码必须在「文本编码」之前判，否则 `VAEEncode` 会先命中 encode。
const CAT_RULES = [
    ["采样", "Sampling", /(ksampler|sampler|sampling|scheduler|sigmas|guider|cfg)/i],
    ["VAE 解码", "VAE decode", /(vaedecode|vae_?decode|decode)/i],
    ["VAE 编码", "VAE encode", /(vaeencode|vae_?encode)/i],
    ["文本编码", "Text encode", /(cliptextencode|text_?encode|clip_?encode|encode)/i],
    ["放大", "Upscale", /(upscale|esrgan|ultra|resize)/i],
    ["条件控制", "Cond/Control", /(conditioning|controlnet|ipadapter|reference)/i],
    ["保存输出", "Save/Output", /(save|preview|combine|video|export)/i],
    ["模型加载", "Model load", /(loader|load|checkpoint|unet|clip|vae|lora|model|merge)/i],
];

//  采集器：全局单例（一次执行只跑一遍，图上多个计时器显示同一份数据，无害）
const COLLECT = {
    active: false, curId: null, curT0: 0,
    seq: [], cached: 0, step: { v: 0, max: 0 },
    ran: false,      // 这一轮是否真的起过（区分「没跑过」和「跑了但全命中缓存」）
    types: {},       // 「提交给后端的 prompt」里的 id → class_type（子图内部节点也在这）
};

function colReset() {
    COLLECT.active = false;
    COLLECT.curId = null;
    COLLECT.curT0 = 0;
    COLLECT.seq = [];
    COLLECT.cached = 0;
    COLLECT.step = { v: 0, max: 0 };
    COLLECT.ran = false;
    COLLECT.types = {};
}

function catOf(type) {
    for (const r of CAT_RULES) if (r[2].test(type || "")) return [r[0], r[1]];
    return ["其他", "Other"];
}

//  node id → class_type。
//  🔴 优先查「提交给后端的 prompt」：子图里的节点在 app.graph 上根本查不到
//    （getNodeById 只认顶层），而 prompt 是**展开后**的，内部节点也有 class_type。
//    拿不到再退回顶层图查询 —— 拿不到就归「其他」，不影响总时长统计。
function typeOfId(id) {
    const k = String(id);
    if (COLLECT.types && COLLECT.types[k]) return COLLECT.types[k];
    try {
        const g = app && app.graph;
        const n = g && typeof g.getNodeById === "function" ? g.getNodeById(Number(id)) : null;
        return (n && n.type) ? String(n.type) : "";
    } catch (e) { return ""; }
}

//  把当前图的 prompt 快照下来（异步：execution_start 时发起，第一个节点跑完前一般就回来了）
function colSnapshotTypes() {
    try {
        const gp = app && app.graphToPrompt;
        if (typeof gp !== "function") return;
        Promise.resolve(gp.call(app)).then((p) => {
            const out = p && p.output;
            if (!out) return;
            const m = {};
            for (const k in out) m[k] = (out[k] && out[k].class_type) || "";
            COLLECT.types = m;
        }).catch(() => { /* 图里有未接输入时会抛，静默退回顶层查询 */ });
    } catch (e) {}
}

//  结算「上一个节点」：它的耗时 = 现在 − 它开始的时刻
function colClose(now) {
    if (!COLLECT.curId) return;
    const ms = Math.max(0, now - COLLECT.curT0);
    const type = typeOfId(COLLECT.curId);
    COLLECT.seq.push({ id: COLLECT.curId, type: type, cat: catOf(type), ms: ms });
    COLLECT.curId = null;
}

//  executing 到达 ⇒ 上一个收口、这一个开始
//  载荷兼容：可能是 id 字符串/数字，也可能是 { node: id }
function colMark(detail) {
    const now = Date.now();
    colClose(now);
    let id = detail;
    if (id && typeof id === "object") id = (id.node !== undefined ? id.node : id.display_node);
    if (id === null || id === undefined || id === "" || id === "null") return;
    COLLECT.curId = String(id);
    COLLECT.curT0 = now;
}

function colProgress(nodes) {
    if (!nodes || typeof nodes !== "object") return;
    let best = null;
    for (const k in nodes) {
        const n = nodes[k];
        if (!n || !n.max) continue;
        if (n.state === "running") { best = n; break; }
        if (!best || n.max > best.max) best = n;
    }
    if (best) COLLECT.step = { v: best.value || 0, max: best.max || 0 };
}

// ---- 明细卡片（悬停读数时浮出，挂在 body 上：容器 overflow:hidden 会裁掉）----
let _tipTick = null;

function fmtSec(ms) {
    const s = ms / 1000;
    if (s >= 100) return Math.round(s) + "s";
    if (s >= 10) return (Math.round(s * 10) / 10).toFixed(1) + "s";
    return s.toFixed(2) + "s";
}

//  卡片头部的总时长用 MM:SS（跟读数同口径：v4 已砍掉厘秒，别在这儿又冒出三位）
function fmtClock(ms) {
    const s = Math.floor(Math.max(0, ms) / 1000);
    return String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
}

function renderTip(node) {
    const root = node && node._tipEl;
    if (!root) return;
    const en = node._lang === "en";
    const L = en ? TIPS.en : TIPS.zh;
    const st = timerState(node);
    const running = !!(st && st.running && st.startMs);
    const ms = running ? (Date.now() - st.startMs) : ((st && st.elapsedMs) || 0);

    // 按类别聚合
    const map = new Map();
    let slow = { name: "", ms: 0 };
    for (const it of COLLECT.seq) {
        const key = en ? it.cat[1] : it.cat[0];
        const g = map.get(key) || { key: key, ms: 0 };
        g.ms += it.ms;
        map.set(key, g);
        if (it.ms > slow.ms) slow = { name: it.type || ("#" + it.id), ms: it.ms };
    }
    let rows = [...map.values()].sort((a, b) => b.ms - a.ms);
    if (rows.length > 6) {
        const rest = rows.slice(5).reduce((a, b) => a + b.ms, 0);
        rows = rows.slice(0, 5);
        rows.push({ key: L.other, ms: rest });
        rows.sort((a, b) => b.ms - a.ms);
    }
    const maxMs = rows.length ? rows[0].ms : 0;

    const head = `<div class="xh-tip-hd"><span>${L.hd}${running ? " · " + L.running : ""}</span>`
        + `<b>${fmtClock(ms)}</b></div>`;

    if (!rows.length) {
        //  三种空态，说错了就是自己打自己脸，必须分开：
        //    ① 跑着但没有节点数据 ⇒ 还在等第一个节点
        //    ② 跑过但一个节点都没执行 ⇒ 全命中缓存（改个提示词重跑时最常见）
        //    ③ 压根没跑过 ⇒ 请先跑一次
        let main, sub;
        if (running) { main = L.running; sub = L.runHint; }
        else if (COLLECT.ran) {
            main = COLLECT.cached > 0 ? L.allCached : L.noNodes;
            sub = COLLECT.cached > 0 ? (L.cached + " " + COLLECT.cached) : "";
        } else { main = L.idle; sub = L.idleHint; }
        root.innerHTML = head
            + `<div class="xh-tip-empty"><b>${main}</b>${sub ? `<span>${sub}</span>` : ""}</div>`;
        return;
    }

    let body = "";
    for (const r of rows) {
        const pct = Math.max(3, maxMs > 0 ? (r.ms / maxMs) * 100 : 3);
        body += `<div class="xh-tip-row"><span class="lb">${r.key}</span>`
            + `<span class="bar"><i style="width:${pct.toFixed(1)}%"></i></span>`
            + `<span class="vv">${fmtSec(r.ms)}</span></div>`;
    }

    // 底部：节点数 / 缓存跳过 / 最慢单个
    const bits = [];
    bits.push(COLLECT.seq.length + " " + L.nodes);
    if (COLLECT.cached > 0) bits.push(L.cached + " " + COLLECT.cached);
    if (COLLECT.step.max > 0 && running) bits.push(COLLECT.step.v + "/" + COLLECT.step.max + " " + L.step);
    const foot = `<div class="xh-tip-ft"><span>${bits.join(" · ")}</span>`
        + (slow.name ? `<span>${L.slowest} ${slow.name} ${fmtSec(slow.ms)}</span>` : "")
        + `</div>`;

    root.innerHTML = head + body + foot;
}

function placeTip(node) {
    const root = node && node._tipEl;
    const box = node && node._display;
    if (!root || !box) return;
    const r = box.getBoundingClientRect();
    const vw = window.innerWidth || 0, vh = window.innerHeight || 0;
    const bw = root.offsetWidth || 236, bh = root.offsetHeight || 120;
    // 默认浮在读数右侧；右边放不下就翻到左侧（浮层不压读数）
    let left = r.right + 10;
    if (vw && left + bw > vw - 8) left = Math.max(8, r.left - bw - 10);
    let top = r.top;
    if (vh && top + bh > vh - 8) top = Math.max(8, vh - bh - 8);
    root.style.left = Math.round(left) + "px";
    root.style.top = Math.round(top) + "px";
}

function showTip(node) {
    try { renderTip(node); } catch (e) { return; }
    const root = node._tipEl;
    if (!root) return;
    root.classList.add("show");
    placeTip(node);
    if (_tipTick) clearInterval(_tipTick);
    // 跑着的时候每 500ms 刷一次（读数在变、节点会在跑动换段）；停着就不用刷
    _tipTick = setInterval(() => {
        try { renderTip(node); placeTip(node); } catch (e) {}
    }, 500);
}

function hideTip(node) {
    if (_tipTick) { clearInterval(_tipTick); _tipTick = null; }
    try { if (node && node._tipEl) node._tipEl.classList.remove("show"); } catch (e) {}
}

// ---- ④ 停表后闪烁提醒（2026-10-21 用户提的）--------------------------------
//   用途：跑完/中断/报错后表停住，人又不在电脑前 —— 回来一眼看到「还在闪」就知道跑完了。
//   实现：只切一个 CSS class，动画交给浏览器，**不用 setInterval**（不产生后台空转、不泄漏）。
//   什么时候停闪：下一次执行起表 / 手动点「重设」。
const BLINK_CLASS = "xh-timer-blink";
//  光圈两个互斥状态（2026-12-13 晚）：跑着=光带匀速绕圈，跑完=整圈常亮。
//  两个 class 不能同时挂在 _display 上（会变成"常亮底 + 转动的光"叠一起 = 双环，脏）。
const RING_BASE = "xh-tm-ring";
const RING_RUN = "xh-tm-ring-run";
const RING_DONE = "xh-tm-ring-done";
const RING_DONE_SOFT = "xh-tm-ring-done-soft";
//  完成态「急转」只跑这么久，然后降速（见样式表 .xh-tm-ring-done-soft）。
//  理由：原来 .9s 一圈一直转到重设，节点挂在画布上就是一块不停闪的灯牌；
//  留 6s 是让人一眼看见「跑完了」，之后慢转仍然常亮、仍然有光，但不晃眼。
const DONE_SOFT_MS = 6000;
let _blinkStyleInjected = false;
function ensureBlinkStyle() {
    if (_blinkStyleInjected) return;
    _blinkStyleInjected = true;
    try {
        const st = document.createElement("style");
        st.textContent =
            `@keyframes xhTimerBlink {`
            + `0%,100% { opacity:1; }`
            + `50% { opacity:.15; }`
            + `}`
            + `.${BLINK_CLASS} { animation: xhTimerBlink 1s steps(1,end) infinite; }`
            //  2026-11-12：计时中闪烁指示点（绿点脉冲 = 正在计时/活跃）
            //  2026-12-13 升级：绿点改成**匀速长转的转环**（环留 90° 缺口才看得出在转），
            //    与「提示词表」运行态同一套语言；⛔ 不再用 box-shadow 发光（家族三不要）。
            + `@keyframes xhTmSpin { to { transform: rotate(360deg); } }`
            + `.xh-timer-rundot {`
            + `background:conic-gradient(var(--xh-primary,#E8A33C) 0deg 270deg, transparent 270deg 360deg);`
            + `-webkit-mask:radial-gradient(circle at 50% 50%, transparent 2.2px, #000 2.6px);`
            + `mask:radial-gradient(circle at 50% 50%, transparent 2.2px, #000 2.6px);`
            + `animation: xhTmSpin 1.3s linear infinite; }`
            //  「流光」现在只留按钮点一下的那次（1.6s 单次，点击确认感）。
            //  🔴 2026-12-13 晚：读数框那圈光的最终形态 —— **用转速表达状态**。
            //    用户原话：「空闲的时候它也亮，但是它亮的慢；完成的时候亮的快」。
            //    这个思路是对的，也是仪表本来的语言（转速表/待机走针），直接照做。
            //    三档，靠两个变量区分，同一套 conic 结构不重复：
            //      空闲（base） 10s/圈 · 光带 40% · 底光  8%  ← 慢，像表在走，不抢眼
            //      运行（-run）1.8s/圈 · 光带 62% · 底光 16%  ← 中速，看得出在干活
            //      完成（-done）0.9s/圈 · 光带 80% · 底光 26%  ← 急转 + 更亮，一眼看到"跑完了"
            //    历史成因（不是 bug，是两层叠加）：① 老代码只在跑完那一刻才挂光圈，平时压根没有；
            //      ② 挂的那个是「间歇扫光」4.2s 一轮、静默 42%，挂着也大半时间透明。
            //    为什么必须有**整圈底光**而不是只放一道弧：框是 246×91（2.7:1），76° 弧跑到
            //      左右两条短边时显眼、跑到上下两条长边时几乎看不见 ⇒ 又变成"有时有有时没有"。
            + `@property --xh-tm-ang { syntax:'<angle>'; inherits:false; initial-value:0deg; }`
            //  三态共用同一套变量（无 @property 注册，纯字符串替换，切换即时生效）：
            //    --xh-tm-dur 圈速 / --xh-tm-a 光带两侧强度 / --xh-tm-b 光源头部主色占比 / --xh-tm-c 整圈底光
            + `.xh-tm-ring { position:relative;`
            + `--xh-tm-dur:10s; --xh-tm-a:40%; --xh-tm-b:30%; --xh-tm-c:8%; }`
            + `.xh-tm-ring.xh-tm-ring-run { --xh-tm-dur:1.8s; --xh-tm-a:62%; --xh-tm-b:42%; --xh-tm-c:16%; }`
            + `.xh-tm-ring.xh-tm-ring-done { --xh-tm-dur:.9s; --xh-tm-a:80%; --xh-tm-b:54%; --xh-tm-c:26%; }`
            //  跑完 6s 后降到这一档（同特异性、写在后面 ⇒ 两个 class 同时存在时这条生效）：
            //  刚跑完那一下仍然是 .9s 急转（够醒目），之后慢慢转，长时间挂着也不晃眼。
            + `.xh-tm-ring.xh-tm-ring-done-soft { --xh-tm-dur:2.6s; --xh-tm-a:74%; --xh-tm-b:50%; --xh-tm-c:22%; }`
            //  环贴读数区内缘 2.5px：padding 挖空 + mask exclude ⇒ 光只在框内一圈，绝不盖字。
            //  两层 background：上层是转动光带（248→328，头部最亮），下层是整圈底光（四条边都有）。
            + `.xh-tm-ring::after {`
            + `content:''; position:absolute; inset:0; padding:2.5px; pointer-events:none; border-radius:6px;`
            + `background:`
            + `conic-gradient(from var(--xh-tm-ang,0deg),`
            + `transparent 0deg 248deg,`
            + `color-mix(in srgb, var(--xh-primary,#E8A33C) var(--xh-tm-a), transparent) 268deg,`
            + `color-mix(in srgb, var(--xh-primary,#E8A33C) var(--xh-tm-b), var(--foreground,#fff)) 288deg,`
            + `color-mix(in srgb, var(--xh-primary,#E8A33C) var(--xh-tm-a), transparent) 308deg,`
            + `transparent 328deg 360deg),`
            + `conic-gradient(from 0deg,`
            + `color-mix(in srgb, var(--xh-primary,#E8A33C) var(--xh-tm-c), transparent) 0deg 360deg);`
            + `-webkit-mask:linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);`
            + `-webkit-mask-composite:xor;`
            + `mask:linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);`
            + `mask-composite:exclude;`
            + `animation:xhTmRingTurn var(--xh-tm-dur) linear infinite; }`
            + `@keyframes xhTmRingTurn { to { --xh-tm-ang:360deg; } }`
            + `@keyframes xhTmSweepOnce {`
            + `0% { --xh-tm-ang:0deg; opacity:0; }`
            + `12% { opacity:1; } 82% { opacity:1; }`
            + `100% { --xh-tm-ang:360deg; opacity:0; } }`
            + `.xh-tm-btnfx::after {`
            + `content:''; position:absolute; inset:0; padding:3px; pointer-events:none; opacity:0;`
            + `background:conic-gradient(from var(--xh-tm-ang,0deg), transparent 0deg,`
            + `color-mix(in srgb, var(--xh-primary,#E8A33C) 70%, transparent) 26deg,`
            + `color-mix(in srgb, var(--xh-primary,#E8A33C) 22%, var(--foreground,#fff)) 52deg,`
            + `color-mix(in srgb, var(--xh-primary,#E8A33C) 70%, transparent) 78deg, transparent 108deg);`
            + `-webkit-mask:linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);`
            + `-webkit-mask-composite:xor;`
            + `mask:linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);`
            + `mask-composite:exclude; }`
            + `.xh-tm-btnfx { position:relative; }`
            + `.xh-tm-btnfx::after { padding:2px; border-radius:4px; animation:xhTmSweepOnce 1.6s linear 1; }`
            //  🔴 v7 数字：亮白实体字（段码已整块撤掉，理由见文件 ⓪ 段注释）。
            //    结构：4 个 span.xh-tm-dg + 1 个 span.xh-tm-lcd-colon（内含 2 个 i 当冒号方块）。
            //    字号 / text-shadow 由 _updateFontSize 按容器尺寸写内联（厚度跟着字号走）。
            //    字体：优先 Bahnschrift（Win10+ 自带，DIN 工业风、数字窄直，正对仪表面板的
            //      气质；Segoe UI 的数字太圆胖，68px 下像胖手指）。没有就回退系统 sans。
            //    ⛔ 不用 monospace（家族字体规范）：tabular-nums 锁等宽就够。
            + `.xh-tm-lcd { display:flex; align-items:center; justify-content:center;`
            + `font-family:"Bahnschrift","DIN Alternate",var(--font-sans, ui-sans-serif, system-ui, sans-serif);`
            + `font-weight:600; font-variant-numeric:tabular-nums;`
            + `font-feature-settings:"tnum" 1,"lnum" 1;`
            + `letter-spacing:0; line-height:1; white-space:nowrap;`
            + `color:var(--foreground,#fff); }`
            + `.xh-tm-dg { display:inline-block; }`
            //  冒号：两块方点（跟仪表读数一致，不用圆点）。宽 .11em、纵向间距 .16em。
            //    ⛔ 别超过 .13em：方块比笔画粗时，冒号会读成「两个白积木」而不是标点。
            + `.xh-tm-lcd-colon { display:inline-flex; flex-direction:column; align-items:center;`
            + `justify-content:center; gap:.16em; margin:0 .10em; }`
            + `.xh-tm-lcd-colon > i { display:block; width:.11em; height:.11em;`
            + `border-radius:.012em; background:currentColor; }`
            //  🔴 2026-12-14 八档数字风格：厚度改成 CSS 变量驱动
            //    （JS 只写 --xh-tm-t / --xh-tm-l，不再拼 text-shadow 字符串）。
            //    好处：换肤不用重算字号；每档自己决定「厚度怎么用」（金属拿去 drop-shadow、
            //    荧光直接忽略厚度改发光）。
            //    默认值 = 亮白立体 ⇒ 没有 sk-* class 的老工作流打开还是现在这一版。
            + `.xh-tm-lcd { --xh-tm-t:2px; --xh-tm-l:1px;`
            + `text-shadow:0 calc(var(--xh-tm-l) * -1) 0 rgba(0,0,0,.50),`
            + ` 0 var(--xh-tm-t) 0 rgba(214,220,228,.42),`
            + ` 0 calc(var(--xh-tm-t) + var(--xh-tm-l)) calc((var(--xh-tm-t) + var(--xh-tm-l)) * 2) rgba(0,0,0,.50); }`
            //  金属档：渐变裁到字形（.xh-tm-dg 每个字符各自一格，冒号方块单独给色）。
            //    ⚠️ 渐变必须写在字符元素上，不能写在 .xh-tm-lcd 上 ——
            //    父容器里没有直接文本节点（四个字全在子 span 里），挂在父上会退化成整块矩形。
            + `.xh-tm-lcd.sk-gold .xh-tm-dg, .xh-tm-lcd.sk-silver .xh-tm-dg {`
            + `-webkit-background-clip:text; background-clip:text;`
            + `-webkit-text-fill-color:transparent; color:transparent; }`
            + `.xh-tm-lcd.sk-gold { color:#F2C97A; text-shadow:none;`
            + `filter:drop-shadow(0 var(--xh-tm-t) 0 #8A5A1C)`
            + ` drop-shadow(0 calc(var(--xh-tm-t) + var(--xh-tm-l)) calc((var(--xh-tm-t) + var(--xh-tm-l)) * 2) rgba(0,0,0,.55)); }`
            + `.xh-tm-lcd.sk-gold .xh-tm-dg {`
            + `background-image:linear-gradient(180deg,#FFF6DF 0%,#FFE3A8 26%,#F2C97A 52%,#DB9F45 78%,#B9812F 100%); }`
            + `.xh-tm-lcd.sk-gold .xh-tm-lcd-colon > i { background:linear-gradient(180deg,#FFE3A8,#DB9F45); }`
            + `.xh-tm-lcd.sk-silver { color:#DDE5EC; text-shadow:none;`
            + `filter:drop-shadow(0 var(--xh-tm-t) 0 #3B444E)`
            + ` drop-shadow(0 calc(var(--xh-tm-t) + var(--xh-tm-l)) calc((var(--xh-tm-t) + var(--xh-tm-l)) * 2) rgba(0,0,0,.58)); }`
            + `.xh-tm-lcd.sk-silver .xh-tm-dg {`
            + `background-image:linear-gradient(180deg,#FFFFFF 0%,#EDF3F8 24%,#C4D0DA 58%,#93A2AF 84%,#7C8B98 100%); }`
            + `.xh-tm-lcd.sk-silver .xh-tm-lcd-colon > i { background:linear-gradient(180deg,#E4ECF3,#93A2AF); }`
            //  荧光档：字自己发光。发光半径用 em ⇒ 自动跟字号缩放，不用 JS 管。
            //    外层 .3em 的弱光晕负责「照亮周围」，中间 .1em 是主光，内层 .012em 是灯芯。
            + `.xh-tm-lcd.sk-amber { color:#FFB020; text-shadow:0 0 .012em rgba(255,214,140,.95), 0 0 .1em rgba(255,166,26,.55), 0 0 .3em rgba(255,140,10,.26); }`
            + `.xh-tm-lcd.sk-green { color:#34E89E; text-shadow:0 0 .012em rgba(190,255,225,.90), 0 0 .1em rgba(52,232,158,.50), 0 0 .3em rgba(30,205,135,.24); }`
            + `.xh-tm-lcd.sk-blue  { color:#5BC8FF; text-shadow:0 0 .012em rgba(200,240,255,.90), 0 0 .1em rgba(91,200,255,.50), 0 0 .3em rgba(50,160,240,.24); }`
            + `.xh-tm-lcd.sk-red   { color:#FF6B6B; text-shadow:0 0 .012em rgba(255,205,205,.90), 0 0 .1em rgba(255,80,80,.50), 0 0 .3em rgba(230,40,40,.24); }`
            + `.xh-tm-lcd.sk-plain { color:var(--foreground,#fff); text-shadow:none; }`
            //  荧光档的底板：强制压到近黑。浅色主题下钢面是中灰，荧光压上去只有 2:1（看不清）。
            + `.xh-tm-steel.xh-tm-skin-dark { background-color:#0c0d0e;`
            + `background-image:repeating-linear-gradient(180deg, rgba(255,255,255,.018) 0 1px, rgba(0,0,0,.05) 1px 2px);`
            + `box-shadow:inset 0 1px 0 rgba(255,255,255,.06), inset 0 -1px 0 rgba(0,0,0,.50),`
            + `inset 0 2px 6px rgba(0,0,0,.35); }`
            //  跑完「定格闪」按档分流：
            //    白/平面档走原 xhTmDone（整块闪主色 → 淡回前景色），语义是「这轮结束了」；
            //    金属/荧光档字面不透明或自发光，改闪亮度（闪成主色会读成「出错/变色」）。
            + `@keyframes xhTmPulse { 0% { filter:brightness(1.55); } 100% { filter:brightness(1); } }`
            + `@keyframes xhTmPulseGold { 0% { filter:brightness(1.50) drop-shadow(0 var(--xh-tm-t) 0 #8A5A1C) drop-shadow(0 calc(var(--xh-tm-t) + var(--xh-tm-l)) calc((var(--xh-tm-t) + var(--xh-tm-l)) * 2) rgba(0,0,0,.55)); }`
            + ` 100% { filter:brightness(1) drop-shadow(0 var(--xh-tm-t) 0 #8A5A1C) drop-shadow(0 calc(var(--xh-tm-t) + var(--xh-tm-l)) calc((var(--xh-tm-t) + var(--xh-tm-l)) * 2) rgba(0,0,0,.55)); } }`
            + `@keyframes xhTmPulseSilver { 0% { filter:brightness(1.45) drop-shadow(0 var(--xh-tm-t) 0 #3B444E) drop-shadow(0 calc(var(--xh-tm-t) + var(--xh-tm-l)) calc((var(--xh-tm-t) + var(--xh-tm-l)) * 2) rgba(0,0,0,.58)); }`
            + ` 100% { filter:brightness(1) drop-shadow(0 var(--xh-tm-t) 0 #3B444E) drop-shadow(0 calc(var(--xh-tm-t) + var(--xh-tm-l)) calc((var(--xh-tm-t) + var(--xh-tm-l)) * 2) rgba(0,0,0,.58)); } }`
            + `.xh-tm-lcd.xh-tm-done.sk-amber, .xh-tm-lcd.xh-tm-done.sk-green,`
            + `.xh-tm-lcd.xh-tm-done.sk-blue, .xh-tm-lcd.xh-tm-done.sk-red { animation:xhTmPulse .9s ease-out 1; }`
            + `.xh-tm-lcd.xh-tm-done.sk-gold { animation:xhTmPulseGold .9s ease-out 1; }`
            + `.xh-tm-lcd.xh-tm-done.sk-silver { animation:xhTmPulseSilver .9s ease-out 1; }`
            //  🔴 在跑时冒号**不换色**（v7 真机试过：深主色方块夹在白字中间显得脏、像污点）。
            //    读数区永远纯白 —— 这是「亮堂堂」的底线；「正在跑」由标题栏那个转环表达，
            //    颜色全节点只在两处出现：转环 + 跑完那一次定格闪。
            //  节拍：每整秒冒号「灭一下→回亮」，0.26s 走完。只由 JS 在整秒进位时触发，
            //    ⛔ 不用 infinite 动画（停表后还在闪＝骗人）。
            + `@keyframes xhTmTick { 0% { opacity:1; } 34% { opacity:.08; } 100% { opacity:1; } }`
            + `.xh-tm-lcd-colon.xh-tm-tick > i { animation:xhTmTick .26s ease-out 1; }`
            //  跑完「读数定格」：整块读数先亮成主色再淡回前景色，一次 1.15s。
            //    语义 = 这一轮结束了、读数就停在这儿（配合整框扫光，一动一静）。
            //    主色要**提亮**（72% 主色 + 28% 前景色）：纯 --xh-primary 的深松绿在
            //    白字位置上会暗一瞬，像闪了一下黑。
            //    ⛔ 不用 infinite：跑完是终点事件，不是持续状态。
            + `@keyframes xhTmDone { 0% { color:color-mix(in srgb, var(--xh-primary,#E8A33C) 72%, var(--foreground,#fff)); } 55% { color:color-mix(in srgb, var(--xh-primary,#E8A33C) 72%, var(--foreground,#fff)); } 100% { color:var(--foreground,#fff); } }`
            + `.xh-tm-lcd.xh-tm-done { animation:xhTmDone 1.15s ease-out 1; }`
            //  🔴 v7 拉丝钢底板：金属质感全在这儿，字一点不参与。
            //    底色 = --secondary 压暗 58%：深色主题 → 近黑凹槽（比画布再深一点，
            //      读成"凹进去的钢面"而不是"一块黑玻璃屏"）；浅色主题 → 中灰（白字 4.9:1 仍可读）。
            //    1px 间隔的极淡明暗横纹 = 拉丝（.035/.022 是上限：再重就成瓦楞纸）；
            //    上沿 1px 亮线 = 钢面受顶光的高光边；再加一层内陷影 = 凹槽。全是 inset，不占布局。
            + `.xh-tm-steel { background-color:color-mix(in srgb, var(--secondary,#262729) 100%, #000 58%);`
            + `background-image:repeating-linear-gradient(180deg, rgba(255,255,255,.035) 0 1px, rgba(0,0,0,.022) 1px 2px);`
            + `box-shadow:inset 0 1px 0 rgba(255,255,255,.10), inset 0 -1px 0 rgba(0,0,0,.45),`
            + `inset 0 2px 6px rgba(0,0,0,.30); border-radius:6px; }`
            + `@media (prefers-reduced-motion: reduce) {`
            + `.${BLINK_CLASS} { animation: none; opacity:1; }`
            + `.xh-timer-rundot { animation: none; opacity:1; }`
            + `.xh-tm-lcd-colon.xh-tm-tick > i { animation: none !important; }`
            + `.xh-tm-lcd.xh-tm-done { animation: none !important; }`
            //  减动效：光带不转 ⇒ 只留整圈底光（光带会僵在左下角，像残留，所以直接去掉）
            + `.xh-tm-ring::after { animation:none !important;`
            + `background:conic-gradient(from 0deg,`
            + `color-mix(in srgb, var(--xh-primary,#E8A33C) var(--xh-tm-c), transparent) 0deg 360deg) !important; }`
            + `.xh-tm-btnfx::after { animation: none !important; opacity:0 !important; } }`
            // 定时提醒浮层面板（家族配色，跟主题走）
            + `.xh-timer-remind{position:fixed;z-index:99997;width:238px;display:none;`
            + `background:var(--background,#1b1f22);border:1px solid var(--border,#494a50);`
            + `color:var(--foreground,#e6e6e6);border-radius:10px;padding:12px;`
            + `box-shadow:0 8px 28px rgba(0,0,0,.42);font-family:var(--font-sans,sans-serif);font-size:13px;}`
            + `.xh-timer-remind .xh-tr-hd{display:flex;align-items:center;justify-content:space-between;`
            + `font-weight:500;font-size:14px;margin-bottom:10px;}`
            + `.xh-timer-remind .xh-tr-hd button{border:0;background:transparent;color:var(--foreground,#e6e6e6);`
            + `cursor:pointer;font-size:16px;line-height:1;padding:2px 5px;border-radius:4px;}`
            + `.xh-timer-remind .xh-tr-hd button:hover{background:var(--secondary,#262729);}`
            + `.xh-timer-remind .xh-tr-row{display:flex;align-items:center;gap:8px;margin-bottom:10px;}`
            + `.xh-timer-remind .xh-tr-row .lab{color:var(--color-text-secondary,var(--foreground,#e6e6e6));}`
            + `.xh-timer-remind .xh-tr-step{display:inline-flex;align-items:center;border:1px solid var(--border,#494a50);`
            + `border-radius:6px;overflow:hidden;}`
            + `.xh-timer-remind .xh-tr-step button{border:0;background:var(--secondary,#262729);color:var(--foreground,#e6e6e6);`
            + `cursor:pointer;width:28px;height:28px;font-size:15px;}`
            + `.xh-timer-remind .xh-tr-step button:hover{background:var(--xh-primary,#2E7D5B);color:var(--xh-on-primary,#fff);}`
            + `.xh-timer-remind .xh-tr-step .num{min-width:38px;text-align:center;font-variant-numeric:tabular-nums;font-weight:500;}`
            + `.xh-timer-remind .xh-tr-sw{display:flex;align-items:center;gap:6px;cursor:pointer;margin-bottom:10px;}`
            + `.xh-timer-remind .xh-tr-dot{width:34px;height:19px;border-radius:10px;background:var(--secondary,#3a3b40);`
            + `position:relative;transition:background .18s;flex:none;}`
            + `.xh-timer-remind .xh-tr-dot::after{content:"";position:absolute;top:2px;left:2px;width:15px;height:15px;`
            + `border-radius:50%;background:#fff;transition:transform .18s;}`
            + `.xh-timer-remind .xh-tr-dot.on{background:var(--xh-primary,#2E7D5B);}`
            + `.xh-timer-remind .xh-tr-dot.on::after{transform:translateX(15px);}`
            + `.xh-timer-remind .xh-tr-quick{display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin-bottom:9px;}`
            + `.xh-timer-remind .xh-tr-quick button{border:1px solid var(--border,#494a50);background:transparent;`
            + `color:var(--foreground,#e6e6e6);border-radius:11px;padding:2px 9px;font-size:12px;cursor:pointer;}`
            + `.xh-timer-remind .xh-tr-quick button.sel{background:var(--xh-primary,#2E7D5B);`
            + `border-color:var(--xh-primary,#2E7D5B);color:var(--xh-on-primary,#fff);}`
            + `.xh-timer-remind .xh-tr-hint{font-size:11px;color:var(--color-text-tertiary,var(--foreground,#aaa));line-height:1.5;`
            + `border-top:1px solid var(--border,#494a50);padding-top:8px;}`
            + `.xh-timer-remind .xh-tr-test{margin-left:auto;border:1px solid var(--border,#494a50);background:transparent;`
            + `color:var(--foreground,#e6e6e6);border-radius:6px;padding:3px 9px;font-size:12px;cursor:pointer;}`
            //  ── 数字风格面板（2026-12-14）──────────────────────────────
            //    规格同「定时提醒」浮层（同 z 层、同圆角阴影），只是内容换成 2 行 4 列小样。
            //    小样就是把真节点的 DOM 缩到 12px 再用同一套 sk-* 样式 ⇒ 看到的就是实际效果。
            + `.xh-timer-skin{position:fixed;z-index:99997;width:338px;display:none;box-sizing:border-box;`
            + `background:var(--background,#1b1f22);border:1px solid var(--border,#494a50);`
            + `color:var(--foreground,#e6e6e6);border-radius:10px;padding:11px;`
            + `box-shadow:0 8px 28px rgba(0,0,0,.42);font-family:var(--font-sans,sans-serif);font-size:13px;}`
            + `.xh-timer-skin .hd{display:flex;align-items:center;justify-content:space-between;`
            + `font-weight:500;font-size:13.5px;margin-bottom:9px;}`
            + `.xh-timer-skin .hd button{border:0;background:transparent;color:var(--foreground,#e6e6e6);`
            + `cursor:pointer;font-size:16px;line-height:1;padding:2px 5px;border-radius:4px;}`
            + `.xh-timer-skin .hd button:hover{background:var(--secondary,#262729);}`
            + `.xh-timer-skin .grid{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;}`
            + `.xh-timer-skin .sw{display:flex;flex-direction:column;gap:4px;padding:4px;cursor:pointer;`
            + `border-radius:7px;border:1px solid transparent;background:var(--secondary,#262729);`
            + `transition:border-color .14s,background .14s;}`
            + `.xh-timer-skin .sw:hover{border-color:color-mix(in srgb,var(--xh-primary,#2E7D5B) 45%,transparent);}`
            + `.xh-timer-skin .sw.sel{border-color:color-mix(in srgb,var(--xh-primary,#2E7D5B) 70%,transparent);`
            + `background:color-mix(in srgb,var(--xh-primary,#2E7D5B) 16%,var(--secondary,#262729));}`
            + `.xh-timer-skin .nm{font-size:11px;text-align:center;color:var(--color-text-secondary,#9aa0a6);`
            + `white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}`
            + `.xh-timer-skin .sw.sel .nm{color:var(--foreground,#e6e6e6);}`
            //  小样槽：30px 高的迷你钢面（荧光档会自己压黑，靠 .xh-tm-skin-dark 同名 class）
            + `.xh-timer-skin .xh-tm-mini{height:34px;border-radius:5px;font-size:15px;`
            + `background-color:#18191a;`
            + `background-image:repeating-linear-gradient(180deg, rgba(255,255,255,.035) 0 1px, rgba(0,0,0,.022) 1px 2px);`
            + `box-shadow:inset 0 1px 0 rgba(255,255,255,.10), inset 0 1px 3px rgba(0,0,0,.45);`
            + `--xh-tm-t:1px; --xh-tm-l:1px;}`
            + `.xh-timer-skin .xh-tm-mini.xh-tm-skin-dark{background-color:#0c0d0e;`
            + `background-image:repeating-linear-gradient(180deg, rgba(255,255,255,.018) 0 1px, rgba(0,0,0,.05) 1px 2px);}`
            //  小样里冒号按 em 算只有 1.4px（几乎看不见）⇒ 这里固定 2px，跟 13px 字号配套
            + `.xh-timer-skin .xh-tm-mini .xh-tm-lcd-colon{gap:2px;margin:0 1px;}`
            + `.xh-timer-skin .xh-tm-mini .xh-tm-lcd-colon > i{width:2px;height:2px;border-radius:0.5px;}`
            //  分段用时卡片
            //    跟「定时提醒」面板同一个规格（px 尺寸 / 字号 / 阴影），只是 pointer-events:none
            //    ⇒ 浮层永不抢鼠标，移开读数就自动消失，不需要额外关闭按钮。
            + `.xh-tm-tip{position:fixed;z-index:99996;display:none;width:236px;box-sizing:border-box;`
            + `background:var(--secondary,#262729);border:1px solid var(--border,#494a50);border-radius:8px;`
            + `padding:10px 11px;font-family:var(--font-sans,sans-serif);font-size:12px;line-height:1.4;`
            + `color:var(--foreground,#e6e6e6);box-shadow:0 6px 22px rgba(0,0,0,.45);`
            + `pointer-events:none;user-select:none;}`
            + `.xh-tm-tip.show{display:block;}`
            + `.xh-tip-hd{display:flex;align-items:baseline;justify-content:space-between;gap:8px;`
            + `font-size:11px;color:var(--muted-foreground,#9aa0a6);margin-bottom:7px;}`
            + `.xh-tip-hd b{font-size:16px;font-weight:500;color:var(--foreground,#fff);`
            + `font-variant-numeric:tabular-nums;letter-spacing:0;}`
            + `.xh-tip-row{display:flex;align-items:center;gap:7px;padding:2.5px 0;}`
            + `.xh-tip-row .lb{flex:0 0 58px;color:var(--muted-foreground,#9aa0a6);`
            + `overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}`
            + `.xh-tip-row .bar{flex:1 1 auto;height:4px;border-radius:2px;overflow:hidden;`
            + `background:color-mix(in srgb, var(--foreground,#fff) 12%, transparent);}`
            + `.xh-tip-row .bar i{display:block;height:100%;border-radius:2px;background:var(--xh-primary,#2E7D5B);}`
            + `.xh-tip-row .vv{flex:0 0 auto;font-variant-numeric:tabular-nums;color:var(--foreground,#fff);}`
            + `.xh-tip-ft{margin-top:7px;padding-top:7px;border-top:1px solid var(--border,#494a50);`
            + `font-size:11px;color:var(--muted-foreground,#9aa0a6);display:flex;flex-wrap:wrap;`
            + `justify-content:space-between;gap:2px 8px;}`
            //  🔴 每一项必须 nowrap：236px 宽放不下「3 个节点 · 缓存跳过 1」+「最慢 PreviewImage 0.45s」，
            //    不锁就会在两个字中间断开（真机截图：「缓存跳 / 过 1」），看着像排版坏了。
            + `.xh-tip-ft > span{white-space:nowrap;}`
            + `.xh-tip-empty{font-size:11px;line-height:1.6;color:var(--muted-foreground,#9aa0a6);padding:2px 0 1px;}`
            + `.xh-tip-empty b{display:block;font-size:12px;font-weight:500;color:var(--foreground,#e6e6e6);`
            + `margin-bottom:2px;line-height:1.35;}`
            + `.xh-tip-empty span{display:block;}`;
        document.head.appendChild(st);
    } catch (e) {}
}
//  2026-12-13：跑完的提示从「整块 opacity 硬闪」换成「整框间歇边框流光」。
//    硬闪（1s steps 闪 21 次）像显示器故障，且一直闪到下次执行；流光是一轮扫一圈、
//    静默 1.8s 再来，语义清楚（这一轮完事了），也不刺眼。
//    BLINK_CLASS 保留：老工作流/别处引用还能命中，只是不再挂它。
//  2026-12-13：边框无限扫光整块撤掉（理由见样式表里那段注释）。
//  函数本身留着：调用点分布在起表/停表/重设/读档/删节点五处，
//  它现在只负责「保证样式表已注入」，改名删掉要动五处，不划算。
function setBlink(node, on) {
    if (!node || !node._display) return;
    ensureBlinkStyle();
    //  2026-12-13 晚：跑完 ⇒ 光圈整圈常亮（不是闪、不是转）。
    //  RING_RUN / RING_DONE 互斥：同时挂会变成「常亮底 + 一道转动的光」= 双环，看着脏。
    try {
        const d = node._display;
        clearRingSoften(node);          // 先撤上一次的「降速」定时器与 class，免得叠在下一轮上
        d.classList.add(RING_BASE);
        d.classList.toggle(RING_DONE, !!on);
        if (on) {
            d.classList.remove(RING_RUN);
            node._xhSoftT = setTimeout(() => {
                node._xhSoftT = null;
                try {
                    const dd = node._display;
                    if (dd && dd.classList.contains(RING_DONE)) dd.classList.add(RING_DONE_SOFT);
                } catch (e) {}
            }, DONE_SOFT_MS);
        }
    } catch (e) {}
}

//  撤掉完成态的降速（重设 / 新跑 / 节点删除时都要撤，否则定时器会打到已经变了的节点上）
function clearRingSoften(node) {
    if (!node) return;
    try {
        if (node._xhSoftT) { clearTimeout(node._xhSoftT); node._xhSoftT = null; }
    } catch (e) {}
    try { node._display && node._display.classList.remove(RING_DONE_SOFT); } catch (e) {}
}

function sweepOnce(el) {
    if (!el) return;
    try {
        el.classList.remove("xh-tm-btnfx");
        void el.offsetWidth;          // 强制 reflow ⇒ 同一颗按钮连点两次也能重放
        el.classList.add("xh-tm-btnfx");
    } catch (e) {}
}

// 计时中指示点（绿点脉冲 = “正在计时/活跃”）。仅在正在计时时显示，停表即隐藏。
function setRunning(node, on) {
    if (!node) return;
    //  冒号颜色跟状态走：在跑＝主题主色，停表＝回到灰色标点。
    try { node._display && node._display.classList.toggle("xh-tm-run", !!on); } catch (e) {}
    //  光圈：跑着 ⇒ 一道光带 1.6s 匀速绕一圈，任何时刻框上都有光（不再是 4.2s 间歇那种
    //    「三分之二时间是暗的」，那正是用户问的「怎么有时候出现有时候不出现」）。
    //  停表时只摘 RUN，是否常亮交给 setBlink 决定（跑完=常亮；重设/新跑=灭）。
    try {
        const d = node._display;
        if (d) {
            clearRingSoften(node);        // 新的一跑，完成态的降速到此为止
            d.classList.add(RING_BASE);
            d.classList.toggle(RING_RUN, !!on);
            if (on) d.classList.remove(RING_DONE);
        }
    } catch (e) {}
    if (!node._runDot) return;
    if (on) {
        try { ensureBlinkStyle(); node._runDot.classList.add("xh-timer-rundot"); } catch (e) {}
        node._runDot.style.display = "inline-block";
    } else {
        try { node._runDot.classList.remove("xh-timer-rundot"); } catch (e) {}
        node._runDot.style.display = "none";
    }
}

// ---- 定时提醒浮层面板（单例，全局只建一次，挂在 body 上）--------------------
//  点计时器工具条的铃铛 ⇒ 弹出，定位在铃铛下方；点铃铛/点空白/点别的计时器 ⇒ 收起或切换。
// ---- 数字风格切换（2026-12-14）------------------------------------------------
//  只换 class：不加参数行、不动 widgets_values、不动字号公式。
//  状态存 timerState().skin（= node.properties.xh_timer）⇒ 跟工作流一起走。
function currentSkin(node) {
    let st = null;
    try { st = node ? timerState(node) : null; } catch (e) {}
    const s = st && st.skin;
    return SKINS.indexOf(s) >= 0 ? s : SKIN_DEFAULT;
}

function applySkin(node, id) {
    if (!node) return SKIN_DEFAULT;
    const skin = SKINS.indexOf(id) >= 0 ? id : SKIN_DEFAULT;
    try {
        const st = timerState(node);
        if (st) st.skin = skin;
    } catch (e) {}
    const lcd = node._lcd;
    if (lcd) {
        for (const k of SKINS) lcd.classList.toggle("sk-" + k, k === skin);
        //  换肤时摘掉「跑完定格」的动画类：金属/荧光的定格是 filter 动画，
        //    留着会在换完那一帧又跑一遍，看着像闪错了。
        lcd.classList.remove("xh-tm-done");
    }
    const disp = node._display;
    if (disp) disp.classList.toggle("xh-tm-skin-dark", SKIN_GLOW.has(skin));
    //  字号没变 ⇒ _updateFontSize 会提前 return、厚度变量不会重写 ⇒ 强制重算一次
    node._lastFontSize = 0;
    try { node._updateFontSize && node._updateFontSize(); } catch (e) {}
    try { SkinPanel.syncBtn(node); } catch (e) {}
    return skin;
}

//  风格浮层：2 行 4 列小样，点哪个立刻换 + 面板自己收（用户明确要求「不要摊开一堆」）
const SkinPanel = {
    el: null,
    owner: null,
    outsideBound: false,
    build() {
        if (this.el) return this.el;
        ensureBlinkStyle();
        const el = document.createElement("div");
        el.className = "xh-timer-skin";
        el.addEventListener("pointerdown", (e) => e.stopPropagation());
        el.addEventListener("click", (e) => this.onClick(e));
        try { document.body.appendChild(el); } catch (e) {}
        this.el = el;
        if (!this.outsideBound) {
            document.addEventListener("pointerdown", (e) => {
                if (!this.el || this.el.style.display === "none") return;
                if (this.el.contains(e.target)) return;
                if (this.owner && this.owner._skinBtn && this.owner._skinBtn.contains(e.target)) return;
                this.hide();
            }, true);
            this.outsideBound = true;
        }
        return el;
    },
    render() {
        if (!this.el || !this.owner) return;
        const lang = this.owner._lang || window.XH_LANG || "zh";
        const L = LABELS[lang] || LABELS.zh;
        const N = SKIN_NAMES[lang] || SKIN_NAMES.zh;
        const cur = currentSkin(this.owner);
        let h = '<div class="hd"><span>' + L.skinTitle + '</span>'
            + '<button type="button" data-a="close" title="关闭">×</button></div><div class="grid">';
        for (const k of SKINS) {
            const dark = SKIN_GLOW.has(k) ? " xh-tm-skin-dark" : "";
            h += '<div class="sw' + (k === cur ? " sel" : "") + '" data-skin="' + k + '">'
                + '<div class="xh-tm-lcd xh-tm-mini sk-' + k + dark + '">'
                + '0<span class="xh-tm-lcd-colon"><i></i><i></i></span>0</div>'
                + '<div class="nm">' + (N[k] || k) + '</div></div>';
        }
        h += "</div>";
        this.el.innerHTML = h;
    },
    show(node, anchor) {
        const el = this.build();
        this.owner = node;
        this.render();
        el.style.display = "block";
        const r = anchor.getBoundingClientRect();
        const w = 338, h = el.offsetHeight || 200;
        let left = r.left;
        let top = r.bottom + 6;
        left = Math.max(6, Math.min(left, window.innerWidth - w - 6));
        if (top + h > window.innerHeight - 6) top = Math.max(6, r.top - h - 6);
        el.style.left = Math.round(left) + "px";
        el.style.top = Math.round(top) + "px";
    },
    hide() {
        if (this.el) this.el.style.display = "none";
        this.owner = null;
    },
    toggle(node, anchor) {
        if (this.el && this.el.style.display !== "none" && this.owner === node) { this.hide(); return; }
        this.show(node, anchor);
    },
    onClick(e) {
        if (e.target.closest('[data-a="close"]')) { this.hide(); return; }
        const sw = e.target.closest("[data-skin]");
        if (!sw || !this.owner) return;
        applySkin(this.owner, sw.getAttribute("data-skin"));
        this.render();          // 让选中态先跳到新格，再收（不闪）
        this.hide();
    },
    syncBtn(node) {
        const btn = node && node._skinBtn;
        if (!btn) return;
        const lang = node._lang || window.XH_LANG || "zh";
        const N = SKIN_NAMES[lang] || SKIN_NAMES.zh;
        btn.title = (LABELS[lang] || LABELS.zh).skinTitle + "：" + (N[currentSkin(node)] || "");
    },
};

const RemindPanel = {
    el: null,
    owner: null,        // 当前挂在哪个计时器节点上
    outsideBound: false,
    build() {
        if (this.el) return this.el;
        ensureBlinkStyle();
        const el = document.createElement("div");
        el.className = "xh-timer-remind";
        el.innerHTML =
            '<div class="xh-tr-hd"><span class="title">定时提醒</span>' +
            '<button type="button" data-a="close" title="关闭">×</button></div>' +
            '<div class="xh-tr-sw"><span class="xh-tr-dot" data-a="toggle"></span><span class="sw-txt">已关闭</span></div>' +
            '<div class="xh-tr-row"><span class="lab">每隔</span>' +
            '<span class="xh-tr-step"><button type="button" data-a="dec">−</button>' +
            '<span class="num">1</span><button type="button" data-a="inc">+</button></span>' +
            '<span class="lab">分钟</span>' +
            '<button type="button" class="xh-tr-test" data-a="test">试听</button></div>' +
            '<div class="xh-tr-quick"><span class="lab" style="color:var(--color-text-tertiary,var(--foreground,#aaa));font-size:11px;">快捷</span>' +
            '<button type="button" data-a="min" data-v="1">1</button>' +
            '<button type="button" data-a="min" data-v="2">2</button>' +
            '<button type="button" data-a="min" data-v="5">5</button>' +
            '<button type="button" data-a="min" data-v="10">10</button>' +
            '<button type="button" data-a="min" data-v="30">30</button></div>' +
            '<div class="xh-tr-hint">每满设定分钟播报一次 · 跑完播报总用时（仅本地生效）</div>';
        el.addEventListener("pointerdown", (e) => e.stopPropagation());
        el.addEventListener("click", (e) => this.onClick(e));
        try { document.body.appendChild(el); } catch (e) {}
        this.el = el;
        if (!this.outsideBound) {
            document.addEventListener("pointerdown", (e) => {
                if (!this.el || this.el.style.display === "none") return;
                if (this.el.contains(e.target)) return;
                if (this.owner && this.owner._remindBtn && this.owner._remindBtn.contains(e.target)) return;
                this.hide();
            }, true);
            this.outsideBound = true;
        }
        return el;
    },
    show(node, anchor) {
        const el = this.build();
        this.owner = node;
        this.render();
        el.style.display = "block";
        // 定位在铃铛下方，靠屏幕边缘自动内收
        const r = anchor.getBoundingClientRect();
        const w = 238, h = el.offsetHeight || 190;
        let left = r.right - w;
        let top = r.bottom + 6;
        left = Math.max(6, Math.min(left, window.innerWidth - w - 6));
        if (top + h > window.innerHeight - 6) top = Math.max(6, r.top - h - 6);
        el.style.left = Math.round(left) + "px";
        el.style.top = Math.round(top) + "px";
        try { SPEAK.unlock(); } catch (e) {}
    },
    hide() {
        if (this.el) this.el.style.display = "none";
        this.owner = null;
    },
    toggle(node, anchor) {
        if (this.el && this.el.style.display !== "none" && this.owner === node) { this.hide(); return; }
        this.show(node, anchor);
    },
    render() {
        if (!this.el || !this.owner) return;
        const st = timerState(this.owner);
        if (!st) return;
        const lang = this.owner._lang || window.XH_LANG || "zh";
        const L = LABELS[lang] || LABELS.zh;
        const zh = lang === "zh";
        this.el.querySelector(".xh-tr-hd .title").textContent = L.remindTitle;
        const dot = this.el.querySelector(".xh-tr-dot");
        dot.classList.toggle("on", st.remindOn);
        this.el.querySelector(".sw-txt").textContent = st.remindOn
            ? L.remindOn + " " + st.remindMin + " " + L.minute
            : L.remindOff;
        this.el.querySelector(".xh-tr-step .num").textContent = String(st.remindMin);
        this.el.querySelector(".xh-tr-test").textContent = L.preview;
        this.el.querySelectorAll('[data-a="min"]').forEach((b) => {
            b.classList.toggle("sel", Number(b.getAttribute("data-v")) === st.remindMin);
        });
        this.el.querySelector(".xh-tr-hint").textContent = L.hint + " · " + L.hintStop + (zh ? "（仅本地生效）" : " (local only)");
    },
    onClick(e) {
        const btn = e.target.closest("button, .xh-tr-dot");
        if (!btn || !this.owner) return;
        const a = btn.getAttribute("data-a");
        const st = timerState(this.owner);
        if (!st) return;
        switch (a) {
            case "close": this.hide(); return;
            case "toggle":
                st.remindOn = !st.remindOn;
                if (st.remindOn) { st.remindedN = 0; SPEAK.unlock(); }
                this.syncBtn(this.owner, st);
                break;
            case "inc": st.remindMin = Math.min(120, st.remindMin + 1); break;
            case "dec": st.remindMin = Math.max(1, st.remindMin - 1); break;
            case "min": st.remindMin = Math.max(1, Math.min(120, Number(btn.getAttribute("data-v")) || 1)); break;
            case "test":
                SPEAK.unlock();
                SPEAK.finish(32010); // “用时三十二秒零一”试听
                return;
            default: return;
        }
        // 间隔变了 ⇒ 本轮提醒计数从头算，避免刚改完立刻用旧刻度播
        st.remindedN = 0;
        this.syncBtn(this.owner, st);
        this.render();
    },
    // 把铃铛按钮的开态 / title 同步给指定节点
    syncBtn(node, st) {
        try {
            if (node._remindBtn) node._remindBtn.classList.toggle("on", !!st.remindOn);
            const lang = node._lang || window.XH_LANG || "zh";
            const L = LABELS[lang] || LABELS.zh;
            if (node._remindBtn) node._remindBtn.title = st.remindOn
                ? (L.remindOn + " " + st.remindMin + " " + L.minute)
                : L.remindOff;
        } catch (e) {}
    },
};
// 语言切换时刷新面板文案（供顶部监听器调用）
function refreshRemindPanel() {
    try { RemindPanel.render(); } catch (e) {}
}

app.registerExtension({
    name: "XH.Timer",
    async setup() {
        // 全局监听执行事件（注意：执行生命周期事件是 api 派发的，不是 document）
        if (_timerListenersBound) return;
        _timerListenersBound = true;

        // 浏览器语音解锁：任何一次真实点击都算用户手势，首个手势同步唤醒语音引擎。
        //  跑完播用时是异步触发（几十秒后），若从未有过手势会被 Chrome 静默拦 ⇒ 这里兜住。
        try {
            const _unlockOnce = () => {
                SPEAK.unlock();
                document.removeEventListener("pointerdown", _unlockOnce, true);
            };
            document.addEventListener("pointerdown", _unlockOnce, true);
        } catch (e) {}

        // _idleTimer：status 兜底停表的「待确认」定时器；新任务一开始就取消它，避免误停新表
        let _idleTimer = null;
        api.addEventListener("execution_start", () => {
            if (_idleTimer) { clearTimeout(_idleTimer); _idleTimer = null; }
            //  ⑫ 分段采集：跟计时器同一口径 —— 批量队列里第 2/3 条接着记，不重开
            //    （计时器那边也是"已在跑就不清零"，两处必须一致，否则表显示 3 分钟、
            //      明细只有最后一条的 40 秒，用户会以为数据错了）
            if (!COLLECT.active) { colReset(); COLLECT.active = true; }
            COLLECT.ran = true;
            colSnapshotTypes();     // 快照 id→class_type（含子图内部节点）
            forEachTimer((n) => n._startTimer?.());
        });

        //  ⑫ 节点级打点：executing 在**每个节点开始前**发一次
        //    ⇒ 收到它就说明「上一个节点」已经跑完，此刻 − 上一个的开始 = 上一个的用时。
        api.addEventListener("executing", (e) => {
            try { colMark(e && e.detail); } catch (err) {}
        });
        //  ⑫ 缓存命中：这批 id 根本不产生 executing，单独计数（否则明细里会显示 0.00s）
        //    🔴 必须排除计时器自己：它是虚拟节点（不产出、只显示），但后端照样把它
        //      列进 execution_cached（真机实测 cached 报了 4 项、图里只有 3 个真节点）
        //      ⇒ 直接数长度会多报一项。
        api.addEventListener("execution_cached", (e) => {
            try {
                const list = e && e.detail && e.detail.nodes;
                if (!Array.isArray(list)) return;
                let n = 0;
                for (const id of list) {
                    if (typeOfId(id) !== NODE_TYPE) n++;
                }
                COLLECT.cached = n;
            } catch (err) {}
        });
        //  ⑫ 进度：只拿来显示「采样 2/4 步」。⛔ 不用它算耗时 ——
        //    progress_state 的载荷只有 value/max/state/node_id，没有时间字段。
        api.addEventListener("progress_state", (e) => {
            try { colProgress(e && e.detail && e.detail.nodes); } catch (err) {}
        });

        // 停表：只有这三个是真正的“执行终止”事件。
        // 后端 execution.py 发的是 execution_interrupted（前端 api.js 的 WS 白名单里
        // 也只认这个名字）；老代码监听的 `execution_cancelled` **根本不存在**，
        // 是个死监听 —— 所以手动中断时表一直转。已改为正确事件名。
        const stopAllTimers = () => {
            //  ⑫ 先把采集器收口（最后一个节点可能还没等到 executing(null)），
            //    active=false ⇒ 下一轮 execution_start 会重开一份干净的账。
            try {
                colClose(Date.now());
                COLLECT.active = false;
                COLLECT.step = { v: 0, max: 0 };
            } catch (e) {}
            forEachTimer((n) => n._stopTimer?.());
        };
        api.addEventListener("execution_error", stopAllTimers);
        api.addEventListener("execution_interrupted", stopAllTimers); // ← 手动中断 / 点取消

        //  2026-11-02 改：execution_success 不再「立刻停表」。
        //   后端每条 prompt 跑完都会发一次 success（写在 execute_async 里），
        //   批量队列里第 1 条一跑完就停表 → 第 2 条一开始又从 00:00:00 起 → 表显示的只是最后一条的耗时。
        //   现在改成：查 /queue，**pending 还有就继续跑**（= 整轮队列还没跑完），pending 归零才停。
        const stopWhenQueueDrained = async () => {
            try {
                const q = await (await fetch("/queue")).json();
                const pending = (q.queue_pending || []).length;
                if (pending === 0) stopAllTimers();
            } catch (err) {
                /* 查不到就不停，宁可多转（下面的 status 兜底还会再来一次） */
            }
        };
        api.addEventListener("execution_success", () => { stopWhenQueueDrained(); });

        // 兜底：队列彻底空也停表（覆盖「中断瞬间刚好跑完 / WS 消息丢失」）。
        //  2026-10-19 修 bug：**不能只凭 queue_remaining === 0 就停表** ——
        //   这个字段在不同 ComfyUI 版本里可能只统计「排队中」、不含「正在执行」，
        //   于是**跑着跑着收到一个 status 事件就把表停了**（用户实测：到某个时长突然停）。
        //   现在的做法：延迟 2 秒，用 /queue 再确认 running 和 pending **都为空**，才真停。
        //   查不到（网络/接口变更）就**不停表** —— 宁可多转，也别误停。
        api.addEventListener("status", (e) => {
            const remaining = e?.detail?.exec_info?.queue_remaining;
            if (remaining !== 0) {
                if (_idleTimer) { clearTimeout(_idleTimer); _idleTimer = null; }
                return;
            }
            if (_idleTimer) clearTimeout(_idleTimer);
            _idleTimer = setTimeout(async () => {
                _idleTimer = null;
                try {
                    const q = await (await fetch("/queue")).json();
                    const running = (q.queue_running || []).length;
                    const pending = (q.queue_pending || []).length;
                    if (running === 0 && pending === 0) stopAllTimers();
                } catch (err) {
                    /* 查不到就不停，宁可多转 */
                }
            }, 2000);
        });
    },

    async beforeRegisterNodeDef(nodeType, nodeData) {
        if (nodeData.name !== NODE_TYPE) return;

        nodeType.isVirtualNode = true;

        const onNodeCreated = nodeType.prototype.onNodeCreated;
        nodeType.prototype.onNodeCreated = function () {
            const r = onNodeCreated?.apply(this, arguments);
            //  🔴 2026-12-13 必修：原先样式表只在 setBlink/setRunning 里注入，
            //    新建节点、还没起表时 .xh-tm-* / .xh-timer-* 全不存在
            //    ⇒ 数字没有 em 字号、冒号圆点宽高为 0（真机首帧实测：圆点 rect 宽 0、背景透明）。
            //    ensureBlinkStyle 自带 `_blinkStyleInjected` 幂等闸，这里建节点时就先注入一次。
            try { ensureBlinkStyle(); } catch (e) {}

            // 从 properties 恢复
            this._lang = window.XH_LANG || this.properties?.lang || "zh";
            this.title = LABELS[this._lang].title;
            this.serialize_widgets = false;
            this.widgets = [];
            //  🔴 v7 默认 270×170（真机实测，不是拍的）：
            //    容器高 = 节点高 − 50（标题栏 + widget 边距），显示区 = 容器高 − 标题栏 29：
            //      size 140 → 显示区 61 → 字号只有 47（读数占宽 47%，大框贴小字，难看）
            //      size 170 → 显示区 91 → 字号顶到上限 68（读数占宽 67%、占高 54%，像真表）
            //      size 240 → 显示区 161 → 字号仍是 68（面板变大，读数不变 = 仪表该有的样子）
            //    宽度不能跟着收：工具条要放 铃铛+重设+中/EN，minWidth 250 是硬下限。
            this.size = [270, 170];
            this._running = false;
            this._timerId = null;
            this._startTime = null;
            this._lastFontSize = 0;
            this._lastSec = -1;         // 上一次的整秒数（冒号节拍判进位用）

            // 显示区
            //  2026-12-13 v7：撤掉黑玻璃屏，换成**拉丝钢凹槽**（.xh-tm-steel，样式在 ensureBlinkStyle）。
            //    为什么撤：黑屏会把字吞掉 —— 同一组金属字放黑屏上，反光全消失、01 和 02 都灰成一坨
            //    （用户看的对照图就是这个结论）。高级感来自「字长在面板上」，不是「字漂在黑玻璃上」。
            //    拉丝纹 + 上沿高光 = 金属质感全交给底板，字一点亮度都不让。
            const display = document.createElement("div");
            display.style.cssText = `
                width:100%;flex:1 1 auto;min-height:0;
                display:flex;align-items:center;justify-content:center;
                outline:none;cursor:default;white-space:nowrap;
                user-select:none;color:var(--foreground,#ffffff);overflow:hidden;
            `;
            try { display.classList.add("xh-tm-steel"); } catch (e) {}
            const lcd = buildReadout();
            display.appendChild(lcd.box);
            this._lcd = lcd.box;
            //  分段引用：_setDigits 逐位幂等写入（只有变的那位才碰 DOM）
            this._parts = {
                mm: lcd.mm,
                c1: lcd.colon,
                ss: lcd.ss,
                row: lcd.box,
            };
            this._display = display;
            //  🔴 2026-12-13 晚：base 类 = **空闲态**（慢转弱光），建节点就挂上 ⇒ 一拖出来
            //    读数框就有圈光在慢慢走，不再「只有跑完才有」。三个状态靠转速区分，见 CSS。
            try { display.classList.add(RING_BASE); } catch (e) {}

            //  ⑫ 分段用时卡片：**挂在 body 上**，不放在 _display 里面 ——
            //    容器是 `overflow:hidden`，浮层放进去会被裁成一条缝。
            //    pointer-events:none ⇒ 浮层不抢鼠标，不会造成 enter/leave 抖动。
            const tip = document.createElement("div");
            tip.className = "xh-tm-tip";
            this._tipEl = tip;
            try { document.body.appendChild(tip); } catch (e) {}
            try {
                display.addEventListener("mouseenter", () => showTip(this));
                display.addEventListener("mouseleave", () => hideTip(this));
            } catch (e) {}

            // 标题栏 = 标准工具条（重设 + 中/EN + ）—— 家族唯一实现见 web/xh_ui_kit.js
            const resetBtn = document.createElement("button");
            resetBtn.textContent = LABELS[this._lang].reset;
            resetBtn.style.cssText = `
                background:#252525;color:#e8e8e8;border:1px solid rgba(255,255,255,.10);border-radius:4px;
                padding:3px 7px;font-size:11px;cursor:pointer;transition:all 0.2s;
                display:flex;align-items:center;justify-content:center;white-space:nowrap;
            `;
            resetBtn.onclick = (e) => {
                e.stopPropagation();
                //  2026-11-02 修：原来只置 _startTime=null 却没停 interval，
                //   下一 tick 变成 Date.now() - null ⇒ 表显示出一串天文数字。
                const st = timerState(this);
                if (st) {
                    st.running = false; st.startMs = 0; st.elapsedMs = 0;
                    st.remindedN = 0; st.finishAnnounced = false;   // 手动重设 ⇒ 播报计数从头
                }
                this._running = false;
                this._startTime = null;
                if (this._timerId) { clearInterval(this._timerId); this._timerId = null; }
                setBlink(this, false);          // 手动重设 = 人已经看过了，停闪
                setRunning(this, false);        // 手动重设 = 停止计时指示点
                this._setDigits(0, false);
                this._lastSec = -1;
                try {
                    this._parts.c1.classList.remove("xh-tm-tick");
                    this._lcd && this._lcd.classList.remove("xh-tm-done");
                } catch (e) {}
                this._updateFontSize();
                sweepOnce(resetBtn);            // 点一下 ⇒ 边框跑一圈光（点击确认感）
            };
            // 方案 B：hover 走亮度滤镜，恢复走 paintBarBtn 重刷（不写死色值）
            resetBtn.onmouseover = () => resetBtn.style.filter = "brightness(1.28)";
            resetBtn.onmouseout = () => { resetBtn.style.filter = "none"; paintBarBtn(resetBtn, "neutral"); };
            this._resetBtn = resetBtn;

            // 定时提醒按钮（家族 bell 图标）：点开浮层面板设开关 + 间隔
            const remindBtn = document.createElement("button");
            const _rst = timerState(this);
            remindBtn.innerHTML = xhIconHTML("bell", { size: 14, color: "current" }) +
                "<span>" + LABELS[this._lang].remind + "</span>";
            remindBtn.style.cssText = `
                background:#252525;color:#e8e8e8;border:1px solid rgba(255,255,255,.10);border-radius:4px;
                padding:3px 7px;font-size:11px;cursor:pointer;transition:all 0.2s;
                display:flex;align-items:center;justify-content:center;gap:5px;white-space:nowrap;
            `;
            remindBtn.title = _rst.remindOn ? "已开启" : "已关闭";
            remindBtn.onclick = (e) => {
                e.stopPropagation();
                sweepOnce(remindBtn);            // 点一下 ⇒ 边框跑一圈光
                try { RemindPanel.toggle(this, remindBtn); } catch (err) {}
            };
            remindBtn.onmouseover = () => remindBtn.style.filter = "brightness(1.28)";
            remindBtn.onmouseout = () => { remindBtn.style.filter = "none"; };
            this._remindBtn = remindBtn;
            RemindPanel.syncBtn(this, _rst);

            const spacer = document.createElement("div");
            spacer.style.cssText = `flex:1;`;

            //  数字风格按钮（2026-12-14）：只占工具条一格，点开 2×4 小样浮层。
            //    不放参数行、不加下拉 ⇒ 节点高度、参数区、存档位序全都不动。
            const skinBtn = document.createElement("button");
            skinBtn.innerHTML = xhIconHTML("palette", { size: 14, color: "current" });
            skinBtn.style.cssText = `
                background:#252525;color:#e8e8e8;border:1px solid rgba(255,255,255,.10);border-radius:4px;
                padding:3px 7px;font-size:11px;cursor:pointer;transition:all 0.2s;
                display:flex;align-items:center;justify-content:center;white-space:nowrap;
            `;
            skinBtn.onclick = (e) => {
                e.stopPropagation();
                sweepOnce(skinBtn);
                try { SkinPanel.toggle(this, skinBtn); } catch (err) {}
            };
            skinBtn.onmouseover = () => skinBtn.style.filter = "brightness(1.28)";
            skinBtn.onmouseout = () => skinBtn.style.filter = "none";
            this._skinBtn = skinBtn;
            try { SkinPanel.syncBtn(this); } catch (e) {}

            // kit 的中/EN onclick 负责 toggleLang（写 localStorage + 广播），按钮换字由 kit 全局负责；
            // 本文件顶部的 xh:lang-changed 监听器再负责把 _lang / title / 「重设」文案刷掉 —— 行为等价。
            //  家族统一顺序（2026-10-26）：中/EN →  → 业务键（「重设」+ 弹性空白）。
            const { bar: titleBar } = makeXHToolbar(this, { mount: false, appendNodes: [remindBtn, skinBtn, resetBtn, spacer] });
            titleBar.style.cssText += "background:rgba(0,0,0,0.3);border-radius:6px 6px 0 0;";

            //  2026-11-12：计时中闪烁指示点（绿点脉冲，提示“正在计时”）。
            //    放在标题栏最左端，正在计时时亮起并脉冲，停表即隐藏。
            const runDot = document.createElement("span");
            //  2026-12-13：底色交给 CSS 的 conic 转环（这里只留尺寸/显隐），
            //    原来写死的 #7EE787 绿违反家族「颜色跟主题」，已删。
            runDot.style.cssText =
                "display:none;width:9px;height:9px;border-radius:50%;"
                + "flex:0 0 auto;margin:0 4px 0 0;align-self:center;box-sizing:border-box;";
            this._runDot = runDot;
            try { titleBar.insertBefore(runDot, titleBar.firstChild); } catch (e) {}

            // 组装
            const container = document.createElement("div");
            container.style.cssText = `
                display:flex;flex-direction:column;width:100%;height:100%;
                border-radius:6px;overflow:hidden;min-height:50px;position:relative;
            `;
            container.appendChild(titleBar);
            container.appendChild(display);
            this._container = container;

            try {
                this.addDOMWidget("timer", "custom", container, {
                    serialize: false,
                    hideOnZoom: false,
                    minWidth: 250,
                    minHeight: 50,
                    // 自愈：画布每次绘制都调一次；DOM 被重新挂载 / 文本被清空时自动刷回真实值
                    onDraw: () => { try { this._syncDisplay(); } catch (err) {} },
                });
            } catch (e) {}

            //  2026-12-14：按存档挂风格（老工作流没有 skin 字段 ⇒ 走默认「亮白立体」）
            try { applySkin(this, currentSkin(this)); } catch (e) {}

            // 监听节点尺寸变化（数字区自己也要听：标题栏高度变了，数字区就变）
            this._resizeObserver = new ResizeObserver(() => {
                this._updateFontSize();
            });
            this._resizeObserver.observe(container);
            try { this._resizeObserver.observe(display); } catch (e) {}

            return r;
        };

        // 更新字号（完全跟随节点大小）
        //  2026-12-13 v7：回到「字号」概念 —— 直接给读数容器写 font-size，不再算 SVG 高。
        //  🔴 量的是**数字区自己**（_display）不是整块容器：容器还含标题栏（约 30px）。
        //  🔴 2026-12-14：去掉 MAX_FONT 硬帽 —— 用户明确要「放大节点字也要跟着大」。
        //  两条系数都是算出来的，不是拍的：
        //    ① h × 0.78：数字 cap 高 ≈ 0.72em ⇒ 视觉高 ≈ 0.56×容器高，上下各留 ~20%
        //       （0.78 是 v7 真机实测回调的：1.05 时读数占显示区 72%、顶到框边，像被裁）。
        //       line-height:1 时行盒比容器略高，被 overflow:hidden 裁掉空白，不会撑高
        //       （v3 的教训是系数 > 1.2 才反哺到 addDOMWidget 容器，0.78 安全）。
        //    ② (w − 10) / 2.55：宽度硬上限，宁可字略小也别挤到溢出。
        //    ③ 不再有 ③ —— 字号上限只由 ①② 决定。
        nodeType.prototype._updateFontSize = function () {
            const box = this._lcd;
            if (!this._display || !box) return;
            const w = this._display.clientWidth || (this._container ? this._container.clientWidth : 0);
            const h = this._display.clientHeight;
            if (!w || !h) return;
            //  左右各留 12px（(w−24) 而不是 (w−10)）：拉宽到极限时读数占 94% 会像被裁，
            //  留一口气更稳（不同 DPI 下字体 advance 有细微差异，4% 余量不够保险）。
            let fs = Math.min(h * 0.78, (w - 24) / LAYOUT_W);
            fs = Math.max(11, fs);       // 拖到极小时别算出 0
            if (Math.abs(fs - this._lastFontSize) < 0.4) return;
            box.style.fontSize = fs.toFixed(2) + "px";
            //  厚度 = 字号 × 0.035（同比例缩放，不封顶）。
            //  2026-12-14：原来夹 1~3px —— 68px 时合适，拉到 200px 就只剩 3px、平得像贴纸，
            //    跟"跟着放大"直接打架。现在完全按比例：68→2px / 150→5px / 300→11px。
            //  🔴 2026-12-14 晚（八档风格）：不再在这里拼 text-shadow 字符串 ——
            //    厚度的「怎么用」是风格的事（亮白拿去投影、金属拿去 drop-shadow、荧光直接不用），
            //    这里只写两个变量，各档自己在 CSS 里接。换肤因此不用重算字号。
            const t = Math.max(1, Math.round(fs * 0.035));
            const lift = Math.max(1, Math.round(fs * 0.015));      // 上沿压暗也按比例（大字号 1px 看不出）
            box.style.setProperty("--xh-tm-t", t + "px");
            box.style.setProperty("--xh-tm-l", lift + "px");
            this._lastFontSize = fs;      // 复用它当"上次的字号"，省一个新字段
        };

        // 逐位写入（幂等：只有真的变了才碰 DOM）
        //  allowTick：允许冒号节拍（真实走表时传 true；读档自愈时传 false，别乱跳）
        nodeType.prototype._setDigits = function (ms, allowTick) {
            const p = this._parts;
            if (!p) return;
            const [mm, ss, , totalSec] = splitElapsed(ms);
            setDigit(p.mm[0], mm[0]);
            setDigit(p.mm[1], mm[1]);
            setDigit(p.ss[0], ss[0]);
            setDigit(p.ss[1], ss[1]);
            if (allowTick && this._running && this._lastSec !== totalSec) colonTick(this);
            this._lastSec = totalSec;
        };

        // 保存设置
        nodeType.prototype._save = function () {
            if (!this.properties) this.properties = {};
            this.properties.lang = this._lang;
        };

        // 把当前状态刷到显示区（幂等：内容相同就不写，省 DOM 开销）
        nodeType.prototype._render = function (ms) {
            if (!this._display) return;
            this._setDigits(ms, true);
            //  字号交给 ResizeObserver 管（每 10ms 量一次 offsetHeight = 每秒 100 次布局，
            //  纯属浪费）；这里只在「还没量到过」时补一次（创建瞬间容器可能还是 0 高）。
            if (!this._lastFontSize) this._updateFontSize();
        };

        // 按状态自愈显示（DOM 被重建 / 文本被清时用）
        nodeType.prototype._syncDisplay = function () {
            const st = timerState(this);
            if (!st || !this._display) return;
            const ms = (st.running && st.startMs) ? (Date.now() - st.startMs) : (st.elapsedMs || 0);
            this._setDigits(ms, false);
            //  自愈时顺手校正冒号状态（DOM 重建会丢 xh-tm-run 类）
            try { this._display.classList.toggle("xh-tm-run", !!this._running); } catch (e) {}
        };

        // 走表（只负责起 interval，续走/新起都由调用方决定）
        nodeType.prototype._startInterval = function () {
            if (this._timerId) {
                clearInterval(this._timerId);
                this._timerId = null;
            }
            this._timerId = setInterval(() => {
                if (!this._running) return;
                const st = timerState(this);
                const base = (st && st.startMs) ? st.startMs : this._startTime;
                const ms = Date.now() - base;
                this._render(ms);
                // 定时提醒：每满 N 分钟播一次“已运行X分钟”。只在本地前端跑图时触发。
                // st.remindedN = 本轮已播到的整分钟刻度，跨刻度才播，避免 10ms tick 重复念。
                try {
                    if (st && st.remindOn && st.remindMin > 0 && ms > 0) {
                        const reached = Math.floor(ms / (st.remindMin * 60000));
                        if (reached > st.remindedN) {
                            st.remindedN = reached;
                            SPEAK.running(reached * st.remindMin);
                            //  提醒真的响了 ⇒ 铃铛按钮跑一圈光（人不在电脑前也能瞥见）
                            sweepOnce(this._remindBtn);
                        }
                    }
                } catch (e) {}
            }, 10);
        };

        // 启动计时
        //  2026-11-02 改：已经在跑就**不重置**（批量队列里第 2/3 条 prompt 又发 execution_start，
        //   老逻辑每次都把 _startTime 拉回现在 ⇒ 表被清零重开）。
        nodeType.prototype._startTimer = function () {
            const st = timerState(this);
            if (!st) return;
            setRunning(this, true);             // 开始计时 ⇒ 绿点脉冲亮起
            if (st.running && st.startMs) {
                // 同一轮队列的又一条 prompt ⇒ 接着走，不清零
                this._running = true;
                this._startTime = st.startMs;
                this._startInterval();
                this._render(Date.now() - st.startMs);
                return;
            }
            // 新的一轮 ⇒ 从 0 重新起表（万一上一次因异常没停下，也能自愈）
            st.running = true;
            st.startMs = Date.now();
            st.elapsedMs = 0;
            st.remindedN = 0;                   // 新一轮 ⇒ 定时提醒计数从头
            st.finishAnnounced = false;         // 新一轮 ⇒ 允许再次播完成用时
            this._running = true;
            this._startTime = st.startMs;
            setBlink(this, false);              // 新的一跑就停闪（上一次跑完的提醒到此为止）
            SPEAK.unlock();                     // 点运行即用户交互 ⇒ 解锁语音
            try { RemindPanel.syncBtn(this, st); } catch (e) {}
            this._startInterval();
            this._render(0);
        };

        // 停止计时（跑完 / 报错 / 手动中断 都走这里 → 数字定住并开始闪烁提醒）
        nodeType.prototype._stopTimer = function () {
            const st = timerState(this);
            this._running = false;
            setRunning(this, false);            // 停表 ⇒ 绿点隐藏
            if (this._timerId) {
                clearInterval(this._timerId);
                this._timerId = null;
            }
            const hadRun = !!(st && st.running);
            if (st) {
                if (hadRun && st.startMs) {
                    st.elapsedMs = Date.now() - st.startMs;   // 冻结当前读数
                    st.startMs = 0;
                }
                st.running = false;
            }
            // 只在「真的计过一段时间」时才闪：压根没起过表就别闪，
            // 免得刚打开工作流、收到一个 status 兜底事件就开始满屏闪。
            if (hadRun) setBlink(this, true);
            //  跑完把读数「定」一下（整块读数亮主色 → 淡回），见 CSS xhTmDone
            if (hadRun) {
                try {
                    const el = this._lcd;
                    if (el) {
                        el.classList.remove("xh-tm-done");
                        //  强制 reflow ⇒ 同一颗连跑两次也能重放动画
                        void el.clientWidth;
                        el.classList.add("xh-tm-done");
                    }
                } catch (e) {}
            }
            // 跑完播报总用时（2026-11-19 修）：只要计过 ≥1 秒、本轮没播过就念。
            //  🔴 不再依赖「定时提醒」开关（remindOn 只管每 N 分钟提醒，跟跑完播用时是两码事）。
            //    旧版把播报绑在 remindOn 上 ⇒ 用户没开铃铛时跑完一声不吭（实测 33 秒无播报）。
            //  一次运行只播一次（finishAnnounced 去重，队列排空多次 stop 也不重复）。
            try {
                if (st && st.elapsedMs >= 1000 && !st.finishAnnounced) {
                    st.finishAnnounced = true;
                    SPEAK.finish(st.elapsedMs);
                }
            } catch (e) {}
            this._syncDisplay();
        };

        //  2026-11-02 新增：读档 / 实例重建后**续表**（原来这里是空的 ⇒ 一切归零）
        //   官方前端 LGraphNode.configure 末尾会调 onConfigure，此时 properties 已恢复、
        //   节点 id 与所属图 id 也已就位 ⇒ 正好能把上一次的计时接上。
        const origOnConfigure = nodeType.prototype.onConfigure;
        nodeType.prototype.onConfigure = function () {
            const r = origOnConfigure?.apply(this, arguments);
            try {
                const st = timerState(this);
                if (!st) return r;
                if (st.running && st.startMs) {
                    // 还在跑（切工作流 / 进子图再出来）⇒ 从原来的起点接着走，不是从 0
                    this._running = true;
                    this._startTime = st.startMs;
                    this._startInterval();
                    this._render(Date.now() - st.startMs);
                    setBlink(this, false);
                    setRunning(this, true);      // 续表 ⇒ 绿点继续脉冲
                } else if (st.elapsedMs > 0) {
                    // 已经停了 ⇒ 把最后的读数显示回来
                    this._running = false;
                    this._startTime = null;
                    this._render(st.elapsedMs);
                    setRunning(this, false);     // 已停 ⇒ 绿点隐藏
                } else {
                    setRunning(this, false);     // 全新未跑 ⇒ 绿点隐藏
                }
            } catch (e) {}
            //  2026-12-14：读档后按存档挂风格。放 try 外面 —— 上面续表出错也要能换肤。
            //    晚一拍再补一次：Vue 有时在这之后才把 DOM 量出来（字号 0 时厚度变量写不进去）。
            try { applySkin(this, currentSkin(this)); } catch (e) {}
            try { setTimeout(() => { try { applySkin(this, currentSkin(this)); } catch (e) {} }, 260); } catch (e) {}
            return r;
        };

        // 节点被删除时清理，避免 interval / ResizeObserver 残留（后台空转）
        //  注意：这里**不能**清掉状态（st），节点实例被销毁重建（切工作流 / 进子图）时
        //   还要靠它续表。只停 interval、断开监听、停闪。
        const onRemoved = nodeType.prototype.onRemoved;
        nodeType.prototype.onRemoved = function () {
            this._running = false;
            setRunning(this, false);                  // 节点都没了，别让绿点留着
            if (this._timerId) {
                clearInterval(this._timerId);
                this._timerId = null;
            }
            setBlink(this, false);                  // 节点都没了，别让动画留着
            clearRingSoften(this);                  // 完成态降速的定时器也要撤
            //  ⑫ 浮层挂在 body 上 ⇒ 节点删除时必须手动摘掉，否则切工作流后画布上留一张孤儿卡片
            try { hideTip(this); } catch (e) {}
            try { if (this._tipEl && this._tipEl.parentNode) this._tipEl.parentNode.removeChild(this._tipEl); } catch (e) {}
            this._tipEl = null;
            try { if (RemindPanel.owner === this) RemindPanel.hide(); } catch (e) {}
            try { this._resizeObserver?.disconnect(); } catch (e) {}
            try { releaseButtons(this); } catch (e) {}
            return onRemoved?.apply(this, arguments);
        };
    },
});
