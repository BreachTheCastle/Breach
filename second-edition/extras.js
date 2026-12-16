/* Brightheart second edition: everything the current site has that the first preview left out.
   Library (classes, Paths, Domains, items, Talents, Drives, Flaws, Bonds, Struggles, Group, tags, tables),
   the restored sheet sections (Advancements, inventory and starting gear, Domain cards, Talents, Drive, Flaws,
   Origins, Relationships, Bonds, Struggle, Trackers) and the hex battle map.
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
    { from: 1, opts: [["+1 to any Stat (max 4)", 2, "appr"], ["Gain a Path (and its Starting Move)", 2, "path"], ["Advance a Path: gain one more Move from a Path you have", 4, "pathmove"], ["Reveal a Struggle", 1], ["Gain a Domain Card", 3, "domain"], ["Change your Class", 0]] },
    { from: 5, opts: [["+1 to any Stat (max 4)", 1, "appr"], ["Gain a Path (and its Starting Move)", 1, "path"], ["Advance a Path: gain one more Move from a Path you have", 10, "pathmove"], ["Obtain a magic item (Fine or lower, or one made with your Oracle)", 0], ["Add 2 training ranks", 2, "train"], ["Gain a Domain Card", 2, "domain"], ["Gain a Talent", 1, "talent"]] },
    { from: 10, opts: [["+1 to your Key Stat (max 5)", 1, "appr"], ["Gain a Path (and its Starting Move)", 1, "path"], ["Advance a Path: gain one more Move from a Path you have", 4, "pathmove"], ["Obtain an Artifact (one available, or made with your Oracle)", 1], ["Add 2 training ranks", 2, "train"], ["Gain a Domain Card", 2, "domain"], ["Gain a Talent", 1, "talent"]] }
  ];
  function ensure(c) {
    if (!c || c._x) return c;
    const d = {
      adv: {}, talents: [], drivePick: "", quirks: [], origins: { community: "", background: "" }, pronouns: "", look: "",
      relationships: [{ name: "", text: "", depth: 0 }], bonds: [], struggle: { name: "", details: "", reward: "" }, domainCards: [],
      inv: { primary: "", secondary: "", armor: "", carrier: "", coin: 0, pack: [] }, trackers: []
    };
    for (const k in d) if (c[k] == null) c[k] = d[k];
    if (!c.pathMoves || typeof c.pathMoves !== "object") c.pathMoves = {};
    // Advance a Path was added as the third row of every Advancement group, so older saves move their boxes down one.
    if ((c.advV || 1) < 2) {
      const moved = {};
      Object.keys(c.adv).forEach((k) => { const [f, i] = k.split("-").map(Number); moved[f + "-" + (i >= 2 ? i + 1 : i)] = c.adv[k]; });
      c.adv = moved; c.advV = 2;
    }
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
    const pathMovesAllowed = advCount(c, "pathmove");
    const pathMovesTaken = Object.keys(c.pathMoves).filter((k) => c.pathMoves[k] && c.paths.includes(k.split("|")[0])).length;
    const paths = c.paths.slice(0, 4).map((p, i) => {
      const P = byName(ref.paths, p);
      const mv = P ? (P.moves || []).map((m, j) => {
        if (j === 0) return `<div class="mv"><span class="sc sm">Starting Move</span> <b>${esc(m.name)}</b> ${badge(m.text)}${rd(m.text, 3)}</div>`;
        const k = p + "|" + m.name;
        const on = !!c.pathMoves[k];
        const full = !on && pathMovesTaken >= pathMovesAllowed;
        return `<label class="pick mv ${full ? "locked" : ""}"><span class="row"><input type="checkbox" data-x="pathmove" data-k="${esc(k)}" ${on ? "checked" : ""} ${full ? "disabled" : ""} aria-label="Take ${esc(m.name)}"><b>${esc(m.name)}</b> ${badge(m.text)}</span>${rd(m.text, 3)}</label>`;
      }).join("") : "";
      const taken = P ? (P.moves || []).slice(1).filter((m) => c.pathMoves[p + "|" + m.name]).length : 0;
      return `<div class="row" style="${i < Math.max(pathsOwned, c.paths.filter(Boolean).length) || p ? "" : "opacity:.5"}"><select data-f="paths.${i}" class="grow" aria-label="Path ${i + 1}">${opts(pathNames, p, "Path " + (i + 1) + "…")}</select></div>
        ${P ? `<details class="mini"><summary>${esc(P.tagline || "")} · ${1 + taken} of ${(P.moves || []).length} Moves</summary>${mv}</details>` : ""}`;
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
        <div class="sm">Gain Paths from Advancements and the Broaden Your Training Struggle reward. The limit is 4. A new Path gives its Starting Move. Each <i>Advance a Path</i> box lets you tick one more Move from a Path you have: <b>${pathMovesTaken} of ${pathMovesAllowed}</b> taken. Path Moves still use v1.86 wording; read them with the Library guide.</div></div>`,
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
      case "pathmove": { const k = t.dataset.k; if (c.pathMoves[k]) delete c.pathMoves[k]; else c.pathMoves[k] = true; break; }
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

  // ------------------------------------------------------------ Battle: hex map
  const BT_KEY = "bh-2e-battle";
  const OFF = ""; // a token with no hex is off the map: #Horizon, no line of fire
  // What a shared edge between two hexes lets through.
  const EDGE = {
    open: { name: "Open", move: 1, shot: "clear", tip: "Open: move and shoot freely." },
    door: { name: "Doorway", move: 1, shot: "setback", tip: "Doorway: move through; a shot through it adds 1 Setback die." },
    window: { name: "Window or rail", move: 2, shot: "clear", tip: "Window or rail: shoot through freely; climbing through takes both Maneuvers." },
    thin: { name: "Thin wall", move: 0, shot: "pierce", tip: "Thin wall: no moving through; only an attack that can punch through it hits across, with 2 Setback dice." },
    wall: { name: "Wall", move: 0, shot: "none", tip: "Wall: nothing passes." }
  };
  const EDGE_ORDER = ["open", "door", "window", "thin", "wall"];
  const COVER = { "": "Open ground", partial: "Partial cover", full: "Full cover" };
  const GROUND = { "": "Easy ground", rough: "Rough ground" };
  const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
  const HR = 64; // hex radius in svg units (flat-top)
  const S3 = Math.sqrt(3);

  function sampleMap() {
    return {
      v: 2, round: 1, sel: "", mode: "play", selHex: "", sample: true,
      hexes: [
        { id: "h1", q: 0, r: 0, name: "The Bridge", cover: "", ground: "", note: "" },
        { id: "h2", q: 1, r: -1, name: "The Riverbank", cover: "partial", ground: "rough", note: "Reeds and mud" },
        { id: "h3", q: 1, r: 0, name: "The Tower", cover: "full", ground: "", note: "" },
        { id: "h4", q: -1, r: 0, name: "The Ridge", cover: "partial", ground: "", note: "" },
        { id: "h5", q: 2, r: -1, name: "Tower Top", cover: "partial", ground: "", note: "" }
      ],
      edges: { "h1|h3": "door", "h2|h3": "thin", "h3|h5": "wall" },
      links: [{ a: "h3", b: "h5", name: "Stairs" }],
      units: [
        { id: "u1", name: "Warrior", side: "pc", hex: "h1", foe: "u2", wounds: 0, max: 4 },
        { id: "u2", name: "Bandit", side: "npc", hex: "h1", foe: "u1", wounds: 0, max: 2 },
        { id: "u3", name: "Archer", side: "npc", hex: "h5", foe: "", wounds: 0, max: 2 },
        { id: "u4", name: "Weaver", side: "pc", hex: "h2", foe: "", wounds: 0, max: 4 },
        { id: "u5", name: "Sniper", side: "npc", hex: "h4", foe: "", wounds: 0, max: 2 }
      ],
      clocks: [{ name: "The bridge gives way", size: 4, filled: 1 }]
    };
  }
  const PRESETS = {
    three: () => ({ hexes: [
      { id: "h1", q: 0, r: 0, name: "The Field", cover: "", ground: "", note: "" },
      { id: "h2", q: 1, r: -1, name: "The Woods", cover: "partial", ground: "rough", note: "" },
      { id: "h3", q: 1, r: 0, name: "The Ruins", cover: "partial", ground: "", note: "" }], edges: {}, links: [] }),
    tavern: () => ({ hexes: [
      { id: "h1", q: 0, r: 0, name: "Common Room", cover: "partial", ground: "", note: "Tables to flip" },
      { id: "h2", q: 1, r: -1, name: "The Bar", cover: "partial", ground: "", note: "" },
      { id: "h3", q: 1, r: 0, name: "Kitchen", cover: "", ground: "", note: "" },
      { id: "h4", q: -1, r: 0, name: "Front Door", cover: "", ground: "", note: "" },
      { id: "h5", q: -2, r: 1, name: "The Street", cover: "", ground: "", note: "" },
      { id: "h6", q: 0, r: -1, name: "Stairs", cover: "", ground: "", note: "" },
      { id: "h7", q: 3, r: -2, name: "Upstairs Hall", cover: "", ground: "", note: "" },
      { id: "h8", q: 3, r: 0, name: "Cellar", cover: "", ground: "", note: "Dark" }],
      edges: { "h2|h3": "door", "h1|h3": "wall", "h1|h4": "door", "h4|h5": "door", "h1|h5": "window", "h3|h6": "wall", "h2|h6": "wall", "h4|h6": "wall" },
      links: [{ a: "h6", b: "h7", name: "Stairs up" }, { a: "h3", b: "h8", name: "Trapdoor" }] }),
    blank: () => ({ hexes: [{ id: "h1", q: 0, r: 0, name: "Area 1", cover: "", ground: "", note: "" }], edges: {}, links: [] })
  };
  // Old saves used a row of zone cards; turn each into a hex in a row.
  function upgrade(old) {
    if (!old) return sampleMap();
    if (old.v === 2) return old;
    const zones = Array.isArray(old.zones) && old.zones.length ? old.zones : [{ name: "Area 1", cover: "" }];
    const hexes = zones.map((z, i) => ({ id: "h" + (i + 1), q: i, r: 0, name: z.name || "Area " + (i + 1), cover: z.cover || "", ground: "", note: "" }));
    const units = (old.units || []).map((u) => ({ id: u.id, cid: u.cid, name: u.name, side: u.side, foe: u.foe || "", wounds: u.wounds || 0, max: u.max || 4, hex: u.zone === 99 || !hexes[u.zone] ? OFF : hexes[u.zone].id }));
    return { v: 2, round: old.round || 1, sel: "", mode: "play", selHex: "", hexes, edges: {}, links: [], units, clocks: Array.isArray(old.clocks) ? old.clocks : [], sample: !!old.sample };
  }
  let bt = upgrade(load(BT_KEY, null));
  ["hexes", "units", "clocks", "links"].forEach((k) => { if (!Array.isArray(bt[k])) bt[k] = []; });
  if (!bt.edges || typeof bt.edges !== "object") bt.edges = {};
  const saveBt = () => store(BT_KEY, bt);
  // SVG elements: read data- attributes directly (dataset is not everywhere on SVG).
  const da = (el, k) => el.getAttribute("data-" + k);

  // ---------------- geometry
  const hexById = (id) => bt.hexes.find((h) => h.id === id);
  const hexAt = (q, r) => bt.hexes.find((h) => h.q === q && h.r === r);
  const center = (q, r) => [HR * 1.5 * q, HR * S3 * (r + q / 2)];
  const corners = (q, r, rad = HR) => { const [x, y] = center(q, r); return [0, 1, 2, 3, 4, 5].map((i) => [x + rad * Math.cos(Math.PI / 3 * i), y + rad * Math.sin(Math.PI / 3 * i)]); };
  const hexDist = (a, b) => (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.q + a.r - b.q - b.r)) / 2;
  const adjacent = (a, b) => hexDist(a, b) === 1;
  const ekey = (a, b) => (a < b ? a + "|" + b : b + "|" + a);
  const edgeType = (a, b) => bt.edges[ekey(a, b)] || "open";
  function sharedEdge(a, b) {
    const ca = corners(a.q, a.r), cb = corners(b.q, b.r);
    const same = ca.filter((p) => cb.some((o) => Math.abs(o[0] - p[0]) < 0.5 && Math.abs(o[1] - p[1]) < 0.5));
    return same.length === 2 ? same : null;
  }
  function cubeRound(x, z) {
    let y = -x - z, rx = Math.round(x), ry = Math.round(y), rz = Math.round(z);
    const dx = Math.abs(rx - x), dy = Math.abs(ry - y), dz = Math.abs(rz - z);
    if (dx > dy && dx > dz) rx = -ry - rz; else if (dy <= dz) rz = -rx - ry;
    return [rx, rz];
  }
  function hexLine(a, b, nudge) {
    const n = hexDist(a, b), out = [];
    for (let i = 0; i <= n; i++) {
      const t = n === 0 ? 0 : i / n;
      out.push(cubeRound(a.q + nudge + (b.q - a.q) * t, a.r + nudge + (b.r - a.r) * t));
    }
    return out;
  }
  // Line of fire from hex a to hex b: the straight line of hexes between them.
  // Returns { ok, setback, pierce } where ok false means no line of fire at all.
  function lineOfFire(a, b) {
    if (a.id === b.id) return { ok: true, setback: 0, pierce: false };
    let best = null;
    for (const nudge of [1e-6, -1e-6]) {
      const line = hexLine(a, b, nudge);
      let ok = true, setback = 0, pierce = false;
      for (let i = 1; i < line.length && ok; i++) {
        const h0 = hexAt(line[i - 1][0], line[i - 1][1]), h1 = hexAt(line[i][0], line[i][1]);
        if (!h0 || !h1) { ok = false; break; }
        const s = EDGE[edgeType(h0.id, h1.id)].shot;
        if (s === "none") ok = false;
        else if (s === "setback") setback += 1;
        else if (s === "pierce") { pierce = true; setback += 2; }
        if (ok && h1.id !== b.id && h1.cover === "full") ok = false;
      }
      const res = { ok, setback, pierce };
      if (ok && (!best || !best.ok || (best.pierce && !pierce) || (best.pierce === pierce && setback < best.setback))) best = res;
      if (!best) best = res;
    }
    return best;
  }
  // Maneuvers it takes to walk from hex a to hex b (Infinity if there's no way).
  function moveCost(a, b) {
    const dist = {}; bt.hexes.forEach((h) => { dist[h.id] = Infinity; });
    dist[a.id] = 0;
    const todo = new Set(bt.hexes.map((h) => h.id));
    while (todo.size) {
      let cur = null; todo.forEach((id) => { if (cur === null || dist[id] < dist[cur]) cur = id; });
      if (dist[cur] === Infinity) break;
      todo.delete(cur);
      const h = hexById(cur);
      const step = (nb, cost) => { if (!todo.has(nb.id)) return; const c = dist[cur] + cost + (nb.ground === "rough" ? 1 : 0); if (c < dist[nb.id]) dist[nb.id] = c; };
      DIRS.forEach(([dq, dr]) => { const nb = hexAt(h.q + dq, h.r + dr); if (nb) { const m = EDGE[edgeType(h.id, nb.id)].move; if (m) step(nb, m); } });
      bt.links.forEach((l) => { if (l.a === cur && hexById(l.b)) step(hexById(l.b), 1); if (l.b === cur && hexById(l.a)) step(hexById(l.a), 1); });
    }
    return dist[b.id];
  }
  const RANGE_NAME = ["Step/Room", "Field", "Horizon"];
  const RANGED_DIFF = ["Easy", "Average", "Hard", "Daunting"];
  // Everything the table needs about b as seen from a.
  function rangeInfo(a, b) {
    if (!a || !b) return null;
    if (a.foe === b.id || b.foe === a.id) return { label: "Touch", cls: "r-touch", diff: "Average", note: "engaged" };
    const ha = hexById(a.hex), hb = hexById(b.hex);
    if (!ha || !hb) return { label: "Horizon", cls: "r-far", diff: "", note: "off the map, no line of fire" };
    const d = hexDist(ha, hb);
    const lof = lineOfFire(ha, hb);
    if (d > 0 && hb.cover === "full") lof.ok = false; // full cover stops ranged attacks into it
    const moves = moveCost(ha, hb);
    const label = d === 0 ? "Step/Room" : d === 1 ? "Field" : "Horizon";
    const cls = d === 0 ? "r-near" : d === 1 ? "r-field" : "r-far";
    const bits = [];
    if (!lof.ok) bits.push("no line of fire");
    else bits.push("ranged " + RANGED_DIFF[Math.min(3, d)] + (lof.setback ? ` +${lof.setback} Setback` : "") + (lof.pierce ? ", only if it can punch through" : ""));
    if (d > 0) bits.push(moves === Infinity ? "no way to walk there" : moves === 1 ? "1 Move" : moves + " Moves");
    if (hb.cover && d > 0) bits.push(COVER[hb.cover].toLowerCase());
    return { label, cls: lof.ok ? cls : cls + " r-blocked", diff: lof.ok ? RANGED_DIFF[Math.min(3, d)] : "", note: bits.join(", ") };
  }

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
  const pts = (arr) => arr.map((p) => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" ");

  // A token drawn inside the map.
  function svgToken(u, x, y) {
    const sel = bt.sel === u.id;
    const info = bt.sel && !sel ? rangeInfo(unit(bt.sel), u) : null;
    const pips = Array.from({ length: Math.min(8, u.max || 4) }, (_, i) => `<rect x="${(i - Math.min(8, u.max || 4) / 2) * 7 + 1}" y="19" width="5" height="5" class="${i < u.wounds ? "on" : ""}"/>`).join("");
    return `<g class="mtok ${u.side} ${sel ? "sel" : ""}" transform="translate(${x.toFixed(1)},${y.toFixed(1)})" data-x="bt-sel" data-id="${esc(u.id)}" data-tok="${esc(u.id)}" tabindex="0" role="button" aria-label="${esc(u.name)}${info ? ", " + info.label + ", " + esc(info.note) : ""}">
      <title>${esc(u.name)}${info ? " · " + info.label + " · " + esc(info.note) : ""}</title>
      <circle r="16" class="rim"/><circle r="12" class="face"/><text y="5" text-anchor="middle">${esc(initials(u.name))}</text><g class="pips">${pips}</g>
      ${info ? `<g class="mrng ${info.cls}"><rect x="-22" y="-31" width="44" height="13" rx="2"/><text y="-21" text-anchor="middle">${info.label === "Step/Room" ? "Room" : info.label}</text></g>` : ""}</g>`;
  }
  function tokenSpots(n) {
    if (n <= 1) return [[0, 8]];
    const out = []; const per = n <= 4 ? n : Math.ceil(n / 2);
    for (let i = 0; i < n; i++) { const row = n <= 4 ? 0 : Math.floor(i / per); const k = n <= 4 ? i : i % per; const cnt = n <= 4 ? n : (row === 0 ? per : n - per); out.push([(k - (cnt - 1) / 2) * 34, (n <= 4 ? 10 : row === 0 ? -4 : 32)]); }
    return out;
  }
  function drawMap() {
    const build = bt.mode === "build";
    const ghosts = [];
    if (build) {
      const seen = new Set(bt.hexes.map((h) => h.q + "," + h.r));
      bt.hexes.forEach((h) => DIRS.forEach(([dq, dr]) => { const k = (h.q + dq) + "," + (h.r + dr); if (!seen.has(k)) { seen.add(k); ghosts.push([h.q + dq, h.r + dr]); } }));
      if (!bt.hexes.length) ghosts.push([0, 0]);
    }
    const all = bt.hexes.map((h) => [h.q, h.r]).concat(ghosts);
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    all.forEach(([q, r]) => { const [x, y] = center(q, r); minX = Math.min(minX, x - HR); maxX = Math.max(maxX, x + HR); minY = Math.min(minY, y - HR); maxY = Math.max(maxY, y + HR); });
    if (!all.length) { minX = -HR; minY = -HR; maxX = HR; maxY = HR; }
    const pad = 26, vb = [minX - pad, minY - pad - 10, maxX - minX + 2 * pad, maxY - minY + 2 * pad + 10];
    const sel = bt.sel && unit(bt.sel);
    const selHex = sel && hexById(sel.hex);
    const hexes = bt.hexes.map((h) => {
      const [x, y] = center(h.q, h.r);
      let reach = "";
      if (selHex && h.id !== selHex.id) { const l = lineOfFire(selHex, h); reach = l.ok ? (l.pierce ? " pierce" : "") : " dark"; }
      const isSel = build && bt.selHex === h.id;
      return `<g class="hex c-${h.cover || "open"} g-${h.ground || "easy"}${isSel ? " hsel" : ""}${reach}${selHex && selHex.id === h.id ? " here" : ""}" data-hex="${esc(h.id)}" ${build ? `data-x="bt-hex" data-id="${esc(h.id)}"` : ""}>
        <polygon points="${pts(corners(h.q, h.r))}" class="hfill"/><polygon points="${pts(corners(h.q, h.r, HR - 7))}" class="hinner"/>
        <text x="${x.toFixed(1)}" y="${(y - HR * 0.52).toFixed(1)}" text-anchor="middle" class="hname">${esc(h.name.length > 16 ? h.name.slice(0, 15) + "…" : h.name)}</text>
        ${h.cover || h.ground ? `<text x="${x.toFixed(1)}" y="${(y - HR * 0.52 + 14).toFixed(1)}" text-anchor="middle" class="htag">${[h.cover ? COVER[h.cover] : "", h.ground ? "rough" : ""].filter(Boolean).join(" · ")}</text>` : ""}
        <title>${esc(h.name)}${h.note ? ": " + esc(h.note) : ""}</title></g>`;
    }).join("");
    const ghostSvg = ghosts.map(([q, r]) => `<g class="hghost" data-x="bt-addhex" data-q="${q}" data-r="${r}" role="button" aria-label="Add a hex here"><polygon points="${pts(corners(q, r, HR - 4))}"/><text x="${center(q, r)[0].toFixed(1)}" y="${(center(q, r)[1] + 6).toFixed(1)}" text-anchor="middle">＋</text></g>`).join("");
    // Edges between placed neighbours.
    const edges = [];
    bt.hexes.forEach((a) => DIRS.slice(0, 3).forEach(([dq, dr]) => {
      const b = hexAt(a.q + dq, a.r + dr); if (!b) return;
      const e = sharedEdge(a, b); if (!e) return;
      const t = edgeType(a.id, b.id);
      const [p, q2] = e;
      const line = `<line x1="${p[0].toFixed(1)}" y1="${p[1].toFixed(1)}" x2="${q2[0].toFixed(1)}" y2="${q2[1].toFixed(1)}" class="edge e-${t}"/>`;
      let door = "";
      if (t === "door") { const mx = (p[0] + q2[0]) / 2, my = (p[1] + q2[1]) / 2; door = `<circle cx="${mx.toFixed(1)}" cy="${my.toFixed(1)}" r="5" class="edge-door"/>`; }
      edges.push(`<g class="edgeg" ${build ? `data-x="bt-edge" data-a="${esc(a.id)}" data-b="${esc(b.id)}" role="button" aria-label="${esc(a.name)} to ${esc(b.name)}: ${EDGE[t].name}. Tap to change."` : ""}>${line}${door}${build ? `<line x1="${p[0].toFixed(1)}" y1="${p[1].toFixed(1)}" x2="${q2[0].toFixed(1)}" y2="${q2[1].toFixed(1)}" class="edge-hit"/>` : ""}<title>${esc(a.name)} to ${esc(b.name)}: ${EDGE[t].tip}</title></g>`);
    }));
    const links = bt.links.map((l, i) => {
      const a = hexById(l.a), b = hexById(l.b); if (!a || !b) return "";
      const [x1, y1] = center(a.q, a.r), [x2, y2] = center(b.q, b.r);
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2 - Math.min(60, Math.hypot(x2 - x1, y2 - y1) / 4);
      return `<g class="link"><path d="M${x1.toFixed(1)} ${(y1 + 30).toFixed(1)} Q${mx.toFixed(1)} ${my.toFixed(1)} ${x2.toFixed(1)} ${(y2 + 30).toFixed(1)}"/><text x="${mx.toFixed(1)}" y="${(my + 18).toFixed(1)}" text-anchor="middle">${esc(l.name || "Link")}</text><title>${esc(l.name || "Link")}: ${esc(a.name)} to ${esc(b.name)}, 1 Move, no line of fire</title></g>`;
    }).join("");
    const toks = bt.hexes.map((h) => {
      const us = bt.units.filter((u) => u.hex === h.id);
      const [x, y] = center(h.q, h.r);
      const spots = tokenSpots(us.length);
      const melee = us.filter((u) => u.foe && unit(u.foe) && unit(u.foe).hex === h.id && u.id < u.foe).map((u) => {
        const i = us.indexOf(u), j = us.indexOf(unit(u.foe));
        return `<line class="mline" x1="${(x + spots[i][0]).toFixed(1)}" y1="${(y + spots[i][1]).toFixed(1)}" x2="${(x + spots[j][0]).toFixed(1)}" y2="${(y + spots[j][1]).toFixed(1)}"/>`;
      }).join("");
      return melee + us.map((u, i) => svgToken(u, x + spots[i][0], y + spots[i][1])).join("");
    }).join("");
    return `<div class="hexmap ${build ? "building" : ""}"><svg viewBox="${vb.map((v) => v.toFixed(1)).join(" ")}" role="group" aria-label="Battle map">
      <defs><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" class="hatch"/></pattern></defs>
      ${ghostSvg}${hexes}${edges.join("")}${links}${toks}</svg></div>`;
  }
  function drawBattle() {
    const build = bt.mode === "build";
    const off = bt.units.filter((u) => !hexById(u.hex));
    const s = bt.sel && unit(bt.sel);
    const hexOpts = (cur) => bt.hexes.map((h) => `<option value="${esc(h.id)}" ${cur === h.id ? "selected" : ""}>${esc(h.name)}</option>`).join("");
    const foeOpts = s ? `<option value="">not in melee</option>` + bt.units.filter((u) => u.id !== s.id && u.hex === s.hex && hexById(s.hex)).map((u) => `<option value="${esc(u.id)}" ${s.foe === u.id ? "selected" : ""}>${esc(u.name)}</option>`).join("") : "";
    const rangeList = s ? bt.units.filter((u) => u.id !== s.id).map((u) => { const r = rangeInfo(s, u); return `<li><b>${esc(u.name)}</b> <span class="rng ${r.cls}">${r.label}</span> <span class="sm">${esc(r.note)}</span></li>`; }).join("") : "";
    const panel = s ? `<div class="box bt-panel"><h2 class="hd">${esc(s.name)} <small>${s.side === "pc" ? "#Player" : "#Nonplayer"}</small></h2>
        <div class="row"><span class="sm" style="width:80px">Name</span><input class="line-in" data-bu="name" value="${esc(s.name)}" aria-label="Name"></div>
        <div class="row"><span class="sm" style="width:80px">Hex</span><select data-bu="hex">${hexOpts(s.hex)}<option value="" ${hexById(s.hex) ? "" : "selected"}>Off the map (Horizon)</option></select></div>
        <div class="row"><span class="sm" style="width:80px">Melee with</span><select data-bu="foe">${foeOpts}</select></div>
        <div class="row"><span class="sm" style="width:80px">Wounds</span><button class="btn small ghost" data-x="bt-w" data-d="-1">−</button><b>${s.wounds} / ${s.max}</b><button class="btn small ghost" data-x="bt-w" data-d="1">＋</button>
          <span class="sm" style="margin-left:10px">boxes</span><input class="line-in num" type="number" min="1" max="12" data-bu="max" value="${esc(s.max)}" aria-label="Wound boxes"></div>
        <div class="sm">From ${esc(s.name)}:</div><ul class="rlist">${rangeList || '<li class="sm">Nobody else on the map.</li>'}</ul>
        <div class="sm">Tap a hex to move ${esc(s.name)} there.</div>
        <div class="row"><button class="btn small ghost" data-x="bt-del">Remove token</button><button class="btn small ghost" data-x="bt-sel" data-id="${esc(s.id)}">Done</button></div></div>` : "";
    const h = build && bt.selHex && hexById(bt.selHex);
    const hexPanel = h ? `<div class="box bt-panel"><h2 class="hd">HEX <small>${esc(h.name)}</small></h2>
        <div class="row"><span class="sm" style="width:80px">Name</span><input class="line-in grow" data-bh="name" value="${esc(h.name)}" aria-label="Hex name"></div>
        <div class="row"><span class="sm" style="width:80px">Cover</span><select data-bh="cover">${Object.keys(COVER).map((k) => `<option value="${k}" ${h.cover === k ? "selected" : ""}>${COVER[k]}</option>`).join("")}</select></div>
        <div class="row"><span class="sm" style="width:80px">Ground</span><select data-bh="ground">${Object.keys(GROUND).map((k) => `<option value="${k}" ${h.ground === k ? "selected" : ""}>${GROUND[k]}</option>`).join("")}</select></div>
        <div class="row"><span class="sm" style="width:80px">Notes</span><input class="line-in grow" data-bh="note" value="${esc(h.note || "")}" placeholder="what's here" aria-label="Hex notes"></div>
        <div class="sm">Connections from here:</div>
        <ul class="rlist">${bt.hexes.filter((o) => adjacent(o, h)).map((o) => `<li>${esc(o.name)}: <select data-be="${esc(ekey(h.id, o.id))}" aria-label="Edge to ${esc(o.name)}">${EDGE_ORDER.map((k) => `<option value="${k}" ${edgeType(h.id, o.id) === k ? "selected" : ""}>${EDGE[k].name}</option>`).join("")}</select></li>`).join("")}
          ${bt.links.map((l, i) => (l.a === h.id || l.b === h.id) && hexById(l.a) && hexById(l.b) ? `<li>${esc(l.name || "Link")} to ${esc(hexById(l.a === h.id ? l.b : l.a).name)} <button class="btn small ghost" data-x="bt-dellink" data-i="${i}" aria-label="Remove link">✕</button></li>` : "").join("")}</ul>
        <div class="row"><select id="btLinkTo" aria-label="Link to">${bt.hexes.filter((o) => o.id !== h.id).map((o) => `<option value="${esc(o.id)}">${esc(o.name)}</option>`).join("")}</select><input id="btLinkName" class="line-in grow" placeholder="Stairs, ladder, tunnel…" aria-label="Link name"><button class="btn small" data-x="bt-addlink">＋ Link</button></div>
        <div class="sm">A link joins two hexes that don't touch, like stairs or a trapdoor. Crossing it is 1 Move, and it gives no line of fire.</div>
        <div class="row"><button class="btn small ghost" data-x="bt-delhex">Remove this hex</button><button class="btn small ghost" data-x="bt-hex" data-id="${esc(h.id)}">Done</button></div></div>` : "";
    const sayIt = bt.hexes.map((hx) => {
      const us = bt.units.filter((u) => u.hex === hx.id);
      if (!us.length) return "";
      const done = new Set(); const parts = [];
      us.forEach((u) => { const f = u.foe && unit(u.foe); if (f && f.hex === hx.id && !done.has(u.id)) { done.add(u.id); done.add(f.id); parts.push(`${u.name} and ${f.name} are locked in melee`); } });
      const loose = us.filter((u) => !done.has(u.id)).map((u) => u.name);
      if (loose.length) parts.push(loose.join(", ") + (loose.length > 1 ? " stand free" : " stands free"));
      return `${hx.name}${hx.cover ? " (" + COVER[hx.cover].toLowerCase() + ")" : ""}: ${parts.join("; ")}.`;
    }).filter(Boolean).join(" ") + (off.length ? ` Off the map: ${off.map((u) => u.name).join(", ")}.` : "");
    const legend = `<div class="legend edge-legend">${EDGE_ORDER.map((k) => `<span class="row" style="gap:4px"><svg viewBox="0 0 30 12" width="30" height="12" aria-hidden="true"><line x1="2" y1="6" x2="28" y2="6" class="edge e-${k}"/>${k === "door" ? '<circle cx="15" cy="6" r="4" class="edge-door"/>' : ""}</svg>${EDGE[k].name}</span>`).join("")}</div>`;
    return `<div class="battle">
      <div class="bt-head"><h1 class="title-big">THE FIGHT</h1>
        <div class="row bt-round"><span class="sc">Round</span><button class="btn small ghost" data-x="bt-round" data-d="-1" aria-label="Previous round">−</button><b class="rn">${bt.round}</b><button class="btn small ghost" data-x="bt-round" data-d="1" aria-label="Next round">＋</button>
          <button class="btn small" data-x="bt-endround" style="margin-left:14px" title="Warnings the #Players didn't stop land, then every Clock fills 1 segment">End the round</button></div></div>
      <div class="row bt-modes" role="tablist" aria-label="Map mode"><button class="btn small ${build ? "ghost" : ""}" data-x="bt-mode" data-v="play" aria-pressed="${!build}">Play</button><button class="btn small ${build ? "" : "ghost"}" data-x="bt-mode" data-v="build" aria-pressed="${build}">Build the map</button>
        ${build ? `<span class="sm">Start from:</span><button class="btn small ghost" data-x="bt-preset" data-v="three">Three battlefields</button><button class="btn small ghost" data-x="bt-preset" data-v="tavern">Tavern</button><button class="btn small ghost" data-x="bt-preset" data-v="blank">One hex</button>` : ""}</div>
      <div class="note sm">${build ? "Tap ＋ to add a hex and tap a hex to name it and set its cover, ground and links. Tap the line between two hexes to change what it is: open, doorway, window, thin wall or wall." : "Each round: 1) the Oracle warns what every enemy is about to do, 2) the #Players plan, 3) they act in any order, 4) every warning they didn't stop lands, 5) every Clock ticks. Tap a token to see its ranges and line of fire, then tap a hex to move it."}</div>
      ${bt.sample ? '<div class="note sm">A sample fight to show how it works. Clear the board, or build your own map.</div>' : ""}
      ${drawMap()}
      ${legend}
      <div class="offcards"><span class="sc sm">Off the map · Horizon</span> ${off.map((u) => `<button class="btn small ghost ${bt.sel === u.id ? "on" : ""}" data-x="bt-sel" data-id="${esc(u.id)}">${esc(u.name)}</button>`).join("") || '<span class="sm">Tokens beyond every hex go here.</span>'}${s && hexById(s.hex) ? `<button class="btn small ghost" data-x="bt-offmap">Move ${esc(s.name)} off the map</button>` : ""}</div>
      <div class="bt-tools">
        ${hexPanel}
        <div class="box"><h2 class="hd">ADD TO THE FIGHT</h2>
          <div class="row"><input id="btName" class="line-in grow" placeholder="Name" aria-label="New token name"><select id="btSide" aria-label="Side"><option value="pc">#Player</option><option value="npc">#Nonplayer</option></select><button class="btn small" data-x="bt-add">＋ Token</button></div>
          <div class="row"><button class="btn small ghost" data-x="bt-mine">＋ My second-edition characters</button><button class="btn small ghost" data-x="bt-clear">Clear the board</button></div>
          <div class="sm">New tokens start in the first hex. Tap a token, then tap a hex to move it there, or pick its hex below. Pick who it's in melee with to lock them together.</div></div>
        ${panel || `<div class="box"><h2 class="hd">RANGES ON THE MAP</h2>
          <div class="legend"><span class="rng r-touch">Touch</span> engaged, ranged Average <span class="rng r-near">Room</span> same hex, ranged Easy <span class="rng r-field">Field</span> the next hex, ranged Average <span class="rng r-far">Horizon</span> 2 hexes, ranged Hard; 3 or more, Daunting</div>
          <div class="sm">Ranged attacks need a line of fire: a straight line of hexes with nothing in the way. Walls and full cover block it, doorways add 1 Setback die, and a thin wall lets only an attack that can punch through it hit, with 2 Setback dice. Each step into the next hex takes a Move Maneuver; a window takes both Maneuvers, rough ground costs 1 more, and a link like stairs is 1 Move.</div></div>`}
        <div class="box"><h2 class="hd">READ IT OUT</h2><div class="sm">Before the #Players plan, the Oracle reads the map out loud, then gives every enemy's warning:</div><p class="sayit">${esc(sayIt || "Nobody is on the map yet.")}</p></div>
        <div class="box"><h2 class="hd">CLOCKS</h2>
          ${bt.clocks.map((k, i) => `<div class="row clock">${clockSvg(k)}<div class="grow"><input class="line-in" data-bk="${i}" value="${esc(k.name)}" aria-label="Clock name"><div class="sm">${k.filled} of ${k.size}${k.filled >= k.size ? " · it happens now" : ""}</div></div><button class="btn small ghost" data-x="bt-ck" data-i="${i}" data-d="-1" aria-label="Empty 1 segment">−</button><button class="btn small ghost" data-x="bt-ck" data-i="${i}" data-d="1" aria-label="Fill 1 segment">＋</button><button class="btn small ghost" data-x="bt-delck" data-i="${i}" aria-label="Remove Clock">✕</button></div>`).join("") || '<div class="sm">No Clocks yet.</div>'}
          <div class="row"><input id="btClockName" class="line-in grow" placeholder="What happens when it fills" aria-label="New Clock"><select id="btClockSize" aria-label="Segments"><option>2</option><option selected>4</option><option>6</option><option>8</option></select><button class="btn small" data-x="bt-addck">＋ Clock</button></div>
          <div class="sm">Every Clock fills 1 segment at the end of each round. 2 Threat fills 1 more, a Despair 2. A #Player's Action against it empties 1 on a success. When it fills, it happens.</div></div>
      </div></div>`;
  }
  function btChange() { bt.sample = false; saveBt(); H().rerender(); }
  function moveTo(u, hex) {
    if (!u) return;
    if (u.hex !== hex) { const f = u.foe && unit(u.foe); if (f && f.foe === u.id) f.foe = ""; u.foe = ""; }
    u.hex = hex;
  }
  const newHexId = () => { let i = bt.hexes.length + 1; while (hexById("h" + i)) i++; return "h" + i; };
  document.addEventListener("click", (e) => {
    const t = e.target.closest && e.target.closest("[data-x^='bt-']");
    const s = bt.sel && unit(bt.sel);
    if (!t) {
      // Play mode: with a token picked, tapping a hex moves it there.
      const hx = e.target.closest && e.target.closest(".hexmap [data-hex]");
      if (hx && s && bt.mode !== "build") { moveTo(s, da(hx, "hex")); btChange(); }
      return;
    }
    const x = da(t, "x");
    switch (x) {
      case "bt-sel": { const id = da(t, "id"); bt.sel = bt.sel === id ? "" : id; saveBt(); H().rerender(); return; }
      case "bt-mode": bt.mode = da(t, "v") === "build" ? "build" : "play"; bt.selHex = ""; saveBt(); H().rerender(); return;
      case "bt-hex": bt.selHex = bt.selHex === da(t, "id") ? "" : da(t, "id"); saveBt(); H().rerender(); return;
      case "bt-addhex": { const id = newHexId(); bt.hexes.push({ id, q: +da(t, "q"), r: +da(t, "r"), name: "Area " + id.slice(1), cover: "", ground: "", note: "" }); bt.selHex = id; break; }
      case "bt-delhex": {
        const id = bt.selHex; if (!id || bt.hexes.length <= 1) return;
        bt.hexes = bt.hexes.filter((h) => h.id !== id);
        Object.keys(bt.edges).forEach((k) => { if (k.split("|").includes(id)) delete bt.edges[k]; });
        bt.links = bt.links.filter((l) => l.a !== id && l.b !== id);
        bt.units.forEach((u) => { if (u.hex === id) moveTo(u, OFF); });
        bt.selHex = "";
        break;
      }
      case "bt-edge": { const k = ekey(da(t, "a"), da(t, "b")); const cur = bt.edges[k] || "open"; const nx = EDGE_ORDER[(EDGE_ORDER.indexOf(cur) + 1) % EDGE_ORDER.length]; if (nx === "open") delete bt.edges[k]; else bt.edges[k] = nx; break; }
      case "bt-addlink": {
        const to = document.getElementById("btLinkTo"), nm = document.getElementById("btLinkName");
        if (!bt.selHex || !to || !to.value || to.value === bt.selHex) return;
        bt.links.push({ a: bt.selHex, b: to.value, name: (nm && nm.value.trim()) || "Link" });
        break;
      }
      case "bt-dellink": bt.links.splice(+da(t, "i"), 1); break;
      case "bt-preset": {
        const p = PRESETS[da(t, "v")]; if (!p) return;
        const m = p(); bt.hexes = m.hexes; bt.edges = m.edges; bt.links = m.links; bt.selHex = "";
        bt.units.forEach((u) => { if (!hexById(u.hex)) u.hex = OFF; else u.hex = u.hex; });
        bt.units.forEach((u) => { if (u.hex && !hexById(u.hex)) moveTo(u, OFF); });
        break;
      }
      case "bt-offmap": if (s) moveTo(s, OFF); break;
      case "bt-round": bt.round = Math.max(1, bt.round + +da(t, "d")); break;
      case "bt-endround": bt.round++; bt.clocks.forEach((k) => { k.filled = Math.min(k.size, k.filled + 1); }); break;
      case "bt-ck": { const k = bt.clocks[+da(t, "i")]; if (k) k.filled = Math.max(0, Math.min(k.size, k.filled + +da(t, "d"))); break; }
      case "bt-delck": bt.clocks.splice(+da(t, "i"), 1); break;
      case "bt-addck": {
        const n = document.getElementById("btClockName"), sz = document.getElementById("btClockSize");
        bt.clocks.push({ name: (n && n.value.trim()) || "Something happens", size: +(sz && sz.value) || 4, filled: 0 });
        break;
      }
      case "bt-add": {
        const n = document.getElementById("btName"), sd = document.getElementById("btSide");
        const name = (n && n.value.trim()) || (sd.value === "pc" ? "Hero" : "Foe");
        bt.units.push({ id: "u" + Date.now().toString(36) + Math.floor(Math.random() * 1e4), name, side: sd.value, hex: bt.hexes[0] ? bt.hexes[0].id : OFF, foe: "", wounds: 0, max: sd.value === "pc" ? 4 : 2 });
        break;
      }
      case "bt-mine": {
        const all = H().chars();
        Object.values(all).forEach((c) => { if (!bt.units.some((u) => u.cid === c.id)) bt.units.push({ id: "u" + c.id, cid: c.id, name: c.name || "Warrior", side: "pc", hex: bt.hexes[0] ? bt.hexes[0].id : OFF, foe: "", wounds: (c.wounds || []).filter((w) => w.on).length, max: 4 }); });
        break;
      }
      case "bt-clear": { const m = PRESETS.three(); bt = { v: 2, round: 1, sel: "", mode: "build", selHex: "", hexes: m.hexes, edges: m.edges, links: m.links, units: [], clocks: [] }; break; }
      case "bt-w": if (s) s.wounds = Math.max(0, Math.min(s.max, s.wounds + +da(t, "d"))); break;
      case "bt-del": if (s) { bt.units.forEach((u) => { if (u.foe === s.id) u.foe = ""; }); bt.units = bt.units.filter((u) => u !== s); bt.sel = ""; } break;
      default: return;
    }
    btChange();
  });
  document.addEventListener("keydown", (e) => {
    const t = e.target.closest && e.target.closest(".mtok, .hghost, .edgeg[data-x], .hex[data-x]");
    if (t && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); t.dispatchEvent(new MouseEvent("click", { bubbles: true })); }
  });
  document.addEventListener("change", (e) => {
    const t = e.target;
    if (da(t, "bk") != null) { const k = bt.clocks[+da(t, "bk")]; if (k) k.name = t.value || "Clock"; return btChange(); }
    if (da(t, "bh") != null) { const h = hexById(bt.selHex); if (h) h[da(t, "bh")] = da(t, "bh") === "name" ? (t.value.trim() || "Area") : t.value; return btChange(); }
    if (da(t, "be") != null) { if (t.value === "open") delete bt.edges[da(t, "be")]; else bt.edges[da(t, "be")] = t.value; return btChange(); }
    const k = da(t, "bu");
    if (!k) return;
    const s = bt.sel && unit(bt.sel);
    if (!s) return;
    if (k === "hex") moveTo(s, t.value);
    else if (k === "foe") {
      const old = s.foe && unit(s.foe); if (old && old.foe === s.id) old.foe = "";
      s.foe = t.value; const f = unit(t.value); if (f) { const prev = f.foe && unit(f.foe); if (prev && prev.foe === f.id) prev.foe = ""; f.foe = s.id; }
    } else if (k === "max") { s.max = Math.max(1, Math.min(12, +t.value || 1)); s.wounds = Math.min(s.wounds, s.max); }
    else s[k] = t.value;
    btChange();
  });
  // Drag a token onto another hex, or onto another token in the same hex to lock them in melee.
  let drag = null;
  document.addEventListener("pointerdown", (e) => {
    const g = e.target.closest && e.target.closest(".mtok");
    if (!g || bt.mode === "build") return;
    drag = { id: da(g, "tok"), x: e.clientX, y: e.clientY, moved: false };
  });
  document.addEventListener("pointermove", (e) => {
    if (!drag) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 8) { drag.moved = true; document.body.classList.add("tok-dragging"); }
  });
  document.addEventListener("pointerup", (e) => {
    if (!drag) return;
    const d = drag; drag = null; document.body.classList.remove("tok-dragging");
    if (!d.moved) return;
    const el = document.elementFromPoint && document.elementFromPoint(e.clientX, e.clientY);
    const hx = el && el.closest && el.closest("[data-hex]");
    const u = unit(d.id);
    if (!hx || !u) return;
    moveTo(u, da(hx, "hex"));
    const onto = el.closest(".mtok"); const v = onto && unit(da(onto, "tok"));
    if (v && v !== u && v.hex === u.hex) { const vf = v.foe && unit(v.foe); if (vf && vf.foe === v.id) vf.foe = ""; u.foe = v.id; v.foe = u.id; }
    bt.sel = "";
    suppressClick = true;
    btChange();
  });
  let suppressClick = false;
  document.addEventListener("click", (e) => { if (suppressClick) { suppressClick = false; e.stopPropagation(); e.preventDefault(); } }, true);

  window.BH2EX = { ensure, sheetSections, drawLibrary, drawBattle };
})();
