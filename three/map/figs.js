/* The people on the Fight tab's 3D map, alive.

   map3d.js stays the boss of the map: it says who stands where and moves them.
   It calls three things here, and only when window.BHFIG is there (boot.js puts
   it there, so the classic way never sees any of this):

     BHFIG.people(c)   a new state of the map has come in
                       c = { m, who, fresh, minis, doors, A, at3, onGround }
     BHFIG.step(c)     before every picture, after the map moved everyone
                       c = { dt, minis, flames, drag, cam }
                       gives back { busy, calm, shadow }: busy, draw on at full
                       speed; calm, draw on slowly (people breathe); shadow, draw
                       the shadows again
     x.pace            on a mini: how fast it walks, in spaces a second

   A person whose token carries a recipe (t.fig, three/FIGURES.md) gets a
   figure.  Until it is loaded, and for everyone without a recipe, the standee
   stays.  The map's own base with the ring in the person's colour stays under
   the figure.

   What happened (m.ev) goes through one queue for each person, so nobody does
   two things at once.  An attack also puts a "wait for that blow" into the queue
   of everyone it is aimed at; when it lands they react, and only then does what
   follows for them (being hurt, falling) play.  Time here is this file's own
   clock and never an actor's promise, and every wait has an end, so the fight
   never waits for a figure.                                                  */

import * as THREE from "../vendor/three.webgpu.js";
import { createLoader } from "../engine/loader.js";
import { buildFigure } from "../engine/figure.js";
import { createActor } from "../engine/acts.js";
import { createRigs, letFinish } from "./rigs.js";
import { folkOf } from "./folk.js";

export const METRE = 1 / 1.5;          /* one space is one unit on the map and 1.5 metres in the engine */
const TAU = Math.PI * 2, THIN = 0.45, FOOT = 0.075 * THIN;       /* the map's base, made flatter; its top is where the feet stand */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t;
const near = a => ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;                   /* an angle between -half and half a turn */
const headingOf = deg => Math.PI / 2 - deg * Math.PI / 180;                      /* the page's degrees to a turn about y */
const STALE = 10, FAR_BLOW = 5;        /* seconds: older things are not played any more; the longest wait for a blow */
const HOT = 20, SIGHT = 12;            /* seconds a fight goes on for somebody after the last blow or spell; how far off something still turns heads */
const LOUD = { hurl: 2.5, beam: 2.3, burst: 2.8, rise: 1.9, wave: 2.4, summon: 1.7 };      /* how far around it a spell makes people flinch, in spaces */
const KIND = /^(touch|ward)$/;         /* spells nobody shrinks from */
const REACH = 30;                      /* metres a second, for a shot when nothing draws it */

export function createFigs(boot) {
  const people = new Map();            /* token id -> person */
  const still = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  let loader = null, cat = null, C = null, S = null, FX = null, clock = 0, later = [], faults = 0, off = false;
  let seen = null, seenFor = "", sights = [];
  const spots = new Map();             /* where every thing was last, for hands that reach for it */
  const frustum = new THREE.Frustum(), M4 = new THREE.Matrix4(), ball = new THREE.Sphere(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3();

  import("./cues.js").then(m => m.createCues(boot, api.inside)).then(f => { FX = api.fx = f; }).catch(e => { FX = null; console.warn("The effects could not be loaded, so nothing flies or glows.", e); });
  let OWN = null;                      /* models people brought themselves */
  import("./own.js").then(m => { OWN = m; if (C) api.people(C); }).catch(e => console.warn("Own models could not be loaded, so plain figures stand in for them.", e));
  const fx = (name, ...a) => { try { return FX && typeof FX[name] === "function" ? FX[name](...a) : null; } catch (e) { console.warn("The effect " + name + " failed.", e); return null; } };

  /* ---------- loading, one figure after another ---------- */
  const line = [];
  let working = false;
  function load(P) {
    if (P.wants || off) return;
    P.wants = true; line.push(P);
    if (!working) work();
  }
  async function work() {
    working = true;
    while (line.length && !off) {
      const P = line.shift();
      if (people.get(P.id) !== P || !P.t || !P.t.fig) { P.wants = false; continue; }
      try {
        const r = boot.renderer;
        if (!r) { line.unshift(P); await new Promise(ok => setTimeout(ok, 60)); continue; }
        await models();
        const key = JSON.stringify(P.t.fig), hold = holdOf(P);
        const F = await buildFigure({ renderer: r, quality: { lod: 2 } }, loader, { ...P.t.fig, hold: hold.hold }, { lod: P.lod });
        if (people.get(P.id) !== P || !P.t.fig) { F.dispose(); P.wants = false; continue; }
        await warm(F);
        if (people.get(P.id) !== P) { F.dispose(); continue; }
        putIn(P, F, key, hold);
      } catch (e) { console.warn("The figure of " + (P.t && P.t.name) + " could not be made, so the old one stays.", e); P.failed = P.t && P.t.fig ? JSON.stringify(P.t.fig) : ""; }
      P.wants = false;
      if (window.BH3D) window.BH3D.wake(200);
    }
    working = false;
  }
  /* the loader and the catalogue, once the map has a renderer */
  async function models() {
    while (!boot.renderer) await new Promise(ok => setTimeout(ok, 60));
    loader = loader || createLoader({ renderer: boot.renderer, quality: { lod: 2 } });
    cat = cat || await loader.catalog();
    return { loader, cat };
  }
  /* The paints are made ready before a figure shows, so that the picture does not stop for them. */
  async function warm(F) {
    if (!boot.scene || !boot.camera || !boot.wrapper) return;
    try {
      F.root.scale.setScalar(METRE);
      letFinish(boot.wrapper.r);
    await Promise.race([boot.wrapper.ready(F.root), new Promise(ok => setTimeout(ok, 4000))]);
    } catch (e) { /* they are made when first drawn instead */ }
  }

  function putIn(P, F, key, hold) {
    const was = P.A, old = P.F;
    P.F = F; P.key = key; P.hold = hold.key; P.failed = "";
    P.A = createActor(F, { fidget: !still });
    P.A.gear(hold.gear); P.out = hold.gear.out;
    P.stance = stanceOf(P);
    P.A.guard(P.ready);
    P.A.stance(P.stance, { now: true });
    if (was && was.state.base.top && P.A.state.base.top) P.A.state.base.top.t = was.state.base.top.t;
    P.holder.add(F.root);
    F.root.scale.setScalar(METRE);
    F.root.position.set(0, 0, 0);
    if (old) old.dispose();
    P.marks = null; P.due = 0;
    P.A.update(0.001);
    dressUp(P);
  }

  /* ---------- who is there ---------- */
  function person(id) {
    let P = people.get(id);
    if (!P) {
      P = { id, t: null, x: null, g: null, F: null, A: null, holder: new THREE.Group(), queue: [], cur: null, yaw: null, own: null, face: undefined, last: null, v: 0, stance: "stand",
        hold: "", key: "", failed: "", wants: false, lod: 2, struck: new Map(), out: true, way: undefined, aim: null, due: 0, flat: 0, marks: null,
        ready: false, foe: "", foeTill: 0, hot: -99, asked: 0, lag: [...String(id)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 7) / 997 };
      P.holder.name = "person"; P.holder.rotation.order = "YXZ";
      people.set(id, P);
    }
    return P;
  }
  function leave(P) { people.delete(P.id); P.holder.removeFromParent(); if (P.F) P.F.dispose(); P.F = P.A = null; for (const it of [P.cur, ...P.queue]) if (it && it.blow) it.blow.done = true; }

  function onPeople(c) {
    C = c;
    const { m, minis } = c;
    for (const [id, x] of minis) {
      const t = folkOf(OWN ? OWN.ownOf(x.t, c) : x.t);      /* people without a figure of their own get a ready one (folk.js) */
      if (x.p) spots.set(id, { x: x.p.x, y: x.p.y, z: x.p.z });
      if (t.kind === "thing") { if (t.rig) { const P = person(id); P.t = t; P.x = x; P.rig = true; } continue; }
      const P = person(id);
      P.t = t;
      if (P.x !== x) { P.x = x; if (P.g !== x.g) P.last = null; }
      if (P.g !== x.g) { P.g = x.g; x.g.add(P.holder); }
      const key = t.fig ? JSON.stringify(t.fig) : "";
      if (!key && P.F) { P.F.dispose(); P.F = P.A = null; P.key = ""; undress(P); }
      if (key && !P.F && P.failed !== key) load(P);
      if (key && P.F) refit(P, key);
      if (P.F) dressUp(P);
    }
    for (const P of [...people.values()]) if (!minis.has(P.id)) leave(P);
    for (const id of [...spots.keys()]) if (spots.size > 400) spots.delete(id);
    rigs.people(c);
    happened(m, c.who, c.fresh);
  }

  /* another recipe, or other things in the hands */
  function refit(P, key) {
    const h = holdOf(P);
    if (key !== P.key || h.key !== P.hold) {
      P.key = key; P.hold = h.key;
      const F = P.F, n = P.turn = (P.turn || 0) + 1;
      F.apply({ ...P.t.fig, hold: { ...h.hold, out: P.out ? 1 : 0 } }).then(() => { if (P.F !== F || P.turn !== n) return; P.A.gear({ ...h.gear, out: P.out }); P.marks = null; dressUp(P); if (window.BH3D) window.BH3D.wake(200); }).catch(e => console.warn(e));
    }
    P.wantOut = h.gear.out;
  }

  /* ---------- what they hold ---------- */
  const BYNAME = [[/torch|lantern|candle/i, "item_torch"], [/book|tome|grimoire|scroll/i, "item_book"], [/potion|flask|vial|bottle/i, "item_potion"]];
  function modelFor(w, own) {
    if (!w || !(w.k || w.n)) return "";
    const k = w.k || "other", items = cat.items;
    if (k === "other" || k === "thrown") for (const [re, id] of BYNAME) if (re.test(w.n || "") && items[id]) return id;
    for (const id of own) if (id && items[id] && items[id].kind === k && k !== "other") return id;
    return cat.kinds[k] || "";
  }
  /* { hold: for the recipe, gear: for the actor, key } */
  function holdOf(P) {
    const t = P.t, mine = t.fig.hold && typeof t.fig.hold === "object" ? t.fig.hold : {}, g = t.gear, items = cat.items;
    let r = "", l = "", kr = "", kl = "", out = true;
    const kind = id => id === "item_torch" ? "torch" : items[id] ? items[id].kind : "";
    if (g) {
      out = !!g.out;
      r = modelFor(g.r, [mine.r, mine.l]); l = modelFor(g.l, [mine.l, mine.r]);
      kr = r === "item_torch" ? "torch" : g.r && g.r.k || ""; kl = l === "item_torch" ? "torch" : g.l && g.l.k || "";
      if ((g.r && g.r.two || g.two) || (items[r] && items[r].hands === 2)) { l = ""; kl = ""; }
    } else { r = items[mine.r] ? mine.r : ""; l = items[mine.l] ? mine.l : ""; out = mine.out !== 0 && mine.out !== false; kr = kind(r); kl = kind(l); if (items[l] && items[l].hands === 2 && !r) { r = l; kr = kl; l = kl = ""; } }
    /* a flickering light somebody carries is a torch, when a hand is free for it */
    const lit = t.glow && !t.glow.off && t.glow.fl, two = items[r] && items[r].hands === 2;
    if (lit && r !== "item_torch" && l !== "item_torch" && items.item_torch) {
      if (!out) { r = kr = ""; l = "item_torch"; kl = "torch"; out = true; }
      else if (!l && !two) { l = "item_torch"; kl = "torch"; }
    }
    const one = k => k ? { k } : null;
    return { hold: { r, l, out: out ? 1 : 0 }, gear: { r: one(kr), l: one(kl), out }, key: [r, l, kr, kl].join() };
  }

  /* ---------- the standee makes room ---------- */
  function dressUp(P) {
    const x = P.x, t = P.t, b = x.body.children;
    for (let i = 2; i < b.length; i++) b[i].visible = false;                      /* the base and its ring come first */
    const faint = t.hide || t.sneak ? 0.5 : 0;
    P.F.root.traverse(o => { if (o.isMesh) o.bhFaint = faint; });
    P.high = P.F.height * METRE + FOOT;
    if (t.ride) x.size = t.s > 1 ? t.s : 1;                                        /* the map makes riders smaller to fit its own seats */
    tallOf(P);
    if (OWN && OWN.wearOwn(P, boot, loader, () => { if (people.get(P.id) === P && P.F) dressUp(P); })) for (let i = 2; i < b.length; i++) b[i].visible = true;      /* until their own model is there */
  }
  function undress(P) { P.x.pace = 0; P.x.body.children.forEach(o => { o.visible = true; o.scale.y = 1; }); }
  const SHARE = { sit: 0.74, kneel: 0.72, sneak: 0.8, lie: 0.32, down: 0.32 };
  function tallOf(P) { P.x.tall = P.high * (SHARE[P.stance] || 1); }

  /* ---------- how they hold themselves ---------- */
  const RIDES = { drive: "drive", saddle: "saddle", behind: "behind", top: "top", in: "sit" };
  const POSES = { sit: "sit", lie: "lie", kneel: "kneel" };
  function stanceOf(P) {
    const t = P.t;
    if (t.down) return "down";
    if (t.ride) return RIDES[t.ride.seat] || "top";
    if (t.sneak || (P.x && P.x.path.length && P.sneaks)) return "sneak";
    return POSES[t.pose] || "stand";
  }
  const pending = (P, ...k) => (P.cur && k.includes(P.cur.k)) || P.queue.some(q => k.includes(q.k));
  function setStance(P) {
    if (pending(P, "fall", "rise", "await")) return;                              /* what happened says when */
    const want = stanceOf(P);
    if (P.cur || P.v) P.idle = clock;
    if (want === P.stance) { if (P.A && P.A.state.stance !== want && clock - (P.idle || 0) > 0.6) P.A.stance(want); return; }      /* a move that was cut short can leave them in another one */
    if (want === "stand" && P.cur && P.cur.hold) return;
    P.stance = want;
    if (P.A) P.A.stance(want);
    tallOf(P);
  }

  /* ---------- what just happened ---------- */
  function happened(m, who, fresh) {
    const l = Array.isArray(m.ev) ? m.ev : [];
    if (!seen || seenFor !== who || fresh) { seen = new Set(l.map(e => e.id)); seenFor = who; return; }
    for (const e of l) if (e && e.id && !seen.has(e.id)) { seen.add(e.id); try { take(e); } catch (err) { console.warn("Something that happened could not be shown.", e, err); } }
    if (seen.size > 300) seen = new Set(l.map(e => e.id));
  }
  const KNOWN = new Set(["hurt", "fall", "rise", "heal", "door", "take", "drop", "use", "draw", "stow", "say", "emote", "climb", "off", "hitch", "reins", "bolt", "wreck", "jump"]);
  function take(e) {
    const P = people.get(e.who), add = (Q, it) => { it.born = clock; Q.queue.push(it); rigs.hold(Q, it); };
    if (e.k === "attack" || e.k === "cast") {
      const blow = { id: e.id, done: false, at: 0 }, ids = [e.at, ...(Array.isArray(e.at2) ? e.at2 : [])], to = [...new Set(ids)].filter(i => i && i !== e.who).map(i => people.get(i)).filter(Boolean);
      if (P) add(P, { k: e.k, e, blow, to }); else later.push({ at: clock + 0.25, run: () => { blow.done = true; } });
      for (const Q of to) add(Q, { k: "await", e, blow });
    } else if (KNOWN.has(e.k)) {
      if (e.k === "door") holdDoor(e, P);
      if (P) add(P, { k: e.k, e });
    }
  }
  /* A door opened by somebody waits for the hand. */
  function holdDoor(e, P) {
    const d = C.doors && C.doors.get(e.e);
    if (!d || !P || !P.F || P.queue.length > 1 || d.a === d.to) return;
    const to = d.to; d.to = d.a; d.wait = to;
    later.push({ at: clock + 2.2, run: () => letDoor(e.e) });
  }
  function letDoor(id) { const d = C.doors && C.doors.get(id); if (d && d.wait != null) { d.to = d.wait; d.wait = null; } }

  /* ---------- the fight around them ---------- */
  /* Looks only: who stands ready, where heads turn, and what a body does by itself
     when something comes at it or goes off beside it.  Nothing here waits in a
     queue, so no blow, spell or step is ever later because of it. */
  const isFoe = P => P.t.kind === "foe" && !P.t.pal;
  const upright = P => !!(P.A && P.F && P.t && P.x && P.x.p && !P.rig && (P.stance === "stand" || P.stance === "sneak"));
  const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  function armed(P) {
    if (P.t.down) return false;
    const g = P.A ? P.A.state.gear : P.t.gear;
    return !!(g && g.out && [g.r, g.l].some(h => h && h.k && !/^(torch|lantern|other|none)$/.test(h.k)));
  }
  function foeOf(P) {
    const old = people.get(P.foe), good = old && old.t && old.x && old.x.p && old.x.g.visible && !old.t.down && gap(old.x.p, P.x.p) < 14;
    if (good && clock < P.foeTill) return old;
    const Q = nearestFoe(P);
    if (good && Q && isFoe(old) !== isFoe(P) && gap(old.x.p, P.x.p) < gap(Q.x.p, P.x.p) * 1.3) return old;      /* not back and forth between two who are as near */
    P.foe = Q ? Q.id : "";
    return Q;
  }
  /* Who holds a weapon and has a foe about stands ready.  Empty hands do so once blows or spells have been
     exchanged, or when the foe is armed and near. A guard on watch goes on watching until then. */
  function stepReady(P) {
    if (clock < P.asked) return;
    P.asked = clock + 0.3 + P.lag * 0.1;
    let on = false;
    const t = P.t;
    if (!P.rig && P.x.p && !t.down && !t.ride && !t.pose) {
      const Q = foeOf(P), hot = clock - P.hot < HOT;
      on = !!Q && (hot || !t.eye && (armed(P) || armed(Q) && gap(Q.x.p, P.x.p) < 7));
    }
    if (on !== P.ready) { P.ready = on; if (P.A) P.A.guard(on); }
  }
  function heat(P, Q) { P.hot = clock; P.asked = 0; if (Q && Q.t && isFoe(Q) !== isFoe(P)) { P.foe = Q.id; P.foeTill = clock + 6; } }
  /* s: { at(): a place, from, till, k: what counts more, not: who does not turn to it } */
  function sight(s) { sights.push(s); if (sights.length > 24) sights.shift(); }
  function watching(P) {
    let best = null;
    for (const s of sights) if (clock >= s.from + P.lag * 0.22 && clock < s.till + P.lag * 0.3 && s.not !== P && (!best || s.k >= best.k)) { const p = s.at(); if (p && gap(p, P.x.p) < SIGHT && gap(p, P.x.p) > 0.2) best = { k: s.k, p }; }
    return best && best.p;
  }
  /* what the body does by itself, unless it is already doing something that counts */
  function twitch(P, kind, o) {
    if (!upright(P) || P.travel || P.pin || P.t.ride || P.cur && !/^(await|say|emote)$/.test(P.cur.k)) return false;
    P.A.act(kind, { ...o, now: true });
    P.awake = clock + 1.5;
    return true;
  }
  /* A blow, a shot or a spell has begun.  eta: seconds until it reaches them. */
  function threat(P, it, eta) {
    const e = it.e, spell = it.k === "cast", kind = spell && (KIND.test(e.anim) || it.to.every(Q => isFoe(Q) === isFoe(P)));
    const home = () => placeOf(P);
    sight({ at: home, from: clock, till: clock + it.hit + 0.15, k: 1, not: P });
    if (kind) return;
    heat(P, it.to[0]);
    it.blow.eta = clock + eta;
    for (const Q of it.to) {
      heat(Q, P);
      if (Q === P) continue;
      const early = spell ? 0.5 : /^(shoot|throw)$/.test(e.anim || "") ? 0.34 : 0.2;
      later.push({ at: clock + Math.max(0.06 + Q.lag * 0.14, eta - early - Q.lag * 0.12), run: () => { if (!it.blow.done) twitch(Q, "brace"); } });
    }
  }
  /* It has left the hand.  fly: seconds on the way. */
  function loosed(P, it, fly) {
    const e = it.e, from = P.x && P.x.p, to = it.to.map(placeOf).filter(Boolean)[0];
    if (!from || !to || it.k !== "cast") return;
    const a = { x: from.x, y: from.y, z: from.z }, b = { x: to.x, y: to.y, z: to.z }, t0 = clock, T = Math.max(0.05, fly), kind = KIND.test(e.anim) || it.to.every(Q => isFoe(Q) === isFoe(P));
    const at = { x: 0, y: 0, z: 0, h: 0.85 };
    sight({ at: () => { const u = clamp((clock - t0) / T, 0, 1); at.x = mix(a.x, b.x, u); at.y = mix(a.y, b.y, u); at.z = mix(a.z, b.z, u); return at; }, from: t0, till: t0 + T + (kind ? 0.6 : 1.5), k: 2, not: null });
    if (kind) return;
    const r = (LOUD[e.anim] || 2) + (it.to.length > 1 ? Math.max(...it.to.map(Q => { const p = placeOf(Q); return p ? gap(p, b) : 0; })) * 0.7 : 0), dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1;
    for (const Q of people.values()) {
      if (Q === P || it.to.includes(Q) || !Q.x || !Q.x.p) continue;
      const p = Q.x.p, own = isFoe(Q) === isFoe(P) ? 0.6 : 1, d = gap(p, b), u = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / L2, 0, 1), side = Math.hypot(p.x - a.x - dx * u, p.z - a.z - dz * u);
      const shy = (k, x, z) => () => { if (Q.x && Q.x.p) twitch(Q, "flinch", { from: near(Math.atan2(x - Q.x.p.x, z - Q.x.p.z) - (Q.yaw || 0)), k }); };
      if (d < r) later.push({ at: clock + fly + 0.02 + d * 0.03 + Q.lag * 0.1, run: shy(own * clamp(1.25 - d / r, 0.3, 1), b.x, b.z) });
      else if (fly > 0.15 && side < 1.15 && u > 0.12) later.push({ at: clock + Math.max(0, fly * u - 0.16 + Q.lag * 0.06), run: shy(own * 0.6, a.x + dx * u, a.z + dz * u) });      /* it goes past them */
    }
  }

  /* ---------- one thing after another ---------- */
  /* starts a move and says how long it takes and when it counts, also for people
     who cannot move */
  function play(P, kind, o) {
    if (P.rig) return rigs.answer(P, kind, o);
    if (P.A && P.F) { const h = P.A.act(kind, { ...o, now: true }); return { time: h.time || 0.3, hit: (h.time || 0.3) * (h.hitAt || 0), h }; }
    return { time: 0.45, hit: 0.3, h: null };
  }
  const placeOf = Q => Q && (Q.x && Q.x.p ? Q.x.p : Q.p) || null;
  const walking = P => !!(P.x && (P.x.path.length || P.x.run || P.v > 0.25));
  function spotFor(P, it) {
    const e = it.e;
    if (it.to) { const l = it.to.map(placeOf).filter(Boolean); if (!l.length) return null; return l.length === 1 || e.at ? l[0] : { x: l.reduce((s, p) => s + p.x, 0) / l.length, y: l[0].y, z: l.reduce((s, p) => s + p.z, 0) / l.length }; }
    if (it.k === "door" && C.A && e.e) { const s = C.A.side(e.e), u = 1 / C.A.w; return s ? { x: (s[0] + s[2]) / 2 * u, y: 0, z: (s[1] + s[3]) / 2 * u } : null; }
    if (it.k === "climb") { const x = C.minis.get(e.on); return x && x.p || null; }
    if (e.it) return spots.get(e.it) || null;
    if (it.k === "await") return placeOf(people.get(e.who));
    return null;
  }

  function begin(P, it) {
    P.cur = it; it.t = 0; it.phase = it.k === "await" ? "await" : "ready"; it.time = 0; it.hit = 0; it.did = false;
    if (it.k === "await") return;
    if (clock - it.born > STALE && it.k !== "fall" && it.k !== "rise") { strike(P, it); it.phase = "over"; return; }
  }

  /* the moment a blow lands, or a hand touches */
  function strike(P, it) {
    if (it.did) return;
    it.did = true;
    if (it.k === "draw" || it.k === "stow") setOut(P, it.k === "draw");
    if (it.k === "door") letDoor(it.e.e);
    if (!it.blow) return;
    const from = P.x && P.x.p, to = it.to.map(placeOf)[0], flies = it.k === "cast" || /^(shoot|throw)$/.test(it.e.anim || "");
    let fly = 0;
    if (flies && from && to) fly = clamp(Math.hypot(to.x - from.x, to.z - from.z) / METRE / REACH, 0, 0.8);
    const drawn = fx("launch", { e: it.e, from: P, to: it.to });
    if (typeof drawn === "number" && drawn >= 0) fly = Math.min(3, drawn);
    if (fly > 0.02) later.push({ at: clock + fly, run: () => { it.blow.done = true; } }); else it.blow.done = true;
    if (P.x) loosed(P, it, fly);
  }

  /* what the one who is aimed at does about it */
  function react(P, it) {
    const e = it.e, next = P.queue.find(q => q.k !== "hurt"), falls = next && next.k === "fall";
    if (e.res === "hit" || e.res === "crit") {
      const big = e.res === "crit" && !falls && P.stance !== "down" && P.stance !== "lie" && !P.t.ride;
      P.struck.set(e.who || "", clock);
      const h = play(P, "hurt", { big });
      it.time = falls ? 0.16 : big ? h.time : Math.min(h.time, 0.7);
      if (e.k === "cast" && e.el === "fire" && !big && !falls && upright(P)) { P.A.act("burn"); P.awake = clock + 3; }      /* it follows the blow, and gives way to whatever they do next */
    } else if (e.res === "miss" && P.stance !== "down" && P.stance !== "lie") it.time = play(P, "dodge", {}).time;
    else it.time = 0;
    fx("land", { e, on: P });
  }

  function start(P, it) {
    const e = it.e, big = !!e.big;
    let h = null, o = null;
    switch (it.k) {
      case "attack": h = play(P, "attack", { anim: e.anim, hand: e.hand, k: e.w && e.w.k || "" }); break;
      case "cast": h = play(P, "cast", { anim: e.anim, el: e.el, hand: e.hand }); break;
      case "hurt": {
        const by = P.struck.get(e.by || "");
        if (by != null && clock - by < 8) { P.struck.delete(e.by || ""); h = { time: 0, hit: 0 }; break; }
        const falls = P.queue[0] && P.queue[0].k === "fall";
        h = play(P, "hurt", { big: big && !falls && P.stance !== "down" }); if (falls) h.time = 0.16;
        break;
      }
      case "fall": P.stance = "down"; if (P.A && !P.falling) h = play(P, "fall"); else h = { time: 0.4, hit: 0.2 }; P.falling = false; tallOf(P); break;
      case "rise": P.stance = "stand"; h = play(P, "rise"); tallOf(P); break;
      case "heal": h = { time: 0.2, hit: 0 }; fx("heal", { on: P, e }); if (P.A && P.stance === "stand" && !P.queue.length) { const r = play(P, "emote", { anim: "nod" }); h.time = Math.min(1, r.time); } break;
      case "door": h = play(P, "door", { how: e.how }); break;
      case "take": case "drop": case "use": h = play(P, it.k, { it: nameOf(e.it) }); break;
      case "draw": case "stow": { const g = P.t.gear, k = g && g.r && g.r.k || g && g.l && g.l.k || ""; h = play(P, it.k, { k, hand: g && !(g.r && g.r.k) && g.l && g.l.k ? "l" : "r" }); break; }
      case "say": h = play(P, "say", { how: e.how }); h.time = Math.min(h.time, 1.6); break;
      case "emote": h = play(P, "emote", { anim: e.anim }); break;
      default: h = (o = rigs.more[it.k]) ? o(P, it) : { time: 0, hit: 0 };
    }
    h = h || { time: 0, hit: 0 };
    it.time = h.time; it.hit = Math.min(h.hit || 0, h.time); it.h = h.h || null; it.t = 0; it.phase = "play"; P.chain = false;
    if (it.blow && it.to && P.x && P.x.p) {
      const p = it.to.map(placeOf).filter(Boolean)[0], d = p ? gap(p, P.x.p) : 0;
      threat(P, it, it.hit + (it.k === "cast" ? /^(burst|beam|rise|touch|ward)$/.test(e.anim) ? 0.12 : clamp(d * 0.13, 0.2, 0.7) : /^(shoot|throw)$/.test(e.anim || "") ? clamp(d / 21, 0.05, 0.7) : 0));
    }
    fx("act", { kind: it.k, e, on: P, to: it.to || [], hit: it.hit, time: it.time });
  }
  const nameOf = id => { const x = id && C.minis.get(id); return x ? (x.t.name || "") + " " + (x.t.icon || "") : ""; };
  function setOut(P, out) { P.out = out; if (P.F) { P.F.setOut(out ? 1 : 0); P.A.gear({ ...P.A.state.gear, out }); P.marks = null; } }

  const AIMS = new Set(["attack", "cast", "door", "take", "use", "drop", "hitch", "climb"]);
  const STRIKES = q => q.k === "attack" || q.k === "cast";
  function stepQueue(P, dt) {
    if (!P.cur && P.queue.length) begin(P, P.queue.shift());
    const it = P.cur;
    if (!it) { if (P.wantOut != null && P.wantOut !== P.out && P.F && !pending(P, "draw", "stow")) setOut(P, P.wantOut); return; }
    it.t += dt;
    if (it.phase === "await") {
      if (it.blow.done || it.t > FAR_BLOW) { it.phase = "play"; it.t = 0; it.did = true; it.time = 0; it.hit = 0; react(P, it); }
      else if (P.queue.some(STRIKES) && (it.blow.eta == null ? it.t > 0.7 : it.blow.eta - clock > 0.6)) it.phase = "over";      /* they have something of their own to do before it can reach them */
      else if (P.stance === "stand" || P.stance === "sneak") P.watch = placeOf(people.get(it.e.who));
      if (it.phase !== "over") return;
    }
    if (it.phase === "ready") {                                                  /* arrive, turn to them, and let them be ready for it */
      const at = AIMS.has(it.k) ? spotFor(P, it) : null, far = at && P.x && P.x.p ? Math.hypot(at.x - P.x.p.x, at.z - P.x.p.z) : 0;
      const run = P.x && P.x.run;
      if (it.k === "jump" && run && run.hop && performance.now() - run.t < run.ms * (1 - run.hop)) return;      /* the run up to it */
      if (walking(P) && !P.pin && !(P.t && P.t.ride) && it.t < 4 && it.k !== "hurt" && it.k !== "say" && it.k !== "fall" && it.k !== "jump" && it.k !== "emote") return;
      P.aim = far > 0.15 ? at : null;
      it.turned = (it.turned || 0) + dt;
      const off2 = P.aim && P.yaw != null ? Math.abs(near(Math.atan2(at.x - P.x.p.x, at.z - P.x.p.z) - P.yaw)) : 0;
      const set = !it.to || it.turned > (P.chain ? 0.1 : 0.8) || P.queue.length > 3 || it.to.every(Q => !Q.A || (Q.cur && Q.cur.blow === it.blow));
      if ((off2 > 0.3 && it.turned < 0.45) || !set) return;
      start(P, it);
    }
    if (it.phase === "play") {
      if (!it.did && it.t >= it.hit) strike(P, it);
      /* once it has left the hand, the next blow or spell cuts the rest of the move short */
      const next = it.did && STRIKES(it) && it.t > it.hit + 0.16 && !P.travel && P.queue.some(STRIKES);
      if (next) P.chain = true;
      else if (it.t < it.time - (it.then || P.travel ? 0 : 0.12)) return;
      strike(P, it);
      if (it.then) { const h = it.then(); it.then = null; it.time = h.time; it.t = 0; return; }
    }
    P.cur = null; P.aim = null; if (!pending(P, "climb", "off", "jump")) P.pin = null;
    if (P.queue.length) stepQueue(P, 0);
  }

  /* ---------- every picture ---------- */
  function nearestFoe(P) {
    let best = null, bd = 14;
    for (const Q of people.values()) {
      if (Q === P || !Q.x || !Q.x.p || !Q.t || Q.t.down) continue;
      const a = P.t.kind === "foe" && !P.t.pal, b = Q.t.kind === "foe" && !Q.t.pal;
      if (a === b) continue;
      const d = Math.hypot(Q.x.p.x - P.x.p.x, Q.x.p.z - P.x.p.z);
      if (d < bd) { bd = d; best = Q; }
    }
    return best;
  }

  /* how fast they go: at an easy pace on a short way, faster on a long one, so
     that nobody waits long for anybody */
  function pace(P) {
    const x = P.x, t = P.t, way = t.way;
    if (t.ride) { x.pace = 0; return; }
    if (way && way.id !== P.way) {
      P.way = way.id; P.sneaks = way.how === "sneak"; P.held = false;
      let len = 0; const u = 1 / C.A.w, p = way.p || [];
      for (let i = 1; i < p.length; i++) len += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]) * u;
      P.go = way.how === "sneak" ? clamp(len / 3.4, 0.85, 1.9) : way.how === "run" ? clamp(len / 2.1, 3, 6) : clamp(len / 2.7, 1.45, 5);
      P.goes = clock + 8;
    }
    if (!x.p) return;
    const goal = x.path.length ? null : { x: C.at3(x.at).x + x.off.x, z: C.at3(x.at).z + x.off.z }, d = goal ? Math.hypot(goal.x - x.p.x, goal.z - x.p.z) : 0;
    /* somebody led by the keys: the spot moves on many times a second, so keep up with it */
    if (!x.path.length || (x.path.length === 1 && !(way && P.goes > clock))) x.pace = Math.max(t.sneak ? 0.9 : 1.45, (d || 0.4) * 5.5);
    else x.pace = P.go || 2.2;
    /* a blow or a spell begun is finished before they walk on */
    if (P.cur && P.cur.phase === "play" && (P.cur.k === "attack" || P.cur.k === "cast" || P.cur.k === "fall" || P.cur.k === "rise") && way && P.cur.way !== undefined && P.cur.way !== way.id) x.pace = 0.0001;
    if (P.cur && P.cur.way === undefined) P.cur.way = way ? way.id : 0;
  }

  function stepOne(P, dt) {
    const x = P.x, t = P.t;
    if (!x || !x.p) return 0;
    stepQueue(P, dt);
    if (P.rig) return P.cur || P.queue.length ? 1 : 0;
    if (!P.F) { if (P.aim) { x.yawTo = Math.atan2(P.aim.x - x.p.x, P.aim.z - x.p.z); return 1; } return P.cur || P.queue.length ? 1 : 0; }
    pace(P);
    setStance(P);
    stepReady(P);
    const dragged = S.drag && S.drag.on && S.drag.id === P.id;
    let dx = 0, dz = 0;
    if (P.last && dt > 0) { dx = x.p.x - P.last.x; dz = x.p.z - P.last.z; }
    const far = Math.hypot(dx, dz), v = dt > 0 && far < 1.6 && !dragged ? far / dt : 0;
    P.v = v < 0.02 && P.v < 0.4 ? 0 : P.v + (v - P.v) * (1 - Math.exp(-dt * 16));
    P.last = { x: x.p.x, z: x.p.z };
    if (v > 0.1) { P.own = null; P.walked = Math.atan2(dx, dz); }

    /* which way they look */
    if (t.face !== P.face) { P.face = t.face; if (!P.cur && v < 0.1) P.own = null; }
    let want = P.yaw;
    const moved = v > 0.12 && !P.travel && !P.pin, at = P.at = rigs.seat(P);
    if (at && !at.free) {                                                          /* on a seat or a saddle: the body can turn only so far */
      want = at.yaw + (P.aim ? clamp(near(Math.atan2(P.aim.x - x.p.x, P.aim.z - x.p.z) - at.yaw), -0.7, 0.7) : 0);
      if (!P.aim && P.yaw != null && Math.abs(near(want - P.yaw)) < 0.5) P.yaw += near(at.yaw - (P.seatYaw ?? at.yaw));
    }
    else if (P.travel || P.pin) want = P.yaw;
    else if (at) { const by = near(at.yaw - (P.seatYaw ?? at.yaw)); if (P.yaw != null) P.yaw += by; if (P.own != null) P.own += by; want = P.aim ? P.own = Math.atan2(P.aim.x - x.p.x, P.aim.z - x.p.z) : P.own != null ? P.own : at.yaw; }
    else if (P.aim) { want = P.own = Math.atan2(P.aim.x - x.p.x, P.aim.z - x.p.z); }
    else if (P.heading != null) want = P.heading;
    else if (moved) want = P.walked;
    else if (t.eye && x.yawTo != null) want = x.yawTo;
    else if (P.ready && people.get(P.foe) && placeOf(people.get(P.foe))) { const q = placeOf(people.get(P.foe)); want = Math.atan2(q.x - x.p.x, q.z - x.p.z); P.own = null; }
    else if (P.own != null) want = P.own;
    else if (t.face != null) want = headingOf(t.face);
    else if (P.walked != null) want = P.walked;
    else { const Q = nearestFoe(P); if (Q) want = Math.atan2(Q.x.p.x - x.p.x, Q.x.p.z - x.p.z); }
    if (want == null) want = x.yaw || 0;
    if (P.yaw == null) P.yaw = want;
    const d = near(want - P.yaw), low = P.stance === "down" || P.stance === "lie";
    if (Math.abs(d) > 0.004) P.yaw = near(P.yaw + (low ? 0 : d * (1 - Math.exp(-dt * (P.aim ? 13 : moved ? 10 : 6)))));
    P.seatYaw = at ? at.yaw : null;
    x.yaw = P.yaw; x.yawTo = null;                                                 /* the map's lamp in the hand follows */
    const turning = Math.abs(d) > 0.45 && !low && !at && !P.travel;

    /* where they stand: the map's little hop at every step is not needed any more */
    if (!dragged) x.lift = 0;
    P.flat = mix(P.flat, low ? 1 : 0, 1 - Math.exp(-dt * 7));
    const b = x.body, bare = !!window.BHLOOK, foot = bare ? 0 : mix(FOOT, 0.012, P.flat);      /* with the look on a figure has no base: it stands on the ground (look.js draws its ring) */
    if (bare) for (let i = 0; i < 2; i++) if (b.children[i]) b.children[i].visible = false;
    b.rotation.z = 0; b.position.y = 0;
    if (b.children[0]) b.children[0].scale.y = mix(THIN, 0.12, P.flat);
    if (b.children[1]) { b.children[1].position.y = mix(0.026, 0.012, P.flat); b.children[1].scale.y = mix(0.6, 0.35, P.flat); }
    P.holder.position.set(0, foot, 0); P.holder.rotation.set(0, P.yaw, 0);
    x.g.position.y = x.p.y + x.lift + (x.seat || 0) + 0.012;
    const away2 = rigs.carry(P);

    /* where they look */
    const speed = away2 ? 0 : P.v / METRE / (at ? 1 : x.size || 1);
    P.A.move(turning && speed < 0.3 && !P.cur && (P.stance === "stand" || P.stance === "sneak") ? 0.7 : speed);
    let look = P.aim && P.cur && P.cur.k !== "await" ? P.aim : !low && !P.travel && sights.length && watching(P) || P.watch || null;
    if (!look && P.ready && !P.v) look = placeOf(people.get(P.foe));
    if (!look && !still && !P.travel) { const T = S.turn && people.get(S.turn); if (T && T !== P && T.x && T.x.p && T.x.g.visible && !P.v && Math.hypot(T.x.p.x - x.p.x, T.x.p.z - x.p.z) < 7) look = T.x.p; }
    P.A.look(look ? v1.set(look.x, (look.y || 0) + (look.h || 0.95), look.z) : null);
    P.watch = null;

    const busy = !!(P.cur || P.queue.length || P.v > 0 || turning || dragged || x.run || P.travel || P.pin || P.A.busy || Math.abs(P.flat - (low ? 1 : 0)) > 0.02 || P.A.state.baseName[0] === "~");
    if (busy) P.awake = clock + 0.6;
    /* off the picture nobody is animated, and far away not in every picture */
    P.due += dt;
    ball.center.set(x.g.position.x, x.g.position.y + 0.6, x.g.position.z); ball.radius = 1.3 * (x.size || 1);
    if (P.travel || P.pin || at) ball.center.y = Math.max(ball.center.y, P.world.y + 0.6);
    if (!x.g.visible || !frustum.intersectsSphere(ball)) { P.due = Math.min(P.due, 0.1); return P.cur || P.queue.length || P.v ? 1 : 0; }
    const away = ball.center.distanceTo(S.cam.position), every = away > 34 ? 3 : away > 20 ? 2 : 1;
    const awake = P.awake > clock;
    if (still && !awake) return 0;
    if ((P.nth = (P.nth || 0) + 1) % every) return awake ? 1 : 3;
    const go = Math.min(0.25, P.due); P.due = 0;
    P.F.update(go); P.A.update(go);
    S.drew++;
    return awake ? 1 : 3;
  }

  /* The few who stand close to the camera get the finer model, one after another
     and only while they do nothing.  Going away they get the small one back. */
  const CLOSE = 7, AWAY = 10, FINE = 4;
  /* With the look on, the two nearest within BESIDE spaces of the camera get the large model, and keep it until they are LEFT spaces away. */
  const BESIDE = 4.2, LEFT = 5.5, BEST = 2;
  let looked = 0;
  function finer(cam) {
    if (clock - looked < 1 || working || boot.backend !== "webgpu") return;
    looked = clock;
    const l = [];
    for (const P of people.values()) if (P.F && P.x && P.x.g.visible) l.push([P.x.g.position.distanceTo(cam.position), P]);
    l.sort((a, c) => a[0] - c[0]);
    l.forEach(([d, P], i) => { if (d < CLOSE && i < FINE) P.want = 1; else if (d > AWAY || i > FINE + 1) P.want = 2; });
    if (window.BHLOOK) l.map(([d, P]) => [P.lod === 0 ? d - LEFT + BESIDE : d, P]).sort((a, c) => a[0] - c[0]).forEach(([d, P], i) => { if (i < BEST && d < BESIDE) P.want = 0; else if (P.want === 0) P.want = 1; });      /* who has it already counts as a little nearer, so two people do not trade it back and forth */
    const hit = l.find(([, P]) => P.want != null && P.want !== P.lod && !P.cur && !P.queue.length && !P.v && !P.travel && P.A.state.baseName[0] !== "~");
    if (hit) { hit[1].lod = hit[1].want; load(hit[1]); }
  }

  function torches(flames) {
    for (const f of flames || []) {
      const P = f.visible && people.get(f.userData.id);
      if (!P || !P.F) continue;
      if (!P.marks) { P.marks = {}; for (const h of ["r", "l"]) if (P.F.held[h]) P.F.held[h].traverse(o => { if (/^fx_/.test(o.name) && !P.marks[o.name]) P.marks[o.name] = o; }); }
      const o = P.marks.fx_flame;
      if (!o) continue;
      o.updateWorldMatrix(true, false); f.position.setFromMatrixPosition(o.matrixWorld); f.position.y += 0.02;
    }
  }

  /* The rings look.js lays under people, out of sight in the picture view when asked (R in index.html).  Their
     own `visible` is set anew before every picture, so the camera is kept from them by the layer instead. */
  let bare = false;
  function rings() {
    const want = document.body.classList.contains("fs-norings");
    if (!want && !bare || !boot.scene) return;
    for (const o of boot.scene.children) if (o.isMesh && o.renderOrder === 3 && o.userData.style != null) { if (want) o.layers.disable(0); else o.layers.enable(0); }
    bare = want;
  }

  function onStep(c) {
    if (boot.wrapper) letFinish(boot.wrapper.r);
    S = c; S.drew = 0; S.turn = "";
    const dt = Math.min(0.25, Math.max(0, c.dt || 0)), out = { busy: false, calm: false, shadow: false };
    clock += dt;
    if (later.length) { const l = later.filter(q => q.at <= clock); later = later.filter(q => q.at > clock); l.forEach(q => q.run()); }
    if (sights.length) sights = sights.filter(s => clock < s.till + 0.4);
    c.cam.updateMatrixWorld();
    frustum.setFromProjectionMatrix(M4.multiplyMatrices(c.cam.projectionMatrix, c.cam.matrixWorldInverse));
    for (const P of people.values()) if (P.t && P.t.turn) S.turn = P.id;
    { const r = rigs.before(dt, c); if (r === 2) out.busy = true; else if (r) out.calm = true; }
    for (const P of people.values()) { const r = stepOne(P, dt); if (r === 1) out.busy = true; else if (r) out.calm = true; }
    rigs.after(dt, S);
    finer(c.cam);
    if (later.length) out.busy = true;
    torches(c.flames);
    const live = fx("step", dt); if (live) out.busy = true;
    rings();
    out.shadow = S.drew > 0 && (out.busy || (api.tick = (api.tick || 0) + 1) % 2 === 0);
    return out;
  }

  /* A fault in here must never stop the map: after a few, the standees come back. */
  const guard = (f, none) => a => {
    if (off) return none;
    try { return f(a); } catch (e) {
      console.warn("The figures on the map had a fault.", e);
      if (++faults > 20) { off = true; for (const P of [...people.values()]) { if (P.F && P.x) undress(P); leave(P); } if (C) for (const x of C.minis.values()) x.pace = 0; rigs.clear(); }
      return none;
    }
  };

  const api = {
    people: guard(onPeople), step: guard(onStep, { busy: false, calm: false, shadow: false }), list: people, fx: null, tick: 0, models, stanceOf,
    /* is it on the picture? */
    seen: x => { ball.center.set(x.g.position.x, x.g.position.y + 0.6, x.g.position.z); ball.radius = 2; return x.g.visible && frustum.intersectsSphere(ball); },
    get loader() { return loader; }, get catalog() { return cat; }, get waiting() { return line.length + (working ? 1 : 0); },
    /* for checks and for the page: the figure standing for a token, once it is there */
    of: id => people.get(id) || null,
    /* everything rigs.js needs from here */
    inside: { person, find: id => people.get(id) || null, placeOf, spots, play, near, headingOf, clamp, mix, setOut, now: () => clock, get C() { return C; }, after: (s, run) => later.push({ at: clock + s, run }), tallOf, METRE, FOOT },
  };
  const rigs = api.rigs = createRigs(boot, api);
  return api;
}
