// 框选布局 XiaoHei - one stylesheet for the node face AND the big view.
//
// The CSS below is a JS template literal: NO backticks and NO double-slash
// comments inside it (a backtick ends the literal and blanks the whole node;
// a double-slash line silently eats the next rule - convention #35).
// Use /* */ comments only, and run node --check after editing.

import { pixAsset } from "../shared/api_url.mjs";
import { ACC, ACC_HOVER } from "../shared/node_settings.mjs";

const CSS_ID = "xh-lyb-css";

export function injectCSS() {
  if (document.getElementById(CSS_ID)) return;
  const gear = pixAsset("icons/note/gear.svg");
  const s = document.createElement("style");
  s.id = CSS_ID;
  s.textContent = `
/* the DOM widget root: fills its row, never sizes itself (nodes2-preview-fill #4) */
.xh-lyb-root{position:relative;flex:1 1 0;min-height:0;box-sizing:border-box;}
/* the layout lives on an INNER layer: ComfyUI sets the root's display itself (fill #37) */
.xh-lyb-inner{position:absolute;inset:0;display:flex;flex-direction:column;gap:6px;padding:6px 8px 8px;
  box-sizing:border-box;overflow:hidden;font:12px "Segoe UI",system-ui,sans-serif;color:#ddd;}
.xh-lyb-bar{display:flex;align-items:center;gap:4px;flex:0 0 auto;min-width:0;}
.xh-lyb-grow{flex:1 1 auto;min-width:4px;}
.xh-lyb-chip{height:22px;line-height:20px;padding:0 8px;border-radius:11px;border:1px solid rgba(255,255,255,.14);
  background:rgba(255,255,255,.05);color:#bbb;font-size:11px;white-space:nowrap;flex:0 0 auto;box-sizing:border-box;
  cursor:default;user-select:none;}
.xh-lyb-chip.warn{color:#ffd27a;border-color:rgba(255,210,122,.4);}
.xh-lyb-btn{width:28px;height:26px;padding:0;border-radius:5px;background:#1d1d1d;border:1px solid #444;color:#aaa;
  display:inline-flex;align-items:center;justify-content:center;cursor:pointer;flex:0 0 auto;box-sizing:border-box;}
.xh-lyb-btn:hover{border-color:${ACC};color:#ddd;}
.xh-lyb-btn:disabled,.xh-lyb-btn:disabled:hover{opacity:.35;cursor:default;border-color:#444;color:#aaa;}
.xh-lyb-btn svg{width:16px;height:16px;display:block;}
.xh-lyb-gear::before{content:"";display:block;width:15px;height:15px;background:currentColor;
  -webkit-mask:url("${gear}") center/contain no-repeat;mask:url("${gear}") center/contain no-repeat;}
/* A-workbench: one horizontal row. The canvas keeps the left; the layer rail
   keeps a fixed slice so long text wraps instead of hiding off-screen. */
.xh-lyb-work{flex:1 1 auto;min-height:0;min-width:0;display:flex;align-items:stretch;gap:6px;}
.xh-lyb-stage{position:relative;flex:1 1 0;min-width:0;min-height:120px;border-radius:6px;overflow:hidden;background:#151515;
  border:1px solid #2c2c2c;cursor:crosshair;touch-action:none;user-select:none;}
.xh-lyb-side{flex:0 0 152px;width:152px;min-width:0;box-sizing:border-box;
  border:1px solid #2c2c2c;border-radius:6px;background:#181818;padding:6px;
  display:flex;flex-direction:column;gap:5px;overflow:hidden;}
.xh-lyb-side-head{flex:0 0 auto;height:16px;line-height:16px;color:#8a8a8a;font-size:11px;white-space:nowrap;}
.xh-lyb-side .xh-lyb-list{flex:1 1 auto;min-height:0;max-height:none;overflow-y:auto;padding-right:2px;}
/* the list may shrink to ONE row and scroll (sketch.md #10): a list that gives
   way beats the whole body spilling out of the node */
.xh-lyb-list{flex:0 1 auto;display:flex;flex-direction:column;gap:4px;max-height:108px;overflow-y:auto;min-height:24px;}
.xh-lyb-row{display:flex;align-items:flex-start;gap:5px;flex:0 0 auto;min-height:24px;border-radius:5px;padding:2px;}
.xh-lyb-row .xh-lyb-badge,.xh-lyb-row .xh-lyb-kind,.xh-lyb-row .xh-lyb-del{margin-top:1px;}
.xh-lyb-row.sel{background:rgba(255,255,255,.06);}
.xh-lyb-badge{width:20px;height:20px;border-radius:50%;font-size:11px;font-weight:700;display:inline-flex;
  align-items:center;justify-content:center;flex:0 0 auto;user-select:none;}
.xh-lyb-kind{height:22px;width:40px;padding:0;border-radius:4px;background:#1d1d1d;border:1px solid #444;color:#aaa;
  font:11px "Segoe UI",sans-serif;cursor:pointer;flex:0 0 auto;box-sizing:border-box;}
.xh-lyb-kind:hover{border-color:${ACC};color:#ddd;}
.xh-lyb-kind.text{background:${ACC};border-color:${ACC};color:#fff;}
.xh-lyb-kind.text:hover{background:${ACC_HOVER};border-color:${ACC_HOVER};}
.xh-lyb-desc,.xh-lyb-words{min-width:0;min-height:24px;height:24px;box-sizing:border-box;background:#1d1d1d;color:#e0e0e0;
  border:1px solid #333;border-radius:4px;padding:3px 7px;font:12px/18px "Segoe UI",sans-serif;outline:none;
  resize:none;overflow:hidden;overflow-wrap:anywhere;word-break:break-word;white-space:pre-wrap;}
.xh-lyb-desc{flex:1 1 auto;}
.xh-lyb-words{flex:0 1 38%;}
.xh-lyb-desc:focus,.xh-lyb-words:focus{border-color:${ACC};}
.xh-lyb-mini{width:22px;height:22px;padding:0;border-radius:4px;background:none;border:1px solid transparent;color:#999;
  display:inline-flex;align-items:center;justify-content:center;cursor:pointer;flex:0 0 auto;}
.xh-lyb-mini:hover{border-color:${ACC};color:#ddd;}
.xh-lyb-mini:disabled,.xh-lyb-mini:disabled:hover{opacity:.3;cursor:default;border-color:transparent;}
.xh-lyb-mini svg{width:14px;height:14px;display:block;}
.xh-lyb-del{background:none;border:none;color:#888;cursor:pointer;font-size:16px;line-height:1;padding:0 3px;flex:0 0 auto;}
.xh-lyb-del:hover{color:${ACC};}
/* A-rail rows: badge / type / delete on line one; both fields full width
   underneath, so a long Chinese sentence has the whole rail to wrap in. */
.xh-lyb-side .xh-lyb-row{flex-wrap:wrap;row-gap:4px;padding:5px 4px;border:1px solid #2c2c2c;border-radius:5px;align-items:center;}
.xh-lyb-side .xh-lyb-row.sel{border-color:${ACC};background:rgba(255,255,255,.04);}
.xh-lyb-side .xh-lyb-row .xh-lyb-words,
.xh-lyb-side .xh-lyb-row .xh-lyb-desc{flex:0 0 100%;width:100%;order:1;}
.xh-lyb-side .xh-lyb-row .xh-lyb-del{margin-left:auto;}
.xh-lyb-hint{color:#8a8a8a;font-size:12px;min-height:24px;display:flex;align-items:center;flex:0 0 auto;line-height:1.3;}
.xh-lyb-foot{flex:0 0 auto;height:16px;line-height:16px;color:#8a8a8a;font-size:11px;white-space:nowrap;overflow:hidden;
  text-overflow:ellipsis;user-select:none;}
.xh-lyb-foot b{color:#c8c8c8;font-weight:600;}

/* ---- the big view ---- */
.xh-lyb-big{position:fixed;inset:0;z-index:10000;background:rgba(8,8,8,.88);display:flex;align-items:stretch;
  justify-content:center;padding:18px;box-sizing:border-box;font:12px "Segoe UI",system-ui,sans-serif;color:#ddd;outline:none;}
.xh-lyb-bpanel{flex:1 1 auto;max-width:1680px;display:flex;flex-direction:column;background:#1a1a1a;
  border:1px solid #3a3a3a;border-radius:10px;overflow:hidden;box-shadow:0 12px 40px rgba(0,0,0,.6);min-width:0;}
.xh-lyb-bhead{height:44px;display:flex;align-items:center;gap:12px;padding:0 12px 0 14px;background:#202020;
  border-bottom:1px solid #2c2c2c;flex:0 0 auto;}
.xh-lyb-btitle{font-weight:600;font-size:13px;white-space:nowrap;}
.xh-lyb-bhint{color:#8a8a8a;font-size:11.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;}
.xh-lyb-done{height:28px;padding:0 18px;border-radius:5px;border:1px solid ${ACC};background:${ACC};color:#fff;
  font:12px "Segoe UI",sans-serif;cursor:pointer;flex:0 0 auto;}
.xh-lyb-done:hover{background:${ACC_HOVER};border-color:${ACC_HOVER};}
.xh-lyb-bmain{flex:1 1 auto;min-height:0;display:grid;grid-template-columns:52px minmax(0,1fr) 380px;}
.xh-lyb-brail{background:#1c1c1c;border-right:1px solid #2a2a2a;display:flex;flex-direction:column;align-items:center;
  gap:6px;padding:10px 0;}
.xh-lyb-brail .xh-lyb-btn{width:34px;height:32px;}
.xh-lyb-bcenter{min-width:0;min-height:0;padding:14px;display:flex;flex-direction:column;gap:8px;}
.xh-lyb-bcenter .xh-lyb-stage{flex:1 1 auto;min-height:0;}
.xh-lyb-bside{background:#1c1c1c;border-left:1px solid #2a2a2a;padding:12px;display:flex;flex-direction:column;
  gap:10px;min-height:0;overflow-y:auto;}
.xh-lyb-bside h4{margin:2px 0 0;font-size:11px;color:#999;text-transform:uppercase;letter-spacing:.6px;font-weight:600;}
.xh-lyb-bside .xh-lyb-list{max-height:none;flex:0 0 auto;gap:8px;}
/* a big-view row: the controls on one line, the description box under them */
.xh-lyb-row.big{flex-wrap:wrap;row-gap:6px;padding:6px;border:1px solid #2c2c2c;border-radius:6px;}
.xh-lyb-row.big.sel{border-color:rgba(255,255,255,.18);}
.xh-lyb-row.big .xh-lyb-words{flex:1 1 0;}
.xh-lyb-tag{flex:1 1 auto;min-width:0;color:#8a8a8a;font:11px Consolas,monospace;user-select:all;}
.xh-lyb-area{flex:0 0 100%;width:100%;min-height:44px;resize:none;overflow:hidden;line-height:1.4;padding:5px 7px;}
.xh-lyb-bside .xh-lyb-foot{white-space:normal;height:auto;line-height:1.45;}
@media (max-width:900px){ .xh-lyb-bmain{grid-template-columns:48px minmax(0,1fr) 290px;} }
`;
  document.head.appendChild(s);
}
