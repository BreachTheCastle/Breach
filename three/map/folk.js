/* A made figure for people on the map who have none of their own.

   Only with the look on.  Somebody without a figure, a photo or a model gets one
   of the ready recipes below (three/FIGURES.md), picked by a number made from
   their name, so everybody at the table sees the same one every time.  Nothing is
   stored: the recipe lives only in the token this file hands back.

   Who counts as a person is told from the kind and the name alone, because that is
   all a player's device knows: everybody in the party, and foes whose name says
   what they do (guard, bandit, archer, priest ...) and holds no word for
   something that is not a person.  All others keep their plain shape. */

const RANGER = ["ranger_body", "ranger_arms", "ranger_legs", "ranger_feet"], PEASANT = ["peasant_body", "peasant_arms", "peasant_legs", "peasant_feet"];
const READY = {
  guard: [
    { wear: [...RANGER, "plate_chest", "plate_bracer"], hat: "helm_round", hold: { r: "w_spear", l: "", out: 1 } },
    { wear: [...RANGER, "plate_chest", "plate_gorget", "plate_greave"], hat: "helm_round", hold: { r: "w_sword", l: "shield_kite", out: 1 } },
    { wear: [...RANGER, "plate_chest", "plate_pauldron", "plate_tasset", "plate_greave"], hat: "helm_great", hold: { r: "w_mace", l: "shield_round", out: 1 } },
  ],
  fighter: [
    { wear: [...RANGER, "ranger_belts", "ranger_bracers", "ranger_pauldron"], hold: { r: "w_sword", l: "", out: 1 } },
    { wear: ["ranger_body", "ranger_arms", "peasant_legs", "ranger_feet", "ranger_bracers"], hold: { r: "w_axe", l: "shield_wood", out: 1 } },
    { wear: [...RANGER, "ranger_belts", "ranger_kneepads"], hold: { r: "w_sword", l: "w_dagger", out: 1 } },
    { wear: ["peasant_body", "ranger_arms", "ranger_legs", "ranger_feet", "ranger_belts"], hold: { r: "w_greataxe", l: "", out: 1 } },
  ],
  archer: [
    { wear: [...RANGER, "ranger_hood", "ranger_bracers"], hold: { r: "w_bow", l: "", out: 1 }, back: "back_quiver" },
    { wear: ["ranger_body", "ranger_arms", "peasant_legs", "ranger_feet", "ranger_belts"], hat: "hat_wide", hold: { r: "w_bow", l: "", out: 1 }, back: "back_quiver" },
    { wear: [...RANGER, "ranger_belts"], hold: { r: "w_crossbow", l: "", out: 1 }, back: "back_quiver" },
  ],
  caster: [
    { wear: [...PEASANT], hat: "hat_wizard", hold: { r: "w_staff", l: "", out: 1 } },
    { wear: ["ranger_body", "peasant_arms", "peasant_legs", "ranger_feet", "ranger_hood"], hold: { r: "w_staff", l: "", out: 1 } },
    { wear: ["peasant_body", "peasant_arms", "ranger_legs", "ranger_feet"], hat: "circlet", hold: { r: "w_wand", l: "item_book", out: 1 } },
  ],
  common: [
    { wear: [...PEASANT] },
    { wear: [...PEASANT], hat: "hat_wide" },
    { wear: ["peasant_body", "peasant_arms", "peasant_legs", "ranger_feet"], back: "back_pack" },
  ],
};
/* What a person may wear in place of a piece above, or on top of it, so that two bandits
   with the same axe are still two people.  Each line: how often (0 to 1), then what. */
const SWAPS = {
  guard: [[0.35, "plate_tasset"], [0.3, "plate_gorget"], [0.3, "plate_pauldron"], [0.3, "ranger_kneepads"], [0.3, "peasant_legs"], [0.25, "peasant_feet"]],
  fighter: [[0.4, "peasant_legs"], [0.35, "peasant_feet"], [0.3, "peasant_arms"], [0.3, "ranger_kneepads"], [0.35, "ranger_bracers"], [0.4, "ranger_belts"], [0.25, "plate_chest"], [0.22, "plate_pauldron"], [0.22, "plate_greave"], [0.2, "ranger_hood"]],
  archer: [[0.35, "peasant_legs"], [0.35, "peasant_feet"], [0.3, "ranger_kneepads"], [0.4, "ranger_belts"], [0.3, "ranger_bracers"]],
  caster: [[0.35, "ranger_legs"], [0.35, "ranger_feet"], [0.4, "ranger_belts"], [0.3, "ranger_hood"]],
  common: [[0.3, "ranger_legs"], [0.35, "ranger_feet"], [0.3, "ranger_belts"], [0.2, "ranger_arms"]],
};
const PLACE = { body: "torso", hood: "head", pauldron: "shoulder" };
const placeOf = part => { const [set, what] = part.split("_"); return set === "plate" ? part : PLACE[what] || what; };

/* The dyes a person like this can pay for, for the main cloth, and what everybody's
   trousers are made of: wool as the sheep wore it, bark, weld, woad, madder, smoke. */
const COAT = {
  guard: ["#22315c", "#8e2420", "#2f4a34", "#2c4468", "#742028", "#b0842f"],
  fighter: ["#7a2f20", "#5c5f2e", "#3a3a40", "#6e5a40", "#8a5a26", "#34503e", "#5a2430", "#80705a", "#33466a"],
  archer: ["#2f4a34", "#5c5f2e", "#6a5236", "#3e5a4e", "#80602e", "#4c5058"],
  caster: ["#3a2f5c", "#6a1f28", "#1f5558", "#27365e", "#a8925e", "#4a2c48"],
  common: ["#8c8270", "#cdbb95", "#5a6a70", "#9a5226", "#7c8058", "#a08a5a", "#74404a", "#5e7488"],
};
const TROUSERS = ["#8c7c62", "#6b5f52", "#4c5a68", "#62633c", "#303c5c", "#643428", "#46434a", "#94763e", "#a59878", "#4e3c30"];
const HIDE = ["#ffffff", "#e0bd98", "#c8a084", "#a08478", "#8c8064", "#6e5248", "#585250", "#b46e4c"];      /* laid over painted leather: white leaves it as it is */
const METAL = { guard: ["#8d949f", "#a3a8b0", "#b08a4a", "#7c8290"], fighter: ["#8d949f", "#8e5c34", "#6c6e78", "#b08a4a", "#7d7468"], archer: ["#8e5c34", "#6c6e78", "#b08a4a"], caster: ["#c79a3c", "#c4c8cf", "#b0842f", "#8e5c34"], common: ["#8e5c34", "#7d7468", "#6c6e78"] };

/* A dye after some years: age fades it toward gray, light makes it paler or darker. */
function worn(hex, age, light) {
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)), y = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11, gray = [1.05, 1, 0.92];
  return "#" + c.map((v, i) => Math.max(0, Math.min(255, Math.round((v + (y * gray[i] - v) * age) * light))).toString(16).padStart(2, "0")).join("");
}
const bright = hex => [1, 3, 5].reduce((n, i, k) => n + parseInt(hex.slice(i, i + 2), 16) * [0.3, 0.59, 0.11][k], 0);
const SKIN = ["#ffffff", "#f7e6d6", "#f1dcc4", "#e2c4a8", "#d3b193", "#bd9a7c", "#a98468", "#80604c"], HAIR = ["#15110f", "#241a16", "#33241c", "#4a2c1c", "#573421", "#7a3c1e", "#76502f", "#94723f", "#b08c54", "#8c8680", "#b4aca2"], DARK = ["#15110f", "#1c1512", "#241a16", "#33241c", "#8c8680"];

/* what somebody does, as names say it; the first line that fits counts */
const DOES = [
  ["archer", /\b(archer|bow(wo)?man|bowmen|crossbow(wo)?man|crossbowmen|marks(wo)?man|marksmen|sniper|hunter|huntress|ranger|scout|lookout|poacher)s?\b/i],
  ["caster", /\b(mage|wizard|witch|warlock|sorcerer|sorceress|cultist|fanatic|priest|priestess|acolyte|shaman|druid|necromancer|enchanter|enchantress|conjurer|monk|oracle)(es|s)?\b/i],
  ["guard", /\b(guard|guards(wo)?man|guardsmen|soldier|knight|watch(wo)?man|watchmen|sentry|sentries|city watch|trooper|footman|footmen|gatekeeper|jailer|captain|sergeant)s?\b/i],
  ["fighter", /\b(bandit|robber|highway(wo)?man|highwaymen|thief|thieves|thug|brigand|pirate|raider|mercenary|mercenaries|warrior|fighter|gladiator|assassin|smuggler|outlaw|rogue|swords(wo)?man|swordsmen|duelist|rider|driver|coach(wo)?man)s?\b/i],
  ["common", /\b(villager|farmer|peasant|merchant|trader|towns(wo)?man|townsfolk|commoner|servant|maid|innkeeper|barkeep|baker|miller|fisher(wo)?man|shepherd|beggar|noble|lord|lady|child|messenger|scholar)s?\b/i],
];
/* words for what is not a person, whatever else the name says */
const NOT = /\b(dead|undead|deathless|grave|tomb guard\w*|crypt|skelet\w+|bones?|zombies?|ghouls?|ghosts?|specters?|wraiths?|liche?s?|vampires?|mumm(y|ies)|clockwork|stone|iron|golems?|constructs?|automat\w+|statues?|armou?rs?|dragons?|drakes?|wyrms?|wol(f|ves)|bears?|boars?|rats?|bats?|snakes?|spiders?|beetles?|crows?|ravens?|dogs?|hounds?|cats?|horses?|lizards?|toads?|ooze|slimes?|trolls?|ogres?|giants?|goblins?|kobolds?|demons?|devils?|imps?|fiends?|elementals?|wisps?|spirits?|shades?|shadows?|fey|fae|fairy|treants?|plants?|fung\w+|hydras?|harp(y|ies)|gargoyles?|minotaurs?|beasts?|monsters?|creatures?|swarms?)\b/i;

/** A number from a name: the same name gives the same number on every device. */
export function nameNumber(s) { let h = 2166136261; for (const c of String(s || "").trim().toLowerCase()) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; return (h ^ (h >>> 13)) >>> 0; }

/** What a person does: guard, fighter, archer, caster or common, or "" for somebody who is no person as far as a name can tell. */
export function doesWhat(t) {
  const name = String(t.name || "");
  if (t.kind === "foe") { if (NOT.test(name)) return ""; const l = DOES.find(([, re]) => re.test(name)); return l ? l[0] : ""; }
  if (t.kind !== "pc") return "";
  const l = DOES.find(([, re]) => re.test(name)); return l ? l[0] : ["fighter", "archer", "caster", "guard"][nameNumber(name + " does") % 4];
}

/** The recipe for a kind of person and a name. */
export function readyRecipe(does, name) {
  let n = nameNumber(name + " " + does);
  const pick = list => { const i = n % list.length; n = Math.imul(n ^ (n >>> 11), 2654435761) >>> 0; n ^= n >>> 16; n >>>= 0; return list[i]; }, some = spread => pick([-1, -0.6, -0.3, 0, 0.3, 0.6, 1]) * spread;
  const often = p => pick(HUNDRED) < p * 100, from = (a, b) => a + (b - a) * pick(HUNDRED) / 99;
  const r = pick(READY[does]), body = pick(["m", "f"]), beard = body === "m" ? pick(["", "", "full"]) : "";
  /* one piece for each place; a swap takes the place of what was there.  A hat leaves no room for a hood. */
  const wear = new Map(r.wear.map(p => [placeOf(p), p]));
  for (const [p, part] of SWAPS[does]) if (often(p) && !(part === "ranger_hood" && r.hat)) wear.set(placeOf(part), part);
  /* trousers never have the coat's own depth, or the two run together from afar */
  const tone = pick(SKIN), coat = pick(COAT[does]), others = TROUSERS.filter(c => Math.abs(bright(c) - bright(coat)) > 18), age = does === "guard" ? 0.25 : does === "common" ? 0.5 : 0.4;
  return { v: 2, body, shape: { height: some(0.55), shoulders: some(0.45), waist: some(0.5), chest: some(0.3), arms: some(0.35), head: some(0.15) }, wear: [...wear.values()], hair: pick(body === "m" ? ["parted", "buzzed", "long", "parted"] : ["long", "buns", "parted", "buns"]), beard, hat: r.hat || "",
    colors: { skin: tone, hair: pick(SKIN.indexOf(tone) > 4 ? DARK : HAIR), cloth1: worn(coat, from(0, age), from(0.85, 1.25)), cloth2: worn(pick(others), from(0, age), from(0.8, 1.2)), leather: pick(HIDE), metal: pick(METAL[does]) }, hold: { r: "", l: "", out: 1, ...r.hold }, back: r.back || "", size: 1 };
}

const HUNDRED = [...Array(100).keys()];
const made = new Map();
/** The same token, or a copy of it with a ready figure for somebody who has none. */
export function folkOf(t) {
  if (!window.BHLOOK || !t || t.fig || t.mini || t.pic || t.cut || t.rig || (t.kind !== "foe" && t.kind !== "pc")) return t;
  const key = t.kind + "|" + (t.name || "");
  if (!made.has(key)) { if (made.size > 500) made.clear(); const does = doesWhat(t); made.set(key, does ? readyRecipe(does, t.name) : null); }
  const fig = made.get(key);
  return fig ? { ...t, fig } : t;
}
