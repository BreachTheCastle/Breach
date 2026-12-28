/* Walls, door frames and corner stones for the look (see ground.js).

   Every wall of the map is a line between two points.  Here each line becomes
   thick stone with a foot, a cap and a worn top, cut into short pieces whose
   corners are pushed about a little, so no edge is straight.  Where lines meet
   at an angle, or end, a corner stone stands, which is why any angle fits.
   The picture of the stone is laid on by where a point is in the world.

   Walls have two heights.  From above they are cut low, so one sees into the rooms.
   For a low camera those behind what it looks at rise to their full height, crown
   and all, and those in its way sink.  Every point knows how far it moves for that
   (aRise); how far each wall has risen stands in a small picture (rising, at the end). */

import * as WG from "../vendor/three.webgpu.js";
import { texture, attribute, uniform, uniformArray, select, max, min, dot, exp, sin, uv, time, normalize, positionLocal, cameraPosition, vec2, vec3, float, int, mix, smoothstep, abs, fract, positionWorld, normalWorld, transformNormalToView, varying, bool, Fn } from "../vendor/three.tsl.js";
import { sight, sightAt } from "./light.js";

const hash = (x, y, z = 0) => { let n = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483629); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
/* a small push that is the same for every piece that shares the point */
const nudge = (x, y, z, k) => hash(Math.round(x * 400) + k * 7919, Math.round(y * 400), Math.round(z * 400)) - 0.5;

class Shape {
  constructor() { this.p = []; this.n = []; this.t = []; this.u = []; this.m = []; this.id = 0; }
  /* how a point moves when its wall rises: up by its fourth number, sideways by its fifth and sixth */
  move(a) { this.m.push(a[4] || 0, a[3] || 0, a[5] || 0, this.id); }
  /* one corner with its own direction: for round things. u is how far round it lies */
  raw(p, n, tx, tz, top, base, u) { this.m.push(0, p[5] || 0, 0, this.id); this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.t.push(tx, tz, top, base); this.u.push(u - (p[0] * tx + p[2] * tz)); }
  /* a, b, c, d go round the face; tx, tz say which way the stone courses run; top is 1 on faces that look up */
  quad(a, b, c, d, tx, tz, top, base) { this.tri(a, b, c, tx, tz, top, base); this.tri(a, c, d, tx, tz, top, base); }
  tri(a, b, c, tx, tz, top, base) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    this.move(a); this.move(b); this.move(c);
    for (let i = 0; i < 3; i++) { this.n.push(nx, ny, nz); this.t.push(tx, tz, top, base); this.u.push(0); }
  }
  done() {
    const g = new WG.BufferGeometry();
    g.setAttribute("position", new WG.Float32BufferAttribute(this.p, 3));
    g.setAttribute("normal", new WG.Float32BufferAttribute(this.n, 3));
    g.setAttribute("aT", new WG.Float32BufferAttribute(this.t, 4));
    g.setAttribute("aRise", new WG.Float32BufferAttribute(this.m, 4));
    g.setAttribute("aU", new WG.Float32BufferAttribute(this.u, 1));
    return g;
  }
}

/* how much higher a wall stands for a low camera: five more courses of stone */
export const LIFT = 1.12;

/* the outline of half a wall, from the middle line outwards: [how far out, how high] */
const outline = (h, thick) => [[thick + 0.045, 0], [thick + 0.045, 0.185], [thick, 0.224], [thick + 0.006, h * 0.5], [thick, h - 0.08], [thick + 0.028, h - 0.062], [thick + 0.028, h - 0.008], [thick - 0.02, h + 0.026]];

/* noise along the ground, for things that come in runs */
const soft = (x, z) => { const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = hash(i, j, 77), b = hash(i + 1, j, 77), c = hash(i, j + 1, 77), d = hash(i + 1, j + 1, 77); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };

/* one straight run of wall from (ax, az) to (bx, bz), standing on y.  Here and there stones of the top course are
   gone (never on short pieces or low walls), and the crown is rough. */
function run(S, ax, az, bx, bz, y, h, thick = 0.14, closed = true, lift = 0) {
  const L = Math.hypot(bx - ax, bz - az); if (L < 0.01) return;
  const dx = (bx - ax) / L, dz = (bz - az) / L, nx = -dz, nz = dx, n = Math.max(1, Math.round(L / 0.26)), O = outline(h, thick), m = O.length;
  const lost = i => { if (L < 0.9 || h < 0.8) return 0; const t = (i + 0.5) / n * L, v = soft((ax + dx * t) * 1.15 + 3.3, (az + dz * t) * 1.15 + 8.1); return v > 0.8 ? 0.224 : v > 0.7 ? 0.07 + (v - 0.7) * 0.6 : 0; };
  const ring = (i, loss) => {
    const t = i / n * L, cx = ax + dx * t, cz = az + dz * t, jog = nudge(cx, y, cz, 1) * 0.02, chip = Math.max(0, nudge(cx, y, cz, 2) - 0.4) * 0.55, out = [];
    for (const s of [1, -1]) {
      const side = [];
      for (let k = 0; k < m; k++) {
        const o0 = loss && k >= 4 ? thick - (k - 4) * 0.013 : O[k][0], o1 = loss && k >= 4 ? h - loss - 0.034 + (k - 4) * 0.013 : O[k][1];
        const d = (o0 + jog * (k > 1 && k < 5 ? 1 : 0.4)) * s, yy = y + o1 - (k >= 5 ? chip * (k === 5 ? 0.5 : 1) : 0), px = cx + nx * d, pz = cz + nz * d;
        side.push([px + nudge(px, yy, pz, 3) * 0.016, yy + (k > 0 && k < 5 ? nudge(px, yy, pz, 4) * 0.02 : 0), pz + nudge(px, yy, pz, 5) * 0.016, k > 3 ? lift : k === 3 ? lift * 0.5 : 0]);
      }
      out.push(side);
    }
    /* the middle of the crown stands a little higher, unevenly */
    const p = out[0][m - 1], q = out[1][m - 1], k = y + loss;
    out.push([(p[0] + q[0]) / 2 + nudge(cx, k, cz, 13) * 0.05, Math.max(p[1], q[1]) + 0.012 + Math.abs(nudge(cx, k, cz, 14)) * (loss ? 0.1 : 0.05), (p[2] + q[2]) / 2 + nudge(cx, k, cz, 15) * 0.05, lift]);
    return out;
  };
  const cap = (r, flip, top = 0) => {
    for (let k = 0; k + 1 < m; k++) { const q = [r[0][k], r[0][k + 1], r[1][k + 1], r[1][k]]; if (flip) q.reverse(); S.quad(q[0], q[1], q[2], q[3], nx, nz, top, y); }
    const g = [r[0][m - 1], r[2], r[1][m - 1]]; if (flip) g.reverse(); S.tri(g[0], g[1], g[2], nx, nz, top, y);
  };
  let loss = lost(0), a = ring(0, loss);
  if (closed) cap(a, false);
  for (let i = 1; i <= n; i++) {
    const b = ring(i, loss), tk = loss ? 4 : 6;
    for (let k = 0; k + 1 < m; k++) {
      S.quad(a[0][k], b[0][k], b[0][k + 1], a[0][k + 1], dx, dz, k >= tk ? 1 : 0, y);
      S.quad(b[1][k], a[1][k], a[1][k + 1], b[1][k + 1], -dx, -dz, k >= tk ? 1 : 0, y);
    }
    S.quad(a[0][m - 1], b[0][m - 1], b[2], a[2], dx, dz, 1, y);
    S.quad(a[2], b[2], b[1][m - 1], a[1][m - 1], dx, dz, 1, y);
    a = b;
    /* a step in the crown where the next piece has lost more or less: the broken face of the higher one shows */
    if (i < n) { const nl = lost(i); if (nl !== loss) { const b2 = ring(i, nl); if (nl > loss) cap(b, true, 1); else cap(b2, false, 1); a = b2; loss = nl; } }
  }
  if (closed) cap(a, true);
}

/* a beam across a door, between two heights */
function beam(S, ax, az, bx, bz, y0, y1, thick, lift = 0) {
  const L = Math.hypot(bx - ax, bz - az) || 1, dx = (bx - ax) / L, dz = (bz - az) / L, nx = -dz * thick, nz = dx * thick;
  const P = (t, s, y) => { const x = ax + (bx - ax) * t + nx * s, z = az + (bz - az) * t + nz * s; return [x + nudge(x, y, z, 6) * 0.014, y + nudge(x, y, z, 7) * 0.014, z + nudge(x, y, z, 8) * 0.014, y === y1 ? lift : 0]; };
  const c = [0, 1].map(t => [1, -1].map(s => [y0, y1].map(y => P(t, s, y))));
  S.quad(c[0][0][0], c[1][0][0], c[1][0][1], c[0][0][1], dx, dz, 0, y0 - 0.9); S.quad(c[1][1][0], c[0][1][0], c[0][1][1], c[1][1][1], -dx, -dz, 0, y0 - 0.9);
  S.quad(c[0][0][1], c[1][0][1], c[1][1][1], c[0][1][1], dx, dz, 1, y0 - 0.9); S.quad(c[0][0][0], c[0][1][0], c[1][1][0], c[1][0][0], dx, dz, 0, y0 - 0.9);
  S.quad(c[0][0][0], c[0][0][1], c[0][1][1], c[0][1][0], -dz, dx, 0, y0 - 0.9); S.quad(c[1][0][0], c[1][1][0], c[1][1][1], c[1][0][1], -dz, dx, 0, y0 - 0.9);
}

/* a corner stone: eight sides, a foot and a cap */
/* a stone that only a tall wall has: inside the wall it is folded to nothing, and it opens as the wall rises.
   It stands around (x, z), l long each way along the wall, w thick each way, from y0 to y1 */
function block(S, x, z, dx, dz, l, w, y0, y1, base, taper = 0) {
  const P = (s, o, y) => { const ll = l - (y === y0 ? taper : 0), ww = w - (y === y0 ? taper : 0), px = x + dx * ll * s - dz * ww * o, pz = z + dz * ll * s + dx * ww * o, j = taper ? () => 0 : k => nudge(px, y, pz, k) * 0.018; return [x, base + 0.2, z, y - base - 0.2 + j(16), px - x + j(17), pz - z + j(18)]; };
  const q = (a, b, c, d, tx, tz, top) => {
    /* the way a face looks comes from its open shape */
    const o = [a, b, c].map(p => [p[0] + p[4], p[1] + p[3], p[2] + p[5]]), u = [0, 1, 2].map(i => o[1][i] - o[0][i]), v = [0, 1, 2].map(i => o[2][i] - o[0][i]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], k = Math.hypot(...n) || 1;
    for (const p of [a, b, c, a, c, d]) { S.p.push(p[0], p[1], p[2]); S.n.push(n[0] / k, n[1] / k, n[2] / k); S.t.push(tx, tz, top, base); S.u.push(0); S.move(p); }
  };
  const c = [-1, 1].map(s => [-1, 1].map(o => [y0, y1].map(y => P(s, o, y))));
  q(c[0][1][0], c[1][1][0], c[1][1][1], c[0][1][1], dx, dz, 0); q(c[1][0][0], c[0][0][0], c[0][0][1], c[1][0][1], -dx, -dz, 0);
  q(c[0][0][0], c[0][1][0], c[0][1][1], c[0][0][1], -dz, dx, 0); q(c[1][1][0], c[1][0][0], c[1][0][1], c[1][1][1], dz, -dx, 0);
  q(c[0][1][1], c[1][1][1], c[1][0][1], c[0][0][1], dx, dz, 1); q(c[0][0][0], c[1][0][0], c[1][1][0], c[0][1][0], dx, dz, 1);
}

function post(S, x, z, y, h, r = 0.178, lift = 0) {
  const turn = hash(Math.round(x * 50), Math.round(z * 50), 3) * 0.8, O = [[r + 0.05, 0], [r + 0.05, 0.13], [r, 0.175], [r + 0.008, h * 0.5], [r, h - 0.07], [r + 0.032, h - 0.05], [r + 0.032, h + 0.022], [r * 0.55, h + 0.055]], n = 8;
  const at = (i, k) => { const a = turn + i / n * Math.PI * 2, d = O[k][0] * (1 + nudge(x + i, y + k, z, 9) * 0.1), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; return [px, y + O[k][1] + (k > 0 && k < 5 ? nudge(px, k, pz, 10) * 0.02 : 0), pz, k > 3 ? lift : k === 3 ? lift * 0.5 : 0]; };
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, a = turn + (i + 0.5) / n * Math.PI * 2, tx = -Math.sin(a), tz = Math.cos(a);
    for (let k = 0; k + 1 < O.length; k++) S.quad(at(i, k), at(i, k + 1), at(j, k + 1), at(j, k), -tx, -tz, k >= 6 ? 1 : 0, y);
    S.tri(at(j, O.length - 1), at(i, O.length - 1), [x, y + h + 0.06, z, lift], -tx, -tz, 1, y);
  }
}

/* a column of stone drums on a foot, whole or broken off */
function column(S, x, z, y, h, broken, lift = 0) {
  const n = 14, turn = hash(Math.round(x * 50), Math.round(z * 50), 5) * 6.28, top = broken ? h * (0.3 + 0.4 * hash(Math.round(x * 50), Math.round(z * 50), 6)) : h;
  const O = broken ? [[0.33, 0], [0.33, 0.1], [0.28, 0.135], [0.28, 0.2], [0.232, 0.255], [0.224, top]] : [[0.33, 0], [0.33, 0.1], [0.28, 0.135], [0.28, 0.2], [0.232, 0.255], [0.222, top * 0.5], [0.212, top - 0.25], [0.262, top - 0.18], [0.3, top - 0.13], [0.3, top]];
  const at = (i, k) => { const a = turn + i / n * Math.PI * 2, wob = 1 + nudge(x + (i % n), k, z, 11) * (k < 4 ? 0.03 : 0.045), r = O[k][0] * wob, jag = broken && k === O.length - 1 ? nudge(x + (i % n), 3, z, 12) * 0.3 : 0; return [x + Math.cos(a) * r, y + O[k][1] + jag, z + Math.sin(a) * r, a, r, broken || k < 5 ? 0 : k === 5 ? lift * 0.5 : lift]; };
  const high = p => [p[0], p[1], p[2], broken ? 0 : lift];
  for (let k = 0; k + 1 < O.length; k++) {
    const dr = O[k + 1][0] - O[k][0], dy = O[k + 1][1] - O[k][1], l = Math.hypot(dr, dy) || 1, kind = k < 3 ? 0.5 : 0.5;
    for (let i = 0; i < n; i++) {
      const a = at(i, k), b = at(i + 1, k), c = at(i + 1, k + 1), d = at(i, k + 1), put = q => S.raw(q, [Math.cos(q[3]) * dy / l, -dr / l, Math.sin(q[3]) * dy / l], -Math.sin(q[3]), Math.cos(q[3]), kind, y, (q[3] - turn) * 0.23 + (i === n - 1 && q === b || i === n - 1 && q === c ? 0 : 0));
      put(a); put(d); put(c); put(a); put(c); put(b);
    }
  }
  /* the top is a broken face: rings of rough stone, higher here and lower there */
  const k = O.length - 1, seed = (i, q) => hash(Math.round(x * 50) + i * 13, Math.round(z * 50) + q * 7, 21), lean = seed(1, 9) * 6.28, deep = broken ? 0.16 : 0.07;
  const face = (i, q) => { i %= n; if (q === 0) return high(at(i, k)); const a = turn + i / n * Math.PI * 2 + (seed(i, q) - 0.5) * 0.3, r = O[k][0] * [1, 0.8, 0.45][q] * (0.88 + 0.24 * seed(i, q + 3)), bump = broken && q === 1 ? 0 : 0.02; return [x + Math.cos(a) * r, y + top + bump + (seed(i, q + 5) - 0.3) * deep + Math.cos(a - lean) * r * (broken ? 0.4 : 0.12), z + Math.sin(a) * r, broken ? 0 : lift]; };
  const mid = [x, y + top + 0.02 + seed(3, 3) * deep, z, broken ? 0 : lift];
  for (let i = 0; i < n; i++) { for (let q = 0; q < 2; q++) { const a = face(i, q), b = face(i + 1, q), c = face(i + 1, q + 1), d = face(i, q + 1); S.tri(b, a, d, 1, 0, 1.3, y); S.tri(b, d, c, 1, 0, 1.3, y); } S.tri(face(i + 1, 2), face(i, 2), mid, 1, 0, 1.3, y); }
}

/* All walls of a map as one shape.  c is what map3d.js hands to the look (see ground.js). */
export function wallShape(c) {
  const { A, U, m, keys, set, kit, topOf, WALL } = c, F = m.floor || 0, S = new Shape(), nodes = new Map(), lines = [], risers = [], spots = [];
  /* everything that rises by itself: a wall, a corner stone, a column.  Number 0 never moves */
  const riser = o => { risers.push(o); return S.id = risers.length; };
  const node = (x, z, y, h, dx, dz, wall = 0, plain = 0) => { const id = Math.round(x * 50) + "," + Math.round(z * 50), o = nodes.get(id) || { x, z, y, top: y + h, dirs: [] }; o.y = Math.min(o.y, y); o.top = Math.max(o.top, y + h); o.dirs.push([dx, dz, h, wall, plain]); nodes.set(id, o); };
  const ends = e => A.ends ? A.ends(e) : e.split("|");
  for (const e in m.edges) {
    const z = A.e(m.edges[e]), s = A.side(e), [a, b] = ends(e);
    if (!s || !(set.has(a) || set.has(b)) || A.fl(a) !== F && !(set.has(a) && set.has(b))) continue;
    const ya = set.has(a) ? topOf(a) : -9, yb = set.has(b) ? topOf(b) : -9, hi = Math.max(ya, yb), lo = Math.min(ya < -8 ? hi : ya, yb < -8 ? hi : yb);
    const ax = s[0] * U, az = s[1] * U, bx = s[2] * U, bz = s[3] * U, L = Math.hypot(bx - ax, bz - az) || 1, dx = (bx - ax) / L, dz = (bz - az) / L, full = hi - lo + WALL;
    if (z.k === "door") {
      const w0 = riser({ ax, az, bx, bz, door: 1 });
      const w = Math.min(kit.doorW, L * 0.8), mx = (ax + bx) / 2, mz = (az + bz) / 2, g = (L - w) / 2;
      if (g > 0.03) { run(S, ax, az, ax + dx * g, az + dz * g, lo, full, 0.15, true, LIFT); run(S, bx - dx * g, bz - dz * g, bx, bz, lo, full, 0.15, true, LIFT); }
      beam(S, mx - dx * (w / 2 + 0.02), mz - dz * (w / 2 + 0.02), mx + dx * (w / 2 + 0.02), mz + dz * (w / 2 + 0.02), hi + 0.965, hi + WALL + 0.05, 0.17, LIFT);
      node(ax, az, lo, full, dx, dz, w0); node(bx, bz, lo, full, -dx, -dz, w0);
      lines.push({ ax, az, bx, bz, y: lo, h: full, door: 1 });
      continue;
    }
    const low = z.k === "low" || z.k === "window", h = low ? hi - lo + 0.44 : full;
    const tall = z.k !== "low", id = tall ? riser({ ax, az, bx, bz, window: low }) : (S.id = 0);
    run(S, ax, az, bx, bz, lo, h, low ? 0.12 : 0.14, true, low ? 0 : LIFT);
    /* a tall wall closes over its window, and carries a course of stones that stand out below its crown */
    if (z.k === "window") block(S, (ax + bx) / 2, (az + bz) / 2, dx, dz, L / 2, 0.13, hi + WALL + 0.035, hi + WALL + LIFT + 0.03, lo);
    if (tall) for (let i = 0, n = Math.max(1, Math.round(L / 0.33)); i < n; i++) { const t = (i + 0.5) / n; block(S, ax + (bx - ax) * t, az + (bz - az) * t, dx, dz, 0.065, 0.205, hi + WALL + LIFT - 0.27, hi + WALL + LIFT - 0.115, lo, 0.03); }
    if (tall) block(S, (ax + bx) / 2, (az + bz) / 2, dx, dz, L / 2 + 0.01, 0.215, hi + WALL + LIFT - 0.12, hi + WALL + LIFT - 0.02, lo);
    if (!low) spots.push({ x: (ax + bx) / 2, z: (az + bz) / 2, dx, dz, y: hi, a, b, id });
    const nh = z.k === "window" ? full : h; node(ax, az, lo, nh, dx, dz, id, low ? 0 : 1); node(bx, bz, lo, nh, -dx, -dz, id, low ? 0 : 1);
    lines.push({ ax, az, bx, bz, y: lo, h, low });
  }
  /* a corner stone wherever a wall ends or turns */
  for (const o of nodes.values()) {
    const d = o.dirs; let straight = d.length === 2 && d[0][0] * d[1][0] + d[0][1] * d[1][1] < -0.97 && Math.abs(d[0][2] - d[1][2]) < 0.05;
    const walls = d.map(q => q[3]).filter(Boolean); if (walls.length) riser({ x: o.x, z: o.z, of: walls }); else S.id = 0;
    if (!straight) post(S, o.x, o.z, o.y, o.top - o.y, 0.178, walls.length ? LIFT : 0);
    /* a long tall wall has piers, about four spaces apart */
    else if (d[0][4] && d[1][4] && ((Math.round(o.x) + Math.round(o.z)) % 4 + 4) % 4 === 0) { block(S, o.x, o.z, d[0][0], d[0][1], 0.17, 0.235, o.y - 0.05, o.top + LIFT - 0.1, o.y); block(S, o.x, o.z, d[0][0], d[0][1], 0.22, 0.285, o.y - 0.05, o.y + 0.22, o.y); }
  }
  /* tall cover is a column, unless its own ground or most of the place is green: there map3d.js plants a tree */
  let grassy = 0; for (const k of keys) if (c.groundOf(m.cells[k], A.kind(m.cells[k].k)).is === "grass") grassy++;
  if (grassy <= keys.length / 3) for (const k of keys) {
    const x = m.cells[k], g = A.kind(x.k); if (x.gap || x.k === "wall" || !(x.k === "full" || g.cover === 2) || c.groundOf(x, g).is === "grass") continue;
    const p = A.xy(k), px = p.x * U, pz = p.y * U, r = hash(Math.round(px * 50), Math.round(pz * 50), 7);
    riser({ x: px, z: pz }); column(S, px, pz, topOf(k), 1.5 + r * 0.14, r > 0.8, LIFT - 0.38 - r * 0.14);
  }
  return { geometry: S.done(), lines, risers, spots };
}

/* The stone of the walls.  L is the set of layers from ground.js. */
export const SOOT = 6, soot = uniformArray(Array.from({ length: SOOT }, () => new WG.Vector4(1e4, 1e4, 0, 0)));      /* where flames stand: x, z */
export function wallPaint(L, noiseT) {
  const m = new WG.MeshStandardNodeMaterial();
  const P = positionWorld, t = attribute("aT", "vec4"), N = normalWorld, top = smoothstep(0.7, 0.8, t.z), plain = smoothstep(0.2, 0.3, t.z).mul(top.oneMinus()), T3 = vec3(t.x, 0, t.y);
  /* s: five courses of stone stand in a full wall, the first one starts at its foot */
  const s = 0.4464, along = vec2(P.x.mul(t.x).add(P.z.mul(t.y)).add(attribute("aU", "float")), P.y.sub(t.w).negate()), side = along.mul(s), flat = mix(P.xz, along, plain).mul(0.47);
  const big = texture(noiseT, P.xz.add(P.y.mul(0.37)).mul(0.09)), mid = texture(noiseT, vec2(P.x.add(P.z), P.y.mul(1.3)).mul(0.33));
  const wc = texture(L.color, side).depth(int(L.at.wall)).rgb, wn = texture(L.shape, side).depth(int(L.at.wall));
  const lid = int(select(t.z.greaterThan(1.1), float(L.at.cliff), float(L.at.flags)));      /* a broken column shows raw rock */
  const tc = texture(L.color, flat).depth(lid).rgb, tn = texture(L.shape, flat).depth(lid);
  const both = top.add(plain);
  /* worn: the scan of rough rock darkens and lightens the cut stones */
  const worn = texture(L.color, side.mul(0.61).add(0.3)).depth(int(L.at.cliff)).g;
  let col = mix(wc.mul(vec3(1.1, 1.08, 1.12)).mul(mix(float(0.6), float(1.35), worn)), tc.mul(mix(vec3(0.5, 0.48, 0.46), vec3(0.74, 0.7, 0.64), plain)), both);
  /* the joints between the drums of a column */
  col = col.mul(smoothstep(0.03, 0.0, abs(fract(P.y.sub(t.w).mul(2.7).add(0.35)).sub(0.5))).mul(plain).mul(0.6).oneMinus());
  col = col.mul(mix(float(0.68), float(1.18), big.r)).mul(mix(vec3(1.06, 1, 0.93), vec3(0.93, 1, 1.07), big.g));
  /* damp and dirt creep up from the foot, moss sits in patches low down */
  const up = P.y.sub(t.w), foot = smoothstep(0.0, 0.55, up.add(mid.r.sub(0.5).mul(0.3)));
  col = col.mul(mix(float(0.42), float(1), foot));
  const moss = smoothstep(0.56, 0.7, mid.g).mul(smoothstep(0.75, 0.1, up)).mul(top.oneMinus());
  col = mix(col, vec3(0.085, 0.1, 0.035), moss.mul(0.75));
  col = col.mul(smoothstep(0.62, 0.8, big.b).mul(0.4).oneMinus());
  /* soot climbs above a flame, in a ragged tongue */
  let sooty = float(0); for (let i = 0; i < SOOT; i++) { const s = soot.element(i), d = P.xz.sub(s.xy).length().add(mid.b.sub(0.5).mul(0.5)); sooty = max(sooty, smoothstep(float(0.35).add(up.mul(0.75)), float(0.1).add(up.mul(0.3)), d)); }
  col = col.mul(sooty.mul(smoothstep(0.15, 0.7, up)).mul(0.8).oneMinus());
  m.colorNode = col;
  m.emissiveNode = col.mul(rising.shine(P, N));
  const rough = mix(wn.b, tn.b, both);
  m.roughnessNode = mix(rough, float(0.95), moss).add(foot.oneMinus().mul(-0.12)).clamp(0.4, 1);
  m.metalness = 0;
  const sx = mix(wn.x, tn.x, both).mul(2).sub(1), sy = mix(wn.y, tn.y, both).mul(2).sub(1);
  const bent = mix(N.add(T3.mul(sx).add(vec3(0, 1, 0).mul(sy)).mul(1.5)), N.add(vec3(sx, 0, sy.negate()).mul(0.8)), top).normalize();
  m.normalNode = transformNormalToView(bent);
  m.name = "look wall";
  return m;
}

/* ---------- Walls that rise behind what a low camera looks at ---------- */
const TORCHES = 5, HOLD = 28;
const part = (g, x, y, z, c) => { g = g.toNonIndexed(); g.translate(x, y, z); g.deleteAttribute("uv"); const n = g.attributes.position.count, k = new Float32Array(n * 3); for (let i = 0; i < n; i++) k.set(c, 3 * i); g.setAttribute("color", new WG.BufferAttribute(k, 3)); return g; };
const join = l => { const g = new WG.BufferGeometry(); for (const k of ["position", "normal", "color"]) { const n = l.reduce((a, q) => a + q.attributes[k].array.length, 0), o = new Float32Array(n); let p = 0; for (const q of l) { o.set(q.attributes[k].array, p); p += q.attributes[k].array.length; } g.setAttribute(k, new WG.BufferAttribute(o, 3)); } return g; };
/* A torch on a wall of a bright hall (look.js hangs them): an iron plate on the stone, an arm out from it with a brace
   under it, a cup at its end and the torch in the cup.  The wall is at z = 0 behind it, the room in front.
   wall: how far the plate stands from the middle of the wall, out: from the plate to the torch, mouth: how high the cup ends. */
export const SCONCE = { wall: 0.155, out: 0.16, mouth: 0.1 };
export function sconceShape() {
  const iron = [0.05, 0.046, 0.043], worn = [0.1, 0.092, 0.084], wood = [0.11, 0.065, 0.035], o = SCONCE.out, bar = (x, y0, z0, y1, z1, r) => { const l = Math.hypot(y1 - y0, z1 - z0); return part(new WG.CylinderGeometry(r, r, l, 6).rotateX(Math.atan2(z1 - z0, y1 - y0)), x, (y0 + y1) / 2, (z0 + z1) / 2, iron); };
  return join([
    part(new WG.BoxGeometry(0.085, 0.24, 0.05), 0, -0.04, -0.018, iron), part(new WG.BoxGeometry(0.05, 0.3, 0.036), 0, -0.04, -0.018, iron),
    part(new WG.SphereGeometry(0.012, 6, 4), 0, 0.055, 0.008, worn), part(new WG.SphereGeometry(0.012, 6, 4), 0, -0.135, 0.008, worn),
    bar(0, 0, 0, 0, o, 0.013), bar(0, -0.12, 0, -0.01, o * 0.8, 0.01),
    part(new WG.TorusGeometry(0.031, 0.009, 5, 10).rotateX(Math.PI / 2), 0, 0, o, worn),
    part(new WG.CylinderGeometry(0.024, 0.015, 0.2, 7), 0, -0.02, o, wood),
    part(new WG.CylinderGeometry(0.056, 0.03, 0.07, 9), 0, SCONCE.mouth - 0.035, o, iron), part(new WG.TorusGeometry(0.056, 0.008, 5, 12).rotateX(Math.PI / 2), 0, SCONCE.mouth, o, worn),
  ]);
}
const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export const rising = (() => {
  const W = 128, blank = h => { const t = new WG.DataTexture(new Uint8Array(W * h * 4), W, h, WG.RGBAFormat, WG.UnsignedByteType); t.minFilter = t.magFilter = WG.NearestFilter; t.generateMipmaps = false; t.colorSpace = WG.NoColorSpace; t.needsUpdate = true; return t; };
  let list = [], now = new Float32Array(1), state = blank(1), rows = 1, seen = "", torches = [], holder = null, fire = null, still = false, lit = true;
  const lowN = uniform(0), deepN = uniform(0), stateN = texture(state), rowsN = uniform(1), at = uniformArray(Array.from({ length: TORCHES }, () => new WG.Vector4(1e4, 0, 1e4, 0)));
  const M4 = new WG.Matrix4(), Q = new WG.Quaternion(), V = new WG.Vector3(), ONE = new WG.Vector3(), UP = new WG.Vector3(0, 1, 0), LEAN = new WG.Vector3();

  /* the paint of the walls learns to move.  Red in the picture: 0 sunk, 64 as from above, 255 full height.
     Lamps go on throwing the shadows of the low walls, so a room is lit the same however it is looked at. */
  const paint = m => {
    const r = attribute("aRise", "vec4"), n = r.w.add(0.5), k = stateN.sample(vec2(n.mod(W).div(W), n.div(W).floor().add(0.5).div(rowsN))).level(0).r.mul(255).sub(64).div(191).max(-0.335);
    m.positionNode = positionLocal.add(r.xyz.mul(vec3(k.max(0), k, k.max(0))));
    m.castShadowPositionNode = positionLocal;
    /* what stands above the low wall is there only for those who may see it: no tall outline gives an unknown room away */
    m.maskNode = varying(r.y.mul(k.max(0))).lessThan(0.004).or(Fn(() => sight({ thick: 1 }))().greaterThan(0.02)); m.maskShadowNode = bool(true);
    return m;
  };

  /* the light of the torches on the tall walls, for a surface at p that looks along n */
  const shine = (p, n) => {
    let sum = float(0);
    for (let i = 0; i < TORCHES; i++) { const a = at.element(i), v = a.xyz.sub(p), l = v.length().add(0.05), near = smoothstep(3.6, 0.2, l); sum = sum.add(a.w.mul(near).mul(dot(n, v.div(l)).mul(0.75).add(0.25).max(0)).div(l.mul(l).mul(1.5).add(0.22)).mul(sin(time.mul(9.1).add(i * 2.3)).mul(0.05).add(sin(time.mul(23).add(i)).mul(0.035)).add(0.95))); }
    return vec3(1, 0.47, 0.16).mul(sum);
  };

  /* a torch in an iron bracket, and its flame: three upright sheets, brightest where one looks through its middle */
  const holderPaint = () => { const m = new WG.MeshStandardNodeMaterial({ roughness: 0.6, metalness: 0.4 }); m.vertexColors = true; m.name = "look wall torches"; return m; };
  const flamePaint = () => {
    const m = new WG.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: WG.DoubleSide, blending: WG.AdditiveBlending, fog: false }), q = uv(), y = q.y;
    const sway = sin(time.mul(8).add(y.mul(7)).add(positionWorld.x.mul(9))).mul(0.09).add(sin(time.mul(17).sub(y.mul(13)).add(positionWorld.z.mul(5))).mul(0.05)).mul(y), x = abs(q.x.sub(0.5).add(sway)).mul(2);
    const wide = smoothstep(0, 0.22, y).mul(y.oneMinus().max(0).pow(0.8)).mul(0.62).add(0.001), body = smoothstep(1, 0.1, x.div(wide)), core = smoothstep(0.62, 0, x.div(wide)).mul(smoothstep(0.75, 0.1, y));
    m.colorNode = mix(vec3(1.0, 0.22, 0.03), vec3(1.0, 0.72, 0.3), core).mul(body.mul(1.1).add(core.mul(2.2))); m.opacityNode = body.mul(smoothstep(0.1, 0.6, sightAt(positionWorld.xz))); m.name = "look wall flames"; m.toneMapped = false;
    return m;
  };

  const write = () => {
    for (let i = 0; i < now.length; i++) state.image.data[4 * i] = Math.round(Math.max(0, Math.min(255, 64 + now[i] * 191)));
    state.needsUpdate = true;
    if (holder) {
      let any = false;
      torches.forEach((q, i) => { const k = lit ? smooth(0.55, 1, now[q.id]) : 0; if (k > 0) any = true; q.k = k;
        LEAN.set(q.nx * 0.3, 1, q.nz * 0.3).normalize(); Q.setFromUnitVectors(UP, LEAN); holder.setMatrixAt(i, M4.compose(V.set(q.x, q.y, q.z), Q, ONE.setScalar(k > 0 ? 0.6 + 0.4 * k : 0)));
        Q.identity(); fire.setMatrixAt(i, M4.compose(V.set(q.x + q.nx * 0.07, q.y + 0.2, q.z + q.nz * 0.07), Q, ONE.setScalar(k))); });
      holder.instanceMatrix.needsUpdate = fire.instanceMatrix.needsUpdate = true; holder.visible = fire.visible = any;
    }
  };

  /* a new set of walls */
  const set = (S, group, paints, c) => {
    if (list === S.risers) { seen = ""; still = false; return; }
    list = S.risers; now = new Float32Array(list.length + 1); seen = ""; still = false;
    const h = Math.max(1, Math.ceil(now.length / W)); if (h !== rows || state.image.height !== h) { state.dispose(); state = blank(h); rows = h; stateN.value = state; rowsN.value = h; }
    /* torches: on tall walls, on the side of a room, never two within three spaces that see the same place */
    const open = k => { const x = c.m.cells[k]; return x && !x.gap && x.k !== "wall" && x.k !== "full" && x.k !== "water"; };
    torches = [];
    for (const s of S.spots.slice().sort((a, b) => hash(Math.round(a.x * 50), Math.round(a.z * 50), 31) - hash(Math.round(b.x * 50), Math.round(b.z * 50), 31))) for (const k of [s.a, s.b]) {
      if (torches.length >= HOLD || !open(k)) continue;
      const p = c.A.xy(k), o = (p.x * c.U - s.x) * -s.dz + (p.y * c.U - s.z) * s.dx < 0 ? -1 : 1, nx = -s.dz * o, nz = s.dx * o, x = s.x + nx * 0.24, z = s.z + nz * 0.24;
      if (torches.some(q => Math.hypot(q.x - x, q.z - z) < (q.nx * nx + q.nz * nz < -0.5 && (q.x - x) * nx + (q.z - z) * nz < 0 ? 0.1 : 3.1)) || S.lines.some(l => l.door && Math.hypot((l.ax + l.bx) / 2 - x, (l.az + l.bz) / 2 - z) < 0.9)) continue;
      torches.push({ x, y: s.y + 1.42, z, nx, nz, id: s.id, k: 0 });
    }
    if (!holder && torches.length) {
      const g = join([part(new WG.CylinderGeometry(0.03, 0.018, 0.3, 7), 0, 0, 0, [0.12, 0.07, 0.04]), part(new WG.CylinderGeometry(0.058, 0.03, 0.09, 8), 0, 0.14, 0, [0.07, 0.065, 0.06]), part(new WG.TorusGeometry(0.036, 0.009, 5, 9).rotateX(Math.PI / 2), 0, -0.02, 0, [0.07, 0.065, 0.06])]);
      const f = new WG.BufferGeometry(), p = [], u = []; for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3, x = Math.cos(a) * 0.145, z = Math.sin(a) * 0.145; p.push(-x, 0, -z, x, 0, z, x, 0.38, z, -x, 0, -z, x, 0.38, z, -x, 0.38, -z); u.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1); } f.setAttribute("position", new WG.Float32BufferAttribute(p, 3)); f.setAttribute("uv", new WG.Float32BufferAttribute(u, 2));
      holder = new WG.InstancedMesh(g, paints.torch, HOLD); fire = new WG.InstancedMesh(f, paints.flame, HOLD); for (const o of [holder, fire]) { o.frustumCulled = false; o.castShadow = false; o.receiveShadow = false; o.visible = false; group.add(o); }
    }
    if (holder) holder.count = fire.count = torches.length;
    write();
  };

  /* c: { dt, view, cam } of the map.  True while a wall still moves */
  const tick = ({ dt, view, cam }) => {
    const L = window.BHLOOK, mood = L && L.mood || {}, base = String(L && L.moodName || "").split("+")[0], on = !(base === "hall" || mood.torches || mood.sky3 === "open");      /* there the look hangs its own torches, or the sky gives the light */
    const id = [view.x, view.z, view.d, view.pitch, view.yaw].map(v => v.toFixed(2)).join() + on + (L && L.q ? L.q.name : "");
    if (id === seen && still) return false;
    seen = id; if (on !== lit) { lit = on; still = false; }
    /* 1 low and close, 0 from the table */
    const low = (1 - smooth(0.4, 0.54, view.pitch)) * (1 - smooth(7.5, 10, view.d)), ex = cam.position.x, ez = cam.position.z, tx = view.x, tz = view.z, D = Math.hypot(tx - ex, tz - ez) || 1, fx = (tx - ex) / D, fz = (tz - ez) / D, sink = low * (1 - smooth(1.5, 2.1, cam.position.y));
    lowN.value = low; deepN.value = L && L.q && L.q.name === "low" ? 0 : low;      /* the lowest quality step does without the depth between the stones of the floor */
    const goal = new Float32Array(now.length); let moves = false, n = 0;
    for (const o of list) { n++; if (o.of) continue; let g = low;
      if (o.ax == null) { const u = (o.x - ex) * fx + (o.z - ez) * fz, v = Math.abs((o.z - ez) * fx - (o.x - ex) * fz); if (u > 0 && u < D && v < 0.5 + u * 0.3) g = 0; }
      else {
        /* a wall that has the camera on one side and what it looks at on the other stands in the way */
        const side = (x, z) => (o.bx - o.ax) * (z - o.az) - (o.bz - o.az) * (x - o.ax), a = side(ex, ez), b = side(tx, tz), mx = (o.ax + o.bx) / 2, mz = (o.az + o.bz) / 2, u = (mx - ex) * fx + (mz - ez) * fz, v = Math.abs((mz - ez) * fx - (mx - ex) * fz);
        if (a * b < 0 && u < D + 1.5) g = o.door || o.window || u < -0.5 ? 0 : -sink * 0.33;
        else if (u > -0.3 && u < D - 0.4 && v < 0.4 + u * 0.3) g = 0;      /* beside the line of sight, but near enough to cover people */
      }
      goal[n] = g; }
    n = 0; for (const o of list) { n++; if (o.of) { let g = -1; for (const w of o.of) g = Math.max(g, goal[w]); goal[n] = g; } }
    const k = 1 - Math.exp(-Math.min(dt || 0.016, 0.1) * 7);
    for (let i = 1; i < now.length; i++) { const d = goal[i] - now[i]; if (Math.abs(d) > 0.004) { now[i] += d * k; moves = true; } else now[i] = goal[i]; }
    write();
    /* the torches nearest to what is looked at light the stone around them */
    const near = torches.filter(q => q.k > 0).sort((a, b) => Math.hypot(a.x - tx, a.z - tz) - Math.hypot(b.x - tx, b.z - tz));
    for (let i = 0; i < TORCHES; i++) { const q = near[i]; if (q) at.array[i].set(q.x + q.nx * 0.12, q.y + 0.34, q.z + q.nz * 0.12, q.k * 1.1); else at.array[i].w = 0; }
    still = !moves; return moves;
  };
  return { low: lowN, deep: deepN, paint, shine, holder: holderPaint, flame: flamePaint, set, tick };
})();
