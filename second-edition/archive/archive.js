/* Brightheart Rules Archive.
   Shows the v1.87 "Many Uses" rules word for word from the frozen copy in rules-v1.87.js.
   Nothing here is used by the live sheet; it only keeps the old rules readable. */
(function () {
  "use strict";
  const R = window.BH_RULES || {};
  const ref = R.ref || {};
  const md = window.BHMD;
  const esc = md.esc;
  const slug = md.slug;
  const out = [];
  const toc = [];

  const page = (title) => (ref.pages || []).find((p) => p.title === title);
  const move = (name) => {
    for (const g of ref.moves || []) for (const c of g.cards || []) if (c.name === name) return c;
    return null;
  };
  const note = (key) => (ref.notes || {})[key];
  const tag = (name) => (ref.tags || []).find((t) => t.name === name);
  const r = (text) => md.render(text || "", { shift: 2 });

  function section(id, title, intro, parts) {
    toc.push([id, title]);
    let h = `<section class="box arch" id="${id}"><h2>${esc(title)}</h2>`;
    if (intro) h += `<p class="arch-replaced"><b>Replaced by:</b> ${md.inline(esc(intro))}</p>`;
    for (const p of parts) {
      if (!p || !p[1]) continue;
      h += `<details class="arch-src"><summary>${esc(p[0])}</summary><div class="prose">${p[1]}</div></details>`;
    }
    h += "</section>";
    out.push(h);
  }
  const pg = (title) => { const p = page(title); return p ? [title + " page", r(p.text)] : null; };
  const mv = (name) => { const c = move(name); return c ? [name + " Move", r(c.body)] : null; };
  const nt = (key, label) => { const n = note(key); return n ? [label, r(n)] : null; };
  const list = (label, items) => (items && items.length ? [label, `<ul>${items.map((x) => `<li>${x}</li>`).join("")}</ul>`] : null);
  const variant = (name) => { const v = (ref.variants || []).find((x) => x.name === name); return v ? [name + " variant", r(v.body)] : null; };
  const burden = (name) => { const b = (ref.burdens || []).find((x) => x.name === name); return b ? [name + " " + (b.kind || "Burden"), r(b.text || [b.when, b.effect, b.clear].filter(Boolean).join("\n\n"))] : null; };

  // 1. What moved to the Archive, row by row.
  section("hope", "Hope, Hope & Fear, Granted Hope and Open Fear",
    "Advantage, Triumph and Boost dice. Tempt Fate stays, as pure luck.",
    [pg("Hope & Fear"), nt("hope", "Hope"), nt("hopeName", "Hope name"), mv("Spending Hope"), variant("Granted Hope & Fear"), variant("Open Fear")]);
  section("hope-features", "Hope Features",
    "Each class's Level 3 signature Feature (the Warrior's is No Mercy).",
    [list("Every class's Hope Feature", (ref.classes || []).filter((c) => c.hopeFeature).map((c) => `<b>${esc(c.name)}:</b> ${md.inline(esc(c.hopeFeature).replace(/^\*\*[^*]+\*\*\s*/, ""))}`))]);
  section("fear", "Fear and the Oracle's Fear economy", "Threat, Despair and the Oracle's Moves.",
    [pg("Menace")]);
  section("stats", "The seven stats and Key Stat", "Six Stats (Brawn, Agility, Intellect, Cunning, Willpower and Presence) and a Key Stat.",
    [nt("stats", "Stats"), list("Stat names", Object.entries(ref.statNames || {}).map(([k, v]) => `<b>${esc(k)}</b> ${esc(v)}`))]);
  section("knacks", "Knacks", "Training words. The old examples became the word lists for personality and training.",
    [pg("Knacks"), nt("exp", "Experience (Knacks)"), nt("expType", "Knack types"),
      list("Knack examples", Object.entries(ref.expExamples || {}).map(([k, v]) => `<b>${esc(k)}:</b> ${esc(v)}`))]);
  section("afflictions", "Afflictions, Wards, Resist tokens and #Affliction weapon tags",
    "Conditions, Wounds and Injuries. Weather It stays, reworked.",
    [pg("Afflictions"), nt("afflictions", "Afflictions"), mv("Afflictions, Wards & Resists"), mv("Weather It (+Ward)"),
      list("Each Affliction", Object.entries(ref.aff || {}).map(([k, v]) => `<b>${esc(k)}:</b> ${md.inline(esc(v)).replace(/\n/g, "<br>")}`)),
      (ref.tagNotes || {})["Affliction tags"] ? ["Affliction weapon tags", r(ref.tagNotes["Affliction tags"])] : null,
      list("Ward tags", (ref.tags || []).filter((t) => /^Ward/.test(t.name)).map((t) => `<b>${esc(t.name)}:</b> ${md.inline(esc(t.text))}`))]);
  section("stress", "Stress track", "Conditions. Face Desolation and Lose Your Composure stay, reworked. Domain card Stress costs come later.",
    [nt("stress", "Stress"), mv("Stress, Conditions & Debilities"), mv("Face Desolation (+INS)"), mv("Lose Your Composure")]);
  section("debilities", "Debilities", "Injuries. Treat a Debility became Treat an Injury.",
    [list("Debilities", (ref.debil || []).map((d) => `<b>${esc(d.name)}:</b> ${md.inline(esc(d.note)).replace(/\n/g, "<br>")}`)), mv("Treat a Debility"),
      ref.bodyMind ? ["Body and mind", r(ref.bodyMind)] : null]);
  section("push", "Push Yourself", "Nothing.", [mv("Push Yourself"), nt("pushYourself", "Push Yourself note")]);
  section("face-the-odds", "Style and stunts in Face the Odds", "Nothing. Face the Odds itself stays, reworked.",
    [mv("Face the Odds (+Variable)")]);
  section("conditions", "The old stat Conditions and locking", "One list of Conditions, which never lock.",
    [list("Conditions", (ref.conds || []).map((c) => `<b>${esc(c.name)} (${esc(c.stat)}):</b> ${md.inline(esc(c.note))}`)), nt("condition", "Conditions")]);
  section("rattled", "The Rattled Burden", "The Ashamed Condition.", [burden("Rattled")]);
  section("burdens", "Burdens and Banes", "Prone, Pinned, Hidden, Unprepared, Encumbered and Helpless became Conditions. Restrained, Lost, Scarred, Hounded and Beholden: nothing yet.",
    (ref.burdens || []).filter((b) => b.name !== "Rattled").map((b) => burden(b.name)).concat([pg("Burdens & Banes")]));
  section("hp", "Vigor, HP, HP Limit, Bloodied, raising max HP, Toughness and ᴅᴍɢ dice", "Four Wound boxes, a 5th Wound means Face Death, flat ᴅᴍɢ, and armor Uses that stop ᴅᴍɢ by tag.",
    [nt("hpName", "HP"), nt("hpLimit", "HP Limit"), nt("limitBonus", "HP Limit bonus"), nt("toughness", "Toughness"), nt("physTough", "Physical Toughness"),
      nt("magTough", "Magical Toughness"), nt("bloodied", "Bloodied"), mv("Bloodied"), mv("ᴅᴍɢ, Toughness & Mitigation")]);
  section("initiative", "In Control, On the Back Foot and the Initiative page", "Combat rounds. All Out Attack stays and needs a weak point.",
    [mv("In Control & On the Back Foot"), pg("Initiative"), nt("initiative", "Initiative")]);
  section("ranges", "Ranges & Moving", "Positions, with zones.", [mv("Ranges & Moving"), pg("Ranges"), nt("movement", "Movement")]);
  section("menace", "Menace page, Major and Severe, NPC Stress, Escalations, Fear Features", "Enemy Ranks.", [pg("Menace"), pg("#Nonplayers")]);
  section("quests", "Quests page, the four Quest Moves and the Lose ground option", "Nothing yet.",
    [pg("Quests"), mv("Take Up a Quest (+PRE)"), mv("Reach a Milestone"), mv("Complete a Quest"), mv("Abandon a Quest")]);
  section("setback", "Face a Setback", "Threat and Despair.", [mv("Face a Setback")]);
  section("growth", "Tiers, Growth, Practice and Path questions", "Levels 1 to 10.",
    [nt("tier", "Tiers"), ref.adv ? ["Level Up", r(ref.adv.intro + "\n\n" + (ref.adv.tiers || []).map((t) => "**From Level " + t.from + ":**\n" + (t.opts || []).map((o) => "- " + o[0] + (o[1] ? " (up to " + o[1] + " times)" : "")).join("\n")).join("\n\n"))] : null,
      ref.growth ? ["Growth", r(ref.growth.intro + "\n\n" + (ref.growth.triggers || []).join("\n"))] : null,
      mv("Practice (Varies)"), mv("Level Up"),
      list("Path questions", (ref.paths || []).filter((p) => p.question).map((p) => `<b>${esc(p.name)}:</b> ${md.inline(esc(p.question))}`))]);

  // The old Warrior.
  const w = (ref.classes || []).find((c) => c.id === "warrior");
  if (w) {
    const styles = (w.move && w.move.ranked || []).map((s) =>
      `<h4>${esc(s.name)}</h4><ol>${(s.ranks || []).map((t) => `<li>${md.inline(esc(t))}</li>`).join("")}</ol>`).join("");
    section("warrior", "The Warrior's 7-rank Fighting Styles", "Learned and Mastered Styles, and Levels 1 to 10.",
      [["Hope Feature", r(w.hopeFeature)],
        w.move ? ["Fighting Styles", r((w.move.blocks || []).map((b) => b.md || "").join("\n\n")) + styles] : null,
        w.growth ? ["Warrior Growth", r((w.growth.triggers || []).join("\n"))] : null]);
  }
  section("bands", "The 2d6 result bands (10+, 7-9, 6-)", "The narrative dice, read with Reading an old Move.", [mv("Rolls & Results")]);
  section("small-parties", "Small Parties variant", "Nothing yet.", [variant("Small Parties")]);

  // Rules tried in the second-edition preview and then cut.
  for (const x of window.BH_CUT2E || []) {
    section(x.id, x.title + " (second-edition preview)", x.replaced, [["The rules as they were", r(x.md)], x.also ? ["Other text that changed with it", r(x.also)] : null]);
  }


  // Card, gear and Path text as it stood just before it moved onto the narrative dice (v2.16).
  const P = (window.BH_RULES_PRE || {}), pref = P.ref || {};
  if (P.meta) {
    toc.push(["pre-sweep", "Cards, gear and Paths before the narrative-dice sweep"]);
    let hp = '<section class="box arch" id="pre-sweep"><h2>Cards, gear and Paths before the narrative-dice sweep</h2><p class="note">Word for word from v2.16 (<code>archive/rules-v2.16.js</code>): Hope, Fear, ᴀᴅᴠ and ᴅɪꜱ, ❮10+❯ results, dice ᴅᴍɢ, Afflictions, Toughness and the old Stats, before they became Advantage, Threat, Boost and Setback dice, Successes, flat ᴅᴍɢ, Suffering and #Block.</p>';
    const det = (id, title, body) => `<details class="arch-src" id="${id}"><summary>${esc(title)}</summary><div class="prose">${body}</div></details>`;
    hp += "<h3>Domain cards</h3>";
    for (const d of P.domains || []) hp += det("pre-dom-" + slug(d.name || ""), d.name || "", (d.desc ? r(d.desc) : "") + (d.cards || []).map((c) => `<h4>${esc(c.name || "")}</h4>` + r(c.text || "")).join(""));
    hp += "<h3>Paths</h3>";
    for (const p of pref.paths || []) hp += det("pre-path-" + slug(p.name || ""), p.name || "", (p.moves || []).map((m) => `<h4>${esc(m.name || "")}</h4>` + r(m.text || "") + (m.advText ? r(m.advText) : "")).join(""));
    hp += det("pre-talents", "Talents", (pref.talents || []).map((t) => `<h4>${esc(t.name || "")}</h4>` + r(t.rules || t.text || "")).join(""));
    hp += det("pre-tags", "Tags", `<ul>${(pref.tags || []).map((t) => `<li><b>${esc(t.name)}:</b> ${md.inline(esc(t.text || ""))}</li>`).join("")}</ul>`);
    const byType = {};
    for (const x of P.items || []) (byType[x.type || "Item"] = byType[x.type || "Item"] || []).push(x);
    for (const [ty, xs] of Object.entries(byType)) hp += det("pre-items-" + slug(ty), ty + " (" + xs.length + ")", `<ul>${xs.map((x) => `<li><b>${esc(x.name)}:</b> ${md.inline(esc(x.details || ""))}</li>`).join("")}</ul>`);
    for (const t of ["Armor", "Weapons", "Items", "Magic Items & Artifacts", "Game Terms", "Ranges", "PvP", "Magnitude (ᴍᴀɢ)", "#Nonplayers"]) {
      const pg_ = (pref.pages || []).find((x) => x.title === t);
      if (pg_) hp += det("pre-page-" + slug(t), t + " page", r(pg_.text));
    }
    for (const v of (pref.variants || []).filter((v) => /Hope|Fear/.test(v.name))) hp += det("pre-var-" + slug(v.name), v.name + " variant", r(v.body));
    out.push(hp + "</section>");
  }

  // Every v1.87 Move, word for word.
  toc.push(["moves", "Every v1.87 Move"]);
  let h = '<section class="box arch" id="moves"><h2>Every v1.87 Move</h2><p class="note">The text every Move had before the second edition, including the ones that were reworked.</p>';
  for (const g of ref.moves || []) {
    h += `<h3 id="group-${esc(g.id)}">${esc(g.name)} Moves</h3>`;
    for (const c of g.cards || []) {
      h += `<details class="arch-src" id="move-${slug(c.name)}"><summary>${esc(c.name)}</summary><div class="prose">${r(c.body)}</div></details>`;
    }
  }
  out.push(h + "</section>");

  // Every v1.87 reference page.
  toc.push(["pages", "Every v1.87 reference page"]);
  h = '<section class="box arch" id="pages"><h2>Every v1.87 reference page</h2>';
  for (const p of ref.pages || []) {
    h += `<details class="arch-src" id="page-${slug(p.title)}"><summary>${esc(p.title)}</summary><div class="prose">${r(p.text)}</div></details>`;
  }
  out.push(h + "</section>");

  const ver = (R.meta && (R.meta.version || R.meta.v)) || "1.87";
  document.getElementById("arch-ver").textContent = String(ver);
  document.getElementById("arch-toc").innerHTML = toc.map(([id, t]) => `<a href="#${id}">${esc(t)}</a>`).join("");
  document.getElementById("arch-body").innerHTML = out.join("\n");
  if (location.hash) {
    const el = document.getElementById(location.hash.slice(1));
    if (el) {
      if (el.tagName === "DETAILS") el.open = true;
      el.scrollIntoView();
    }
  }
})();
