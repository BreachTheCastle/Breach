/* How the map looks when the look is switched on (localStorage "bh-fs-look" = "1"):
   real lights made from the map's own lamps, a moon or a sun with a shadow, low
   fill, haze, and the finishing of the picture (contact shading, glow, filmic
   tone mapping, grading, vignette, grain).

   boot.js loads this file and puts the result at window.BHLOOK.  The map calls
   it from a few short hooks, each of which does nothing without BHLOOK:

     BHLOOK.setup({ T, R, scene, sky, sun, lamps, uni })  map3d.js, once, when the scene is made
     BHLOOK.lamps({ m, gl, A, at3, x0, y0 })              map3d.js, whenever the map's light changes
     BHLOOK.tick({ dt, t, flames, minis, view, cam, sun, model, turn, sel, rings })
                                                          map3d.js, before every picture; true keeps the picture moving
     BHLOOK.pointer(places, color)                        map3d.js, the marks under the pointer
     BHLOOK.cone(mesh)                                    map3d.js, a foe's sight on the ground
     BHLOOK.draw(renderer, scene, camera)                 boot.js, in place of the plain drawing
     BHLOOK.ratio(asked, renderer)                        boot.js, how fine the picture is drawn
     BHLOOK.spell(ask, units, stuff)                      three/map/fx.js, the light of an effect
     BHLOOK.flash(place, color, power, seconds, follow)   a light for a moment, for anyone

   What others may use is listed in tools/three/notes/look.md under "BHLOOK".
   How it is built and what is still open: tools/three/notes/look-light.md. */

import * as WG from "../vendor/three.webgpu.js";
import {
  attribute, pass, mrt, output, emissive, screenUV, screenCoordinate, uniform, texture, vec2, vec3, vec4, float, mix, smoothstep, dot, max, min, exp, clamp,
  renderOutput, interleavedGradientNoise, Fn, time, fract, fog, positionWorld, positionView, normalWorld, renderGroup, uv, mx_noise_float, instanceIndex, hash, sin, cos, atan, select,
  positionLocal, materialOpacity, normalWorldGeometry, cameraPosition, uniformArray, If, abs, floor, normalize, pow, mx_fractal_noise_float, reference, cubeTexture, vogelDiskSample,
} from "../vendor/three.tsl.js";
import { bloom } from "../vendor/addons/tsl/display/BloomNode.js";
import { ao } from "../vendor/addons/tsl/display/GTAONode.js";
import { fxaa } from "../vendor/addons/tsl/display/FXAANode.js";
import { gaussianBlur } from "../vendor/addons/tsl/display/GaussianBlurNode.js";
import { dof } from "../vendor/addons/tsl/display/DepthOfFieldNode.js";
import * as LIGHT from "./light.js";
import { createAir } from "../engine/air.js";
import { sconceShape, SCONCE } from "./walls.js";

const LUMA = vec3(0.2126, 0.7152, 0.0722);
const col = c => new WG.Color(c);

/* ---------- Quality ---------- */
/* shadowed: lamps with a shadow of their own.  The rest shine through the field (see below). */
export const QUALITY = {
  /* pixels: how much finer than the screen the picture is drawn (never past cap), so edges are clean and nothing looks blown up */
  low:    { name: "low",    shadowed: 1, lampMap: 512,  sunMap: 1024, ao: false, bloom: true, aa: true, pixels: 1,    cap: 1.5, volSteps: 0,  volScale: 0.25, dof: false },
  medium: { name: "medium", shadowed: 3, lampMap: 512,  sunMap: 2048, ao: true,  bloom: true, aa: true,  pixels: 1,    cap: 1.5, volSteps: 10, volScale: 0.25, dof: false },
  high:   { name: "high",   shadowed: 4, lampMap: 1024, sunMap: 2048, ao: true,  bloom: true, aa: true,  pixels: 1.35, cap: 1.5, volSteps: 16, volScale: 0.5,  dof: true },
};
const STEPS = ["low", "medium", "high"];
/* The step a device starts with, and the highest one it may climb to by itself.  Only a card that is known to be strong
   starts high: a page can't tell a weak built-in card from a good one, and climbing after a while costs less than crawling.
   What ran well the last time (localStorage RAN: the step, with "!" when the one above it proved too slow) comes first. */
const RAN = "bh-fs-look-ran";
const guess = (boot, ran) => {
  const phone = (navigator.maxTouchPoints > 0 && Math.min(screen.width, screen.height) < 820) || /Mobi|Android/i.test(navigator.userAgent);
  const b = boot.first && boot.first.backend, card = b && b.device && b.device.adapterInfo || {}, soft = !!card.isFallbackAdapter;
  const top = phone || soft ? "low" : "high", was = String(ran || "").replace("!", "");
  if (QUALITY[was] && STEPS.indexOf(was) <= STEPS.indexOf(top)) return { q: was, top, wait: /!$/.test(ran) ? 300 : 15 };
  return { q: top === "low" || boot.backend !== "webgpu" ? "low" : /nvidia/i.test(card.vendor || "") && (navigator.hardwareConcurrency || 4) > 4 ? "high" : "medium", top, wait: 15 };
};

/* ---------- Moods ---------- */
/* Each is a whole setup.  key: the light with the long shadow (moon or sun), from: where it stands
   (x, y, z as seen from the middle of the view), sky and ground: the fill, haze, exposure, grading.
   sky3: what stands above the walls (a hall of arches when left out, "cave" or "open"), top and low: its
   colors high up and at the horizon, glow: the light around the sun or moon in it, stars: how many.
   lift: how much more fill there is seen from above, over: what the backdrop turns to then (low when left out),
   figure: how much gentle light of their own people get, airCap: the most the light in the air may add. */
export const MOODS = {
  torch: { name: "Torchlit night", key: "#9cb0ea", keyPower: 1.9, from: [-0.55, 0.72, 0.42], sky: "#4a5f94", ground: "#1a1614", fill: 1.0, lift: 3.2, over: "#26354f", rim: "#8fb0ff", figure: 0.16, contrast: 0.42,
    back: "#04060c", top: "#05070d", low: "#18284a", haze: "#0e1a30", thick: 0.012, mist: 0.2, exposure: 1.18, lamp: 1, shadowTint: "#121d3a", lightTint: "#ffedd6", warmth: 1, bloom: 0.5, vignette: 0.9, env: 0.4, sat: 1.0 },
  moon: { name: "Moonlit", key: "#a4bcff", keyPower: 2.0, from: [-0.5, 0.62, -0.5], sky: "#46608f", ground: "#141820", fill: 1.1, rim: "#9ab8ff", figure: 0.18, sky3: "open", stars: 1, glow: 0.2,
    eye: 0.3, over: "#263243", back: "#18202f", top: "#04070f", low: "#152138", haze: "#121f3a", thick: 0.01, mist: 0.2, exposure: 1.35, lamp: 1, shadowTint: "#101c38", lightTint: "#f4f4ff", warmth: 0.6, bloom: 0.45, vignette: 0.85, env: 0.45, sat: 1.0 },
  dusk: { name: "Dusk", key: "#ff9a5c", keyPower: 3.0, from: [-0.8, 0.3, -0.5], sky: "#6472a4", ground: "#33261f", fill: 1.1, rim: "#a8a8ff", figure: 0.18, sky3: "open", stars: 0.15, glow: 0.5,
    eye: 0.4, over: "#4a3a48", back: "#4e3a42", top: "#171c3c", low: "#8a4d44", haze: "#3a2a3c", thick: 0.009, mist: 0.12, exposure: 1.15, lamp: 0.8, shadowTint: "#181a40", lightTint: "#ffe2c0", warmth: 1, bloom: 0.45, vignette: 0.75, env: 0.5, sat: 1.0 },
  day: { name: "Day", key: "#fff0d8", keyPower: 3.6, from: [-0.5, 0.66, -0.42], sky: "#a4bce8", ground: "#5a4a3a", fill: 1.0, rim: "#c8d8ff", figure: 0.12, edge: 0.8, sky3: "open", glow: 0.5,
    eye: 0, back: "#8b9fb4", top: "#2a5490", low: "#a8bcd2", haze: "#8fa6c2", thick: 0.0022, mist: 0.02, exposure: 0.62, air: 0.25, lamp: 0.45, shadowTint: "#0c1428", lightTint: "#fff4e0", warmth: 0.6, bloom: 0.25, vignette: 0.5, env: 0.7, sat: 1.0 },
  hall: { name: "Bright hall", key: "#ffeacd", keyPower: 4.3, from: [-0.6, 0.62, 0.42], sky: "#6884b4", ground: "#2c241e", fill: 1.3, lift: 1.2, over: "#27344a", rim: "#a8c0ff", figure: 0.2, deep: 1.1,
    back: "#05070c", top: "#07090f", low: "#1c2a48", haze: "#142036", thick: 0.01, mist: 0.16, exposure: 1.32, air: 0.7, lamp: 0.72, shadowTint: "#141f3a", lightTint: "#fff1dc", warmth: 0.8, bloom: 0.45, vignette: 0.75, env: 0.5, sat: 0.98 },
  crypt: { name: "Dim crypt", key: "#8fb4d8", keyPower: 1.9, from: [-0.3, 0.9, 0.3], sky: "#42607c", ground: "#171310", fill: 1.2, lift: 3, over: "#213645", rim: "#8fc0f0", figure: 0.18,
    back: "#04060a", top: "#04070b", low: "#142c3a", haze: "#0e1e2c", thick: 0.014, mist: 0.28, exposure: 1.4, lamp: 1, shadowTint: "#0e2034", lightTint: "#ffedd6", warmth: 1, bloom: 0.5, vignette: 0.95, env: 0.4, sat: 1.0 },
  cave: { name: "Cave", key: "#84acd0", keyPower: 1.5, from: [0.2, 0.95, 0.2], sky: "#30505c", ground: "#120e0a", fill: 1.5, lift: 3, over: "#1f343a", rim: "#7fb8d0", figure: 0.2, sky3: "cave",
    back: "#020405", top: "#05080a", low: "#12282e", haze: "#0a161a", thick: 0.018, mist: 0.28, exposure: 1.5, lamp: 1.05, shadowTint: "#0c2028", lightTint: "#ffecd0", warmth: 1, bloom: 0.55, vignette: 1, env: 0.3, sat: 1.0 },
};
/* The map's own setting picks the mood.  m.light is "bright", "dim" or "dark", m.mood one of the
   page's color moods, and the areas say what kind of place it is. */
const TINTS = {
  dusk: null, cold: null,
  blood: { key: "#ff5a4a", sky: "#4a1418", haze: "#2a0a0c", shadowTint: "#2a0508", lightTint: "#ffd0c0", rim: "#ff6a5a" },
  sick: { key: "#b8e06a", sky: "#2c4420", haze: "#16240f", shadowTint: "#0a1a08", lightTint: "#f0ffd0", rim: "#a8e070" },
  deep: { key: "#4ad0e0", sky: "#0f3550", haze: "#062030", shadowTint: "#04182a", lightTint: "#d0f4ff", rim: "#5ad8f0", thick: 0.03, mist: 0.4 },
  dream: { key: "#d0a0ff", sky: "#4a3a7a", haze: "#2a2050", shadowTint: "#1a1040", lightTint: "#ffe0ff", rim: "#e0b0ff", mist: 0.4, bloom: 0.8 },
  old: { key: "#e8d0a0", sky: "#5a5040", haze: "#2a2418", shadowTint: "#1a1408", lightTint: "#ffe8c0", rim: "#e8d0a0", sat: 0.4 },
};
export function indoors(m) {
  if (m.floor < 0) return true;      /* under the ground there is no sky, whatever lies above */
  const all = Object.keys(m.cells || {}).length || 1; let in2 = 0, out = 0;
  for (const a of m.areas || []) { const n = Object.keys(a.cells || {}).length; if (a.sky === "none" || /stone|wood|tile|carpet/.test(a.step || "")) in2 += n; else if (a.sky || /grass|snow|sand|earth|water/.test(a.step || "")) out += n; }
  if (in2 > all * 0.5) return true;
  if (out > all * 0.5 || m.sky) return false;
  return Object.keys(m.edges || {}).length > all * 0.3;
}
export function moodOf(m, lamps) {
  const l = m && m.light || "bright", ins = indoors(m || {}), t = m && m.mood || "";
  let base = l === "bright" ? m.floor < 0 ? "crypt" : ins ? "hall" : "day" : l === "dim" ? ins ? "crypt" : "moon" : lamps ? "torch" : ins ? "cave" : "moon";
  if (t === "dusk" && !(l === "dark" && lamps)) base = "dusk";
  if (t === "cold") base = l === "dark" && lamps ? "torch" : "moon";
  return TINTS[t] ? base + "+" + t : base;
}
const moodFor = name => { const [b, t] = name.split("+"); return { ...(MOODS[b] || MOODS.torch), ...(TINTS[t] || {}) }; };

export function createLook(boot) {
  LIGHT.look.on = true;
  const stored = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const first = guess(boot, stored(RAN));
  const L = {
    on: true, THREE: boot.THREE, veil: LIGHT.veil, sight: LIGHT.sight, veiled: LIGHT.veiled,
    q: QUALITY[stored("bh-fs-look-q")] || QUALITY[first.q], fixed: !!QUALITY[stored("bh-fs-look-q")], mood: MOODS.torch, moodName: "torch", moods: MOODS,
    scene: null, sun: null, sky: null, lights: [], onMood: new Set(), ms: 0,
  };

  /* ---------- Values the picture reads ---------- */
  const u = {
    haze: uniform(col("#0c1526")), thick: uniform(0.012), mist: uniform(0.2), floor: uniform(0),
    sat: uniform(1.12), shadowTint: uniform(col("#0b1530")), lightTint: uniform(col("#ffe9cf")), warmth: uniform(1), bloom: uniform(0.5), vignette: uniform(1), grain: uniform(0.03),
    fieldBox: uniform(new WG.Vector4(0, 0, 1, 1)).setGroup(renderGroup), fieldPower: uniform(1), air: uniform(1), airLight: uniform(1),
    back: uniform(col("#04060c")), contrast: uniform(0.3), focus: uniform(4), soft: uniform(0), more: uniform(0), under: uniform(0),
    deep: uniform(2.4), expo: LIGHT.look.expo, airCap: uniform(0.16), hall: uniform(new WG.Vector4(0, 0, 20, 0)), bays: uniform(new WG.Vector3(20, 26, 34)),
    skyKind: uniform(0), skyTop: uniform(col("#05070d")), skyLow: uniform(col("#16233f")), skyGlow: uniform(col("#8da2d4")), sunAt: uniform(new WG.Vector3(0, 1, 0)), stars: uniform(0),
  };
  L.u = u;

  /* ---------- The field: lamps without a shadow of their own ---------- */
  /* A small picture with a dot or two for every space, as the map's own light picture has.  It holds
     the light of every lamp that has no real light, and only in the spaces the rules say it reaches,
     so nothing shines through a wall.  Surfaces take it as light from all around. */
  const one = new WG.DataTexture(new Uint8Array(4), 1, 1); one.needsUpdate = true;
  const fieldTex = texture(one);
  const F = { w: 0, h: 0, data: null, tex: one };
  const fieldAt = p => fieldTex.sample(p.sub(u.fieldBox.xy).div(u.fieldBox.zw)).level(0).rgb.mul(u.fieldPower);
  const fieldLight = new WG.AmbientLight(0xffffff, 1);
  fieldLight.colorNode = fieldAt(positionWorld.xz.add(normalWorld.xz.mul(0.3))).mul(4);
  fieldLight.name = "look field";

  /* ---------- Lamps ---------- */
  const FALL = 1.6;           /* how fast a lamp's light thins out with distance: a little slower than in nature, for wide soft pools */
  const spare = [];           /* two plain lights for spells */
  const lampsNow = [];        /* { id, x, y, z, color, power, reach, flame, real } */
  const pool = [];            /* point lights with shadows, made once so paints are compiled once */
  let ctx = null, lampCtx = null, sig = "", air = null;
  const backNow = new WG.Color(), backOver = new WG.Color(), backTmp = new WG.Color();

  /* The shadow of a lamp is sharp near it and soft far off, as a flame's is: how far the edge spreads grows with the way
     the light has come.  (The plain filter spreads by the same small angle everywhere, so a column threw a ruled line onto
     a wall ten spaces away.) */
  const SOFT = L.q.name === "low" ? 6 : 9;
  const softShadow = Fn(({ depthTexture, bd3D, distance, shadow }) => {
    const n = reference("near", "float", shadow.camera).setGroup(renderGroup), f = reference("far", "float", shadow.camera).setGroup(renderGroup), bias = reference("bias", "float", shadow).setGroup(renderGroup);
    const k = f.div(f.sub(n)).add(bias).toVar(), m = n.mul(f).div(f.sub(n)).toVar(), wide = mix(float(0.0045), float(0.034), smoothstep(1.5, 9, distance)).toVar();
    const a = normalize(bd3D.cross(select(abs(bd3D.y).greaterThan(0.9), vec3(1, 0, 0), vec3(0, 1, 0)))).toVar(), b = bd3D.cross(a).toVar(), phi = interleavedGradientNoise(screenCoordinate.xy).mul(6.28318).toVar();
    let sum = float(0);
    for (let i = 0; i < SOFT; i++) {
      const s = vogelDiskSample(i, SOFT, phi), d = normalize(bd3D.add(a.mul(s.x).add(b.mul(s.y)).mul(wide))).toVar(), z = max(abs(d.x), max(abs(d.y), abs(d.z)));
      sum = sum.add(cubeTexture(depthTexture, d).compare(k.sub(m.div(distance.mul(z)))));
    }
    return sum.div(SOFT);
  });

  L.setup = c => {
    ctx = c; L.scene = c.scene; L.sun = c.sun; L.sky = c.sky; L.R = c.R;
    for (const p of c.lamps) c.scene.remove(p);                 /* the map's three plain lamps make way for real ones */
    c.scene.add(fieldLight);
    for (let i = 0; i < L.q.shadowed; i++) {
      const p = new WG.PointLight("#ffb070", 0, 9, FALL);
      p.castShadow = true; p.shadow.mapSize.set(L.q.lampMap, L.q.lampMap);
      p.shadow.bias = -0.004; p.shadow.normalBias = 0.03; p.shadow.radius = 5; p.shadow.filterNode = softShadow; p.shadow.camera.near = 0.06; p.shadow.camera.far = 14;
      p.name = "look lamp " + i; p.userData.look = 1;
      pool.push(p); c.scene.add(p); L.lights.push(p);
    }
    c.sun.shadow.mapSize.set(L.q.sunMap, L.q.sunMap); c.sun.shadow.radius = 3;
    /* two plain lights for spells, always there and dark when not needed, so no paint is ever made again for them */
    for (let i = 0; i < 2; i++) { const p = new WG.PointLight("#ffffff", 0, 8, FALL); p.name = "look spell " + i; p.castShadow = false; spare.push(p); c.scene.add(p); }
    c.scene.add(dome());
    c.scene.add(brackets());
    /* the air: a box of haze around the middle of the view.  The lamps with shadows and the moon shine in
       it, so a torch behind a pillar throws a shaft and a shadow into it (three/engine/air.js) */
    try {
      air = createAir({ scene: c.scene, quality: { volSteps: L.q.volSteps || 8, dust: 0 }, fx: { dust: false }, onQuality: new Set() }, { size: [46, 3.4, 46], center: [0, 1.5, 0], density: 0.3, floor: 0.6, drift: 0.03 }); L.air = air;
      const base = air.mesh.material.scatteringNode;
      air.mesh.material.scatteringNode = i => base(i).mul(LIGHT.sightAt(i.positionRay.xz)).mul(u.air).mul(smoothstep(3.1, 1.9, i.positionRay.y.sub(u.floor)));
      for (const p of pool) air.lit(p);
      air.lit(c.sun);      /* shafts of sun or moon between the walls */
    } catch (e) { air = null; console.warn("The look has no light in the air: " + (e && e.message || e)); }
    /* the map's dust: smaller and fainter, motes in the air instead of dots */
    for (const o of c.scene.children) if (o.isDots && o.dots) { o.dots.material.scaleNode = o.dots.material.scaleNode.mul(0.32); o.dots.material.opacity = 0.3; o.dots.material.needsUpdate = true; }
    c.scene.fogNode = fog(u.haze.add(fieldAt(positionWorld.xz).mul(0.5)), hazeAmount());
    setMood("torch");
    if (c.R && c.R.setPixelRatio) c.R.setPixelRatio(L.asked || c.R.getPixelRatio());
  };

  /* How fine the picture is drawn.  map3d.js asks for a ratio (and lowers it on a slow machine); the
     look answers with its own for the quality step, and only follows the map's lowering on the lowest step. */
  L.ratio = (v, wrapper) => {
    if (L.R && wrapper !== L.R) return v;
    L.asked = v;
    const dpr = Math.max(1, window.devicePixelRatio || 1), slow = Math.min(1, v / Math.min(1.75, dpr));
    return Math.min(L.q.cap, dpr * L.q.pixels) * (L.q.name === "low" ? slow : 1);
  };

  /* haze: thicker with distance, and lying on the ground */
  function hazeAmount() {
    const d = positionView.z.negate(), h = max(positionWorld.y.sub(u.floor), 0);
    const far = exp(d.mul(u.thick).mul(u.more.mul(1.6).add(1)).negate()).oneMinus();
    const low = exp(h.mul(2.2).negate()).mul(u.mist).mul(exp(d.mul(0.06).negate()).oneMinus()).mul(u.more.mul(1.2).add(1));
    return clamp(far.add(low), 0, 0.92);
  }

  function setMood(name) {
    const M = moodFor(name);
    L.mood = M; L.moodName = name;
    if (!ctx) return;
    ctx.sun.color.set(M.key); ctx.sun.intensity = M.keyPower;
    ctx.sky.color.set(M.sky); ctx.sky.groundColor.set(M.ground); ctx.sky.intensity = M.fill;
    ctx.scene.background = col(M.back); backNow.set(M.back); backOver.set(M.over || M.low || M.back); overhead(-1); u.contrast.value = M.contrast == null ? 0.3 : M.contrast;
    LIGHT.look.fill.value.set(M.figureTint || "#fff1e2").multiplyScalar(M.figure == null ? 0.3 : M.figure);
    u.haze.value.set(M.haze); u.thick.value = M.thick; u.mist.value = M.mist; u.air.value = M.air == null ? 1 : M.air; u.airLight.value = M.airLight == null ? 1 : M.airLight;
    u.sat.value = M.sat || 1.12;
    u.airCap.value = M.airCap == null ? 0.16 : M.airCap;
    u.skyKind.value = M.sky3 === "open" ? 2 : M.sky3 === "cave" ? 1 : 0;
    u.skyTop.value.set(M.top || M.back); u.skyLow.value.set(M.low || M.haze); u.skyGlow.value.set(M.key).multiplyScalar(M.glow == null ? 0.25 : M.glow); u.stars.value = M.stars || 0;
    u.deep.value = M.deep == null ? 2.6 : M.deep;
    u.sunAt.value.set(...M.from).normalize();
    LIGHT.look.rim.value.set(M.rim || "#6f8fd8"); LIGHT.look.edge.value = M.edge == null ? 2.8 : M.edge;
    LIGHT.look.floor.value.set(M.sky).multiplyScalar(M.floor == null ? 0.14 : M.floor);
    u.shadowTint.value.set(M.shadowTint); u.lightTint.value.set(M.lightTint); u.warmth.value = M.warmth; u.bloom.value = M.bloom; u.vignette.value = M.vignette;
    ctx.scene.environmentIntensity = M.env;
    envFor = "";
    L.onMood.forEach(f => { try { f(M, name); } catch (e) { console.error(e); } });
  }
  L.setMood = setMood;
  /* Seen from above there is no sky to look at, only the ground around the map.  Near black it made the map a lit box in
     nothing.  So the more the camera looks down, the more the backdrop (which the rock and the land fade into) becomes a
     deep blue haze, and the more light falls on what no lamp reaches (lift in MOODS).  k: how far down it looks, 0 to 1.
     Under a roof that haze lies around the place at every tilt: MIST of it with a level camera and all of it once the camera
     is tilted (t, 0 to 1), because a tilted camera that is pulled back sees little but what lies around the rooms.  Only the
     added light waits for the steep look down, so a lit room keeps its deep shadows at the tilt it is mostly seen from. */
  const MIST = 0.6;
  let over = 0, tilt = 0;
  function overhead(k, t) {
    if (k >= 0) { over = k; tilt = t == null ? k : t; }
    const M = L.mood, open = M.sky3 === "open", mist = open ? over : MIST + (1 - MIST) * tilt;
    /* the mist keeps its brightness when the eye opens in a dark place, and is darker for a player, to whom it is all that nobody has seen */
    const hold = Math.min(1.2, Math.max(0.4, 1.25 * M.exposure / (u.expo.value || 1))) * (open || !lampCtx || lampCtx.m.edit ? 1 : 0.6);
    u.back.value.copy(backNow).lerp(backTmp.copy(backOver).multiplyScalar(open ? 1 : hold), mist * 0.85);
    u.under.value = M.lift ? 0.5 * (open ? over : tilt) : 0;      /* how much of it the floor of an unlit room takes */
    ctx.sky.intensity = M.fill * (1 + over * (M.lift || 0));
  }

  /* The map's light changed: read its lamps.  gl is the map's own list, { t: token, g: glow }. */
  L.lamps = c => {
    lampCtx = c;
    const { m, gl, at3 } = c;
    lampsNow.length = 0;
    for (const { t, g } of gl) {
      const p = at3(t.at), thing = t.kind === "thing", r1 = +g.r1 || 0, r2 = Math.min(40, +g.r2 || 1);
      lampsNow.push({ id: t.id, at: t.at, x: p.x, y: p.y + (thing ? t.icon === "fire" ? 0.35 : t.icon === "lamp" ? 0.85 : 0.5 : 0.8), z: p.z, base: p.y,
        color: col(c.A.col(g.col, "#ffb14a")).lerp(white, 0.08), r1, r2, flame: g.fl ? 1 : 0, power: (2.2 + 1.5 * r1 + 0.35 * r2) * (thing && t.icon === "fire" ? 1.7 : 1.15), lift: thing && t.icon === "fire" ? 0.4 : 0.08, reach: r2 + 2.5, seed: (t.id.length * 7 + t.id.charCodeAt(t.id.length - 1)) % 17 });
    }
    u.floor.value = (m.floor || 0) * 1.55;
    const name = moodOf(m, lampsNow.length);
    if (name !== L.moodName) setMood(name);
    settle = 4;
    sconces(c);
    measure(c); hallAround(c);
    sig = "";
  };

  /* ---------- Torches on the walls of a bright hall ---------- */
  /* A map that is set to "bright" says that everything can be seen, but not what lights it.  Indoors the
     look answers with torches in iron brackets along the walls of every room, a few spaces apart and
     away from doors.  They are part of the picture only: the rules and the map's data know nothing of them. */
  const HOLD = 24;
  let bracketMesh = null, wallSig = "", wallLamps = [];
  function brackets() {
    const g = sconceShape(), m = new WG.MeshStandardNodeMaterial({ roughness: 0.55, metalness: 0.5 }); m.vertexColors = true;
    LIGHT.veil(m, { deep: 0 });
    bracketMesh = new WG.InstancedMesh(g, m, HOLD); bracketMesh.count = 0; bracketMesh.visible = false; bracketMesh.frustumCulled = false; bracketMesh.name = "look brackets";
    return bracketMesh;
  }
  function hang() {
    const M4 = new WG.Matrix4(), way = new WG.Quaternion(), up = new WG.Vector3(0, 1, 0);
    wallLamps.forEach((q, i) => { way.setFromAxisAngle(up, Math.atan2(q.nx, q.nz)); M4.compose(new WG.Vector3(q.x, q.y, q.z), way, new WG.Vector3().setScalar(q.hid ? 0 : 1)); bracketMesh.setMatrixAt(i, M4); });
    bracketMesh.instanceMatrix.needsUpdate = true;
  }
  /* A low camera looks through the wall that stands between it and the middle of the view (three/map/walls.js sinks it).
     The torches on that wall would hang in the air: they are not drawn, but go on giving light. */
  function unhang(cam, view) {
    if (!wallLamps.length || !cam) return;
    const e = cam.position, low = e.y - u.floor.value < 2.2; let changed = false;
    for (const q of wallLamps) { const hid = low && (e.x - q.x) * q.nx + (e.z - q.z) * q.nz < 0.15 && (view.x - q.x) * q.nx + (view.z - q.z) * q.nz > 0; if (hid !== !!q.hid) { q.hid = hid; changed = true; } }
    if (changed) hang();
  }
  function sconces(c) {
    const { m, A, at3 } = c, base = L.moodName.split("+")[0];
    if (base !== "hall" && !L.mood.torches) { wallLamps = []; wallSig = ""; bracketMesh.visible = false; bracketMesh.count = 0; return; }
    const id = JSON.stringify(m.edges) + (m.floor || 0) + Object.keys(m.cells).length;
    if (id !== wallSig) {
      wallSig = id; wallLamps = [];
      const F = m.floor || 0, some = Object.keys(m.cells).find(k => A.fl(k) === F && Math.abs(A.xy(k).x) > 1), U = some ? at3(some).x / A.xy(some).x : 1, list = [], doors = [];
      const open = k => { const x = m.cells[k]; return x && !x.gap && x.k !== "wall" && x.k !== "full" && A.fl(k) === F && A.kind(x.k).cover !== 2; };
      for (const e in m.edges) {
        const z = A.e(m.edges[e]), s = A.side(e), ends = A.ends ? A.ends(e) : e.split("|");
        if (!s) continue;
        const x = (s[0] + s[2]) / 2 * U, y = (s[1] + s[3]) / 2 * U;
        if (z.k === "door") { doors.push([x, y]); continue; }
        if (z.k === "low" || z.k === "window") continue;
        for (const k of ends) if (open(k)) { const p = at3(k), dx = p.x - x, dz = p.z - y, l = Math.hypot(dx, dz) || 1; list.push({ k, x: x + dx / l * SCONCE.wall, y: p.y + 0.8, z: y + dz / l * SCONCE.wall, nx: dx / l, nz: dz / l, sees: dz > 0.3 ? 0 : Math.abs(dx) > 0.3 ? 1 : 2 }); }
      }
      /* the walls that face the usual view come first, then the sides, then the ones with their backs to it */
      const near = (a, b, r) => Math.hypot(a.x - b.x, a.z - b.z) < r;
      list.sort((a, b) => a.sees - b.sees || a.z - b.z || a.x - b.x);
      const lines = A.linesOf(m).hard;
      for (const q of list) {
        if (wallLamps.length >= HOLD) break;
        if (doors.some(d => Math.hypot(d[0] - q.x, d[1] - q.z) < 1.1)) continue;
        if (wallLamps.some(o => near(o, q, 1.2) || near(o, q, 5.2) && A.sees(lines, o.at, q.k, m.cells))) continue;
        wallLamps.push({ ...q, at: q.k });
      }
      hang(); bracketMesh.count = wallLamps.length; bracketMesh.visible = wallLamps.length > 0;
    }
    wallLamps.forEach((q, i) => lampsNow.push({ id: "wall " + i, wall: 1, on: q, at: q.at, x: q.x + q.nx * SCONCE.out, y: q.y + 0.2, z: q.z + q.nz * SCONCE.out, base: q.y, color: col("#ffa550"), r1: 2, r2: 6, flame: 1, power: 9, lift: 0, reach: 8.5, seed: (i * 5 + 3) % 17 }));
  }

  /* ---------- How bright it is where the camera looks ---------- */
  /* The light of every lamp in every space, worked out from the list of lamps with the rules' own way of
     seeing (nothing through walls).  The exposure answers to it as an eye does: it closes in a room full
     of fires and at a spell's flash, and opens in the dark. */
  const E = { w: 0, h: 0, v: null, on: null, x0: 0, y0: 0, sq: true, now: 0, t: 0 };
  L.eye = E;
  function measure(c) {
    const { m, A, x0, y0 } = c, keys = Object.keys(m.cells).filter(k => A.fl(k) === (m.floor || 0));
    let x1 = x0, y1 = y0; for (const k of keys) { const [a, b] = A.rc(k); x1 = Math.max(x1, a); y1 = Math.max(y1, b); }
    E.x0 = x0; E.y0 = y0; E.sq = A.square(); E.w = x1 - x0 + 1; E.h = y1 - y0 + 1; E.v = new Float32Array(E.w * E.h); E.on = new Uint8Array(E.w * E.h);
    for (const k of keys) { const [a, b] = A.rc(k), o = (b - y0) * E.w + a - x0; if (o >= 0 && o < E.v.length) E.on[o] = 1; }
    const lines = lampsNow.length ? A.linesOf(m).hard : [];
    for (const l of lampsNow) for (const k of A.disc(l.at, l.r2)) {
      if (!m.cells[k] || !A.sees(lines, l.at, k, m.cells)) continue;
      const [a, b] = A.rc(k), o = (b - y0) * E.w + a - x0; if (o >= 0 && o < E.v.length) E.v[o] += shine(l.power, A.dist(l.at, k), l.r2 + 1.5);
    }
  }
  /* where the rings of the great hall stand (dome): around the middle of the map, clear of its edge */
  function hallAround(c) {
    let a = 1e9, b = -1e9, e = 1e9, f = -1e9;
    for (const k of Object.keys(c.m.cells)) { if (c.A.fl(k) !== (c.m.floor || 0)) continue; const p = c.at3(k); a = Math.min(a, p.x); b = Math.max(b, p.x); e = Math.min(e, p.z); f = Math.max(f, p.z); }
    if (b < a) return;
    const R1 = Math.max(12, Math.hypot(b - a, f - e) / 2 + 3), n = (R, w) => Math.max(8, Math.round(6.28318 * R / w));
    u.hall.value.set((a + b) / 2, (e + f) / 2, R1, 0); u.bays.value.set(n(R1, 5.2), n(R1 * 1.45 + 4, 5.6), n(R1 * 2 + 12, 5));
  }
  const shine = (power, n, far) => power / Math.pow(n * n + 1.4, FALL / 2) * Math.pow(Math.max(0, 1 - Math.pow(n / far, 4)), 2) * 0.16;
  function eye(c) {
    const M = L.mood, d = c.cam ? c.cam.position.distanceTo(tmpV.set(c.view.x, u.floor.value, c.view.z)) : 12, r = Math.min(8, Math.max(1.8, d * 0.4)), rh = E.sq ? 1 : 1.5 / Math.sqrt(3);
    let sum = 0, n = 0;
    if (E.v) for (let y = Math.max(0, Math.floor((c.view.z - r) / rh - E.y0)); y < Math.min(E.h, (c.view.z + r) / rh - E.y0 + 1); y++) for (let x = Math.max(0, Math.floor(c.view.x - r - E.x0)); x < Math.min(E.w, c.view.x + r - E.x0 + 1); x++) {
      const o = y * E.w + x; if (!E.on[o]) continue;
      const q = Math.hypot(x + E.x0 + 0.5 - c.view.x, (y + E.y0 + 0.5) * rh - c.view.z) / r, w = Math.max(0, 1 - q * q); sum += E.v[o] * w; n += w;
    }
    let light = n ? sum / n * M.lamp : 0;
    for (const f of flashes) light += 1.6 * (f === hot || f.share == null ? 1 : f.share) * shine(Math.min(f.now, CEIL), Math.max(0, Math.hypot(f.x - c.view.x, f.z - c.view.z) - r * 0.35), reachOf(f)) * 0.8;      /* the eye closes for a flash: all else goes darker, and the flash and what it falls on stand out */
    E.now = light;
    const want = Math.min(M.most || 1.7, Math.max(M.least || 0.3, Math.pow((0.12 + EYE) / (0.12 + light), M.eye == null ? 0.7 : M.eye)));
    const was = E.k || want, k = E.k = was + (want - was) * (E.k ? 1 - Math.exp(-(c.dt || 1) * (want < was ? 24 : 6)) : 1);
    if (Math.abs(want - k) < 0.003) E.k = want;
    u.expo.value = M.exposure * (L.exposure || 1) * E.k;
    return Math.abs(want - E.k) > 0.003;
  }
  const EYE = 0.45;           /* the light at which the mood's own exposure holds */
  const CEIL = 90;            /* the most a spell's flash may shine */
  const SPELL = 1.35;         /* how much of an effect's own number for its light a spell's lamp gets */

  /* ---------- What is above the walls ---------- */
  /* A dome around the camera.  Indoors a dark hall of arches in blue haze, in caves rock, under the open sky a
     gradient with the glow of the sun or the moon, clouds and stars.  The nearest lamps throw a little of
     their colour on it.  Below the horizon it is the mood's flat backdrop. */
  const GLOWS = 5, glowAt = LIGHT.look.lampAt, glowCol = LIGHT.look.lampCol;      /* people read them too (light.js) */
  let domeMesh = null;
  /* The backdrop below the horizon: mist that lies on a plain under the map, so it stands still in the world when the camera moves.
     The end of the ground (ground.js) fades into this same colour, worked out for the same line of sight. */
  L.below = p => {
    const d = normalize(p.sub(cameraPosition)), q = cameraPosition.xz.add(d.xz.mul(max(cameraPosition.y.sub(u.floor), 0).add(1.5).div(max(d.y.negate(), 0.14))));
    const n = mx_fractal_noise_float(vec3(q.mul(0.13), time.mul(0.03)), L.q.name === "low" ? 2 : 3).mul(0.5).add(0.5);
    return u.back.mul(mix(float(1), mix(float(0.6), float(1.45), smoothstep(0.25, 0.75, n)), smoothstep(0.1, 0.45, d.y.negate())));
  };
  function dome() {
    const m = new WG.MeshBasicNodeMaterial({ side: WG.BackSide, depthWrite: false, fog: false });
    const at = uniformArray(glowAt), cs = uniformArray(glowCol);
    const dusky = c => mix(vec3(0.434, 0.518, 0.7).mul(dot(c, vec3(0.3, 0.55, 0.15))), c, 0.376).mul(0.5);      /* rock and hall stay behind the map: dim, and a little blue */
    m.colorNode = Fn(() => {
      const d = normalize(positionWorld.sub(cameraPosition)).toVar(), flat = max(d.xz.length(), 0.001).toVar(), t = d.y.div(flat).toVar(), az = atan(d.x, d.z).toVar();
      const c = vec3(u.back).toVar(), up = smoothstep(-0.02, 0.05, d.y);
      const warm = vec3(0).toVar();
      for (let i = 0; i < GLOWS; i++) {
        const a = at.element(i), v = a.xz.sub(cameraPosition.xz), l = max(v.length(), 0.6), k = dot(v.div(l), d.xz.div(flat)).mul(0.5).add(0.5);
        warm.addAssign(cs.element(i).rgb.mul(a.w).mul(pow(k, 9)).div(l.mul(l).mul(0.05).add(l.mul(0.3)).add(3)).mul(exp(max(t, 0).mul(-3.2))));
      }
      If(u.skyKind.greaterThan(1.5), () => {
        const s = max(dot(d, u.sunAt), 0), high = max(d.y, 0);
        c.assign(mix(u.skyLow, u.skyTop, pow(smoothstep(0, 0.75, high), 0.6)));
        const n = mx_fractal_noise_float(vec3(d.xz.div(high.add(0.16)).mul(1.3), time.mul(0.012)), 4).mul(0.5).add(0.5), cloud = smoothstep(0.46, 0.86, n).mul(smoothstep(0.0, 0.2, high));
        c.addAssign(u.skyGlow.mul(pow(s, 5).mul(0.35).add(pow(s, 60).mul(1.2))));
        const cell = d.mul(150), id = floor(cell), h = hash(id.x.mul(17.1).add(id.y.mul(131.7)).add(id.z.mul(711.3)).add(5000));
        c.addAssign(vec3(0.8, 0.88, 1).mul(smoothstep(0.4, 0.05, fract(cell).sub(0.5).length()).mul(smoothstep(0.985, 1, h)).mul(1.6).mul(u.stars).mul(smoothstep(0.02, 0.25, high))));
        c.assign(mix(c, mix(u.skyLow, u.skyTop, 0.35).mul(1.25).add(u.skyGlow.mul(pow(s, 3).mul(0.5).add(0.06))), cloud.mul(0.7)));
        c.addAssign(u.skyGlow.mul(smoothstep(0.99925, 0.9996, s).mul(9)));
        c.addAssign(warm.mul(0.02));
      }).ElseIf(u.skyKind.greaterThan(0.5), () => {
        const n = mx_fractal_noise_float(vec3(sin(az).mul(4), cos(az).mul(4), t.mul(2.2)), 4), edge = n.mul(0.35).add(0.3);
        const rock = smoothstep(edge.sub(0.02), edge.add(0.05), t), grain = mx_noise_float(vec3(sin(az).mul(15), cos(az).mul(15), t.mul(9))).mul(0.4).add(0.8);
        c.assign(mix(u.skyLow.mul(exp(max(t, 0).mul(-2))), u.skyTop.mul(grain), rock));
        c.addAssign(warm.mul(mix(float(0.03), float(0.07).mul(grain), rock)));
        c.assign(dusky(c));
      }).Else(() => {
        /* A great hall around the place, in three rings that stand still in the world, so they slide over each other when
           the camera moves: near arches, dark; farther ones with lamps on their piers; a last wall with tall windows.
           Cold light falls in through the windows and lies in the haze, and each ring is paler than the one before. */
        const o0 = cameraPosition.xz.sub(u.hall.xy), dir = d.xz.div(flat), hold = pow(max(u.expo, 0.25), 0.6);
        const ring = (R, bays, turn) => {
          const o = o0.mul(min(float(1), R.mul(0.8).div(max(o0.length(), 0.01)))), b = dot(o, dir), s = b.negate().add(b.mul(b).sub(dot(o, o)).add(R.mul(R)).max(0).sqrt()), p = o.add(dir.mul(s));
          const a = atan(p.x, p.y).toVar(), x = a.mul(bays).div(6.28318).add(turn).toVar(), h = cameraPosition.y.sub(u.floor).add(t.mul(s)).toVar();
          return { a, h, x, id: floor(x), f: abs(fract(x).sub(0.5)).mul(2).toVar(), wide: R.mul(6.28318).div(bays), p: p.div(R) };
        };
        const arch = (q, wide, spring, rise, edge) => { const w = pow(clamp(max(q.h.sub(spring), 0).div(rise).oneMinus(), 0, 1), 0.5).mul(wide); return { solid: smoothstep(w.sub(edge), w.add(edge), q.f), lip: smoothstep(0.07, 0.0, abs(q.f.sub(w).sub(0.045))) }; };
        const chance = (id, s) => hash(id.add(200).mul(7.31).add(s));
        const R1 = u.hall.z, R2 = R1.mul(1.45).add(4), R3 = R1.mul(2).add(12);
        const A1 = ring(R1, u.bays.x, 0.2), A2 = ring(R2, u.bays.y, 0.55), A3 = ring(R3, u.bays.z, 0.1);
        const drift = mx_fractal_noise_float(vec3(A2.p.mul(3.2).add(time.mul(0.012)), A2.h.mul(0.13).sub(time.mul(0.01))), 3).mul(0.55).add(0.75).toVar();
        const grain = mx_noise_float(vec3(A1.p.mul(26), A1.h.mul(1.6))).mul(0.3).add(0.85).toVar();
        const cold = u.skyGlow, haze = u.skyLow.mul(exp(max(A2.h, 0).mul(-0.04)).mul(2.8).add(0.6)).mul(drift).add(warm.mul(0.002).mul(drift)).toVar();
        /* the side the moon stands on is the bright one */
        const side = max(dot(dir, normalize(u.sunAt.xz)), 0).mul(0.75).add(0.4);
        /* the last wall and its windows */
        const pane = arch(A3, 0.3, float(30), float(5), 0.03), open = pane.solid.oneMinus().mul(smoothstep(8.6, 8.9, A3.h)), lit = chance(A3.id, 1).mul(0.7).add(0.45).mul(side);
        const bars = smoothstep(0.02, 0.05, A3.f).mul(smoothstep(0.06, 0.14, abs(fract(A3.h.mul(0.7)).sub(0.5)).mul(2)));
        c.assign(haze.mul(0.85));
        c.addAssign(cold.mul(open.mul(bars).mul(1.5).add(smoothstep(1.1, 0.1, A3.f).mul(smoothstep(4, 11, A3.h)).mul(smoothstep(46, 30, A3.h)).mul(0.22))).mul(lit));
        /* shafts of that light, slanting down through the haze */
        const lean = A3.x.add(A3.h.sub(28).mul(0.04)), beam = abs(fract(lean).sub(0.5)).mul(2);
        c.addAssign(cold.mul(smoothstep(0.5, 0.05, beam)).mul(smoothstep(-6, 24, A3.h)).mul(smoothstep(36, 28, A3.h)).mul(chance(floor(lean), 1).mul(0.7).add(0.45)).mul(side).mul(drift).mul(0.5));
        /* the middle ring, a lamp on many of its piers */
        const m2 = arch(A2, 0.74, float(14), float(4), 0.025), pier = A2.x.add(0.5), d2 = vec2(A2.f.oneMinus().mul(A2.wide).mul(0.5), abs(A2.h.sub(10.2)).sub(4)).length().toVar(), on = smoothstep(0.42, 0.46, chance(floor(pier), 9));
        const high2 = smoothstep(20.4, 20, A2.h).max(smoothstep(0.9, 0.93, A2.f));      /* over the middle ring only its piers go on up */
        const lamp = vec3(1, 0.47, 0.16).mul(on).mul(sin(time.mul(7).add(floor(pier).mul(2.1))).mul(0.06).add(0.94)).toVar();
        c.assign(mix(c, haze.mul(0.5).add(u.skyTop.mul(grain)).add(lamp.mul(grain).mul(0.11).div(d2.mul(d2).mul(0.9).add(0.35))), m2.solid.mul(high2)));
        c.addAssign(cold.mul(m2.lip).mul(m2.solid).mul(high2).mul(0.05).mul(side));
        c.addAssign(lamp.mul(exp(d2.mul(d2).mul(-55)).mul(5).add(exp(d2.mul(-1.5)).mul(0.1))));
        /* the near ring, almost dark */
        const low1 = arch(A1, 0.84, float(10.5), float(4.2), 0.018), up1 = arch({ ...A1, f: abs(fract(A1.x.mul(3)).sub(0.5)).mul(2) }, 0.66, float(17.2), float(1.3), 0.03), gallery = smoothstep(15.6, 15.7, A1.h);
        const over1 = smoothstep(19.4, 19.3, A1.h).max(smoothstep(0.88, 0.9, A1.f));
        const m1 = { solid: mix(low1.solid, up1.solid, gallery).mul(over1), lip: mix(low1.lip, up1.lip, gallery) };      /* over the big arches a gallery of small ones */
        /* courses of big stones */
        const row = A1.h.mul(1.25), joint = min(abs(fract(row).sub(0.5)).mul(-2).add(1).mul(1.6), abs(fract(A1.x.mul(7).add(floor(row).mul(0.5))).sub(0.5)).mul(-2).add(1).mul(2)), block = smoothstep(0, 0.14, joint).mul(0.45).add(0.55).mul(chance(floor(A1.x.mul(7).add(floor(row).mul(0.5))).add(floor(row).mul(13)), 4).mul(0.5).add(0.75)).mul(grain).toVar();
        c.assign(mix(c, haze.mul(0.3).add(u.skyTop.mul(block)).add(warm.mul(block).mul(0.0036)), m1.solid));
        c.addAssign(warm.mul(0.0025).add(cold.mul(0.05).mul(side)).mul(m1.lip).mul(m1.solid));
        c.mulAssign(u.deep.div(hold));
        c.assign(dusky(c));
      });
      return mix(L.below(positionWorld), c, select(u.skyKind.greaterThan(1.5), smoothstep(-0.12, 0.03, d.y), up));
    })();
    m.bhVeil = {};      /* what boot.js does to a thing that stands in a space of the map (hidden by its sight, darker the lower it lies) is not for the sky */
    const g = domeMesh = new WG.Mesh(new WG.SphereGeometry(100, 32, 20), m);
    g.renderOrder = 1000; /* last of the solid things, so it is only worked out where nothing stands in front */ g.frustumCulled = false; g.name = "look dome";
    return g;
  }
  function glows(view) {
    const near = l => l.p / (4 + Math.hypot(l.x - view.x, l.z - view.z));
    const list = [...lampsNow.map(l => ({ x: l.x, y: l.y, z: l.z, p: l.power * L.mood.lamp, c: l.color })), ...flashes.map(f => ({ x: f.x, y: f.y, z: f.z, p: Math.min(CEIL, f.now), c: f.color }))].sort((a, b) => near(b) - near(a));
    for (let i = 0; i < GLOWS; i++) { const l = list[i]; if (l) { glowAt[i].set(l.x, l.y, l.z, l.p); glowCol[i].set(l.c.r, l.c.g, l.c.b, 0); } else glowAt[i].w = 0; }
  }

  /* Which lamps get a real light: the strongest near the middle of the view. */
  function assign(view) {
    const id = lampsNow.map(l => l.id + l.at + l.r2).join() + "|" + Math.round(view.x / 3) + "," + Math.round(view.z / 3) + (hot ? "|spell" : "");
    if (id === sig) return;
    sig = id;
    const score = l => l.power / (2 + Math.hypot(l.x - view.x, l.z - view.z));
    const order = [...lampsNow].sort((a, b) => score(b) - score(a));
    const real = order.slice(0, Math.max(0, Math.min(pool.length, L.q.shadowed) - (hot ? 1 : 0)));
    /* a lamp keeps its light when it still has one, so shadows don't jump from one to another */
    const free = pool.filter(p => !real.some(l => l.id === p.userData.id) && !(hot && hot.light === p));
    for (const l of lampsNow) l.real = null;
    for (const l of real) { const p = pool.find(q => q.userData.id === l.id) || free.pop(); p.userData.id = l.id; l.real = p; p.distance = l.reach; p.shadow.camera.far = l.reach; p.color.copy(l.color); }
    if (hot && !hot.light) { hot.light = free.pop() || null; if (hot.light) hot.light.userData.id = "*spell"; }
    for (const p of free) { p.userData.id = ""; p.intensity = 0; }
    field(lampsNow.filter(l => !l.real));
    boot.shadows();
  }

  function field(list) {
    if (!lampCtx) return;
    const { m, A } = lampCtx, U = ctx.uni.uBox.value, src = ctx.uni.uL.value, w = src.image.width, h = src.image.height;
    if (F.w !== w || F.h !== h) {
      if (F.tex !== one) F.tex.dispose();
      F.w = w; F.h = h; F.data = new Uint8Array(w * h * 4);
      F.tex = new WG.DataTexture(F.data, w, h, WG.RGBAFormat, WG.UnsignedByteType); F.tex.magFilter = F.tex.minFilter = WG.LinearFilter; F.tex.colorSpace = WG.NoColorSpace;
    }
    F.data.fill(0);
    u.fieldBox.value.set(U.x, U.y, U.z, U.w);
    const sq = A.square(), x0 = lampCtx.x0, rows = h, y0 = lampCtx.y0;
    const lines = list.length ? A.linesOf(m).hard : [];
    let acc = new Float32Array(w * h * 3);
    const lit = new Set();
    for (const l of list) {
      for (const k of A.disc(l.at, l.r2)) {
        if (!m.cells[k]) continue;
        lit.add(k);
        if (!A.sees(lines, l.at, k, m.cells)) continue;
        const n = A.dist(l.at, k), e = l.power / Math.pow(n * n + 1.4, FALL / 2) * Math.pow(Math.max(0, 1 - Math.pow(n / (l.r2 + 1.5), 4)), 2) * 0.16;
        const [c, r] = A.rc(k), i0 = 2 * (c - x0) + (sq ? 0 : r & 1);
        for (const i of [i0, i0 + 1]) { const o = 3 * ((r - y0) * w + i); if (o < 0 || o + 2 >= acc.length || r - y0 >= rows) continue; acc[o] += l.color.r * e; acc[o + 1] += l.color.g * e; acc[o + 2] += l.color.b * e; }
      }
    }
    /* A space is lit or it is not, so behind a pillar the light would end in a straight edge along the spaces.  Twice
       every space takes some of the light of those beside it, but only of those it sees, so nothing gets through a wall. */
    const spotOf = k => { const [c, r] = A.rc(k), o = 3 * ((r - y0) * w + 2 * (c - x0) + (sq ? 0 : r & 1)); return r >= y0 && r - y0 < rows && c >= x0 && o + 5 < acc.length ? o : -1; };
    const seen = lampCtx.beside || (lampCtx.beside = new Map());
    const beside = k => { let q = seen.get(k); if (!q) seen.set(k, q = A.disc(k, 1).filter(b => b !== k && m.cells[b] && A.sees(lines, k, b, m.cells)).map(spotOf).filter(o => o >= 0)); return q; };
    for (let turn = 0; turn < 2; turn++) {
      const next = acc.slice();
      for (const k of lit) { const o = spotOf(k), q = beside(k); if (o < 0 || !q.length) continue; for (let j = 0; j < 3; j++) { let s = acc[o + j] * 2; for (const b of q) s += acc[b + j]; next[o + j] = next[o + 3 + j] = s / (q.length + 2); } }
      acc = next;
    }
    for (let i = 0, o = 0; i < w * h; i++, o += 4) { F.data[o] = Math.min(255, acc[3 * i] * 255); F.data[o + 1] = Math.min(255, acc[3 * i + 1] * 255); F.data[o + 2] = Math.min(255, acc[3 * i + 2] * 255); F.data[o + 3] = 255; }
    F.tex.needsUpdate = true;
    fieldTex.value = F.tex;
  }

  /* ---------- Fire ---------- */
  /* A flame that is drawn, not a picture of one (after three/engine/fire.js), and sparks that rise
     from it.  One paint for all flames: each has its own seed and size. */
  const seedU = uniform(0).onObjectUpdate(({ object }) => object.userData.seed || 0);
  const sizeU = uniform(1).onObjectUpdate(({ object }) => object.userData.size || 1);
  const spotU = uniform(new WG.Vector2()).onObjectUpdate(({ object }) => object.userData.spot);
  const flamePaint = k => {
    const m = new WG.SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: WG.AdditiveBlending, fog: false });
    const p = uv(), t = time.add(seedU).add(k * 7.3), y = p.y;
    const n1 = mx_noise_float(vec3(p.x.mul(3.2), y.mul(2.4).sub(t.mul(1.9)), t.mul(0.5)));
    const n2 = mx_noise_float(vec3(p.x.mul(7.5).add(4), y.mul(5.5).sub(t.mul(3.4)), t.mul(0.9)));
    const x = p.x.sub(0.5).mul(2).add(n1.mul(0.42).mul(y)).add(n2.mul(0.14).mul(y));
    const width = mix(float(0.8), float(0.08), y.pow(1.1)).mul(smoothstep(0.0, 0.16, y).mul(0.55).add(0.45));
    const dd = x.abs().div(width);
    const body = smoothstep(1.0, 0.25, dd).mul(smoothstep(0.0, 0.05, y)).mul(smoothstep(1.0, 0.5, y.add(n1.mul(0.22))));
    const core = smoothstep(0.75, 0.0, dd).mul(smoothstep(0.75, 0.05, y));
    const hot = mix(mix(vec3(0.9, 0.1, 0.01), vec3(1.0, 0.42, 0.06), body), vec3(1.0, 0.84, 0.56), core.mul(core));
    m.colorNode = hot.mul(k ? 3.2 : 4.2).mul(core.mul(core).mul(1.6).add(1)).div(max(u.expo, 0.3).pow(0.7));
    m.opacityNode = body.mul(LIGHT.sightAt(spotU));
    return m;
  };
  let paints = null, sparkPaint = null;
  const sparkMake = () => {
    const sm = new WG.SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: WG.AdditiveBlending, fog: false });
    const id = float(instanceIndex).add(seedU), life = fract(time.mul(mix(float(0.22), float(0.5), hash(id))).add(hash(id.add(3.3))));
    const turn = hash(id.add(9.1)).mul(6.283), out = life.mul(0.2).add(sin(time.mul(2.2).add(id)).mul(0.04).mul(life)).mul(sizeU);
    sm.positionNode = vec3(sin(turn).mul(out), life.mul(1.3).mul(sizeU).add(sizeU.mul(0.1)), sin(turn.add(1.57)).mul(out));
    sm.scaleNode = mix(float(0.022), float(0.007), life).mul(sizeU);
    sm.colorNode = mix(vec3(1.0, 0.62, 0.2), vec3(1.0, 0.2, 0.03), life).mul(smoothstep(1.0, 0.6, life)).mul(5);
    sm.opacityNode = smoothstep(0.5, 0.1, uv().sub(0.5).length()).mul(smoothstep(0.0, 0.06, life));
    return sm;
  };
  const fires = [];
  function fireAt(i) {
    if (fires[i]) return fires[i];
    if (!paints) { paints = [flamePaint(0), flamePaint(1)]; sparkPaint = sparkMake(); }
    const g = new WG.Group(), seed = (i * 37.7) % 91;
    const a = new WG.Sprite(paints[0]), b = new WG.Sprite(paints[1]);
    a.center.set(0.5, 0.14); b.center.set(0.5, 0.14); a.userData.seed = seed; b.userData.seed = seed + 3; a.userData.spot = b.userData.spot = new WG.Vector2();
    const s = new WG.InstancedMesh(new WG.PlaneGeometry(1, 1), sparkPaint, 12); s.frustumCulled = false; s.userData.seed = seed;
    a.renderOrder = b.renderOrder = s.renderOrder = 6;
    g.add(a, b, s); g.name = "look fire"; ctx.scene.add(g);
    return fires[i] = { g, a, b, s };
  }
  function burn(flames, minis) {
    let n = 0;
    if (flames) for (const f of flames) {
      const ud = f.userData, real = f.visible && (ud.fl || ud.big === 1.5);
      f.children[0].visible = f.children[1].visible = !real;
      f.children[2].material.opacity *= real ? 0.55 : 0.4;
      if (!real) continue;
      const F2 = fireAt(n++), x = minis && minis.get(ud.id), size = (ud.big || 0.8) * (x && x.size || 1) * 0.62;
      F2.g.visible = true; F2.g.position.copy(f.position); F2.g.position.y -= 0.05 * size;
      F2.a.scale.set(0.5 * size, 0.74 * size, 1); F2.b.scale.set(0.38 * size, 0.6 * size, 1); F2.s.userData.size = size; F2.a.userData.spot.set(f.position.x, f.position.z);
    }
    for (const l of lampsNow) if (l.wall && !l.on.hid) {
      const q = fireAt(n++), size = 0.62; q.g.visible = true; q.g.position.set(l.x, l.on.y + SCONCE.mouth + 0.04, l.z);      /* its foot in the mouth of the cup */
      q.a.scale.set(0.5 * size, 0.78 * size, 1); q.b.scale.set(0.38 * size, 0.62 * size, 1); q.s.userData.size = size * 0.8; q.a.userData.spot.set(l.x, l.z);
    }
    for (let i = n; i < fires.length; i++) fires[i].g.visible = false;
  }

  /* ---------- Rings on the ground, and the pointer ---------- */
  /* A thin soft ring in the person's colour lies on the ground under every figure.  The chosen
     one has a stronger ring with four marks around it, and whose turn it is a ring of moving
     dashes with a soft glow inside: told apart by shape, not only by colour. */
  const ringCol = uniform(col("#ffffff")).onObjectUpdate(({ object }) => object.userData.col);
  const ringStyle = uniform(0).onObjectUpdate(({ object }) => object.userData.style || 0);
  let ringPaint = null, ringGeo = null;
  const band = (r, at, w) => smoothstep(w, w * 0.35, r.sub(at).abs());
  function ringMake() {
    const m = new WG.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false });
    const p = uv().sub(0.5).mul(2), r = p.length(), a = atan(p.y, p.x);
    const plain = band(r, 0.78, 0.032).mul(0.5).add(exp(r.sub(0.78).abs().mul(-11)).mul(0.16));
    const chosen = band(r, 0.76, 0.07).add(band(r, 0.93, 0.06).mul(smoothstep(0.8, 0.9, cos(a.mul(4))))).add(exp(r.sub(0.76).abs().mul(-8)).mul(0.25));
    const dash = smoothstep(-0.15, 0.25, sin(a.mul(10).add(time.mul(1.4))));
    const turn = band(r, 0.8, 0.075).mul(dash).add(band(r, 0.64, 0.03).mul(0.7)).add(smoothstep(0.8, 0.0, r).mul(0.1).mul(sin(time.mul(2.6)).mul(0.35).add(0.65))).add(exp(r.sub(0.8).abs().mul(-7)).mul(0.3));
    const s = ringStyle;
    m.colorNode = ringCol.mul(select(s.greaterThan(1.5), float(3.2), select(s.greaterThan(0.5), float(2.6), float(1.5))));
    m.opacityNode = clamp(select(s.greaterThan(1.5), turn, select(s.greaterThan(0.5), chosen, plain)), 0, 1).mul(smoothstep(1.0, 0.96, r));
    return LIGHT.veil(m, { deep: 0 });
  }
  const rings = [];
  const white = col("#ffffff"), gold = col("#ffd98a");
  function ringsFor(c) {
    let n = 0;
    const A = lampCtx && lampCtx.A, figs = window.BHFIG;
    if (c.rings) for (const o of c.rings) if (o) o.visible = false;        /* the map's own thick rings make way */
    if (A && c.minis) for (const [id, x] of c.minis) {
      const t = x.t, P = figs && figs.of && figs.of(id);
      if (!x.g.visible || !t || t.kind === "thing" || t.rig || !(P && P.F) && !(id === c.sel || id === c.turn)) continue;   /* a photo on a card keeps its own base and ring */
      if (!ringPaint) { ringPaint = ringMake(); ringGeo = new WG.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); }
      let R2 = rings[n];
      if (!R2) { R2 = rings[n] = new WG.Mesh(ringGeo, ringPaint); R2.renderOrder = 3; R2.userData.col = col("#ffffff"); ctx.scene.add(R2); }
      n++;
      const style = id === c.turn ? 2 : id === c.sel ? 1 : 0, s = (x.size || 1) * (style ? 1.02 : 0.9);
      R2.visible = true; R2.userData.style = style;
      R2.userData.col.set(A.col(t.col, A.col(t.color, t.kind === "foe" ? "#c8322a" : "#5b8fd8"))).lerp(style === 2 ? gold : white, style ? 0.3 : 0.04);
      R2.position.set(x.g.position.x, (x.p ? x.p.y : x.g.position.y) + 0.03, x.g.position.z); R2.scale.set(s, 1, s);
    }
    for (let i = n; i < rings.length; i++) rings[i].visible = false;
    return n > 0 && !!c.turn;
  }
  /* the pointer: a soft round light on the ground, in the colour of the tool in hand */
  const dots = []; let dotPaint = null;
  L.pointer = (list, colour) => {
    if (!ctx) return;
    if (!dotPaint) {
      dotPaint = new WG.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false });
      const r = uv().sub(0.5).mul(2).length();
      dotPaint.colorNode = ringCol.mul(1.6);
      dotPaint.opacityNode = smoothstep(0.95, 0.1, r).mul(0.16).add(band(r, 0.8, 0.05).mul(0.5)).mul(sin(time.mul(3)).mul(0.08).add(0.92));
      if (!ringGeo) ringGeo = new WG.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    }
    list.forEach((p, i) => {
      let m = dots[i];
      if (!m) { m = dots[i] = new WG.Mesh(ringGeo, dotPaint); m.renderOrder = 3; m.userData.col = col("#ffffff"); ctx.scene.add(m); }
      m.visible = true; m.userData.col.set(colour || "#ffffff").lerp(white, 0.3); m.position.set(p.x, p.y + 0.04, p.z); m.scale.set(0.92, 1, 0.92);
    });
    for (let i = list.length; i < dots.length; i++) dots[i].visible = false;
  };

  /* ---------- A foe's sight on the ground ---------- */
  /* map3d.js draws it as two flat fills.  Here each becomes a soft wash that is faint near the foe
     and gathers toward its far edge, with a thin line along that edge. */
  const coneFar = uniform(1).onObjectUpdate(({ object }) => object.userData.far || 1);
  L.cone = mesh => {
    const g = mesh.geometry.getAttribute("position"); let far = 0.5;
    if (g) for (let i = 0; i < g.count; i++) far = Math.max(far, Math.hypot(g.getX(i), g.getZ(i)));
    mesh.userData.far = far;
    /* aSide: how far a corner lies between the two sides, 0 to 1, so the sides can fade out */
    if (g) { const n = g.count / 3, s = new Float32Array(g.count), a = g.count > 3 ? Math.hypot(g.getX(1) - g.getX(g.count - 1), g.getZ(1) - g.getZ(g.count - 1)) : 1; for (let i = 0; i < n; i++) { s[3 * i] = (i + 0.5) / n; s[3 * i + 1] = i / n; s[3 * i + 2] = (i + 1) / n; } if (a < 0.05) s.fill(0.5); mesh.geometry.setAttribute("aSide", new WG.Float32BufferAttribute(s, 1)); }
    if (mesh.userData.soft) return;
    mesh.userData.soft = 1; mesh.userData.col = col(mesh.material.color);
    const m = new WG.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: WG.DoubleSide, fog: false });
    const dd = positionLocal.xz.length().div(coneFar);
    m.colorNode = ringCol.mul(0.95).div(max(u.expo, 0.3).pow(0.6));
    const side = attribute("aSide", "float"), n = mx_noise_float(vec3(positionWorld.xz.mul(1.3), time.mul(0.15))).mul(0.3).add(0.9);
    /* a wash over all of it, and a thin line along the far edge and the two sides, so the Oracle can read where it ends on any floor */
    const rand = min(side, side.oneMinus()).mul(positionLocal.xz.length()), line = max(band(dd, 0.97, 0.022), smoothstep(0.035, 0.012, rand));
    m.opacityNode = clamp(materialOpacity.mul(mix(float(0.7), float(1.5), dd.pow(2)).mul(n).mul(smoothstep(0, 0.14, rand).mul(0.5).add(0.5)).add(line.mul(1.8))), 0, 0.8).mul(smoothstep(0.04, 0.2, dd)).mul(smoothstep(1, 0.985, dd));
    LIGHT.veil(m, { deep: 0 });
    const old = mesh.material; m.opacity = old.opacity; mesh.material = m; old.dispose();
  };

  /* ---------- Light from spells and blows ---------- */
  /* BHLOOK.flash(place, color, power, seconds, follow) gives a light that comes up fast and fades.
       place    { x, y, z } or [x, y, z] in the map's units
       power    about 10 for a torch, 25 for a burst of fire
       seconds  how long it lives; 0 stays until stop() is called on what comes back
       follow   a function that gives the place anew for every picture (nothing: it is over),
                or a thing of the scene to stay with
     The strongest one takes a lamp with a shadow and shines in the haze for as long as it lasts
     (not on the lowest quality step, which has only one: there the map's lamp keeps it), two more get a plain light.  Nothing new is ever put into
     the scene, so no paint is made again. */
  const flashes = [];
  let hot = null;
  const tmpV = new WG.Vector3();
  const smooth = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
  const placeOf = (p, into) => {
    if (!p) return false;
    if (p.isObject3D) { if (!p.parent) return false; p.getWorldPosition(tmpV); p = tmpV; }
    const a = Array.isArray(p) ? p : [p.x, p.y, p.z];
    if (!(Number.isFinite(a[0]) && Number.isFinite(a[1]) && Number.isFinite(a[2]))) return false;
    into.x = a[0]; into.y = a[1]; into.z = a[2];
    return true;
  };
  L.flash = (place, color, power = 10, seconds = 0.6, follow = null, o = {}) => {
    const f = { x: 0, y: 0, z: 0, color: col("#ffffff"), power: Math.max(0, +power || 0), life: seconds > 0 ? +seconds : Infinity, t: 0, rise: o.rise == null ? 0.1 : +o.rise, keep: o.keep == null ? (follow ? 0.8 : 0) : +o.keep, follow: follow || null, light: null, now: 0, seed: (flashes.length * 2.7 + 1) % 9 };
    try { f.color.set(color == null ? "#ffffff" : color); } catch (e) {}
    if (!placeOf(typeof follow === "function" ? follow() : follow, f) && !placeOf(place, f)) return { stop() {}, alive: false };
    flashes.push(f);
    while (flashes.length > 16) { const x = flashes.shift(); if (x.light) x.light.intensity = 0; if (x === hot) { hot = null; sig = ""; } }
    return { stop() { if (f.stopAt == null) { f.stopAt = f.t; f.fade = 0.3; } }, get alive() { return flashes.includes(f); } };
  };
  /* what the effects ask for (S.lamp in three/fx/particles.js): { at or on: { p, dead }, c, pow, life, in, flash }, places in
     metres, k scene units to a metre */
  L.spell = (q, k = 1, S = null) => {
    if (!q || S && S.calm && q.flash) return null;
    const on = q.on || null, at = on ? on.p : q.at;
    if (!at) return null;
    const lift = p => { const g = S && S.ground ? S.ground(p[0], p[2]) : p[1] - 1.05; return [p[0] * k, Math.max(p[1] + 0.25, g + 1.05) * k, p[2] * k]; };
    return L.flash(lift(at), q.c, (q.pow == null ? 14 : q.pow) * (S && S.calm ? 0.45 : 1) * (L.spellPower || SPELL), (q.life == null ? 0.4 : q.life) * (on || q.flash ? 1 : 1.7), on ? () => on.dead ? null : lift(on.p) : null, { rise: q.in == null ? 0.1 : q.in });
  };
  const level = f => {
    let k;
    if (f.life === Infinity) k = smooth(f.t / 0.25) * (1 + 0.12 * Math.sin(f.t * 11 + f.seed) + 0.07 * Math.sin(f.t * 17.3 + f.seed * 2));
    else { const uu = f.t / f.life; k = (f.rise > 0 ? smooth(uu / f.rise) : 1) * (1 - smooth((uu - f.rise) / Math.max(0.01, 1 - f.rise)) * (1 - f.keep)); }
    if (f.stopAt != null) k *= 1 - smooth((f.t - f.stopAt) / (f.fade || 0.3));
    return k;
  };
  /* Several flashes close together, such as three bolts at once, are one fire: the strongest carries the light and the
     shadows, the others hardly add any, or they would light up every shadow it throws. */
  function shares() {
    if (hot) hot.more = 0;
    for (const f of flashes) { if (f === hot) continue; const k = hot && hot.light ? 0.06 + 0.5 * smooth((Math.hypot(f.x - hot.x, f.y - hot.y, f.z - hot.z) - 1.5) / 5) : 1; f.share = k; if (hot && k < 0.5) hot.more += Math.min(f.now, hot.now) * 0.25 * (1 - k); }
  }
  function spells(dt) {
    let n = 0;
    for (const f of flashes) {
      f.t += dt;
      if (f.follow && f.stopAt == null && !placeOf(typeof f.follow === "function" ? f.follow() : f.follow, f)) { f.stopAt = f.t; f.fade = 0.12; }
      /* a light that travels with something is still bright when its time is up: it fades then, so the hand's light and the light of what flew from it join */
      if (f.t >= f.life && f.stopAt == null && f.keep > 0.05) { f.stopAt = f.life; f.fade = 0.22; }
      f.now = f.power * level(f) * (L.spellGain == null ? 1 : L.spellGain);
      if ((f.t < f.life || f.stopAt != null) && !(f.stopAt != null && f.t - f.stopAt >= (f.fade || 0.3))) flashes[n++] = f;
      else { if (f.light) { f.light.intensity = 0; if (f === hot) f.light.userData.id = ""; f.light = null; } if (f === hot) { hot = null; sig = ""; } }
    }
    flashes.length = n;
    /* On a step with one lamp a spell never takes it: the lamp would lose its shadow in one picture and the whole hall would jump. */
    const lend = L.spellShadow !== false && Math.min(pool.length, L.q.shadowed) > 1;
    if (hot && !lend) { if (hot.light) { hot.light.intensity = 0; hot.light.userData.id = ""; hot.light = null; } hot = null; sig = ""; }
    if (!flashes.length && !spare.some(p => p.intensity > 0)) return;
    const order = [...flashes].sort((a, b) => b.now - a.now);
    /* the strongest takes a lamp with a shadow, and keeps it while it lasts */
    /* the light that throws shadows passes on to a much stronger one, such as from the bolt to the place it strikes */
    if (hot && order[0] !== hot && order[0].now > hot.now * 1.4 && order[0].power >= 8) { const x = order[0]; if (x.light) x.light.intensity = 0; x.light = hot.light; hot.light = null; hot = x; }
    if (!hot && lend && order[0] && order[0].power >= 8) { hot = order[0]; if (hot.light) { hot.light.intensity = 0; hot.light = null; } sig = ""; }
    const rest = order.filter(f => f !== hot).slice(0, spare.length);
    for (const f of flashes) if (f !== hot && f.light && !rest.includes(f)) { f.light.intensity = 0; f.light = null; }
    for (const f of rest) if (!f.light) f.light = spare.find(p => !flashes.some(x => x.light === p)) || null;
    for (const p of spare) if (!flashes.some(x => x.light === p)) p.intensity = 0;
    shares();
    for (const f of flashes) { const p = f.light; if (!p || f === hot) continue; heat(p.color, f); p.intensity = Math.min(CEIL, f.now) * f.share; p.distance = reachOf(f); p.position.set(f.x, f.y, f.z); }
  }
  /* fire that shines very strongly is nearer to yellow than to red */
  const hotFire = col("#ffb060"), heat = (into, f) => { into.copy(f.color); const k = Math.min(1, f.now / 40); if (f.color.r > f.color.b * 2.5) into.lerp(hotFire, 0.55 * k); };
  /* A spell is the one hot thing in the picture, not a second sun: its light is strong near it and gone a few steps on, so the
     cool light and the shadows of the place stay around it.  (At 4.5 and 13 a ball of fire in flight coloured a whole hall orange.)
     BHLOOK.spellGain and BHLOOK.spellReach change both while the page runs. */
  const reachOf = f => Math.min(L.spellReach || 9, Math.max(5, 4 + Math.sqrt(f.power) * 1.6));
  /* after the lamps were given out: the spell's own lamp */
  function spellLamp() {
    if (!hot || !hot.light) return;
    const p = hot.light;
    heat(p.color, hot); p.intensity = Math.min(CEIL, hot.now + (hot.more || 0)); p.distance = reachOf(hot); p.shadow.camera.far = p.distance; p.position.set(hot.x, hot.y, hot.z); p.userData.now = true;
  }

  /* ---------- Every picture ---------- */
  const flick = (t, s) => 1 + 0.1 * Math.sin(t * 9.1 + s) + 0.06 * Math.sin(t * 15.7 + s * 2.3) + 0.04 * Math.sin(t * 23.3 + s * 4.1);
  let slowFor = 0, fastFor = 0, crawl = 0, pictures = 0, since = 0, wait = first.wait, settle = 4, began = 0, away = 0;
  const top = first.top;
  document.addEventListener("visibilitychange", () => { away++; });
  const remember = v => { if (stored(RAN) !== v) try { localStorage.setItem(RAN, v); } catch (e) {} };
  const say = text => { try { if (lampCtx && lampCtx.A && lampCtx.A.say) lampCtx.A.say(text); } catch (e) {} };
  /* The look ends for this visit: the map is drawn plainly, with what stands in it. */
  L.stop = (text, e) => {
    if (L.broken) return;
    L.broken = true;
    if (e) console.error("The look stopped, the map draws plainly.", e);
    for (const p of pool) { p.shadow.needsUpdate = true; p.userData.owed = p.userData.now = false; }
    setTimeout(clear);
    say(text);
  };
  L.tick = c => {
    if (!ctx) return false;
    /* A machine that can't keep up gets the next lower step after 2.5 slow seconds.  When pictures come fast
       again for a while it goes up, never past what this kind of device may use; each time that was too early
       it waits four times as long.  L.ms is the time from the start of the map's own work for a picture until the
       browser was ready for the next one (L.draw measures it), not the time between two pictures: a quiet map draws
       only every 40 ms on purpose.  After a start or a change it first waits 90 pictures, or 8 seconds when they come
       slowly.  Where even the lowest step crawls (fewer than about 14 pictures a second), the look ends for this visit. */
    began = c.began || performance.now();
    if (L.ms && !L.fixed && !L.broken) {
      const now = performance.now(), dt = Math.min(0.25, c.dt); if (!pictures++) since = now;
      const ready = pictures > 90 || pictures > 10 && now - since > 8000, i = STEPS.indexOf(L.q.name);
      slowFor = L.ms > 26 && ready ? slowFor + dt : 0; fastFor = L.ms < 18.5 && ready ? fastFor + dt : 0; crawl = L.ms > 70 && ready && !i ? crawl + dt : 0;
      if (slowFor > 2.5 && i > 0) { if (L.raised) { wait = Math.min(600, wait * 4); L.raised = false; } slowFor = fastFor = pictures = 0; L.setQuality(STEPS[i - 1]); remember(L.q.name + "!"); }
      else if (fastFor > wait && i < STEPS.indexOf(top)) { slowFor = fastFor = pictures = 0; L.raised = true; L.setQuality(STEPS[i + 1]); }
      else if (fastFor > 12 && !(stored(RAN) || "").startsWith(L.q.name)) remember(L.q.name);
      else if (crawl > 6) L.stop("This device is too slow for the new look, so the map is drawn plainly until the page is loaded again.");
    }
    const { t, flames, view, sun } = c, M = L.mood;
    /* the moon or the sun stands where the mood says, whatever the map did with it */
    const tg = sun.target.position; sun.position.set(tg.x + M.from[0] * 40, tg.y + M.from[1] * 40, tg.z + M.from[2] * 40);
    try { spells(c.dt || 0); } catch (e) { flashes.length = 0; hot = null; sig = ""; if (!L.spellBroken) { L.spellBroken = true; console.warn("The look's lights for spells stopped.", e); } }
    assign(view);
    if (air) air.mesh.position.set(view.x, u.floor.value + 1.5, view.z);
    let live = flashes.length > 0;
    /* the lens: only when the camera is down low; it is sharp where the camera looks */
    if (c.cam) {
      c.cam.getWorldDirection(tmpV);
      overhead(smooth((-tmpV.y - 0.5) / 0.35), smooth((-tmpV.y - 0.17) / 0.33));
      const want = smooth((tmpV.y + 0.5) / 0.2), now = u.soft.value + (want - u.soft.value) * Math.min(1, (c.dt || 1) * 5);
      if (Math.abs(want - now) > 0.004) live = true;
      u.soft.value = Math.abs(want - now) > 0.004 ? now : want;
      u.more.value = L.q.volSteps ? 0 : u.soft.value;      /* a step without light in the air gets thicker haze in its place, for a low camera only: from above it would lie over the map */
      u.focus.value = Math.max(1.2, c.cam.position.distanceTo(tmpV.set(view.x, u.floor.value + 0.5, view.z)));
    }
    /* the people the map built itself get the figures' own gentle light */
    if (c.minis) for (const [, x] of c.minis) { const g = x.g; if (g && x.t && x.t.kind !== "thing" && g.userData.figN !== g.children.length) { g.userData.figN = g.children.length; g.traverse(o => { o.bhFig = 1; }); } }
    for (const l of lampsNow) {
      const f = flames && flames.find(x => x.userData.id === l.id);
      /* a lamp that moved draws its own shadow again when its turn comes */
      if (f) { if (l.real && Math.abs(f.position.x - l.x) + Math.abs(f.position.z - l.z) > 0.002) l.real.userData.owed = true; l.x = f.position.x; l.y = f.position.y + l.lift; l.z = f.position.z; }
      const k = l.flame ? flick(t, l.seed) : 1;
      if (l.flame) live = true;
      if (l.real) { const p = l.real; p.intensity = l.power * M.lamp * k; p.position.set(l.x + (l.flame ? 0.012 * Math.sin(t * 7.3 + l.seed) : 0), l.y, l.z + (l.flame ? 0.012 * Math.cos(t * 8.7 + l.seed) : 0)); }
    }
    spellLamp();
    u.fieldPower.value = M.lamp * (live ? 0.96 + 0.04 * Math.sin(t * 8.3) : 1);
    unhang(c.cam, view);
    burn(flames, c.minis);
    if (eye(c)) live = true;
    glows(view);
    if (domeMesh && c.cam) domeMesh.position.copy(c.cam.position);
    if (ringsFor(c)) live = true;
    return live || pool.some(p => p.userData.id && (p.userData.owed || p.userData.now));
  };

  /* ---------- Reflections ---------- */
  /* What a shiny thing mirrors: a dark room in the mood's colours, with one warm side for the fires. */
  let envFor = "", envRT = null;
  function environment(r) {
    if (envFor === L.moodName) return;
    envFor = L.moodName;
    const M = L.mood, s = new WG.Scene();
    const add = (g, c, at) => { const m = new WG.Mesh(g, new WG.MeshBasicMaterial({ color: c, side: WG.DoubleSide })); if (at) { m.position.fromArray(at); m.lookAt(0, 0, 0); } s.add(m); };
    add(new WG.SphereGeometry(20, 16, 8), col(M.back).lerp(col(M.sky), 0.35));
    add(new WG.PlaneGeometry(26, 26), col(M.sky).multiplyScalar(1.6), [0, 12, 0]);
    add(new WG.PlaneGeometry(26, 26), col(M.ground), [0, -8, 0]);
    add(new WG.PlaneGeometry(6, 5), col(M.key).multiplyScalar(2 + M.keyPower), [M.from[0] * 12, M.from[1] * 12, M.from[2] * 12]);
    if (M.lamp > 0.6) add(new WG.PlaneGeometry(5, 4), col("#ff9a4a").multiplyScalar(4), [7, 1.5, -5]);
    try {
      const pm = new WG.PMREMGenerator(r), rt = pm.fromScene(s, 0.08);
      L.scene.environment = rt.texture; L.scene.environmentIntensity = M.env;
      if (envRT) envRT.dispose();      /* the whole target: throwing away only its texture leaves the memory on the card */
      envRT = rt; pm.dispose();
    } catch (e) { console.warn("The look has no reflections: " + (e && e.message || e)); }
    s.traverse(x => { if (x.isMesh) { x.geometry.dispose(); x.material.dispose(); } });
  }

  /* ---------- The finishing ---------- */
  let pipeFor = null, turn = 0, stepped = -1;
  let asking = false;
  let pipes = null;
  const clear = () => { const p = pipes; pipes = null; pipeFor = null; if (p) try { p.dispose(); } catch (e) { console.warn(e); } };
  const TONES = { agx: WG.AgXToneMapping, aces: WG.ACESFilmicToneMapping, neutral: WG.NeutralToneMapping };
  /* All that a step needs, once.  The two ways of finishing, without the lens and with it, share it: one picture of the
     scene, one depth for the air.  dispose() gives back every picture made here; a pipeline by itself gives back none. */
  function build(r, scene, camera) {
    const Q = L.q, made = [], own = n => { made.push(n); if (n.textureNode && n.textureNode.isRTTNode) made.push(n.textureNode); return n; };
    const scenePass = own(pass(scene, camera));
    /* What shines by itself goes into a second picture.  Unless told otherwise three.js writes that picture without
       mixing, so a soft see-through sprite would leave its whole square in it.  Here it is mixed the way the
       material itself is, by the material's own strength. */
    const both = mrt({ output, emissive: vec4(emissive, output.a) });
    both.setBlendMode("emissive", new WG.BlendMode(WG.MaterialBlending));
    scenePass.setMRT(both);
    const depth = scenePass.getTextureNode("depth");
    let hdr = scenePass.getTextureNode("output").rgb;
    if (Q.ao) {
      /* contact shading: dark where things meet, in corners and under feet */
      const a = own(ao(depth, null, camera));
      a.resolutionScale = 0.5; a.radius.value = 0.42; a.distanceFallOff.value = 1; a.thickness.value = 1.2;
      const soft = own(gaussianBlur(a.getTextureNode(), null, 2));
      hdr = hdr.mul(mix(float(1), soft.r, 0.85));
    }
    hdr = min(hdr.mul(u.expo), 7);        /* a wet stone that mirrors a lamp must not outshine the lamp's own flame */
    if (Q.volSteps && air && L.volume !== false) {
      /* light in the air, drawn small and smoothed */
      const vm = air.mesh.material;
      vm.steps = Q.volSteps;
      vm.depthNode = depth.sample(screenUV); vm.needsUpdate = true;
      const vp = own(pass(scene, camera, { depthBuffer: false }));
      /* this pass draws the air and nothing else: without this it would draw the backdrop too, and lay it over everything */
      const draw = vp.updateBefore.bind(vp), was = new WG.Color();
      vp.updateBefore = f => { const back = scene.background, R2 = f.renderer; R2.getClearColor(was); const a = R2.getClearAlpha(); scene.background = null; R2.setClearColor(0x000000, 0); try { return draw(f); } finally { scene.background = back; R2.setClearColor(was, a); } };
      vp.setLayers(air.mesh.passLayers);
      vp.setResolutionScale(Q.volScale);
      const soft = own(gaussianBlur(vp, uniform(0.6), Q.volScale < 0.5 ? 3 : 4));
      /* many lamps never add up to a fog: the light in the air comes ever closer to a ceiling and stays under it */
      const s = max(soft.rgb, 0).mul(u.airLight).mul(u.expo), most = max(s.r, max(s.g, s.b));
      hdr = hdr.add(s.div(most.div(u.airCap).add(1)));
    }
    if (Q.bloom) {
      /* glow: on what is brighter than paper, and on everything that shines by itself */
      const bright = own(bloom(vec4(min(hdr, 2.6), 1), 1, 0.5, 1.05));
      const lit = own(bloom(scenePass.getTextureNode("emissive").mul(u.expo.pow(0.5)), 1, 0.55, 0.45));
      hdr = hdr.add(bright.rgb.mul(u.bloom).mul(0.6)).add(lit.rgb.mul(u.bloom));
    }
    const finish = withDof => {
    const p = new WG.RenderPipeline(r);
    p.outputColorTransform = false;
    let img = vec4(hdr, 1);
    if (withDof) {
      /* a lens: what the camera looks at stays sharp, what lies well behind or in front of it softens */
      const z = scenePass.getViewZNode();
      const soft = own(dof(img, z, u.focus, u.focus.mul(0.9), float(1.1)));
      const away = z.negate().sub(u.focus).abs().div(u.focus);
      img = mix(img, soft, smoothstep(0.35, 0.9, away).mul(u.soft));
    }
    /* light far brighter than paper burns out to a pale yellow and then to white, as on film, in place of staying a flat orange */
    const peak = max(img.r, max(img.g, img.b));
    img = vec4(mix(img.rgb, vec3(1, 0.93, 0.8).mul(peak), smoothstep(2.4, 6.5, peak).mul(0.7)), 1);
    let c = renderOutput(img, TONES[L.tone] || WG.ACESFilmicToneMapping, WG.SRGBColorSpace);
    if (Q.aa) c = own(fxaa(c));
    let rgb = c.rgb;
    /* grading: warm lights against cool shadows, blacks that are a colour and still show detail */
    rgb = min(rgb.mul(1.07), 1);
    const l = dot(rgb, LUMA).toVar(), white = smoothstep(0.78, 0.97, l).toVar();      /* what is nearly white is a light: no tint, no curve and no dark corner may take it down */
    rgb = rgb.mul(mix(vec3(1), u.lightTint, smoothstep(0.35, 0.95, l).mul(u.warmth).mul(white.oneMinus())));
    rgb = rgb.add(u.shadowTint.mul(smoothstep(0.5, 0.0, l)).mul(0.5));
    rgb = mix(vec3(dot(rgb, LUMA)), rgb, u.sat);
    rgb = mix(rgb, rgb.mul(rgb).mul(rgb.mul(-2).add(3)), u.contrast);
    const d = screenUV.sub(0.5).mul(vec2(1.0, 0.82)).length();
    rgb = rgb.mul(mix(float(1), smoothstep(0.9, 0.3, d), u.vignette.mul(0.5).mul(white.mul(0.8).oneMinus())));
    const n = interleavedGradientNoise(screenCoordinate.add(fract(time.mul(7.13)).mul(64))).sub(0.5);
    rgb = rgb.add(n.mul(u.grain));
    p.outputNode = vec4(rgb, 1);
    return p;
    };
    const ways = [null, null];
    return { of: lens => ways[lens ? 1 : 0] || (ways[lens ? 1 : 0] = finish(lens)), dispose() { for (const p of ways) if (p) p.dispose(); for (const n of made) n.dispose(); } };
  }

  /* An error in the middle of a picture leaves the renderer set up for a hidden part of it, and everything drawn later would go there. */
  const kept = {};
  const keepState = (r, scene, camera) => { WG.RendererUtils.saveRendererAndSceneState(r, scene, kept); Object.assign(kept, { contextNode: r.contextNode, xr: r.xr.enabled, name: scene.name, auto: scene.matrixWorldAutoUpdate, layers: camera.layers.mask, depth: r._callDepth, rc: r._currentRenderContext, ro: r._currentRenderObjectFunction, ho: r._handleObjectFunction, bc: r.backend._currentContext, deep: r.lighting._cache ? r.lighting._cache.length : 0 }); };
  const putBack = (r, scene, camera) => {
    WG.RendererUtils.restoreRendererAndSceneState(r, scene, kept); r.contextNode = kept.contextNode; r.xr.enabled = kept.xr; scene.name = kept.name; scene.matrixWorldAutoUpdate = kept.auto; camera.layers.mask = kept.layers;
    r._callDepth = kept.depth; r._currentRenderContext = kept.rc; r._currentRenderObjectFunction = kept.ro; r._handleObjectFunction = kept.ho;
    if (r.backend._currentContext !== undefined) r.backend._currentContext = kept.bc;      /* WebGL 2 goes back to this after every picture: left alone it is the broken one, whose textures are gone */
    if (r.lighting._cache) r.lighting._cache.length = kept.deep;
  };

  /* Draws the map's picture with the finishing.  false: the caller draws plainly. */
  L.draw = (wrapper, scene, camera) => {
    if (scene !== L.scene || L.broken) return false;
    const r = wrapper.r;
    keepState(r, scene, camera);
    try {
      environment(r);
      r.toneMappingExposure = 1;            /* the exposure itself is in the picture already (eye) */
      /* the lens is its own way of finishing, made the first time the camera comes down low */
      const lens = !!L.q.dof && L.lens !== false && u.soft.value > 0.004;
      const id = L.q.name + "|" + camera.uuid + "|" + (L.tone || "");
      if (pipeFor !== id) { clear(); pipes = build(r, scene, camera); pipeFor = id; }
      const pipe = pipes.of(lens);
      /* Shadows of the lamps take turns: one lamp draws its shadow in each picture, the others wait.
         A lamp that is out draws none. */
      if (pool.length) {
        turn = (turn + 1) % pool.length;
        let any = false;
        pool.forEach((p, i) => {
          const s = p.shadow, d = p.userData;
          if (!d.id) { s.needsUpdate = false; d.owed = d.now = false; return; }
          if (s.needsUpdate) d.owed = true;
          const go = !!d.now || (i === turn && !!d.owed);       /* a spell's light does not wait for its turn */
          s.needsUpdate = go;
          if (go) { d.owed = d.now = false; any = true; }
        });
        /* a shadow is drawn once per step of the renderer's clock: step it when one is due and nobody did */
        const nf = r._nodes && r._nodes.nodeFrame;
        if (nf) { if (any && nf.frameId === stepped) nf.update(); stepped = nf.frameId; }
      }
      pipe.render();
      /* the first pictures after a start or a change make paints, and a page out of sight draws none: neither counts */
      if (!asking) { asking = true; const t0 = began || performance.now(), gone = away; began = 0; requestAnimationFrame(() => { asking = false; const d = Math.min(250, performance.now() - t0); if (gone !== away) return; if (settle > 0) { settle--; return; } L.ms = L.ms ? L.ms * 0.93 + d * 0.07 : d; }); }
      return true;
    } catch (e) {
      putBack(r, scene, camera);
      L.stop("The new look stopped, so the map is drawn plainly until the page is loaded again.", e);
      return false;
    }
  };

  L.setQuality = name => { if (QUALITY[name] && QUALITY[name] !== L.q) { L.q = QUALITY[name]; pipeFor = null; sig = ""; L.ms = 0; settle = 4; for (const p of pool) { p.shadow.mapSize.set(L.q.lampMap, L.q.lampMap); if (p.shadow.map) { p.shadow.map.dispose(); p.shadow.map = null; } } if (L.R && L.asked) L.R.setPixelRatio(L.asked); boot.shadows(); } };
  return L;
}
