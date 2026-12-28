/* The painted material set.  Every surface in the Forge and on the map gets
   one of these, so things from different packs look like one hand made them.

   Each takes what the pipeline baked into the model's vertex colours
   (R occlusion, G curvature, B accent) and adds what a painter would:
   uneven colour, darker and cooler crevices, lighter worn edges, a little
   dirt.  Nothing is one flat colour.

   dress(root, colors) is the way in.  It makes one painted material for each
   material in a model file and lets every figure that wears that model share
   it: the colours are read from the mesh being drawn.  So a second figure in
   the same coat costs no new shader, and a colour changes at once.
   The makers (outfit, skin, hair, eyes, prop, metal and so on) also take a
   colorSet() of their own, for callers that want a material to themselves. */

import * as THREE from "../vendor/three.webgpu.js";
import { vec2, vec4, attribute, texture, uniform, uniformArray, varying, vertexStage, int, positionGeometry, positionLocal, positionWorld, normalWorld, vec3, float, mix, smoothstep, dot, min, max, texture3D, mat3, mx_worley_noise_vec2, Fn, If, property, select, dFdx, dFdy, abs, log2, pow, sqrt, cross, sign, normalize, uv, normalGeometry, normalView, normalViewGeometry, positionView, positionViewDirection, materialNormal, materialColor, materialRoughness, materialMetalness, diffuseColor } from "../vendor/three.tsl.js";

/* The unevenness in every paint.  Working noise out inside a shader is slow to
   run and very slow to get ready (a dozen of them kept a first picture waiting
   for ten seconds on WebGL 2), so it is worked out once here, as a block of
   8 x 8 x 8 cells that repeats, and looked up.  The block is turned askew, so
   no straight surface ever shows the repeat.  -1 to 1, mostly near 0. */
const CELLS = 8, STEPS = 8, EDGE = CELLS * STEPS;
let block = null;
function noiseBlock() {
  if (block) return block;
  const seq = [...Array(256).keys()];
  let seed = 20231;
  for (let i = 255; i > 0; i--) { seed = (seed * 16807) % 2147483647; const j = seed % (i + 1); [seq[i], seq[j]] = [seq[j], seq[i]]; }
  const ease = x => x * x * x * (x * (x * 6 - 15) + 10), lerp = (a, b, f) => a + (b - a) * f;
  const lean = (i, j, k, x, y, z) => {
    const h = seq[(seq[(seq[i % CELLS] + j % CELLS) & 255] + k % CELLS) & 255] & 15, u = h < 8 ? x : y, v = h < 4 ? y : h === 12 || h === 14 ? x : z;
    return (h & 1 ? -u : u) + (h & 2 ? -v : v);
  };
  const data = new Uint16Array(EDGE ** 3);
  let n = 0;
  for (let c = 0; c < EDGE; c++) for (let b = 0; b < EDGE; b++) for (let a = 0; a < EDGE; a++) {
    const i = Math.floor(a / STEPS), j = Math.floor(b / STEPS), k = Math.floor(c / STEPS), x = a / STEPS - i, y = b / STEPS - j, z = c / STEPS - k, u = ease(x), v = ease(y), w = ease(z);
    const g = (l, m, o) => lean(i + l, j + m, k + o, x - l, y - m, z - o);
    data[n++] = THREE.DataUtils.toHalfFloat(0.982 * lerp(lerp(lerp(g(0, 0, 0), g(1, 0, 0), u), lerp(g(0, 1, 0), g(1, 1, 0), u), v), lerp(lerp(g(0, 0, 1), g(1, 0, 1), u), lerp(g(0, 1, 1), g(1, 1, 1), u), v), w));
  }
  block = new THREE.Data3DTexture(data, EDGE, EDGE, EDGE);
  block.format = THREE.RedFormat; block.type = THREE.HalfFloatType;
  block.wrapS = block.wrapT = block.wrapR = THREE.RepeatWrapping;
  block.minFilter = block.magFilter = THREE.LinearFilter;
  block.needsUpdate = true;
  return block;
}
const ASKEW = mat3(0.36, 0.48, -0.8, -0.8, 0.6, 0, 0.48, 0.64, 0.6);
const noise = p => texture3D(noiseBlock(), ASKEW.mul(p).div(CELLS)).r;
/* three sizes of it, each half as strong and twice as fine as the last */
const noise3 = p => noise(p).add(noise(p.mul(2).add(3.7)).mul(0.5)).add(noise(p.mul(4).add(9.1)).mul(0.25));

/* ---- What a surface is like close to ----

   assets/detail/grain.png holds small tiling heights: threads, folds, the grain
   and the wear of leather, scratches, hammer marks, hair, skin (make_grain.py
   beside it makes them).  They are turned into slopes here, once, and laid on
   from three sides of the thing as it was modelled, so no model needs anything
   new for them.  Two go on every surface, a fine one and a broad one.

   Each pixel works out by itself how many steps of the grain it covers.  Far
   away that is many: the slopes fade, and past "reach" nothing is read at all, so
   a small figure costs what it did before and does not glitter. */
const GRAIN = ["plain", "twill", "rumple", "grain", "scuff", "scratch", "dents", "strand", "skin"], SIDE = 256;
const layer = Object.fromEntries(GRAIN.map((k, i) => [k, i]));
let grain = null, grainRead = null;
/* red and green: the slope (128 is level), blue: the height, alpha: how rough the slopes are, which stays when they blur */
function grainTexture() {
  if (grain) return grain;
  const data = new Uint8Array(SIDE * SIDE * 4 * GRAIN.length).fill(128);
  for (let i = 3; i < data.length; i += 4) data[i] = 0;
  grain = new THREE.DataArrayTexture(data, SIDE, SIDE, GRAIN.length);
  grain.format = THREE.RGBAFormat; grain.type = THREE.UnsignedByteType;
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  grain.minFilter = THREE.LinearMipmapLinearFilter; grain.magFilter = THREE.LinearFilter;
  grain.generateMipmaps = true; grain.needsUpdate = true;
  return grain;
}
/** Reads the grain.  Ends when it is there, or could not be had: surfaces are then smooth, and all else works. */
export function grainReady() {
  return grainRead || (grainRead = (async () => {
    try {
      const img = new Image();
      img.src = new URL("../assets/detail/grain.png", import.meta.url).href;
      await img.decode();
      const c = document.createElement("canvas"); c.width = SIDE; c.height = SIDE * GRAIN.length;
      const g = c.getContext("2d", { willReadFrequently: true });
      g.drawImage(img, 0, 0);
      const from = g.getImageData(0, 0, SIDE, c.height).data, to = grainTexture().image.data, last = SIDE - 1, many = SIDE * SIDE;
      const dx = new Float32Array(many), dy = new Float32Array(many);
      for (let l = 0; l < GRAIN.length; l++) {
        const h = (x, y) => from[((l * SIDE + (y & last)) * SIDE + (x & last)) * 4], steep = new Uint32Array(512);
        for (let y = 0, i = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++, i++) { dx[i] = h(x + 1, y) - h(x - 1, y); dy[i] = h(x, y + 1) - h(x, y - 1); steep[Math.min(511, Math.hypot(dx[i], dy[i]) | 0)]++; }
        /* the steepest two in a hundred are cut off, so every layer uses the whole range */
        let top = 511, over = 0;
        while (top > 1 && (over += steep[top]) < many * 0.02) top--;
        for (let i = 0; i < many; i++) {
          const a = dx[i] / top, b = dy[i] / top, long = Math.max(1, Math.hypot(a, b)), at = (l * many + i) * 4;
          to[at] = 128 + 127 * a / long; to[at + 1] = 128 + 127 * b / long; to[at + 2] = from[(l * many + i) * 4]; to[at + 3] = 255 * Math.min(1, a * a + b * b);
        }
      }
      grainTexture().needsUpdate = true;
    } catch (e) { console.warn("The grain of the surfaces could not be read.", e); }
  })());
}
/* up to how many halvings of the picture it is still read; the map's quality step decides */
const REACH = { low: -20, medium: 4.2, high: 6 };
const reach = uniform(REACH.high).onFrameUpdate(() => { const q = typeof window !== "undefined" && window.BHLOOK && window.BHLOOK.q; return q && q.name in REACH ? REACH[q.name] : REACH.high; });

/* what the fragment hands from its colour on to its normal and its roughness */
const bumps = property("vec3", "bhBumps"), roughly = property("float", "bhRoughly");

/* Inside Fn only.  k: fine and broad (layers), fineBy and broadBy (how often each
   repeats in a metre), fineUp and broadUp (how steep, 1 is 45 degrees).
   Gives { fine, broad } heights 0 to 1 (0.5 where nothing is read) and leaves the slopes in bumps. */
function rub(k) {
  const px = dFdx(made3d).toVar(), py = dFdy(made3d).toVar();
  const xx = dot(px, px).toVar(), yy = dot(py, py).toVar(), step = pow(max(xx.mul(yy), 1e-24), 0.25).toVar();      /* metres one pixel covers */
  const face = pow(abs(normalGeometry), vec3(6)).toVar();
  face.divAssign(max(face.x.add(face.y).add(face.z), 1e-4));
  const slope = vec3(0).toVar(), lost = float(0).toVar(), heights = [];
  for (const [what, by, up] of [[k.fine, k.fineBy, k.fineUp], [k.broad, k.broadBy, k.broadUp]]) {
    const height = float(0.5).toVar(), lod = log2(step.mul(by).mul(SIDE)).toVar();
    If(lod.lessThan(reach), () => {
      const P = made3d.mul(by).toVar(), sum = vec3(0).toVar(), tall = float(0).toVar(), rough = float(0).toVar(), all = float(0).toVar();
      const from = (share, at, lay) => If(share.greaterThan(0.04), () => {
        const s = texture(grainTexture(), at).depth(int(what)).level(max(lod, 0)).toVar(), d = s.xy.sub(128 / 255).mul(share.mul(2)).toVar();
        sum.addAssign(lay(d)); tall.addAssign(s.z.mul(share)); rough.addAssign(s.w.mul(share)); all.addAssign(share);
      });
      from(face.x, P.zy, d => vec3(0, d.y, d.x));
      from(face.y, P.xz, d => vec3(d.x, 0, d.y));
      from(face.z, P.xy, d => vec3(d.x, d.y, 0));
      const near = smoothstep(reach, reach.sub(1.6), lod).toVar();
      slope.addAssign(sum.mul(up).mul(near));
      height.assign(mix(float(0.5), tall.div(max(all, 0.01)), near));
      /* what the blur took out of the slopes makes the surface duller instead */
      lost.addAssign(rough.sub(dot(sum, sum)).max(0).mul(up).mul(up));
    });
    heights.push(height);
  }
  bumps.assign(vec3(dot(slope, px), dot(slope, py), xx.add(yy)));
  return { fine: heights[0], broad: heights[1], lost };
}
/* The normal, tilted by the slopes rub() found.  They are told along the picture,
   so it does not matter how the bones have turned the thing since it was modelled. */
const bumped = () => Fn(() => {
  const sx = dFdx(positionView).toVar(), sy = dFdy(positionView).toVar(), N = materialNormal.toVar();
  const size = sqrt(dot(sx, sx).add(dot(sy, sy)).div(max(bumps.z, 1e-12)));
  const a = cross(sy, N).toVar(), b = cross(N, sx).toVar(), area = dot(sx, a).toVar();
  return normalize(N.mul(max(abs(area), 1e-14)).sub(a.mul(bumps.x).add(b.mul(bumps.y)).mul(sign(area)).mul(size)));
})();
/* 0 looking straight at it, 1 along it */
const graze = () => dot(normalize(normalViewGeometry), positionViewDirection).abs().oneMinus().clamp(0, 1);
/* Even black wool gives some light back.  Only near-black dyes get it: on a colour it would lie like dust. */
const dyed = c => c.mul(0.94).add(vec3(0.016, 0.0145, 0.0135).mul(smoothstep(0.085, 0.015, max(c.r, max(c.g, c.b)))));
/* a colour a little fuller, its brightness kept */
const fuller = (c, k) => max(mix(vec3(dot(c, LUMA)), c, k), 0);
/* 1 where a plate ends or folds: hammering and wear show there, and leave its face smooth */
const rims = () => smoothstep(0.54, 0.7, paint().g);

const LUMA = vec3(0.2126, 0.7152, 0.0722);
const paint = () => attribute("color", "vec4");

const DEFAULTS = {
  skin: "#ffffff", hair: "#3a2a20", eyes: "#ffffff", cloth1: "#6b2f22", cloth2: "#1c2a4a",
  leather: "#ffffff", metal: "#c79a3c", glow: "#ffb45a",
};
const PLAIN = {};
for (const k in DEFAULTS) PLAIN[k] = { value: new THREE.Color(DEFAULTS[k]) };

/* the colours of whichever mesh is being drawn (dress() leaves them on it) */
const OWN = {};
for (const k in DEFAULTS) OWN[k] = uniform(new THREE.Color(DEFAULTS[k])).onObjectUpdate(({ object }) => ((object.bhTint && object.bhTint[k]) || PLAIN[k]).value);

/* Where a point sits on the thing as it was modelled, in metres.  The paint is
   laid on there, so it neither swims when a figure moves nor changes grain
   with the packed numbers a small file stores its points in. */
const gridSize = uniform(1).onObjectUpdate(({ object }) => object.bhGrid ? object.bhGrid.s : 1);
const NOWHERE = new THREE.Vector3();
const gridFrom = uniform(new THREE.Vector3()).onObjectUpdate(({ object }) => object.bhGrid ? object.bhGrid.o : NOWHERE);

/* Clothes lie over skin and over each other with only millimetres between, so
   a bent back or a broad chest can push an inner layer through an outer one.
   Each inner layer is therefore moved straight away from the eye by its tuck
   (mesh.bhTuck, metres).  Nothing changes place on the screen; the outer
   layer simply always wins.  Armour has a tuck below 0: it comes nearer. */
const EYE = new THREE.Vector3(), INV = new THREE.Matrix4();
const tuckBy = uniform(0).onObjectUpdate(({ object }) => object.bhTuck || 0);
const eyeAt = uniform(new THREE.Vector3()).onObjectUpdate(({ object, camera }) => EYE.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(INV.copy(object.matrixWorld).invert()));
/* where parts are joined into one mesh each keeps its own tuck, in the paint's
   fourth channel (1 is none, 0 is TUCK_MOST) */
export const TUCK_MOST = 0.051;
const tucked = () => positionLocal.add(positionLocal.sub(eyeAt).normalize().mul(tuckBy.add(paint().a.oneMinus().mul(TUCK_MOST))));

const made3d = varying(positionGeometry.mul(gridSize).add(gridFrom));

/* base: a colour node.  Returns the painted colour and the masks used, so a
   material can also vary its roughness with them. */
function painted(base, o = {}) {
  const vc = paint();
  const P = o.world ? positionWorld : made3d;
  const blot = noise3(P.mul(o.blot ?? 5.5)).mul(0.5).add(0.5);
  const fine = noise(P.mul(o.fine ?? 70)).mul(0.5).add(0.5);
  const drift = smoothstep(0.25, 0.75, noise(P.mul(2.3).add(17)).mul(0.5).add(0.5));
  let c = base.mul(mix(float(o.dark ?? 0.8), float(o.light ?? 1.14), blot));
  c = c.mul(mix(vec3(1.06, 0.99, 0.92), vec3(0.93, 1.0, 1.08), drift.mul(o.drift ?? 1)));
  const open = smoothstep(0.3, 0.95, vc.r);                               /* 0 deep in a crevice */
  c = mix(c.mul(o.crevice ?? vec3(0.2, 0.2, 0.34)), c, open);
  const edge = smoothstep(0.57, 0.8, vc.g).mul(mix(float(0.35), float(1), fine)).mul(o.wear ?? 0.5).mul(o.rubbed ?? 1);
  c = mix(c, c.mul(1.5).add(0.025), edge);
  const crease = smoothstep(0.47, 0.28, vc.g);
  c = c.mul(mix(float(1), float(0.7), crease.mul(o.crease ?? 1)));
  return { color: c, open, edge, crease, fine, blot };
}

function carry(src, dst) {
  for (const k of ["normalMap", "roughnessMap", "metalnessMap", "aoMap", "side", "alphaTest", "transparent"]) if (src[k] != null) dst[k] = src[k];
  if (src.normalScale) dst.normalScale.copy(src.normalScale);
  dst.name = src.name;
  return dst;
}

/* The painted skin in another tone.  White leaves it as painted.  Darker tones
   lose some of the painting's orange, or deep brown would turn to brick. */
function toned(tex, tone) {
  const deep = dot(tone, LUMA).oneMinus().clamp(0, 1);
  return mix(tex, vec3(dot(tex, LUMA)), deep.mul(0.45)).mul(tone);
}

/* Clothes and armour.  The pipeline put a mask of colour zones in the
   emissive slot: R is the main cloth, G the second, B bare skin.  The engine
   repaints the cloth in the figure's own colours and keeps the painted folds,
   gives the skin the figure's skin colour, and tints the rest (leather,
   buckles) with its leather colour. */
export function outfit(src, colors = OWN) {
  const m = carry(src, new THREE.MeshStandardNodeMaterial());
  m.positionNode = tucked();
  m.roughness = 1; m.metalness = 1;
  const mask = src.emissiveMap;
  m.colorNode = Fn(() => {
    const tex = texture(src.map).rgb.toVar(), orm = (src.roughnessMap ? texture(src.roughnessMap).rgb : vec3(1, 0.8, 0)).toVar();
    let base = tex;
    const z = (mask ? texture(mask).rgb : vec3(0)).toVar();
    if (mask) {
      const lum = dot(tex, LUMA);
      if (colors.leather) base = mix(tex.mul(colors.leather).add(0.008), tex, z.r.add(z.g).add(z.b).clamp(0, 1));
      base = mix(base, toned(tex, colors.skin), z.b);
      /* each outfit is painted light or dark; measured against its own middle
         value, every one takes a colour equally well */
      const mid = (src.userData && src.userData.bh_lum) || [0.065, 0.0115];
      const fold = (m, a, b) => lum.div(uniform(m)).clamp(a, b).mul(0.65);
      base = mix(base, dyed(colors.cloth1).mul(fold(mid[0], 0.45, 3.2)), z.r);
      base = mix(base, dyed(colors.cloth2).mul(fold(mid[1], 0.5, 3.2)), z.g);
    }
    /* what lies under this pixel: the main cloth is a plain weave, the second a twill, the rest leather, and its buckles metal */
    const cloth = z.r.add(z.g).clamp(0, 1).toVar(), soft = cloth.greaterThan(0.5), steel = orm.b.greaterThan(0.5).and(cloth.lessThanEqual(0.5));
    const of = (c1, c2, hide, iron) => select(steel, float(iron), select(soft, select(z.r.greaterThan(z.g), float(c1), float(c2)), float(hide)));
    const g = rub({ fine: of(layer.plain, layer.twill, layer.grain, layer.scratch), broad: of(layer.rumple, layer.rumple, layer.scuff, layer.dents),
      fineBy: of(11, 11, 12, 6), broadBy: of(2.3, 2.6, 3.1, 7), fineUp: of(0.42, 0.4, 0.4, 0.09), broadUp: of(0.3, 0.3, 0.26, 0.035).mul(select(steel, rims().mul(1.4).add(1), float(1))) });
    const p = painted(base, { wear: mix(float(0.75), float(0.4), cloth), blot: 7, rubbed: g.broad.mul(1.5).add(0.25) });
    const worn = smoothstep(0.42, 0.75, noise(made3d.mul(4.3).add(50)).mul(0.5).add(0.5).mul(0.6).add(g.broad.mul(0.4)));
    /* cloth: dark between the threads and in the folds, faded where it is rubbed (its edges, and a little in patches), light where its fluff is seen from the side */
    const threads = mix(float(0.7), float(1.26), g.fine).mul(mix(float(0.88), float(1.07), g.broad));
    const faded = mix(p.color, vec3(dot(p.color, LUMA)).mul(vec3(1.1, 1.02, 0.92)), 0.14).mul(1.28).add(0.005);
    const fluff = pow(graze(), 3).mul(mix(float(0.5), float(1.3), g.fine)).mul(1.1).add(1);
    const woven = mix(fuller(p.color, 1.22), faded, worn.mul(0.16).add(p.edge.mul(0.5)).clamp(0, 1)).mul(threads).mul(fluff);
    /* leather: dark furrows, pale scuffs, and a dry bloom on what stands out */
    const scuffed = smoothstep(0.56, 0.85, g.broad).mul(0.55).add(p.edge.mul(0.5));
    const hide = mix(p.color.mul(mix(float(0.6), float(1.2), g.fine)).mul(mix(float(0.66), float(1.12), g.broad)), p.color.mul(1.7).add(vec3(0.03, 0.022, 0.014)), scuffed.mul(g.fine));
    const iron = p.color.mul(mix(float(0.45), float(1.2), g.fine)).mul(mix(float(0.8), float(1.12), g.broad));
    /* the road: dust and dried mud up from the soles */
    const mud = smoothstep(0.34, 0.0, made3d.y.add(noise(made3d.mul(9)).mul(0.14))).mul(mix(float(0.3), float(1), g.broad.oneMinus())).mul(select(steel, float(0.15), float(0.36))).toVar();
    const dull = orm.g.mul(mix(float(1), float(0.74), p.edge)).sub(g.fine.sub(0.5).mul(0.22)).add(g.broad.sub(0.5).mul(0.18));
    const r = mix(select(steel, orm.g.mul(0.72).sub(g.fine.sub(0.5).mul(0.35)), dull.mul(0.9)), mix(float(0.97), float(0.8), g.fine), cloth);
    roughly.assign(sqrt(pow(r.add(mud.mul(0.4)).clamp(0.12, 1), 2).add(g.lost.mul(0.35))).clamp(0.12, 1));
    return mix(mix(select(steel, iron, hide), woven, cloth), vec3(0.13, 0.098, 0.068).mul(mix(float(0.7), float(1.2), g.fine)), mud);
  })();
  m.normalNode = bumped();
  m.roughnessNode = roughly;
  /* only what is not cloth or skin can be metal, whatever specks the painting has */
  m.metalnessNode = src.roughnessMap ? (mask ? texture(src.roughnessMap).b.mul(dot(texture(mask).rgb, vec3(1)).oneMinus().clamp(0, 1)) : texture(src.roughnessMap).b) : float(0);
  m.emissive = new THREE.Color(0, 0, 0);
  return m;
}

/* where the head's bone is, in the paint's own metres (figure.js leaves it on the mesh) */
const headAt = uniform(new THREE.Vector3()).onObjectUpdate(({ object }) => object.bhHead || NOWHERE), headOn = uniform(0).onObjectUpdate(({ object }) => object.bhHead ? 1 : 0);
/* Light goes a little way into skin and comes out again beside where it went in,
   red furthest: so the edge between light and shade is soft and warm. */
class Flesh extends THREE.MeshSSSNodeMaterial {
  setupLightingModel(b) {
    const model = super.setupLightingModel(b), direct = model.direct;
    model.direct = function (o, ...rest) {
      const at = dot(normalView, o.lightDirection), round = pow(at.add(0.42).div(1.42).max(0), 1.4).sub(at.max(0)).max(0);
      o.reflectedLight.directDiffuse.addAssign(diffuseColor.rgb.mul(vec3(0.42, 0.15, 0.08)).mul(round).mul(o.lightColor).div(Math.PI));
      return direct.call(this, o, ...rest);
    };
    return model;
  }
}

/* Skin: warm under the surface.  Light from behind glows through thin parts
   (ears, nose, fingers), which the curvature channel finds. */
export function skin(src, colors = OWN) {
  const m = carry(src, new Flesh());
  m.positionNode = tucked();
  const vc = paint();
  m.colorNode = Fn(() => {
    const tex = texture(src.map).rgb, base = toned(tex, colors.skin);
    const p = painted(base, { wear: 0.0, dark: 0.9, light: 1.08, drift: 0.5, crevice: vec3(0.42, 0.2, 0.2), crease: 0.4, blot: 9 });
    const g = rub({ fine: float(layer.skin), broad: float(layer.scuff), fineBy: float(17), broadBy: float(5), fineUp: float(0.17), broadUp: float(0.05) });
    /* a face is not one colour: blood near the surface in nose, cheeks and lips, shade
       round the eyes.  S is measured from the head's own bone, both halves alike. */
    const H = made3d.sub(headAt).toVar(), S = vec3(abs(H.x), H.y, H.z).toVar();
    const near = (x, y, z, r) => smoothstep(r, r * 0.25, S.sub(vec3(x, y, z)).length()).mul(headOn);
    const flush = near(0, 0.06, 0.128, 0.034).mul(0.8).add(near(0.05, 0.055, 0.085, 0.045)).add(near(0.09, 0.07, 0, 0.04).mul(0.8)).clamp(0, 1);
    const lips = smoothstep(1, 0.55, S.sub(vec3(0, 0.031, 0.111)).div(vec3(0.027, 0.0105, 0.03)).length()).mul(headOn).toVar();
    const socket = near(0.034, 0.101, 0.082, 0.034).mul(0.55);
    const c = p.color.toVar();
    c.mulAssign(mix(vec3(1), vec3(1.16, 0.8, 0.74), flush.mul(0.34)));
    c.mulAssign(mix(vec3(1), vec3(1.02, 0.64, 0.62), lips.mul(0.75)));
    c.mulAssign(mix(vec3(1), vec3(0.72, 0.6, 0.64), socket));
    c.mulAssign(mix(float(0.9), float(1.06), g.fine));
    /* a little oil on forehead, nose, cheekbones and lower lip */
    const oil = near(0, 0.155, 0.1, 0.06).mul(0.75).add(near(0, 0.075, 0.12, 0.035)).add(near(0.052, 0.078, 0.085, 0.045).mul(0.35)).add(lips).clamp(0, 1);
    roughly.assign(mix(float(0.62), float(0.42), oil).add(p.fine.sub(0.5).mul(0.12)).sub(g.fine.sub(0.5).mul(0.16)).clamp(0.2, 1));
    return c;
  })();
  m.normalNode = bumped();
  m.roughnessNode = roughly;
  m.metalness = 0;
  const thin = smoothstep(0.55, 0.85, vc.g);
  m.thicknessColorNode = vec3(1.0, 0.24, 0.12).mul(dot(colors.skin, LUMA).mul(0.85).add(0.15)).mul(mix(float(0.1), float(0.9), thin));
  m.thicknessDistortionNode = float(0.25);
  m.thicknessAmbientNode = float(0.0);
  m.thicknessAttenuationNode = float(0.9);
  m.thicknessPowerNode = float(3);
  m.thicknessScaleNode = float(2.2);
  return m;
}

/* Hair: strands run along the hair's own picture, light and dark by turns, and
   the light breaks on them in a band.  [across, along]: how often they repeat over it. */
const HAIR = vec2(100, 24), STRANDS = 0.03;      /* how much a strand stands out */
export function hair(src, colors = OWN) {
  const m = carry(src, new THREE.MeshStandardNodeMaterial());
  m.metalness = 0;
  m.colorNode = Fn(() => {
    const lum = dot(texture(src.map).rgb, LUMA);
    const p = painted(dyed(colors.hair).mul(lum.mul(2.6).clamp(0.25, 2.2)), { wear: 0.25, blot: 14, crevice: vec3(0.25, 0.2, 0.28) });
    const at = uv().mul(HAIR).toVar(), dx = dFdx(at).toVar(), dy = dFdy(at).toVar(), px = dFdx(made3d).toVar(), py = dFdy(made3d).toVar();
    const lod = log2(pow(max(dot(dx, dx).mul(dot(dy, dy)), 1e-20), 0.25).mul(SIDE)).toVar(), s = vec4(128 / 255, 128 / 255, 0.5, 0).toVar();
    If(lod.lessThan(reach), () => { s.assign(texture(grainTexture(), at).depth(int(layer.strand)).level(max(lod, 0))); });
    const d = s.xy.sub(128 / 255).mul(2 * STRANDS);
    bumps.assign(vec3(dot(d, dx), dot(d, dy), dot(px, px).add(dot(py, py))));
    roughly.assign(mix(float(0.54), float(0.35), s.z).add(p.fine.sub(0.5).mul(0.1)).add(s.w.mul(0.08)).clamp(0.2, 1));
    return p.color.mul(mix(float(0.5), float(1.5), s.z)).mul(pow(graze(), 3).mul(0.7).add(1));
  })();
  m.normalNode = bumped();
  m.roughnessNode = roughly;
  return m;
}

/* Eyes: deep and wet, so the main light always leaves a catch light.  The
   eye colour tints the iris only: the iris is the dark disc of the painting,
   the white of the eye and the lids are far lighter.  A strong tint takes the
   painting's brown out first, or a blue eye would come out nearly black. */
export function eyes(src, colors = OWN) {
  const m = carry(src, new THREE.MeshPhysicalNodeMaterial());
  m.positionNode = tucked();
  const tex = texture(src.map).rgb;
  let c = tex;
  if (colors && colors.eyes) {
    const t = colors.eyes, lum = dot(tex, LUMA);
    const most = max(t.r, max(t.g, t.b)), least = min(t.r, min(t.g, t.b));
    const strong = smoothstep(0.04, 0.4, most.sub(least).div(max(most, 0.001)));
    const iris = smoothstep(0.15, 0.1, lum);
    c = mix(tex, mix(tex, vec3(lum.mul(5)), strong).mul(t), iris);
  }
  m.colorNode = c.mul(1.08);
  /* the small window every painter puts in an eye, up and to one side */
  const glint = smoothstep(0.93, 0.985, dot(normalize(normalViewGeometry), normalize(vec3(-0.28, 0.42, 0.86))));
  m.emissiveNode = vec3(1, 0.95, 0.88).mul(glint).mul(0.16);
  m.roughness = 0.12; m.metalness = 0;
  m.clearcoat = 1; m.clearcoatRoughness = 0.03;
  m.normalMap = null;
  return m;
}

/* Props that came with painted textures (steel, bronze, wood).  B marks the
   parts that take the owner's metal colour, such as a sword's hilt. */
export function prop(src, colors = OWN) {
  const m = carry(src, new THREE.MeshStandardNodeMaterial());
  const vc = paint();
  const tex = src.map ? texture(src.map).rgb : uniform(src.color ? src.color.clone() : new THREE.Color("#8a8078"));
  const orm = src.roughnessMap ? texture(src.roughnessMap) : vec3(1, 0.6, 0);
  let base = tex;
  if (colors && colors.metal) base = mix(base, colors.metal.mul(dot(tex, LUMA).mul(2.4).clamp(0.3, 2.2)), vc.b.mul(orm.b));
  m.roughness = 1; m.metalness = 1;
  m.colorNode = Fn(() => {
    const hard = orm.b.greaterThan(0.5), of = (a, b) => select(hard, float(a), float(b));
    const g = rub({ fine: of(layer.scratch, layer.grain), broad: of(layer.dents, layer.scuff), fineBy: of(7, 9), broadBy: of(6, 3.4), fineUp: of(0.12, 0.3), broadUp: of(0.035, 0.2).mul(select(hard, rims().mul(1.4).add(1), float(1))) });
    const p = painted(base, { wear: 0.7, blot: 9, crevice: vec3(0.16, 0.17, 0.26), rubbed: g.broad.mul(1.3).add(0.35) });
    roughly.assign(sqrt(pow(orm.g.mul(mix(float(1), float(0.55), p.edge)).sub(g.fine.sub(0.5).mul(0.3)).add(p.open.oneMinus().mul(0.2)).clamp(0.1, 1), 2).add(g.lost.mul(0.35))).clamp(0.1, 1));
    return p.color.mul(mix(float(0.55), float(1.18), g.fine)).mul(mix(float(0.8), float(1.12), g.broad));
  })();
  m.normalNode = bumped();
  m.roughnessNode = roughly;
  m.metalnessNode = orm.b;
  return m;
}

/* Things modelled without any texture file.  The material's name says what it
   is made of; the colour and its unevenness are painted here.
     color  a colour, or the name of one of the figure's own colours
     streaks  long ones along Y, the way wood splits
     grain  the fine layer and the broad one, how often each repeats in a metre, how steep each is */
const STUFF = {
  steel:   { color: "#a3abb5", metal: 1, rough: [0.26, 0.46], wear: 0.7, blot: 11, grain: ["scratch", "dents", 6, 7, 0.09, 0.045] },
  iron:    { color: "#55575e", metal: 1, rough: [0.44, 0.68], wear: 0.8, blot: 9, rust: 0.55, grain: ["scratch", "dents", 6, 6, 0.18, 0.26] },
  gold:    { color: "metal",   metal: 1, rough: [0.24, 0.44], wear: 0.8, blot: 12, grain: ["scratch", "dents", 8, 9, 0.09, 0.045] },
  wood:    { color: "#6d4627", metal: 0, rough: [0.56, 0.8], wear: 0.5, streaks: 1, blot: 6, grain: ["strand", "scuff", 7, 2.5, 0.45, 0.16] },
  leather: { color: "#5e3a24", metal: 0, rough: [0.46, 0.68], wear: 0.55, blot: 8, grain: ["grain", "scuff", 11, 3.4, 0.42, 0.26] },
  cloth1:  { color: "cloth1",  metal: 0, rough: [0.78, 0.94], wear: 0.3, blot: 5, weave: 1, grain: ["plain", "scuff", 11, 2.3, 0.4, 0.14] },
  cloth2:  { color: "cloth2",  metal: 0, rough: [0.78, 0.94], wear: 0.3, blot: 5, weave: 1, grain: ["plain", "scuff", 11, 2.3, 0.4, 0.14] },
  bone:    { color: "#cfc09c", metal: 0, rough: [0.46, 0.64], wear: 0.35, blot: 9, streaks: 0.35, grain: ["strand", "scuff", 9, 4, 0.22, 0.14] },
  stone:   { color: "#726c66", metal: 0, rough: [0.7, 0.92], wear: 0.7, blot: 7, grain: ["grain", "scuff", 5, 3, 0.4, 0.3] },
  glow:    { color: "glow",    metal: 0, rough: [0.2, 0.35], wear: 0, blot: 16, glow: 1, grain: ["skin", "scuff", 9, 4, 0, 0] },
};
export const STUFFS = Object.keys(STUFF);

/* One shader serves them all, told apart by numbers only: the first sword a
   page draws pays for every staff, shield and hat after it. */
export function stuff(name, src = {}, colors = OWN) {
  const s = STUFF[name] || STUFF.iron, m = carry(src, new THREE.MeshStandardNodeMaterial());
  const plain = colors[s.color] || (DEFAULTS[s.color] ? OWN[s.color] : uniform(new THREE.Color(s.color)));
  return stuffed(m, plain, k => uniform(numbers(s)[k]), uniform(creviceOf(s)));
}
const NUMBERS = ["metal", "rough0", "rough1", "wear", "blot", "rust", "streaks", "weave", "glow", "fine", "broad", "fineBy", "broadBy", "fineUp", "broadUp"];
const AT = { fine: 0, broad: 1, fineBy: 2, broadBy: 3, fineUp: 4, broadUp: 5 };
const numbers = s => Object.fromEntries(NUMBERS.map(k => [k, k === "rough0" ? s.rough[0] : k === "rough1" ? s.rough[1] : k in AT ? (AT[k] < 2 ? layer[s.grain[AT[k]]] : s.grain[AT[k]]) : s[k] || 0]));
const creviceOf = s => s.metal ? new THREE.Vector3(0.16, 0.17, 0.26) : new THREE.Vector3(0.22, 0.2, 0.32);

/* The same paint for a thing made of several stuffs in one mesh: every point
   says which stuff it is ("bhStuff", its place in STUFFS), and the numbers are
   looked up.  One thing is then one draw call, whatever it is made of. */
let mixed = null;
export function stuffMixed() {
  if (mixed) return mixed;
  const all = Object.values(STUFF), at = int(attribute("bhStuff", "float").add(0.5)), look = list => vertexStage(uniformArray(list).element(at));
  const nums = all.map(numbers);
  const packs = [0, 4, 8, 12].map(k => look(nums.map(n => new THREE.Vector4(...[0, 1, 2, 3].map(j => n[NUMBERS[k + j]] || 0)))));
  /* a fixed colour, or how much of each of the figure's own */
  const own = ["metal", "cloth1", "cloth2", "glow"];
  const fixed = look(all.map(s => { const c = new THREE.Color(own.includes(s.color) ? 0 : s.color); return new THREE.Vector3(c.r, c.g, c.b); }));
  const share = look(all.map(s => new THREE.Vector4(...own.map(k => s.color === k ? 1 : 0))));
  const plain = fixed.add(OWN.metal.mul(share.x)).add(OWN.cloth1.mul(share.y)).add(OWN.cloth2.mul(share.z)).add(OWN.glow.mul(share.w));
  mixed = stuffed(new THREE.MeshStandardNodeMaterial(), plain, k => { const i = NUMBERS.indexOf(k); return packs[i >> 2]["xyzw"[i % 4]]; }, look(all.map(creviceOf)));
  mixed.name = "mat_mixed";
  ours.add(mixed);
  return mixed;
}

function stuffed(m, plain, n, crevice) {
  m.positionNode = tucked();
  const glow = n("glow"), metal = n("metal"), weave = n("weave");
  m.colorNode = Fn(() => {
    const P = made3d, streaks = n("streaks");
    const g = rub({ fine: n("fine").add(0.5), broad: n("broad").add(0.5), fineBy: n("fineBy"), broadBy: n("broadBy"), fineUp: n("fineUp"), broadUp: n("broadUp") });
    const wave = noise(P.mul(vec3(9, 1.6, 9))).mul(2.2);
    const line = noise(vec3(P.x.mul(85).add(wave), P.y.mul(3.2), P.z.mul(85).add(wave))).mul(0.5).add(0.5);
    let base = mix(plain, dyed(plain), weave).mul(mix(float(1), mix(float(0.62), float(1.25), line), streaks));
    const red = smoothstep(0.55, 0.85, noise3(P.mul(13).add(31)).mul(0.5).add(0.5)).mul(n("rust"));
    base = mix(base, base.mul(vec3(1.5, 0.82, 0.5)), red);
    const p = painted(base, { wear: n("wear"), blot: n("blot"), crevice, rubbed: g.broad.mul(1.3).add(0.35) });
    /* metal keeps its dirt in the scratches and hollows and shines on what stands out; the rest darkens in its furrows */
    const c = p.color.mul(mix(mix(float(0.62), float(1.24), g.fine), mix(float(0.42), float(1.16), g.fine), metal)).mul(mix(float(0.74), float(1.16), g.broad)).toVar();
    const old = smoothstep(0.5, 0.85, noise(P.mul(17).add(8)).mul(0.5).add(0.5)).mul(g.broad.oneMinus()).mul(metal).toVar();
    c.mulAssign(mix(vec3(1), vec3(0.5, 0.42, 0.36), old));
    c.mulAssign(pow(graze(), 3).mul(weave).add(1));
    const r = mix(n("rough0"), n("rough1"), p.blot.mul(0.6).add(p.fine.mul(0.4))).mul(mix(float(1), float(0.7), p.edge)).add(p.open.oneMinus().mul(0.2)).sub(g.fine.sub(0.5).mul(0.24)).add(old.mul(0.25));
    roughly.assign(sqrt(pow(r.clamp(0.1, 1), 2).add(g.lost.mul(0.35))).clamp(0.1, 1));
    return mix(c, plain.mul(0.35), glow);
  })();
  m.normalNode = bumped();
  const pulse = noise3(made3d.mul(n("blot"))).mul(0.5).add(0.5);
  m.emissiveNode = plain.mul(mix(float(1.4), float(3.2), pulse)).mul(glow);
  m.roughnessNode = roughly;
  m.metalnessNode = n("metal");
  return m;
}

/* A model made of mat_ stuffs only, as one mesh: gives { geometry } in the
   model's own metres, or null when some of it has painted textures. */
export function joinStuff(scene) {
  const list = [], M = new THREE.Matrix4(), N = new THREE.Matrix3(), v = new THREE.Vector3();
  scene.updateMatrixWorld(true);
  const back = scene.matrixWorld.clone().invert();
  let whole = true;
  scene.traverse(o => { if (o.isMesh) { const [kind, what] = (o.material.name || "").split(/[_.]/), i = STUFFS.indexOf(what); if (kind === "mat" && i >= 0) list.push([o, i]); else whole = false; } });
  if (!whole || !list.length) return null;
  const total = list.reduce((n, [o]) => n + o.geometry.attributes.position.count, 0), geometry = new THREE.BufferGeometry();
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), col = new Uint8Array(total * 4), what = new Float32Array(total), index = [];
  let at = 0;
  for (const [o, i] of list) {
    const g = o.geometry, a = g.attributes, start = at, n = g.index ? g.index.count : a.position.count;
    M.multiplyMatrices(back, o.matrixWorld); N.getNormalMatrix(M);
    for (let k = 0; k < a.position.count; k++, at++) {
      v.fromBufferAttribute(a.position, k).applyMatrix4(M).toArray(pos, at * 3);
      v.fromBufferAttribute(a.normal, k).applyMatrix3(N).normalize().toArray(nor, at * 3);
      for (let c = 0; c < 4; c++) col[at * 4 + c] = a.color ? Math.round(255 * (c < a.color.itemSize ? a.color.getComponent(k, c) : 1)) : [255, 128, 0, 255][c];
      what[at] = i;
    }
    for (let k = 0; k < n; k++) index.push(start + (g.index ? g.index.getX(k) : k));
  }
  geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(col, 4, true));
  geometry.setAttribute("bhStuff", new THREE.BufferAttribute(what, 1));
  geometry.setIndex(total > 65535 ? new THREE.Uint32BufferAttribute(index, 1) : new THREE.Uint16BufferAttribute(index, 1));
  return { geometry };
}

/** Lays a stuff's grain (a name from STUFFS) on a standard node material that has
    colours and pictures of its own, such as a player's model.  size: metres in one
    unit of the model.  Call it before the material is first drawn. */
export function grained(m, stuffName = "cloth1", size = 1) {
  const [fine, broad, fineBy, broadBy, fineUp, broadUp] = (STUFF[stuffName] || STUFF.cloth1).grain, was = m.colorNode, dull = m.roughnessNode;
  grainReady();
  m.colorNode = Fn(() => {
    const g = rub({ fine: float(layer[fine]), broad: float(layer[broad]), fineBy: float(fineBy * size), broadBy: float(broadBy * size), fineUp: float(fineUp), broadUp: float(broadUp) });
    const c = vec4(was || materialColor).toVar(), metal = float(m.metalnessNode || materialMetalness);
    roughly.assign(sqrt(pow(float(dull || materialRoughness).sub(g.fine.sub(0.5).mul(0.24)).clamp(0.1, 1), 2).add(g.lost.mul(0.35))).clamp(0.1, 1));
    const fluff = pow(graze(), 3).mul(metal.oneMinus()).mul(0.7).add(1);
    return vec4(c.rgb.mul(mix(float(0.68), float(1.28), g.fine)).mul(mix(float(0.8), float(1.14), g.broad)).mul(fluff), c.a);
  })();
  m.normalNode = bumped();
  m.roughnessNode = roughly;
  return m;
}

/* Stone has no texture file at all: it is painted here, from noise, so it
   never tiles and any shape can wear it. */
export function stone(o = {}) {
  const m = new THREE.MeshStandardNodeMaterial();
  const P = positionWorld;
  const tone = uniform(new THREE.Color(o.color ?? "#5e5954"));
  const big = noise3(P.mul(1.3)).mul(0.5).add(0.5);
  const mid = noise3(P.mul(6.5).add(9)).mul(0.5).add(0.5);
  const speck = noise(P.mul(48)).mul(0.5).add(0.5);
  const vein = smoothstep(0.035, 0.0, noise(P.mul(vec3(3.1, 7, 3.1)).add(mid.mul(1.6))).abs());
  let base = tone.mul(mix(float(0.6), float(1.3), big)).mul(mix(float(0.78), float(1.16), mid));
  /* patches lean green-grey or rust, the way cut stone does */
  base = mix(base, base.mul(vec3(0.82, 0.96, 0.86)), smoothstep(0.52, 0.78, noise(P.mul(2.7).add(40)).mul(0.5).add(0.5)).mul(0.7));
  base = mix(base, base.mul(vec3(1.18, 0.94, 0.78)), smoothstep(0.6, 0.85, noise(P.mul(3.9).add(71)).mul(0.5).add(0.5)).mul(0.6));
  base = base.mul(mix(float(0.82), float(1.12), speck)).mul(mix(float(1), float(0.6), vein));
  let joint = float(0);
  if (o.flags) {
    /* a floor of fitted flagstones: every stone its own shade, dark joints between */
    const q = vec3(P.x.mul(o.flags), P.z.mul(o.flags), 0.0).add(vec3(noise(P.mul(0.9)).mul(0.25), noise(P.mul(0.9).add(5)).mul(0.25), 0));
    const f = mx_worley_noise_vec2(q);
    joint = smoothstep(0.07, 0.025, f.y.sub(f.x));
    const shade = noise(vec3(P.x.mul(o.flags * 0.9), P.z.mul(o.flags * 0.9), 3)).mul(0.5).add(0.5);
    base = base.mul(mix(float(0.78), float(1.2), smoothstep(0.3, 0.7, shade)));
    base = mix(base, base.mul(1.25), smoothstep(0.2, 0.11, f.y.sub(f.x)).mul(0.5));
    base = mix(base, base.mul(vec3(0.42, 0.42, 0.52)), joint);
  }
  const p = painted(base, { world: true, wear: o.flags ? 0 : 0.8, crevice: vec3(0.13, 0.14, 0.26), blot: 4, crease: o.flags ? 0 : 1 });
  /* dust and soot gather on upward faces and in the joints */
  const up = smoothstep(0.5, 0.95, normalWorld.y);
  m.colorNode = mix(p.color, p.color.mul(vec3(0.78, 0.74, 0.7)), up.mul(p.open.oneMinus()).mul(0.6));
  m.roughnessNode = mix(float(0.7), float(0.95), speck).sub(p.edge.mul(0.2)).add(joint.mul(0.1)).clamp(0.3, 1);
  m.metalness = 0;
  m.name = "stone";
  return m;
}

/* one painted material for each material in a model file */
const painting = new WeakMap(), ours = new WeakSet();
function paintingOf(src) {
  if (!painting.has(src)) {
    const [kind, what] = (src.name || "").split(/[_.]/);
    const m = kind === "skin" ? skin(src) : kind === "hair" ? hair(src) : kind === "eyes" ? eyes(src) : kind === "outfit" ? outfit(src)
      : kind === "mat" ? stuff(what, src) : kind === "stone" ? stone() : prop(src);
    ours.add(m);
    painting.set(src, m);
  }
  return painting.get(src);
}

/* Gives every mesh under root its painted material, by the material name the
   pipeline wrote, and its colours.  Calling it again on the same thing with
   another colour set only changes the colours. */
export function dress(root, colors) {
  root.traverse(o => { if (o.isMesh) dressMesh(o, colors); });
  return root;
}

export function dressMesh(o, colors, grid) {
  if (!ours.has(o.material)) o.material = paintingOf(o.material);
  o.bhTint = colors || null;
  o.bhGrid = grid || gridOf(o);
  o.castShadow = true; o.receiveShadow = true;
  return o;
}

/* packed models hold whole numbers; the mesh's own scale and place turn them into metres */
export function gridOf(o) {
  const a = o.geometry.attributes.position, raw = a && (a.isInterleavedBufferAttribute ? a.data.array : a.array);
  if (!raw || raw instanceof Float32Array) return null;
  /* a mesh of several materials is split up, and its parent holds the numbers */
  const at = o.scale.x === 1 && o.parent && !o.isSkinnedMesh ? o.parent : o;
  return { s: at.scale.x, o: at.position.clone() };
}

export function colorSet(c = {}) {
  const set = {};
  for (const k in DEFAULTS) set[k] = uniform(new THREE.Color((c && c[k]) || DEFAULTS[k]));
  return set;
}
