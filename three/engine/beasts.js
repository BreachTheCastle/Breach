/* Animals: makes a four-legged model stand, walk, trot, gallop, rear and fall.

     const model = await loader.model(id, lod), info = (await loader.catalog()).beasts[id];
     const B = createBeast(model, info)      one per animal
     scene.add(B.root)                       Group: hooves at 0, faces +Z
     B.update(dt)                            every frame
     B.move(speed)                           metres a second along the ground, 0 stands.
                                             Walk, trot or gallop by the speed, the
                                             steps matched to it
     B.act("rear"|"hurt"|"fall"|"rise"|"eat"|"bolt")    { done, hit, time, hitAt }
     B.look(point or null)                   the head follows a point in the world
     B.busy, B.down
     B.tilt                                  how far its back is tipped up, in radians.
                                             A rider leans against it:
                                             figure.root.rotation.x = B.tilt * 0.6
     B.saddle, B.withers, B.bit              Groups that ride along: where somebody
                                             sits, in front of that where a collar
                                             lies, and the mouth, where reins end
     B.past.l, B.past.r                      the sides of the neck, where reins pass
     B.mouth.l, B.mouth.r                    the corners of the mouth, where they end
     B.hang(thing, bone, [x, y, z])          ties a thing to a bone, at a place given
                                             in the standing animal's own space
     B.model                                 the drawn part, for dress()
     const r = createRein(material); scene.add(r.mesh); r.set(a, b, sag, via)
                                             a strap between two points in the
                                             world, hanging down by sag metres,
                                             by way of a third point if one is given

   info (all optional): { scale, clips: { idle, walk, trot, gallop, jump, fall, rear,
   hurt, eat }, saddle: [x, y, z], bit: [x, y, z] }.  A clip that is missing is made
   here from the bones: trot is the walk, quicker and with more bounce; rear, hurt
   and eat turn the body, neck and legs.  In the packs' animals the hooves hang from
   the root and not from the legs, so after every such turn each hoof is put back
   under its own leg.                                                          */

import * as THREE from "../vendor/three.webgpu.js";
import { clone } from "../vendor/addons/utils/SkeletonUtils.js";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Qn = () => new THREE.Quaternion();
const smooth = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u);
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);
const key = n => String(n || "").toLowerCase().replace(/[^a-z0-9]/g, "");

/* names the packs use, when the catalogue does not say which clip is which */
const word = w => new RegExp("(^|[^a-z])(" + w + ")$", "i");
const GUESS = { idle: word("idle"), walk: word("walk"), trot: word("trot"), gallop: word("gallop|run"), jump: word("jump"), fall: word("death|fall"), rear: word("rear"), hurt: word("hit|hurt"), eat: word("eat|eating") };
/* the bones: the farm pack's names first, then other common ones */
const PARTS = {
  body: ["body", "pelvis", "hips", "root"], front: ["shoulders", "spine2", "chest"], neck: ["neck", "neck1", "neck01"], head: ["head"],
  fl1: ["frontuplegl", "frontupperlegl"], fl2: ["frontlowlegl", "frontlowerlegl"], fr1: ["frontuplegr", "frontupperlegr"], fr2: ["frontlowlegr", "frontlowerlegr"],
  bl1: ["backuplegl", "backupperlegl"], bl2: ["backlowlegl", "backlowerlegl"], br1: ["backuplegr", "backupperlegr"], br2: ["backlowlegr", "backlowerlegr"],
  fl3: ["frontfootl", "ikfrontlegl"], fr3: ["frontfootr", "ikfrontlegr"], bl3: ["backfootl", "ikbacklegl"], br3: ["backfootr", "ikbacklegr"],
};
/* a curve through [seconds, value] points */
const curve = pts => t => {
  let i = 0;
  while (i < pts.length - 2 && t > pts[i + 1][0]) i++;
  const [a, x] = pts[i], [b, y] = pts[i + 1];
  return x + (y - x) * smooth((t - a) / (b - a || 1));
};
const strides = new WeakMap(), trims = new WeakMap(), cuts = new WeakMap();
/* a clip that begins at its first key: some files leave an empty frame before it */
function trimmed(c) {
  if (!trims.has(c)) {
    const first = Math.min(...c.tracks.map(t => t.times[0]));
    let d = c;
    if (first > 1e-3) { d = c.clone(); d.tracks.forEach(t => { t.times = t.times.map(x => Math.max(0, x - first)); }); d.resetDuration(); }
    trims.set(c, d);
  }
  return trims.get(c);
}

export function createBeast(model, info = {}) {
  const root = new THREE.Group(), inner = clone(model.scene);
  root.name = "beast";
  root.add(inner);
  inner.scale.multiplyScalar(info.scale || 1);
  root.updateMatrixWorld(true);

  const byKey = {}, meshes = [], every = [];
  inner.traverse(o => { if (o.isBone) { every.push(o); if (!byKey[key(o.name)]) byKey[key(o.name)] = o; } if (o.isMesh) { meshes.push(o); o.frustumCulled = false; o.castShadow = true; } });
  const b = {};
  for (const p in PARTS) b[p] = PARTS[p].map(n => byKey[n]).find(Boolean) || null;
  const legs = ["fl", "fr", "bl", "br"].map(n => ({ name: n, up: b[n + "1"], low: b[n + "2"], foot: b[n + "3"] })).filter(l => l.low || l.foot);

  /* ---- everything below works in the animal's own space (metres, faces +Z) ---- */
  const tq = Qn(), tv = V(), tm = new THREE.Matrix4(), rootInv = new THREE.Matrix4();
  function matOf(bone, out) {                      /* where a bone is, seen from root */
    bone.updateMatrix(); out.copy(bone.matrix);
    for (let p = bone.parent; p && p !== root; p = p.parent) { p.updateMatrix(); out.premultiply(p.matrix); }
    return out;
  }
  const quatOf = (o, out) => { out.identity(); for (let p = o; p && p !== root; p = p.parent) out.premultiply(p.quaternion); return out; };
  const spotOf = (bone, out) => out.setFromMatrixPosition(matOf(bone, tm));
  const rest = {};
  for (const l of legs) rest[l.name] = spotOf(l.foot || l.low, V());
  const hind = legs.filter(l => l.name[0] === "b").map(l => rest[l.name]), hoofZ = hind.length ? hind.reduce((s, v) => s + v.z, 0) / hind.length : -0.7;

  /* a ray down on to the back finds how high it is */
  function topAt(z) {
    const ray = new THREE.Raycaster(root.localToWorld(V(0.002, 6, z)), V(0, -1, 0)), hits = ray.intersectObjects(meshes, false);
    return hits.length ? root.worldToLocal(hits[0].point.clone()).y : null;
  }
  const box = new THREE.Box3();
  for (const m of meshes) { const P = m.geometry.attributes.position; for (let i = 0; i < P.count; i += 1) box.expandByPoint(root.worldToLocal(m.localToWorld(m.getVertexPosition ? m.getVertexPosition(i, tv) : tv.fromBufferAttribute(P, i)))); }
  const frontZ = b.front ? spotOf(b.front, V()).z : (rest.fl ? rest.fl.z : 0.5), sitZ = info.saddle ? info.saddle[2] : frontZ * 0.62 + hoofZ * 0.38;
  const sit = info.saddle ? V().fromArray(info.saddle) : V(0, topAt(sitZ) ?? box.max.y * 0.72, sitZ);

  function hang(thing, bone, at, turn) {
    const o = typeof bone === "string" ? b[bone] || byKey[key(bone)] : bone, up = o || root;
    up.add(thing);
    const M = new THREE.Matrix4().compose(V().fromArray(at.toArray ? at.toArray() : at), turn || Qn(), V(1, 1, 1));
    if (o) M.premultiply(matOf(o, new THREE.Matrix4()).invert());
    M.decompose(thing.position, thing.quaternion, thing.scale);
    return thing;
  }
  const saddle = hang(new THREE.Group(), "body", sit), withers = hang(new THREE.Group(), "body", [0, topAt(frontZ * 0.98) ?? sit.y + 0.05, frontZ * 0.98]);
  /* the mouth: a little back from the tip of the nose */
  let nose = V(0, box.max.y * 0.7, box.max.z);
  if (!info.bit) for (const m of meshes) { const P = m.geometry.attributes.position; for (let i = 0; i < P.count; i++) { root.worldToLocal(m.localToWorld(m.getVertexPosition ? m.getVertexPosition(i, tv) : tv.fromBufferAttribute(P, i))); if (tv.z > box.max.z - 0.03) { nose = tv.clone(); break; } } }
  const bit = hang(new THREE.Group(), "head", info.bit || [0, nose.y + 0.02, nose.z - 0.14]);

  /* the sides of the neck, so that reins go round it and not through it */
  const past = {}, mouth = {};
  {
    const n = b.neck ? spotOf(b.neck, V()) : V(0, box.max.y * 0.75, frontZ), h = b.head ? spotOf(b.head, V()) : n.clone(), at = n.lerp(h, 0.45);
    const wide = (k, y, z) => { const hit = new THREE.Raycaster(root.localToWorld(V(3 * k, y, z)), V(-k, 0, 0)).intersectObjects(meshes, false)[0]; return hit ? Math.abs(root.worldToLocal(hit.point.clone()).x) : 0; };
    const m = V().setFromMatrixPosition(matOf(bit, new THREE.Matrix4()));
    for (const s of ["l", "r"]) {
      const k = s === "l" ? 1 : -1;
      let w = 0;
      for (const y of [-0.15, -0.05, 0.05, 0.15]) for (const z of [-0.25, -0.12, 0, 0.12]) w = Math.max(w, wide(k, at.y + y, at.z + z));
      past[s] = hang(new THREE.Group(), "neck", [(Math.min(w, 0.3) || 0.15) * k + 0.025 * k, at.y, at.z]);
      mouth[s] = hang(new THREE.Group(), "head", [((wide(k, m.y, m.z) || 0.06) + 0.008) * k, m.y, m.z]);
    }
  }

  /* ---- clips ---- */
  const mixer = new THREE.AnimationMixer(inner), named = new Map((model.clips || []).map(c => [c.name, trimmed(c)]));
  const find = k => { const n = (info.clips || {})[k]; return (n && named.get(n)) || [...named.values()].find(c => GUESS[k].test(c.name)) || null; };
  const clip = {};
  for (const k in GUESS) clip[k] = find(k);
  /* the hooves never leave the spot: a root that travels in the clip is held */
  const action = (c, once) => { const a = mixer.clipAction(c); a.play(); a.setEffectiveWeight(0); if (once) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; } return a; };

  /* how fast the hooves on the ground travel back under the animal, metres a second */
  function strideOf(c) {
    if (!strides.has(c)) {
      const a = mixer.clipAction(c).play(), n = 48, at = legs.map(() => []);
      a.setEffectiveWeight(1);
      for (let i = 0; i <= n; i++) { a.time = c.duration * i / n * 0.9999; mixer.update(0); legs.forEach((l, j) => at[j].push(spotOf(l.foot || l.low, V()))); }
      a.stop();
      const v = [];
      at.forEach(p => { const lo = Math.min(...p.map(q => q.y)), hi = Math.max(...p.map(q => q.y)), lim = lo + Math.max(0.015, (hi - lo) * 0.18); for (let i = 1; i <= n; i++) if (p[i].y < lim && p[i - 1].y < lim) v.push((p[i - 1].z - p[i].z) / (c.duration / n)); });
      /* and how fast they go at each moment of the clip: the walk is hurried or held
         back a little within the step, so that the hooves on the ground keep still */
      const each = Array.from({ length: n }, (_, i) => { const s = []; at.forEach(p => { const lo = Math.min(...p.map(q => q.y)); if (p[i].y < lo + 0.02 && p[i + 1].y < lo + 0.02) { const x = (p[i].z - p[i + 1].z) / (c.duration / n); if (x > 0.02) s.push(x); } }); s.sort((x, y) => x - y); return s.length ? s[s.length >> 1] : null; });
      v.sort((x, y) => x - y);
      const fast = v.filter(x => x > 0.05);
      const mid = Math.max(0.25, fast.length ? fast[fast.length >> 1] : 1);
      let flow = each.map(x => Math.max(0.6, Math.min(1.7, (x === null ? mid : x) / mid)));
      flow = flow.map((x, i) => (flow[(i + n - 1) % n] + 2 * x + flow[(i + 1) % n]) / 4);
      strides.set(c, { v: mid / (info.scale || 1), flow });
    }
    return strides.get(c).v * (info.scale || 1);
  }
  /* A walk may make one stride and then stand still for the rest of its clip.
     The clip is cut where the standing begins, so that it walks on and on. */
  function unrested(c) {
    if (!c || !legs.length) return c;
    if (!cuts.has(c)) {
      const a = mixer.clipAction(c).play(), n = 160, at = [];
      a.setEffectiveWeight(1);
      for (let i = 0; i <= n; i++) { a.time = c.duration * i / n * 0.9999; mixer.update(0); at.push(legs.map(l => spotOf(l.foot || l.low, V()))); }
      a.stop();
      let k = n;
      while (k > 0 && at[k - 1].every((p, j) => p.distanceTo(at[n][j]) < 0.004)) k--;
      let d = c;
      if (k > n * 0.25 && k < n * 0.85) { d = c.clone(); d.duration = c.duration * k / n; }
      cuts.set(c, d);
    }
    return cuts.get(c);
  }
  for (const k of ["walk", "trot", "gallop"]) clip[k] = unrested(clip[k]);
  const G = [];                                   /* stand, walk, trot, gallop */
  const gait = (c, extra) => { const g = { c, w: 0, a: null, own: c ? strideOf(c) : 1, flow: c ? strides.get(c).flow : null, ...extra }; G.push(g); return g; };
  gait(clip.idle || clip.walk, { still: !clip.idle });
  gait(clip.walk);
  gait(clip.trot || clip.walk, { bounce: clip.trot ? 0 : 1 });
  gait(clip.gallop || clip.trot || clip.walk);
  /* two gaits that share a clip need an action each */
  const used = new Set();
  for (const g of G) if (g.c) { const c = used.has(g.c) ? g.c.clone() : g.c; used.add(c); g.a = action(c); }
  const fallA = clip.fall ? action(clip.fall, true) : null, extraA = {};
  for (const k of ["rear", "hurt", "eat"]) if (clip[k]) extraA[k] = action(clip[k], true);
  G[0].w = 1; if (G[0].a) G[0].a.setEffectiveWeight(1);
  if (G[0].a && G[0].c) G[0].a.time = Math.random() * G[0].c.duration;

  const flowAt = g => { const n = g.flow.length, x = (g.a.time / g.c.duration % 1 + 1) % 1 * n, i = Math.floor(x) % n; return g.flow[i]; };

  const S = { speed: 0, pace: 0, phase: 0, act: null, fall: 0, down: false, tilt: 0, from: null, fromT: 0, look: null, yaw: 0, pitch: 0, t: Math.random() * 9 };
  const limits = [0.05, info.trot || Math.max(2.2, G[1].own * 1.7), info.gallop || Math.max(3, Math.min(5.2, G[3].own * 0.95))];
  const kept = every.map(o => ({ o, p: o.position.clone(), q: o.quaternion.clone() }));

  /* ---- turning bones by hand, on top of the clips ---- */
  const pq = Qn(), bq = Qn();
  function turn(bone, axis, angle) {               /* about its own joint, axis in the animal's space */
    if (!bone || Math.abs(angle) < 1e-4) return;
    quatOf(bone.parent, pq); bq.copy(pq).invert();
    tq.setFromAxisAngle(axis, angle);
    bone.quaternion.premultiply(pq).premultiply(tq).premultiply(bq);
  }
  const pm = new THREE.Matrix4(), rot = new THREE.Matrix4();
  function swing(bone, pivot, axis, angle, move) { /* about a point somewhere else */
    if (!bone) return;
    matOf(bone, pm);
    rot.makeRotationAxis(axis, angle); tv.copy(pivot).applyMatrix4(rot);
    rot.setPosition(pivot.x - tv.x + (move ? move.x : 0), pivot.y - tv.y + (move ? move.y : 0), pivot.z - tv.z + (move ? move.z : 0));
    pm.premultiply(rot).premultiply(matOf(bone.parent, tm).invert());
    pm.decompose(bone.position, bone.quaternion, new THREE.Vector3());
  }
  const link = legs.map(() => new THREE.Matrix4()), fm = new THREE.Matrix4();
  const holdFeet = () => legs.forEach((l, i) => { if (l.foot && l.low) link[i].copy(matOf(l.low, tm)).invert().multiply(matOf(l.foot, fm)); });
  const putFeet = which => legs.forEach((l, i) => { if (!l.foot || !l.low || (which && !which(l))) return; fm.copy(matOf(l.low, tm)).multiply(link[i]).premultiply(matOf(l.foot.parent, pm).invert()); fm.decompose(l.foot.position, l.foot.quaternion, tv); });

  /* ---- the moves made here: each is written as a function of its own time ---- */
  const REAR = { time: 1.75, hit: 0.34, up: curve([[0, 0], [0.18, -0.06], [0.6, 0.82], [0.95, 0.88], [1.4, 0], [1.5, -0.05], [1.75, 0]]), tuck: curve([[0, 0], [0.22, 0.1], [0.55, 1], [1.05, 1], [1.38, 0.1], [1.75, 0]]) };
  const pivot = V(), tv2 = V();
  const MADE = {
    rear: { time: REAR.time, hit: REAR.hit, run(t, k) {
      const a = REAR.up(t) * k, u = REAR.tuck(t) * k, paw = Math.sin(t * 15) * 0.35 * u;
      holdFeet();
      /* up from the hips: the hind legs stay under them, or it would tip over backwards */
      if (b.bl1 && b.br1) { spotOf(b.bl1, pivot).add(spotOf(b.br1, tv2)).multiplyScalar(0.5); swing(b.body, pivot, X, -a); turn(b.bl1, X, a); turn(b.br1, X, a); }
      else { pivot.set(0, 0.03, hoofZ); swing(b.body, pivot, X, -a); }
      for (const n of ["fl", "fr"]) { const s = n === "fl" ? 1 : -1; turn(b[n + "1"], X, -(0.95 + paw * s) * u); turn(b[n + "2"], X, (1.25 - paw * s * 1.3) * u); }
      turn(b.neck, X, 0.32 * u - Math.max(0, -a) * 2); turn(b.head, X, (0.3 + Math.sin(t * 9) * 0.08) * u);
      if (a > 0) putFeet(l => l.name[0] === "f");
    } },
    hurt: { time: 0.85, hit: 0.05, run(t, k) {
      const j = curve([[0, 0], [0.1, 1], [0.32, 0.55], [0.85, 0]])(t) * k, r = Math.sin(t * 22) * 0.05 * j;
      holdFeet();
      pivot.set(0, 0, hoofZ);
      swing(b.body, pivot, X, -0.09 * j); swing(b.body, V(0, 0, 0), Z, -0.07 * j + r);
      turn(b.neck, X, -0.42 * j); turn(b.neck, Y, 0.35 * j); turn(b.head, X, 0.35 * j); turn(b.head, Z, r * 2);
      putFeet();
    } },
    eat: { time: 4.2, hit: 0.25, run(t, k) {
      const u = curve([[0, 0], [0.9, 1], [3.3, 1], [4.2, 0]])(t) * k, n = Math.sin(t * 7) * 0.05 * u;
      pivot.set(0, 0, hoofZ); swing(b.body, pivot, X, 0.035 * u);
      turn(b.front, X, 0.6 * u); turn(b.neck, X, 1.15 * u); turn(b.head, X, (n - 0.75) * u); turn(b.head, Y, Math.sin(t * 3.4) * 0.12 * u);
    } },
    tip: { time: 1.1, hit: 0.7, run(t, k) {        /* falling, for a model with no clip for it */
      const a = Math.min(1, t / 0.9) ** 2 * 1.5 * k; holdFeet();
      pivot.set(rest.fr ? rest.fr.x : -0.25, 0, 0); swing(b.body, pivot, Z, a); turn(b.neck, X, 0.5 * a); putFeet();
    } },
  };

  function begin(kind, made, o = {}) {
    if (S.act) { S.from = every.map(o => ({ o, p: o.position.clone(), q: o.quaternion.clone() })); S.fromT = 0; finish(S.act); }
    let ok, hitOk;
    const a = { kind, made, t: 0, time: made.time / (o.rate || 1), rate: o.rate || 1, hitAt: made.hit, w: 1, end: o.end };
    a.h = { done: new Promise(r => { ok = r; }), hit: new Promise(r => { hitOk = r; }), time: a.time, hitAt: a.hitAt };
    a.ok = ok; a.hitOk = hitOk;
    S.act = a;
    return a.h;
  }
  function finish(a) { a.hitOk(); a.ok(); if (S.act === a) S.act = null; if (a.end) a.end(); }
  const viaClip = (k, hit) => ({ time: extraA[k].getClip().duration, hit, clip: extraA[k], run() {} });
  const nothing = () => ({ done: Promise.resolve(), hit: Promise.resolve(), time: 0, hitAt: 0 });

  const B = {
    root, model: inner, bones: byKey, saddle, withers, bit, past, mouth, hang, info, state: S,
    height: box.max.y, length: box.max.z - box.min.z, back: sit.y, middle: (box.max.z + box.min.z) / 2, strides: G.map(g => g.own), limits,
    get busy() { return !!S.act; },
    get down() { return S.down; },
    get tilt() { return S.tilt; },
    move(speed) { S.speed = Math.max(0, Number(speed) || 0); },
    look(p) { S.look = p ? V(p.x ?? p[0] ?? 0, p.y ?? p[1] ?? 0, p.z ?? p[2] ?? 0) : null; },
    act(kind, o = {}) {
      if (kind === "fall" || kind === "down") {
        if (S.down) return nothing();
        S.down = true;
        const len = fallA ? fallA.getClip().duration : MADE.tip.time;
        return begin("fall", { time: len, hit: 0.7, run() {} });
      }
      if (kind === "rise") {
        if (!S.down) return nothing();
        const len = (fallA ? fallA.getClip().duration : MADE.tip.time) * 1.5;
        return begin("rise", { time: len, hit: 0.7, run() {} }, { end: () => { S.down = false; } });
      }
      if (S.down) return nothing();
      if (kind === "eat") return begin("eat", extraA.eat ? viaClip("eat", 0.4) : MADE.eat);
      if (kind === "hurt") return begin("hurt", extraA.hurt ? viaClip("hurt", 0.1) : MADE.hurt);
      /* a bolting animal rears, quicker; the caller then sends it off with move() */
      if (kind === "bolt") return begin("bolt", extraA.rear ? viaClip("rear", 0.3) : MADE.rear, { rate: 1.35 });
      return begin("rear", extraA.rear ? viaClip("rear", 0.3) : MADE.rear);
    },
    /* puts it down or up at once, for an animal that is found that way */
    setDown(on) { if (S.act) finish(S.act); S.down = !!on; S.fall = on ? 1 : 0; },
    update(dt) {
      dt = Math.min(0.1, Math.max(0, dt || 0));
      S.t += dt; S.tilt = 0;
      S.pace += (S.speed - S.pace) * (1 - Math.exp(-dt * 7));
      const v = S.down ? 0 : S.speed <= 0.05 ? 0 : Math.max(0.05, S.pace), on = v <= limits[0] ? 0 : v < limits[1] ? 1 : v < limits[2] ? 2 : 3;
      let sum = 0;
      G.forEach((g, i) => { g.w += Math.max(-dt / 0.35, Math.min(dt / 0.35, (i === on ? 1 : 0) - g.w)); sum += g.w; });
      const act = S.act;
      if (act) { act.t += dt; if (act.t >= act.time * act.hitAt) act.hitOk(); }
      const at = act ? Math.min(act.t, act.time) * act.rate : 0;
      const len = fallA ? fallA.getClip().duration : MADE.tip.time;
      if (act && act.kind === "fall") S.fall = Math.min(1, act.t / act.time); else if (act && act.kind === "rise") S.fall = Math.max(0, 1 - smooth(act.t / act.time)); else S.fall = S.down ? 1 : 0;
      const flat = fallA && S.fall > 0 ? smooth(S.fall * len / 0.18) : 0, own = act && act.made.clip ? Math.min(smooth(act.t / 0.2), smooth((act.time - act.t) / 0.25)) : 0;

      for (const k of kept) { k.o.position.copy(k.p); k.o.quaternion.copy(k.q); }
      G.forEach((g, i) => { if (!g.a) return; g.a.setEffectiveWeight(g.w / (sum || 1) * (1 - flat) * (1 - own)); g.a.timeScale = i === 0 ? (g.still ? 0 : 1) : Math.max(0.35, Math.min(5.5, Math.max(v, limits[0]) / g.own / flowAt(g))); });
      if (fallA) { fallA.setEffectiveWeight(flat); fallA.paused = true; fallA.time = Math.min(len * 0.9999, S.fall * len); }
      for (const k in extraA) { const mine = act && act.made.clip === extraA[k]; extraA[k].setEffectiveWeight(mine ? own : 0); extraA[k].paused = true; if (mine) extraA[k].time = Math.min(at, extraA[k].getClip().duration * 0.9999); }
      mixer.update(dt);
      for (const k of kept) { k.p.copy(k.o.position); k.q.copy(k.o.quaternion); }

      /* the made trot bounces */
      const g2 = G[2];
      if (g2.bounce && g2.w > 0.01 && b.body) { const u = g2.a.time / g2.c.duration * Math.PI * 4; pivot.set(0, 0, 0); swing(b.body, pivot, X, Math.sin(u) * 0.012 * g2.w, tv2.set(0, Math.cos(u) * 0.028 * g2.w, 0)); }
      if (act && !act.made.clip) act.made.run(at, 1);
      if (!fallA && S.fall > 0) MADE.tip.run(S.fall * MADE.tip.time, 1);
      this.turnHead(dt);
      if (S.from) {
        S.fromT += dt;
        const u = smooth(S.fromT / 0.22);
        if (u >= 1) S.from = null; else for (const k of S.from) { k.o.position.lerp(k.p, 1 - u); k.o.quaternion.slerp(k.q, 1 - u); }
      }
      if (act && (act.kind === "rear" || act.kind === "bolt")) { const e = matOf(seatBone, tm).elements, r = seatRest; const uy = e[1] * r.x + e[5] * r.y + e[9] * r.z, uz = e[2] * r.x + e[6] * r.y + e[10] * r.z; S.tilt = Math.max(0, Math.atan2(-uz, uy)); }
      if (act && act.t >= act.time) finish(act);
    },
    turnHead(dt) {
      let yaw = 0, pitch = 0;
      if (S.look && b.head && !S.down) {
        root.updateWorldMatrix(true, false);
        rootInv.copy(root.matrixWorld).invert();
        const p = tv.copy(S.look).applyMatrix4(rootInv), h = spotOf(b.neck || b.head, V());
        yaw = Math.atan2(p.x - h.x, p.z - h.z); pitch = -Math.atan2(p.y - h.y - 0.3, Math.hypot(p.x - h.x, p.z - h.z));
        if (Math.abs(yaw) > 2.4) yaw = pitch = 0;
        yaw = Math.max(-1.1, Math.min(1.1, yaw)); pitch = Math.max(-0.35, Math.min(0.6, pitch));
      } else if (!S.down && S.speed < 0.05) yaw = Math.max(0, Math.sin(S.t * 0.31) - 0.75) * 1.6 * Math.sign(Math.sin(S.t * 0.17));   /* now and then it looks about */
      const k = 1 - Math.exp(-dt * 4), busy = S.act && S.act.kind !== "fall" ? 0.3 : 1;
      S.yaw += (yaw * busy - S.yaw) * k; S.pitch += (pitch * busy - S.pitch) * k;
      turn(b.neck, Y, S.yaw * 0.6); turn(b.head, Y, S.yaw * 0.4); turn(b.neck, X, S.pitch * 0.5); turn(b.head, X, S.pitch * 0.5);
    },
    dispose() { mixer.stopAllAction(); mixer.uncacheRoot(inner); root.removeFromParent(); },
  };
  /* the bone under the rider, and which way is up for it when the animal stands */
  const seatBone = byKey.torso || b.body || every[0], seatRest = Y.clone().applyMatrix4(new THREE.Matrix4().extractRotation(matOf(seatBone, new THREE.Matrix4())).invert());
  mixer.update(0);
  for (const k of kept) { k.p.copy(k.o.position); k.q.copy(k.o.quaternion); }
  B.update(0);
  return B;
}

/* A strap that hangs between two points: reins, traces, a lead. */
export function createRein(material, thick = 0.009, parts = 18) {
  const g = new THREE.BufferGeometry(), n = (parts + 1) * 4;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), I = [];
  for (let i = 0; i < parts; i++) for (let k = 0; k < 4; k++) { const a = i * 4 + k, c = i * 4 + (k + 1) % 4; I.push(a, c, a + 4, c, c + 4, a + 4); }
  g.setAttribute("position", new THREE.BufferAttribute(P, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(N, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  g.setIndex(I);
  const mesh = new THREE.Mesh(g, material || new THREE.MeshStandardNodeMaterial({ color: "#3a2419", roughness: 0.7, side: THREE.DoubleSide }));
  mesh.frustumCulled = false; mesh.castShadow = true;
  const p = V(), side = V(), dir = V(), over = V(), line = Array.from({ length: parts + 1 }, () => V());
  const hung = (out, a, c, u, sag) => { out.lerpVectors(a, c, u); out.y -= 4 * u * (1 - u) * sag; };
  return { mesh, set(a, c, sag = 0.12, via = null) {
    const m = via ? Math.max(3, Math.min(parts - 3, Math.round(parts * a.distanceTo(via) / (a.distanceTo(via) + via.distanceTo(c) || 1)))) : parts;
    for (let i = 0; i <= parts; i++) { if (i <= m) hung(line[i], a, via || c, i / m, sag); else hung(line[i], via, c, (i - m) / (parts - m), sag * 0.15); }
    for (let i = 0; i <= parts; i++) {
      p.copy(line[i]); dir.subVectors(line[Math.min(parts, i + 1)], line[Math.max(0, i - 1)]);
      side.crossVectors(dir, Y);
      if (side.lengthSq() < 1e-10) side.set(1, 0, 0);
      side.normalize(); over.crossVectors(dir, side).normalize();
      for (let k = 0; k < 4; k++) {
        const s = k === 0 ? 1 : k === 2 ? -1 : 0, o = k === 1 ? 1 : k === 3 ? -1 : 0, j = (i * 4 + k) * 3;
        N[j] = side.x * s + over.x * o; N[j + 1] = side.y * s + over.y * o; N[j + 2] = side.z * s + over.z * o;
        P[j] = p.x + N[j] * thick; P[j + 1] = p.y + N[j + 1] * thick; P[j + 2] = p.z + N[j + 2] * thick;
      }
    }
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
  } };
}
