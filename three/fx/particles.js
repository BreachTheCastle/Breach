/* The stuff effects are made of: painted sprites, ribbons, small solid things
   and two lamps.  Everything here is made once and stays in the scene; what is
   not in use is hidden.  While a fight goes on nothing new is ever made, so the
   renderer has nothing to compile.

   All numbers are metres and seconds, places are [x, y, z].  The group that
   holds everything is scaled to the scene's own units.

     S.add({ ... })     one painted sprite, see add() for the words
     S.add({ fire })    one puff of burning gas or smoke, see flames.js
     S.ribbon({ ... })  a band along a list of points
     S.solid({ ... })   an arrow, a stone, a shard
     S.lamp({ ... })    asks for light; the two brightest asks get it

   A sprite takes its picture from atlas.png (make_atlas.py), mixes a dark and a
   light colour by how light the paint is, and wears away in patches instead of
   going pale all over. */

import * as THREE from "../vendor/three.webgpu.js";
import {
  attribute, texture, vec2, vec3, vec4, float, mix, select, cross, normalize, smoothstep, cos, sin, fract, floor, mod, uv, varying, mrt,
  cameraPosition, cameraWorldMatrix, modelWorldMatrixInverse, positionGeometry, normalGeometry, transformNormalToView,
} from "../vendor/three.tsl.js";
import { mergeGeometries } from "../vendor/addons/utils/BufferGeometryUtils.js";
import { CELLS } from "./atlas.js";
import { Flames, KIND, flamesLoaded } from "./flames.js";

const CELL = Object.fromEntries(CELLS.map((n, i) => [n, i]));
const MAX = 1400, POINTS = 900, SOLIDS = 90, STRIDE = 20;

/* ---------- colours ---------- */
const seen = new Map(), tint = new THREE.Color();
export function colour(hex) {
  let c = seen.get(hex);
  if (!c) { tint.set(hex); seen.set(hex, c = [tint.r, tint.g, tint.b]); }
  return c;
}

/* ---------- the picture sheet ---------- */
let sheet = null;
function atlas() {
  if (sheet) return sheet;
  sheet = new THREE.TextureLoader().load(new URL("./atlas.png", import.meta.url).href, () => { sheet.ok = true; }, undefined, () => { console.warn("The pictures for the effects could not be loaded."); });
  sheet.colorSpace = THREE.NoColorSpace;
  sheet.generateMipmaps = true;
  sheet.minFilter = THREE.LinearMipmapLinearFilter;
  sheet.magFilter = THREE.LinearFilter;
  sheet.anisotropy = 2;
  return sheet;
}
const spot = (cell, x, y) => {
  const col = mod(cell, 8), row = floor(cell.div(8));
  const k = v => v.clamp(0.008, 0.992);
  return vec2(col.add(k(x)).div(8), row.add(1).sub(k(y)).div(8).oneMinus());
};

/* ---------- the two paints ---------- */
/* glow adds light to what is behind it, paint covers it */
function finish(m, glow, t, c0, c1, bright) {
  const alpha = c0.w, worn = c1.w;
  const left = smoothstep(worn.mul(1.35).sub(0.35), worn.mul(1.35).add(0.001), t.b);
  const a = t.r.mul(alpha).mul(left);
  /* the light colour is kept for the lightest strokes */
  const rgb = mix(c0.xyz, c1.xyz, t.g.mul(t.g.mul(0.7).add(0.3)));
  m.colorNode = vec4(rgb, a);
  /* used only where the engine's own glow is on.  That picture is written without blending, so the
     strength is multiplied in here; otherwise the whole square of a sprite would glow */
  m.mrtNode = mrt({ emissive: vec4(rgb.mul(bright).mul(a), glow ? 1 : a) });
  m.transparent = true; m.depthWrite = false; m.fog = false; m.toneMapped = false;
  m.side = THREE.DoubleSide; m.forceSinglePass = true;
  m.blending = glow ? THREE.AdditiveBlending : THREE.NormalBlending;
  return m;
}

function spriteMaterial(glow) {
  const m = new THREE.MeshBasicNodeMaterial();
  const i0 = attribute("i0", "vec4"), i1 = attribute("i1", "vec4"), i2 = attribute("i2", "vec4"), i3 = attribute("i3", "vec4"), i4 = attribute("i4", "vec4");
  const at = i0.xyz, dir = i1.xyz, mode = i1.w;
  const eye = modelWorldMatrixInverse.mul(vec4(cameraPosition, 1)).xyz, toEye = normalize(eye.sub(at));
  const face = mode.lessThan(0.5), flat = mode.greaterThan(0.5).and(mode.lessThan(1.5)), along = mode.greaterThan(1.5).and(mode.lessThan(2.5));
  const safe = v => normalize(v.add(vec3(1e-5, 2e-5, 1e-5)));
  const across = safe(cross(dir, vec3(0.001, 1, 0.002)));       /* for a disc that a line goes through */
  const right = select(face, cameraWorldMatrix.element(0).xyz, select(flat, vec3(1, 0, 0), select(along, safe(cross(dir, toEye)), across)));
  const up = select(face, cameraWorldMatrix.element(1).xyz, select(flat, vec3(0, 0, -1), select(along, dir, safe(cross(across, dir)))));
  const c = cos(i0.w), s = sin(i0.w);
  const r2 = right.mul(c).add(up.mul(s)), u2 = up.mul(c).sub(right.mul(s));
  const q = positionGeometry.xy;
  /* a sprite that faces the camera comes a little nearer, so the floor does not cut it in half */
  const near = select(face, toEye.mul(i4.y.mul(0.32)), vec3(0));
  m.positionNode = at.add(r2.mul(q.x.mul(i4.x))).add(u2.mul(q.y.mul(i4.y))).add(near);
  const flip = select(i4.w.greaterThan(0.5), uv().x.oneMinus(), uv().x);
  const where = varying(vec3(flip, uv().y, i4.z));
  const t = texture(atlas(), spot(floor(where.z.add(0.5)), where.x, where.y));
  return finish(m, glow, t, varying(i2), varying(i3), glow ? 0.9 : 0.12);
}

function ribbonMaterial(glow) {
  const m = new THREE.MeshBasicNodeMaterial();
  const a0 = attribute("a0", "vec4"), a1 = attribute("a1", "vec4"), a4 = attribute("a4", "vec4");
  const eye = modelWorldMatrixInverse.mul(vec4(cameraPosition, 1)).xyz;
  const side = cross(a1.xyz, eye.sub(a0.xyz)).add(vec3(1e-6, 2e-6, 1e-6)).normalize().mul(a1.w);
  m.positionNode = a0.xyz.add(select(a1.w.lessThan(0), a1.xyz, side).mul(a0.w));
  const v = varying(vec3(a0.w.mul(0.5).add(0.5), a4.x, a4.y));
  const t = texture(atlas(), spot(floor(v.z.add(0.5)), v.x, fract(v.y))).level(1);
  return finish(m, glow, t, varying(attribute("a2", "vec4")), varying(attribute("a3", "vec4")), glow ? 0.9 : 0.12);
}

/* ---------- batches ---------- */
class Sprites {
  constructor(glow, order) {
    const g = this.geometry = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1);
    g.setIndex(q.index); g.setAttribute("position", q.attributes.position); g.setAttribute("uv", q.attributes.uv);
    this.data = new THREE.InstancedInterleavedBuffer(new Float32Array(MAX * STRIDE), STRIDE, 1);
    this.data.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < 5; i++) g.setAttribute("i" + i, new THREE.InterleavedBufferAttribute(this.data, 4, i * 4));
    g.instanceCount = 1;
    this.mesh = new THREE.Mesh(g, spriteMaterial(glow));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.name = glow ? "fx glow" : "fx paint";
    this.n = 0;
  }
  done(warm) {
    const n = Math.max(this.n, warm ? 1 : 0);
    if (this.n < n) this.data.array.fill(0, this.n * STRIDE, n * STRIDE);
    this.mesh.visible = n > 0;
    if (n) { this.geometry.instanceCount = n; this.data.clearUpdateRanges(); this.data.addUpdateRange(0, n * STRIDE); this.data.needsUpdate = true; }
  }
}

class Ribbons {
  constructor(glow, order) {
    const g = this.geometry = new THREE.BufferGeometry(), idx = new Uint16Array((POINTS - 1) * 6);
    for (let i = 0; i < POINTS - 1; i++) idx.set([2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 2, 2 * i + 1, 2 * i + 3], i * 6);
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    this.data = new THREE.InterleavedBuffer(new Float32Array(POINTS * 2 * STRIDE), STRIDE);
    this.data.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < 5; i++) g.setAttribute("a" + i, new THREE.InterleavedBufferAttribute(this.data, 4, i * 4));
    g.setAttribute("position", new THREE.InterleavedBufferAttribute(this.data, 3, 0));
    this.mesh = new THREE.Mesh(g, ribbonMaterial(glow));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.name = glow ? "fx bright bands" : "fx bands";
    this.n = 0;
  }
  point(p, tx, ty, tz, w, c0, a, c1, er, v, cell) {
    if (this.n >= POINTS) return;
    const d = this.data.array;
    for (let s = 0; s < 2; s++) {
      const o = (this.n * 2 + s) * STRIDE;
      d[o] = p[0]; d[o + 1] = p[1]; d[o + 2] = p[2]; d[o + 3] = s ? 1 : -1;
      d[o + 4] = tx; d[o + 5] = ty; d[o + 6] = tz; d[o + 7] = w;
      d[o + 8] = c0[0]; d[o + 9] = c0[1]; d[o + 10] = c0[2]; d[o + 11] = a;
      d[o + 12] = c1[0]; d[o + 13] = c1[1]; d[o + 14] = c1[2]; d[o + 15] = er;
      d[o + 16] = v; d[o + 17] = cell;
    }
    this.n++;
  }
  done(warm) {
    const n = Math.max(this.n, warm ? 2 : 0);
    if (this.n < n) this.data.array.fill(0, this.n * 2 * STRIDE, n * 2 * STRIDE);
    this.mesh.visible = n > 1;
    if (n > 1) { this.geometry.setDrawRange(0, (n - 1) * 6); this.data.clearUpdateRanges(); this.data.addUpdateRange(0, n * 2 * STRIDE); this.data.needsUpdate = true; }
  }
}

/* ---------- small solid things, each made of a few simple shapes ---------- */
function shape(list) {
  const parts = list.map(([g, hex, m]) => {
    let x = g.index ? g.toNonIndexed() : g;
    x.deleteAttribute("uv");
    if (m) x.applyMatrix4(m);
    x.computeVertexNormals();
    const c = colour(hex), n = x.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set(c, i * 3);
    x.setAttribute("color", new THREE.BufferAttribute(a, 3));
    return x;
  });
  return mergeGeometries(parts);
}
const put = (x, y, z, rx = 0, ry = 0, rz = 0, s = [1, 1, 1]) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(...s));
function rough(g, k, seed) {
  const p = g.attributes.position, r = v => { const x = Math.sin(v * 127.1 + seed * 31.7) * 43758.5; return x - Math.floor(x); };
  for (let i = 0; i < p.count; i++) { const key = Math.round(p.getX(i) * 50) + Math.round(p.getY(i) * 50) * 7 + Math.round(p.getZ(i) * 50) * 31, f = 1 - k * r(key); p.setXYZ(i, p.getX(i) * f, p.getY(i) * f, p.getZ(i) * f); }
  return g;
}
/* +Y is forward.  A little thicker than life, so they can be seen from the map's height. */
const SHAPES = {
  arrow: () => { const l = [[new THREE.CylinderGeometry(0.013, 0.013, 0.72, 6), "#a9835a", put(0, -0.02, 0)], [new THREE.ConeGeometry(0.034, 0.12, 4), "#c9d0da", put(0, 0.4, 0)]]; for (let i = 0; i < 3; i++) l.push([new THREE.BoxGeometry(0.075, 0.16, 0.006), i ? "#e8dfcc" : "#a33a2c", put(Math.cos(i * 2.094) * 0.035, -0.31, Math.sin(i * 2.094) * 0.035, 0, -i * 2.094, 0)]); return shape(l); },
  bolt: () => shape([[new THREE.CylinderGeometry(0.018, 0.018, 0.36, 6), "#7a5a3c", null], [new THREE.ConeGeometry(0.036, 0.11, 4), "#c9d0da", put(0, 0.23, 0)], [new THREE.BoxGeometry(0.1, 0.1, 0.008), "#4d3a5e", put(0, -0.14, 0)]]),
  knife: () => shape([[new THREE.ConeGeometry(0.05, 0.3, 4), "#d3dae4", put(0, 0.14, 0, 0, 0, 0, [1, 1, 0.3])], [new THREE.BoxGeometry(0.13, 0.025, 0.035), "#b08a48", put(0, -0.02, 0)], [new THREE.CylinderGeometry(0.018, 0.02, 0.14, 6), "#4b3222", put(0, -0.1, 0)]]),
  axe: () => shape([[new THREE.CylinderGeometry(0.018, 0.022, 0.5, 6), "#7a5a3c", null], [new THREE.BoxGeometry(0.2, 0.17, 0.03), "#c3cad6", put(0.09, 0.17, 0)], [new THREE.BoxGeometry(0.05, 0.24, 0.02), "#e4e9f0", put(0.2, 0.17, 0)]]),
  spear: () => shape([[new THREE.CylinderGeometry(0.018, 0.018, 1.7, 6), "#8a6842", put(0, -0.2, 0)], [new THREE.ConeGeometry(0.055, 0.28, 4), "#d3dae4", put(0, 0.78, 0, 0, 0, 0, [1, 1, 0.4])]]),
  rock: () => shape([[rough(new THREE.IcosahedronGeometry(0.5, 1), 0.38, 3), "#ffffff", null]]),
  shard: () => shape([[new THREE.ConeGeometry(0.2, 0.72, 5), "#ffffff", put(0, 0.24, 0)], [new THREE.ConeGeometry(0.2, 0.4, 5), "#cfe6f5", put(0, -0.32, 0, Math.PI, 0, 0)]]),
  splinter: () => shape([[rough(new THREE.BoxGeometry(0.17, 1, 0.09, 1, 3, 1), 0.3, 5), "#ffffff", null]]),
};
function solidMaterial() {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.72, metalness: 0 });
  const p = attribute("i0", "vec4"), q = attribute("i1", "vec4"), c = attribute("i2", "vec4");
  const turn = v => v.add(cross(q.xyz, cross(q.xyz, v).add(v.mul(q.w))).mul(2));
  m.positionNode = p.xyz.add(turn(positionGeometry.mul(p.w)));
  m.normalNode = transformNormalToView(varying(turn(normalGeometry))).normalize();
  const col = varying(attribute("color", "vec3").mul(c.xyz));
  m.colorNode = col;
  m.emissiveNode = col.mul(varying(c.w));
  return m;
}
class Solids {
  constructor(name, material) {
    const s = SHAPES[name](), g = this.geometry = new THREE.InstancedBufferGeometry();
    for (const k of ["position", "normal", "color"]) g.setAttribute(k, s.attributes[k]);
    this.data = new THREE.InstancedInterleavedBuffer(new Float32Array(SOLIDS * 12), 12, 1);
    this.data.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < 3; i++) g.setAttribute("i" + i, new THREE.InterleavedBufferAttribute(this.data, 4, i * 4));
    g.instanceCount = 1;
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false; this.mesh.name = "fx " + name;
    this.n = 0;
  }
  done(warm) {
    const n = Math.max(this.n, warm ? 1 : 0);
    if (this.n < n) this.data.array.fill(0, this.n * 12, n * 12);
    this.mesh.visible = n > 0;
    if (n) { this.geometry.instanceCount = n; this.data.clearUpdateRanges(); this.data.addUpdateRange(0, n * 12); this.data.needsUpdate = true; }
  }
}

/* ---------- helpers ---------- */
const smooth = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
const ease = x => 1 - (1 - x) * (1 - x) * (1 - x);
const V = { a: new THREE.Vector3(), y: new THREE.Vector3(0, 1, 0), q: new THREE.Quaternion(), r: new THREE.Quaternion() };
export const add3 = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const len3 = a => Math.hypot(a[0], a[1], a[2]);
export const unit = a => { const l = len3(a); return l > 1e-6 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 1]; };
export const mix3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const turnTo = (dir, q) => { V.a.set(dir[0], dir[1], dir[2]).normalize(); return q.setFromUnitVectors(V.y, V.a); };

export function createStuff(scene, unitsPerMetre, o = {}) {
  const group = new THREE.Group();
  group.name = "effects";
  group.scale.setScalar(unitsPerMetre);
  const paint = new Sprites(false, 31), glow = new Sprites(true, 33), bands = new Ribbons(false, 32), bright = new Ribbons(true, 34);
  const mat = solidMaterial(), solids = {};
  for (const k in SHAPES) solids[k] = new Solids(k, mat);
  const all = [paint, glow, bands, bright, ...Object.values(solids)];
  const hdr = !!(window.BHLOOK && BHLOOK.on), fire = new Flames(32.5, hdr, unitsPerMetre);      /* hdr: the look finishes the picture, so light may be brighter than white */
  group.add(...all.map(b => b.mesh), fire.mesh);
  scene.add(group);

  /* two lamps for good: a changing number of lights would make every material of the scene start over */
  const lamps = [];
  for (let i = 0; i < (o.lamps ?? 2); i++) {
    const l = new THREE.PointLight("#ffffff", 0, 5.5 * unitsPerMetre, 1.8);
    l.name = "effect light"; l.castShadow = false;
    lamps.push({ l, ask: null });
    scene.add(l);
  }

  let seed = 1, sprites = [], ribs = [], things = [], asks = [], warm = 3;
  const S = {
    group, lamps, all, fire, hdr, calm: false, owner: null, shade: 1, ground: () => 0,
    get count() { return sprites.length + ribs.length + things.length; },
    seed(n) { seed = n >>> 0 || 1; },
    /* chance that can be repeated, for pictures */
    r(a = 1, b) { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; const x = ((t ^ t >>> 14) >>> 0) / 4294967296; return b === undefined ? x * a : a + x * (b - a); },
    pick(l) { return l[Math.floor(S.r() * l.length) % l.length]; },
    /* how many to make of something: fewer when calm, and fewer when a lot is going on */
    n(x) { const k = (S.calm ? 0.5 : 1) * S.fine * (sprites.length < 700 ? 1 : Math.max(0.25, 1 - (sprites.length - 700) / 900)); return Math.floor(x * k + S.r()); },
    /* the lower quality steps of the look use fewer pieces */
    get fine() { const q = window.BHLOOK && BHLOOK.q && BHLOOK.q.name; return q === "low" ? 0.5 : q === "medium" ? 0.75 : 1; },
    dir() { const y = S.r(-1, 1), a = S.r(Math.PI * 2), r = Math.sqrt(1 - y * y); return [Math.cos(a) * r, y, Math.sin(a) * r]; },
    round(a, r, y = 0) { return [Math.cos(a) * r, y, Math.sin(a) * r]; },

    /* c      picture, or a list to choose from          at, v   place and speed
       s      height in metres, or [first, last]         w       width as a part of the height
       life   seconds       wait  seconds before it starts
       d, l   dark and light colour                      glow    1: gives off light
       a      strongest see-through value                in, out parts of its life for coming and going
       er     how far it is worn away at its end, 0 to 1
       g      pull downwards     drag     rot, spin
       grow   part of its life in which it reaches its size
       flat   lies on the ground     up     stands on `at`     along  points where it flies
       dir    points there           disc   a round thing with `dir` through its middle
       on     { p, dead } it stays with, `off` metres away
       f      function (sprite, dt), for its own way of moving
       land   "die", "stop", "bounce" or a function, when it meets the ground
       lit    1: it only shows in light, so S.shade darkens it
       hot    how many times brighter than its colour it shines where the picture allows it (the look)
       stay   1: it outlives the spell that made it
       fire   "boom", "tongue" or "burnt": a puff of flames.js, with heat, hide, fr, fps, soot, warm, rough, cool */
    add(q) {
      if (sprites.length >= MAX) return null;
      const s = Array.isArray(q.s) ? q.s : [q.s ?? 0.3, q.s ?? 0.3], own = q.stay ? null : S.owner;
      const p = {
        cell: CELL[Array.isArray(q.c) ? S.pick(q.c) : q.c] ?? 0, p: q.at ? q.at.slice() : [0, 0, 0], v: q.v ? q.v.slice() : [0, 0, 0],
        s0: s[0], s1: s[1], w: q.w ?? 1, t: -(q.wait || 0), life: Math.max(0.03, q.life ?? 0.5), c0: colour(q.d || "#ffffff"), c1: colour(q.l || q.d || "#ffffff"),
        k: 1, a: q.a ?? 1, in: q.in ?? 0.12, out: q.out ?? 0.55, er: q.er ?? 0.55, g: q.g || 0, drag: q.drag || 0, rot: q.rot ?? 0, spin: q.spin || 0, grow: q.grow ?? 1,
        mode: q.flat ? 1 : q.disc ? 3 : q.up || q.along || q.dir ? 2 : 0, up: !!q.up, along: !!q.along, dir: q.up ? [0, 1, 0] : q.dir || [0, 1, 0], glow: !!q.glow, on: q.on || null, off: q.off || null,
        f: q.f || null, land: q.land || null, flip: q.flip ?? S.r(), own, stretch: q.stretch || 0,
      };
      if (q.lit || q.fire) p.k = S.shade; else if (q.hot && hdr) p.k = q.hot;
      if (q.fire) {
        const h = Array.isArray(q.heat) ? q.heat : [q.heat ?? 1, q.heat ?? 1], f = q.fr || (q.fire === "tongue" ? [S.r(64), 0] : [0, 63]);
        p.kind = KIND[q.fire] || 0;
        p.fire = { h0: h[0], h1: h[1], f0: f[0], f1: f[1], fps: q.fps || 40, hide: q.hide ?? 0.8, soot: colour(q.soot || "#5b5450"), warm: q.warm ?? 0.5, rough: q.rough ?? 1, cool: q.cool || 0, mid: q.mid || null, wide: q.wide || 1, near: q.near || 0, veil: q.veil ?? 0.9, seed: S.r() };
      }
      if (own) { own.live++; p.life = Math.min(p.life, Math.max(0.05, own.end - own.t - (q.wait || 0))); }
      sprites.push(p);
      return p;
    },
    /* pts: list of places, may be changed while it lives.  w: width in metres or function(part of the way).  edges: pts are [place, place] pairs.
       fade: function (part of the way, part of its life) for how strong it is there */
    ribbon(q) {
      const own = S.owner;
      const p = { pts: q.pts, edges: !!q.edges, w: q.w ?? 0.2, cell: CELL[q.c || "beam"], c0: colour(q.d || "#ffffff"), c1: colour(q.l || "#ffffff"), k: q.lit ? S.shade : 1, a: q.a ?? 1, in: q.in ?? 0.1, out: q.out ?? 0.5, er: q.er ?? 0.5, t: 0, life: q.life ?? 0.4, run: q.run || 0, tile: q.tile ?? 0.8, ends: q.ends ?? 0.15, glow: !!q.glow, f: q.f || null, fade: q.fade || null, own, dead: false };
      if (own) { own.live++; p.life = Math.min(p.life, Math.max(0.05, own.end - own.t)); }
      ribs.push(p);
      return p;
    },
    /* kind: a name of SHAPES.  dir: where +Y points.  turn: { axis, speed } */
    solid(q) {
      if (!solids[q.kind] || things.length >= 400) return null;
      const own = S.owner;
      const p = { kind: q.kind, p: q.at.slice(), v: q.v ? q.v.slice() : [0, 0, 0], s: q.s ?? 1, t: -(q.wait || 0), life: q.life ?? 0.8, c: colour(q.d || "#ffffff"), k: S.shade, e: q.e || 0, g: q.g || 0, drag: q.drag || 0, dir: q.dir || null, axis: q.axis || S.dir(), ang: q.ang ?? (q.dir ? 0 : S.r(6.28)), spin: q.spin || 0, land: q.land || null, f: q.f || null, grow: q.grow || 0, gone: q.gone ?? 0.3, own };
      if (own) { own.live++; p.life = Math.min(p.life, Math.max(0.05, own.end - own.t - (q.wait || 0))); }
      things.push(p);
      return p;
    },
    /* flash: 1 is left out when calm */
    lamp(q) {
      if (S.calm && q.flash) return;
      asks.push({ p: q.on ? null : q.at.slice(), on: q.on || null, c: colour(q.c), pow: (q.pow ?? 14) * (S.calm ? 0.45 : 1), t: 0, life: q.life ?? 0.4, in: q.in ?? 0.1, own: S.owner });
    },
    clear() { for (const l of [sprites, ribs, things]) for (const p of l) if (p.own) p.own.live--; sprites = []; ribs = []; things = []; asks = []; warm = Math.max(warm, 0); S.write(0); },
    update(dt) {
      const keep = (list, step) => { let n = 0; for (let i = 0; i < list.length; i++) { const p = list[i]; if (step(p)) list[n++] = p; else if (p.own) p.own.live--; } list.length = n; };
      const fall = p => {
        const g = S.ground(p.p[0], p.p[2]) + 0.02;
        if (p.p[1] > g || p.v[1] > 0) return true;
        p.p[1] = g;
        if (p.land === "die") return false;
        if (p.land === "bounce") { p.v[1] *= -0.32; p.v[0] *= 0.55; p.v[2] *= 0.55; p.spin *= 0.4; if (Math.abs(p.v[1]) < 0.7) { p.v = [0, 0, 0]; p.g = 0; p.spin = 0; p.land = null; } return true; }
        if (typeof p.land === "function") { const o = S.owner; S.owner = p.own; const r = p.land(p); S.owner = o; p.land = null; return r !== false; }
        p.v = [0, 0, 0]; p.g = 0; p.spin = 0; p.land = null;
        return true;
      };
      const move = p => {
        if (p.f) { const o = S.owner; S.owner = p.own; p.f(p, dt); S.owner = o; }
        p.v[1] -= p.g * dt;
        if (p.drag) { const k = Math.exp(-p.drag * dt); p.v[0] *= k; p.v[1] *= k; p.v[2] *= k; }
        p.p[0] += p.v[0] * dt; p.p[1] += p.v[1] * dt; p.p[2] += p.v[2] * dt;
      };
      keep(sprites, p => {
        p.t += dt;
        if (p.t < 0) return true;
        if (p.t >= p.life) return false;
        p.rot += p.spin * dt;
        if (p.on) { if (p.on.dead && p.t < p.life * p.out) { p.life = Math.min(p.life, p.t + (p.fire ? 0.06 : 0.16)); p.out = Math.min(p.out, p.t / p.life); } if (!p.on.dead) { p.p[0] = p.on.p[0] + (p.off ? p.off[0] : 0); p.p[1] = p.on.p[1] + (p.off ? p.off[1] : 0); p.p[2] = p.on.p[2] + (p.off ? p.off[2] : 0); } if (p.f) p.f(p, dt); return true; }
        move(p);
        return p.land ? fall(p) : true;
      });
      keep(ribs, p => { p.t += dt; if (p.f) { const o = S.owner; S.owner = p.own; p.f(p, dt); S.owner = o; } return p.t < p.life && !p.dead; });
      keep(things, p => { p.t += dt; if (p.t < 0) return true; if (p.t >= p.life) return false; p.ang += p.spin * dt; move(p); return p.land ? fall(p) : true; });
      /* the brightest asks get the lamps; a lamp keeps its ask while that is still among the brightest */
      let n = 0;
      for (const a of asks) {
        a.t += dt;
        if (a.t >= a.life || a.on && a.on.dead) continue;
        const u = a.t / a.life;
        a.now = a.pow * smooth(u / a.in) * (1 - smooth((u - a.in) / (1 - a.in)) * (a.on ? 0.2 : 1));
        asks[n++] = a;
      }
      asks.length = n;
      asks.sort((a, b) => b.now - a.now);
      const best = asks.slice(0, lamps.length);
      for (const L of lamps) if (!best.includes(L.ask)) L.ask = null;
      for (const a of best) if (!lamps.some(L => L.ask === a)) lamps.find(L => !L.ask).ask = a;
      for (const L of lamps) {
        const a = L.ask;
        L.l.intensity = a ? a.now * 0.45 * unitsPerMetre * unitsPerMetre * S.lampPower : 0;
        if (a) { const p = a.on ? a.on.p : a.p; L.l.position.set(p[0], Math.max(p[1] + 0.25, S.ground(p[0], p[2]) + 1.05), p[2]).multiplyScalar(unitsPerMetre); L.l.color.setRGB(a.c[0], a.c[1], a.c[2]); }
      }
      S.write(warm);
      if (warm && (!sheet || sheet.ok) && flamesLoaded()) warm--;      /* drawn once, empty, when the pictures are there, so the first spell has nothing to load */
    },
    lampPower: o.lampPower ?? 1,
    write(warmth) {
      for (const b of all) b.n = 0;
      for (const p of sprites) if (p.fire && p.t >= 0) {
        const u = p.t / p.life;
        if (p.along) { const v = len3(p.v); if (v > 0.01) p.dir = [p.v[0] / v, p.v[1] / v, p.v[2] / v]; }
        fire.put(p, u, p.s0 + (p.s1 - p.s0) * (p.grow >= 1 ? ease(u) : ease(Math.min(1, u / p.grow))), p.a * smooth(u / p.in) * (1 - smooth((u - p.out) / (1 - p.out))));
      }
      fire.write(warmth > 0, S.ground);
      /* what lies on the ground first, then what stands on it */
      for (let pass = 0; pass < 2; pass++) for (const p of sprites) {
        if (p.fire || p.t < 0 || (p.mode === 1) !== (pass === 0)) continue;
        const b = p.glow ? glow : paint, u = p.t / p.life, d = b.data.array, o = b.n * STRIDE;
        if (b.n >= MAX) continue;
        const h = p.s0 + (p.s1 - p.s0) * (p.grow >= 1 ? ease(u) : ease(Math.min(1, u / p.grow)));
        const a = p.a * smooth(u / p.in) * (1 - smooth((u - p.out) / (1 - p.out)));
        let dir = p.dir, tall = h;
        if (p.along) { const v = len3(p.v); if (v > 0.01) p.dir = dir = [p.v[0] / v, p.v[1] / v, p.v[2] / v]; if (p.stretch) tall = h * (1 + v * p.stretch); }
        const lift = p.up ? h * 0.5 : 0, k = p.k;
        d[o] = p.p[0]; d[o + 1] = p.p[1] + lift; d[o + 2] = p.p[2]; d[o + 3] = p.rot;
        d[o + 4] = dir[0]; d[o + 5] = dir[1]; d[o + 6] = dir[2]; d[o + 7] = p.mode;
        d[o + 8] = p.c0[0] * k; d[o + 9] = p.c0[1] * k; d[o + 10] = p.c0[2] * k; d[o + 11] = a;
        d[o + 12] = p.c1[0] * k; d[o + 13] = p.c1[1] * k; d[o + 14] = p.c1[2] * k; d[o + 15] = p.er * smooth((u - 0.25) / 0.75);
        d[o + 16] = h * p.w; d[o + 17] = tall; d[o + 18] = p.cell; d[o + 19] = p.flip;
        b.n++;
      }
      for (const p of ribs) {
        const b = p.glow ? bright : bands, n = p.pts.length, u = p.t / p.life;
        if (n < 2 || b.n + n + 2 > POINTS) continue;
        const a = p.a * smooth(u / p.in) * (1 - smooth((u - p.out) / (1 - p.out))), er = p.er * smooth((u - 0.25) / 0.75);
        const k = p.k, c0 = k === 1 ? p.c0 : p.c0.map(x => x * k), c1 = k === 1 ? p.c1 : p.c1.map(x => x * k);
        let way = 0;
        const mid = i => p.edges ? mix3(p.pts[i][0], p.pts[i][1], 0.5) : p.pts[i];
        for (let i = 0; i < n; i++) {
          const at = mid(i), f = i / (n - 1), q = mid(Math.max(0, i - 1)), r = mid(Math.min(n - 1, i + 1));
          if (i) way += len3(sub3(at, q));
          const end = p.ends ? smooth(f / p.ends) * smooth((1 - f) / p.ends) : 1, w = typeof p.w === "function" ? p.w(f, u) : p.w;
          const put = (al, wide) => p.edges ? b.point(at, (p.pts[i][1][0] - p.pts[i][0][0]) / 2 * wide, (p.pts[i][1][1] - p.pts[i][0][1]) / 2 * wide, (p.pts[i][1][2] - p.pts[i][0][2]) / 2 * wide, -1, c0, al, c1, er, way / p.tile - p.run * p.t, p.cell)
            : b.point(at, r[0] - q[0], r[1] - q[1], r[2] - q[2], w * 0.5 * wide, c0, al, c1, er, way / p.tile - p.run * p.t, p.cell);
          if (i === 0) put(0, 0);
          put(a * (p.fade ? p.fade(f, u) : end), 1);
          if (i === n - 1) put(0, 0);
        }
      }
      for (const p of things) {
        const b = solids[p.kind];
        if (p.t < 0 || b.n >= SOLIDS) continue;
        const d = b.data.array, o = b.n * 12, left = p.life - p.t;
        const s = p.s * (p.grow ? ease(Math.min(1, p.t / p.grow)) : 1) * (p.gone ? smooth(left / p.gone) : 1);
        if (p.dir) turnTo(p.dir, V.q); else V.q.identity();
        if (p.ang) { V.a.set(p.axis[0], p.axis[1], p.axis[2]).normalize(); V.r.setFromAxisAngle(V.a, p.ang); V.q.premultiply(V.r); }
        d[o] = p.p[0]; d[o + 1] = p.p[1]; d[o + 2] = p.p[2]; d[o + 3] = s;
        d[o + 4] = V.q.x; d[o + 5] = V.q.y; d[o + 6] = V.q.z; d[o + 7] = V.q.w;
        d[o + 8] = p.c[0]; d[o + 9] = p.c[1]; d[o + 10] = p.c[2]; d[o + 11] = p.e;
        b.n++;
      }
      for (const b of all) b.done(warmth > 0);
    },
    dispose() {
      group.removeFromParent();
      for (const L of lamps) L.l.removeFromParent();
      for (const b of all) { b.geometry.dispose(); if (b.mesh.material !== mat) b.mesh.material.dispose(); }
      mat.dispose(); fire.mesh.geometry.dispose(); fire.mesh.material.dispose();
    },
  };
  S.write(1);
  return S;
}
