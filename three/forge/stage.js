/* The Forge's stage: the light, the base, the figure on it, the camera, and
   the pictures taken of it.  It knows nothing of the panel.

   The figure turns on its base and the light stays where it is, so it is well
   lit from every side.  Up and down moves the camera.  Coming closer slides
   the camera's aim up to the face. */

import { createEngine, THREE } from "../engine/engine.js";
import { createLoader } from "../engine/loader.js";
import { createAir } from "../engine/air.js";
import { buildFigure } from "../engine/figure.js";
import { createActor } from "../engine/acts.js";
import { dress, stone, colorSet } from "../engine/materials.js";
import { makeEnvironment, rimLight, fillLight } from "../engine/lights.js";
import { screenUV, vec3, mix, smoothstep, uniform, mx_noise_float, float, fog, rangeFogFactor } from "../vendor/three.tsl.js";
import { createPoser } from "./pose.js";

/* ------------------------------------------------------------ light moods */

/* key: the main light, from the front left.  fill: sky and ground.  rim: the
   light from behind.  back: the backdrop, high and low.  haze: how thick. */
export const MOODS = [
  { id: "torch", label: "Torchlight", key: ["#ffc08a", 142], fill: ["#4a62b0", "#3a2622", 1.35], rim: ["#9db6f2", 3.0], back: ["#050914", "#131d3d"], haze: 0.1, dust: "#ffb066", shine: 0.45 },
  { id: "moon", label: "Moonlight", key: ["#a9c2ff", 96], fill: ["#31488f", "#10131f", 1.0], rim: ["#d8e6ff", 3.6], back: ["#03060f", "#0f2149"], haze: 0.13, dust: "#a9c8ff", shine: 0.4 },
  { id: "dawn", label: "Dawn", key: ["#ffd3a3", 128], fill: ["#6a78b8", "#4a2f33", 1.3], rim: ["#ff9f8a", 3.2], back: ["#141a3c", "#5a3a4c"], haze: 0.12, dust: "#ffd8b0", shine: 0.55 },
  { id: "forge", label: "Forge fire", key: ["#ff8443", 135], fill: ["#5a2c26", "#3a140c", 1.0], rim: ["#ffb45a", 3.4], back: ["#0b0506", "#36130d"], haze: 0.15, dust: "#ff8a3c", shine: 0.45 },
  { id: "wood", label: "Forest shade", key: ["#f3eeb0", 112], fill: ["#4d7a5a", "#1f2a16", 1.15], rim: ["#b6f0c0", 2.6], back: ["#04100d", "#16382c"], haze: 0.13, dust: "#dff0a8", shine: 0.45 },
  { id: "day", label: "Clear day", key: ["#fff4e2", 150], fill: ["#9fb4dc", "#5b5048", 1.9], rim: ["#cfe0ff", 2.4], back: ["#152347", "#33508a"], haze: 0.04, dust: "#ffffff", shine: 0.65 },
];

/* ---------------------------------------------------------------- frames */

/* Which part of the figure a picture shows.  aspect is width over height. */
export const FRAMES = {
  whole: { label: "Whole", aspect: 3 / 4, fov: 24, pitch: 0.06, edge: 0.06 },
  half: { label: "Half", aspect: 3 / 4, fov: 22, pitch: 0.03, edge: 0.06 },
  face: { label: "Face", aspect: 1, fov: 20, pitch: 0.02, edge: 0.15 },
  token: { label: "Token", aspect: 1, fov: 20, pitch: 0.02, edge: 0.07, front: true },
};

/* how a figure stands at first: a little to one side */
const FRONT = 0.3;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/* A backdrop like the engine's navy one, but its two colours can be changed. */
function backdrop(E, near, far) {
  const top = uniform(new THREE.Color(MOODS[0].back[0])), low = uniform(new THREE.Color(MOODS[0].back[1]));
  const y = screenUV.y;
  const wash = mx_noise_float(vec3(screenUV.x.mul(2.2), y.mul(2.6), float(3.7))).mul(0.5).add(0.5);
  const glow = smoothstep(0.95, 0.1, screenUV.sub(vec3(0.5, 0.55, 0).xy).length());
  const paint = mix(top, low, smoothstep(0.1, 0.9, y.oneMinus().mul(0.45).add(glow.mul(0.55)))).mul(mix(float(0.84), float(1.14), wash));
  const dome = new THREE.Mesh(new THREE.SphereGeometry(90, 24, 12), new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false }));
  dome.material.colorNode = paint;
  dome.name = "backdrop"; dome.renderOrder = -10; dome.frustumCulled = false;
  E.scene.add(dome);
  E.scene.background = null;
  E.scene.fogNode = fog(paint, rangeFogFactor(near, far));
  return { top, low };
}

/* The nearest camera that has every point inside its frame.  Worked out, not
   tried: seen along a fixed line, each point asks for a certain distance. */
export function fitCamera(points, yaw, pitch, fov, aspect, edge) {
  const f = V(-Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
  const r = f.clone().cross(V(0, 1, 0)).normalize(), u = r.clone().cross(f).normalize();
  const ty = Math.tan(fov * Math.PI / 360) * (1 - edge), tx = Math.tan(fov * Math.PI / 360) * aspect * (1 - edge);
  let a = -1e9, b = -1e9, c = -1e9, d = -1e9, z0 = 0;
  for (const p of points) {
    const x = p.dot(r), y = p.dot(u), z = p.dot(f);
    a = Math.max(a, x - z * tx); b = Math.max(b, -x - z * tx);
    c = Math.max(c, y - z * ty); d = Math.max(d, -y - z * ty);
    z0 += z / points.length;
  }
  const cz = Math.min(-(a + b) / (2 * tx), -(c + d) / (2 * ty)), cx = (a - b) / 2, cy = (c - d) / 2;
  const at = z => r.clone().multiplyScalar(cx).addScaledVector(u, cy).addScaledVector(f, z);
  return { pos: at(cz), at: at(Math.max(z0, cz + 0.2)), fov };
}

export async function createStage(canvas, o = {}) {
  const E = await createEngine(canvas, { forceWebGL: o.gl, quality: o.quality || "auto" });
  const loader = createLoader(E);

  /* ---- light and room ---- */
  const paint = backdrop(E, 8, 18);
  makeEnvironment(E, { power: 0.45 });
  const fill = fillLight(E, { power: 0.95 });
  const key = new THREE.SpotLight("#ffab66", 118, 0, 0.42, 0.75, 2);
  key.position.set(-2.9, 3.7, 3.9); key.target.position.set(0, 0.95, 0);
  key.shadow.bias = -0.0012; key.shadow.normalBias = 0.025; key.shadow.radius = 5;
  key.shadow.camera.near = 1.5; key.shadow.camera.far = 16;
  const rim = rimLight(E, { from: [3.4, 3.4, -5.2], at: [0, 1, 0], power: 3, color: "#9db6f2" });
  /* a breath of light from where the viewer stands, so eyes are never lost under a brim */
  const near = new THREE.DirectionalLight("#fff2e4", 0.6);
  near.position.set(0.8, 1.5, 6); near.target.position.set(0, 1.2, 0);
  E.scene.add(key, key.target, near, near.target);
  E.lights.push(key, rim);
  const air = createAir(E, { size: [8, 5, 8], center: [0, 2.3, 0], density: 0.1 });
  air.lit(key);
  air.lamp(V(-1.1, 1.9, 1.0), "#ffb066", 0.5);

  const floor = new THREE.Mesh(new THREE.CircleGeometry(18, 64), stone({ color: "#5d5a5c", flags: 1.7 }));
  const n = floor.geometry.attributes.position.count, c = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) c.set([1, 0.5, 0, 1], i * 4);
  floor.geometry.setAttribute("color", new THREE.BufferAttribute(c, 4));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
  E.scene.add(floor);

  /* ---- the base ---- */
  const stand = new THREE.Group();
  E.scene.add(stand);
  let baseTop = 0, baseWide = 0.62, baseIs = null, baseTurn = 0;
  function plainBase() {
    const g = new THREE.Group(), pts = [[0, 0], [0.6, 0], [0.62, 0.012], [0.62, 0.05], [0.6, 0.07], [0.575, 0.075], [0, 0.075]].map(p => new THREE.Vector2(p[0], p[1]));
    const wood = new THREE.Mesh(new THREE.LatheGeometry(pts, 72), new THREE.MeshStandardNodeMaterial({ color: "#1a1412", roughness: 0.42 }));
    const line = new THREE.Mesh(new THREE.TorusGeometry(0.622, 0.0055, 8, 90), new THREE.MeshStandardNodeMaterial({ color: "#c79a3c", roughness: 0.3, metalness: 1 }));
    line.rotation.x = Math.PI / 2; line.position.y = 0.031;
    g.add(wood, line);
    g.traverse(m => { m.castShadow = m.receiveShadow = true; });
    return g;
  }
  async function setBase(id, cat) {
    if (id === baseIs) return;
    baseIs = id;
    const mine = ++baseTurn;
    let thing = null, scale = 1;
    if (id === "plain") thing = plainBase();
    else if (id) {
      const known = cat && cat.bases && cat.bases[id];
      const name = (known && known.model) || (id === "stone" ? "base_round" : id);
      try {
        const m = await loader.model(name);
        thing = dress(m.scene.clone(true), colorSet());
        const box = new THREE.Box3().setFromObject(thing);
        /* models are made at their own size; every base here is miniature size */
        scale = 0.62 / Math.max(0.05, Math.min(box.max.x - box.min.x, box.max.z - box.min.z) / 2);
      } catch (e) { thing = plainBase(); }
    }
    if (mine !== baseTurn) return;
    stand.clear();
    baseTop = 0; baseWide = 0.45;
    if (!thing) return;
    thing.scale.setScalar(scale);
    stand.add(thing);
    const known = cat && cat.bases && cat.bases[id], box = new THREE.Box3().setFromObject(thing);
    /* where the soles stand: what the catalogue says, or the top of the base */
    baseTop = known && typeof known.top === "number" ? known.top * scale : id === "stone" ? 0.2 * scale : box.max.y;
    baseWide = Math.max(box.max.x, box.max.z);
  }

  /* ---- the figure ---- */
  const S = {
    E, THREE, loader, air, F: null, A: null, P: null, cat: null, recipe: null,
    yaw: FRONT, pitch: 0.07, zoom: 1, lift: 0,                 /* where they are going */
    yawNow: FRONT, pitchNow: 0.07, zoomNow: 1, liftNow: 0,
    view: "whole", frame: null, held: null, onFrame: null, onMove: null,
  };
  const turner = new THREE.Group();
  E.scene.add(turner);
  let seat = null, hatTop = 0;

  const gearOf = r => {
    const one = id => { const it = id && S.cat.items[id]; return it ? { k: /torch|lantern/i.test(id) ? "torch" : it.kind } : null; };
    return { r: one(r.hold.r), l: one(r.hold.l), out: !!r.hold.out };
  };
  S.gear = (r = S.recipe) => gearOf(r);

  /* how far a hat reaches above the crown */
  function measureHat() {
    hatTop = 0;
    const s = S.F.sockets.head;
    if (!s || !s.children.length) return;
    s.updateWorldMatrix(true, true);
    const back = s.matrixWorld.clone().invert(), box = new THREE.Box3(), one = new THREE.Box3();
    s.traverse(m => { if (m.isMesh) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); box.union(one.copy(m.geometry.boundingBox).applyMatrix4(back.clone().multiply(m.matrixWorld))); } });
    hatTop = Math.max(0, (box.max.y - 0.235) * s.scale.x * S.F.scale);
  }

  function place() {
    const k = Math.max(1, S.recipe.size * 0.9);
    stand.scale.setScalar(k);
    turner.position.y = baseTop * k;
    S.top = turner.position.y + S.F.height + hatTop;
  }

  S.load = async recipe => {
    S.cat = await loader.catalog();
    const [F] = await Promise.all([buildFigure(E, loader, recipe), setBase(recipe.base == null ? "stone" : recipe.base, S.cat)]);
    S.F = F; S.recipe = F.recipe;
    turner.add(F.root);
    S.A = createActor(F, { fidget: !calm() });
    S.P = createPoser(F);
    S.A.gear(gearOf(F.recipe));
    measureHat(); place();
    return F;
  };

  /* Everything a recipe says, on the stage.  Resolves when it shows. */
  S.apply = async recipe => {
    S.recipe = recipe;
    place();
    const base = setBase(recipe.base, S.cat);
    S.A.gear(gearOf(recipe));
    await Promise.all([S.F.apply(recipe), base]);
    if (S.recipe !== recipe) return;
    measureHat(); place();
    if (S.held) S.hold(S.held);
  };

  /* ---- still or alive ---- */
  S.hold = pose => {
    S.held = pose;
    heldYaw = NaN;
  };
  let heldYaw = NaN, points = null;
  function stepStill() {
    /* the head looks at the viewer, so a turned figure must be posed again */
    if (Math.abs(S.yawNow - heldYaw) < 0.004) return;
    heldYaw = S.yawNow;
    const front = S.frame && FRAMES[S.frame].front;
    turner.rotation.y = front ? 0 : S.yawNow;
    turner.updateMatrixWorld(true);
    S.P.hold(S.held, gearOf(S.recipe), V(0, turner.position.y + S.F.height * 0.92, 4.5));
    points = null;
  }
  S.play = act => {
    S.hold(null);
    const h = act.run(S.A);
    return h;
  };
  S.settle = () => { S.A.move(0); if (S.A.stanceNow !== "stand") S.A.stance("stand"); };

  /* ---- a stool for whoever sits ---- */
  let fetching = null;
  /* the stool, loaded the first time somebody sits; pictures wait for it */
  function fetchSeat() {
    const id = S.cat.seats && Object.keys(S.cat.seats)[0];
    if (!fetching) fetching = !id ? Promise.resolve() : loader.model(id).then(m => {
      const s = dress(m.scene.clone(true), colorSet());
      s.visible = false; turner.add(s); seat = s;
    }).catch(() => { fetching = null; /* no stool: the figure sits on air */ });
    return fetching;
  }
  function seatFor(on) {
    if (on && !seat) fetchSeat();
    if (seat) seat.visible = on;
  }
  const hip = V(0, 0, 0);
  function stepSeat() {
    const clip = S.held ? S.held.clip : "";
    seatFor(S.held ? /^Sitting/.test(clip) : S.A.stanceNow === "sit");
    if (!seat || !seat.visible) return;
    S.F.bones.pelvis.getWorldPosition(hip); turner.worldToLocal(hip);
    const h = (S.cat.seats[Object.keys(S.cat.seats)[0]].height || 0.46);
    /* as high as this figure's legs are long */
    seat.scale.set(S.F.scale, clamp((hip.y - 0.1 * S.F.scale) / h, 0.2, 4), S.F.scale);
    seat.position.set(0, 0, Math.min(-0.05, hip.z));
  }

  /* ---- points of the figure, for framing ---- */
  const bone = V(0, 0, 0);
  const HEADS = new Set(["Head"]), UPPER = /^(Head|neck_01|spine_0[123]|clavicle|upperarm|lowerarm|hand|thumb|index|middle|ring|pinky)/;
  function measure() {
    const out = { head: [], upper: [], body: [], hat: [], held: [], neck: [] }, F = S.F;
    E.scene.updateMatrixWorld(true);
    F.rig.traverse(m => {
      if (!m.isSkinnedMesh || !m.visible) return;
      const n = m.geometry.attributes.position.count, step = Math.max(1, Math.floor(n / 1500));
      const si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight, names = m.skeleton.bones;
      for (let i = 0; i < n; i += step) {
        const p = m.getVertexPosition(i, V(0, 0, 0)).applyMatrix4(m.matrixWorld);
        let best = 0, w = -1;
        for (let k = 0; k < 4; k++) { const x = sw.getComponent(i, k); if (x > w) { w = x; best = si.getComponent(i, k); } }
        const name = names[best] ? names[best].name : "";
        out.body.push(p);
        if (HEADS.has(name)) out.head.push(p);
        if (UPPER.test(name)) out.upper.push(p);
      }
    });
    const rigid = (root, list) => root && root.traverse(m => {
      if (!m.isMesh || m.isSkinnedMesh) return;
      const a = m.geometry.attributes.position;
      for (let i = 0; i < a.count; i++) list.push(V(0, 0, 0).fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld));
    });
    rigid(F.sockets.head, out.hat);
    for (const n in F.sockets) if (n !== "head") rigid(F.sockets[n], out.held);
    for (const n of ["upperarm_l", "upperarm_r", "spine_03"]) out.neck.push(F.bones[n].getWorldPosition(V(0, 0, 0)));
    out.hipY = F.bones.pelvis.getWorldPosition(bone).y;
    out.topY = Math.max(...out.head.map(p => p.y), ...out.hat.map(p => p.y), -1e9);
    return out;
  }
  function framePoints(name) {
    const m = points || (points = measure());
    if (name === "face") return [...m.head, ...m.hat];
    if (name === "token") return [...m.head, ...m.hat, ...m.neck];
    if (name === "half") {
      const low = Math.min(m.hipY + 0.04, m.topY - 0.5), high = m.topY + 0.3 * S.F.scale;
      return [...m.head, ...m.hat, ...m.upper.filter(p => p.y > low), ...m.held.filter(p => p.y > low && p.y < high)];
    }
    const ring = [];
    if (baseIs) for (let i = 0; i < 24; i++) for (const y of [0, turner.position.y]) ring.push(V(Math.cos(i * Math.PI / 12) * baseWide * stand.scale.x, y, Math.sin(i * Math.PI / 12) * baseWide * stand.scale.x));
    return [...m.body, ...m.hat, ...m.held, ...ring];
  }
  /* the camera of a picture, in the figure's still pose */
  S.shotOf = name => {
    const f = FRAMES[name];
    return fitCamera(framePoints(name), 0, f.front ? f.pitch : clamp(S.pitchNow, -0.05, 0.9), f.fov, f.aspect, f.edge);
  };

  /* ---- the camera ---- */
  const cam = { pos: V(0, 1.2, 6), at: V(0, 1, 0), fov: 26 }, from = { pos: V(0, 0, 0), at: V(0, 0, 0), fov: 26 };
  let blend = 1;
  const glide = () => { from.pos.copy(cam.pos); from.at.copy(cam.at); from.fov = cam.fov; blend = calm() ? 1 : 0; };

  S.setView = (name, still) => {
    if (S.view === name && S.zoom === 1 && S.lift === 0) return;
    S.view = name; S.zoom = 1; S.lift = 0;
    if (name !== "whole") S.pitch = Math.min(S.pitch, 0.12);
    if (still) { S.zoomNow = 1; S.liftNow = 0; blend = 1; }
  };
  S.setFrame = name => {
    if (S.frame === name) return;
    glide();
    S.frame = name; heldYaw = NaN;
    if (!name) turner.rotation.y = S.yawNow;
  };

  const smoothed = { low: 0, high: 2, dist: 6, x: 0, drop: 0 };
  let first = true, reach = 0, since = 9;
  const skull = V(0, 0, 0), corner = V(0, 0, 0);
  /* how high the things in the hands and on the back stand, while no move plays */
  function measureReach() {
    let y = 0;
    for (const n in S.F.sockets) if (n !== "head") S.F.sockets[n].traverse(m => {
      if (!m.isMesh || m.isSkinnedMesh) return;
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      const b = m.geometry.boundingBox;
      for (let i = 0; i < 8; i++) y = Math.max(y, corner.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(m.matrixWorld).y);
    });
    reach = y;
  }
  function orbit(dt) {
    const H = S.F.height, y0 = turner.position.y, top = S.top || H;
    /* a stance bends the knees and leans: the close views go where the head is */
    const crown = S.F.sockets.head.getWorldPosition(skull).y + 0.235 * S.F.sockets.head.scale.x * S.F.scale, drop = clamp(crown - y0 - H, -H * 0.75, H * 0.3);
    if ((since += dt) > 0.2 && !S.A.state.acts.length) { since = 0; measureReach(); }
    const bands = { whole: [0, Math.max(top, y0 + H * 1.02, Math.min(reach, y0 + H * 1.5)), 1.35], half: [y0 + H * 0.46 + drop, top + drop, 0.95], face: [y0 + H * 0.8 + drop, top + drop, 0.42] };
    const [lo, hi, wide] = bands[S.view] || bands.whole;
    const k = first ? 1 : 1 - Math.exp(-dt * 6);
    first = false;
    smoothed.x += ((S.view === "whole" ? 0 : skull.x) - smoothed.x) * k; smoothed.drop += (drop - smoothed.drop) * k;
    smoothed.low += (lo - smoothed.low) * k; smoothed.high += (hi - smoothed.high) * k;
    const fov = 26, t = Math.tan(fov * Math.PI / 360), aspect = E.camera.aspect || 1;
    /* the round buttons at the foot of the stage keep a strip to themselves */
    const foot = clamp(88 / (canvas.clientHeight || 800), 0, 0.25);
    const span = smoothed.high - smoothed.low, tall = span / (1 - foot - (S.view === "whole" ? 0.06 : 0.1)), across = wide * Math.max(1, H / 1.83);
    const dist = Math.max(tall / 2 / t, across / 2 / t / aspect) + 0.12;
    smoothed.dist += (dist - smoothed.dist) * k;
    const mid = smoothed.low - (foot + (S.view === "whole" ? 0 : 0.03)) * tall + tall / 2, face = y0 + H * 0.9 + smoothed.drop;
    const close = clamp((1 - S.zoomNow) / 0.65, 0, 1);
    const y = clamp(mid + (face - mid) * close * close * (3 - 2 * close) + S.liftNow, 0.05, top + 0.2);
    const d = Math.max(0.55, smoothed.dist * S.zoomNow), p = S.pitchNow;
    return { pos: V(smoothed.x, Math.max(0.08, y + Math.sin(p) * d), Math.cos(p) * d), at: V(smoothed.x, y, 0), fov };
  }
  /* the picture's own camera, widened so its frame sits inside the stage */
  function framed() {
    const f = FRAMES[S.frame], shot = S.shotOf(S.frame), w = canvas.clientWidth, h = canvas.clientHeight;
    const room = 0.86, fh = Math.min(h * room, w * room / f.aspect), k = fh / h;
    if (S.onFrame) S.onFrame({ w: fh * f.aspect, h: fh });
    return { pos: shot.pos, at: shot.at, fov: Math.atan(Math.tan(shot.fov * Math.PI / 360) / k) * 360 / Math.PI };
  }
  function aim(v) {
    E.camera.position.copy(v.pos);
    E.camera.lookAt(v.at);
    if (Math.abs(E.camera.fov - v.fov) > 1e-4) { E.camera.fov = v.fov; E.camera.updateProjectionMatrix(); }
    if (E.u) E.u.focus.value = v.pos.distanceTo(v.at);
  }
  function stepCamera(dt) {
    const k = 1 - Math.exp(-dt * 11);
    for (const x of ["yaw", "pitch", "zoom", "lift"]) S[x + "Now"] += (S[x] - S[x + "Now"]) * k;
    const want = S.frame && S.held ? framed() : orbit(dt);
    blend = Math.min(1, blend + dt / 0.6);
    const u = blend * blend * (3 - 2 * blend);
    cam.pos.lerpVectors(from.pos, want.pos, u); cam.at.lerpVectors(from.at, want.at, u); cam.fov = from.fov + (want.fov - from.fov) * u;
    aim(cam);
  }

  S.tick = dt => {
    if (!S.F) return;
    if (S.held) stepStill();
    else { turner.rotation.y = S.yawNow; S.F.update(dt); S.A.update(dt); }
    stepSeat();
    stepCamera(dt);
    if (S.onMove) S.onMove();
  };
  E.updaters.add(S.tick);

  /* ---- hands on the stage ---- */
  const LOOK = { on: false, x: 0, y: 0 }, ray = V(0, 0, 0);
  function lookAt(x, y) {
    if (!S.A || S.held) return;
    const r = canvas.getBoundingClientRect();
    ray.set((x - r.left) / r.width * 2 - 1, 1 - (y - r.top) / r.height * 2, 0.5).unproject(E.camera).sub(E.camera.position).normalize();
    /* a point on a pane of glass some way in front of the face */
    const far = Math.max(0.3, E.camera.position.z - 1.1);
    S.A.look(ray.multiplyScalar(far / Math.max(0.05, -ray.z)).add(E.camera.position));
  }
  /* with no pointer to follow, it looks at whoever is looking */
  S.lookAway = () => { LOOK.on = false; };
  S.zoomBy = f => { S.zoom = clamp(S.zoom * f, S.view === "face" ? 0.6 : S.view === "half" ? 0.4 : 0.22, 1.7); };
  S.turnBy = a => { S.yaw += a; };
  S.tiltBy = a => { S.pitch = clamp(S.pitch + a, -0.12, 1.15); };
  S.liftBy = a => { S.lift = clamp(S.lift + a, -1.5, 1.5); };
  S.home = () => { const near = Math.round((S.yaw - FRONT) / (2 * Math.PI)) * 2 * Math.PI; S.yaw = near + FRONT; S.pitch = 0.07; S.zoom = 1; S.lift = 0; };

  const fingers = new Map();
  canvas.addEventListener("pointerdown", e => {
    canvas.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, side: e.button === 2 || e.shiftKey });
    if (o.touched) o.touched();
  });
  canvas.addEventListener("pointermove", e => {
    if (e.pointerType !== "touch" || fingers.size === 1) { LOOK.on = true; LOOK.x = e.clientX; LOOK.y = e.clientY; }
    const f = fingers.get(e.pointerId);
    if (!f) return;
    const dx = e.clientX - f.x, dy = e.clientY - f.y, h = canvas.clientHeight;
    if (fingers.size === 1) {
      if (f.side) S.liftBy(dy / h * 1.6 * S.zoom);
      else { S.turnBy(dx * 0.0085); S.tiltBy(dy * 0.004); }
    } else if (fingers.size === 2) {
      const other = [...fingers].find(([id]) => id !== e.pointerId)[1];
      const was = Math.hypot(f.x - other.x, f.y - other.y), is = Math.hypot(e.clientX - other.x, e.clientY - other.y);
      if (was > 10 && is > 10) S.zoomBy(was / is);
      S.liftBy(dy / h * 0.8 * S.zoom);
    }
    f.x = e.clientX; f.y = e.clientY;
  });
  const up = e => { fingers.delete(e.pointerId); if (e.pointerType === "touch") setTimeout(() => { if (!fingers.size) S.lookAway(); }, 900); };
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("pointerleave", () => { if (!fingers.size) S.lookAway(); });
  canvas.addEventListener("contextmenu", e => e.preventDefault());
  canvas.addEventListener("wheel", e => {
    e.preventDefault();
    const d = e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY;
    S.zoomBy(Math.exp(clamp(d, -240, 240) * 0.0011));
    if (o.touched) o.touched();
  }, { passive: false });
  E.updaters.add(() => { if (S.held || !S.A) return; if (LOOK.on) lookAt(LOOK.x, LOOK.y); else S.A.look(E.camera.position); });

  /* ---- mood ---- */
  S.setMood = id => {
    const m = MOODS.find(x => x.id === id) || MOODS[0];
    S.mood = m.id;
    key.color.set(m.key[0]); key.intensity = m.key[1];
    fill.color.set(m.fill[0]); fill.groundColor.set(m.fill[1]); fill.intensity = m.fill[2];
    rim.color.set(m.rim[0]); rim.intensity = m.rim[1];
    paint.top.value.set(m.back[0]); paint.low.value.set(m.back[1]);
    air.u.density.value = m.haze; air.u.dustColor.value.set(m.dust); air.u.lampColor.value.set(m.dust);
    E.scene.environmentIntensity = m.shine;
  };
  S.setMood(o.mood);

  /* ---- pictures ---- */
  let taking = Promise.resolve();
  /* Gives a canvas with the picture on it.  The figure stands in the recipe's
     pose for it and goes on with what it did afterwards.  size: the long side. */
  S.picture = (frame, size, cover) => taking = taking.catch(() => {}).then(() => /^Sitting/.test(S.recipe.pose.clip) ? fetchSeat() : null).then(() => new Promise((ok, no) => {
    const f = FRAMES[frame] || FRAMES.token, R = E.renderer, was = { held: S.held, frame: S.frame, fov: E.camera.fov };
    const w = Math.round(f.aspect >= 1 ? size : size * f.aspect), h = Math.round(f.aspect >= 1 ? size / f.aspect : size);
    let i = -1;
    const done = (err, pic) => {
      R.setAnimationLoop(null);
      S.held = was.held; S.frame = was.frame; heldYaw = NaN; points = null;
      if (!was.held) turner.rotation.y = S.yawNow;
      E.resize();
      E.camera.fov = was.fov; E.camera.updateProjectionMatrix();
      E.start();
      setTimeout(() => cover && cover(null), 60);
      if (err) no(err); else ok(pic);
    };
    E.stop();
    R.setAnimationLoop(() => {
      try {
        if (i < 0) {
          /* what the stage shows now is laid over it, so nobody sees the figure jump */
          E.post.render();
          if (cover) cover(canvas);
          S.held = S.recipe.pose; S.frame = frame; heldYaw = NaN;
          stepStill(); stepSeat();
          R.setPixelRatio(1); R.setSize(w, h, false);
          E.camera.aspect = w / h;
          const shot = S.shotOf(frame);
          E.camera.fov = shot.fov; E.camera.updateProjectionMatrix();
          aim(shot);
          i = 0;
          return;
        }
        E.post.render();
        /* some frames, for the smooth edges to settle and new paint to be mixed */
        if (++i < 14) return;
        const pic = document.createElement("canvas");
        pic.width = w; pic.height = h;
        pic.getContext("2d").drawImage(canvas, 0, 0, w, h);
        done(null, pic);
      } catch (e) { done(e); }
    });
  }));

  /* Has the graphics card prepare all paints at once, side by side and in the
     background, instead of one after the other in the first frame. */
  S.warm = async () => {
    S.tick(0.016);
    E.scene.updateMatrixWorld(true);
    const passes = new Set();
    try {
      E.post.outputNode.traverse(x => { if (x.isPassNode && x.compileAsync) passes.add(x); });
      /* it only saves time, so it may never keep the page shut */
      await Promise.race([Promise.all([...passes].map(x => x.compileAsync(E.renderer))), new Promise(ok => setTimeout(ok, 15000))]);
    } catch (e) { console.warn("The paints could not be prepared ahead of time.", e); }
    return passes.size;
  };

  E.applyShadows();
  return S;
}
