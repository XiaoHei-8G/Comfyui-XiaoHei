// XiaoHei-双图滑块对比 · 节点专属 DOM 控件（2026-11-09）
// 1:1 port from ComfyUI-BlueBox web/comparison.js（MIT, Copyright (c) 2026 zhoutingxi）
//    本文件只放「节点专属控件」：中/EN 工具条、参数标签、端口名统一由
//      web/xh_image_tools_lang.js 的 XH_I18N 机制负责，这里绝不另调 makeXHToolbar。
//    addDOMWidget 是「可生长的图片预览」⇒ 按家族 §13.7 规矩**故意不锁高**，
//      它本来就该吃掉节点多余的竖向空间；工具条 / 状态条那类固定行才锁。
//    app 走 window.comfyAPI.app（家族统一口径），零 import 依赖，避免 ESM 相对路径踩坑。
const { app } = window.comfyAPI.app;

// 原版 bluebox_utils.js 的两个小工具就地内联（避免多搬一份公共文件）
function makeUUID() {
  let dt = new Date().getTime();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = ((dt + Math.random() * 16) % 16) | 0;
    dt = Math.floor(dt / 16);
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}
function chainCallback(object, property, callback) {
  if (object == undefined) { console.error("[XiaoHei-Qwen21Edit] chainCallback: 目标不存在"); return; }
  if (property in object) {
    const orig = object[property];
    object[property] = function () {
      const r = orig.apply(this, arguments);
      callback.apply(this, arguments);
      return r;
    };
  } else {
    object[property] = callback;
  }
}

app.registerExtension({
  name: "XH.Qwen21Edit.SliderCompare",

  async beforeRegisterNodeDef(nodeType, nodeData) {
    if (nodeData?.name !== "XHImageSliderCompare") return;

    chainCallback(nodeType.prototype, "onNodeCreated", function () {
      // ===== 外层容器 =====
      const element = document.createElement("div");
      element.style.cssText = `
        width: 100%; height: 100%; box-sizing: border-box;
        display: flex; flex-direction: column; overflow: hidden;
      `;

      // ===== 对比区 =====
      const stage = document.createElement("div");
      stage.style.cssText = `
        position: relative; flex: 1 1 auto; min-height: 0;
        overflow: hidden; user-select: none;
        background: #111;
      `;
      element.appendChild(stage);

      // ===== 底部尺寸文字 =====
      //  2026-12-04：字号 11→14、字重加粗；A/B 各自上色（青蓝 / 琥珀金）。
      //    ⚠ 不用红/绿：家族里红=关·排除区、绿=开·搜索区是硬语义，A/B 是「两张图的身份标签」，
      //      用红绿会被误读成开关状态；青蓝+琥珀金冷暖对比、色盲友好、不撞任何家族语义。
      const INFO_A = "#85B7EB";   // A · 青蓝
      const INFO_B = "#FAC775";   // B · 琥珀金
      const infoBar = document.createElement("div");
      infoBar.style.cssText = `
        flex: 0 0 auto; padding: 3px 6px;
        display: none; align-items: center; justify-content: center; gap: 2px;
        white-space: nowrap; overflow: hidden; user-select: none;
        background: transparent; border: none;
        font-family: inherit; font-size: 14px; font-weight: 600; line-height: 1.3;
      `;
      element.appendChild(infoBar);

      // ===== 多帧状态（2026-12-04）=====
      //  batch 里每一张都编码发来，A/B 各自可翻页；两侧帧数相同则同步翻。
      //  单帧时完全维持老界面（一个尺寸文字，无箭头）。
      let framesA = [], framesB = [], idxA = 0, idxB = 0;
      const frameSrc = (f) => f ? `data:${f.type || "image/webp"};base64,${f.base64}` : "";

      // ===== 对比模式（2026-12-18 复刻 Pixaroma 的 6 模式 + 不透明度）=====
      //  小黑原有只有「左右分割」一种；这里补齐 Pixaroma Image Compare 的全部模式，
      //  并全部中文化（用户看不懂 Show 1 / Difference 这些英文键）。
      //  默认沿用旧行为「左右」，老工作流刷新后外观不变。
      const MODES = [
        { key: "single",  zh: "单图",  en: "Show",        tipZh: "只看一张图：点它在 图A → 图B → 返回对比 之间切换", tipEn: "View one image; click cycles A / B / back" },
        { key: "lr",      zh: "左右",  en: "Left Right",  tipZh: "左右分屏，悬停/拖动分割线查看（左A 右B）", tipEn: "Side by side, drag divider (A left, B right)" },
        { key: "rl",      zh: "右左",  en: "Right Left",  tipZh: "左右分屏但左右对调（左B 右A）", tipEn: "Side by side swapped (B left, A right)" },
        { key: "ud",      zh: "上下",  en: "Up Down",     tipZh: "上下分屏，悬停/拖动分割线查看（上A 下B）", tipEn: "Top / bottom, drag divider (A top, B bottom)" },
        { key: "overlay", zh: "叠加",  en: "Overlay",     tipZh: "两张图重叠，拖「不透明度」滑块淡入淡出图B", tipEn: "Overlay both; opacity slider fades image B" },
        { key: "diff",    zh: "差异",  en: "Difference",  tipZh: "差异模式：只高亮两张图不同的像素", tipEn: "Highlight only pixels that differ" },
      ];
      let cmpMode = "lr";       // 当前模式；默认沿用旧的左右分割
      let singleWhich = 1;      // 单图模式显示哪张：1=A, 2=B
      let opacity = 0.6;        // 叠加模式不透明度（对齐 Pixaroma 截图 60%）
      const isSplitMode = () => cmpMode === "lr" || cmpMode === "rl" || cmpMode === "ud";
      const isVerticalSplit = () => cmpMode === "lr" || cmpMode === "rl";

      // 家族真矢量 chevron-left / chevron-right（家族图标库同款 lucide path）
      const CHEV_L = '<path d="m15 18-6-6 6-6" />';
      const CHEV_R = '<path d="m9 18 6-6-6-6" />';
      const mkArrow = (dir, tint, onClick) => {
        const b = document.createElement("button");
        b.type = "button";
        b.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${dir === "left" ? CHEV_L : CHEV_R}</svg>`;
        b.title = dir === "left" ? "上一帧" : "下一帧";
        b.setAttribute("aria-label", b.title);
        b.style.cssText = `
          display: inline-flex; align-items: center; justify-content: center;
          width: 16px; height: 16px; padding: 0; margin: 0 1px; box-sizing: border-box;
          border: 1px solid ${tint}; border-radius: 3px; background: rgba(0,0,0,.35);
          color: ${tint}; cursor: pointer; vertical-align: middle;
        `;
        b.addEventListener("pointerdown", (e) => e.stopPropagation());
        b.addEventListener("click", (e) => { e.stopPropagation(); onClick(); });
        return b;
      };

      const renderInfo = () => {
        infoBar.replaceChildren();
        const fmt = (v) => (Array.isArray(v) && v.length === 2) ? `${v[0]}×${v[1]}` : "?";
        const multi = framesA.length > 1 || framesB.length > 1;

        if (!multi) {
          const sizeA = framesA[0]?.size, sizeB = framesB[0]?.size;
          const same = sizeA && sizeB && sizeA[0] === sizeB[0] && sizeA[1] === sizeB[1];
          if (same) {
            const s = document.createElement("span");
            s.style.color = "#d7d9e0";
            s.textContent = fmt(sizeA);
            infoBar.appendChild(s);
            return;
          }
        }

        const mkSeg = (frames, idx, tint, tag) => {
          const seg = document.createElement("span");
          seg.style.cssText = `display: inline-flex; align-items: center; color: ${tint};`;
          const txt = document.createElement("span");
          txt.textContent = `${tag}: ${fmt(frames[idx]?.size)}${frames.length > 1 ? `  ${idx + 1}/${frames.length}` : ""}`;
          seg.appendChild(txt);
          if (frames.length > 1) {
            seg.append(
              mkArrow("left", tint, () => setFrame(tag, -1)),
              mkArrow("right", tint, () => setFrame(tag, 1)),
            );
          }
          return seg;
        };
        const sep = document.createElement("span");
        sep.style.color = "#7a7a7a";
        sep.textContent = "  |  ";
        infoBar.append(mkSeg(framesA, idxA, INFO_A, "A"), sep, mkSeg(framesB, idxB, INFO_B, "B"));
      };

      // 换帧：两侧帧数相同就同步翻（同批生成的前后对比最常见），否则各翻各的
      const setFrame = (tag, delta) => {
        const sync = framesA.length === framesB.length && framesA.length > 1;
        const cur = tag === "A" ? framesA : framesB;
        if (cur.length < 2) return;
        if (tag === "A") {
          idxA = (idxA + delta + framesA.length) % framesA.length;
          if (sync) idxB = idxA;
        } else {
          idxB = (idxB + delta + framesB.length) % framesB.length;
          if (sync) idxA = idxB;
        }
        // 记住翻到哪一帧，刷新工作流后还在同一帧
        if (this.properties) {
          if (this.properties.cmpA) this.properties.cmpA.idx = idxA;
          if (this.properties.cmpB) this.properties.cmpB.idx = idxB;
        }
        paintFrames();
      };

      // ===== 两个图层容器 + 两张图 =====
      // 两个 layer 都是 stage 全尺寸、同中心，图片各自 contain 居中。
      // 上层 layerB 用相对自身（= stage）的 clip-path 百分比裁剪，
      // 因此 clip 边界、divider.left、鼠标坐标天然在同一 stage 布局坐标系。
      const layerA = document.createElement("div");
      layerA.style.cssText = `position: absolute; inset: 0; overflow: hidden;`;

      const layerB = document.createElement("div");
      layerB.style.cssText = `position: absolute; inset: 0; overflow: hidden;`;

      const imgStyle = `
        position: absolute; inset: 0; width: 100%; height: 100%;
        pointer-events: none; display: block;
        object-fit: contain; object-position: center;
        transform-origin: center center; will-change: transform;
      `;

      const imgA = document.createElement("img");
      imgA.style.cssText = imgStyle;

      const imgB = document.createElement("img");
      imgB.style.cssText = imgStyle;

      layerA.appendChild(imgA);
      layerB.appendChild(imgB);

      // ===== 分割线 =====
      // width:0 + box-shadow 画线：不占布局、无半像素平移问题。
      // 具体粗细在 applyRatio 里按画布 zoom 反向补偿。
      const divider = document.createElement("div");
      divider.style.cssText = `
        position: absolute; top: 0; bottom: 0; left: 50%;
        width: 0;
        background: transparent;
        box-shadow: 0 0 0 0.5px rgba(255,255,255,.85);
        cursor: ew-resize;
        z-index: 3; touch-action: none;
        will-change: left, box-shadow;
        pointer-events: none;
      `;

      // 2026-12-18：分割线中点圆形拖柄（取经 KJNodes ImageCompare 的 24px 圆环 + 暗圈描边）。
      //   固定屏幕尺寸：节点内按画布 zoom 反向补偿（与线宽同一套算法），全屏 1:1；
      //   悬停 / 拖动时提亮，告诉用户「这条线能抓」，顺手把可抓范围扩到圆柄半径。
      const KNOB_PX = 24;
      const KNOB_BG = "rgba(255,255,255,.18)";
      const KNOB_BG_HOT = "rgba(255,255,255,.34)";
      const KNOB_BD = "rgba(255,255,255,.95)";
      const handle = document.createElement("div");
      handle.className = "xh-cmp-knob";
      handle.setAttribute("aria-hidden", "true");
      handle.style.cssText = `
        position: absolute; left: 0; top: 50%;
        width: ${KNOB_PX}px; height: ${KNOB_PX}px;
        box-sizing: border-box; border-radius: 50%;
        transform: translate(-50%, -50%);
        background: ${KNOB_BG};
        border: 1.5px solid ${KNOB_BD};
        box-shadow: 0 0 0 1.5px rgba(0,0,0,.45), 0 2px 8px rgba(0,0,0,.35);
        pointer-events: none;
        transition: background .14s ease, border-color .14s ease;
        will-change: transform;
      `;
      divider.appendChild(handle);
      let knobScale = 1;
      let knobHot = false;
      const setKnobHot = (on) => {
        on = !!on;
        if (knobHot === on) return;
        knobHot = on;
        handle.style.background = on ? KNOB_BG_HOT : KNOB_BG;
        handle.style.borderColor = on ? "#ffffff" : KNOB_BD;
      };

      // ===== 角标 =====
      //  2026-12-04：角标底色/字色跟底部尺寸行同步（A 青蓝 / B 琥珀金），
      //    实心底 + 深字，压在白图或深图上都能看清；原来灰底白字跟底部文字对不上。
      const mkLabel = (text, side, tint) => {
        const el = document.createElement("div");
        el.textContent = text;
        el.style.cssText = `
          position: absolute; top: 6px; ${side}: 8px; z-index: 4;
          padding: 1px 6px; border-radius: 3px;
          font: 600 11px/1.4 sans-serif; color: #1f1f1f;
          background: ${tint}; pointer-events: none;
          max-width: 45%; overflow: hidden; text-overflow: ellipsis;
          white-space: nowrap;
        `;
        return el;
      };
      const labelAEl = mkLabel("A", "left", INFO_A);
      const labelBEl = mkLabel("B", "right", INFO_B);

      stage.append(layerA, layerB, divider, labelAEl, labelBEl);

      // ===== 全屏缩放状态（2026-12-04）=====
      //  A/B 两图共用同一个 transform ⇒ 缩放/平移后，分界线两侧依然是同一局部坐标，对比不错位。
      //  分割线、A/B 角标、底部尺寸行都留在 stage 的屏幕坐标里，不跟着图片放大。
      let zoom = 1, panX = 0, panY = 0;

      //  可见缩放比例角标（全屏时显示）：滚一下立刻能看到数值变化，
      //    不用猜「到底生效没有」；也方便对比时精确停在某个倍率。
      const zoomBadge = document.createElement("div");
      zoomBadge.style.cssText = `
        position: absolute; top: 6px; left: 50%; transform: translateX(-50%);
        z-index: 6; padding: 1px 6px; border-radius: 3px;
        font: 600 11px/1.4 sans-serif; color: #fff;
        background: rgba(0,0,0,.62); pointer-events: none; display: none;
      `;
      zoomBadge.textContent = "100%";
      stage.appendChild(zoomBadge);

      const applyZoom = () => {
        const t = `translate(${panX}px, ${panY}px) scale(${zoom})`;
        // important：压住任何家族/框架对 img 的 transform 覆盖
        imgA.style.setProperty("transform", t, "important");
        imgB.style.setProperty("transform", t, "important");
        zoomBadge.textContent = `${Math.round(zoom * 100)}%`;
      };
      const resetZoom = () => {
        zoom = 1; panX = 0; panY = 0;
        stage.style.cursor = "";
        applyZoom();
      };

      // 把当前帧画到 img 上；换帧顺手复位缩放（免得停在上一次的 3 倍）
      const paintFrames = () => {
        imgA.src = frameSrc(framesA[idxA]);
        imgB.src = frameSrc(framesB[idxB]);
        imgA.onload = () => resync();
        imgB.onload = () => resync();
        renderInfo();
        infoBar.style.display = "flex";
        resetZoom();
        applyRatio();
      };

      // ===== 全屏按钮（2026-12-04）=====
      //  家族真矢量 maximize / minimize（lucide，库里语义表映射「全屏/退出全屏」）。
      //    点击让「整块对比区（含底部尺寸行）」走浏览器原生 Fullscreen API 铺满屏幕；
      //    拖动逻辑按 stage 实际布局像素算，全屏后无画布 transform ⇒ 天然对齐，无需改写。
      const FS_PATHS = {
        maximize: '<path d="M8 3H5a2 2 0 0 0-2 2v3" /><path d="M21 8V5a2 2 0 0 0-2-2h-3" /><path d="M3 16v3a2 2 0 0 0 2 2h3" /><path d="M16 21h3a2 2 0 0 0 2-2v-3" />',
        minimize: '<path d="M8 3v3a2 2 0 0 1-2 2H3" /><path d="M21 8h-3a2 2 0 0 1-2-2V3" /><path d="M3 16h3a2 2 0 0 1 2 2v3" /><path d="M16 21v-3a2 2 0 0 1 2-2h3" />',
      };
      const fsBtn = document.createElement("button");
      fsBtn.type = "button";
      fsBtn.style.cssText = `
        position: absolute; top: 6px; right: 44px; z-index: 5;
        width: 22px; height: 22px; padding: 0; box-sizing: border-box;
        border: 1px solid rgba(255,255,255,.45); border-radius: 4px;
        background: rgba(0,0,0,.5); color: #fff;
        display: flex; align-items: center; justify-content: center; cursor: pointer;
      `;
      const paintFsBtn = (inFull) => {
        fsBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inFull ? FS_PATHS.minimize : FS_PATHS.maximize}</svg>`;
        const en = (window.XH_LANG || "zh") === "en";
        fsBtn.title = inFull ? (en ? "Exit fullscreen" : "退出全屏") : (en ? "Fullscreen compare" : "全屏对比");
        fsBtn.setAttribute("aria-label", fsBtn.title);
      };
      paintFsBtn(false);
      fsBtn.addEventListener("pointerdown", (e) => e.stopPropagation());  // 别让 stage 把它当拖分割线
      fsBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (document.fullscreenElement === element) {
          document.exitFullscreen?.();
        } else {
          element.requestFullscreen?.().catch((err) => console.warn("[XiaoHei] 全屏失败:", err));
        }
      });
      stage.appendChild(fsBtn);

      //  复位缩放按钮：家族 rotate-ccw 真矢量，跟全屏按钮同一套描边风格；仅全屏时出现。
      const ZOOM_RESET_PATH = '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" /><path d="M3 3v5h5" />';
      const zoomResetBtn = document.createElement("button");
      zoomResetBtn.type = "button";
      zoomResetBtn.style.cssText = `
        position: absolute; top: 6px; right: 72px; z-index: 5;
        width: 22px; height: 22px; padding: 0; box-sizing: border-box;
        border: 1px solid rgba(255,255,255,.45); border-radius: 4px;
        background: rgba(0,0,0,.5); color: #fff;
        display: none; align-items: center; justify-content: center; cursor: pointer;
      `;
      zoomResetBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ZOOM_RESET_PATH}</svg>`;
      {
        const en = (window.XH_LANG || "zh") === "en";
        const t = en ? "Reset zoom" : "复位缩放";
        zoomResetBtn.title = t;
        zoomResetBtn.setAttribute("aria-label", t);
      }
      zoomResetBtn.addEventListener("pointerdown", (e) => e.stopPropagation());
      zoomResetBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        resetZoom();
      });
      stage.appendChild(zoomResetBtn);

      //  全屏进出：同步按钮图标、把容器撑满视口（:fullscreen 自带尺寸，这里显式给 flex 用），
      //    并重算分割线（全屏下线宽改固定值，见 applyRatio）；退出全屏顺手复位缩放。
      const onFsChange = () => {
        const inFull = document.fullscreenElement === element;
        paintFsBtn(inFull);
        element.style.width = inFull ? "100vw" : "100%";
        element.style.height = inFull ? "100vh" : "100%";
        zoomResetBtn.style.display = inFull ? "flex" : "none";
        zoomBadge.style.display = inFull ? "block" : "none";
        stage.style.cursor = "";   // 退出全屏/重进时清掉抓手光标
        if (!inFull) resetZoom();
        resync();
      };
      document.addEventListener("fullscreenchange", onFsChange);

      // ===== 拖动逻辑（统一 stage 布局坐标，抗画布 zoom） =====
      let dragging = false;
      let ratio = 0.5;

      // 将 client 坐标换算成 stage 的本地布局像素
      // （getBoundingClientRect 含画布 transform 缩放，除以 r.width/offsetWidth 还原）
      const toStageLocalX = (clientX) => {
        const r = stage.getBoundingClientRect();
        const s = r.width / (stage.offsetWidth || 1);
        return (clientX - r.left) / (s || 1);
      };

      //  client → stage 本地 Y（上下分屏用）
      const toStageLocalY = (clientY) => {
        const r = stage.getBoundingClientRect();
        const s = r.height / (stage.offsetHeight || 1);
        return (clientY - r.top) / (s || 1);
      };

      //  全屏放大后左键有两种活：线附近 = 拖分割线，其余 = 拖图片平移（A/B 同步）。
      //  100% 时不平移，左键行为保持原样（整块区域都是拖线）。
      const isFsZoomed = () => zoomBadge.style.display !== "none" && zoom > 1.0001;
      //  分割线的可抓范围：左右模式量 X、上下模式量 Y；叠加/差异/单图没有分割线
      const nearDivider = (clientX, clientY) => {
        if (!isSplitMode()) return false;
        const hit = Math.max(14, (KNOB_PX * knobScale) / 2 + 4);
        if (cmpMode === "ud") {
          const sh = stage.clientHeight;
          return sh > 0 && Math.abs(toStageLocalY(clientY) - ratio * sh) <= hit;
        }
        const sw = stage.clientWidth;
        return sw > 0 && Math.abs(toStageLocalX(clientX) - ratio * sw) <= hit;
      };

      //  统一渲染入口：按当前模式画 A/B 两层的裁剪 / 混合 / 分割线方向。
      //  先清零叠加/差异/单图留下的样式，避免来回切模式时「串味」。
      const applyRatio = () => {
        const sw = stage.clientWidth, sh = stage.clientHeight;
        if (sw <= 0 || sh <= 0) return;

        layerB.style.opacity = "";
        layerB.style.mixBlendMode = "";
        layerA.style.display = "";
        layerB.style.display = "";
        layerB.style.clipPath = "";

        //  全屏时没有画布 transform，画布 zoom 补偿不再适用 ⇒ 用固定补偿；
        //  节点内按画布 zoom 反向补偿，保证放大缩小时线宽 / 圆柄视觉一致。
        const inFull = document.fullscreenElement === element;
        const cs = Math.max(app?.canvas?.ds?.scale || 1, 0.01);
        const spread = inFull ? 0.75 : 0.5 / cs;
        knobScale = inFull ? 1 : Math.min(1.5, Math.max(0.62, 1 / cs));
        handle.style.transform = `translate(-50%, -50%) scale(${knobScale})`;
        divider.style.boxShadow = `0 0 0 ${spread}px rgba(255,255,255,.85)`;

        if (cmpMode === "overlay") {
          layerB.style.opacity = String(opacity);
          divider.style.display = "none";
          stage.style.cursor = "";
          return;
        }
        if (cmpMode === "diff") {
          layerB.style.mixBlendMode = "difference";
          divider.style.display = "none";
          stage.style.cursor = "";
          return;
        }
        if (cmpMode === "single") {
          if (singleWhich === 1) layerB.style.display = "none";
          else layerA.style.display = "none";
          divider.style.display = "none";
          stage.style.cursor = "";
          return;
        }

        // ── 分屏：左右 / 右左 = 竖直刀；上下 = 水平刀 ──
        divider.style.display = "block";
        const knobT = `translate(-50%, -50%) scale(${knobScale})`;
        if (cmpMode === "ud") {
          const y = Math.round(ratio * sh);
          layerB.style.clipPath = `inset(${y}px 0 0 0)`;           // B 露在上面
          divider.style.top = `${y}px`; divider.style.bottom = "auto";
          divider.style.left = "0"; divider.style.right = "0";
          divider.style.width = "auto"; divider.style.height = "0";
          divider.style.cursor = "ns-resize";
          handle.style.top = "0"; handle.style.left = "50%";
          handle.style.transform = knobT;
        } else {
          const x = Math.round(ratio * sw);
          // 同一整数像素：裁剪与滑块严格对齐
          layerB.style.clipPath = cmpMode === "lr"
            ? `inset(0 0 0 ${x}px)`                    // 左右：B 在右半
            : `inset(0 ${sw - x}px 0 0)`;              // 右左：B 在左半
          divider.style.left = `${x}px`; divider.style.right = "auto";
          divider.style.top = "0"; divider.style.bottom = "0";
          divider.style.width = "0"; divider.style.height = "auto";
          divider.style.cursor = "ew-resize";
          handle.style.left = "0"; handle.style.top = "50%";
          handle.style.transform = knobT;
        }
      };

      //  分割线比例随拖动写进 properties ⇒ 刷新工作流后能回到调好的位置
      const setRatioFromClient = (clientX, clientY) => {
        if (cmpMode === "ud") {
          const sh = stage.clientHeight;
          if (sh <= 0) return;
          ratio = Math.min(1, Math.max(0, toStageLocalY(clientY) / sh));
        } else {
          const sw = stage.clientWidth;
          if (sw <= 0) return;
          ratio = Math.min(1, Math.max(0, toStageLocalX(clientX) / sw));
        }
        if (this.properties) this.properties.cmpRatio = ratio;
        applyRatio();
      };

      const resync = () => applyRatio();

      // ===== 模式工具条（2026-12-18 复刻 Pixaroma）=====
      //  6 个中文模式按钮 + 叠加模式的不透明度滑块 + 单图模式的保存/复制。
      //  样式全走家族 --xh-* 变量，跟随配色方案切换；中文为主、英文跟着 XH_LANG。
      const modeBar = document.createElement("div");
      modeBar.className = "xh-cmp-modebar";
      modeBar.style.cssText = `
        flex: 0 0 auto; display: flex; flex-direction: column; gap: 3px;
        padding: 3px 4px; user-select: none;
        background: var(--xh-bar-bg, rgba(0,0,0,.25));
        border-bottom: 1px solid var(--xh-border, #333);
      `;
      const btnRow = document.createElement("div");
      btnRow.style.cssText = `display: flex; flex-wrap: wrap; gap: 3px;`;
      const modeBtns = [];
      const singleLabel = () => {
        const en = (window.XH_LANG || "zh") === "en";
        if (cmpMode === "single")
          return en ? (singleWhich === 1 ? "Show A" : "Show B")
                    : (singleWhich === 1 ? "单图 A" : "单图 B");
        return en ? "Show" : "单图";
      };
      const updateModeBtns = () => {
        for (const b of modeBtns) {
          const on = b._key === cmpMode;
          b.style.background = on ? "var(--xh-primary,#E8A33C)" : "var(--xh-card,#252525)";
          b.style.color = on ? "#fff" : "var(--xh-text,#e8e8e8)";
          b.style.borderColor = on ? "var(--xh-primary,#E8A33C)" : "var(--xh-border,#444)";
          if (b._key === "single") b.textContent = singleLabel();
        }
      };
      //  saveModeProps 在下方定义；此处只在事件回调里调用（运行时已初始化）
      const setMode = (key) => {
        if (key === "single") {
          if (cmpMode !== "single") { cmpMode = "single"; singleWhich = 1; }
          else if (singleWhich === 1) singleWhich = 2;
          else { cmpMode = "lr"; singleWhich = 1; }   // 单图 A→B→返回对比
        } else {
          cmpMode = key;
        }
        updateModeBtns();
        opacityRow.style.display = (cmpMode === "overlay") ? "flex" : "none";
        actRow.style.display = (cmpMode === "single") ? "flex" : "none";
        saveModeProps();
        applyRatio();
      };
      for (const m of MODES) {
        const b = document.createElement("button");
        b.type = "button";
        b._key = m.key;
        b.textContent = (window.XH_LANG || "zh") === "en" ? m.en : m.zh;
        b.title = (window.XH_LANG || "zh") === "en" ? m.tipEn : m.tipZh;
        b.style.cssText = `
          flex: 1 1 auto; min-width: 44px; padding: 3px 4px;
          font-family: inherit; font-size: 11px; font-weight: 500; line-height: 1.3;
          cursor: pointer; border: 1px solid var(--xh-border,#444); border-radius: 3px;
          background: var(--xh-card,#252525); color: var(--xh-text,#e8e8e8);
        `;
        b.addEventListener("pointerdown", (e) => e.stopPropagation());
        b.addEventListener("click", (e) => { e.stopPropagation(); setMode(m.key); });
        btnRow.appendChild(b);
        modeBtns.push(b);
      }
      modeBar.appendChild(btnRow);

      // 不透明度滑块（仅叠加模式显示）— 对齐 Pixaroma「不透明度 60%」
      const opacityRow = document.createElement("div");
      opacityRow.style.cssText = `
        display: none; align-items: center; gap: 6px; padding: 2px;
        font-family: inherit; font-size: 11px; color: var(--xh-sub,#8a8a8a);
      `;
      const opLabel = document.createElement("span");
      opLabel.textContent = (window.XH_LANG || "zh") === "en" ? "Opacity" : "不透明度";
      opLabel.style.cssText = `flex: 0 0 auto;`;
      const opRange = document.createElement("input");
      opRange.type = "range"; opRange.min = "0"; opRange.max = "100"; opRange.step = "1";
      opRange.value = String(Math.round(opacity * 100));
      opRange.style.cssText = `
        flex: 1 1 auto; min-width: 60px; height: 14px; cursor: pointer;
        accent-color: var(--xh-primary,#E8A33C);
      `;
      const opVal = document.createElement("span");
      opVal.textContent = Math.round(opacity * 100) + "%";
      opVal.style.cssText = `flex: 0 0 36px; text-align: right; color: var(--xh-primary,#E8A33C); font-weight: 600;`;
      opRange.addEventListener("pointerdown", (e) => e.stopPropagation());
      opRange.addEventListener("input", () => {
        opacity = Number(opRange.value) / 100;
        opVal.textContent = opRange.value + "%";
        saveModeProps();
        applyRatio();
      });
      opacityRow.append(opLabel, opRange, opVal);
      modeBar.appendChild(opacityRow);

      // 单图模式：保存 / 复制当前显示的那张（对齐 Pixaroma Save D / Copy）
      const actRow = document.createElement("div");
      actRow.style.cssText = `display: none; align-items: center; gap: 4px; padding: 2px;`;
      const currentFrame = () => {
        const f = singleWhich === 1 ? framesA[idxA] : framesB[idxB];
        return f ? { url: frameSrc(f), ext: (f.type === "image/png" ? "png" : "webp") } : null;
      };
      const mkActBtn = (label, tip, fn) => {
        const b = document.createElement("button");
        b.type = "button"; b.textContent = label; b.title = tip;
        b.style.cssText = `
          flex: 1 1 auto; padding: 3px 4px; font-family: inherit;
          font-size: 11px; font-weight: 500; cursor: pointer;
          border: 1px solid var(--xh-border,#444); border-radius: 3px;
          background: var(--xh-card,#252525); color: var(--xh-text,#e8e8e8);
        `;
        b.addEventListener("pointerdown", (e) => e.stopPropagation());
        b.addEventListener("click", (e) => { e.stopPropagation(); fn(); });
        return b;
      };
      const saveAct = mkActBtn("保存", "保存当前图片到本地", () => {
        const c = currentFrame(); if (!c) return;
        const a = document.createElement("a");
        a.href = c.url; a.download = `xh_compare_${singleWhich === 1 ? "A" : "B"}.${c.ext}`;
        document.body.appendChild(a); a.click(); a.remove();
      });
      const copyAct = mkActBtn("复制", "复制当前图片到剪贴板", async () => {
        const c = currentFrame(); if (!c) return;
        try {
          const blob = await (await fetch(c.url)).blob();
          await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })]);
        } catch (err) { console.error("[XiaoHei] 对比复制失败:", err); }
      });
      actRow.append(saveAct, copyAct);
      modeBar.appendChild(actRow);

      // 工具条插到对比区上方（DOM 顺序 = flex 顺序）
      element.insertBefore(modeBar, stage);

      // 模式状态持久化：刷新工作流后回到同一模式 / 不透明度 / 单图侧
      const saveModeProps = () => {
        if (!this.properties) this.properties = {};
        this.properties.cmpMode = cmpMode;
        this.properties.cmpOpacity = opacity;
        this.properties.cmpSingleWhich = singleWhich;
      };
      const restoreModeProps = () => {
        const p = this.properties || {};
        if (typeof p.cmpMode === "string" && MODES.some((m) => m.key === p.cmpMode)) cmpMode = p.cmpMode;
        if (typeof p.cmpOpacity === "number") opacity = Math.min(1, Math.max(0, p.cmpOpacity));
        if (typeof p.cmpSingleWhich === "number") singleWhich = (p.cmpSingleWhich === 2 ? 2 : 1);
        opRange.value = String(Math.round(opacity * 100));
        opVal.textContent = Math.round(opacity * 100) + "%";
        opacityRow.style.display = (cmpMode === "overlay") ? "flex" : "none";
        actRow.style.display = (cmpMode === "single") ? "flex" : "none";
        updateModeBtns();
      };
      restoreModeProps();

      const onLangChanged = () => {
        for (const b of modeBtns) {
          const m = MODES.find((x) => x.key === b._key);
          if (!m) continue;
          b.textContent = b._key === "single" ? singleLabel() : ((window.XH_LANG || "zh") === "en" ? m.en : m.zh);
          b.title = (window.XH_LANG || "zh") === "en" ? m.tipEn : m.tipZh;
        }
        opLabel.textContent = (window.XH_LANG || "zh") === "en" ? "Opacity" : "不透明度";
        saveAct.textContent = (window.XH_LANG || "zh") === "en" ? "Save" : "保存";
        copyAct.textContent = (window.XH_LANG || "zh") === "en" ? "Copy" : "复制";
      };
      window.addEventListener("xh:lang-changed", onLangChanged);

      //  拖拽模式：ratio = 拖分割线（原行为）；pan = 全屏放大后拖图片。
      let dragMode = null;
      let panLastX = 0, panLastY = 0, panScale = 1;

      const onPointerDown = (e) => {
        if (e.button !== 0 && e.pointerType === "mouse") return;
        e.preventDefault();
        e.stopPropagation();

        // 全屏放大：线附近仍拖线，其余区域直接拖图（与滚轮缩放共用 panX/panY）
        if (isFsZoomed() && !nearDivider(e.clientX, e.clientY)) {
          dragMode = "pan";
          setKnobHot(false);
          const r = stage.getBoundingClientRect();
          panScale = (r.width / (stage.offsetWidth || 1)) || 1;
          panLastX = e.clientX; panLastY = e.clientY;
          stage.style.cursor = "grabbing";
          stage.setPointerCapture?.(e.pointerId);
          return;
        }

        // 叠加 / 差异 / 单图：没有分割线可拖，忽略拖线
        if (!isSplitMode()) return;

        dragMode = "ratio";
        dragging = true;
        setKnobHot(true);
        stage.setPointerCapture?.(e.pointerId);
        setRatioFromClient(e.clientX, e.clientY);
      };
      const onPointerMove = (e) => {
        if (!dragMode) {
          const near = nearDivider(e.clientX, e.clientY);
          setKnobHot(near);
          // 悬停反馈：线/圆柄附近 ↔ 可拖刀位；上下模式用 ↕，其余 ↔
          const cur = cmpMode === "ud" ? "ns-resize" : "ew-resize";
          if (isFsZoomed()) stage.style.cursor = near ? cur : "grab";
          else stage.style.cursor = near ? cur : "";
          return;
        }
        if (dragMode === "pan") {
          panX += (e.clientX - panLastX) / panScale;
          panY += (e.clientY - panLastY) / panScale;
          panLastX = e.clientX; panLastY = e.clientY;
          applyZoom();
        } else if (dragging) {
          setRatioFromClient(e.clientX, e.clientY);
        }
        e.preventDefault();
      };
      const onPointerUp = (e) => {
        if (!dragMode) return;
        if (dragMode === "pan") stage.style.cursor = isFsZoomed() ? "grab" : "";
        const wasRatio = dragMode === "ratio";
        dragMode = null;
        dragging = false;
        try { stage.releasePointerCapture?.(e.pointerId); } catch (_) {}
        if (wasRatio) setKnobHot(nearDivider(e.clientX, e.clientY));
      };
      stage.addEventListener("pointerleave", () => {
        if (dragMode) return;
        setKnobHot(false);
        if (!isFsZoomed()) stage.style.cursor = "";
      });

      stage.addEventListener("pointerdown", onPointerDown, { passive: false });
      stage.addEventListener("pointermove", onPointerMove, { passive: false });
      stage.addEventListener("pointerup", onPointerUp);
      stage.addEventListener("pointercancel", onPointerUp);

      const ro = new ResizeObserver(() => resync());
      ro.observe(stage);

      // ===== 监听画布 zoom/pan，同步分割线粗细 =====
      const ds = app?.canvas?.ds;
      let prevOnChanged = null;
      if (ds) {
        prevOnChanged = ds.onChanged;
        ds.onChanged = function (...args) {
          resync();
          if (prevOnChanged) prevOnChanged.apply(this, args);
        };
      }

      // ===== 滚轮 =====
      //  节点内：原行为不变（转发给画布缩放工作流）。
      //  全屏内：以鼠标位置为锚点缩放图片。
      //    ⚠ 必须挂在 document 的捕获阶段：ComfyUI 前端在 DOM widget 容器上也绑了
      //      wheel→canvas.processMouseWheel，若靠 stage 冒泡会被框架抢先处理，
      //      表现为「滚了但图片没反应 / 画布跟着动」。这里捕获阶段直接拦下。
      const zoomAtWheel = (e) => {
        // 三种 deltaMode 统一换算成像素：鼠标一格约 ±100 ⇒ 约 1.16 / 0.86 倍，触控板也平滑
        const dy = e.deltaMode === 1 ? e.deltaY * 16
                 : e.deltaMode === 2 ? e.deltaY * stage.clientHeight
                 : e.deltaY;
        const next = Math.min(8, Math.max(0.5, zoom * Math.exp(-dy * 0.0015)));
        if (next === zoom) return;

        const r = stage.getBoundingClientRect();
        const s = r.width / (stage.offsetWidth || 1);
        const px = (e.clientX - r.left) / (s || 1) - stage.clientWidth / 2;
        const py = (e.clientY - r.top) / (s || 1) - stage.clientHeight / 2;

        // 以鼠标下的图像点为不动点：t' = p - (s'/s)·(p - t)
        const k = next / zoom;
        panX = px - k * (px - panX);
        panY = py - k * (py - panY);
        zoom = next;
        applyZoom();
      };

      // 捕获阶段兜底：只要本节点处于全屏 UI（角标在显示），滚轮就归我们，
      //  stopImmediatePropagation 阻止框架再把事件转给画布。
      const onCaptureWheel = (e) => {
        if (zoomBadge.style.display === "none") return;   // 非全屏：不插手
        if (!element.contains(e.target)) return;          // 别抢节点外的滚轮
        e.preventDefault();
        e.stopImmediatePropagation();
        zoomAtWheel(e);
      };
      document.addEventListener("wheel", onCaptureWheel, { capture: true, passive: false });

      // stage 上的普通监听：只处理节点内的转发；全屏时交给上面的捕获监听
      stage.addEventListener("wheel", (e) => {
        if (zoomBadge.style.display !== "none") return;
        const canvas = this.graph?.canvas ?? app.canvas;
        if (canvas && typeof canvas.processMouseWheel === "function") {
          canvas.processMouseWheel(e);
        }
        e.preventDefault();
      }, { passive: false });

      // ===== 右键 =====
      stage.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        e.stopPropagation();
        // 全屏时只留拖动对比，不弹画布右键菜单
        if (document.fullscreenElement === element) return;
        const canvas = this.graph?.canvas ?? app.canvas;
        if (!canvas) return;
        if (typeof canvas.processContextMenu === "function") {
          canvas.processContextMenu(this, e);
          return;
        }
        if (typeof canvas.getNodeMenuOptions === "function" &&
            typeof LGraphCanvas !== "undefined" &&
            LGraphCanvas.ContextMenu) {
          const options = canvas.getNodeMenuOptions(this);
          new LGraphCanvas.ContextMenu(canvas, e, canvas.canvas.constructor, options);
        }
      });

      // ===== 中键 =====
      //  节点内：原行为（转发给画布平移工作流）。全屏内：拖动平移已缩放的图片。
      let middleDragging = false;
      stage.addEventListener("pointerdown", (e) => {
        if (e.button !== 1) return;
        e.preventDefault();
        e.stopPropagation();

        if (document.fullscreenElement === element) {
          middleDragging = true;
          const r = stage.getBoundingClientRect();
          const s = r.width / (stage.offsetWidth || 1);
          let lx = e.clientX, ly = e.clientY;
          const onMove = (ev) => {
            if (!middleDragging) return;
            ev.preventDefault();
            panX += (ev.clientX - lx) / (s || 1);
            panY += (ev.clientY - ly) / (s || 1);
            lx = ev.clientX; ly = ev.clientY;
            applyZoom();
          };
          const onUp = (ev) => {
            if (!middleDragging) return;
            middleDragging = false;
            window.removeEventListener("pointermove", onMove, true);
            window.removeEventListener("pointerup", onUp, true);
          };
          window.addEventListener("pointermove", onMove, true);
          window.addEventListener("pointerup", onUp, true);
          return;
        }

        middleDragging = true;
        const canvas = this.graph?.canvas ?? app.canvas;
        if (!canvas) return;

        if (typeof canvas.processMouseDown === "function") {
          canvas.processMouseDown(e);
        } else if (typeof canvas.onMouseDown === "function") {
          canvas.onMouseDown(e);
        }

        const onMove = (ev) => {
          if (!middleDragging) return;
          ev.preventDefault();
          if (typeof canvas.processMouseMove === "function") {
            canvas.processMouseMove(ev);
          } else if (typeof canvas.onMouseMove === "function") {
            canvas.onMouseMove(ev);
          }
        };
        const onUp = (ev) => {
          if (!middleDragging) return;
          middleDragging = false;
          if (typeof canvas.processMouseUp === "function") {
            canvas.processMouseUp(ev);
          } else if (typeof canvas.onMouseUp === "function") {
            canvas.onMouseUp(ev);
          }
          window.removeEventListener("pointermove", onMove, true);
          window.removeEventListener("pointerup", onUp, true);
        };
        window.addEventListener("pointermove", onMove, true);
        window.addEventListener("pointerup", onUp, true);
      }, { passive: false });

      //  中键自动滚动防护：全屏里中键是「平移图片」，别让浏览器弹出自动滚动十字
      stage.addEventListener("auxclick", (e) => {
        if (document.fullscreenElement === element) e.preventDefault();
      });

      // ===== 挂 DOM widget =====
      this.uuid = makeUUID();
      this.cmpWidget = this.addDOMWidget(nodeData.name, "XHImageSliderCompareWidget", element, {
        serialize: false,
        hideOnZoom: false,
      });
      this.cmpWidget.parentEl = element;

      this.cmpElement = element;
      this.cmpStage = stage;
      this.cmpLayerA = layerA;
      this.cmpLayerB = layerB;
      this.cmpImgA = imgA;
      this.cmpImgB = imgB;
      this.cmpInfoBar = infoBar;
      this.cmpLabelA = labelAEl;
      this.cmpLabelB = labelBEl;
      this.cmpResync = resync;
      this.cmpResizeObserver = ro;

      this.setSize([520, 400]);
      this.resizable = true;

      chainCallback(this, "onRemoved", function () {
        try { ro.disconnect(); } catch (_) {}
        try { document.removeEventListener("fullscreenchange", onFsChange); } catch (_) {}
        try { document.removeEventListener("wheel", onCaptureWheel, true); } catch (_) {}
        try { window.removeEventListener("xh:lang-changed", onLangChanged); } catch (_) {}
        try { if (document.fullscreenElement === element) document.exitFullscreen?.(); } catch (_) {}
        if (ds && prevOnChanged) {
          if (ds.onChanged !== prevOnChanged) ds.onChanged = prevOnChanged;
        }
      });

      //  把一批 base64/mime/size 收成帧数组；兼容老存档（单个 base64 字符串）
      const framesFromUi = (b64s, mimes, sizes) => {
        const arr = Array.isArray(b64s) ? b64s : (b64s ? [b64s] : []);
        return arr.filter(Boolean).map((base64, i) => ({
          base64,
          type: mimes?.[i] || "image/webp",
          size: sizes?.[i] ?? null,
        }));
      };

      // ===== 载入 / 切换工作流后按 properties 重画预览（onExecuted 不会再触发） =====
      chainCallback(this, "onConfigure", function () {
        const p = this.properties || {};
        // 新格式：cmpA.frames[]；老格式：cmpA.base64 单张
        framesA = p.cmpA?.frames?.length ? p.cmpA.frames
                : (p.cmpA?.base64 ? [p.cmpA] : []);
        framesB = p.cmpB?.frames?.length ? p.cmpB.frames
                : (p.cmpB?.base64 ? [p.cmpB] : []);
        // 模式 / 不透明度 / 单图侧也要一起恢复（即使还没跑出图）
        restoreModeProps();
        if (typeof p.cmpRatio === "number") ratio = Math.min(1, Math.max(0, p.cmpRatio));
        if (!framesA.length || !framesB.length) { applyRatio(); return; }
        idxA = Math.min(Math.max(0, p.cmpA?.idx || 0), framesA.length - 1);
        idxB = Math.min(Math.max(0, p.cmpB?.idx || 0), framesB.length - 1);
        paintFrames();
      });

      // ===== onExecuted =====
      chainCallback(this, "onExecuted", function (message) {
        if (!message) return;

        framesA = framesFromUi(message["image_a"], message["image_a_mime"], message["size_a"]);
        framesB = framesFromUi(message["image_b"], message["image_b_mime"], message["size_b"]);
        if (!framesA.length || !framesB.length) return;

        // 新执行默认回到第 0 帧（老位置没意义了）；比例保留用户调好的
        idxA = 0; idxB = 0;
        this.properties.cmpA = { frames: framesA, idx: idxA };
        this.properties.cmpB = { frames: framesB, idx: idxB };

        paintFrames();
      });
    }); // onNodeCreated
  },

  // ===== 右键菜单 =====
  getNodeMenuItems(node) {
    const items = [];
    if (node?.comfyClass !== "XHImageSliderCompare") return items;
    const zh = (window.XH_LANG || "zh") === "zh";
    const L = {
      open: zh ? "打开" : "Open",
      save: zh ? "保存" : "Save",
      copy: zh ? "复制" : "Copy",
    };

    const mkGroup = (title, data) => {
      // 新格式 frames[] + idx；老格式 base64 单张 —— 都兼容，只操作当前那一帧
      const frame = data?.frames?.length ? data.frames[Math.min(data.idx || 0, data.frames.length - 1)] : data;
      if (!frame?.base64) return [];
      const mime = frame.type || "image/webp";
      const url = `data:${mime};base64,${frame.base64}`;
      const ext = mime === "image/png" ? "png" : "webp";

      return [
        {
          content: `${L.open} ${title}`,
          callback: () => {
            const w = window.open("");
            w.document.write(`<img src="${url}" style="max-width:100%">`);
          }
        },
        {
          content: `${L.save} ${title}`,
          callback: () => {
            const a = document.createElement("a");
            a.href = url;
            a.download = `xh_compare_${title}.${ext}`;
            a.click();
          }
        },
        {
          content: `${L.copy} ${title}`,
          callback: async () => {
            try {
              const blob = await (await fetch(url)).blob();
              await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })]);
            } catch (e) {
              console.error("Copy failed", e);
            }
          }
        },
      ];
    };

    items.push(...mkGroup("A", node?.properties?.cmpA));
    if (items.length) items.push(null);
    items.push(...mkGroup("B", node?.properties?.cmpB));

    return items;
  },
});