/* Carriages, wagons, carts and animals on the Fight tab's 3D map, the people on
   them, and everybody's jumps.  figs.js makes one of these and calls:

     people(c)        a new state of the map: models in place of the map's own
                      plain shapes (rigShape in map3d.js), once they are loaded
     before(dt, S)    before the people move: wheels, pole, animals, wrecks
     seat(P)          where a rider sits: { x, y, z, yaw, pitch, free } or null
     carry(P, dt, S)  puts a rider on the seat, or somebody in the air on the way
     after(dt, S)     when everybody stands: the reins and traces
     more             the moves that travel: climb, off, jump, and hitch, reins, bolt

   Everything here is in the map's units (one space is 1), the models are in
   metres and scaled by METRE.                                                */

import * as THREE from "../vendor/three.webgpu.js";
import { createBeast, createRein } from "../engine/beasts.js";
import { dress, colorSet } from "../engine/materials.js";

const COAT = { horse: ["#7b4a2a", "#5f3820", "#a9825c", "#3b322e", "#8f8a84"], ox: ["#8a6a4a", "#7d4627", "#a08a70"] };        /* map3d.js has the same, so nobody's horse changes colour */
const SEATS = new Set(["drive", "saddle", "behind"]);
const smooth = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u);

/* WebGL 2 only.  When paints are made ahead (wrapper.ready), three.js asks before every picture whether each program
   is finished, and never stops asking for one that is thrown away meanwhile, as happens when a figure gives way to a
   finer one: the wait never ends and the console fills with warnings.  So a program that is still being asked for is
   thrown away only once it is finished, and is then not set up any more. */
const patient = new WeakSet();
export function letFinish(renderer) {
  const B = renderer && renderer.backend;
  if (!B || patient.has(B)) return;
  if (B.isWebGPUBackend) { patient.add(B); return; }
  if (!B.parallel || !B.createRenderPipeline || !B.destroyPipeline || !B._completeCompile) return;      /* not started yet, or it does not work ahead */
  patient.add(B);
  const make = B.createRenderPipeline, end = B.destroyPipeline, finish = B._completeCompile, open = new Map(), dropped = new WeakSet();
  B.createRenderPipeline = function (object, promises) {
    const n = promises ? promises.length : 0, p = object.pipeline;
    make.call(this, object, promises);
    if (promises && promises.length > n) { const w = promises[promises.length - 1]; open.set(p, w); w.then(() => open.delete(p)); }
  };
  B._completeCompile = function (object, p) { if (!dropped.has(p)) finish.call(this, object, p); };
  B.destroyPipeline = function (p) {
    const w = open.get(p);
    if (!w) return end.call(this, p);
    if (!dropped.has(p)) { dropped.add(p); w.then(() => end.call(this, p)); }
  };
}

export function createRigs(boot, api) {
  const { METRE, near, clamp, mix, play, after } = api.inside;
  const rigs = new Map();              /* token id -> what stands for it */
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), q1 = new THREE.Quaternion(), e1 = new THREE.Euler(0, 0, 0, "YXZ");
  let strap = null, S = null;

  /* ---------- models in place of the plain shapes ---------- */
  function make(id) {
    const R = { id, t: null, x: null, g: null, holder: new THREE.Group(), tilt: new THREE.Group(), ready: false, wants: false, look: "", B: null, model: null, parts: {}, info: null,
      v: 0, last: null, way: undefined, pole: 0, broke: 0, wreck: null, jolt: 0, lines: [], due: 0, gear: [], down: false, seats: {} };
    R.holder.name = "rig"; R.holder.rotation.order = "YXZ"; R.holder.add(R.tilt);
    rigs.set(id, R);
    return R;
  }
  function empty(R) {
    R.lines.splice(0).forEach(drop); R.gear = [];
    if (R.B) { R.B.dispose(); R.B.root.traverse(o => { if (o.isMesh) o.dispatchEvent({ type: "dispose" }); if (o.isSkinnedMesh) o.skeleton.dispose(); }); }
    if (R.model) R.model.traverse(o => { if (o.isMesh) o.dispatchEvent({ type: "dispose" }); });
    R.tilt.clear(); R.B = R.model = null; R.parts = {}; R.ready = false; R.wreck = null;
  }
  const drop = r => { r.mesh.removeFromParent(); r.mesh.geometry.dispose(); };
  const lookOf = t => [t.rig.k, t.rig.look, t.rig.war ? 1 : 0, t.rig.on ? 1 : 0, t.tone, t.col].join("|");

  async function load(R) {
    if (R.wants) return;
    R.wants = true;
    const t = R.t, look = lookOf(t);
    try {
      const { loader, cat } = await api.models(), g = t.rig;
      if (g.k === "animal") {
        const info = Object.values(cat.beasts || {}).find(b => b.look === (g.look || "horse"));
        if (!info) { R.none = look; R.wants = false; return; }
        const model = await loader.model(info.id, 1), pack = {};
        for (const k of [g.on ? "tack_collar" : "tack_saddle", g.war ? "tack_barding" : ""]) if (k && info.tack && info.tack[k]) pack[k] = await loader.model(k, 1);
        if (rigs.get(R.id) !== R) return;
        empty(R);
        const B = R.B = createBeast(model, info), T0 = COAT[info.look] || COAT.horse;
        const coat = C().A.col(t.tone, T0[[...t.id].reduce((n, x) => n + x.charCodeAt(0), 0) % T0.length]);
        dress(B.model, colorSet({ ...info.colors, cloth1: coat }));
        for (const k in pack) for (const part of info.tack[k]) {
          let it = part.node ? pack[k].scene.getObjectByName(part.node) : pack[k].scene;
          if (!it) continue;
          it = it.clone(true); it.position.set(0, 0, 0);
          dress(it, colorSet((cat.tack && cat.tack[k] && cat.tack[k].colors) || { cloth1: "#6a2320", cloth2: "#22315c" }));
          it.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
          const at = new THREE.Group(); at.add(it); B.hang(at, part.bone, part.at); at.scale.setScalar(part.scale || 1);
          if (k === "tack_collar") { R.parts.trace_l = at.getObjectByName("trace_l"); R.parts.trace_r = at.getObjectByName("trace_r"); }
        }
        const s = info.saddle || [0, B.back, 0];
        R.seats.behind = B.hang(new THREE.Group(), "body", [0, s[1] + 0.02, s[2] - 0.5]);
        R.seats.saddle = B.saddle;
        B.root.scale.setScalar(METRE);
        if (g.down) { B.setDown(true); R.down = true; }
        R.tilt.add(B.root); R.high = info.height || 1.9;
      } else {
        const info = cat.rigs && Object.values(cat.rigs).find(r => r.kind === g.k);
        if (!info) { R.none = look; R.wants = false; return; }
        const model = await loader.model(info.id, 1);
        if (rigs.get(R.id) !== R) return;
        empty(R);
        const M = R.model = model.scene.clone(true);
        dress(M, colorSet({ ...info.colors, ...(t.col ? { cloth1: C().A.col(t.col, info.colors.cloth1) } : {}) }));
        M.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; if (o.name) R.parts[o.name] = o; });
        M.scale.setScalar(METRE);
        R.tilt.add(M); R.info = info; R.high = info.top || 1.5;
        R.broke = g.broke ? 1 : 0;
        if (g.broke) wheelOff(R);
      }
      letFinish(boot.wrapper.r);
      /* a carriage comes after 4 s at the latest, ready or not */
      await Promise.race([boot.wrapper.ready(R.holder).catch(() => {}), new Promise(ok => setTimeout(ok, 4000))]);
      if (rigs.get(R.id) !== R) return;
      R.look = look; R.ready = true;
      place(R);
      for (const P of api.list.values()) if (P.seat && P.seat.R === R) raise(P);
      if (window.BH3D) window.BH3D.wake(300);
    } catch (e) { R.none = look; console.warn("The model for " + (t.name || "a carriage") + " could not be made, so the plain shape stays.", e); }
    R.wants = false;
    if (R.t && R.look !== lookOf(R.t) && R.none !== lookOf(R.t)) load(R);
  }
  const C = () => api.inside.C;

  function people(c) {
    for (const [id, x] of c.minis) {
      if (!x.t.rig) continue;
      const R = rigs.get(id) || make(id);
      R.t = x.t; R.x = x;
      if (R.g !== x.g) { R.g = x.g; x.g.add(R.holder); R.last = null; }
      const look = lookOf(x.t);
      if (R.look !== look && R.none !== look) load(R);
      place(R);
    }
    for (const R of [...rigs.values()]) if (!c.minis.has(R.id) || !c.minis.get(R.id).t.rig) { rigs.delete(R.id); empty(R); R.holder.removeFromParent(); }
    /* where everyone sits: the page says how far from the middle, the model says how high */
    for (const [id, x] of c.minis) {
      const t = x.t, P = api.list.get(id);
      if (!P) continue;
      const on = t.ride && c.minis.get(t.ride.on), R = t.ride && rigs.get(t.ride.on);
      P.stays = !!t.ride && P.rode === t.ride.on; P.rode = t.ride ? t.ride.on : "";
      P.seat = null; P.holder.visible = true;
      if (!on || !on.t.rig) continue;
      const a = api.inside.headingOf(on.t.face || 0), p = t.xy || [0, 0], q = on.t.xy || p, u = 1 / c.A.w, dx = (p[0] - q[0]) * u, dz = (p[1] - q[1]) * u;
      P.seat = { R: R || null, on: on, kind: t.ride.seat, x: dx * Math.cos(a) - dz * Math.sin(a), z: dx * Math.sin(a) + dz * Math.cos(a), up: x.up };
      raise(P);
    }
  }
  /* the map's own part of a rider (base, name) at the height of the model's seat */
  function raise(P) {
    const s = P.seat, R = s && s.R, x = P.x;
    if (!R || !R.ready) return;
    const h = heightOf(R, s.kind);
    if (h != null) x.up = h * METRE;
    if (s.kind === "in") { x.body.visible = false; P.holder.visible = false; x.tall = (R.high + 0.15) * METRE; }
  }
  /* a wagon's cover comes off while somebody is in its bed, or nobody could see them */
  function cover(R) {
    const c = R.parts.canvas;
    if (c) c.visible = ![...api.list.values()].some(P => P.t && P.t.ride && P.t.ride.on === R.id && P.t.ride.seat === "top");
  }
  function heightOf(R, seat) {
    if (R.B) return R.B.back;
    return seat === "drive" ? R.info.seat : seat === "in" ? 0.6 : R.info.top;
  }
  function place(R) {
    if (!R.ready || !R.x) return;
    cover(R);
    R.x.body.visible = false;
    R.x.tall = (R.high || 1.5) * METRE;
  }

  /* ---------- a wreck: tipped to one corner, and that wheel beside it ---------- */
  function wheelOff(R) {
    const w = R.parts.wheel_fr || R.parts.wheel_r;
    if (!w || R.wreck) return;
    R.wreck = { wheel: w, home: w.parent, from: w.position.clone(), turn: w.quaternion.clone() };
    R.holder.updateWorldMatrix(true, true);
    R.holder.attach(w);
    R.wreck.start = w.position.clone(); R.wreck.q0 = w.quaternion.clone();
    R.wreck.end = new THREE.Vector3(w.position.x - 0.5, 0.06 * METRE, w.position.z + 0.35);
    R.wreck.q1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.06, 0.7, Math.PI / 2 + 0.05, "YXZ"));
  }
  function wheelOn(R) {
    if (!R.wreck) return;
    const w = R.wreck.wheel;
    R.wreck.home.add(w); w.position.copy(R.wreck.from); w.quaternion.copy(R.wreck.turn); w.scale.setScalar(1);
    R.wreck = null;
  }

  /* ---------- before every picture ---------- */
  function before(dt, s) {
    S = s;
    let live = 0;
    for (const R of rigs.values()) {
      const x = R.x, t = R.t;
      if (!R.ready || !x || !x.p || !x.g.visible) continue;
      const p = x.p, far = R.last ? Math.hypot(p.x - R.last.x, p.z - R.last.z) : 0, v = dt > 0 && far < 2 ? far / dt : 0;
      const ahead = R.last ? (p.x - R.last.x) * Math.sin(x.yaw) + (p.z - R.last.z) * Math.cos(x.yaw) : 0;
      R.v += ((v < 0.02 ? 0 : v) - R.v) * (1 - Math.exp(-dt * 12)); if (R.v < 0.02) R.v = 0;
      R.last = { x: p.x, z: p.z };
      if (t.way && t.way.id !== R.way) { if (R.way !== undefined && x.run && /drive|gallop/.test(t.way.how)) flick(R); R.way = t.way.id; }
      R.holder.rotation.y = x.yaw;
      let busy = R.v > 0;
      if (R.B) {
        /* a jump with a rider: the animal stretches along its arc */
        const run = x.run, air = run && run.hop ? clamp(((performance.now() - run.t) / run.ms - 1 + run.hop) / run.hop, 0, 1) : 0;
        R.holder.rotation.x = air > 0 && air < 1 ? -Math.cos(air * Math.PI) * 0.32 : 0;
        R.B.move(R.v / METRE);
        const P = api.list.get(R.id), wait = P && (P.queue.length || P.cur) && [P.cur, ...P.queue].some(q => q && q.k === "await");
        if (!!t.rig.down !== R.down && !wait) { R.down = !!t.rig.down; R.B.act(R.down ? "fall" : "rise"); }
        busy = busy || R.B.busy;
        R.due += dt;
        if (api.seen(x)) { const d = v1.set(p.x, p.y, p.z).distanceTo(s.cam.position), every = d > 34 ? 3 : d > 20 ? 2 : 1; if ((R.nth = (R.nth || 0) + 1) % every === 0) { R.B.update(Math.min(0.1, R.due)); R.due = 0; s.drew++; } live = Math.max(live, 1); }
      } else {
        const turn = (w, r) => { if (w && !(R.wreck && R.wreck.wheel === w)) w.rotation.x += ahead / METRE / r; }, W = R.parts, r = R.info.wheel, f = R.info.wheel_front || r;
        turn(W.wheel_fl, f); turn(W.wheel_fr, f); turn(W.wheel_bl, r); turn(W.wheel_br, r); turn(W.wheel_l, r); turn(W.wheel_r, r);
        /* the pole points at the animals, and lies on the ground without any */
        if (W.pole) {
          const team = (t.rig.team || []).map(i => s.minis.get(i)).filter(q => q && q.p);
          let to = 0;
          if (team.length) { const mx = team.reduce((n, q) => n + q.p.x, 0) / team.length - p.x, mz = team.reduce((n, q) => n + q.p.z, 0) / team.length - p.z, lx = mx * Math.cos(x.yaw) - mz * Math.sin(x.yaw), lz = mx * Math.sin(x.yaw) + mz * Math.cos(x.yaw); to = clamp(Math.atan2(lx, lz - W.pole.position.z * METRE), -1.1, 1.1); }
          R.pole = mix(R.pole, to, 1 - Math.exp(-dt * 10));
          R.dip = mix(R.dip == null ? (team.length ? 0 : 1) : R.dip, team.length ? 0 : 1, 1 - Math.exp(-dt * 6));
          W.pole.rotation.set(R.dip * 0.2, R.pole, 0, "YXZ");
        }
        /* the road shakes it a little */
        R.road = (R.road || 0) + far * 5.1; R.jolt *= Math.exp(-dt * 4);
        if (t.rig.broke && !R.wreck) { wheelOff(R); R.jolt = 0.6; } else if (!t.rig.broke && R.wreck) wheelOn(R);
        const was = R.broke; R.broke = clamp(R.broke + (t.rig.broke ? dt / 0.55 : -dt / 0.4), 0, 1);
        const u = R.broke * R.broke * (1 + 0.25 * Math.sin(R.broke * Math.PI)), sway = Math.min(1, R.v / 4) * 0.012;
        R.tilt.rotation.set(0.1 * u + Math.sin(R.road * 1.3) * sway, 0, 0.27 * u + Math.sin(R.road) * sway + R.jolt * Math.sin(clockOf() * 31) * 0.05);
        R.tilt.position.y = -0.02 * u;
        if (R.wreck) { const k = smooth(R.broke), w = R.wreck; w.wheel.position.lerpVectors(w.start, w.end, k); w.wheel.position.y += Math.sin(k * Math.PI) * 0.25; w.wheel.quaternion.slerpQuaternions(w.q0, w.q1, k); }
        busy = busy || was !== R.broke || R.jolt > 0.02 || Math.abs(R.dip - (((t.rig.team || []).length) ? 0 : 1)) > 0.02;
      }
      if (busy) live = 2;
    }
    return live;
  }
  const clockOf = () => api.inside.now();
  function flick(R) {
    for (const P of api.list.values()) if (P.F && P.t && P.t.ride && P.t.ride.on === R.id && P.t.ride.seat === "drive" && !P.cur && !P.queue.length) { play(P, "reins", { how: "flick" }); return; }
  }

  /* ---------- riders ---------- */
  function seat(P) {
    const s = P.seat;
    if (!s) return null;
    const R = s.R && s.R.ready ? s.R : null, x = s.on, out = { free: !SEATS.has(s.kind), yaw: x.yaw, pitch: 0, x: 0, y: 0, z: 0 };
    if (R) {
      R.holder.position.set(0, 0, 0); R.g.updateMatrixWorld(true);
      if (R.B) { const o = R.seats[s.kind] || R.seats.saddle; v1.setFromMatrixPosition(o.matrixWorld); out.pitch = R.B.tilt * 0.6 + R.holder.rotation.x * 0.6; }
      else {
        const o = s.kind === "drive" ? R.parts.seat_drive : null, y = o ? o.position.y : heightOf(R, s.kind), z = o ? o.position.z : s.z / METRE;
        v1.set(s.x, y * METRE, z * METRE); R.tilt.localToWorld(v1);
      }
      out.x = v1.x; out.y = v1.y; out.z = v1.z;
    } else {
      const g = x.g.position, c = Math.cos(x.yaw), n = Math.sin(x.yaw);
      out.x = g.x + s.x * c + s.z * n; out.z = g.z - s.x * n + s.z * c; out.y = g.y + (s.up || 0);
    }
    return out;
  }
  /* where somebody will stand when the map has moved them */
  function goal(P) {
    const s = seat(P);
    if (s) return s;
    const q = C().at3(P.x.at);
    return { x: q.x + P.x.off.x, y: q.y + 0.012 + api.inside.FOOT, z: q.z + P.x.off.z, yaw: null, free: true };
  }

  function carry(P) {
    const x = P.x, at = P.at || null, T = P.travel;
    let put = null;
    if (T) {
      const u = clamp(P.cur === T.it ? T.it.t / T.it.time : 1, 0, 1), w = T.h.path(u), to = T.to();
      const f = T.back ? w.f * T.back * (1 - smooth((u - T.h.land) / (1 - T.h.land || 1))) : w.f;
      put = { x: mix(T.from.x, to.x, f), y: T.from.y + w.y * METRE, z: mix(T.from.z, to.z, f), yaw: to.yaw == null ? P.yaw : T.yaw + near(to.yaw - T.yaw) * w.turn, pitch: 0 };
      if (to.yaw != null) P.yaw = put.yaw;
      if (u >= 1 || P.cur !== T.it) P.travel = null;
    } else if (P.pin) put = { ...P.pin, pitch: 0 };
    else if (at) put = { x: at.x, y: at.y, z: at.z, yaw: P.yaw, pitch: at.pitch };
    x.body.visible = !(put && (T || P.pin || !at.free)) && !(P.t.ride && P.t.ride.seat === "in");
    if (put) {
      const g = x.g.position, k = x.size || 1;
      P.holder.position.set((put.x - g.x) / k, (put.y - g.y) / k, (put.z - g.z) / k);
      P.holder.rotation.set(put.pitch || 0, put.yaw, 0);
    }
    P.world = { x: x.g.position.x + P.holder.position.x * (x.size || 1), y: x.g.position.y + P.holder.position.y * (x.size || 1), z: x.g.position.z + P.holder.position.z * (x.size || 1), yaw: P.yaw };
    return !!(T || P.pin);
  }

  /* ---------- moves that travel ---------- */
  const TRAVEL = new Set(["climb", "off", "jump"]);
  /* The page moves them at once; they stay where they are until it is their turn. */
  function hold(P, it) {
    if (!P.F || !TRAVEL.has(it.k) || !P.world) return;
    if (it.k === "jump" && P.stays) { it.stays = true; return; }                       /* the animal jumps, and its rider with it */
    if (it.k === "jump" && P.x.run && P.x.run.hop < 1) return;                     /* they run up to it first */
    P.pin = { ...P.world };
  }
  function travel(P, it, h, o = {}) {
    const from = P.pin || P.world || { x: P.x.p.x, y: P.x.p.y, z: P.x.p.z };
    P.pin = null; P.own = null;
    P.travel = { it, h, from: { x: from.x, y: from.y, z: from.z }, to: o.to || (() => goal(P)), yaw: P.yaw || 0, back: o.back || 0 };
    return { time: h.time, hit: h.time * (h.hitAt || 0), h };
  }
  const flat = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);
  const more = {
    climb(P, it) {
      if (!P.F) return { time: 0.3, hit: 0.1 };
      const from = P.pin || P.world, to = goal(P), kind = it.e.seat || (P.t.ride && P.t.ride.seat) || "top", up = (to.y - from.y) / METRE;
      P.stance = api.stanceOf(P);
      const s = P.seat, x = s && s.on, side = x && (from.x - x.g.position.x) * Math.cos(x.yaw) - (from.z - x.g.position.z) * Math.sin(x.yaw) < 0 ? "r" : "l";
      if (up < 0.25 || kind === "in") { const h = P.A.act("jump", { how: "over", dist: flat(from, to) / METRE, up, now: true }); P.A.stance(P.stance); return h.path ? travel(P, it, h) : { time: 0.4, hit: 0.2 }; }
      const h = P.A.act("climb", { seat: kind, up, dist: flat(from, to) / METRE, side, now: true });
      return h.path ? travel(P, it, h) : { time: h.time, hit: 0 };
    },
    off(P, it) {
      if (!P.F) return { time: 0.3, hit: 0.1 };
      const from = P.pin || P.world, to = goal(P), up = Math.max(0.2, (from.y - to.y) / METRE), was = P.stance, how = it.e.how || "climb";
      const dir = Math.atan2(to.x - from.x, to.z - from.z), side = near(dir - (P.yaw || 0)) < 0 ? "r" : "l";
      const h = P.A.act("off", { how, seat: SEATS.has(was) ? was : "top", up, dist: flat(from, to) / METRE, side, now: true });
      P.stance = "stand";
      if (!h.path) return { time: h.time, hit: 0 };
      const end = how === "climb" ? dir + Math.PI : dir;
      return travel(P, it, h, { to: () => ({ ...goal(P), yaw: end }) });
    },
    jump(P, it) {
      if (!P.F) return { time: 0.4, hit: 0.2 };
      if (it.stays) return { time: 0, hit: 0 };
      const e = it.e, from = P.pin || P.world, u = 1 / C().A.w, bad = e.res === "fall", rides = SEATS.has(P.stance) || P.stance === "top";
      let to = goal(P);
      if (bad && Array.isArray(e.to)) to = { x: e.to[0] * u, y: from.y, z: e.to[1] * u };
      const dist = flat(from, to) / METRE, up = (to.y - from.y) / METRE, dir = dist > 0.1 ? Math.atan2(to.x - from.x, to.z - from.z) : P.yaw;
      P.yaw = dir; P.own = dir;
      if (bad) {
        const h = P.A.act("jump", { how: "over", dist: 0.5, up: 0, res: "fall", now: true });
        P.stance = "lie"; P.A.stance("lie", { now: true });
        return h.path ? travel(P, it, h, { to: () => ({ ...to, yaw: dir }), back: Math.min(1, 0.5 / Math.max(0.5, dist)) }) : { time: h.time, hit: 0 };
      }
      /* they catch the edge: down past it first, then up over it */
      if (e.res === "edge" && up < 1.2 && dist > 1) {
        const low = 1.35, short = 0.42 / dist, brink = { x: mix(to.x, from.x, short), y: to.y - low * METRE, z: mix(to.z, from.z, short), yaw: dir };
        const h = P.A.act("jump", { how: "across", dist: dist * (1 - short), up: up - low, now: true });
        P.stance = "stand";
        const first = travel(P, it, h, { to: () => brink });
        first.time = h.time * h.land;
        P.travel.h = { ...h, land: h.land, path: w => h.path(w * h.land) };
        it.then = () => { const h2 = P.A.act("jump", { how: "up", dist: 0.42 * 1, up: low, now: true }); P.pin = { ...brink }; const r = travel(P, it, h2, { to: () => ({ ...goal(P), yaw: dir }) }); P.travel.from = brink; return r; };
        return first;
      }
      const how = rides ? "" : e.how || "over";
      const h = P.A.act("jump", { how: how === "over" && dist > 2.6 ? "across" : how || undefined, dist, up, now: true });
      P.stance = P.t.ride ? P.stance : "stand";
      if (P.t.ride) { P.stance = api.stanceOf(P); after(h.time * 0.9, () => { if (P.A) P.A.stance(P.stance, { now: true }); }); }
      return h.path ? travel(P, it, h, { to: () => ({ ...goal(P), yaw: dir }) }) : { time: h.time, hit: 0 };
    },
    hitch: P => play(P, "hitch", {}),
    reins: (P, it) => play(P, "reins", { how: it.e.how }),
    bolt: P => play(P, "bolt", {}),
    wreck: P => { const R = rigs.get(P.id); if (R) R.jolt = 1; return { time: 0, hit: 0 }; },
  };

  /* what an animal or a carriage does about being hit */
  function answer(P, kind) {
    const R = rigs.get(P.id);
    if (!R || !R.ready) return { time: 0.3, hit: 0.1, h: null };
    if (!R.B) { if (kind === "hurt") R.jolt = 1; return { time: 0.3, hit: 0.1, h: null }; }
    if (kind !== "hurt" && kind !== "bolt") return { time: 0.3, hit: 0.1, h: null };
    const h = R.B.act(kind);
    return { time: h.time, hit: h.time * h.hitAt, h };
  }

  /* ---------- reins and traces ---------- */
  const spot = (o, out) => out.setFromMatrixPosition(o.matrixWorld);
  function after2() {
    strap = strap || new THREE.MeshStandardNodeMaterial({ color: "#3a2419", roughness: 0.7, side: THREE.DoubleSide });
    for (const R of rigs.values()) {
      const want = [];
      if (R.ready && R.x && R.x.g.visible) {
        if (R.B) {                                                                  /* somebody in the saddle holds the reins */
          if (!R.t.rig.on && !R.down) for (const P of api.list.values()) if (P.F && P.at && !P.travel && !P.pin && P.t.ride && P.t.ride.on === R.id && P.t.ride.seat === "saddle") for (const h of ["l", "r"]) want.push([P.F.bones["hand_" + h], R.B.mouth[h], 0.06, R.B.past[h]]);
        } else {
          let D = null;
          for (const P of api.list.values()) if (P.F && P.at && !P.travel && !P.pin && P.t.ride && P.t.ride.on === R.id && P.t.ride.seat === "drive" && (!D || (P.t.ride.i || 0) < (D.t.ride.i || 0))) D = P;
          (R.t.rig.team || []).forEach((id, i) => {
            const Q = rigs.get(id);
            if (!Q || !Q.ready || !Q.B || !Q.x.g.visible) return;
            for (const h of ["l", "r"]) want.push([D ? D.F.bones["hand_" + h] : R.parts.reins, Q.B.mouth[h], 0.22, Q.B.past[h]]);
            const bar = R.parts["trace_" + (R.parts.trace_1 ? i & 1 : 0)];
            if (bar && Q.parts.trace_l) for (const h of ["l", "r"]) want.push([bar, Q.parts["trace_" + h], 0.05, null, h === "l" ? 0.3 : -0.3]);
          });
        }
      }
      while (R.lines.length > want.length) drop(R.lines.pop());
      while (R.lines.length < want.length) { const r = createRein(strap, 0.011 * METRE, 14); r.mesh.castShadow = false; boot.scene.add(r.mesh); R.lines.push(r); }
      want.forEach(([a, b, sag, via, side], i) => {
        if (!a || !b) { R.lines[i].mesh.visible = false; return; }
        R.lines[i].mesh.visible = true;
        if (side) { v1.set(side, 0, 0); a.localToWorld(v1); } else spot(a, v1);
        R.lines[i].set(v1, spot(b, v2), sag * METRE, via ? spot(via, v3) : null);
      });
    }
  }

  function clear() { for (const R of rigs.values()) { empty(R); R.holder.removeFromParent(); if (R.x) R.x.body.visible = true; } rigs.clear(); }
  return { list: rigs, people, before, seat, carry, hold, after: after2, more, answer, clear };
}
