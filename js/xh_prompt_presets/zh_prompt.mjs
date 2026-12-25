// 提示词预设 XiaoHei · 英文提示词 → 中文可读文本（纯本地词典，零网络、零模型调用）。
// 数据契约 presets.json 永不改动；本模块只供界面「显示」与「复制输出」使用，
// 机器执行的 hidden 输入（XHPromptPresetsState）永远走英文原文。
import { PHRASE_ZH, WORD_ZH, TPL_ZH, LABEL_ZH, WIRE_ZH } from "./zh_prompt_data.mjs";

const CJK = /[\u4e00-\u9fff]/;
const MULTI_PHRASES = Object.keys(PHRASE_ZH).filter((k) => k.includes(" ")).sort((a, b) => b.length - a.length);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const isCJK = (ch) => ch >= "\u4e00" && ch <= "\u9fff";

function wordZh(w) {
  if (Object.prototype.hasOwnProperty.call(WORD_ZH, w)) return WORD_ZH[w];
  if (w.endsWith("s") && Object.prototype.hasOwnProperty.call(WORD_ZH, w.slice(0, -1))) return WORD_ZH[w.slice(0, -1)];
  if (w.endsWith("es") && Object.prototype.hasOwnProperty.call(WORD_ZH, w.slice(0, -2))) return WORD_ZH[w.slice(0, -2)];
  return w;
}

/**
 * 单个英文短语 → 中文。最长搭配优先，未命中词元保留英文原文（绝不丢词、绝不改 {} 占位符）。
 * 用户自己输入的中文（含汉字）原样返回，不二次加工。
 */
export function zhTokens(s) {
  const raw = String(s ?? "").trim();
  if (!raw) return "";
  if (CJK.test(raw)) return raw;
  const low = raw.toLowerCase();
  if (Object.prototype.hasOwnProperty.call(PHRASE_ZH, low)) return PHRASE_ZH[low];

  const vars = [];
  let out = low.replace(/\{[a-z0-9_]+\}/g, (m) => {
    vars.push(m);
    return "\x03" + (vars.length - 1) + "\x04";
  });
  const slots = [];
  for (const ph of MULTI_PHRASES) {
    const pat = new RegExp("(?<![a-z0-9])" + esc(ph) + "(?![a-z0-9])");
    out = out.replace(pat, () => {
      slots.push(PHRASE_ZH[ph]);
      return "\x01" + (slots.length - 1) + "\x02";
    });
  }
  out = out.replace(/(?:\x01\d+\x02)|[a-z0-9']+/g, (m) => (m.startsWith("\x01") ? m : wordZh(m)));
  out = out.replace(/\x01(\d+)\x02/g, (_, i) => slots[+i] ?? "");
  out = out.replace(/\x03(\d+)\x04/g, (_, i) => vars[+i] ?? "");
  out = out.replace(/\s*-\s*/g, "-").replace(/(?<=[\u4e00-\u9fff])-(?=[\u4e00-\u9fff])/g, "");
  out = out.replace(/\s*([、，。：；])\s*/g, "$1");
  out = out.replace(/(?<=[\u4e00-\u9fff])\s+(?=[\u4e00-\u9fff])/g, "");
  out = out.replace(/\s+/g, " ").trim();
  out = out.replace(/^[与、，的]+/, "").replace(/(的|、|，){2,}/g, (m) => m[m.length - 1]);
  return out;
}

/** 逗号分隔的风格词串 → 中文风格词串。 */
export function zhStyle(s) {
  const raw = String(s ?? "");
  if (!raw.trim() || CJK.test(raw)) return raw;
  return raw.split(/,\s*/).map((p) => zhTokens(p)).filter(Boolean).join("，");
}

/** 49 条文生图 / 编辑模板精确映射（占位符原样保留）。 */
export function zhTpl(s) {
  const raw = String(s ?? "");
  return Object.prototype.hasOwnProperty.call(TPL_ZH, raw) ? TPL_ZH[raw] : zhTokens(raw);
}

/** 字段 label（Subject / Person / …）精确映射。 */
export function zhLabel(s) {
  const raw = String(s ?? "");
  return Object.prototype.hasOwnProperty.call(LABEL_ZH, raw) ? LABEL_ZH[raw] : zhTokens(raw);
}

/** 连线占位符 / 背景短语 / 字段示例。 */
export function zhWire(s) {
  const raw = String(s ?? "");
  return Object.prototype.hasOwnProperty.call(WIRE_ZH, raw) ? WIRE_ZH[raw] : zhTokens(raw);
}
export const zhGround = zhStyle;
export const zhFieldDef = zhStyle;
