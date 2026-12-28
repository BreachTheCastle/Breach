/* The fifteen elements.  Each one says how its own matter looks and moves; the
   ways of casting (three/map/fx.js) only say where and when.

   An element has:
     lamp            the colour of its light, power 0 when it gives none
     speed, arc      how its missile flies (metres a second, height by distance)
     path(u, h)      how the missile strays from that line, [side, up] in metres
     head(h, dt)     the missile, every frame.  h: { p, v, dir, k, t, first }
                     k is its size; the same is held in the hands, smaller
     bit(p, v, k)    one piece of its matter
     soft(p, v, k)   one breath of it: smoke, mist, light
     tall(p, k, w)   something of it that stands up out of the ground at p, after
                     w seconds
     hit(p, dir, k)  where it strikes a body
     mark(p, r, t)   what it leaves on the ground
     line(b, dt)     a beam, every frame.  b: { a, b, dir, len, k, t, T, first }
     burst(p, R, q)  its own way to burst at p, R metres wide, all the way out after q seconds
     burn(posts, dt, u)  it stays on whoever it struck, every frame.  posts: [{ p, w, s }]
     body            1 when a wave of it needs no drawn front
     in              1 when its matter is drawn inward, not thrown outward

   Places are [x, y, z] in metres.  S is what createStuff() gives. */

import { add3, sub3, mix3, len3, unit } from "./particles.js";

const TAU = Math.PI * 2, UP = [0, 1, 0];
const FL = ["flame0", "flame1", "flame2", "flame3"], PF = ["puff0", "puff1", "puff2", "puff3"], SH = ["shard0", "shard1", "shard2"], RK = ["rock0", "rock1"], LF = ["leaf0", "leaf1"], WS = ["wisp0", "wisp1"], TD = ["tendril0", "tendril1"], VN = ["vine0", "vine1"], GL = ["glass0", "glass1"], SPL = ["splash0", "splash1"], SPT = ["splat0", "splat1"];

export function makeElements(S) {
  const r = S.r, A = S.add, sc = (v, k) => [v[0] * k, v[1] * k, v[2] * k];
  const some = (p, k) => add3(p, S.dir(), k);
  /* somewhere on the way the missile has gone since the last picture */
  const wake = h => h.v && h.old ? mix3(h.old, h.p, r()) : h.p;
  /* n directions, mostly away from the blow and up */
  const spray = (n, dir, speed, up, fn) => { for (let i = S.n(n); i > 0; i--) { const d = S.dir(), s = r(speed * 0.45, speed); fn([(d[0] + dir[0] * 0.55) * s, Math.abs(d[1]) * s * 0.7 + up, (d[2] + dir[2] * 0.55) * s]); } };
  const every = (rate, dt) => S.n(rate * dt);
  /* pieces all along a beam */
  const strew = (b, rate, dt, fn) => { for (let i = every(rate * b.len, dt); i > 0; i--) fn(mix3(b.a, b.b, r())); };
  /* a straight or wavering band for the whole life of a beam */
  const band = (b, o) => {
    const n = Math.max(2, Math.min(26, Math.round(b.len * 3))), pts = Array.from({ length: n + 1 }, (_, i) => mix3(b.a, b.b, i / n)), s = unit([-b.dir[2], 0, b.dir[0]]);
    const bend = p => { if (!o.wob) return; for (let i = 0; i <= n; i++) { const u = i / n, e = Math.min(1, u * 5) * Math.min(1, (1 - u) * 5 + 0.3), q = mix3(b.a, b.b, u), w1 = Math.sin(u * b.len * (o.waves || 2) - p.t * (o.quick || 9) + (o.ph || 0)) * o.wob * e, w2 = Math.cos(u * b.len * (o.waves || 2) * 0.8 - p.t * (o.quick || 9) + (o.ph || 0)) * o.wob * e * 0.8; pts[i] = [q[0] + s[0] * w1, q[1] + w2, q[2] + s[2] * w1]; } };
    const p = S.ribbon({ c: "beam", in: 0.12, out: 0.72, er: 0.8, life: b.T, tile: 1.1, run: 5, ends: 0.05, ...o, pts, f: bend });
    bend(p);
  };

  /* a fork of lightning from a to b, with side branches */
  function fork(a, b, k, o = {}) {
    const d = sub3(b, a), len = len3(d), u = unit(d);
    const side = Math.abs(u[1]) > 0.9 ? [1, 0, 0] : unit([-u[2], 0, u[0]]), up = [u[1] * side[2] - u[2] * side[1], u[2] * side[0] - u[0] * side[2], u[0] * side[1] - u[1] * side[0]];
    const want = Math.max(2, Math.min(5, Math.ceil(Math.log2(len * 3.2))));
    let pts = [a.slice(), b.slice()], amp = Math.min(0.55, 0.14 + len * 0.07) * (o.wild ?? 1);
    for (let g = 0; g < want; g++, amp *= 0.56) {
      const next = [pts[0]];
      for (let i = 1; i < pts.length; i++) { const x = r(-amp, amp), y = r(-amp, amp), q = mix3(pts[i - 1], pts[i], r(0.38, 0.62)); next.push([q[0] + side[0] * x + up[0] * y, q[1] + side[1] * x + up[1] * y, q[2] + side[2] * x + up[2] * y], pts[i]); }
      pts = next;
    }
    const n = pts.length - 1;
    const life = o.life ?? 0.09, thin = f => k * (1 - 0.45 * f);
    S.ribbon({ pts, c: "beam", glow: 1, d: "#5a48d8", l: "#8d7cff", w: f => 0.3 * thin(f), a: 0.5, life, in: 0.05, out: 0.35, er: 0, ends: 0.02 });
    S.ribbon({ pts, c: "beam", d: "#cdbcff", l: "#fffdf0", w: f => 0.105 * thin(f), a: 1, life, in: 0.05, out: 0.4, er: 0.2, ends: 0.01 });
    if (o.bare) return pts;
    for (let i = S.n(2 + len * 0.35); i > 0; i--) {
      const j = 1 + Math.floor(r() * (n - 2)), from = pts[j], L = r(0.35, 0.95) * Math.min(1.2, len * 0.3) * (o.wild ?? 1), out = unit([u[0] * 0.7 + r(-1, 1), u[1] * 0.7 + r(-0.8, 0.5), u[2] * 0.7 + r(-1, 1)]), b2 = [from];
      for (let m = 1; m <= 4; m++) b2.push(add3(add3(from, out, L * m / 4), S.dir(), 0.07));
      S.ribbon({ pts: b2, c: "beam", d: "#a897ff", l: "#f4efff", w: f => 0.06 * k * (1 - f * 0.8), life, in: 0.05, out: 0.35, er: 0.2, ends: 0.01 });
    }
    return pts;
  }

  /* ---------------------------------------------------------------- fire: puffs of burning gas (flames.js), sparks that fall, smoke, a burnt floor */
  const B = o => A({ fire: "boom", in: 0.03, out: 0.6, rot: r(TAU), ...o });
  const fire = {
    lamp: ["#ff7a2c", 16], speed: 12, arc: 0.05, body: 1,
    /* a round soft point of light; the faster it goes the longer it is drawn along its way */
    ember(p, v, k = 1, more) { A({ c: "dot", glow: 1, at: p, v, along: 1, stretch: 0.3, s: [0.048 * k, 0.026 * k], life: r(0.5, 1.15), d: "#ff4a0a", l: "#ffc060", hot: 6, g: r(0.5, 3.5), drag: 1.6, out: 0.5, er: 0, f: (q, dt) => { q.v[0] += r(-9, 9) * dt; q.v[2] += r(-9, 9) * dt; q.v[1] += r(-4, 4) * dt; }, ...more }); },
    /* a glowing splinter: drawn along its way, falls and skips over the floor */
    spark(p, v, k = 1) { A({ c: "streak", glow: 1, at: p, v, along: 1, stretch: 0.12, s: [0.2 * k, 0.07 * k], w: 0.13, life: r(0.4, 0.95), d: "#ff5a10", l: "#ffdf9a", hot: 7, g: 7.5, drag: 1.3, in: 0.02, out: 0.55, er: 0, land: "bounce" }); },
    bit(p, v, k) { fire.ember(p, v, k); },
    soft(p, v, k) { B({ at: p, v: add3(v, [0, 0.5, 0]), s: [0.5 * k, 1.35 * k], life: r(0.8, 1.3), fr: [r(32, 38), 63], heat: 0, hide: 0.42, warm: 0.35, g: -0.5, drag: 1.1, in: 0.2, out: 0.3 }); },
    /* one flame that stands on something */
    flame(p, k, life, wait = 0, heat = 2.2) { A({ fire: "tongue", up: 1, at: p, s: [0.55 * k, k], w: r(0.5, 0.66), grow: 0.3, life, wait, heat: [heat, heat * 0.65], hide: 0.3, rough: 0.6, rot: r(-0.12, 0.12), in: 0.12, out: 0.45 }); },
    head(h, dt) {
      const k = h.v ? h.k * 0.86 : h.k;
      if (!h.v) {      /* held in the palm: a tight ball with a white heart, short licks of flame round it and sparks */
        if (h.first) {
          for (let i = 0; i < 2; i++) A({ fire: "boom", on: h, s: (i ? 0.28 : 0.42) * k, life: 3, fr: i ? [2, 5] : [9, 14], heat: i ? 9 : 3.2, hide: 0.4, rough: 1.4, near: 0.05, rot: r(TAU), spin: i ? 7 : -5, in: 0.03, out: 0.96 });
          for (let i = 0; i < 2; i++) A({ fire: "tongue", up: 1, on: h, off: [0, -0.1 * k, 0], s: r(0.5, 0.62) * k, w: 0.62, life: 3, heat: 2.6, hide: 0.12, rough: 0.8, near: 0.06, fps: 52, in: 0.04, out: 0.96 });
          A({ c: "dot", glow: 1, on: h, s: 0.95 * k, life: 3, d: "#1a0500", l: "#a8400c", a: 0.3, in: 0.05, out: 0.96, er: 0 });
        }
        for (let i = every(38, dt); i > 0; i--) { const d = S.dir(); B({ at: add3(h.p, d, 0.12 * k), v: add3(sc(d, 0.35), UP, 0.5), s: [0.22 * k, 0.1 * k], life: r(0.12, 0.22), fr: [r(10, 16), 34], heat: [3, 1.4], hide: 0.3, near: 0.05 }); }
        for (let i = every(12, dt); i > 0; i--) fire.ember(some(h.p, 0.12 * k), [r(-0.7, 0.7), r(0.4, 1.5), r(-0.7, 0.7)], 0.55);
        return;
      }
      if (h.first) {
        /* the ball itself: a white heart in an orange shell, both turning, and long flames that stream back from it */
        A({ fire: "boom", on: h, off: sc(h.dir, -0.05 * k), s: 0.5 * k, life: 3, fr: [11, 20], heat: 1.6, hide: 0.55, rough: 1.8, rot: r(TAU), spin: -9, in: 0.01, out: 0.96 });
        A({ fire: "boom", on: h, s: 0.34 * k, life: 3, fr: [4, 9], heat: 2.3, hide: 0.3, rough: 1.3, rot: r(TAU), spin: 8, in: 0.01, out: 0.96 });
        A({ fire: "boom", on: h, off: sc(h.dir, 0.04 * k), s: 0.21 * k, life: 3, fr: [1, 4], heat: 5.5, hide: 0.2, rot: r(TAU), spin: 6, in: 0.01, out: 0.96 });
        for (let i = 0; i < 5; i++) { const s = r(0.7, 1.2) * k, d = unit(add3(sc(h.dir, -1), S.dir(), 0.09)); A({ fire: "tongue", on: h, off: add3(sc(d, s * 0.4), S.dir(), 0.04 * k), dir: d, s, w: r(0.3, 0.44), life: 3, heat: r(1.8, 2.6), hide: 0.25, fps: 70, rough: 1.2, in: 0.02, out: 0.96 }); }
        A({ c: "dot", glow: 1, on: h, s: 1.15 * k, life: 3, d: "#1c0600", l: "#b2460e", a: 0.3, in: 0.02, out: 0.96, er: 0 });
      }
      /* what is torn off it: small flames that keep some of its speed, shrink and go out, so the tail is short and comes to a point */
      for (let i = every(120, dt); i > 0; i--) { const q = r(0.5, 0.8); B({ at: some(wake(h), 0.1 * k), v: add3(sc(h.v, q), S.dir(), 0.7), drag: 1.5, g: -1, dir: unit([-h.dir[0], -h.dir[1] + 0.12, -h.dir[2]]), rot: r(-0.35, 0.35), w: r(0.42, 0.62), s: [r(0.34, 0.48) * k, 0.1 * k], life: r(0.1, 0.27), fr: [r(10, 15), r(32, 42)], heat: [2.3, 0.9], hide: 0.45, out: 0.5 }); }
      /* a thin line of smoke stays in the air */
      for (let i = every(42, dt); i > 0; i--) B({ at: some(wake(h), 0.05 * k), v: add3(sc(h.v, 0.03), [r(-0.12, 0.12), r(0.1, 0.4), r(-0.12, 0.12)]), wait: 0.1, drag: 1.2, s: [0.16 * k, 0.5 * k], life: r(0.45, 0.95), fr: [32, 56], heat: 0, hide: 0.34, warm: 0.3, soot: "#4a4340", in: 0.15, out: 0.2 });
      for (let i = every(52, dt); i > 0; i--) fire.ember(some(wake(h), 0.14 * k), add3(sc(h.v, r(0.05, 0.45)), [r(-1, 1), r(-0.5, 1.3), r(-1, 1)]), r(0.5, 1), { life: r(0.3, 0.9) });
    },
    tall(p, k, w = 0) {
      for (let i = S.n(1.7); i > 0; i--) fire.flame(add3(p, S.round(r(TAU), r(0.24) * k)), k * r(0.9, 1.5), r(0.45, 0.85), w + r(0.08), 2.6);
      if (S.n(0.9)) B({ at: add3(p, UP, 0.25 * k), v: [r(-0.4, 0.4), r(0.8, 1.6), r(-0.4, 0.4)], drag: 1, wait: w, s: [0.4 * k, 1.15 * k], life: r(0.45, 0.8), fr: [r(4, 9), 48], heat: [3.6, 1.6], hide: 0.75 });
      for (let i = S.n(1.4); i > 0; i--) fire.ember(add3(p, S.round(r(TAU), 0.2 * k, 0.4 * k)), [r(-0.8, 0.8), r(1.2, 3), r(-0.8, 0.8)], 1, { wait: w + 0.05 });
    },
    /* the front of a wave: fire that rolls forward over the floor and curls up */
    roll(p, dir, k) {
      for (let i = S.n(2.2); i > 0; i--) { const q = r(1.6, 3.6); B({ at: add3(some(p, 0.22), UP, 0.3 * k), v: [dir[0] * q, r(0.4, 1.7), dir[2] * q], drag: 2, g: -1.5, rot: r(-0.7, 0.7), s: [0.6 * k, r(1.1, 1.8) * k], life: r(0.4, 0.85), fr: [r(5, 11), r(42, 52)], heat: [3.2, 1.8], hide: 0.8, in: 0.05 }); }
      if (S.n(0.55)) fire.flame(p, r(0.6, 1.5) * k, r(0.5, 1.1), r(0.1), 2.4);
      for (let i = S.n(1.2); i > 0; i--) fire.ember(add3(p, UP, 0.4), [dir[0] * 2 + r(-1, 1), r(1.2, 3), dir[2] * 2 + r(-1, 1)]);
    },
    flash(p, s) { if (!S.calm) A({ c: "dot", glow: 1, at: p, s: [s * 0.7, s * 1.25], life: 0.1, d: "#5a1c05", l: "#ffcf90", hot: 2.6, a: 0.75, in: 0.02, out: 0.05, er: 0 }); },
    /* tongues that shoot outward from p and die at their tips */
    lash(p, n, s, speed, mid, wide) { for (let i = S.n(n); i > 0; i--) { const a = r(TAU), y = r(-0.15, 0.95), f = Math.sqrt(1 - y * y), d = [Math.cos(a) * f, y, Math.sin(a) * f], q = r(0.7, 1.2); A({ fire: "tongue", at: add3(p, d, 0.42 * s * q), dir: d, v: sc(d, speed * q), drag: 5, g: -1.5, s: [0.5 * s * q, 1.25 * s * q], grow: 0.5, w: r(0.36, 0.52), life: r(0.22, 0.42), heat: [3.4, 1.2], hide: 0.35, fps: 55, rough: 1.3, mid, wide, in: 0.04, out: 0.35 }); } },
    hit(p, dir, k) {
      const mid = p.slice(), wide = 0.6 * k;
      fire.flash(p, 1.4 * k);
      for (let i = S.n(12); i > 0; i--) { const d = S.dir(); B({ at: add3(p, d, 0.12 * k), v: [(d[0] * 2.9 + dir[0] * 1.1) * k, (d[1] * 1.9 + 0.7) * k, (d[2] * 2.9 + dir[2] * 1.1) * k], drag: 4, g: -2, s: [0.36 * k, r(0.7, 1.1) * k], life: r(0.35, 0.75), fr: [r(3, 9), r(40, 52)], heat: [3.6, 1.7], hide: 0.8, mid, wide, veil: 0.6, in: 0.01, grow: 0.6 }); }
      fire.lash(p, 9, 0.62 * k, 2.6 * k, mid, wide);
      spray(20, dir, 5.5 * k, 1.1, v => fire.spark(p, v, 1));
      spray(16, dir, 3 * k, 1.1, v => fire.ember(p, v, r(0.7, 1.2)));
      for (let i = S.n(5); i > 0; i--) B({ at: add3(some(p, 0.2 * k), UP, 0.15), v: [r(-0.4, 0.4), r(0.8, 1.5), r(-0.4, 0.4)], wait: r(0.1, 0.35), drag: 0.8, s: [0.5 * k, 1.5 * k], life: r(0.9, 1.5), fr: [33, 56], heat: 0, hide: 0.7, warm: 0.45, soot: "#3c3532", mid, wide, in: 0.2, out: 0.3 });
    },
    /* fire that sits on a body.  posts: [{ p, w, s }] places that go with it, w metres thick, s metres of flame; dt; u: how far through the burning */
    burn(posts, dt, u) {
      const k = u < 0.6 ? 1 : 1 - (u - 0.6) / 0.4, catching = u < 0.08 ? 3 : 1;      /* it takes hold at once */
      for (const o of posts) {
        for (let i = every(7 * k * catching, dt); i > 0; i--) { const a = r(TAU), s = o.s * r(0.75, 1.5) * (0.55 + 0.45 * k); A({ fire: "tongue", up: 1, on: o, off: S.round(a, o.w * r(0.95, 1.35), r(-0.16, 0.06)), s: [0.4 * s, s], grow: 0.35, w: r(0.42, 0.6), life: r(0.28, 0.55), heat: [5, 2.4], hide: 0.25, near: 0.04, rough: 0.9, rot: r(-0.2, 0.2), in: 0.15, out: 0.4 }); }
        if (S.n(3.2 * k * dt)) fire.ember(add3(o.p, S.round(r(TAU), o.w)), [r(-0.5, 0.5), r(0.8, 2.2), r(-0.5, 0.5)], 0.75);
        if (S.n((1.2 + 2.6 * u) * dt)) B({ at: add3(o.p, UP, 0.2), v: [r(-0.2, 0.2), r(0.6, 1.2), r(-0.2, 0.2)], drag: 0.5, s: [0.22, r(0.6, 1)], life: r(0.7, 1.2), fr: [r(30, 36), 58], heat: 0, hide: 0.5, warm: 0.3, soot: "#3c3532", in: 0.2, out: 0.3 });
      }
    },
    burst(p, R, quick) {
      const k = Math.min(2.2, Math.max(0.75, 0.42 + R * 0.36)), big = Math.sqrt(R);
      const mid = add3(p, UP, 0.7);
      fire.flash(add3(p, UP, 0.5 * k), 2 * k);
      fire.lash(add3(p, UP, 0.35 * k), 13, 0.95 * k, 5 * k, mid, R);
      /* the ball: thrown up and outward from the middle, slowed by the air, then carried up by its own heat */
      for (let i = S.n(15); i > 0; i--) { const a = r(TAU), y = r(0.05, 1), f = Math.sqrt(1 - y * y); B({ at: add3(p, [Math.cos(a) * f * 0.22 * k, 0.4 * k + y * 0.2 * k, Math.sin(a) * f * 0.22 * k]), v: [Math.cos(a) * f * 5.4 * k, (y * 3.4 + 0.4) * k, Math.sin(a) * f * 5.4 * k], drag: 5, g: -2.6, rot: r(-0.9, 0.9), s: [0.7 * k, r(1.3, 2.1) * k], life: r(0.7, 1.15), fr: [r(2, 8), r(50, 58)], heat: [i < 5 ? 4.6 : 2.7, 1.2], mid, wide: R, hide: 0.92, in: 0.01, out: 0.65, grow: 0.7 }); }
      /* fire that rolls out over the floor as far as the spell reaches */
      const n = Math.max(6, S.n(Math.min(22, 7 + R * 4.5)));
      for (let i = 0; i < n; i++) { const a = (i + r(-0.4, 0.4)) * TAU / n, far = R * r(0.72, 1.02), dr = 1 / Math.max(0.12, quick * 0.8); B({ at: add3(p, S.round(a, 0.15 * R, 0.24)), v: S.round(a, far * 0.85 * dr, r(0, 0.5)), drag: dr, g: -0.7, rot: r(-0.7, 0.7), s: [0.45 * big, r(0.75, 1.15) * big], life: r(0.5, 0.95), fr: [r(5, 11), r(40, 52)], heat: [2.5, 1.1], mid, wide: R, hide: 0.8, in: 0.02, out: 0.6, grow: 0.5 }); }
      for (let i = S.n(34); i > 0; i--) { const a = r(TAU), s = r(0.7, 2.1) * (2.2 + R); fire.spark(add3(p, UP, 0.35), [Math.cos(a) * s, r(0.8, 4.2), Math.sin(a) * s], r(0.8, 1.4)); }
      for (let i = S.n(20); i > 0; i--) fire.ember(add3(p, S.round(r(TAU), r(R * 0.7), r(0.3, 1.2) * k)), [r(-1, 1), r(1.2, 3.6), r(-1, 1)], 1.15, { wait: r(0.05, 0.5), life: r(0.8, 1.7) });
      /* what goes on burning */
      for (let i = S.n(5 + R * 3.6); i > 0; i--) { const q = add3(p, S.round(r(TAU), Math.sqrt(r()) * R * 0.88)); q[1] = S.ground(q[0], q[2]); const s = r(0.35, 1) ** 1.6 * 1.5; for (let j = r() < 0.4 ? 3 : 1; j > 0; j--) fire.flame(add3(q, S.round(r(TAU), j > 1 ? r(0.1, 0.3) : 0)), s * r(0.6, 1.05), r(0.8, 2.1), r(0.06, 0.3), 2.3); }
      for (let i = S.n(9); i > 0; i--) B({ at: add3(p, S.round(r(TAU), r(0.55) * R, r(0.9, 1.7) * k)), v: [r(-0.3, 0.3), r(0.9, 1.8), r(-0.3, 0.3)], wait: r(0.12, 0.42), drag: 0.5, s: [0.9 * k, r(2, 2.9) * k], life: r(1.2, 1.75), fr: [r(30, 36), 56], heat: 0, hide: 0.85, warm: 0.45, soot: "#51483f", in: 0.22, out: 0.3 });
      fire.mark(p, R * 0.95, 2);
    },
    /* R how far it reaches, t how long the floor glows; the black stays some seconds longer */
    mark(p, R, t) {
      A({ fire: "burnt", flat: 1, stay: 1, at: add3(p, UP, 0.035), s: [R * 1.7, R * 2.2], grow: 0.03, life: 9 + t, soot: "#1a1210", hide: 1.2, heat: 1.5, cool: t * 1.25, rot: r(TAU), in: 0.012, out: 0.55 });
      A({ c: "dot", glow: 1, flat: 1, at: add3(p, UP, 0.05), s: R * 2.2, life: t * 0.7, d: "#140300", l: "#8a2e06", a: 0.35, in: 0.05, out: 0.15, er: 0 });
    },
    line(b, dt) {
      const T = 0.34, v = sc(b.dir, b.len / T);
      for (let i = every(230, dt); i > 0; i--) B({ at: some(add3(b.a, v, r(dt)), 0.05), v: add3(v, S.dir(), 0.07 * b.len / T), g: -1.2, dir: unit([-b.dir[0], 0.3, -b.dir[2]]), rot: r(-0.5, 0.5), w: r(0.5, 0.8), s: [0.3 * b.k, r(0.9, 1.45) * b.k], life: r(0.85, 1.15) * T, fr: [r(6, 12), r(24, 34)], heat: [2.6, 2.3], hide: 0.5, in: 0.04, out: 0.7 });
      strew(b, 6, dt, p => fire.ember(some(p, 0.2), add3(sc(b.dir, 3), [r(-1, 1), r(0, 1.8), r(-1, 1)]), 0.9));
      strew(b, 2.4, dt, p => fire.soft(add3(p, UP, 0.2), sc(b.dir, 1), 0.7));
    },
  };

  /* ---------------------------------------------------------------- ice: sharp, straight, leaves frost */
  const ice = {
    lamp: ["#a9dcff", 7], speed: 17, arc: 0.012,
    solidShard(p, v, k, wait = 0, life = 0.75) { S.solid({ kind: "shard", at: p, v, s: k, wait, life, d: "#b7dcf2", e: 0.22, g: 8, spin: r(-9, 9), land: "bounce" }); },
    bit(p, v, k) { if (r() < 0.45) ice.solidShard(p, v, 0.32 * k, 0, r(0.5, 0.8)); else A({ c: SH, at: p, v, along: 1, s: [0.42 * k, 0.26 * k], w: 0.85, life: r(0.3, 0.55), d: "#4d8fbd", l: "#f1fbff", g: 5, in: 0.05, out: 0.6, er: 0.3 }); },
    soft(p, v, k) { A({ c: PF, at: p, v, s: [0.4 * k, 1.1 * k], life: r(0.6, 0.95), d: "#86b4d2", l: "#eef9ff", a: 0.34, rot: r(TAU), drag: 1.6, in: 0.2, out: 0.3, er: 0.8 }); },
    head(h, dt) {
      const k = h.k;
      if (h.first) {
        const dir = h.v ? h.dir : UP;
        A({ c: "shard2", on: h, dir, s: 1.25 * k, w: 0.72, life: 3, d: "#4389bb", l: "#f4fcff", in: 0.02, out: 0.97, er: 0 });
        for (const s of [-1, 1]) A({ c: SH, on: h, off: sc(add3(sc(dir, -0.24), [-h.dir[2] * s * 0.2, 0.03 * s, h.dir[0] * s * 0.2]), k), dir: unit(add3(dir, [-h.dir[2] * s * 0.16, 0, h.dir[0] * s * 0.16])), s: 0.8 * k, w: 0.6, life: 3, d: "#5d9fca", l: "#e6f7ff", in: 0.02, out: 0.97, er: 0 });
        A({ c: "dot", glow: 1, on: h, s: 1.1 * k, life: 3, d: "#123a55", l: "#4f9ccc", a: 0.4, in: 0.02, out: 0.97, er: 0 });
      }
      for (let i = every(h.v ? 40 : 14, dt); i > 0; i--) A({ c: "flake", at: some(wake(h), 0.2 * k), v: [r(-0.4, 0.4), r(-0.7, 0.1), r(-0.4, 0.4)], s: [0.2 * Math.max(0.7, k), 0.13], life: r(0.35, 0.7), d: "#b9e2f7", l: "#ffffff", spin: r(-3, 3), rot: r(TAU), er: 0.3 });
      if (h.v) for (let i = every(24, dt); i > 0; i--) ice.soft(wake(h), [0, 0, 0], 0.42 * k);
    },
    tall(p, k, w = 0) {
      A({ c: "icicles", up: 1, at: p, s: [0.15 * k, 1.35 * k], w: r(0.7, 0.95), grow: 0.16, wait: w, life: r(0.85, 1.1), d: "#2f76a6", l: "#f2fbff", a: 0.97, in: 0.04, out: 0.78, er: 0.6 });
      A({ c: SH, up: 1, at: add3(p, S.round(r(TAU), 0.3 * k)), s: [0.1, 0.85 * k], w: 0.6, grow: 0.16, wait: w + 0.05, rot: r(-0.35, 0.35), life: 0.9, d: "#4a90bd", l: "#eefaff", in: 0.04, out: 0.72, er: 0.9 });
      for (let i = S.n(2); i > 0; i--) A({ c: "flake", at: add3(p, S.round(r(TAU), 0.4 * k, 0.3)), v: [r(-0.6, 0.6), r(0.6, 1.6), r(-0.6, 0.6)], g: 1.5, wait: w, s: [0.2, 0.15], life: r(0.5, 0.9), d: "#b9e2f7", l: "#ffffff", spin: r(-3, 3), er: 0.3 });
    },
    hit(p, dir, k) {
      A({ c: "star", at: p, s: [0.5 * k, 1.5 * k], grow: 0.4, life: 0.24, d: "#8cc8ea", l: "#ffffff", a: 0.9, rot: r(TAU), in: 0.04, out: 0.3, er: 0.6 });
      for (let i = 0; i < 7; i++) { const a = (i + r(0.6)) * TAU / 7, o = S.round(a, 0.2 * k, r(-0.08, 0.16) * k); A({ c: SH, at: add3(p, o, 1.2), dir: unit([o[0], o[1] + 0.1, o[2]]), v: sc(o, 1.4), s: [0.25 * k, 0.95 * k], w: 0.62, grow: 0.22, life: r(0.42, 0.62), d: "#3f83b0", l: "#f2fbff", in: 0.04, out: 0.6, er: 0.7 }); }
      spray(9, dir, 4.5 * k, 1.4, v => ice.bit(p, v, 0.95));
      for (let i = S.n(4); i > 0; i--) ice.soft(some(p, 0.2 * k), sc(S.dir(), 0.9), 0.8 * k);
    },
    mark(p, R, t) { A({ c: "frost", flat: 1, at: add3(p, UP, 0.02), s: [R * 0.7, R * 2.3], grow: 0.22, life: t, d: "#7fb7d8", l: "#ffffff", a: 0.85, rot: r(TAU), in: 0.05, out: 0.55, er: 0.9 }); },
    line(b, dt) {
      if (b.first) { band(b, { w: 0.46 * b.k, d: "#4f97c6", l: "#e8f8ff", a: 0.8, run: 7 }); band(b, { w: 0.16 * b.k, d: "#d2f0ff", l: "#ffffff", run: 9 }); band(b, { w: 1 * b.k, glow: 1, d: "#0e3148", l: "#2f7ba8", a: 0.5 }); }
      strew(b, 7, dt, p => A({ c: SH, at: some(p, 0.13), dir: unit(add3(b.dir, S.dir(), 0.45)), v: sc(b.dir, 5), s: [0.5, 0.3], w: 0.7, life: r(0.16, 0.3), d: "#4389bb", l: "#f4fcff", in: 0.06, er: 0.4 }));
      strew(b, 5, dt, p => A({ c: "flake", at: some(p, 0.22), v: [r(-0.5, 0.5), r(-1.2, 0), r(-0.5, 0.5)], s: 0.18, life: 0.6, d: "#b9e2f7", l: "#ffffff", spin: r(-3, 3), er: 0.3 }));
      strew(b, 1.5, dt, p => ice.soft(p, sc(b.dir, 1), 0.55));
    },
  };

  /* ---------------------------------------------------------------- water: arcs, splashes, falls back in drops */
  const water = {
    lamp: ["#6db7e0", 4], speed: 11, arc: 0.12,
    bit(p, v, k) { A({ c: "drop", at: p, v, dir: UP, along: 1, s: 0.24 * k, w: 0.8, rot: Math.PI, life: r(0.45, 0.8), d: "#1f6796", l: "#d3f2fa", g: 9.5, in: 0.05, out: 0.7, er: 0.2, land: q => { if (r() < 0.45) A({ c: "ripple", flat: 1, at: add3(q.p, UP, 0.01), s: [0.1, 0.5], life: 0.4, d: "#8ecbe0", l: "#e4f8fc", a: 0.6, er: 0.4 }); return false; } }); },
    soft(p, v, k) { A({ c: PF, at: p, v, s: [0.3 * k, 0.85 * k], life: r(0.35, 0.6), d: "#8fc6dc", l: "#f2fcff", a: 0.4, rot: r(TAU), drag: 2, g: 1.5, er: 0.9, out: 0.3 }); },
    head(h, dt) {
      const k = h.k;
      if (h.first) {
        A({ c: "orb", on: h, s: 0.78 * k, life: 3, d: "#175a8a", l: "#a9e2f2", spin: 4, in: 0.02, out: 0.97, er: 0 });
        A({ c: "bubble", on: h, s: 0.86 * k, life: 3, d: "#5fb2d3", l: "#ffffff", in: 0.02, out: 0.97, er: 0, flip: 0 });
        if (h.v) { const pts = [h.p.slice(), h.p.slice()]; S.ribbon({ pts, w: f => 0.5 * k * Math.sqrt(f), c: "beam", d: "#1b6595", l: "#a5dff0", a: 0.85, life: 3, in: 0.01, out: 0.97, ends: 0.12, er: 0, tile: 1.6, run: -1, f: q => { if (h.dead) { q.life = Math.min(q.life, q.t + 0.0); q.dead = true; } pts.push(h.p.slice()); if (pts.length > 13) pts.shift(); } }); }
      }
      for (let i = every(h.v ? 42 : 12, dt); i > 0; i--) water.bit(some(wake(h), 0.2 * k), add3(h.v ? sc(h.v, 0.35) : [0, 0.6, 0], S.dir(), 1), 0.75 * Math.max(0.6, k));
    },
    tall(p, k, w = 0) {
      A({ c: "crown", up: 1, at: p, s: [0.3 * k, 1.5 * k], w: r(0.8, 1), grow: 0.45, wait: w, life: r(0.5, 0.7), d: "#1c6594", l: "#c5edf7", a: 0.92, in: 0.08, out: 0.45, er: 0.95 });
      for (let i = S.n(4); i > 0; i--) { const a = r(TAU); A({ c: "drop", at: add3(p, UP, 0.5 * k), along: 1, rot: Math.PI, v: [Math.cos(a) * r(0.4, 1.6), r(2.6, 4.6) * Math.sqrt(k), Math.sin(a) * r(0.4, 1.6)], wait: w + 0.06, g: 9.5, s: 0.23, w: 0.8, life: 0.8, d: "#1f6796", l: "#d3f2fa", in: 0.05, out: 0.75, er: 0.2, land: "die" }); }
      if (S.n(0.5)) A({ c: PF, at: add3(p, UP, 0.5 * k), v: [0, 1, 0], wait: w + 0.05, s: [0.4 * k, 1 * k], life: 0.5, d: "#8fc6dc", l: "#f2fcff", a: 0.35, rot: r(TAU), er: 0.9 });
    },
    hit(p, dir, k) {
      A({ c: SPL, at: p, s: [0.5 * k, 1.7 * k], grow: 0.6, life: 0.34, d: "#1c6594", l: "#d9f5fb", rot: r(TAU), in: 0.05, out: 0.35, er: 0.95 });
      A({ c: SPL, at: add3(p, UP, 0.1), s: [0.3 * k, 1.1 * k], grow: 0.6, life: 0.3, d: "#6db9d6", l: "#ffffff", rot: r(TAU), in: 0.05, out: 0.35, er: 0.95 });
      spray(16, dir, 4 * k, 2, v => water.bit(p, v, 1.05));
      for (let i = S.n(3); i > 0; i--) water.soft(some(p, 0.25 * k), [r(-0.8, 0.8), 0.6, r(-0.8, 0.8)], 0.9 * k);
    },
    mark(p, R, t) { A({ c: SPT, flat: 1, at: add3(p, UP, 0.02), s: [R * 0.9, R * 2], grow: 0.2, life: t, d: "#1b4b69", l: "#9fd6e8", a: 0.5, rot: r(TAU), in: 0.06, out: 0.4, er: 0.9 }); for (let i = 0; i < 2; i++) A({ c: "ripple", flat: 1, at: add3(p, UP, 0.03), s: [R * 0.4, R * 2.5], wait: i * 0.16, life: 0.7, d: "#8ecbe0", l: "#ecfbff", a: 0.75, er: 0.5, out: 0.3 }); },
    line(b, dt) {
      if (b.first) { band(b, { w: 0.62 * b.k, d: "#1a608f", l: "#8fd3ea", wob: 0.05, a: 0.92, run: 4.5 }); band(b, { w: 0.5 * b.k, c: "braid", d: "#8fd3ea", l: "#f5fdff", wob: 0.05, a: 0.9, run: 5.5, tile: 0.9 }); }
      strew(b, 10, dt, p => water.bit(some(p, 0.15), add3(sc(b.dir, 4), [r(-1, 1), r(0, 2), r(-1, 1)]), 0.8));
    },
  };

  /* ---------------------------------------------------------------- lightning: there at once, forks for a few frames */
  const lightning = {
    lamp: ["#c9beff", 20], speed: 0, arc: 0, fork,
    bit(p, v, k) { A({ c: "streak", glow: 1, at: p, v, along: 1, s: [0.42 * k, 0.12 * k], w: 0.24, life: r(0.16, 0.34), d: "#7160ea", l: "#fff6d8", g: 5, drag: 2, in: 0.03, er: 0 }); },
    soft(p, v, k) { A({ c: "dot", glow: 1, at: p, v, s: [0.9 * k, 0.5 * k], life: 0.2, d: "#2a1f70", l: "#9f92ff", a: 0.6, er: 0 }); },
    crackle(p, R, k = 1) { const a = add3(p, S.dir(), R * r(0.1, 0.4)), b = add3(p, S.dir(), R); fork(a, b, 0.55 * k, { life: 0.075, bare: 1, wild: 0.6 }); },
    head(h, dt) {
      const k = h.k;
      if (h.first) A({ c: "dot", glow: 1, on: h, s: 1.2 * k, life: 3, d: "#3a2ba0", l: "#d5ccff", a: 0.6, in: 0.02, out: 0.97, er: 0 });
      if (every(S.calm ? 12 : 26, dt)) lightning.crackle(h.p, 0.45 * k, k);
      for (let i = every(12, dt); i > 0; i--) lightning.bit(h.p, sc(S.dir(), 2), 0.6);
    },
    tall(p, k, w = 0) {
      w += r(0.24);
      const top = add3(p, [r(-0.5, 0.5), 2.5 * k, r(-0.5, 0.5)]), n = S.calm ? 1 : 3, me = { p, n };
      A({ c: "dot", glow: 1, at: add3(p, UP, 0.1), wait: w, s: [1.1 * k, 0.5 * k], life: 0.3, d: "#2a1f70", l: "#a89cff", a: 0.7, er: 0, f: q => { if (me.n > 0 && q.t > (n - me.n) * 0.06) { me.n--; fork(top, p, 0.85 * k, { life: S.calm ? 0.25 : 0.085 }); } } });
      for (let i = S.n(4); i > 0; i--) A({ c: "streak", glow: 1, at: add3(p, UP, 0.05), v: [r(-3, 3), r(1.5, 4), r(-3, 3)], wait: w + 0.02, along: 1, s: [0.4, 0.12], w: 0.24, life: 0.35, d: "#7160ea", l: "#fff6d8", g: 11, er: 0 });
    },
    hit(p, dir, k) {
      if (!S.calm) A({ c: "flash", glow: 1, at: p, s: [0.9 * k, 1.5 * k], life: 0.12, d: "#4634c0", l: "#b9a8ff", a: 0.8, rot: r(TAU), in: 0.03, out: 0.3, er: 0.2 });
      const me = { n: 0 }, times = S.calm ? 2 : 6;
      A({ c: "dot", glow: 1, at: p, s: [1.5 * k, 0.8 * k], life: 0.42, d: "#241a66", l: "#9d90ff", a: 0.6, er: 0, f: q => { while (me.n < times && q.t > me.n * 0.055) { me.n++; for (let i = 0; i < 2; i++) lightning.crackle(p, 0.75 * k, 1); } } });
      spray(12, dir, 5.5 * k, 1, v => lightning.bit(p, v, 1.05));
    },
    mark(p, R, t) { A({ c: "cracks", flat: 1, at: add3(p, UP, 0.02), s: R * 1.9, life: t, d: "#15102c", l: "#4c4470", a: 0.75, rot: r(TAU), in: 0.03, out: 0.4, er: 0.8 }); A({ c: "cracks", glow: 1, flat: 1, at: add3(p, UP, 0.03), s: R * 1.9, life: Math.min(0.5, t), d: "#4a3ac8", l: "#b7a8ff", a: 0.7, rot: r(TAU), in: 0.03, out: 0.2, er: 0.9 }); },
    line(b, dt) {
      if (b.first) { b.next = 0; band(b, { w: 1 * b.k, glow: 1, d: "#1d1560", l: "#5a4bd0", a: 0.45 }); }
      if (b.t >= b.next) { b.next = b.t + (S.calm ? 0.16 : 0.055); fork(b.a, b.b, b.k, { life: S.calm ? 0.18 : 0.075 }); if (!S.calm) fork(b.a, b.b, 0.55 * b.k, { life: 0.075, bare: 1, wild: 1.5 }); }
      strew(b, 2.5, dt, p => lightning.bit(p, [r(-2, 2), r(-1, 2), r(-2, 2)], 0.8));
    },
  };

  /* ---------------------------------------------------------------- earth: heavy, thrown in an arc, breaks into stones */
  const stoneCol = ["#8d7a63", "#75695c", "#9a8468", "#6a5a49"];
  const earth = {
    lamp: ["#c79a5e", 0], speed: 10.5, arc: 0.13,
    bit(p, v, k) { S.solid({ kind: "rock", at: p, v, s: r(0.12, 0.27) * k, life: r(0.65, 1), d: S.pick(stoneCol), g: 9.8, spin: r(-12, 12), land: "bounce" }); },
    soft(p, v, k) { A({ c: PF, at: p, v, s: [0.4 * k, 1.05 * k], life: r(0.5, 0.95), d: "#5c4a35", l: "#c4aa80", a: 0.5, rot: r(TAU), spin: r(-0.6, 0.6), drag: 2, in: 0.12, out: 0.3, er: 0.85, lit: 1 }); },
    head(h, dt) {
      const k = h.k;
      if (h.first) S.solid({ kind: "rock", at: h.p, s: 0.62 * k, life: 3, d: "#8a7761", spin: 7, gone: 0, f: q => { q.p = h.p.slice(); if (h.dead) q.life = 0; } });
      if (h.first) for (let i = 0; i < 3; i++) S.solid({ kind: "rock", at: h.p, s: r(0.16, 0.24) * k, life: 3, d: S.pick(stoneCol), spin: 9, gone: 0, f: q => { const a = i * 2.1 + h.t * 9, R = 0.5 * k; q.p = [h.p[0] + Math.cos(a) * R, h.p[1] + Math.sin(a * 1.3) * 0.2 * k, h.p[2] + Math.sin(a) * R]; if (h.dead) q.life = 0; } });
      for (let i = every(h.v ? 40 : 10, dt); i > 0; i--) earth.soft(some(wake(h), 0.15 * k), [0, 0, 0], 0.55 * k);
      if (h.v && every(14, dt)) earth.bit(h.p, add3(sc(h.v, 0.3), S.dir(), 0.8), 0.5);
    },
    tall(p, k, w = 0) {
      A({ c: "stones", up: 1, at: p, s: [0.1 * k, 1.25 * k], w: r(0.75, 1), grow: 0.16, wait: w, life: r(0.9, 1.15), d: "#1f1812", l: "#dcc7a6", in: 0.04, out: 0.8, er: 0.6, lit: 1 });
      for (let i = S.n(2.4); i > 0; i--) { const a = r(TAU); S.solid({ kind: "rock", at: add3(p, UP, 0.15), v: [Math.cos(a) * r(0.6, 2), r(2.4, 4.4), Math.sin(a) * r(0.6, 2)], wait: w, s: r(0.12, 0.26) * k, life: 1.1, d: S.pick(stoneCol), g: 9.8, spin: r(-12, 12), land: "bounce" }); }
      for (let i = S.n(1.5); i > 0; i--) A({ c: PF, at: add3(p, S.round(r(TAU), 0.3 * k, 0.15)), v: [r(-0.6, 0.6), 0.7, r(-0.6, 0.6)], wait: w, s: [0.4 * k, 1 * k], life: 0.6, d: "#5c4a35", l: "#c4aa80", a: 0.34, rot: r(TAU), drag: 1.5, out: 0.3, er: 0.85, lit: 1 });
    },
    hit(p, dir, k) {
      spray(12, dir, 4.4 * k, 2, v => earth.bit(p, v, 1.05 * Math.max(0.8, k)));
      for (let i = S.n(7); i > 0; i--) { const a = r(TAU), o = S.round(a, 0.25 * k); earth.soft(add3(p, o), add3(sc(o, 6), [0, 0.6, 0]), 1.15 * k); }
      A({ c: "dust", at: p, s: [0.5 * k, 1.8 * k], life: 0.4, d: "#6a563e", l: "#d3ba90", a: 0.65, rot: r(TAU), er: 0.9, out: 0.3, lit: 1 });
    },
    mark(p, R, t) { A({ c: "cracks", flat: 1, at: add3(p, UP, 0.02), s: [R * 1.2, R * 2.3], grow: 0.12, life: t, d: "#17110c", l: "#a88d68", a: 0.95, rot: r(TAU), in: 0.03, out: 0.6, er: 0.8 }); },
    line(b, dt) {
      if (b.first) band(b, { w: 0.62 * b.k, d: "#5c4a35", l: "#c4aa80", wob: 0.05, a: 0.55, run: 5, lit: 1 });
      strew(b, 9, dt, p => S.solid({ kind: "rock", at: some(p, 0.2), v: add3(sc(b.dir, 8), S.dir(), 0.7), s: r(0.13, 0.34), life: r(0.2, 0.36), d: S.pick(stoneCol), spin: r(-14, 14), g: 1.5, gone: 0.1, grow: 0.05 }));
      strew(b, 4, dt, p => earth.soft(p, sc(b.dir, 3), 0.7));
    },
  };

  /* ---------------------------------------------------------------- wind: bends, turns and carries leaves */
  const leafCol = [["#5b6b26", "#c3cf6a"], ["#8a5a1c", "#e3b45a"], ["#6d3d1a", "#cf8a4a"]];
  const leaf = (p, v, k, o = {}) => { const c = S.pick(leafCol); return A({ c: LF, at: p, v, s: 0.28 * k, w: 0.95, life: r(0.6, 1.05), d: c[0], l: c[1], rot: r(TAU), spin: r(-8, 8), in: 0.08, out: 0.75, er: 0.2, lit: 1, ...o }); };
  /* a curl of air that goes round p while it climbs */
  const curl = (p, R, h, o = {}) => {
    const a0 = o.a0 ?? r(TAU), n = 15, turns = o.turns ?? 0.8, pts = [];
    const f = q => { for (let i = 0; i <= n; i++) { const u = i / n, a = a0 + u * turns * TAU + q.t * (o.quick ?? 7), g = R * (o.taper ? 1 - o.taper * (1 - u) : 1) * (1 + (o.open ?? 0.4) * q.t); pts[i] = [p[0] + Math.cos(a) * g, p[1] + h * (0.15 + u * 0.85) + (o.lift ?? 0.5) * q.t, p[2] + Math.sin(a) * g]; } };
    f({ t: 0 });
    return S.ribbon({ pts, c: "beam", w: u => (o.w ?? 0.16) * Math.sin(Math.PI * u), d: o.d || "#9fbdb4", l: o.l || "#f8fffb", a: o.a ?? 0.7, life: o.life ?? 0.6, in: 0.2, out: 0.4, er: 0.7, ends: 0.3, f, glow: o.glow });
  };
  const wind = {
    lamp: ["#dff5ea", 0], speed: 12, arc: 0.03, curl, leaf,
    path: (u, h) => [Math.sin(u * Math.PI) * 0.12 * h.far * h.bend, 0],
    bit(p, v, k) { leaf(p, v, k, { drag: 1.2, g: 0.8 }); },
    soft(p, v, k) { A({ c: "gust", at: p, v, s: [0.5 * k, 0.9 * k], w: 1.7, life: r(0.35, 0.55), d: "#a7c4bb", l: "#ffffff", a: 0.6, rot: r(-0.3, 0.3), er: 0.8, in: 0.2 }); },
    head(h, dt) {
      const k = h.k;
      if (h.first) A({ c: "swirl", on: h, s: 1.05 * k, life: 3, d: "#a9c8be", l: "#ffffff", a: 0.8, spin: -17, in: 0.03, out: 0.97, er: 0 });
      if (h.first && h.v) for (let i = 0; i < 3; i++) { const pts = [], ph = i * TAU / 3; S.ribbon({ pts, w: f => 0.17 * k * f, c: "beam", d: "#a9c8be", l: "#ffffff", a: 0.75, life: 3, in: 0.01, out: 0.97, ends: 0.3, er: 0, f: q => { if (h.dead) { q.life = Math.min(q.life, q.t + 0.12); if (!q.over) { q.over = 1; q.out = Math.min(0.9, q.t / q.life); } return; } const a = ph + h.t * 20; pts.push([h.p[0] - h.dir[2] * Math.cos(a) * 0.34 * k, h.p[1] + Math.sin(a) * 0.34 * k, h.p[2] + h.dir[0] * Math.cos(a) * 0.34 * k]); if (pts.length > 16) pts.shift(); } }); }
      for (let i = every(h.v ? 26 : 5, dt); i > 0; i--) leaf(some(wake(h), 0.35 * k), add3(h.v ? sc(h.v, 0.45) : [0, 0.4, 0], S.dir(), 1.6), 0.95 * Math.max(0.6, k), { drag: 1.5, life: r(0.35, 0.6) });
      if (!h.v && every(5, dt)) curl(add3(h.p, UP, -0.15), 0.26, 0.3, { w: 0.09, life: 0.4 });
    },
    tall(p, k, w = 0) {
      const me = {};
      A({ c: "swirl", flat: 1, at: add3(p, UP, 0.04), wait: w, s: [0.6 * k, 1.5 * k], life: 0.7, spin: -11, d: "#7d9d93", l: "#ffffff", a: r() < 0.4 ? 0.5 : 0, er: 0.8, f: () => { if (me.done) return; me.done = 1; for (let i = 0; i < 2; i++) curl(p, (0.24 + 0.17 * i) * k, (1 + 0.32 * i) * k, { a0: i * 2.1, w: 0.17 * k, life: r(0.5, 0.75), taper: 0.35, lift: 0.9 }); } });
      for (let i = S.n(2.2); i > 0; i--) { const a0 = r(TAU), R = r(0.3, 0.55) * k; leaf(p, [0, r(1, 2), 0], 1, { wait: w, life: r(0.6, 0.95), f: q => { const a = a0 + q.t * 9; q.p[0] = p[0] + Math.cos(a) * R * (1 + q.t); q.p[2] = p[2] + Math.sin(a) * R * (1 + q.t); } }); }
    },
    hit(p, dir, k) {
      for (let i = 0; i < 4; i++) curl(add3(p, UP, -0.4 * k), (0.35 + 0.16 * i) * k, r(0.4, 0.9) * k, { a0: i * 1.6, w: 0.17 * k, quick: 11, open: 1.6, life: r(0.36, 0.55), a: 0.85 });
      spray(10, dir, 4.6 * k, 0.8, v => wind.bit(p, v, 1.05));
      for (let i = S.n(2); i > 0; i--) wind.soft(some(p, 0.4 * k), sc(dir, 2), 0.9 * k);
    },
    mark(p, R, t) { A({ c: "swirl", flat: 1, at: add3(p, UP, 0.03), s: [R * 0.9, R * 2.4], life: Math.min(0.9, t), spin: -8, d: "#8fafa5", l: "#f4fffa", a: 0.55, er: 0.9 }); },
    line(b, dt) {
      if (b.first) for (let i = 0; i < 3; i++) band(b, { w: 0.2 * b.k, d: "#9fbdb4", l: "#ffffff", wob: 0.3, waves: 2.2, quick: 14, ph: i * 2.1, a: 0.75, run: 6, ends: 0.12 });
      if (b.first) band(b, { w: 0.7 * b.k, d: "#a9c4bc", l: "#f5fffb", a: 0.28, run: 7 });
      strew(b, 4.5, dt, p => leaf(some(p, 0.3), add3(sc(b.dir, 7), S.dir(), 1.2), 0.95, { life: r(0.25, 0.45) }));
    },
  };

  /* ---------------------------------------------------------------- poison: thick, slow, bubbles that swell and burst, a sick mist */
  const poison = {
    lamp: ["#9fbf3a", 3], speed: 9.5, arc: 0.14,
    bubble(p, v, k, wait = 0) { A({ c: "bubble", at: p, v, s: [0.12 * k, 0.4 * k], wait, life: r(0.45, 0.9), d: "#587d17", l: "#e3f79a", g: -0.9, drag: 1.6, in: 0.15, out: 0.93, er: 0, f: q => { q.v[0] += Math.sin(q.t * 9 + q.flip * 9) * 0.05; if (!q.pop && q.t > q.life * 0.93) { q.pop = 1; A({ c: SPL, at: q.p, s: [0.16 * k, 0.4 * k], life: 0.14, d: "#6f9a1f", l: "#e3f79a", rot: r(TAU), er: 0.5 }); } } }); },
    bit(p, v, k) { if (r() < 0.55) poison.bubble(p, sc(v, 0.6), 0.9 * k); else A({ c: "drop", at: p, v, along: 1, rot: Math.PI, s: 0.24 * k, w: 0.85, life: 0.8, d: "#3f5f10", l: "#bfe04a", g: 8, er: 0.2, out: 0.7, land: "die" }); },
    mist: () => r() < 0.55 ? { d: "#33204a", l: "#9a74ad" } : { d: "#34480f", l: "#9db04a" },
    soft(p, v, k) { A({ c: PF, at: p, v, s: [0.5 * k, 1.35 * k], life: r(0.85, 1.35), ...poison.mist(), a: 0.5, rot: r(TAU), spin: r(-0.7, 0.7), drag: 1.5, in: 0.2, out: 0.35, er: 0.85 }); },
    head(h, dt) {
      const k = h.k;
      if (h.first) { A({ c: "orb", on: h, s: 0.85 * k, life: 3, d: "#2c470a", l: "#b9dc42", spin: -3, in: 0.02, out: 0.97, er: 0 }); for (let i = 0; i < 4; i++) A({ c: "bubble", on: h, off: sc([Math.cos(i * 1.7) * 0.2, Math.sin(i * 2.3) * 0.18, Math.sin(i * 1.7) * 0.2], k), s: r(0.24, 0.4) * k, life: 3, d: "#5f8717", l: "#ecfbaa", in: 0.02, out: 0.97, er: 0 }); }
      for (let i = every(h.v ? 30 : 9, dt); i > 0; i--) poison.bubble(some(wake(h), 0.2 * k), [r(-0.4, 0.4), r(-0.5, 0.2), r(-0.4, 0.4)], 0.75 * Math.max(0.6, k));
      for (let i = every(h.v ? 26 : 7, dt); i > 0; i--) poison.soft(wake(h), [0, 0, 0], 0.55 * k);
    },
    tall(p, k, w = 0) {
      for (let i = S.n(5); i > 0; i--) poison.bubble(add3(p, S.round(r(TAU), r(0.45) * k, 0.08)), [r(-0.2, 0.2), r(0.7, 1.9), r(-0.2, 0.2)], r(0.8, 1.5) * k, w + r(0.35));
      for (let i = S.n(1.7); i > 0; i--) A({ c: PF, at: add3(p, S.round(r(TAU), 0.3 * k, 0.3)), v: [r(-0.2, 0.2), 0.6, r(-0.2, 0.2)], wait: w, s: [0.6 * k, 1.5 * k], life: 1.1, ...poison.mist(), a: 0.5, rot: r(TAU), drag: 0.8, in: 0.2, out: 0.35, er: 0.85 });
    },
    hit(p, dir, k) {
      A({ c: SPT, at: p, s: [0.5 * k, 1.25 * k], grow: 0.4, life: 0.36, d: "#3f5f10", l: "#cdea58", rot: r(TAU), in: 0.05, out: 0.4, er: 0.95 });
      for (let i = S.n(6); i > 0; i--) { const o = S.round(r(TAU), 0.3 * k, r(-0.2, 0.2)); poison.soft(add3(p, o), sc(o, 3), 1.05 * k); }
      for (let i = S.n(9); i > 0; i--) poison.bubble(some(p, 0.35 * k), [r(-0.9, 0.9), r(0, 1.2), r(-0.9, 0.9)], r(0.8, 1.4) * k, r(0.25));
      spray(5, dir, 3, 1.6, v => poison.bit(p, v, 1));
    },
    mark(p, R, t) { A({ c: SPT, flat: 1, at: add3(p, UP, 0.02), s: [R * 1.1, R * 2.1], grow: 0.3, life: t, d: "#2c420b", l: "#a9cc3c", a: 0.8, rot: r(TAU), in: 0.06, out: 0.55, er: 0.9 }); },
    line(b, dt) {
      if (b.first) { band(b, { w: 0.55 * b.k, d: "#36540d", l: "#a9cf3b", wob: 0.09, waves: 1.6, a: 0.95, run: 3.5 }); band(b, { w: 1 * b.k, d: "#33204a", l: "#86619a", wob: 0.06, a: 0.4, run: 2.5 }); }
      strew(b, 6, dt, p => poison.bubble(some(p, 0.2), add3(sc(b.dir, 1.6), [0, 0.6, 0]), r(0.8, 1.2)));
      strew(b, 2.2, dt, p => poison.soft(p, sc(b.dir, 1.6), 0.75));
    },
  };

  /* ---------------------------------------------------------------- acid: a thin bright spit that hisses and eats holes */
  const acid = {
    lamp: ["#e6f25a", 5], speed: 14, arc: 0.09,
    bit(p, v, k) { A({ c: "drop", at: p, v, along: 1, rot: Math.PI, s: 0.26 * k, w: 0.62, stretch: 0.05, life: r(0.45, 0.8), d: "#8a9104", l: "#eef07a", g: 9.5, in: 0.05, out: 0.75, er: 0.1, land: q => { if (r() < 0.6) { A({ c: SPT, flat: 1, at: add3(q.p, UP, 0.01), s: [0.12, 0.34], life: 0.6, d: "#6d7300", l: "#f6fb6a", a: 0.9, er: 0.9, rot: r(TAU) }); acid.fume(q.p, 0.5); } return false; } }); },
    fume(p, k) { A({ c: PF, at: p, v: [r(-0.15, 0.15), r(1, 1.9), r(-0.15, 0.15)], s: [0.16 * k, 0.75 * k], w: 0.8, life: r(0.5, 0.95), d: "#b9bd9c", l: "#fbfde6", a: 0.5, rot: r(TAU), spin: r(-1, 1), in: 0.12, out: 0.3, er: 0.95 }); },
    soft(p, v, k) { acid.fume(p, k); },
    head(h, dt) {
      const k = h.k;
      if (h.first) for (let i = 0; i < 4; i++) A({ c: "drop", on: h, dir: h.v ? sc(h.dir, -1) : UP, off: sc(add3(sc(h.dir, -0.22 * i), [r(-0.12, 0.12), r(-0.1, 0.1), r(-0.12, 0.12)]), k), s: (0.7 - 0.12 * i) * k, w: 0.62, life: 3, d: "#7f8604", l: "#eef07a", in: 0.02, out: 0.97, er: 0 });
      if (h.first) A({ c: "dot", glow: 1, on: h, s: 1 * k, life: 3, d: "#3b3f00", l: "#c4cf20", a: 0.45, in: 0.02, out: 0.97, er: 0 });
      for (let i = every(h.v ? 55 : 14, dt); i > 0; i--) acid.bit(some(wake(h), 0.12 * k), add3(h.v ? sc(h.v, 0.55) : [0, 0.8, 0], S.dir(), 1.1), 0.72 * Math.max(0.6, k));
      for (let i = every(h.v ? 26 : 9, dt); i > 0; i--) acid.fume(wake(h), 0.6 * Math.max(0.6, k));
    },
    tall(p, k, w = 0) {
      A({ c: "crown", up: 1, at: p, s: [0.3 * k, 1.3 * k], w: r(0.5, 0.65), grow: 0.4, wait: w, life: r(0.45, 0.6), d: "#959e00", l: "#eef07a", in: 0.08, out: 0.45, er: 0.95 });
      A({ c: SPT, flat: 1, at: add3(p, UP, 0.025), wait: w, s: [0.4 * k, 1 * k], grow: 0.3, life: 1.1, d: "#5d6300", l: "#dfe354", a: 0.9, rot: r(TAU), er: 0.95, out: 0.5 });
      for (let i = S.n(2.6); i > 0; i--) A({ c: PF, at: add3(p, S.round(r(TAU), 0.3 * k, 0.1)), v: [0, r(1.1, 2.1), 0], wait: w + r(0.1, 0.5), s: [0.2 * k, 0.95 * k], w: 0.75, life: r(0.5, 0.85), d: "#b9bd9c", l: "#fbfde6", a: 0.5, rot: r(TAU), in: 0.12, out: 0.3, er: 0.95 });
      for (let i = S.n(2.5); i > 0; i--) A({ c: "drop", at: add3(p, UP, 0.3), along: 1, rot: Math.PI, v: [r(-1.6, 1.6), r(2.5, 4.4), r(-1.6, 1.6)], wait: w, g: 9.5, s: 0.25, w: 0.62, life: 0.8, d: "#8a9104", l: "#eef07a", er: 0.1, out: 0.75, land: "die" });
    },
    hit(p, dir, k) {
      A({ c: SPL, at: p, s: [0.5 * k, 1.55 * k], grow: 0.45, life: 0.32, d: "#a0a900", l: "#f4f69c", rot: r(TAU), in: 0.05, out: 0.4, er: 0.95 });
      A({ c: SPT, at: p, s: [0.4 * k, 0.85 * k], grow: 0.3, life: 0.6, d: "#7d8500", l: "#e6ea5c", a: 0.95, rot: r(TAU), in: 0.05, out: 0.4, er: 1 });
      spray(15, dir, 4.8 * k, 2, v => acid.bit(p, v, 1));
      for (let i = S.n(8); i > 0; i--) { const q = some(p, 0.35 * k); A({ c: PF, at: q, v: [r(-0.3, 0.3), r(0.9, 2), r(-0.3, 0.3)], wait: r(0.35), s: [0.2 * k, 0.95 * k], w: 0.8, life: r(0.5, 0.95), d: "#b9bd9c", l: "#fbfde6", a: 0.52, rot: r(TAU), in: 0.12, out: 0.3, er: 0.95 }); }
    },
    mark(p, R, t) { A({ c: SPT, flat: 1, at: add3(p, UP, 0.02), s: [R * 0.9, R * 2.1], grow: 0.35, life: t, d: "#5d6300", l: "#dfe354", a: 0.92, rot: r(TAU), in: 0.05, out: 0.5, er: 1 }); A({ c: "scorch", flat: 1, at: add3(p, UP, 0.03), s: [R * 0.3, R * 1.3], grow: 0.8, life: t, d: "#141500", l: "#5a5f08", a: 0.85, rot: r(TAU), in: 0.3, out: 0.6, er: 0.8 }); for (let i = S.n(4); i > 0; i--) A({ c: PF, at: add3(p, S.round(r(TAU), r(R * 0.7), 0.05)), v: [0, r(0.9, 1.6), 0], wait: r(0.1, 0.8), s: [0.15, 0.8], w: 0.75, life: 0.7, d: "#b9bd9c", l: "#fbfde6", a: 0.45, rot: r(TAU), er: 0.95, out: 0.3 }); },
    line(b, dt) {
      if (b.first) { band(b, { w: 0.34 * b.k, d: "#98a100", l: "#fbff94", wob: 0.05, waves: 3, a: 1, run: 7 }); band(b, { w: 0.8 * b.k, glow: 1, d: "#2c3000", l: "#6d7410", a: 0.4 }); }
      strew(b, 11, dt, p => acid.bit(some(p, 0.1), add3(sc(b.dir, 5), [r(-1.2, 1.2), r(0, 1.8), r(-1.2, 1.2)]), 0.8));
      strew(b, 4, dt, p => acid.fume(p, 0.75));
    },
  };

  /* ---------------------------------------------------------------- holy: comes down from above as light */
  const holy = {
    lamp: ["#ffe6a8", 15], speed: 13, arc: 0.03,
    bit(p, v, k) { A({ c: "glint", glow: 1, at: p, v: sc(v, 0.55), s: [0.42 * k, 0.16 * k], life: r(0.4, 0.8), d: "#c98a22", l: "#fff4cf", drag: 1.8, g: -0.3, er: 0, out: 0.4 }); },
    soft(p, v, k) { A({ c: "dot", glow: 1, at: p, v, s: [0.6 * k, 1.2 * k], life: 0.5, d: "#5a3c0c", l: "#d9a94e", a: 0.5, er: 0 }); },
    beamDown(p, k, wait, life) {
      A({ c: "ray", up: 1, at: p, s: 3.1 * k, w: 0.42, wait, life, d: "#e3b04c", l: "#fff8dc", a: 0.62, in: 0.12, out: 0.4, er: 0.6 });
      A({ c: "ray", glow: 1, up: 1, at: p, s: 3.3 * k, w: 0.55, wait, life, d: "#5c3d0a", l: "#d8a748", a: 0.6, in: 0.12, out: 0.4, er: 0.5 });
    },
    head(h, dt) {
      const k = h.k;
      if (h.first) { A({ c: "dot", on: h, s: 0.85 * k, life: 3, d: "#f0bf55", l: "#fffdf0", in: 0.02, out: 0.97, er: 0 }); A({ c: "glint", glow: 1, on: h, s: 1.9 * k, life: 3, d: "#c98a22", l: "#fff4cf", a: 0.95, in: 0.02, out: 0.97, er: 0 }); A({ c: "dot", glow: 1, on: h, s: 1.7 * k, life: 3, d: "#6b480e", l: "#e6b656", a: 0.5, in: 0.02, out: 0.97, er: 0 }); }
      if (h.first && h.v) { const pts = [h.p.slice(), h.p.slice()]; S.ribbon({ pts, w: f => 0.42 * k * f, c: "beam", d: "#eebb52", l: "#fffbe6", a: 0.75, life: 3, in: 0.01, out: 0.97, ends: 0.1, er: 0, f: q => { if (h.dead) { q.dead = true; return; } pts.push(h.p.slice()); if (pts.length > 14) pts.shift(); } }); }
      for (let i = every(h.v ? 34 : 9, dt); i > 0; i--) holy.bit(some(wake(h), 0.2 * k), [r(-0.5, 0.5), r(-1, 0.4), r(-0.5, 0.5)], 0.85 * Math.max(0.6, k));
    },
    tall(p, k, w = 0) {
      A({ c: "ray", up: 1, at: p, s: r(2.3, 3) * k, w: 0.3, wait: w, life: r(0.6, 0.85), d: "#dba03a", l: "#fff3cf", a: 0.5, in: 0.12, out: 0.4, er: 0.7 });
      A({ c: "dot", glow: 1, flat: 1, at: add3(p, UP, 0.03), wait: w, s: [0.5 * k, 1.1 * k], life: 0.8, d: "#3c2806", l: "#b98a38", a: 0.45, er: 0 });
      for (let i = S.n(3); i > 0; i--) A({ c: "glint", glow: 1, at: add3(p, S.round(r(TAU), r(0.4) * k, r(0.8, 2.2) * k)), v: [0, -r(0.5, 1.4), 0], wait: w + r(0.2), s: [0.36, 0.15], life: r(0.45, 0.8), d: "#c98a22", l: "#fff4cf", er: 0 });
    },
    hit(p, dir, k) {
      const g = [p[0], S.ground(p[0], p[2]) + 0.02, p[2]];
      holy.beamDown(g, 1.05 * Math.max(0.75, k), 0, 0.62);
      A({ c: "glint", glow: 1, at: p, s: [2.3 * k, 1.1 * k], life: 0.42, d: "#d0932a", l: "#fffbe4", in: 0.05, out: 0.25, er: 0 });
      A({ c: "ring", flat: 1, at: add3(g, UP, 0.02), s: [0.5 * k, 2.3 * k], life: 0.55, d: "#e3b04c", l: "#fffbe4", a: 0.9, er: 0.6, out: 0.35 });
      for (let i = S.n(11); i > 0; i--) holy.bit(add3(p, S.round(r(TAU), r(0.5) * k, r(-0.3, 1.2))), [r(-0.8, 0.8), r(-1.6, 0.3), r(-0.8, 0.8)], 1.05);
    },
    mark(p, R, t) { A({ c: "ring", flat: 1, at: add3(p, UP, 0.02), s: [R * 1.4, R * 2.1], grow: 0.3, life: t, d: "#d9a441", l: "#fff6d8", a: 0.85, er: 0.6 }); A({ c: "dot", glow: 1, flat: 1, at: add3(p, UP, 0.03), s: R * 2.2, life: t * 0.8, d: "#4a3008", l: "#c9963c", a: 0.65, er: 0 }); },
    line(b, dt) {
      if (b.first) { band(b, { w: 0.6 * b.k, d: "#dba03a", l: "#fff0c0", a: 0.72, run: 4 }); band(b, { w: 0.18 * b.k, d: "#ffeeb8", l: "#ffffff", run: 6, a: 0.8 }); band(b, { w: 1.3 * b.k, glow: 1, d: "#3c2806", l: "#8a6120", a: 0.45 }); }
      strew(b, 7, dt, p => holy.bit(some(p, 0.3), add3(sc(b.dir, 1.5), [0, -0.5, 0]), 0.9));
    },
  };

  /* ---------------------------------------------------------------- dark: pulls everything inward */
  const inward = (p, R, k, wait = 0, o = {}) => {
    const a0 = r(TAU), y0 = r(-0.5, 0.6) * R, life = o.life ?? r(0.35, 0.6), quick = o.quick ?? 5;
    const pts = [], n = 9, f = q => { const u = Math.min(1, Math.max(0, q.t / life)); for (let i = 0; i <= n; i++) { const e = Math.max(0, 1 - u * 1.15 - (i / n) * 0.25), g = R * e, a = a0 + (1 - e) * quick; pts[n - i] = [p[0] + Math.cos(a) * g, p[1] + y0 * e, p[2] + Math.sin(a) * g]; } };
    f({ t: 0 });
    return S.ribbon({ pts, c: "beam", w: u => 0.2 * k * Math.sin(Math.PI * Math.min(1, u * 0.9 + 0.1)), d: o.d || "#0d0716", l: o.l || "#5a3888", a: 0.95, life, in: 0.2, out: 0.7, er: 0.4, ends: 0.25, f });
  };
  const dark = {
    lamp: ["#7a4fc0", 5], speed: 10, arc: 0.04, in: 1, inward,
    bit(p, v, k) { A({ c: PF, at: p, v, s: [0.4 * k, 0.12 * k], life: r(0.35, 0.65), d: "#08040f", l: "#4b2f72", a: 0.9, rot: r(TAU), spin: r(-3, 3), drag: 2.5, out: 0.5, er: 0.7 }); },
    soft(p, v, k) { A({ c: PF, at: p, v, s: [1.1 * k, 0.45 * k], life: r(0.5, 0.8), d: "#07040d", l: "#3b2559", a: 0.62, rot: r(TAU), spin: r(-1, 1), drag: 1.5, in: 0.25, out: 0.45, er: 0.8 }); },
    head(h, dt) {
      const k = h.k;
      if (h.first) { A({ c: "dot", on: h, s: 1.7 * k, life: 3, d: "#1b0f2e", l: "#0b0614", a: 0.75, in: 0.02, out: 0.97, er: 0 }); A({ c: "swirl", on: h, s: 1.35 * k, life: 3, d: "#1a0d2c", l: "#8e63c6", a: 0.95, spin: 13, in: 0.02, out: 0.97, er: 0 }); A({ c: "orb", on: h, s: 0.62 * k, life: 3, d: "#030107", l: "#1d1130", in: 0.02, out: 0.97, er: 0 }); A({ c: "ring", glow: 1, on: h, s: 0.55 * k, life: 3, d: "#4b2a86", l: "#a57be0", a: 0.8, in: 0.02, out: 0.97, er: 0 }); }
      for (let i = every(h.v ? 45 : 16, dt); i > 0; i--) { const o = S.dir(), q = add3(h.p, o, 0.85 * k); A({ c: WS, at: q, dir: unit(sc(o, -1)), s: [0.6 * k, 0.2 * k], w: 0.5, life: 0.3, d: "#08040f", l: "#7a52ad", a: 0.9, in: 0.2, er: 0.5, f: s => { s.p = add3(h.p, o, 0.85 * k * Math.max(0, 1 - s.t / 0.27)); } }); }
      if (h.v) for (let i = every(30, dt); i > 0; i--) dark.bit(some(wake(h), 0.15 * k), [0, 0, 0], 1 * k);
    },
    tall(p, k, w = 0) {
      A({ c: TD, up: 1, at: p, s: [0.2 * k, 1.75 * k], w: r(0.6, 0.85), grow: 0.4, wait: w, life: r(0.75, 1), d: "#07030e", l: "#7449a8", a: 0.97, in: 0.1, out: 0.6, er: 0.95 });
      A({ c: "dot", flat: 1, at: add3(p, UP, 0.02), wait: w, s: [1.6 * k, 0.5 * k], life: 1, d: "#0d0618", l: "#07030e", a: 0.85, er: 0.2 });
      for (let i = S.n(2); i > 0; i--) A({ c: PF, at: add3(p, S.round(r(TAU), 0.5 * k, 0.2)), v: [0, r(0.4, 1.1), 0], wait: w, s: [0.6 * k, 0.15], life: r(0.5, 0.9), d: "#07040d", l: "#3b2559", a: 0.7, rot: r(TAU), er: 0.8 });
    },
    hit(p, dir, k) {
      for (let i = S.n(10); i > 0; i--) inward(p, r(0.8, 1.35) * k, 1.15 * k, 0, { life: r(0.35, 0.62) });
      A({ c: "dot", at: p, s: [1.9 * k, 0.4 * k], life: 0.55, d: "#22123c", l: "#050209", a: 0.92, in: 0.15, out: 0.65, er: 0 });
      A({ c: "swirl", at: p, s: [1.9 * k, 0.3 * k], life: 0.55, d: "#1a0d2c", l: "#7d55b4", spin: 12, in: 0.12, out: 0.7, er: 0.2 });
      A({ c: "ring", glow: 1, at: p, s: [2 * k, 0.15 * k], life: 0.5, d: "#2a1558", l: "#7a50c0", a: 0.5, in: 0.15, out: 0.8, er: 0 });
    },
    mark(p, R, t) { A({ c: "swirl", flat: 1, at: add3(p, UP, 0.03), s: [R * 2.4, R * 0.9], life: t, spin: 5, d: "#0a0514", l: "#6d46a0", a: 0.8, in: 0.12, out: 0.5, er: 0.8 }); A({ c: "dot", flat: 1, at: add3(p, UP, 0.02), s: [R * 2.8, R * 1.4], life: t, d: "#160b28", l: "#040108", a: 0.8, er: 0.3 }); },
    line(b, dt) {
      if (b.first) { band(b, { w: 0.55 * b.k, d: "#04020a", l: "#38205c", wob: 0.05, a: 0.96, run: -4 }); band(b, { w: 0.5 * b.k, c: "braid", d: "#3a2163", l: "#b58be8", wob: 0.05, a: 0.8, run: -4, tile: 1 }); band(b, { w: 1.3 * b.k, d: "#140a26", l: "#0a0514", a: 0.45, run: -2 }); }
      strew(b, 7, dt, p => { const o = S.dir(); A({ c: WS, at: add3(p, o, 0.6), dir: unit(sc(o, -1)), s: [0.5, 0.2], w: 0.5, life: 0.28, d: "#08040f", l: "#7a52ad", in: 0.2, er: 0.5, f: s => { s.p = add3(p, o, 0.6 * Math.max(0, 1 - s.t / 0.26)); } }); });
    },
  };

  /* ---------------------------------------------------------------- mind: nothing flies, the air ripples */
  const ringAt = (p, s0, s1, life, o = {}) => A({ c: o.c || "ripple", disc: o.flat ? 0 : o.dir ? 1 : 0, flat: o.flat, dir: o.dir, at: p, v: o.v, s: [s0, s1], wait: o.wait, life, d: o.d || "#a83c92", l: o.l || "#fbc4e8", a: o.a ?? 0.85, spin: o.spin ?? r(-1.5, 1.5), rot: r(TAU), in: o.in ?? 0.15, out: o.out ?? 0.35, er: o.er ?? 0.35, glow: o.glow });
  const mind = {
    lamp: ["#f0a6e0", 6], speed: 12, arc: 0.02,
    path: (u, h) => [Math.sin(u * TAU * 1.5) * 0.12, Math.sin(u * TAU * 2) * 0.1],
    bit(p, v, k) { A({ c: "ring", at: p, v: sc(v, 0.35), s: [0.1 * k, 0.45 * k], life: r(0.35, 0.65), d: "#a9489a", l: "#f9bde4", a: 0.85, drag: 1.5, er: 0.3 }); },
    soft(p, v, k) { ringAt(p, 0.3 * k, 1.3 * k, 0.6, { a: 0.6, v }); },
    head(h, dt) {
      const k = h.k;
      if (h.first) { A({ c: "orb", on: h, s: 0.42 * k, life: 3, d: "#a03c94", l: "#ffe4f7", in: 0.02, out: 0.97, er: 0, spin: 3 }); A({ c: "ripple", on: h, s: 1.15 * k, life: 3, d: "#a83c92", l: "#fbc4e8", a: 0.95, spin: 4, in: 0.02, out: 0.97, er: 0 }); A({ c: "dot", glow: 1, on: h, s: 1.5 * k, life: 3, d: "#3f123a", l: "#c25cae", a: 0.5, in: 0.02, out: 0.97, er: 0 }); }
      h.beat = (h.beat ?? 0) - dt;
      if (h.beat <= 0) { h.beat = h.v ? 0.05 : 0.2; ringAt(h.p, 0.35 * k, 1.35 * k, 0.45, { a: 0.8 }); }
    },
    tall(p, k, w = 0) {
      for (let i = 0; i < 4; i++) ringAt(add3(p, UP, 0.05), 0.35 * k, (1.35 - i * 0.12) * k, 0.8, { flat: 1, v: [0, 0.75 + i * 0.5, 0], wait: w + i * 0.09, a: 0.85 });
      if (S.n(0.6)) A({ c: "dot", glow: 1, at: add3(p, UP, 0.7 * k), wait: w, s: [0.5 * k, 1.6 * k], life: 0.6, d: "#3f123a", l: "#c25cae", a: 0.45, er: 0 });
    },
    hit(p, dir, k) {
      const q = add3(p, UP, 0.35);
      for (let i = 0; i < 4; i++) ringAt(q, 0.25 * k, (1.15 + i * 0.4) * k, 0.62, { wait: i * 0.085, a: 0.95 });
      A({ c: "dot", glow: 1, at: q, s: [0.6 * k, 1.9 * k], life: 0.55, d: "#4a1744", l: "#d873c4", a: 0.6, er: 0 });
      for (let i = S.n(5); i > 0; i--) mind.bit(some(q, 0.45 * k), sc(S.dir(), 1.6), 0.9);
    },
    spread(g, R, quick) {
      for (let i = 0; i < 6; i++) ringAt(add3(g, UP, 0.05 + i * 0.012), R * 0.3, R * (2.3 - i * 0.12), 0.75, { flat: 1, wait: i * 0.1, a: 0.95 });
      for (let i = S.n(9); i > 0; i--) { const q = add3(g, S.round(r(TAU), r(0.3, 0.95) * R, r(0.2, 1.1))); ringAt(q, 0.15, r(0.6, 1), 0.6, { wait: r(0.3), a: 0.8 }); }
      A({ c: "dot", glow: 1, flat: 1, at: add3(g, UP, 0.04), s: [R, R * 2.6], life: 0.8, d: "#3f123a", l: "#a24a92", a: 0.5, er: 0 });
    },
    swell(p, flat, wide, u) { ringAt(add3(p, UP, 0.05), wide * 0.7, wide * 2, 0.6, { flat: 1, a: 0.9 }); ringAt(add3(add3(p, UP, r(0.5, 1)), [-flat[2], 0, flat[0]], r(-0.7, 0.7) * wide), 0.3, 0.95, 0.5, { a: 0.8 }); },
    mark(p, R, t) { for (let i = 0; i < 3; i++) ringAt(add3(p, UP, 0.03), R * 0.5, R * 2.3, Math.min(1, t), { flat: 1, wait: i * 0.16, a: 0.75 }); },
    line(b, dt) {
      if (b.first) { b.next = 0; band(b, { w: 0.26 * b.k, d: "#b04fa2", l: "#ffe6f8", wob: 0.13, waves: 3.2, quick: 16, a: 0.9, run: 3 }); band(b, { w: 0.2 * b.k, d: "#7c4fb8", l: "#e8d4ff", wob: 0.13, waves: 3.2, quick: 16, ph: Math.PI, a: 0.8, run: 3 }); band(b, { w: 1.2 * b.k, glow: 1, d: "#2f0e2c", l: "#7c3470", a: 0.4 }); }
      if (b.t >= b.next) { b.next = b.t + 0.085; ringAt(b.a, 0.3, 1.05, 0.55, { v: sc(b.dir, b.len / 0.55), dir: b.dir, a: 0.8, in: 0.1, out: 0.6 }); }
    },
  };

  /* ---------------------------------------------------------------- force: clear, hard, one clean shock */
  const force = {
    lamp: ["#dce9ff", 7], speed: 19, arc: 0,
    bit(p, v, k) { A({ c: GL, at: p, v, s: 0.36 * k, life: r(0.35, 0.6), d: "#4f82c4", l: "#ffffff", a: 0.9, rot: r(TAU), spin: r(-9, 9), g: 4, drag: 1, out: 0.55, er: 0.2 }); },
    soft(p, v, k) { A({ c: "shock", at: p, v, s: [0.3 * k, 1.2 * k], life: 0.3, d: "#5d8fd0", l: "#ffffff", a: 0.5, er: 0.3 }); },
    wall(h, k, back, a) { A({ c: "front", on: h, dir: h.dir, off: sc(h.dir, -back * k), s: 1.05 * k, w: 1.35, life: 3, d: "#4f82c4", l: "#ffffff", a, in: 0.02, out: 0.97, er: 0 }); },
    head(h, dt) {
      const k = h.k;
      if (h.first && h.v) { force.wall(h, k, 0, 1); force.wall(h, 0.85 * k, 0.4, 0.7); force.wall(h, 0.7 * k, 0.85, 0.45); A({ c: "shell", on: h, off: sc(h.dir, -0.2 * k), s: 0.8 * k, life: 3, d: "#4f82c4", l: "#ffffff", a: 0.8, in: 0.02, out: 0.97, er: 0 }); }
      if (h.first && !h.v) { A({ c: "shell", on: h, s: 0.95 * k, life: 3, d: "#4f82c4", l: "#ffffff", a: 0.95, in: 0.02, out: 0.97, er: 0 }); A({ c: "dot", glow: 1, on: h, s: 1 * k, life: 3, d: "#16263e", l: "#7fa3d2", a: 0.5, in: 0.02, out: 0.97, er: 0 }); }
      h.beat = (h.beat ?? 0) - dt;
      if (h.v && h.beat <= 0) { h.beat = 0.05; A({ c: "ring", disc: 1, dir: h.dir, at: h.p, s: [0.5 * k, 1.15 * k], life: 0.3, d: "#5d8fd0", l: "#ffffff", a: 0.75, er: 0.3 }); }
    },
    tall(p, k, w = 0) {
      A({ c: "shock", flat: 1, at: add3(p, UP, 0.03), wait: w, s: [0.4 * k, 1.9 * k], life: 0.4, d: "#5d8fd0", l: "#ffffff", a: 0.8, er: 0.3 });
      for (let i = 0; i < 2; i++) A({ c: "ring", flat: 1, at: add3(p, UP, 0.1), v: [0, 2.8 - i, 0], wait: w + i * 0.07, s: [0.9 * k, 1.2 * k], life: 0.5, d: "#5d8fd0", l: "#ffffff", a: 0.95, drag: 2, er: 0.3 });
      for (let i = S.n(3); i > 0; i--) A({ c: GL, at: add3(p, S.round(r(TAU), 0.3 * k, 0.1)), v: [r(-1, 1), r(2.2, 4), r(-1, 1)], wait: w, g: 6, s: 0.36, life: r(0.45, 0.75), d: "#4f82c4", l: "#ffffff", rot: r(TAU), spin: r(-9, 9), er: 0.2 });
    },
    hit(p, dir, k) {
      A({ c: "ring", at: p, s: [0.4 * k, 2.3 * k], life: 0.34, d: "#5d8fd0", l: "#ffffff", a: 1, in: 0.03, out: 0.3, er: 0.2 });
      A({ c: "shock", at: p, s: [0.3 * k, 1.8 * k], life: 0.28, d: "#4f82c4", l: "#ffffff", a: 0.75, in: 0.03, out: 0.3, er: 0.2 });
      for (let i = 0; i < 6; i++) { const a = (i + r(0.6)) * TAU / 6, o = S.round(a, 0.25 * k, r(-0.1, 0.2)); A({ c: GL, at: add3(p, o), dir: unit(o), v: sc(o, 9), s: [0.35 * k, 0.75 * k], w: 0.8, life: 0.36, d: "#4f82c4", l: "#ffffff", drag: 4, in: 0.04, out: 0.45, er: 0.5 }); }
      spray(10, dir, 5.4 * k, 1.2, v => force.bit(p, v, 1.05));
    },
    chips(p, n, k) { for (let i = S.n(n); i > 0; i--) A({ c: GL, at: add3(p, UP, 0.1), v: [r(-1, 1), r(2, 4.4), r(-1, 1)], g: 6, s: 0.42 * k, life: r(0.45, 0.8), d: "#4f82c4", l: "#ffffff", rot: r(TAU), spin: r(-9, 9), er: 0.2 }); },
    spread(g, R, quick) {
      for (let i = 0; i < 2; i++) A({ c: i ? "shock" : "ring", flat: 1, at: add3(g, UP, 0.06 + i * 0.02), s: [R * 0.3, R * 2.4], wait: i * 0.04, life: quick + 0.3, d: "#4f82c4", l: "#ffffff", a: i ? 0.55 : 1, in: 0.04, out: 0.45, er: 0.4 });
      A({ c: "shell", at: add3(g, UP, 0.5), s: [R * 0.5, R * 2], life: quick + 0.2, d: "#4f82c4", l: "#ffffff", a: 0.6, in: 0.05, out: 0.3, er: 0.8 });
      for (let i = 0; i < 12; i++) { const a = i * TAU / 12 + r(0.4), o = S.round(a, 1); A({ c: GL, wait: 0.4 * quick, at: add3(add3(g, o, R * 0.5), UP, 0.25), dir: unit([o[0], 0.35, o[2]]), v: [o[0] * R * 2.4, 1.6, o[2] * R * 2.4], drag: 3, g: 3, s: [0.35, 0.75], w: 0.8, life: r(0.4, 0.6), d: "#4f82c4", l: "#ffffff", out: 0.5, er: 0.4 }); }
      for (let i = S.n(12); i > 0; i--) { const o = S.round(r(TAU), 1); A({ c: PF, at: add3(add3(g, o, R * 0.6), UP, 0.1), v: [o[0] * R * 1.6, 0.5, o[2] * R * 1.6], drag: 2.4, wait: 0.5 * quick, s: [0.3, 0.9], life: 0.6, d: "#6b6258", l: "#cfc6b8", a: 0.4, rot: r(TAU), er: 0.9, out: 0.3, lit: 1 }); }
    },
    swell(p, flat, wide, u) {
      const rot = Math.atan2(-flat[0], -flat[2]), v = sc(flat, 3);
      A({ c: "front", flat: 1, at: add3(p, UP, 0.07), v, rot, s: wide * 1.7, w: 1.2, life: 0.26, d: "#4f82c4", l: "#ffffff", a: 0.8, er: 0.5, out: 0.35 });
      force.chips(add3(p, [-flat[2], 0, flat[0]], r(-0.8, 0.8) * wide), 2, 0.9);
    },
    mark(p, R, t) { A({ c: "ring", flat: 1, at: add3(p, UP, 0.03), s: [R * 0.6, R * 2.4], life: Math.min(0.5, t), d: "#5d8fd0", l: "#ffffff", a: 0.9, er: 0.2 }); A({ c: "cracks", flat: 1, at: add3(p, UP, 0.02), s: R * 1.7, life: t, d: "#2a3240", l: "#d5e2f4", a: 0.6, rot: r(TAU), er: 0.9, out: 0.4 }); },
    line(b, dt) {
      if (b.first) { b.next = 0; band(b, { w: 0.66 * b.k, d: "#4f82c4", l: "#f4f9ff", a: 0.42, run: 9 }); band(b, { w: 0.12 * b.k, d: "#f0f6ff", l: "#ffffff", run: 9 }); }
      if (b.t >= b.next) { b.next = b.t + 0.07; A({ c: "ring", disc: 1, dir: b.dir, at: b.a, v: sc(b.dir, b.len / 0.3), s: [0.5, 1.1], life: 0.3, d: "#5d8fd0", l: "#ffffff", a: 0.95, er: 0, out: 0.8 }); A({ c: "front", dir: b.dir, at: b.a, v: sc(b.dir, b.len / 0.3), s: 0.7, w: 1.3, life: 0.3, d: "#4f82c4", l: "#ffffff", a: 0.7, er: 0, out: 0.8 }); }
    },
  };

  /* ---------------------------------------------------------------- nature: grows where it goes */
  const petals = ["#c25580", "#f6c3d4"], greens = ["#23481a", "#97b84e"];
  const nature = {
    lamp: ["#c9e88a", 4], speed: 11, arc: 0.07,
    bit(p, v, k) { if (r() < 0.65) A({ c: LF, at: p, v, s: 0.32 * k, w: 0.95, life: r(0.6, 1), d: greens[0], l: greens[1], rot: r(TAU), spin: r(-6, 6), g: 2.4, drag: 1.4, out: 0.7, er: 0.2 }); else A({ c: "petal", at: p, v, s: 0.24 * k, life: r(0.6, 1), d: petals[0], l: petals[1], rot: r(TAU), spin: r(-5, 5), g: 1.6, drag: 1.5, out: 0.7, er: 0.2 }); },
    soft(p, v, k) { A({ c: "dot", glow: 1, at: p, v, s: [0.3 * k, 0.9 * k], life: 0.6, d: "#1f3a08", l: "#8fb53a", a: 0.5, er: 0 }); },
    head(h, dt) {
      const k = h.k;
      if (h.first) for (let i = 0; i < 7; i++) { const a = i * TAU / 7; A({ c: LF, on: h, off: sc([Math.cos(a) * 0.2, Math.sin(a * 2) * 0.12, Math.sin(a) * 0.2], k), s: 0.52 * k, w: 0.95, rot: a, life: 3, d: greens[0], l: greens[1], spin: 9, in: 0.02, out: 0.97, er: 0 }); }
      if (h.first) { A({ c: "petal", on: h, s: 0.5 * k, life: 3, d: petals[0], l: petals[1], spin: -7, in: 0.02, out: 0.97, er: 0 }); A({ c: "dot", glow: 1, on: h, s: 1.3 * k, life: 3, d: "#1f3a08", l: "#7d9a3a", a: 0.3, in: 0.02, out: 0.97, er: 0 }); }
      if (h.first && h.v) for (let i = 0; i < 2; i++) { const pts = []; S.ribbon({ pts, w: f => 0.14 * k * (0.3 + 0.7 * f), c: "beam", d: "#24480f", l: "#86a844", a: 1, life: 3, in: 0.01, out: 0.97, ends: 0.08, er: 0, f: q => { if (h.dead) { if (!q.over) { q.over = 1; q.life = q.t + 0.45; q.out = q.t / q.life; } return; } const a = i * Math.PI + h.t * 15; pts.push([h.p[0] - h.dir[2] * Math.cos(a) * 0.24 * k, h.p[1] + Math.sin(a) * 0.24 * k, h.p[2] + h.dir[0] * Math.cos(a) * 0.24 * k]); if (pts.length > 26) pts.shift(); } }); }
      for (let i = every(h.v ? 30 : 7, dt); i > 0; i--) nature.bit(some(wake(h), 0.25 * k), [r(-0.7, 0.7), r(-0.3, 0.7), r(-0.7, 0.7)], 0.85 * Math.max(0.6, k));
    },
    tall(p, k, w = 0) {
      A({ c: VN, up: 1, at: p, s: [0.1 * k, 1.75 * k], w: r(0.85, 1.05), grow: 0.42, wait: w, life: r(0.95, 1.2), d: "#234c12", l: "#9aba50", in: 0.05, out: 0.72, er: 0.95 });
      A({ c: "grass", up: 1, at: add3(p, S.round(r(TAU), 0.2 * k)), s: [0.1, 0.62 * k], w: 1.1, grow: 0.3, wait: w, life: 1.1, d: "#2c5a1c", l: "#a9c25c", in: 0.05, out: 0.7, er: 0.9 });
      if (r() < 0.75) A({ c: "flower", up: 1, at: add3(p, S.round(r(TAU), 0.42 * k)), s: [0.08, 0.72 * k], w: 0.85, grow: 0.35, wait: w + 0.12, life: 1, d: "#8a3f66", l: "#f7cbd9", in: 0.05, out: 0.7, er: 0.9 });
      for (let i = S.n(1.4); i > 0; i--) A({ c: "petal", at: add3(p, UP, 0.6 * k), v: [r(-1, 1), r(0.6, 1.8), r(-1, 1)], wait: w + 0.2, s: 0.22, life: 0.8, d: petals[0], l: petals[1], spin: r(-5, 5), g: 1.6, er: 0.2 });
    },
    hit(p, dir, k) {
      for (let i = 0; i < 6; i++) { const a = (i + r(0.5)) * TAU / 6, o = unit([Math.cos(a), r(0.1, 0.8), Math.sin(a)]); A({ c: VN, at: add3(p, o, 0.42 * k), dir: o, v: sc(o, 0.5), s: [0.15 * k, 1 * k], w: 0.9, grow: 0.4, life: r(0.55, 0.8), d: "#234c12", l: "#9aba50", in: 0.05, out: 0.6, er: 0.95 }); }
      A({ c: "petal", at: p, s: [0.2 * k, 0.9 * k], grow: 0.4, life: 0.6, d: petals[0], l: petals[1], spin: 2, in: 0.05, out: 0.5, er: 0.8 });
      spray(12, dir, 3.2 * k, 1, v => nature.bit(p, v, 1.05));
      nature.tall([p[0], S.ground(p[0], p[2]), p[2]], 0.62 * k, 0.05);
    },
    mark(p, R, t) { for (let i = S.n(6); i > 0; i--) { const o = S.round(r(TAU), r(0.35, 1) * R); A({ c: r() < 0.6 ? "grass" : "flower", up: 1, at: add3(p, o), s: [0.05, r(0.4, 0.62)], w: 1, grow: 0.25, wait: r(0.2), life: Math.max(0.4, t - 0.2), d: "#2c5a1c", l: "#cfe07c", in: 0.05, out: 0.65, er: 0.9 }); } },
    line(b, dt) {
      if (b.first) { for (let i = 0; i < 2; i++) band(b, { w: 0.2 * b.k, d: "#24480f", l: "#94c44a", wob: 0.2, waves: 2.4, quick: 7, ph: i * Math.PI, a: 1, run: 1.5, ends: 0.04 }); band(b, { w: 0.9 * b.k, glow: 1, d: "#142806", l: "#587a22", a: 0.45 }); }
      strew(b, 9, dt, p => A({ c: LF, at: some(p, 0.26), dir: unit(add3(b.dir, S.dir(), 0.9)), s: [0.12, 0.42], w: 0.95, grow: 0.4, life: r(0.3, 0.5), d: greens[0], l: greens[1], er: 0.2, out: 0.7 }));
      strew(b, 2.5, dt, p => nature.bit(some(p, 0.25), [r(-1, 1), r(0, 1), r(-1, 1)], 0.8));
    },
  };

  /* ---------------------------------------------------------------- blood: red drops, a wet thread between them */
  const blood = {
    lamp: ["#c03038", 0], speed: 13, arc: 0.07,
    bit(p, v, k) { A({ c: "drop", at: p, v, along: 1, rot: Math.PI, s: 0.24 * k, w: 0.72, stretch: 0.07, life: r(0.5, 0.85), d: "#4a060b", l: "#d2262b", g: 9.5, in: 0.04, out: 0.8, er: 0.1, land: q => { if (r() < 0.6) A({ c: SPT, flat: 1, at: add3(q.p, UP, 0.01), s: [0.14, 0.38], grow: 0.2, life: 0.75, d: "#45060a", l: "#b01e24", a: 0.9, er: 0.6, rot: r(TAU) }); return false; } }); },
    soft(p, v, k) { A({ c: PF, at: p, v, s: [0.25 * k, 0.8 * k], life: 0.4, d: "#4a060b", l: "#b3252b", a: 0.42, rot: r(TAU), drag: 2, er: 0.9 }); },
    head(h, dt) {
      const k = h.k;
      if (h.first) for (let i = 0; i < 5; i++) A({ c: "drop", on: h, dir: h.v ? sc(h.dir, -1) : UP, off: sc(add3(sc(h.dir, -0.2 * i), [r(-0.16, 0.16), r(-0.14, 0.14), r(-0.16, 0.16)]), h.v ? k : k * 0.8), s: (0.66 - 0.08 * i) * k, w: 0.72, life: 3, d: "#4f070c", l: "#d92a2f", in: 0.02, out: 0.97, er: 0 });
      if (h.first && h.v) { const pts = [h.p.slice(), h.p.slice()]; S.ribbon({ pts, w: f => 0.24 * k * f, c: "beam", d: "#5a080d", l: "#c9252b", a: 0.95, life: 3, in: 0.01, out: 0.97, ends: 0.12, er: 0, f: q => { if (h.dead) { q.dead = true; return; } pts.push(add3(h.p, S.dir(), 0.03)); if (pts.length > 12) pts.shift(); } }); }
      for (let i = every(h.v ? 48 : 12, dt); i > 0; i--) blood.bit(some(wake(h), 0.14 * k), add3(h.v ? sc(h.v, 0.5) : [0, 0.5, 0], S.dir(), 0.9), 0.75 * Math.max(0.6, k));
    },
    tall(p, k, w = 0) {
      A({ c: "crown", up: 1, at: p, s: [0.3 * k, 1.35 * k], w: r(0.5, 0.7), grow: 0.42, wait: w, life: r(0.5, 0.7), d: "#4a060b", l: "#d2262b", in: 0.08, out: 0.5, er: 0.95 });
      for (let i = S.n(4); i > 0; i--) A({ c: "drop", at: add3(p, UP, 0.35 * k), along: 1, rot: Math.PI, v: [r(-1.6, 1.6), r(2.6, 4.6), r(-1.6, 1.6)], wait: w, g: 9.5, s: 0.25, w: 0.72, life: 0.85, d: "#4a060b", l: "#d2262b", er: 0.1, out: 0.8, land: "die" });
      A({ c: SPT, flat: 1, at: add3(p, UP, 0.02), wait: w, s: [0.3 * k, 1.05 * k], grow: 0.25, life: 1, d: "#45060a", l: "#b01e24", a: 0.85, rot: r(TAU), er: 0.8 });
    },
    hit(p, dir, k) {
      A({ c: SPL, at: p, s: [0.4 * k, 1.4 * k], grow: 0.45, life: 0.32, d: "#4f070c", l: "#e03a3c", rot: r(TAU), in: 0.05, out: 0.4, er: 0.95 });
      A({ c: SPT, at: p, s: [0.3 * k, 0.85 * k], grow: 0.35, life: 0.4, d: "#4a060b", l: "#c9252b", rot: r(TAU), in: 0.05, out: 0.4, er: 0.95 });
      spray(18, dir, 4.6 * k, 1.6, v => blood.bit(p, v, 1.05));
      blood.soft(p, sc(dir, 1), 1.1 * k);
    },
    mark(p, R, t) { A({ c: SPT, flat: 1, at: add3(p, UP, 0.02), s: [R * 0.9, R * 2], grow: 0.2, life: t, d: "#3a0508", l: "#ab1d23", a: 0.85, rot: r(TAU), in: 0.05, out: 0.6, er: 0.8 }); },
    line(b, dt) {
      if (b.first) { band(b, { w: 0.34 * b.k, d: "#4f070c", l: "#cf282d", wob: 0.08, waves: 2, a: 1, run: 4.5 }); band(b, { w: 0.34 * b.k, c: "braid", d: "#7c0f14", l: "#ee5a55", wob: 0.08, waves: 2, a: 0.85, run: 5.5, tile: 0.8 }); }
      strew(b, 10, dt, p => blood.bit(some(p, 0.12), add3(sc(b.dir, 3.5), [r(-0.8, 0.8), r(-0.3, 1.2), r(-0.8, 0.8)]), 0.8));
    },
  };

  /* ---------------------------------------------------------------- sound: rings, one after another, in a beat */
  const sound = {
    lamp: ["#a9efe2", 3], speed: 15, arc: 0,
    note(p, s0, s1, life, o = {}) { ringAt(p, s0, s1, life, { c: S.pick(["ring", "arcs"]), d: "#1f7a78", l: "#d8fff4", spin: 0, er: 0.25, a: 0.95, ...o }); },
    bit(p, v, k) { A({ c: "arcs", at: p, v: sc(v, 0.5), s: [0.15 * k, 0.55 * k], life: r(0.3, 0.55), d: "#1f7a78", l: "#d8fff4", rot: r(TAU), drag: 1, er: 0.2 }); },
    soft(p, v, k) { sound.note(p, 0.3 * k, 1.2 * k, 0.4, { v }); },
    bow(p, dir, s0, s1, life, o = {}) { A({ c: "echo", at: p, dir, s: [s0, s1], w: 1.25, life, d: "#1f7a78", l: "#d8fff4", a: 0.95, in: 0.08, out: 0.4, er: 0.2, ...o }); },
    head(h, dt) {
      const k = h.k;
      h.beat = (h.beat ?? 0) - dt;
      if (h.v && h.beat <= 0) { h.beat = 0.05; h.n = (h.n ?? 0) + 1; const big = h.n % 3 === 1 ? 1.3 : 0.8; sound.bow(h.p, h.dir, 0.6 * k * big, 1.25 * k * big, 0.42, { v: sc(h.dir, 2) }); }
      if (!h.v && h.beat <= 0) { h.beat = 0.17; sound.note(h.p, 0.2 * k, 1.3 * k, 0.45, { c: "ring" }); }
      if (h.first && h.v) for (let i = 0; i < 3; i++) sound.bow(h.p, h.dir, (1.15 - i * 0.25) * k, (1.15 - i * 0.25) * k, 3, { on: h, off: sc(h.dir, -0.27 * i * k), in: 0.02, out: 0.97, er: 0, a: 1 - i * 0.12 });
    },
    tall(p, k, w = 0) { for (let i = 0; i < 4; i++) ringAt(add3(p, UP, 0.05 + i * 0.32 * k), 0.4 * k, (1.1 + (i % 2) * 0.4) * k, 0.42, { c: "ring", flat: 1, wait: w + i * 0.08, d: "#1f7a78", l: "#d8fff4", a: 0.95, er: 0.2, spin: 0 }); },
    hit(p, dir, k) {
      for (let i = 0; i < 5; i++) sound.note(p, 0.3 * k, (i % 2 ? 1.3 : 2.1) * k, 0.4, { c: i % 2 ? "arcs" : "ring", wait: i * 0.075, spin: 0 });
      const g = [p[0], S.ground(p[0], p[2]) + 0.04, p[2]];
      for (let i = 0; i < 2; i++) ringAt(g, 0.5 * k, 2.6 * k, 0.5, { c: "ring", flat: 1, wait: i * 0.15, d: "#1f7a78", l: "#d8fff4", a: 0.7, spin: 0 });
      for (let i = S.n(3); i > 0; i--) A({ c: PF, at: add3(g, S.round(r(TAU), 0.5 * k, 0.05)), v: [r(-1.4, 1.4), 0.4, r(-1.4, 1.4)], s: [0.2, 0.6], life: 0.5, d: "#5d5348", l: "#b8ab98", a: 0.4, rot: r(TAU), drag: 2, er: 0.9, lit: 1 });
    },
    spread(g, R, quick) {
      for (let i = 0; i < 6; i++) ringAt(add3(g, UP, 0.05 + 0.01 * i), R * 0.2, R * (i % 3 ? 1.9 : 2.5), 0.46, { c: i % 3 === 2 ? "arcs" : "ring", flat: 1, wait: i * 0.085, d: "#1f7a78", l: "#d8fff4", a: i % 3 ? 0.65 : 1, spin: 0, out: 0.45, er: 0.2 });
      for (let i = 0; i < 9; i++) { const o = S.round(i * TAU / 9 + r(0.3), 1); sound.bow(add3(add3(g, o, R * 0.35), UP, 0.5), o, 0.45, 1.05, 0.42, { v: sc(o, R * 1.7), wait: (i % 3) * 0.1 }); }
    },
    swell(p, flat, wide, u) { const v = sc(flat, 2.5); A({ c: "echo", flat: 1, at: add3(p, UP, 0.06), v, rot: Math.atan2(-flat[0], -flat[2]), s: [wide * 1.3, wide * 1.9], w: 1.25, life: 0.42, d: "#1f7a78", l: "#d8fff4", a: 1, in: 0.08, out: 0.4, er: 0.2 }); sound.bow(add3(p, UP, 0.8), flat, 0.7, 1.2, 0.35, { v, a: 0.75 }); },
    mark(p, R, t) { for (let i = 0; i < 4; i++) ringAt(add3(p, UP, 0.03), R * 0.3, R * (i % 2 ? 1.9 : 2.5), 0.5, { c: "ring", flat: 1, wait: i * 0.13, d: "#1f7a78", l: "#d8fff4", a: 0.85, spin: 0 }); },
    line(b) {
      if (b.first) { b.next = 0; b.n = 0; band(b, { w: 0.14 * b.k, d: "#2f8f8a", l: "#e6fff8", wob: 0.16, waves: 7, quick: 34, a: 0.9 }); }
      if (b.t >= b.next) { b.next = b.t + 0.075; const big = b.n++ % 4 === 0; sound.bow(b.a, b.dir, 0.3, big ? 1.6 : 1, 0.42, { v: sc(b.dir, b.len / 0.42), er: 0.1, out: 0.7 }); }
    },
  };

  const EL = { fire, ice, water, lightning, earth, wind, poison, acid, holy, dark, mind, force, nature, blood, sound };
  for (const k in EL) EL[k].name = k;
  return EL;
}

export const ELEMENTS = ["fire", "ice", "water", "lightning", "earth", "wind", "poison", "acid", "holy", "dark", "mind", "force", "nature", "blood", "sound"];
