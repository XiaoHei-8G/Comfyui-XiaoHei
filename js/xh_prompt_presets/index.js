import { L, catName, styleName, styleSub, styleBest, applyI18nDOM, setLangRerender } from "./i18n.mjs";
import { currentLang, xhIconHTML } from "../xh_ui_kit.js";
import {
  promptDisplayLang, promptOutputLang, promptLangState,
  setPromptDisplay, setPromptOutput, onPromptLangChanged,
} from "./prompt_lang.mjs";
// Prompt Presets XiaoHei: ready-made prompts you PICK (art styles, photo looks, edit prompts), with a
// picture each, a gallery and your own presets. Design: output/claude_output/prompt_presets_2026-12/DESIGN.md.
// Patterns: .claude/patterns/prompt-presets.md.
import { app } from "../../../scripts/app.js";
import {
  applyAdaptiveCanvasOnly, installCanvasZoomPassthrough, installNodeAccent, registerNodeAccent,
  notifyGraphChanged, isVueNodes,
} from "../shared/index.mjs";
import { isGraphLoading } from "../shared/graph_loading.mjs";
import { capComputeSizeInNodes2, growToCoreMinHeight } from "../shared/core_min_size.mjs";
import { installResizeFloor, measureRootContent } from "../shared/resize_floor.mjs";
import { followSpellcheck } from "../shared/spellcheck.mjs";
import { passComfyShortcut } from "../shared/text_shortcuts.mjs";
import { labelFromNodeTitle } from "../shared/widget_label.mjs";
import {
  loadLibrary, onLibraryChange, categories, presetsOf, findPreset, catLabel, pictureUrl,
  toggleFavorite, pushRecent, templateFor, toast, FAV, RECENT, ALL, favorites, recent, MAX_RUN, lib, foldText, isListCat,
} from "./store.mjs";
import {
  readState, writeState, makeSnap, currentSnap, isOutdated, effectiveMode, boxesFor, previewText, previewTextIn,
  allRunList, runItems, runMode, bgStandsDown, emptyBgWords, mixState, mixable, secondFits, keepSnap, isMixOutdated,
  mixSnap, mixRandom, mixCatName, secondPool, drawSecond,
} from "./state.mjs";
import { mixPart, canMix, GROUND_LEAD, EMPTY_BG } from "./build.mjs";
import { zhLabel, zhFieldDef, zhStyle } from "./zh_prompt.mjs";
import { injectCSS, buildFace, paintStaticLabels, flash, WIDGET_MIN_H, PASTE_SVG, CLEAR_SVG, RESET_SVG, STAR_SVG, PLUS_SVG } from "./face.mjs";
import { openPopup, closePopup, isPopupOpenFor } from "./popup.mjs";
import { openGallery } from "./gallery.mjs";
import { installHelpI18n } from "./help.mjs";

const CLASS = "XHPromptPresets";
// 四段式改版（120px 主视觉 + 标题/箭头/星标 + 胶囊槽）后的最小可用宽度：
// 360/400 是老版 8 层平铺的数字，Vue 拖拽不认 min-width，必须双路卡死 + 松手回弹。
const MIN_W = 480;
const COMPACT_W = 560;
const DEFAULT_W = 560;
// A fresh node is taller than the smallest one by the Background box and the Mix row (12-17), so it still shows the
// whole prompt.
// WIDGET_MIN_H is a CONSTANT (580): front-end live drag floor reads getMinHeight, not root.style.minHeight.
const DEFAULT_H = 690;

installHelpI18n(CLASS);
registerNodeAccent(CLASS, { title: "提示词预设" });

// The two boxes a wire can fill, and what the face says in their place
const WIRE_LABELS = { subject: "(subject from the wire)", background: "(background from the wire)" };
const isWired = (node, name) => !!node?.inputs?.find((i) => i?.name === name && i.link != null);
// { subject: "(subject from the wire)" } for the wired ones; null when nothing is wired
function wiredBoxes(node) {
  const out = {};
  for (const k of Object.keys(WIRE_LABELS)) if (isWired(node, k)) out[k] = WIRE_LABELS[k];
  return Object.keys(out).length ? out : null;
}

function commit(node, st, { notify = true } = {}) {
  writeState(node, keepSnap(st));
  render(node);
  if (notify) notifyGraphChanged();
}

export function selectPreset(node, p, { keepCat = false, noRecent = false, fromCat = null } = {}) {
  if (!p) return;
  const st = readState(node);
  st.id = p.id;
  const inList = presetsOf(st.cat).some((x) => x.id === p.id);
  // A list that is not a category (All presets, Favorites, Recent) is kept while the pick is in it
  if (!keepCat || !inList) st.cat = inList && (st.cat === ALL || st.cat === FAV || st.cat === RECENT || isListCat(st.cat)) ? st.cat : p.cat;
  // picked in the gallery's Pixa Favorites (a list category, 12-18): the node shows that list, the preset keeps its id
  if (!keepCat && fromCat && fromCat !== st.cat && isListCat(fromCat) && presetsOf(fromCat).some((x) => x.id === p.id)) st.cat = fromCat;
  st.snap = makeSnap(p);
  if (!noRecent) pushRecent(p.id);
  commit(node, st);
}

function step(node, dir) {
  const st = readState(node);
  const list = presetsOf(st.cat);
  if (!list.length) return;
  let i = list.findIndex((p) => p.id === st.id);
  i = i < 0 ? 0 : (i + dir + list.length) % list.length;
  // Inside Recent a pick must not re-order the list it walks, or the arrows only flip between two
  selectPreset(node, list[i], { keepCat: true, noRecent: st.cat === RECENT });
}

function randomPick(st, avoidId) {
  const list = allRunList(st);
  if (!list.length) return null;
  let pool = list;
  // never the second style itself (while mixing counts; with the dice it is drawn again anyway), then not the last pick again
  for (const id of [runMode(st) === "t2i" && secondFits(st) && !mixRandom(st) ? st.mix.id : null, avoidId]) {
    const rest = pool.filter((p) => p.id !== id);
    if (rest.length) pool = rest;
  }
  return pool[Math.floor(Math.random() * pool.length)];
}

// ---- render -------------------------------------------------------------------------------
function render(node) {
  const P = node._pixPP;
  if (!P) return;
  const st = readState(node);
  const wired = wiredBoxes(node);
  const snap = currentSnap(st, !!wired?.background);
  const live = findPreset(st.id);

  const catNow = catName(catLabel(st.cat)) || catName(snap?.catName || "") || "";
  P.cat.querySelector(".pix-presets-combo-l").textContent = catNow || L("挑选分类");
  P.catShort.textContent = catNow;
  P.qFav.classList.toggle("is-on", st.cat === FAV);
  P.qRecent.classList.toggle("is-on", st.cat === RECENT);
  P.preset.querySelector(".pix-presets-combo-l").textContent = styleName(snap?.name) || (lib() && !lib().failed ? L("挑选预设") : L("载入中…"));
  // Random: a dice in place of the coloured dot says the preset changes on every Run (12-16, the user's plan)
  const rnd = st.run === "random";
  P.preset.querySelector(".pix-presets-dot").className = "pix-presets-dot is-" + (live?.src === "mine" ? "mine" : live?.src === "edited" ? "edited" : "ours");
  P.preset.classList.toggle("is-random", rnd);
  P.preset.title = !snap ? L("预设")
    : rnd ? L("每次运行从{a}随机挑一个；上次：{b}\n点此另选；「仅当前」可固定为当前预设")
      .replace("{a}", catName(catLabel(st.cat)) || catName(snap.catName)).replace("{b}", styleName(snap.name))
    : L("{a}（{b}）\n点此另选；输入关键字可搜索全部分类")
      .replace("{a}", styleName(snap.name)).replace("{b}", catName(snap.catName));

  const em = effectiveMode(snap, st.mode);
  P.bT2i.disabled = !snap?.tpl?.t2i;
  P.bEdit.disabled = !snap?.tpl?.edit;
  P.bT2i.classList.toggle("is-sel", em === "t2i" && !!snap?.tpl?.t2i);
  P.bEdit.classList.toggle("is-sel", em === "edit" && !!snap?.tpl?.edit);

  const { on: mix, why: noMix } = mixState(st, snap, em);
  const mixLive = mix && findPreset(mix.id);
  // The dice (12-18): the second style is drawn on every Run from the category of the one picked
  const rndMix = mixRandom(st);
  const pool = rndMix ? secondPool(st) : [];
  const hasOther = (id) => pool.some((q) => q.id !== id);
  const rndOn = rndMix && em === "t2i" && !!snap && canMix(snap.tpl?.t2i, snap.style) && hasOther(snap.id);
  // Random / All: the second style counts for every preset of the list that takes it, also when the one shown does not
  const runList = st.run !== "one" && em === "t2i" && (!st.mix || secondFits(st) || rndMix) ? allRunList(st).slice(0, st.run === "all" ? MAX_RUN : undefined) : [];
  const mixed = runList.filter((p) => (rndMix ? hasOther(p.id) : p.id !== st.mix?.id) && mixable(p)).length;
  renderMix(P, st, snap, mix, noMix, mixed, rndOn, em);

  const url = pictureUrl(live);
  const url2 = url && mixLive ? pictureUrl(mixLive) : "";
  const picKey = url ? url + (url2 ? "\n" + url2 : "") : (live ? "none" : "");
  if (P.picUrl !== picKey) {
    P.picUrl = picKey;
    P.pic.querySelectorAll("img, .pix-presets-dual-plus").forEach((x) => x.remove());
    P.pic.classList.toggle("is-mix", !!(url && url2));
    if (url) {
      const img = document.createElement("img");
      img.alt = "";
      img.decoding = "async";
      img.src = url;
      img.onerror = () => { if (P.picUrl === picKey) { P.pic.classList.remove("is-mix"); P.pic.textContent = L("暂无配图"); } };
      P.pic.append(img);
      if (url2) {
        P.pic.append(secondPic(url2));
        P.pic.append(dualPlus());
      }
    } else {
      P.pic.classList.remove("is-mix");
      P.pic.textContent = live ? L("暂无配图") : "";
    }
  }

  P.best.hidden = !live?.best;
  P.best.textContent = live?.best ? L("适合：") + styleBest(live.best) : "";

  P.fav.innerHTML = STAR_SVG;
  P.fav.classList.toggle("is-on", !!live?.fav);
  P.fav.title = live?.fav ? L("移出收藏") : L("加入收藏");
  P.fav.disabled = !live;

  const nAll = lib() ? allRunList(st).length : 0;
  const where = catName(catLabel(st.cat)) || catName(snap?.catName || "") || L("当前列表");
  // All presets x All would be every preset in one Run (527 > MAX_RUN): greyed there, the tooltip says why
  const inAll = st.cat === ALL;
  // a list bigger than the cap says so on the button (12-18, after the Pixa merge five categories passed 100)
  const capped = nAll > MAX_RUN && !inAll;
  P.rAll.textContent = !nAll || inAll ? L("全部") : capped ? `${L("全部")}：${L("前")} ${MAX_RUN} / ${nAll}` : `${L("全部")} ${nAll}`;
  P.rAll.disabled = inAll;
  P.rAll.title = inAll
    ? `${L("选一个分类后运行全部：一次运行最多生成 ")}${MAX_RUN} ${L("张图")}`
    : capped ? `${L("全部模式一次最多生成 ")}${MAX_RUN} ${L("张图：")}${where} ${L("的前")} ${MAX_RUN} / ${nAll} ${L("条预设，逐个生成")}`
    : `${L("一次运行按 ")}${where}${L(" 的每条预设逐个生成一张图")}`;
  P.rOne.title = rnd ? L("固定上次随机结果，每次运行都用它") : L("每次运行都用当前显示的预设");
  P.rRnd.title = `${L("每次运行从 ")}${where}${L(" 随机挑一个并留在节点上")}`;
  P.rOne.classList.toggle("is-sel", st.run === "one");
  P.rRnd.classList.toggle("is-sel", st.run === "random");
  P.rAll.classList.toggle("is-sel", st.run === "all");

  const old1 = st.run === "one" && isOutdated(st);
  const old2 = !!st.mix && !rndMix && (!!mix || mixed > 0) && isMixOutdated(st);   // the dice always draws the live presets
  P.upd.hidden = !old1 && !old2;
  P.updT.textContent = old1 && old2 ? L("两种风格都有更新版本。") : old2 ? L("第二种风格有更新版本。") : L("此预设已有更新版本。");

  // after the lines above it ("Best for", the update bar): the boxes grow into the room that is left
  renderFields(node, st, snap, em, wired);

  const pl = promptLangState();
  for (const b of P.dDisplay) {
    const on = b.dataset.v === pl.display;
    b.classList.toggle("is-active", on);
    b.setAttribute("aria-pressed", on ? "true" : "false");
  }
  for (const b of P.dOutput) {
    const on = b.dataset.v === pl.output;
    b.classList.toggle("is-active", on);
    b.setAttribute("aria-pressed", on ? "true" : "false");
  }
  P.langHint.hidden = pl.output !== "zh";
  const dispLbl = pl.display === "follow" ? L("跟随") : pl.display === "zh" ? "中" : "EN";
  const runLbl = st.run === "random" ? L("随机") : st.run === "all" ? L("全部") : L("仅当前");
  P.strategySum.textContent = `${dispLbl} · ${pl.output === "zh" ? "中" : "EN"} · ${runLbl}`;

  let text = previewTextIn(st, wired, pl.effectiveDisplay);
  // Random / All / the dice say what a Run does: that note is painted green above the prompt (12-19, the user could
  // not tell where the prompt starts). Only on the face: Copy and the outputs build their own text.
  let note = "";
  P.pv.classList.remove("is-warn");
  // Which style is fixed and which is random, in words (12-18: the user could not tell what Random does to the second)
  const second = !st.mix ? "" : rndMix ? L("随机风格，来自 ") + mixCatName(st) : styleName(st.mix.name);
  if (st.run === "all") {
    // The label on a line of its own: on one line it wrapped and left "pick:" alone (the user, 12-15)
    note = `${L("运行 ")}${catName(catLabel(st.cat))} ${L("的")} ${nAll > MAX_RUN ? `${L("前")} ${MAX_RUN} / ${nAll}` : nAll} ${L("条预设，每张图一条")}${st.mix && mixed ? `，${L("混搭")} ${second}${rndMix ? "" : L("（全部相同）")}` : ""}`
      + (nAll > MAX_RUN ? ` ${L("一次运行最多生成 ")}${MAX_RUN} ${L("张图")}。` : "") + (rndMix && mixed ? `\n${L("下方为当前显示预设的提示词（每张图各用各的，第二风格每次运行重抽）：")}` : `\n${L("下方为当前显示预设的提示词（每张图各用各的）：")}`);
    // NOT "the first picture": the text is the SHOWN preset's, and All runs the list A-Z, so the first picture was
    // another preset (EP48 bug hunt 12-19: 1950s Diner came first, the face showed Glossy Cartoon Nature). #62
  } else if (st.run === "random") {
    note = L("每次运行从 ") + where + (st.mix && mixed ? L("，混搭 ") + second + (rndMix ? "" : L("（每次相同）")) : "") + `。\n${L("上次运行的提示词：")}`;
  } else if (rndOn) {
    note = L("每次运行都用 {a}，混搭 {b}。\n上次运行的提示词：").replace("{a}", styleName(snap.name)).replace("{b}", styleName(second));
  }
  if (!snap) { note = ""; text = lib()?.failed ? L("载入预设失败，正在重试…") : lib() ? L("挑选预设") : L("正在载入预设…"); P.pv.classList.add("is-warn"); }
  setPreview(P.pv, text || "", mix, note);
}

// The second style's row. A second style that does not count right now (Edit mode, a preset that cannot be mixed) stays
// on the node, greyed, with the reason in words. `mixed` = how many presets of a Random / All list take it.
const MIX_EDIT_TIP = L("混搭仅支持文生图，编辑模式只用一种风格");
function renderMix(P, st, snap, mix, why, mixed, rndOn, em) {
  const has = !!st.mix;
  const rnd = mixRandom(st);
  // Edit mode never mixes (the edit texts have no place for a second style): the whole row greys out and takes no
  // clicks, and the second style stays on the node for Text to image (12-19, the user's call)
  const edit = !!snap && em === "edit";
  if (!has && mixed) why = "";
  // the dice draws another second style than the first one, so "the same style twice" does not stop it
  if (rnd && (rndOn || why === L("两种风格相同"))) why = "";
  const used = rnd ? rndOn || mixed > 0 : !!mix || mixed > 0;
  P.mixAdd.hidden = has;
  P.mix.hidden = !has;
  if (!has) {
    P.mixAdd.disabled = !snap || !!why;
    P.mixAdd._why = why || "";
    P.mixAdd.querySelector(".pix-presets-mixadd-text").textContent = why || L("混搭");
    P.mixAdd.title = !why ? L("混搭两种风格在一张图里：第一种负责画，第二种给颜色和氛围")
      : why === L("此预设不能混搭") ? L("它的文字在风格词前后自带句子，插不进第二种风格")
      : edit ? MIX_EDIT_TIP : why;
    P.mixAdd2.hidden = false;
    P.mixAdd2.disabled = P.mixAdd.disabled;
    P.mixAdd2.title = P.mixAdd.title;
    P.mixAdd2.querySelector(".pix-presets-mixadd-text").textContent = why || L("挑第二个风格");
    return;
  }
  P.mixAdd2.hidden = true;
  P.mix.classList.toggle("is-off", !used);
  P.mix.classList.toggle("is-edit", edit);
  P.mix.title = edit ? MIX_EDIT_TIP : "";
  P.mixSel.tabIndex = edit ? -1 : 0;
  P.mixSel.setAttribute("aria-disabled", String(edit));
  P.mixDice.disabled = edit;
  P.mixX.disabled = edit;
  const cat = mixCatName(st);
  // The dice: the row says "Random from <category>" with a dice where the dot is, like the preset row in Run: Random
  P.mixSel.querySelector(".pix-presets-combo-l").textContent = (rnd ? L("从列表中随机：") + cat : styleName(st.mix.name)) + (used ? "" : L("（未使用）"));
  P.mixSel.classList.toggle("is-random", rnd);
  const src = findPreset(st.mix.id)?.src;
  P.mixSel.querySelector(".pix-presets-dot").className = "pix-presets-dot is-" + (src === "mine" || src === "edited" ? src : "ours");
  P.mixSel.title = rnd
    ? `${L("从 ")}${cat}${L(" 随机抽一个风格决定颜色和氛围，每次运行重抽。上次抽中：")}${styleName(st.mix.name)}`
      + (used ? "" : `\n${why}${L("，所以当前未使用")}`) + `\n${L("点击可从别的分类挑风格，骰子随后从该分类抽")}`
    : (mix ? `${styleName(st.mix.name)} (${catName(st.mix.catName)}) ${L("决定颜色和氛围")}`
      : used ? `${styleName(st.mix.name)} ${L("给列表里其他预设提供颜色和氛围。")}${why}${L("：当前显示的预设不带它运行")}`
      : `${why}${L("，所以")} ${styleName(st.mix.name)} ${L("当前未使用")}`)
      + `\n${L("点击换一个")}`;
  P.mixDice.classList.toggle("is-sel", rnd);
  P.mixDice.setAttribute("aria-pressed", String(rnd));
  P.mixDice.title = rnd ? L("已开启：每次运行从 {a} 随机抽一个第二风格。\n点击改为保留 {b}").replace("{a}", cat).replace("{b}", styleName(st.mix.name)) : L("每次运行随机挑一个第二风格");
  P.mixSwap.disabled = !mix || rnd || edit;
  P.mixSwap.title = rnd ? L("关闭骰子后才能交换两种风格") : L("交换两种风格：第一种负责画，第二种给颜色和氛围");
}

function secondPic(url) {
  const img = document.createElement("img");
  img.className = "is-second";
  img.alt = "";
  img.decoding = "async";
  img.src = url;
  img.onerror = () => {
    const p = img.parentElement;
    img.remove();
    p?.classList.remove("is-mix");
    p?.querySelector(".pix-presets-dual-plus")?.remove();
  };   // the first style's picture is whole again
  return img;
}

// 双联卡中间的「+」徽章（家族图标库，不用原版对角斜切）
function dualPlus() {
  const s = document.createElement("span");
  s.className = "pix-presets-dual-plus";
  s.setAttribute("aria-hidden", "true");
  s.innerHTML = PLUS_SVG;
  return s;
}

// The second style in the text a node shows now, or null
const mixNow = (node, st) => {
  const snap = currentSnap(st, isWired(node, "background"));
  return mixState(st, snap, effectiveMode(snap, st.mode)).on;
};

function renderFields(node, st, snap, mode, wired) {
  const P = node._pixPP;
  const tpl = snap?.tpl?.[mode] || "";
  const boxesRaw = boxesFor(tpl, snap?.fdefs, mode);
  // 显示语言为中文时，示例文字与字段名也翻成中文（用户自己填的值原样保留；hidden 契约仍用英文 fdefs）
  const zh = promptDisplayLang() === "zh";
  const boxes = zh ? boxesRaw.map((b) => ({ ...b, label: zhLabel(b.label), def: zhFieldDef(b.def) })) : boxesRaw;
  const sig = boxes.map((b) => b.key + ":" + b.label + (wired?.[b.key] ? ":wired" : "")).join("|");
  if (P.fieldSig !== sig) {
    P.fieldSig = sig;
    P.fields.textContent = "";
    // Subject + Background (or one box): label + hover buttons share a top row, textarea spans the full width below
    const big = boxes.length === 1 || (boxes.length === 2 && boxes.every((b) => WIRE_LABELS[b.key]));
    P.fields.classList.toggle("is-big", big);
    P.inputs = new Map();
    for (const b of boxes) {
      const row = document.createElement("div");
      row.className = "pix-presets-field";
      const lab = document.createElement("label");
      lab.className = "pix-presets-flabel";
      lab.textContent = b.label;
      lab.title = b.label;
      // A one-line textarea that opens to several lines while you type in it (12-15: a long subject was hard to
      // read and select in a one-line box). Newlines are turned into spaces: a box is one line of the prompt.
      const cell = document.createElement("div");
      cell.className = "pix-presets-fcell";
      const inp = document.createElement("textarea");
      inp.className = "pix-presets-finput";
      inp.rows = 1;
      inp.setAttribute("aria-label", b.label);
      followSpellcheck(inp);
      cell.append(inp);
      const btns = document.createElement("div");
      btns.className = "pix-presets-fbtns";
      const paste = fieldBtn(PASTE_SVG, L("用剪贴板内容替换文字"), L("粘贴到 ") + b.label, true, "is-paste");
      const clear = fieldBtn(CLEAR_SVG, b.key === "background" ? L("清空输入框：提示词中不加背景") : L("清空输入框并自己填写"), L("清空 ") + b.label, true, "is-clear");
      const rst = fieldBtn(RESET_SVG, L("恢复示例文字"), L("恢复示例文字") + b.label, true);
      btns.append(paste, clear, rst);
      if (big) {
        const top = document.createElement("div");
        top.className = "pix-presets-field-top";
        top.append(lab, btns);
        row.append(top, cell);
      } else row.append(lab, cell, btns);
      P.fields.append(row);
      P.inputs.set(b.key, { inp, rst, def: boxesRaw.find((x) => x.key === b.key)?.def || "" });
      const setVal = (v) => {
        const s = readState(node);
        s.fields[b.key] = v;
        commit(node, s);
      };
      // Line breaks are kept (the user 12-15: Alt+Enter to write a long subject in parts); they reach the prompt
      // as they are, the same as a wired subject's (the builders keep them, so the JS / Python parity is untouched).
      inp.addEventListener("input", () => {
        const s = readState(node);
        s.fields[b.key] = inp.value;
        writeState(node, keepSnap(s));
        // greyed, never removed: a button that comes and goes made the box change width while you typed
        rst.disabled = inp.value === P.inputs.get(b.key)?.def;
        if (b.key === "subject" || b.key === "background") showBackground(node, s);
        // with the dice, Random or All the preview has its green note ("Every Run uses ...", "Runs all ..."): render
        // builds it (the box in focus is kept). Random / All waited for the blur before (EP48 bug hunt 12-19, olga).
        if (s.run === "one" && !mixRandom(s)) setPreview(P.pv, previewTextIn(s, wiredBoxes(node), promptDisplayLang()), mixNow(node, s));
        else render(node);
        fitOpen(inp);
      });
      inp.addEventListener("focus", () => { inp.classList.add("is-open"); fitOpen(inp); });
      inp.addEventListener("blur", () => {
        inp.classList.remove("is-open");
        inp.style.height = inp.style.left = inp.style.width = "";
        inp.scrollTop = 0;
        inp.scrollLeft = 0;
        fitRest(node);
      });
      inp.addEventListener("change", () => { notifyGraphChanged(); render(node); });
      inp.addEventListener("keydown", (e) => {
        // Ctrl+Up / Down = ComfyUI's word weight: it needs the selection, so the box keeps the focus for it
        const weight = e.key === "ArrowUp" || e.key === "ArrowDown";
        if (passComfyShortcut(e, inp, { blur: !weight, arrows: true })) return;
        e.stopPropagation();
        if (e.key !== "Enter") return;
        e.preventDefault();
        if (!e.altKey && !e.shiftKey) { inp.blur(); return; }
        // Alt+Enter / Shift+Enter: a new line. insertText keeps the box's own Ctrl+Z and fires "input".
        if (!document.execCommand?.("insertText", false, "\n")) {
          inp.setRangeText("\n", inp.selectionStart, inp.selectionEnd, "end");
          inp.dispatchEvent(new Event("input", { bubbles: true }));
        }
      });
      paste.addEventListener("click", async () => {
        try {
          if (!navigator.clipboard?.readText) throw new Error(L("无剪贴板"));
          const txt = (await navigator.clipboard.readText()).replace(/\r\n?/g, "\n").trim();
          // empty = an empty clipboard OR a picture on it: never wipe the box for that (UI#2)
          if (!txt) { toast(L("没有可粘贴的文字"), "info"); return; }
          setVal(txt);
          flash(paste);
        } catch (_e) {
          inp.focus();
          toast(L("浏览器不允许读取剪贴板，请点进输入框按 Ctrl+V"), "warn");
        }
      });
      clear.addEventListener("click", () => { setVal(""); node._pixPP?.inputs.get(b.key)?.inp.focus(); });
      rst.addEventListener("click", () => {
        const s = readState(node);
        delete s.fields[b.key];
        commit(node, s);
      });
      if (wired?.[b.key]) {
        inp.disabled = paste.disabled = clear.disabled = true;
        inp.classList.add("is-wired");
        lab.title = inp.title = `${L("来自接线：")}${b.key}`;
      }
    }
  }
  for (const b of boxes) {
    const ref = P.inputs.get(b.key);
    if (!ref) continue;
    ref.def = boxesRaw.find((x) => x.key === b.key)?.def || "";
    const own = typeof st.fields[b.key] === "string";
    const val = wired?.[b.key] || (own ? st.fields[b.key] : b.def);
    if (document.activeElement !== ref.inp && ref.inp.value !== val) ref.inp.value = val;
    // an emptied Background never shows the example in grey: it looked as if it were still used
    ref.inp.placeholder = b.key === "background" ? (own || !b.def ? bgHint(node, st) : b.def) : b.def || b.label;
    ref.rst.disabled = !!wired?.[b.key] || !own || st.fields[b.key] === ref.def;
  }
  showBackground(node, st);
  fitRest(node);
}

const BG_HINT = L("可选：地点或纯色");
// Empty is not always nothing: say what this preset adds for a subject that names no place
const bgHint = (node, st) => {
  const words = emptyBgWords(st, isWired(node, "background"), isWired(node, "subject"));
  // the plain words exactly: a style's own ground may start "on a plain ..." too (review 12-18)
  return !words ? BG_HINT : words === EMPTY_BG[0][1] ? L("空白：纯色背景")
    : words.startsWith(GROUND_LEAD) ? L("空白：") + (promptDisplayLang() === "zh" ? zhStyle(words.slice(GROUND_LEAD.length)) : words.slice(GROUND_LEAD.length)) : L("空白：贴合氛围的场景");
};

// The preset's example background steps aside while your own subject says where it is ("a wolf on a snowy
// mountain"): the box shows empty and says why, and the prompt goes without it. Anything YOU put in the box stays.
function showBackground(node, st) {
  const P = node._pixPP;
  const ref = P?.inputs?.get("background");
  if (!ref || ref.inp.disabled) return;
  if (!ref.def || typeof st.fields.background === "string") { ref.inp.placeholder = bgHint(node, st); return; }
  if (document.activeElement === ref.inp) return;
  const down = P.inputs.has("subject") && !isWired(node, "subject") && bgStandsDown(st, currentSnap(st, isWired(node, "background"))?.fdefs);
  const val = down ? "" : ref.def;
  if (ref.inp.value !== val) ref.inp.value = val;
  ref.inp.placeholder = !down ? ref.def : st.fields.subject.trim() ? L("无需背景：主体已说明地点") : BG_HINT;
}

function fieldBtn(content, title, aria, svg = false, cls = "") {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "pix-presets-freset" + (cls ? " " + cls : "");
  if (svg) b.innerHTML = content; else b.textContent = content;
  b.title = title;
  b.setAttribute("aria-label", aria);
  return b;
}

// The open box shows all its lines, up to 5 (then it scrolls); one read, one write.
// Small boxes: it also widens to the LEFT over its label (layout px: offsets are not touched by the canvas
// zoom), so the buttons on its right stay usable while you type. A big box is already full width and its buttons
// sit under its name on the left, so it only grows down (widening would cover them).
function fitOpen(inp) {
  if (!inp.classList.contains("is-open")) return;
  const cell = inp.parentElement;
  const grid = inp.closest(".pix-presets-fields");
  const one = !!grid?.classList.contains("is-big");
  const dx = !one && grid && cell ? cell.offsetLeft - grid.offsetLeft : 0;
  inp.style.left = dx ? -dx + "px" : "";
  inp.style.width = dx ? `calc(100% + ${dx}px)` : "";
  const base = one ? Math.max(REST_MIN(inp), cell?.offsetHeight || 0) : 22;   // never smaller than it was at rest
  const lines = one ? 8 : 5;   // a big box opens over what is below it, which has room for 8 lines
  const lh = lineH(inp);
  inp.style.height = base + "px";
  inp.style.height = Math.max(base, Math.min(inp.scrollHeight + 2, lines * lh + 8)) + "px";
}

// 行高跟随输入框实际字号（用户把 ComfyUI Textarea font size 拉到 24px 时不能再用写死 14px）。
const lineH = (inp) => {
  const v = parseFloat(getComputedStyle(inp).lineHeight);
  return Number.isFinite(v) && v > 0 ? v : 14;
};
// 标签与操作按钮在输入框上方独立一行，输入框最低两行且不小于 38px（24px 字号档按行高自动抬高）。
const REST_MIN = (inp) => Math.max(2 * lineH(inp) + 8, 38);
const REST_MAX = (inp) => 4 * lineH(inp) + 8;
const PREV_MIN = 62;   // 成品提示词最小可视高度
// 宽度硬下限：Vue 松手回弹 + P.ro 读档兜底 + Classic onResize 三处共用同一个口径。
function snapNodeWidth(node) {
  if (node?.size && node.size[0] < MIN_W) node.size[0] = MIN_W;
}
function fitRest(node) {
  const P = node?._pixPP;
  const grid = P?.fields;
  if (!grid || !P.inputs || grid.offsetWidth < 100) return;
  const big = grid.classList.contains("is-big");
  const refs = [...P.inputs.values()].filter((r) => !r.inp.classList.contains("is-open"));
  if (!big) {
    for (const { inp } of refs) {
      inp.parentElement.style.height = "";
      inp.parentElement.classList.toggle("is-more", inp.value.includes("\n") || inp.scrollWidth > inp.clientWidth + 1);
    }
    return;
  }
  for (const { inp } of refs) inp.style.height = inp.parentElement.style.height = REST_MIN(inp) + "px";
  // App mode lays the face out in flow (the preview shows all its text), so there is always room there
  let room = P.root.closest('[data-testid="app-mode-widget-item"]') ? 1e6 : Math.max(0, P.pv.offsetHeight - PREV_MIN);
  for (const { inp } of refs) {
    const need = inp.scrollHeight + 2;
    const lh = lineH(inp), rmin = REST_MIN(inp), rmax = REST_MAX(inp);
    // whole lines only: a short node showed half a line under the last one
    const h = rmin + lh * Math.max(0, Math.floor((Math.min(need, rmax, rmin + room) - rmin) / lh));
    room -= h - rmin;
    inp.style.height = inp.parentElement.style.height = h + "px";
    inp.parentElement.classList.toggle("is-more", need > h + 1);
  }
}

// The prompt text, with what a wire brings ("(subject from the wire)") and the second style in the accent colour. Text nodes only, never
// HTML.
const WIRE_SPLIT = new RegExp("(" + Object.values(WIRE_LABELS).map((s) => s.replace(/[()]/g, "\\$&")).join("|") + ")");
// `note` = the green explanation above the prompt (Random / All / the dice), "" for none. It ends its own line, so
// the box's text stays "note\nprompt" as before (the tests read it so).
function setPreview(el, text, mix = null, note = "") {
  const part = mix ? mixPart(mix.style) : "";
  const at = part ? text.indexOf(part) : -1;
  const key = note + "\u0000" + text + "\n" + (at < 0 ? "" : at + ":" + part.length);
  if (el._pixKey === key) return;
  el._pixKey = key;
  el.textContent = "";
  if (note) {
    const n = document.createElement("span");
    n.className = "pix-presets-note";
    n.textContent = note + "\n";
    el.append(n);
  }
  if (at < 0) { addWords(el, text); return; }
  addWords(el, text.slice(0, at));
  const s = document.createElement("span");
  s.className = "pix-presets-wired";
  s.textContent = part;
  el.append(s);
  addWords(el, text.slice(at + part.length));
}
function addWords(el, text) {
  text.split(WIRE_SPLIT).forEach((p, i) => {
    if (!p) return;
    if (i % 2) {
      const s = document.createElement("span");
      s.className = "pix-presets-wired";
      s.textContent = p;
      el.append(s);
    } else el.append(p);
  });
}

// ---- dropdowns ------------------------------------------------------------------------------
function openCategoryMenu(node) {
  const st = readState(node);
  openPopup(node._pixPP.cat, {
    current: st.cat,
    items: () => {
      const out = [];
      const nf = favorites().length;
      const nr = recent().length;
      // From where Random picks: every category at once is a list of its own, first (12-16, the user's plan)
      out.push({ id: ALL, label: L("全部预设"), sub: String(presetsOf(ALL).length) });
      out.push({ id: FAV, label: L("★ 收藏"), sub: String(nf), disabled: !nf });
      out.push({ id: RECENT, label: L("最近使用"), sub: String(nr), disabled: !nr });
      let group = null;
      for (const c of categories()) {
        if (c.group !== group) { group = c.group; out.push({ header: true, label: group }); }
        out.push({ id: c.id, label: c.name, sub: String(presetsOf(c.id).length), dot: c.src === "mine" ? "mine" : null });
      }
      return out;
    },
    onPick: (it) => {
      const s = readState(node);
      s.cat = it.id;
      if (it.id === ALL && s.run === "all") s.run = "one";   // All is greyed in All presets (readState heals it too)
      const list = presetsOf(it.id);
      if (list.length && !list.some((p) => p.id === s.id)) {
        s.id = list[0].id;
        s.snap = makeSnap(list[0]);
      }
      commit(node, s);
    },
  });
}

const dotOf = (p) => (p.src === "mine" ? "mine" : p.src === "edited" ? "edited" : "ours");

// Every category, every word must be found in the name, the words, an old name (aka) or the category. Names that
// START with the query come first, then names that contain it, then the rest (in our order). Accents do not
// matter, on either side ("acuarela" finds "acuarelă", the user 12-15: prompts in other languages).
const fold = foldText;
function searchHits(q) {
  const ql = fold(q).trim();
  const words = ql.split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const hits = [];
  // a Pixa Favorites member is also in its home category: list it ONCE (EP48 bug hunt 12-19, Semirhaged). The list
  // categories go LAST, so a hit shows its home category; "pixa favorites" still finds them through the list's name.
  const seen = new Set();
  const cats = categories();
  const isList = (c) => Array.isArray(c.members);
  for (const c of [...cats.filter((c) => !isList(c)), ...cats.filter(isList)]) {
    for (const p of presetsOf(c.id)) {
      if (seen.has(p.id)) continue;
      const name = fold(styleName(p.name));
      const zh = fold(p.name + " " + p.sub + " " + (p.aka || []).join(" ") + " " + c.name);
      const hay = name + " " + zh + " " + fold((p.style || "") + " ");
      if (!words.every((w) => hay.includes(w))) continue;
      seen.add(p.id);
      const rank = name.startsWith(ql) ? 0 : words.every((w) => name.includes(w)) ? 1 : 2;
      hits.push({ id: p.id, label: p.name, sub: c.name, dot: dotOf(p), p, rank });
    }
  }
  return hits.sort((a, b) => a.rank - b.rank).slice(0, 200);   // a stable sort keeps our order inside a rank
}

function presetItems(cat) {
  const row = (p) => ({ id: p.id, label: (p.fav ? "★ " : "") + p.name, sub: p.sub || "", dot: dotOf(p), p });
  if (cat !== ALL) return presetsOf(cat).map(row);
  // All presets: the same order as the arrows, under a header per category so 500+ names stay findable
  const out = [];
  for (const c of categories()) {
    const list = presetsOf(c.id);
    if (!list.length) continue;
    out.push({ header: true, label: c.name });
    for (const p of list) out.push(row(p));
  }
  return out;
}

function openPresetMenu(node) {
  const st = readState(node);
  openPopup(node._pixPP.preset, {
    current: st.id,
    filter: true,
    placeholder: L("搜索全部分类"),
    items: (q) => (q ? searchHits(q) : presetItems(st.cat)),
    onPick: (it) => selectPreset(node, it.p, { keepCat: true }),
  });
}

// ---- Mix with ---------------------------------------------------------------------------------------------------
function setMix(node, p) {
  if (!mixable(p)) { toast(`${styleName(p.name)} ${L("不能混搭，请挑一个风格")}`, "info"); return false; }
  const s = readState(node);
  if (p.id === s.id) { toast(L("已经选过第一种风格了，换一个"), "info"); return false; }
  s.mix = mixSnap(p, mixRandom(s));   // the dice stays on: it now draws from this style's category
  pushRecent(p.id);
  commit(node, s);
  return true;
}

// The same list as the preset's, every category, only what can be mixed
const BROWSE = "__browse";
function openMixMenu(node, anchor) {
  const P = node._pixPP;
  const st = readState(node);
  const ok = (it) => it.header || (it.p.id !== st.id && mixable(it.p));
  openPopup(anchor || (st.mix ? P.mixSel : P.mixAdd), {
    current: st.mix?.id || null,
    filter: true,
    placeholder: L("搜索第二种风格"),
    items: (q) => {
      if (q) return searchHits(q).filter(ok);
      const list = presetItems(ALL).filter(ok).filter((it, i, a) => !it.header || (a[i + 1] && !a[i + 1].header));
      return [{ id: BROWSE, label: L("用图库浏览…") }, ...list];
    },
    onPick: (it) => {
      if (it.id !== BROWSE) { setMix(node, it.p); return; }
      const first = currentSnap(st);
      openGallery(node, {
        select: (p) => setMix(node, p), cat: st.mix?.cat || ALL, focusId: st.mix?.id || st.id,
        note: `${L("挑选第二种风格，与 ")}${first?.name || L("第一种风格")}${L(" 混搭")}`,
      });
    },
  });
}

function swapMix(node) {
  const s = readState(node);
  const first = s.snap?.id === s.id ? s.snap : makeSnap(findPreset(s.id));
  if (!s.mix || !first || s.mix.rnd) return;   // greyed with the dice on
  const p = s.mix;
  if (!presetsOf(s.cat).some((x) => x.id === p.id)) s.cat = p.cat;
  s.id = p.id;
  s.snap = p;
  s.mix = first;
  commit(node, s);
}

// The search box in the slot band: the list drops down under it while you type in it; a pick jumps to the
// preset's own category (in All presets it stays there: every shown preset is in that list).
function openBandSearch(node) {
  const P = node._pixPP;
  openPopup(P.q, {
    input: P.qi,
    // no "current": the highlight jumped to the current preset when it was among the hits, so Enter re-picked it
    // instead of the first hit (help: L("按回车选第一个"))
    current: null,
    items: (q) => searchHits(q),
    onPick: (it) => { P.qi.value = ""; P.qi.blur(); selectPreset(node, it.p); },
  });
}

// ---- big view (improvement 7) ---------------------------------------------------------------
function openBig(node) {
  const st = readState(node);
  const snap = currentSnap(st, isWired(node, "background"));
  if (!snap) return;
  const url = pictureUrl(findPreset(st.id));
  const mix = mixNow(node, st);
  const url2 = url && mix ? pictureUrl(findPreset(mix.id)) : "";
  const name = styleName(snap.name) + (mix ? " + " + styleName(mix.name) : "");
  const ov = document.createElement("div");
  ov.className = "pix-presets-big";
  const box = document.createElement("div");
  box.className = "pix-presets-big-in";
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-label", name);
  if (url) {
    const img = document.createElement("img");
    img.className = "pix-presets-big-pic";
    img.alt = name;
    img.src = url;
    if (url2) {
      const two = document.createElement("div");
      two.className = "pix-presets-big-two";
      const b2 = secondPic(url2);
      b2.classList.add("pix-presets-big-pic");
      two.append(img, b2, dualPlus());
      box.append(two);
      const labs = document.createElement("div");
      labs.className = "pix-presets-big-two-lab";
      const l1 = document.createElement("span");
      l1.textContent = L("① 画法"); l1.setAttribute("data-i18n", "① 画法");
      const l2 = document.createElement("span");
      l2.textContent = L("② 色彩氛围"); l2.setAttribute("data-i18n", "② 色彩氛围");
      labs.append(l1, l2);
      box.append(labs);
    } else box.append(img);
  }
  const t = document.createElement("div"); t.className = "pix-presets-big-t"; t.textContent = name;
  const c = document.createElement("div"); c.className = "pix-presets-big-c"; c.textContent = catName(snap.catName) + (mix && mix.catName !== snap.catName ? " + " + catName(mix.catName) : "");
  const x = document.createElement("div"); x.className = "pix-presets-big-x";
  const wired = wiredBoxes(node);
  setPreview(x, previewTextIn(st, wired, promptDisplayLang()), mix);
  const b = document.createElement("div"); b.className = "pix-presets-big-b";
  const bc = document.createElement("button"); bc.textContent = L("复制");
  const bx = document.createElement("button"); bx.textContent = L("关闭"); bx.className = "is-primary";
  b.append(bc, bx);
  let bRaw = null;
  if (promptOutputLang() === "zh") {
    bRaw = document.createElement("button"); bRaw.textContent = L("复制英文原文");
    b.insertBefore(bRaw, bx);
  }
  box.append(t, c, x, b);
  ov.append(box);
  const close = () => { ov.remove(); window.removeEventListener("keydown", onKey, true); };
  const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
  ov.addEventListener("pointerdown", (e) => { if (e.target === ov) close(); });
  bx.addEventListener("click", close);
  bc.addEventListener("click", () => copyText(previewTextIn(readState(node), wired, promptOutputLang()), bc));
  if (bRaw) bRaw.addEventListener("click", () => copyText(previewTextIn(readState(node), wired, "en"), bRaw));
  window.addEventListener("keydown", onKey, true);
  document.body.append(ov);
  bx.focus();
}

async function copyText(text, btn) {
  try {
    await navigator.clipboard.writeText(text);
    flash(btn, L("已复制"));
  } catch (_e) {
    toast(L("浏览器不允许复制，请选中文字按 Ctrl+C"), "warn");
  }
}

// ---- events ---------------------------------------------------------------------------------
function wire(node) {
  const P = node._pixPP;
  const key = (el, fn) => el.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fn(); } });
  P.cat.addEventListener("click", () => openCategoryMenu(node));
  key(P.cat, () => openCategoryMenu(node));
  P.preset.addEventListener("click", () => openPresetMenu(node));
  key(P.preset, () => openPresetMenu(node));
  P.qi.addEventListener("input", () => {
    if (!P.qi.value.trim()) { if (isPopupOpenFor(P.q)) closePopup(); return; }
    if (!isPopupOpenFor(P.q)) openBandSearch(node);
  });
  P.qi.addEventListener("focus", () => { if (P.qi.value.trim() && !isPopupOpenFor(P.q)) openBandSearch(node); });
  P.qi.addEventListener("keydown", (e) => { if (passComfyShortcut(e, P.qi)) return; e.stopPropagation(); });
  P.mixAdd.addEventListener("click", () => openMixMenu(node, P.mixAdd));
  P.mixAdd2.addEventListener("click", () => openMixMenu(node, P.mixAdd2));
  const setCat = (id) => {
    const s = readState(node);
    if (s.cat === id) return;
    if (!presetsOf(id).length) { toast(id === FAV ? L("暂无收藏。点卡片上的星标即可加入收藏。") : L("这里还没有内容。"), "info"); return; }
    s.cat = id;
    const list = presetsOf(id);
    if (list.length && !list.some((p) => p.id === s.id)) { s.id = list[0].id; s.snap = makeSnap(list[0]); }
    if (s.run === "all" && id === ALL) s.run = "one";
    commit(node, s);
  };
  P.qFav.addEventListener("click", () => setCat(FAV));
  P.qRecent.addEventListener("click", () => setCat(RECENT));
  const toggleStrategy = () => {
    const open = P.strategy.classList.toggle("is-open");
    P.strategyH.setAttribute("aria-expanded", open ? "true" : "false");
    P.strategyChev.innerHTML = xhIconHTML(open ? "chevron-down" : "chevron-right", { size: 12, color: "current" });
  };
  P.strategyH.addEventListener("click", toggleStrategy);
  key(P.strategyH, toggleStrategy);
  // a greyed row (Edit mode) takes no clicks: CSS stops the mouse, this the keyboard
  const mixRowOn = () => !P.mix.classList.contains("is-edit");
  P.mixSel.addEventListener("click", () => { if (mixRowOn()) openMixMenu(node); });
  key(P.mixSel, () => { if (mixRowOn()) openMixMenu(node); });
  P.mixSwap.addEventListener("click", () => swapMix(node));
  P.mixDice.addEventListener("click", () => {
    const s = readState(node);
    if (!s.mix) return;
    if (s.mix.rnd) delete s.mix.rnd; else s.mix.rnd = true;
    commit(node, s);
  });
  P.mixX.addEventListener("click", () => { const s = readState(node); delete s.mix; commit(node, s); });
  P.prev.addEventListener("click", () => step(node, -1));
  P.next.addEventListener("click", () => step(node, 1));
  P.pic.addEventListener("click", () => openBig(node));
  const setMode = (m) => { const s = readState(node); if (s.mode !== m) { s.mode = m; commit(node, s); } };
  P.bT2i.addEventListener("click", () => setMode("t2i"));
  P.bEdit.addEventListener("click", () => setMode("edit"));
  const setRun = (r) => { const s = readState(node); if (s.run !== r) { s.run = r; commit(node, s); } };
  P.rOne.addEventListener("click", () => setRun("one"));
  P.rRnd.addEventListener("click", () => setRun("random"));
  P.rAll.addEventListener("click", () => setRun("all"));
  P.fav.addEventListener("click", () => { const s = readState(node); if (findPreset(s.id)) toggleFavorite(s.id); });
  for (const b of P.dDisplay) b.addEventListener("click", () => setPromptDisplay(b.dataset.v));
  for (const b of P.dOutput) b.addEventListener("click", () => setPromptOutput(b.dataset.v));
  P.copyRaw.addEventListener("click", () => copyText(previewTextIn(readState(node), wiredBoxes(node), "en"), P.copyRaw));
  P.copy.addEventListener("click", () => copyText(previewTextIn(readState(node), wiredBoxes(node), promptOutputLang()), P.copy));
  P.browse.addEventListener("click", () => openGallery(node, { select: (p, from) => selectPreset(node, p, { keepCat: false, fromCat: from }) }));
  P.updUse.addEventListener("click", () => {
    const s = readState(node);
    const p = findPreset(s.id);
    const p2 = s.mix && findPreset(s.mix.id);
    if (p && s.run === "one") s.snap = makeSnap(p);   // Random / All run the live presets: the bar is about the second style
    if (p2) s.mix = mixSnap(p2, mixRandom(s));
    if (p || p2) commit(node, s);
  });
}

// Re-render every node that is in the workflow (root + subgraphs) when the library changes. A walk, not a
// module-level set: a set would keep every Ctrl+C copy (a clone that never gets onRemoved) alive (VC#8).
onLibraryChange(() => {
  for (const n of nodeIndex().values()) if (n._pixPP) render(n);
});

// 端口名中文化：契约名（subject/background/prompt/name）不动，只设 slot.label 覆盖官方 localized_name。
// 两套画布都吃 label（Nodes 2.0 InputSlot/OutputSlot.vue；Classic LGraphNode.ts）。
const SLOT_LABELS = {
  zh: { subject: "主体", background: "背景", prompt: "提示词", name: "名称" },
  en: { subject: "subject", background: "background", prompt: "prompt", name: "name" },
};
function applySlotLabels(node) {
  if (!node) return;
  const pack = SLOT_LABELS[currentLang() === "en" ? "en" : "zh"];
  for (const arr of [node.inputs, node.outputs]) {
    for (const s of arr || []) {
      const lb = pack[s.name];
      if (lb && s.label !== lb) s.label = lb;
    }
  }
  try {
    node.graph?.trigger?.("node:slot-label:changed", { nodeId: node.id, slotType: 1 });
    node.graph?.trigger?.("node:slot-label:changed", { nodeId: node.id, slotType: 2 });
  } catch (_) {}
  node.setDirtyCanvas?.(true, true);
}

setLangRerender(() => {
  for (const n of app.graph?._nodes || []) {
    applySlotLabels(n);
    if (!n?._pixPP) continue;
    paintStaticLabels(n._pixPP);
    render(n);
  }
});
// 提示词显示 / 输出开关变动：只重刷节点预览与胶囊态；hidden 契约与出图结果永不改变。
onPromptLangChanged(() => {
  for (const n of app.graph?._nodes || []) if (n?._pixPP) render(n);
});

app.registerExtension({
  name: "XiaoHei.PromptPresets",
  setup() {
    // 页面一开就预热 1239 条内置库，避免拖出节点时停在「载入中…」
    loadLibrary();
  },
  beforeRegisterNodeDef(nodeType, nodeData) {
    if (nodeData.name !== CLASS) return;
    capComputeSizeInNodes2(nodeType);

    const origCreated = nodeType.prototype.onNodeCreated;
    nodeType.prototype.onNodeCreated = function () {
      const r = origCreated?.apply(this, arguments);
      const node = this;
      if (node.size[0] < DEFAULT_W) node.size[0] = DEFAULT_W;
      if (node.size[1] < DEFAULT_H) node.size[1] = DEFAULT_H;   // a saved node gets its own size back in configure()
      const bornInLoad = isGraphLoading();
      applySlotLabels(node);
      queueMicrotask(() => {
        injectCSS();
        applySlotLabels(node);
        const P = buildFace();
        node._pixPP = P;
        installCanvasZoomPassthrough(P.root);
        installNodeAccent(node, P.root);
        const widget = node.addDOMWidget("presets", "xh_prompt_presets", P.root, {
          serialize: false,
          getMinHeight: () => WIDGET_MIN_H,   // a CONSTANT (VC#18): never the live content
        });
        applyAdaptiveCanvasOnly(widget);
        labelFromNodeTitle(node, widget);   // App mode shows the node's title, not the widget's name
        wire(node);
        // A new size re-wraps the boxes or changes their room: fit them again (fitRest). Also the first real layout.
        // 同时按实测宽度切紧凑档、兜底修正老存档/读档过窄的节点（读档不靠 onResize，必须这里收口）。
        let last = "";
        P.ro = new ResizeObserver(() => {
          const PP = node._pixPP;
          const w = PP?.root.offsetWidth || 0;
          const key = w + "x" + (PP?.root.offsetHeight || 0);
          if (w < 100 || key === last) return;
          last = key;
          PP.root.classList.toggle("is-compact", (node.size?.[0] || w) < COMPACT_W);
          if (node.size?.[0] < MIN_W || w < MIN_W - 6) snapNodeWidth(node);
          fitRest(node);
        });
        P.ro.observe(P.root);
        // Nodes 2.0 忽略 min-width / min-height：拖拽中钉住内容实测高，松手把宽高回弹到不挤压的地板。
        // 高度不能只拿 measureRootContent 当 node.size[1]：node 还含标题栏/端口区与 DOM 边框余量；
        // 更不能按「当前溢出量往上加」——guard 同步 + 双帧会跑两次，若第一帧的 node.size[1] 尚未刷到
        // DOM，第二次会把同一段溢出重复累加，节点越弹越高留一大片空白（真机慢帧实测）。
        // 改为按内容真实高算绝对目标值，幂等：重复调用得到同一个高度，不会累加或过冲。
        P.floorOff = installResizeFloor(
          P.root,
          () => measureRootContent(P.root),
          () => {
            snapNodeWidth(node);
            const guard = () => {
              const nodeEl = P.root.closest(".lg-node");
              const nr = nodeEl?.getBoundingClientRect();
              if (!nr) return;
              const scale = node.size?.[0] ? nr.width / node.size[0] : 1;
              if (!(scale > 0.1)) return;
              const rr = P.root.getBoundingClientRect();
              const chrome = (rr.top - nr.top) / scale;                          // 标题栏 + 端口区
              const domExtra = Math.max(0, nr.height / scale - node.size[1]);    // DOM 框相对 node.size 的边框余量
              const need = Math.ceil(chrome + measureRootContent(P.root) - domExtra + 10);
              if (need > node.size[1]) node.size[1] = need;
            };
            P.root.classList.toggle("is-compact", (node.size?.[0] || 0) < COMPACT_W);
            guard();
            requestAnimationFrame(() => requestAnimationFrame(guard));
          }
        );
        // A fresh drop (never on the load path): core's own height so the first Ctrl+Z cannot grow it (VC#28).
        if (!bornInLoad && !isGraphLoading() && !isVueNodes()) growToCoreMinHeight(node);
        render(node);
        // Nothing is written here, ever (VC#18): an untouched node runs the live default preset, and its
        // own copy (snap) is taken the first time the user picks something.
        loadLibrary().then(() => { if (node._pixPP) render(node); });
      });
      return r;
    };

    const origConfigure = nodeType.prototype.onConfigure;
    nodeType.prototype.onConfigure = function () {
      const r = origConfigure?.apply(this, arguments);
      applySlotLabels(this);
      render(this);
      return r;
    };

    const origConn = nodeType.prototype.onConnectionsChange;
    nodeType.prototype.onConnectionsChange = function () {
      const r = origConn?.apply(this, arguments);
      render(this);   // DOM only: no saved state, so no loading gate needed (VC#19)
      return r;
    };

    const origResize = nodeType.prototype.onResize;
    nodeType.prototype.onResize = function (size) {
      if (!isVueNodes() && !isGraphLoading()) {
        if (size[0] < MIN_W) size[0] = MIN_W;
      }
      return origResize?.apply(this, arguments);
    };

    const origRemoved = nodeType.prototype.onRemoved;
    nodeType.prototype.onRemoved = function () {
      closePopup();
      this._pixPP?.ro?.disconnect();
      this._pixPP?.floorOff?.();
      this._pixPP = null;
      return origRemoved?.apply(this, arguments);
    };
  },
});

// ---- Run: decide what runs, inject it (VC#9). Subgraph-safe node lookup (Prompt Each's index) ----
function nodeIndex() {
  const index = new Map();
  const visit = (graph) => {
    if (!graph) return;
    for (const n of graph._nodes || graph.nodes || []) {
      if (!n) continue;
      if (n.comfyClass === CLASS || n.type === CLASS) index.set(String(n.id), n);
      const inner = n.subgraph || n.graph || n._graph;
      if (inner && inner !== graph) visit(inner);
    }
  };
  visit(app.graph);
  return index;
}
function findNode(index, promptId) {
  const s = String(promptId);
  if (index.has(s)) return index.get(s);
  const tail = s.includes(":") ? s.slice(s.lastIndexOf(":") + 1) : null;
  return tail && index.has(tail) ? index.get(tail) : null;
}

const origGraphToPrompt = app.graphToPrompt;
app.graphToPrompt = async function (...args) {
  let index = null;
  try {
    index = nodeIndex();
    if (index.size) {
      await loadLibrary();
      // PRE-PASS, before ComfyUI serializes: Random picks now and keeps the pick on the node, so the
      // workflow saved with the picture records which preset made it (improvement 5, Seed's way).
      for (const node of index.values()) {
        if (node.mode === 2 || node.mode === 4) continue;
        const st = readState(node);
        // The dice on the Mix with row (12-18): This one and Random draw the second style here too, on the node, so the
        // saved workflow says which pair made the picture. All draws one per preset in runItems.
        const dice = mixRandom(st) && st.run !== "all";
        if (st.run !== "random" && !dice) continue;
        let changed = false;
        if (st.run === "random") {
          // The pick runs in the mode the face SHOWED (Quick rule 6): randomPick filters by it, so it must also be the
          // stored mode, or a style picked while an Edit prompt showed Edit ran its Text to image text (review 12-16:
          // All presets mixes edit prompts and styles, 29 of 30 Runs sent t2i)
          st.mode = runMode(st);
          const p = randomPick(st, st.id);
          if (p) { st.id = p.id; st.snap = makeSnap(p); changed = true; }
        }
        const first = dice && runMode(st) === "t2i" ? currentSnap(st) : null;
        if (first && canMix(first.tpl?.t2i, first.style)) {
          const m = drawSecond(st, st.id);
          if (m) { st.mix = mixSnap(m, true); changed = true; }
        }
        if (changed) { writeState(node, st); render(node); }
      }
    }
  } catch (e) {
    console.error("XiaoHei.PromptPresets: 随机挑选失败", e);
  }
  const result = await origGraphToPrompt.apply(this, args);
  try {
    const prompt = result?.output;
    if (prompt && typeof prompt === "object" && index?.size) {
      for (const key of Object.keys(prompt)) {
        const entry = prompt[key];
        if (!entry || entry.class_type !== CLASS) continue;
        const node = findNode(index, key);
        if (!node) continue;
        entry.inputs = entry.inputs || {};
        entry.inputs.XHPromptPresetsState = JSON.stringify({ v: 1, items: runItems(readState(node), isWired(node, "background")) });
      }
    }
  } catch (e) {
    console.error("XiaoHei.PromptPresets: graphToPrompt 注入失败", e);
  }
  return result;
};
