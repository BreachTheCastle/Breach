/* Brightheart second edition preview: Warrior sheet, narrative dice roller, rules and Moves.
   Characters save in this browser only, under their own key, so they never touch the current
   sheet's characters or the cloud. */
(function () {
  "use strict";
  const { render, esc, die, sym, slug, DICE } = window.BHMD;
  const DATA = window.BH2E;
  const STORE_KEY = "bh-2e-chars";
  const CUR_KEY = "bh-2e-current";
  const TAB_KEY = "bh-2e-tab";

  // ------------------------------------------------------------ game data
  const APPROACHES = ["Brawn", "Agility", "Intellect", "Cunning", "Willpower", "Presence"];
  const APPROACH_USE = {
    Brawn: "strength and toughness: fight up close, lift, break, endure",
    Agility: "reflexes and a steady hand: shoot, dodge, climb, ride",
    Intellect: "think it through: lore, reasoning, tending wounds",
    Cunning: "street smarts: improvise, lie, read people, spot traps",
    Willpower: "grit and focus: endure, resist fear, magic or threats",
    Presence: "charm, lead, bargain, command a room"
  };
  // Old saved characters used the first preview's Stat names.
  const OLD_STATS = { Force: "Brawn", Precision: "Agility", Reason: "Intellect", Subterfuge: "Cunning", Influence: "Presence" };
  const CONDITIONS = [
    { name: "Angry", text: "+1 Setback to Intellect, Agility and Cunning", clears: true },
    { name: "Exhausted", text: "+1 Setback to Brawn, Willpower and Presence", clears: true },
    { name: "Ashamed", text: "no Boost from personality", clears: true },
    { name: "Afraid", text: "your training counts as 0", clears: true },
    { name: "Torn", text: "+1 Setback to every roll", clears: true },
    { name: "Prone", text: "melee that lands on you +1 ᴅᴍɢ, ranged from #Field 1 less. Ends: stand up (Ready Maneuver). Dropping Prone is free" },
    { name: "Pinned", text: "can't move, only try to get free. Ends: Brawn or Agility vs Hard, or freed" },
    { name: "Hidden", text: "enemies can't warn an attack at you, first attack from hiding +1 Boost. Ends: attack or show yourself" },
    { name: "Unprepared", text: "+1 Setback where you lack the gear. Ends: get the gear or leave" },
    { name: "Encumbered", text: "Move only reaches #Step, no Sneak Past. Ends: drop the load" },
    { name: "Helpless", text: "any Wound kills you. Ends: clear a Wound, or the Scene ends" }
  ];
  const INJURY_TAGS = {
    Slash: [["Gashed Hand", "Agility", "You drop what that hand holds."], ["Cut Brow", "Cunning", "You can't attack farther than #Room."], ["Slashed Thigh", "Agility", "Your Move Maneuver only reaches #Step."], ["Torn Shoulder", "Brawn", "You can't use #Two-Handed weapons."], ["Opened Side", "Willpower", "You take Exhausted."], ["Laid Open", "Brawn", "You can't Take a Breather until it's Patched or Tended."]],
    Pierce: [["Stuck Arm", "Agility", "No ranged attacks until it's Patched (you pull it out)."], ["Pierced Lung", "Willpower", "You take Exhausted."], ["Spiked Foot", "Agility", "You fall Prone."], ["Shot Hand", "Agility", "You drop what that hand holds."], ["Gut Wound", "Brawn", "You can't Take a Breather until it's Patched or Tended."], ["Eye Wound", "Cunning", "You can't attack farther than #Room."]],
    Blunt: [["Ringing Head", "Intellect", "You lose your next Maneuver."], ["Cracked Ribs", "Brawn", "You take Exhausted."], ["Broken Fingers", "Agility", "You drop what that hand holds."], ["Knocked Flat", "Agility", "You fall Prone."], ["Crushed Knee", "Agility", "Your Move Maneuver only reaches #Step."], ["Concussed", "Cunning", "You take Unprepared until the Scene ends."]],
    Fire: [["Singed Hands", "Agility", "You drop what you hold."], ["Choking Smoke", "Willpower", "You take Exhausted."], ["Burned Face", "Presence", "You take Ashamed."], ["Scorched Pack", "Intellect", "One item you carry loses all its Uses."], ["Blistered Skin", "Brawn", "You can't spend armor Uses until you Make Camp."], ["Panic", "Willpower", "You take Angry."]],
    Cold: [["Numb Fingers", "Agility", "You drop what you hold."], ["Frostbitten Toes", "Agility", "Your Move Maneuver only reaches #Step."], ["Chilled Through", "Brawn", "You take Exhausted."], ["Sluggish", "Agility", "You act last among the #Players each round."], ["Stiff Joints", "Brawn", "You can't use #Two-Handed weapons."], ["Shivering", "Willpower", "You can't Take a Breather while you're cold."]]
  };
  const SEVERITY = [
    ["Minor", 1, false, "+1 Setback to its Stat"],
    ["Serious", 1, true, "+1 Setback to its Stat, and its drawback"],
    ["Grave", 2, true, "+2 Setback to its Stat, and its drawback"],
    ["Critical", 2, true, "+2 Setback to its Stat and its drawback; it stays until Downtime"]
  ];
  function findInjury(name) {
    for (const tag in INJURY_TAGS) { const i = INJURY_TAGS[tag].find((x) => x[0] === name); if (i) return { tag, name: i[0], stat: i[1], drawback: i[2] }; }
    return null;
  }
  const FEATS = [
    ["Armor Drill", "Once per fight, stop 1 ᴅᴍɢ with your armor without spending a Use."],
    ["Shield Bash", "With a shield, spend 2 Advantage on a melee hit to knock the foe Prone."],
    ["Battle Cry", "Once per fight, as a Maneuver, give every #Companion within #Room 1 Boost die on their next attack."],
    ["Read the Fight", "At the start of a fight, ask the Oracle which foe is most dangerous. Your first attack on it adds 1 Boost die."],
    ["Hard to Kill", "Your first Injury each fight is one step less severe."],
    ["Weapon Care", "When you Make Camp, restore 1 Use to a weapon or armor."],
    ["Quick Feet", "When you leave melee, the foe's warned attack doesn't follow you."],
    ["Stand Firm", "You can't be knocked Prone while you're on your feet and holding a weapon."]
  ];
  const FEAT_LEVELS = [2, 4, 6, 8];
  const ARMOR_TAGS = ["Blunt", "Slash", "Pierce", "Fire", "Cold"];
  const STYLES = [
    ["Archer", "Your ranged attacks add 1 Boost die.", "Spend 2 Advantage on a ranged hit to hit a second target within #Step of the first."],
    ["Brawler", "Your unarmed strikes deal ᴅᴍɢ 1, and 2 Advantage knocks the target Prone.", "Your unarmed strikes deal ᴅᴍɢ 2."],
    ["Dualwielder", "With a weapon in each hand, upgrade 1 die on your melee attacks.", "Spend 2 Advantage on a hit to strike a second foe within #Touch."],
    ["Duelist", "With a one-handed weapon and your other hand empty, a foe only hits you back on Trade Blows when 2 Threat show, not 1.", "Once per fight, when a warned melee attack would land on you, it misses and you make a free attack back."],
    ["Heavyhitter", "Ignore #Clumsy. With a #Two-Handed weapon, spend 2 Advantage on a hit to deal +1 ᴅᴍɢ.", "That costs only 1 Advantage."],
    ["Thrower", "Any weapon you hold can be thrown up to #Room, and it comes back to your hand at the end of your turn.", "Throw two weapons as one Action: one roll, and each deals its ᴅᴍɢ."]
  ];
  const FEATURES7 = [
    ["Iron Wall", "Your Take Cover Maneuver also covers a #Companion within #Touch."],
    ["Cleave", "When a hit drops a foe, make a free attack on another foe within #Touch."],
    ["Single Combat", "Against a single foe, add 1 Boost die to your attacks."],
    ["Grit Teeth", "Once per fight, clear 1 Wound and its Injury as a Maneuver."],
    ["Bodyguard", "When you Protect Another, every attack you take for them deals 1 less ᴅᴍɢ."],
    ["Weapon Focus", "Choose a weapon group. Your Attacks with it upgrade 1 extra die."]
  ];
  const CAPSTONES = [
    ["Unbroken", "The first time you'd Face Death each fight, clear 2 Wounds and their Injuries instead."],
    ["Warlord", "Each round, give every #Companion 1 Boost die."]
  ];
  const WARRIOR_LEVELS = [
    "Fighting Styles (Weapon Mastery + 1 Style)",
    "A Feat",
    "No Mercy · learn or Master a Style",
    "A Feat",
    "Learn or Master a Style",
    "A Feat",
    "A Class Feature · learn or Master a Style",
    "A Feat",
    "Learn or Master a Style",
    "Learn or Master a Style · Unbroken or Warlord"
  ];
  // Past Level 10 the class gives nothing new: each Level Up is an Advancement and a training rank.
  const levelText = (l) => l <= 10 ? WARRIOR_LEVELS[l - 1] : "No class features past Level 10. Choose 1 Advancement from any group, the Level 10 group included";
  const STYLE_LEVELS = [1, 3, 5, 7, 9, 10];
  const DIFFICULTIES = ["Simple", "Easy", "Average", "Hard", "Daunting", "Formidable"];

  // Die faces, face 1 first. s Success, f Failure, a Advantage, t Threat, T Triumph, D Despair.
  const FACES = {
    ability: [[], ["s"], ["s"], ["s", "s"], ["a"], ["a"], ["s", "a"], ["a", "a"]],
    proficiency: [[], ["s"], ["s"], ["s", "s"], ["s", "s"], ["a"], ["s", "a"], ["s", "a"], ["s", "a"], ["a", "a"], ["a", "a"], ["T"]],
    boost: [[], [], ["s"], ["s", "a"], ["a", "a"], ["a"]],
    difficulty: [[], ["f"], ["f", "f"], ["t"], ["t"], ["t"], ["t", "t"], ["f", "t"]],
    challenge: [[], ["f"], ["f"], ["f", "f"], ["f", "f"], ["t"], ["t"], ["f", "t"], ["f", "t"], ["t", "t"], ["t", "t"], ["D"]],
    setback: [[], [], ["f"], ["f"], ["t"], ["t"]]
  };
  const CODE_SYM = { s: "success", f: "failure", a: "advantage", t: "threat", T: "triumph", D: "despair" };
  const DIE_ORDER = ["proficiency", "ability", "boost", "challenge", "difficulty", "setback"];
  const ROLL_ORDER = DIE_ORDER;

  function rand(n) {
    const a = new Uint32Array(1);
    const lim = Math.floor(0x100000000 / n) * n;
    do { crypto.getRandomValues(a); } while (a[0] >= lim);
    return a[0] % n;
  }

  function rollPool(pool) {
    const dice = [];
    for (const k of ROLL_ORDER) for (let i = 0; i < (pool[k] || 0); i++) {
      const f = rand(FACES[k].length);
      dice.push({ kind: k, face: f + 1, syms: FACES[k][f] });
    }
    const c = { s: 0, f: 0, a: 0, t: 0, T: 0, D: 0 };
    dice.forEach((d) => d.syms.forEach((x) => c[x]++));
    const succ = c.s + c.T - c.f - c.D;
    const adv = c.a - c.t;
    return { dice, counts: c, success: succ >= 1, net: { succ, adv, triumph: c.T, despair: c.D }, at: Date.now() };
  }

  function poolHtml(pool) {
    const own = ["proficiency", "ability", "boost"].map((k) => die(k).repeat(pool[k] || 0)).join("");
    const opp = ["challenge", "difficulty", "setback"].map((k) => die(k).repeat(pool[k] || 0)).join("");
    return `<div class="pool">${own || '<span class="sm">no dice</span>'}<span class="vs">against</span>${opp || '<span class="sm">nothing</span>'}</div>`;
  }

  function resultHtml(r, label) {
    const n = r.net;
    const parts = [];
    if (n.succ > 0) parts.push(`<span>${sym("success")} ${n.succ} Success${n.succ > 1 ? "es" : ""}</span>`);
    else parts.push(`<span>${sym("failure")} ${-n.succ || 0} Failure${n.succ < -1 ? "s" : ""} left</span>`);
    if (n.adv > 0) parts.push(`<span>${sym("advantage")} ${n.adv} Advantage</span>`);
    if (n.adv < 0) parts.push(`<span>${sym("threat")} ${-n.adv} Threat</span>`);
    if (n.triumph) parts.push(`<span>${sym("triumph")} ${n.triumph} Triumph</span>`);
    if (n.despair) parts.push(`<span>${sym("despair")} ${n.despair} Despair</span>`);
    const faces = r.dice.map((d) => `<span class="face" title="${DICE[d.kind].name} rolled ${d.face}">${die(d.kind, false)}${d.syms.length ? d.syms.map((x) => sym(CODE_SYM[x])).join("") : '<span class="blank">blank</span>'}</span>`).join("");
    let read = r.success ? "Success" : "Failure";
    if (r.success && n.adv < 0) read = "Success, with Threat left over";
    return `<div class="result">
      <div class="row" style="justify-content:space-between;flex-wrap:wrap"><span class="verdict ${r.success ? "win" : "lose"}">${read}</span>${label ? `<span class="sm">${esc(label)}</span>` : ""}</div>
      <div class="net">${parts.join("")}</div>
      <div class="faces">${faces}</div>
    </div>`;
  }

  // ------------------------------------------------------------ storage
  function load(key, fallback) {
    try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; }
  }
  function store(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); return true; } catch (e) { return false; }
  }

  function newCharacter() {
    return {
      id: "w" + Date.now().toString(36) + rand(1e6).toString(36),
      edition: 2, rules: 4, cls: "warrior", updated: Date.now(),
      name: "", ancestry: "", level: 1, xp: 0,
      personality: ["", "", ""],
      approaches: { Brawn: 3, Agility: 2, Willpower: 2, Cunning: 2, Intellect: 1, Presence: 1 },
      training: [{ word: "Swordplay", rank: 2 }, { word: "", rank: 1 }, { word: "", rank: 1 }],
      wounds: [0, 1, 2, 3].map(() => ({ on: false, injury: "", tag: "Slash" })),
      conditions: {}, armor: { uses: 0, max: 3, tags: {} }, feats: ["", "", "", ""],
      position: { zone: "", engaged: "" },
      styles: {}, noMercyUsed: false, feature7: "", capstone: "", paths: ["", "", "", ""],
      
      talismans: [{ name: "", kindled: false }, { name: "", kindled: false }, { name: "", kindled: false }],
      drive: "", flaws: "", notes: ""
    };
  }

  // Bring characters saved by older previews up to date: new Stat names, Burdens folded into Conditions.
  function migrate(c) {
    if (!c || c.rules === 4) return c;
    const a = c.approaches || {};
    for (const k in OLD_STATS) if (a[k] != null) { if (a[OLD_STATS[k]] == null) a[OLD_STATS[k]] = a[k]; delete a[k]; }
    c.approaches = a;
    APPROACHES.forEach((k) => { if (a[k] == null) a[k] = 1; });
    c.conditions = c.conditions || {};
    const b = c.burdens || {};
    CONDITIONS.forEach((k) => { if (b[k.name]) c.conditions[k.name] = true; });
    delete c.burdens; delete c.otherBurden;
    (c.wounds || []).forEach((w) => { if (!findInjury(w.injury)) w.injury = ""; if (!w.tag) w.tag = "Slash"; });
    if (!c.armor) c.armor = { uses: 0, max: 3, tags: {} };
    if (!Array.isArray(c.feats)) c.feats = ["", "", "", ""];
    c.rules = 4;
    return c;
  }
  let chars = load(STORE_KEY, {});
  Object.keys(chars).forEach((id) => { const c = chars[id]; if (c && c.rules !== 4) chars[id] = migrate(Object.assign(newCharacter(), c, { id, rules: c.rules || 0 })); });
  let currentId = load(CUR_KEY, null);
  if (!chars[currentId]) currentId = Object.keys(chars)[0] || null;
  let tab = load(TAB_KEY, "sheet");
  const rollState = { approach: "Brawn", training: 0, fits: false, boost: 0, setback: 0, diff: 2, oppUp: 0, ownUp: 0 };
  let lastSheetRoll = null;
  const freeDice = { proficiency: 0, ability: 2, boost: 0, challenge: 0, difficulty: 2, setback: 0 };
  let history = [];
  let movesFilter = { q: "", group: "" };

  function ch() { return chars[currentId]; }
  let saveTimer = null;
  function save() {
    const c = ch();
    if (c) c.updated = Date.now();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      const ok = store(STORE_KEY, chars) && store(CUR_KEY, currentId);
      setStatus(ok ? "Saved in this browser" : "Couldn't save: browser storage is full or blocked. Export to keep this character.");
    }, 250);
  }
  function setStatus(t) { const el = document.getElementById("status"); if (el) el.textContent = t; }

  function setPath(obj, path, val) {
    const ks = path.split(".");
    let o = obj;
    for (let i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null) o[ks[i]] = {}; o = o[ks[i]]; }
    o[ks[ks.length - 1]] = val;
  }

  // ------------------------------------------------------------ derived rules
  function styleSlots(level) { return STYLE_LEVELS.filter((l) => level >= l).length; }
  function styleUsed(c) { return STYLES.reduce((n, [s]) => n + (c.styles[s] || 0), 0); }

  function autoSetbacks(c, approach) {
    const out = [];
    if (c.conditions.Angry && ["Intellect", "Agility", "Cunning"].includes(approach)) out.push("Angry");
    if (c.conditions.Exhausted && ["Brawn", "Willpower", "Presence"].includes(approach)) out.push("Exhausted");
    if (c.conditions.Torn) out.push("Torn");
    c.wounds.forEach((w, i) => {
      if (!w.injury) return;
      const inj = findInjury(w.injury);
      if (!inj || inj.stat !== approach) return;
      if (!w.on && !(i === 3 && w.critical)) return;
      const n = w.patched ? 1 : SEVERITY[i][1];
      for (let k = 0; k < n; k++) out.push(inj.name + (w.patched ? " (Patched)" : ""));
    });
    return out;
  }

  function buildPool(c) {
    const A = c.approaches[rollState.approach] || 0;
    const tr = c.training[rollState.training - 1];
    let T = tr && tr.word && !c.conditions.Afraid ? tr.rank : 0;
    let prof = Math.min(A, T);
    let abil = Math.max(A, T) - prof;
    const ownUp = rollState.ownUp;
    for (let i = 0; i < ownUp; i++) { if (abil > 0) { abil--; prof++; } else abil++; }
    const fits = rollState.fits && !c.conditions.Ashamed;
    const boost = (fits ? 1 : 0) + rollState.boost;
    const autos = autoSetbacks(c, rollState.approach);
    const setback = rollState.setback + autos.length;
    let diff = rollState.diff, chal = 0;
    const oppUp = rollState.oppUp;
    for (let i = 0; i < oppUp; i++) { if (diff > 0) { diff--; chal++; } else diff++; }
    return { pool: { proficiency: prof, ability: abil, boost, challenge: chal, difficulty: diff, setback }, autos, trainingWord: tr && tr.word ? tr.word : "" };
  }

  // ------------------------------------------------------------ views
  const EMBLEM = `<svg width="96" height="96" viewBox="0 0 100 100" aria-hidden="true" fill="none" stroke="#e9dcc3" stroke-width="4" stroke-linecap="round"><circle cx="50" cy="50" r="44" stroke-width="3"/><circle cx="50" cy="50" r="38" stroke-width="1.5"/><path d="M24 76 L70 30 M70 30 l6-10 -10 6 M30 70 l-6 -6 M33 61 l6 6"/><path d="M76 76 L30 30 M30 30 l-6-10 10 6 M70 70 l6 -6 M67 61 l-6 6"/><path d="M50 14 v8 M50 78 v8" stroke-width="2"/></svg>`;

  function cb(path, checked, label, extra) {
    return `<input type="checkbox" class="cb ${extra || ""}" data-f="${path}" ${checked ? "checked" : ""} aria-label="${esc(label)}">`;
  }
  function txt(path, val, ph, extra) {
    return `<input class="line-in ${extra || ""}" data-f="${path}" value="${esc(val)}" placeholder="${esc(ph || "")}" aria-label="${esc(ph || path)}">`;
  }
  function md(s) { return window.BHMD.inline(esc(s)); }

  function drawCharBar() {
    const ids = Object.keys(chars).sort((a, b) => (chars[b].updated || 0) - (chars[a].updated || 0));
    const opts = ids.map((id) => `<option value="${esc(id)}" ${id === currentId ? "selected" : ""}>${esc(chars[id].name || "Unnamed")} · Warrior ${chars[id].level || 1}</option>`).join("");
    return `<div class="charbar no-print">
      <select id="charSel" aria-label="Character">${opts || '<option value="">No characters yet</option>'}</select>
      <button class="btn small" data-act="new">＋ New Warrior</button>
      <button class="btn small ghost" data-act="export" ${ch() ? "" : "disabled"}>Export</button>
      <label class="btn small ghost" for="impFile">Import</label><input type="file" id="impFile" accept=".json,application/json" hidden>
      <button class="btn small ghost" data-act="print" ${ch() ? "" : "disabled"}>Print</button>
      <button class="btn small ghost" data-act="delete" ${ch() ? "" : "disabled"}>Delete</button>
      <span class="sm">Second-edition characters save in this browser only, apart from your current characters.</span>
    </div>`;
  }

  function drawSheet() {
    const c = ch();
    const X = c ? window.BH2EX.sheetSections(c) : null;
    if (!c) {
      return drawCharBar() + `<div class="note">Make a Warrior to try the second edition. Only the Warrior is rebuilt so far. Characters you make here are kept apart from the characters on the current sheet, so nothing there changes.</div>
        <p style="margin-top:14px"><button class="btn" data-act="new">＋ New Warrior</button></p>`;
    }
    const lvl = c.level;
    const approaches = APPROACHES.map((a) => {
      const v = c.approaches[a] || 1;
      const pips = [1, 2, 3, 4, 5].map((i) => `<button class="pip ${i <= v ? "on" : ""}" data-act="appr" data-a="${a}" data-v="${i}" aria-label="${a} ${i}"></button>`).join("");
      return `<div class="row" style="justify-content:space-between"><span class="sc" style="font-size:18px;width:100px" title="${esc(APPROACH_USE[a])}">${a}</span><span class="pips">${pips}</span><span style="width:104px;text-align:right">${die("ability", false).repeat(v)}</span></div>`;
    }).join("");
    const training = c.training.map((t, i) => {
      const ranks = [1, 2, 3, 4, 5].map((r) => `<button class="pip ${r <= t.rank ? "on" : ""}" data-act="rank" data-i="${i}" data-v="${r}" aria-label="rank ${r}"></button>`).join("");
      return `<div class="row">${txt(`training.${i}.word`, t.word, "training word")}<span class="pips">${ranks}</span><button class="btn small ghost" data-act="deltrain" data-i="${i}" aria-label="Remove">✕</button></div>`;
    }).join("");
    const personality = c.personality.map((p, i) => txt(`personality.${i}`, p, ["Stubborn", "Loyal", "Grim"][i] + "…")).join("");
    const wounds = c.wounds.map((w, i) => {
      const [sev, , hasDraw, sevText] = SEVERITY[i];
      const tagOpts = Object.keys(INJURY_TAGS).map((t) => `<option value="${t}" ${w.tag === t ? "selected" : ""}>#${t}</option>`).join("");
      const injOpts = `<option value="">Injury…</option>` + (INJURY_TAGS[w.tag] || []).map((j, k) => `<option value="${j[0]}" ${w.injury === j[0] ? "selected" : ""}>${k + 1}. ${j[0]}</option>`).join("");
      const inj = findInjury(w.injury);
      return `<div class="wound">${cb(`wounds.${i}.on`, w.on, `Wound ${i + 1}`, "big")}
        <div class="grow"><div class="row" style="justify-content:space-between"><span class="sc" style="font-size:16px">${["First", "Second", "Third", "Fourth"][i]} Wound</span>
        <span class="sm" title="${esc(sevText)}">${sev}</span></div>
        <div class="row"><select data-f="wounds.${i}.tag" aria-label="Attack tag for Wound ${i + 1}">${tagOpts}</select><select data-f="wounds.${i}.injury" class="grow" aria-label="Injury for Wound ${i + 1}">${injOpts}</select><button class="btn small ghost" data-act="rollinj" data-i="${i}" title="Mark this Wound and roll a d6 on the attack's table">d6</button></div>
        ${inj ? `<span class="sm">${esc(inj.name)}: ${w.patched ? 1 : SEVERITY[i][1]} Setback to ${inj.stat}${hasDraw && !w.patched ? ". " + md(inj.drawback) : ""}${w.patched ? ". Patched: no drawback" : ""}</span>` : ""}
        ${inj && i > 0 ? `<label class="row sm" title="Patch Up: pull it out, bind it, cauterize it. It adds only 1 Setback and its drawback stops. The Wound stays.">${cb(`wounds.${i}.patched`, w.patched, `Patched Injury ${i + 1}`)} Patched (first aid)</label>` : ""}
        ${i === 3 ? `<label class="row sm">${cb("wounds.3.critical", w.critical, "Critical Injury still here after the Wound healed")} Critical Injury stays until Downtime</label>` : ""}</div></div>`;
    }).join("");
    const conds = CONDITIONS.map((k) => `<label class="row" title="${esc(k.text)}">${cb(`conditions.${k.name}`, c.conditions[k.name], k.name)}<span style="width:96px">${k.name}</span><span class="sm grow">${md(k.text)}</span></label>`).join("");
    const ar = c.armor;
    const armorUses = Array.from({ length: Math.min(8, +ar.max || 3) }, (_, b) => `<button class="pip sq ${b < ar.uses ? "on" : ""}" data-act="armoruse" data-v="${b + 1}" aria-label="Armor Use ${b + 1}"></button>`).join("");
    const armorTags = ARMOR_TAGS.map((t) => `<label class="row sm" style="gap:4px">${cb(`armor.tags.${t}`, ar.tags[t], "#" + t)}#${t}</label>`).join("");
    const featRows = FEAT_LEVELS.filter((l) => lvl >= l).map((l, i) => {
      const cur = c.feats[i] || "";
      const taken = c.feats.filter((f, j) => f && j !== i);
      const o = FEATS.filter(([n]) => !taken.includes(n)).map(([n]) => `<option ${cur === n ? "selected" : ""}>${n}</option>`).join("");
      const f = FEATS.find((x) => x[0] === cur);
      return `<div class="row"><span class="sm" style="width:58px">Lv ${l}</span><select data-f="feats.${i}" class="grow"><option value="">Feat…</option>${o}</select></div>${f ? `<div class="sm">${md(f[1])}</div>` : ""}`;
    }).join("");
    const used = styleUsed(c), slots = styleSlots(lvl);
    const styles = STYLES.map(([n, l, m]) => {
      const r = c.styles[n] || 0;
      return `<div class="style-row"><span title="${esc(l)}" style="font-size:17px">${n}</span><span class="c"><input type="checkbox" class="cb" data-act="style" data-s="${n}" data-v="1" ${r >= 1 ? "checked" : ""} aria-label="${n} learned"></span><span class="c"><input type="checkbox" class="cb" data-act="style" data-s="${n}" data-v="2" ${r >= 2 ? "checked" : ""} ${r < 1 ? "disabled" : ""} aria-label="${n} mastered"></span></div>
        ${r ? `<div class="sm" style="margin:-4px 0 4px">${md(l)}${r >= 2 ? " <b>Mastered:</b> " + md(m) : ""}</div>` : ""}`;
    }).join("");
    const levels = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `<button class="lvl ${n <= lvl ? "on" : ""} ${[3, 7, 10].includes(n) ? "key" : ""}" data-act="level" data-v="${n}" title="Level ${n}: ${esc(levelText(n))}" aria-label="Level ${n}">${n}</button>`).join("");
    const xp = [0, 1, 2, 3, 4].map((i) => `<button class="pip ${i < c.xp ? "on" : ""}" style="border-radius:0;width:18px;height:18px" data-act="xp" data-v="${i + 1}" aria-label="Experience ${i + 1}"></button>`).join("");
    const talismans = c.talismans.map((t, i) => `<div class="row">${cb(`talismans.${i}.kindled`, t.kindled, "Kindled")}${txt(`talismans.${i}.name`, t.name, "Talisman")}</div>`).join("");
    const f7 = lvl >= 7 ? `<div class="row"><span class="sm" style="width:58px">Lv 7</span><select data-f="feature7" class="grow"><option value="">Class Feature…</option>${FEATURES7.map(([n]) => `<option ${c.feature7 === n ? "selected" : ""}>${n}</option>`).join("")}</select></div>
      ${c.feature7 ? `<div class="sm">${md(FEATURES7.find((f) => f[0] === c.feature7)[1])}</div>` : ""}` : "";
    const cap = lvl >= 10 ? `<div class="row"><span class="sm" style="width:58px">Lv 10</span><select data-f="capstone" class="grow"><option value="">Capstone…</option>${CAPSTONES.map(([n]) => `<option ${c.capstone === n ? "selected" : ""}>${n}</option>`).join("")}</select></div>
      ${c.capstone ? `<div class="sm">${md(CAPSTONES.find((f) => f[0] === c.capstone)[1])}</div>` : ""}` : "";

    return drawCharBar() + `<div class="sheet">
      <div class="sheet-head">
        <div class="emblem">${EMBLEM}</div>
        <div class="box grow" style="justify-content:space-between">
          <div class="row" style="justify-content:space-between;align-items:baseline;flex-wrap:wrap">
            <h1 class="title-big">BRIGHTHEART</h1><span class="sc" style="color:var(--muted)">The Warrior · second edition</span>
          </div>
          <div class="fields">
            <div><div class="sm">Name</div>${txt("name", c.name, "Name", "sc")}</div>
            <div><div class="sm">Ancestry</div>${txt("ancestry", c.ancestry, "Ancestry")}</div>
            <div><div class="sm">Level</div><div style="font-size:19px;border-bottom:1px solid var(--rule)">${lvl}</div></div>
            <div><div class="sm">Drive</div><div style="font-size:17px;border-bottom:1px solid var(--rule);min-height:26px">${esc(c.drivePick || c.drive || "")}</div></div>
          </div>
          <div class="sm">An expert in arms. Key Stat: Brawn. A personality word that fits the roll adds a ${die("boost")} Boost die.</div>
        </div>
      </div>

      <div class="cols">
        <div class="col">
          <div class="box"><h2 class="hd">STATS <small>Key Stat 3, then 2, 2, 2, 1, 1</small></h2>${approaches}
            <div class="sm">Each point is one ${die("ability")} Ability die.</div></div>
          <div class="box"><h2 class="hd">PERSONALITY</h2><div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px">${personality}</div>
            <div class="sm">One that fits adds 1 ${die("boost")} Boost. Ashamed shuts this off.</div></div>
          <div class="box"><h2 class="hd">TRAINING <button class="btn small ghost" data-act="addtrain">＋ word</button></h2>${training}
            <div class="sm">Roll the higher of Stat and rank in ${die("ability")}, then upgrade as many as the lower to ${die("proficiency")}. Suggested: Swordplay, Axes and Hammers, Spears, Archery, Brawling, Shields, Soldiering, Tactics, Intimidation.</div></div>
          ${drawRollBox(c)}
          ${X.left}
        </div>

        <div class="col">
          <div class="box"><h2 class="hd">WOUNDS AND INJURIES</h2>${wounds}
            <div class="sm">ᴅᴍɢ is flat. A hit marks Wounds equal to its ᴅᴍɢ, minus what your armor stops. Each Wound rolls an Injury on the attack tag's table, and the box sets how bad it is. A 5th Wound means <i>Face Death</i>.</div></div>
          <div class="box"><h2 class="hd">ARMOR</h2>
            <div class="row"><span class="sm" style="width:58px">Uses</span><span class="pips">${armorUses}</span><input class="line-in num" type="number" min="1" max="8" data-f="armor.max" value="${esc(ar.max || 3)}" aria-label="Most armor Uses"></div>
            <div class="row" style="flex-wrap:wrap;gap:4px 12px"><span class="sm" style="width:58px">Stops</span>${armorTags}</div>
            <div class="sm">When a hit's tag matches one of these, spend 1 Use to stop 1 ᴅᴍɢ. Spend more to stop more. Shade a box for each Use spent.</div></div>
          <div class="box"><h2 class="hd">CONDITIONS</h2>${conds}
            <div class="sm">Angry, Exhausted, Ashamed, Afraid and Torn clear with 2 ${sym("advantage")}, Recover, your Drive, Take a Breather or Make Camp. The rest end their own way. Taking one you have marks a Wound. None of them locks.</div></div>
          <div class="box"><h2 class="hd">POSITION</h2>
            <div class="row"><span class="sm" style="width:70px">Hex</span>${txt("position.zone", c.position.zone, "the bridge, the cellar…")}</div>
            <div class="row"><span class="sm" style="width:70px">Engaged</span>${txt("position.engaged", c.position.engaged, "who you're in melee with")}</div>
            <div class="sm">Engaged is #Touch. Your hex is #Step and #Room, the next hex is #Field, farther is #Horizon. Ranged attacks need a line of fire. The <button class="linkish" data-act="tab" data-v="battle">Battle tab</button> shows everyone at once.</div></div>
          ${X.mid}
        </div>

        <div class="col">
          <div class="box"><h2 class="hd">FIGHTING STYLES <small>${used} of ${slots} picks</small></h2>
            <div class="sm"><b>Weapon Mastery.</b> Attack with Brawn or Agility using any weapon.</div>
            <div class="style-row sm"><span></span><span class="c">Learned</span><span class="c">Mastered</span></div>${styles}
            <div class="sm">Learn 1 at Level 1. At 3, 5, 7, 9 and 10, learn a new Style or Master one you know.</div></div>
          <div class="box"><h2 class="hd">LEVELS</h2><div class="levels">${levels}</div>
            ${lvl > 10 ? `<div class="row" style="gap:6px"><span class="lvl on key" style="width:auto;padding:0 10px;border-radius:15px">Level ${lvl}</span><button class="btn small ghost" data-act="level" data-v="${lvl - 1}" aria-label="Back one level">−</button></div>` : ""}<div class="sm"><b>Level ${lvl}:</b> ${esc(levelText(lvl))}</div>
            ${lvl >= 3 ? `<div class="feature"><div class="row" style="justify-content:space-between"><span class="sc">Level 3 · No Mercy</span><label class="row sm">used this Scene ${cb("noMercyUsed", c.noMercyUsed, "No Mercy used")}</label></div><div class="sm">Once per Scene, upgrade 2 dice in an Attack's pool. If that hit drops the foe, you can use No Mercy again this Scene.</div></div>` : `<div class="sm">Level 3: No Mercy. Level 7: a Class Feature. Level 10: Unbroken or Warlord.</div>`}
            ${featRows ? `<div class="sc sm" style="margin-top:6px">Feats</div>${featRows}` : '<div class="sm">Levels 2, 4, 6 and 8: a Feat.</div>'}
            ${f7}${cap}
            <div class="row" style="gap:6px"><span class="sm" style="margin-right:4px">Experience</span>${xp}<span class="grow"></span>${c.xp >= 5 ? '<button class="btn small" data-act="levelup">Level Up</button>' : ""}</div>
            <div class="sm">Mark Experience from End the Session and the Train downtime. Five boxes fill a Level. Each Level Up: choose 1 Advancement, add 1 training rank, and take your Level's Feature. Past Level 10 you keep leveling, but only for Advancements and training.</div></div>
          ${X.right.replace(/^\s*/, "")}
          ${X.paths}
          <div class="box"><h2 class="hd">TALISMANS <small>up to 3 Kindled</small></h2>${talismans}</div>
          <div class="box"><h2 class="hd">NOTES</h2>
            ${c.flaws ? `<textarea data-f="flaws" aria-label="Flaws you typed earlier" placeholder="Flaws">${esc(c.flaws)}</textarea>` : ""}
            <textarea data-f="notes" aria-label="Notes" placeholder="Notes">${esc(c.notes)}</textarea></div>
        </div>
      </div>
    </div>`;
  }

  function drawRollBox(c) {
    const { pool, autos, trainingWord } = buildPool(c);
    const aOpts = APPROACHES.map((a) => `<option ${rollState.approach === a ? "selected" : ""}>${a}</option>`).join("");
    const tOpts = `<option value="0">no training</option>` + c.training.map((t, i) => t.word ? `<option value="${i + 1}" ${rollState.training === i + 1 ? "selected" : ""}>${esc(t.word)} ${t.rank}</option>` : "").join("");
    const dOpts = DIFFICULTIES.map((d, i) => `<option value="${i}" ${rollState.diff === i ? "selected" : ""}>${d} (${i})</option>`).join("");
    const counter = (key, label) => `<span class="row" style="gap:4px"><button class="btn small ghost" data-act="rs" data-k="${key}" data-d="-1" aria-label="Fewer ${label}">−</button><span style="min-width:16px;text-align:center">${rollState[key]}</span><button class="btn small ghost" data-act="rs" data-k="${key}" data-d="1" aria-label="More ${label}">＋</button></span>`;
    return `<div class="box"><h2 class="hd">ROLL</h2>
      <div class="row" style="flex-wrap:wrap"><select data-r="approach" aria-label="Stat">${aOpts}</select><select data-r="training" aria-label="Training word">${tOpts}</select>
      <select data-r="diff" aria-label="Difficulty">${dOpts}</select></div>
      <label class="row sm"><input type="checkbox" class="cb" data-r="fits" ${rollState.fits ? "checked" : ""} ${c.conditions.Ashamed ? "disabled" : ""}> a personality word fits${c.conditions.Ashamed ? " (Ashamed)" : ""}</label>
      <div class="row sm" style="flex-wrap:wrap;gap:6px 14px">
        <span class="row" style="gap:6px">${die("boost", false)} help ${counter("boost", "Boost")}</span>
        <span class="row" style="gap:6px">${die("setback", false)} harm ${counter("setback", "Setback")}</span>
        <span class="row" style="gap:6px">upgrade mine ${counter("ownUp", "upgrades")}</span>
        <span class="row" style="gap:6px">upgrade theirs ${counter("oppUp", "Oracle upgrades")}</span>
      </div>
      ${poolHtml(pool)}
      ${autos.length ? `<div class="sm">Added ${die("setback", false)} for: ${autos.map(esc).join(", ")}</div>` : ""}
      ${c.conditions.Afraid && rollState.training ? '<div class="sm">Afraid: your training counts as 0.</div>' : ""}
      <button class="btn" data-act="sheetroll">Roll ${esc(rollState.approach)}${trainingWord ? " + " + esc(trainingWord) : ""}</button>
      <div id="sheetResult">${lastSheetRoll ? resultHtml(lastSheetRoll.r, lastSheetRoll.label) : ""}</div>
      <div class="sm">Upgrades: No Mercy upgrades 2 of yours. A strong foe upgrades the Oracle's. Threat on your roll is the Oracle's to spend; Advantage is yours.</div>
    </div>`;
  }

  function drawRoller() {
    const pick = ROLL_ORDER.map((k) => `<div class="dp">${die(k, false)}<span class="name">${DICE[k].name} <span class="sm">${DICE[k].size}</span></span>
      <button class="btn small ghost" data-act="fd" data-k="${k}" data-d="-1" aria-label="One fewer ${DICE[k].name}">−</button><span style="min-width:18px;text-align:center">${freeDice[k]}</span><button class="btn small ghost" data-act="fd" data-k="${k}" data-d="1" aria-label="One more ${DICE[k].name}">＋</button></div>`).join("");
    return `<div class="box" style="max-width:900px;margin:0 auto">
      <h2 class="hd">DICE ROLLER</h2>
      <div class="sm">Pick the pool, then roll. Opposing symbols cancel: Success against Failure, Advantage against Threat. Triumph and Despair are never cancelled. You roll the Oracle's dice too.</div>
      <div class="dice-picker">${pick}</div>
      ${poolHtml(freeDice)}
      <div class="row"><button class="btn" data-act="freeroll">Roll</button><button class="btn ghost" data-act="freeclear">Clear</button></div>
      <div class="hist">${history.map((h) => resultHtml(h.r, h.label)).join("")}</div>
      <h3 style="margin-bottom:0">The symbols</h3>
      <div class="net">${Object.keys(CODE_SYM).map((k) => `<span>${sym(CODE_SYM[k])} ${window.BHMD.SYM_NAMES[CODE_SYM[k]]}</span>`).join("")}</div>
      <div class="sm">Every die and symbol here is drawn new for Brightheart.</div>
    </div>`;
  }

  function drawRules() {
    const toc = DATA.rules.map((s) => `<a href="#r-${slug(s.title)}" data-act="jump">${esc(s.title)}</a>`).join("");
    const body = DATA.rules.map((s) => `<section id="r-${slug(s.title)}"><h2>${esc(s.title)}</h2>${render(s.md, { symbols: true, idPrefix: "r-" + slug(s.title) + "-" })}</section>`).join("");
    return `<div class="reader"><nav class="toc" aria-label="Rules sections">${toc}<a href="../archive/">Archive (v1.86) ↗</a></nav><article class="prose">${body}</article></div>`;
  }

  function drawMoves() {
    const q = movesFilter.q.trim().toLowerCase();
    const groups = DATA.groups.filter((g) => !movesFilter.group || g.id === movesFilter.group);
    const gOpts = `<option value="">All Moves</option>` + DATA.groups.map((g) => `<option value="${g.id}" ${movesFilter.group === g.id ? "selected" : ""}>${esc(g.name)}</option>`).join("");
    let count = 0;
    const html = groups.map((g) => {
      const cards = DATA.moves.filter((m) => m.group === g.id && (!q || (m.name + " " + m.md + " " + m.roll).toLowerCase().includes(q)));
      if (!cards.length) return "";
      count += cards.length;
      return `<section><div class="group-h"><h2>${esc(g.name)} Moves</h2></div><p class="sm">${window.BHMD.inline(esc(g.intro))}</p>
        <div class="cards">${cards.map((m) => `<div class="card" id="m-${slug(m.name)}"><h3>${esc(m.name)}</h3>
          <div class="roll">Roll: ${window.BHMD.inline(esc(m.roll))}</div>${render(m.md, { symbols: true })}
          ${m.was === "new" ? '<div class="was">New in the second edition.</div>' : `<div class="was">${m.was !== m.name ? `Was “${esc(m.was)}” in v1.86. ` : ""}<a href="../archive/#move-${window.BHMD.slug(m.was.split(", ")[0])}">Old text</a></div>`}</div>`).join("")}</div></section>`;
    }).join("");
    return `<div class="note">Every basic Move stays, rewritten for the new dice. A success leaves at least 1 ${sym("success")} Success. <b>Threat left over</b> on a success buys the Move's costs: you choose 1, and with 3 or more Threat the Oracle chooses a second. Where a Move says choose, spend 2 ${sym("advantage")} Advantage for one more pick. A ${sym("despair")} Despair on any Move is the Oracle's hard Move. Push Yourself, Face a Setback and the Quest Moves are on the <a href="../archive/#moves">Archive</a>.</div>
      <div class="row" style="margin:16px 0;flex-wrap:wrap"><input class="search" id="moveSearch" placeholder="Search Moves" value="${esc(movesFilter.q)}" aria-label="Search Moves"><select id="moveGroup" aria-label="Move group">${gOpts}</select><span class="sm">${count} cards</span></div>
      ${html || '<p class="sm">No Move matches that.</p>'}`;
  }

  function drawTabs() {
    document.querySelectorAll(".tabs button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === tab)));
  }

  function renderAll(keepScroll) {
    const main = document.getElementById("main");
    const y = window.scrollY;
    drawTabs();
    if (tab === "sheet") main.innerHTML = drawSheet();
    else if (tab === "roll") main.innerHTML = drawRoller();
    else if (tab === "rules") main.innerHTML = drawRules();
    else if (tab === "battle") main.innerHTML = window.BH2EX.drawBattle();
    else if (tab === "library") main.innerHTML = window.BH2EX.drawLibrary();
    else main.innerHTML = drawMoves();
    if (keepScroll) window.scrollTo(0, y);
  }

  // ------------------------------------------------------------ events
  function rerender() { renderAll(true); }

  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-act], .tabs button");
    if (!t) return;
    if (t.matches(".tabs button")) { tab = t.dataset.tab; store(TAB_KEY, tab); renderAll(false); window.scrollTo(0, 0); return; }
    const act = t.dataset.act;
    const c = ch();
    const n = (v) => parseInt(v, 10);
    switch (act) {
      case "new": {
        const nc = newCharacter();
        chars[nc.id] = nc; currentId = nc.id; save(); tab = "sheet"; renderAll(false); break;
      }
      case "delete":
        if (c && confirm(`Delete ${c.name || "this character"} for good? Export first if you want to keep a copy.`)) {
          delete chars[currentId]; currentId = Object.keys(chars)[0] || null; save(); rerender();
        }
        break;
      case "export": if (c) exportChar(c); break;
      case "print": window.print(); break;
      case "appr": c.approaches[t.dataset.a] = n(t.dataset.v); save(); rerender(); break;
      case "rank": c.training[n(t.dataset.i)].rank = n(t.dataset.v); save(); rerender(); break;
      case "addtrain": c.training.push({ word: "", rank: 1 }); save(); rerender(); break;
      case "deltrain": c.training.splice(n(t.dataset.i), 1); if (rollState.training > c.training.length) rollState.training = 0; save(); rerender(); break;
      case "rollinj": { const w = c.wounds[n(t.dataset.i)]; const tbl = INJURY_TAGS[w.tag] || INJURY_TAGS.Slash; w.injury = tbl[rand(6)][0]; w.on = true; w.patched = false; save(); rerender(); break; }
      case "armoruse": c.armor.uses = c.armor.uses === n(t.dataset.v) ? n(t.dataset.v) - 1 : n(t.dataset.v); save(); rerender(); break;
      case "style": {
        const s = t.dataset.s, v = n(t.dataset.v), cur = c.styles[s] || 0;
        c.styles[s] = cur >= v ? v - 1 : v;
        save(); rerender(); break;
      }
      case "level": c.level = n(t.dataset.v); save(); rerender(); break;
      case "xp": c.xp = c.xp === n(t.dataset.v) ? n(t.dataset.v) - 1 : n(t.dataset.v); save(); rerender(); break;
      case "levelup":
        c.level++; c.xp = 0; save(); rerender();
        setStatus(c.level > 10 ? `Level ${c.level}: no new class features. Choose 1 Advancement from any group and add 1 training rank or a new training word.` : `Level ${c.level}: ${WARRIOR_LEVELS[c.level - 1]}. Also choose an Advancement and add 1 training rank or a new training word.`);
        break;
      case "rs": rollState[t.dataset.k] = Math.max(0, Math.min(8, rollState[t.dataset.k] + n(t.dataset.d))); rerender(); break;
      case "sheetroll": {
        const { pool, trainingWord } = buildPool(c);
        const r = rollPool(pool);
        let label = `${rollState.approach}${trainingWord ? " + " + trainingWord : ""}, ${DIFFICULTIES[rollState.diff]}`;
        lastSheetRoll = { r, label };
        history.unshift(lastSheetRoll); history = history.slice(0, 12);
        rerender(); break;
      }
      case "fd": freeDice[t.dataset.k] = Math.max(0, Math.min(12, freeDice[t.dataset.k] + n(t.dataset.d))); rerender(); break;
      case "freeroll": {
        const r = rollPool(freeDice);
        history.unshift({ r, label: "Roller" }); history = history.slice(0, 12); rerender(); break;
      }
      case "freeclear": ROLL_ORDER.forEach((k) => (freeDice[k] = 0)); history = []; rerender(); break;
      case "tab": tab = t.dataset.v; store(TAB_KEY, tab); renderAll(false); window.scrollTo(0, 0); break;
      case "jump": {
        e.preventDefault();
        const el = document.querySelector(t.getAttribute("href"));
        if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 110, behavior: "smooth" });
        break;
      }
    }
  });

  function onField(e, final) {
    const t = e.target;
    const c = ch();
    if (t.id === "charSel") { if (final) { currentId = t.value; store(CUR_KEY, currentId); lastSheetRoll = null; rerender(); } return; }
    if (t.id === "moveSearch") { movesFilter.q = t.value; if (!final) { const pos = t.selectionStart; rerender(); const s = document.getElementById("moveSearch"); s.focus(); s.setSelectionRange(pos, pos); } return; }
    if (t.id === "moveGroup") { movesFilter.group = t.value; rerender(); return; }
    if (t.dataset.r) {
      const k = t.dataset.r;
      rollState[k] = t.type === "checkbox" ? t.checked : (k === "approach" ? t.value : parseInt(t.value, 10));
      if (final) rerender();
      return;
    }
    if (!t.dataset.f || !c) return;
    const val = t.type === "checkbox" ? t.checked : t.value;
    setPath(c, t.dataset.f, val);
    const wt = /^wounds\.(\d)\.tag$/.exec(t.dataset.f);
    if (wt) c.wounds[+wt[1]].injury = "";
    const wi = /^wounds\.(\d)\.(tag|injury)$/.exec(t.dataset.f);
    if (wi) c.wounds[+wi[1]].patched = false;
    save();
    if (final && (t.type === "checkbox" || t.tagName === "SELECT" || t.type === "number")) rerender();
  }
  document.addEventListener("input", (e) => onField(e, false));
  document.addEventListener("change", (e) => {
    if (e.target.id === "impFile") return importFile(e.target);
    onField(e, true);
  });

  function exportChar(c) {
    const blob = new Blob([JSON.stringify({ brightheart: "2e", character: c }, null, 1)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = (c.name || "warrior").replace(/[^\w-]+/g, "_") + "-2e.json";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  function importFile(input) {
    const f = input.files && input.files[0];
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      try {
        const data = JSON.parse(rd.result);
        const src = data && data.character;
        if (!src || src.edition !== 2) throw new Error("not 2e");
        const base = newCharacter();
        const c = migrate(Object.assign(base, src, { id: base.id, updated: Date.now(), rules: src.rules || 0 }));
        chars[c.id] = c; currentId = c.id; save(); rerender();
        setStatus(`Imported ${c.name || "a character"}.`);
      } catch (err) {
        setStatus("That file isn't a second-edition character. Characters from the current sheet stay on the current sheet.");
      }
      input.value = "";
    };
    rd.readAsText(f);
  }

  window.BH2E_H = { txt, cb, ch, save, rerender, chars: () => chars };
  if (!["sheet", "roll", "battle", "rules", "moves", "library"].includes(tab)) tab = "sheet";
  renderAll(false);
  setStatus(ch() ? "Saved in this browser" : "Ready");
})();
