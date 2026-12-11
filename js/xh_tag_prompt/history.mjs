// XiaoHei-标签提示词 · 撤销 / 重做 + 历史快照（2026-12-11 重写）
// 🔴 模型照 ComfyUI-Prompt-Assistant 的做法（用户点名参考）：
//    ① **只在「离开输入框」或「程序写入」时记一条完整内容**，打字过程中一条不记。
//       旧版用 0.8 秒 debounce 边打边记，实测「连续敲 3 秒」只落 1 条（每敲一个字就把
//       计时器重置），而「慢慢打」会落一堆半截版本把真正的旧文案挤出 50 条名额 ——
//       用户看到的「历史被自动清除」两种情形都由此而来。
//    ② **历史数组 + 一个指针**，不再是 past/present/future 三态：
//       撤销 = 指针减 1，重做 = 指针加 1，列表就是整个数组 ⇒ 列表与撤销状态永不脱节。
//    ③ 空内容不记，列表只列真内容。
// 🔴 不碰 DOM、不碰尺寸：弹层在 history_panel.mjs，接线在 index.js。
const MAX_STEPS = 50;
const LS_PREFIX = "XH.TagPrompt.Hist.";
const PROP_UID = "tagPromptUid";

function uidGen() {
  return "h" + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
}
function store() {
  try { return window.localStorage; } catch { return null; }
}
function snap(e, fallbackKind) {
  if (!e || typeof e.text !== "string") return null;
  const t = Number(e.t);
  return {
    text: e.text,
    t: Number.isFinite(t) && t > 0 ? t : Date.now(),
    kind: typeof e.kind === "string" && e.kind ? e.kind : (fallbackKind || "input"),
  };
}

/**
 * 给节点要一个稳定的历史编号（跟工作流走，只有 7~10 个字符）。
 * 复制节点会把 properties 一起复制走 ⇒ 两个节点同号，这里检测到冲突就换一个，
 * 免得两个节点的历史串到一个桶里。
 */
export function ensureHistoryUid(node, allNodes) {
  node.properties = node.properties || {};
  let uid = typeof node.properties[PROP_UID] === "string" ? node.properties[PROP_UID] : "";
  const clash = !!uid && (allNodes || []).some((n) => n && n !== node && n.properties && n.properties[PROP_UID] === uid);
  if (!uid || clash) {
    uid = uidGen();
    node.properties[PROP_UID] = uid;
  }
  return uid;
}

export function createTagHistory(node, uid, seedText) {
  const key = LS_PREFIX + uid;
  const ls = store();
  // entries[0] 是空起点；cursor 指向「框里当前内容对应的那一格」
  let entries = [{ text: "", t: Date.now(), kind: "init" }];
  let cursor = 0;
  let destroyed = false;
  let onChange = null;   // 撤销/重做/恢复后通知 UI 刷新按钮

  const at = () => entries[cursor] || entries[entries.length - 1] || { text: "", t: Date.now(), kind: "init" };
  const fire = () => { try { onChange?.(); } catch { /* 通知失败不影响历史 */ } };

  // 读回上次的历史（换 ComfyUI 也不丢）
  (function load() {
    if (!ls) return;
    try {
      const raw = ls.getItem(key);
      if (!raw) return;
      const o = JSON.parse(raw);
      if (!o) return;
      if (o.v === 2 && Array.isArray(o.entries) && o.entries.length) {
        entries = o.entries.map((e) => snap(e)).filter(Boolean).slice(-MAX_STEPS - 1);
        const c = Number(o.cursor);
        cursor = Number.isFinite(c) ? Math.max(0, Math.min(entries.length - 1, c | 0)) : entries.length - 1;
        return;
      }
      // 旧版 v1（past / present / future 三态）迁移成线性历史，老用户数据不丢
      if (o.v === 1) {
        const past = Array.isArray(o.past) ? o.past.map((e) => snap(e)).filter(Boolean) : [];
        const cur = snap(o.present);
        entries = past.concat(cur ? [cur] : []);
        if (!entries.length) entries = [{ text: "", t: Date.now(), kind: "init" }];
        cursor = entries.length - 1;
        save();
      }
    } catch { /* 坏数据当没有，不拦加载 */ }
  })();

  function save() {
    if (!ls || destroyed) return;
    try {
      ls.setItem(key, JSON.stringify({ v: 2, entries, cursor }));
    } catch {
      // 配额满了：只留后 20 条再试，还不够就放弃落盘（内存里照样能退）
      try {
        const keep = entries.slice(-21);
        const drop = entries.length - keep.length;
        entries = keep;
        cursor = Math.max(0, cursor - drop);
        ls.setItem(key, JSON.stringify({ v: 2, entries, cursor }));
      } catch { try { ls.removeItem(key); } catch { /* 真不行就算了 */ } }
    }
  }

  /**
   * 记一条完整版本。这是唯一入口，调用方只在「失焦 / 点按钮 / 程序写入」时调。
   * 与指针当前内容相同 ⇒ 不记（避免重复行）；指针不在末尾 ⇒ 先截断（历史分叉）。
   * 空内容 ⇒ 不记（列表里永不出现「（空）」旧版本）。
   */
  function record(text, kind) {
    if (typeof text !== "string") return false;
    // 空内容一律不记 —— 唯一例外是「清空」留下的锚点：它不进列表，但必须占一格，
    // 否则按了清空就再也撤不回来（用户上一轮点名要的后悔药）。
    if (!text.trim() && kind !== "clear") return false;
    if (text === at().text) return false;
    if (cursor < entries.length - 1) entries = entries.slice(0, cursor + 1);
    entries.push({ text, t: Date.now(), kind: kind || "input" });
    if (entries.length > MAX_STEPS + 1) entries = entries.slice(-MAX_STEPS - 1);
    cursor = entries.length - 1;
    save();
    return true;
  }
  /** 兼容旧调用名（index.js 里粘贴 / 标签插入走它）。 */
  const flush = (text, kind) => { const r = record(text, kind); fire(); return r; };
  /** 旧版 debounce 接口，保留成「立刻记」的空壳，防止遗漏调用点报错。 */
  const touch = (text) => record(text, "input");

  /** 撤销：把「还没落盘的编辑」先记下来，再退一格。 */
  function undo(currentText) {
    if (typeof currentText === "string" && currentText !== at().text) record(currentText, "input");
    if (cursor <= 0) return null;
    cursor--;
    save(); fire();
    return at().text;
  }
  /** 重做：与指针内容不一致说明用户又改过，重做链作废（先记这一笔，不前进）。 */
  function redo(currentText) {
    if (typeof currentText === "string" && currentText !== at().text) { record(currentText, "input"); return null; }
    if (cursor >= entries.length - 1) return null;
    cursor++;
    save(); fire();
    return at().text;
  }
  /**
   * 点列表某一行「拿来用」：先在末尾记一条这一版（kind=restore），指针跟到末尾。
   * 🔴 为什么不是「把指针挪过去」：那样点完再按撤销会沿时间线退到更老的一版，
   *    用户预期是「回到我点之前那一版」。记一条新记录才能让撤销真正撤回这次恢复。
   */
  function pick(index, currentText) {
    if (!(index >= 0 && index < entries.length)) return null;
    const target = entries[index].text;
    if (typeof currentText === "string" && currentText !== at().text) record(currentText, "input");
    if (target === at().text) { fire(); return at().text; }
    record(target, "restore");
    return at().text;
  }
  /** 兼容旧名 restoreAt（history_panel 老调用点）。 */
  const restoreAt = (index) => pick(index);

  /**
   * 列表：整份历史倒序（最新在上），current 标记指针所在那一格。
   * 空条目（清空留下的锚点）不列，只有「指针正好停在空条目」时列出来给出找回提示。
   */
  function list() {
    const out = [];
    for (let i = entries.length - 1; i >= 0; i--) {
      const e = entries[i];
      const isCur = i === cursor;
      if (!isCur && !String(e.text || "").trim()) continue;
      out.push({ text: e.text, t: e.t, kind: e.kind, current: isCur, index: i });
    }
    return out;
  }
  /** 清空历史：保留框里当前内容当唯一一条（照 Prompt-Assistant，清完列表不会空）。 */
  function clearAll(currentText) {
    const t = typeof currentText === "string" && currentText.trim() ? currentText : at().text;
    entries = [{ text: typeof t === "string" ? t : "", t: Date.now(), kind: "input" }];
    cursor = 0;
    save(); fire();
  }
  function destroy() { destroyed = true; }

  /**
   * 首次把存档文字对齐到历史。历史只有空起点 ⇒ 直接写成当前（不产生多余的一条）；
   * 历史里有别的内容（换过工作流）⇒ 记一条，别把旧历史吞掉。
   */
  function seed(text) {
    const t = typeof text === "string" ? text : "";
    if (entries.length <= 1 && !at().text) {
      entries[0] = { text: t, t: Date.now(), kind: "init" };
      cursor = 0;
      save();
      return;
    }
    if (t !== at().text) record(t, "input");
  }

  return {
    uid, key,
    record, flush, touch, seed, undo, redo, pick, restoreAt, list, clearAll, destroy,
    onChange: (fn) => { onChange = typeof fn === "function" ? fn : null; },
    /** 兼容旧名 setOnSettle */
    setOnSettle: (fn) => { onChange = typeof fn === "function" ? fn : null; },
    canUndo: () => cursor > 0,
    canRedo: () => cursor < entries.length - 1,
    steps: () => ({ back: cursor, forward: entries.length - 1 - cursor }),
    present: () => at().text,
    /** 指针那一格的时间/来源，列表首行要用 */
    current: () => ({ ...at(), index: cursor }),
  };
}

/** 10 秒内「刚刚」，1 小时内「N 分钟前」，同一天「HH:MM」，跨天「M/D HH:MM」。 */
export function formatSnapTime(t, lang) {
  const now = Date.now();
  const d = now - t;
  const en = lang === "en";
  if (!Number.isFinite(d) || d < 0) return "";
  if (d < 10000) return en ? "just now" : "刚刚";
  if (d < 60000) return en ? Math.floor(d / 1000) + "s ago" : Math.floor(d / 1000) + " 秒前";
  if (d < 3600000) return en ? Math.floor(d / 60000) + " min ago" : Math.floor(d / 60000) + " 分钟前";
  const dt = new Date(t), nn = new Date(now);
  const hh = String(dt.getHours()).padStart(2, "0");
  const mm = String(dt.getMinutes()).padStart(2, "0");
  if (dt.toDateString() === nn.toDateString()) return hh + ":" + mm;
  return (dt.getMonth() + 1) + "/" + dt.getDate() + " " + hh + ":" + mm;
}

/** 列表里的一行摘要：合并空白、去开头、截断。 */
export function snapSummary(text, max) {
  const s = String(text || "").replace(/\s+/g, " ").trim();
  if (!s) return "";
  const n = max || 46;
  return s.length > n ? s.slice(0, n) + "…" : s;
}

/** 一条历史是怎么来的 —— 列表行尾的小标签（照 Prompt-Assistant 的 operation_type）。 */
export function kindLabel(kind) {
  const en = window.XH_LANG === "en";
  switch (kind) {
    case "clear": return en ? "cleared" : "清空";
    case "paste": return en ? "pasted" : "粘贴";
    case "tag": return en ? "tag" : "标签";
    case "restore": return en ? "restored" : "恢复";
    case "seed": return en ? "loaded" : "读入";
    case "undo": return en ? "undo" : "撤销";
    case "redo": return en ? "redo" : "重做";
    default: return "";
  }
}
