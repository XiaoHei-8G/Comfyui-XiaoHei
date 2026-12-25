// 提示词预设 XiaoHei · 提示词语言单一真源。
//
// 防打架设计（三个正交维度，写入路径完全不相交）：
//   1. currentLang()      = 全局界面语言（zh/en），由官方选中工具条控制，本模块只读不写。
//   2. display            = 提示词「显示」语言：follow（跟随全局）/ zh / en。
//   3. output             = 提示词「输出 / 复制」语言：en（默认，保模型效果）/ zh（便于阅读）。
// 全局语言切换只广播一次重刷，绝不写 display / output：默认 follow 时显示语言自动派生跟随，
// 用户手动固定后全局切换不会覆盖它；output 永远不随全局语言变。
// 机器执行的 hidden 契约（XHPromptPresetsState）永远写英文原文，与这三个开关完全无关。
import { currentLang, onLangChanged } from "../xh_ui_kit.js";

const KEY = "xiaohei.promptPresets.lang";
const listeners = new Set();

function load() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (_e) { raw = null; }
  const o = raw && typeof raw === "object" ? raw : {};
  return {
    display: ["follow", "zh", "en"].includes(o.display) ? o.display : "follow",
    output: o.output === "zh" ? "zh" : "en",
  };
}
let S = load();

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (_e) { /* 隐私模式：内存态照常工作 */ }
}
function emit() {
  for (const fn of listeners) {
    try { fn(); } catch (e) { console.warn("[XiaoHei.PromptPresets] 提示词语言重刷失败", e); }
  }
}

/** 界面上提示词正文实际用的语言（follow 时从全局界面语言派生，不写回状态）。 */
export function promptDisplayLang() {
  return S.display === "follow" ? (currentLang() === "en" ? "en" : "zh") : S.display;
}
/** 复制 / 输出提示词用的语言；默认 en，只由输出开关决定。 */
export function promptOutputLang() { return S.output; }
export function promptLangState() { return { ...S, effectiveDisplay: promptDisplayLang() }; }

export function setPromptDisplay(v) {
  if (!["follow", "zh", "en"].includes(v) || S.display === v) return;
  S.display = v;
  save();
  emit();
}
export function setPromptOutput(v) {
  if (v !== "zh" && v !== "en" || S.output === v) return;
  S.output = v;
  save();
  emit();
}

export function onPromptLangChanged(fn) {
  if (typeof fn === "function") listeners.add(fn);
  return () => listeners.delete(fn);
}

// 全局语言切换 = 只通知，不写状态。这保证「跟随」自动生效、手动固定不被覆盖、输出永不被动。
onLangChanged(() => emit(), { tag: "XiaoHei.PromptPresets.Lang", priority: 901 });
