/* Brightheart online layer (Supabase). Loaded only on the hosted site.
   Everything typed by people is escaped before it is shown. The public key in config.js
   can do nothing without a login; the database rules (supabase/schema.sql) decide who sees what. */
(function () {
"use strict";
const MOD = window.BH_CLOUD_MOD = {};
// "bondsStruggles" was one tab until v2.97: waypoints saved back then open Bonds.
const TABS_OK = ["sheet","classOptions","paths","bonds","struggles","inventory","domains","moves","group","library","rules"];
let sb, api, me = null, session = null;
let profiles = {}, groups = [], members = [], notes = [], presence = [];
let rulesVer = 0, sub = "sheets", flash = "";
const M = {};            // per-character sync info: { cv, base, q }
const noteDraft = { to: "", text: "", wps: [], char: "" };
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const when = t => new Date(t).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
let viewPlayer = false, eosBusy = false;
const isOracle = () => me && me.role === "oracle" && !viewPlayer;
const nameOf = id => (profiles[id] && profiles[id].display_name) || "Someone";
const oracleIds = () => Object.values(profiles).filter(p => p.role === "oracle").map(p => p.id);
const say = t => api && api.setStatus(t);

/* ---------- styles ---------- */
const st = document.createElement("style");
st.textContent = `
.cl-ov{position:fixed;inset:0;z-index:2000;background:rgba(30,10,10,.88);display:flex;align-items:center;justify-content:center;padding:12px;overflow:auto}
.cl-box{background:#fffaf0;color:#2a1d1a;width:min(520px,100%);border-radius:14px;padding:18px;display:grid;gap:10px;max-height:96vh;overflow:auto}
.cl-box h2{margin:0}.cl-box input,.cl-box textarea,.cl-box select{font:inherit;padding:7px 9px;border:1px solid #b9a98f;border-radius:7px;width:100%;box-sizing:border-box;background:#fff;color:#222}
.cl-warn,.cl-tip,.cl-banner,.cl-wp{color:#2a1d1a}.cl-wp{color:#1a5fa0}
.cl-warn{background:#fff1b8;border:2px solid #c99700;border-radius:9px;padding:9px 11px;font-size:14px}
.cl-tip{background:#e8f1fb;border:1px solid #8fb2d9;border-radius:9px;padding:8px 11px;font-size:14px}
.cl-err{color:#b3261e;font-weight:700}.cl-ok{color:#1d6b32;font-weight:700}
.cl-row{display:flex;gap:6px;flex-wrap:wrap;align-items:center}.cl-bar{display:inline-block;width:90px;height:8px;border-radius:4px;background:rgba(0,0,0,.12);overflow:hidden}.cl-bar i{display:block;height:100%}.cl-vital span{white-space:nowrap}.cl-row>.grow{flex:1;min-width:140px}
.cl-btn{font:inherit;cursor:pointer;border:1px solid #7a1f1a;background:#7a1f1a;color:#fff;border-radius:7px;padding:5px 11px}
.cl-btn.o{background:transparent;color:inherit;border-color:currentColor}.cl-btn.sm{padding:2px 8px;font-size:13px}.cl-btn:disabled{opacity:.5}
.cl-wrap{display:grid;gap:12px}.cl-card{border:1px solid var(--rule,#cdbf9f);border-radius:10px;padding:10px;background:var(--paper,#fff);display:grid;gap:8px}
.cl-sub{display:flex;gap:6px;flex-wrap:wrap}.cl-sub button{font:inherit;cursor:pointer;padding:5px 12px;border:1px solid #7a1f1a;border-radius:99px;background:transparent;color:inherit}.cl-sub button.on{background:#7a1f1a;color:#fff}
.cl-msg{border-left:4px solid #999;padding:4px 9px;background:rgba(0,0,0,.04);border-radius:0 8px 8px 0;word-break:break-word}
.cl-msg.mine{background:rgba(120,60,0,.09)}.cl-msg small{opacity:.7}.cl-msg img{max-width:min(320px,100%);border-radius:8px;display:block;margin-top:4px}
.cl-name{font-weight:800}.cl-name.dk{background:#333;border-radius:4px;padding:0 4px}
.cl-party{container-type:inline-size}.cl-tbl{width:100%;border-collapse:collapse;font-size:13px;margin:6px 0}.cl-tbl th,.cl-tbl td{border:1px solid rgba(128,128,128,.35);padding:4px 6px;text-align:left;vertical-align:top}.cl-tbl th{background:rgba(128,128,128,.14)}.cl-tbl small{font-size:12px}.cl-tbl .cl-bar{display:block;margin-top:3px}
@container (max-width:520px){.cl-tbl thead{display:none}.cl-tbl,.cl-tbl tbody,.cl-tbl tr,.cl-tbl td{display:block}.cl-tbl tr{border:1px solid rgba(128,128,128,.35);border-radius:8px;margin-bottom:8px;padding:4px 8px}.cl-tbl td{border:0;padding:2px 0}.cl-tbl td[data-h]::before{content:attr(data-h) ": ";font-weight:700;font-size:12px}}
.cl-vital+.cl-vital{border-top:1px solid rgba(128,128,128,.3);padding-top:6px;margin-top:6px}@media(max-width:520px){.cl-vital>.grow{flex-basis:100%}}
.cl-chk{display:inline-flex;gap:4px;align-items:center;font-size:12px;color:inherit}
.cl-chip{font:inherit;cursor:pointer;border:1px solid #7a1f1a;border-radius:99px;padding:2px 9px;background:transparent;color:inherit}.cl-chip.on{background:#7a1f1a;color:#fff}
.cl-wp{font:inherit;cursor:pointer;border:1px dashed #1a5fa0;color:#1a5fa0;background:#e8f1fb;border-radius:6px;padding:1px 7px}
.cl-dot{display:inline-block;width:9px;height:9px;border-radius:50%;background:#aaa;margin-right:5px}.cl-dot.on{background:#2eb04a}
.cl-banner{background:#fff1b8;border:2px solid #c99700;border-radius:9px;padding:7px 11px;margin-bottom:8px;display:block}
body.cl-off #newChar{display:none}
body.ro #main input,body.ro #main textarea,body.ro #main select{opacity:.85}
.cl-acct{font-size:13px;color:var(--ink,#222);font-weight:700;padding:0 6px;overflow-wrap:anywhere;max-width:220px}
.cl-pill{position:fixed;left:12px;bottom:78px;z-index:900;border-radius:99px;box-shadow:0 4px 14px rgba(0,0,0,.35)}
`;
document.head.appendChild(st);

/* ---------- boot ---------- */
MOD.boot = async function (a) {
  api = a;
  const cfg = window.BH_CONFIG;
  if (!window.supabase) throw new Error("supabase library missing");
  sb = window.supabase.createClient(cfg.url, cfg.anonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  let recovering = false;
  sb.auth.onAuthStateChange((ev) => {
    if (ev === "PASSWORD_RECOVERY") recovering = true;
    if (ev === "SIGNED_OUT" && me) location.reload();
  });
  const kept = await keptCopy();
  if (kept && navigator.onLine === false) return openKept(kept);
  let got;
  try { got = await soon(sb.auth.getSession(), kept && 10000); } catch (e) { if (kept && noNet(e)) return openKept(kept); throw e; }
  session = got.data.session;
  if (!session && kept && noNet(got.error)) return openKept(kept);
  if (recovering && session) await newPasswordScreen();
  if (!session) session = await loginScreen();
  try { await soon(loadAll(), kept?.me.id === session.user.id && 25000); } catch (e) { if (kept?.me.id === session.user.id && noNet(e)) return openKept(kept); throw e; }
  keepCopy(true);
  await loadFight();
  mountTop();
  subscribe();
  setInterval(beat, 45000); beat();
  setInterval(refreshChars, 60000);
  setInterval(loadFight, 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) loadFight(); });
  addEventListener("beforeunload", e => { if (api.isDirty()) { e.preventDefault(); e.returnValue = ""; } });
  return true;
};

/* ---------- without internet: the characters as this device last saw them, to look at but not change ----------
   Nothing is saved from this view, so an old copy can never replace something newer online. */
let offline = 0;
const slow = new Error("slow");
const soon = (p, ms) => ms ? Promise.race([p, new Promise((_, no) => setTimeout(() => no(slow), ms))]) : p;
const noNet = e => !!e && (e === slow || navigator.onLine === false || e.name === "AuthRetryableFetchError" || /failed to fetch|networkerror|load failed|network request failed/i.test(e.message || ""));
const keptDb = () => new Promise((ok, no) => { const q = indexedDB.open("bh-offline", 1); q.onupgradeneeded = () => q.result.createObjectStore("kept"); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
async function kept(mode, work) {
  try {
    const d = await keptDb();
    return await new Promise((ok, no) => { const t = d.transaction("kept", mode), q = work(t.objectStore("kept")); t.oncomplete = () => { d.close(); ok(q?.result); }; t.onerror = t.onabort = () => { d.close(); no(t.error); }; });
  } catch (e) { return undefined; }   // a browser that keeps nothing just has no copy
}
const keptCopy = async () => { const k = await kept("readonly", o => o.get("me")); return k?.me && k.chars?.length ? k : null; };
let keepT = 0, keptRules = -1;
function keepCopy(now) {
  if (offline || !me) return; clearTimeout(keepT);
  keepT = setTimeout(async () => {
    if (offline || !me) return;
    const chars = Object.values(api.chars).filter(c => c.owner && M[c.id]).map(c => ({ id: c.id, owner: c.owner, visibility: c.vis, disabled: c.disabled, version: M[c.id].cv, updated_at: new Date(c.updated || 0).toISOString(), data: M[c.id].base }));
    const copy = JSON.parse(JSON.stringify({ at: Date.now(), me, profiles, groups, members, chars })), rules = keptRules !== rulesVer && api.getRules(), ver = rulesVer;
    await kept("readwrite", o => { if (rules) o.put(JSON.parse(JSON.stringify(rules)), "rules"); return o.put(copy, "me"); }); keptRules = ver;
  }, now ? 0 : 3000);
}
async function openKept(k) {
  offline = k.at; me = { ...k.me, role: "player" }; profiles = k.profiles; groups = k.groups; members = k.members; notes = []; window.BH_CLOUD = { role: "player" };
  const rules = await kept("readonly", o => o.get("rules")), stamp = r => Math.max(num(r?.meta?.stamp), num(r?.meta?.edited));
  api.setRules(rules?.ref && stamp(rules) >= num(api.FILE_RULES?.meta?.stamp) ? rules : api.copy(api.FILE_RULES));
  const map = {}; for (const row of k.chars) { const w = wrap(row); if (w) map[row.id] = { ...w, ro: true }; }
  const cur = localStorage.getItem("bh-cur"); api.chars = map;
  api.cur = map[cur] ? cur : (Object.values(map).find(x => x.owner === me.id) || Object.values(map)[0] || {}).id || null;
  document.body.classList.add("cl-off");
  const back = () => { if (document.hidden) document.addEventListener("visibilitychange", back, { once: true }); else location.reload(); };
  addEventListener("online", back);
  document.addEventListener("click", e => { if (e.target.closest?.("[data-cl-retry]")) location.reload(); });
  setTimeout(() => say("No internet · view only"), 60);
  return true;
}
const offCard = () => `<div class="cl-banner" data-keep><b>No internet.</b> This is your copy from ${esc(when(offline))}. You can read everything, and changing it works again once you're connected. <button class="cl-chip" data-cl-retry data-keep>Try again</button></div>`;

/* ---------- login ---------- */
function overlay(html) {
  const o = document.createElement("div"); o.className = "cl-ov"; o.innerHTML = `<div class="cl-box">${html}</div>`;
  document.body.appendChild(o); return o;
}
const PASS_WARN = `<div class="cl-warn"><b>Do NOT use a real password.</b> Make one up that you use nowhere else (not your email, school, bank or game accounts).
 Your password is scrambled by the login service, so the Oracle cannot read it. But the Oracle <i>can</i> reset it, and the person running the site has deeper access than that, so don't take chances.
 <b>The Oracle can also read your characters.</b></div>`;
const WRITE_TIP = `<div class="cl-tip"><b>Write it down!</b> Put your email and your made-up password on paper or in a notes app. If you forget it, press <b>Forgot password</b> and a reset link is emailed to you (check spam). Use a different, throwaway password per site.</div>`;
function loginScreen() {
  return new Promise(resolve => {
    let mode = "in";
    const o = overlay("");
    const draw = (msg = "", cls = "cl-err") => {
      const keep = { e: ($("#lgE", o) || {}).value || "", n: ($("#lgN", o) || {}).value || "" };
      o.firstChild.innerHTML = `<h2>Brightheart</h2>
      <div class="cl-sub"><button data-m="in" class="${mode === "in" ? "on" : ""}">Sign in</button><button data-m="up" class="${mode === "up" ? "on" : ""}">Create account</button><button data-m="fg" class="${mode === "fg" ? "on" : ""}">Forgot password</button></div>
      ${mode === "up" ? PASS_WARN + WRITE_TIP : mode === "in" ? `<div class="cl-tip">First time? Press <b>Create account</b>. Your characters are saved online under your email, so you can open them on any device.</div>` : `<div class="cl-tip">Enter your email and we'll send a reset link.</div>`}
      <label>Email<input id="lgE" type="email" autocomplete="email"></label>
      ${mode === "fg" ? "" : `<label>Password${mode === "up" ? " (made up, 10+ characters)" : ""}<input id="lgP" type="password" autocomplete="${mode === "up" ? "new-password" : "current-password"}"></label>
      <label class="cl-row"><input type="checkbox" id="lgShow" style="width:auto"> Show password</label>`}
      ${mode === "up" ? `<label>Name other players will see<input id="lgN" maxlength="32" autocomplete="nickname"></label>
      <label class="cl-row"><input type="checkbox" id="lgOk" style="width:auto"> I made up this password and use it nowhere else.</label>` : ""}
      <div class="${cls}" id="lgMsg">${esc(msg)}</div>
      <button class="cl-btn" id="lgGo">${mode === "in" ? "Sign in" : mode === "up" ? "Create account" : "Send reset link"}</button>`;
      $("#lgE", o).value = keep.e; if ($("#lgN", o)) $("#lgN", o).value = keep.n;
      o.querySelectorAll("[data-m]").forEach(b => b.onclick = () => { mode = b.dataset.m; draw(); });
      const sh = $("#lgShow", o); if (sh) sh.onchange = () => { $("#lgP", o).type = sh.checked ? "text" : "password"; };
      $("#lgGo", o).onclick = go;
      o.querySelectorAll("input").forEach(i => i.onkeydown = e => { if (e.key === "Enter") go(); });
    };
    const go = async () => {
      const email = $("#lgE", o).value.trim(), pw = $("#lgP", o)?.value || "";
      const btn = $("#lgGo", o); btn.disabled = true;
      try {
        if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error("Enter a real email address.");
        if (mode === "fg") {
          await sb.auth.resetPasswordForEmail(email, { redirectTo: location.href.split("#")[0] });
          draw("If that email has an account, a reset link is on its way.", "cl-ok"); return;
        }
        if (mode === "up") {
          const nm = $("#lgN", o).value.trim();
          if (nm.length < 2) throw new Error("Pick a name (2+ characters).");
          if (pw.length < 10) throw new Error("Password needs 10+ characters.");
          if (pw.toLowerCase().includes(email.split("@")[0].toLowerCase()) && email.split("@")[0].length > 3) throw new Error("Don't put your email in your password.");
          if (!$("#lgOk", o).checked) throw new Error("Please tick the box: you made up this password.");
          const { data, error } = await sb.auth.signUp({ email, password: pw, options: { data: { display_name: nm }, emailRedirectTo: location.href.split("#")[0] } });
          if (error) throw error;
          if (!data.session) { mode = "in"; draw("Almost done! Open the confirmation email we sent, then sign in here.", "cl-ok"); return; }
          o.remove(); resolve(data.session); return;
        }
        const { data, error } = await sb.auth.signInWithPassword({ email, password: pw });
        if (error) throw new Error(/confirm/i.test(error.message) ? "Confirm your email first (check the message we sent)." : "That email and password didn't match.");
        o.remove(); resolve(data.session);
      } catch (e) { draw(e.message || "Something went wrong."); }
    };
    draw();
  });
}
function newPasswordScreen() {
  return new Promise(resolve => {
    const o = overlay(`<h2>Choose a new password</h2>${PASS_WARN}${WRITE_TIP}<label>New password (10+)<input id="npP" type="password" autocomplete="new-password"></label><div id="npM" class="cl-err"></div><button class="cl-btn" id="npGo">Save password</button>`);
    $("#npGo", o).onclick = async () => {
      const pw = $("#npP", o).value;
      if (pw.length < 10) { $("#npM", o).textContent = "10+ characters please."; return; }
      const { error } = await sb.auth.updateUser({ password: pw });
      if (error) { $("#npM", o).textContent = error.message; return; }
      history.replaceState(null, "", location.pathname); o.remove(); resolve();
    };
  });
}

/* ---------- load ---------- */
const num = x => typeof x === "string" ? (Date.parse(x) || +x || 0) : (+x || 0);
async function loadAll() {
  const uid = session.user.id;
  const [p, r, c, g, gm, n] = await Promise.all([
    sb.from("profiles").select("id,display_name,role"),
    sb.from("rules").select("data,version").eq("id", 1).maybeSingle(),
    sb.from("characters").select("id,owner,visibility,disabled,version,updated_at,data"),
    sb.from("groups").select("*"), sb.from("group_members").select("*"),
    sb.from("oracle_notes").select("*").order("created_at", { ascending: false }).limit(100),
  ]);
  for (const x of [p, c, g, gm, n]) if (x.error) throw x.error;
  if (offline) return;   // came too late: the copy is already open
  profiles = {}; p.data.forEach(x => profiles[x.id] = x);
  me = { id: uid, email: session.user.email, name: nameOf(uid), role: (profiles[uid] || {}).role || "player" };
  window.BH_CLOUD = { role: me.role };
  groups = g.data; members = gm.data; notes = n.data;
  const fileStamp = num(api.FILE_RULES && api.FILE_RULES.meta && api.FILE_RULES.meta.stamp);
  if (r.data && r.data.data && r.data.data.ref) {
    rulesVer = r.data.version;
    const online = r.data.data, onStamp = Math.max(num(online.meta && online.meta.stamp), num(online.meta && online.meta.edited));
    if (onStamp < fileStamp) {
      // This page's built-in rules are a newer release than the ones saved online: use them.
      api.setRules(api.copy(api.FILE_RULES));
      if (isOracle()) { await pushRules(); setTimeout(() => toast(`Rules updated online to ${api.FILE_RULES.meta.version || "the newest version"}. The previous online rules are kept in Rules & backups.`), 800); }
    } else api.setRules(online);
  }
  else if (isOracle()) { rulesVer = 0; await pushRules(); }
  const map = {};
  for (const row of c.data) { const w = wrap(row); if (w) map[row.id] = w; }
  api.chars = map;
  const cur = localStorage.getItem("bh-cur");
  const mine = Object.values(map).filter(x => x.owner === uid);
  api.cur = map[cur] ? cur : (mine[0] || Object.values(map)[0] || {}).id || null;
}
function wrap(row) {
  if (!row.data || !row.data.cls) return null;
  const sheet = row.data; api.upgrade(sheet);
  M[row.id] = { cv: row.version, base: api.copy(sheet) };
  return { id: row.id, updated: Date.parse(row.updated_at), sheet, owner: row.owner, ownerName: nameOf(row.owner),
    ro: !isOracle() && (row.owner !== me.id || row.disabled), vis: row.visibility, disabled: row.disabled };
}
/* ---------- saving with merge ---------- */
const SEP = "\u0001";
function flat(o, p, out) {
  if (o && typeof o === "object" && !Array.isArray(o) && Object.keys(o).length) for (const k in o) flat(o[k], p ? p + SEP + k : k, out);
  else out[p] = o;
  return out;
}
function merge(base, mine, theirs) {
  const res = JSON.parse(JSON.stringify(theirs)), fb = flat(base, "", {}), fm = flat(mine, "", {});
  for (const p of new Set([...Object.keys(fb), ...Object.keys(fm)])) {
    if (!p) continue;
    if (JSON.stringify(fb[p]) === JSON.stringify(fm[p])) continue;
    const keys = p.split(SEP); let o = res;
    for (let i = 0; i < keys.length - 1; i++) { if (!o[keys[i]] || typeof o[keys[i]] !== "object" || Array.isArray(o[keys[i]])) o[keys[i]] = {}; o = o[keys[i]]; }
    if (p in fm) o[keys.at(-1)] = fm[p]; else delete o[keys.at(-1)];
  }
  return res;
}
function replaceIn(target, src) { for (const k of Object.keys(target)) delete target[k]; Object.assign(target, JSON.parse(JSON.stringify(src))); }
MOD.save = ch => { if (offline) { delete api.chars[ch.id]; toast("New characters need the internet."); return Promise.resolve(); } if (!ch.owner) { ch.owner = me.id; ch.ownerName = me.name; ch.vis = "private"; } const m = M[ch.id] || (M[ch.id] = { cv: 0, base: {} }); m.q = (m.q || Promise.resolve()).catch(() => {}).then(() => doSave(ch)); return m.q; };
async function doSave(ch) {
  const m = M[ch.id]; let changedRemote = false;
  for (let i = 0; i < 4; i++) {
    const s = ch.sheet;
    const { data, error } = await sb.rpc("save_character", { p_id: ch.id, p_base: m.cv, p_data: s, p_name: s.name || "Unnamed", p_class: api.className(s), p_pronouns: s.pronouns || "", p_color: api.charColour(s) });
    if (error) throw error;
    if (data.ok) { m.cv = data.version; m.base = api.copy(s); ch.updated = Date.now(); keepCopy(); if (changedRemote && api.cur === ch.id) api.render(); return; }
    replaceIn(s, merge(m.base, s, data.data)); m.cv = data.version; m.base = api.copy(data.data); changedRemote = true;
  }
  throw new Error("Could not merge changes");
}
MOD.del = async id => { const { error } = await sb.from("characters").delete().eq("id", id); if (error) throw error; delete M[id]; keepCopy(); };
let rulesTimer;
MOD.saveRulesNow = () => { if (!isOracle()) return; clearTimeout(rulesTimer); return pushRules(); };
MOD.saveRulesSoon = () => { if (!isOracle()) return; clearTimeout(rulesTimer); say("Rule changes…"); rulesTimer = setTimeout(pushRules, 1500); };
async function pushRules() {
  if (!isOracle()) return;
  if (rulesConflict) { popup("Rules not saved", "<p>Someone else saved the rules. Reload before saving again.</p>"); return; }
  const { data, error } = await sb.rpc("save_rules", { p_base: rulesVer, p_data: api.getRules() });
  if (error) { say("Couldn't save rules online"); return; }
  if (data.ok) { rulesVer = data.version; say("Rules saved online"); return; }
  // Another Oracle saved first. Writing over their version would lose their work, so stop here.
  rulesConflict = true;
  say("Someone else saved the rules. Reload before saving again.");
  popup("Rules not saved", "<p>Someone else saved the rules. Reload before saving again.</p>");
}
let rulesConflict = false;
async function refreshChars() {
  try {
    const { data, error } = await sb.from("characters").select("id,owner,visibility,disabled,version,updated_at");
    if (error) return;
    const ids = new Set(data.map(x => x.id)), chars = api.chars;
    let dirty = false;
    for (const id of Object.keys(chars)) if (!ids.has(id) && chars[id].ro) { delete chars[id]; dirty = true; }
    for (const row of data) {
      const w = chars[row.id], busy = api.isDirty(row.id);
      if (!w || (M[row.id] && row.version > M[row.id].cv && !busy)) { await pullChar(row.id); dirty = true; }
      else { w.vis = row.visibility; w.disabled = row.disabled; w.ro = !isOracle() && (w.owner !== me.id || row.disabled); }
    }
    if (!chars[api.cur]) api.cur = Object.keys(chars)[0] || null;
    api.fillCharacterList(); if (dirty && api.tab !== "table") api.render();
  } catch (e) {}
}
async function pullChar(id) {
  const { data } = await sb.from("characters").select("id,owner,visibility,disabled,version,updated_at,data").eq("id", id).maybeSingle();
  if (!data) return;
  const w = wrap(data), old = api.chars[id];
  if (w) { if (old && old.sheet) { replaceIn(old.sheet, w.sheet); Object.assign(old, { ...w, sheet: old.sheet }); } else api.chars[id] = w; }
  if (id === api.cur && api.resnap) api.resnap();
  keepCopy();
}


/* ---------- realtime ---------- */
function subscribe() {
  const ch = sb.channel("bh");
  const on = (table, fn, event = "*") => ch.on("postgres_changes", { event, schema: "public", table }, fn);
  on("characters", async p => {
    const id = (p.new && p.new.id) || (p.old && p.old.id);
    if (p.eventType === "DELETE") { delete api.chars[id]; if (api.cur === id) api.cur = Object.keys(api.chars)[0] || null; api.fillCharacterList(); api.render(); return; }
    const m = M[id];
    if (m && p.new.version <= m.cv) return;
    if (api.isDirty(id)) return;      // our next save will merge
    await pullChar(id); api.fillCharacterList(); if (api.cur === id || !api.chars[api.cur] || (api.tab === "fight" && isOracle())) api.render();
  });
  on("rules", async () => {
    if (api.checkUpdate) api.checkUpdate();
    if (isOracle()) return;
    const { data } = await sb.from("rules").select("data,version").eq("id", 1).maybeSingle();
    // Rules from a newer release wait for the reload that brings the page they were made for.
    if (data && api.build && num(data.data.meta && data.data.meta.stamp) > api.build) return;
    if (data && data.version > rulesVer) { rulesVer = data.version; api.setRules(data.data); say("Rules were updated"); api.render(); }
  });
  on("announcements", p => {
    const a = p.new; if (Date.now() - Date.parse(a.created_at) > 120000) return;
    if (a.kind === "save-now") { api.flush().catch(() => {}); popup("Save now", `<p>${esc(nameOf(oracleIds()[0]) || "The Oracle")} is about to go offline. Your sheet is being saved right now. Wait for the status to say <b>Saved</b>, then you can close the page.</p>${a.body ? `<p>${esc(a.body)}</p>` : ""}`); }
    else popup("Message from the Oracle", `<p>${esc(a.body)}</p>`);
  }, "INSERT");
  on("oracle_notes", async () => { const { data } = await sb.from("oracle_notes").select("*").order("created_at", { ascending: false }).limit(100); if (data) { notes = data; if (api.tab === "table") redraw(); badge(); } });
  const reg = async () => {
    const [g, gm] = await Promise.all([sb.from("groups").select("*"), sb.from("group_members").select("*")]);
    if (g.data) groups = g.data; if (gm.data) members = gm.data; if (api.tab === "table") redraw();
    if (api.groupsChanged) api.groupsChanged();
  };
  on("groups", reg); on("group_members", reg);
  ch.subscribe();
  // A channel of its own, so trouble here can't stop the sheets from updating.
  sb.channel("bh-fight").on("postgres_changes", { event: "*", schema: "public", table: "fight_view" }, m => m?.new?.data ? takeFight(m.new) : loadFight()).subscribe();
  live = sb.channel("bh-fight-live", { config: { broadcast: { self: false } } }); live.on("broadcast", { event: "pos" }, m => api.fightPos?.(m?.payload)).subscribe();
  if (isOracle()) { sb.channel("bh-acts").on("postgres_changes", { event: "*", schema: "public", table: "fight_acts" }, m => m?.new?.data && api.fightActs ? api.fightActs([m.new]) : loadActs()).subscribe(); setTimeout(loadActs, 2500); setInterval(loadActs, 20000); }
}
/* ---------- the fight the Oracle shows (their page takes out everything hidden before it is saved here) ---------- */
let fight = null, live = null;
/** Calls out where someone stands while they walk. Never saved, and dropped when the line isn't open. */
MOD.fightPos = payload => { if (live?.state === "joined") live.send({ type: "broadcast", event: "pos", payload }); };
/* A big map is sent squeezed, about a tenth of its size: { on, z: gzip in base64 }. */
MOD.fightPack = async v => {
  if (!window.CompressionStream || !v?.on) return v;
  const b = new Uint8Array(await new Response(new Blob([JSON.stringify(v)]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer()); let s = ""; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return { on: true, z: btoa(s) };
};
const fightOpen = async d => d?.z ? JSON.parse(await new Response(new Blob([Uint8Array.from(atob(d.z), c => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream("gzip"))).text()) : d;
async function loadFight() {
  try {
    const { data, error } = await sb.from("fight_view").select("owner,data,updated_at").order("updated_at", { ascending: false }).limit(5);
    if (!error) await takeFight(data.find(x => x.data && x.data.on), true);
  } catch (e) {}
}
/* The news itself carries the whole row, so it's used as it comes, without asking for it again. */
let fightAt = "", fightOwner = "";
async function takeFight(row, asked) {
  if (!asked && (!row.data.on || (fightOwner && row.owner !== fightOwner))) return loadFight();
  const at = row?.updated_at || ""; if (at && row.owner === fightOwner && Date.parse(at) < Date.parse(fightAt)) return; fightAt = at; fightOwner = row?.owner || "";
  try {
    const was = fight, now = row ? await fightOpen(row.data) : null; if (fightAt !== at) return;   // something newer came while this was unpacked
    if (now && was) { for (const k of ["foes", "party", "things"]) for (const x of now[k] || []) { const y = (was[k] || []).find(z => z.id === x.id); if (x.pic === "~") x.pic = y?.pic || ""; if (x.cut === "~") x.cut = y?.cut || ""; } if (now.bg?.src === "~") now.bg.src = was.bg?.src || "~"; }   // "~" is the picture sent before
    fight = now; if (JSON.stringify(was) !== JSON.stringify(now) && api.fightChanged) api.fightChanged(was, now);
  } catch (e) {}
}
/* ---------- what players do in the fight: each writes one row of their own, and the Oracle's page carries it out ---------- */
async function loadActs() {
  try { const { data, error } = await sb.from("fight_acts").select("owner,data,updated_at").order("updated_at", { ascending: false }).limit(30); if (!error && data && api.fightActs) api.fightActs(data); } catch (e) {}
}
MOD.fightAct = async data => { if (offline) throw new Error("No internet"); const { error } = await sb.from("fight_acts").upsert({ owner: me.id, data, updated_at: new Date().toISOString() }); if (error) throw error; };
MOD.fightView = () => fight;
/* Figures for the 3D map, shared by everyone signed in. A figure is kept once under an id made from its own bytes. */
MOD.miniPut = async (id, data) => { if (!me || !/^[0-9a-f]{32}$/.test(id) || typeof data !== "string" || data.length >= 600000) return; const { error } = await sb.from("fight_minis").upsert({ id, owner: me.id, data }, { onConflict: "id", ignoreDuplicates: true }); if (error) throw error; };
MOD.miniGet = async id => { if (!me || !/^[0-9a-f]{32}$/.test(id)) return ""; const { data, error } = await sb.from("fight_minis").select("data").eq("id", id).maybeSingle(); if (error) throw error; return data?.data || ""; };
MOD.fightSave = async (p, v = p) => { if (!isOracle()) return; const { error } = await sb.from("fight_view").upsert({ owner: me.id, data: p, updated_at: new Date().toISOString() }); if (error) throw error; fight = v.on ? v : null; };
async function beat() { try { await sb.rpc("touch_presence"); if (isOracle()) { const { data } = await sb.from("presence").select("*"); if (data) presence = data; } } catch (e) {} }
function popup(title, html) {
  const o = overlay(`<h2>${esc(title)}</h2>${html}<button class="cl-btn" id="pgOk">OK</button>`); $("#pgOk", o).onclick = () => o.remove();
}

/* ---------- top bar ---------- */
function mountTop() {
  const menu = $(".tm-cols"); if (!menu) return;
  const d = document.createElement("div");
  d.className = "top-menu-g tm-acct";
  d.innerHTML = `<div class="top-menu-h">Signed in</div><span class="cl-acct" id="clAcct"></span>${me.role === "oracle" ? `<button class="top-btn" data-cl="viewas" id="clViewAs" title="See the sheet exactly as a player sees it. Press again to come back.">View as player</button>` : ""}<button class="top-btn" data-cl="help">Help &amp; tips</button><button class="top-btn" data-cl="out">Sign out</button>`;
  menu.prepend(d);
  $("#clAcct").textContent = me.name + (isOracle() ? " (Oracle)" : "");
}
/** While the Oracle looks through a player's eyes, a button that stays on screen brings them back. */
function backPill() {
  let pill = $("#clBackPill");
  if (!viewPlayer) { if (pill) pill.remove(); return; }
  if (pill) return;
  pill = document.createElement("button");
  pill.id = "clBackPill"; pill.className = "cl-btn cl-pill"; pill.dataset.cl = "viewas"; pill.textContent = "Back to Oracle";
  document.body.appendChild(pill);
}
/* ---------- shared Group sheets (one per Table group, any linked character reads and writes it) ---------- */
MOD.groupList = () => myGroups().map(g => ({ id: g.id, name: g.name }));
MOD.groupSheet = id => { const g = groups.find(x => x.id === id); return g ? (g.sheet || {}) : null; };
MOD.canMakeGroup = () => isOracle();
MOD.makeGroup = async name => { const { data, error } = await sb.from("groups").insert({ name, created_by: me.id }).select().single(); if (error) throw error; groups.push(data); return data.id; };
MOD.setGroupSheetLocal = (id, sheet) => { const g = groups.find(x => x.id === id); if (g) g.sheet = sheet; };
MOD.saveGroupSheet = async (id, sheet) => {
  if (offline) throw new Error("No internet");
  const { data, error } = await sb.rpc("save_group_sheet", { p_id: id, p_sheet: sheet });
  if (error) throw error;
  const g = groups.find(x => x.id === id); if (g) { g.sheet = sheet; g.sheet_version = data; }
};
MOD.isMine = ch => !!me && ch?.owner === me.id;
MOD.hiddenNow = ch => !!(viewPlayer && me && !(ch.owner === me.id || (ch.vis === "readable" && !ch.disabled)));
MOD.playerName = () => me && me.name;
MOD.tableGroup = () => { const g = myGroups().find(x => members.some(m => m.group_id === x.id && m.user_id === me.id)) || myGroups()[0]; if (!g) return null; const ids = members.filter(m => m.group_id === g.id).map(m => m.user_id); return { name: g.name, members: ids.map(nameOf) }; };
MOD.tabLabel = () => "Table" + (unreadNotes() ? ` (${unreadNotes()})` : "");
const unreadNotes = () => notes.filter(n => n.to_user === (me && me.id) && !n.read_at).length;
function badge() { const b = $('#tabs [data-tab="table"]'); if (b) b.textContent = MOD.tabLabel(); }
MOD.banner = () => {
  if (offline) return offCard();
  const w = api.chars[api.cur]; if (!w || ["table", "oracle", "fight", "rules", "moves", "library", "editor"].includes(api.tab)) return "";
  if (w.disabled && !isOracle()) return `<div class="cl-banner">The Oracle paused this sheet, so it can't be changed right now.</div>`;
  if (w.ro) return `<div class="cl-banner">Viewing <b>${esc(w.ownerName)}</b>'s sheet. It's read-only. <button class="cl-btn sm o" data-cl="back">Back to my sheet</button></div>`;
  if (isOracle() && w.owner !== me.id) return `<div class="cl-banner">You're editing <b>${esc(w.ownerName)}</b>'s sheet as Oracle.</div>`;
  return "";
};

/* ---------- Table tab ---------- */
const readable = c => { const m = /^#?([0-9a-f]{6})$/i.exec(c || ""); if (!m) return { c: "#333", dk: false }; const n = parseInt(m[1], 16), l = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; return { c: "#" + m[1], dk: l > 0.6 }; };
const wpBtn = w => (w && (TABS_OK.includes(w.tab) || w.tab === "bondsStruggles") && /^[\w:.-]{0,80}$/.test(w.id || "")) ? `<button class="cl-wp" data-cl="jump" data-w="${esc(JSON.stringify({ tab: w.tab, id: w.id || "", y: +w.y || 0, char: /^[\w-]{0,40}$/.test(w.char || "") ? w.char : "" }))}">Waypoint: ${esc(String(w.label || "Waypoint").slice(0, 60))}</button>` : "";
const myGroups = () => groups.filter(g => isOracle() || members.some(m => m.group_id === g.id && m.user_id === me.id));
const mineChars = () => Object.values(api.chars).filter(c => c.owner === me.id);
/** Sheets this view may list. "View as player" hides what a player couldn't open, though the Oracle has them all loaded. */
const seenChars = () => Object.values(api.chars).filter(c => !viewPlayer || c.owner === me.id || (c.vis === "readable" && !c.disabled));

/** A sheet's marked Conditions and Debilities, as words. */
const condList = s => Object.entries(s.e2?.conds || {}).filter(([, v]) => +v > 0).map(([k]) => k).join(", ");
const debList = s => Object.entries(s.e2?.deb || {}).filter(([, v]) => v?.on).map(([k]) => k).join(", ");
const vitalsTable = chars => { const row = c => { const s = c.sheet, hp = s.hp || {}, mx = Math.max(1, +hp.max || 0), cur = +hp.cur || 0;
    return `<tr><td><b>${esc(s.name || "Unnamed")}</b><br><small>${esc(api.className(s))} · ${esc(c.ownerName || "")}</small></td>
      <td data-h="HP">${cur}/${+hp.max || 0}<span class="cl-bar"><i style="width:${Math.max(0, Math.min(100, cur / mx * 100))}%;background:${cur <= mx / 2 ? "#b3261e" : "#1d6f42"}"></i></span></td>
      <td data-h="Strain">${+s.e2?.strain || 0}</td><td data-h="Conditions"><small>${esc(condList(s)) || "—"}</small></td><td data-h="Debilities"><small>${esc(debList(s)) || "—"}</small></td></tr>`; };
  return `<div class="cl-party"><table class="cl-tbl"><thead><tr><th>Player</th><th>HP</th><th>Strain</th><th>Conditions</th><th>Debilities</th></tr></thead><tbody>${chars.map(row).join("") || '<tr><td colspan="5"><i>No sheets yet.</i></td></tr>'}</tbody></table></div>`; };
function partyPane() {
  const meta = (api.getRules() || {}).meta || {};
  const shown = meta.partyVitals !== false;
  if (!shown && !isOracle()) return "";
  const chars = seenChars().filter(c => !c.disabled);
  const row = c => { const s = c.sheet, hp = s.hp || {}, mx = Math.max(1, +hp.max || 0), cur = +hp.cur || 0;
    return `<div class="cl-row cl-vital"><b class="grow">${esc(s.name || "Unnamed")} <small>${esc(api.className(s))} · Level ${esc(s.level || 0)} · ${esc(c.ownerName)}</small></b>
     <span title="HP">HP ${cur} / ${+hp.max || 0}</span><span class="cl-bar"><i style="width:${Math.max(0, Math.min(100, cur / mx * 100))}%;background:${cur <= mx / 2 ? "#b3261e" : "#1d6f42"}"></i></span>
     <span>Strain ${+s.e2?.strain || 0}</span>${condList(s) ? `<span>${esc(condList(s))}</span>` : ""}${debList(s) ? `<span>${esc(debList(s))}</span>` : ""}
     <button class="cl-btn sm o" data-cl="open" data-id="${esc(c.id)}">Open</button></div>`; };
  return `<div class="cl-card"><h3>Party at a glance</h3>
   ${isOracle() ? `<label class="cl-chk"><input type="checkbox" data-cl="vitals"${shown ? " checked" : ""}> Players can see this too</label>` : ""}
   ${chars.map(row).join("") || "<i>No sheets you can see yet. Players can tick “Readable by other players” on their sheets.</i>"}</div>`;
}
function sheetsPane() {
  const mine = mineChars(), others = seenChars().filter(c => c.owner !== me.id);
  return partyPane() + `<div class="cl-card"><h3>My sheets</h3><div class="cl-tip">Private = only you and the Oracle can see it. Readable = other players can open it (they can't change it).</div>
  ${mine.map(c => `<div class="cl-row"><b class="grow">${esc(c.sheet.name || "Unnamed")} <small>${esc(api.className(c.sheet))}${c.disabled ? " · paused by Oracle" : ""}</small></b>
   <label><input type="checkbox" data-cl="vis" data-id="${esc(c.id)}" ${c.vis === "readable" ? "checked" : ""} style="width:auto"> Readable by other players</label>
   <button class="cl-btn sm o" data-cl="open" data-id="${esc(c.id)}">Open</button></div>`).join("") || "<i>No sheets yet. Use ＋ New at the top.</i>"}</div>
  <div class="cl-card"><h3>${isOracle() ? "Everyone's sheets" : "Sheets shared with you"}</h3>
  ${others.map(c => `<div class="cl-row"><b class="grow">${esc(c.sheet.name || "Unnamed")} <small>${esc(api.className(c.sheet))} · ${esc(c.ownerName)}${c.disabled ? " · paused" : ""}${c.vis === "readable" ? " · readable" : ""}</small></b><button class="cl-btn sm o" data-cl="open" data-id="${esc(c.id)}">Open</button></div>`).join("") || "<i>None yet.</i>"}</div>`;
}
function notesPane() {
  const mine = notes.filter(n => n.to_user === me.id);
  return `<div class="cl-card"><h3>Notes from the Oracle</h3>${mine.map(n => `<div class="cl-msg ${n.read_at ? "" : "mine"}"><small>${esc(when(n.created_at))}${n.read_at ? "" : " · new"}</small><div>${esc(n.body).replace(/\n/g, "<br>")}</div>${n.read_at ? "" : `<button class="cl-btn sm o" data-cl="noteread" data-id="${esc(n.id)}">Mark read</button>`}</div>`).join("") || "<i>Nothing yet.</i>"}</div>`;
}
function accountPane() {
  return `<div class="cl-card"><h3>Account</h3><div>Signed in as <b>${esc(me.email)}</b></div>
  <div class="cl-row"><input data-cl="newname" value="${esc(me.name)}" maxlength="32" class="grow" aria-label="Display name"><button class="cl-btn sm" data-cl="rename">Change name</button></div>
  <div class="cl-warn">Changing your password? Pick a made-up one and write it down. Never reuse a real one.</div>
  <div class="cl-row"><input type="password" data-cl="newpw" placeholder="New password (10+)" class="grow" autocomplete="new-password"><button class="cl-btn sm" data-cl="setpw">Change password</button></div>
  <div id="clAccMsg"></div><button class="cl-btn o sm" data-cl="out" style="width:max-content">Sign out</button></div>`;
}
function sessionWrapAll() {
  const R = (api.getRules() || {}).ref || {};
  const chars = Object.values(api.chars).filter(c => !c.disabled);
  const es = (R.e2?.moves || []).find(c => c.name === "End the Session");
  const li = t => `<li>${esc(String(t).replace(/\*\*|\*/g, "").replace(/\[\[([^\]]*)\]\]/g, "$1"))}</li>`;
  const one = c => {
    const s = c.sheet;
    const dr = (R.drives || []).find(x => x.name === s.drive);
    const flaws = (s.quirks || []).filter(q => q.name).map(q => q.name);
    return `<details class="cl-card"><summary><b>${esc(s.name || "Unnamed")}</b> <small>${esc(api.className(s))} · ${esc(c.ownerName)}</small></summary>`
      + `<div><b>Drive</b><ul>${dr ? li(`${dr.name}: Pursue: ${dr.pursue} Fulfill: ${dr.fulfill}${s.driveDetail ? " (" + s.driveDetail + ")" : ""}`) : "<li>—</li>"}</ul></div>`
      + `<div><b>Struggle</b><ul>${s.sc?.type ? li(s.sc.type) : "<li>—</li>"}</ul></div>`
      + `<div><b>Flaws</b><ul>${flaws.map(li).join("") || "<li>—</li>"}</ul></div>`
      + (s.sessionNotes ? `<div><b>Their session notes</b><div>${esc(s.sessionNotes)}</div></div>` : "")
      + `</details>`;
  };
  // The Group questions: only the Oracle marks these, once, for every sheet.
  const clean = x => x.replace(/\*\*|\*/g, "").replace(/\[\[([^\]]*)\]\]/g, "$1");
  const qs = es ? String(es.md).split("**Your group.**")[1]?.split("**Each of you")[0].split("\n").filter(l => /^- /.test(l)).map(l => clean(l.slice(2))) || [] : [];
  const ck = (g, q) => `<label class="cl-row" style="align-items:flex-start;flex-wrap:nowrap"><input type="checkbox" data-eosq="${g}" style="width:auto;margin-top:3px"> <span>${esc(q.charAt(0).toUpperCase() + q.slice(1))}</span></label>`;
  const shared = qs.length ? `<div class="cl-card"><h3>Mark Group Progress</h3><small>Ask the table, then tick each Yes. Players can't mark these on their own sheets.</small>`
    + `<b>Each Yes ticks 1 Progress on every Group</b>${qs.map(q => ck("grp", q)).join("")}`
    + `<div class="cl-row"><button class="cl-btn" data-cl="eosall">Mark for every sheet</button></div></div>` : "";
  return `<div class="cl-card"><h3>End the Session, for everyone</h3>` + shared
    + (es ? `<details><summary><b>The group and personal questions</b></summary><div style="white-space:pre-wrap">${esc(clean(es.md))}</div></details>` : "")
    + (chars.map(one).join("") || "<i>No sheets yet.</i>")
    + `<div class="cl-card"><h3>Your notes for this session</h3><small>Only you see these. They stay in this browser.</small><textarea data-cl="sessnote" rows="5" style="width:100%;box-sizing:border-box;margin-top:6px" placeholder="What happened, what to bring back next time, who owes whom…">${esc(localStorage.getItem("bh-oracle-sessnote") || "")}</textarea></div>`
    + `</div>`;
}
/** The Oracle's private notebook and trackers, kept in their own row that only they can read. */
MOD.gmLoad = async () => { if (!me) throw new Error("not signed in"); const { data, error } = await sb.from("gm_private").select("body").eq("owner", me.id).maybeSingle(); if (error) throw error; return data?.body || null; };
MOD.gmSave = async body => { if (!me) return; const { error } = await sb.from("gm_private").upsert({ owner: me.id, body, updated_at: new Date().toISOString() }); if (error) throw error; };
/** Every player's vitals, for the Oracle tab. */
MOD.partyTable = () => isOracle() ? vitalsTable(Object.values(api.chars).filter(c => !c.disabled)) : "";

/** Table > Oracle tools: every player at a glance; the fight, Clocks and notes live on the Oracle tab. */
function oracleScreen() {
  return `<div class="cl-card cl-oscreen"><h3>The party</h3>${MOD.partyTable()}<div class="cl-tip">Fights, the map and the players' screen are on the Fight tab. Your private notes are on the Oracle tab.</div></div>`;
}
function oraclePane() {
  const now = Date.now(), on = id => presence.some(p => p.user_id === id && now - Date.parse(p.last_seen) < 150000);
  const players = Object.values(profiles).filter(p => p.role !== "oracle");
  const allChars = Object.values(api.chars);
  const noteBox = noteDraft.to ? `<div class="cl-card"><h3>Note for ${esc(nameOf(noteDraft.to))}</h3><textarea data-cl="ntxt" rows="4" maxlength="6000">${esc(noteDraft.text)}</textarea>
   
   <div class="cl-row"><button class="cl-btn" data-cl="nsend">Send note</button><button class="cl-btn o" data-cl="ncancel">Cancel</button></div></div>` : "";
  return `${oracleScreen()}${noteBox}${sessionWrapAll()}
  <div class="cl-card"><h3>Players <small>(a green dot means online in the last 2 minutes)</small></h3>
  ${players.map(p => `<div class="cl-row"><span class="grow"><span class="cl-dot ${on(p.id) ? "on" : ""}"></span><b>${esc(p.display_name)}</b> <small>${allChars.filter(c => c.owner === p.id).map(c => esc(c.sheet.name || "Unnamed")).join(", ")}</small></span>
   <button class="cl-btn sm o" data-cl="note" data-id="${esc(p.id)}">Write note</button></div>`).join("") || "<i>No players yet.</i>"}</div>
  <div class="cl-card"><h3>Sheets</h3>${allChars.map(c => `<div class="cl-row"><span class="grow"><b>${esc(c.sheet.name || "Unnamed")}</b> <small>${esc(api.className(c.sheet))} · ${esc(c.ownerName)}${c.disabled ? " · paused" : ""}</small></span>
   <select data-cl="give" data-id="${esc(c.id)}" style="width:150px"><option value="">Give to…</option>${Object.values(profiles).filter(p => p.id !== c.owner).map(p => `<option value="${esc(p.id)}">${esc(p.display_name)}</option>`).join("")}</select>
   <button class="cl-btn sm o" data-cl="pause" data-id="${esc(c.id)}">${c.disabled ? "Resume" : "Pause"}</button><button class="cl-btn sm o" data-cl="open" data-id="${esc(c.id)}">Open</button><button class="cl-btn sm o" data-cl="bk" data-id="${esc(c.id)}">Backups</button></div>`).join("") || "<i>None.</i>"}
  <small>To make a sheet for a player: press ＋ New, build it, then choose the player in “Give to…”.</small><div id="clBk"></div></div>
  <div class="cl-card"><h3>Groups</h3>${groups.map(g => `<div class="cl-card"><div class="cl-row"><input data-cl="grn" data-id="${esc(g.id)}" value="${esc(g.name)}" maxlength="60" class="grow" aria-label="Group name"><button class="cl-btn sm" data-cl="grsave" data-id="${esc(g.id)}">Rename</button><button class="cl-btn sm o" data-cl="gall" data-id="${esc(g.id)}" title="Put every player in this group">Add all players</button><label class="cl-chk" title="New players join this group automatically"><input type="checkbox" data-cl="gauto" data-id="${esc(g.id)}"${g.auto_join ? " checked" : ""}> auto-add new players</label><button class="cl-btn sm o" data-cl="gdel" data-id="${esc(g.id)}">Delete group</button></div>
   <div class="cl-row">${players.map(p => `<button class="cl-chip${members.some(m => m.group_id === g.id && m.user_id === p.id) ? " on" : ""}" data-cl="gm" data-g="${esc(g.id)}" data-id="${esc(p.id)}">${esc(p.display_name)}</button>`).join("")}</div></div>`).join("")}
   <div class="cl-row"><input data-cl="gname" placeholder="New group name" maxlength="60" class="grow"><button class="cl-btn sm" data-cl="gnew">Create group</button></div></div>
  <div class="cl-card"><h3>Announce</h3><button class="cl-btn" data-cl="savenow">Warn everyone: I'm going offline, save now</button>
   <div class="cl-row"><input data-cl="ann" maxlength="500" placeholder="Short message to everyone online" class="grow"><button class="cl-btn sm" data-cl="annsend">Send</button></div>
   <small>Your data lives online, so nothing stops when you go offline. This button just makes everyone save and shows them a notice.</small></div>
  <div class="cl-card"><h3>Rules &amp; backups</h3>${(() => { const on = (api.getRules() || {}).meta || {}, file = (api.FILE_RULES || {}).meta || {}; const same = (on.version || "") === (file.version || "") && (on.stamp || 0) >= (file.stamp || 0); return `<div class="cl-row"><b>Online rules:</b> ${esc(on.version || "?")} · <b>This page:</b> ${esc(file.version || "?")} ${same ? '<span style="color:#2a7a3a">Up to date</span>' : '<span style="color:#b3261e">online is behind</span>'}</div>`; })()}<div class="cl-row"><button class="cl-btn sm" data-cl="pushrules">Publish this page's rules to everyone</button><button class="cl-btn sm o" data-cl="exportall">Download everything (backup file)</button></div>
  <small>Sheets are backed up automatically (every ≥10 minutes while changing, last 80 kept, plus a copy when deleted). Rules keep their last 60 versions.</small></div>`;
}
MOD.drawTable = function () {
  if (offline) return offCard();
  const tabs = [["sheets", "Sheets"], ["notes", "Notes" + (unreadNotes() ? ` (${unreadNotes()})` : "")], ["account", "Account"]];
  if (isOracle()) tabs.push(["oracle", "Oracle tools"]);
  if (!tabs.some(t => t[0] === sub)) sub = "sheets";
  const body = sub === "sheets" ? sheetsPane() : sub === "notes" ? notesPane() : sub === "account" ? accountPane() : oraclePane();
  return `<section class="section"><div class="section-head"><h2 style="padding-left:6px">Table</h2></div><div class="section-body cl-wrap">
   <div class="cl-sub">${tabs.map(([k, n]) => `<button data-cl="sub" data-k="${k}" class="${k === sub ? "on" : ""}">${esc(n)}</button>`).join("")}<button data-cl="help">Help &amp; tips</button></div>${flash ? `<div class="cl-tip">${esc(flash)}</div>` : ""}${body}</div></section>`;
};
/* A redraw (a message timing out, someone else's change arriving) must not wipe what is half typed or ticked. */
const fieldKey = x => [x.dataset.cl || "", x.dataset.id || "", x.dataset.eosq || ""].join("|");
const TYPED = 'textarea[data-cl], input[data-cl]:not([type="checkbox"]), input[data-eosq]';
function redraw() {
  if (api.tab !== "table") return;
  const m = $("#main"), at = document.activeElement;
  const open = [...m.querySelectorAll("details[open] > summary")].map(x => x.textContent);
  const kept = new Map(), ticks = {};
  for (const x of m.querySelectorAll(TYPED)) {
    if (x.dataset.eosq) { const n = ticks[x.dataset.eosq] = (ticks[x.dataset.eosq] || 0) + 1; if (x.checked) kept.set(fieldKey(x) + n, true); }
    else if (x.value !== x.defaultValue) kept.set(fieldKey(x), x.value);
  }
  const focus = at && m.contains(at) && at.matches(TYPED) && !at.dataset.eosq ? { key: fieldKey(at), a: at.selectionStart, b: at.selectionEnd } : null;
  const bk = m.querySelector("#clBk")?.innerHTML;
  m.innerHTML = MOD.drawTable();
  if (bk && m.querySelector("#clBk")) m.querySelector("#clBk").innerHTML = bk;
  for (const d of m.querySelectorAll("details > summary")) if (open.includes(d.textContent)) d.parentElement.open = true;
  const count = {};
  for (const x of m.querySelectorAll(TYPED)) {
    if (x.dataset.eosq) { const n = count[x.dataset.eosq] = (count[x.dataset.eosq] || 0) + 1; x.checked = kept.has(fieldKey(x) + n); }
    else if (kept.has(fieldKey(x))) x.value = kept.get(fieldKey(x));
    if (focus && fieldKey(x) === focus.key) { x.focus(); try { x.setSelectionRange(focus.a, focus.b); } catch (e) {} }
  }
}
/** Empties a box once what was in it has been used. */
const clearBox = k => { const x = $(`#main [data-cl="${k}"]`); if (x) x.value = x.defaultValue; };
function toast(t) { flash = t; redraw(); setTimeout(() => { if (flash === t) { flash = ""; redraw(); } }, 4000); }

/* ---------- actions ---------- */
function newWaypoint() {
  const cur = api.chars[api.cur];
  const label = (prompt("Name this waypoint (what should it say?)", "") || "").trim();
  if (!label) return null;
  return { tab: TABS_OK.includes(api.tab) ? api.tab : "sheet", id: api.nearestId(), y: Math.round(scrollY), char: cur ? cur.id : "", label: label.slice(0, 60) };
}
function jump(w) {
  if (w.tab === "bondsStruggles") w = { ...w, tab: "bonds" };
  if (!TABS_OK.includes(w.tab)) return;
  if (w.char && w.char !== api.cur) { if (api.chars[w.char]) api.cur = w.char; else { toast("That sheet isn't shared with you, so the waypoint can't open it."); return; } }
  api.fillCharacterList(); api.setTab(w.tab); setTimeout(() => api.scrollToWaypoint(w), 200);
}
const HELP = `<style>.cl-help h3{margin:0 0 2px}.cl-help ul{margin-top:2px;padding-top:0}</style><div class="cl-help"><h3>Quick tips</h3><ul>
<li><b>Your sheets save online</b> as you type. Look for “Saved” at the top right. You can open them on any device with the same email.</li>
<li><b>Write your email and password down</b> somewhere safe. Forgot it? Sign out, then press “Forgot password”.</li>
<li><b>Never use a real password.</b> Make one up. The Oracle can't read passwords, but can reset them, and can read your sheets.</li>
<li><b>Sheets are private</b> unless you tick “Readable by other players” (Table → Sheets).</li>
<li><b>Two people editing the same sheet?</b> Changes are merged automatically. If you both change the same box, the later save wins; the Oracle can restore older copies.</li>
<li><b>Shared computer?</b> Press Sign out when you're done.</li></ul><button class="cl-btn" data-cl="out">Sign out now</button></div>`;

document.addEventListener("click", async e => {
  const b = e.target.closest("[data-cl]"); if (!b || b.tagName === "SELECT" || b.tagName === "TEXTAREA" || (b.tagName === "INPUT" && b.type !== "checkbox")) return;
  const k = b.dataset.cl, id = b.dataset.id;
  try {
    switch (k) {
      case "sub": sub = b.dataset.k; redraw(); break;
      case "help": popup("Help & tips", HELP); break;
      case "out": clearTimeout(keepT); await kept("readwrite", o => o.clear()); await sb.auth.signOut(); location.reload(); break;
      case "back": { const mine = mineChars()[0]; if (mine) { api.cur = mine.id; api.fillCharacterList(); api.render(); } break; }
      case "open": if (api.chars[id]) { api.cur = id; api.fillCharacterList(); api.setTab("sheet"); } break;
      case "jump": jump(JSON.parse(b.dataset.w)); break;
      case "wp": { const w = newWaypoint(); if (!w) break; if (api.tab === "table" && sub === "oracle" && noteDraft.to) noteDraft.wps.push(w); else { toast("Waypoints can be attached to an Oracle note. Open Table → Oracle tools, pick a player, then press Waypoint."); break; } say("Waypoint added to your note"); redraw(); break; }
      case "nwpx": noteDraft.wps.splice(+b.dataset.i, 1); redraw(); break;
      case "vis": { const v = b.checked ? "readable" : "private"; const { error } = await sb.from("characters").update({ visibility: v }).eq("id", id); if (error) { b.checked = !b.checked; throw error; } api.chars[id].vis = v; break; }
      case "noteread": await sb.rpc("mark_note_read", { p_id: id }); notes.forEach(n => { if (n.id === id) n.read_at = new Date().toISOString(); }); badge(); redraw(); break;
      case "rename": { const v = $('[data-cl="newname"]').value.trim(); const { error } = await sb.from("profiles").update({ display_name: v }).eq("id", me.id); if (error) throw new Error(/duplicate|unique|reserved/i.test(error.message) ? "That name is taken or reserved." : error.message); me.name = v; profiles[me.id].display_name = v; $("#clAcct").textContent = v + (isOracle() ? " (Oracle)" : ""); toast("Name changed."); break; }
      case "setpw": { const v = $('[data-cl="newpw"]').value; if (v.length < 10) throw new Error("10+ characters please."); const { error } = await sb.auth.updateUser({ password: v }); if (error) throw error; clearBox("newpw"); toast("Password changed. Write it down!"); break; }
      /* ----- Oracle ----- */
      case "note": noteDraft.to = id; noteDraft.text = ""; noteDraft.wps = []; redraw(); break;
      case "ncancel": noteDraft.to = ""; redraw(); break;
      case "nsend": { if (!noteDraft.text.trim()) throw new Error("Write the note first."); const { error } = await sb.from("oracle_notes").insert({ to_user: noteDraft.to, body: noteDraft.text.trim(), waypoints: noteDraft.wps }); if (error) throw error; noteDraft.to = ""; toast("Note sent."); break; }
      case "eosall": {
        if (eosBusy) break;
        if (!isOracle()) { toast(viewPlayer ? "You're viewing as a player. Press View as player again to mark for every sheet." : "Only the Oracle can mark this for every sheet."); break; }
        const box = b.closest(".cl-card"), gp = box.querySelectorAll('input[data-eosq="grp"]:checked').length;
        if (!gp) { toast("Tick the questions the table answered Yes to first."); break; }
        if (!confirm(`Give every active sheet +${gp} Group Progress?`)) break;
        const chars = Object.values(api.chars).filter(c => !c.disabled), doneGroups = new Set(), failed = [];
        eosBusy = true; b.disabled = true;
        try {
        for (const c of chars) {
          const s = c.sheet;
          if (gp) {
            s.grp = s.grp || {};
            s.grp.prog = (+s.grp.prog || 0) + gp;
            if (s.grp.prog >= 3) { s.grp.prog -= 3; s.grp.level = (+s.grp.level || 1) + 1; }
            const gid = s.grp.link;
            if (gid && !doneGroups.has(gid)) { doneGroups.add(gid); const sh = MOD.groupSheet(gid); if (sh) { const next = { ...sh, prog: (+sh.prog || 0) + gp }; if (next.prog >= 3) { next.prog -= 3; next.level = (+next.level || 1) + 1; } MOD.setGroupSheetLocal(gid, next); try { await MOD.saveGroupSheet(gid, next); } catch (err) { failed.push(`the shared Group sheet (${err?.message || "save failed"})`); } } }
          }
          try { await MOD.save(c); } catch (err) { failed.push(`${c.sheet?.name || "a sheet"} (${err?.message || "save failed"})`); }
        }
        } finally { eosBusy = false; b.disabled = false; }
        box.querySelectorAll("input[data-eosq]").forEach(x => { x.checked = false; });
        if (failed.length) toast(`Marked, but these didn't save online: ${failed.join("; ")}. Every other sheet already has its marks, so don't press this again: add the missing marks on those sheets by hand${failed.some(x => x.startsWith("the shared Group sheet")) ? " (the shared Group sheet's Group Progress is on the Group tab)" : ""}.`);
        else toast(`Marked for ${chars.length} sheet${chars.length === 1 ? "" : "s"}. Group Progress is marked.`);
        break;
      }
      case "pause": { const w = api.chars[id]; const { error } = await sb.from("characters").update({ disabled: !w.disabled }).eq("id", id); if (error) throw error; w.disabled = !w.disabled; redraw(); break; }
      case "viewas": {
        viewPlayer = !viewPlayer; window.BH_CLOUD.role = viewPlayer ? "player" : "oracle";
        Object.values(api.chars).forEach(w => { if (w.owner !== undefined) w.ro = !isOracle() && (w.owner !== me.id || w.disabled); });
        const vb = $("#clViewAs"); if (vb) vb.textContent = viewPlayer ? "Back to Oracle" : "View as player";
        backPill();
        $("#clAcct").textContent = me.name + (isOracle() ? " (Oracle)" : viewPlayer ? " (viewing as player)" : "");
        if (viewPlayer && sub === "oracle") sub = "sheets";
        api.render(); redraw(); break;
      }
      case "gnew": { const v = $('[data-cl="gname"]').value.trim(); if (!v) break; const { data, error } = await sb.from("groups").insert({ name: v, created_by: me.id }).select().single(); if (error) throw error; groups.push(data); clearBox("gname"); redraw(); break; }
      case "grsave": { const v = ($(`[data-cl="grn"][data-id="${id}"]`) || {}).value; if (!v || !v.trim()) break; const { error } = await sb.from("groups").update({ name: v.trim() }).eq("id", id); if (error) throw error; const g = groups.find(x => x.id === id); if (g) g.name = v.trim(); toast("Renamed."); break; }
      case "gall": { const rows = Object.values(profiles).filter(p => p.role !== "oracle").filter(p => !members.some(m => m.group_id === id && m.user_id === p.id)).map(p => ({ group_id: id, user_id: p.id })); if (rows.length) { const { error } = await sb.from("group_members").insert(rows); if (error) throw error; rows.forEach(r => members.push(r)); } redraw(); break; }
      case "gdel": if (confirm("Delete this group?")) { const { error } = await sb.from("groups").delete().eq("id", id); if (error) throw error; groups = groups.filter(g => g.id !== id); members = members.filter(m => m.group_id !== id); redraw(); } break;
      case "gm": { const g = b.dataset.g, has = members.some(m => m.group_id === g && m.user_id === id); if (has) { const { error } = await sb.from("group_members").delete().eq("group_id", g).eq("user_id", id); if (error) throw error; members = members.filter(m => !(m.group_id === g && m.user_id === id)); } else { const { error } = await sb.from("group_members").insert({ group_id: g, user_id: id }); if (error) throw error; members.push({ group_id: g, user_id: id }); } redraw(); break; }
      case "vitals": { const r = api.getRules(); r.meta = r.meta || {}; r.meta.partyVitals = !!b.checked; await pushRules(); redraw(); break; }
      case "savenow": if (confirm("Tell everyone online to save now?")) { const { error } = await sb.from("announcements").insert({ kind: "save-now", body: "" }); if (error) throw error; toast("Warning sent."); } break;
      case "annsend": { const v = $('[data-cl="ann"]').value.trim(); if (!v) break; const { error } = await sb.from("announcements").insert({ kind: "info", body: v }); if (error) throw error; clearBox("ann"); toast("Sent."); break; }
      case "pushrules": if (confirm("Publish this page's rules to everyone? Players get them the next time their page loads. The old online rules are kept as a backup.")) { api.setRules(api.copy(api.FILE_RULES)); await pushRules(); api.render(); toast("Online rules replaced."); } break;
      case "exportall": {
        const { data } = await sb.from("characters").select("*");
        const blob = new Blob([JSON.stringify({ brightheart: "cloud-backup", at: new Date().toISOString(), rules: api.getRules(), characters: data, profiles: Object.values(profiles) })], { type: "application/json" });
        const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "brightheart-everything-" + new Date().toISOString().slice(0, 10) + ".json"; a.click(); break;
      }
      case "bk": {
        const { data, error } = await sb.from("character_backups").select("id,created_at,kind,version").eq("character_id", id).order("created_at", { ascending: false }).limit(25); if (error) throw error;
        $("#clBk").innerHTML = `<div class="cl-card"><b>Backups of ${esc(api.chars[id].sheet.name || "")}</b>${data.map(x => `<div class="cl-row"><span class="grow">${esc(when(x.created_at))} · ${esc(x.kind)} · v${x.version}</span><button class="cl-btn sm o" data-cl="restore" data-id="${esc(id)}" data-b="${x.id}">Restore</button></div>`).join("") || "<i>None yet.</i>"}</div>`; break;
      }
      case "restore": if (confirm("Replace the current sheet with this backup? This overwrites what is there now.")) {
        const { data, error } = await sb.from("character_backups").select("data").eq("id", +b.dataset.b).single(); if (error) throw error;
                const r = await sb.from("characters").update({ data: data.data }).eq("id", id); if (r.error) throw r.error;
        await pullChar(id); if (api.cur === id) api.render(); toast("Restored."); } break;
    }
  } catch (err) { toast(err.message || "Something went wrong."); }
});
document.addEventListener("change", async e => {
  const t = e.target; if (!t.dataset || !t.dataset.cl) return;
  try {
    if (t.dataset.cl === "gauto") { const { error } = await sb.from("groups").update({ auto_join: t.checked }).eq("id", t.dataset.id); if (error) throw error; const g = groups.find(x => x.id === t.dataset.id); if (g) g.auto_join = t.checked; toast(t.checked ? "New players will join automatically." : "Auto-add turned off."); }
    else if (t.dataset.cl === "give" && t.value) {
      const id = t.dataset.id, to = t.value;
      if (!confirm(`Give this sheet to ${nameOf(to)}? They become its owner.`)) { t.value = ""; return; }
      const { error } = await sb.from("characters").update({ owner: to }).eq("id", id); if (error) throw error;
      api.chars[id].owner = to; api.chars[id].ownerName = nameOf(to); toast("Sheet given to " + nameOf(to) + ".");
    }
  } catch (err) { toast(err.message || "Couldn't do that."); }
});
document.addEventListener("input", e => {
  const t = e.target; if (!t.dataset) return;
  if (t.dataset.cl === "sessnote") { try { localStorage.setItem("bh-oracle-sessnote", t.value); } catch (err) {} return; }
  if (t.dataset.cl === "ntxt") noteDraft.text = t.value;
});
})();
