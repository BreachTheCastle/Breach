/* What is on each tab.  Every list is read from the catalogue and from ACTS
   when the tab is opened, so new things show up here by themselves.

   A tab: { id, label, view, make(app, host), again(app) }.
     make   puts its rows into host and gives back the controls to keep true
     again  a word that changes when the tab must be made anew (another body)
   app is described in main.js. */

import { h, slider, tiles, toggle, colour, uid } from "./controls.js";
import { SHAPE, checkRecipe } from "../engine/figure.js";
import { STEPS } from "../engine/quality.js";
import { ACTS } from "../engine/acts.js";
import { MOODS, FRAMES } from "./stage.js";
import { SWATCHES, COLOUR_ROWS } from "./looks.js";

const cap = s => String(s || "").replace(/_/g, " ").replace(/^./, c => c.toUpperCase());
const none = () => h("span.none");

function section(title, note, ...rest) {
  const id = uid("h"), el = h("section.part", h("h3", { id }, title), note && h("p.hint", note), ...rest);
  return { el, id };
}
/* a titled row of tiles */
function choice(host, title, o, note) {
  const s = section(title, note), t = tiles({ ...o, labelledby: s.id });
  s.el.append(t.el); host.append(s.el);
  return t;
}
const fits = (x, app) => !x.bodies || x.bodies.includes(app.recipe.body);

/* ------------------------------------------------------------------ body */

const WORDS = {
  height: ["Height", "Short", "Tall"], head: ["Head", "Small", "Large"], neck: ["Neck", "Short", "Long"], shoulders: ["Shoulders", "Narrow", "Broad"], chest: ["Chest", "Slight", "Deep"], waist: ["Waist", "Slim", "Stout"],
  hips: ["Hips", "Narrow", "Wide"], arms: ["Arms", "Slight", "Strong"], legs: ["Legs", "Short", "Long"], hands: ["Hands", "Small", "Large"], feet: ["Feet", "Small", "Large"],
};
const body = {
  id: "body", label: "Body", view: "whole", again: app => app.recipe.body,
  make(app, host) {
    const cat = app.cat, list = [];
    list.push(choice(host, "Build", {
      look: "big", options: Object.keys(cat.bodies).map(k => ({ id: k, label: cat.bodies[k].label, pic: app.pic("body", k, k) })),
      get: () => app.recipe.body, put: v => app.set(r => { r.body = v; }, true),
    }));
    const s = section("Shape", "Drag a slider. A double click puts it back in the middle.");
    for (const k of SHAPE) {
      const w = WORDS[k] || [cap(k), "Less", "More"];
      const c = slider({ label: w[0], ends: [w[1], w[2]], min: -1, max: 1, step: 0.01, home: 0, jump: 0.05, get: () => app.recipe.shape[k] || 0, put: (v, done) => app.set(r => { r.shape[k] = v; }, done, "shape-" + k) });
      s.el.append(c.el); list.push(c);
    }
    s.el.append(h("button.plain", { onclick: () => { app.set(r => { r.shape = {}; }, true); } }, "Reset the shape"));
    host.append(s.el);
    const z = section("Size", "The whole figure, for small and tall folk."), log = Math.log2;
    const c = slider({ label: "Size", ends: ["Half", "Double"], min: -1, max: 1, step: 0.01, home: 0, jump: 0.05, show: v => Math.round(Math.pow(2, v) * 100) + "%", get: () => log(app.recipe.size), put: (v, done) => app.set(r => { r.size = Math.round(Math.pow(2, v) * 1000) / 1000; }, done, "size") });
    z.el.append(c.el); host.append(z.el); list.push(c);
    return list;
  },
};

/* ------------------------------------------------------------------ head */

const head = {
  id: "head", label: "Head", view: "face", again: app => app.recipe.body,
  make(app, host) {
    const cat = app.cat, b = app.recipe.body, list = [];
    const from = (all, kind, none_) => [{ id: "", label: none_, pic: none() }, ...Object.keys(all).filter(k => fits(all[k], app)).map(k => ({ id: k, label: all[k].label, pic: app.pic(kind, k, b) }))];
    const veil = h("p.hint.say", { role: "note" });
    list.push(choice(host, "Hair", { options: from(cat.hair, "hair", "None"), get: () => app.recipe.hair, put: v => app.set(r => { r.hair = v; }, true) }));
    host.lastChild.querySelector("h3").after(veil);
    list.push({ sync() {
      const hat = app.recipe.hat && cat.hats[app.recipe.hat], hood = app.recipe.wear.find(p => cat.parts[p] && cat.parts[p].slot === "hood");
      veil.textContent = hat && hat.hair === "hide" ? "The hat covers most of the hair." : hood && !hat ? "The hood covers the hair. You can take it off under Clothes." : "";
    } });
    if (Object.values(cat.beards).some(x => fits(x, app))) list.push(choice(host, "Beard", { options: from(cat.beards, "beard", "None"), get: () => app.recipe.beard, put: v => app.set(r => { r.beard = v; }, true) }));
    const s = section("Brows"), t = toggle({ label: "Eyebrows", get: () => app.recipe.brows, put: v => app.set(r => { r.brows = v ? 1 : 0; }, true) });
    s.el.append(t.el); host.append(s.el); list.push(t);
    list.push(choice(host, "Hats and helms", { options: from(cat.hats, "hat", "None"), get: () => app.recipe.hat, put: v => app.set(r => { r.hat = v; }, true) }));
    return list;
  },
};

/* --------------------------------------------------------------- clothes */

const slotOf = (cat, p) => (cat.parts[p] && cat.parts[p].slot) || (cat.plates && cat.plates[p] && "plate:" + (cat.plates[p].slot || p));
const worn = (app, slot) => app.recipe.wear.find(p => slotOf(app.cat, p) === slot) || "";
const wear = (app, slot, id) => app.set(r => { r.wear = r.wear.filter(p => slotOf(app.cat, p) !== slot); if (id) r.wear.push(id); }, true);

const clothes = {
  id: "clothes", label: "Clothes", view: "whole", again: app => app.recipe.body,
  make(app, host) {
    const cat = app.cat, list = [];
    for (const s of cat.slots) {
      const could = Object.keys(cat.parts).filter(p => cat.parts[p].slot === s.id && fits(cat.parts[p], app));
      if (!could.length) continue;
      const options = could.map(p => ({ id: p, label: cat.parts[p].label, pic: app.pic("part", p, app.recipe.body) }));
      if (!s.need) options.unshift({ id: "", label: "None", pic: none() });
      const t = choice(host, s.label, { look: "wide", options, get: () => worn(app, s.id), put: v => wear(app, s.id, v) });
      list.push(t);
      if (s.id === "hood") {
        const say = h("p.hint.say", { role: "note" });
        host.lastChild.querySelector("h3").after(say);
        list.push({ sync() { say.textContent = app.recipe.hat ? "A hat is worn, so the hood is left off." : ""; } });
      }
    }
    return list;
  },
};

/* only once figures can wear it: a name nobody draws is dropped from a recipe */
const plated = cat => { const p = Object.keys(cat.plates || {}); return p.length > 0 && checkRecipe({ v: 2, wear: p }, cat).wear.some(x => p.includes(x)); };
const armour = {
  id: "armour", label: "Armour", view: "whole", again: app => app.recipe.body, when: cat => plated(cat),
  make(app, host) {
    const cat = app.cat, list = [], slots = new Map();
    for (const p of Object.keys(cat.plates)) if (fits(cat.plates[p], app)) { const s = cat.plates[p].slot || p; if (!slots.has(s)) slots.set(s, []); slots.get(s).push(p); }
    const named = s => { const x = [...(cat.plateSlots || []), ...cat.slots].find(y => y.id === s); return x ? x.label : cap(s); };
    for (const [s, could] of slots) list.push(choice(host, could.length === 1 && s === could[0] ? cat.plates[s].label : named(s), {
      look: "wide", options: [{ id: "", label: "None", pic: none() }, ...could.map(p => ({ id: p, label: cat.plates[p].label, pic: app.pic("plate", p, app.recipe.body) }))],
      get: () => worn(app, "plate:" + s), put: v => wear(app, "plate:" + s, v),
    }));
    return list;
  },
};

/* --------------------------------------------------------------- colours */

const colours = {
  id: "colours", label: "Colours", view: "half", again: () => "",
  make(app, host) {
    return COLOUR_ROWS.map(c => {
      const x = colour({ label: c.label, swatches: SWATCHES[c.from], seen: c.seen, asked: c.asked, get: () => app.recipe.colors[c.id], put: (v, done) => app.set(r => { r.colors[c.id] = v; }, done, "colour-" + c.id) });
      host.append(x.el);
      return x;
    });
  },
};

/* ------------------------------------------------------------------ gear */

/* the order and headings for kinds known today; a new kind gets its own */
const FAMILIES = [["Swords and knives", "sword greatsword dagger thrown"], ["Axes, maces and hammers", "axe greataxe mace hammer"], ["Poles", "spear staff scythe"], ["Bows and guns", "bow crossbow pistol rifle"], ["Shields", "shield"], ["Magic", "wand"], ["Claws and whips", "fist claw whip"], ["Other things", "other"]];
function families(cat, ids) {
  const left = new Set(ids), out = [];
  for (const [label, kinds] of FAMILIES) {
    const got = kinds.split(" ").flatMap(k => ids.filter(id => cat.items[id].kind === k));
    if (got.length) { out.push([label, got]); got.forEach(id => left.delete(id)); }
  }
  for (const id of left) { const label = cap(cat.items[id].kind), g = out.find(x => x[0] === label); if (g) g[1].push(id); else out.push([label, [id]]); }
  return out;
}
const PLACES = [["r", "Right hand"], ["l", "Left hand"], ["back", "Back"]];
const gear = {
  id: "gear", label: "Gear", view: "whole", again: app => app.gearPlace || "r",
  make(app, host) {
    const cat = app.cat, at = app.gearPlace || "r", list = [];
    const s = section("Where");
    const t = tiles({ look: "strip", labelledby: s.id, options: PLACES.map(([id, label]) => ({ id, label })), get: () => at, put: v => { app.gearPlace = v; app.facing(v === "back" ? "back" : "front"); app.remake('[data-id="' + v + '"]'); } });
    s.el.append(t.el); host.append(s.el);
    if (at !== "back") {
      const out = toggle({ label: "In hand", note: "Off puts everything away, at the hip or on the back.", get: () => app.recipe.hold.out, put: v => app.set(r => { r.hold.out = v ? 1 : 0; }, true, "", v ? "draw" : "stow") });
      s.el.append(out.el); list.push(out);
    }
    const all = Object.keys(cat.items), hands = id => cat.items[id].hands;
    const ids = all.filter(id => at === "back" ? !hands(id) : at === "l" ? hands(id) === 1 : hands(id));
    const get = () => at === "back" ? app.recipe.back : app.recipe.hold[at];
    const put = id => app.set(r => {
      if (at === "back") { r.back = id; return; }
      r.hold[at] = id;
      /* a thing for both hands leaves no room for another */
      if (at === "l" && id && cat.items[r.hold.r] && hands(r.hold.r) === 2) r.hold.r = "";
      if (at === "r" && id && hands(id) === 2) r.hold.l = "";
    }, true);
    const say = h("p.hint.say", { role: "note" });
    s.el.append(say);
    list.push({ sync() { const r = app.recipe.hold.r; say.textContent = at === "l" && r && cat.items[r] && hands(r) === 2 ? cat.items[r].label + " takes both hands. Choosing something here lays it down." : ""; } });
    const options = id => ({ id, label: cat.items[id].label, note: at === "r" && hands(id) === 2 ? "Both hands" : "", pic: app.pic("item", id) });
    const groups = at === "back" ? [["Worn on the back", ids]] : families(cat, ids);
    groups.forEach(([label, group], i) => list.push(choice(host, label, { options: [...(i ? [] : [{ id: "", label: "Nothing", pic: none() }]), ...group.map(options)], get, put: v => { put(v); } })));
    return list;
  },
};

/* ----------------------------------------------------------------- moves */

const moves = {
  id: "moves", label: "Moves", view: "whole", again: () => "",
  make(app, host) {
    const s = section("For pictures", "Click a move to see it. The last one you clicked is the pose for pictures and for the sheet."), now = h("p.now", { role: "status" }), P = app.stage.P, list = [];
    s.el.append(now);
    const c = slider({ label: "Moment in the move", ends: ["Start", "End"], min: 0, max: 1, step: 0.005, jump: 0.02, show: v => Math.round(v * 100) + "%",
      get: () => { const p = app.recipe.pose; return Math.min(1, p.at / Math.max(0.01, P.length(p.clip))); },
      put: (v, done) => { app.still(true); app.set(r => { r.pose.at = Math.round(v * P.length(r.pose.clip) * 100) / 100; }, done, "moment"); } });
    const hold = toggle({ label: "Hold the pose now", note: "Off lets the figure breathe and move.", get: () => !!app.stage.held, put: v => app.still(v) });
    s.el.append(c.el, hold.el); host.append(s.el);
    const all = [];
    for (const g of ACTS) {
      const p = section(g.label), set = h("div.moves");
      for (const a of g.list) {
        const el = h("button.move", { "aria-pressed": "false", onclick: () => app.play(a) }, a.label);
        set.append(el); all.push({ a, el });
      }
      p.el.append(set); host.append(p.el);
    }
    list.push(c, hold, { sync() {
      const id = app.poseName();
      let label = "";
      for (const x of all) { const on = x.a.id === id; x.el.setAttribute("aria-pressed", String(on)); if (on) label = x.a.label; }
      now.textContent = label ? "Chosen: " + label : "Chosen: standing ready";
    } });
    return list;
  },
};

/* ----------------------------------------------------------------- scene */

const Q_NOTE = { low: "For slow machines", medium: "For most machines", high: "For good graphics cards", ultra: "For the best ones" };
const scene = {
  id: "scene", label: "Scene", view: "whole", again: () => "",
  make(app, host) {
    const cat = app.cat, list = [];
    const sky = m => h("span.sky", { style: { "--top": m.back[0], "--low": m.back[1], "--key": m.key[0], "--rim": m.rim[0] } });
    list.push(choice(host, "Light", { options: MOODS.map(m => ({ id: m.id, label: m.label, pic: sky(m) })), get: () => app.stage.mood, put: v => app.mood(v) }));
    const known = cat.bases && Object.keys(cat.bases).length ? { ...cat.bases } : { stone: { label: "Round stone" } };
    const bases = [...(known.stone ? [] : [{ id: "stone", label: "Round stone", pic: app.pic("base", "stone") }]), ...Object.keys(known).filter(k => k !== "plain").map(k => ({ id: k, label: known[k].label || cap(k), pic: app.pic("base", k) })), { id: "plain", label: "Plain", pic: h("span.disc") }, { id: "", label: "None", pic: none() }];
    list.push(choice(host, "Base", { options: bases, get: () => app.recipe.base, put: v => app.set(r => { r.base = v; }, true) }));
    list.push(choice(host, "Quality", { look: "wide", options: STEPS.map(q => ({ id: q, label: cap(q), note: Q_NOTE[q] })), get: () => app.stage.E.quality.name, put: v => app.quality(v) }, "Lower is smoother on a slow machine. The Forge lowers it by itself when it has to."));
    return list;
  },
};

/* --------------------------------------------------------------- picture */

const picture = {
  id: "picture", label: "Picture", view: "whole", again: () => "",
  make(app, host) {
    const list = [], glyph = k => h("span.crop." + k, h("span.man"));
    list.push(choice(host, "Frame", { options: Object.keys(FRAMES).map(k => ({ id: k, label: FRAMES[k].label, note: FRAMES[k].front ? "Square, from the front" : "", pic: glyph(k) })), get: () => app.frame, put: v => app.setFrame(v) }, "The gold lines on the stage show what will be in the picture. Drag the figure to turn it."));
    list.push(choice(host, "Size", { look: "strip", options: [1024, 2048, 4096].map(n => ({ id: n, label: String(n), note: "pixels" })), get: () => app.pixels, put: v => { app.pixels = v; } }, "The longer side of the picture."));
    const said = h("p.hint.say", { role: "status" });
    const b = h("button.main", { onclick: async () => {
      b.setAttribute("aria-disabled", "true");
      said.textContent = "Drawing the picture.";
      try { const f = await app.savePicture(); said.textContent = "Saved as " + f + "."; }
      catch (e) { console.error(e); said.textContent = "The picture could not be made at this size. Try a smaller one."; }
      b.removeAttribute("aria-disabled");
    } }, "Save picture");
    host.append(h("section.part", b, said));
    return list;
  },
};

export const TABS = [body, head, clothes, armour, colours, gear, moves, scene, picture];
