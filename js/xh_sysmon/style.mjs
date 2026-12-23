// XiaoHei SysMon CSS
export const CSS = `
.xhm-topgroup{display:flex;align-items:center;}
.xhm-hidden{display:none!important;}
.xhm-pill [hidden],.xhm-float [hidden],.xhm-pop [hidden]{display:none!important;}
.xhm-pill,.xhm-float,.xhm-pop{
  --xhm-acc:var(--xh-primary,#52B788);
  --xhm-acc-hi:var(--xh-accent-light,#B9F6D6);
  --xhm-acc-deep:color-mix(in srgb,var(--xhm-acc) 72%,#000);
  --xhm-warn:#F1AE60;
  --xhm-hud-bg:#070A09;
}
html[data-xh-light="1"] .xhm-pill,
html[data-xh-light="1"] .xhm-float,
html[data-xh-light="1"] .xhm-pop{--xhm-warn:#C9781F;}

/* ── 游戏 HUD 叠加条（顶栏胶囊 / 画布浮层共用） ──
   参考游戏性能 HUD：半透明黑底、锐角 4px；每格 = 中性浅字名称 + 一条身份色/报警色的玻璃填充条，按占用比例从左向右延伸，
   数字叠在填充上方（白字+暗色描边，任何占用比下都清晰），不再用底边细线。
   参考 LiteMonitor / 任务管理器三色报警：名称回归中性浅字（不抢色），条体才是颜色主角——
   常态各自身份色（青绿/天青/蓝紫/粉/淡紫），达阈值 70% 统一转琥珀（预警）→ 达阈值统一橙红（吃紧，描边发亮 + 呼吸加快），不跟主题；
   只有悬停与键盘聚焦描边仍用家族主色。格子按内容自适应宽度（可显示 1~5 格）。 */
.xhm-pill,.xhm-float{
  position:relative;isolation:isolate;overflow:hidden;box-sizing:border-box;
  display:inline-flex;align-items:center;white-space:nowrap;
  font-family:var(--font-sans,ui-sans-serif,system-ui,-apple-system,"Segoe UI","Microsoft YaHei",sans-serif);
  font-variant-numeric:tabular-nums;letter-spacing:.1px;
  color:#F2F5F3;
  cursor:pointer;appearance:none;-webkit-appearance:none;margin:0;text-align:left;
  -webkit-user-select:none;user-select:none;
  border:1px solid rgba(255,255,255,.10);
  background:rgba(7,10,9,.88);
  border-radius:4px;
  transition:background-color .2s ease,border-color .2s ease,box-shadow .2s ease;
}
.xhm-pill{flex:none;width:auto;height:30px;padding:0;}
/* 画布左下角浮层：改为「纵向罗列」——每指标一行、统一行宽、数字右对齐；
   贴画布左缘（左侧栏右缘 + 8px，left 由 JS placeFloat() 按 .graph-canvas-container 实测写入），
   bottom 76px 让开 ComfyUI 官方左下角渲染信息（N:/V:/FPS: 三行，占距底约 20~60px）。
   左下角浮层常亮（opacity 1，不再平时 34% 淡显）；悬停只微增边框/阴影。 */
.xhm-float{
  /* left 兜底 64px（标准左侧栏 56 + 8）：开局侧栏 DOM 还没出现时 placeFloat 未必量得到 rail，
     先放在正确位置，避免首帧贴在屏幕最左 8px 再跳到 64px 的「乱动」。JS 仍会按实测覆盖。 */
  position:fixed;left:64px;bottom:76px;z-index:6;
  flex-direction:column;align-items:stretch;
  width:auto;height:auto;padding:0;border-radius:6px;
  background:rgba(7,10,9,.88);
  opacity:1;box-shadow:0 10px 22px -18px rgba(0,0,0,.85);
  transition:background-color .3s ease,border-color .3s ease,box-shadow .3s ease;
}
.xhm-float .xhm-units{flex-direction:column;align-items:stretch;width:auto;gap:3px;padding:2px;}
.xhm-float .xhm-unit{width:128px;height:24px;padding:0 9px;gap:5px;}
.xhm-float .xhm-unit .xhm-v{margin-left:auto;justify-content:flex-end;}
/* 画布左上角浮层：同一竖排浮层换角，贴住画布顶部浮动工具条下沿 +8px（JS 每次动态量工具条容器底边，换行变高也跟着走；这里 114 只是兜底）。 */
.xhm-float.xhm-float-tl{top:114px;bottom:auto;}
.xhm-float:hover,.xhm-float.xhm-lit{
  opacity:1;background:rgba(7,10,9,.94);
  border-color:rgba(255,255,255,.18);
  box-shadow:0 12px 26px -14px rgba(0,0,0,.9);
}
.xhm-pill:hover{border-color:rgba(255,255,255,.20);background:rgba(7,10,9,.94);}
.xhm-pill:focus-visible,.xhm-float:focus-visible{
  outline:2px solid color-mix(in srgb,var(--xh-primary,#52B788) 72%,transparent);
  outline-offset:2px;
}
/* ── HUD 单元：每格一条整块填充进度条（底层）+ 上层 chip 与数字（z-index 高，永不被盖） ── */
/* 分段式 HUD：每格是独立小段——5.5% 浅底 + 1px 白 12% 描边 + 3px 圆角，段间 3px 黑缝。
   之前只靠 5% 浅底 + 2px 黑缝，在黑底上几乎看不见，未填充的格会连成一片；
   加独立描边后，0% 的格也有清楚的方框轮廓，相邻两格一眼分开。 */
.xhm-units{position:relative;z-index:1;display:flex;align-items:stretch;gap:3px;width:100%;height:100%;padding:2px;box-sizing:border-box;}
.xhm-unit{
  position:relative;flex:0 0 auto;height:100%;box-sizing:border-box;overflow:hidden;
  display:flex;align-items:center;gap:5px;padding:0 8px;white-space:nowrap;
  border-radius:3px;background:rgba(255,255,255,.055);
  /* 静息边框带一点本格身份色：轻松时是一圈安稳微光，平时也认得出是哪一格 */
  border:1px solid color-mix(in srgb,var(--xhm-bar,#4CD69A) 30%,rgba(255,255,255,.16));
  box-shadow:inset 0 0 6px color-mix(in srgb,var(--xhm-bar,#4CD69A) 10%,transparent);
  transition:border-color .35s ease;
}
/* 填充层（2026-12-23 身份色 + 三色报警，参考 LiteMonitor 三档报警与任务管理器指标配色）：
   颜色交给条体，名称回归中性浅字；色值由 JS 算好写进 --xhm-bar（整条同色）：
   常态安全档 = 各自身份色（显存青绿 #4CD69A / 内存天青 #45CFE6 / CPU 蓝紫 #7C9BFF / 温度粉 #FF86B8 / 虚拟内存淡紫 #C08CFF）→
   达阈值 70% 起统一琥珀 #FFCC4D（预警）→ 达阈值统一橙红 #FF5A3C（吃紧）；
   CSS 只叠同色玻璃明暗（顶亮底暗），不做横向渐变。@property 注册后档间颜色可平滑过渡。
   下面五条按格给身份色兜底（effects 关掉 / 还没写 inline 时也保持各自身份色）。 */
@property --xhm-bar{syntax:"<color>";inherits:true;initial-value:#4CD69A;}
@property --xhm-ang{syntax:"<angle>";inherits:false;initial-value:0deg;}
.xhm-fill{
  position:absolute;left:0;top:0;bottom:0;width:0%;z-index:0;pointer-events:none;
  background:linear-gradient(180deg,
    color-mix(in srgb,var(--xhm-bar,#4CD69A) 70%,transparent),
    color-mix(in srgb,var(--xhm-bar,#4CD69A) 48%,transparent) 52%,
    color-mix(in srgb,var(--xhm-bar,#4CD69A) 58%,transparent));
  box-shadow:inset 0 1px 0 rgba(255,255,255,.30),inset 0 -1px 0 rgba(0,0,0,.28);
  transition:width .5s cubic-bezier(.22,1,.36,1),--xhm-bar .28s ease;
}
/* 每格的身份色写在格子上（.xhm-unit），JS 报警时写 inline --xhm-bar 覆盖；条体与光环都继承同一个色。 */
.xhm-unit-vram{--xhm-bar:#4CD69A;}
.xhm-unit-ram{--xhm-bar:#45CFE6;}
.xhm-unit-cpu{--xhm-bar:#7C9BFF;}
.xhm-unit-temp{--xhm-bar:#FF86B8;}
.xhm-unit-vmem{--xhm-bar:#C08CFF;}
/* 显示名：中性浅灰白（不抢色，颜色留给条体），加粗带暗色字影保证压在彩色条上仍清晰。 */
.xhm-chip{
  position:relative;z-index:2;flex:none;display:inline-flex;align-items:center;
  font-size:10px;font-weight:600;letter-spacing:.3px;line-height:1;white-space:nowrap;
  padding:0;border-radius:0;background:none;box-shadow:none;
  color:rgba(233,241,244,.82);
  text-shadow:0 1px 2px rgba(0,0,0,.85),0 0 5px rgba(0,0,0,.55);
}
.xhm-v{
  position:relative;z-index:2;flex:none;display:inline-flex;align-items:baseline;
  font-size:13px;font-weight:700;line-height:1;letter-spacing:.1px;color:#fff;
  text-shadow:0 1px 2px rgba(0,0,0,.85),0 0 6px rgba(0,0,0,.55);
}
.xhm-v small{font-size:8.5px;font-weight:500;color:rgba(255,255,255,.72);margin-left:1px;letter-spacing:0;}
/* 数字区锁定最小宽度（tabular-nums）：个位数↔双位数↔三位数（9% ↔ 12% ↔ 100%）切换时格子宽度纹丝不动，
   不会把整条顶栏/浮层左右推来推去。数值按最宽常用值实测取整：已用/总量 50px（≤64G）、CPU 33.5px（100%）、温度 35px（100°C）。 */
.xhm-unit-vram .xhm-v,.xhm-unit-ram .xhm-v,.xhm-unit-vmem .xhm-v{min-width:50px;justify-content:flex-start;}
.xhm-unit-cpu .xhm-v{min-width:33.5px;justify-content:flex-start;}
.xhm-unit-temp .xhm-v{min-width:35px;justify-content:flex-start;}
/* pressure halo per cell (2026-12-23): 4 stages - idle / warn breath / hot spin arc / crit faster brighter.
   Ring is drawn with conic-gradient + mask (1px border ring only); no blur/drop-shadow. */
.xhm-unit.xhm-warn{border-color:color-mix(in srgb,var(--xhm-bar) 78%,transparent);animation:xhm-warn-breathe var(--xhm-beat,1.8s) ease-in-out infinite;}
.xhm-unit.xhm-hot{border-color:color-mix(in srgb,var(--xhm-bar) 72%,transparent);animation:xhm-hot-breathe var(--xhm-beat,1.2s) ease-in-out infinite;}
.xhm-unit.xhm-crit{border-color:color-mix(in srgb,var(--xhm-bar) 88%,#fff 4%);animation:xhm-crit-breathe var(--xhm-beat,.8s) ease-in-out infinite;}
.xhm-unit.xhm-warn::after,.xhm-unit.xhm-hot::after,.xhm-unit.xhm-crit::after{
  content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;z-index:4;
  padding:1px;
  -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);
  -webkit-mask-composite:xor;
  mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);
  mask-composite:exclude;
}
.xhm-unit.xhm-warn::after{background:var(--xhm-bar);animation:xhm-ring-pulse var(--xhm-beat,1.8s) ease-in-out infinite;}
.xhm-unit.xhm-hot::after{
  padding:1.4px;
  background:conic-gradient(from var(--xhm-ang),transparent 0deg 190deg,var(--xhm-bar) 280deg,color-mix(in srgb,var(--xhm-bar) 60%,#fff) 330deg,var(--xhm-bar) 360deg);
  animation:xhm-ring-spin var(--xhm-spin,1.8s) linear infinite;
}
.xhm-unit.xhm-crit::after{
  padding:1.8px;
  background:conic-gradient(from var(--xhm-ang),transparent 0deg 140deg,var(--xhm-bar) 230deg,#fff 310deg,var(--xhm-bar) 360deg);
  animation:xhm-ring-spin var(--xhm-spin,1.1s) linear infinite;
}
@keyframes xhm-warn-breathe{0%,100%{box-shadow:0 0 4px color-mix(in srgb,var(--xhm-bar) 22%,transparent),inset 0 0 5px color-mix(in srgb,var(--xhm-bar) 12%,transparent);}50%{box-shadow:0 0 10px color-mix(in srgb,var(--xhm-bar) 55%,transparent),inset 0 0 8px color-mix(in srgb,var(--xhm-bar) 26%,transparent);}}
@keyframes xhm-hot-breathe{0%,100%{box-shadow:0 0 5px color-mix(in srgb,var(--xhm-bar) 30%,transparent),inset 0 0 7px color-mix(in srgb,var(--xhm-bar) 18%,transparent);}50%{box-shadow:0 0 12px color-mix(in srgb,var(--xhm-bar) 68%,transparent),inset 0 0 10px color-mix(in srgb,var(--xhm-bar) 32%,transparent);}}
@keyframes xhm-crit-breathe{0%,100%{box-shadow:0 0 6px color-mix(in srgb,var(--xhm-bar) 42%,transparent),0 0 16px color-mix(in srgb,var(--xhm-bar) 20%,transparent),inset 0 0 8px color-mix(in srgb,var(--xhm-bar) 24%,transparent);}50%{box-shadow:0 0 13px color-mix(in srgb,var(--xhm-bar) 88%,transparent),0 0 24px color-mix(in srgb,var(--xhm-bar) 44%,transparent),inset 0 0 13px color-mix(in srgb,var(--xhm-bar) 44%,transparent);}}
@keyframes xhm-ring-pulse{0%,100%{opacity:.28;}50%{opacity:1;}}
@keyframes xhm-ring-spin{to{--xhm-ang:360deg;}}
/* 吃紧格条体加实一点（78/58/68% 对 70/48/58%）：深底上橙红才够醒目；名称中性浅字+暗色字影仍清晰。 */
.xhm-unit.xhm-hot .xhm-fill{
  background:linear-gradient(180deg,
    color-mix(in srgb,var(--xhm-bar) 78%,transparent),
    color-mix(in srgb,var(--xhm-bar) 58%,transparent) 52%,
    color-mix(in srgb,var(--xhm-bar) 68%,transparent));
}
@keyframes xhm-breath{0%,100%{filter:brightness(1);}50%{filter:brightness(1.25);}}
@keyframes xhm-sweep{0%{transform:translateX(-130%);opacity:0;}6%{opacity:.95;}30%{transform:translateX(330%);opacity:.95;}36%,100%{transform:translateX(330%);opacity:0;}}
.xhm-pill.xhm-run .xhm-unit-vram .xhm-fill,.xhm-float.xhm-run .xhm-unit-vram .xhm-fill{animation:xhm-breath 2.4s ease-in-out infinite;}
/* 吃紧格呼吸（不依赖是否在跑图），节奏由 --xhm-beat 控制：越接近满越快（1.6s → 0.8s） */
.xhm-pill .xhm-unit.xhm-hot .xhm-fill,.xhm-float .xhm-unit.xhm-hot .xhm-fill{animation:xhm-breath var(--xhm-beat,1.2s) ease-in-out infinite;}
.xhm-pill.xhm-run::after,.xhm-float.xhm-run::after{
  content:"";position:absolute;left:0;bottom:0;width:34%;height:2px;pointer-events:none;z-index:5;
  background:linear-gradient(90deg,transparent,#5BE38A,transparent);
  opacity:0;animation:xhm-sweep 3.4s cubic-bezier(.3,0,.2,1) infinite;
}

/* 详情卡（2026-12-23 提亮加厚 + 加大，参考 Windows 任务管理器「性能」页布局：
   顶部五联读数 -> 显存主图（大字 + 曲线 + 网格/警戒线 + 时间轴）
   -> 内存 / CPU / GPU / 温度 四张迷你走势卡 -> 显存 / 内存 / GPU 详情读数三栏。 */
.xhm-pop{
  --xhm-id-vram:#4CD69A;
  --xhm-id-ram:#45CFE6;
  --xhm-id-cpu:#7C9BFF;
  --xhm-id-gpu:#FFD166;
  --xhm-id-temp:#FF86B8;
  --xhm-id-vmem:#C08CFF;
  --xhm-mut:color-mix(in srgb,var(--foreground,#eef1f4) 64%,transparent);
  --xhm-dim:color-mix(in srgb,var(--foreground,#eef1f4) 82%,transparent);
  --xhm-line:color-mix(in srgb,var(--foreground,#fff) 11%,transparent);
  position:fixed;z-index:9998;width:468px;max-width:calc(100vw - 16px);max-height:calc(100vh - 16px);
  box-sizing:border-box;display:none;padding:14px 16px 12px;border-radius:14px;
  overflow-y:auto;overflow-x:hidden;
  background:
    radial-gradient(120% 90% at 8% 0%,color-mix(in srgb,var(--xh-primary,#52B788) 17%,transparent),transparent 58%),
    linear-gradient(180deg,color-mix(in srgb,var(--comfy-menu-bg,#1c1d20) 80%,#34373d) 0%,color-mix(in srgb,var(--comfy-menu-bg,#171718) 90%,#000) 46%,color-mix(in srgb,var(--comfy-menu-bg,#171718) 94%,#000) 100%);
  border:1px solid color-mix(in srgb,var(--border,#494a50) 82%,#fff 16%);
  color:var(--foreground,#f2f4f6);
  box-shadow:0 26px 64px -18px rgba(0,0,0,.95),0 0 0 1px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.16),inset 0 0 0 1px rgba(255,255,255,.03);
  font-family:var(--font-sans,ui-sans-serif,system-ui,-apple-system,"Segoe UI","Microsoft YaHei",sans-serif);
  font-variant-numeric:tabular-nums;text-align:left;
}
html[data-xh-light="1"] .xhm-pop{
  background:radial-gradient(120% 90% at 8% 0%,color-mix(in srgb,var(--xh-primary,#52B788) 14%,transparent),transparent 58%),linear-gradient(180deg,#ffffff 0%,color-mix(in srgb,var(--comfy-menu-bg,#f4f5f7) 90%,#dde2e8) 100%);
  border-color:color-mix(in srgb,var(--border,#c9ced5) 78%,#fff 22%);
  box-shadow:0 22px 54px -22px rgba(10,20,30,.38),inset 0 1px 0 rgba(255,255,255,.95);
}
.xhm-pop.xhm-show{display:block;animation:xhm-pop-in .16s cubic-bezier(.22,1,.36,1);}
.xhm-pop::-webkit-scrollbar{width:8px;}
.xhm-pop::-webkit-scrollbar-thumb{border-radius:8px;background:color-mix(in srgb,var(--foreground,#fff) 18%,transparent);border:2px solid transparent;background-clip:padding-box;}
.xhm-pop::-webkit-scrollbar-thumb:hover{background:color-mix(in srgb,var(--foreground,#fff) 30%,transparent);background-clip:padding-box;}
.xhm-pop.xhm-stale .xhm-spark,.xhm-pop.xhm-stale .xhm-tsp,.xhm-pop.xhm-stale .xhm-corb{opacity:.45;}
@keyframes xhm-pop-in{from{opacity:0;transform:translateY(-4px);}to{opacity:1;transform:none;}}
.xhm-chd{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;}
.xhm-chtt{display:flex;align-items:center;gap:6px;min-width:0;}
.xhm-cht{font-size:11px;letter-spacing:1px;font-weight:700;color:var(--xhm-dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;text-transform:uppercase;}
.xhm-chtag{flex:none;font-size:9.5px;font-weight:700;letter-spacing:.3px;line-height:1;padding:3px 6px;border-radius:99px;color:color-mix(in srgb,var(--xhm-id-vram) 78%,#fff);background:color-mix(in srgb,var(--xhm-id-vram) 18%,transparent);border:1px solid color-mix(in srgb,var(--xhm-id-vram) 45%,transparent);}
.xhm-cacts{display:flex;align-items:center;gap:4px;flex:none;}
.xhm-gbtn{
  display:inline-flex;align-items:center;gap:4px;height:25px;padding:0 8px;border-radius:7px;
  font-family:inherit;font-size:10.5px;font-weight:600;line-height:1;color:var(--xhm-dim);
  background:color-mix(in srgb,var(--foreground,#fff) 5%,transparent);
  border:1px solid var(--xhm-line);cursor:pointer;white-space:nowrap;
  appearance:none;-webkit-appearance:none;transition:background-color .16s ease,border-color .16s ease,color .16s ease;
}
.xhm-gbtn:hover{background:color-mix(in srgb,var(--foreground,#fff) 11%,transparent);border-color:color-mix(in srgb,var(--foreground,#fff) 24%,transparent);color:var(--foreground,#fff);}
.xhm-gbtn:focus-visible{outline:2px solid color-mix(in srgb,var(--xh-primary,#52B788) 70%,transparent);outline-offset:1px;}
.xhm-gbtn .xh-icon-mask{opacity:.9;}
.xhm-five{
  display:grid;grid-template-columns:repeat(5,1fr);gap:0;margin:0 0 11px;padding:9px 0 10px;
  border-top:1px solid var(--xhm-line);border-bottom:1px solid var(--xhm-line);
}
.xhm-fc{position:relative;padding:0 9px;display:flex;flex-direction:column;min-width:0;--fc:var(--xhm-acc);}
.xhm-fc:first-child{padding-left:1px;}
.xhm-fc[data-mk="cpu"]{--fc:var(--xhm-id-cpu);}
.xhm-fc[data-mk="ram"]{--fc:var(--xhm-id-ram);}
.xhm-fc[data-mk="gpu"]{--fc:var(--xhm-id-gpu);}
.xhm-fc[data-mk="vram"]{--fc:var(--xhm-id-vram);}
.xhm-fc[data-mk="temp"]{--fc:var(--xhm-id-temp);}
.xhm-fc:not(:last-child)::after{content:"";position:absolute;right:0;top:2px;bottom:1px;width:1px;background:var(--xhm-line);}
.xhm-fc.xhm-last::after{display:none;}
.xhm-lk{font-size:10px;font-weight:600;color:var(--xhm-mut);letter-spacing:.4px;line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.xhm-fv{font-size:16px;font-weight:700;color:var(--xhm-dim);line-height:1.3;letter-spacing:-.1px;margin-top:2px;white-space:nowrap;}
.xhm-fv small{font-size:9px;font-weight:500;color:var(--xhm-mut);margin-left:1px;letter-spacing:0;}
.xhm-fbar{position:relative;display:block;height:3px;border-radius:2px;margin-top:5px;overflow:hidden;background:color-mix(in srgb,var(--foreground,#fff) 12%,transparent);}
.xhm-fbar i{position:absolute;left:0;top:0;bottom:0;width:0%;border-radius:2px;background:var(--fc);opacity:.85;transition:width .4s cubic-bezier(.22,1,.36,1);}
.xhm-fc.xhm-cur .xhm-lk{color:var(--xhm-dim);}
.xhm-fc.xhm-cur .xhm-fv{color:var(--foreground,#fff);}
.xhm-fc.xhm-cur .xhm-fbar i{opacity:1;}
.xhm-fc.xhm-fhot .xhm-fv{color:var(--xhm-warn);}
.xhm-fc.xhm-fhot .xhm-fbar i{background:var(--xhm-warn);opacity:1;}

/* 显存主区：更大字号 + 92 高主图 + 网格线与时间轴 */
.xhm-hero{
  margin:0 0 11px;padding:11px 12px 9px;border-radius:10px;
  background:linear-gradient(180deg,color-mix(in srgb,var(--xhm-id-vram) 9%,transparent),color-mix(in srgb,var(--xhm-id-vram) 3%,transparent));
  border:1px solid color-mix(in srgb,var(--xhm-id-vram) 26%,var(--xhm-line));
}
.xhm-hero-top{display:flex;align-items:flex-end;justify-content:space-between;gap:10px;margin-bottom:7px;}
.xhm-hero-main{min-width:0;}
.xhm-hlab{display:flex;align-items:center;gap:5px;font-size:10.5px;font-weight:600;color:var(--xhm-mut);letter-spacing:.3px;}
.xhm-hlab i{width:6px;height:6px;border-radius:99px;background:var(--xhm-id-vram);box-shadow:0 0 6px color-mix(in srgb,var(--xhm-id-vram) 70%,transparent);flex:none;}
.xhm-big{font-size:28px;font-weight:720;letter-spacing:-.3px;line-height:1.15;color:var(--foreground,#f4f5f6);margin-top:2px;white-space:nowrap;}
.xhm-big small{font-size:12px;font-weight:500;color:var(--xhm-mut);letter-spacing:0;margin-left:3px;}
.xhm-sb{font-size:10.5px;color:var(--xhm-mut);margin-top:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.xhm-hero-hpct{flex:none;text-align:right;font-size:26px;font-weight:720;line-height:1;letter-spacing:-.2px;color:color-mix(in srgb,var(--xhm-id-vram) 80%,var(--foreground,#fff));}
.xhm-hero-hpct small{font-size:11px;font-weight:600;opacity:.75;margin-left:1px;}
.xhm-hero-hpct.xhm-hot{color:var(--xhm-warn);}
.xhm-chartbox{border-top:1px solid color-mix(in srgb,var(--xhm-id-vram) 22%,transparent);padding-top:6px;}
.xhm-crow{display:flex;align-items:baseline;justify-content:space-between;gap:8px;margin-bottom:1px;}
.xhm-cl{font-size:10px;font-weight:600;color:var(--xhm-mut);white-space:nowrap;}
.xhm-cr{font-size:9.5px;color:var(--xhm-mut);white-space:nowrap;}
.xhm-plot{display:flex;gap:6px;align-items:stretch;}
.xhm-yax{position:relative;flex:none;width:30px;height:92px;font-size:9px;line-height:1;color:var(--xhm-mut);font-variant-numeric:tabular-nums;}
.xhm-yax span{position:absolute;right:0;transform:translateY(-50%);white-space:nowrap;}
.xhm-plot .xhm-spark{flex:1 1 auto;width:auto;min-width:0;display:block;height:92px;}
.xhm-sp-grid{stroke:color-mix(in srgb,var(--foreground,#fff) 10%,transparent);stroke-width:1;stroke-dasharray:1 4;}
.xhm-sp-warn{stroke:#FFBE55;stroke-opacity:.8;stroke-width:1.2;stroke-dasharray:4 3;}
.xhm-sp-area{fill:url(#xhm-sp-grad);}
.xhm-sp-line{fill:none;stroke:var(--xhm-id-vram);stroke-width:2.1;stroke-linejoin:round;stroke-linecap:round;vector-effect:non-scaling-stroke;}
.xhm-sp-dot{fill:var(--foreground,#fff);stroke:var(--xhm-id-vram);stroke-width:2;}
.xhm-sp-dot.xhm-none{display:none;}
.xhm-sp-g0{stop-color:var(--xhm-id-vram);stop-opacity:.42;}
.xhm-sp-g1{stop-color:var(--xhm-id-vram);stop-opacity:.02;}
.xhm-xaxis{display:flex;justify-content:space-between;font-size:9px;color:var(--xhm-mut);margin-top:1px;padding:0 2px 0 36px;}

/* 四张迷你走势卡：内存 / CPU / GPU / 温度，各自身份色 + 近 60 秒曲线 + 峰值/细节 */
.xhm-tiles{display:flex;flex-wrap:wrap;gap:7px;margin:0 0 11px;}
.xhm-tile{--ti:var(--xhm-id-ram);flex:1 1 96px;min-width:0;box-sizing:border-box;padding:7px 8px 6px;border-radius:9px;background:color-mix(in srgb,var(--ti) 8%,transparent);border:1px solid color-mix(in srgb,var(--ti) 28%,var(--xhm-line));}
.xhm-t-ram{--ti:var(--xhm-id-ram);}
.xhm-t-cpu{--ti:var(--xhm-id-cpu);}
.xhm-t-gpu{--ti:var(--xhm-id-gpu);}
.xhm-t-temp{--ti:var(--xhm-id-temp);}
.xhm-tiles[hidden]{display:none!important;}
.xhm-thd{display:flex;align-items:center;gap:5px;}
.xhm-tdot{width:6px;height:6px;border-radius:99px;background:var(--ti);box-shadow:0 0 5px color-mix(in srgb,var(--ti) 60%,transparent);flex:none;}
.xhm-tl{font-size:10px;font-weight:600;color:var(--xhm-dim);letter-spacing:.3px;white-space:nowrap;}
.xhm-tv{margin-left:auto;font-size:14.5px;font-weight:700;color:var(--foreground,#fff);line-height:1.1;white-space:nowrap;}
.xhm-tv small{font-size:9px;font-weight:500;color:var(--xhm-mut);margin-left:1px;}
.xhm-tsp{display:block;width:100%;height:28px;margin:3px 0 2px;}
.xhm-twarn{stroke:#FFBE55;stroke-opacity:.65;stroke-width:1;stroke-dasharray:2 2;vector-effect:non-scaling-stroke;}
.xhm-tspa{fill:color-mix(in srgb,var(--ti) 22%,transparent);}
.xhm-tspl{fill:none;stroke:var(--ti);stroke-width:1.5;stroke-linejoin:round;stroke-linecap:round;vector-effect:non-scaling-stroke;}
.xhm-tspd{fill:var(--ti);}
.xhm-tspd.xhm-none{display:none;}
.xhm-tsub{font-size:9.5px;color:var(--xhm-mut);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}

/* 详情读数三栏（模仿任务管理器下部「详细信息」：标签灰、值白、每组标题带身份色） */
/* CPU 分核条（贴近任务管理器「CPU」页的每核小图）：每核一根细柱，按该核占用着色 */
.xhm-cores{margin:0 0 11px;padding:8px 10px 9px;border-radius:9px;background:color-mix(in srgb,var(--xhm-id-cpu) 6%,transparent);border:1px solid color-mix(in srgb,var(--xhm-id-cpu) 24%,var(--xhm-line));}
.xhm-cores[hidden]{display:none!important;}
.xhm-coh{display:flex;align-items:center;gap:5px;}
.xhm-cot{font-size:10px;font-weight:600;color:var(--xhm-dim);letter-spacing:.3px;white-space:nowrap;}
.xhm-cov{margin-left:auto;font-size:9.5px;color:var(--xhm-mut);white-space:nowrap;font-variant-numeric:tabular-nums;}
.xhm-cob{display:flex;align-items:flex-end;gap:3px;height:24px;margin-top:6px;}
.xhm-corb{flex:1 1 0;min-width:2px;border-radius:2px 2px 1px 1px;background:var(--xhm-id-cpu);height:8%;transition:height .35s cubic-bezier(.22,1,.36,1),opacity .25s ease,background-color .25s ease;}
.xhm-det{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;padding-top:10px;border-top:1px solid var(--xhm-line);}
.xhm-dgrp{--dg:var(--xhm-id-vram);min-width:0;}
.xhm-dgrp[data-g="ram"]{--dg:var(--xhm-id-ram);}
.xhm-dgrp[data-g="gpu"]{--dg:var(--xhm-id-gpu);}
.xhm-dgrp[hidden]{display:none!important;}
.xhm-dgh{display:flex;align-items:center;gap:5px;font-size:10px;font-weight:700;letter-spacing:.4px;color:color-mix(in srgb,var(--dg) 62%,var(--foreground,#fff));margin-bottom:3px;padding-bottom:4px;border-bottom:1px solid color-mix(in srgb,var(--dg) 26%,transparent);white-space:nowrap;}
.xhm-dgh i{width:5px;height:5px;border-radius:99px;background:var(--dg);flex:none;}
.xhm-drow{display:flex;align-items:baseline;justify-content:space-between;gap:6px;font-size:10px;line-height:1.75;}
.xhm-drow[hidden]{display:none!important;}
.xhm-drow span{color:var(--xhm-mut);white-space:nowrap;}
.xhm-drow b{font-weight:600;color:var(--xhm-dim);white-space:nowrap;font-variant-numeric:tabular-nums;}
/* 磁盘分区（2026-12-23 强化动态效果）：大号读/写读数 + 近 60 秒读写双线曲线 + 各固定盘剩余空间条；仅剩余 <10% 变橙 */
.xhm-disks{--dg:var(--xhm-id-vmem);--dkr:var(--xhm-id-ram);--dkw:var(--xhm-id-vmem);margin-top:10px;padding:8px 10px 9px;border-radius:9px;background:color-mix(in srgb,var(--xhm-id-vmem) 6%,transparent);border:1px solid color-mix(in srgb,var(--xhm-id-vmem) 24%,var(--xhm-line));}
.xhm-disks[hidden]{display:none!important;}
.xhm-dkh{display:flex;align-items:center;gap:5px;}
.xhm-dkh i{width:5px;height:5px;border-radius:99px;background:var(--dg);flex:none;}
.xhm-dkt{font-size:10px;font-weight:700;letter-spacing:.4px;color:color-mix(in srgb,var(--dg) 62%,var(--foreground,#fff));white-space:nowrap;}
.xhm-dki{margin-left:auto;font-size:9.5px;color:var(--xhm-mut);white-space:nowrap;font-variant-numeric:tabular-nums;}
.xhm-dkbig{display:flex;gap:8px;margin-top:8px;}
.xhm-dkb{--c:var(--dkr);flex:1 1 0;min-width:0;display:flex;align-items:baseline;gap:5px;padding:6px 9px;border-radius:8px;background:color-mix(in srgb,var(--c) 8%,transparent);border:1px solid color-mix(in srgb,var(--c) 24%,transparent);}
.xhm-dk-bw{--c:var(--dkw);}
.xhm-dklb{flex:none;font-size:9.5px;font-weight:600;color:color-mix(in srgb,var(--c) 72%,var(--foreground,#fff));}
.xhm-dkn{margin-left:auto;font-size:17px;font-weight:700;line-height:1;color:var(--foreground,#fff);font-variant-numeric:tabular-nums;}
.xhm-dku{flex:none;font-size:9px;color:var(--xhm-mut);font-weight:600;}
.xhm-dkchart{margin-top:8px;}
.xhm-dksvg{display:block;width:100%;height:62px;}
.xhm-dkg{stroke:color-mix(in srgb,var(--foreground,#fff) 10%,transparent);stroke-width:1;vector-effect:non-scaling-stroke;}
.xhm-dk-lr,.xhm-dk-lw{fill:none;stroke-width:1.6;stroke-linejoin:round;stroke-linecap:round;vector-effect:non-scaling-stroke;}
.xhm-dk-lr{stroke:var(--dkr);}
.xhm-dk-lw{stroke:var(--dkw);}
.xhm-dk-dr{fill:var(--dkr);}
.xhm-dk-dw{fill:var(--dkw);}
.xhm-dk-dr.xhm-none,.xhm-dk-dw.xhm-none{display:none;}
.xhm-dxaxis{display:flex;justify-content:space-between;margin-top:2px;font-size:9px;color:var(--xhm-mut);}
.xhm-dkl{margin-top:7px;padding-top:7px;border-top:1px solid color-mix(in srgb,var(--dg) 18%,var(--xhm-line));display:flex;flex-direction:column;gap:5px;}
.xhm-dkl[hidden]{display:none!important;}
.xhm-dkrow{display:flex;align-items:center;gap:7px;font-size:10px;line-height:1.4;}
.xhm-dkdev{flex:none;min-width:20px;font-weight:700;color:var(--xhm-dim);font-variant-numeric:tabular-nums;}
.xhm-dkbar{flex:1 1 auto;min-width:30px;height:6px;border-radius:99px;background:color-mix(in srgb,var(--foreground,#fff) 9%,transparent);overflow:hidden;}
.xhm-dkbar i{display:block;height:100%;width:0;border-radius:inherit;background:linear-gradient(90deg,color-mix(in srgb,var(--dg) 74%,transparent),color-mix(in srgb,var(--dg) 96%,transparent));transition:width .5s cubic-bezier(.22,1,.36,1);}
.xhm-dkval{flex:none;font-size:9.5px;color:var(--xhm-mut);white-space:nowrap;font-variant-numeric:tabular-nums;}
.xhm-dkrow.xhm-dkwarn .xhm-dkbar i{background:linear-gradient(90deg,color-mix(in srgb,#FFBE55 78%,transparent),#FFBE55);}
.xhm-dkrow.xhm-dkwarn .xhm-dkval{color:#FFBE55;font-weight:600;}
.xhm-cft{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:10px;padding-top:9px;border-top:1px solid var(--xhm-line);font-size:10px;color:var(--xhm-mut);}
.xhm-cftl{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.xhm-age{flex:none;font-size:9.5px;color:var(--xhm-mut);white-space:nowrap;font-variant-numeric:tabular-nums;}
.xhm-age.xhm-age-stale{color:#FFBE55;font-weight:600;}
@media (prefers-reduced-motion:reduce){
  .xhm-pill,.xhm-float,.xhm-fill{transition:none!important;}
  .xhm-pill.xhm-run .xhm-unit-vram .xhm-fill,.xhm-float.xhm-run .xhm-unit-vram .xhm-fill{animation:none!important;}
  .xhm-pill .xhm-unit.xhm-hot .xhm-fill,.xhm-float .xhm-unit.xhm-hot .xhm-fill{animation:none!important;}
  .xhm-pill.xhm-run::after,.xhm-float.xhm-run::after{animation:none!important;opacity:0!important;}
  .xhm-unit,.xhm-unit::after,.xhm-unit.xhm-warn,.xhm-unit.xhm-hot,.xhm-unit.xhm-crit{animation:none!important;}
  .xhm-unit.xhm-warn::after{opacity:.85!important;}
  .xhm-pop.xhm-show{animation:none!important;}
}
`;
