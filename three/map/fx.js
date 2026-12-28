/* What flies, burns and glows when people attack and cast.

     import { createFx } from "./fx.js";
     const fx = createFx(scene, { step: 1 });       once, when the scene is made
     each frame, before drawing:  fx.update(dt)     dt in seconds

   Places are anything with x, y, z (or [x, y, z]) in the scene's own units, and
   so are area and at.  `step` is how many of those units one step of 1.5 metres
   takes: 1 in the Fight map, 1.5 in a scene in metres.

     fx.shot({ kind, from, to, hit, onLand, el, what })
         kind    bow crossbow pistol rifle thrown wand staff
         from    the string, the muzzle, the hand.   to  the chest of the target
         hit     false: it flies past and strikes the ground beside
         what    for "thrown": "knife" (default), "axe" or "spear"
     fx.cast({ anim, el, from, to, area, hit, onLand })
         anim    hurl beam burst rise touch ward summon wave
         who     the people it strikes (a list), for fire that stays on them.  Left out:
                 those of the map who wait for this very spell
         area    how far a burst, a ward or a circle reaches; half the width of a wave
     fx.swing({ points, el, live }) the places the tip of the blade went through, or
                                   pairs of them [hilt, tip].  Gives { add(point) }:
                                   with live: 1 give the first one and add one each frame
     fx.impact({ at, el, kind, crit })     kind: the weapon that struck, or what was
                                           struck: "stone" "wood" "water"
     fx.burn({ who, el, time, wait })   flames sit on a person of the map (or a figure, or a
                                   place) and go with it as it moves or falls, then smoke.
                                   A cast of fire does this by itself to those it strikes
     fx.heal({ at })  fx.dust({ at, n })  fx.splinters({ at })      at: on the ground
     fx.glow({ who, el, hand })    who: a figure (figure.js), a thing of the scene, a
                                   place, or a list of these.  Gives { stop() }.  It
                                   ends by itself after 2.4 seconds: ask again to go on
     fx.clear()   fx.busy (how many are alive)   fx.calm = true   fx.dispose()

   Each call that lands gives back { land, end } in seconds, and calls onLand once
   at that moment (not after clear()).  Nothing here ever throws.

   Settings of createFx, all but step may be changed later as fx.<name>:
     calm        fewer particles and no flashes.  Left out: what the system asks for
     ground      function (x, z): how high the floor is there.  Left out: 0
     shade       how light the place is, 0 to 1, or a function (x, z).  Smoke, dust,
                 stones and leaves give no light of their own and are darkened by it
     lampPower   strength of the two lamps the effects share (1)
     lamps       how many lamps, 0 to 4 (2).  They are always in the scene, dark when
                 not needed, so nothing is ever compiled again because of them.

   After the last effect the parts of it stay in the scene, hidden and empty. */

import * as THREE from "../vendor/three.webgpu.js";
import { createStuff, add3, sub3, mix3, len3, unit } from "../fx/particles.js";
import { makeElements, ELEMENTS } from "../fx/elements.js";

export { ELEMENTS };
export const CASTS = ["hurl", "beam", "burst", "rise", "touch", "ward", "summon", "wave"];
export const SHOTS = ["bow", "crossbow", "pistol", "rifle", "thrown", "wand"];
const STEP = 1.5, LONGEST = 2.42, UP = [0, 1, 0], TAU = Math.PI * 2;

/* dark and light colour for the things every element draws alike: rings, circles, shells */
const COL = {
  fire: ["#a82a06", "#ff9d3c"], ice: ["#4f97c6", "#eefaff"], water: ["#1a608f", "#bfeaf6"], lightning: ["#6a58e0", "#efeaff"], earth: ["#5c4a35", "#cdb287"],
  wind: ["#8fafa5", "#ffffff"], poison: ["#3f5f10", "#b9dc42"], acid: ["#7f8604", "#eef07a"], holy: ["#e3b04c", "#fff8dc"], dark: ["#1a0d2c", "#8e63c6"],
  mind: ["#a83c92", "#fbc4e8"], force: ["#5d8fd0", "#ffffff"], nature: ["#2c5a1c", "#a9c25c"], blood: ["#5a080d", "#d2262b"], sound: ["#1f7a78", "#d8fff4"],
};
const BLADES = /sword|dagger|axe|scythe|claw|spear|thrown|bow|crossbow|slash|stab/, BLUNT = /mace|hammer|staff|fist|shield|whip|punch|kick|bash/;

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export function createFx(scene, o = {}) {
  const units = (Number(o.step) > 0 ? Number(o.step) : STEP) / STEP;        /* scene units in a metre */
  const S = createStuff(scene, units, { lamps: clamp(o.lamps ?? 2, 0, 4), lampPower: o.lampPower ?? 1 });
  if (window.BHLOOK && BHLOOK.spell) { const ask = S.lamp; S.lamp = q => { ask(q); try { BHLOOK.spell(q, units, S); } catch (e) {} }; }      /* with the look on, the light of a spell is one of the scene's real lights (three/map/look.js) */
  const EL = makeElements(S), r = S.r, A = S.add;
  let calm = o.calm ?? (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
  let ground = typeof o.ground === "function" ? o.ground : null, shade = o.shade ?? 1, told = false;
  S.calm = !!calm;
  S.ground = (x, z) => { if (!ground) return 0; const y = Number(ground(x * units, z * units)); return Number.isFinite(y) ? y / units : 0; };

  /* ---------- places ---------- */
  const place = p => {
    if (!p) return null;
    if (p.isObject3D) p = p.getWorldPosition(new THREE.Vector3());
    const v = Array.isArray(p) ? p : [p.x, p.y, p.z];
    const q = [Number(v[0]), Number(v[1]), Number(v[2])];
    return q.every(Number.isFinite) ? [q[0] / units, q[1] / units, q[2] / units] : null;
  };
  const floor = p => [p[0], S.ground(p[0], p[2]), p[2]];
  const element = el => EL[el] || EL.force;
  const colours = el => COL[el] || COL.force;
  /* the two ends, made whole when one is missing */
  function ends(q) {
    let a = place(q.from), b = place(q.to ?? q.at);
    if (!a && !b) return null;
    if (!b) b = q.need ? add3(a, [0, 0, 3]) : a.slice();
    if (!a) a = add3(b, UP, 0.4);
    const d = sub3(b, a), flat = unit([d[0], 0, d[2] || 1e-4]);
    return { a, b, dist: len3(d), dir: unit(d), flat, side: [-flat[2], 0, flat[0]] };
  }
  const missed = q => q.hit === false || q.res === "miss";

  /* ---------- effects ---------- */
  const alive = new Set();
  const say = e => { if (!told) { told = true; console.warn("An effect on the map stopped early.", e); } };
  /* len: how long it makes new things.  at: [[seconds, what to do], ...] */
  function run(len, tick, at = [], first) {
    const e = { t: 0, len: Math.min(len, LONGEST - 0.1), end: LONGEST, live: 0, tick, at: at.filter(x => x[1]).sort((x, y) => x[0] - y[0]) };
    const c = first || [0, 0, 0];
    S.shade = clamp(Number(typeof shade === "function" ? shade(c[0] * units, c[2] * units) : shade) || 0, 0.03, 1);
    e.shade = S.shade;
    alive.add(e);
    go(e, -1);
    return e;
  }
  function go(e, dt) {
    S.owner = e; S.shade = e.shade;
    try {
      while (e.at.length && e.at[0][0] <= e.t + 1e-6) e.at.shift()[1]();
      /* one last time when its time is up, so that nothing ends just short of landing */
      if (e.tick && dt >= 0 && !e.over) { e.over = e.t >= e.len; e.tick(dt, e.t); }
    } catch (x) { e.tick = null; e.at = []; say(x); }
    S.owner = null;
  }
  /* the caller's own function: its mistakes must not stop the drawing */
  const once = f => { let done = false; return () => { if (done || typeof f !== "function") return; done = true; const own = S.owner; S.owner = null; try { f(); } catch (x) { say(x); } S.owner = own; }; };
  const safe = f => q => { try { return f(q || {}) || NOTHING; } catch (x) { S.owner = null; say(x); try { if (q && typeof q.onLand === "function") q.onLand(); } catch (y) { say(y); } return NOTHING; } };
  const NOTHING = Object.freeze({ land: 0, end: 0, add() {}, stop() {} });
  const lit = (E, at, k = 1, life = 0.45, more) => { if (E.lamp[1] > 0) S.lamp({ at, c: E.lamp[0], pow: E.lamp[1] * k, life, ...more }); };

  /* ---------- casting ---------- */
  let now = 0, volley = null;      /* several thrown at once from one hand fan out, so each is seen as its own */
  function missile(E, q, k = 1) {
    const w = ends({ ...q, need: 1 }), miss = missed(q), land = once(q.onLand);
    /* a miss goes by at the shoulder and comes down behind */
    const bend = r() < 0.5 ? -1 : 1, end = miss ? floor(add3(add3(w.b, w.flat, 1.3), w.side, bend * 0.75)) : w.b;
    const d = sub3(end, w.a), far = len3(d), T = E.speed ? clamp(far / E.speed, 0.2, 0.8) : 0.03;
    const strike = dir => {
      if (miss) { E.hit(add3(end, UP, 0.12), [dir[0] * 0.3, 0.4, dir[2] * 0.3], 0.55 * k); E.mark(end, 0.4 * k, 0.9); lit(E, add3(end, UP, 0.3), 0.5, 0.35); }
      else { E.hit(end, dir, 0.92 * k); if (end[1] - S.ground(end[0], end[2]) < 2.2) E.mark(floor(end), 0.55 * k, 1.35); lit(E, end, 1.25, 0.5); }
      land();
    };
    if (!E.speed) {        /* lightning does not fly, it is there */
      const n = S.calm ? 2 : 4, bolt = i => () => { E.fork(i ? add3(w.a, S.dir(), 0.05) : w.a, end, i % 2 ? 0.8 * k : 1.15 * k, { life: S.calm ? 0.16 : 0.09 }); };
      run(0.3, null, [...Array.from({ length: n }, (_, i) => [i * (S.calm ? 0.13 : 0.062), bolt(i)]), [0.03, () => strike(unit(d))]], w.a);
      lit(E, w.a, 0.5, 0.2, { flash: 1 });
      return { land: 0.03, end: 0.8 };
    }
    const h = { p: w.a.slice(), v: [0, 0, 0], dir: unit(d), k: 0.92 * k, t: 0, first: true, far: Math.min(far, 9), bend }, rise = E.arc * far;
    if (volley && volley.t === now && len3(sub3(volley.a, w.a)) < 0.05) volley.n++; else volley = { t: now, a: w.a, n: 0, d: unit(d) };
    const off = sub3(unit(d), volley.d), fan = volley.n ? (off[0] * w.side[0] + off[2] * w.side[2] < 0 ? -1 : 1) * Math.ceil(volley.n / 2) * Math.min(0.5, far * 0.1) : 0;      /* away from the first one, so they never cross */
    const at = u => { const s = E.path ? E.path(u, h) : [0, 0], p = mix3(w.a, end, u), out = 4 * u * (1 - u), up = rise * out + Math.abs(fan) * 0.35 * out + s[1], by = s[0] + fan * out; return [p[0] + w.side[0] * by, p[1] + up, p[2] + w.side[2] * by]; };
    const e = run(T + 0.02, dt => {
      if (h.dead) return;
      const u = Math.min(1, e ? e.t / T : 0), p = at(u), next = at(Math.min(1, u + 0.02)), prev = at(Math.max(0, u - 0.02));
      h.dir = unit(sub3(next, prev)); h.v = [h.dir[0] * far / T, h.dir[1] * far / T, h.dir[2] * far / T];
      h.old = h.p; h.p = p; h.t = u * T;
      if (u >= 1) { h.dead = true; strike(h.dir); return; }
      E.head(h, dt); h.first = false;
    }, [], w.a);
    S.owner = e;
    if (E.lamp[1] > 0) S.lamp({ on: h, at: h.p, c: E.lamp[0], pow: E.lamp[1] * 0.75, life: T + 0.1, in: 0.1 });
    S.owner = null;
    return { land: T, end: T + 1.35 };
  }

  const casts = {
    hurl: (E, q) => missile(E, q),
    beam(E, q) {
      const w = ends({ ...q, need: 1 }), miss = missed(q), land = once(q.onLand), T = 0.85;
      const end = miss ? add3(add3(w.b, w.flat, 1.6), w.side, r() < 0.5 ? -0.8 : 0.8) : w.b, d = sub3(end, w.a);
      const b = { a: w.a, b: end, dir: unit(d), len: Math.max(0.3, len3(d)), k: 1, t: 0, T, first: true };
      let next = 0.08, n = 0;
      lit(E, mix3(w.a, end, 0.75), 1.1, T, { in: 0.15 });
      run(T, (dt, t) => {
        b.t = t; E.line(b, dt); b.first = false;
        /* it keeps striking for as long as it holds */
        if (t >= next && t < T * 0.8) { next += 0.15; const s = n++ ? 0.42 : 0.8; if (!miss) E.hit(end, [b.dir[0] * -0.4, 0.3, b.dir[2] * -0.4], s); else if (n === 1) E.soft(end, [0, 0.5, 0], 0.9); }
      }, [[0.1, () => { if (!miss) E.mark(floor(end), 0.5, 1.2); land(); }]], w.a);
      return { land: 0.1, end: T + 0.6 };
    },
    burst(E, q) {
      const w = ends(q), g = floor(w.b), R = clamp((Number(q.area) || 0) / units || 1.9, 0.6, 12), land = once(q.onLand), c = colours(E.name), k = clamp(0.62 + R * 0.14, 0.7, 1.25);
      const quick = clamp(R / 9, 0.16, 0.42);        /* how long until it is all the way out */
      const ring = (f, n, s) => { for (let i = 0; i < n; i++) E.tall(floor(add3(g, S.round((i + r(-0.25, 0.25)) * TAU / n + f * 5, R * f * r(0.9, 1.08)))), s * k, f * quick); };
      /* an element with a burst of its own; its light swells once and goes on glowing while the floor burns */
      if (E.burst) { run(0.3, null, [[0, () => { E.burst(g, R, quick); lit(E, add3(g, UP, 0.8), 1.6, 0.42); lit(E, add3(g, UP, 0.5), 0.3, 1.3, { in: 0.2 }); }], [quick * 0.6, land]], g); return { land: quick * 0.6, end: 2.2 }; }
      run(0.3, null, [[0, () => {
        E.hit(add3(g, UP, 0.55), UP, 0.95 * k);
        E.mark(g, R * 0.8, 1.6);
        if (!E.spread) A({ c: "shock", flat: 1, at: add3(g, UP, 0.05), s: [R * 0.4, R * 2.3], life: quick + 0.2, d: c[0], l: c[1], a: E.in ? 0.4 : 0.7, in: 0.05, out: 0.4, er: 0.5 });
        if (!E.in && !E.spread) A({ c: "ring", flat: 1, at: add3(g, UP, 0.07), s: [R * 0.5, R * 2.15], life: quick + 0.16, d: c[0], l: c[1], a: 0.6, in: 0.05, out: 0.4, er: 0.6 });
        lit(E, add3(g, UP, 0.8), 1.9, 0.6);
        if (E.spread) E.spread(g, R, quick); else { ring(R > 2.6 ? 0.3 : 0.45, Math.max(3, S.n(7)), 1);
        if (R > 2.6) ring(0.6, Math.max(4, S.n(clamp(R * 3.6, 9, 18))), 1.08);
        ring(0.88, Math.max(4, S.n(clamp(R * 7, 8, 24))), 1.18); }
        for (let i = S.n(10); i > 0; i--) { const d = S.round(r(TAU), 1); E.bit(add3(add3(g, UP, 0.4), d, 0.3), add3([d[0] * R * r(1, 2.4), 0, d[2] * R * r(1, 2.4)], UP, r(1.4, 3.2)), 1.05); }
      }], [quick * 0.6, land]], g);
      return { land: quick * 0.6, end: 1.7 };
    },
    rise(E, q) {
      const w = ends(q), g = floor(w.b), land = once(q.onLand), miss = missed(q), R = clamp((Number(q.area) || 0) / units || 0.62, 0.4, 6), at = miss ? floor(add3(g, w.side, 1)) : g, c = colours(E.name);
      const up = (n, f, s, wait) => { if (E.spread) return; for (let i = 0; i < n; i++) E.tall(floor(add3(at, S.round((i + r(0.5)) * TAU / n, R * f))), s, wait + r(0.08)); };
      run(0.55, dt => { for (let i = S.n(16 * dt); i > 0; i--) E.bit(add3(at, S.round(r(TAU), r(0.2, 1) * R, 0.1)), [r(-0.4, 0.4), r(2.2, 4.2), r(-0.4, 0.4)], 1); }, [
        [0, () => { E.mark(at, R * 1.15, 1.6); lit(E, add3(at, UP, 0.7), 1.4, 0.95, { in: 0.25 }); up(4, 1, 0.72, 0); if (E.spread) for (let i = 0; i < 4; i++) A({ c: "ring", flat: 1, at: add3(at, UP, 0.08), v: [0, 2.6, 0], drag: 0.6, wait: i * 0.13, s: [R * 2.7, R * 1.9], life: 0.6, d: c[0], l: c[1], a: 0.95, in: 0.12, out: 0.5, er: 0.3 }); }],
        [0.14, () => { E.tall(add3(at, w.flat, -0.12), 1.5, 0); up(3, 0.62, 1.12, 0.03); }],
        [0.24, land], [0.36, () => up(4, 0.95, 0.85, 0)]], g);
      return { land: 0.24, end: 1.7 };
    },
    touch(E, q) {
      const w = ends(q), land = once(q.onLand), miss = missed(q), k = miss ? 0.38 : 0.7, near = add3(w.b, w.dir, -0.12);
      const h = { p: w.dist < 3 ? w.a.slice() : add3(w.b, w.dir, -0.8), v: null, dir: w.dir, k: 0.42, t: 0, first: true }, from = h.p.slice(), T = 0.16;
      const e = run(T + 0.4, dt => {
        const t = e ? e.t : 0; h.t = t;
        if (t < T) { h.p = mix3(from, near, t / T); E.head(h, dt); h.first = false; } else h.dead = true;
        /* it clings to whoever was touched */
        if (t > T && !miss) for (let i = S.n(20 * dt); i > 0; i--) E.bit(add3(add3(w.b, S.dir(), 0.4), UP, r(-0.4, 0.3)), [r(-0.5, 0.5), E.in ? -0.6 : r(0.2, 1.2), r(-0.5, 0.5)], 0.7);
      }, [[T, () => { E.hit(near, w.dir, k); lit(E, near, miss ? 0.4 : 0.9, 0.5); land(); }], [T + 0.14, miss ? null : () => E.soft(w.b, [0, 0.3, 0], 0.85)]], w.a);
      return { land: T, end: 1.2 };
    },
    ward(E, q) {
      const w = ends(q), who = q.to || q.at ? w.b : w.a, g = floor(who), R = clamp((Number(q.area) || 0) / units || 1.12, 0.7, 6), T = 1.35, land = once(q.onLand), c = colours(E.name), mid = add3(g, UP, Math.min(0.95, R * 0.85));
      const nine = E.in ? "swirl" : "shell";
      run(T, (dt, t) => {
        if (t < 0.12) return;
        /* its matter goes round the edge of the shell */
        for (let i = S.n(15 * dt); i > 0; i--) { const a = r(TAU), y = r(-0.5, 0.7), f = Math.sqrt(1 - y * y) * R; E.bit(add3(mid, [Math.cos(a) * f, y * R, Math.sin(a) * f]), [-Math.sin(a) * 1.6, r(0.1, 0.7), Math.cos(a) * 1.6], 0.72); }
      }, [[0, () => {
        A({ c: "shell", at: mid, s: [R * 1.1, R * 2.3], grow: 0.16, life: T + 0.35, d: c[0], l: c[1], a: 0.66, in: 0.06, out: 0.62, er: 1, spin: 0.25, rot: r(-0.4, 0.4), flip: 0 });
        A({ c: "shell", at: mid, s: [R * 0.9, R * 2.15], grow: 0.2, life: T + 0.3, d: c[0], l: c[1], a: 0.3, in: 0.1, out: 0.6, er: 1, spin: -0.5, rot: 2.1, flip: 1 });
        const foot = 2 * Math.sqrt(Math.max(0.1, R * R - mid[1] * mid[1] + 2 * mid[1] * g[1] - g[1] * g[1])) + 0.35;       /* where the shell meets the floor */
        A({ c: "ring", flat: 1, at: add3(g, UP, 0.04), s: [foot * 0.5, foot], grow: 0.2, life: T + 0.3, d: c[0], l: c[1], a: 0.6, in: 0.06, out: 0.6, er: 0.8 });
        if (nine === "swirl") A({ c: "swirl", flat: 1, at: add3(g, UP, 0.05), s: R * 2.2, life: T, spin: 3, d: c[0], l: c[1], a: 0.6, er: 0.8 });
        lit(E, add3(mid, UP, 0.2), 0.9, T, { in: 0.2 });
      }], [0.2, land], [0.06, () => { for (let i = 0; i < 6; i++) E.tall(floor(add3(g, S.round(i * TAU / 6 + 0.3, R * 1.08))), 0.42, i * 0.03); }]], g);
      return { land: 0.2, end: T + 0.6 };
    },
    summon(E, q) {
      const w = ends(q), g = floor(w.b), R = clamp((Number(q.area) || 0) / units || 1.15, 0.6, 6), T = 0.95, land = once(q.onLand), c = colours(E.name);
      const e = run(T, (dt, t) => {
        /* drawn together from all sides, faster and closer */
        const u = t / T;
        for (let i = S.n((26 + 34 * u) * dt); i > 0; i--) { const a = r(TAU), f = R * (1.25 - 0.6 * u), p = add3(g, S.round(a, f, r(0.05, 0.5))); E.bit(p, add3(sub3(add3(g, UP, 0.5), p), [-Math.sin(a) * 1.8, 0.7, Math.cos(a) * 1.8], 1), 0.8); }
      }, [[0, () => {
        A({ c: "circle", flat: 1, at: add3(g, UP, 0.045), s: [R * 1.5, R * 2.25], grow: 0.3, life: 1.75, d: c[0], l: c[1], a: 1, spin: 0.7, in: 0.16, out: 0.62, er: 0.95 });
        A({ c: "dot", glow: E.lamp[1] > 0 ? 1 : 0, flat: 1, at: add3(g, UP, 0.03), s: R * 2.7, life: 1.5, d: c[0], l: c[1], a: E.in ? 0.7 : 0.22, in: 0.4, out: 0.6, er: 0 });
        lit(E, add3(g, UP, 0.6), 1.2, 1.5, { in: 0.6 });
      }], [T, () => {
        E.hit(add3(g, UP, 0.6), UP, 0.8); E.tall(add3(g, w.flat, -0.1), 1.35, 0);
        for (let i = 0; i < 5; i++) E.tall(floor(add3(g, S.round(i * TAU / 5, R * 0.8))), 0.65, 0.05);
        A({ c: "ring", flat: 1, at: add3(g, UP, 0.06), s: [R * 0.4, R * 2.8], life: 0.45, d: c[0], l: c[1], a: 0.9, in: 0.05, out: 0.4, er: 0.5 });
        land();
      }]], g);
      return { land: T, end: e.t + 2.2 };
    },
    wave(E, q) {
      const w = ends({ ...q, need: 1 }), a = floor(add3(w.a, w.flat, 0.55)), g = floor(w.b), D = Math.max(1.6, len3(sub3([g[0], 0, g[2]], [a[0], 0, a[2]])) + 0.9), T = clamp(D / 10, 0.4, 0.85), land = once(q.onLand), c = colours(E.name);
      const half = clamp((Number(q.area) || 0) / units || D * 0.24, 0.8, 6), rot = Math.atan2(-w.flat[0], -w.flat[2]);
      const h = { p: a.slice(), v: [0, 0, 0] };
      let next = 0, marks = 0.2;
      const front = { p: add3(a, UP, 0.06) };
      const e = run(T, () => {
        const t = e ? e.t : 0, u = Math.min(1, t / T);
        front.p = add3(floor(add3(a, w.flat, D * u - 0.75)), UP, 0.06); h.p = front.p;
        while (t >= next) {
          next += T / (E.swell ? 9 : 13);
          const wide = 0.35 + (half - 0.35) * u, n = E.swell ? 0 : clamp(Math.round(wide * 2.3), 1, 6);
          if (E.swell) E.swell(floor(add3(a, w.flat, D * u)), w.flat, wide, u);
          for (let i = 0; i < n; i++) { const x = ((i + r()) / n * 2 - 1) * wide; const q = floor(add3(add3(a, w.flat, D * u - Math.abs(x) * 0.22), w.side, x)); if (E.roll) E.roll(q, w.flat, 0.8 + 0.3 * u); else E.tall(q, 0.74 + 0.36 * u, r(0.03)); }
        }
        if (u >= marks) { marks += 0.3; if (!E.swell && E !== EL.holy) E.mark(floor(add3(a, w.flat, D * u)), 0.35 + half * u * 0.6, 1); }
        if (u >= 1) front.dead = true;
      }, [[0, () => {
        const s = q => { const u = Math.min(1, e2() / T); q.s0 = q.s1 = 0.8 + (half * 2 - 0.4) * u; };
        if (!E.swell && !E.body) A({ c: "front", flat: 1, on: front, rot, s: 1, w: 1.15, life: T + 0.3, d: c[0], l: c[1], a: E.in ? 0.6 : 0.42, in: 0.1, out: 0.7, er: 0.8, f: s });
        S.lamp({ on: front, at: front.p, c: E.lamp[0], pow: E.lamp[1] * 1.3, life: T + 0.2 });
      }], [T * D / (D + 0.9) * 0.9, land]], a);
      function e2() { return e ? e.t : 0; }
      return { land: T * 0.85, end: T + 1.2 };
    },
  };

  /* ---------- shots ---------- */
  const quiver = { bow: "arrow", crossbow: "bolt" };
  function smoke(p, v, k, wait = 0) { A({ c: ["puff0", "puff1", "puff2", "puff3"], at: p, v, wait, s: [0.2 * k, 0.8 * k], life: r(0.6, 1.1), d: "#57514c", l: "#d9d2c6", a: 0.5, rot: r(TAU), spin: r(-0.8, 0.8), drag: 2.6, g: -0.35, in: 0.1, out: 0.3, er: 0.85, lit: 1 }); }
  function grit(p, k = 1) {
    for (let i = S.n(4 * k); i > 0; i--) A({ c: ["puff0", "puff1", "puff2", "puff3"], at: add3(p, S.dir(), 0.08), v: [r(-0.8, 0.8), r(0.5, 1.3), r(-0.8, 0.8)], s: [0.16, 0.62 * Math.sqrt(k)], life: r(0.4, 0.75), d: "#6b5a45", l: "#cbb591", a: 0.55, rot: r(TAU), drag: 2, out: 0.3, er: 0.9, lit: 1 });
    for (let i = S.n(4 * k); i > 0; i--) S.solid({ kind: "rock", at: add3(p, UP, 0.05), v: [r(-1.5, 1.5), r(1.5, 3), r(-1.5, 1.5)], s: r(0.06, 0.12), life: 0.6, d: "#8a7a66", g: 9.8, spin: r(-12, 12), land: "bounce" });
  }
  function sparks(p, dir, n, k = 1) { for (let i = S.n(n); i > 0; i--) { const d = S.dir(), s = r(2, 5.5) * k; A({ c: "streak", glow: 1, at: p, v: [(d[0] - dir[0] * 0.5) * s, Math.abs(d[1]) * s * 0.8 + 0.8, (d[2] - dir[2] * 0.5) * s], along: 1, s: [0.42 * k, 0.1], w: 0.2, life: r(0.16, 0.36), d: "#e07a22", l: "#fff0c4", g: 9, drag: 1.5, in: 0.03, er: 0 }); } }

  function gun(q, rifle) {
    const w = ends({ ...q, need: 1 }), miss = missed(q), land = once(q.onLand), E = q.el && EL[q.el];
    const end = miss ? floor(add3(add3(w.b, w.flat, 1.8), w.side, r() < 0.5 ? -0.7 : 0.7)) : w.b, dir = unit(sub3(end, w.a)), far = len3(sub3(end, w.a)), T = clamp(far / 75, 0.05, 0.16), k = rifle ? 1.25 : 1;
    run(0.2, null, [[0, () => {
      if (S.calm) A({ c: "dot", glow: 1, at: add3(w.a, dir, 0.15), s: 0.6 * k, life: 0.14, d: "#6b3a0c", l: "#d99a4a", a: 0.6, er: 0 });
      else {
        A({ c: "muzzle", at: add3(w.a, dir, 0.42 * k), dir, s: [0.6 * k, 1 * k], w: 0.8, life: 0.1, d: "#d8601a", l: "#ffedb0", in: 0.02, out: 0.4, er: 0.5 });
        A({ c: "dot", glow: 1, at: add3(w.a, dir, 0.25), s: 1.3 * k, life: 0.13, d: "#4a2206", l: "#d9843a", a: 0.6, in: 0.02, er: 0 });
        S.lamp({ at: add3(w.a, dir, 0.3), c: "#ffb768", pow: 26 * k, life: 0.14, in: 0.05, flash: 1 });
      }
      for (let i = S.n(6 * k); i > 0; i--) smoke(add3(w.a, dir, r(0.1, 0.45)), add3([dir[0] * r(0.8, 3.4), 0.3, dir[2] * r(0.8, 3.4)], S.dir(), 0.3), 0.9 * k, r(0.05));
      /* the tracer: a thin line that fades, and a bright head that runs along it */
      const c = E ? colours(q.el) : ["#d8b98a", "#fff3d6"];
      S.ribbon({ pts: [add3(w.a, dir, 0.4), mix3(w.a, end, 0.5), end], c: "beam", d: c[0], l: c[1], w: 0.085 * k, a: 0.62, life: 0.3, in: 0.05, out: 0.2, er: 0.9, ends: 0.05 });
      A({ c: "streak", glow: 1, at: add3(w.a, dir, 0.5), dir, v: [dir[0] * (far - 0.5) / T, dir[1] * (far - 0.5) / T, dir[2] * (far - 0.5) / T], s: Math.min(1.6, far * 0.4) * k, w: 0.1, life: T, d: "#e08a30", l: "#fff6dc", in: 0.02, out: 0.95, er: 0 });
    }], [T, () => {
      if (E) E.hit(end, dir, 0.55);
      if (miss) grit(end, 1.6); else { sparks(end, dir, 9 * k); smoke(end, [0, 0.4, 0], 0.7); }
      land();
    }]], w.a);
    return { land: T, end: 1.3 };
  }

  function flying(q, kind, speed, arc, spin) {
    const w = ends({ ...q, need: 1 }), miss = missed(q), land = once(q.onLand), E = q.el && EL[q.el], side = r() < 0.5 ? -1 : 1;
    const end = miss ? floor(add3(add3(w.b, w.flat, kind === "bolt" ? 2.1 : 1.6), w.side, side * 0.65)) : w.b;
    const far = len3(sub3(end, w.a)), T = clamp(far / speed, 0.14, 0.75), rise = arc * far;
    const at = u => { const p = mix3(w.a, end, u); p[1] += rise * 4 * u * (1 - u); return p; };
    const pts = [w.a.slice(), w.a.slice()], c = E ? colours(q.el) : ["#cfc6b4", "#ffffff"];
    let thing = null;
    const e = run(T + 0.02, () => {
      if (!thing) return;
      const u = Math.min(1, e.t / T), dir = unit(sub3(at(Math.min(1, u + 0.03)), at(Math.max(0, u - 0.03))));
      thing.p = at(u); if (!spin) thing.dir = dir;
      pts.push(thing.p.slice()); if (pts.length > (spin ? 9 : 14)) pts.shift();
      if (E && u < 1) for (let i = S.n(0.8); i > 0; i--) E.bit(thing.p, [r(-0.5, 0.5), r(0, 0.6), r(-0.5, 0.5)], 0.6);
      if (u < 1 || thing.stuck) return;
      thing.stuck = true;
      /* it stays where it struck for a moment, still trembling */
      const into = spin ? unit([w.flat[0], miss ? -1.1 : -0.15, w.flat[2]]) : dir, home = add3(end, into, kind === "arrow" ? -0.26 : kind === "spear" ? -0.6 : -0.12);
      thing.life = thing.t + 0.95; thing.spin = 0; thing.ang = 0; thing.gone = 0.25; thing.axis = w.side;
      thing.f = p => { const t = p.t - (p.life - 0.95); p.p = home.slice(); p.dir = into; p.ang = Math.sin(t * 60) * 0.1 * Math.exp(-t * 9); };
      if (E) E.hit(end, dir, 0.6);
      if (miss) grit(end, 1); else { sparks(end, dir, 4, 0.8); smoke(end, [0, 0.3, 0], 0.5); }
      land();
    }, [[0, () => {
      thing = S.solid({ kind, at: w.a, s: kind === "arrow" ? 1.25 : 1.3, life: 2.3, dir: w.dir, axis: w.side, ang: 0, spin: spin ? -spin : 0, gone: 0, e: 0.18 });
      S.ribbon({ pts, c: "beam", d: c[0], l: c[1], w: f => (spin ? 0.3 : 0.1) * f, a: spin ? 0.34 : 0.5, life: T + 0.22, in: 0.03, out: T / (T + 0.22), er: 0.4, ends: 0.2 });
      if (kind === "bolt" || kind === "arrow") smoke(w.a, [w.dir[0], 0.1, w.dir[2]], 0.3);
    }]], w.a);
    return { land: T, end: T + 1 };
  }

  function shot(q) {
    const kind = String(q.kind || "bow");
    if (kind === "pistol" || kind === "rifle") return gun(q, kind === "rifle");
    if (kind === "wand" || kind === "staff") return missile(element(q.el), q, 0.7);
    if (quiver[kind]) return flying(q, quiver[kind], kind === "bow" ? 21 : 30, kind === "bow" ? 0.075 : 0.02, 0);
    const what = q.what === "axe" || q.what === "spear" ? q.what : "knife";
    return flying(q, what, what === "spear" ? 15 : 13, 0.08, what === "spear" ? 0 : what === "axe" ? 17 : 24);
  }

  /* ---------- hits, swings and the rest ---------- */
  function swing(q) {
    const E = q.el && EL[q.el], c = E ? colours(q.el) : ["#9fb0c6", "#ffffff"], pairs = [], raw = [];
    const take = p => {
      const two = p && (p.a && p.b ? [p.a, p.b] : p.hilt && p.tip ? [p.hilt, p.tip] : Array.isArray(p) && p.length === 2 ? p : null);
      const v = two ? [place(two[0]), place(two[1])] : [null, place(p)];
      if (v[1]) raw.push(v);
    };
    /* tips alone: the band reaches a third of the way to the middle of the swing */
    const make = () => {
      if (!raw.length) return;
      let mid = [0, 0, 0];
      for (const v of raw) mid = add3(mid, v[1], 1 / raw.length);
      const list = raw.map(v => [v[0] ? mix3(v[0], v[1], 0.35) : mix3(v[1], mid, 0.4), v[1]]), n = list.length;
      pairs.length = 0;
      const cr = (a, b, x, d, t) => a.map((_, i) => 0.5 * (2 * b[i] + (x[i] - a[i]) * t + (2 * a[i] - 5 * b[i] + 4 * x[i] - d[i]) * t * t + (3 * b[i] - a[i] - 3 * x[i] + d[i]) * t * t * t));
      const cut = n > 5 ? 4 : 7;
      for (let i = 0; i < n - 1; i++) for (let j = 0; j < cut; j++) pairs.push([0, 1].map(s => cr(list[Math.max(0, i - 1)][s], list[i][s], list[i + 1][s], list[Math.min(n - 1, i + 2)][s], j / cut)));
      pairs.push(list[n - 1]);
    };
    for (const p of q.points || []) take(p);
    make();
    if (!raw.length) return { land: 0, end: 0, add() {}, stop() {} };
    const live = q.live ? 0.5 : 0, len = 0.26 + live;
    const e = run(len, null, [[0, () => {
      S.ribbon({ pts: pairs, edges: 1, c: "sweep", d: c[0], l: c[1], a: E ? 0.85 : 0.5, life: len, in: 0.08, out: live ? 0.6 : 0.25, er: 0.8, tile: 1.4, ends: 0, fade: (f, u) => Math.max(0, f * 1.25 - u * 0.5 * (1 - live)) * Math.min(1, (1 - f) * 12 + 0.55) });
      if (E) for (let i = S.n(9); i > 0; i--) { const j = Math.floor(r(0.35, 1) * (pairs.length - 1)), p = pairs[j][1], n = pairs[Math.max(0, j - 1)][1]; E.bit(p, add3(sub3(p, n), S.dir(), 0.6), 0.75); }
    }]], raw[0][1]);
    return { land: 0, end: len, add(p) {
      try {
        if (e.t >= len) return;
        take(p); while (raw.length > 13) raw.shift();
        make();
        if (E && raw.length > 1 && S.n(0.7)) { const v = raw[raw.length - 1][1], n = raw[raw.length - 2][1], own = S.owner; S.owner = e; E.bit(v, add3(sub3(v, n), S.dir(), 0.5), 0.75); S.owner = own; }
      } catch (x) { say(x); }
    }, stop() { e.at = []; } };
  }

  function impact(q) {
    const p = place(q.at);
    if (!p) return NOTHING;
    const E = q.el && EL[q.el], kind = String(q.kind || ""), k = q.crit ? 1.4 : 1, dir = place(q.from) ? unit(sub3(p, place(q.from))) : [0, 0, 0];
    run(0.1, null, [[0, () => {
      if (kind === "water") { EL.water.hit(p, dir, 0.7 * k); return; }
      if (kind === "wood") splint(p, 5 * k, 0.55); else if (kind === "stone") grit(p, 2 * k);
      if (BLADES.test(kind) || !kind || kind === "stone" || /pistol|rifle/.test(kind)) {
        if (!S.calm || !q.crit) A({ c: "star", at: p, s: [0.35 * k, 0.95 * k], life: 0.15, d: "#d8a45c", l: "#fffaf0", a: 0.9, rot: r(TAU), in: 0.03, out: 0.35, er: 0.6 });
        sparks(p, dir, 10 * k, q.crit ? 1.25 : 1);
      }
      if (BLUNT.test(kind)) {
        A({ c: "dust", at: p, s: [0.3 * k, 1.15 * k], life: 0.32, d: "#7a6c5a", l: "#efe4cf", a: 0.72, rot: r(TAU), in: 0.04, out: 0.3, er: 0.9, lit: 1 });
        A({ c: "ring", at: p, s: [0.2 * k, 1.1 * k], life: 0.24, d: "#cbbca0", l: "#fffaf0", a: 0.85, in: 0.03, out: 0.35, er: 0.4 });
        for (let i = S.n(5 * k); i > 0; i--) smoke(p, [r(-1.4, 1.4), r(0, 1), r(-1.4, 1.4)], 0.55 * k);
      }
      if (E) { E.hit(p, dir, 0.52 * k); lit(E, p, 0.7 * k, 0.35); } else S.lamp({ at: p, c: "#ffd9a0", pow: 5 * k, life: 0.16, in: 0.05, flash: 1 });
      if (q.crit) {
        if (!S.calm) A({ c: "flash", glow: 1, at: p, s: [0.7, 1.9], life: 0.17, d: E ? colours(q.el)[0] : "#a8540f", l: E ? colours(q.el)[1] : "#ffd48a", a: 0.7, rot: r(TAU), in: 0.03, out: 0.3, er: 0.3 });
        A({ c: "ring", at: p, s: [0.4, 2.1], life: 0.34, d: E ? colours(q.el)[0] : "#c4752a", l: E ? colours(q.el)[1] : "#fffaf0", a: 0.95, in: 0.03, out: 0.35, er: 0.4 });
        A({ c: "ring", flat: 1, at: add3(floor(p), UP, 0.05), s: [0.5, 2.4], life: 0.42, d: "#a08560", l: "#f0dcb4", a: 0.45, in: 0.05, out: 0.3, er: 0.6 });
      }
    }]], p);
    return { land: 0, end: 0.9 };
  }

  function heal(q) {
    const p = place(q.at);
    if (!p) return NOTHING;
    const g = floor(p), c = ["#5fae62", "#f3ffd2"];
    run(0.75, dt => { for (let i = S.n(46 * dt); i > 0; i--) { const a0 = r(TAU), R = r(0.35, 0.7); A({ c: r() < 0.7 ? "glint" : "leaf0", glow: 0, at: add3(g, S.round(a0, R, r(0.05, 0.3))), v: [0, r(1.1, 1.9), 0], s: [0.46, 0.2], life: r(0.7, 1.05), d: c[0], l: c[1], a: 0.95, in: 0.15, out: 0.5, er: 0.1, f: s => { const a = a0 + s.t * 2.6; s.p[0] = g[0] + Math.cos(a) * R; s.p[2] = g[2] + Math.sin(a) * R; } }); } }, [[0, () => {
      A({ c: "ring", flat: 1, at: add3(g, UP, 0.04), s: [0.5, 1.7], grow: 0.5, life: 1.2, d: c[0], l: c[1], a: 0.6, er: 0.7, in: 0.1, out: 0.45 });
      A({ c: "ring", flat: 1, at: add3(g, UP, 0.1), v: [0, 1.5, 0], s: [1.4, 1.1], life: 1.1, d: c[0], l: c[1], a: 0.5, er: 0.5, in: 0.15, out: 0.5 });
      A({ c: "dot", glow: 1, flat: 1, at: add3(g, UP, 0.03), s: [1.2, 2.4], life: 1.2, d: "#173a14", l: "#7fbf5a", a: 0.6, er: 0 });
      A({ c: "ray", up: 1, at: g, s: 2.3, w: 0.62, life: 1, d: c[0], l: c[1], a: 0.3, in: 0.25, out: 0.45, er: 0.5 });
      S.lamp({ at: add3(g, UP, 0.7), c: "#c8f0a0", pow: 8, life: 1.1, in: 0.3 });
    }]], g);
    return { land: 0.2, end: 1.9 };
  }

  function dust(q) {
    const p = place(q.at);
    if (!p) return NOTHING;
    const n = clamp(Number(q.n) || 4, 1, 24), k = clamp(0.6 + n * 0.07, 0.65, 1.5);
    run(0.05, null, [[0, () => {
      if (n >= 5) A({ c: "dust", flat: 1, at: add3(p, UP, 0.06), s: [0.4 * k, 1.8 * k], life: 0.6, d: "#6b5a45", l: "#cbb591", a: 0.5, rot: r(TAU), in: 0.06, out: 0.3, er: 0.9, lit: 1 });
      for (let i = Math.max(1, S.n(n)); i > 0; i--) { const d = S.round(r(TAU), 1); A({ c: ["puff0", "puff1", "puff2", "puff3"], at: add3(add3(p, d, 0.12 * k), UP, 0.08), v: [d[0] * r(0.3, 1.5) * k, r(0.25, 0.8), d[2] * r(0.3, 1.5) * k], s: [0.2 * k, 0.75 * k], life: r(0.45, 0.9), d: "#6b5a45", l: "#cbb591", a: 0.5, rot: r(TAU), drag: 2.4, in: 0.1, out: 0.3, er: 0.9, lit: 1 }); }
    }]], p);
    return { land: 0, end: 0.9 };
  }

  function splint(p, n, k) { for (let i = S.n(n); i > 0; i--) { const d = S.dir(); S.solid({ kind: "splinter", at: add3(p, d, 0.25 * k), v: [d[0] * r(1.5, 4.5) * k, r(1.8, 5) * Math.sqrt(k), d[2] * r(1.5, 4.5) * k], s: r(0.3, 0.8) * k, life: r(0.9, 1.6), d: S.pick(["#8a6238", "#6d4a2a", "#a57c4c", "#5a3b22"]), g: 9.8, spin: r(-11, 11), land: "bounce" }); } }
  function splinters(q) {
    const p = place(q.at);
    if (!p) return NOTHING;
    run(0.1, null, [[0, () => {
      const c = add3(p, UP, 0.5);
      splint(c, 26, 1); splint(add3(c, UP, 0.3), 14, 0.7);
      A({ c: "dust", flat: 1, at: add3(p, UP, 0.06), s: [0.8, 3.4], life: 0.8, d: "#6b5a45", l: "#cbb591", a: 0.6, rot: r(TAU), in: 0.05, out: 0.3, er: 0.9, lit: 1 });
      for (let i = S.n(14); i > 0; i--) { const d = S.round(r(TAU), 1); A({ c: ["puff0", "puff1", "puff2", "puff3"], at: add3(c, d, 0.3), v: [d[0] * r(0.8, 3), r(0.3, 1.4), d[2] * r(0.8, 3)], s: [0.5, 1.5], life: r(0.6, 1.2), d: "#6b5a45", l: "#cbb591", a: 0.5, rot: r(TAU), drag: 2.4, in: 0.08, out: 0.3, er: 0.9, lit: 1 }); }
    }]], p);
    return { land: 0, end: 1.6 };
  }

  function glow(q) {
    const E = element(q.el), who = Array.isArray(q.who) && typeof q.who[0] !== "number" ? q.who : [q.who], tmp = new THREE.Vector3(), hands = [];
    for (const w of who) {
      const F = w && w.F && w.F.bones ? w.F : w, bones = F && F.bones;
      if (bones) for (const s of q.hand === "r" || q.hand === "l" ? [q.hand] : ["r", "l"]) { const b = bones["hand_" + s]; if (b) hands.push(() => { b.updateWorldMatrix(true, false); tmp.set(s === "r" ? -0.1 : 0.1, 0.09, 0.02).applyMatrix4(b.matrixWorld); return place(tmp); }); }      /* in the hollow of the palm, which looks along the hand's -x (right) or +x (left) */
      else if (place(w)) hands.push(() => place(w));
    }
    if (!hands.length) return NOTHING;
    const T = clamp(Number(q.time) || 2, 0.2, 2), list = hands.map(f => ({ f, p: f(), v: null, dir: UP, k: hands.length > 1 ? 0.36 : 0.44, t: 0, first: true }));
    const e = run(T, dt => { for (const h of list) { h.p = h.f() || h.p; h.t += dt; E.head(h, dt); h.first = false; } }, [[T - 0.02, () => { for (const h of list) h.dead = true; }]], list[0].p);
    S.owner = e;
    if (E.lamp[1] > 0) S.lamp({ on: list[0], at: list[0].p, c: E.lamp[0], pow: E.lamp[1] * 0.45, life: T, in: 0.2 });
    S.owner = null;
    return { land: 0, end: T + 0.3, stop() { for (const h of list) h.dead = true; e.len = 0; e.at = []; } };
  }

  /* ---------- it stays on whoever it struck ---------- */
  const POSTS = [["Head", 0.11, 0.36], ["spine_03", 0.2, 0.62], ["spine_01", 0.19, 0.56], ["upperarm_l", 0.09, 0.46], ["upperarm_r", 0.09, 0.46], ["lowerarm_l", 0.07, 0.3], ["lowerarm_r", 0.07, 0.3], ["thigh_l", 0.14, 0.5], ["thigh_r", 0.14, 0.5], ["calf_l", 0.1, 0.34]];
  const spotOf = P => place(P && (P.x && P.x.p || P.world)) || place(P);
  /* the people a spell is about to strike: q.who when the caller names them, or those of the map (figs.js) who wait for this very spell */
  function struck(q, E) {
    if (missed(q)) return [];
    const b = place(q.to ?? q.at), wide = /^(burst|wave|summon|rise|ward)$/.test(q.anim), reach = (Number(q.area) || 0) / units;
    const flat = P => { const p = spotOf(P); return p && b ? Math.hypot(p[0] - b[0], p[2] - b[2]) : 1e9; };
    let l = [].concat(q.who || []).filter(spotOf);
    if (!q.who && window.BHFIG && BHFIG.list) {
      const waits = it => !!(it && it.k === "await" && it.blow && !it.blow.done && it.e && it.e.k === "cast" && (it.e.res === "hit" || it.e.res === "crit") && (it.e.el || "force") === E.name);
      for (const P of BHFIG.list.values()) if ((waits(P.cur) || (P.queue || []).some(waits)) && spotOf(P)) l.push(P);
      l = l.filter(P => flat(P) < (q.anim === "wave" ? 40 : wide ? reach + 1.2 : 1.1));
    }
    l.sort((x, y) => flat(x) - flat(y));
    return l.slice(0, wide || q.who ? 8 : 1);
  }
  function burn(q) {
    const E = element(q.el || "fire"), P = q.who, wait = Math.max(0, Number(q.wait) || 0), T = clamp(Number(q.time) || 1.7, 0.2, 2.2), k = Number(q.size) || 1;
    if (!E.burn || !spotOf(P)) return NOTHING;
    const F = P.F && P.F.bones ? P.F : P.bones ? P : null, tmp = new THREE.Vector3();
    let posts = POSTS.filter(x => F && F.bones[x[0]]).map(([n, w, s]) => ({ b: F.bones[n], p: [0, 0, 0], w: w * k, s: s * k }));
    if (!posts.length) posts = [0.3, 0.6, 0.9, 1.2, 1.5].map(y => ({ y, p: [0, 0, 0], w: 0.2 * k, s: 0.42 * k }));      /* a picture that stands on the map */
    const follow = () => { const g = spotOf(P); for (const o of posts) if (o.b) { o.b.updateWorldMatrix(true, false); o.p = place(tmp.setFromMatrixPosition(o.b.matrixWorld)) || o.p; o.p[1] = Math.max(o.p[1], S.ground(o.p[0], o.p[2]) + 0.17); } else if (g) o.p = add3(g, UP, o.y); };
    follow();
    let shone = false;
    run(wait + T, (dt, t) => {
      if (t < wait) return;
      follow(); E.burn(posts, dt, (t - wait) / T);
      if (!shone && q.light !== 0) { shone = true; S.lamp({ on: posts[Math.min(1, posts.length - 1)], at: posts[0].p, c: E.lamp[0], pow: E.lamp[1] * 0.4, life: T, in: 0.15 }); }
    }, [], posts[0].p);
    return { land: wait, end: wait + T + 0.5 };
  }
  function cast(q) {
    const E = element(q.el), who = E.burn ? struck(q, E) : [], a = place(q.from), out = (casts[q.anim] || casts.hurl)(E, q);
    who.forEach((P, i) => {
      let wait = out.land || 0;
      if (q.anim === "wave" && a) { const p = spotOf(P), b = place(q.to ?? q.at) || p, d = v => Math.hypot(v[0] - a[0], v[2] - a[2]); wait *= clamp(d(p) / Math.max(0.5, d(b)), 0.1, 1.1); }
      burn({ who: P, el: E.name, wait, light: i < 2 ? 1 : 0 });
    });
    return out;
  }

  /* ---------- what the map calls ---------- */
  const fx = {
    shot: safe(shot),
    cast: safe(cast), burn: safe(burn),
    swing: safe(swing), impact: safe(impact), heal: safe(heal), dust: safe(dust), splinters: safe(splinters), glow: safe(glow),
    update(dt) {
      dt = clamp(Number(dt) || 0, 0, 0.1); now += dt;
      try {
        for (const e of alive) {
          e.t += dt;
          go(e, dt);
          if (e.t >= e.len && !e.at.length && e.live <= 0 || e.t > LONGEST + 0.05) alive.delete(e);
        }
        S.update(dt);
      } catch (x) { say(x); fx.clear(); }
    },
    clear() { alive.clear(); S.clear(); for (const l of S.lamps) { l.ask = null; l.l.intensity = 0; } },
    get busy() { return alive.size; },
    get pieces() { return S.count; },
    get calm() { return S.calm; }, set calm(v) { S.calm = !!v; },
    get shade() { return shade; }, set shade(v) { shade = v; },
    get ground() { return ground; }, set ground(f) { ground = typeof f === "function" ? f : null; },
    get lampPower() { return S.lampPower; }, set lampPower(v) { S.lampPower = Number(v) || 0; },
    /* for pictures that must come out the same twice */
    seed(n) { S.seed(n); },
    group: S.group, lamps: S.lamps.map(x => x.l),
    dispose() { fx.clear(); S.dispose(); },
  };
  return fx;
}
