// 框选布局 XiaoHei - 读取「分辨率 小黑」当前输出的宽高（纯函数，不依赖 ComfyUI）。
//
// 分辨率 小黑把状态保存成 node.properties.xhResolutionHubState（JSON 字符串），
// 同时控件 resolution_hub_ui 的 value 是同一个对象。这里两种来源都读，
// 只为了在运行前把画布形状猜对（真跑时 Python 仍以实际连线上的数字为准）。

function num(v, fb) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : fb;
}

function orient(pair, orientation) {
  const a = num(pair?.[0], 0);
  const b = num(pair?.[1], 0);
  if (!a || !b) return [1024, 1024];
  const lo = Math.min(a, b), hi = Math.max(a, b);
  return orientation === "landscape" ? [hi, lo] : [lo, hi];
}

function snapDim(n, snap) {
  const step = Number(snap) || 0;
  if (!step) return n;
  return Math.round(n / step) * step;
}

function readHubState(node) {
  let raw = node?.properties?.xhResolutionHubState;
  if (typeof raw === "string" && raw) {
    try { raw = JSON.parse(raw); } catch { raw = null; }
  }
  if ((!raw || typeof raw !== "object") && node?.widgets) {
    const w = node.widgets.find((x) => x && x.name === "resolution_hub_ui");
    if (w && w.value && typeof w.value === "object") raw = w.value;
  }
  return raw && typeof raw === "object" ? raw : null;
}

/** [w, h] a Resolution Hub node outputs right now, or [1024, 1024]. */
export function sizesNodeOutputs(nodeOrState) {
  const st = (nodeOrState && typeof nodeOrState === "object" && nodeOrState.widgets && "properties" in nodeOrState)
    ? readHubState(nodeOrState)
    : (typeof nodeOrState === "string" ? (() => { try { return JSON.parse(nodeOrState); } catch { return null; } })()
      : (nodeOrState && typeof nodeOrState === "object" ? nodeOrState : null));
  if (!st) return [1024, 1024];
  const w = num(st.w, 0), h = num(st.h, 0);
  if (w && h) return [w, h];
  if (st.tab === "list" || Array.isArray(st.sizes)) {
    const sizes = Array.isArray(st.sizes) && st.sizes.length ? st.sizes : [[1024, 1024]];
    let idx = st.selected | 0;
    if (idx < 0 || idx >= sizes.length) idx = 0;
    let [pw, ph] = orient(sizes[idx], st.orientation);
    pw = snapDim(pw, st.snap); ph = snapDim(ph, st.snap);
    return [num(pw, 1024), num(ph, 1024)];
  }
  return [num(st.preset_w, 1024), num(st.preset_h, 1024)];
}
