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
  const APPROACHES = ["Force", "Precision", "Willpower", "Subterfuge", "Reason", "Influence"];
  const APPROACH_USE = {
    Force: "strength, violence or sheer effort",
    Precision: "aim, sneak, careful work",
    Willpower: "endure, resist, dig deep",
    Subterfuge: "lie, cheat, ambush, play dirty",
    Reason: "think, recall, plan, notice",
    Influence: "persuade, charm, command"
  };
  const CONDITIONS = [
    { name: "Angry", text: "+1 Setback to Reason, Precision and Subterfuge" },
    { name: "Exhausted", text: "+1 Setback to Force, Willpower and Influence" },
    { name: "Ashamed", text: "no Boost from personality" },
    { name: "Afraid", text: "training counts as 0" },
    { name: "Torn", text: "no Dark Heritage or Gifts" }
  ];
  const INJURIES = [
    { name: "Gashed Arm", text: "+1 Setback to Force", hits: ["Force"] },
    { name: "Hobbled Leg", text: "only 1 Maneuver a turn", hits: [] },
    { name: "Cracked Ribs", text: "+1 Setback to Willpower", hits: ["Willpower"] },
    { name: "Shaking Hands", text: "+1 Setback to Precision", hits: ["Precision"] },
    { name: "Ringing Head", text: "+1 Setback to Reason", hits: ["Reason"] },
    { name: "Bloodied Face", text: "+1 Setback to Influence and Subterfuge", hits: ["Influence", "Subterfuge"] }
  ];
  const BURDENS = [
    ["Prone", "stand up as a Maneuver"],
    ["Restrained", "break free, get cut loose"],
    ["Pinned", "wrench or wriggle free (Hard)"],
    ["Hidden", "ends when you attack or show yourself"],
    ["Encumbered", "drop the load"],
    ["Unprepared", "get the gear"],
    ["Lost", "find the way"],
    ["Helpless", "clear a Wound, or the Scene ends"]
  ];
  // Dark Heritages. A gift is [name, effect, drawback]. A drawback is {setback: approach} (+1 Setback to that
  // approach while the gift stays marked), {noBoost: true} (personality words add no Boost while marked), or
  // {risk: Condition} (roll a d6 when you use it; on a 1 you take that Condition).
  const HERITAGES = {
    Bloodcaller: { blurb: "A vampire's blood runs in your line.", can: "wake the strength in your own blood, stir the feelings of people near you, slow or quicken the blood in a body",
      urge: "To drink: taste a person's blood, and want more.",
      gifts: [["Crimson Surge", "Add 1 Success to a Force roll, even after the dice are rolled.", { risk: "Exhausted" }], ["Pulse Reader", "For the Scene, hear one person's heartbeat and know when they lie.", { setback: "Precision" }],
        ["Blood Ties", "Clear 1 Wound and its Injury from someone you touch, or deal ᴅᴍɢ 1 to a target within #Room.", { risk: "Angry" }], ["Thrall's Gaze", "One #Nonplayer who meets your eyes feels what you choose: fear, longing or calm.", { setback: "Reason" }]] },
    Clawborn: { blurb: "A predator lives in your blood, old as the first hunts.", can: "wake the beast in you, speak with wild things, push your senses and muscles past what a person can do",
      urge: "To hunt people: stalk someone and bring them down.",
      gifts: [["Fang and Claw", "Your unarmed hits deal ᴅᴍɢ 2, add 1 Boost die to Force rolls and ignore Exhausted this Scene.", { risk: "Angry" }], ["Threat Scent", "Smell every threat within #Field and learn what kind of thing it is.", { setback: "Reason" }],
        ["Pounce", "Move up to #Room and attack as one Action.", { risk: "Exhausted" }], ["Pack Call", "Wild animals nearby come when you call and do one simple thing for you.", { setback: "Influence" }]] },
    Shadebound: { blurb: "A living shadow is bound to your line.", can: "give your shadow a shape and a will, slip through dark places, wrap yourself in darkness",
      urge: "To terrify: make someone feel true dread, and watch.",
      gifts: [["Shroud", "Hide yourself or someone within #Step in shadow until they draw attention.", { riskWound: "target" }], ["Cold Heart", "Clear 2 Conditions and add 1 Boost die to Reason rolls this Scene.", { noBoost: true }],
        ["Shadow Hands", "Your shadow grabs, shoves or trips a target within #Room.", { risk: "Exhausted" }], ["Dark Door", "Step into one shadow and out of another you can see within #Field.", { setback: "Influence" }]] },
    Gravewalker: { blurb: "Your line has one foot in the grave.", can: "thin the veil between life and death, turn untouchable as a ghost for a moment, call and speak with the dead",
      urge: "To avenge the dead: do what an angry spirit asks.",
      gifts: [["Restless Spirit", "A spirit knocks a target within #Room Prone or shoves it one zone.", { risk: "Afraid" }], ["Grave Question", "A spirit here must answer one question truly.", { setback: "Influence" }],
        ["Mist Form", "Pass through walls and ignore one hit until your next turn.", { risk: "Exhausted" }], ["Last Rites", "When you'd make Face Death, clear 1 Wound instead.", { setback: "Force" }]] },
    Fatespinner: { blurb: "The fair folk touched your line, and fate bends near you.", can: "nudge fate aside, weave small illusions, find hidden secrets, change how people see and think",
      urge: "To meddle: play with someone's life for your own amusement.",
      gifts: [["Fey Charm", "Add 1 Boost die to Subterfuge rolls and ignore Ashamed this Scene.", { setback: "Willpower" }], ["Thread Pull", "Add 1 Success to any roll of yours, even after the dice are rolled.", { later: true }],
        ["Glamour", "Make a small illusion that fools the eye for the Scene.", { risk: "Ashamed" }], ["Secret Sight", "Learn one secret a person or place is hiding.", { setback: "Reason" }]] },
    Hexborn: { blurb: "Witchcraft runs in your line: curses, omens and ill luck.", can: "see misfortune coming and turn it aside, glimpse what might happen and what it hides",
      urge: "To bring ruin: cause someone a terrible misfortune.",
      gifts: [["Ill Omen", "Get a short vision of the nearest danger to someone you name.", { risk: "Afraid" }], ["Curse Mark", "A #Nonplayer you can see adds 1 Setback die to all its rolls this Scene.", { riskWound: "self" }],
        ["Turn Aside", "Turn 1 Threat on any roll you can see into an Advantage.", { setback: "Willpower" }], ["Hex Mirror", "When you mark a Wound this Scene, a target you can see takes ᴅᴍɢ 1.", { risk: "Angry" }]] },
    Rootwarden: { blurb: "Your line is bound to the old forests.", can: "wake the forces of nature, move plants and roots, hear what the wind carries, break something people built",
      urge: "To tear down: wreck a sign of towns and their ways.",
      gifts: [["Old Oak", "Add 1 Boost die to Willpower rolls and ignore Angry this Scene.", { setback: "Force" }], ["Bark Hide", "For the Scene, when you'd mark a Wound, roll a d6. On a 5 or 6, you don't.", { setback: "Influence" }],
        ["Grasping Roots", "Roots pin a target within #Room. It can't move until it breaks free.", { risk: "Exhausted" }], ["Wind Whispers", "Learn what was said near here in the last hour.", { setback: "Reason" }]] }
  };
  const DARK_THRESHOLDS = [9, 6, 3];
  function drawbackText(d) {
    if (d.setback) return `While marked, add 1 Setback die to ${d.setback} rolls.`;
    if (d.noBoost) return "While marked, your personality words add no Boost.";
    if (d.risk) return `Roll a d6 when you use it. On a 1, take ${d.risk}.`;
    if (d.riskWound) return d.riskWound === "self" ? "Roll a d6 when you use it. On a 1, you mark a Wound." : "Roll a d6 when you use it. On a 1, the one you hid marks a Wound.";
    if (d.later) return "Later, the Oracle adds a complication to a roll of its choice.";
    return "";
  }
  function giftOf(c, g) { const h = HERITAGES[c.heritage]; return h && h.gifts.find((x) => x[0] === g); }
  const STYLES = [
    ["Archer", "Your ranged attacks add 1 Boost die.", "Spend 2 Advantage on a ranged hit to hit a second target within #Step of the first."],
    ["Brawler", "Your unarmed strikes deal ᴅᴍɢ 1, and 2 Advantage knocks the target Prone.", "Your unarmed strikes deal ᴅᴍɢ 2."],
    ["Dualwielder", "With a weapon in each hand, upgrade 1 die on your melee attacks.", "Spend 2 Advantage on a hit to strike a second foe within #Touch."],
    ["Duelist", "With a one-handed weapon and your other hand empty, melee attacks against you add 1 Setback die.", "When a melee attack against you fails, make a free attack back."],
    ["Heavyhitter", "Ignore #Clumsy. With a #Two-Handed weapon, spend 2 Advantage on a hit to deal +1 ᴅᴍɢ.", "That costs only 1 Advantage."],
    ["Thrower", "Any weapon you hold can be thrown up to #Room, and it comes back to your hand at the end of your turn.", "Throw two weapons as one Action: one roll, and each deals its ᴅᴍɢ."]
  ];
  const FEATURES7 = [
    ["Iron Wall", "Your Take Cover Maneuver also covers a #Companion within #Touch."],
    ["Cleave", "When a hit drops a foe, make a free attack on another foe within #Touch."],
    ["Single Combat", "Against a single foe, add 1 Boost die to your attacks."],
    ["Grit Teeth", "Once per fight, clear 1 Wound and its Injury as a Maneuver."],
    ["Bodyguard", "When you Protect Another, upgrade 1 of the attacker's Difficulty dice."],
    ["Weapon Focus", "Choose a weapon group. Your Attacks with it upgrade 1 extra die."]
  ];
  const CAPSTONES = [
    ["Unbroken", "The first time you'd Face Death each fight, clear 2 Wounds and their Injuries instead."],
    ["Warlord", "On your side's turn, give every #Companion 1 Boost die."]
  ];
  const WARRIOR_LEVELS = [
    "Fighting Styles (Weapon Mastery + 1 Style) · 2 Dark Gifts",
    "A second Advancement",
    "No Mercy · learn or Master a Style",
    "A second Advancement",
    "Learn or Master a Style · a Dark Gift",
    "A second Advancement",
    "A Class Feature · learn or Master a Style",
    "A second Advancement",
    "Learn or Master a Style · a Dark Gift",
    "Learn or Master a Style · Unbroken or Warlord"
  ];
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
  FACES.darkness = FACES.proficiency; // the Darkness die is a d12 with Proficiency's faces
  const CODE_SYM = { s: "success", f: "failure", a: "advantage", t: "threat", T: "triumph", D: "despair" };
  const DIE_ORDER = ["proficiency", "ability", "boost", "challenge", "difficulty", "setback"];
  const ROLL_ORDER = ["darkness", ...DIE_ORDER];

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
    const own = ["darkness", "proficiency", "ability", "boost"].map((k) => die(k).repeat(pool[k] || 0)).join("");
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
    const faces = r.dice.map((d) => `<span class="face" title="${DICE[d.kind].name} rolled ${d.face}">${die(d.kind, false)}${d.kind === "darkness" ? `<b class="dk-n">${d.face}</b>` : ""}${d.syms.length ? d.syms.map((x) => sym(CODE_SYM[x])).join("") : '<span class="blank">blank</span>'}</span>`).join("");
    let read = r.success ? "Success" : "Failure";
    if (r.success && n.adv < 0) read = "Success, with Threat left over";
    return `<div class="result">
      <div class="row" style="justify-content:space-between;flex-wrap:wrap"><span class="verdict ${r.success ? "win" : "lose"}">${read}</span>${label ? `<span class="sm">${esc(label)}</span>` : ""}</div>
      <div class="net">${parts.join("")}</div>
      <div class="faces">${faces}</div>
      ${r.darkness ? `<div class="dk-line ${r.darkness.comp ? "comp" : ""}">${die("darkness", false)} Darkness rolled <b>${r.darkness.face}</b> against ${r.darkness.threshold}+: ${r.darkness.comp ? "<b>a darkness complication.</b> The Oracle makes a Move from your heritage or your Urge, on top of anything Threat or Despair buys." : "no complication."}</div>` : ""}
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
      edition: 2, cls: "warrior", updated: Date.now(),
      name: "", ancestry: "", level: 1, xp: 0,
      personality: ["", "", ""],
      approaches: { Force: 3, Precision: 2, Willpower: 2, Subterfuge: 2, Reason: 1, Influence: 1 },
      training: [{ word: "Swordplay", rank: 2 }, { word: "", rank: 1 }, { word: "", rank: 1 }],
      wounds: [0, 1, 2, 3].map(() => ({ on: false, injury: "" })),
      conditions: {}, burdens: {}, otherBurden: "",
      position: { zone: "", engaged: "" },
      styles: {}, noMercyUsed: false, feature7: "", capstone: "", paths: ["", "", "", ""],
      heritage: "", gifts: [], giftMarks: {}, heritageMarks: 0,
      talismans: [{ name: "", kindled: false }, { name: "", kindled: false }, { name: "", kindled: false }],
      drive: "", flaws: "", notes: ""
    };
  }

  let chars = load(STORE_KEY, {});
  let currentId = load(CUR_KEY, null);
  if (!chars[currentId]) currentId = Object.keys(chars)[0] || null;
  let tab = load(TAB_KEY, "sheet");
  const rollState = { approach: "Force", training: 0, fits: false, boost: 0, setback: 0, diff: 2, oppUp: 0, ownUp: 0, callHeritage: false };
  let lastSheetRoll = null;
  const freeDice = { darkness: 0, proficiency: 0, ability: 2, boost: 0, challenge: 0, difficulty: 2, setback: 0 };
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
  function giftSlots(level) { return 2 + (level >= 5 ? 1 : 0) + (level >= 9 ? 1 : 0); }
  function canExplore(c) { return !!HERITAGES[c.heritage] && !c.conditions.Torn && (c.heritageMarks || 0) < 3; }

  function autoSetbacks(c, approach) {
    const out = [];
    if (c.conditions.Angry && ["Reason", "Precision", "Subterfuge"].includes(approach)) out.push("Angry");
    if (c.conditions.Exhausted && ["Force", "Willpower", "Influence"].includes(approach)) out.push("Exhausted");
    c.wounds.forEach((w) => {
      if (!w.on || !w.injury) return;
      const inj = INJURIES.find((i) => i.name === w.injury);
      if (inj && inj.hits.includes(approach)) out.push(inj.name);
    });
    (c.gifts || []).forEach((g) => {
      const gf = giftOf(c, g);
      if (gf && c.giftMarks[g] && gf[2].setback === approach) out.push(g);
    });
    return out;
  }

  function buildPool(c) {
    const A = c.approaches[rollState.approach] || 0;
    const tr = c.training[rollState.training - 1];
    let T = tr && tr.word ? tr.rank : 0;
    if (c.conditions.Afraid) T = 0;
    let prof = Math.min(A, T);
    let abil = Math.max(A, T) - prof;
    const ownUp = rollState.ownUp;
    for (let i = 0; i < ownUp; i++) { if (abil > 0) { abil--; prof++; } else abil++; }
    const noBoostGift = (c.gifts || []).some((g) => { const gf = giftOf(c, g); return gf && c.giftMarks[g] && gf[2].noBoost; });
    const fits = rollState.fits && !c.conditions.Ashamed && !noBoostGift;
    const boost = (fits ? 1 : 0) + rollState.boost;
    const autos = autoSetbacks(c, rollState.approach);
    const setback = rollState.setback + autos.length;
    let diff = rollState.diff, chal = 0;
    const oppUp = rollState.oppUp;
    const darkness = rollState.callHeritage && canExplore(c) ? 1 : 0;
    for (let i = 0; i < oppUp; i++) { if (diff > 0) { diff--; chal++; } else diff++; }
    return { pool: { darkness, proficiency: prof, ability: abil, boost, challenge: chal, difficulty: diff, setback }, autos, trainingWord: tr && tr.word ? tr.word : "" };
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
      const injOpts = `<option value="">Injury…</option>` + INJURIES.map((j, k) => `<option value="${j.name}" ${w.injury === j.name ? "selected" : ""}>${k + 1}. ${j.name}</option>`).join("");
      const inj = INJURIES.find((j) => j.name === w.injury);
      return `<div class="wound">${cb(`wounds.${i}.on`, w.on, `Wound ${i + 1}`, "big")}
        <div class="grow"><div class="row" style="justify-content:space-between"><span class="sc" style="font-size:16px">${["First", "Second", "Third", "Fourth"][i]} Wound</span>
        ${i === 3 ? '<span class="sm">out of the fight: Face Death</span>' : ""}</div>
        <div class="row"><select data-f="wounds.${i}.injury" aria-label="Injury for Wound ${i + 1}">${injOpts}</select><button class="btn small ghost" data-act="rollinj" data-i="${i}" title="Roll a d6 Injury">d6</button></div>
        ${inj ? `<span class="sm">${esc(inj.text)}</span>` : ""}</div></div>`;
    }).join("");
    const conds = CONDITIONS.map((k) => `<label class="row" title="${esc(k.text)}">${cb(`conditions.${k.name}`, c.conditions[k.name], k.name)}<span>${k.name}</span><span class="sm grow">${esc(k.text)}</span></label>`).join("");
    const burdens = BURDENS.map(([n, cure]) => `<label class="row">${cb(`burdens.${n}`, c.burdens[n], n)}<span style="width:104px">${n}</span><span class="sm">${esc(cure)}</span></label>`).join("");
    const used = styleUsed(c), slots = styleSlots(lvl);
    const styles = STYLES.map(([n, l, m]) => {
      const r = c.styles[n] || 0;
      return `<div class="style-row"><span title="${esc(l)}" style="font-size:17px">${n}</span><span class="c"><input type="checkbox" class="cb" data-act="style" data-s="${n}" data-v="1" ${r >= 1 ? "checked" : ""} aria-label="${n} learned"></span><span class="c"><input type="checkbox" class="cb" data-act="style" data-s="${n}" data-v="2" ${r >= 2 ? "checked" : ""} ${r < 1 ? "disabled" : ""} aria-label="${n} mastered"></span></div>
        ${r ? `<div class="sm" style="margin:-4px 0 4px">${md(l)}${r >= 2 ? " <b>Mastered:</b> " + md(m) : ""}</div>` : ""}`;
    }).join("");
    const levels = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `<button class="lvl ${n <= lvl ? "on" : ""} ${[3, 7, 10].includes(n) ? "key" : ""}" data-act="level" data-v="${n}" title="Level ${n}: ${esc(WARRIOR_LEVELS[n - 1])}" aria-label="Level ${n}">${n}</button>`).join("");
    const xp = [0, 1, 2, 3, 4].map((i) => `<button class="pip ${i < c.xp ? "on" : ""}" style="border-radius:0;width:18px;height:18px" data-act="xp" data-v="${i + 1}" aria-label="Experience ${i + 1}"></button>`).join("");
    const her = HERITAGES[c.heritage];
    c.gifts = (c.gifts || []).filter((g) => giftOf(c, g)); // drop Gifts that no longer exist
    const herOpts = `<option value="">Choose a Dark Heritage…</option>` + Object.keys(HERITAGES).map((h) => `<option ${c.heritage === h ? "selected" : ""}>${h}</option>`).join("");
    const gSlots = giftSlots(lvl);
    const known = her ? her.gifts.filter(([g]) => c.gifts.includes(g)) : [];
    const unknown = her ? her.gifts.filter(([g]) => !c.gifts.includes(g)) : [];
    const full = c.gifts.length >= gSlots;
    const giftCard = ([g, what, dr]) => {
      const marked = !!c.giftMarks[g];
      return `<div class="gift ${marked ? "marked" : ""}">
        <div class="row"><button class="gbox ${marked ? "on" : ""}" data-act="${marked ? "cleargift" : "usegift"}" data-g="${esc(g)}" aria-pressed="${marked}" aria-label="${marked ? "Clear the mark on " : "Mark to use "}${esc(g)}" title="${marked ? "Marked: clear it only by giving in, Gloamwine, or a Talisman" : "Mark to use: no roll, no Action"}"></button>
          <b class="grow">${esc(g)}</b>${marked ? '<span class="sm dk-tag">marked</span>' : ""}<button class="btn small ghost" data-act="gift" data-g="${esc(g)}" aria-label="Forget ${esc(g)}" title="Forget this Gift">✕</button></div>
        <div class="sm">${md(what)}</div><div class="sm dk-draw">${esc(drawbackText(dr))}</div></div>`;
    };
    const gifts = her ? known.map(giftCard).join("") + (unknown.length ? `<details class="mini" ${known.length ? "" : "open"}><summary>${full ? "Other Gifts of your heritage" : `Choose ${gSlots - c.gifts.length} more Gift${gSlots - c.gifts.length > 1 ? "s" : ""}`}</summary>
        ${unknown.map(([g, what, dr]) => `<div class="gift learn"><div class="row"><b class="grow">${esc(g)}</b><button class="btn small" data-act="gift" data-g="${esc(g)}" ${full ? "disabled" : ""}>Learn</button></div><div class="sm">${md(what)}</div><div class="sm dk-draw">${esc(drawbackText(dr))}</div></div>`).join("")}</details>` : "")
      : `<span class="sm">Pick a heritage to see its Dark Gifts.</span>`;
    const track = [0, 1, 2].map((i) => `<button class="dk-box ${i < c.heritageMarks ? "on" : ""}" data-act="hmark" data-v="${i + 1}" aria-label="Heritage box ${i + 1}, complication on ${DARK_THRESHOLDS[i]} or more"><span>${DARK_THRESHOLDS[i]}+</span></button>`).join("");
    const anyMark = c.heritageMarks || Object.values(c.giftMarks || {}).some(Boolean);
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
          <div class="sm">An expert in arms. Key Approach: Force. A personality word that fits the roll adds a ${die("boost")} Boost die.</div>
        </div>
      </div>

      <div class="cols">
        <div class="col">
          <div class="box"><h2 class="hd">APPROACHES <small>3, 2, 2, 2, 1, 1 at the start</small></h2>${approaches}
            <div class="sm">Each point is one ${die("ability")} Ability die.</div></div>
          <div class="box"><h2 class="hd">PERSONALITY</h2><div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px">${personality}</div>
            <div class="sm">One that fits adds 1 ${die("boost")} Boost. Ashamed shuts this off.</div></div>
          <div class="box"><h2 class="hd">TRAINING <button class="btn small ghost" data-act="addtrain">＋ word</button></h2>${training}
            <div class="sm">Roll the higher of approach and rank in ${die("ability")}, then upgrade as many as the lower to ${die("proficiency")}. Afraid makes training 0. Suggested: Swordplay, Axes and Hammers, Spears, Archery, Brawling, Shields, Soldiering, Tactics, Intimidation.</div></div>
          ${drawRollBox(c)}
          ${X.left}
        </div>

        <div class="col">
          <div class="box"><h2 class="hd">WOUNDS AND INJURIES</h2>${wounds}
            <div class="sm">A hit marks Wounds equal to its ᴅᴍɢ. Each Wound brings an Injury until it heals.</div></div>
          <div class="box"><h2 class="hd">CONDITIONS</h2>${conds}
            <div class="sm">Anything that clears a Condition clears one: 2 ${sym("advantage")}, Recover, your Drive, Take a Breather, Make Camp. Taking one you have marks a Wound. None of them locks.</div></div>
          <div class="box"><h2 class="hd">BURDENS</h2><div class="sm">Only their own cure ends them.</div>${burdens}
            <div class="sc sm" style="margin-top:6px">Banes</div>${X.banes}
            <div class="row"><span class="sm" style="width:58px">Other</span>${txt("otherBurden", c.otherBurden, "another Burden the Oracle gives you")}</div></div>
          <div class="box"><h2 class="hd">POSITION</h2>
            <div class="row"><span class="sm" style="width:70px">Zone</span>${txt("position.zone", c.position.zone, "the bridge, the riverbank…")}</div>
            <div class="row"><span class="sm" style="width:70px">Engaged</span>${txt("position.engaged", c.position.engaged, "who you're in melee with")}</div>
            <div class="sm">Engaged is #Touch. Your zone is #Step and #Room, the next zone is #Field, farther is #Horizon. The <button class="linkish" data-act="tab" data-v="battle">Battle tab</button> shows everyone at once.</div></div>
          ${X.mid}
        </div>

        <div class="col">
          <div class="box"><h2 class="hd">FIGHTING STYLES <small>${used} of ${slots} picks</small></h2>
            <div class="sm"><b>Weapon Mastery.</b> Attack with Force or Precision using any weapon.</div>
            <div class="style-row sm"><span></span><span class="c">Learned</span><span class="c">Mastered</span></div>${styles}
            <div class="sm">Learn 1 at Level 1. At 3, 5, 7, 9 and 10, learn a new Style or Master one you know.</div></div>
          <div class="box"><h2 class="hd">LEVELS</h2><div class="levels">${levels}</div>
            <div class="sm"><b>Level ${lvl}:</b> ${esc(WARRIOR_LEVELS[lvl - 1])}</div>
            ${lvl >= 3 ? `<div class="feature"><div class="row" style="justify-content:space-between"><span class="sc">Level 3 · No Mercy</span><label class="row sm">used this Scene ${cb("noMercyUsed", c.noMercyUsed, "No Mercy used")}</label></div><div class="sm">Once per Scene, upgrade 2 dice in an Attack's pool. If that hit drops the foe, you can use No Mercy again this Scene.</div></div>` : `<div class="sm">Level 3: No Mercy. Level 7: a Class Feature. Level 10: Unbroken or Warlord.</div>`}
            ${f7}${cap}
            <div class="row" style="gap:6px"><span class="sm" style="margin-right:4px">Experience</span>${xp}<span class="grow"></span>${c.xp >= 5 && lvl < 10 ? '<button class="btn small" data-act="levelup">Level Up</button>' : ""}</div>
            <div class="sm">Mark Experience from End the Session and the Train downtime. Five boxes fill a Level. Each Level Up: choose 1 Advancement, add 1 training rank, and take your Level's Feature.</div></div>
          ${X.right.replace(/^\s*/, "")}
          ${X.paths}
          <div class="box"><h2 class="hd">DARK HERITAGE</h2>
            <select data-f="heritage" aria-label="Dark Heritage">${herOpts}</select>
            ${her ? `<div class="sm"><i>${esc(her.blurb)}</i> You can ${esc(her.can)}.</div>
            <div class="dk-track"><span class="sc sm">Explore</span>${track}<span class="sm grow">${c.heritageMarks >= 3 ? "All 3 marked: you can't explore it again until the marks clear." : `Mark the next box and roll the ${die("darkness")} Darkness die with your pool. If it shows ${DARK_THRESHOLDS[c.heritageMarks]} or more, the darkness adds a complication.`}</span></div>
            <div class="hd" style="font-size:13px;border:0;padding:0;margin-top:4px">DARK GIFTS <small>${c.gifts.length} of ${gSlots}</small></div>
            <div class="sm">Mark a Gift's box to use it: no roll and no Action, even in the middle of a roll. It stays marked, with its drawback, until the marks clear.</div>${gifts}
            <div class="dk-urge"><div><span class="sc">Urge</span> ${esc(her.urge)}</div><div class="sm">Every mark makes it stronger. Resist and the marks stay. Give in and they all clear.</div>
              <div class="row" style="flex-wrap:wrap"><button class="btn small" data-act="givein" ${anyMark ? "" : "disabled"}>Give In: clear every mark</button><button class="btn small ghost" data-act="gloam" ${anyMark || c.wounds.some((w) => w.on) ? "" : "disabled"} title="A rare dark draught the Oracle puts in the world">Drink Gloamwine</button></div></div>` : `<span class="sm">Pick a heritage to see its powers, Gifts and Urge.</span>`}</div>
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
      <div class="row" style="flex-wrap:wrap"><select data-r="approach" aria-label="Approach">${aOpts}</select><select data-r="training" aria-label="Training word">${tOpts}</select>
      <select data-r="diff" aria-label="Difficulty">${dOpts}</select></div>
      <label class="row sm"><input type="checkbox" class="cb" data-r="fits" ${rollState.fits ? "checked" : ""} ${c.conditions.Ashamed ? "disabled" : ""}> a personality word fits${c.conditions.Ashamed ? " (Ashamed)" : ""}</label>
      <div class="row sm" style="flex-wrap:wrap;gap:6px 14px">
        <span class="row" style="gap:6px">${die("boost", false)} help ${counter("boost", "Boost")}</span>
        <span class="row" style="gap:6px">${die("setback", false)} harm ${counter("setback", "Setback")}</span>
        <span class="row" style="gap:6px">upgrade mine ${counter("ownUp", "upgrades")}</span>
        <span class="row" style="gap:6px">upgrade theirs ${counter("oppUp", "Oracle upgrades")}</span>
      </div>
      ${c.heritage ? `<label class="row sm"><input type="checkbox" class="cb" data-r="callHeritage" ${rollState.callHeritage && canExplore(c) ? "checked" : ""} ${canExplore(c) ? "" : "disabled"}> ${die("darkness", false)} explore my ${esc(c.heritage)}: mark the next box and roll the Darkness die${canExplore(c) ? ` (complication on ${DARK_THRESHOLDS[c.heritageMarks]}+)` : c.conditions.Torn ? " (Torn)" : " (all 3 boxes marked)"}</label>` : ""}
      ${poolHtml(pool)}
      ${autos.length ? `<div class="sm">Added ${die("setback", false)} for: ${autos.map(esc).join(", ")}</div>` : ""}
      ${c.conditions.Afraid && rollState.training ? '<div class="sm">Afraid: training counts as 0.</div>' : ""}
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
      case "rollinj": c.wounds[n(t.dataset.i)].injury = INJURIES[rand(6)].name; c.wounds[n(t.dataset.i)].on = true; save(); rerender(); break;
      case "style": {
        const s = t.dataset.s, v = n(t.dataset.v), cur = c.styles[s] || 0;
        c.styles[s] = cur >= v ? v - 1 : v;
        save(); rerender(); break;
      }
      case "level": c.level = n(t.dataset.v); save(); rerender(); break;
      case "xp": c.xp = c.xp === n(t.dataset.v) ? n(t.dataset.v) - 1 : n(t.dataset.v); save(); rerender(); break;
      case "levelup":
        if (c.level < 10) { c.level++; c.xp = 0; save(); rerender(); setStatus(`Level ${c.level}: ${WARRIOR_LEVELS[c.level - 1]}. Also choose an Advancement and add 1 training rank or a new training word.`); }
        break;
      case "hmark": { const v = n(t.dataset.v); c.heritageMarks = c.heritageMarks === v ? v - 1 : v; save(); rerender(); break; }
      case "givein": c.heritageMarks = 0; c.giftMarks = {}; rollState.callHeritage = false; save(); rerender(); setStatus("You gave in to your Urge. Every mark on your heritage and Gifts is clear."); break;
      case "gloam": c.heritageMarks = 0; c.giftMarks = {}; c.wounds.forEach((w) => { w.on = false; w.injury = ""; }); save(); rerender(); setStatus("Gloamwine: every mark and every Wound is clear. The Oracle says what else it does."); break;
      case "usegift": {
        const g = t.dataset.g, gf = giftOf(c, g);
        if (!gf || c.giftMarks[g]) break;
        if (c.conditions.Torn) { setStatus("Torn: you can't use Dark Gifts until it clears."); break; }
        c.giftMarks[g] = true;
        let msg = `${g}: marked. ${gf[1]}`;
        if (gf[2].risk || gf[2].riskWound) {
          const r6 = rand(6) + 1;
          if (r6 !== 1) msg += ` The d6 rolled ${r6}: no harm.`;
          else if (gf[2].risk) { c.conditions[gf[2].risk] = true; msg += ` The d6 rolled 1: you take ${gf[2].risk}.`; }
          else if (gf[2].riskWound === "self") { const w = c.wounds.find((x) => !x.on); if (w) w.on = true; msg += " The d6 rolled 1: you mark a Wound. Roll its Injury."; }
          else msg += " The d6 rolled 1: the one you hid marks a Wound.";
        }
        if (gf[2].later) msg += " The Oracle notes a complication for later.";
        save(); rerender(); setStatus(msg); break;
      }
      case "cleargift": delete c.giftMarks[t.dataset.g]; save(); rerender(); break;
      case "gift": {
        const g = t.dataset.g;
        if (c.gifts.includes(g)) { c.gifts = c.gifts.filter((x) => x !== g); delete c.giftMarks[g]; }
        else if (c.gifts.length < giftSlots(c.level)) c.gifts.push(g);
        save(); rerender(); break;
      }
      case "rs": rollState[t.dataset.k] = Math.max(0, Math.min(8, rollState[t.dataset.k] + n(t.dataset.d))); rerender(); break;
      case "sheetroll": {
        const { pool, trainingWord } = buildPool(c);
        const r = rollPool(pool);
        let label = `${rollState.approach}${trainingWord ? " + " + trainingWord : ""}, ${DIFFICULTIES[rollState.diff]}`;
        if (pool.darkness) {
          const d = r.dice.find((x) => x.kind === "darkness");
          const threshold = DARK_THRESHOLDS[c.heritageMarks];
          r.darkness = { face: d.face, threshold, comp: d.face >= threshold };
          c.heritageMarks++; rollState.callHeritage = false; label += ", explored " + c.heritage; save();
        }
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
    save();
    if (final && (t.type === "checkbox" || t.tagName === "SELECT")) rerender();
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
        const c = Object.assign(base, src, { id: base.id, updated: Date.now() });
        chars[c.id] = c; currentId = c.id; save(); rerender();
        setStatus(`Imported ${c.name || "a character"}.`);
      } catch (err) {
        setStatus("That file isn't a second-edition character. Characters from the current sheet stay on the current sheet.");
      }
      input.value = "";
    };
    rd.readAsText(f);
  }

  // Keep heritage gifts in step with the heritage.
  document.addEventListener("change", (e) => {
    if (e.target.dataset && e.target.dataset.f === "heritage") {
      const c = ch();
      if (c) { c.gifts = []; c.giftMarks = {}; c.heritageMarks = 0; save(); rerender(); }
    }
  });

  window.BH2E_H = { txt, cb, ch, save, rerender, chars: () => chars };
  if (!["sheet", "roll", "battle", "rules", "moves", "library"].includes(tab)) tab = "sheet";
  renderAll(false);
  setStatus(ch() ? "Saved in this browser" : "Ready");
})();
