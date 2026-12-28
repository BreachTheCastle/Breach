/* Small pictures of the things on offer, for the tiles.  Each is drawn once,
   with the smallest models, a moment after its tile is first shown, and kept.
   Things for the hands and hats are drawn by themselves.  Everything that is worn is
   drawn on a mannequin of the same body, with the rest of it left out.

     const T = createThumbs(stage)
     T.get(kind, id, body)     a canvas; it is empty until its turn comes
     kinds: item, part, plate, hair, beard, hat, body, base                   */

import { THREE } from "../engine/engine.js";
import { buildFigure } from "../engine/figure.js";
import { dress, colorSet } from "../engine/materials.js";
import { fitCamera } from "./stage.js";

const PX = 160, WAIT = ms => new Promise(r => setTimeout(r, ms));
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function createThumbs(stage) {
  const { E, loader } = stage, R = E.renderer;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(20, 1, 0.05, 60);
  const fill = new THREE.HemisphereLight("#a9b8e4", "#6a5548", 1.7), key = new THREE.DirectionalLight("#ffe2bd", 3.4), rim = new THREE.DirectionalLight("#b9ccff", 2.4);
  key.position.set(-2.2, 2.6, 4); rim.position.set(3, 3, -4);
  const table = new THREE.Group();
  scene.add(fill, key, rim, table);
  const made = new Map(), queue = [];
  let target = null, doll = null, busy = false, paused = true;

  const dollFor = async body => {
    const plain = { v: 2, body, hair: Object.keys(stage.cat.hair)[0], base: "", pose: { clip: "Idle_Loop", at: 0 }, colors: { cloth1: "#7a3326", cloth2: "#2f4468", hair: "#4a3022" } };
    if (!doll) { doll = await buildFigure(E, loader, plain, { lod: 2, join: false }); doll.pose("Idle_Loop", 0); }
    return plain;
  };

  async function subject(kind, id, body) {
    const cat = stage.cat;
    table.clear(); table.rotation.set(0, 0, 0);
    if (kind === "item" || kind === "hat" || kind === "base" || kind === "plate") {
      const list = kind === "item" ? cat.items : kind === "hat" ? cat.hats : kind === "base" ? cat.bases || {} : cat.plates, it = list[id] || {};
      const m = await loader.model(it.model || (kind === "base" && id === "stone" ? "base_round" : id), 2), thing = dress(m.scene.clone(true), colorSet());
      const box = new THREE.Box3().setFromObject(thing), size = box.getSize(V(0, 0, 0)), mid = box.getCenter(V(0, 0, 0));
      const turn = new THREE.Group(), lean = new THREE.Group();
      thing.position.sub(mid);
      turn.add(thing); lean.add(turn); table.add(lean);
      const long = size.y > 2.2 * Math.max(size.x, size.z);
      /* a blade shows its flat, a shield its face, a long thing lies across the tile */
      turn.rotation.y = kind === "base" ? 0.4 : it.kind === "shield" || it.kind === "back" ? 0.45 : it.slot === "shoulders" ? Math.PI + 0.5 : size.z > size.x * 1.15 && kind !== "hat" ? -Math.PI / 2 + 0.35 : 0.5;
      if (long) lean.rotation.z = -Math.PI / 4;
      return { pitch: kind === "base" ? 0.5 : 0.12, edge: 0.07 };
    }
    const plain = await dollFor(body), r = plain;
    const show = new Set();
    let far = 0.08, turn = 0.45;
    if (kind === "hair") { r.hair = id; ["head", "eyes", "brows", id, "hair_" + id, cat.hair[id].part].forEach(x => show.add(x)); far = 0.1; }
    else if (kind === "beard") { r.beard = id; ["head", "eyes", "brows", id, cat.beards[id].part].forEach(x => show.add(x)); turn = 0.3; }
    else if (kind === "part") { r.wear = [id]; show.add(id); }
    else show.add("*");
    await doll.apply(r);
    doll.pose("Idle_Loop", 0);
    table.add(doll.root);
    doll.root.rotation.y = turn;
    const all = show.has("*");
    doll.rig.traverse(m => {
      if (!m.isMesh) return;
      const n = m.name.startsWith("part_") ? m.name.slice(5) : "";
      let on = all || (n && show.has(n));
      if (!on && !m.isSkinnedMesh) {
        for (let p = m; p && p !== doll.rig; p = p.parent) if (show.has(p.name)) { on = true; break; }
      }
      m.visible = !!on;
    });
    return { pitch: 0.06, edge: far };
  }

  function pointsOf() {
    const pts = [];
    scene.updateMatrixWorld(true);
    table.traverse(m => {
      if (!m.isMesh || !m.visible) return;
      const a = m.geometry.attributes.position, step = Math.max(1, Math.floor(a.count / 700));
      for (let i = 0; i < a.count; i += step) pts.push((m.isSkinnedMesh ? m.getVertexPosition(i, V(0, 0, 0)) : V(0, 0, 0).fromBufferAttribute(a, i)).applyMatrix4(m.matrixWorld));
    });
    return pts;
  }

  /* light to screen colour: a soft shoulder, so steel shines without burning out */
  const curve = x => { x = Math.max(0, x) * 1.15; x = x * (1 + x / 9) / (1 + x * 0.85); return 255 * Math.min(1, x <= 0.0031308 ? x * 12.92 : 1.055 * Math.pow(x, 1 / 2.4) - 0.055); };

  async function draw(job) {
    const [kind, id, body] = job.key.split(":");
    const how = await subject(kind, id, body), pts = pointsOf();
    if (!pts.length) return;
    const c = fitCamera(pts, 0, how.pitch, camera.fov, 1, how.edge);
    camera.position.copy(c.pos); camera.lookAt(c.at); camera.updateMatrixWorld(true);
    scene.environment = E.scene.environment; scene.environmentIntensity = 0.75;
    if (!target) target = new THREE.RenderTarget(PX, PX, { type: THREE.HalfFloatType, samples: 4 });
    while (paused) await WAIT(100);
    const into = f => { const was = R.getRenderTarget(), bg = R.getClearAlpha(); R.setRenderTarget(target); R.setClearAlpha(0); const x = f(); R.setRenderTarget(was); R.setClearAlpha(bg); return x; };
    into(() => R.render(scene, camera));
    const raw = await R.readRenderTargetPixelsAsync(target, 0, 0, PX, PX);
    const g = job.el.getContext("2d"), img = g.createImageData(PX, PX), half = raw instanceof Uint16Array, num = v => half ? THREE.DataUtils.fromHalfFloat(v) : v;
    const flip = E.backend !== "webgpu", row = raw.length / PX;
    for (let y = 0; y < PX; y++) for (let x = 0; x < PX; x++) {
      const s = (flip ? PX - 1 - y : y) * row + x * 4, d = (y * PX + x) * 4, a = Math.min(1, num(raw[s + 3])), q = a > 0.01 ? 1 / a : 0;
      img.data[d] = curve(num(raw[s]) * q); img.data[d + 1] = curve(num(raw[s + 1]) * q); img.data[d + 2] = curve(num(raw[s + 2]) * q); img.data[d + 3] = a * 255;
    }
    g.putImageData(img, 0, 0);
    job.el.classList.add("ready");
  }

  async function work() {
    if (busy) return;
    busy = true;
    while (queue.length) {
      while (paused) await WAIT(80);
      const job = queue.shift();
      if (!job.el.isConnected) { made.delete(job.key); continue; }          /* its tab was left before its turn */
      try { await draw(job); } catch (e) { console.warn("No small picture of " + job.key, e); }
      await WAIT(20);
    }
    busy = false;
  }

  return {
    get(kind, id, body = "m") {
      const k = [kind, id, body].join(":");
      if (made.has(k)) return made.get(k);
      const el = document.createElement("canvas");
      el.width = el.height = PX;
      made.set(k, el);
      queue.push({ key: k, el });
      setTimeout(work, 60);
      return el;
    },
    /* no drawing while a big picture is taken */
    set paused(on) { paused = on; },
    get idle() { return !busy && !queue.length; },
  };
}
