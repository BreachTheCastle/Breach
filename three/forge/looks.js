/* Colours to choose from, the figure one starts with, and Surprise me. */

/* ------------------------------------------------- what is really on screen */

/* The recipe's skin, eyes and leather are tints laid over painted pictures.
   These are the pictures' own middle colours, so a swatch can show what one
   will see, and a colour asked for can be turned back into a tint. */
const lin = v => v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4), out = v => v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
const rgb = c => [1, 3, 5].map(i => lin(parseInt(c.slice(i, i + 2), 16) / 255));
const hex = a => "#" + a.map(v => Math.round(Math.max(0, Math.min(1, out(Math.max(0, Math.min(1, v))))) * 255).toString(16).padStart(2, "0")).join("");
const luma = c => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
/* grey: how much of the painting's own colour a dark tint takes out (the
   engine does this for skin, or deep brown would turn to brick) */
function over(base, grey) {
  const B = rgb(base), under = t => { const d = (1 - luma(t)) * grey; return B.map(v => v + (luma(B) - v) * d); };
  return {
    seen: t => { const T = rgb(t); return hex(under(T).map((v, i) => v * T[i])); },
    asked: c => { const C = rgb(c); let t = [1, 1, 1]; for (let i = 0; i < 12; i++) t = under(t).map((v, k) => Math.min(1, C[k] / v)); return hex(t); },
  };
}
export const SKIN = over("#dcab8c", 0.45), LEATHER = over("#8a5b3c", 0);

/* --------------------------------------------------------------- swatches */

const w = (name, value, show) => ({ name, value, show });
export const SWATCHES = {
  /* named by what one sees; the tint is worked out from it */
  skin: [["Fair", "#dcab8c"], ["Rosy", "#d99a84"], ["Golden", "#cd9a68"], ["Olive", "#b58a62"], ["Tan", "#ad7551"], ["Bronze", "#905c40"], ["Brown", "#754a35"], ["Deep brown", "#593828"], ["Dark brown", "#40291f"], ["Ebony", "#2c1d1a"],
    ["Orc green", "#64823f"], ["Sea blue", "#46788a"], ["Ash grey", "#858285"], ["Ember red", "#b24330"]].map(([n, c]) => w(n, n === "Fair" ? "#ffffff" : SKIN.asked(c), c)),
  hair: [
    w("Black", "#15110f"), w("Dark brown", "#33241c"), w("Chestnut", "#573421"), w("Brown", "#76502f"), w("Auburn", "#7a3218"), w("Copper", "#a4501f"), w("Dark blond", "#94723f"), w("Blond", "#c49e5a"), w("Pale blond", "#dcc592"), w("Grey", "#8a8781"), w("White", "#e2ded4"),
    w("Wine red", "#6a1626"), w("Forest green", "#2f5a3a"), w("Night blue", "#27407a"),
  ],
  eyes: [
    w("Dark brown", "#ffffff", "#4a2c1a"), w("Hazel", "#a87b36"), w("Amber", "#d9902c"), w("Green", "#5f9a52"), w("Grey green", "#7f9a88"), w("Blue", "#4f8fd0"), w("Ice blue", "#9cc6ea"), w("Violet", "#8d62c8"), w("Red", "#c8372c"), w("Gold", "#f0c040"),
  ],
  cloth: [
    w("Oxblood", "#6a2c1f"), w("Crimson", "#8e2420"), w("Rust", "#9a5226"), w("Ochre", "#b0842f"), w("Olive", "#5c5f2e"), w("Forest", "#2f4a34"), w("Teal", "#1f5558"), w("Navy", "#22315c"), w("Sky", "#5a80a8"), w("Plum", "#4f2c52"), w("Rose", "#a65a62"), w("Linen", "#cdbb95"), w("Soot", "#26242a"), w("White", "#e8e2d4"),
  ],
  leather: [
    w("Saddle brown", "#ffffff"), w("Honey", "#ffe0a8"), w("Russet", "#e08a66"), w("Walnut", "#a08478"), w("Dark brown", "#6e5248"), w("Black", "#383436"), w("Grey", "#9aa0ac"), w("Moss", "#8c9a68"), w("Wine", "#9a4c50"),
  ],
  metal: [
    w("Old gold", "#c79a3c"), w("Bright gold", "#e8b84a"), w("Brass", "#b08a4a"), w("Bronze", "#8e5c34"), w("Copper", "#b8653c"), w("Rose gold", "#cf8f78"), w("Silver", "#c4c8cf"), w("Steel", "#8d949f"), w("Iron", "#54565c"), w("Black iron", "#2a2a2e"), w("Verdigris", "#4f8a7a"),
  ],
};

export const COLOUR_ROWS = [
  { id: "skin", label: "Skin", from: "skin", ...SKIN }, { id: "hair", label: "Hair, brows and beard", from: "hair" }, { id: "eyes", label: "Eyes", from: "eyes" },
  { id: "cloth1", label: "Main cloth", from: "cloth" }, { id: "cloth2", label: "Second cloth", from: "cloth" }, { id: "leather", label: "Leather", from: "leather", ...LEATHER }, { id: "metal", label: "Metal", from: "metal" },
];

/* ------------------------------------------------------------ to begin with */

/* What is missing from the catalogue is dropped by checkRecipe. */
export const FIRST = {
  v: 2, body: "m", shape: {},
  wear: ["ranger_body", "ranger_arms", "ranger_legs", "ranger_feet", "ranger_bracers", "ranger_belts", "ranger_pauldron"],
  hair: "parted", beard: "", brows: 1, hat: "",
  colors: { skin: "#ffffff", hair: "#573421", eyes: "#5f9a52", cloth1: "#6a2c1f", cloth2: "#22315c", leather: "#ffffff", metal: "#c79a3c" },
  hold: { r: "w_sword", l: "", out: 1 }, back: "", pose: { clip: "Idle_Loop", at: 0 }, base: "stone", size: 1,
};

/* ------------------------------------------------------------- Surprise me */

/* pairs that sit well together: main cloth, second cloth, metal, leather */
const PAIRS = [
  ["#6a2c1f", "#22315c", "#c79a3c", "#ffffff"], ["#2f4a34", "#cdbb95", "#b08a4a", "#ffffff"], ["#22315c", "#cdbb95", "#c4c8cf", "#a08478"], ["#4f2c52", "#b0842f", "#e8b84a", "#6e5248"],
  ["#8e2420", "#26242a", "#c79a3c", "#383436"], ["#1f5558", "#9a5226", "#b8653c", "#ffffff"], ["#b0842f", "#4a2a22", "#8e5c34", "#ffffff"], ["#26242a", "#8e2420", "#8d949f", "#383436"],
  ["#5c5f2e", "#6a2c1f", "#b08a4a", "#a08478"], ["#cdbb95", "#5a80a8", "#b08a4a", "#ffe0a8"], ["#837b70", "#22315c", "#c4c8cf", "#6e5248"], ["#9a5226", "#2f4a34", "#c79a3c", "#a08478"],
  ["#5a80a8", "#e8e2d4", "#c4c8cf", "#ffffff"], ["#e8e2d4", "#8e2420", "#e8b84a", "#e08a66"], ["#a65a62", "#4a3a52", "#cf8f78", "#6e5248"], ["#3a3f5c", "#b0842f", "#e8b84a", "#383436"],
];

const bag = {};
/* like dealing from a shuffled deck: nothing comes twice before all have come once */
function deal(name, list, rnd) {
  if (!list.length) return "";
  const key = name + ":" + list.length;
  let b = bag[key];
  if (!b || !b.length) {
    b = bag[key] = list.map((_, i) => i);
    for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  }
  return list[b.pop()];
}

export function surprise(cat, was, rnd = Math.random) {
  const chance = p => rnd() < p, some = o => Object.keys(o || {});
  const body = deal("body", some(cat.bodies), rnd), fits = x => !x.bodies || x.bodies.includes(body);
  const near = spread => Math.round(((rnd() + rnd() + rnd()) / 3 * 2 - 1) * spread * 100) / 100;

  /* one outfit leads; now and then a piece comes from another */
  const parts = some(cat.parts).filter(p => fits(cat.parts[p])), sets = [...new Set(parts.map(p => cat.parts[p].set))], lead = deal("set-" + body, sets, rnd), wear = [];
  const hats = some(cat.hats).filter(k => fits(cat.hats[k])), hat = chance(0.4) ? deal("hat", hats, rnd) : "";
  for (const s of cat.slots) {
    const could = parts.filter(p => cat.parts[p].slot === s.id);
    if (!could.length) continue;
    if (!s.need && !chance(s.id === "hood" ? (hat ? 0 : 0.25) : s.id === "belt" ? 0.75 : 0.45)) continue;
    const own = could.filter(p => cat.parts[p].set === lead);
    wear.push(own.length && chance(0.75) ? own[Math.floor(rnd() * own.length)] : could[Math.floor(rnd() * could.length)]);
  }
  /* armour, all of one make */
  const plates = some(cat.plates).filter(k => fits(cat.plates[k]));
  if (plates.length && chance(0.4)) {
    const make = deal("make", [...new Set(plates.map(k => cat.plates[k].set || ""))], rnd), taken = new Set(), much = 0.35 + rnd() * 0.6;
    for (const k of plates) { const p = cat.plates[k], at = p.slot || k; if ((p.set || "") === make && !taken.has(at) && chance(much)) { taken.add(at); wear.push(k); } }
  }

  /* one weapon of any kind, and something that goes with it */
  const kinds = {};
  for (const k of some(cat.items)) if (cat.items[k].hands) (kinds[cat.items[k].kind] = kinds[cat.items[k].kind] || []).push(k);
  const fighting = Object.keys(kinds).filter(k => k !== "shield" && k !== "other"), kind = deal("kind", fighting, rnd), pick = l => l[Math.floor(rnd() * l.length)];
  const right = kind ? pick(kinds[kind]) : "";
  let left = "";
  if (right && cat.items[right].hands === 1) {
    if (kinds.shield && !/pistol|wand|claw|thrown/.test(kind) && chance(0.5)) left = deal("shield", kinds.shield, rnd);
    else if (/claw|dagger|pistol/.test(kind) && chance(0.6)) left = right;
    else if (kinds.other && chance(0.3)) left = pick(kinds.other);
  }
  const backs = some(cat.items).filter(k => !cat.items[k].hands), bows = backs.filter(k => /quiver/.test(k));
  const back = kind === "bow" && bows.length ? bows[0] : chance(0.2) ? pick(backs.filter(k => !bows.includes(k))) || "" : "";

  const pair = deal("pair", PAIRS, rnd), natural = SWATCHES.skin.slice(0, 10), odd = SWATCHES.skin.slice(10), strange = chance(0.08);
  const hairs = some(cat.hair).filter(k => fits(cat.hair[k])), beards = some(cat.beards).filter(k => fits(cat.beards[k]));
  return {
    v: 2, body,
    shape: { height: near(0.8), head: near(0.25), neck: near(0.4), shoulders: near(0.6), chest: near(0.7), waist: near(0.8), hips: near(0.6), arms: near(0.7), legs: near(0.5), hands: near(0.3), feet: near(0.3) },
    wear, hat, hair: chance(0.93) ? deal("hair", hairs, rnd) : "", beard: beards.length && chance(0.4) ? pick(beards) : "", brows: 1,
    colors: {
      skin: (strange ? pick(odd) : deal("skin", natural, rnd)).value, hair: (strange || chance(0.08) ? pick(SWATCHES.hair) : deal("haircolour", SWATCHES.hair.slice(0, 11), rnd)).value,
      eyes: chance(0.35) ? "#ffffff" : pick(SWATCHES.eyes.slice(1, 8)).value, cloth1: pair[0], cloth2: pair[1], metal: pair[2], leather: pair[3],
    },
    hold: { r: right, l: left, out: 1 }, back,
    pose: { clip: "Idle_Loop", at: 0 }, base: (was && was.base) != null ? was.base : "stone", size: (was && was.size) || 1,
  };
}
