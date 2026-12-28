/* The ground of the map for the look: one surface, no tiles.

   map3d.js builds a map from pieces, one for every space.  With the look on
   (window.BHLOOK) its build() calls build() here instead, with what it knows.
   This file then takes the tiles, slabs and wall bricks away and makes:

     the ground   one sheet of small squares over all spaces of the floor and
                  some way past them.  Each point takes the height of the space
                  it lies in, so steps and pits become rock faces.  Past the
                  rooms the sheet rises into rock behind walls, or runs on and
                  sinks where the map is open, and fades into the dark.
     its paint    scanned stone, rock, earth, grass, planks, snow and sand
                  (three/assets/terrain), laid on by the place in the world.
                  A small picture says which surface each spot has; it is read
                  with a shift from noise, so borders never follow the spaces.
     the walls    walls.js
     water        a moving surface over a bed that gets deeper
     what lies about   stones along the walls, pebbles, tufts, bones

   Everything is placed by numbers made from the map itself, so it is the same
   for everybody.  settings.amount (0 to 1) says how much lies about. */

import * as WG from "../vendor/three.webgpu.js";
import { texture, uniform, uniformArray, attribute, dot, vec2, vec3, vec4, float, int, mix, select, smoothstep, abs, fract, max, dFdx, dFdy, log2, cameraPosition, Fn, If, Loop, Break, specularF90, specularColor, specularColorBlended, positionWorld, positionLocal, positionGeometry, instanceIndex, normalWorld, transformNormalToView, time } from "../vendor/three.tsl.js";
import { wallShape, wallPaint, soot, SOOT, rising } from "./walls.js";
import { values as MAP, sight, sightAt } from "./light.js";

export const settings = { amount: 0.6, grid: 8, margin: 5 };
const LOOK = () => window.BHLOOK || null;

/* ---------- Numbers from places ---------- */
const hash = (x, y) => { let n = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const ease = t => t * t * (3 - 2 * t);
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function vnoise(x, z) { const i = Math.floor(x), j = Math.floor(z), u = ease(x - i), v = ease(z - j); const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
const fbm = (x, z) => vnoise(x, z) * 0.55 + vnoise(x * 2.1 + 5.2, z * 2.1 + 1.3) * 0.3 + vnoise(x * 4.3 + 9.7, z * 4.3 + 7.1) * 0.15;

/* ---------- Pictures ---------- */
const NAMES = ["flags", "rock", "earth", "grass", "planks", "snow", "sand", "wall", "cliff"];
const MEAN = [[140, 139, 137], [90, 89, 86], [122, 97, 67], [152, 147, 88], [86, 69, 53], [200, 201, 201], [199, 160, 121], [112, 109, 96], [102, 98, 89]];
const WIDE = [2.6, 2.2, 2.4, 2.8, 2.1, 3.2, 3.0, 1.7, 2.4];      /* how many spaces one picture covers */
const AT = Object.fromEntries(NAMES.map((n, i) => [n, i]));
/* the laid floor: how many spaces its picture covers, how far it is turned from the map's own lines, how deep its joints are */
const PAVE = { wide: 6.1, turn: 0.38, deep: 0.055 };

function noisePicture() {
  const n = 256, d = new Uint8Array(n * n * 4), cell = (c, x, y, f) => { const p = n / f, i = Math.floor(x / p), j = Math.floor(y / p), u = ease(x / p - i), v = ease(y / p - j), h = (a, b) => hash((a % f) + c * 131 + f * 17, (b % f) + c * 71); return h(i, j) + (h(i + 1, j) - h(i, j)) * u + (h(i, j + 1) - h(i, j)) * v + (h(i, j) - h(i + 1, j) - h(i, j + 1) + h(i + 1, j + 1)) * u * v; };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let c = 0; c < 4; c++) d[4 * (y * n + x) + c] = 255 * Math.max(0, Math.min(1, 0.5 + ((cell(c, x, y, 4) - 0.5) * 0.9 + (cell(c, x, y, 9) - 0.5) * 0.55 + (cell(c, x, y, 19) - 0.5) * 0.32 + (cell(c, x, y, 41) - 0.5) * 0.18)));
  const t = new WG.DataTexture(d, n, n, WG.RGBAFormat, WG.UnsignedByteType);
  t.wrapS = t.wrapT = WG.RepeatWrapping; t.minFilter = WG.LinearMipmapLinearFilter; t.magFilter = WG.LinearFilter; t.generateMipmaps = true; t.colorSpace = WG.NoColorSpace; t.needsUpdate = true;
  return t;
}

/* All surfaces as two stacks of pictures: the colors, and the bumps with the roughness. */
async function loadLayers(size) {
  const n = NAMES.length, color = new Uint8Array(size * size * 4 * n), shape = new Uint8Array(size * size * 4 * n);
  const cv = document.createElement("canvas"); cv.width = cv.height = size; const g = cv.getContext("2d", { willReadFrequently: true });
  const get = async name => { const i = new Image(); i.src = new URL("../assets/terrain/" + name + ".jpg", import.meta.url).href; await i.decode(); return i; };
  const pics = await Promise.all(NAMES.flatMap(k => [get(k + "_c").catch(() => null), get(k + "_n").catch(() => null)]));
  NAMES.forEach((k, i) => {
    for (const [pic, into, plain] of [[pics[2 * i], color, [...MEAN[i], 255]], [pics[2 * i + 1], shape, [128, 128, 220, 255]]]) {
      const o = i * size * size * 4;
      if (pic) { g.drawImage(pic, 0, 0, size, size); into.set(g.getImageData(0, 0, size, size).data, o); }
      else { console.warn("The ground picture " + k + " is missing, so that surface is one color."); for (let q = 0; q < size * size * 4; q += 4) into.set(plain, o + q); }
    }
  });
  const stack = (d, cs) => { const t = new WG.DataArrayTexture(d, size, size, n); t.format = WG.RGBAFormat; t.type = WG.UnsignedByteType; t.wrapS = t.wrapT = WG.RepeatWrapping; t.minFilter = WG.LinearMipmapLinearFilter; t.magFilter = WG.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.colorSpace = cs; t.needsUpdate = true; return t; };
  /* the stones of a laid floor in one picture: red how high each spot lies, green the stone's tone, blue the way it leans.
     A paint may read only 16 pictures, so the two files share one. */
  const cp = document.createElement("canvas"), n2 = cp.width = cp.height = size * 2, gp = cp.getContext("2d");
  try {
    const [h, id] = await Promise.all(["pave_h.jpg", "pave_i.png"].map(async f => { const i = new Image(); i.src = new URL("../assets/terrain/" + f, import.meta.url).href; await i.decode(); return i; }));
    gp.drawImage(h, 0, 0, n2, n2); gp.globalCompositeOperation = "multiply"; gp.fillStyle = "#f00"; gp.fillRect(0, 0, n2, n2);
    gp.globalCompositeOperation = "lighter"; gp.imageSmoothingEnabled = false; gp.drawImage(id, 0, 0, n2, n2);
  } catch (e) { console.warn("A picture of the laid floor is missing, so stone floors are plain."); gp.globalCompositeOperation = "source-over"; gp.fillStyle = "#d88080"; gp.fillRect(0, 0, n2, n2); }
  const pave = new WG.CanvasTexture(cp); pave.wrapS = pave.wrapT = WG.RepeatWrapping; pave.minFilter = WG.LinearMipmapLinearFilter; pave.magFilter = WG.LinearFilter; pave.generateMipmaps = true; pave.anisotropy = 8; pave.colorSpace = WG.NoColorSpace; pave.flipY = false; pave.needsUpdate = true;
  return { color: stack(color, WG.SRGBColorSpace), shape: stack(shape, WG.NoColorSpace), at: AT, pave };
}

const noiseT = noisePicture();
const L = await loadLayers(LOOK()?.q?.name === "low" ? 512 : 1024);

/* ---------- The paint of the ground ---------- */
const P = positionWorld;
const spot = uniform(new WG.Vector4(0, 0, 1, 1));         /* where the small pictures lie: x, z, width, depth */
const blank = () => { const t = new WG.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, WG.RGBAFormat, WG.UnsignedByteType); t.needsUpdate = true; return t; };
const kindN = texture(blank());
const SKY = LOOK()?.u?.back, sky = SKY || uniform(new WG.Color(0, 0, 0)), openAir = uniform(0), ragged = uniform(0);       /* the color of the backdrop, and 1 for a viewer who may see the land past the map */
const inSpot = p => p.sub(spot.xy).div(spot.zw);
const wide = uniformArray(WIDE.map(w => 1 / w));

function groundPaint() {
  const m = new WG.MeshStandardNodeMaterial(), g = attribute("aG", "vec4"), w2 = attribute("aW", "vec4"), uv = P.xz, turned = v => vec2(v.x.mul(pc).add(v.y.mul(ps)), v.y.mul(pc).sub(v.x.mul(ps))), pc = Math.cos(PAVE.turn) / PAVE.wide, ps = Math.sin(PAVE.turn) / PAVE.wide;
  /* noise at five sizes: fields of 8 spaces, of 3 to 4, of 2, of half a space, and grit */
  const n0 = texture(noiseT, uv.mul(0.031)), nm = texture(noiseT, uv.mul(0.071).add(0.83)), n1 = texture(noiseT, uv.mul(0.137).add(0.31)), n2 = texture(noiseT, uv.mul(0.53).add(0.57)), n3 = texture(noiseT, uv.mul(2.3).add(0.13));
  const shiftA = vec2(n1.r, n1.g).sub(0.5).mul(1.5).add(vec2(n2.r, n2.g).sub(0.5).mul(0.5)).add(vec2(n3.r, n3.g).sub(0.5).mul(0.12));
  const shiftB = vec2(n1.b, n1.a).sub(0.5).mul(1.5).add(vec2(n2.b, n2.a).sub(0.5).mul(0.5)).add(vec2(n3.b, n3.a).sub(0.5).mul(0.12));
  const ka = kindN.sample(inSpot(uv.add(shiftA))).level(0), kb = kindN.sample(inSpot(uv.add(shiftB))).level(0);
  /* boards end where the space ends: their edge is sawn, not worn */
  const k0 = kindN.sample(inSpot(uv)).level(0), sawn = k => k.r.mul(255).sub(AT.planks).abs().lessThan(0.5), pickK = k => select(sawn(k0).or(sawn(k)), k0, k);
  const a = int(pickK(ka).r.mul(255).add(0.5)), b = int(pickK(kb).r.mul(255).add(0.5));
  /* which of two copies of a picture shows.  The second is turned and larger, so stones change size from field to field. */
  const swap = smoothstep(0.42, 0.58, nm.a.add(n2.r.sub(0.5).mul(0.22)).add(n3.a.sub(0.5).mul(0.1)));
  /* laid stones: where the kind is flags.  Each stone is cut from another part of the scan */
  /* seen from low down, a stone hides the joint behind it and shows its own edge: the eye's ray is followed down between the
     stones, in small steps, and the ground is painted with what it meets.  From above this is skipped. */
  const dx = dFdx(uv).toVar(), dy = dFdy(uv).toVar(), gx = turned(dx), gy = turned(dy);
  const slide = Fn(() => {
    const o = vec2(0, 0).toVar(), eye = cameraPosition.sub(P).toVar(), far = eye.length().toVar(), deep = rising.deep.mul(smoothstep(11, 6, far)).mul(g.w.oneMinus()).mul(PAVE.deep).toVar();
    If(deep.greaterThan(0.002).and(abs(k0.r.mul(255).sub(AT.flags)).lessThan(0.5)).and(normalWorld.y.greaterThan(0.9)), () => {
      const n = 26, way = eye.xz.negate().div(max(eye.y, far.mul(0.09))).mul(deep).toVar(), at = turned(uv).toVar(), go = turned(way).toVar(), lod = log2(far.div(5)).max(0).toVar();
      const ray = float(1).toVar(), h = float(0).toVar(), was = float(0).toVar();
      Loop(n, () => { was.assign(h); h.assign(texture(L.pave, at.add(go.mul(ray.oneMinus()))).level(lod).r); If(h.greaterThanEqual(ray), () => { Break(); }); ray.subAssign(1 / n); });
      const over = h.sub(ray).max(0), under = ray.add(1 / n).sub(was).max(0.0001);
      o.assign(way.mul(ray.add(over.div(over.add(under)).div(n)).oneMinus().clamp(0, 1)));
    });
    return o;
  })().toVar(), uvS = uv.add(slide).toVar();
  const pu = turned(uvS).toVar(), stoneT = texture(L.pave, pu).grad(gx, gy).toVar(), id = vec3(stoneT.g, stoneT.b, fract(stoneT.g.mul(4.7)));
  const layer = k => {
    const uv = uvS, cut = select(k.equal(AT.flags), vec2(id.r.mul(3.7), id.g.mul(2.9)), vec2(0, 0));
    const sw = select(k.equal(AT.planks), float(0), swap), s = wide.element(k), u1 = uv.mul(s).add(cut), u2 = vec2(uv.y.negate(), uv.x).mul(s).mul(0.64).add(vec2(0.37, 0.11)).add(cut);
    const turn2 = v => vec2(v.y.negate(), v.x).mul(s).mul(0.64), x1 = dx.mul(s), y1 = dy.mul(s), x2 = turn2(dx), y2 = turn2(dy), one = (stack, u) => texture(stack, u).depth(k).grad(x1, y1), two = (stack, u) => texture(stack, u).depth(k).grad(x2, y2);
    const c = mix(one(L.color, u1).rgb, two(L.color, u2).rgb, sw);
    const s1 = one(L.shape, u1), s2 = two(L.shape, u2);
    const t1 = s1.xy.mul(2).sub(1), t2 = s2.xy.mul(2).sub(1);
    /* the bump as a push of the surface's direction, in the world: x and z */
    const bend = mix(vec2(t1.x, t1.y.negate()), vec2(t2.y.negate(), t2.x.negate()), sw);
    return { c, bend, rough: mix(s1.z, s2.z, sw) };
  };
  /* earth lies in the joints first and climbs over the stones farther in */
  const ph = stoneT.r, fa = select(a.equal(AT.flags), float(1), float(0)), fb = select(b.equal(AT.flags), float(1), float(0));
  const A = layer(a), B = layer(b), w = smoothstep(0.4, 0.6, n2.a.add(n3.b.sub(0.5).mul(0.4)).add(ph.sub(0.7).mul(0.5).mul(fb.sub(fa))));
  let col = mix(A.c, B.c, w).mul(0.8), bend = mix(A.bend, B.bend, w), rough = mix(A.rough, B.rough, w);
  /* the color the map gave this place, softened */
  col = col.mul(attribute("aTint", "vec4").rgb.mul(2));
  /* a picture the map lies on shows on the spaces that have no color of their own */
  const paper = smoothstep(0.4, 0.6, k0.b);
  col = mix(col, texture(MAP.uPic, uv.sub(MAP.uPicBox.xy).div(MAP.uPicBox.zw)).rgb.mul(mix(float(0.75), float(1.05), n2.r)), paper);
  bend = bend.mul(paper.mul(0.7).oneMinus());
  const worn = w2.x, edge = w2.y, hard = smoothstep(3.5, 2.5, ka.r.mul(255)).mul(paper.oneMinus());          /* hard: stone, rock and earth, which stain and hold water */
  /* large light and dark fields, warm and cool drift */
  col = col.mul(mix(float(0.62), float(1.26), n0.r)).mul(mix(float(0.8), float(1.16), nm.r)).mul(mix(vec3(1.08, 1, 0.9), vec3(0.9, 1, 1.1), nm.g));
  /* stains, old wide ones and smaller ones; feet rub them away */
  const keep = worn.mul(0.75).oneMinus();
  col = col.mul(smoothstep(0.54, 0.8, nm.b.add(n1.a.sub(0.5).mul(0.4))).mul(0.36).mul(hard).mul(keep).oneMinus());
  col = col.mul(smoothstep(0.56, 0.86, n1.b.add(n2.b.sub(0.5).mul(0.5))).mul(mix(float(0.12), float(0.4), hard)).mul(keep).oneMinus());
  /* where people walk the stone is paler and smooth */
  const trod = worn.mul(hard), lum = col.r.mul(0.3).add(col.g.mul(0.55)).add(col.b.mul(0.15));
  col = mix(col, mix(col, vec3(lum), float(0.3)).mul(1.14), trod);
  rough = mix(rough, rough.mul(0.7), trod);
  bend = bend.mul(trod.mul(0.4).oneMinus());
  /* the laid stones: every one has its own tone, lean and shine; their edges are worn round; the joints hold dirt and grit */
  const laid = mix(fa, fb, w).mul(paper.oneMinus()).mul(g.w.oneMinus()).toVar(), px = 1.3 / 2048;
  const hx = texture(L.pave, pu.add(vec2(px, 0))).grad(gx, gy).r.sub(ph), hz = texture(L.pave, pu.add(vec2(0, px))).grad(gx, gy).r.sub(ph), rise = PAVE.deep / (px * PAVE.wide), tx = hx.mul(rise), tz = hz.mul(rise);
  const slope = vec2(tx.mul(Math.cos(PAVE.turn)).sub(tz.mul(Math.sin(PAVE.turn))), tx.mul(Math.sin(PAVE.turn)).add(tz.mul(Math.cos(PAVE.turn)))).clamp(-1.6, 1.6);
  const joint = smoothstep(0.7, 0.42, ph).mul(laid), rim = smoothstep(0.86, 0.64, ph).mul(laid), wetStone = smoothstep(0.62, 0.8, id.b.mul(0.6).add(n1.g.mul(0.65))).mul(laid);
  col = mix(col, col.mul(mix(mix(float(0.75), float(1.2), id.r), mix(float(0.36), float(0.86), id.r), rising.low)).mul(mix(vec3(1.1, 1, 0.86), vec3(0.88, 0.98, 1.12), id.g)), laid);
  /* the grain of the cut stone, its pits and its scuffs */
  const n4 = texture(noiseT, uvS.mul(1.07).add(id.xy.mul(3))), grain = lum.div(0.215).max(0.05).pow(0.8).clamp(0.55, 1.5).mul(mix(float(0.78), float(1.24), smoothstep(0.3, 0.7, n4.r))).mul(smoothstep(0.6, 0.72, n4.g.mul(0.5).add(n3.a.mul(0.5))).mul(0.5).oneMinus());
  col = col.mul(mix(float(1), grain, laid.mul(mix(float(0.55), float(1), rising.low))));
  col = col.mul(rim.mul(mix(float(0.25), float(0.45), rising.low)).oneMinus());
  col = mix(col, mix(vec3(0.028, 0.023, 0.019), vec3(0.085, 0.07, 0.052), n3.r.mul(smoothstep(0.2, 0.55, ph))), joint.mul(mix(float(0.62), float(0.88), rising.low)));
  col = col.mul(wetStone.mul(0.42).oneMinus());
  rough = mix(rough, mix(rough.mul(mix(float(0.72), float(1.05), id.g)), float(0.3), wetStone.mul(0.8)), laid.mul(joint.oneMinus()));
  rough = mix(rough, float(0.95), joint);
  bend = bend.mul(mix(float(1), float(1.35), laid)).add(vec2(n4.b.sub(n4.a), n4.r.sub(n4.g)).mul(0.35).mul(laid)).sub(slope.mul(laid)).add(vec2(id.g, id.b).sub(0.5).mul(0.2).mul(laid).mul(joint.oneMinus()));
  /* steep ground is bare rock */
  const steep = smoothstep(0.86, 0.6, normalWorld.y), cu = vec2(P.y.negate().add(n2.r.mul(0.25)), P.x.add(P.z).mul(0.71)).mul(0.5);          /* the layers of the rock lie flat */
  const rc = texture(L.color, cu).depth(int(AT.cliff)).rgb, rs = texture(L.shape, cu).depth(int(AT.cliff));
  col = mix(col, rc.mul(vec3(0.66, 0.62, 0.58)).mul(mix(float(0.5), float(1.25), n2.b)).mul(mix(float(0.7), float(1.1), n1.r)), steep);
  rough = mix(rough, rs.z, steep);
  const level = steep.oneMinus();
  /* a few long cracks run through hard ground */
  const cw = abs(n1.r.sub(0.5).add(n3.g.sub(0.5).mul(0.03))), some = smoothstep(0.5, 0.6, n0.b.add(nm.a.sub(0.5).mul(0.3))).mul(hard).mul(smoothstep(1.5, 0.5, ka.r.mul(255).max(kb.r.mul(255)))).mul(level).mul(laid.oneMinus());      /* not in loose earth */
  const crack = smoothstep(0.011, 0.003, cw).mul(some);
  col = col.mul(crack.mul(0.85).oneMinus()).mul(smoothstep(0.07, 0.0, cw).mul(some).mul(0.22).oneMinus());
  rough = mix(rough, float(1), crack);
  /* dirt gathers along walls, with moss in it */
  const near = g.x, dirt = smoothstep(0.25, 0.8, near.add(n2.r.sub(0.5).mul(0.9))).mul(level);
  col = mix(col, col.mul(vec3(0.34, 0.3, 0.26)).add(vec3(0.012, 0.01, 0.008)), dirt.mul(0.85));
  const moss = smoothstep(0.55, 0.7, n2.g.add(near.mul(0.22))).mul(smoothstep(0.1, 0.5, near)).mul(level);
  col = mix(col, vec3(0.07, 0.085, 0.03).mul(mix(float(0.7), float(1.4), n3.r)), moss.mul(0.8));
  rough = mix(rough, float(0.97), max(dirt.mul(0.6), moss));
  col = col.mul(near.mul(near).mul(0.45).oneMinus());                             /* the foot of a wall is dark */
  /* the edges of a room are darker and damp, in a band of uneven width */
  const dank = edge.mul(edge).mul(level);
  col = col.mul(mix(float(1), float(0.56), dank));
  rough = mix(rough, rough.mul(0.8), dank.mul(hard).mul(dirt.oneMinus()));
  /* puddles in the low places, and wet ground under water */
  const wet = g.z, pool = smoothstep(0.66, 0.72, n1.g.mul(0.75).add(n0.b.mul(0.35)).add(n2.b.sub(0.5).mul(0.06))).mul(level).mul(g.w.oneMinus()).mul(moss.oneMinus()).mul(hard);
  const damp = max(wet, smoothstep(0.56, 0.74, n1.g.mul(0.75).add(n0.b.mul(0.35))).mul(0.6).mul(g.w.oneMinus()).mul(hard));
  col = col.mul(mix(float(1), float(0.5), max(damp, pool)));
  rough = mix(rough, rough.mul(0.55), damp);
  rough = mix(rough, mix(float(0.045), float(0.24), rising.low), pool);      /* seen low, still water would be one flat pale sheet of sky */
  bend = bend.mul(pool.mul(mix(float(1), float(0.6), rising.low)).oneMinus());
  /* broken rock past the walls: dusty on the ledges, dark in the hollows and on the risers */
  const relief = w2.z, crag = g.w.mul(smoothstep(0.02, 0.1, g.y));
  col = mix(col, col.mul(mix(float(1), float(1.5), smoothstep(0.02, -0.1, relief))).mul(mix(float(1), float(0.3), smoothstep(-0.01, 0.14, relief))), crag);
  col = mix(col, col.mul(0.45), steep.mul(crag));
  /* the edge of the world: it all sinks into the dark, rock sooner than land */
  const far = max(smoothstep(0.16, 0.93, g.y.add(n1.r.sub(0.5).add(n2.r.sub(0.5).mul(0.4)).mul(0.75).mul(smoothstep(0, 0.2, g.y)).mul(g.y.oneMinus()))), smoothstep(0.12, 0.84, g.y.add(n1.r.sub(0.5).mul(0.3))).mul(g.w));
  /* seen from above the broken rock takes a little of the haze's own light, more on its ledges than in its hollows, so it does not lie around the rooms as a black band */
  m.bhGlow = dot(col, vec3(0.3, 0.55, 0.15)).div(0.1).clamp(0.2, 1.7).mul(smoothstep(0.35, 1, normalWorld.y).mul(0.6).add(0.4)).mul(mix(LOOK()?.u?.under || float(0), float(0.75), g.w));
  col = col.mul(far.oneMinus()).mul(mix(float(1), float(0.8), g.w));
  m.colorNode = col;
  m.roughnessNode = rough.clamp(0.04, 1);
  m.metalness = 0;
  /* danger: the ground is cracked and glows */
  const hot = max(ka.g, kb.g), glow = smoothstep(0.045, 0.0, abs(n2.r.sub(0.5))).add(smoothstep(0.03, 0.0, abs(n3.g.sub(0.5))).mul(0.5));
  m.emissiveNode = vec3(1.0, 0.32, 0.06).mul(hot).mul(glow.mul(2.6).add(0.05));
  m.bhFar = far;      /* the veil (paints) puts the backdrop in, after haze and sight, so the end of the sheet is exactly as the backdrop behind it */
  m.bhShift = vec2(n1.g, n1.a).sub(0.5).mul(0.9).add(vec2(n2.g, n2.a).sub(0.5).mul(0.5));
  m.normalNode = transformNormalToView(normalWorld.add(vec3(bend.x, 0, bend.y).mul(mix(float(1.15), float(0.5), steep))).normalize());
  /* Lamps without a shadow of their own light the floor from everywhere at once, which would flatten it.  So that light
     reaches less far down between the stones, and, for a low camera, falls on their far slopes more than on the near ones. */
  const toEye = cameraPosition.xz.sub(P.xz), rake = bend.dot(toEye.div(toEye.length().max(0.1))).mul(rising.low);
  m.aoNode = mix(float(1), mix(mix(float(0.45), float(0.1), rising.low), float(1), smoothstep(0.1, 0.9, ph)), laid).mul(rake.mul(-1.15).add(1).clamp(0.25, 1.7)).clamp(0, 1.7);
  /* Rough stone and dust barely shine.  Without this every lamp lays a flat pale sheen over the floor for an eye near the
     ground, and the joints drown in it; what is wet keeps its shine. */
  const gloss = max(max(pool, damp).mul(mix(float(1), float(0.38), rising.low)), max(wetStone, float(0.3).mul(joint.oneMinus()))).toVar(), spec = m.setupSpecular;
  m.setupSpecular = function () { spec.call(this); specularF90.assign(gloss); specularColor.mulAssign(gloss.max(0.4)); specularColorBlended.mulAssign(gloss.max(0.4)); };
  m.name = "look ground";
  return m;
}

function waterPaint() {
  const m = new WG.MeshStandardNodeMaterial(), deep = attribute("aDeep", "float"), uv = P.xz;
  const a = texture(noiseT, uv.mul(0.21).add(vec2(time.mul(0.011), time.mul(0.007)))), b = texture(noiseT, uv.mul(0.37).sub(vec2(time.mul(0.009), time.mul(0.013)))), c = texture(noiseT, uv.mul(1.3).add(vec2(time.mul(-0.02), time.mul(0.016))));
  const slope = vec2(a.r.sub(a.g), a.b.sub(a.a)).add(vec2(b.g.sub(b.r), b.a.sub(b.b))).mul(0.5).add(vec2(c.r.sub(c.g), c.b.sub(c.a)).mul(0.22));
  m.colorNode = mix(vec3(0.075, 0.13, 0.12), vec3(0.008, 0.03, 0.04), deep);
  m.opacityNode = mix(float(0.5), float(0.95), deep);
  m.roughnessNode = float(0.03).add(c.r.mul(0.05));
  m.metalness = 0;
  m.normalNode = transformNormalToView(vec3(slope.x.mul(0.5), 1, slope.y.mul(0.5)).normalize());
  m.transparent = true; m.depthWrite = false;
  m.name = "look water";
  return m;
}

/* small things: one stone look for rocks and bones, one for plants */
function stonePaint(k = AT.cliff, scale = 1.9, shade = 0.72) {
  const m = new WG.MeshStandardNodeMaterial(), n = abs(normalWorld), uv = mix(vec2(P.x.add(P.z), P.y), P.xz, smoothstep(0.4, 0.7, n.y)).mul(scale);
  const c = texture(L.color, uv).depth(int(k)).rgb, s = texture(L.shape, uv).depth(int(k));
  m.colorNode = c.mul(shade).mul(mix(float(0.6), float(1.2), texture(noiseT, P.xz.mul(0.4)).r));
  m.normalNode = transformNormalToView(normalWorld.add(vec3(s.x.mul(2).sub(1), 0, s.y.mul(-2).add(1)).mul(0.9)).normalize());
  m.roughnessNode = s.z.clamp(0.5, 1); m.metalness = 0; m.name = "look stones";
  return m;
}
/* a broken board: the grain runs along it, and every board shows another part of the picture */
function woodPaint() {
  const m = new WG.MeshStandardNodeMaterial(), q = positionGeometry, id = float(instanceIndex), uv = vec2(q.x.mul(0.3).add(id.mul(0.173)), q.z.mul(0.07).add(id.mul(0.411)));
  m.colorNode = texture(L.color, uv).depth(int(AT.planks)).rgb.mul(1.2).mul(mix(float(0.5), float(1.1), texture(noiseT, P.xz.mul(1.7)).g));
  m.roughness = 0.86; m.metalness = 0; m.name = "look boards"; return m;
}
function plainPaint(rough) { const m = new WG.MeshStandardNodeMaterial(); m.roughness = rough; m.metalness = 0; m.side = WG.DoubleSide; m.name = "look bits"; return m; }
/* blades of grass: lit like the ground they stand on, darker at the foot */
function plantPaint() { const m = plainPaint(0.85); m.colorNode = vec3(1, 1, 1).mul(mix(float(0.4), float(1.3), positionLocal.y.mul(6).clamp(0, 1))); m.normalNode = transformNormalToView(vec3(0, 1, 0)); m.name = "look plants"; return m; }

/* ---------- Shapes of the small things ---------- */
function stoneShape(seed, fine = 1) {
  const g = new WG.IcosahedronGeometry(1, fine), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.72 + 0.5 * hash(Math.round(x * 97) + seed * 31, Math.round(y * 89) + Math.round(z * 83) * 7); p.setXYZ(i, x * k, Math.max(-0.35, y * k * 0.62), z * k); }
  /* worn edges: half the direction of the face, half the mean of all faces that meet in a point */
  g.computeVertexNormals(); const n = g.attributes.normal, sum = new Map(), id = i => Math.round(p.getX(i) * 500) + "," + Math.round(p.getY(i) * 500) + "," + Math.round(p.getZ(i) * 500);
  for (let i = 0; i < p.count; i++) { const s = sum.get(id(i)) || [0, 0, 0]; s[0] += n.getX(i); s[1] += n.getY(i); s[2] += n.getZ(i); sum.set(id(i), s); }
  for (let i = 0; i < p.count; i++) { const s = sum.get(id(i)), l = Math.hypot(s[0], s[1], s[2]) || 1, a = n.getX(i) * 0.4 + s[0] / l * 0.6, b = n.getY(i) * 0.4 + s[1] / l * 0.6, c = n.getZ(i) * 0.4 + s[2] / l * 0.6, k = Math.hypot(a, b, c) || 1; n.setXYZ(i, a / k, b / k, c / k); }
  return g;
}
/* a piece of a broken flagstone, one unit across and one high */
function slabShape() {
  const n = 6, p = [], ring = []; for (let i = 0; i < n; i++) { const a = i / n * 6.283 + hash(i, 41) * 0.5, r = 0.72 + hash(i, 43) * 0.5; ring.push([Math.cos(a) * r, Math.sin(a) * r]); }
  for (let i = 0; i < n; i++) { const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % n]; p.push(0, 1, 0, bx, 1, bz, ax, 1, az, ax, 1, az, bx, 1, bz, bx, 0, bz, ax, 1, az, bx, 0, bz, ax, 0, az); }
  const g = new WG.BufferGeometry(); g.setAttribute("position", new WG.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g;
}
function tuftShape() {
  const p = [], n = [];
  for (let i = 0; i < 11; i++) { const a = i * 2.4, r = 0.02 + 0.06 * hash(i, 3), x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.06 + 0.1 * hash(i, 9), lx = Math.cos(a + 1.3) * 0.008, lz = Math.sin(a + 1.3) * 0.008, ox = Math.cos(a) * h * 0.45, oz = Math.sin(a) * h * 0.45;
    p.push(x - lx, 0, z - lz, x + lx, 0, z + lz, x + ox, h, z + oz); for (let k = 0; k < 3; k++) n.push(Math.cos(a) * 0.3, 0.95, Math.sin(a) * 0.3); }
  const g = new WG.BufferGeometry(); g.setAttribute("position", new WG.Float32BufferAttribute(p, 3)); g.setAttribute("normal", new WG.Float32BufferAttribute(n, 3)); return g;
}
function boneShape() {
  const parts = [new WG.CylinderGeometry(0.012, 0.014, 0.2, 5).rotateZ(Math.PI / 2)];
  for (const s of [-1, 1]) for (const o of [-0.012, 0.012]) parts.push(new WG.SphereGeometry(0.02, 5, 4).translate(s * 0.1, 0, o));
  const n = parts.reduce((a, g) => a + (g.index ? g.index.count : g.attributes.position.count), 0), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); let o = 0;
  for (const q of parts) { const g = q.index ? q.toNonIndexed() : q; pos.set(g.attributes.position.array, o); nor.set(g.attributes.normal.array, o); o += g.attributes.position.array.length; }
  const g = new WG.BufferGeometry(); g.setAttribute("position", new WG.BufferAttribute(pos, 3)); g.setAttribute("normal", new WG.BufferAttribute(nor, 3)); return g;
}

/* ---------- What is kept between builds ---------- */
const S = { group: null, paints: null, ground: null, walls: null, water: null, bits: [], kind: null, shapes: null, last: null };
function paints() {
  if (S.paints) return S.paints;
  /* Everything here hides by the map's sight picture.  The haze comes first, so what nobody has seen has none of its own and
     is one with the backdrop: no dark sheet and no pale stone shows how far the map goes.  The Oracle sees open land past
     the last space as clearly as the map. */
  const M0 = settings.margin, veil = (m, how = {}) => {
    const base = m.setupOutput; m.bhVeil = how; m.bhNode = MAP.uT;
    m.setupOutput = function (b, out) {
      const o = vec4(base.call(this, b, out)).toVar(), s = sight(how), g = how.land ? attribute("aG", "vec4") : null, far = how.land ? m.bhFar : float(0);
      /* The light picture is dim past the last space, and that would run a dark band along the inner side of the map's edge: there a place reads what lies half a space to every side.
         Past the edge it reads as far as half a space back inside, so what is dim for the Oracle there (nobody sees it) fades out over the land in place of ending in a ruled line */
      const rim = () => { let k = s; const o = g.y.max(0).mul(M0 - 0.5).add(0.5).toVar(), at = P.xz.add(m.bhShift); for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0.75, 0.75], [-0.75, 0.75], [0.75, -0.75], [-0.75, -0.75]]) k = max(k, sightAt(at.add(o.mul(vec2(x, z))))); return k.mul(smoothstep(0, 0.3, attribute("aW", "vec4").w)); };
      const v = (g ? max(select(ragged.mul(openAir).greaterThan(0.5), sightAt(P.xz.add(m.bhShift)), s), openAir.mul(g.w.oneMinus()).mul(max(smoothstep(0.05, 0.3, g.y.add(m.bhShift.x.mul(0.12))), rim()))) : s).toVar();
      const y = dot(o.rgb, vec3(0.3, 0.55, 0.15)), c = mix(vec3(0.62, 0.74, 1).mul(y).mul(0.7), o.rgb, smoothstep(0.25, 0.85, v)).mul(v);
      return vec4(c.mul(P.y.sub(MAP.uY).mul(0.22).add(1).clamp(0.35, 1)).mul(far.oneMinus()).add((g ? LOOK()?.below?.(P) || sky : sky).mul(g ? max(max(smoothstep(0.0, 0.25, v).oneMinus(), far), m.bhGlow.min(1)) : max(smoothstep(0.0, 0.25, v).oneMinus(), float(how.glow || 0).mul(normalWorld.y.mul(0.5).add(0.5))))), o.a.mul(smoothstep(0.0, 0.1, v)));
    };
    return m;
  };
  const back = mood => { ragged.value = mood && mood.sky3 === "open" ? 1 : 0;      /* on open land the Oracle's darker spaces (nobody sees them) end in a worn edge, not a ruled one */ if (mood && !SKY) sky.value.set(mood.back || "#000000"); }; back(LOOK()?.mood); LOOK()?.onMood?.add?.(back);
  S.paints = { ground: veil(groundPaint(), { land: 1 }), wall: rising.paint(veil(wallPaint(L, noiseT), { thick: 1 })), torch: veil(rising.holder(L), { deep: 0 }), flame: rising.flame(), water: veil(waterPaint()), stone: veil(stonePaint(), { glow: 0.4 }), slab: veil(stonePaint(AT.flags, 0.385, 0.74)), wood: veil(woodPaint()), plant: veil(plantPaint()), bone: veil(plainPaint(0.6)) };
  S.shapes = { boulder: stoneShape(5, 3), stones: [stoneShape(1), stoneShape(2), stoneShape(3)], tuft: tuftShape(), bone: boneShape(), slab: slabShape(), grit: stoneShape(4, 0), board: new WG.BoxGeometry(1, 1, 1) };
  return S.paints;
}
const LEDGE = 0.36;         /* how high a ledge of broken rock is */
const KEEP = /^(grate|stake|crates|tree|bars)\|/;

/* which surface a space has: by its own color first, then by what its area says */
const WORDS = [[/cave|cavern|mine|tunnel|grotto|rock|cliff|mountain|crag/i, "rock"], [/forest|wood(s|land)?\b|meadow|field|garden|grove|glade|clearing|lawn|park|hill/i, "grass"], [/beach|desert|dune|shore|sand/i, "sand"], [/snow|ice|glacier|frozen|frost/i, "snow"], [/tavern|inn\b|deck|ship|cabin|loft|barn|attic|stage|pier|dock|bridge/i, "planks"], [/road|path|yard|camp|trail|track|pit|farm|swamp|marsh|bog|mud/i, "earth"]];
const TMP = new WG.Color(), HSL = {};
function kindOf(c, x, area) {
  const is = c.groundOf(x, c.A.kind(x.k)).is;
  if (x.k === "wall") return "rock";
  if (is === "sand" && x.col) { TMP.set(x.col).getHSL(HSL, WG.SRGBColorSpace); if (HSL.l < 0.7) return "earth"; }      /* a brown road is one road, not half of it beach */
  if (is !== "tile") return is;
  const step = area && area.step, words = area ? (area.name || "") + " " + (area.desc || "") : "";
  if (step === "wood") return "planks"; if (step === "grass") return "grass"; if (step === "snow") return "snow";
  for (const [rx, k] of WORDS) if (rx.test(area ? area.name || "" : "")) return k;
  if (step !== "stone") for (const [rx, k] of WORDS) if (rx.test(words)) return k;
  return x.k === "rough" ? "rock" : "flags";
}

/* ---------- Building ---------- */
export function build(c) {
  if (!LOOK()) return;
  try {
    const r = make(c);
    /* only now the old pieces go: if anything above went wrong, the map keeps its old ground */
    for (const id in c.batches) { const b = c.batches[id]; if (KEEP.test(id) || id === "soft|ember") continue; if (id === "flat|water") { for (let o = 0; o < b.l.length; o += 10) b.l[o + 4] = b.l[o + 5] = 0.0001; continue; } b.l = []; b.n = 0; }
    c.cutFloors([]);
    for (const d of c.doors.values()) if (d.g.children[0]) d.g.children[0].visible = false;
    S.group.visible = true;
    return r;
  } catch (e) { console.warn("The new ground could not be built, so the map keeps its old one.", e); if (S.group) S.group.visible = false; for (const d of c.doors.values()) if (d.g.children[0]) d.g.children[0].visible = true; }
}
function make(c) {
  const look = LOOK();
  const t0 = performance.now(), { A, U, m, keys, set, batches, still, doors, kit, topOf, WALL } = c, T = look.THREE || WG, N = settings.grid, M = settings.margin, step = 1 / N;
  const amount = Math.max(0, Math.min(1, typeof m.dress === "number" ? m.dress : look.dress ?? settings.amount));
  if (!S.group) { S.group = new T.Group(); S.group.name = "look ground"; }
  if (S.group.parent !== still) still.add(S.group);
  /* flames that stand in the map leave soot on the stone beside them */
  { const l = (m.tokens || []).map(t => ({ t, g: m.edit && A.glow ? A.glow(t.id) : t.glow })).filter(x => x.g && !x.g.off && x.g.fl && x.t.kind === "thing" && x.t.at && A.fl(x.t.at) === (m.floor || 0)).slice(0, SOOT); for (let i = 0; i < SOOT; i++) { const p = l[i] && A.xy(l[i].t.at); soot.array[i].set(p ? p.x * U : 1e4, p ? p.y * U : 1e4, 0, 0); } }
  const paint = paints(); openAir.value = m.edit ? 1 : 0;


  /* 2. where the spaces are, on a sheet of small squares */
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; const C = keys.map(k => { const p = A.xy(k), x = p.x * U, z = p.y * U; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); return [x, z]; });
  if (!keys.length) { x0 = z0 = 0; x1 = z1 = 1; }
  const R = Math.max(...kit.P.map(p => Math.hypot(p[0], p[1])), 0.5);
  x0 = Math.floor(x0 - R - M); z0 = Math.floor(z0 - R - M); x1 = Math.ceil(x1 + R + M); z1 = Math.ceil(z1 + R + M);
  const nx = Math.round((x1 - x0) * N), nz = Math.round((z1 - z0) * N), nq = nx * nz;
  const cell = new Int32Array(nq).fill(-1), qh = new Float32Array(nq), kind = new Uint8Array(nq), flag = new Uint8Array(nq);   /* flag: 1 solid rock, 2 water, 4 hole, 8 danger, 16 the map's own picture */
  const tintSum = new Float32Array(nq * 3), areaOf = {};
  for (const a of m.areas || []) { const l = typeof a.cells === "string" ? a.cells.split(" ") : Array.isArray(a.cells) ? a.cells : Object.keys(a.cells || {}); for (const k of l) areaOf[k] = a; }
  const inPoly = (poly, px, pz, sx, sz, s) => { let inside = false; for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) { const xi = poly[i] * s + sx, zi = poly[i + 1] * s + sz, xj = poly[j] * s + sx, zj = poly[j + 1] * s + sz; if (zi > pz !== zj > pz && px < (xj - xi) * (pz - zi) / (zj - zi) + xi) inside = !inside; } return inside; };
  const own = kit.P.flat(), water = [], grassAt = [], cellKind = [], col = new WG.Color();
  keys.forEach((k, ci) => {
    const x = m.cells[k], [cx, cz] = C[ci], y = topOf(k), shapes = Array.isArray(x.s) && x.s.length ? x.s.filter(l => Array.isArray(l) && l.length >= 6) : null, name = kindOf(c, x, areaOf[k]), kd = AT[name];
    cellKind.push(name);
    let tr = 1, tg = 1, tb = 1; const raw = name === "flags" || name === "rock" || name === "planks" ? A.col(x.col, A.col(A.kind(x.k).col, "")) : "";
    if (raw && !/^#?f3e3c3$/i.test(raw) && !["cover", "full", "rough", "wall", "danger", "water"].includes(x.k)) { col.set(raw); const mx = Math.max(col.r, col.g, col.b, 0.001), lum = 0.3 * col.r + 0.55 * col.g + 0.15 * col.b, f = Math.max(0.72, Math.min(1.18, 0.55 + lum * 1.6)); tr = (0.45 + 0.55 * col.r / mx) * f; tg = (0.45 + 0.55 * col.g / mx) * f; tb = (0.45 + 0.55 * col.b / mx) * f; }
    else if (name === "grass" || name === "earth" || name === "sand") {
      /* living ground keeps its own picture and leans toward the map's color */
      const own = A.col(x.col, A.col(A.kind(x.k).col, "")); if (own) { col.set(own); TMP.setRGB(MEAN[kd][0] / 255, MEAN[kd][1] / 255, MEAN[kd][2] / 255, WG.SRGBColorSpace); const lean = (p, q) => Math.max(0.5, Math.min(1.45, Math.pow(p / Math.max(q, 0.01), 0.6))); tr = lean(col.r, TMP.r); tg = lean(col.g, TMP.g); tb = lean(col.b, TMP.b); }
    }
    const pic = c.pic && A.fl(k) === 0 && x.k === "open" && !x.col ? 16 : 0;
    const f = pic | (x.k === "wall" ? 1 : 0) | (x.k === "water" ? 2 : 0) | (x.gap ? 4 : 0) | (x.k === "danger" ? 8 : 0);
    if (x.k === "water") water.push(ci); if (name === "grass") grassAt.push(ci);
    const i0 = Math.max(0, Math.floor((cx - R - x0) * N)), i1 = Math.min(nx - 1, Math.ceil((cx + R - x0) * N)), j0 = Math.max(0, Math.floor((cz - R - z0) * N)), j1 = Math.min(nz - 1, Math.ceil((cz + R - z0) * N));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const px = x0 + (i + 0.5) * step, pz = z0 + (j + 0.5) * step;
      if (shapes ? !shapes.some(l => inPoly(l, px, pz, 0, 0, U)) : !inPoly(own, px, pz, cx, cz, 1)) continue;
      const q = j * nx + i; if (cell[q] >= 0 && qh[q] >= y) continue;
      cell[q] = ci; qh[q] = y; kind[q] = kd; flag[q] = f; tintSum[3 * q] = tr; tintSum[3 * q + 1] = tg; tintSum[3 * q + 2] = tb;
    }
  });
  /* a shore wanders: near it a small square takes what lies a little to the side.  Boards and steps keep their line */
  if (water.length) {
    const was = cell.slice(), kin = kind.slice(), R2 = 0.62;
    for (const ci of water) {
      const [cx, cz] = C[ci], i0 = Math.max(0, Math.floor((cx - R2 - x0 - 0.3) * N)), i1 = Math.min(nx - 1, Math.ceil((cx + R2 + 0.3 - x0) * N)), j0 = Math.max(0, Math.floor((cz - R2 - 0.3 - z0) * N)), j1 = Math.min(nz - 1, Math.ceil((cz + R2 + 0.3 - z0) * N));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const q = j * nx + i, a = was[q]; if (a < 0) continue;
        const px = x0 + i * step, pz = z0 + j * step, ox = (fbm(px * 0.9 + 3.7, pz * 0.9 + 1.9) - 0.5) * 1.15, oz = (fbm(px * 0.9 + 41.3, pz * 0.9 + 17.1) - 0.5) * 1.15;
        const ii = i + Math.round(ox * N), jj = j + Math.round(oz * N); if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue;
        const p = jj * nx + ii, b = was[p]; if (b < 0 || b === a) continue;
        const xa = m.cells[keys[a]], xb = m.cells[keys[b]]; if ((xa.k === "water") === (xb.k === "water") || xa.gap || xb.gap || xa.k === "wall" || xb.k === "wall" || kin[q] === AT.planks || kin[p] === AT.planks || Math.abs(topOf(keys[a]) - topOf(keys[b])) > 0.2) continue;
        cell[q] = b; qh[q] = topOf(keys[b]); kind[q] = kin[p]; flag[q] = (xb.k === "water" ? 2 : 0) | (xb.k === "danger" ? 8 : 0);
      }
    }
  }
  const T1 = performance.now();
  /* walls as marks on the sheet */
  const wallSig = JSON.stringify(m.edges) + (m.floor || 0) + keys.map(k => { const x = m.cells[k]; return k + x.k + (x.e || "") + (x.col || "") + (x.gap || ""); }).join(";") + JSON.stringify(m.kinds || 0);
  const wallMark = new Uint8Array(nq), W = S.wallSig === wallSig ? S.wallKept : wallShape(c), newWalls = S.wallSig !== wallSig; S.wallSig = wallSig; S.wallKept = W;
  for (const l of W.lines) { const n = Math.max(1, Math.ceil(Math.hypot(l.bx - l.ax, l.bz - l.az) * N * 2)); for (let i = 0; i <= n; i++) { const px = l.ax + (l.bx - l.ax) * i / n, pz = l.az + (l.bz - l.az) * i / n, qi = Math.floor((px - x0) * N), qj = Math.floor((pz - z0) * N); for (let a = -1; a <= 0; a++) for (let b = -1; b <= 0; b++) { const ii = qi + a + (((px - x0) * N) % 1 > 0.5 ? 1 : 0), jj = qj + b + (((pz - z0) * N) % 1 > 0.5 ? 1 : 0); if (ii >= 0 && jj >= 0 && ii < nx && jj < nz) wallMark[jj * nx + ii] = 1; } } }
  /* how far each small square is from the rooms (and from which spot of them), and from a wall */
  const far = (seed, from) => {
    const d = new Float32Array(nq), a = step, b = step * 1.4142; let w;
    for (let q = 0; q < nq; q++) d[q] = seed[q] ? 0 : 1e6;
    if (from) for (let q = 0; q < nq; q++) from[q] = q;
    for (let j = 0; j < nz; j++) for (let i = 0, q = j * nx; i < nx; i++, q++) {
      if (d[q] === 0) continue; let best = d[q], o = -1;
      if (i > 0 && (w = d[q - 1] + a) < best) { best = w; o = q - 1; }
      if (j > 0) { if ((w = d[q - nx] + a) < best) { best = w; o = q - nx; } if (i > 0 && (w = d[q - nx - 1] + b) < best) { best = w; o = q - nx - 1; } if (i < nx - 1 && (w = d[q - nx + 1] + b) < best) { best = w; o = q - nx + 1; } }
      if (o >= 0) { d[q] = best; if (from) from[q] = from[o]; }
    }
    for (let j = nz - 1; j >= 0; j--) for (let i = nx - 1, q = j * nx + nx - 1; i >= 0; i--, q--) {
      if (d[q] === 0) continue; let best = d[q], o = -1;
      if (i < nx - 1 && (w = d[q + 1] + a) < best) { best = w; o = q + 1; }
      if (j < nz - 1) { if ((w = d[q + nx] + a) < best) { best = w; o = q + nx; } if (i < nx - 1 && (w = d[q + nx + 1] + b) < best) { best = w; o = q + nx + 1; } if (i > 0 && (w = d[q + nx - 1] + b) < best) { best = w; o = q + nx - 1; } }
      if (o >= 0) { d[q] = best; if (from) from[q] = from[o]; }
    }
    return d;
  };
  const roomQ = new Uint8Array(nq), dryQ = water.length ? new Uint8Array(nq) : null;
  for (let q = 0; q < nq; q++) { roomQ[q] = cell[q] >= 0 && !(flag[q] & 1) ? 1 : 0; if (flag[q] & 1) wallMark[q] = 1; if (dryQ) dryQ[q] = flag[q] & 2 ? 0 : 1; }
  const room = q => roomQ[q] === 1, from = new Int32Array(nq), dOut = far(roomQ, from), dWall = far(wallMark, null), dDry = dryQ ? far(dryQ, null) : null;
  /* for the Oracle, who sees the land go on: how far a place is from the open land past the last space */
  let dIn = null; if (m.edit) { const s = new Uint8Array(nq); let any = 0; for (let q = 0; q < nq; q++) if (!roomQ[q] && !(flag[q] & 1) && dWall[q] > dOut[q] + 0.3) any = s[q] = 1; if (any) dIn = far(s, null); }
  /* where people walk: from door to door.  Every room is found by filling it up to its walls; each door gets a path to the
     nearest other door of the room, or to the middle of a room with one door.  Stone is worn there */
  const pathQ = new Float32Array(nq), doors2 = W.lines.filter(l => l.door);
  if (doors2.length) {
    const label = new Int32Array(nq), size = [0], sx = [0], sz = [0], todo = new Int32Array(nq), at = (x, z) => { const i = Math.floor((x - x0) * N), j = Math.floor((z - z0) * N); return i < 0 || j < 0 || i >= nx || j >= nz ? -1 : j * nx + i; };
    const fill = q0 => { const id = size.length; let n = 0, a = 0, b = 0, head = 0, tail = 1; todo[0] = q0; label[q0] = id; while (head < tail) { const q = todo[head++], i = q % nx, j = (q - i) / nx; n++; a += i; b += j; for (const p of [i > 0 ? q - 1 : -1, i < nx - 1 ? q + 1 : -1, j > 0 ? q - nx : -1, j < nz - 1 ? q + nx : -1]) if (p >= 0 && !label[p] && roomQ[p] && !wallMark[p]) { label[p] = id; todo[tail++] = p; } } size.push(n); sx.push(a / n); sz.push(b / n); return id; };
    const by = new Map();
    for (const l of doors2) { const len = Math.hypot(l.bx - l.ax, l.bz - l.az) || 1, mx = (l.ax + l.bx) / 2, mz = (l.az + l.bz) / 2, ux = -(l.bz - l.az) / len, uz = (l.bx - l.ax) / len; for (const s of [-1, 1]) { const q = at(mx + ux * s * 0.42, mz + uz * s * 0.42); if (q < 0 || !roomQ[q] || wallMark[q]) continue; const id = label[q] || fill(q); if (!by.has(id)) by.set(id, []); by.get(id).push({ x: mx, z: mz, ux: ux * s, uz: uz * s }); } }
    const RP = 5, tread = (id, ax, az, bx, bz, ux, uz, vx, vz) => { const D = Math.hypot(bx - ax, bz - az), n = Math.max(2, Math.ceil(D * 5)), k = Math.min(1.6, D * 0.45);
      for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t, c0 = u * u * u, c1 = 3 * u * u * t, c2 = 3 * u * t * t, c3 = t * t * t, px = c0 * ax + c1 * (ax + ux * k) + c2 * (bx + vx * k) + c3 * bx + (vnoise(ax + bx + t * D * 0.7, bz) - 0.5) * 0.7 * Math.sin(t * 3.14), pz = c0 * az + c1 * (az + uz * k) + c2 * (bz + vz * k) + c3 * bz + (vnoise(az + bz + t * D * 0.7, bx + 9) - 0.5) * 0.7 * Math.sin(t * 3.14), ci = Math.floor((px - x0) * N), cj = Math.floor((pz - z0) * N);
        for (let b = -RP; b <= RP; b++) for (let a = -RP; a <= RP; a++) { const ii = ci + a, jj = cj + b; if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue; const q = jj * nx + ii; if (label[q] !== id) continue; const w = 1 - smooth(1.2, RP, Math.hypot(a, b)); if (w > pathQ[q]) pathQ[q] = w; } } };
    for (const [id, l] of by) { const mx = x0 + sx[id] * step, mz = z0 + sz[id] * step; l.forEach((d, i) => { let best = null, bd = 1e9; l.forEach((o, j) => { const w = Math.hypot(o.x - d.x, o.z - d.z); if (j !== i && w < bd) { bd = w; best = o; } }); if (best) tread(id, d.x, d.z, best.x, best.z, d.ux, d.uz, best.ux, best.uz); if (!best || l.length > 2) tread(id, d.x, d.z, mx, mz, d.ux, d.uz, 0, 0); }); }
  }
  const T3 = performance.now();
  /* 3. heights of the small squares */
  const rockF = new Uint8Array(nq), nearQ = new Float32Array(nq), wearQ = new Float32Array(nq), edgeQ = new Float32Array(nq), topY = keys.map(k => topOf(k)), edge = M - 0.6;
  /* first the rooms: small heights, wear, damp edges, and patches of other ground where the map says only "stone" */
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const q = j * nx + i; if (!roomQ[q]) continue;
    const px = x0 + (i + 0.5) * step, pz = z0 + (j + 0.5) * step, dw = dWall[q]; nearQ[q] = dw < 0.6 ? 1 - smooth(0.02, 0.6, dw) : 0;
    if (flag[q] & 2) continue;
    const blob = fbm(px * 0.31 + 7.3, pz * 0.31 + 3.1), path = pathQ[q];
    const wear = smooth(0.12, 0.45, dw) * Math.min(1, path * (0.6 + 0.7 * blob) + smooth(0.5, 0.75, blob) * 0.4 + smooth(0.8, 2, dw) * 0.12);
    wearQ[q] = wear; edgeQ[q] = 1 - smooth(0.05, 0.5 + 1.3 * vnoise(px * 0.63 + 1.7, pz * 0.63 + 9.1), dw);
    if (kind[q] === AT.flags && !(flag[q] & 16)) { if (wear < 0.45 && dw < 0.35 + 0.9 * vnoise(px * 0.9, pz * 0.9 + 31) && fbm(px * 0.23 + 3.3, pz * 0.23 + 47.1) > 0.6) kind[q] = AT.earth; }
  }
  /* on living ground a step of the map is a bank, not a block */
  { const soft = ci => { const n = cellKind[ci]; return n === "grass" || n === "earth" || n === "sand" || n === "snow"; }, mild = q => roomQ[q] && !(flag[q] & 6) && soft(cell[q]), todo = [];
    keys.forEach((k, ci) => { if (soft(ci) && A.near(k).some(o => { const y = set.has(o) ? topOf(o) : null; return y != null && m.cells[o].k !== "water" && Math.abs(y - topY[ci]) > 0.05 && Math.abs(y - topY[ci]) < 1; })) todo.push(ci); });
    const put = [];
    for (const ci of todo) { const [cx, cz] = C[ci], i0 = Math.max(4, Math.floor((cx - R - x0) * N)), i1 = Math.min(nx - 5, Math.ceil((cx + R - x0) * N)), j0 = Math.max(4, Math.floor((cz - R - z0) * N)), j1 = Math.min(nz - 5, Math.ceil((cz + R - z0) * N));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const q = j * nx + i; if (cell[q] !== ci || !mild(q)) continue;
        const oi = Math.round((vnoise(i * 0.13 + 3, j * 0.13) - 0.5) * 2.8), oj = Math.round((vnoise(i * 0.13, j * 0.13 + 9) - 0.5) * 2.8); let s = 0, n = 0; for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) { const p = (j + oj + b) * nx + i + oi + a; if (p >= 0 && p < nq && mild(p) && Math.abs(topY[cell[p]] - topY[ci]) < 1) { s += topY[cell[p]]; n++; } } if (n) put.push(q, s / n); } }
    for (let i = 0; i < put.length; i += 2) qh[put[i]] = put[i + 1]; }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const q = j * nx + i, px = x0 + (i + 0.5) * step, pz = z0 + (j + 0.5) * step;
    if (roomQ[q]) {
      const dw = dWall[q];
      if (flag[q] & 2) { const x = m.cells[keys[cell[q]]], bed = x.dp > 2 ? 0.85 : x.dp > 1 ? 0.45 : 0.17; const shore = dDry[q] - 0.24 * vnoise(px * 1.9 + 4, pz * 1.9); if (shore < 0) qh[q] += 0.1; else qh[q] -= 0.035 + bed * smooth(0, 0.7, shore) * (0.8 + 0.4 * vnoise(px * 1.3, pz * 1.3)); }
      else qh[q] += (fbm(px * 0.9, pz * 0.9) - 0.5) * 0.034 + (dw < 0.3 ? 0.016 * (1 - smooth(0, 0.3, dw)) * vnoise(px * 3.1, pz * 3.1) : 0);
      continue;
    }
    const d = dOut[q], s = from[q], yN = cell[s] >= 0 ? topY[cell[s]] + (flag[s] & 2 ? 0.12 : 0) : 0, solid = (flag[q] & 1) === 1, walled = solid || dWall[q] <= d + 0.3;
    if (!solid) { kind[q] = d < 0.55 || !walled ? kind[s] : AT.rock; tintSum[3 * q] = tintSum[3 * s]; tintSum[3 * q + 1] = tintSum[3 * s + 1]; tintSum[3 * q + 2] = tintSum[3 * s + 2]; }
    if (d > edge) { qh[q] = yN + (walled ? WALL + 1.1 : -0.5); rockF[q] = walled ? 1 : 0; continue; }      /* out in the dark nobody sees the shape */
    if (!solid && !walled && d > 2.5 && fbm(px * 0.35, pz * 0.35) > 0.5) kind[q] = kind[s] === AT.flags || kind[s] === AT.planks ? AT.earth : AT.rock;
    if (walled) {
      const rough = fbm(px * 0.8 + 3, pz * 0.8 + 8), crag = d < 3.4 ? fbm(px * 2.6, pz * 2.6) : 0.5;
      let top = WALL * (0.86 + 0.5 * rough) + (crag - 0.5) * 0.3;
      if (!solid) {
        /* broken rock that climbs away from the rooms in ledges, never so steep that it hides a room from above */
        const ridge = 1 - Math.abs(2 * fbm(px * 0.42 + 13.1, pz * 0.42 + 4.7) - 1);
        let up = smooth(0.45, 4.4, d) * (0.45 + 2.3 * ridge * rough) + (crag - 0.5) * 0.34 * smooth(0.4, 1.3, d);
        if (up > 0) { const t = up / LEDGE, f = Math.floor(t); up = Math.min((f + smooth(0.7, 0.92, t - f)) * LEDGE, d * 0.75); } else up = 0;
        top = WALL - 0.13 + (rough - 0.5) * 0.1 + up;
      }
      qh[q] = yN + top * smooth(solid ? -0.05 : 0.03, solid ? 0.3 : 0.36, d + (crag - 0.5) * 0.12) + (crag - 0.5) * 0.09 * smooth(0.2, 0.6, d);
      rockF[q] = 1;
    } else qh[q] = yN - 0.5 * smooth(0.4, 5.5, d) + (fbm(px * 0.7, pz * 0.7) - 0.5) * 0.22 * smooth(0.1, 1.6, d) + (d < 2.5 ? (vnoise(px * 2.4, pz * 2.4) - 0.5) * 0.06 * smooth(0, 0.6, d) : 0);
  }
  const T4 = performance.now();
  /* 4. the sheet itself */
  const vx = nx + 1, vz = nz + 1, nv = vx * vz, B = S.buf && S.buf.nv === nv && S.buf.nq === nq ? S.buf : (S.buf = { nv, nq, pos: new Float32Array(nv * 3), nor: new Float32Array(nv * 3), aG: new Float32Array(nv * 4), aW: new Float32Array(nv * 4), aTint: new Uint8Array(nv * 4), index: new Uint32Array(nq * 6), geo: null }), { pos, nor, aG, aW, aTint, index } = B, H = new Float32Array(nv), Q4 = [0, 0, 0, 0], outK = 1 / (M - 0.5);
  for (let j = 0; j < vz; j++) { const ja = j > 0 ? j - 1 : 0, jb = j < nz ? j : nz - 1; for (let i = 0; i < vx; i++) {
    const ia = i > 0 ? i - 1 : 0, ib = i < nx ? i : nx - 1; Q4[0] = ja * nx + ia; Q4[1] = ja * nx + ib; Q4[2] = jb * nx + ia; Q4[3] = jb * nx + ib;
    let hi = -1e9, lo = 1e9, sum = 0, near = 0, out = 0, wet = 0, rk = 0, wr = 0, ed = 0, any = false;
    for (let k = 0; k < 4; k++) { const q = Q4[k], h = qh[q]; sum += h; if (h < lo) lo = h; near += nearQ[q]; wr += wearQ[q]; ed += edgeQ[q]; out += dOut[q]; rk += rockF[q]; if (flag[q] & 2) wet++; if (roomQ[q] && !(flag[q] & 4)) { any = true; if (h > hi) hi = h; } }
    const v = j * vx + i, y = any ? hi : sum * 0.25; H[v] = y;
    let px = x0 + i * step, pz = z0 + j * step, py = y;
    /* the edge of a step or a ledge is broken, not ruled: its points are pushed about and chipped */
    if (any && hi - lo > 0.12) { const a = vnoise(px * 1.7 + 11, pz * 1.7), b = vnoise(px * 1.7, pz * 1.7 + 23), f = vnoise(px * 6.1, pz * 6.1); px += (a - 0.5) * 0.2 + (f - 0.5) * 0.07; pz += (b - 0.5) * 0.2 + (0.5 - f) * 0.07; py -= Math.max(0, f - 0.45) * Math.min(0.22, (hi - lo) * 0.4); }
    pos[3 * v] = px; pos[3 * v + 1] = py; pos[3 * v + 2] = pz;
    aG[4 * v] = any ? near * 0.25 : 0; aG[4 * v + 1] = Math.min(1, out * 0.25 * outK); aG[4 * v + 2] = wet * 0.25; aG[4 * v + 3] = rk * 0.25; aW[4 * v] = wr * 0.25; aW[4 * v + 1] = ed * 0.25; aW[4 * v + 3] = dIn ? Math.max(0, 1 - Math.min(dIn[Q4[0]], dIn[Q4[1]], dIn[Q4[2]], dIn[Q4[3]]) / 0.9) : 0;
  } }
  const inv = 1 / (2 * step);
  for (let j = 0; j < vz; j++) for (let i = 0; i < vx; i++) { const v = j * vx + i, ax = (H[i > 0 ? v - 1 : v] - H[i < nx ? v + 1 : v]) * inv, az = (H[j > 0 ? v - vx : v] - H[j < nz ? v + vx : v]) * inv, k = 1 / Math.sqrt(ax * ax + 1 + az * az); nor[3 * v] = ax * k; nor[3 * v + 1] = k; nor[3 * v + 2] = az * k;
    /* how deep a place lies among its surroundings: hollows and the foot of a ledge are dark, edges are pale */
    aW[4 * v + 2] = aG[4 * v + 3] > 0 && i > 2 && j > 2 && i < nx - 2 && j < nz - 2 ? (H[v - 3] + H[v + 3] + H[v - 3 * vx] + H[v + 3 * vx]) * 0.25 - H[v] : 0; }
  let ni = 0;
  /* out in the dark one big square stands for many small ones */
  for (let bj = 0; bj < nz; bj += N) for (let bi = 0; bi < nx; bi += N) {
    const j1 = Math.min(nz, bj + N), i1 = Math.min(nx, bi + N); let dark = true;
    for (let j = bj; j < j1 && dark; j++) for (let i = bi; i < i1; i++) if (dOut[j * nx + i] <= edge + 0.2) { dark = false; break; }
    if (dark) { const a = bj * vx + bi, b = bj * vx + i1, d = j1 * vx + bi, e = j1 * vx + i1; index[ni++] = a; index[ni++] = d; index[ni++] = e; index[ni++] = a; index[ni++] = e; index[ni++] = b; continue; }
    for (let j = bj; j < j1; j++) for (let i = bi; i < i1; i++) { const q = j * nx + i; if (flag[q] & 4) continue; const a = j * vx + i, b = a + 1, d = a + vx, e = d + 1; if ((i + j) & 1) { index[ni++] = a; index[ni++] = d; index[ni++] = b; index[ni++] = b; index[ni++] = d; index[ni++] = e; } else { index[ni++] = a; index[ni++] = d; index[ni++] = e; index[ni++] = a; index[ni++] = e; index[ni++] = b; } }
  }
  /* the same sheet is filled again as long as the map keeps its size */
  let geo = B.geo;
  if (!geo) { geo = B.geo = new WG.BufferGeometry(); geo.setAttribute("position", new WG.BufferAttribute(pos, 3)); geo.setAttribute("normal", new WG.BufferAttribute(nor, 3)); geo.setAttribute("aG", new WG.BufferAttribute(aG, 4)); geo.setAttribute("aW", new WG.BufferAttribute(aW, 4)); geo.setAttribute("aTint", new WG.BufferAttribute(aTint, 4, true)); geo.setIndex(new WG.BufferAttribute(index, 1)); }
  else { for (const k of ["position", "normal", "aG", "aW"]) geo.attributes[k].needsUpdate = true; geo.index.needsUpdate = true; }
  geo.setDrawRange(0, ni);
  const swapMesh = (key, g, mat, cast = true) => { let o = S[key]; if (!g) { if (o) o.visible = false; return null; } if (!o) { o = S[key] = new T.Mesh(g, mat); o.frustumCulled = false; o.castShadow = cast; o.receiveShadow = true; S.group.add(o); } else if (o.geometry !== g) { o.geometry.dispose(); o.geometry = g; } o.visible = true; return o; };
  /* the ground throws a shadow only where it has heights of its own: every light draws it once more for that */
  let lowest = 1e9, highest = -1e9, rocky = false; keys.forEach((k, i) => { if (m.cells[k].k === "wall") rocky = true; else { lowest = Math.min(lowest, topY[i]); highest = Math.max(highest, topY[i]); } });
  swapMesh("ground", geo, paint.ground).castShadow = rocky || highest - lowest > 0.2;
  if (newWalls) swapMesh("walls", W.geometry.attributes.position.count ? W.geometry : null, paint.wall);
  rising.set(W, S.group, paint, c);

  const T5 = performance.now();
  /* 5. the small pictures: which surface, and what color */
  const data = new Uint8Array(nq * 4), tw = Math.ceil(nx / 4), th = Math.ceil(nz / 4), tint = new Uint8Array(tw * th * 4);
  for (let q = 0; q < nq; q++) { data[4 * q] = kind[q]; data[4 * q + 1] = flag[q] & 8 ? 255 : 0; data[4 * q + 2] = flag[q] & 16 ? 255 : 0; data[4 * q + 3] = 255; }
  for (let j = 0; j < th; j++) for (let i = 0; i < tw; i++) { let r = 0, g = 0, b = 0, n = 0; for (let y = j * 4; y < Math.min(nz, j * 4 + 4); y++) for (let x = i * 4; x < Math.min(nx, i * 4 + 4); x++) { const q = y * nx + x; if (!tintSum[3 * q]) continue; r += tintSum[3 * q]; g += tintSum[3 * q + 1]; b += tintSum[3 * q + 2]; n++; } const o = 4 * (j * tw + i); tint[o] = n ? Math.min(255, r / n * 127.5) : 127; tint[o + 1] = n ? Math.min(255, g / n * 127.5) : 127; tint[o + 2] = n ? Math.min(255, b / n * 127.5) : 127; tint[o + 3] = 255; }
  const pic = (key, d, w, h, filter, node) => { let t = S[key]; if (!t || t.image.width !== w || t.image.height !== h) { t?.dispose(); t = S[key] = new WG.DataTexture(d, w, h, WG.RGBAFormat, WG.UnsignedByteType); t.minFilter = t.magFilter = filter; t.wrapS = t.wrapT = WG.ClampToEdgeWrapping; t.colorSpace = WG.NoColorSpace; t.generateMipmaps = false; node.value = t; } else t.image.data.set(d); t.needsUpdate = true; };
  pic("kind", data, nx, nz, WG.NearestFilter, kindN);
  /* every point of the sheet takes the soft color from a little to the side, so no color ends along a space */
  let one = true; for (let i = 4; i < tint.length && one; i += 4) if (tint[i] !== tint[0] || tint[i + 1] !== tint[1] || tint[i + 2] !== tint[2]) one = false;
  for (let j = 0, v = 0; j < vz; j++) for (let i = 0; i < vx; i++, v++) {
    if (!one) {
      const in1 = aG[4 * v + 1] < 0.1, px = x0 + i * step, pz = z0 + j * step, fx = Math.max(0, Math.min(tw - 1.001, i / 4 - 0.5 + (in1 ? (vnoise(px * 0.9 + 5, pz * 0.9) - 0.5) * 2.2 : 0))), fz = Math.max(0, Math.min(th - 1.001, j / 4 - 0.5 + (in1 ? (vnoise(px * 0.9, pz * 0.9 + 17) - 0.5) * 2.2 : 0))), ii = fx | 0, jj = fz | 0, u = fx - ii, w = fz - jj;
      const a = 4 * (jj * tw + ii), b = a + 4, d = a + 4 * tw, e = d + 4; for (let k = 0; k < 3; k++) aTint[4 * v + k] = (tint[a + k] * (1 - u) + tint[b + k] * u) * (1 - w) + (tint[d + k] * (1 - u) + tint[e + k] * u) * w;
    } else { aTint[4 * v] = tint[0]; aTint[4 * v + 1] = tint[1]; aTint[4 * v + 2] = tint[2]; }
  }
  geo.attributes.aTint.needsUpdate = true;
  spot.value.set(x0, z0, x1 - x0, z1 - z0);

  /* 6. water */
  let wg = null;
  if (water.length) {
    const p = [], n = [], dp = [], ix = [], at = new Map(), wet = q => (flag[q] & 2) === 2;
    const vert = (i, j) => { const id = j * vx + i; let v = at.get(id); if (v == null) { let y = -1e9, deep = 0; for (let w = 0; w < 2 && y < -1e8; w++) for (let b = -1 - w; b <= w; b++) for (let a = -1 - w; a <= w; a++) {      /* the outer points of the shore have no water beside them, only one step on: without that step they hung far below the map */  const ii = Math.min(nx - 1, Math.max(0, i + a)), jj = Math.min(nz - 1, Math.max(0, j + b)), q = jj * nx + ii; if (wet(q)) { const k = keys[cell[q]]; y = Math.max(y, topOf(k)); deep = Math.max(deep, smooth(0, 0.8, topOf(k) - qh[q])); } } v = p.length / 3; p.push(x0 + i * step, y, z0 + j * step); n.push(0, 1, 0); dp.push(deep); at.set(id, v); } return v; };
    for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) { const q = j * nx + i; if (!(wet(q) || wet(q - 1) || wet(q + 1) || wet(q - nx) || wet(q + nx))) continue; const a = vert(i, j), b = vert(i + 1, j), d = vert(i, j + 1), e = vert(i + 1, j + 1); ix.push(a, d, e, a, e, b); }
    wg = new WG.BufferGeometry(); wg.setAttribute("position", new WG.Float32BufferAttribute(p, 3)); wg.setAttribute("normal", new WG.Float32BufferAttribute(n, 3)); wg.setAttribute("aDeep", new WG.Float32BufferAttribute(dp, 1)); wg.setIndex(ix);
  }
  const wm = swapMesh("water", wg, paint.water, false); if (wm) wm.renderOrder = 1;

  const T7 = performance.now();
  /* 7. what lies about */
  for (const o of S.bits) { S.group.remove(o); o.dispose?.(); } S.bits = [];
  const heightAt = (x, z) => { const fx = Math.max(0, Math.min(nx - 0.001, (x - x0) * N)), fz = Math.max(0, Math.min(nz - 0.001, (z - z0) * N)), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, a = H[j * vx + i], b = H[j * vx + i + 1], d = H[(j + 1) * vx + i], e = H[(j + 1) * vx + i + 1]; return a + (b - a) * u + (d - a) * v + (a - b - d + e) * u * v; };
  const free = (x, z) => { const i = Math.floor((x - x0) * N), j = Math.floor((z - z0) * N); if (i < 0 || j < 0 || i >= nx || j >= nz) return false; const q = j * nx + i; return room(q) && !(flag[q] & 6); };
  if (amount > 0) {
    const rocks = [[], [], []], boulders = [], tufts = [], bones = [], slabs = [], boards = [], green = new WG.Color("#5d7a2c"), white = new WG.Color(1, 1, 1), pale = new WG.Color("#b9ac8d");
    const grim = /crypt|tomb|grave|bone|catacomb|ossuar|lair|den\b/i.test(m.name || "");
    W.lines.forEach((l, li) => {
      const len = Math.hypot(l.bx - l.ax, l.bz - l.az), dx = (l.bx - l.ax) / len, dz = (l.bz - l.az) / len, seed = Math.round(l.ax * 31 + l.bx * 17), seed2 = Math.round(l.az * 29 + l.bz * 13) + li;
      const at = (t, off, side) => [l.ax + dx * t - dz * off * side, l.az + dz * t + dx * off * side], inDoor = t => l.door && Math.abs(t - len / 2) < len * 0.42;
      /* grit and small stones all along the foot of a wall, never out where people stand */
      const n = Math.round(len * 8 * amount);
      for (let i = 0; i < n; i++) {
        const r = k => hash(seed + i * 7 + k * 101, seed2), t = r(1) * len, side = r(2) < 0.5 ? -1 : 1, s = 0.014 + r(5) * r(4) * 0.05, [x, z] = at(t, Math.max(0.19, 0.2 + r(3) * r(3) * 0.26 - s), side);
        if (!free(x, z) || inDoor(t)) continue;
        if (r(8) < 0.03 * (grim ? 3 : 1)) bones.push([x, heightAt(x, z) + 0.012, z, r(6) * 6.28, 0.8 + r(7) * 0.5, pale]);
        else rocks[i % 3].push([x, heightAt(x, z) + s * 0.12, z, r(6) * 6.28, s, s * (0.55 + r(7) * 0.5), white]);
      }
      /* heaps of rubble against the wall, with a broken flagstone or a board now and then */
      const heaps = Math.floor(len * 0.4 * amount + hash(seed + 977, seed2));
      for (let hp = 0; hp < heaps; hp++) {
        const r = k => hash(seed + hp * 131 + k * 211 + 5003, seed2 * 3 + 1), t = (0.06 + 0.88 * r(1)) * len, side = r(2) < 0.5 ? -1 : 1, cnt = 4 + Math.floor(r(3) * 7); if (inDoor(t)) continue;
        for (let i = 0; i < cnt; i++) {
          const s = 0.028 + r(10 + i) * r(30 + i) * 0.085, [x, z] = at(t + (r(50 + i) - 0.5) * 0.75, Math.max(0.19, 0.345 - s - r(70 + i) * 0.1), side);
          if (free(x, z)) rocks[i % 3].push([x, heightAt(x, z) + s * 0.12, z, r(90 + i) * 6.28, s, s * (0.5 + r(110 + i) * 0.55), white]);
        }
        if (r(4) < 0.5) { const s = 0.08 + r(5) * 0.07, [x, z] = at(t + (r(6) - 0.5) * 0.5, 0.33 - s * 0.6, side); if (free(x, z)) slabs.push([x, heightAt(x, z) + 0.006, z, r(7) * 6.28, s, (r(8) - 0.5) * 0.5, white]); }
        if (r(9) < 0.3) { const b = 0.3 + r(12) * 0.3, [x, z] = at(t + (r(13) - 0.5) * 0.6, 0.27, side); if (free(x, z)) boards.push([x, heightAt(x, z) + 0.012, z, Math.atan2(-dz, dx) + (r(14) - 0.5) * 0.5, b, white]); }
      }
    });
    /* a few pebbles anywhere but the middle of a space; grass where the ground is grass; dry tufts where flags are gone */
    keys.forEach((k, ci) => {
      const [cx, cz] = C[ci], h = (a, b) => hash(Math.round(cx * 8) * 7 + a * 53 + b, Math.round(cz * 8) * 3 + a), x = m.cells[k], bony = /crypt|tomb|grave|bone|catacomb|ossuar/i.test((areaOf[k]?.name || ""));
      const n = Math.round((x.k === "rough" ? 9 : 3) * amount + h(0, 1) * 0.99);
      for (let i = 0; i < n; i++) { const a = h(i, 2) * 6.28, r = (x.k === "rough" ? 0.12 : 0.3) + h(i, 3) * 0.19, px = cx + Math.cos(a) * r, pz = cz + Math.sin(a) * r; if (!free(px, pz)) continue; const s = x.k === "rough" ? 0.025 + h(i, 4) * 0.06 : 0.011 + h(i, 4) * h(i, 6) * 0.03; rocks[i % 3].push([px, heightAt(px, pz) + s * 0.1, pz, h(i, 5) * 6.28, s, s * 0.6, white]); }
      if (bony && h(7, 7) < 0.45 * amount) { const a = h(8, 2) * 6.28, px = cx + Math.cos(a) * 0.36, pz = cz + Math.sin(a) * 0.36; if (free(px, pz)) bones.push([px, heightAt(px, pz) + 0.012, pz, h(9, 1) * 6.28, 0.9 + h(9, 2) * 0.4, pale]); }
      if (cellKind[ci] === "grass") { const g = Math.round(34 * amount); for (let i = 0; i < g; i++) { const px = cx + (h(i, 11) - 0.5) * 1.05, pz = cz + (h(i, 12) - 0.5) * 1.05; if (free(px, pz)) tufts.push([px, heightAt(px, pz), pz, h(i, 13) * 6.28, 0.35 + h(i, 14) * 0.45 + 0.7 * smooth(0.55, 0.75, vnoise(px * 0.8, pz * 0.8)), green]); } }
      /* the open floor: where four spaces meet, now and then a few chips of stone and a broken flag, never where people walk */
      else if (cellKind[ci] === "flags" || cellKind[ci] === "rock") {
        const px = cx + 0.5 * (R < 0.6 ? 0.7 : 1), pz = cz + 0.5 * (R < 0.6 ? 0.7 : 1), way = pathQ[Math.min(nq - 1, Math.floor((pz - z0) * N) * nx + Math.floor((px - x0) * N))];
        if (h(1, 31) < 0.24 * amount && way < 0.2 && free(px, pz)) {
          const cnt = 2 + Math.floor(h(2, 31) * 5);
          for (let i = 0; i < cnt; i++) { const a = h(i, 32) * 6.28, r = 0.03 + h(i, 33) * 0.17, s = 0.014 + h(i, 34) * h(i, 35) * 0.045, qx = px + Math.cos(a) * r, qz = pz + Math.sin(a) * r; if (free(qx, qz)) rocks[i % 3].push([qx, heightAt(qx, qz) + s * 0.1, qz, h(i, 36) * 6.28, s, s * 0.6, white]); }
          if (h(3, 31) < 0.6) { const s = 0.07 + h(4, 31) * 0.07; slabs.push([px, heightAt(px, pz) + 0.004, pz, h(5, 31) * 6.28, s, (h(6, 31) - 0.5) * 0.16, white]); }
        }
      }
    });
    /* past the walls: boulders on the broken rock, darker the farther out */
    if (m.edit) for (let gz = z0 + 0.5; gz < z1; gz += 0.8) for (let gx = x0 + 0.5; gx < x1; gx += 0.8) {
      const r = k => hash(Math.round(gx * 10) + k * 37, Math.round(gz * 10) - k * 11), px = gx + (r(1) - 0.5) * 0.7, pz = gz + (r(2) - 0.5) * 0.7, i = Math.floor((px - x0) * N), j = Math.floor((pz - z0) * N); if (i < 0 || j < 0 || i >= nx || j >= nz) continue;
      const q = j * nx + i, d = dOut[q]; if (roomQ[q] || !rockF[q] || d < 0.6 || d > 2.3 || r(3) > 0.5 * amount + 0.1) continue;
      const s = Math.min(0.09 + r(4) * r(5) * 0.36, dWall[q] - 0.3, d - 0.35); if (s < 0.07) continue;
      const f = 1 - smooth(0.12, 0.84, d / (M - 0.5));
      boulders.push([px, heightAt(px, pz) + s * 0.1, pz, r(6) * 6.28, s, s * (0.6 + r(7) * 0.5), new WG.Color(f, f, f)]);
    }
    /* scree: small stones lie where a ledge ends */
    const scree = [];
    if (m.edit) for (let j = 4; j < nz - 4; j += 2) for (let i = 4; i < nx - 4; i += 2) {
      const q = j * nx + i, d = dOut[q]; if (!rockF[q] || roomQ[q] || d < 0.5 || d > 2.4) continue;
      const v = j * vx + i, low = aW[4 * v + 2], r = hash(i * 3 + 1, j * 5 + 2); if (r > (low > 0.03 ? 0.75 : 0.07) * amount) continue;
      const px = x0 + (i + hash(i, j * 3)) * step, pz = z0 + (j + hash(i * 3, j)) * step, s = 0.025 + hash(i + 7, j) * hash(i, j + 7) * 0.09, f = (1 - smooth(0.1, 0.75, d / (M - 0.5))) * 0.8 * (0.6 + 0.6 * hash(i + 3, j + 3));
      scree.push([px, heightAt(px, pz) + s * 0.15, pz, hash(j, i) * 6.28, s, s * 0.65, new WG.Color(f, f, f)]);
    }
    const mat4 = new WG.Matrix4(), q4 = new WG.Quaternion(), v3 = new WG.Vector3(), s3 = new WG.Vector3(), e3 = new WG.Euler();
    /* each entry ends with its color */
    const many = (list, shape, mat, fn, cast) => { if (!list.length) return; const o = new T.InstancedMesh(shape, mat, list.length); list.forEach((l, i) => { fn(l); o.setMatrixAt(i, mat4.compose(v3, q4, s3)); o.setColorAt(i, l[l.length - 1]); }); o.frustumCulled = false; o.castShadow = cast; o.receiveShadow = true; S.group.add(o); S.bits.push(o); };
    rocks.forEach((l, i) => many(l, S.shapes.stones[i], paint.stone, r => { v3.set(r[0], r[1], r[2]); q4.setFromEuler(e3.set(0, r[3], 0)); s3.set(r[4], r[5], r[4] * (0.7 + (r[3] % 1) * 0.5)); }, true));
    many(boulders, S.shapes.boulder, paint.stone, r => { v3.set(r[0], r[1], r[2]); q4.setFromEuler(e3.set((r[3] % 1 - 0.5) * 0.5, r[3], 0)); s3.set(r[4], r[5] * 1.15, r[4] * (0.7 + (r[3] % 1) * 0.5)); }, true);
    many(scree, S.shapes.grit, paint.stone, r => { v3.set(r[0], r[1], r[2]); q4.setFromEuler(e3.set(0, r[3], 0)); s3.set(r[4], r[5], r[4] * 0.8); }, false);
    many(slabs, S.shapes.slab, paint.slab, r => { v3.set(r[0], r[1], r[2]); q4.setFromEuler(e3.set(r[5], r[3], 0)); s3.set(r[4], 0.022, r[4] * (0.7 + (r[3] % 1) * 0.4)); }, true);
    many(boards, S.shapes.board, paint.wood, r => { v3.set(r[0], r[1], r[2]); q4.setFromEuler(e3.set(0, r[3], 0)); s3.set(r[4], 0.016, 0.07); }, true);
    many(tufts, S.shapes.tuft, paint.plant, r => { v3.set(r[0], r[1] - 0.01, r[2]); q4.setFromEuler(e3.set(0, r[3], 0)); s3.set(r[4], r[4], r[4]); }, false);
    many(bones, S.shapes.bone, paint.bone, r => { v3.set(r[0], r[1], r[2]); q4.setFromEuler(e3.set(0, r[3], (r[3] % 1 - 0.5) * 0.25)); s3.set(r[4], r[4], r[4]); }, true);
  }
  window.BH3D_BOOT?.shadows?.();
  S.last = { ms: +(performance.now() - t0).toFixed(1), parts: [T1 - t0, T3 - T1, T4 - T3, T5 - T4, T7 - T5, performance.now() - T7].map(v => +v.toFixed(1)), squares: nq, triangles: ni / 3 + W.geometry.attributes.position.count / 3, bits: S.bits.reduce((a, o) => a + o.count, 0), x0, z0, nx, nz, heightAt };
  return S.last;
}

/* Called before every picture: walls stand tall behind what a low camera looks at.  True while one still moves. */
export function tick(c) { return S.group ? rising.tick(c) : false; }

/* what the last build cost, and the height of the ground at a place (for checks) */
export const last = () => S.last;
