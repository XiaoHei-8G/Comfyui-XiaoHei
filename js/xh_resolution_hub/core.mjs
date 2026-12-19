// 分辨率 小黑（XiaoHei）— 共享状态、预设表与算法（纯逻辑，不碰 DOM）。
//
// 状态存在 node.properties.xhResolutionHubState（LiteGraph 原生随工作流序列化），
// 由 index.js 的 app.graphToPrompt 钩子注入隐藏输入 XHResolutionHubState。
// 三个页签各自的子状态都放在同一个 JSON 里，writeState() 统一算出当前页签的
// 最终宽高并写回 state.w / state.h；Python 只读回并做 64~16384 兜底。

export const CLASS = "XH_ResolutionHub";
export const STATE_PROP = "xhResolutionHubState";
export const HIDDEN_INPUT = "XHResolutionHubState";

// 版面常量（与 index.js 的 CSS 保持一致）
export const NODE_W = 256;
export const PAD = 8;
export const TAB_H = 25;
export const GAP = 8;
export const BODY_H = 322;
// 2026-12-17：补上页签下方的常驻读数条（26px + 8 间距），之前漏算这 34px，节点缩到最小时底部预览卡会溢出节点
export const RESULT_H = 26;
export const WIDGET_H = PAD * 2 + TAB_H + GAP + RESULT_H + GAP + BODY_H; // 405

export const MAX_SIZES = 40;
export const TABS = ["preset", "ratio", "list"]; // 2026-12-17：拖拽页签移除，剩三页签
export const SNAP_OPTIONS = [0, 8, 16, 32, 64];
// 2026-12-19：对齐官方 ResolutionSelector（INT 8~128、step 4，共 31 档）
export const MULT_OPTIONS = [8, 12, 16, 20, 24, 28, 32, 36, 40, 44, 48, 52, 56, 60, 64, 68, 72, 76, 80, 84, 88, 92, 96, 100, 104, 108, 112, 116, 120, 124, 128];
export const COMMON_SIZES = [
  [512, 512], [768, 768], [1024, 1024],
  [1280, 1280], [1536, 1536], [2048, 2048],
];

export const CUSTOM_ASPECT = "自定义 (Custom)";

// 官方 ResolutionSelector 的存档值（与旧 resolution_select.py 逐条一致）
export const ASPECT_RATIOS = {
  "1:1 (Square)": [1, 1],
  "2:3 (Portrait Photo)": [2, 3],
  "3:2 (Photo)": [3, 2],
  "3:4 (Portrait Standard)": [3, 4],
  "4:3 (Standard)": [4, 3],
  "9:16 (Portrait Widescreen)": [9, 16],
  "16:9 (Widescreen)": [16, 9],
  "21:9 (Ultrawide)": [21, 9],
  "4:5 (Social Portrait)": [4, 5],
  "9:21 (Phone Fullscreen)": [9, 21],
  "16:10 (Laptop)": [16, 10],
  "2:1 (Panorama)": [2, 1],
  [CUSTOM_ASPECT]: [null, null],
};

export const RATIO_LABELS_ZH = {
  "1:1 (Square)": "1:1 方形",
  "2:3 (Portrait Photo)": "2:3 竖版照片",
  "3:2 (Photo)": "3:2 横版照片",
  "3:4 (Portrait Standard)": "3:4 竖版标准",
  "4:3 (Standard)": "4:3 横版标准",
  "9:16 (Portrait Widescreen)": "9:16 竖屏（短视频）",
  "16:9 (Widescreen)": "16:9 横屏",
  "21:9 (Ultrawide)": "21:9 超宽屏",
  "4:5 (Social Portrait)": "4:5 竖版社交",
  "9:21 (Phone Fullscreen)": "9:21 手机全屏竖",
  "16:10 (Laptop)": "16:10 笔记本",
  "2:1 (Panorama)": "2:1 全景",
  [CUSTOM_ASPECT]: "自定义宽高比",
};

// 常用档：9 个比例，每个比例 8 个常用精确尺寸（原一键分辨率预设表，逐条保留）
export const PRESET_ORDER = ["1:1", "16:9", "9:16", "2:1", "3:2", "2:3", "4:3", "3:4", "4:5"];

export const SIZES = {
  "1:1":  [[512, 512], [768, 768], [1024, 1024], [1280, 1280], [1328, 1328], [1408, 1408], [1536, 1536], [2048, 2048]],
  "16:9": [[832, 480], [1280, 720], [1344, 768], [1536, 864], [1600, 896], [1664, 928], [1792, 1008], [1920, 1088]],
  "9:16": [[480, 832], [720, 1280], [768, 1344], [864, 1536], [896, 1600], [928, 1664], [1008, 1792], [1088, 1920]],
  "2:1":  [[512, 256], [1024, 512], [1280, 640], [1536, 768], [1600, 800], [1792, 896], [1920, 960], [2048, 1024]],
  "3:2":  [[768, 512], [1024, 680], [1152, 768], [1344, 896], [1536, 1024], [1632, 1088], [1728, 1152], [1920, 1280]],
  "2:3":  [[512, 768], [680, 1024], [768, 1152], [896, 1344], [1024, 1536], [1088, 1632], [1152, 1728], [1280, 1920]],
  "4:3":  [[512, 384], [640, 480], [768, 576], [1024, 768], [1280, 960], [1408, 1056], [1600, 1200], [1920, 1440]],
  "3:4":  [[384, 512], [480, 640], [576, 768], [768, 1024], [960, 1280], [1056, 1408], [1200, 1600], [1440, 1920]],
  "4:5":  [[512, 640], [640, 800], [768, 960], [832, 1040], [1024, 1280], [1152, 1440], [1280, 1600], [1536, 1920]],
};

// 点比例时默认选中的那一档（原一键分辨率行为）
export const DEFAULT_PER_RATIO = {
  "1:1":  [1024, 1024],
  "16:9": [1280, 720],
  "9:16": [720, 1280],
  "2:1":  [1280, 640],
  "3:2":  [1152, 768],
  "4:3":  [1024, 768],
  "3:4":  [768, 1024],
  "4:5":  [1024, 1280],
};

export const DRAG_MIN = 64;
export const DRAG_MAX = 8192;
export const DRAG_RATIOS = ["Free", "1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3", "21:9", "9:21", "5:4", "4:5"];
export const DRAG_DIVISORS = [8, 16, 32, 64];

export const DEFAULT_STATE = {
  tab: "ratio",
  // 常用档
  preset_ratio: "1:1",
  preset_w: 1024,
  preset_h: 1024,
  // 比例×像素
  ratio_aspect: "1:1 (Square)",
  megapixels: 1.0,
  multiple: 8,
  custom_w: 16,
  custom_h: 9,
  ratio_mode: "formula", // "formula" | "manual"
  manual_w: 1024,
  manual_h: 1024,
  // 我的收藏（沿用原尺寸清单的状态结构）
  sizes: [[1024, 1024]],
  selected: 0,
  orientation: "portrait", // "portrait" | "landscape"
  snap: 0,                 // 0 = 关；否则 8 / 16 / 32 / 64
  starred: [],             // pairKey 字符串列表（推荐尺寸）
  // 拖拽
  drag_w: 1024,
  drag_h: 1024,
  drag_aspect: "Free",
  drag_divisor: 32,
  drag_touched: false,     // 没动过拖拽页签时，进入时自动取当前输出当起点
  // 最终输出（writeState 统一写入）
  w: 1024,
  h: 1024,
};

// ── 数值小工具 ───────────────────────────────────────────────────────────────

function num(v, lo, hi, fb) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : fb;
}

export function clampDim(n, fb = 1024) {
  const x = Math.round(Number(n));
  return Number.isFinite(x) ? Math.max(64, Math.min(16384, x)) : fb;
}

export function clampDrag(n, fb = 1024) {
  const x = Math.round(Number(n));
  return Number.isFinite(x) ? Math.max(DRAG_MIN, Math.min(DRAG_MAX, x)) : fb;
}

export function snapDim(n, step) {
  if (!step) return Math.round(Number(n) || 0);
  return Math.round(Number(n) / step) * step;
}

export function orient(pair, orientation) {
  const a = Number(pair?.[0]) || 0;
  const b = Number(pair?.[1]) || 0;
  const lo = Math.min(a, b), hi = Math.max(a, b);
  return orientation === "landscape" ? [hi, lo] : [lo, hi];
}

export function sanitizePair(w, h) {
  return [clampDim(w > 0 ? w : 1024), clampDim(h > 0 ? h : 1024)];
}

export function pairKey(w, h) {
  const a = Math.round(Number(w) || 0), b = Math.round(Number(h) || 0);
  return `${Math.min(a, b)}x${Math.max(a, b)}`;
}

export function starredKeys(state) {
  const raw = Array.isArray(state?.starred) ? state.starred : [];
  return raw.filter((k) => typeof k === "string").slice(0, MAX_SIZES);
}

export function isStarredPair(state, pair) {
  if (!pair) return false;
  return starredKeys(state).includes(pairKey(pair[0], pair[1]));
}

export function fmtRatioNum(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return "0";
  return Math.abs(v - Math.round(v)) < 1e-9 ? String(Math.round(v)) : String(Math.round(v * 1000) / 1000);
}

// 这一档宽高「共同满足的最大 2 的幂倍数」：2^k 都能整除宽和高。
// 例如 1280×720 → k=4 → 16；1024×680 → k=3 → 8；1024×1024 → k=10 → 1024。
export function commonPow2(w, h) {
  const twos = (n) => {
    n = Math.abs(Math.round(Number(n) || 0));
    if (!n) return 0;
    let c = 0;
    while (n % 2 === 0) { n /= 2; c++; }
    return c;
  };
  return Math.min(twos(w), twos(h));
}

// 2026-12-17：对外展示的「对齐档」不再报 512 / 2048 这种吓人的大数，封顶到 64（与 8/16/32/64 四档设置一致）：
// 2048×2048 → 64、1024×1536 → 64、1280×720 → 16；不足 8 的原样返回 1/2/4。
export const ALIGN_CAP = 64;
export function alignTier(w, h) {
  const k = commonPow2(w, h);
  if (k < 0) return 0;
  return 1 << Math.min(k, 6);
}

// Python 的 round() 是「四舍六入五成双」，JS Math.round 是逢五进一；
// 比例×像素 预览必须跟后端同一套取整（与旧 xh_resolution.js 一致）。
export function pyRound(x) {
  const f = Math.floor(x);
  const d = x - f;
  if (Math.abs(d - 0.5) < 1e-9) return (f % 2 === 0) ? f : f + 1;
  return Math.round(x);
}

// ── 比例×像素 公式（照抄官方 ResolutionSelector / 旧 resolution_select.py）──

export function computeFormula(st) {
  const pair = ASPECT_RATIOS[st.ratio_aspect] || ASPECT_RATIOS["1:1 (Square)"];
  let wr, hr;
  if (pair[0] == null || pair[1] == null) {
    wr = Number(st.custom_w); hr = Number(st.custom_h);
    if (!(wr > 0) || !(hr > 0)) { wr = 16; hr = 9; }
  } else {
    wr = pair[0]; hr = pair[1];
  }
  let mp = Number(st.megapixels);
  if (!Number.isFinite(mp) || mp <= 0) mp = 1;
  mp = Math.max(0.1, Math.min(100, mp));
  let mult = Math.round(Number(st.multiple));
  if (!Number.isFinite(mult) || mult < 1) mult = 8;
  mult = Math.max(1, Math.min(256, mult));

  const total = mp * 1024 * 1024;
  const scale = Math.sqrt(total / (wr * hr));
  let w = pyRound((wr * scale) / mult) * mult;
  let h = pyRound((hr * scale) / mult) * mult;
  w = clampDim(Math.max(mult, w));
  h = clampDim(Math.max(mult, h));
  return { w, h, mult, mp, wr, hr };
}

export function currentResult(st) {
  // 当前激活页签的最终结果（不写回状态）
  if (st.tab === "ratio") {
    if (st.ratio_mode === "manual") {
      const mult = Math.max(1, Math.round(Number(st.multiple) || 8));
      const w = clampDim(snapDim(st.manual_w, mult));
      const h = clampDim(snapDim(st.manual_h, mult));
      const ratioText = st.ratio_aspect === CUSTOM_ASPECT
        ? `${fmtRatioNum(st.custom_w)}:${fmtRatioNum(st.custom_h)}`
        : String(st.ratio_aspect).split(" ")[0];
      return { w, h, mult, mp: mpOf(w, h), ratioText, mode: "manual" };
    }
    const r = computeFormula(st);
    const ratioText = st.ratio_aspect === CUSTOM_ASPECT
      ? `${fmtRatioNum(st.custom_w)}:${fmtRatioNum(st.custom_h)}`
      : String(st.ratio_aspect).split(" ")[0];
    return { ...r, mp: mpOf(r.w, r.h), ratioText, mode: "formula" };
  }
  if (st.tab === "list") {
    const sizes = Array.isArray(st.sizes) && st.sizes.length ? st.sizes : [[1024, 1024]];
    let idx = st.selected | 0;
    if (idx < 0 || idx >= sizes.length) idx = 0;
    let [w, h] = orient(sizes[idx], st.orientation);
    w = clampDim(snapDim(w, st.snap));
    h = clampDim(snapDim(h, st.snap));
    return { w, h, mult: st.snap || 0, mp: mpOf(w, h) };
  }
  const w = clampDim(st.preset_w), h = clampDim(st.preset_h);
  return { w, h, mp: mpOf(w, h) };
}

function mpOf(w, h) { return (w * h) / 1_000_000; }

export function finalWH(st) {
  const r = currentResult(st);
  return { w: r.w, h: r.h };
}

// ── 状态读写 ───────────────────────────────────────────────────────────────

export function normalizeState(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const st = { ...DEFAULT_STATE, ...src };

  // 2026-12-17：拖拽页签已移除。旧存档停在 tab="drag" 时退到「比例×像素 · 手填宽高」，沿用原宽高与对齐倍数。
  const legacyDrag = st.tab === "drag";

  st.preset_ratio = SIZES[st.preset_ratio] ? st.preset_ratio : "1:1";
  {
    const list = SIZES[st.preset_ratio];
    const w = Math.round(Number(st.preset_w));
    const h = Math.round(Number(st.preset_h));
    if (!Number.isFinite(w) || !Number.isFinite(h) || !list.some(([a, b]) => a === w && b === h)) {
      const d = DEFAULT_PER_RATIO[st.preset_ratio] || list[0];
      st.preset_w = d[0]; st.preset_h = d[1];
    } else {
      st.preset_w = w; st.preset_h = h;
    }
  }

  st.ratio_aspect = ASPECT_RATIOS[st.ratio_aspect] ? st.ratio_aspect : "1:1 (Square)";
  st.megapixels = num(st.megapixels, 0.1, 100, 1);
  st.multiple = MULT_OPTIONS.includes(Number(st.multiple)) ? Number(st.multiple) : 8;
  st.custom_w = num(st.custom_w, 0.1, 100, 16);
  st.custom_h = num(st.custom_h, 0.1, 100, 9);
  st.ratio_mode = st.ratio_mode === "manual" ? "manual" : "formula";
  st.manual_w = clampDim(st.manual_w);
  st.manual_h = clampDim(st.manual_h);

  let sizes = Array.isArray(st.sizes)
    ? st.sizes.map((p) => sanitizePair(p?.[0], p?.[1])).slice(0, MAX_SIZES)
    : [];
  if (!sizes.length) sizes = [[1024, 1024]];
  st.sizes = sizes;
  {
    let sel = Math.round(Number(st.selected));
    if (!Number.isFinite(sel) || sel < 0 || sel >= sizes.length) sel = 0;
    st.selected = sel;
  }
  st.orientation = st.orientation === "landscape" ? "landscape" : "portrait";
  st.snap = SNAP_OPTIONS.includes(Number(st.snap)) ? Number(st.snap) : 0;
  st.starred = starredKeys(st);

  st.drag_w = clampDrag(st.drag_w);
  st.drag_h = clampDrag(st.drag_h);
  st.drag_aspect = DRAG_RATIOS.includes(st.drag_aspect) ? st.drag_aspect : "Free";
  st.drag_divisor = DRAG_DIVISORS.includes(Number(st.drag_divisor)) ? Number(st.drag_divisor) : 32;
  st.drag_touched = !!st.drag_touched;

  if (legacyDrag) {
    st.tab = "ratio";
    st.ratio_mode = "manual";
    st.manual_w = clampDim(st.drag_w);
    st.manual_h = clampDim(st.drag_h);
    if (MULT_OPTIONS.includes(Number(st.drag_divisor))) st.multiple = Number(st.drag_divisor);
  }
  st.tab = TABS.includes(st.tab) ? st.tab : "ratio";

  const { w, h } = finalWH(st);
  st.w = w; st.h = h;
  return st;
}

export function readState(node) {
  const raw = node?.properties?.[STATE_PROP];
  if (typeof raw === "string" && raw) {
    try { return normalizeState(JSON.parse(raw)); } catch { /* fall through */ }
  }
  return normalizeState({});
}

export function writeState(node, state) {
  if (!node.properties) node.properties = {};
  const st = normalizeState(state);
  const { w, h } = finalWH(st);
  st.w = w; st.h = h;
  node.properties[STATE_PROP] = JSON.stringify(st);
  return st;
}

// ── 我的收藏 操作（沿用原尺寸清单的语义）──────────────────────────────────

export function fmtRow(pair, state) {
  let [w, h] = orient(pair, state.orientation);
  w = clampDim(snapDim(w, state.snap));
  h = clampDim(snapDim(h, state.snap));
  return `${w} × ${h}`;
}

export function findSizeIndex(state, w, h) {
  const [pw, ph] = sanitizePair(w, h);
  const key = pairKey(pw, ph);
  const sizes = Array.isArray(state?.sizes) ? state.sizes : [];
  for (let i = 0; i < sizes.length; i++) {
    if (pairKey(sizes[i]?.[0], sizes[i]?.[1]) === key) return i;
  }
  return -1;
}

export function toggleStarAt(node, index) {
  const st = readState(node);
  const pair = st.sizes?.[index];
  if (!pair) return false;
  const key = pairKey(pair[0], pair[1]);
  const list = starredKeys(st);
  const at = list.indexOf(key);
  if (at >= 0) list.splice(at, 1); else list.push(key);
  st.starred = list;
  writeState(node, st);
  return true;
}

export function addSize(node, w, h) {
  const st = readState(node);
  const [pw, ph] = sanitizePair(w, h);
  const dup = findSizeIndex(st, pw, ph);
  if (dup >= 0) {
    if (st.selected !== dup) writeState(node, { ...st, selected: dup });
    return { ok: false, reason: "duplicate", index: dup };
  }
  if (st.sizes.length >= MAX_SIZES) return { ok: false, reason: "max" };
  st.sizes.push([pw, ph]);
  st.selected = st.sizes.length - 1;
  return { ok: true, state: writeState(node, st), index: st.selected };
}

export function removeSize(node, idx) {
  const st = readState(node);
  if (st.sizes.length <= 1) return null;
  if (idx < 0 || idx >= st.sizes.length) return null;
  st.sizes.splice(idx, 1);
  if (st.selected >= st.sizes.length) st.selected = st.sizes.length - 1;
  else if (st.selected > idx) st.selected -= 1;
  return writeState(node, st);
}

export function reorderSize(node, from, to) {
  const st = readState(node);
  const n = st.sizes.length;
  if (from < 0 || from >= n || to < 0 || to >= n || from === to) return null;
  const sel = st.selected;
  const [moved] = st.sizes.splice(from, 1);
  st.sizes.splice(to, 0, moved);
  if (sel === from) st.selected = to;
  else if (from < sel && to >= sel) st.selected = sel - 1;
  else if (from > sel && to <= sel) st.selected = sel + 1;
  return writeState(node, st);
}

export function addCommonSizes(node) {
  const st = readState(node);
  const seen = new Set(st.sizes.map((p) => pairKey(p[0], p[1])));
  for (const [w, h] of COMMON_SIZES) {
    const key = pairKey(w, h);
    if (seen.has(key)) continue;
    if (st.sizes.length >= MAX_SIZES) break;
    st.sizes.push([w, h]);
    seen.add(key);
  }
  return writeState(node, st);
}

// ── 拖拽页签：宽高比字符串与「按 MP + 比例找最佳倍数尺寸」─────────────────

export function gcd(a, b) {
  a = Math.abs(Math.round(a)); b = Math.abs(Math.round(b));
  while (b) { const t = b; b = a % b; a = t; }
  return a || 1;
}

export function ratioStr(w, h) {
  const g = gcd(w, h);
  return `${Math.round(w) / g}:${Math.round(h) / g}`;
}

export function parseRatio(str) {
  if (!str || str === "Free") return null;
  const parts = String(str).split(":");
  if (parts.length !== 2) return null;
  const a = parseFloat(parts[0]);
  const b = parseFloat(parts[1]);
  return Number.isNaN(a) || Number.isNaN(b) || b === 0 ? null : a / b;
}

export function resolutionMP(w, h) {
  return (w * h) / 1_000_000;
}

function dragBounds(div) {
  const min = Math.max(div, Math.ceil(DRAG_MIN / div) * div);
  const max = Math.max(min, Math.floor(DRAG_MAX / div) * div);
  return [min, max];
}

export function snapVal(v, divisor) {
  const div = Math.max(1, Math.round(Number(divisor) || 32));
  const [min, max] = dragBounds(div);
  const snapped = clampVal(Math.round(Number(v) / div) * div, min, max);
  return Number.isFinite(snapped) ? snapped : min;
}

function clampVal(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

// 与旧 wn_drag_resolution.js / Python find_best_resolution 同一套评分搜索。
export function findBestResolution(targetMP, targetRatio, divisor) {
  const div = clampVal(Math.round(Number(divisor) || 32), 1, DRAG_MAX);
  const [min, max] = dragBounds(div);
  const maxMP = resolutionMP(max, max);
  const mpValue = Number(targetMP);
  const ratioValue = Number(targetRatio);
  const mp = clampVal(
    Number.isFinite(mpValue) && mpValue > 0 ? mpValue : resolutionMP(min, min),
    Number.EPSILON,
    maxMP
  );
  const ratio = Number.isFinite(ratioValue) && ratioValue > 0 ? ratioValue : 1;
  const targetPixels = mp * 1_000_000;
  const idealW = Math.sqrt(targetPixels * ratio);
  const idealH = Math.sqrt(targetPixels / ratio);

  const candidateAxis = (ideal) => {
    const center = clampVal(Math.round(ideal / div) * div, min, max);
    const values = new Set([min, max]);
    for (let offset = -8; offset <= 8; offset++) {
      values.add(clampVal(center + offset * div, min, max));
    }
    return [...values].sort((a, b) => a - b);
  };

  let best = null;
  let bestKey = null;
  for (const width of candidateAxis(idealW)) {
    for (const height of candidateAxis(idealH)) {
      const areaError = Math.abs(width * height - targetPixels) / targetPixels;
      const ratioError = Math.abs(Math.log((width / height) / ratio));
      const sizeError = Math.pow((width - idealW) / idealW, 2)
        + Math.pow((height - idealH) / idealH, 2);
      const key = [
        areaError + ratioError * 2 + sizeError * 0.1,
        areaError,
        ratioError,
        sizeError,
        width * height,
        width,
        height,
      ];
      if (!bestKey || key.some((value, i) =>
        value < bestKey[i] && key.slice(0, i).every((v, j) => v === bestKey[j])
      )) {
        bestKey = key;
        best = { width, height };
      }
    }
  }
  return best;
}

// ── 手填宽高 / MP 的算式求值（照抄旧一键分辨率的 safeMathEval）──────────────
// 只接受数字、+ - * / ( ) 与小数点；手写递归下降，绝不用 eval / Function。
// 非法输入（空、字母、1.2.3、括号不配对、除零、过长、过深嵌套）一律返回 NaN。
// 例："1024"、"1024+128"、"512*2"、"(1024+128)/2"、"1024 + 128"。
export function safeMathEval(str) {
  if (typeof str !== "string") return NaN;
  const s = str.trim();
  if (!s) return NaN;
  if (!/^[0-9+\-*/().\s]+$/.test(s)) return NaN;
  if (s.length > 256) return NaN;

  let pos = 0;
  const MAX_DEPTH = 64;
  let depth = 0;
  const skipWs = () => { while (pos < s.length && /\s/.test(s[pos])) pos++; };
  const eat = (ch) => { skipWs(); if (s[pos] === ch) { pos++; return true; } return false; };

  function parseExpr() {
    let v = parseTerm();
    for (;;) {
      skipWs();
      if (eat("+")) v += parseTerm();
      else if (eat("-")) v -= parseTerm();
      else break;
    }
    return v;
  }
  function parseTerm() {
    let v = parseFactor();
    for (;;) {
      skipWs();
      if (eat("*")) v *= parseFactor();
      else if (eat("/")) {
        const d = parseFactor();
        if (d === 0) return NaN;
        v /= d;
      } else break;
    }
    return v;
  }
  function parseFactor() {
    if (++depth > MAX_DEPTH) { depth--; return NaN; }
    skipWs();
    if (eat("+")) { const r = parseFactor(); depth--; return r; }
    if (eat("-")) { const r = -parseFactor(); depth--; return r; }
    if (eat("(")) {
      const v = parseExpr();
      if (!eat(")")) { depth--; return NaN; }
      depth--;
      return v;
    }
    let num = "";
    while (pos < s.length && /[0-9.]/.test(s[pos])) num += s[pos++];
    depth--;
    if (!num) return NaN;
    if ((num.match(/\./g) || []).length > 1) return NaN;
    return parseFloat(num);
  }

  const v = parseExpr();
  skipWs();
  if (pos !== s.length) return NaN;
  return Number.isFinite(v) ? v : NaN;
}

// 横竖都看长边，给个「≈几K」档位（与旧分辨率选择器预览条一致）
export function kLabelOf(w, h) {
  const long = Math.max(Number(w) || 0, Number(h) || 0);
  const k = Math.max(1, Math.round(long / 1024));
  return `${k}K`;
}
