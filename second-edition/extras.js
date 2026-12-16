/* Brightheart second edition: everything the current site has that the first preview left out.
   Library (classes, Paths, Domains, items, Talents, Drives, Flaws, Bonds, Struggles, Group, tags, tables),
   the restored sheet sections (Advancements, inventory and starting gear, Domain cards, Talents, Drive, Flaws,
   Origins, Relationships, Bonds, Struggle, Trackers) and the Zones battle tracker.
   Content is read from the live rules file (../rules.js), so it stays in step with the current site. */
(function () {
  "use strict";
  const R = window.BH_RULES || { ref: {} };
  const ref = R.ref || {};
  // Bond and Struggle Moves reworded for the new dice (bonds-struggles.js), laid over the live text.
  (function applyBS(BS) {
    if (!BS) return;
    const lay = (list, over) => (list || []).forEach((it) => { const o = over[it.name]; if (o) (it.moves || []).forEach((m) => { if (o[m.name]) m.text = o[m.name]; }); });
    lay(ref.bonds, BS.bonds || {});
    lay(ref.struggles, BS.struggles || {});
    if (ref.strug && ref.strug.opts) ref.strug.opts = ref.strug.opts.filter((o) => !(BS.strugRemove || []).some((x) => o[0].startsWith(x)));
    if (ref.struggleRules) Object.assign(ref.struggleRules, BS.struggleRules || {});
  })(window.BH2E_BS);
  const M = window.BHMD;
  const esc = M.esc;
  const H = () => window.BH2E_H; // helpers from app.js: txt, cb, ch, save, rerender, chars
  const load = (k, f) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : f; } catch (e) { return f; } };
  const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage full or blocked */ } };
  const md = (s) => M.inline(esc(s || ""));
  const rd = (s, shift) => M.render(s || "", { shift: shift == null ? 2 : shift, symbols: false });
  const OLD = /❮|\bHope\b|\bStress\b|\bHP\b|Debilit|\bFear\b|\b(?:AGI|STR|FIN|INS|KNO|PRE|VIG)\b|Afflict|\bKnacks?\b|\bTiers?\b|\bPractice\b|\bGrowth\b|ᴀᴅᴠ|ᴅɪꜱ|\+Key\b/;
  const badge = (s) => OLD.test(s || "") ? '<span class="badge old" title="This text still uses v1.86 words. Read it with the guide at the top of the Library.">v1.86 wording</span>' : "";
  const byName = (arr, n) => (arr || []).find((x) => x.name === n);
  const domains = Array.isArray(R.domains) ? R.domains : [];
  const items = Array.isArray(R.items) ? R.items.filter((i) => !i.hidden) : [];

  // ------------------------------------------------------------ character data restored to the sheet
  const ADV = [
    { from: 1, opts: [["+1 to any Stat (max 4)", 2, "appr"], ["Gain a Path (and its Starting Move)", 2, "path"], ["Reveal a Struggle", 1], ["Gain a Domain Card", 3, "domain"], ["Change your Class", 0]] },
    { from: 5, opts: [["+1 to any Stat (max 4)", 1, "appr"], ["Gain a Path (and its Starting Move)", 1, "path"], ["Obtain a magic item (Fine or lower, or one made with your Oracle)", 0], ["Add 2 training ranks", 2, "train"], ["Gain a Domain Card", 2, "domain"], ["Gain a Talent", 1, "talent"]] },
    { from: 10, opts: [["+1 to your Key Stat (max 5)", 1, "appr"], ["Gain a Path (and its Starting Move)", 1, "path"], ["Obtain an Artifact (one available, or made with your Oracle)", 1], ["Add 2 training ranks", 2, "train"], ["Gain a Domain Card", 2, "domain"], ["Gain a Talent", 1, "talent"]] }
  ];
  function ensure(c) {
    if (!c || c._x) return c;
    const d = {
      adv: {}, talents: [], drivePick: "", quirks: [], origins: { community: "", background: "" }, pronouns: "", look: "",
      relationships: [{ name: "", text: "", depth: 0 }], bonds: [], struggle: { name: "", details: "", reward: "" }, domainCards: [],
      inv: { primary: "", secondary: "", armor: "", carrier: "", coin: 0, pack: [] }, trackers: []
    };
    for (const k in d) if (c[k] == null) c[k] = d[k];
    if (Array.isArray(c.paths) && c.paths.length < 4) while (c.paths.length < 4) c.paths.push("");
    // Old preview characters typed gear as free text; keep it in the pack.
    if (Array.isArray(c.gear) && c.gear.some((g) => g && g.name) && !c.inv.pack.length && !c.inv.primary) {
      c.inv.pack = c.gear.filter((g) => g && g.name).map((g) => ({ name: g.name, note: g.note || "" }));
    }
    Object.defineProperty(c, "_x", { value: true, enumerable: false });
    return c;
  }

  const advCount = (c, kind) => ADV.reduce((n, t) => n + t.opts.reduce((m, o, i) => m + (o[2] === kind ? (+c.adv[t.from + "-" + i] || 0) : 0), 0), 0);

  function opts(list, cur, ph) {
    const extra = cur && !list.includes(cur) ? `<option selected>${esc(cur)}</option>` : "";
    return `<option value="">${esc(ph)}</option>` + extra + list.map((n) => `<option ${n === cur ? "selected" : ""}>${esc(n)}</option>`).join("");
  }
  function groupedOpts(list, groupKey, ph, cur) {
    const g = {};
    list.forEach((x) => (g[x[groupKey] || "Other"] = g[x[groupKey] || "Other"] || []).push(x.name));
    return `<option value="">${esc(ph)}</option>` + Object.keys(g).map((k) => `<optgroup label="${esc(k)}">${g[k].map((n) => `<option ${n === cur ? "selected" : ""}>${esc(n)}</option>`).join("")}</optgroup>`).join("");
  }
  const delBtn = (list, i) => `<button class="btn small ghost" data-x="del" data-list="${list}" data-i="${i}" aria-label="Remove">✕</button>`;
  const addRow = (list, selectHtml, label) => `<div class="row">${selectHtml}<button class="btn small" data-x="add" data-list="${list}">${label || "＋ Add"}</button></div>`;

  function itemLine(name) {
    const it = items.find((x) => x.name === name);
    if (!it) return "";
    return `<div class="sm item-d">${md(it.details || "")}</div>`;
  }
  function itemSelect(path, cur, filter, ph) {
    const list = items.filter(filter);
    const g = {};
    list.forEach((x) => (g[x.sec] = g[x.sec] || []).push(x.name));
    const o = Object.keys(g).map((k) => `<optgroup label="${esc(k)}">${g[k].map((n) => `<option ${n === cur ? "selected" : ""}>${esc(n)}</option>`).join("")}</optgroup>`).join("");
    const custom = cur && !list.some((x) => x.name === cur) ? `<option selected>${esc(cur)}</option>` : "";
    return `<select data-f="${path}" class="grow" aria-label="${esc(ph)}"><option value="">${esc(ph)}</option>${custom}${o}</select>`;
  }

  function sheetSections(c) {
    ensure(c);
    const h = H();
    const lvl = c.level || 1;
    // Advancements
    const advHtml = ADV.map((t) => {
      const open = lvl >= t.from;
      const rows = t.opts.map((o, i) => {
        const key = t.from + "-" + i;
        const have = +c.adv[key] || 0;
        const boxes = o[1] === 0 ? '<span class="sm" title="No limit">∞</span>' :
          Array.from({ length: o[1] }, (_, b) => `<button class="pip sq ${b < have ? "on" : ""}" data-x="adv" data-k="${key}" data-v="${b + 1}" ${open ? "" : "disabled"} aria-label="${esc(o[0])} ${b + 1}"></button>`).join("");
        return `<div class="adv-row ${open ? "" : "locked"}"><span class="pips">${boxes}</span><span>${md(o[0])}</span></div>`;
      }).join("");
      return `<div class="adv-tier"><div class="sc sm">${t.from === 1 ? "From Level 1" : "From Level " + t.from}${open ? "" : " · locked"}</div>${rows}</div>`;
    }).join("");
    const advUsed = Object.values(c.adv).reduce((a, b) => a + (+b || 0), 0);

    // Paths (from Advancements and the Struggle reward, limit 4)
    const pathNames = (ref.paths || []).map((p) => p.name);
    const pathsOwned = Math.min(4, advCount(c, "path") + (/Broaden/.test(c.struggle.reward) ? 1 : 0));
    const paths = c.paths.slice(0, 4).map((p, i) => {
      const P = byName(ref.paths, p);
      return `<div class="row" style="${i < Math.max(pathsOwned, c.paths.filter(Boolean).length) || p ? "" : "opacity:.5"}"><select data-f="paths.${i}" class="grow" aria-label="Path ${i + 1}">${opts(pathNames, p, "Path " + (i + 1) + "…")}</select></div>
        ${P ? `<details class="mini"><summary>${esc(P.tagline || "")}</summary>${(P.moves || []).map((m) => `<div class="mv"><b>${esc(m.name)}</b> ${badge(m.text)}${rd(m.text, 3)}</div>`).join("")}</details>` : ""}`;
    }).join("");

    // Talents
    const tal = c.talents.map((n, i) => { const t = byName(ref.talents, n); return `<div class="pick"><div class="row"><b class="grow">${esc(n)}</b>${delBtn("talents", i)}</div>${t ? `<div class="sm">${md(t.rules)} ${badge(t.rules)}</div>` : ""}</div>`; }).join("");
    // Drive and Flaws
    const dr = byName(ref.drives, c.drivePick);
    const fl = c.quirks.map((n, i) => { const q = byName(ref.quirks, n); return `<div class="row"><span class="grow"><b>${esc(n)}</b>${q ? ` <span class="sm">${esc(q.type)} · ${md(q.desc)}</span>` : ""}</span>${delBtn("quirks", i)}</div>`; }).join("");
    // Relationships
    const rel = c.relationships.map((x, i) => `<div class="row">${h.txt(`relationships.${i}.name`, x.name, "who", "w30")}${h.txt(`relationships.${i}.text`, x.text, "a belief, event, goal or feeling about them")}
      <span class="pips" title="Depth">${[1, 2, 3].map((d) => `<button class="pip ${d <= x.depth ? "on" : ""}" data-x="depth" data-i="${i}" data-v="${d}" aria-label="Depth ${d}"></button>`).join("")}</span>${delBtn("relationships", i)}</div>`).join("");
    // Bonds
    const bondNames = (ref.bonds || []).map((b) => b.name);
    const bonds = c.bonds.map((b, i) => {
      const B = byName(ref.bonds, b.type);
      const fields = B ? (B.fields || []).map((f) => `<div class="row"><span class="sm" style="width:110px">${esc(f)}</span>${h.txt(`bonds.${i}.fields.${f}`, (b.fields || {})[f] || "", f)}</div>`).join("") : "";
      const moves = B ? (B.moves || []).map((m) => `<label class="pick"><span class="row">${h.cb(`bonds.${i}.moves.${m.name}`, (b.moves || {})[m.name], m.name)}<b>${esc(m.name)}</b> ${badge(m.text)}</span><span class="sm">${rd(m.text, 3)}</span></label>`).join("") : "";
      return `<div class="pick"><div class="row"><b class="grow">${esc(b.type)}</b>${h.txt(`bonds.${i}.with`, b.with || "", "with whom", "w30")}${delBtn("bonds", i)}</div>${B ? `<div class="sm"><i>${esc(B.desc)}</i></div>` : ""}${fields}<details class="mini"><summary>Bond Moves (up to 4 per pair)</summary>${moves}</details></div>`;
    }).join("");
    // Struggle
    const S = byName(ref.struggles, c.struggle.name);
    const rewards = (ref.strug && ref.strug.opts || []).map((o) => o[0].split(".")[0] + ".");
    const struggle = `<select data-f="struggle.name" aria-label="Struggle">${opts((ref.struggles || []).map((s) => s.name), c.struggle.name, "Choose a Struggle…")}</select>
      ${S ? `<div class="sm"><i>${esc(S.desc)}</i></div><div class="sm"><b>Ask:</b> ${esc(S.questions || "")}</div>
        <details class="mini"><summary>Struggle Moves</summary>${(S.moves || []).map((m) => `<div class="mv"><b>${esc(m.name)}</b> ${badge(m.text)}${rd(m.text, 3)}</div>`).join("")}</details>` : ""}
      <textarea data-f="struggle.details" placeholder="What you've revealed so far">${esc(c.struggle.details)}</textarea>
      <div class="row"><span class="sm" style="width:90px">When resolved</span><select data-f="struggle.reward" class="grow" aria-label="Struggle reward">${opts(rewards, c.struggle.reward, "Choose a reward…")}</select></div>`;
    // Domain cards
    const domSel = `<select id="pick-domain" aria-label="Domain"><option value="">Domain…</option>${domains.map((d) => `<option>${esc(d.name)}</option>`).join("")}</select>`;
    const cardSel = `<select id="pick-card" aria-label="Card" class="grow"><option value="">Card… (pick a Domain first)</option></select>`;
    const cardsAllowed = advCount(c, "domain");
    const dcards = c.domainCards.map((k, i) => {
      const [dn, cn] = k.split("|");
      const D = byName(domains, dn);
      const card = D && byName(D.cards, cn);
      return `<details class="mini dcard" style="--dc:${esc((D && D.color) || "#777")}"><summary><b>${esc(cn)}</b> <span class="sm">${esc(dn)}${card ? " · Lv " + esc(card.lv) + " · " + esc(card.type) : ""}</span></summary>${card ? badge(card.text) + rd(card.text, 3) : ""}<div>${delBtn("domainCards", i)}</div></details>`;
    }).join("");
    // Inventory
    const inv = c.inv;
    const isWeapon = (x) => x.type === "Weapon";
    const pack = inv.pack.map((p, i) => `<div class="row">${h.txt(`inv.pack.${i}.name`, p.name, "item")}${h.txt(`inv.pack.${i}.note`, p.note || "", "uses, notes", "w30")}${delBtn("inv.pack", i)}</div>`).join("");
    const trk = c.trackers.map((t, i) => `<div class="row">${h.txt(`trackers.${i}.name`, t.name, "ammo, favors, a curse…")}
      <span class="pips">${Array.from({ length: Math.min(12, +t.max || 4) }, (_, b) => `<button class="pip sq ${b < t.val ? "on" : ""}" data-x="trk" data-i="${i}" data-v="${b + 1}" aria-label="${esc(t.name || "tracker")} ${b + 1}"></button>`).join("")}</span>
      <input class="line-in num" type="number" min="1" max="12" data-f="trackers.${i}.max" value="${esc(t.max || 4)}" aria-label="Boxes">${delBtn("trackers", i)}</div>`).join("");

    return {
      paths: `<div class="box"><h2 class="hd">PATHS <small>${c.paths.filter(Boolean).length} of 4 · ${pathsOwned} from Advancements and Struggle</small></h2>${paths}
        <div class="sm">Gain Paths from Advancements and the Broaden Your Training Struggle reward. The limit is 4. Path Moves still use v1.86 wording; read them with the Library guide.</div></div>`,
      left: `
        <div class="box"><h2 class="hd">ORIGINS AND LOOK</h2>
          <div class="row"><span class="sm" style="width:96px">Community</span>${h.txt("origins.community", c.origins.community, "who raised you")}</div>
          <div class="row"><span class="sm" style="width:96px">Background</span>${h.txt("origins.background", c.origins.background, "what you used to be")}</div>
          <div class="row"><span class="sm" style="width:96px">Pronouns</span>${h.txt("pronouns", c.pronouns, "pronouns")}</div>
          <textarea data-f="look" placeholder="Appearance: face, build, clothes, a detail people remember">${esc(c.look)}</textarea>
          <div class="sm">Community and Background were Knacks. They can be your first training words.</div></div>
        <div class="box"><h2 class="hd">RELATIONSHIPS <button class="btn small ghost" data-x="addrel">＋</button></h2>${rel}
          <div class="sm">One with each other #Player: a belief, event, goal or feeling. Depth starts at 0, +1 if you've adventured together, +1 if you grew up together.</div></div>
        <div class="box"><h2 class="hd">TRACKERS <button class="btn small ghost" data-x="addtrk">＋</button></h2>${trk || '<div class="sm">Make your own counters: ammo, favors, a curse, a countdown.</div>'}</div>`,
      mid: `
        <div class="box"><h2 class="hd">INVENTORY AND STARTING GEAR</h2>
          <div class="sm">Start with two Common weapons, one Common armor, one carrier and your Coin Purse. A weapon with #Versatile (Secondary) can be your Secondary.</div>
          <div class="row"><span class="sm" style="width:84px">Primary</span>${itemSelect("inv.primary", inv.primary, isWeapon, "Primary weapon…")}</div>${itemLine(inv.primary)}
          <div class="row"><span class="sm" style="width:84px">Secondary</span>${itemSelect("inv.secondary", inv.secondary, isWeapon, "Secondary…")}</div>${itemLine(inv.secondary)}
          <div class="row"><span class="sm" style="width:84px">Armor</span>${itemSelect("inv.armor", inv.armor, (x) => x.type === "Armor", "Armor…")}</div>${itemLine(inv.armor)}
          <div class="row"><span class="sm" style="width:84px">Carrier</span>${itemSelect("inv.carrier", inv.carrier, (x) => x.type === "Carrier", "Carrier…")}</div>${itemLine(inv.carrier)}
          <div class="row"><span class="sm" style="width:84px">Coin</span><input class="line-in num" type="number" min="0" data-f="inv.coin" value="${esc(inv.coin)}" aria-label="Coin"></div>
          <div class="sc sm">Pack <button class="btn small ghost" data-x="addpack">＋ item</button></div>${pack}
          ${addRow("inv.pack", itemSelect("_pick", "", (x) => x.type !== "Artifact", "Add an item from the Items list…").replace('data-f="_pick"', 'id="pick-item"'), "＋ Add")}
          <div class="sm">Weapon numbers are still v1.86 until weapons get their rework. Until then, ᴅᴍɢ is flat: a light weapon ᴅᴍɢ 1, a heavy one ᴅᴍɢ 2. Put your armor's Uses and tags in the Armor box.</div></div>
        <div class="box"><h2 class="hd">DOMAIN CARDS <small>${c.domainCards.length} · ${cardsAllowed} from Advancements</small></h2>${dcards || '<div class="sm">The Warrior can\'t Cast, but the Gain a Domain Card Advancement gives Ability cards from any Domain.</div>'}
          <div class="row">${domSel}</div><div class="row">${cardSel}<button class="btn small" data-x="addcard">＋ Add</button></div>
          <div class="sm">Cards that cost Stress still say so; read Stress as taking 1 Condition until the Domains get their rework.</div></div>`,
      right: `
        <div class="box"><h2 class="hd">ADVANCEMENTS <small>${advUsed} picked · Level ${lvl}</small></h2>
          <div class="sm">Each time you Level Up, choose one Advancement, as well as your Warrior Level's Feature.</div>${advHtml}
          <div class="sm">Change your Class keeps your Level, Stats and everything else.</div></div>
        <div class="box"><h2 class="hd">TALENTS</h2>${tal || '<div class="sm">No Talents yet.</div>'}
          ${addRow("talents", `<select id="pick-talents" class="grow" aria-label="Talent">${groupedOpts(ref.talents || [], "cat", "Choose a Talent…")}</select>`)}
          <div class="sm">Talents are kept exactly as they are for now. Their Hope, Stress and Knack costs still need a decision.</div></div>
        <div class="box"><h2 class="hd">DRIVE AND FLAWS</h2>
          <select data-f="drivePick" aria-label="Drive">${groupedOpts(ref.drives || [], "cat", "Choose a Drive…", c.drivePick)}</select>
          ${dr ? `<div class="sm"><b>Ask:</b> ${md(dr.ask)} <b>Pursue:</b> ${md(dr.pursue)} <b>Fulfill:</b> ${md(dr.fulfill)}</div>` : ""}
          <div class="sm">Pursuing your Drive clears a Condition.</div>
          <div class="sc sm" style="margin-top:6px">Flaws</div>${fl}
          ${addRow("quirks", `<select id="pick-quirks" class="grow" aria-label="Flaw">${groupedOpts(ref.quirks || [], "type", "Choose a Flaw…")}</select>`)}</div>
        <div class="box"><h2 class="hd">BONDS</h2>${bonds || '<div class="sm">No Bonds yet. They can come now or later in play.</div>'}
          ${addRow("bonds", `<select id="pick-bonds" class="grow" aria-label="Bond">${opts(bondNames, "", "Choose a Bond type…")}</select>`)}</div>
        <div class="box"><h2 class="hd">STRUGGLE</h2>${struggle}</div>`
    };
  }

  // Sheet events
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-x]");
    if (!t || !H()) return;
    const h = H();
    const c = h.ch();
    const x = t.dataset.x;
    if (x.startsWith("bt-") || x.startsWith("lib-")) return; // handled below
    if (!c) return;
    ensure(c);
    const n = (v) => parseInt(v, 10);
    const get = (path) => path.split(".").reduce((o, k) => (o ? o[k] : undefined), c);
    switch (x) {
      case "adv": { const v = n(t.dataset.v); c.adv[t.dataset.k] = (+c.adv[t.dataset.k] || 0) === v ? v - 1 : v; break; }
      case "depth": { const r = c.relationships[n(t.dataset.i)]; const v = n(t.dataset.v); r.depth = r.depth === v ? v - 1 : v; break; }
      case "trk": { const r = c.trackers[n(t.dataset.i)]; const v = n(t.dataset.v); r.val = r.val === v ? v - 1 : v; break; }
      case "addrel": c.relationships.push({ name: "", text: "", depth: 0 }); break;
      case "addtrk": c.trackers.push({ name: "", max: 4, val: 0 }); break;
      case "addpack": c.inv.pack.push({ name: "", note: "" }); break;
      case "del": { const arr = get(t.dataset.list); if (Array.isArray(arr)) arr.splice(n(t.dataset.i), 1); break; }
      case "add": {
        const list = t.dataset.list;
        if (list === "inv.pack") {
          const s = document.getElementById("pick-item");
          if (!s || !s.value) return;
          c.inv.pack.push({ name: s.value, note: "" });
        } else {
          const s = document.getElementById("pick-" + list);
          if (!s || !s.value) return;
          if (list === "bonds") c.bonds.push({ type: s.value, with: "", fields: {}, moves: {} });
          else if (!c[list].includes(s.value)) c[list].push(s.value);
        }
        break;
      }
      case "addcard": {
        const d = document.getElementById("pick-domain"), k = document.getElementById("pick-card");
        if (!d || !k || !d.value || !k.value) return;
        const key = d.value + "|" + k.value;
        if (!c.domainCards.includes(key)) c.domainCards.push(key);
        break;
      }
      default: return;
    }
    h.save(); h.rerender();
  });
  // Fill the card list when a Domain is picked, and keep the item picker out of the character.
  document.addEventListener("change", (e) => {
    const t = e.target;
    if (t.id === "pick-domain") {
      const D = byName(domains, t.value);
      const k = document.getElementById("pick-card");
      if (k) k.innerHTML = `<option value="">Card…</option>` + (D ? D.cards.map((cd) => `<option value="${esc(cd.name)}">${esc(cd.name)} · Lv ${esc(cd.lv)} · ${esc(cd.type)}</option>`).join("") : "");
    }
  }, true);

  // ------------------------------------------------------------ Library
  const LIB_KEY = "bh-2e-lib";
  const lib = Object.assign({ sec: "creation", q: "", cls: "warrior", dom: "", cat: "" }, load(LIB_KEY, {}));
  const ADAPT = {
    "2) Choose Your Origins": "Knacks are now training words. Your Community and Background become your first training words (rank 1), and personality words come from the Characteristic and Phrase lists.",
    "3) Read Your Starting Move": "Your Starting Move is now your class's core Move, which grows by Rank as you level (the Warrior's is Fighting Styles).",
    "4) Assign Stats": "Your six Stats are Brawn, Agility, Intellect, Cunning, Willpower and Presence. Your class's Key Stat starts at 3; put 2, 2, 2, 1 and 1 in the others.",
    "5) Choose Talents, a Drive, and Flaws": "Unchanged. Talents are kept as they are for now.",
    "6) Choose Gear": "Unchanged. Weapon numbers wait for their rework; until then ᴅᴍɢ is flat, and armor gets Uses and tags that stop ᴅᴍɢ. Trinkets become Talismans you attune to.",
    "9) Relationships, Group, and Bonds": "Unchanged."
  };
  function reading() {
    const rules = (window.BH2E && window.BH2E.rules) || [];
    for (const s of rules) {
      const m = (s.md || "").match(/### Reading an old Move\n([\s\S]*?)(?=\n#{2,3} |$)/);
      if (m) return rd(m[1], 2);
    }
    return "";
  }
  const filt = (arr, keys) => {
    const q = lib.q.trim().toLowerCase();
    if (!q) return arr;
    return arr.filter((x) => keys.some((k) => String(x[k] || "").toLowerCase().includes(q)));
  };
  const card = (title, sub, body, src) => `<div class="card lib"><h3>${title}</h3>${sub ? `<div class="roll">${sub}</div>` : ""}${badge(src || body)}${body}</div>`;
  const blocks = (bl) => (bl || []).map((b) => b.t === "row" ? `<div class="row sm"><b>${esc(b.label)}</b>${b.tip ? " · " + esc(b.tip) : ""}</div>` : rd(b.md, 3)).join("");
  const blocksSrc = (bl) => (bl || []).map((b) => b.md || "").join("\n");

  const SECTIONS = [
    ["creation", "Making a character", () => (ref.creation || []).map((s) => card(esc(s.name), "", rd(s.body, 3) + (ADAPT[s.name] ? `<div class="note sm"><b>Second edition:</b> ${md(ADAPT[s.name])}</div>` : ""), s.body)).join("")],
    ["classes", "Classes", () => {
      const cls = ref.classes || [];
      const sel = `<select id="lib-cls" data-xl="cls" aria-label="Class">${cls.map((c) => `<option value="${esc(c.id)}" ${c.id === lib.cls ? "selected" : ""}>${esc(c.name)}${c.done ? "" : " (unfinished)"}</option>`).join("")}</select>`;
      const c = cls.find((x) => x.id === lib.cls) || cls[0];
      if (!c) return "";
      const ranked = (c.move && c.move.ranked || []).map((s) => `<details class="mini"><summary><b>${esc(s.name)}</b></summary><ol>${(s.ranks || []).map((t) => `<li>${md(t)}</li>`).join("")}</ol></details>`).join("");
      const ex = (c.extras || []).map((e) => `<h4>${esc(e.title)}</h4>${blocks(e.blocks)}`).join("");
      return `<div class="row" style="margin-bottom:10px">${sel}<span class="sm">${c.id === "warrior" ? "Rebuilt for the second edition on the Sheet tab. Below is its v1.86 text." : "Not reworked yet: its core Move keeps v1.86 wording until its turn."}</span></div>` +
        card(esc(c.title || c.name), `${esc(c.casting || "")} · ${esc(c.tags || "")}`,
          `<p><i>${esc(c.blurb || "")}</i></p>${c.hopeFeature ? `<div class="note sm"><b>Becomes its Level 3 signature Feature:</b> ${md(c.hopeFeature)}</div>` : ""}
          <h4>${esc(c.move && c.move.name || "Starting Move")}</h4>${blocks(c.move && c.move.blocks)}${ranked}${ex}`,
          blocksSrc(c.move && c.move.blocks) + c.hopeFeature);
    }],
    ["paths", "Paths", () => `<details class="mini"><summary>About Paths</summary>${rd(ref.pathsIntro || "", 2)}</details>` + filt(ref.paths || [], ["name", "tagline", "suggested"]).map((p) =>
      card(esc(p.name), `${esc(p.tagline || "")}${p.suggested ? " · suits " + esc(p.suggested) : ""}`, (p.moves || []).map((m) => `<h4>${esc(m.name)}</h4>${rd(m.text, 3)}`).join(""), (p.moves || []).map((m) => m.text).join("\n"))).join("")],
    ["domains", "Domains and Domain cards", () => {
      const sel = `<select data-xl="dom" aria-label="Domain"><option value="">All Domains (names only)</option>${domains.map((d) => `<option ${d.name === lib.dom ? "selected" : ""}>${esc(d.name)}</option>`).join("")}</select>`;
      const rules = Object.entries(ref.domainRules || {}).map(([k, v]) => rd(v, 3)).join("");
      const D = byName(domains, lib.dom);
      const body = D ? `<p><i>${esc(D.desc)}</i></p><div class="cards">${filt(D.cards, ["name", "text", "type"]).map((cd) => card(esc(cd.name), `Lv ${esc(cd.lv)} · ${esc(cd.type)}${cd.recall != null ? " · Recall " + esc(cd.recall) : ""}`, rd(cd.text, 3), cd.text)).join("")}</div>`
        : `<div class="chips">${filt(domains, ["name", "desc"]).map((d) => `<button class="chip" data-x="lib-dom" data-v="${esc(d.name)}" style="--dc:${esc(d.color || "#777")}">${esc(d.name)} <span class="sm">${d.cards.length}</span></button>`).join("")}</div>`;
      return `<div class="row" style="margin-bottom:10px">${sel}</div><details class="mini"><summary>Domain card rules</summary>${rules}</details>${body}`;
    }],
    ["items", "Items, weapons and armor", () => {
      const cats = [...new Set(items.map((i) => i.sec))];
      const sel = `<select data-xl="cat" aria-label="Category"><option value="">Every category</option>${cats.map((c) => `<option ${c === lib.cat ? "selected" : ""}>${esc(c)}</option>`).join("")}</select>`;
      let list = items.filter((i) => !lib.cat || i.sec === lib.cat);
      list = filt(list, ["name", "details", "cat"]);
      const shown = list.slice(0, 120);
      return `<div class="row" style="margin-bottom:10px">${sel}<span class="sm">${list.length} items${list.length > shown.length ? ", showing the first " + shown.length + ". Search to narrow." : ""}</span></div>
        <div class="note sm">Weapon ᴅᴍɢ dice, Uses and Stats are v1.86 numbers until weapons get their rework. The Oracle reads a light weapon as ᴅᴍɢ 1 and a heavy one as ᴅᴍɢ 2. Armor stops 1 ᴅᴍɢ per Use when its tag matches the attack.</div>
        <div class="cards">${shown.map((i) => card(esc(i.name), `${esc(i.type)} · ${esc(i.cat || "")}${i.cost ? " · " + esc(i.cost) + " Coins" : ""}`, `<div class="sm">${md(i.details || "")}</div>`, "")).join("")}</div>`;
    }],
    ["talents", "Talents", () => `<div class="note sm">Talents are kept exactly as they are until you decide how their Hope, Stress and Knack costs change.</div><div class="cards">${filt(ref.talents || [], ["name", "rules", "cat"]).map((t) => card(esc(t.name), esc(t.cat), rd(t.rules, 3) + `<div class="sm">${esc((t.fits || "").replace(/^Fits:\s*/, "Fits: "))}</div>`, t.rules)).join("")}</div>`],
    ["drives", "Drives", () => `<div class="cards">${filt(ref.drives || [], ["name", "ask", "pursue", "cat"]).map((d) => card(esc(d.name), esc(d.cat), `<div class="sm"><b>Ask:</b> ${md(d.ask)}<br><b>Pursue:</b> ${md(d.pursue)}<br><b>Fulfill:</b> ${md(d.fulfill)}</div>`, "")).join("")}</div>`],
    ["flaws", "Flaws", () => `<div class="cards">${filt(ref.quirks || [], ["name", "desc", "type"]).map((q) => card(esc(q.name), esc(q.type), `<div class="sm">${md(q.desc)}</div>`, "")).join("")}</div>`],
    ["bonds", "Bonds", () => Object.values(ref.bondRules || {}).map((v) => rd(v, 3)).join("") + `<div class="cards">${filt(ref.bonds || [], ["name", "desc"]).map((b) => card(esc(b.name), esc(b.desc), (b.moves || []).map((m) => `<h4>${esc(m.name)}</h4>${rd(m.text, 3)}`).join(""), (b.moves || []).map((m) => m.text).join("\n"))).join("")}</div>`],
    ["struggles", "Struggles", () => Object.values(ref.struggleRules || {}).map((v) => rd(v, 3)).join("") + (ref.strug ? `<h3>Resolving a Struggle</h3>${rd(ref.strug.intro + "\n" + ref.strug.opts.map((o) => "- " + o[0]).join("\n"), 3)}` : "") +
      `<div class="cards">${filt(ref.struggles || [], ["name", "desc"]).map((s) => card(esc(s.name), esc(s.desc), `<div class="sm"><b>Ask:</b> ${esc(s.questions || "")}</div>` + (s.moves || []).map((m) => `<h4>${esc(m.name)}</h4>${rd(m.text, 3)}`).join(""), (s.moves || []).map((m) => m.text).join("\n"))).join("")}</div>`],
    ["group", "Group", () => {
      const g = ref.group || {};
      const steps = (g.steps || []).map((st) => `<h3>${esc(st.name)}</h3>${rd(st.body, 3)}`).join("");
      const groups = (g.groups || []).map((gr) => `<details class="mini"><summary><b>${esc(gr.name)}</b> <span class="sm">${esc(gr.desc || "")}</span></summary>${rd(gr.suits || "", 3)}
        ${(gr.cats || []).map((ct) => `<h4>${esc(ct.name)}</h4><p class="sm"><i>${esc(ct.tagline || "")}</i></p>${(ct.moves || []).map((m) => `<div class="mv"><b>${esc(m.name)}</b> ${badge(m.text)}${rd(m.text, 4)}</div>`).join("")}`).join("")}</details>`).join("");
      return rd(g.intro || "", 3) + rd(g.types || "", 3) + steps + `<h3>Group types and Specialties</h3>` + groups;
    }],
    ["artifacts", "Artifacts", () => `<div class="cards">${(ref.artifacts || []).map((a) => card(esc(a.name), a.track ? esc(a.track) + " " + "▢".repeat(a.boxes || 0) : "", rd(a.desc, 3) + (a.moves || []).map((m) => `<h4>${esc(m.name || "")}</h4>${rd(m.text || "", 4)}`).join(""), a.desc + (a.moves || []).map((m) => m.text || "").join(""))).join("")}</div>`],
    ["tags", "Tags", () => `<div class="cards">${filt(ref.tags || [], ["name", "text", "cat"]).map((t) => card("#" + esc(t.name), esc(t.cat || t.kind || ""), rd(t.text, 3), t.text)).join("")}</div>`],
    ["wild", "Wild Magic tables", () => {
      const w = ref.wild || {};
      return rd(w.d20Intro || "", 3) + `<div class="tbl"><table><tbody>${(w.d20 || []).map((r) => `<tr><td>${esc(r.n)}</td><td>${md(r.text)}</td></tr>`).join("")}</tbody></table></div>` +
        rd(w.d100Intro || "", 3) + (w.bands || []).map((b) => `<details class="mini"><summary>${esc(b.name)}</summary><div class="tbl"><table><tbody>${(b.rows || []).map((r) => `<tr><td>${esc(r.n)}</td><td>${md(r.text)}</td></tr>`).join("")}</tbody></table></div></details>`).join("");
    }],
    ["variants", "Variant rules", () => {
      const gone = ["Granted Hope & Fear", "Open Fear"];
      return (ref.variants || []).map((v) => card(esc(v.name), gone.includes(v.name) ? "Archived with Hope and Fear" : "", rd(v.body, 3), v.body)).join("");
    }],
    ["pages", "Reference pages", () => {
      const keep = ["Introduction", "Game Terms", "Items", "Armor", "Weapons", "Magic Items & Artifacts", "PvP", "Magnitude", "#Nonplayers"];
      return (ref.pages || []).filter((p) => keep.includes(p.title)).map((p) => `<details class="mini"><summary><b>${esc(p.title)}</b> ${badge(p.text)}</summary>${rd(p.text, 2)}</details>`).join("") +
        `<div class="sm">Hope & Fear, Knacks, Ranges, Afflictions, Menace, Initiative, Quests, and Burdens & Banes are on the <a href="../archive/">Archive</a>.</div>`;
    }]
  ];

  function drawLibrary() {
    const sec = SECTIONS.find((s) => s[0] === lib.sec) || SECTIONS[0];
    const nav = SECTIONS.map(([id, name]) => `<button class="${id === sec[0] ? "on" : ""}" data-x="lib-sec" data-v="${id}">${esc(name)}</button>`).join("");
    return `<div class="reader"><nav class="toc lib-nav" aria-label="Library sections">${nav}<a href="../archive/">Archive (v1.86) ↗</a></nav>
      <article class="prose"><h1>${esc(sec[1])}</h1>
      <div class="note sm">Everything the current site has is here, read from the live rules file. Where a card still says Hope, Stress, HP, Knacks or a 2d6 band like ❮10+❯, read it with this guide.
        <details class="mini"><summary>Reading old text</summary>${reading()}</details></div>
      <div class="row" style="margin:10px 0"><input id="libSearch" class="line-in grow" placeholder="Search ${esc(sec[1].toLowerCase())}" value="${esc(lib.q)}" aria-label="Search"></div>
      <div id="libBody">${sec[2]()}</div></article></div>`;
  }
  function saveLib() { store(LIB_KEY, lib); }
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-x^='lib-']");
    if (!t) return;
    if (t.dataset.x === "lib-sec") { lib.sec = t.dataset.v; lib.q = ""; }
    if (t.dataset.x === "lib-dom") { lib.dom = t.dataset.v; }
    saveLib(); H().rerender();
  });
  document.addEventListener("change", (e) => {
    const k = e.target.dataset && e.target.dataset.xl;
    if (!k) return;
    lib[k] = e.target.value; saveLib(); H().rerender();
  });
  let libTimer = null;
  document.addEventListener("input", (e) => {
    if (e.target.id !== "libSearch") return;
    lib.q = e.target.value;
    clearTimeout(libTimer);
    libTimer = setTimeout(() => {
      const sec = SECTIONS.find((s) => s[0] === lib.sec) || SECTIONS[0];
      const b = document.getElementById("libBody");
      if (b) b.innerHTML = sec[2]();
      saveLib();
    }, 180);
  });

  // ------------------------------------------------------------ Battle: Zones tracker
  const BT_KEY = "bh-2e-battle";
  const fresh = () => ({
    round: 1, first: "", sel: "",
    zones: [{ name: "The Bridge", cover: "" }, { name: "The Riverbank", cover: "partial" }, { name: "The Tower Stairs", cover: "full" }],
    units: [
      { id: "u1", name: "Warrior", side: "pc", zone: 0, foe: "u2", wounds: 0, max: 4 },
      { id: "u2", name: "Bandit", side: "npc", zone: 0, foe: "u1", wounds: 0, max: 2 },
      { id: "u3", name: "Archer", side: "npc", zone: 1, foe: "", wounds: 0, max: 2 },
      { id: "u4", name: "Weaver", side: "pc", zone: 1, foe: "", wounds: 0, max: 4 },
      { id: "u5", name: "Sniper", side: "npc", zone: 99, foe: "", wounds: 0, max: 2 }
    ],
    clocks: [{ name: "The bridge gives way", size: 4, filled: 1 }],
    sample: true
  });
  let bt = load(BT_KEY, null) || fresh();
  const OFF = 99; // off the cards: Horizon
  if (!Array.isArray(bt.clocks)) bt.clocks = [];
  const saveBt = () => store(BT_KEY, bt);
  function clockSvg(k) {
    const n = Math.max(2, Math.min(8, k.size || 4)), r = 26, c = 30;
    let d = "";
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * 2 * Math.PI - Math.PI / 2, a1 = ((i + 1) / n) * 2 * Math.PI - Math.PI / 2;
      const x0 = (c + r * Math.cos(a0)).toFixed(2), y0 = (c + r * Math.sin(a0)).toFixed(2), x1 = (c + r * Math.cos(a1)).toFixed(2), y1 = (c + r * Math.sin(a1)).toFixed(2);
      d += `<path d="M${c} ${c}L${x0} ${y0}A${r} ${r} 0 0 1 ${x1} ${y1}Z" class="${i < k.filled ? "on" : ""}"/>`;
    }
    return `<svg class="clock-svg" viewBox="0 0 60 60" width="60" height="60" aria-hidden="true">${d}</svg>`;
  }
  const unit = (id) => bt.units.find((u) => u.id === id);
  const initials = (n) => (n || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("") || "?";
  function range(a, b) {
    if (!a || !b) return "";
    if (a.foe === b.id || b.foe === a.id) return "Touch";
    if (a.zone === OFF || b.zone === OFF) return "Horizon";
    const d = Math.abs(a.zone - b.zone);
    return d === 0 ? "Step/Room" : d === 1 ? "Field" : "Horizon";
  }
  const RANGE_CLASS = { Touch: "r-touch", "Step/Room": "r-near", Field: "r-field", Horizon: "r-far" };
  const COVER = { "": "Open ground", partial: "Partial cover", full: "Full cover" };

  // Original ink drawings for zone cards: a different border flourish per card.
  const ZONE_ART = [
    '<path d="M6 30 Q40 8 74 30 T142 30" /><path d="M20 38 h28 M60 38 h40" stroke-dasharray="3 5"/>',
    '<path d="M4 34 C30 20 50 44 76 30 S120 18 146 32"/><path d="M14 40 c6-6 12 6 18 0 M100 40 c6-6 12 6 18 0"/>',
    '<path d="M8 40 L30 14 L52 40 M44 30 L66 8 L88 30 M80 40 L104 18 L128 40"/>',
    '<path d="M10 24 h130 M10 32 h130" stroke-dasharray="1 7"/><circle cx="75" cy="28" r="9"/>'
  ];
  function token(u) {
    const sel = bt.sel === u.id;
    const r = bt.sel && !sel ? range(unit(bt.sel), u) : "";
    const pips = Array.from({ length: Math.min(8, u.max || 4) }, (_, i) => `<i class="${i < u.wounds ? "on" : ""}"></i>`).join("");
    return `<div class="tok ${u.side} ${sel ? "sel" : ""}" draggable="true" data-id="${esc(u.id)}" tabindex="0" role="button" aria-pressed="${sel}" aria-label="${esc(u.name)}${r ? ", " + r + " from " + esc(unit(bt.sel).name) : ""}" data-x="bt-sel">
      <svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="29" class="rim"/><circle cx="32" cy="32" r="24" class="face"/><circle cx="32" cy="32" r="21" class="inner"/>
        <text x="32" y="38" text-anchor="middle">${esc(initials(u.name))}</text></svg>
      <span class="tn">${esc(u.name)}</span><span class="tw" title="Wounds">${pips}</span>${r ? `<span class="rng ${RANGE_CLASS[r]}">${r}</span>` : ""}</div>`;
  }
  function meleeLinks(zoneUnits) {
    const done = new Set(); const out = [];
    zoneUnits.forEach((u) => {
      const f = u.foe && unit(u.foe);
      if (f && f.zone === u.zone && !done.has(f.id)) { done.add(u.id); done.add(f.id); out.push([u, f]); }
    });
    return out;
  }
  function drawBattle() {
    const zones = bt.zones.map((z, i) => {
      const us = bt.units.filter((u) => u.zone === i);
      const pairs = meleeLinks(us);
      const paired = new Set(pairs.flat().map((u) => u.id));
      const loose = us.filter((u) => !paired.has(u.id));
      return `<section class="zone" data-zone="${i}" aria-label="Zone ${esc(z.name)}">
        <svg class="zart" viewBox="0 0 150 48" aria-hidden="true">${ZONE_ART[i % ZONE_ART.length]}</svg>
        <header><input class="zname" data-bz="${i}" value="${esc(z.name)}" aria-label="Zone name"><button class="btn small ghost" data-x="bt-delzone" data-i="${i}" aria-label="Remove zone">✕</button></header>
        <button class="cover c-${z.cover || "open"}" data-x="bt-cover" data-i="${i}" title="Partial cover: #Players' ranged attacks on anyone here add 1 Setback, and ranged attacks that land on #Players here deal 1 less ᴅᴍɢ. Full cover stops ranged attacks and Spells.">${COVER[z.cover || ""]}</button>
        <div class="zbody">${pairs.map(([a, b]) => `<div class="melee" title="Locked in melee (#Touch)">${token(a)}<svg class="swords" viewBox="0 0 40 40" aria-label="in melee"><path d="M6 34 L30 10 M30 10 l4-6 -6 4 M10 26 l4 4 M34 34 L10 10 M10 10 l-4-6 6 4 M30 26 l-4 4"/></svg>${token(b)}</div>`).join("")}${loose.map(token).join("")}
        ${us.length ? "" : '<div class="sm empty">Drag a token here</div>'}</div></section>`;
    }).join(`<div class="zgap" aria-hidden="true"><svg viewBox="0 0 24 60"><path d="M12 4 v52" stroke-dasharray="2 6"/></svg></div>`);
    const off = bt.units.filter((u) => u.zone === OFF);
    const s = bt.sel && unit(bt.sel);
    const foeOpts = s ? `<option value="">not in melee</option>` + bt.units.filter((u) => u.id !== s.id && u.zone === s.zone).map((u) => `<option value="${esc(u.id)}" ${s.foe === u.id ? "selected" : ""}>${esc(u.name)}</option>`).join("") : "";
    const zoneOpts = s ? bt.zones.map((z, i) => `<option value="${i}" ${s.zone === i ? "selected" : ""}>${esc(z.name)}</option>`).join("") + `<option value="${OFF}" ${s.zone === OFF ? "selected" : ""}>Off the cards (Horizon)</option>` : "";
    const panel = s ? `<div class="box bt-panel"><h2 class="hd">${esc(s.name)} <small>${s.side === "pc" ? "#Player" : "#Nonplayer"}</small></h2>
        <div class="row"><span class="sm" style="width:80px">Name</span><input class="line-in" data-bu="name" value="${esc(s.name)}" aria-label="Name"></div>
        <div class="row"><span class="sm" style="width:80px">Zone</span><select data-bu="zone">${zoneOpts}</select></div>
        <div class="row"><span class="sm" style="width:80px">Melee with</span><select data-bu="foe">${foeOpts}</select></div>
        <div class="row"><span class="sm" style="width:80px">Wounds</span><button class="btn small ghost" data-x="bt-w" data-d="-1">−</button><b>${s.wounds} / ${s.max}</b><button class="btn small ghost" data-x="bt-w" data-d="1">＋</button>
          <span class="sm" style="margin-left:10px">boxes</span><input class="line-in num" type="number" min="1" max="12" data-bu="max" value="${esc(s.max)}" aria-label="Wound boxes"></div>
        <div class="sm">Ranges from ${esc(s.name)} show on every other token.</div>
        <div class="row"><button class="btn small ghost" data-x="bt-del">Remove token</button><button class="btn small ghost" data-x="bt-sel" data-id="${esc(s.id)}">Done</button></div></div>` : "";
    const sayIt = bt.zones.map((z, i) => {
      const us = bt.units.filter((u) => u.zone === i);
      if (!us.length) return `${z.name}: empty.`;
      const pairs = meleeLinks(us).map(([a, b]) => `${a.name} and ${b.name} are locked in melee`);
      const paired = new Set(meleeLinks(us).flat().map((u) => u.id));
      const loose = us.filter((u) => !paired.has(u.id)).map((u) => u.name);
      return `${z.name}${z.cover ? " (" + COVER[z.cover].toLowerCase() + ")" : ""}: ${[...pairs, loose.length ? loose.join(", ") + (loose.length > 1 ? " stand free" : " stands free") : ""].filter(Boolean).join("; ")}.`;
    }).join(" ") + (off.length ? ` Off the cards: ${off.map((u) => u.name).join(", ")}.` : "");
    return `<div class="battle">
      <div class="bt-head"><h1 class="title-big">THE FIGHT</h1>
        <div class="row bt-round"><span class="sc">Round</span><button class="btn small ghost" data-x="bt-round" data-d="-1" aria-label="Previous round">−</button><b class="rn">${bt.round}</b><button class="btn small ghost" data-x="bt-round" data-d="1" aria-label="Next round">＋</button>
          <button class="btn small" data-x="bt-endround" style="margin-left:14px" title="Warnings the #Players didn't stop land, then every Clock fills 1 segment">End the round</button></div></div>
      <div class="note sm">Each round: 1) the Oracle warns what every enemy is about to do, 2) the #Players plan, 3) they act in any order, 4) every warning they didn't stop lands, 5) every Clock ticks.</div>
      ${bt.sample ? '<div class="note sm">A sample fight to show how it works. Clear the board to start your own.</div>' : ""}
      <div class="zones" style="--n:${bt.zones.length}">${zones}</div>
      <div class="offcards zone" data-zone="${OFF}"><span class="sc sm">Off the cards · Horizon</span><div class="zbody">${off.map(token).join("") || '<span class="sm">Drag a token here when it\'s beyond every zone.</span>'}</div></div>
      <div class="bt-tools">
        <div class="box"><h2 class="hd">ADD TO THE FIGHT</h2>
          <div class="row"><input id="btName" class="line-in grow" placeholder="Name" aria-label="New token name"><select id="btSide" aria-label="Side"><option value="pc">#Player</option><option value="npc">#Nonplayer</option></select><button class="btn small" data-x="bt-add">＋ Token</button></div>
          <div class="row"><button class="btn small ghost" data-x="bt-mine">＋ My second-edition characters</button><button class="btn small ghost" data-x="bt-zone" ${bt.zones.length >= 4 ? "disabled" : ""}>＋ Zone</button><button class="btn small ghost" data-x="bt-clear">Clear the board</button></div>
          <div class="sm">Drag tokens between zones, or tap one and pick its zone. Drop a token on another in the same zone to lock them in melee.</div></div>
        ${panel || `<div class="box"><h2 class="hd">RANGES BY ZONE</h2>
          <div class="legend"><span class="rng r-touch">Touch</span> locked in melee, ranged Average <span class="rng r-near">Step/Room</span> same zone, ranged Easy <span class="rng r-field">Field</span> the next zone, ranged Average <span class="rng r-far">Horizon</span> farther or off the cards, ranged Hard</div>
          <div class="sm">Tap a token to see its range to everyone else. Moving one zone takes your Move Maneuver. Leaving melee also takes it, and the foe you leave can still land its warned attack on you unless you Break Away. Trade your Action for a second Move to go two zones.</div></div>`}
        <div class="box"><h2 class="hd">READ IT OUT</h2><div class="sm">Before the #Players plan, the Oracle reads the zones out loud, then gives every enemy's warning:</div><p class="sayit">${esc(sayIt)}</p></div>
        <div class="box"><h2 class="hd">CLOCKS</h2>
          ${bt.clocks.map((k, i) => `<div class="row clock">${clockSvg(k)}<div class="grow"><input class="line-in" data-bk="${i}" value="${esc(k.name)}" aria-label="Clock name"><div class="sm">${k.filled} of ${k.size}${k.filled >= k.size ? " · it happens now" : ""}</div></div><button class="btn small ghost" data-x="bt-ck" data-i="${i}" data-d="-1" aria-label="Empty 1 segment">−</button><button class="btn small ghost" data-x="bt-ck" data-i="${i}" data-d="1" aria-label="Fill 1 segment">＋</button><button class="btn small ghost" data-x="bt-delck" data-i="${i}" aria-label="Remove Clock">✕</button></div>`).join("") || '<div class="sm">No Clocks yet.</div>'}
          <div class="row"><input id="btClockName" class="line-in grow" placeholder="What happens when it fills" aria-label="New Clock"><select id="btClockSize" aria-label="Segments"><option>2</option><option selected>4</option><option>6</option><option>8</option></select><button class="btn small" data-x="bt-addck">＋ Clock</button></div>
          <div class="sm">Every Clock fills 1 segment at the end of each round. 2 Threat fills 1 more, a Despair 2. A #Player's Action against it empties 1 on a success. When it fills, it happens.</div></div>
      </div></div>`;
  }
  function btChange() { bt.sample = false; saveBt(); H().rerender(); }
  function moveTo(u, zone) {
    if (!u) return;
    if (u.zone !== zone) { const f = u.foe && unit(u.foe); if (f && f.foe === u.id) f.foe = ""; u.foe = ""; }
    u.zone = zone;
  }
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-x^='bt-']");
    if (!t) return;
    const x = t.dataset.x;
    const s = bt.sel && unit(bt.sel);
    switch (x) {
      case "bt-sel": { const id = t.dataset.id; bt.sel = bt.sel === id ? "" : id; saveBt(); H().rerender(); return; }
      case "bt-round": bt.round = Math.max(1, bt.round + +t.dataset.d); break;
      case "bt-endround": bt.round++; bt.clocks.forEach((k) => { k.filled = Math.min(k.size, k.filled + 1); }); break;
      case "bt-ck": { const k = bt.clocks[+t.dataset.i]; if (k) k.filled = Math.max(0, Math.min(k.size, k.filled + +t.dataset.d)); break; }
      case "bt-delck": bt.clocks.splice(+t.dataset.i, 1); break;
      case "bt-addck": {
        const n = document.getElementById("btClockName"), sz = document.getElementById("btClockSize");
        bt.clocks.push({ name: (n && n.value.trim()) || "Something happens", size: +(sz && sz.value) || 4, filled: 0 });
        break;
      }
      case "bt-cover": { const z = bt.zones[+t.dataset.i]; z.cover = z.cover === "" ? "partial" : z.cover === "partial" ? "full" : ""; break; }
      case "bt-zone": if (bt.zones.length < 4) bt.zones.push({ name: "Zone " + (bt.zones.length + 1), cover: "" }); break;
      case "bt-delzone": {
        const i = +t.dataset.i;
        if (bt.zones.length <= 1) return;
        bt.zones.splice(i, 1);
        bt.units.forEach((u) => { if (u.zone === i) moveTo(u, OFF); else if (u.zone !== OFF && u.zone > i) u.zone--; });
        break;
      }
      case "bt-add": {
        const n = document.getElementById("btName"), sd = document.getElementById("btSide");
        const name = (n && n.value.trim()) || (sd.value === "pc" ? "Hero" : "Foe");
        bt.units.push({ id: "u" + Date.now().toString(36) + Math.floor(Math.random() * 1e4), name, side: sd.value, zone: 0, foe: "", wounds: 0, max: sd.value === "pc" ? 4 : 2 });
        break;
      }
      case "bt-mine": {
        const all = H().chars();
        Object.values(all).forEach((c) => { if (!bt.units.some((u) => u.cid === c.id)) bt.units.push({ id: "u" + c.id, cid: c.id, name: c.name || "Warrior", side: "pc", zone: 0, foe: "", wounds: (c.wounds || []).filter((w) => w.on).length, max: 4 }); });
        break;
      }
      case "bt-clear": bt = { round: 1, first: "", sel: "", zones: [{ name: "Zone 1", cover: "" }, { name: "Zone 2", cover: "" }], units: [], clocks: [] }; break;
      case "bt-w": if (s) s.wounds = Math.max(0, Math.min(s.max, s.wounds + +t.dataset.d)); break;
      case "bt-del": if (s) { bt.units.forEach((u) => { if (u.foe === s.id) u.foe = ""; }); bt.units = bt.units.filter((u) => u !== s); bt.sel = ""; } break;
      default: return;
    }
    btChange();
  });
  document.addEventListener("keydown", (e) => {
    const t = e.target.closest && e.target.closest(".tok");
    if (t && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); t.click(); }
  });
  document.addEventListener("change", (e) => {
    const t = e.target;
    if (t.dataset.bz != null) { bt.zones[+t.dataset.bz].name = t.value || "Zone"; return btChange(); }
    if (t.dataset.bk != null) { const k = bt.clocks[+t.dataset.bk]; if (k) k.name = t.value || "Clock"; return btChange(); }
    const k = t.dataset.bu;
    if (!k) return;
    const s = bt.sel && unit(bt.sel);
    if (!s) return;
    if (k === "zone") moveTo(s, +t.value);
    else if (k === "foe") {
      const old = s.foe && unit(s.foe); if (old && old.foe === s.id) old.foe = "";
      s.foe = t.value; const f = unit(t.value); if (f) { const prev = f.foe && unit(f.foe); if (prev && prev.foe === f.id) prev.foe = ""; f.foe = s.id; }
    } else if (k === "max") { s.max = Math.max(1, Math.min(12, +t.value || 1)); s.wounds = Math.min(s.wounds, s.max); }
    else s[k] = t.value;
    btChange();
  });
  // Drag and drop between zones, and onto another token to start melee.
  document.addEventListener("dragstart", (e) => {
    const t = e.target.closest && e.target.closest(".tok");
    if (!t) return;
    e.dataTransfer.setData("text/plain", t.dataset.id);
    e.dataTransfer.effectAllowed = "move";
    t.classList.add("dragging");
  });
  document.addEventListener("dragend", (e) => { const t = e.target.closest && e.target.closest(".tok"); if (t) t.classList.remove("dragging"); });
  document.addEventListener("dragover", (e) => {
    const z = e.target.closest && e.target.closest(".zone");
    if (!z) return;
    e.preventDefault();
    document.querySelectorAll(".zone.over").forEach((x) => x !== z && x.classList.remove("over"));
    z.classList.add("over");
  });
  document.addEventListener("dragleave", (e) => { const z = e.target.closest && e.target.closest(".zone"); if (z && !z.contains(e.relatedTarget)) z.classList.remove("over"); });
  document.addEventListener("drop", (e) => {
    const z = e.target.closest && e.target.closest(".zone");
    if (!z) return;
    e.preventDefault();
    const u = unit(e.dataTransfer.getData("text/plain"));
    if (!u) return;
    const zone = +z.dataset.zone;
    moveTo(u, zone);
    const onto = e.target.closest(".tok");
    const v = onto && unit(onto.dataset.id);
    if (v && v !== u && v.zone === zone && zone !== OFF) {
      const vf = v.foe && unit(v.foe); if (vf && vf.foe === v.id) vf.foe = "";
      u.foe = v.id; v.foe = u.id;
    }
    btChange();
  });

  window.BH2EX = { ensure, sheetSections, drawLibrary, drawBattle };
})();
