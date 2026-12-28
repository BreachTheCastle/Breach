/* The shared 3D engine: one renderer, one frame loop, one set of quality
   settings and post effects, for the Forge, the sheet and the map alike.

   It draws with WebGPU where the browser has it and falls back to WebGL 2 by
   itself.  Materials and effects are written in TSL, so both paths run the
   same code. */

import * as THREE from "../vendor/three.webgpu.js";
import { QUALITY, STEPS, EFFECTS, guessQuality } from "./quality.js";
import { buildPost } from "./post.js";

export { THREE };

export async function createEngine(canvas, opt = {}) {
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: false, alpha: false, forceWebGL: !!opt.forceWebGL, powerPreference: "high-performance" });
  await renderer.init();
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
  renderer.setClearColor(0x000000, 0);
  const auto = !opt.quality || opt.quality === "auto";

  const E = {
    THREE, renderer, scene, camera, canvas,
    backend: renderer.backend.isWebGPUBackend ? "webgpu" : "webgl2",
    quality: QUALITY[auto ? guessQuality() : opt.quality] || QUALITY.high,
    fx: Object.assign({}, EFFECTS, opt.effects),
    look: { exposure: 1, bloom: 0.55, haze: 1, focus: 6, blur: 1, vignette: 0.9, grain: 0.035, warmth: 1 },
    volume: null,            /* set by air.js: the mesh that holds the haze */
    lights: [],              /* lights that may cast shadows, most important first */
    ms: 16.7, frames: 0, running: false,
    updaters: new Set(), onQuality: new Set(),
    post: null,
  };

  E.resize = () => {
    const w = canvas.clientWidth || canvas.width, h = canvas.clientHeight || canvas.height;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, opt.pixels || E.quality.pixels));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };

  E.rebuild = () => {
    if (E.post && E.post.dispose) E.post.dispose();
    E.post = buildPost(E);
  };

  E.setQuality = name => {
    if (!QUALITY[name] || QUALITY[name] === E.quality) return;
    E.quality = QUALITY[name];
    E.applyShadows();
    E.resize();
    E.onQuality.forEach(f => f(E.quality));
    E.rebuild();
  };

  E.setEffects = fx => { Object.assign(E.fx, fx); E.rebuild(); };

  /* Only the most important lights cast shadows; how many depends on quality. */
  E.applyShadows = () => {
    E.lights.forEach((l, i) => {
      l.castShadow = i < E.quality.lights;
      if (l.shadow) {
        const s = l.isPointLight ? Math.min(E.quality.shadow, 1024) : E.quality.shadow;
        if (l.shadow.mapSize.x !== s) { l.shadow.mapSize.set(s, s); if (l.shadow.map) { l.shadow.map.dispose(); l.shadow.map = null; } }
      }
    });
  };

  let last = 0, slow = 0, quick = 0, hold = 0;
  const tick = now => {
    const dt = Math.min(0.1, last ? (now - last) / 1000 : 0.016);
    last = now;
    E.updaters.forEach(f => f(dt, now / 1000));
    E.post.render();
    E.frames++;
    E.ms += (dt * 1000 - E.ms) * 0.08;
    if (!auto || E.frames < 40 || now < hold) return;
    /* step down after a second and a half of slow frames; never back up
       within the same visit, so the picture doesn't pump */
    if (E.ms > 1000 / 40) slow += dt; else slow = 0;
    const i = STEPS.indexOf(E.quality.name);
    if (slow > 1.5 && i > 0) { slow = 0; hold = now + 3000; E.setQuality(STEPS[i - 1]); }
  };

  E.start = () => {
    if (E.running) return;
    E.running = true; last = 0;
    renderer.setAnimationLoop(tick);
  };
  E.stop = () => { E.running = false; renderer.setAnimationLoop(null); };

  /* a hidden tab draws nothing */
  const vis = () => { if (document.hidden) renderer.setAnimationLoop(null); else if (E.running) { last = 0; renderer.setAnimationLoop(tick); } };
  document.addEventListener("visibilitychange", vis);
  const ro = new ResizeObserver(() => E.resize());
  ro.observe(canvas);

  E.dispose = () => {
    E.stop();
    document.removeEventListener("visibilitychange", vis);
    ro.disconnect();
    renderer.dispose();
  };

  E.applyShadows();
  E.resize();
  E.rebuild();
  return E;
}
