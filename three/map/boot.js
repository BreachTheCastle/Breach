/* Lets the Fight tab's map (map3d.js, unchanged) draw through the new engine's
   renderer, so the new figures can stand in its scene.

   map3d.js is a plain script that takes everything from window.THREE.  This
   file makes that THREE out of the very same copy of three.js the engine uses,
   and swaps the five things that differ in its WebGPU build:

     WebGLRenderer          a thin wrapper around WebGPURenderer
     MeshStandardMaterial   learn the map's own light and fog (lit() in map3d.js)
     MeshBasicMaterial      from the same call, but written as nodes (light.js)
     InstancedMesh          gives its memory back when thrown away
     Points                 soft dots of any size (WebGPU itself only has 1 pixel)

   How to use it, before map3d.js is loaded:

     const boot = await (await import("./three/map/boot.js")).ready;
     ... load map3d.js as before ...

   ready is refused when the device can draw neither way, so the page can fall
   back to the flat map just as it does when a file is missing.

   Address options (on this file's own address, for checks): ?gl uses WebGL 2,
   ?blend=light mixes see-through things in linear light, like the Forge does,
   instead of the way the classic map mixes them. */

import * as WG from "../vendor/three.webgpu.js";
import { context, renderOutput, instancedBufferAttribute, texture, vec4, float, cameraProjectionMatrix, uniform, screenCoordinate, Fn, If, Discard, output } from "../vendor/three.tsl.js";
import { taught, feed, drift, inSpace } from "./light.js";
import { createFigs } from "./figs.js";

const Q = new URL(import.meta.url).searchParams;
export const options = { gl: Q.has("gl"), blend: Q.get("blend") === "light" ? "light" : "same" };

/* What others may use: the map's renderer, scene and camera once it has drawn,
   and a list of functions called before each of its pictures. */
export const boot = {
  THREE: null, renderer: null, wrapper: null, scene: null, camera: null, backend: "",
  before: new Set(), drift, options,
  /* the shadows are drawn again with the next picture */
  shadows() { if (boot.wrapper) boot.wrapper.shadowMap.needsUpdate = true; },
};

/* Somebody who sneaks or hides is drawn as through a sieve: mesh.bhFaint above 0.
   Figures share their paint, so it can't be made see-through for one of them. */
const faint = uniform(0).onObjectUpdate(({ object }) => object.bhFaint || 0);
const sieve = Fn(([c]) => { const q = screenCoordinate.xy.floor(); If(faint.greaterThan(0.01).and(q.x.add(q.y).mod(2).lessThan(1)), () => { Discard(); }); return c; });

/* ---------- The renderer ---------- */
const started = new Set();
const make = (canvas, p) => {
  const r = new WG.WebGPURenderer({ canvas, antialias: !!p.antialias, alpha: !!p.alpha, forceWebGL: options.gl });
  /* set before it starts: WebGL 2 decides on soft edges then, by whether the picture goes straight to the screen */
  if (options.blend === "same") r.outputColorSpace = WG.ColorManagement.workingColorSpace;
  started.add(r);
  return r;
};
const newCanvas = () => { const c = document.createElement("canvas"); c.style.display = "block"; return c; };
let spare = null;      /* one renderer is made and started ahead, because starting takes a moment and the map can't wait */

class MapRenderer {
  constructor(p = {}) {
    const use = spare && !p.alpha && p.antialias ? spare : null;
    if (use) spare = null;
    const r = this.r = use || make(p.canvas || newCanvas(), p);
    this.domElement = r.domElement;
    this.isWebGLRenderer = true;
    this.toneMapping = WG.NoToneMapping;
    this.outputColorSpace = WG.SRGBColorSpace;
    this.waiting = null;
    this.gone = false;
    this.how = "";
    const self = this;
    this.shadowMap = {
      autoUpdate: true, needsUpdate: false,
      get enabled() { return r.shadowMap.enabled; }, set enabled(v) { r.shadowMap.enabled = v; },
      get type() { return r.shadowMap.type; }, set type(v) { r.shadowMap.type = v; },
    };
    this.info = { memory: r.info.memory, get render() { const i = r.info.render; return { calls: i.drawCalls, triangles: i.triangles, points: i.points, lines: i.lines, frame: r.info.frame }; } };
    /* a lost graphics card is told the way map3d.js listens for it */
    r.onDeviceLost = i => { if (self.gone) return; self.gone = true; console.warn("The graphics card stopped: " + (i && i.message || "")); if (r.backend.isWebGPUBackend) r.domElement.dispatchEvent(new Event("webglcontextlost", { cancelable: true })); };
    if (!r.initialized) r.init().then(() => { if (this.waiting && !this.gone) this.render(...this.waiting); }, e => { this.gone = true; console.error(e); });
  }
  get toneMappingExposure() { return this.r.toneMappingExposure; }
  set toneMappingExposure(v) { this.r.toneMappingExposure = v; }
  setPixelRatio(v) { this.r.setPixelRatio(boot.look && boot.look.ratio ? boot.look.ratio(v, this) : v); }
  getPixelRatio() { return this.r.getPixelRatio(); }
  setSize(w, h, css) { this.r.setSize(w, h, css); }
  getSize(v) { return this.r.getSize(v); }
  setClearColor(c, a) { this.r.setClearColor(c, a); }

  /* The classic renderer turns light into screen colours inside every material
     and then mixes see-through things on top.  WebGPURenderer mixes first, in
     linear light, and turns the whole picture at the end, which makes water,
     marks and glows look different.  "same" does it the classic way. */
  tone() {
    const how = [options.blend, this.toneMapping, this.outputColorSpace].join();
    if (how === this.how) return;
    this.how = how;
    const r = this.r, tm = this.toneMapping, cs = this.outputColorSpace;
    const same = options.blend !== "light";
    r.toneMapping = same ? WG.NoToneMapping : tm;
    r.outputColorSpace = same ? WG.ColorManagement.workingColorSpace : cs;
    r.contextNode = context({ getOutput: (c, b) => {
      const m = b.material;
      if (m.isShadowPassMaterial) return c;
      /* a lit thing that map3d.js did not make, such as a new figure, takes the light and fog of its space here */
      if (m.lights === true && !m.isTaught && !m.bhVeil && !m.isVolumeNodeMaterial && r.shadowMap.enabled) { c = sieve(inSpace(c)).toVar(); if (b.renderer.getMRT()) output.assign(c); }      /* a picture in several parts (the look) is written from output, not from what is given back here */
      if (!same || b.renderer.getRenderTarget() !== null) return c;
      /* the classic renderer leaves a painted backdrop's colours alone */
      const n = renderOutput(c, m.toneMapped === false || m.name === "Background.material" ? WG.NoToneMapping : tm, cs);
      n.premultipliedAlpha = m.premultipliedAlpha;
      return n;
    } });
  }

  render(scene, camera) {
    if (this.gone) return;
    if (!this.r.initialized) { this.waiting = [scene, camera]; return; }
    this.waiting = null;
    this.tone();
    feed();
    const s = this.shadowMap;
    if (s.enabled) {
      boot.scene = scene; boot.camera = camera; boot.renderer = this.r; boot.wrapper = this;
      for (const f of boot.before) f(scene, camera);
      /* here every light keeps its own word on when its shadow is drawn again */
      if (!s.autoUpdate) { boot.due = s.needsUpdate; for (const l of scene.children) if (l.isLight && l.shadow) { l.shadow.autoUpdate = false; if (s.needsUpdate) l.shadow.needsUpdate = true; } s.needsUpdate = false; }
      /* a shadow is drawn once per step of the renderer's own clock, so a second picture in the same moment needs a new step */
      if (boot.due) { boot.due = false; this.r._nodes.nodeFrame.update(); }
    }
    if (boot.look && boot.look.draw(this, scene, camera)) return;      /* the look draws the picture with its finishing */
    this.r.render(scene, camera);
  }
  compile(scene, camera) { return this.r.compileAsync(scene, camera); }
  /* makes the paints of a thing ready that will soon stand in the map */
  ready(thing) { return this.r.compileAsync(thing, boot.camera, boot.scene); }

  /* bench() in map3d.js asks WebGL itself to wait for the graphics card.  With
     WebGPU nobody can wait inside a plain function, so there bench() counts the
     processor's part only; finished() is the whole time. */
  getContext() { return this.r.backend.isWebGPUBackend ? { readPixels() {}, getExtension: () => null, getParameter: () => "" } : this.r.getContext(); }
  async finished() {
    const b = this.r.backend;
    if (b.isWebGPUBackend) await b.device.queue.onSubmittedWorkDone();
    else { const gl = this.r.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); }
  }
  dispose() { this.gone = true; started.delete(this.r); this.r.dispose(); }
  forceContextLoss() { /* dispose() already gives everything back */ }
}

/* ---------- Soft dots ---------- */
/* The map gives a cloud of places and colours and moves them every frame.  Here
   each dot is a small picture that faces the camera, all drawn in one go.  The
   size follows the classic rule: size is how big a dot is where one unit fills
   half the picture's height. */
class Points extends WG.Object3D {
  constructor(geometry, material) {
    super();
    this.isDots = true;
    this.geometry = geometry; this.material = material;
    const g = geometry.attributes, share = a => { const b = new WG.InstancedBufferAttribute(a.array, a.itemSize); b.setUsage(WG.DynamicDrawUsage); return b; };
    const pos = share(g.position), col = g.color && material.vertexColors ? share(g.color) : null;
    this.pairs = [[g.position, pos]];
    if (col) this.pairs.push([g.color, col]);
    const m = new WG.SpriteNodeMaterial({ transparent: material.transparent, opacity: material.opacity, depthWrite: material.depthWrite, depthTest: material.depthTest, blending: material.blending, fog: material.fog });
    m.positionNode = instancedBufferAttribute(pos);
    let c = vec4(material.color.r, material.color.g, material.color.b, 1);
    if (material.map) c = c.mul(texture(material.map));
    if (col) c = c.mul(vec4(instancedBufferAttribute(col), 1));
    m.colorNode = c;
    m.scaleNode = material.sizeAttenuation ? float(material.size).div(cameraProjectionMatrix.element(1).element(1)) : float(material.size);
    const s = this.dots = new WG.Sprite(m);
    s.count = g.position.count;
    s.frustumCulled = false;
    this.add(s);
  }
  get renderOrder() { return this._order || 0; }
  set renderOrder(v) { this._order = v; if (this.dots) this.dots.renderOrder = v; }
  updateMatrixWorld(force) {
    for (const [a, b] of this.pairs) if (b.seen !== a.version) { b.seen = a.version; b.needsUpdate = true; }
    super.updateMatrixWorld(force);
  }
}

/* ---------- Many of one kind ---------- */
/* This build forgets the places and colours of the copies when such a mesh is
   thrown away, and the map throws many away while people walk. */
class InstancedMesh extends WG.InstancedMesh {
  dispose() { for (const a of [this.instanceMatrix, this.instanceColor]) if (a) for (const r of started) r._attributes && r._attributes.delete(a); return super.dispose(); }
}

/* ---------- One THREE for the map ---------- */
export const THREE = { ...WG, WebGLRenderer: MapRenderer, Points, InstancedMesh,
  MeshStandardMaterial: taught(WG.MeshStandardNodeMaterial), MeshBasicMaterial: taught(WG.MeshBasicNodeMaterial) };
boot.THREE = THREE;

export const ready = (async () => {
  const r = make(newCanvas(), { antialias: true, powerPreference: "high-performance" });
  await r.init();
  spare = boot.first = r;
  boot.backend = r.backend.isWebGPUBackend ? "webgpu" : "webgl2";
  window.THREE = THREE;
  window.BH3D_BOOT = boot;
  /* the look: only when this device asks for it (three/map/look.js, tools/three/notes/look.md) */
  let on = false; try { on = localStorage.getItem("bh-fs-look") === "1"; } catch (e) {}
  if (on && !Q.has("nolook")) try { window.BHLOOK = boot.look = (await import("./look.js")).createLook(boot); } catch (e) { console.error("The look could not start.", e); }
  if (!boot.look) delete window.BHLOOK;
  if (!Q.has("nofigs")) window.BHFIG = boot.figs = createFigs(boot);      /* the plug map3d.js looks for */
  return boot;
})();
