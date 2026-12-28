/* The map's own light and fog, written as nodes.

   In map3d.js, lit(material, how) gives a material two things: a function that
   edits the classic renderer's shader text (onBeforeCompile), and a name for
   the result (customProgramCacheKey, "bh" and then how as JSON).  The WebGPU
   renderer never calls the first.  So the materials below listen for both:
   the name says which of the map's tricks this material wants, and the
   function, called once with an empty shader, hands over the map's own values
   (time, the light of every space, the fog picture).  Nothing in map3d.js has
   to know.

   This file is a translation of the shader text in lit().  When that text
   changes, the translation must follow: KNOWN holds a number for each text it
   was made from, and drift lists every text that no longer matches. */

import * as WG from "../vendor/three.webgpu.js";
import {
  uniform, texture, attribute, varying, vec2, vec3, vec4, float, mix, smoothstep, clamp, pow, select, If, dot, max, min, abs, normalize,
  positionLocal, positionGeometry, positionWorld, positionView, normalLocal, normalGeometry, modelWorldMatrix, diffuseColor, renderGroup, normalView, positionViewDirection, bumpMap, roughness, specularColor, specularColorBlended, uniformArray, cameraViewMatrix,
} from "../vendor/three.tsl.js";

/* ---------- The map's values, once for all materials ---------- */
let uni = null;                       /* map3d.js's own object, { uT: { value }, ... } */
const dot1 = new WG.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
dot1.needsUpdate = true;
const num = v => uniform(v).setGroup(renderGroup);
const N = {
  uT: num(0), uFl: num(1), uY: num(0), uOut: num(0), uSeeOn: num(0),
  uBox: num(new WG.Vector4(0, 0, 1, 1)), uPicBox: num(new WG.Vector4(0, 0, 1, 1)), uSeeBox: num(new WG.Vector4(0, 0, 1, 1)),
  uL: texture(dot1), uA: texture(dot1), uGrain: texture(dot1), uPic: texture(dot1), uSee: texture(dot1),
};
/* Copies the map's values over, before every picture. */
export function feed() {
  if (!uni) return;
  for (const k in N) {
    const v = uni[k] && uni[k].value, n = N[k];
    if (v == null) continue;
    if (v.isVector4) n.value.set(v.x, v.y, v.z, v.w); else n.value = v;
  }
}

/* ---------- Has the text changed? ---------- */
const KNOWN = {
  'bh{"born":1}': "2gq72f", 'bh{"born":1,"pic":1}': "rcm06i", 'bh{"born":1,"thick":1}': "1emnmoi", 'bh{"local":1}': "loxn3s", 'bh{"born":1,"water":1}': "1tq37uu", 'bh{"thick":1}': "1iz7ndb", 'bh{}': "qg6qqe" };
export const drift = { seen: {}, changed: [] };
const sum = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36); };
function read(material, key, edit) {
  if (drift.seen[key]) return;
  const s = { uniforms: {}, vertexShader: "#include <common>\n#include <begin_vertex>", fragmentShader: "#include <common>\n#include <color_fragment>\n#include <opaque_fragment>" };
  edit.call(material, s);
  if (!uni) uni = s.uniforms;
  const id = drift.seen[key] = sum(s.vertexShader + s.fragmentShader);
  const extra = Object.keys(s.uniforms).filter(k => !N[k]);
  if (KNOWN[key] !== id || extra.length) { drift.changed.push(key); console.warn("The map's shader text for " + key + " is " + id + ", not the one three/map/light.js was written from" + (extra.length ? " (new values: " + extra.join(", ") + ")" : "") + "."); }
}

/* ---------- The translation ---------- */
/* the direction a side faces in the world; flat pieces are never smoothed across */
const face = varying(normalize(modelWorldMatrix.mul(vec4(normalLocal, 0)).xyz));
const P = positionWorld;
const inBox = (p, b) => p.sub(b.xy).div(b.zw);

/* pieces rise out of the dark when they are first seen */
const rise = () => { positionLocal.assign(positionLocal.sub(vec3(0, pow(clamp(N.uT.sub(attribute("aBorn", "float")).mul(2.4), 0, 1).oneMinus(), 3).mul(0.9), 0))); };

/* What a part of a thing is made of, told by the colour map3d.js gave it: x is 1 on its browns (wood), y is 1 on
   its dark grays and on the dark brown of the straps around crates (iron).  The people it builds are left out. */
const stuffOf = () => {
  const c = attribute("color", "vec3"), r = c.r.max(0.001), g = c.g.div(r), b = c.b.div(r), top = max(c.r, max(c.g, c.b)), low = min(c.r, min(c.g, c.b));
  const brown = smoothstep(0.36, 0.41, g).mul(smoothstep(0.6, 0.55, g)).mul(smoothstep(0.08, 0.1, b)).mul(smoothstep(0.34, 0.28, b));
  const strap = brown.mul(smoothstep(0.128, 0.12, b)), gray = smoothstep(0.14, 0.115, top).mul(smoothstep(0.55, 0.7, low.div(top.max(0.001))));
  return vec2(brown.sub(strap).max(0), max(strap, gray)).mul(own.oneMinus());
};
/* boards that stand upright on the sides of a thing and lie along its top, a hand wide */
let boards = null;
const boardsAt = () => {
  if (!boards) { const l = new WG.TextureLoader(), get = (n, srgb) => { const x = l.load(new URL("../assets/terrain/" + n + ".jpg", import.meta.url).href, () => { if (look.redraw) look.redraw(); }); x.wrapS = x.wrapT = WG.RepeatWrapping; x.anisotropy = 4; if (srgb) x.colorSpace = WG.SRGBColorSpace; return x; }; boards = { c: get("planks_c", 1), n: get("planks_n") }; }
  const n = varying(normalGeometry), p = positionGeometry, flat = normalize(vec2(n.x, n.z).add(vec2(0, 1e-4))), up = abs(n.y).greaterThan(0.6);
  const q = select(up, p.xz, vec2(p.y, p.x.mul(flat.y).sub(p.z.mul(flat.x)))).mul(vec2(0.8, 1.05)).add(vec2(0.137, 0.031));
  return { c: texture(boards.c, q), n: texture(boards.n, q) };
};

/* grain, patches, a dark foot on walls, a battlemap picture, moving water */
function colour(how, stuff) {
  const a = abs(face).toVar(), g = how.local ? positionGeometry.mul(1.7) : P.mul(0.62);
  const q = select(a.y.greaterThan(0.6), g.xz, select(a.x.greaterThan(a.z), g.zy, g.xy)).toVar();
  const n = N.uGrain.sample(q).r.toVar(), c = diffuseColor.rgb.toVar();
  c.mulAssign(how.local ? mix(0.86, 1.1, n) : mix(0.58, 1.32, n));
  if (!how.local) {
    const n2 = N.uGrain.sample(q.mul(0.13).add(0.37)).r, n3 = N.uGrain.sample(q.yx.mul(0.29).add(0.11)).r;
    c.mulAssign(mix(vec3(0.88, 0.94, 1.05), vec3(1.1, 1.02, 0.88), smoothstep(0.3, 0.7, n2)));
    c.mulAssign(smoothstep(0.55, 0.72, n3).mul(0.24).oneMinus());
  }
  if (how.thick) c.mulAssign(select(a.y.lessThan(0.6), mix(0.6, 1.08, smoothstep(0, 1.05, P.y.sub(N.uY))), float(1)));
  if (how.pic) c.assign(N.uPic.sample(inBox(P.xz, N.uPicBox)).rgb.mul(mix(0.86, 1.08, n)).mul(select(a.y.greaterThan(0.6), float(1), float(0.5))));
  if (how.water) {
    const w = N.uGrain.sample(P.xz.mul(0.33).add(vec2(N.uT.mul(0.021), N.uT.mul(0.013)))).r.add(N.uGrain.sample(P.xz.mul(0.47).sub(vec2(N.uT.mul(0.017), N.uT.mul(0.024)))).r).toVar();
    c.mulAssign(mix(0.72, 1.25, smoothstep(0.7, 1.3, w)));
    c.addAssign(vec3(0.16, 0.22, 0.24).mul(smoothstep(1.12, 1.3, w)));
  }
  if (stuff) {
    const w = boardsAt().c.rgb, y = dot(w, vec3(0.3, 0.55, 0.15));
    /* the boards keep the hue of the thing; what they bring is grain, seams and boards lighter and darker than the next */
    c.assign(mix(c, mix(c, w.mul(1.9), 0.55).mul(clamp(y.mul(15), 0.12, 1.7)).mul(0.78), stuff.x));
    c.assign(mix(c, vec3(0.1, 0.092, 0.086).mul(mix(0.45, 1.5, n)).add(vec3(0.05, 0.018, 0.005).mul(smoothstep(0.5, 0.8, n))), stuff.y));
  }
  diffuseColor.rgb.assign(c);
}

/* the light of the space it stands in, the lamps' own colour, and the fog */
function space(how, light) {
  const o = vec3(light).toVar(), at = (how.thick ? P.xz.add(face.xz.mul(0.34)) : P.xz).toVar();
  const L = N.uL.sample(inBox(at, N.uBox)).level(0).toVar(), M = N.uA.sample(inBox(at, N.uBox)).level(0).toVar();
  if (how.thick) If(face.y.greaterThan(0.5), () => {
    for (const [x, z] of [[0.34, 0], [-0.34, 0], [0, 0.34], [0, -0.34]]) {
      const b = inBox(P.xz.add(vec2(x, z)), N.uBox), l2 = N.uL.sample(b).level(0).toVar();
      If(l2.a.greaterThan(L.a), () => { L.assign(l2); M.assign(N.uA.sample(b).level(0)); });
    }
  });
  if (!how.thick && !how.local) o.mulAssign(select(face.y.greaterThan(0.5), mix(0.56, 1, smoothstep(0.46, 0.72, M.a)), float(1)));
  const S = N.uSee.sample(inBox(at, N.uSeeBox)).level(0);
  const v = max(select(N.uSeeOn.greaterThan(0.5), min(L.a, max(S.r, S.g.mul(0.3))), L.a), N.uOut).toVar();
  o.mulAssign(M.rgb.add(L.rgb.mul(N.uFl)));
  const y = dot(o, vec3(0.3, 0.55, 0.15));
  o.assign(mix(vec3(0.62, 0.74, 1).mul(y), o, smoothstep(0.25, 0.85, v)).mul(v));
  return o.mul(clamp(P.y.sub(N.uY).mul(0.22).add(1), 0.35, 1));
}

/* ---------- With the look on: real lights do the lighting, the map only hides ---------- */
/* look.on is set by look.js before the first material is made.  From then on a
   surface is lit by the scene's lights, and the map's pictures only say how much
   of it this viewer may see. */
export const look = { on: false, rim: uniform(new WG.Color(0.16, 0.22, 0.4)), marks: uniform(0.38), expo: uniform(1), fill: uniform(new WG.Color(0.3, 0.28, 0.26)),
  lampAt: Array.from({ length: 5 }, () => new WG.Vector4(0, 0, 0, 0)), lampCol: Array.from({ length: 5 }, () => new WG.Vector4(1, 0.6, 0.3, 0)), edge: uniform(1), floor: uniform(new WG.Color(0.02, 0.028, 0.05)), redraw: null };
export { N as values };

/* how much of a place may be seen, 0 to 1.  how.thick: a wall reads the space it faces.
   No If in here: a mask (three/map/walls.js) asks for this before a shader is being put together, where If does not work. */
export function sight(how = {}) {
  const at = (how.thick ? P.xz.add(face.xz.mul(0.34)) : P.xz).toVar();
  let L = N.uL.sample(inBox(at, N.uBox)).level(0).a;
  if (how.thick) {
    let top = L;
    for (const [x, z] of [[0.34, 0], [-0.34, 0], [0, 0.34], [0, -0.34]]) top = max(top, N.uL.sample(inBox(P.xz.add(vec2(x, z)), N.uBox)).level(0).a);
    L = select(face.y.greaterThan(0.5), top, L);
  }
  const S = N.uSee.sample(inBox(at, N.uSeeBox)).level(0);
  return max(select(N.uSeeOn.greaterThan(0.5), min(L, max(S.r, S.g.mul(0.3))), L), N.uOut);
}
/* Surface detail for the shapes the map builds, so real light has something to catch on: small
   dents and bumps from the grain picture, and a roughness that changes from spot to spot. */
function detail(how) {
  const a = abs(face), g = how.local ? positionGeometry.mul(4.6) : P.mul(1.9);
  const q = select(a.y.greaterThan(0.6), g.xz, select(a.x.greaterThan(a.z), g.zy, g.xy));
  const fine = N.uGrain.sample(q), wide = N.uGrain.sample(q.mul(0.21).add(0.5)).r;
  return { normal: bumpMap(fine, float(how.local ? 0.35 : 0.8)), rough: mix(how.local ? 0.5 : 0.55, 0.98, smoothstep(0.2, 0.75, wide.mul(0.6).add(fine.r.mul(0.4)))) };
}
/* the same for any place (x, z), such as a step of a ray through the air */
export function sightAt(at) {
  const L = N.uL.sample(inBox(at, N.uBox)).level(0).a, S = N.uSee.sample(inBox(at, N.uSeeBox)).level(0);
  return max(select(N.uSeeOn.greaterThan(0.5), min(L, max(S.r, S.g.mul(0.3))), L), N.uOut);
}
/* A lit surface very near a fire keeps its colour and its shape: far above white its light grows only slowly.
   Only what shines by itself burns out. */
const shoulder = c => { const m = max(c.r, max(c.g, c.b)).mul(look.expo).max(1); return c.mul(m.log().mul(0.55).add(1).div(m)); };
/* a lit colour, hidden where the viewer may not see: remembered places are dim and blue, unknown ones black */
export function veiled(c, how = {}) {
  const o = shoulder(vec3(c).toVar()).toVar(), v = sight(how).toVar(), y = dot(o, vec3(0.3, 0.55, 0.15));
  o.assign(mix(vec3(0.62, 0.74, 1).mul(y).mul(0.7), o, smoothstep(0.25, 0.85, v)).mul(v));
  return how.deep === 0 ? o : o.mul(clamp(P.y.sub(N.uY).mul(0.22).add(1), 0.35, 1));
}
/* Makes any node material obey the map's sight picture.  Call it once for each
   material, before it is first drawn.  how: { thick: 1 } for walls, which stand
   between spaces and read the one they face; { deep: 0 } leaves floors below alone. */
export function veil(material, how = {}) {
  if (!material || material.bhVeil || material.isTaught && material._how) return material;
  material.bhVeil = how;
  const base = material.setupOutput;
  material.setupOutput = function (b, out) { const c = vec4(out).toVar(); return base.call(this, b, vec4(veiled(c.rgb, how), c.a)); };
  material.bhNode = N.uT;      /* see taught below: found by the renderer, so the values stay fresh */
  material.needsUpdate = true;
  return material;
}

/* The ground (three/map/ground.js marks its paint with bhVeil.land and brings its own veil): a wet place mirrors a lamp
   as a soft streak, not as one hard spot. */
{
  const kind = WG.MeshStandardNodeMaterial.prototype, vary = kind.setupVariants, spec = kind.setupSpecular;
  kind.setupSpecular = function (...a) { spec.apply(this, a); if (this.bhVeil && this.bhVeil.land) { const wet = mix(float(0.22), float(1), smoothstep(0.08, 0.42, roughness)); specularColor.mulAssign(wet); specularColorBlended.mulAssign(wet); } };
  kind.setupVariants = function (b) { const r = vary.call(this, b); if (this.bhVeil && this.bhVeil.land) roughness.assign(max(roughness, 0.42)); return r; };
}

/* the same for a thing that is not one of the map's own, such as a new figure */
/* People are lit the way a film lights them, on top of the scene's own lights:
     a rim    a cool light from behind and to the side, on the side away from the warm fires near this person
              (look.lampAt: the five lamps nearest the view, filled by look.js), and a fainter one on the other side.  Strongest on whoever
              stands near the camera
     a fill   gentle, from over the camera's left shoulder, in the colours of the person
     a floor  a little cool light from all around that does not ask for the cloth's colour, so black
              cloth on its dark side still has a shape
   Rim and floor are divided by part of the exposure: they hold when a fire makes the picture close down. */
const FROM = vec3(-0.42, 0.52, 0.74);
/* where the warm light comes from as the camera sees it: -1 left, 1 right */
const warmSide = () => {
  const at = uniformArray(look.lampAt), cs = uniformArray(look.lampCol); let s = float(0), all = float(0.02);
  for (let i = 0; i < 5; i++) { const a = at.element(i), k = cs.element(i), v = a.xyz.sub(P), l = max(v.length(), 0.3), w = a.w.mul(max(k.r.sub(k.b), 0)).div(l.mul(l).add(1)); s = s.add(w.mul(cameraViewMatrix.mul(vec4(v, 0)).x.div(l))); all = all.add(w); }
  return varying(s.div(all));
};
const people = c => {
  const n = normalView, away = positionView.z.negate(), hold = pow(max(look.expo, 0.25), 0.75), open = clamp(dot(n, positionViewDirection), 0, 1).oneMinus();
  const near = mix(float(1.7), float(0.5), smoothstep(2.5, 11, away)), right = smoothstep(0.3, -0.3, warmSide());
  const edgeOf = x => smoothstep(0.3, 0.82, dot(n, normalize(vec3(x, 0.4, -0.4)))).mul(open.mul(open)), main = edgeOf(0.8).mul(mix(float(0.28), float(1), right)), other = edgeOf(-0.8).mul(mix(float(1), float(0.28), right));
  const paint = diffuseColor.rgb.mul(1.2).add(0.3);
  const rim = look.rim.mul(paint).mul(main.add(other).mul(near).mul(look.edge));
  const low = look.floor.mul(diffuseColor.rgb.mul(4).add(0.3)).mul(n.y.mul(0.3).add(0.7)).mul(open.mul(0.8).add(0.6));
  return c.add(diffuseColor.rgb.mul(look.fill).mul(mix(float(1.5), float(0.85), smoothstep(2.5, 9, away))).mul(pow(dot(n, FROM).mul(0.5).add(0.5), 1.4))).add(rim.add(low).div(hold));
};
/* What map3d.js paints on the ground (reach, picks, areas, routes) becomes soft light with the look on.  A filled space
   is a pad with round soft sides, its outline a faint line; both are broken up a little by the grain of the
   ground and hold their strength when the exposure changes.  Told apart by the shape: a filled space has a
   corner in its middle. */
const padOf = o => { const g = o.geometry; if (!o.isInstancedMesh || !g) return 0; if (g.bhPad == null) { const p = g.getAttribute("position"); let mid = false, flat = !!p; if (p) for (let i = 0; i < p.count; i++) { if (Math.abs(p.getY(i)) > 0.001) flat = false; if (Math.abs(p.getX(i)) + Math.abs(p.getZ(i)) < 0.001) mid = true; } g.bhPad = !flat ? 0 : mid ? 1 : 2; } return g.bhPad; };
const pad = uniform(0).onObjectUpdate(({ object }) => padOf(object));
const softPaint = c => {
  const q = abs(positionGeometry.xz).mul(2), r = pow(pow(q.x, 3.2).add(pow(q.y, 3.2)), 1 / 3.2), n = mix(0.6, 1.1, N.uGrain.sample(P.xz.mul(0.7)).r);
  const a = select(pad.greaterThan(1.5), float(0.4), select(pad.greaterThan(0.5), smoothstep(1.0, 0.5, r).mul(0.75), float(1)));
  return vec4(c.rgb.mul(look.marks).mul(select(pad.greaterThan(0.5), n, float(1))).div(pow(max(look.expo, 0.3), 0.6)), c.a.mul(a));
};
const own = uniform(0).onObjectUpdate(({ object }) => object.bhFig || 0);      /* 1 on the parts of a person the map built itself */
export const inSpace = c => { const o = vec4(c).toVar(); return vec4(look.on ? veiled(people(o.rgb), { local: 1 }) : space({ local: 1 }, o.rgb), o.a); };

/* ---------- Materials that can be taught ---------- */
export const taught = Base => class extends Base {
  get isTaught() { return true; }
  get onBeforeCompile() { return this._edit; }
  set onBeforeCompile(f) { this._edit = f; }
  get customProgramCacheKey() { const how = this._how, raw = this._raw; return Object.assign(() => (raw ? this.type + raw() : super.customProgramCacheKey()), { raw, how }); }
  set customProgramCacheKey(f) {
    f = f && f.raw || f;
    const key = typeof f === "function" && !("how" in f) ? String(f()) : "";
    if (!key.startsWith("bh{")) return;
    this._raw = f; this._how = JSON.parse(key.slice(2));
    if (this._edit) read(this, key, this._edit);
    /* The renderer leaves a thing's values alone while its material looks
       unchanged, unless it finds a node on it.  This one is only there to be
       found: without it a wall would keep an old light picture. */
    this.bhNode = N.uT;
    this.needsUpdate = true;
  }
  setup(b) {
    if (look.on && this._how && !this._detail && this.isMeshStandardNodeMaterial && !this._how.water && !this.map) { this._detail = detail(this._how); this.normalNode = this._detail.normal; if (!(this.metalness > 0.3)) this.roughnessNode = this._detail.rough;
      if (this.vertexColors && !this._how.thick && !this._how.pic && !(this.metalness > 0.3)) {
        const s = this._stuff = varying(stuffOf()), w = boardsAt();
        this.normalNode = normalize(mix(this._detail.normal, bumpMap(w.c, float(1.6)), s.x));
        this.roughnessNode = mix(mix(this._detail.rough, w.n.b.mul(0.2).add(0.62), s.x), this._detail.rough.mul(0.62), s.y);
        this.metalnessNode = s.y.mul(0.65);
      } }
    return super.setup(b);
  }
  setupPosition(b) { if (this._how && this._how.born) rise(); return super.setupPosition(b); }
  setupDiffuseColor(b) { super.setupDiffuseColor(b); if (this._how) colour(this._how, look.on && this._stuff); }
  setupOutput(b, out) { if (this._how) { const c = vec4(out).toVar(); out = vec4(look.on ? veiled(this._how.local ? mix(c.rgb, people(c.rgb), own) : c.rgb, this._how) : space(this._how, c.rgb), c.a); }
    /* marks on the ground are paint, not lamps: in the look's linear light they would glare */
    else if (look.on && this.isMeshBasicNodeMaterial && this.transparent && this.toneMapped !== false) { out = softPaint(vec4(out).toVar()); }
    return super.setupOutput(b, out); }
};
