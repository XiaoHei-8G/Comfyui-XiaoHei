import { L, catName, styleName, displayName } from "./i18n.mjs";
// Prompt Presets gallery: the drawer (edit a preset, a category's templates, a new category) and
// Import / Export. Every change is ONE saveUser() of the user file (store.mjs), never a file per preset.
// Import always shows a preview first and imported presets become YOURS (new u- ids); ours never change.
import { passComfyShortcut } from "../shared/text_shortcuts.mjs";
import { followSpellcheck } from "../shared/spellcheck.mjs";
import {
  categories, category, presetsOf, findPreset, pictureUrl, saveUser, newUserId, lib, toast, templateFor, fieldDefsFor,
  loadLibrary, T2I_NEW, EDIT_NEW, SUBJ_NEW,
} from "./store.mjs";
import { readState, finalText, finalTextIn, presetDefs, groundOf } from "./state.mjs";
import { promptOutputLang } from "./prompt_lang.mjs";
import { openPopup } from "./popup.mjs";

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const MAX_PIC = 160000;            // nodes/_prompt_presets_helpers.py MAX_PICTURE
const PICTURE_RE = /^data:image\/(?:webp|png|jpeg|avif);base64,[A-Za-z0-9+/=]+$/;   // the same file's _PICTURE_RE
const MAX_IMPORT = 30 * 1024 * 1024;
// the preset editor's "+ New category" choice: the category is made together with the preset, in ONE save
const NEW_CAT = "__new_category";
const newCatEntry = (id, name) => ({ id, name, group: L("我的"), templates: { t2i: T2I_NEW, edit: EDIT_NEW },
  fields: { subject: { label: L("主体"), default: SUBJ_NEW } } });

// Returns a check: is THIS editor still the open one? A save that ends after Cancel must not close the next editor.
function drawer(g, html) {
  const no = g.drawerNo = (g.drawerNo || 0) + 1;
  g.drawer.oninput = null;   // the drawer element lives as long as the gallery: drop the last editor's listener
  g.drawer.hidden = false;
  g.drawer.innerHTML = html;
  for (const el of g.drawer.querySelectorAll("input[type=text], textarea")) {
    followSpellcheck(el);
    el.addEventListener("keydown", (e) => { if (passComfyShortcut(e, el)) return; e.stopPropagation(); });
  }
  const first = g.drawer.querySelector("input[type=text], textarea");
  setTimeout(() => first?.focus(), 0);
  return () => g.drawerNo === no && !g.drawer.hidden && g.drawer.isConnected;   // Esc and closing the gallery count too
}
function closeDrawer(g) { g.drawerNo = (g.drawerNo || 0) + 1; g.drawer.hidden = true; g.drawer.textContent = ""; }

function sampleValues(g, p, mode, lang) {
  const st = g.node ? readState(g.node) : { fields: {} };
  const tpl = templateFor(p, mode);
  if (!tpl) return "";
  return lang === "zh"
    ? finalTextIn(st, tpl, presetDefs(p, mode), p.style, mode, null, null, groundOf(p), "zh")
    : finalText(st, tpl, presetDefs(p, mode), p.style, mode, null, null, groundOf(p));
}

export async function copyPresetText(g, p, lang = promptOutputLang()) {
  const t = sampleValues(g, p, templateFor(p, "t2i") ? "t2i" : "edit", lang);
  try { await navigator.clipboard.writeText(t); toast(L("已复制：") + styleName(p.name)); }
  catch (_e) { toast(L("浏览器不允许复制。"), "warn"); }
}

// ---- pictures: shrunk in the browser to 256 px, WebP (a JPEG where the canvas cannot make WebP) ----
function shrinkPicture(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const S = 256;
      const c = document.createElement("canvas");
      c.width = S; c.height = S;
      const s = Math.max(S / img.naturalWidth, S / img.naturalHeight);
      const w = img.naturalWidth * s, h = img.naturalHeight * s;
      c.getContext("2d").drawImage(img, (S - w) / 2, (S - h) / 2, w, h);
      for (const [type, q] of [["image/webp", 0.82], ["image/webp", 0.6], ["image/jpeg", 0.8], ["image/jpeg", 0.55]]) {
        const d = c.toDataURL(type, q);
        if (d.startsWith("data:" + type) && d.length <= MAX_PIC) return resolve(d);
      }
      reject(new Error(L("缩小后图片仍然太大。")));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(L("这个文件不是浏览器能打开的图片。"))); };
    img.src = url;
  });
}

function pickFile(accept) {
  return new Promise((resolve) => {
    const inp = document.createElement("input");
    inp.type = "file";
    inp.accept = accept;
    inp.onchange = () => resolve(inp.files?.[0] || null);
    inp.click();
  });
}

// ---- edit a preset ------------------------------------------------------------------------------
// p null = new; p ours = your copy in its place (L("恢复原版") removes it); duplicate = a new one of yours.
export function openEditor(g, p, { duplicate = false, cat = null } = {}) {
  const isNew = !p || duplicate;
  const base = p || { name: "", cat: cat || categories()[0]?.id, style: "", text: {} };
  const f = {
    name: duplicate ? base.name + L(" 副本") : base.name, cat: base.cat, style: base.style || "",
    t2i: base.text?.t2i || "", edit: base.text?.edit || "", pic: base.picture_data || "", fields: base.fields || null,
    ground: groundOf(base),
  };
  const title = isNew ? (duplicate ? `${L("复制")} "${esc(styleName(base.name))}"` : L("新预设"))
    : base.src === "ours" ? `${L("你的那份「")}${esc(styleName(base.name))}${L("」")}` : `${L("编辑")} "${esc(styleName(base.name))}"`;
  const mineOpen = drawer(g, `<h3>${title}</h3>
    ${!isNew && base.src === "ours" ? `<div class="pix-pgal-hint">${L("保存后你的版本会保留在原位；卡片菜单里的「恢复原版」可还原自带版本。")}</div>` : ""}
    <label>${L("名称")}<input type="text" data-f="name" maxlength="80" value="${esc(f.name)}"></label>
    <label>${L("分类")}<button class="pix-pgal-b" data-f="cat" type="button"></button></label>
    <div data-newcat style="display:none;flex-direction:column;gap:4px">
      <label>${L("新分类名称")}<input type="text" data-f="newcat" maxlength="80" placeholder="${L("我的风格")}"></label>
      <div class="pix-pgal-hint">${L("保存后建在「我的」下；风格词前后的套话以后可用「模板」修改。")}</div>
    </div>
    <label>${L("风格词")}<textarea data-f="style" rows="3">${esc(f.style)}</textarea></label>
    <div class="pix-pgal-hint">${L("会填进分类模板的 {style} 位置。写你看到的东西：笔触、颜色、材质、背景。")}</div>
    <label>${L("备用背景（可选）")}<input type="text" data-f="ground" maxlength="300" value="${esc(f.ground)}" placeholder="${L("柔和的奶油到青绿渐变背景")}"></label>
    <div class="pix-pgal-hint">${L("用于绘制与平面风格：背景框留空且主体未写地点时替代纯色底。建议以 on / against / in 开头。")}</div>
    <label>${L("自定义文生图文字（可选）")}<textarea data-f="t2i" rows="2">${esc(f.t2i)}</textarea></label>
    <label>${L("自定义编辑文字（可选）")}<textarea data-f="edit" rows="2">${esc(f.edit)}</textarea></label>
    <div class="pix-pgal-hint">${L("留空 = 用分类模板。可用 {subject} 与 {style}；其他 {word} 会在节点上变成输入框。文生图下背景默认接在 {subject} 后，写 {background} 可换位置。")}</div>
    <div class="pix-pgal-hint">${L("用节点输入框预览：")}</div>
    <div class="pix-pgal-prev" data-prev></div>
    <div class="pix-pgal-row"><div class="pix-pgal-picbox" data-pic></div>
      <div style="display:flex;flex-direction:column;gap:6px"><button class="pix-pgal-b" data-a="pic" type="button">${L("从文件选配图")}</button>
      <button class="pix-pgal-b" data-a="nopic" type="button">${L("移除配图")}</button>
      <span class="pix-pgal-hint">${L("也可把图片拖到方框上。")}</span></div></div>
    <div class="pix-pgal-foot"><button class="pix-pgal-b" data-a="cancel">${L("取消")}</button><button class="pix-pgal-b is-primary" data-a="save">${L("保存")}</button></div>`);
  const $ = (s) => g.drawer.querySelector(s);
  const catBtn = $("[data-f=cat]");
  const sync = () => {
    f.name = $("[data-f=name]").value; f.style = $("[data-f=style]").value;
    f.t2i = $("[data-f=t2i]").value; f.edit = $("[data-f=edit]").value; f.ground = $("[data-f=ground]").value;
    const isNewCat = f.cat === NEW_CAT;
    catBtn.textContent = (isNewCat ? L("新分类") : catName(category(f.cat)?.name) || L("挑选分类")) + "  ▼";
    $("[data-newcat]").style.display = isNewCat ? "flex" : "none";
    // a category that does not exist yet: preview with the words and the Subject example it will get
    const probe = isNewCat
      ? { ...base, cat: null, style: f.style, ground: f.ground, text: { t2i: f.t2i || T2I_NEW, edit: f.edit || EDIT_NEW },
        fields: { subject: { label: L("主体"), default: SUBJ_NEW }, ...(f.fields || {}) } }
      : { ...base, cat: f.cat, style: f.style, ground: f.ground, text: { t2i: f.t2i, edit: f.edit }, fields: f.fields || undefined };
    const lines = [];
    for (const [m, label] of [["t2i", L("文生图")], ["edit", L("编辑")]]) {
      const t = sampleValues(g, probe, m);
      lines.push(`${label}: ${t || L("（无）")}`);
    }
    $("[data-prev]").textContent = lines.join("\n\n");
    const url = f.pic || (!isNew || duplicate ? (f.pic === null ? "" : pictureUrl(base)) : "");
    $("[data-pic]").innerHTML = url ? `<img alt="" src="${esc(url)}">` : L("无配图");
  };
  g.drawer.oninput = sync;
  catBtn.addEventListener("click", () => openPopup(catBtn, {
    current: f.cat,
    items: () => {
      // first, so it is seen without scrolling the long list (the user 12-15: "it lets me pick, not add one")
      const out = [{ id: NEW_CAT, label: "+ " + L("新分类") }]; let grp = null;
      for (const c of categories({ includeHidden: true })) {
        if (c.group !== grp) { grp = c.group; out.push({ header: true, label: grp }); }
        out.push({ id: c.id, label: c.name });
      }
      return out;
    },
    onPick: (it) => { f.cat = it.id; sync(); if (it.id === NEW_CAT) $("[data-f=newcat]").focus(); },
  }));
  const setPic = async (file) => {
    if (!file) return;
    try { f.pic = await shrinkPicture(file); sync(); } catch (e) { toast(e.message, "error"); }
  };
  const box = $("[data-pic]");
  box.addEventListener("dragover", (e) => { e.preventDefault(); });
  box.addEventListener("drop", (e) => { e.preventDefault(); setPic(e.dataTransfer?.files?.[0]); });
  g.drawer.onclick = async (e) => {
    const a = e.target.closest("[data-a]")?.dataset.a;
    if (a === "cancel") closeDrawer(g);
    else if (a === "pic") setPic(await pickFile("image/*"));
    else if (a === "nopic") { f.pic = null; sync(); }
    else if (a === "save") {
      sync();
      const name = f.name.trim();
      if (!name) { toast(L("填写预设名称。"), "warn"); return; }
      if (!f.style.trim() && !f.t2i.trim() && !f.edit.trim()) { toast(L("填写风格词或自己的文字。"), "warn"); return; }
      const newCatName = f.cat === NEW_CAT ? $("[data-f=newcat]").value.trim() : "";
      if (f.cat === NEW_CAT && !newCatName) { toast(L("填写新分类名称。"), "warn"); $("[data-f=newcat]").focus(); return; }
      if (f.cat !== NEW_CAT && !category(f.cat)) { toast(L("选一个分类。"), "warn"); return; }
      const entry = { cat: f.cat, name, style: f.style.trim() };
      const text = {};
      if (f.t2i.trim()) text.t2i = f.t2i.trim();
      if (f.edit.trim()) text.edit = f.edit.trim();
      if (Object.keys(text).length) entry.text = text;
      if (f.fields) entry.fields = f.fields;
      // an emptied one is kept as "" only where it must switch OUR preset's ground off (a copy of ours lays over it)
      if (f.ground.trim() || groundOf(base.ours || base)) entry.ground = f.ground.trim();
      if (base.sub) entry.sub = base.sub;
      // A copy of ours takes our picture along (an own preset keeps its picture inside the file); without it if that fails
      if (duplicate && f.pic === "" && pictureUrl(base)) {
        e.target.disabled = true;   // one Save while the picture is read
        try {
          const r = await fetch(pictureUrl(base));
          if (r.ok) f.pic = await shrinkPicture(await r.blob());
        } catch (_e) { /* saved without a picture */ }
        e.target.disabled = false;
        if (!mineOpen()) return;   // Cancel, or another editor, while the picture was read
      }
      if (f.pic) entry.picture_data = f.pic;
      let newId = null, newCatId = null;
      e.target.disabled = true;   // a second click while it is saved would add the new preset twice
      const ok = await saveUser((u) => {
        if (newCatName) {
          newCatId = newUserId();
          u.categories.push(newCatEntry(newCatId, newCatName));
          entry.cat = newCatId;
        }
        if (isNew) {
          newId = newUserId();
          u.presets.push({ id: newId, ...entry });
        } else if (base.src === "mine") {
          const i = u.presets.findIndex((x) => x.id === base.id);
          if (i < 0) return false;
          u.presets[i] = { id: base.id, ...entry };
        } else {
          const ours = base.ours || base;
          u.presets = u.presets.filter((x) => x.replaces !== base.id);
          u.presets.push({ id: base.id, replaces: base.id, base_rev: ours.rev || base.base_rev || 1, ...entry });
        }
      });
      e.target.disabled = false;
      if (ok) {
        toast(L("已保存：") + name);
        if (!mineOpen()) return;
        closeDrawer(g);
        // a search still typed would keep showing its results instead of the new category (review 12-15)
        if (newCatId) { g.cat = newCatId; g.chip = "all"; g.q = ""; g.back.querySelector(".pix-pgal-q").value = ""; }
        if (newId || newCatId) {
          if (newId) g.focusId = newId;
          g.render?.();
          g.grid?.querySelector(".pix-pgal-card.is-cur")?.scrollIntoView({ block: "center" });
        }
      }
    }
  };
  sync();
}

// ---- a category's templates ("change one word everywhere", DESIGN.md 3) ----------------------------
export function openTemplates(g, c) {
  if (!c) return;
  const mine = c.src === "mine";
  const mineOpen = drawer(g, `<h3>${L("模板：")}${esc(catName(c.name))}</h3>
    ${mine ? `<label>${L("分类名称")}<input type="text" data-f="name" maxlength="80" value="${esc(c.name)}"></label>` : ""}
    <label>${L("文生图")}<textarea data-f="t2i" rows="3">${esc(c.templates?.t2i || "")}</textarea></label>
    <label>${L("编辑")}<textarea data-f="edit" rows="3">${esc(c.templates?.edit || "")}</textarea></label>
    <div class="pix-pgal-hint">${L("本分类的每个预设都遵循这些文字。{style} 是预设的风格词，{subject} 是主体输入框；其他 {word} 会在节点上变成一个输入框。文生图时背景框紧跟在 {subject} 后面；写 {background} 可改变位置。预设自带文字时以自带为准。")}</div>
    ${!mine && c.edited ? `<div class="pix-pgal-hint">You changed ours. L("恢复原版") brings our words back.</div>` : ""}
    <div class="pix-pgal-foot">${!mine && c.edited ? `<button class="pix-pgal-b" data-a="orig">${L("恢复原始")}</button>` : ""}
      <button class="pix-pgal-b" data-a="cancel">${L("取消")}</button><button class="pix-pgal-b is-primary" data-a="save">${L("保存")}</button></div>`);
  const $ = (s) => g.drawer.querySelector(s);
  g.drawer.onclick = async (e) => {
    const a = e.target.closest("[data-a]")?.dataset.a;
    if (a === "cancel") closeDrawer(g);
    else if (a === "orig") { if (await saveUser((u) => { delete u.template_overrides[c.id]; }) && mineOpen()) closeDrawer(g); }
    else if (a === "save") {
      const t = { t2i: $("[data-f=t2i]").value.trim() || null, edit: $("[data-f=edit]").value.trim() || null };
      const n = $("[data-f=name]")?.value.trim();   // read now: the form can be gone when a queued save starts
      const ok = await saveUser((u) => {
        if (mine) {
          const x = u.categories.find((k) => k.id === c.id);
          if (!x) return false;
          x.templates = t;
          if (n) x.name = n;
        } else {
          u.template_overrides = u.template_overrides || {};
          u.template_overrides[c.id] = t;
        }
      });
      if (ok && mineOpen()) closeDrawer(g);
    }
  };
}

export function newCategory(g) {
  const mineOpen = drawer(g, `<h3>${L("新分类")}</h3>
    <label>${L("名称")}<input type="text" data-f="name" maxlength="80" placeholder="${L("我的风格")}"></label>
    <label>${L("文生图模板")}<textarea data-f="t2i" rows="2">${esc(T2I_NEW)}</textarea></label>
    <label>${L("编辑模板")}<textarea data-f="edit" rows="2">${esc(EDIT_NEW)}</textarea></label>
    <label>${L("主体示例")}<input type="text" data-f="subj" value="${esc(SUBJ_NEW)}"></label>
    <div class="pix-pgal-foot"><button class="pix-pgal-b" data-a="cancel">${L("取消")}</button><button class="pix-pgal-b is-primary" data-a="save">${L("创建")}</button></div>`);
  const $ = (s) => g.drawer.querySelector(s);
  g.drawer.onclick = async (e) => {
    const a = e.target.closest("[data-a]")?.dataset.a;
    if (a === "cancel") closeDrawer(g);
    else if (a === "save") {
      const name = $("[data-f=name]").value.trim();
      if (!name) { toast(L("填写分类名称。"), "warn"); return; }
      const id = newUserId();
      const entry = { id, name, group: L("我的"),   // newCatEntry's shape; read now, the form can be gone when the save starts
        templates: { t2i: $("[data-f=t2i]").value.trim() || null, edit: $("[data-f=edit]").value.trim() || null },
        fields: { subject: { label: L("主体"), default: $("[data-f=subj]").value.trim() } } };
      e.target.disabled = true;   // one click, one category
      const ok = await saveUser((u) => { u.categories.push(entry); });
      e.target.disabled = false;
      if (ok && mineOpen()) { closeDrawer(g); g.cat = id; g.chip = "all"; g.q = ""; g.back.querySelector(".pix-pgal-q").value = ""; g.render?.(); }
    }
  };
}

// ---- export / import ------------------------------------------------------------------------------
function download(name, data) {
  const blob = new Blob([JSON.stringify(data, null, 1)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
}

const plain = (p) => {
  const o = { id: p.id, cat: p.cat, name: p.name, style: p.style || "" };
  for (const k of ["text", "fields", "sub", "ground", "picture_data", "replaces", "base_rev"]) if (p[k] != null) o[k] = p[k];
  return o;
};

export function exportFile(g, c) {
  const u = lib()?.user;
  if (!u) return;
  const day = new Date().toISOString().slice(0, 10);
  if (!c) {
    download(`prompt-presets-mine-${day}.json`, { format: "xiaohei-prompt-presets", version: 1, exported: day,
      categories: u.categories, presets: u.presets.map(plain), template_overrides: u.template_overrides,
      hidden: u.hidden, favorites: u.favorites });
    return;
  }
  const cat = { id: c.id, name: c.name, templates: c.templates, fields: c.fields };
  const list = presetsOf(c.id).map((p) => { const o = plain(p); delete o.replaces; delete o.base_rev; return o; });
  const safe = c.name.replace(/[^A-Za-z0-9 _-]+/g, "").trim().replace(/\s+/g, "-") || "category";
  download(`prompt-presets-${safe}.json`, { format: "xiaohei-prompt-presets", version: 1, exported: day,
    categories: [cat], presets: list });
}

export async function importFile(g) {
  const file = await pickFile(".json,application/json");
  if (!file) return;
  if (file.size > MAX_IMPORT) { toast(L("文件太大（超过 30 MB）。"), "error"); return; }
  let data;
  try { data = JSON.parse(await file.text()); } catch (_e) { toast(L("这不是预设文件（不是 JSON）。"), "error"); return; }
  if (!data || data.format !== "xiaohei-prompt-presets" || !Array.isArray(data.presets)) {
    toast(L("这不是提示词预设文件。"), "error"); return;
  }
  const fileCats = Array.isArray(data.categories) ? data.categories.filter((c) => c && typeof c.id === "string") : [];
  const byCat = new Map();
  for (const p of data.presets) {
    if (!p || typeof p.name !== "string" || typeof p.cat !== "string") continue;
    if (!byCat.has(p.cat)) byCat.set(p.cat, []);
    byCat.get(p.cat).push(p);
  }
  const rows = [...byCat.keys()].map((id) => ({ id, name: fileCats.find((c) => c.id === id)?.name || category(id)?.name || id, n: byCat.get(id).length }));
  // What "Everything of mine" also holds. Never ticked by itself: a friend's file would hide presets of yours.
  const ids = (k) => (Array.isArray(data[k]) ? data[k].filter((x) => typeof x === "string") : []);
  const tpls = Object.entries(data.template_overrides && typeof data.template_overrides === "object" ? data.template_overrides : {})
    .filter(([id, t]) => category(id)?.src === "ours" && t && typeof t === "object");
  const extras = [["fav", L("收藏"), ids("favorites").length], ["hid", L("隐藏的预设与分类"), ids("hidden").length],
    ["tpl", L("已修改的自带分类模板"), tpls.length]].filter((x) => x[2]);
  const mineOpen = drawer(g, `<h3>${L("导入：")}${esc(file.name)}</h3>
    <div class="pix-pgal-hint">${L("勾选要加入的内容。导入的预设会变成你的，自带的不受影响。")}</div>
    <div class="pix-pgal-row"><button class="pix-pgal-b" data-a="all">${L("全选")}</button><button class="pix-pgal-b" data-a="none">${L("全不选")}</button></div>
    <div class="pix-pgal-imp">${rows.map((r, i) => `<label><input type="checkbox" data-i="${i}" checked> ${esc(displayName(r.name))} <span class="pix-pgal-hint">(${r.n})</span></label>`).join("")}</div>
    ${extras.length ? `<div class="pix-pgal-hint">${L("文件里还有这些内容。如果这是你自己的备份，可以勾选一起导入：只新增，不覆盖已有内容。")}</div>
    <div class="pix-pgal-imp">${extras.map(([k, label, n]) => `<label><input type="checkbox" data-x="${k}"> ${label} <span class="pix-pgal-hint">(${n})</span></label>`).join("")}</div>` : ""}
    <label>${L("当已有同名预设时")}
      <button class="pix-pgal-b" data-f="dup" type="button"></button></label>
    <div class="pix-pgal-hint">${L("同名且同文字的条目会始终跳过。")}</div>
    <div class="pix-pgal-foot"><button class="pix-pgal-b" data-a="cancel">${L("取消")}</button><button class="pix-pgal-b is-primary" data-a="go">${L("导入")}</button></div>`);
  const DUP = { both: L("保留两者"), replace: L("替换我的"), skip: L("跳过") };
  let dup = "both";
  const dupBtn = g.drawer.querySelector("[data-f=dup]");
  const showDup = () => { dupBtn.textContent = DUP[dup] + "  ▼"; };
  showDup();
  dupBtn.addEventListener("click", () => openPopup(dupBtn, { current: dup, items: () => Object.entries(DUP).map(([id, label]) => ({ id, label })), onPick: (it) => { dup = it.id; showDup(); } }));
  g.drawer.onclick = async (e) => {
    const a = e.target.closest("[data-a]")?.dataset.a;
    const boxes = [...g.drawer.querySelectorAll(".pix-pgal-imp input")];
    if (a === "all" || a === "none") { boxes.forEach((b) => { b.checked = a === "all" && (b.dataset.i != null || b.checked); }); return; }   // All = the presets
    if (a === "cancel") { closeDrawer(g); return; }
    if (a !== "go") return;
    const picked = rows.filter((_r, i) => g.drawer.querySelector(`input[data-i="${i}"]`)?.checked);
    const want = (k) => !!g.drawer.querySelector(`input[data-x="${k}"]`)?.checked;
    const take = { fav: want("fav"), hid: want("hid"), tpl: want("tpl") };
    let added = 0, replaced = 0, skipped = 0, more = 0, nothingNew = false;
    const newIds = new Map(), newCats = new Map();   // an id of the file -> the id it has here
    const ok = await saveUser((u) => {
      for (const r of picked) {
        let target = ["ours", "lost"].includes(category(r.id)?.src) ? r.id : null;
        if (!target) {
          const fc = fileCats.find((c) => c.id === r.id) || { name: r.name };
          const same = u.categories.find((c) => c.name.toLowerCase() === String(fc.name).toLowerCase());
          if (same) target = same.id;
          else {
            target = newUserId();
            u.categories.push({ id: target, name: String(fc.name).slice(0, 80) || "Imported", group: L("我的"),
              templates: fc.templates || { t2i: T2I_NEW, edit: EDIT_NEW }, fields: fc.fields || undefined });
          }
        }
        newCats.set(r.id, target);
        for (const p of byCat.get(r.id)) {
          const words = JSON.stringify([p.style || "", p.text || {}, groundOf(p)]);   // a changed ground is not L("已有")
          const existing = [...presetsOf(target, { includeHidden: true }),
            ...u.presets.filter((x) => x.cat === target && !findPreset(x.id))].find((x) => x.name.toLowerCase() === p.name.toLowerCase());
          if (existing && JSON.stringify([existing.style || "", existing.text || {}, groundOf(existing)]) === words) { newIds.set(p.id, existing.id); skipped++; continue; }
          const entry = { cat: target, name: p.name.slice(0, 80), style: String(p.style || "") };
          for (const k of ["text", "fields", "sub"]) if (p[k] != null) entry[k] = p[k];
          if (typeof p.ground === "string" && p.ground.trim()) entry.ground = p.ground.trim().slice(0, 300);
          // only an embedded picture: a link to another site would be loaded by the gallery (a tracking pixel)
          if (typeof p.picture_data === "string" && p.picture_data.length <= MAX_PIC && PICTURE_RE.test(p.picture_data)) entry.picture_data = p.picture_data;
          if (existing && dup === "skip") { newIds.set(p.id, existing.id); skipped++; continue; }
          if (existing && dup === "replace" && existing.src === "mine") {
            const i = u.presets.findIndex((x) => x.id === existing.id);
            if (i >= 0) { u.presets[i] = { id: existing.id, ...entry }; newIds.set(p.id, existing.id); replaced++; continue; }
          }
          const id = newUserId();
          u.presets.push({ id, ...entry });
          newIds.set(p.id, id);
          added++;
        }
      }
      // Only added, never taken away or replaced; an id that is not here (its preset was not ticked) is left out
      const here = (id) => newIds.get(id) || (findPreset(id) ? id : null);
      const addTo = (list, id) => { if (id && !list.includes(id)) { list.push(id); more++; } };
      if (take.fav) for (const id of ids("favorites")) addTo(u.favorites, here(id));
      if (take.hid) for (const id of ids("hidden")) {
        const c = id.startsWith("cat:") ? id.slice(4) : null;
        const cid = c && (newCats.get(c) || (category(c) ? c : null));
        addTo(u.hidden, c === null ? here(id) : cid ? "cat:" + cid : null);
      }
      if (take.tpl) for (const [id, t] of tpls) if (!u.template_overrides[id]) { u.template_overrides[id] = t; more++; }
      if (!added && !replaced && !more) { nothingNew = true; return false; }
    });
    if (mineOpen()) closeDrawer(g);
    // a refused save (another tab, an unreadable file, no network) already showed its own reason: keep it
    if (ok) {
      toast(`${L("已导入")}：${added} ${L("新增")}，${replaced} ${L("替换")}，${skipped} ${L("跳过")}${more ? `，${more} ${L("项其他内容（收藏、隐藏、模板）")}` : ""}。`);
      loadLibrary(true);   // show what the server KEPT (it cleans boxes, texts and pictures), not the raw file
    } else if (nothingNew) toast(`${L("没有新内容可导入（")}${skipped} ${L("已存在）")}`);
  };
}
