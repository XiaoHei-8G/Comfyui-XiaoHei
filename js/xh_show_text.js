// XiaoHei-预览任意（XHShowText）· 自绘预览面板（2026-12-18 起彻底脱离官方 textPreviewWidgets）
//
// 历史：
//   · 2026-11-14 按用户要求 1:1 复刻官方 PreviewAny：前端直接调官方公开 API
//     `window.comfyAPI.textPreviewWidgets.addTextPreviewWidgets` 借官方 WidgetTextPreview
//     组件画预览框（preview_text / preview_mode 两个官方 widget）。
//   · 2026-12-18 官方新版前端删了 `updateTextPreviewWidgets` ⇒ 预览框空白（已兜底写过 value）。
//   · 2026-12-18 用户拍板「不想受官方控制，像标签提示词节点那样脱离官方」：
//     预览面板改成**整块自绘 DOM widget**，一行不碰官方 textPreviewWidgets（add/update/toPreviewText
//     全不用、preview_text / preview_mode 两个官方 widget 也不再创建）。
//
// 自绘面板（家族 DOM 控件规范：胶囊槽 + 主题变量 + 家族图标库 + serialize:false 防串位）：
//   · 内容区（.xh-pv-view）：纯文本只读 textarea / Markdown 排版（自写安全渲染，全量转义后再套语法）
//     两档切换；空态有提示（没跑过 / 输出为空 两种文案）；长文本在框内滚动，不撑高节点。
//   · 右上角悬浮三键（hover / focus-within 才显示）：复制 / 下载 .txt / 放大（全屏弹窗阅读）。
//   · 底栏胶囊槽（.xh-pv-bar）：`纯文本 | Markdown 排版` 分段 + 常驻「复制内容」按钮 + 字数·行数统计。
//   · 放大弹窗（单例挂 body）：标题 + 统计 + 复制 / 下载 / 关闭；Esc / 点遮罩关闭；
//     渲染模式跟随节点的当前视图模式；执行刷新时若开着同步重画。
//
// 数据流（与官方 PreviewAny 同一套 ComfyUI 输出通道，不是官方预览组件）：
//   · 后端 show_text.py 返回 {"ui": {"text": (value,)}, "result": (value,)}（未动）。
//   · nodeType.prototype.onExecuted(message) → 取 message.text → 写面板。
//   · 扩展 onNodeOutputsUpdated(outputs)（重开工作流 / 从历史恢复）→ 按节点 id 写面板。
//
// 铁律：只改 label / title 不改 name；DOM 控件一律 serialize:false；事件拦截只用冒泡，绝不用捕获；
//       全部颜色走主题变量（--foreground / --secondary / --border / --muted-foreground / --xh-primary /
//       --xh-surface / --xh-text / --xh-sub / --xh-border）；图案走家族图标库 xhIconHTML(中文语义名)。

import { ensureLangBridge, onLangChanged, currentLang, xhIconHTML } from "./xh_ui_kit.js";

const { app } = window.comfyAPI.app;

ensureLangBridge();

const NODE_TYPE = "XHShowText";
const STYLE_ID = "xh-pv-css";
const W_UI = "xh_show_ui";
const PV_MIN_H = 132;

// ── 中/EN 文案（节点标题 / 端口 / 面板与弹窗 UI）──────────────────────────
const XH_I18N = {
    zh: {
        nodes: { XHShowText: "预览任意 XiaoHei" },
        ui: {
            slotSource: "源",
            slotOutput: "字符串",
            modeText: "纯文本",
            modeMd: "Markdown 排版",
            tipModeText: "以纯文本显示（原文，可自由选中复制）",
            tipModeMd: "按 Markdown 排版显示",
            copy: "复制内容",
            tipCopy: "复制预览框里的全部文字",
            copied: "已复制 {n} 字",
            copyFail: "复制失败，请手动选中文字",
            dlShort: "下载",
            tipDownload: "下载为 .txt 文件",
            dlOk: "已下载 .txt（{n} 字）",
            dlFail: "下载失败",
            tipZoom: "放大查看（全屏阅读）",
            emptyInit: "运行一次后，在这里显示输出内容",
            emptyOut: "这次输出是空的",
            statsZero: "0 字 · 0 行",
            stats: "{c} 字 · {l} 行",
            modalTitle: "预览内容 · 节点 #{id}",
            close: "关闭",
            tipClose: "关闭（Esc）",
            keyPlaceholder: "预览内容",
        },
    },
    en: {
        nodes: { XHShowText: "Preview as Text XiaoHei" },
        ui: {
            slotSource: "source",
            slotOutput: "STRING",
            modeText: "Plain text",
            modeMd: "Markdown",
            tipModeText: "Show as plain text (raw, selectable)",
            tipModeMd: "Render as Markdown",
            copy: "Copy",
            tipCopy: "Copy all text in the preview",
            copied: "Copied {n} chars",
            copyFail: "Copy failed - select and copy manually",
            dlShort: "Download",
            tipDownload: "Download as a .txt file",
            dlOk: "Downloaded .txt ({n} chars)",
            dlFail: "Download failed",
            tipZoom: "Expand to full view",
            emptyInit: "Run once to show the output here",
            emptyOut: "This output is empty",
            statsZero: "0 chars · 0 lines",
            stats: "{c} chars · {l} lines",
            modalTitle: "Preview · Node #{id}",
            close: "Close",
            tipClose: "Close (Esc)",
            keyPlaceholder: "Preview content",
        },
    },
};

function uiText(lang) {
    return (XH_I18N[lang] || XH_I18N.zh).ui;
}

/** 与官方 toPreviewText 同口径：数组按空行拼、null 变空串、其它 String() */
function xhToPreviewText(v) {
    if (v == null) return "";
    if (Array.isArray(v)) return v.filter((x) => x != null).join("\n\n");
    return String(v);
}

// ── 样式（主题变量 + 胶囊槽；质感主题 .bg-node button 皮肤用强选择器拉回）─────
function xhInjectStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const st = document.createElement("style");
    st.id = STYLE_ID;
    const kIn = 'html[data-xh-tex] .lg-node[data-xh-family] .bg-node .xh-pv-root button.xh-pv-key';
    const kMd = 'html[data-xh-tex] .xh-pv-modal button.xh-pv-key';
    //  带后缀的强选择器必须逐个展开：写成 `${keyStrong}${suffix}` 只会把后缀黏在最后一项上，
    //  前一项没了后缀 = 命中所有按钮（2026-12-18 实测：全部键变激活粉底）。
    const ks = (suffix) => kIn + suffix + ', ' + kMd + suffix;
    st.textContent = `
.xh-pv-root{display:flex!important;flex-direction:column;gap:4px;width:100%;height:100%;min-height:0;box-sizing:border-box;padding:0;font-family:var(--font-sans,ui-sans-serif,system-ui,"Segoe UI",sans-serif);color:var(--foreground,#fff);}
.xh-pv-root [hidden],.xh-pv-modal [hidden]{display:none!important;}
.xh-pv-view{position:relative;flex:1 1 auto;min-height:64px;display:block;box-sizing:border-box;background-color:var(--secondary,#262729);border:1px solid color-mix(in srgb,var(--border,#494a50) 68%,transparent);border-radius:10px;overflow:hidden;}
.xh-pv-text{position:absolute;inset:0;width:100%;min-width:0;min-height:0;height:100%;margin:0;padding:7px 8px;box-sizing:border-box;border:0!important;outline:0!important;background-color:transparent!important;background-image:none!important;box-shadow:none!important;color:var(--foreground,#fff)!important;font-family:inherit!important;font-size:12px!important;line-height:1.55!important;resize:none!important;overflow:auto;white-space:pre-wrap;word-break:break-word;user-select:text!important;-webkit-user-select:text!important;cursor:text;border-radius:0!important;}
.xh-pv-text:focus{box-shadow:none!important;outline:0!important;}
.xh-pv-md{position:absolute;inset:0;min-width:0;min-height:0;overflow:auto;padding:7px 10px;box-sizing:border-box;font-size:12px;line-height:1.6;color:var(--xh-md-fg,var(--foreground,#fff));user-select:text;-webkit-user-select:text;word-break:break-word;}
.xh-pv-view .xh-pv-md{--xh-md-fg:var(--foreground,#fff);}
.xh-pv-modal .xh-pv-md{--xh-md-fg:var(--xh-text,#e8e8e8);font-size:13px;line-height:1.7;padding:12px 16px;}
.xh-pv-md>*:first-child{margin-top:0;}
.xh-pv-md>*:last-child{margin-bottom:0;}
.xh-pv-md p{margin:0 0 7px;}
.xh-pv-md h1,.xh-pv-md h2,.xh-pv-md h3,.xh-pv-md h4,.xh-pv-md h5,.xh-pv-md h6{margin:10px 0 5px;font-weight:700;line-height:1.3;}
.xh-pv-md h1{font-size:17px;}
.xh-pv-md h2{font-size:15px;}
.xh-pv-md h3{font-size:13.5px;}
.xh-pv-md h4,.xh-pv-md h5,.xh-pv-md h6{font-size:12.5px;}
.xh-pv-md ul,.xh-pv-md ol{margin:4px 0 7px;padding-left:18px;}
.xh-pv-md li{margin:1px 0;}
.xh-pv-md blockquote{margin:6px 0;padding:2px 0 2px 9px;border-left:2px solid color-mix(in srgb,var(--xh-primary,#E8A33C) 55%,transparent);color:var(--muted-foreground,#8a8a8a);}
.xh-pv-modal .xh-pv-md blockquote{color:var(--xh-sub,#8a8a8a);}
.xh-pv-md code{padding:1px 4px;border-radius:4px;background-color:color-mix(in srgb,var(--xh-md-fg,var(--foreground,#fff)) 10%,transparent);font-family:inherit;font-size:.92em;}
.xh-pv-md pre{margin:6px 0;padding:7px 9px;border-radius:7px;background-color:color-mix(in srgb,var(--xh-md-fg,var(--foreground,#fff)) 8%,transparent);overflow:auto;}
.xh-pv-md pre code{padding:0;background-color:transparent;font-size:11.5px;line-height:1.55;}
.xh-pv-md a{color:var(--xh-primary,#E8A33C);text-decoration:underline;}
.xh-pv-md hr{border:0;border-top:1px solid color-mix(in srgb,var(--xh-md-fg,var(--foreground,#fff)) 18%,transparent);margin:8px 0;}
.xh-pv-empty{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:6px;padding:8px 12px;box-sizing:border-box;color:var(--muted-foreground,#8a8a8a);font-size:11.5px;line-height:1.5;text-align:center;pointer-events:none;user-select:none;}
.xh-pv-empty-ico{display:inline-flex;flex:0 0 auto;line-height:0;opacity:.8;}
.xh-pv-float{position:absolute;top:4px;right:4px;display:flex;gap:2px;padding:2px;border-radius:8px;background-color:color-mix(in srgb,var(--secondary,#262729) 90%,transparent);opacity:0;transition:opacity .15s;pointer-events:none;}
.xh-pv-view:hover .xh-pv-float,.xh-pv-view:focus-within .xh-pv-float{opacity:1;pointer-events:auto;}
.xh-pv-bar{display:flex;align-items:center;gap:4px;width:100%;min-width:0;height:26px;flex:0 0 auto;box-sizing:border-box;}
.xh-pv-mode{display:flex;align-items:center;gap:2px;height:26px;padding:1px 3px;box-sizing:border-box;flex:0 1 auto;min-width:0;background-color:var(--secondary,#262729);border:1px solid color-mix(in srgb,var(--border,#494a50) 68%,transparent);border-radius:10px;}
.xh-pv-key,${kIn},${kMd}{display:inline-flex!important;align-items:center!important;justify-content:center!important;gap:4px!important;height:22px!important;min-height:0!important;min-width:24px!important;box-sizing:border-box!important;margin:0!important;padding:0 6px!important;flex:0 0 auto;border:1px solid transparent!important;border-radius:7px!important;background-color:transparent!important;background-image:none!important;color:var(--muted-foreground,#8a8a8a)!important;font-family:inherit!important;font-size:11px!important;font-weight:600!important;line-height:1!important;letter-spacing:0!important;text-transform:none!important;text-shadow:none!important;box-shadow:none!important;filter:none!important;transform:none!important;outline:0!important;white-space:nowrap!important;cursor:pointer!important;appearance:none!important;-webkit-appearance:none!important;transition:background-color .15s,color .15s,transform .08s!important;}
.xh-pv-key:hover:not(:disabled),${ks(':hover:not(:disabled)')}{background-color:color-mix(in srgb,var(--foreground,#fff) 7%,transparent)!important;color:var(--foreground,#fff)!important;}
.xh-pv-key:active:not(:disabled),${ks(':active:not(:disabled)')}{transform:scale(.93)!important;}
.xh-pv-key:disabled,${ks(':disabled')}{opacity:.38!important;cursor:not-allowed!important;}
.xh-pv-key.is-ok,${ks('.is-ok')}{color:var(--xh-primary,#E8A33C)!important;}
.xh-pv-key.is-bad,${ks('.is-bad')}{color:#F09595!important;}
.xh-pv-seg{flex:0 1 auto!important;min-width:0!important;padding:0 6px!important;overflow:hidden!important;text-overflow:ellipsis!important;}
.xh-pv-seg.is-on,${ks('.xh-pv-seg.is-on')}{background-color:color-mix(in srgb,var(--xh-primary,#E8A33C) 16%,transparent)!important;color:var(--xh-primary,#E8A33C)!important;box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--xh-primary,#E8A33C) 38%,transparent)!important;}
.xh-pv-seg.is-on:hover:not(:disabled),${ks('.xh-pv-seg.is-on:hover:not(:disabled)')}{background-color:color-mix(in srgb,var(--xh-primary,#E8A33C) 18%,transparent)!important;color:var(--xh-primary,#E8A33C)!important;}
.xh-pv-fbtn{width:24px!important;min-width:24px!important;padding:0!important;}
.xh-pv-ico{display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;line-height:0;}
.xh-pv-ico .xh-icon-mask,.xh-pv-fbtn .xh-icon-mask{display:inline-block;flex:0 0 auto;}
.xh-pv-copybtn{flex:0 0 auto!important;}
.xh-pv-copylbl{display:inline-block;line-height:1;}
.xh-pv-stats{flex:1 1 auto;min-width:0;text-align:right;font-size:10px;line-height:1;font-weight:600;color:var(--muted-foreground,#8a8a8a);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums;user-select:none;}
.xh-pv-modal{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:24px;box-sizing:border-box;background-color:rgba(0,0,0,.55);font-family:var(--font-sans,ui-sans-serif,system-ui,"Segoe UI",sans-serif);}
.xh-pv-modal[hidden]{display:none!important;}
.xh-pv-modal-card{display:flex;flex-direction:column;width:min(860px,100%);height:min(78vh,100%);max-height:100%;box-sizing:border-box;background-color:var(--xh-surface,#1c1c1c);color:var(--xh-text,#e8e8e8);border:1px solid var(--xh-border,#333);border-radius:12px;box-shadow:0 24px 64px rgba(0,0,0,.55);overflow:hidden;}
.xh-pv-modal-head{display:flex;align-items:center;gap:6px;height:40px;padding:0 8px 0 14px;flex:0 0 auto;border-bottom:1px solid color-mix(in srgb,var(--xh-border,#333) 76%,transparent);}
.xh-pv-modal-title{flex:1 1 auto;min-width:0;font-size:12.5px;font-weight:700;color:var(--xh-primary,#E8A33C);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.xh-pv-modal-stats{flex:0 0 auto;font-size:10.5px;font-weight:600;color:var(--xh-sub,#8a8a8a);font-variant-numeric:tabular-nums;white-space:nowrap;margin-right:4px;}
.xh-pv-modal .xh-pv-key{height:24px!important;}
.xh-pv-modal-body{position:relative;flex:1 1 auto;min-height:0;display:flex;background-color:var(--xh-surface,#1c1c1c);}
.xh-pv-modal-text{flex:1 1 auto;width:100%;min-width:0;min-height:0;margin:0;padding:12px 14px;box-sizing:border-box;border:0!important;outline:0!important;background-color:transparent!important;background-image:none!important;box-shadow:none!important;color:var(--xh-text,#e8e8e8)!important;font-family:inherit!important;font-size:13px!important;line-height:1.65!important;resize:none!important;overflow:auto;white-space:pre-wrap;word-break:break-word;user-select:text!important;-webkit-user-select:text!important;border-radius:0!important;}
`;
    document.head.appendChild(st);
}

// ── Markdown（自写轻量安全渲染：全文转义后再套语法，不引入任何官方模块/第三方库）──
function xhEscHtml(s) {
    return String(s == null ? "" : s)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

/** 行内：`code` / **bold** / __bold__ / *em* / ~~del~~ / [text](http/https/mailto)。入参必须已转义。 */
function xhMdInline(escapedLine) {
    let out = escapedLine;
    const codes = [];
    out = out.replace(/`([^`\n]+)`/g, (m, c) => {
        codes.push("<code>" + c + "</code>");
        return "\u0000C" + (codes.length - 1) + "\u0000";
    });
    out = out.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
    out = out.replace(/__([^_\n]+)__/g, "<strong>$1</strong>");
    out = out.replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
    out = out.replace(/~~([^~\n]+)~~/g, "<del>$1</del>");
    out = out.replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    out = out.replace(/\u0000C(\d+)\u0000/g, (m, i) => codes[Number(i)] || "");
    return out;
}

/** 块级：围栏代码 / 标题 / 分隔线 / 引用 / 列表 / 段落（段落内换行保留为 <br>）。 */
function xhMdToHtml(src) {
    const lines = String(src == null ? "" : src).replace(/\r\n?/g, "\n").split("\n");
    const html = [];
    const para = [];
    const flushPara = () => {
        if (!para.length) return;
        html.push("<p>" + para.map(xhMdInline).join("<br>") + "</p>");
        para.length = 0;
    };
    let i = 0;
    while (i < lines.length) {
        const raw = lines[i];
        const t = raw.trim();
        if (/^```/.test(t)) {
            flushPara();
            const buf = [];
            i++;
            while (i < lines.length && !/^```\s*$/.test(lines[i].trim())) { buf.push(lines[i]); i++; }
            if (i < lines.length) i++;
            html.push("<pre><code>" + xhEscHtml(buf.join("\n")) + "</code></pre>");
            continue;
        }
        if (!t) { flushPara(); i++; continue; }
        const hm = raw.match(/^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/);
        if (hm) {
            flushPara();
            const lv = hm[1].length;
            html.push("<h" + lv + ">" + xhMdInline(xhEscHtml(hm[2])) + "</h" + lv + ">");
            i++;
            continue;
        }
        if (/^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/.test(raw)) {
            flushPara();
            html.push("<hr>");
            i++;
            continue;
        }
        if (/^\s{0,3}>\s?/.test(raw)) {
            flushPara();
            const q = [];
            while (i < lines.length && /^\s{0,3}>\s?/.test(lines[i])) {
                q.push(lines[i].replace(/^\s{0,3}>\s?/, ""));
                i++;
            }
            html.push("<blockquote>" + xhMdToHtml(q.join("\n")) + "</blockquote>");
            continue;
        }
        if (/^\s{0,3}([-*+]|\d+[.)])\s+/.test(raw)) {
            flushPara();
            const ordered = /^\s{0,3}\d+[.)]\s+/.test(raw);
            const re = ordered ? /^\s{0,3}\d+[.)]\s+/ : /^\s{0,3}[-*+]\s+/;
            const items = [];
            while (i < lines.length && re.test(lines[i])) { items.push(lines[i].replace(re, "")); i++; }
            const tag = ordered ? "ol" : "ul";
            html.push("<" + tag + ">" + items.map((it) => "<li>" + xhMdInline(xhEscHtml(it)) + "</li>").join("") + "</" + tag + ">");
            continue;
        }
        para.push(xhEscHtml(raw));
        i++;
    }
    flushPara();
    return html.join("\n");
}

// ── 剪贴板 / 下载 ───────────────────────────────────────────────────────
async function xhCopyText(text) {
    try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
            await navigator.clipboard.writeText(text);
            return true;
        }
    } catch (e) {}
    try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.cssText = "position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;pointer-events:none";
        (document.body || document.documentElement).appendChild(ta);
        ta.focus();
        ta.select();
        let ok = false;
        try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
        ta.remove();
        return !!ok;
    } catch (e) { return false; }
}

function xhPad2(n) { return String(n).padStart(2, "0"); }

function xhDownloadText(text, node) {
    try {
        const d = new Date();
        const stamp = "" + d.getFullYear() + xhPad2(d.getMonth() + 1) + xhPad2(d.getDate()) + "-" + xhPad2(d.getHours()) + xhPad2(d.getMinutes()) + xhPad2(d.getSeconds());
        const name = "preview_" + String(node && node.id != null ? node.id : "node") + "_" + stamp + ".txt";
        const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = name;
        a.style.display = "none";
        (document.body || document.documentElement).appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) {} }, 1500);
        return true;
    } catch (e) { return false; }
}

// ── 小工具 ──────────────────────────────────────────────────────────────
function xhStats(text, L) {
    if (!text) return L.statsZero;
    const lines = text.split(/\r\n|\r|\n/).length;
    return L.stats.replace("{c}", String(text.length)).replace("{l}", String(lines));
}

function xhSetAria(el, txt) {
    if (!el) return;
    try { el.title = txt; el.setAttribute("aria-label", txt); } catch (e) {}
}

function xhMkKey(cls, iconName, iconSize, text) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "xh-pv-key" + (cls ? " " + cls : "");
    b.dataset.xhIconDone = "1";     // 本面板自管图标/文案，豁免全局图标补丁
    if (iconName) {
        const ic = document.createElement("span");
        ic.className = "xh-pv-ico";
        ic.innerHTML = xhIconHTML(iconName, { size: iconSize || 12, color: "current" });
        b.appendChild(ic);
    }
    if (text != null) {
        const lb = document.createElement("span");
        lb.className = "xh-pv-copylbl";
        lb.textContent = text;
        b.appendChild(lb);
    }
    return b;
}

// ── 放大弹窗（单例挂 document.body）────────────────────────────────────
let _modal = null;

function xhEnsureModal() {
    if (_modal) return _modal;
    xhInjectStyle();
    const el = document.createElement("div");
    el.className = "xh-pv-modal";
    el.hidden = true;
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "true");

    const card = document.createElement("div");
    card.className = "xh-pv-modal-card";

    const head = document.createElement("div");
    head.className = "xh-pv-modal-head";
    const title = document.createElement("div");
    title.className = "xh-pv-modal-title";
    const stats = document.createElement("div");
    stats.className = "xh-pv-modal-stats";
    const btnCopy = xhMkKey("xh-pv-mcopy", "复制", 12, "");
    const btnDl = xhMkKey("xh-pv-mdl", "下载", 12, "");
    const btnClose = xhMkKey("xh-pv-mclose", "关闭", 12, "");
    head.append(title, stats, btnCopy, btnDl, btnClose);

    const body = document.createElement("div");
    body.className = "xh-pv-modal-body";
    const textEl = document.createElement("textarea");
    textEl.className = "xh-pv-modal-text";
    textEl.readOnly = true;
    textEl.spellcheck = false;
    textEl.setAttribute("wrap", "soft");
    const mdEl = document.createElement("div");
    mdEl.className = "xh-pv-md";
    mdEl.hidden = true;
    body.append(textEl, mdEl);

    card.append(head, body);
    el.appendChild(card);

    // 只在冒泡阶段拦（且拦在遮罩自己身上）：弹窗内点按不落到画布
    for (const ev of ["pointerdown", "mousedown", "dblclick", "click", "wheel", "contextmenu"]) {
        el.addEventListener(ev, (e) => {
            e.stopPropagation();
            if (ev === "click" && e.target === el) xhCloseModal();
        });
    }
    btnCopy.addEventListener("click", () => {
        const node = _modal && _modal.node;
        if (!node) return;
        xhDoCopy(node, btnCopy);
    });
    btnDl.addEventListener("click", () => {
        const node = _modal && _modal.node;
        if (!node) return;
        xhDoDownload(node);
    });
    btnClose.addEventListener("click", () => xhCloseModal());

    const onKey = (e) => {
        if (!_modal || _modal.el.hidden) return;
        if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            xhCloseModal();
        }
    };
    document.addEventListener("keydown", onKey, true);

    _modal = { el, card, title, stats, textEl, mdEl, btnCopy, btnDl, btnClose, node: null };
    return _modal;
}

function xhRefreshModal() {
    const m = _modal;
    if (!m || m.el.hidden || !m.node) return;
    const node = m.node;
    const ui = node._xhShowUI;
    const L = uiText(currentLang());
    const s = typeof node._xhPreviewText === "string" ? node._xhPreviewText : "";
    const isMd = !!(ui && ui.mode === "md");
    m.title.textContent = L.modalTitle.replace("{id}", String(node.id));
    m.stats.textContent = xhStats(s, L);
    if (isMd) {
        m.mdEl.innerHTML = xhMdToHtml(s);
        m.mdEl.hidden = false;
        m.textEl.hidden = true;
        m.textEl.value = "";
    } else {
        m.textEl.value = s;
        m.textEl.hidden = false;
        m.mdEl.hidden = true;
        m.mdEl.innerHTML = "";
    }
    const cLbl = m.btnCopy.querySelector(".xh-pv-copylbl");
    const dLbl = m.btnDl.querySelector(".xh-pv-copylbl");
    const xLbl = m.btnClose.querySelector(".xh-pv-copylbl");
    if (cLbl) cLbl.textContent = L.copy;
    if (dLbl) dLbl.textContent = L.dlShort;
    if (xLbl) xLbl.textContent = L.close;
    xhSetAria(m.btnCopy, L.tipCopy);
    xhSetAria(m.btnDl, L.tipDownload);
    xhSetAria(m.btnClose, L.tipClose);
}

function xhOpenModal(node) {
    const s = node && typeof node._xhPreviewText === "string" ? node._xhPreviewText : "";
    if (!s) return;
    const m = xhEnsureModal();
    m.node = node;
    m.el.hidden = false;
    try { document.body.appendChild(m.el); } catch (e) {}
    xhRefreshModal();
    try { m.btnClose.focus({ preventScroll: true }); } catch (e) {}
}

function xhCloseModal() {
    const m = _modal;
    if (!m || m.el.hidden) return;
    m.el.hidden = true;
    m.node = null;
}

// ── 节点面板 ────────────────────────────────────────────────────────────
function xhSetMode(node, mode) {
    const ui = node && node._xhShowUI;
    if (!ui) return;
    ui.mode = mode === "md" ? "md" : "text";
    xhRefreshContent(node);
    xhRefreshModal();
}

function xhClearFlash(node) {
    const ui = node && node._xhShowUI;
    if (!ui) return;
    clearTimeout(ui.copyTimer);
    ui.copyTimer = 0;
    for (const b of [ui.copyBtn, ui.fCopy, ui.fDl]) b?.classList.remove("is-ok", "is-bad");
    ui.stats.style.color = "";
}

function xhFlashCopy(node, ok) {
    const ui = node && node._xhShowUI;
    if (!ui) return;
    const L = uiText(currentLang());
    const s = node._xhPreviewText || "";
    xhClearFlash(node);
    for (const b of [ui.copyBtn, ui.fCopy]) {
        if (!b) continue;
        b.classList.toggle("is-ok", ok);
        b.classList.toggle("is-bad", !ok);
    }
    ui.stats.textContent = ok ? L.copied.replace("{n}", String(s.length)) : L.copyFail;
    ui.stats.style.color = ok ? "var(--xh-primary,#E8A33C)" : "#F09595";
    ui.copyTimer = setTimeout(() => {
        xhClearFlash(node);
        xhRefreshContent(node);
    }, 1800);
}

function xhFlashStats(node, msg, ok, ms) {
    const ui = node && node._xhShowUI;
    if (!ui) return;
    xhClearFlash(node);
    ui.stats.textContent = msg;
    ui.stats.style.color = ok ? "var(--xh-primary,#E8A33C)" : "#F09595";
    ui.copyTimer = setTimeout(() => {
        xhClearFlash(node);
        xhRefreshContent(node);
    }, ms || 1600);
}

async function xhDoCopy(node, btn) {
    const ui = node && node._xhShowUI;
    if (!ui) return;
    const s = typeof node._xhPreviewText === "string" ? node._xhPreviewText : "";
    if (!s) return;
    const ok = await xhCopyText(s);
    xhFlashCopy(node, ok);
    if (btn && btn !== ui.copyBtn && btn !== ui.fCopy) {
        btn.classList.toggle("is-ok", ok);
        btn.classList.toggle("is-bad", !ok);
        setTimeout(() => { try { btn.classList.remove("is-ok", "is-bad"); } catch (e) {} }, 1800);
    }
}

function xhDoDownload(node) {
    const ui = node && node._xhShowUI;
    if (!ui) return;
    const s = typeof node._xhPreviewText === "string" ? node._xhPreviewText : "";
    if (!s) return;
    const L = uiText(currentLang());
    const ok = xhDownloadText(s, node);
    xhClearFlash(node);
    if (ok) {
        ui.fDl?.classList.add("is-ok");
        ui.stats.textContent = L.dlOk.replace("{n}", String(s.length));
        ui.stats.style.color = "var(--xh-primary,#E8A33C)";
    } else {
        ui.fDl?.classList.add("is-bad");
        ui.stats.textContent = L.dlFail;
        ui.stats.style.color = "#F09595";
    }
    ui.copyTimer = setTimeout(() => {
        xhClearFlash(node);
        xhRefreshContent(node);
    }, 1800);
}

/** 面板内容重画（文本 / Markdown / 空态 / 分段态 / 统计 / 按钮可用性） */
function xhRefreshContent(node) {
    const ui = node && node._xhShowUI;
    if (!ui) return;
    const L = uiText(currentLang());
    const s = typeof node._xhPreviewText === "string" ? node._xhPreviewText : "";
    const has = s.length > 0;
    const isMd = ui.mode === "md";
    ui.mode = isMd ? "md" : "text";

    if (ui.textEl.value !== s) ui.textEl.value = s;
    if (has && isMd) ui.mdEl.innerHTML = xhMdToHtml(s);
    else if (ui.mdEl.innerHTML) ui.mdEl.innerHTML = "";
    ui.textEl.hidden = !(has && !isMd);
    ui.mdEl.hidden = !(has && isMd);
    ui.empty.hidden = has;
    ui.emptyTx.textContent = node._xhShowHadRun ? L.emptyOut : L.emptyInit;

    ui.segText.classList.toggle("is-on", !isMd);
    ui.segMd.classList.toggle("is-on", isMd);
    ui.segText.setAttribute("aria-pressed", String(!isMd));
    ui.segMd.setAttribute("aria-pressed", String(isMd));

    const st = xhStats(s, L);
    if (!ui.copyTimer) ui.stats.textContent = st;
    ui.stats.title = st;

    for (const b of [ui.copyBtn, ui.fCopy, ui.fDl, ui.fZoom]) b.disabled = !has;
}

/** 语言切换 / 初始：重贴面板上所有可见文案与 aria。 */
function xhRefreshLabels(node) {
    const ui = node && node._xhShowUI;
    if (!ui) return;
    const L = uiText(currentLang());
    ui.segText.textContent = L.modeText;
    ui.segMd.textContent = L.modeMd;
    xhSetAria(ui.segText, L.tipModeText);
    xhSetAria(ui.segMd, L.tipModeMd);
    const cl = ui.copyBtn.querySelector(".xh-pv-copylbl");
    if (cl) cl.textContent = L.copy;
    xhSetAria(ui.copyBtn, L.tipCopy);
    xhSetAria(ui.fCopy, L.tipCopy);
    xhSetAria(ui.fDl, L.tipDownload);
    xhSetAria(ui.fZoom, L.tipZoom);
    ui.textEl.setAttribute("aria-label", L.keyPlaceholder);
    ui.textEl.title = L.keyPlaceholder;
    xhClearFlash(node);
    ui.stats.textContent = "";
    xhRefreshContent(node);
}

/** 端口本地化（自定义节点不走官方 nodeDefs 中文表，得自己给 slot 打 label） */
function xhLocalizeSlots(node) {
    const L = uiText(currentLang());
    const set = (slot, txt) => {
        if (!slot) return;
        slot.label = txt;
        slot.localized_name = txt;
    };
    set(node.inputs?.[0], L.slotSource);
    set(node.outputs?.[0], L.slotOutput);
    try {
        node.graph?.trigger?.("node:slot-label:changed", { nodeId: node.id, slotType: 1 });
        node.graph?.trigger?.("node:slot-label:changed", { nodeId: node.id, slotType: 2 });
        node.setDirtyCanvas?.(true, true);
    } catch (e) {}
}

/** 写入预览文本（onExecuted / onNodeOutputsUpdated 唯一入口） */
function xhSetText(node, raw) {
    if (!node) return;
    const s = xhToPreviewText(raw);
    node._xhPreviewText = s;
    node._xhShowHadRun = true;
    const ui = node._xhShowUI;
    if (ui) {
        xhClearFlash(node);
        xhRefreshContent(node);
        try { node.setDirtyCanvas?.(true, true); } catch (e) {}
    }
    if (_modal && _modal.node === node && !_modal.el.hidden) xhRefreshModal();
}

function xhBuildUI(node) {
    if (node._xhShowUI) return node._xhShowUI;
    xhInjectStyle();

    const root = document.createElement("div");
    root.className = "xh-pv-root";

    const view = document.createElement("div");
    view.className = "xh-pv-view";

    const textEl = document.createElement("textarea");
    textEl.className = "xh-pv-text";
    textEl.readOnly = true;
    textEl.spellcheck = false;
    textEl.setAttribute("wrap", "soft");
    textEl.setAttribute("tabindex", "0");

    const mdEl = document.createElement("div");
    mdEl.className = "xh-pv-md";
    mdEl.hidden = true;

    const empty = document.createElement("div");
    empty.className = "xh-pv-empty";
    const emptyIco = document.createElement("span");
    emptyIco.className = "xh-pv-empty-ico";
    emptyIco.innerHTML = xhIconHTML("文档", { size: 14, color: "current" });
    const emptyTx = document.createElement("span");
    emptyTx.className = "xh-pv-empty-tx";
    empty.append(emptyIco, emptyTx);

    const floatBox = document.createElement("div");
    floatBox.className = "xh-pv-float";
    const fCopy = xhMkKey("xh-pv-fbtn", "复制", 13);
    const fDl = xhMkKey("xh-pv-fbtn", "下载", 13);
    const fZoom = xhMkKey("xh-pv-fbtn", "放大", 13);
    floatBox.append(fCopy, fDl, fZoom);

    view.append(textEl, mdEl, empty, floatBox);

    const bar = document.createElement("div");
    bar.className = "xh-pv-bar";

    const modeBox = document.createElement("div");
    modeBox.className = "xh-pv-mode";
    const segText = document.createElement("button");
    segText.type = "button";
    segText.className = "xh-pv-key xh-pv-seg";
    segText.dataset.xhIconDone = "1";
    const segMd = document.createElement("button");
    segMd.type = "button";
    segMd.className = "xh-pv-key xh-pv-seg";
    segMd.dataset.xhIconDone = "1";
    modeBox.append(segText, segMd);

    const copyBtn = xhMkKey("xh-pv-copybtn", "复制", 12, "");
    const stats = document.createElement("span");
    stats.className = "xh-pv-stats";

    bar.append(modeBox, copyBtn, stats);
    root.append(view, bar);

    // 冒泡阶段拦截（绝不用捕获 —— 捕获会掐死按钮 / 文本框自己的 handler）
    for (const ev of ["pointerdown", "mousedown", "dblclick", "click", "keydown", "wheel", "contextmenu"]) {
        root.addEventListener(ev, (e) => e.stopPropagation());
    }

    const ui = {
        root, view, textEl, mdEl, empty, emptyTx, floatBox,
        fCopy, fDl, fZoom, bar, modeBox, segText, segMd, copyBtn, stats,
        mode: "text", copyTimer: 0,
    };
    node._xhShowUI = ui;

    segText.addEventListener("click", () => xhSetMode(node, "text"));
    segMd.addEventListener("click", () => xhSetMode(node, "md"));
    copyBtn.addEventListener("click", () => xhDoCopy(node, copyBtn));
    fCopy.addEventListener("click", () => xhDoCopy(node, fCopy));
    fDl.addEventListener("click", () => xhDoDownload(node));
    fZoom.addEventListener("click", () => xhOpenModal(node));

    let w = null;
    try {
        w = node.addDOMWidget(W_UI, "custom", root, {
            serialize: false,
            hideInPanel: true,
            hideOnZoom: false,
            getMinHeight: () => PV_MIN_H,
        });
    } catch (e) { console.warn("[XiaoHei-预览任意] 面板挂载失败:", e); }
    if (w) {
        // §13.48：三重加固，DOM 控件绝不进 widgets_values（否则分享工作流串位）
        try {
            w.serialize = false;
            if (w.options) w.options.serialize = false;
            w.serializeValue = () => undefined;
        } catch (e) {}
        ui.widget = w;
    }

    xhRefreshLabels(node);
    return ui;
}

function xhApplyLang(node, lang) {
    if (!node) return;
    lang = lang || currentLang();
    try {
        const pack = XH_I18N[lang] || XH_I18N.zh;
        const want = pack.nodes?.[NODE_TYPE];
        const zhT = XH_I18N.zh.nodes[NODE_TYPE];
        const enT = XH_I18N.en.nodes[NODE_TYPE];
        if (want && (!node.title || node.title === zhT || node.title === enT)) node.title = want;
        xhLocalizeSlots(node);
        if (node._xhShowUI) xhRefreshLabels(node);
        if (_modal && _modal.node === node && !_modal.el.hidden) xhRefreshModal();
        try { node.setDirtyCanvas?.(true, true); } catch (e) {}
    } catch (e) { console.warn("[XiaoHei-预览任意] 应用语言失败:", e); }
}

function xhNodesOfType() {
    try {
        return (app.graph?.nodes || app.graph?._nodes || []).filter((n) => n && n.type === NODE_TYPE);
    } catch (e) { return []; }
}

function xhApplyLangToAll() {
    const lang = currentLang();
    for (const n of xhNodesOfType()) xhApplyLang(n, lang);
    try { app.graph?.setDirtyCanvas?.(true, true); } catch (e) {}
}

function xhNodeById(id) {
    try {
        const g = app.graph;
        if (!g) return null;
        if (typeof g.getNodeById === "function") return g.getNodeById(id);
        return (g._nodes || g.nodes || []).find((n) => String(n.id) === String(id)) || null;
    } catch (e) { return null; }
}

// ── 扩展注册 ────────────────────────────────────────────────────────────
app.registerExtension({
    name: "XH.ShowText",

    async beforeRegisterNodeDef(nodeType, nodeData) {
        if (nodeData.name !== NODE_TYPE) return;

        const origOnCreated = nodeType.prototype.onNodeCreated;
        nodeType.prototype.onNodeCreated = function () {
            const r = origOnCreated?.apply(this, arguments);
            const node = this;
            try {
                xhBuildUI(node);
                xhApplyLang(node, currentLang());
            } catch (e) { console.warn("[XiaoHei-预览任意] 初始化面板失败:", e); }
            return r;
        };

        const origOnConfigure = nodeType.prototype.onConfigure;
        nodeType.prototype.onConfigure = function () {
            const r = origOnConfigure?.apply(this, arguments);
            try {
                if (!this._xhShowUI) xhBuildUI(this);
                xhApplyLang(this, currentLang());
            } catch (e) {}
            return r;
        };

        const origOnExecuted = nodeType.prototype.onExecuted;
        nodeType.prototype.onExecuted = function (message) {
            const r = origOnExecuted?.apply(this, arguments);
            try { xhSetText(this, message?.text); } catch (e) { console.warn("[XiaoHei-预览任意] 刷新预览失败:", e); }
            return r;
        };

        const origOnRemoved = nodeType.prototype.onRemoved;
        nodeType.prototype.onRemoved = function () {
            try {
                if (_modal && _modal.node === this) xhCloseModal();
                if (this._xhShowUI) clearTimeout(this._xhShowUI.copyTimer);
            } catch (e) {}
            const r = origOnRemoved?.apply(this, arguments);
            return r;
        };
    },

    // 重开工作流 / 从历史恢复：ComfyUI 把历史 outputs 按节点 id 发下来（旧扩展钩子，保留）
    onNodeOutputsUpdated(outputs) {
        for (const [id, out] of Object.entries(outputs || {})) {
            const n = xhNodeById(id);
            if (!n || n.type !== NODE_TYPE) continue;
            try { xhSetText(n, out?.text); } catch (e) {}
        }
    },
});

onLangChanged(() => xhApplyLangToAll());
