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

      //  全屏放大后左键有两种活：线附近 = 拖分割线，其余 = 拖图片平移（A/B 同步）。
      //  100% 时不平移，左键行为保持原样（整块区域都是拖线）。
      const isFsZoomed = () => zoomBadge.style.display !== "none" && zoom > 1.0001;
      const nearDivider = (clientX) => {
        const sw = stage.clientWidth;
        return sw > 0 && Math.abs(toStageLocalX(clientX) - ratio * sw) <= 14;
      };

      const applyRatio = () => {
  const sw = stage.clientWidth;
  if (sw <= 0) return;

  // 同一整数像素：裁剪与滑块严格对齐
  const x = Math.round(ratio * sw);

  layerB.style.clipPath = `inset(0 0 0 ${x}px)`;
  divider.style.left = `${x}px`;

  //  全屏时没有画布 transform，画布 zoom 补偿不再适用 ⇒ 用固定 1.5px（屏大也看得清）；
  //  节点内仍按画布 zoom 反向补偿，保证放大缩小时线宽视觉一致。
  const inFull = document.fullscreenElement === element;
  const spread = inFull ? 0.75 : 0.5 / Math.max(app?.canvas?.ds?.scale || 1, 0.01);
  divider.style.boxShadow = `0 0 0 ${spread}px rgba(255,255,255,.85)`;
};

      //  分割线比例随拖动写进 properties ⇒ 刷新工作流后能回到调好的位置
      const setRatioFromClientX = (clientX) => {
  const sw = stage.clientWidth;
  if (sw <= 0) return;
  const localX = toStageLocalX(clientX);
  ratio = Math.min(1, Math.max(0, localX / sw));
  if (this.properties) this.properties.cmpRatio = ratio;
  applyRatio();
};

      const resync = () => applyRatio();

      //  拖拽模式：ratio = 拖分割线（原行为）；pan = 全屏放大后拖图片。
      let dragMode = null;
      let panLastX = 0, panLastY = 0, panScale = 1;

      const onPointerDown = (e) => {
        if (e.button !== 0 && e.pointerType === "mouse") return;
        e.preventDefault();
        e.stopPropagation();

        // 全屏放大：线附近仍拖线，其余区域直接拖图（与滚轮缩放共用 panX/panY）
        if (isFsZoomed() && !nearDivider(e.clientX)) {
          dragMode = "pan";
          const r = stage.getBoundingClientRect();
          panScale = (r.width / (stage.offsetWidth || 1)) || 1;
          panLastX = e.clientX; panLastY = e.clientY;
          stage.style.cursor = "grabbing";
          stage.setPointerCapture?.(e.pointerId);
          return;
        }

        dragMode = "ratio";
        dragging = true;
        stage.setPointerCapture?.(e.pointerId);
        setRatioFromClientX(e.clientX);
      };
      const onPointerMove = (e) => {
        if (!dragMode) {
          // 悬停反馈：线附近 ↔ 可调刀位；其余区域 ✋ 可拖图
          if (isFsZoomed()) stage.style.cursor = nearDivider(e.clientX) ? "ew-resize" : "grab";
          return;
        }
        if (dragMode === "pan") {
          panX += (e.clientX - panLastX) / panScale;
          panY += (e.clientY - panLastY) / panScale;
          panLastX = e.clientX; panLastY = e.clientY;
          applyZoom();
        } else if (dragging) {
          setRatioFromClientX(e.clientX);
        }
        e.preventDefault();
      };
      const onPointerUp = (e) => {
        if (!dragMode) return;
        if (dragMode === "pan") stage.style.cursor = isFsZoomed() ? "grab" : "";
        dragMode = null;
        dragging = false;
        try { stage.releasePointerCapture?.(e.pointerId); } catch (_) {}
      };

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
        if (!framesA.length || !framesB.length) return;
        idxA = Math.min(Math.max(0, p.cmpA?.idx || 0), framesA.length - 1);
        idxB = Math.min(Math.max(0, p.cmpB?.idx || 0), framesB.length - 1);
        if (typeof p.cmpRatio === "number") ratio = Math.min(1, Math.max(0, p.cmpRatio));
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