/* The library of moves for one skeleton.

     const lib = createLibrary(clips, rest)
     lib.has(name)      is there such a move
     lib.names          every name, made ones included ("_L" copies are not listed)
     lib.baked(name)    the move as plain numbers, for acts.js (see below)
     lib.clip(name)     the same move as a THREE.AnimationClip
     lib.stride(name)   metres a second the feet cover in a walking loop
     lib.rig            the skeleton: names, parents, rest turns and places

   Moves come from three places, all made only when first asked for:

   1. The packs' clips, cleaned: no scale, and places only for root and pelvis.
      The root stays on its spot: a lunge steps out and back, the figure does
      not wander off its square.
   2. Any name + "_L" is the mirror image of that move.  It is mirrored in the
      figure's space, left bones taking the right bones' part.
   3. Moves the packs lack, written further down as key poses (see "Made
      moves").  A key says where the hands and feet are and how the body
      leans; arms and legs are then solved to reach there, so feet stay
      planted and two hands stay on one haft.

   Baked form: { name, dur, n, q, p }: n frames, evenly spaced.  q holds four
   numbers for each bone in rig.names order, p holds root place, pelvis place. */

import * as THREE from "../vendor/three.webgpu.js";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Qn = () => new THREE.Quaternion();
const FPS = 30;

/* ---------- the skeleton ---------- */

const PARENT = { root: null, pelvis: "root", spine_01: "pelvis", spine_02: "spine_01", spine_03: "spine_02", neck_01: "spine_03", Head: "neck_01" };
for (const s of ["l", "r"]) {
  PARENT["clavicle_" + s] = "spine_03"; PARENT["upperarm_" + s] = "clavicle_" + s; PARENT["lowerarm_" + s] = "upperarm_" + s; PARENT["hand_" + s] = "lowerarm_" + s;
  for (const f of ["thumb", "index", "middle", "ring", "pinky"]) for (let i = 1; i < 4; i++) PARENT[`${f}_0${i}_${s}`] = i === 1 ? "hand_" + s : `${f}_0${i - 1}_${s}`;
  PARENT["thigh_" + s] = "pelvis"; PARENT["calf_" + s] = "thigh_" + s; PARENT["foot_" + s] = "calf_" + s; PARENT["ball_" + s] = "foot_" + s;
}
export const BONES = Object.keys(PARENT);
export const INDEX = Object.fromEntries(BONES.map((n, i) => [n, i]));
export const PARENTS = BONES.map(n => PARENT[n] == null ? -1 : INDEX[PARENT[n]]);
const NB = BONES.length;
const SWAP = BONES.map(n => INDEX[/_l$/.test(n) ? n.replace(/_l$/, "_r") : /_r$/.test(n) ? n.replace(/_r$/, "_l") : n]);
const FINGERS = { l: BONES.filter(n => /_0\d_l$/.test(n) && !/spine|neck/.test(n)).map(n => INDEX[n]), r: BONES.filter(n => /_0\d_r$/.test(n) && !/spine|neck/.test(n)).map(n => INDEX[n]) };
export { FINGERS };

function makeRig(rest) {
  const pos = [], quat = [], world = [];
  BONES.forEach((n, i) => {
    const r = rest[n];
    pos[i] = r ? V().fromArray(r.pos.toArray ? r.pos.toArray() : r.pos) : V();
    quat[i] = r ? Qn().fromArray(r.quat.toArray ? r.quat.toArray() : r.quat).normalize() : Qn();
    world[i] = PARENTS[i] < 0 ? quat[i].clone() : world[PARENTS[i]].clone().multiply(quat[i]);
  });
  const len = n => pos[INDEX[n]].length();
  return { names: BONES, pos, quat, world, arm: (len("lowerarm_l") + len("hand_l")) / 0.554, leg: (len("calf_l") + len("foot_l")) / 0.908 };
}

/* ---------- packs' clips to plain numbers ---------- */

function bakeClip(clip, rig, name) {
  const dur = Math.max(clip.duration, 1 / FPS), n = Math.max(2, Math.round(dur * FPS) + 1);
  const q = new Float32Array(n * NB * 4), p = new Float32Array(n * 6);
  for (let f = 0; f < n; f++) {
    for (let b = 0; b < NB; b++) rig.quat[b].toArray(q, (f * NB + b) * 4);
    rig.pos[0].toArray(p, f * 6); rig.pos[1].toArray(p, f * 6 + 3);
  }
  for (const t of clip.tracks) {
    const dot = t.name.lastIndexOf("."), prop = t.name.slice(dot + 1), bone = t.name.slice(0, dot).replace(/^.*[\/.]/, ""), b = INDEX[bone];
    if (b == null) continue;
    if (prop === "quaternion") {
      const at = t.createInterpolant();
      for (let f = 0; f < n; f++) { const r = at.evaluate(dur * f / (n - 1)); for (let k = 0; k < 4; k++) q[(f * NB + b) * 4 + k] = r[k]; }
    } else if (prop === "position" && b < 2) {
      const at = t.createInterpolant();
      for (let f = 0; f < n; f++) { const r = at.evaluate(dur * f / (n - 1)); for (let k = 0; k < 3; k++) p[f * 6 + b * 3 + k] = r[k]; }
    }
  }
  for (let f = 0; f < n; f++) { p[f * 6] = 0; p[f * 6 + 2] = 0; }      /* the root stays on its spot */
  return finish({ name, dur, n, q, p });
}

/* The packs aim a pistol whose barrel sits askew in the hand.  Ours runs along
   the hand, so the wrist is turned until the barrel is level in the plain aim. */
function level(rig, b, aim) {
  if (!aim.fix) {
    const W = quats(), H = INDEX.hand_r;
    worldOf(rig, aim, 0, W);
    const y = V(0, 1, 0).applyQuaternion(W[H]), r = Qn().setFromUnitVectors(y, V(0, 0, 1));
    aim.fix = W[H].clone().invert().multiply(r).multiply(W[H]);
  }
  const t = Qn(), H = INDEX.hand_r;
  for (let f = 0; f < b.n; f++) t.fromArray(b.q, (f * NB + H) * 4).multiply(aim.fix).toArray(b.q, (f * NB + H) * 4);
}

/* neighbouring frames on the same side, so blending never takes the long way */
function finish(b) {
  const { q, n } = b;
  for (let f = 0; f < n; f++) for (let i = 0; i < NB; i++) {
    const o = (f * NB + i) * 4;
    let l = Math.hypot(q[o], q[o + 1], q[o + 2], q[o + 3]) || 1;
    if (f) { const o0 = o - NB * 4; if (q[o] * q[o0] + q[o + 1] * q[o0 + 1] + q[o + 2] * q[o0 + 2] + q[o + 3] * q[o0 + 3] < 0) l = -l; }
    for (let k = 0; k < 4; k++) q[o + k] /= l;
  }
  return b;
}

/* world turns and places of one frame */
function worldOf(rig, b, f, W, P) {
  for (let i = 0; i < NB; i++) {
    const pa = PARENTS[i];
    W[i].fromArray(b.q, (f * NB + i) * 4);
    if (P) P[i].copy(i < 2 ? V().fromArray(b.p, f * 6 + i * 3) : rig.pos[i]);
    if (pa >= 0) { W[i].premultiply(W[pa]); if (P) P[i].applyQuaternion(W[pa]).add(P[pa]); }
  }
}
const quats = () => BONES.map(Qn), places = () => BONES.map(() => V());

function mirror(rig, src, name) {
  const q = new Float32Array(src.q.length), p = new Float32Array(src.p), W = quats(), M = quats(), inv = rig.world.map(w => w.clone().invert()), t = Qn();
  for (let f = 0; f < src.n; f++) {
    worldOf(rig, src, f, W);
    for (let i = 0; i < NB; i++) {
      const s = SWAP[i];
      t.copy(W[s]).multiply(inv[s]);               /* the partner's change from rest */
      t.set(t.x, -t.y, -t.z, t.w);                 /* seen in the mirror */
      M[i].copy(t).multiply(rig.world[i]);
      if (PARENTS[i] < 0) t.copy(M[i]); else t.copy(M[PARENTS[i]]).invert().multiply(M[i]);
      t.toArray(q, (f * NB + i) * 4);
    }
    p[f * 6] *= -1; p[f * 6 + 3] *= -1;
  }
  return finish({ name, dur: src.dur, n: src.n, q, p });
}

/* ---------- Made moves: the solver ----------

   A key is [seconds, pose, ease].  A pose may give:
     hip, chest, head   [pitch, yaw, roll] turns from the standing idle, in the
                        figure's space: + leans forward, + turns to its left,
                        + leans to its right
     p                  the pelvis moved by [x, y, z] metres
     r, l               an arm: { at: palm place, el: where the elbow points,
                        blade: where the thumb side points (a held blade runs
                        this way), fingers, palm: directions, g: finger shape,
                        up: extra shoulder lift, f: 1 to ride with the chest }
     h                  both hands on one haft: { at, dir, gap }: the right palm
                        at `at`, the left one `gap` metres back along it (or
                        ahead, when gap is below 0)
     fr, fl             a foot: { d: moved by [x, y, z], yaw, pitch (+ heel up),
                        knee: where the knee points }
     turn               the whole figure turned about its own middle
     root               [z, y, turn]: where the caller will have put F.root at this
                        moment, seen from where the move began.  The pose is then
                        given in the place where it began, and worked back.  With
                        loc: 1 it stays as written, in F.root's own space.
     pw                 the pelvis at [x, y, z], instead of p
     An arm or a foot may give w: [x, y, z], a point to hold on to or stand on
     in true metres (edges, stirrups), whatever the length of the limbs.
   What a pose leaves out is as in the standing idle.  Places are in metres
   for the plain body and are fitted to longer or shorter limbs.              */

const EASE = {
  io: u => u * u * (3 - 2 * u), lin: u => u, in: u => u * u, out: u => 1 - (1 - u) * (1 - u), in3: u => u * u * u, out3: u => 1 - (1 - u) ** 3,
  over: u => { const c = 1.4, x = u - 1; return 1 + (c + 1) * x * x * x + c * x * x; },
};
const PALM = V(0, 0.085, 0.03);             /* where a held thing sits, in the hand's space */
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);
const turnQ = a => Qn().setFromEuler(new THREE.Euler(a[0], a[1], a[2], "YXZ"));
const basis = (() => { const m = new THREE.Matrix4(); return (x, y) => { const z = x.clone().cross(y).normalize(); return Qn().setFromRotationMatrix(m.makeBasis(x, y, z)); }; })();
const across = (v, axis) => v.clone().addScaledVector(axis, -v.dot(axis));   /* the part of v square to axis */
const dirMix = (a, b, u) => {
  const A = a.clone().normalize(), B = b.clone().normalize();
  return A.applyQuaternion(Qn().slerp(Qn().setFromUnitVectors(A, B), u));
};

function createSolver(lib) {
  const rig = lib.rig, idle = lib.baked("Idle_Loop"), IW = quats(), IP = places();
  worldOf(rig, idle, 0, IW, IP);
  const IL = BONES.map((_, i) => Qn().fromArray(idle.q, i * 4));
  const I = INDEX, k = rig.arm, kl = rig.leg;
  const mid = IP[I.upperarm_l].clone().add(IP[I.upperarm_r]).multiplyScalar(0.5);
  const fit = a => V(a[0], a[1] - 1.395, a[2] + 0.06).multiplyScalar(k).add(mid);
  const chest0 = IW[I.spine_03].clone().invert(), chestP0 = IP[I.spine_03].clone();

  /* finger shapes, taken from the packs' own hands */
  const shapeOf = (name, s) => { const b = lib.baked(name); return FINGERS[s].map(i => Qn().fromArray(b.q, i * 4)); };
  const shapes = {}, shape = (g, s) => shapes[g + s] || (shapes[g + s] = (() => {
    if (g === "fist") return shapeOf(s === "r" ? "Sword_Idle" : "Sword_Idle_L", s);
    if (g === "open") return shapeOf("Push_Loop", s);
    if (g === "point") { const o = shape("open", s), c = shape("fist", s); return FINGERS[s].map((i, j) => (/^index/.test(BONES[i]) ? o : c)[j]); }
    if (g === "claw") { const o = shape("open", s), c = shape("fist", s); return FINGERS[s].map((_, j) => o[j].clone().slerp(c[j], 0.38)); }
    if (g === "loose") { const o = shape("idle", s), c = shape("fist", s); return FINGERS[s].map((_, j) => o[j].clone().slerp(c[j], 0.6)); }
    return shapeOf("Idle_Loop", s);
  })());

  /* the idle's own arms, written as a pose's arm */
  const armIdle = {};
  for (const s of ["r", "l"]) {
    const S = IP[I["upperarm_" + s]], E = IP[I["lowerarm_" + s]], H = IP[I["hand_" + s]];
    const ax = H.clone().sub(S).normalize();
    armIdle[s] = { at: PALM.clone().applyQuaternion(IW[I["hand_" + s]]).add(H), el: across(E.clone().sub(S), ax).normalize(), blade: null, fingers: null, palm: null, g: "idle", up: 0, f: 1, abs: IW[I["hand_" + s]].clone() };
  }
  const vec = a => a ? V().fromArray(a).normalize() : null;
  const arm = (a, s) => a ? { at: a.w ? V().fromArray(a.w) : a.at ? fit(a.at) : armIdle[s].at.clone(), el: vec(a.el) || V(s === "r" ? -0.5 : 0.5, -1, -0.45).normalize(), blade: vec(a.blade), fingers: vec(a.fingers), palm: vec(a.palm), g: a.g || "idle", up: a.up || 0, f: a.f || 0 } : armIdle[s];
  const pelvis0 = IP[1];

  const ball0 = { l: IP[I.ball_l], r: IP[I.ball_r] };
  const foot = a => { a = a || {}; return { d: V().fromArray(a.d || [0, 0, 0]).multiplyScalar(kl), yaw: a.yaw || 0, pitch: a.pitch || 0, knee: vec(a.knee), still: a.still }; };

  function read(p) {
    const o = { hip: p.hip || [0, 0, 0], chest: p.chest || p.hip || [0, 0, 0], head: p.head || [0, 0, 0], p: V().fromArray(p.p || [0, 0, 0]).multiplyScalar(kl), turn: p.turn || 0, fl: foot(p.fl), fr: foot(p.fr) };
    if (p.h) {
      const dir = vec(p.h.dir), at = fit(p.h.at);
      o.h = { dir, at, gap: p.h.gap ?? 0.2 };
      o.r = arm({ g: "fist", el: p.r && p.r.el, up: p.r && p.r.up }, "r"); o.r.at = at.clone(); o.r.blade = dir;
      o.l = arm({ g: "fist", el: p.l && p.l.el, up: p.l && p.l.up }, "l"); o.l.at = at.clone().addScaledVector(dir, -o.h.gap); o.l.blade = dir;
    } else { o.r = arm(p.r, "r"); o.l = arm(p.l, "l"); }
    /* from the place where the move began to F.root's own space */
    const world = p.root && !p.loc, back = Qn().setFromAxisAngle(Y, world ? -(p.root[2] || 0) : 0), off = world ? V(0, p.root[1], p.root[0]) : V();
    const spot = v => v.sub(off).applyQuaternion(back);
    if (p.pw) o.p.copy(spot(V().fromArray(p.pw))).sub(pelvis0);
    else if (world) o.p.copy(spot(o.p.add(pelvis0))).sub(pelvis0);
    for (const s of ["l", "r"]) {
      const f = p["f" + s], F = o["f" + s];
      if (f && f.w) F.d.copy(spot(V().fromArray(f.w))).sub(ball0[s]);
      else if (f && world) F.d.copy(spot(F.d.add(ball0[s]))).sub(ball0[s]);
      if (world && f) { F.yaw -= p.root[2] || 0; if (F.knee) F.knee.applyQuaternion(back); }
      if (world && p[s] && !o.h) { const a = o[s]; if (!a.f) spot(a.at); for (const k of ["el", "blade", "fingers", "palm"]) if (a[k]) a[k].applyQuaternion(back); }
    }
    if (world && o.h) { spot(o.h.at); o.h.dir.applyQuaternion(back); o.r.at.copy(o.h.at); o.l.at.copy(o.h.at).addScaledVector(o.h.dir, -o.h.gap); }
    return o;
  }
  const mix3 = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u);

  /* how a hand lies, given the forearm: by its blade, palm or fingers */
  function handQ(a, s, fore, foreQ, C) {
    if (a.abs) return C.clone().multiply(a.abs);
    const pn = s === "r" ? -1 : 1;                 /* the palm looks along the hand's -x (right) or +x (left) */
    let y = a.fingers ? a.fingers.clone() : fore.clone(), x;
    if (a.blade) { y = across(y, a.blade); const l = y.length(); if (l < 0.4) y.addScaledVector(across(V(0, -0.8, 0.6), a.blade), (0.4 - l) * 1.5); y.normalize();   /* forearm nearly along the blade: lean on "knuckles down and ahead" */ x = y.clone().cross(a.blade); }
    else if (a.palm) { if (a.fingers) x = across(a.palm, y).normalize().multiplyScalar(pn); else { y = across(y, a.palm).normalize(); x = a.palm.clone().multiplyScalar(pn); } }
    else if (a.fingers) { x = across(X.clone().applyQuaternion(foreQ), y).normalize(); }
    else return foreQ.clone().multiply(IL[I["hand_" + s]]);
    return basis(x.normalize(), y);
  }

  /* two bones reaching from S to T, bending toward `pole` */
  function reach(S, T, a, b, pole) {
    const d = T.clone().sub(S);
    const L = Math.min(Math.max(d.length(), Math.abs(a - b) + 0.03), (a + b) * 0.998);
    d.normalize();
    const n = across(pole, d);
    if (n.lengthSq() < 1e-5) n.copy(across(V(0.1, -1, 0.2), d));
    n.normalize();
    const c = (a * a + L * L - b * b) / (2 * a * L), si = Math.sqrt(Math.max(0, 1 - c * c));
    const u = d.clone().multiplyScalar(c).addScaledVector(n, si).normalize();
    const f = d.clone().multiplyScalar(L).addScaledVector(u, -a).normalize();
    return { u, f, x: u.clone().cross(f).normalize() };
  }

  const W = quats(), P = places();
  const put = (i, q) => { W[i].copy(q); };
  const place = i => P[i].copy(rig.pos[i]).applyQuaternion(W[PARENTS[i]]).add(P[PARENTS[i]]);

  function solve(A, B, u, outQ, o, outP, op) {
    const hip = turnQ(mix3(A.hip, B.hip, u)), chest = turnQ(mix3(A.chest, B.chest, u)), head = turnQ(mix3(A.head, B.head, u));
    put(0, IW[0]); P[0].set(0, 0, 0);
    put(1, hip.clone().multiply(IW[1])); P[1].copy(IP[1]).add(A.p.clone().lerp(B.p, u));
    [[2, 0.33], [3, 0.67], [4, 1]].forEach(([i, w]) => { place(i); put(i, hip.clone().slerp(chest, w).multiply(IW[i])); });
    place(5); put(5, chest.clone().slerp(head, 0.5).multiply(IW[5]));
    place(6); put(6, head.clone().multiply(IW[6]));

    const C = W[4].clone().multiply(chest0);          /* the chest's change from the idle */
    let H = null;
    if (A.h && B.h) { const dir = dirMix(A.h.dir, B.h.dir, u), at = arc(A.h.at, B.h.at, u), gap = A.h.gap + (B.h.gap - A.h.gap) * u; H = { r: at, l: at.clone().addScaledVector(dir, -gap), dir }; }
    for (const s of ["r", "l"]) {
      const a = A[s], b = B[s], sg = s === "l" ? 1 : -1;
      const ic = I["clavicle_" + s], iu = ic + 1, il = ic + 2, ih = ic + 3;
      const ride = v => v.clone().sub(chestP0).applyQuaternion(C).add(P[4]);
      const place1 = z => z.f ? z.at.clone().lerp(ride(z.at), z.f) : z.at;
      const pole1 = z => z.f ? z.el.clone().lerp(z.el.clone().applyQuaternion(C), z.f) : z.el;
      const T = H ? H[s].clone() : arc(place1(a), place1(b), u), pole = dirMix(pole1(a), pole1(b), u);
      /* the collarbone lifts and comes forward with the arm */
      place(ic);
      put(ic, W[4].clone().multiply(IL[ic])); place(iu);
      const lift = Math.min(0.5, Math.max(0, (T.y - P[iu].y) / 0.6) * 0.5) + a.up + (b.up - a.up) * u;
      const rel = T.clone().sub(P[iu]).applyQuaternion(chest.clone().invert());
      const fwd = Math.max(-0.25, Math.min(0.35, (rel.z - 0.25) * 0.8)) + Math.max(0, -rel.x * sg) * 0.6;
      put(ic, Qn().setFromAxisAngle(Z.clone().applyQuaternion(chest), sg * lift).multiply(Qn().setFromAxisAngle(Y, -sg * fwd)).multiply(W[ic])); place(iu);
      const la = rig.pos[il].length(), lb = rig.pos[ih].length();
      let wrist = T.clone(), R, hq, foreQ;
      for (let n = 0; n < 4; n++) {
        R = reach(P[iu], wrist, la, lb, pole);
        foreQ = basis(R.x, R.f);
        const ha = handQ(H ? { blade: H.dir } : a, s, R.f, foreQ, C), hb = handQ(H ? { blade: H.dir } : b, s, R.f, foreQ, C);
        hq = ha.slerp(hb, u);
        wrist = T.clone().sub(PALM.clone().multiplyScalar(k).applyQuaternion(hq));
      }
      put(iu, basis(R.x, R.u)); place(il);
      /* half of the hand's roll belongs to the forearm */
      const d = foreQ.clone().invert().multiply(hq), tw = 2 * Math.atan2(d.y, d.w), roll = Math.atan2(Math.sin(tw), Math.cos(tw));
      put(il, foreQ.clone().multiply(Qn().setFromAxisAngle(Y, roll * 0.55))); place(ih);
      put(ih, hq);
      const fa = shape(a.g, s), fb = shape(b.g, s);
      FINGERS[s].forEach((i, j) => { W[i].copy(W[PARENTS[i]]).multiply(fa[j].clone().slerp(fb[j], u)); });
    }
    for (const s of ["l", "r"]) {
      const a = A["f" + s], b = B["f" + s], it = I["thigh_" + s], ic = it + 1, ia = it + 2, ib = it + 3;
      const move = Math.hypot(b.d.x - a.d.x, b.d.z - a.d.z);
      const ball = ball0[s].clone().add(a.d.clone().lerp(b.d, u));
      if (!b.still) ball.y += Math.sin(Math.PI * u) * Math.min(0.09, move * 0.35);          /* a step lifts the foot */
      const yaw = a.yaw + (b.yaw - a.yaw) * u, pitch0 = a.pitch + (b.pitch - a.pitch) * u;
      place(it);
      const side = X.clone().applyQuaternion(IW[ia]).setY(0).normalize(), spin = Qn().setFromAxisAngle(Y, yaw);
      const la = rig.pos[ic].length(), lb = rig.pos[ia].length();
      let pitch = pitch0, F, ankle;
      for (let n = 0; n < 14; n++) {                /* the heel comes up when the leg is too short */
        F = spin.clone().multiply(Qn().setFromAxisAngle(side, pitch)).multiply(IW[ia]);
        ankle = ball.clone().sub(rig.pos[ib].clone().applyQuaternion(F));
        if (ankle.distanceTo(P[it]) < (la + lb) * 0.996 || pitch < -0.05) break;
        pitch += 0.09;
      }
      const ahead = Z.clone().applyQuaternion(Qn().setFromAxisAngle(Y, yaw + (s === "l" ? 0.12 : -0.35))), kp = z => z.knee || ahead;
      const R = reach(P[it], ankle, la, lb, dirMix(kp(a), kp(b), u));
      put(it, basis(R.x, R.u)); place(ic);
      put(ic, basis(R.x, R.f)); place(ia);
      put(ia, F); place(ib);
      put(ib, pitch > 0 ? spin.clone().multiply(IW[ib]) : W[ia].clone().multiply(IL[ib]));
    }
    const t = Qn(), yaw = A.turn + (B.turn - A.turn) * u;
    for (let i = 0; i < NB; i++) {
      if (i === 0) t.setFromAxisAngle(Y, yaw).multiply(W[0]);
      else t.copy(W[PARENTS[i]]).invert().multiply(W[i]);
      t.toArray(outQ, o + i * 4);
    }
    outP.set([0, 0, 0], op);
    P[1].clone().sub(P[0]).applyQuaternion(W[0].clone().invert()).toArray(outP, op + 3);
  }

  /* hands move on arcs about the shoulders, not on straight lines through the chest */
  function arc(a, b, u) {
    const A = a.clone().sub(mid), B = b.clone().sub(mid), la = A.length(), lb = B.length();
    if (la < 0.05 || lb < 0.05) return a.clone().lerp(b, u);
    const way = dirMix(A, B, u).multiplyScalar(la + (lb - la) * u).add(mid);
    return way.lerp(a.clone().lerp(b, u), 0.35);
  }

  return function build(name, spec) {
    const keys = spec.keys.map(([t, p, e]) => ({ t, p: read(p), e: EASE[e] || EASE.io }));
    const dur = keys[keys.length - 1].t, n = Math.round(dur * FPS) + 1;
    const q = new Float32Array(n * NB * 4), p = new Float32Array(n * 6);
    for (let f = 0, j = 0; f < n; f++) {
      const t = dur * f / (n - 1);
      while (j < keys.length - 2 && t > keys[j + 1].t) j++;
      const a = keys[j], b = keys[j + 1];
      solve(a.p, b.p, b.e(Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t || 1)))), q, f * NB * 4, p, f * 6);
    }
    return finish({ name, dur, n, q, p });
  };
}

/* ---------- Made moves: the key poses ---------- */

const up = [0, 1, 0], fwd = [0, 0, 1];
const both = (r, more) => ({ r, l: mir(r), ...more });
const mir = a => { const o = { ...a }; for (const k of ["at", "el", "blade", "fingers", "palm"]) if (o[k]) o[k] = [-o[k][0], o[k][1], o[k][2]]; if (o.blade) o.blade = o.blade.slice(); return o; };
/* a tremble or a repeat: n keys between t0 and t1 made by a function of 0..1 */
const run = (t0, t1, n, fn, e = "lin") => Array.from({ length: n + 1 }, (_, i) => [t0 + (t1 - t0) * i / n, fn(i / n), e]);
const S2 = u => Math.sin(u * Math.PI * 2);

/* ready poses with something big in hand */
const GUARD = { hip: [0.03, -0.15, 0], chest: [0.08, -0.22, 0], head: [0.04, 0, 0], p: [0, -0.07, 0], h: { at: [-0.06, 1.02, 0.3], dir: [0.12, 0.72, 0.68], gap: 0.19 }, fl: { d: [0.02, 0, 0.05] }, fr: { d: [-0.03, 0, -0.06] } };
const POLE = { r: { at: [-0.36, 1.16, 0.2], blade: [0, 1, 0.03], el: [-0.4, -1, -0.5], g: "fist" } };
const PIKE = { hip: [0.03, -0.45, 0], chest: [0.1, -0.6, 0], head: [0.05, 0, 0], p: [0, -0.1, 0], h: { at: [-0.24, 1.05, 0.02], dir: [0.16, 0.12, 1], gap: -0.4 }, r: { el: [-0.7, -0.5, -0.7] }, fl: { d: [0, 0, 0.1] }, fr: { d: [-0.04, 0, -0.1], yaw: -0.25 } };
const LONG = { hip: [0.02, -0.2, 0], chest: [0.05, -0.3, 0], head: [0.06, 0, 0], r: { at: [-0.18, 1.06, 0.18], fingers: [0.45, -0.1, 0.9], palm: [1, 0, -0.45], el: [-0.6, -0.8, -0.6], g: "fist" }, l: { at: [0.1, 1.1, 0.42], fingers: [-0.75, 0.25, 0.6], palm: [0.1, 1, -0.1], el: [0.5, -1, 0], g: "loose" } };
const AIM = { hip: [0.02, -0.3, 0], chest: [0.08, -0.45, 0], head: [0.1, -0.08, 0.14], p: [0, -0.04, 0], r: { at: [-0.13, 1.35, 0.2], fingers: [0.06, 0, 1], palm: [1, 0, -0.06], el: [-0.9, -0.55, 0], g: "fist" }, l: { at: [-0.02, 1.34, 0.5], fingers: [-0.7, 0.2, 0.7], palm: [0, 1, -0.2], el: [0.3, -1, 0.1], g: "loose" }, fl: { d: [0, 0, 0.06] }, fr: { d: [-0.02, 0, -0.08] } };
const kickBack = (P, z, y) => ({ ...P, chest: [P.chest[0] - y, P.chest[1], 0], head: [P.head[0] - y * 0.8, P.head[1], P.head[2]], r: { ...P.r, at: [P.r.at[0], P.r.at[1] + y * 0.12, P.r.at[2] - z] }, l: { ...P.l, at: [P.l.at[0], P.l.at[1] + y * 0.22, P.l.at[2] - z] } });
const gun = z => ({ dur: 1.45, keys: [[0, LONG], [0.32, AIM], [0.56, AIM], [0.6, kickBack(AIM, z, z * 2.2), "out"], [0.82, AIM], [1.05, AIM], [1.45, LONG]] });

const BOWHAND = { blade: up, fingers: fwd, g: "fist" };
const BOWREST = { l: { at: [0.3, 0.98, 0.3], blade: [0.1, 0.9, 0.5], el: [0.6, -0.7, -0.5], g: "fist" } };
const DRAWN = { hip: [0, -0.75, 0], chest: [0, -1.2, 0], head: [0, -0.12, 0.08], fl: { d: [-0.04, 0, 0.1] }, fr: { d: [0.02, 0, -0.1], yaw: -0.5 }, l: { ...BOWHAND, at: [0.02, 1.43, 0.68], el: [0.6, -0.6, 0] }, r: { at: [-0.1, 1.48, 0.1], fingers: [0.1, -0.05, 1], blade: up, el: [-0.8, 0.25, -0.8], g: "claw" } };

const KNEEL = { hip: [0.02, 0.05, 0], chest: [0.1, 0.05, 0], head: [0.05, 0, 0], p: [0, -0.43, 0.02], fl: { d: [-0.02, 0, 0.14] }, fr: { d: [0.1, 0.0, -0.24], pitch: 1.15, knee: [-0.1, -0.35, 1] }, l: { at: [0.17, 0.66, 0.33], palm: [0, -1, -0.1], fingers: [-0.25, -0.2, 1], el: [0.8, -0.3, -0.5], g: "loose" }, r: { at: [-0.3, 0.6, 0.02], el: [-0.7, -0.4, -0.6], g: "loose", fingers: [0, -1, 0.15], palm: [1, 0, 0] } };

const open = { g: "open" }, claw = { g: "claw" };
const MADE = {
  /* stances */
  Two_Hand_Idle: { keys: [[0, GUARD], [1.25, { ...GUARD, chest: [0.055, -0.22, 0], p: [0.01, -0.078, 0], h: { ...GUARD.h, at: [-0.06, 1.032, 0.295] } }], [2.5, GUARD]] },
  Staff_Idle: { keys: [[0, POLE], [1.25, { ...POLE, chest: [-0.02, 0, 0], p: [0.008, -0.004, 0] }], [2.5, POLE]] },
  Pike_Idle: { keys: [[0, PIKE], [1.25, { ...PIKE, chest: [0.08, -0.6, 0], p: [0, -0.108, 0] }], [2.5, PIKE]] },
  Rifle_Idle: { keys: [[0, LONG], [1.25, { ...LONG, chest: [0.03, -0.3, 0] }], [2.5, LONG]] },
  Bow_Idle: { keys: [[0, BOWREST], [1.25, { ...BOWREST, chest: [-0.02, 0, 0] }], [2.5, BOWREST]] },
  Kneel_Enter: { keys: [[0, {}], [0.8, KNEEL]] },
  Kneel_Idle: { keys: [[0, KNEEL], [1.4, { ...KNEEL, chest: [0.075, 0.05, 0], head: [0.03, 0, 0] }], [2.8, KNEEL]] },
  Shift_Weight: { keys: [[0, {}], [0.9, { p: [0.05, -0.012, 0], hip: [0, 0.05, -0.05], chest: [0, 0.03, 0.03], head: [0, 0.1, 0] }], [2.2, { p: [0.05, -0.014, 0], hip: [0, 0.05, -0.05], chest: [0.01, 0.03, 0.03], head: [0.03, -0.08, 0] }], [3.2, { p: [-0.03, -0.006, 0], hip: [0, -0.03, 0.03], chest: [0, -0.02, -0.02] }], [4.2, {}]] },

  /* fighting */
  Two_Hand_Overhead: { hit: 0.46, keys: [[0, GUARD],
    [0.36, { hip: [-0.05, -0.25, 0], chest: [-0.2, -0.35, 0], head: [-0.05, 0, 0], p: [0, -0.02, -0.05], h: { at: [-0.06, 1.74, 0.02], dir: [0.1, 0.35, -1], gap: 0.19 }, r: { el: [-1, 0.2, 0.5] }, l: { el: [1, 0.2, 0.5] }, fl: { d: [0.02, 0.05, 0.02] }, fr: { d: [-0.03, 0, -0.06] } }],
    [0.48, { hip: [-0.05, -0.25, 0], chest: [-0.24, -0.35, 0], head: [-0.05, 0, 0], p: [0, -0.02, -0.05], h: { at: [-0.06, 1.75, 0], dir: [0.1, 0.25, -1], gap: 0.19 }, r: { el: [-1, 0.2, 0.5] }, l: { el: [1, 0.2, 0.5] }, fl: { d: [0.02, 0.05, 0.04] }, fr: { d: [-0.03, 0, -0.06] } }],
    [0.68, { hip: [0.18, 0.05, 0], chest: [0.42, 0.08, 0], head: [0.12, 0, 0], p: [0, -0.17, 0.14], h: { at: [-0.03, 1.12, 0.56], dir: [0, 0.05, 1], gap: 0.19 }, fl: { d: [0.02, 0, 0.24] }, fr: { d: [-0.03, 0, -0.1] } }, "in"],
    [0.82, { hip: [0.22, 0.1, 0], chest: [0.58, 0.12, 0], head: [0.18, 0, 0], p: [0, -0.2, 0.14], h: { at: [0, 0.82, 0.48], dir: [0.03, -0.55, 0.85], gap: 0.19 }, fl: { d: [0.02, 0, 0.24] }, fr: { d: [-0.03, 0, -0.1] } }, "out"],
    [1.02, { hip: [0.2, 0.1, 0], chest: [0.54, 0.12, 0], head: [0.14, 0, 0], p: [0, -0.19, 0.13], h: { at: [0, 0.84, 0.48], dir: [0.03, -0.5, 0.88], gap: 0.19 }, fl: { d: [0.02, 0, 0.24] }, fr: { d: [-0.03, 0, -0.1] } }], [1.45, GUARD]] },
  Two_Hand_Sweep: { hit: 0.42, keys: [[0, GUARD],
    [0.38, { hip: [0, -0.5, 0], chest: [0.02, -1.0, 0], head: [0, -0.15, 0], p: [-0.06, -0.09, -0.03], h: { at: [-0.4, 1.2, -0.02], dir: [-0.75, 0.45, -0.5], gap: 0.19 }, r: { el: [-0.8, 0, -0.7] }, fl: { d: [0.02, 0, 0.06] }, fr: { d: [-0.05, 0, -0.08], yaw: -0.2 } }],
    [0.48, { hip: [0, -0.5, 0], chest: [0.02, -1.05, 0], head: [0, -0.15, 0], p: [-0.06, -0.09, -0.03], h: { at: [-0.41, 1.2, -0.05], dir: [-0.75, 0.4, -0.58], gap: 0.19 }, r: { el: [-0.8, 0, -0.7] }, fl: { d: [0.02, 0, 0.06] }, fr: { d: [-0.05, 0, -0.08], yaw: -0.2 } }],
    [0.64, { hip: [0.06, 0.1, 0], chest: [0.16, 0.1, 0], head: [0.05, 0, 0], p: [0, -0.13, 0.08], h: { at: [-0.1, 1.12, 0.56], dir: [-0.1, 0.02, 1], gap: 0.19 }, fl: { d: [0.02, 0, 0.16] }, fr: { d: [-0.03, 0, -0.1], pitch: 0.4 } }, "in"],
    [0.8, { hip: [0.06, 0.45, 0], chest: [0.16, 0.85, 0], head: [0.05, 0.2, 0], p: [0.05, -0.13, 0.08], h: { at: [0.32, 1.16, 0.32], dir: [0.95, 0.25, -0.1], gap: 0.19 }, l: { el: [0.8, -0.3, -0.7] }, fl: { d: [0.02, 0, 0.16] }, fr: { d: [-0.03, 0, -0.1], pitch: 0.6 } }, "out"],
    [0.98, { hip: [0.05, 0.45, 0], chest: [0.12, 0.88, 0], head: [0.05, 0.2, 0], p: [0.05, -0.12, 0.08], h: { at: [0.33, 1.18, 0.28], dir: [0.9, 0.35, -0.2], gap: 0.19 }, l: { el: [0.8, -0.3, -0.7] }, fl: { d: [0.02, 0, 0.16] }, fr: { d: [-0.03, 0, -0.1], pitch: 0.6 } }], [1.45, GUARD]] },
  Thrust: { hit: 0.44, keys: [[0, { p: [0, -0.06, 0], chest: [0.05, -0.2, 0], r: { at: [-0.28, 1.05, 0.16], blade: [0.05, 0.35, 1], g: "fist" } }],
    [0.3, { hip: [0.02, -0.4, 0], chest: [0.03, -0.75, 0], head: [0.05, 0, 0], p: [-0.02, -0.09, -0.09], r: { at: [-0.32, 1.16, -0.06], blade: [0.12, 0.12, 1], el: [-0.7, -0.2, -1], g: "fist" }, l: { at: [0.16, 1.3, 0.42], g: "claw", palm: [-0.3, -0.2, 1] }, fl: { d: [0, 0, 0.05] }, fr: { d: [-0.02, 0, -0.06], yaw: -0.2 } }],
    [0.46, { hip: [0.12, 0.15, 0], chest: [0.24, 0.45, 0], head: [0.02, 0, 0], p: [0, -0.16, 0.2], r: { at: [-0.06, 1.3, 0.86], blade: [0.02, 0.08, 1], fingers: [0, -0.7, 0.7], g: "fist" }, l: { at: [0.42, 1.1, -0.12], g: "loose" }, fl: { d: [0, 0, 0.32] }, fr: { d: [-0.02, 0, -0.08], pitch: 0.5 } }, "in"],
    [0.6, { hip: [0.12, 0.15, 0], chest: [0.26, 0.48, 0], head: [0.02, 0, 0], p: [0, -0.17, 0.21], r: { at: [-0.05, 1.29, 0.88], blade: [0.02, 0.08, 1], fingers: [0, -0.7, 0.7], g: "fist" }, l: { at: [0.42, 1.08, -0.14], g: "loose" }, fl: { d: [0, 0, 0.32] }, fr: { d: [-0.02, 0, -0.08], pitch: 0.5 } }],
    [1.05, { p: [0, -0.06, 0], chest: [0.05, -0.2, 0], r: { at: [-0.28, 1.05, 0.16], blade: [0.05, 0.35, 1], g: "fist" } }]] },
  Thrust_Two: { hit: 0.44, keys: [[0, PIKE],
    [0.32, { ...PIKE, hip: [0, -0.55, 0], chest: [0.02, -0.8, 0], p: [-0.02, -0.12, -0.12], h: { at: [-0.3, 1.14, -0.2], dir: [0.2, 0.04, 1], gap: -0.42 }, r: { el: [-0.7, 0, -1] } }],
    [0.48, { ...PIKE, hip: [0.12, -0.1, 0], chest: [0.25, 0, 0], p: [0, -0.18, 0.2], h: { at: [-0.12, 1.16, 0.4], dir: [0.07, 0.07, 1], gap: -0.3 }, r: { el: [-0.8, -0.6, -0.3] }, fl: { d: [0, 0, 0.34] }, fr: { d: [-0.04, 0, -0.1], pitch: 0.4 } }, "in"],
    [0.64, { ...PIKE, hip: [0.12, -0.1, 0], chest: [0.27, 0.03, 0], p: [0, -0.19, 0.21], h: { at: [-0.11, 1.16, 0.43], dir: [0.07, 0.07, 1], gap: -0.28 }, r: { el: [-0.8, -0.6, -0.3] }, fl: { d: [0, 0, 0.34] }, fr: { d: [-0.04, 0, -0.1], pitch: 0.4 } }], [1.1, PIKE]] },
  Spin_Sweep: { hit: 0.55, keys: [[0, { p: [0, -0.06, 0], r: { at: [-0.28, 1.05, 0.16], blade: [0, 0.4, 1], g: "fist" } }],
    [0.28, { hip: [0, -0.4, 0], chest: [0.05, -0.85, 0], head: [0, -0.1, 0], p: [0, -0.12, 0], r: { at: [-0.5, 1.2, -0.12], blade: [-0.8, 0.3, -0.5], el: [-0.6, -0.4, -0.8], g: "fist" }, l: { at: [0.1, 1.25, 0.38], g: "loose" } }],
    [0.36, { turn: 0.5, hip: [0, -0.3, 0], chest: [0.08, -0.5, 0], head: [0, 0.3, 0], p: [0, -0.13, 0], r: { at: [-0.68, 1.22, 0.1], blade: [-1, 0.05, 0.15], el: [-0.3, -1, -0.4], g: "fist" }, l: { at: [0.42, 1.15, 0.15], g: "loose" }, fr: { d: [0, 0.1, 0.1], pitch: 0.4 } }, "in"],
    [0.74, { turn: 5.6, hip: [0, 0.1, 0], chest: [0.1, 0.25, 0], head: [0, 0.3, 0], p: [0, -0.13, 0], r: { at: [-0.62, 1.18, 0.3], blade: [-0.85, 0, 0.6], el: [-0.3, -1, -0.4], g: "fist" }, l: { at: [0.5, 1.12, -0.05], g: "loose" }, fr: { d: [0, 0.06, 0.1], pitch: 0.4 } }, "lin"],
    [0.92, { turn: 6.2832, hip: [0, 0.3, 0], chest: [0.12, 0.7, 0], head: [0, 0.1, 0], p: [0, -0.13, 0.03], r: { at: [0.12, 1.12, 0.5], blade: [0.9, 0.05, 0.4], g: "fist" }, l: { at: [0.42, 1.05, -0.1], g: "loose" } }, "out"],
    [1.35, { turn: 6.2832, p: [0, -0.06, 0], r: { at: [-0.28, 1.05, 0.16], blade: [0, 0.4, 1], g: "fist" } }]] },
  Spin_Two: { hit: 0.55, keys: [[0, GUARD],
    [0.28, { hip: [0, -0.4, 0], chest: [0.05, -0.9, 0], head: [0, -0.1, 0], p: [0, -0.12, 0], h: { at: [-0.42, 1.12, 0], dir: [-0.9, 0.2, -0.4], gap: 0.19 }, r: { el: [-0.8, 0, -0.7] } }],
    [0.36, { turn: 0.5, hip: [0, -0.3, 0], chest: [0.08, -0.6, 0], head: [0, 0.3, 0], p: [0, -0.13, 0], h: { at: [-0.44, 1.12, 0.26], dir: [-1, 0.02, 0.2], gap: 0.19 }, fr: { d: [0, 0.1, 0.1], pitch: 0.4 } }, "in"],
    [0.74, { turn: 5.6, hip: [0, 0, 0], chest: [0.1, 0, 0], head: [0, 0.3, 0], p: [0, -0.13, 0], h: { at: [-0.3, 1.1, 0.46], dir: [-0.8, 0, 0.6], gap: 0.19 }, fr: { d: [0, 0.06, 0.1], pitch: 0.4 } }, "lin"],
    [0.92, { turn: 6.2832, hip: [0, 0.3, 0], chest: [0.12, 0.6, 0], head: [0, 0.1, 0], p: [0, -0.13, 0.03], h: { at: [0.22, 1.1, 0.46], dir: [0.9, 0.15, 0.4], gap: 0.19 } }, "out"],
    [1.4, { ...GUARD, turn: 6.2832 }]] },
  Kick: { hit: 0.42, keys: [[0, { ...both({ at: [-0.2, 1.25, 0.26], g: "fist", palm: [1, 0, 0] }) }],
    [0.26, { hip: [-0.1, 0.1, 0], chest: [0.02, 0.1, 0], p: [0.12, -0.03, 0.05], fr: { d: [0.12, 0.5, 0.55], pitch: 0.3, knee: [0, 0.6, 1] }, ...both({ at: [-0.22, 1.3, 0.28], g: "fist", palm: [1, 0, 0] }) }],
    [0.4, { hip: [-0.35, 0.3, 0], chest: [-0.3, 0.15, 0], head: [-0.02, 0, 0], p: [0.12, -0.02, 0.1], fr: { d: [0.16, 0.88, 1.2], pitch: -0.75, knee: [0, 0.6, 1] }, fl: { yaw: 0.35 }, r: { at: [-0.36, 1.12, 0.05], g: "fist" }, l: { at: [0.2, 1.32, 0.24], g: "fist", palm: [-1, 0, 0] } }, "in"],
    [0.5, { hip: [-0.35, 0.3, 0], chest: [-0.3, 0.15, 0], head: [-0.02, 0, 0], p: [0.12, -0.02, 0.1], fr: { d: [0.16, 0.9, 1.21], pitch: -0.75, knee: [0, 0.6, 1] }, fl: { yaw: 0.35 }, r: { at: [-0.36, 1.12, 0.03], g: "fist" }, l: { at: [0.2, 1.32, 0.24], g: "fist", palm: [-1, 0, 0] } }],
    [0.68, { hip: [-0.05, 0.1, 0], chest: [0.05, 0.1, 0], p: [0.1, -0.05, 0.05], fr: { d: [0.12, 0.42, 0.5], pitch: 0.4, knee: [0, 0.5, 1] }, ...both({ at: [-0.22, 1.28, 0.28], g: "fist", palm: [1, 0, 0] }) }],
    [1.05, { ...both({ at: [-0.2, 1.25, 0.26], g: "fist", palm: [1, 0, 0] }) }]] },
  Dodge_Back: { hit: 0.35, keys: [[0, {}], [0.14, { p: [0, -0.1, 0.03], chest: [0.12, 0, 0] }],
    [0.32, { hip: [0.1, -0.15, 0], chest: [0.26, -0.25, 0], head: [-0.1, 0, 0], p: [-0.02, -0.2, -0.36], fr: { d: [-0.02, 0, -0.42] }, fl: { d: [0, 0, -0.14], pitch: 0.2 }, ...both({ at: [-0.26, 1.18, 0.12], g: "claw", palm: [0.3, 0, 1], fingers: [0, 0.8, 0.5] }) }, "out"],
    [0.55, { hip: [0.12, -0.15, 0], chest: [0.3, -0.22, 0], head: [-0.12, 0, 0], p: [-0.02, -0.23, -0.34], fr: { d: [-0.02, 0, -0.42] }, fl: { d: [0, 0, -0.14], pitch: 0.2 }, ...both({ at: [-0.26, 1.14, 0.12], g: "claw", palm: [0.3, 0, 1], fingers: [0, 0.8, 0.5] }) }], [1.0, {}]] },
  Dodge_Side: { hit: 0.35, keys: [[0, {}], [0.13, { p: [-0.02, -0.08, 0] }],
    [0.32, { hip: [0.05, 0.1, -0.12], chest: [0.16, 0.2, -0.42], head: [0, 0.05, -0.1], p: [0.32, -0.24, 0.02], fl: { d: [0.38, 0, 0.02], yaw: 0.25 }, fr: { d: [0.02, 0, 0], pitch: 0.25 }, r: { at: [-0.05, 1.12, 0.42], g: "claw" }, l: { at: [0.62, 0.98, 0.2], g: "claw" } }, "out"],
    [0.55, { hip: [0.05, 0.1, -0.12], chest: [0.18, 0.2, -0.4], head: [0, 0.05, -0.1], p: [0.32, -0.26, 0.02], fl: { d: [0.38, 0, 0.02], yaw: 0.25 }, fr: { d: [0.02, 0, 0], pitch: 0.25 }, r: { at: [-0.04, 1.1, 0.42], g: "claw" }, l: { at: [0.62, 0.95, 0.2], g: "claw" } }], [1.0, {}]] },
  Shield_Block: { hit: 0.3, keys: [[0, {}],
    [0.18, { hip: [0.05, -0.2, 0], chest: [0.16, -0.3, 0], head: [0.12, 0.05, 0], p: [0, -0.14, 0.02], l: { at: [-0.02, 1.36, 0.4], fingers: [-1, 0.1, 0.1], blade: up, el: [0.7, -0.7, 0.2], g: "fist" }, r: { at: [-0.34, 1.02, -0.12], g: "fist", blade: [-0.3, 0.6, 1] }, fl: { d: [0.02, 0, 0.1] }, fr: { d: [-0.04, 0, -0.14], pitch: 0.2 } }, "out"],
    [0.3, { hip: [0, -0.2, 0], chest: [0.04, -0.34, 0], head: [0.1, 0.05, 0], p: [0, -0.17, -0.07], l: { at: [-0.02, 1.33, 0.3], fingers: [-1, 0.1, 0.1], blade: up, el: [0.7, -0.7, 0.2], g: "fist" }, r: { at: [-0.36, 1.0, -0.14], g: "fist", blade: [-0.3, 0.6, 1] }, fl: { d: [0.02, 0, 0.1] }, fr: { d: [-0.04, 0, -0.14], pitch: 0.1 } }, "out"],
    [0.65, { hip: [0.05, -0.2, 0], chest: [0.14, -0.3, 0], head: [0.1, 0.05, 0], p: [0, -0.14, 0.01], l: { at: [-0.02, 1.34, 0.38], fingers: [-1, 0.1, 0.1], blade: up, el: [0.7, -0.7, 0.2], g: "fist" }, r: { at: [-0.34, 1.02, -0.12], g: "fist", blade: [-0.3, 0.6, 1] }, fl: { d: [0.02, 0, 0.1] }, fr: { d: [-0.04, 0, -0.14], pitch: 0.2 } }], [1.05, {}]] },
  Arms_Block: { hit: 0.3, keys: [[0, {}], [0.18, { chest: [0.2, -0.1, 0], hip: [0.05, -0.1, 0], head: [0.2, 0, 0], p: [0, -0.13, 0], ...both({ at: [-0.09, 1.55, 0.3], fingers: [0.15, 1, 0], palm: [0.2, 0, -1], el: [-0.5, -1, 0.5], g: "fist" }) }, "out"],
    [0.3, { chest: [0.1, -0.1, 0], hip: [0, -0.1, 0], head: [0.2, 0, 0], p: [0, -0.16, -0.07], ...both({ at: [-0.09, 1.52, 0.24], fingers: [0.15, 1, 0], palm: [0.2, 0, -1], el: [-0.5, -1, 0.5], g: "fist" }) }, "out"],
    [0.6, { chest: [0.18, -0.1, 0], hip: [0.05, -0.1, 0], head: [0.15, 0, 0], p: [0, -0.13, 0], ...both({ at: [-0.09, 1.54, 0.28], fingers: [0.15, 1, 0], palm: [0.2, 0, -1], el: [-0.5, -1, 0.5], g: "fist" }) }], [1.0, {}]] },

  /* shooting */
  Bow_Shoot: { hit: 0.58, keys: [[0, BOWREST],
    [0.34, { hip: [0, -0.5, 0], chest: [0.04, -0.8, 0], head: [0.1, -0.1, 0], fl: DRAWN.fl, fr: DRAWN.fr, l: { ...BOWHAND, at: [0.12, 1.2, 0.5], blade: [0.25, 1, 0.1], el: [0.6, -0.7, 0] }, r: { at: [0.02, 1.24, 0.38], fingers: [0.3, 0, 1], blade: up, el: [-0.8, -0.5, -0.2], g: "claw" } }],
    [0.5, { ...DRAWN, chest: [0, -0.95, 0], r: { ...DRAWN.r, at: [0.0, 1.42, 0.5], el: [-0.9, -0.2, 0] } }],
    [0.95, DRAWN], [1.02, { ...DRAWN, r: { ...DRAWN.r, at: [-0.11, 1.48, 0.085] } }],
    [1.1, { ...DRAWN, chest: [0, -1.28, 0], r: { ...DRAWN.r, at: [-0.26, 1.47, -0.06], g: "open" }, l: { ...DRAWN.l, blade: [-0.05, 1, 0.12] } }, "out3"],
    [1.35, { ...DRAWN, chest: [0, -1.25, 0], r: { ...DRAWN.r, at: [-0.26, 1.42, -0.05], g: "open" }, l: { ...DRAWN.l, at: [0.02, 1.38, 0.67], blade: [-0.05, 1, 0.2] } }], [1.8, BOWREST]] },
  Crossbow_Shoot: { hit: 0.4, ...gun(0.03) },
  Rifle_Shoot: { hit: 0.4, ...gun(0.07) },

  /* drawing and putting away */
  Draw_Weapon: { hit: 0.42, keys: [[0, {}],
    [0.32, { chest: [0.12, 0.3, 0], hip: [0, 0.1, 0], head: [0.2, 0.2, 0], r: { at: [0.17, 0.98, 0.2], blade: [0.1, -0.5, 0.75], el: [-0.7, -0.4, 0.4], g: "claw" }, l: { at: [0.25, 0.94, 0.1], el: [0.7, -0.4, -0.6], g: "loose" } }],
    [0.42, { chest: [0.12, 0.3, 0], hip: [0, 0.1, 0], head: [0.15, 0.15, 0], r: { at: [0.17, 0.99, 0.2], blade: [0.35, -0.6, -0.5], el: [-0.7, -0.4, 0.4], g: "fist" }, l: { at: [0.25, 0.94, 0.1], el: [0.7, -0.4, -0.6], g: "loose" } }],
    [0.62, { chest: [0.05, 0, 0], head: [0.05, 0, 0], r: { at: [-0.1, 1.28, 0.5], blade: [0.8, 0.35, 0.35], el: [-0.8, -0.5, 0], g: "fist" } }, "in"],
    [0.82, { p: [0, -0.04, 0], chest: [0.03, -0.25, 0], r: { at: [-0.4, 1.06, 0.26], blade: [-0.15, 0.4, 0.9], g: "fist" } }, "out"], [1.05, { p: [0, -0.04, 0], chest: [0.03, -0.2, 0], r: { at: [-0.34, 1.02, 0.18], blade: [0, 0.35, 1], g: "fist" } }]] },
  Stow_Weapon: { hit: 0.62, keys: [[0, { chest: [0.03, -0.1, 0], r: { at: [-0.32, 1.02, 0.2], blade: [0, 0.35, 1], g: "fist" } }],
    [0.32, { chest: [0.05, 0.05, 0], head: [0.15, 0.15, 0], r: { at: [-0.04, 1.26, 0.44], blade: [0.8, 0.35, 0.3], el: [-0.8, -0.5, 0], g: "fist" }, l: { at: [0.25, 0.94, 0.1], el: [0.7, -0.4, -0.6], g: "loose" } }],
    [0.55, { chest: [0.12, 0.3, 0], head: [0.25, 0.25, 0], r: { at: [0.17, 1.03, 0.22], blade: [0.35, -0.6, -0.5], el: [-0.7, -0.4, 0.4], g: "fist" }, l: { at: [0.25, 0.94, 0.1], el: [0.7, -0.4, -0.6], g: "loose" } }],
    [0.7, { chest: [0.12, 0.3, 0], head: [0.2, 0.2, 0], r: { at: [0.17, 0.96, 0.2], blade: [0.35, -0.6, -0.5], el: [-0.7, -0.4, 0.4], g: "claw" }, l: { at: [0.25, 0.94, 0.1], el: [0.7, -0.4, -0.6], g: "loose" } }], [1.1, {}]] },
  /* the same with a shield on the other arm: up out of the sheath, and the point swings forward past the knee */
  Draw_Past: { hit: 0.38, keys: [[0, {}],
    [0.32, { chest: [0.12, 0.3, 0], hip: [0, 0.1, 0], head: [0.2, 0.2, 0], r: { at: [0.17, 0.98, 0.2], blade: [0.1, -0.5, 0.75], el: [-0.7, -0.4, 0.4], g: "claw" } }],
    [0.42, { chest: [0.12, 0.3, 0], hip: [0, 0.1, 0], head: [0.15, 0.15, 0], r: { at: [0.17, 0.99, 0.2], blade: [0.3, -0.7, -0.45], el: [-0.7, -0.4, 0.4], g: "fist" } }],
    [0.6, { chest: [0.04, 0.12, 0], head: [0.1, 0.05, 0], r: { at: [0, 1.32, 0.36], blade: [0.15, -1, 0.05], el: [-0.9, -0.2, 0.2], g: "fist" } }],
    [0.74, { chest: [0.05, -0.08, 0], head: [0.05, 0, 0], r: { at: [-0.18, 1.2, 0.48], blade: [-0.05, -0.2, 1], el: [-0.8, -0.5, 0], g: "fist" } }, "lin"],
    [0.9, { p: [0, -0.04, 0], chest: [0.03, -0.25, 0], r: { at: [-0.4, 1.06, 0.28], blade: [-0.15, 0.45, 0.9], g: "fist" } }, "out"], [1.12, { p: [0, -0.04, 0], chest: [0.03, -0.2, 0], r: { at: [-0.34, 1.02, 0.18], blade: [0, 0.35, 1], g: "fist" } }]] },
  Stow_Past: { hit: 0.62, keys: [[0, { chest: [0.03, -0.1, 0], r: { at: [-0.32, 1.02, 0.2], blade: [0, 0.35, 1], g: "fist" } }],
    [0.2, { chest: [0.05, -0.05, 0], head: [0.1, 0.05, 0], r: { at: [-0.18, 1.2, 0.46], blade: [-0.05, -0.2, 1], el: [-0.8, -0.5, 0], g: "fist" } }],
    [0.4, { chest: [0.05, 0.12, 0], head: [0.2, 0.15, 0], r: { at: [0, 1.32, 0.34], blade: [0.15, -1, 0.05], el: [-0.9, -0.2, 0.2], g: "fist" } }, "lin"],
    [0.6, { chest: [0.12, 0.3, 0], head: [0.25, 0.25, 0], r: { at: [0.17, 1.03, 0.22], blade: [0.3, -0.7, -0.45], el: [-0.7, -0.4, 0.4], g: "fist" } }],
    [0.74, { chest: [0.12, 0.3, 0], head: [0.2, 0.2, 0], r: { at: [0.17, 0.96, 0.2], blade: [0.3, -0.7, -0.45], el: [-0.7, -0.4, 0.4], g: "claw" } }], [1.15, {}]] },
  Draw_Back: { hit: 0.42, keys: [[0, {}],
    [0.36, { chest: [0.1, -0.15, 0], head: [0.1, -0.15, 0], r: { at: [-0.15, 1.62, -0.08], blade: [-0.3, -0.5, -0.4], el: [-0.5, 0.8, 0.5], g: "claw" } }],
    [0.48, { chest: [0.1, -0.15, 0], head: [0.1, -0.1, 0], r: { at: [-0.16, 1.68, -0.06], blade: [0.25, 1, -0.2], el: [-0.5, 0.8, 0.5], g: "fist" } }],
    [0.75, { chest: [0.12, 0, 0], p: [0, -0.05, 0], h: { at: [-0.1, 1.3, 0.42], dir: [0.1, 0.9, 0.3], gap: 0.19 } }], [1.1, GUARD]] },
  Stow_Back: { hit: 0.6, keys: [[0, GUARD], [0.3, { chest: [0.08, -0.05, 0], p: [0, -0.03, 0], h: { at: [-0.12, 1.34, 0.4], dir: [0.1, 1, 0.1], gap: 0.19 } }],
    [0.62, { chest: [0.1, -0.15, 0], head: [0.1, -0.15, 0], r: { at: [-0.16, 1.66, -0.06], blade: [0.25, 1, -0.2], el: [-0.5, 0.8, 0.5], g: "fist" } }],
    [0.74, { chest: [0.1, -0.15, 0], head: [0.1, -0.15, 0], r: { at: [-0.16, 1.62, -0.06], blade: [0.25, 1, -0.2], el: [-0.5, 0.8, 0.5], g: "claw" } }], [1.15, {}]] },

  /* doors and things */
  Door_Push: { hit: 0.42, keys: [[0, {}], [0.4, { chest: [0.06, 0.12, 0], r: { at: [-0.1, 1.24, 0.46], palm: fwd, fingers: [0.05, 1, 0.25], el: [-0.6, -1, -0.2], ...open } }],
    [0.55, { chest: [0.12, 0.12, 0], p: [0, -0.03, 0.05], r: { at: [-0.1, 1.23, 0.5], palm: fwd, fingers: [0.05, 1, 0.25], el: [-0.6, -1, -0.2], ...open } }],
    [0.95, { hip: [0.08, 0.2, 0], chest: [0.24, 0.45, 0], head: [0.02, 0.1, 0], p: [0, -0.07, 0.22], r: { at: [-0.14, 1.24, 0.86], palm: fwd, fingers: [0.05, 1, 0.3], el: [-0.6, -1, -0.2], ...open }, fl: { d: [0, 0, 0.25] }, fr: { pitch: 0.4 } }],
    [1.05, { hip: [0.08, 0.2, 0], chest: [0.24, 0.45, 0], head: [0.02, 0.1, 0], p: [0, -0.07, 0.22], r: { at: [-0.16, 1.24, 0.86], palm: fwd, fingers: [0.05, 1, 0.3], el: [-0.6, -1, -0.2], ...open }, fl: { d: [0, 0, 0.25] }, fr: { pitch: 0.4 } }], [1.5, {}]] },
  Door_Pull: { hit: 0.4, keys: [[0, {}], [0.36, { chest: [0.12, 0.35, 0], p: [0, -0.03, 0.08], head: [0.12, 0, 0], r: { at: [-0.16, 1.08, 0.7], fingers: [0.4, 0, 1], palm: [0.3, -1, 0.1], el: [-0.6, -1, -0.2], ...claw } }],
    [0.48, { chest: [0.12, 0.35, 0], p: [0, -0.03, 0.08], head: [0.12, 0, 0], r: { at: [-0.16, 1.08, 0.7], fingers: [0.4, 0, 1], palm: [0.3, -1, 0.1], el: [-0.6, -1, -0.2], g: "fist" } }],
    [0.85, { chest: [-0.06, -0.3, 0], hip: [-0.02, -0.1, 0], p: [-0.02, -0.06, -0.12], r: { at: [-0.3, 1.08, 0.2], fingers: [0.4, 0, 1], palm: [0.3, -1, 0.1], el: [-0.7, -0.4, -0.8], g: "fist" }, fr: { d: [0, 0, -0.1] } }], [1.3, {}]] },
  Door_Try_Locked: { hit: 0.25, keys: [[0, {}], [0.35, { chest: [0.12, 0.15, 0], head: [0.25, 0, 0], r: { at: [-0.12, 1.05, 0.5], fingers: [0.3, 0, 1], palm: [0.2, -1, 0.1], g: "fist" } }],
    ...run(0.45, 1.15, 10, u => { const z = S2(u * 2.5) * 0.045; return { chest: [0.12 - z, 0.15 + z * 2, 0], head: [0.25, 0, 0], p: [0, -0.02, z * 0.6], r: { at: [-0.12, 1.05 + z * 0.3, 0.5 + z], fingers: [0.3, z * 2, 1], palm: [0.2, -1, 0.1], g: "fist" } }; }),
    [1.4, { chest: [0.02, 0.05, 0], head: [0.1, 0.3, 0] }], [1.6, { head: [0.1, -0.3, 0] }], [1.8, { head: [0.08, 0.2, 0] }], [2.1, {}]] },
  Drink: { hit: 0.42, keys: [[0, {}], [0.4, { head: [-0.02, 0, 0], r: { at: [-0.1, 1.42, 0.3], blade: [0.25, 1, 0.1], el: [-0.8, -0.8, 0.1], g: "fist" } }],
    [0.65, { chest: [-0.05, 0, 0], head: [-0.18, 0, 0], r: { at: [-0.055, 1.53, 0.2], blade: [0.3, 0.75, -0.6], el: [-1, -0.45, 0.2], g: "fist" } }],
    [1.2, { chest: [-0.09, 0, 0], head: [-0.36, 0, 0], r: { at: [-0.055, 1.57, 0.18], blade: [0.3, 0.25, -0.95], el: [-1, -0.2, 0.3], g: "fist" } }],
    [1.5, { head: [0, 0, 0], r: { at: [-0.14, 1.36, 0.32], blade: [0.2, 1, 0.1], el: [-0.8, -0.8, 0.1], g: "fist" } }], [1.9, {}]] },
  Set_Down: { hit: 0.45, keys: [[0, {}], [0.5, { hip: [0.35, 0.15, 0], chest: [0.75, 0.25, 0], head: [0.45, 0.1, 0], p: [0, -0.33, -0.1], fl: { d: [0, 0, 0.08] }, fr: { pitch: 0.35 }, r: { at: [-0.12, 0.42, 0.5], fingers: [0.1, -1, 0.4], palm: [1, 0, 0.2], el: [-0.8, 0.2, -0.3], g: "fist" }, l: { at: [0.22, 0.72, 0.26], palm: [0, -1, 0], fingers: [-0.2, -0.3, 1], g: "loose" } }],
    [0.65, { hip: [0.35, 0.15, 0], chest: [0.75, 0.25, 0], head: [0.45, 0.1, 0], p: [0, -0.33, -0.1], fl: { d: [0, 0, 0.08] }, fr: { pitch: 0.35 }, r: { at: [-0.14, 0.44, 0.5], fingers: [0.1, -1, 0.4], palm: [1, 0, 0.2], el: [-0.8, 0.2, -0.3], g: "open" }, l: { at: [0.22, 0.72, 0.26], palm: [0, -1, 0], fingers: [-0.2, -0.3, 1], g: "loose" } }], [1.2, {}]] },

  /* gestures */
  Wave: { hit: 0.35, keys: [[0, {}], ...run(0.4, 1.8, 14, u => { const s = S2(u * 3.5); return { chest: [0, 0.05, -0.04], head: [-0.03, 0, 0.06], r: { at: [-0.44 - s * 0.1, 1.76 - Math.abs(s) * 0.015, 0.16], palm: fwd, fingers: [-s * 0.4, 1, 0.05], el: [-0.7, -0.8, 0.1], ...open } }; }, "lin"), [2.2, {}]].map((k, i) => i === 1 ? [k[0], k[1], "io"] : k) },
  Point: { hit: 0.35, keys: [[0, {}], [0.35, { chest: [0.05, 0.22, 0], head: [0.03, 0, 0], p: [0, -0.01, 0.03], r: { at: [-0.12, 1.42, 0.68], fingers: [0.03, 0.03, 1], palm: [0.6, -0.8, 0], g: "point" } }, "over"], [1.2, { chest: [0.05, 0.22, 0], head: [0.03, 0, 0], p: [0, -0.01, 0.03], r: { at: [-0.12, 1.41, 0.68], fingers: [0.03, 0.02, 1], palm: [0.6, -0.8, 0], g: "point" } }], [1.65, {}]] },
  Point_Blade: { hit: 0.35, keys: [[0, {}], [0.38, { chest: [0.05, 0.22, 0], head: [0.03, 0, 0], p: [0, -0.02, 0.03], r: { at: [-0.12, 1.38, 0.66], blade: [0.03, 0.12, 1], fingers: [0, -0.7, 0.7], g: "fist" } }, "over"], [1.2, { chest: [0.05, 0.22, 0], head: [0.03, 0, 0], p: [0, -0.02, 0.03], r: { at: [-0.12, 1.37, 0.66], blade: [0.03, 0.1, 1], fingers: [0, -0.7, 0.7], g: "fist" } }], [1.65, {}]] },
  Shrug: { hit: 0.4, keys: [[0, {}], [0.4, { chest: [-0.02, 0, 0], head: [0.02, 0.05, 0.2], ...both({ at: [-0.43, 1.12, 0.26], palm: [-0.1, 1, 0.15], fingers: [-0.7, 0, 0.7], el: [-0.2, -1, -0.5], up: 0.34, ...open }) }, "out"], [0.95, { chest: [-0.02, 0, 0], head: [0.04, 0, 0.2], ...both({ at: [-0.44, 1.1, 0.26], palm: [-0.1, 1, 0.15], fingers: [-0.7, 0, 0.7], el: [-0.2, -1, -0.5], up: 0.3, ...open }) }], [1.4, {}]] },
  Cheer: { hit: 0.3, keys: [[0, {}], [0.2, { p: [0, -0.1, 0], chest: [0.15, 0, 0], ...both({ at: [-0.28, 1.2, 0.26], g: "fist", palm: [1, 0, 0] }) }],
    ...[0.45, 0.95, 1.45].flatMap((t, i) => [[t, { p: [0, i < 2 ? 0.05 : 0, 0], chest: [-0.12, 0, 0], head: [-0.25, 0, 0], fl: { pitch: 0.35 }, fr: { pitch: 0.35 }, ...both({ at: [-0.32, 1.98, 0.08], g: "fist", palm: [0.4, 0, 1], fingers: [0.05, 1, 0], el: [-1, 0, 0.2] }) }, "out"], ...(i < 2 ? [[t + 0.25, { p: [0, -0.07, 0], chest: [0.02, 0, 0], head: [-0.12, 0, 0], ...both({ at: [-0.36, 1.62, 0.16], g: "fist", palm: [0.4, 0, 1], fingers: [0.05, 1, 0], el: [-1, -0.7, 0] }) }]] : [])]), [2.0, {}]] },
  Bow: { hit: 0.45, keys: [[0, {}], [0.6, { hip: [0.4, 0, 0], chest: [0.95, 0.05, 0], head: [1.05, 0, 0], p: [0, -0.05, -0.16], fr: { d: [0, 0, -0.1] }, r: { at: [0.02, 1.0, 0.32], palm: [0, 0.3, -1], fingers: [1, 0, 0], el: [-0.8, -0.6, 0.2], ...open }, l: { at: [0.3, 1.05, -0.42], palm: [0, 0.5, -1], el: [0.8, 0.4, -0.2], ...open } }], [1.1, { hip: [0.4, 0, 0], chest: [0.98, 0.05, 0], head: [1.1, 0, 0], p: [0, -0.05, -0.16], fr: { d: [0, 0, -0.1] }, r: { at: [0.02, 0.99, 0.32], palm: [0, 0.3, -1], fingers: [1, 0, 0], el: [-0.8, -0.6, 0.2], ...open }, l: { at: [0.3, 1.05, -0.42], palm: [0, 0.5, -1], el: [0.8, 0.4, -0.2], ...open } }], [1.75, {}]] },
  Laugh: { hit: 0.3, keys: [[0, {}], ...run(0.4, 1.9, 16, u => { const s = S2(u * 6) * (1 - u * 0.4); return { hip: [-0.04, 0, 0], chest: [-0.14 + s * 0.05, 0, 0], head: [-0.34 + s * 0.07, 0, 0.05], p: [0, -0.02 + s * 0.012, 0.03], r: { at: [-0.05, 1.12 + s * 0.012, 0.24], palm: [0, 0, -1], fingers: [1, 0.1, 0], el: [-1, -0.4, 0], ...open }, l: { at: [0.1, 1.2 + s * 0.012, 0.22], palm: [0, 0, -1], fingers: [-1, -0.1, 0], el: [1, -0.4, 0], ...open } }; }), [2.4, {}]] },
  Threaten: { hit: 0.35, keys: [[0, {}], ...run(0.35, 1.35, 10, u => { const s = S2(u * 3); return { hip: [0.06, 0.1, 0], chest: [0.2, 0.18, 0], head: [-0.02, 0, 0], p: [0, -0.06, 0.12], fl: { d: [0, 0, 0.16] }, fr: { pitch: 0.2 }, r: { at: [-0.24, 1.52 + s * 0.035, 0.42 + s * 0.05], blade: [0.25, 1, 0.1 + s * 0.35], el: [-0.7, -0.8, 0.1], g: "fist" }, l: { at: [0.36, 1.0, 0.1], g: "fist" } }; }), [1.8, {}]] },
  Beckon: { hit: 0.4, keys: [[0, {}], ...[0.4, 0.9].flatMap(t => [[t, { chest: [0.02, 0.15, 0], r: { at: [-0.2, 1.28, 0.6], palm: [0.1, 1, 0], fingers: [0.05, 0.1, 1], el: [-0.5, -1, -0.1], ...open } }], [t + 0.25, { chest: [-0.02, 0.05, 0], head: [-0.05, 0, 0], r: { at: [-0.2, 1.36, 0.42], palm: [0.1, 0.5, -1], fingers: [0.05, 1, 0.3], el: [-0.5, -1, -0.1], ...claw } }]]), [1.6, {}]] },
  Whisper: { hit: 0.3, keys: [[0, {}], [0.45, { hip: [0.08, 0.05, 0], chest: [0.26, 0.12, 0], head: [0.2, 0.22, -0.08], p: [0, -0.04, 0.03], r: { at: [-0.1, 1.45, 0.3], palm: [0.8, 0, -0.4], fingers: [0.2, 1, 0.15], el: [-0.7, -1, 0.1], ...open } }], [1.4, { hip: [0.08, 0.05, 0], chest: [0.28, 0.14, 0], head: [0.22, 0.24, -0.08], p: [0, -0.04, 0.03], r: { at: [-0.1, 1.44, 0.31], palm: [0.8, 0, -0.4], fingers: [0.2, 1, 0.15], el: [-0.7, -1, 0.1], ...open } }], [1.85, {}]] },
  Yell: { hit: 0.35, keys: [[0, {}], [0.3, { chest: [-0.14, 0, 0], head: [-0.22, 0, 0], ...both({ at: [-0.13, 1.52, 0.18], palm: [0.8, 0, -0.5], fingers: [0.1, 0.9, 0.5], el: [-1, -0.6, 0], ...open }) }],
    [0.5, { hip: [0.05, 0, 0], chest: [0.16, 0, 0], head: [-0.12, 0, 0], p: [0, -0.05, 0.05], ...both({ at: [-0.12, 1.49, 0.25], palm: [0.9, 0, -0.4], fingers: [0.1, 0.75, 0.75], el: [-1, -0.6, 0], ...open }) }, "out"],
    ...run(0.6, 1.3, 7, u => ({ hip: [0.05, 0, 0], chest: [0.16 + S2(u * 3) * 0.02, 0, 0], head: [-0.12 + S2(u * 3) * 0.02, 0, 0], p: [0, -0.05, 0.05], ...both({ at: [-0.12, 1.49, 0.25], palm: [0.9, 0, -0.4], fingers: [0.1, 0.75, 0.75], el: [-1, -0.6, 0], ...open }) })), [1.75, {}]] },

  /* magic */
  Cast_Rise: { hit: 0.5, keys: [[0, {}], [0.35, { hip: [0.05, 0, 0], chest: [0.22, 0, 0], head: [0.2, 0, 0], p: [0, -0.12, 0], ...both({ at: [-0.3, 0.9, 0.36], palm: [0, 1, 0.1], fingers: [0.2, -0.2, 1], ...claw }) }],
    [0.95, { chest: [-0.16, 0, 0], head: [-0.32, 0, 0], p: [0, 0.01, 0.02], fl: { pitch: 0.1 }, fr: { pitch: 0.15 }, ...both({ at: [-0.42, 1.84, 0.26], palm: [0.15, 1, -0.2], fingers: [-0.45, 0.35, 0.8], el: [-0.8, -0.6, 0.3], ...open }) }],
    [1.4, { chest: [-0.18, 0, 0], head: [-0.34, 0, 0], p: [0, 0.01, 0.02], fl: { pitch: 0.1 }, fr: { pitch: 0.15 }, ...both({ at: [-0.43, 1.87, 0.25], palm: [0.15, 1, -0.2], fingers: [-0.45, 0.35, 0.8], el: [-0.8, -0.6, 0.3], ...open }) }], [1.9, {}]] },
  Cast_Burst: { hit: 0.42, keys: [[0, {}], [0.4, { hip: [0.12, 0, 0], chest: [0.36, 0, 0], head: [0.3, 0, 0], p: [0, -0.17, 0], ...both({ at: [-0.09, 1.0, 0.28], palm: [0.5, 0, -1], fingers: [0.4, 0.8, 0.3], el: [-1, -0.5, 0], ...claw }) }],
    [0.52, { hip: [0.12, 0, 0], chest: [0.38, 0, 0], head: [0.3, 0, 0], p: [0, -0.18, 0], ...both({ at: [-0.08, 0.99, 0.27], palm: [0.5, 0, -1], fingers: [0.4, 0.8, 0.3], el: [-1, -0.5, 0], ...claw }) }],
    [0.66, { hip: [-0.02, 0, 0], chest: [-0.14, 0, 0], head: [-0.05, 0, 0], p: [0, -0.1, 0.1], fl: { d: [0.04, 0, 0.16] }, fr: { d: [-0.05, 0, -0.06] }, ...both({ at: [-0.5, 1.46, 0.42], palm: [-0.4, 0, 1], fingers: [-0.45, 0.8, 0.1], el: [-0.5, -1, -0.1], ...open }) }, "in"],
    [1.05, { hip: [-0.02, 0, 0], chest: [-0.12, 0, 0], head: [-0.05, 0, 0], p: [0, -0.1, 0.1], fl: { d: [0.04, 0, 0.16] }, fr: { d: [-0.05, 0, -0.06] }, ...both({ at: [-0.52, 1.45, 0.42], palm: [-0.4, 0, 1], fingers: [-0.45, 0.8, 0.1], el: [-0.5, -1, -0.1], ...open }) }], [1.55, {}]] },
  Cast_Ward: { hit: 0.25, keys: [[0, {}], [0.32, { hip: [0.06, 0, 0], chest: [0.18, 0, 0], head: [0.06, 0, 0], p: [0, -0.15, 0.04], fl: { d: [0.02, 0, 0.14] }, fr: { d: [-0.04, 0, -0.16] }, ...both({ at: [-0.18, 1.4, 0.56], palm: fwd, fingers: [0.05, 1, 0.1], el: [-0.7, -1, 0], ...open }) }, "over"],
    ...run(0.45, 1.25, 8, u => { const s = S2(u * 4) * 0.01; return { hip: [0.06, 0, 0], chest: [0.19 + s, 0, 0], head: [0.08, 0, 0], p: [0, -0.16, 0.03 + s], fl: { d: [0.02, 0, 0.14] }, fr: { d: [-0.04, 0, -0.16] }, ...both({ at: [-0.18, 1.4 + s, 0.55 + s], palm: fwd, fingers: [0.05, 1, 0.1], el: [-0.7, -1, 0], ...open }) }; }), [1.75, {}]] },
  Cast_Summon: { hit: 0.75, keys: [[0, {}], ...run(0.4, 1.6, 18, u => { const a = u * Math.PI * 4, c = Math.cos(a), s = Math.sin(a); return { hip: [0.14, 0, 0], chest: [0.36, s * 0.06, 0], head: [0.3, 0, 0], p: [0, -0.16, -0.02], fr: { d: [-0.04, 0, -0.04] }, r: { at: [-0.25 + c * 0.1, 0.92, 0.4 + s * 0.1], palm: [0.1, -1, 0.1], fingers: [0.2, -0.1, 1], el: [-1, -0.2, -0.4], ...claw }, l: { at: [0.25 - c * 0.1, 0.92, 0.4 + s * 0.1], palm: [-0.1, -1, 0.1], fingers: [-0.2, -0.1, 1], el: [1, -0.2, -0.4], ...claw } }; }),
    [2.0, { chest: [-0.05, 0, 0], head: [-0.06, 0, 0], p: [0, -0.03, 0], ...both({ at: [-0.32, 1.34, 0.44], palm: [0, 1, 0], fingers: [0.1, 0, 1], ...open }) }, "in"], [2.2, { chest: [-0.05, 0, 0], head: [-0.06, 0, 0], p: [0, -0.03, 0], ...both({ at: [-0.32, 1.36, 0.44], palm: [0, 1, 0], fingers: [0.1, 0, 1], ...open }) }], [2.6, {}]] },
  Cast_Wave: { hit: 0.45, keys: [[0, {}], [0.4, { hip: [0, 0.2, 0], chest: [0.06, 0.55, 0], head: [0, 0.1, 0], p: [0.04, -0.07, 0], r: { at: [0.28, 1.22, 0.34], palm: [0.3, -0.5, -0.8], fingers: [1, 0.1, 0.1], el: [-0.5, -0.7, 0.6], ...claw }, l: { at: [0.38, 0.98, -0.02], g: "loose" } }],
    [0.66, { hip: [0.02, 0, 0], chest: [0.1, 0.05, 0], p: [0, -0.09, 0.05], r: { at: [-0.12, 1.36, 0.66], palm: [-0.4, -0.5, 0.7], fingers: [0.5, 0.1, 1], el: [-0.6, -0.8, 0], ...open }, l: { at: [0.38, 1.0, 0], g: "loose" } }, "in"],
    [0.9, { hip: [0, -0.25, 0], chest: [0.02, -0.55, 0], head: [0, -0.15, 0], p: [-0.04, -0.07, 0.03], r: { at: [-0.68, 1.42, 0.22], palm: [-0.7, -0.2, 0.4], fingers: [-0.7, 0.2, 0.7], el: [-0.2, -1, -0.4], ...open }, l: { at: [0.34, 1.05, 0.14], g: "loose" } }, "out"],
    [1.15, { hip: [0, -0.25, 0], chest: [0.02, -0.58, 0], head: [0, -0.15, 0], p: [-0.04, -0.07, 0.03], r: { at: [-0.68, 1.42, 0.18], palm: [-0.7, -0.2, 0.4], fingers: [-0.7, 0.2, 0.7], el: [-0.2, -1, -0.4], ...open }, l: { at: [0.34, 1.05, 0.14], g: "loose" } }], [1.6, {}]] },
  Cast_Beam: { hit: 0.32, keys: [[0, {}], [0.34, { hip: [0, -0.2, 0], chest: [0.05, -0.35, 0], head: [0.05, 0, 0], p: [0, -0.09, -0.06], r: { at: [-0.26, 1.12, 0.12], palm: [1, 0, 0.4], fingers: [0, 0.6, 1], ...claw }, l: { at: [-0.12, 1.18, 0.2], palm: [-0.8, 0, -0.4], fingers: [0, 0.6, 1], ...claw } }],
    [0.52, { hip: [0.08, 0, 0], chest: [0.2, 0, 0], head: [0.02, 0, 0], p: [0, -0.13, 0.12], fl: { d: [0, 0, 0.2] }, fr: { d: [-0.03, 0, -0.1] }, ...both({ at: [-0.09, 1.22, 0.7], palm: [0.25, 0, 1], fingers: [-0.55, 0.8, 0.15], el: [-1, -0.8, 0], ...open }) }, "in"],
    ...run(0.6, 1.6, 12, u => { const s = S2(u * 6) * 0.008; return { hip: [0.08, 0, 0], chest: [0.21 + s, 0, 0], head: [0.03, 0, 0], p: [0, -0.14, 0.11 + s], fl: { d: [0, 0, 0.2] }, fr: { d: [-0.03, 0, -0.1] }, ...both({ at: [-0.09, 1.22 + s, 0.69 + s], palm: [0.25, 0, 1], fingers: [-0.55, 0.8, 0.15], el: [-1, -0.8, 0], ...open }) }; }), [2.05, {}]] },
  Cast_Touch: { hit: 0.42, keys: [[0, {}], [0.6, { hip: [0.06, 0.12, 0], chest: [0.2, 0.32, 0], head: [0.12, 0, 0], p: [0, -0.06, 0.14], fl: { d: [0, 0, 0.18] }, fr: { pitch: 0.3 }, r: { at: [-0.1, 1.26, 0.76], palm: [0.15, -1, 0.35], fingers: [0.05, 0.2, 1], el: [-0.6, -1, -0.1], ...open }, l: { at: [0.24, 1.14, 0.2], palm: [-0.5, 0, -1], fingers: [-0.8, 0.5, 0], ...open } }], [1.15, { hip: [0.06, 0.12, 0], chest: [0.21, 0.33, 0], head: [0.13, 0, 0], p: [0, -0.06, 0.14], fl: { d: [0, 0, 0.18] }, fr: { pitch: 0.3 }, r: { at: [-0.1, 1.25, 0.76], palm: [0.15, -1, 0.35], fingers: [0.05, 0.2, 1], el: [-0.6, -1, -0.1], ...open }, l: { at: [0.24, 1.14, 0.2], palm: [-0.5, 0, -1], fingers: [-0.8, 0.5, 0], ...open } }], [1.65, {}]] },
  Staff_Cast: { hit: 0.44, keys: [[0, POLE], [0.42, { chest: [-0.12, -0.25, 0], head: [-0.12, 0, 0], p: [0, -0.02, -0.04], r: { at: [-0.3, 1.62, 0.2], blade: [0, 1, -0.2], el: [-0.9, -0.4, 0], g: "fist" }, l: { at: [0.3, 1.24, 0.36], palm: [0, 0.8, 0.4], fingers: [0, 0.2, 1], ...claw } }],
    [0.64, { hip: [0.08, 0.05, 0], chest: [0.2, 0.2, 0], head: [0.02, 0, 0], p: [0, -0.1, 0.12], fl: { d: [0, 0, 0.18] }, fr: { pitch: 0.2 }, r: { at: [-0.14, 1.4, 0.64], blade: [0.05, 0.8, 0.7], el: [-0.8, -0.8, 0], g: "fist" }, l: { at: [0.44, 1.2, 0.02], ...open } }, "in"],
    [1.05, { hip: [0.08, 0.05, 0], chest: [0.21, 0.22, 0], head: [0.02, 0, 0], p: [0, -0.1, 0.12], fl: { d: [0, 0, 0.18] }, fr: { pitch: 0.2 }, r: { at: [-0.14, 1.39, 0.64], blade: [0.05, 0.78, 0.72], el: [-0.8, -0.8, 0], g: "fist" }, l: { at: [0.44, 1.18, 0.02], ...open } }], [1.55, POLE]] },
};
/* ---------- In a fight ----------

   Guards: how somebody stands while a fight is on: one foot ahead, knees bent,
   weight low, what they hold up and toward the foe.  All are written with the
   main thing in the right hand; "_L" serves the other one.  STIR keeps them alive:
   the weight goes from foot to foot, the hands and the chest rise and sink. */
const STEP = (deep, more) => ({ hip: [0.07, -0.38, 0], chest: [0.17, -0.42, 0], head: [0.06, -0.04, 0], p: [0, -0.1 - deep, 0.02], fl: { d: [0.04, 0, 0.19], yaw: 0.02 }, fr: { d: [-0.06, 0, -0.17], yaw: -0.55, pitch: 0.12 }, ...more });
const OUT = { at: [0.3, 1.1, 0.36], palm: [-0.35, -0.75, 0.55], fingers: [-0.15, 0.35, 1], el: [0.8, -0.8, -0.2], g: "claw" };
const STANCE = {
  Guard_Blade: STEP(0.09, { r: { at: [-0.27, 1.08, 0.33], blade: [0.18, 0.74, 0.66], el: [-0.75, -0.8, -0.35], g: "fist" }, l: OUT }),
  Guard_Shield: STEP(0.1, { chest: [0.2, -0.32, 0], l: { at: [0.1, 1.16, 0.4], fingers: [-1, 0.1, 0.15], blade: up, el: [0.75, -0.7, 0.1], g: "fist" }, r: { at: [-0.4, 1.2, 0.02], blade: [0.12, 0.92, 0.32], el: [-0.85, -0.45, -0.5], g: "fist" } }),
  Guard_Two: STEP(0.09, { h: { at: [-0.12, 1.0, 0.3], dir: [0.14, 0.76, 0.62], gap: 0.19 } }),
  Guard_Pike: STEP(0.09, { hip: [0.06, -0.5, 0], chest: [0.16, -0.62, 0], h: { at: [-0.25, 0.98, 0.04], dir: [0.17, 0.16, 1], gap: -0.4 }, r: { el: [-0.7, -0.5, -0.7] } }),
  Guard_Staff: STEP(0.07, { h: { at: [-0.08, 1.16, 0.33], dir: [-0.38, 0.88, 0.22], gap: 0.42 }, r: { el: [-0.8, -0.6, -0.2] } }),
  Guard_Bow: STEP(0.07, { hip: [0.05, -0.55, 0], chest: [0.12, -0.75, 0], l: { at: [0.16, 1.08, 0.44], blade: [0.3, 0.88, 0.25], el: [0.7, -0.7, -0.1], g: "fist" }, r: { at: [-0.02, 1.08, 0.3], fingers: [0.5, 0.05, 1], palm: [0.6, -0.5, -0.3], el: [-0.9, -0.5, -0.3], g: "claw" } }),
  Guard_Gun: STEP(0.07, { r: LONG.r, l: LONG.l }),
  Guard_Fist: STEP(0.09, { r: { at: [-0.12, 1.2, 0.26], fingers: [0.35, 0.75, 0.6], palm: [0.8, 0, -0.5], el: [-0.6, -1, 0], g: "fist" }, l: { at: [0.12, 1.24, 0.42], fingers: [-0.3, 0.7, 0.7], palm: [-0.8, 0, -0.5], el: [0.6, -1, 0], g: "fist" } }),
  /* empty hands: low and apart, open, as somebody stands who is about to cast */
  Guard_Bare: STEP(0.09, { r: { at: [-0.36, 0.98, 0.26], palm: [0.35, -0.25, 0.8], fingers: [-0.1, 0.35, 1], el: [-0.85, -0.6, -0.5], g: "claw" }, l: { at: [0.24, 1.14, 0.46], palm: [-0.35, -0.35, 0.8], fingers: [-0.1, 0.7, 0.7], el: [0.8, -0.8, -0.1], g: "claw" } }),
};
const moved = (a, y, z) => a && a.at ? { ...a, at: [a.at[0], a.at[1] + y, a.at[2] + z] } : a;
const stir = (P, u, k = 1) => { const s = S2(u) * k, b = Math.cos(u * Math.PI * 4) * k, c = Math.cos(u * Math.PI * 2) * k; return { ...P, p: [P.p[0] + s * 0.014, P.p[1] - 0.008 + b * 0.009, P.p[2] + c * 0.018], hip: [P.hip[0], P.hip[1] + s * 0.03, P.hip[2]], chest: [P.chest[0] + b * 0.018, P.chest[1] + s * 0.05, P.chest[2] - s * 0.015],
  ...(P.r && P.r.at ? { r: moved(P.r, b * 0.012 + s * 0.008, c * 0.014) } : P.r ? { r: P.r } : {}), ...(P.l && P.l.at ? { l: moved(P.l, b * 0.012 - s * 0.008, c * 0.012) } : P.l ? { l: P.l } : {}), ...(P.h ? { h: moved(P.h, b * 0.011, c * 0.014) } : {}) }; };
const held = (P, T, n, k = 1) => ({ hit: 0.1, keys: run(0, T, n, u => stir(P, u * Math.max(1, Math.round(T / 1.2)), k)) });
for (const n in STANCE) MADE[n] = { keys: run(0, 2.7, 12, u => stir(STANCE[n], u)) };

/* What people do about a blow, a fire or a spell.  These are poses held with a
   tremble: the actor fades into them quickly and out of them slowly. */
const LOWHAND = { at: [-0.42, 0.98, 0.02], blade: [-0.1, 0.8, 0.55], el: [-0.7, -0.5, -0.7], g: "fist" };
const BACK = { p: [-0.02, -0.22, -0.17], fl: { d: [0.05, 0, 0.16], yaw: 0.05 }, fr: { d: [-0.1, 0, -0.34], yaw: -0.6, pitch: 0.1 } };
Object.assign(MADE, {
  Brace_Shield: held({ ...BACK, hip: [0.06, -0.42, 0], chest: [0.24, -0.38, 0], head: [0.34, 0.05, 0.05], l: { at: [-0.03, 1.27, 0.36], fingers: [-1, 0.12, 0.1], blade: up, el: [0.75, -0.6, 0.25], g: "fist", up: 0.12 }, r: LOWHAND }, 1.8, 12, 0.7),
  Brace_Arm: held({ ...BACK, hip: [-0.02, -0.5, 0], chest: [0.02, -0.62, 0.04], head: [0.2, -0.22, 0.08], l: { at: [-0.06, 1.4, 0.36], palm: [0.15, 0.1, 1], fingers: [-0.85, 0.55, 0.05], el: [0.75, -0.35, 0.45], g: "open", up: 0.12 }, r: LOWHAND }, 1.8, 12, 0.7),
  Brace_Two: held({ ...BACK, hip: [0.02, -0.4, 0], chest: [0.1, -0.45, 0], head: [0.26, -0.1, 0.05], h: { at: [-0.2, 1.24, 0.38], dir: [0.72, 0.66, 0.1], gap: -0.38 }, r: { el: [-0.9, -0.5, 0] }, l: { el: [0.9, -0.3, 0.2] } }, 1.8, 12, 0.7),
  /* the heat is ahead: turned half away, an arm up against it */
  Flinch: held({ hip: [0.0, -0.55, 0.02], chest: [0.1, -0.95, 0.12], head: [0.3, -0.75, 0.16], p: [-0.05, -0.22, -0.2], fl: { d: [0.04, 0, 0.1], yaw: -0.15 }, fr: { d: [-0.14, 0, -0.38], yaw: -0.75, pitch: 0.1 }, l: { at: [0.02, 1.42, 0.4], palm: [0.25, 0.15, 1], fingers: [-0.55, 0.85, 0.05], el: [0.75, -0.3, 0.5], g: "open", up: 0.16 }, r: LOWHAND }, 1.2, 10),
  /* on the side of the free hand */
  Flinch_Side: held({ hip: [0.04, -0.16, 0.12], chest: [0.16, -0.36, 0.3], head: [0.24, -0.5, 0.26], p: [-0.16, -0.21, -0.03], fl: { d: [0.05, 0, 0.06], yaw: 0.1, pitch: 0.12 }, fr: { d: [-0.3, 0, -0.06], yaw: -0.5 }, l: { at: [0.3, 1.4, 0.26], palm: [1, 0.15, 0.25], fingers: [-0.1, 1, 0.15], el: [0.6, -0.6, 0.5], g: "open", up: 0.2 }, r: LOWHAND }, 1.2, 10),
  /* on the other side: the free arm comes across */
  Flinch_Cross: held({ hip: [0.04, 0.22, -0.1], chest: [0.16, 0.4, -0.26], head: [0.26, 0.52, -0.2], p: [0.15, -0.21, -0.04], fl: { d: [0.3, 0, -0.02], yaw: 0.4 }, fr: { d: [-0.05, 0, 0.04], yaw: -0.2, pitch: 0.12 }, l: { at: [-0.14, 1.42, 0.34], palm: [-0.8, 0.15, 0.6], fingers: [-0.35, 0.95, 0.05], el: [0.5, -0.5, 0.7], g: "open", up: 0.16 }, r: { ...LOWHAND, at: [-0.42, 1.0, 0.1] } }, 1.2, 10),
  /* behind them: ducked, a hand over the neck */
  Flinch_Duck: held({ hip: [0.24, 0.12, 0.03], chest: [0.5, 0.2, 0.05], head: [0.62, 0.3, 0.08], p: [0.02, -0.3, -0.02], fl: { d: [0.07, 0, 0.26] }, fr: { d: [-0.08, 0, -0.16], yaw: -0.3, pitch: 0.35 }, l: { at: [0.13, 1.42, 0.14], palm: [-0.7, -0.3, -0.5], fingers: [-0.5, 0.35, -0.7], el: [0.8, 0.25, 0.5], g: "open", up: 0.2 }, r: { ...LOWHAND, at: [-0.4, 0.9, 0.16] } }, 1.2, 10),
  /* on fire: thrown back, then the free hand beats at chest, arm and thigh while the feet stagger */
  Burning: { hit: 0.05, keys: (() => {
    const pat = (at, palm, P) => ({ hip: [0.1, 0.1, 0], chest: [0.34, 0.3, 0.06], head: [0.48, 0.05, 0.05], p: [0.02, -0.16, -0.12], fl: { d: [0.05, 0, 0.1] }, fr: { d: [-0.1, 0, -0.26], yaw: -0.4 }, r: { at: [-0.5, 1.05, 0.16], blade: [-0.25, 0.7, 0.6], el: [-0.8, -0.3, -0.5], g: "fist" }, l: { at, palm, fingers: [-1, -0.15, 0.1], el: [0.8, -0.2, 0.4], g: "open" }, ...P });
    const off = P => pat([0.16, 1.22, 0.46], [-0.4, -0.2, -0.9], P), hit = [0, 0, -1];
    return [[0, { hip: [-0.1, 0.1, -0.04], chest: [-0.24, 0.3, -0.12], head: [-0.32, 0.2, -0.1], p: [0.02, -0.1, -0.16], fl: { d: [0.02, 0, 0.02], pitch: 0.15 }, fr: { d: [-0.08, 0, -0.32], yaw: -0.4 }, l: { at: [0.52, 1.34, 0.2], palm: [0.2, 0, 1], fingers: [0.6, 0.8, 0.1], el: [0.6, -0.8, -0.1], g: "open" }, r: { at: [-0.56, 1.2, 0.14], blade: [-0.4, 0.85, 0.2], el: [-0.7, -0.6, -0.3], g: "fist" } }],
      [0.28, off()], [0.4, pat([-0.04, 1.14, 0.2], hit), "in"], [0.54, off({ chest: [0.3, 0.42, 0.1] })], [0.66, pat([-0.26, 1.12, 0.2], [-0.6, 0, -0.8], { chest: [0.36, 0.5, 0.12], head: [0.42, -0.3, 0.12] }), "in"],
      [0.84, off({ chest: [0.5, 0.1, -0.05], p: [0.08, -0.22, -0.16], fl: { d: [0.16, 0, -0.06], yaw: 0.2 } })], [0.96, pat([0.13, 0.78, 0.24], [0, -0.35, -1], { chest: [0.66, 0.02, -0.08], head: [0.7, 0.15, 0], p: [0.08, -0.25, -0.18], fl: { d: [0.16, 0, -0.06], yaw: 0.2 } }), "in"], [1.1, off({ chest: [0.56, 0.05, -0.08], p: [0.08, -0.24, -0.18], fl: { d: [0.16, 0, -0.06], yaw: 0.2 } })], [1.22, pat([0.1, 0.84, 0.26], [0, -0.3, -1], { chest: [0.64, 0, -0.1], head: [0.68, 0.15, 0], p: [0.08, -0.25, -0.18], fl: { d: [0.16, 0, -0.06], yaw: 0.2 } }), "in"],
      [1.42, off({ chest: [0.22, 0.45, 0.1], p: [0, -0.15, -0.2], fr: { d: [-0.14, 0, -0.42], yaw: -0.4 } })], [1.54, pat([-0.08, 1.16, 0.2], hit, { p: [0, -0.16, -0.2], fr: { d: [-0.14, 0, -0.42], yaw: -0.4 } }), "in"], [1.7, off({ p: [0, -0.15, -0.18], fr: { d: [-0.14, 0, -0.42], yaw: -0.4 } })], [1.82, pat([-0.02, 1.1, 0.2], hit, { p: [0, -0.16, -0.16], fr: { d: [-0.14, 0, -0.42], yaw: -0.4 } }), "in"], [2.4, STANCE.Guard_Blade]];
  })() },
  /* the fire is gathered behind the shoulder and thrown with the whole body: the weight goes from the back foot to the front one */
  Cast_Hurl: { hit: 0.345, keys: [[0, STANCE.Guard_Bare],
    [0.28, { hip: [-0.03, -0.42, 0], chest: [-0.02, -0.9, 0.05], head: [0.05, -0.05, 0], p: [-0.03, -0.14, -0.09], fl: { d: [0.04, 0, 0.17] }, fr: { d: [-0.06, 0, -0.17], yaw: -0.6 }, r: { at: [-0.44, 1.3, -0.16], palm: [0.25, 0.75, 0.55], fingers: [-0.35, 0.55, -0.5], el: [-0.85, -0.5, -0.4], g: "claw" }, l: { at: [0.12, 1.24, 0.5], palm: [-0.1, -0.2, 1], fingers: [-0.1, 1, 0.3], el: [0.7, -0.9, 0], g: "open" } }],
    [0.38, { hip: [-0.03, -0.44, 0], chest: [-0.03, -0.95, 0.05], head: [0.05, -0.05, 0], p: [-0.03, -0.15, -0.1], fl: { d: [0.04, 0.02, 0.19] }, fr: { d: [-0.06, 0, -0.17], yaw: -0.6 }, r: { at: [-0.45, 1.32, -0.19], palm: [0.25, 0.75, 0.55], fingers: [-0.35, 0.55, -0.5], el: [-0.85, -0.5, -0.4], g: "claw" }, l: { at: [0.13, 1.23, 0.5], palm: [-0.1, -0.2, 1], fingers: [-0.1, 1, 0.3], el: [0.7, -0.9, 0], g: "open" } }],
    [0.52, { hip: [0.13, 0.12, 0], chest: [0.26, 0.48, 0], head: [0.03, 0, 0], p: [0.01, -0.14, 0.11], fl: { d: [0.04, 0, 0.27] }, fr: { d: [-0.05, 0, -0.17], yaw: -0.4, pitch: 0.45 }, r: { at: [-0.08, 1.3, 1.02], palm: [0.05, -0.75, 0.65], fingers: [0, 0.5, 0.85], el: [-0.7, -0.9, 0], g: "open" }, l: { at: [0.46, 0.98, -0.12], palm: [0, -0.6, -0.8], fingers: [0.5, -0.35, -0.5], el: [0.7, 0, -0.7], g: "claw" } }, "in"],
    [0.98, { hip: [0.13, 0.13, 0], chest: [0.28, 0.52, 0], head: [0.03, 0, 0], p: [0.01, -0.15, 0.12], fl: { d: [0.04, 0, 0.27] }, fr: { d: [-0.05, 0, -0.17], yaw: -0.4, pitch: 0.45 }, r: { at: [-0.08, 1.28, 1.02], palm: [0.05, -0.8, 0.6], fingers: [0, 0.4, 0.9], el: [-0.7, -0.9, 0], g: "open" }, l: { at: [0.46, 0.97, -0.13], palm: [0, -0.6, -0.8], fingers: [0.5, -0.35, -0.5], el: [0.7, 0, -0.7], g: "claw" } }], [1.45, STANCE.Guard_Bare]] },
});

/* A shield beside the body, its face outward: nothing of the body can be in it, however it bends (see "The shield arm" in acts.js) */
const BESIDE = { l: { at: [0.44, 1.08, 0.2], fingers: [0.12, 0.12, 1], blade: [0.14, 1, 0], el: [0.75, -0.8, -0.5], g: "fist", f: 1 } };
/* The blow with the board: a coil on the back foot, then hips, shoulder and board go in together over the front one, and back into the guard */
const RAM = (y, z, more) => ({ hip: [0.12, -0.55, 0], chest: [0.3, -0.85, 0.04], head: [0.06, 0.1, 0], p: [0.01, -0.21, 0.2], fl: { d: [0.04, 0, 0.36], yaw: 0.02 }, fr: { d: [-0.06, 0, -0.17], yaw: -0.55, pitch: 0.5 }, l: { at: [-0.02, y, z], fingers: [-1, 0.05, 0.1], blade: [0, 1, 0.12], el: [0.9, -0.45, 0.2], g: "fist", up: 0.1 }, r: { at: [-0.46, 1.1, -0.12], blade: [0.05, 0.8, 0.55], el: [-0.8, -0.4, -0.7], g: "fist" }, ...more });
Object.assign(MADE, {
  Shield_Side: { keys: [[0, BESIDE], [0.1, BESIDE]] },
  Shield_Bash: { hit: 0.32, keys: [[0, STANCE.Guard_Shield],
    [0.17, { ...STANCE.Guard_Shield, hip: [0.02, -0.16, 0], chest: [0.1, 0.14, -0.04], head: [0.12, -0.08, 0], p: [-0.02, -0.23, -0.13], fl: { d: [0.04, 0.02, 0.21], yaw: 0.02 }, l: { at: [0.15, 1.17, 0.3], fingers: [-1, 0.1, 0.2], blade: up, el: [0.8, -0.65, -0.1], g: "fist" } }, "out"],
    [0.31, RAM(1.25, 0.72), "in"], [0.4, RAM(1.24, 0.75, { p: [0.01, -0.22, 0.23] }), "out"], [0.56, RAM(1.22, 0.68, { p: [0.01, -0.21, 0.19] })], [0.98, STANCE.Guard_Shield]] },
});
/* One arm does it, with a weapon in the hand: where the open palm would push the weapon points, else it is lifted upright */
const ARMED = { Cast_Beam: [0.05, 0.12, 1], Cast_Burst: [-0.3, 1, 0.25], Cast_Rise: [-0.12, 1, 0.1], Cast_Touch: [0.1, 1, 0.35], Cast_Ward: [0.04, 1, 0.12], Cast_Summon: [-0.1, 0.55, 1], Cast_Wave: [-0.1, 0.8, 0.7], Yell: [-0.1, 1, 0.05] };
for (const n in ARMED) MADE["Armed_" + n] = { ...MADE[n], keys: MADE[n].keys.map(([t, P, e]) => {
  if (!P.r || !P.r.at) return [t, P, e];
  const r = { at: n === "Yell" ? [-0.38, P.r.at[1] + 0.06, P.r.at[2] + 0.08] : n === "Cast_Ward" ? [-0.24, 1.26, P.r.at[2]] : P.r.at, el: P.r.el || [-0.7, -0.8, -0.2], blade: ARMED[n], g: "fist" }, { l, ...rest } = P;
  return [t, { ...rest, r }, e];
}) };

/* ---------- Sitting on things that move ----------

   In "drive", "saddle" and "behind" F.root is the seat itself: the point the
   figure sits on.  In "top" it is the roof under the feet.  Each seat has four
   loops, by how hard it moves: still, walk, trot, gallop.                     */

const SEAT = 0.84;                          /* from the seat to where a standing figure's soles would be */
const rein = (x, y, z) => ({ at: [x, y, z], fingers: [0.35, -0.1, 1], blade: [0.25, 1, 0.1], el: [-0.45, -1, -0.5], g: "fist", f: 1 });
const RIDE = {
  drive: { p: [0, -SEAT, -0.02], hip: [-0.04, 0, 0], chest: [0.12, 0, 0], head: [0.04, 0, 0], fl: { d: [-0.02, -0.4, 0.44], pitch: -0.12, knee: [0.12, 1, 0.8], still: 1 }, fr: { d: [0.0, -0.4, 0.5], pitch: -0.12, knee: [-0.12, 1, 0.8], still: 1 }, r: rein(-0.1, 1.07, 0.4), l: mir(rein(-0.1, 1.07, 0.4)) },
  saddle: { p: [0, -SEAT, 0], hip: [0.03, 0, 0], chest: [0.07, 0, 0], head: [0.03, 0, 0], fl: { d: [0.21, -0.62, 0.08], pitch: -0.08, yaw: 0.12, knee: [0.75, 0.25, 1], still: 1 }, fr: { d: [-0.21, -0.62, 0.12], pitch: -0.08, yaw: -0.02, knee: [-0.75, 0.25, 1], still: 1 }, r: rein(-0.065, 0.99, 0.34), l: mir(rein(-0.065, 0.99, 0.34)) },
  top: { p: [0, -0.1, 0], hip: [0.05, 0, 0], chest: [0.14, 0, 0], head: [0.02, 0, 0], fl: { d: [0.1, 0, 0.1], yaw: 0.15, still: 1 }, fr: { d: [-0.1, 0, -0.08], yaw: -0.1, still: 1 }, r: { at: [-0.5, 1.03, 0.16], palm: [0.3, -1, 0], fingers: [-0.5, -0.3, 1], el: [-0.6, -0.5, -0.8], g: "loose", f: 1 }, l: { at: [0.5, 1.05, 0.2], palm: [-0.3, -1, 0], fingers: [0.5, -0.3, 1], el: [0.6, -0.5, -0.8], g: "loose", f: 1 } },
};
RIDE.behind = { ...RIDE.saddle, chest: [0.12, 0, 0], ...both({ at: [-0.17, 1.06, 0.33], palm: [1, 0, 0.1], fingers: [0.2, -0.1, 1], el: [-0.8, -0.6, -0.3], g: "loose", f: 1 }) };
export const SEATS = Object.keys(RIDE);
/* seconds a cycle, up and down, forward and back, side to side, leaning in */
const SWING = [[2.8, 0.004, 0.012, 0.004, 0], [1.15, 0.012, 0.022, 0.035, 0.02], [0.78, 0.034, 0.03, 0.03, 0.06], [0.56, 0.042, 0.1, 0.02, 0.2]];
for (const seat of SEATS) SWING.forEach(([T, bob, rock, sway, lean], i) => {
  const P = RIDE[seat], k = seat === "drive" ? 0.75 : seat === "top" ? 0.9 : 1, twice = i === 1 || i === 2 ? 2 : 1, long = i === 0 ? 1 : 2;
  const len = seat === "drive" && i === 3 ? 0.4 : lean * (seat === "top" ? 0.7 : 1);
  MADE["Ride_" + seat + "_" + i] = { keys: run(0, T * long, 14 * long, u0 => {
    const u = (u0 * long) % 1, b = S2(u * twice), r = S2(u + 0.2), s = S2(u0) * k, up1 = bob * k * b;
    const L = seat === "drive" ? Math.min(0.16, len) : len;
    return { ...P, p: [P.p[0] + s * sway * 0.9, P.p[1] + up1 - (seat === "top" ? i * 0.02 : 0) + (seat !== "top" && seat !== "drive" && i === 3 ? 0.06 : 0), P.p[2] + r * rock * 0.25 * k],
      hip: [P.hip[0] + r * rock * 0.5 * k + L * 0.6, 0, s * sway], chest: [P.chest[0] + r * rock * k + L, s * sway * 0.6, -s * sway * 0.7], head: [P.head[0] - r * rock * 0.4 * k, 0, s * sway * 0.2] };
  }) };
});

/* the driver's hands */
const D0 = RIDE.drive, hands = (x, y, z, more) => ({ r: rein(-x, y, z), l: mir(rein(-x, y, z)), ...more });
Object.assign(MADE, {
  Reins_Flick: { hit: 0.42, keys: [[0, D0], [0.2, { ...D0, chest: [0.04, 0, 0], ...hands(0.1, 1.34, 0.34) }], [0.32, { ...D0, chest: [0.2, 0, 0], head: [0.02, 0, 0], ...hands(0.11, 0.98, 0.52) }, "in"], [0.44, { ...D0, chest: [0.2, 0, 0], ...hands(0.1, 1.06, 0.5) }, "out"], [0.8, D0]] },
  Reins_Pull: { hit: 0.4, keys: [[0, D0], [0.4, { ...D0, hip: [-0.2, 0, 0], chest: [-0.32, 0, 0], head: [0.05, 0, 0], ...hands(0.12, 1.2, 0.2) }, "out"], [0.95, { ...D0, hip: [-0.24, 0, 0], chest: [-0.38, 0, 0], head: [0.05, 0, 0], ...hands(0.13, 1.22, 0.17) }], [1.4, D0]] },
  Reins_Cut: { hit: 0.15, keys: [[0, D0], [0.13, { ...D0, hip: [0.12, 0, 0], chest: [0.42, 0.05, 0], head: [0.05, 0, 0], ...hands(0.1, 1.12, 0.62) }, "out"],
    [0.36, { ...D0, hip: [-0.16, 0, 0], chest: [-0.36, 0.1, 0.05], head: [-0.05, 0, 0], r: { at: [-0.5, 1.5, 0.25], palm: [0, 0, 1], fingers: [-0.4, 1, 0.2], el: [-0.7, -1, 0], g: "open", f: 1 }, l: { at: [0.46, 1.36, 0.36], palm: [0, 0, 1], fingers: [0.4, 1, 0.2], el: [0.7, -1, 0], g: "open", f: 1 } }],
    [0.75, { ...D0, chest: [0.26, -0.1, 0], head: [0.12, 0, 0], r: { at: [-0.3, 0.98, 0.28], palm: [0, -1, 0], fingers: [0, -0.2, 1], el: [-0.8, -0.5, -0.4], g: "claw", f: 1 }, l: { at: [0.24, 1.02, 0.4], palm: [0, -1, 0], fingers: [0, -0.2, 1], el: [0.8, -0.5, -0.4], g: "claw", f: 1 } }],
    [1.05, { ...D0, chest: [0.26, 0.1, 0], head: [0.14, 0.1, 0], r: { at: [-0.3, 0.98, 0.28], palm: [0, -1, 0], fingers: [0, -0.2, 1], el: [-0.8, -0.5, -0.4], g: "claw", f: 1 }, l: { at: [0.24, 1.02, 0.4], palm: [0, -1, 0], fingers: [0, -0.2, 1], el: [0.8, -0.5, -0.4], g: "claw", f: 1 } }], [1.5, D0]] },
  Carry_Blade: { keys: [[0, { r: { at: [-0.36, 1.13, 0.22], blade: [-0.08, 1, 0.4], el: [-0.7, -0.9, -0.5], g: "fist" } }], [1.2, { r: { at: [-0.36, 1.12, 0.22], blade: [-0.08, 1, 0.43], el: [-0.7, -0.9, -0.5], g: "fist" } }], [2.4, { r: { at: [-0.36, 1.13, 0.22], blade: [-0.08, 1, 0.4], el: [-0.7, -0.9, -0.5], g: "fist" } }]] },
  /* a cut down past the horse's shoulder */
  Ride_Slash: { hit: 0.42, keys: [[0, { r: { at: [-0.36, 1.13, 0.22], blade: [-0.08, 1, 0.4], el: [-0.7, -0.9, -0.5], g: "fist" }, l: { at: [0.14, 1.05, 0.34], g: "loose" } }],
    [0.34, { hip: [-0.04, -0.1, 0], chest: [-0.1, -0.5, 0.1], head: [0, -0.1, 0], r: { at: [-0.42, 1.78, -0.1], blade: [0.2, 0.7, -0.7], el: [-1, -0.1, 0.1], g: "fist" }, l: { at: [0.16, 1.08, 0.34], g: "loose" } }],
    [0.5, { hip: [0.06, -0.05, 0.08], chest: [0.3, -0.25, 0.32], head: [0.05, -0.1, 0], r: { at: [-0.62, 1.16, 0.62], blade: [-0.35, -0.15, 1], fingers: [-0.2, -0.8, 0.5], el: [-0.8, -0.3, -0.4], g: "fist" }, l: { at: [0.18, 1.08, 0.3], g: "loose" } }, "in"],
    [0.66, { hip: [0.06, -0.1, 0.08], chest: [0.32, -0.6, 0.36], head: [0.05, -0.15, 0], r: { at: [-0.78, 0.86, -0.04], blade: [-0.4, -0.7, -0.55], el: [-0.6, 0.3, -0.6], g: "fist" }, l: { at: [0.2, 1.1, 0.28], g: "loose" } }, "out"],
    [0.8, { hip: [0.05, -0.1, 0.06], chest: [0.26, -0.58, 0.3], head: [0.05, -0.12, 0], r: { at: [-0.78, 0.88, -0.1], blade: [-0.45, -0.65, -0.6], el: [-0.6, 0.3, -0.6], g: "fist" }, l: { at: [0.2, 1.1, 0.28], g: "loose" } }],
    [1.2, { r: { at: [-0.36, 1.13, 0.22], blade: [-0.08, 1, 0.4], el: [-0.7, -0.9, -0.5], g: "fist" }, l: { at: [0.14, 1.05, 0.34], g: "loose" } }]] },
  Lean_Away: { hit: 0.3, keys: [[0, {}], [0.26, { chest: [0.42, 0.25, -0.4], hip: [0.15, 0.1, -0.12], head: [0.3, 0, -0.1], r: { at: [-0.12, 1.4, 0.4], g: "claw", palm: [0, 0, 1], fingers: [0.2, 1, 0.2] }, l: { at: [0.3, 1.08, 0.36], g: "claw" } }, "out"], [0.55, { chest: [0.45, 0.25, -0.4], hip: [0.15, 0.1, -0.12], head: [0.3, 0, -0.1], r: { at: [-0.12, 1.38, 0.4], g: "claw", palm: [0, 0, 1], fingers: [0.2, 1, 0.2] }, l: { at: [0.3, 1.06, 0.36], g: "claw" } }], [1, {}]] },
  Hitch: { hit: 0.6, keys: [[0, {}], ...run(0.4, 2.0, 12, u => { const a = S2(u * 3), b = Math.cos(u * Math.PI * 6); return { hip: [0.08, 0, 0], chest: [0.26, a * 0.04, 0], head: [0.3, 0, 0], p: [0, -0.06, 0.04], fl: { d: [0, 0, 0.12] }, r: { at: [-0.09 + a * 0.05, 1.12 + b * 0.04, 0.44], palm: [0.8, -0.3, 0], fingers: [0.4, 0.1, 1], el: [-0.8, -0.7, -0.2], ...claw }, l: { at: [0.09 + a * 0.03, 1.1 - b * 0.04, 0.44], palm: [-0.8, -0.3, 0], fingers: [-0.4, 0.1, 1], el: [0.8, -0.7, -0.2], ...claw } }; }),
    [2.2, { hip: [-0.02, 0, 0], chest: [-0.02, 0, 0], head: [0.15, 0, 0], p: [0, -0.06, -0.05], fl: { d: [0, 0, 0.12] }, ...both({ at: [-0.14, 1.12, 0.34], fingers: [0.2, 0, 1], blade: up, g: "fist" }) }, "out"], [2.7, {}]] },
});

/* ---------- Moves that travel ----------

   These depend on how high and how far, so they are written on demand and
   kept under a name of their own.  Each has path(t): where F.root should be t
   seconds in, { f, y, turn }: f the part of the way along the ground, y metres
   up, turn the part of the way from the old heading to the new one.           */

const DYN = new Map();
const specOf = name => MADE[name] || DYN.get(name);
export const spec = specOf;
function once(name, make) {
  if (!DYN.has(name)) {
    const s = make();
    if (!s.path) s.path = t => {
      let j = 0;
      while (j < s.keys.length - 2 && t > s.keys[j + 1][0]) j++;
      const [t0, a] = s.keys[j], [t1, b, e] = s.keys[j + 1], u = (EASE[e] || EASE.io)(Math.min(1, Math.max(0, (t - t0) / (t1 - t0 || 1)))), A = a.root, B = b.root;
      return { f: (A[0] + (B[0] - A[0]) * u) / (s.span || 1), y: A[1] + (B[1] - A[1]) * u, turn: ((A[2] || 0) + ((B[2] || 0) - (A[2] || 0)) * u) / (s.quarter || 1) };
    };
    DYN.set(name, s);
  }
  return name;
}
const r1 = (x, step = 0.05) => Math.round(x / step) * step;
const id1 = x => String(Math.round(x * 100));
const G = 9.8;

/* where the arms go in the air */
const WIDE = { r: { at: [-0.62, 1.62, 0.1], palm: [0.2, -1, 0.2], fingers: [-1, 0.3, 0.3], el: [-0.3, -1, -0.3], ...open, f: 1 }, l: { at: [0.62, 1.5, 0.24], palm: [-0.2, -1, 0.2], fingers: [1, 0.2, 0.5], el: [0.3, -1, -0.3], ...open, f: 1 } };
const LOW = { hip: [0.32, 0, 0], chest: [0.72, 0.12, 0], head: [0.36, 0, 0], p: [0, -0.52, -0.06], fl: { d: [0.06, 0, 0.16] }, fr: { d: [-0.08, 0, -0.14], pitch: 0.7, knee: [-0.5, -0.1, 1] },
  r: { at: [-0.16, 0.12, 0.42], palm: [0, -1, 0], fingers: [0.1, -0.35, 1], el: [-0.9, 0.2, -0.2], ...open }, l: { at: [0.52, 0.92, -0.2], palm: [-0.2, -0.4, -1], fingers: [0.8, 0.1, -0.5], el: [0.6, 0.3, -0.6], ...open } };
MADE.Land_Deep = { hit: 0.05, keys: [[0, { p: [0, -0.12, -0.03], hip: [0.08, 0, 0], chest: [0.16, 0, 0], head: [0.2, 0, 0], fl: { d: [0.05, 0.02, 0.14], pitch: 0.1 }, fr: { d: [-0.06, 0.02, 0.0], pitch: 0.2 }, ...WIDE }], [0.16, { ...LOW, p: [0, -0.56, -0.06] }, "out"], [0.42, LOW], [0.6, { ...LOW, p: [0, -0.5, -0.05] }],
  [0.95, { hip: [0.2, 0, 0], chest: [0.36, 0, 0], head: [0.1, 0, 0], p: [0, -0.22, 0], fl: { d: [0.06, 0, 0.16] }, fr: { d: [-0.06, 0, -0.12], pitch: 0.2 } }], [1.35, {}]] };

const STRIDE = { hip: [0.06, 0.1, 0], chest: [0.16, 0.05, 0], head: [-0.02, 0, 0], p: [0, 0.03, 0.02], fr: { d: [0, 0.46, 0.78], pitch: -0.35, knee: [0, 0.6, 1] }, fl: { d: [0, 0.36, -0.56], pitch: 1.15, knee: [0.05, -0.6, 1] }, ...WIDE };
/* a long jump: rock back, drive off one foot, legs split, both feet ahead.  T: seconds in the air */
export const leapFar = T0 => { const T = Math.max(0.35, r1(T0)); return once("Leap_" + id1(T), () => { const o = 0.5; return { hit: 1, off: o, keys: [[0, {}],
  [0.24, { hip: [0.02, -0.1, 0], chest: [0.12, -0.15, 0], p: [0, -0.17, -0.16], fl: { pitch: -0.1 }, fr: { d: [0, 0, -0.12] }, r: { at: [-0.42, 1.0, -0.3], g: "loose" }, l: { at: [0.4, 1.02, -0.26], g: "loose" } }],
  [o, { hip: [0.2, 0.1, 0], chest: [0.26, 0.2, 0], head: [-0.05, 0, 0], p: [0, 0.03, 0.24], fr: { d: [0.0, 0.34, 0.42], pitch: 0.2, knee: [0, 0.6, 1] }, fl: { d: [0, 0.03, 0], pitch: 0.95 }, l: { at: [0.3, 1.56, 0.42], g: "loose" }, r: { at: [-0.45, 1.12, -0.28], g: "loose" } }, "in"],
  [o + T * 0.36, STRIDE, "out"], [o + T * 0.64, { ...STRIDE, chest: [0.26, 0, 0], fr: { ...STRIDE.fr, d: [0, 0.4, 0.8] }, fl: { ...STRIDE.fl, d: [0, 0.4, -0.38] } }],
  [o + T * 0.92, { hip: [0.16, 0, 0], chest: [0.44, 0, 0], head: [0, 0, 0], p: [0, -0.1, -0.1], fr: { d: [0, 0.1, 0.34], pitch: -0.3 }, fl: { d: [0, 0.14, 0.24], pitch: -0.2 }, r: { at: [-0.4, 1.35, 0.5], ...open }, l: { at: [0.4, 1.3, 0.5], ...open } }],
  [o + T + 0.06, { hip: [0.24, 0, 0], chest: [0.5, 0, 0], head: [0.05, 0, 0], p: [0, -0.3, -0.06], fr: { d: [-0.02, 0, 0.1] }, fl: { d: [0.02, 0, 0.04] }, r: { at: [-0.42, 1.0, 0.3], g: "loose" }, l: { at: [0.42, 1.0, 0.3], g: "loose" } }]] }; }); };

/* down onto somebody: the weapon goes up in the air and comes down with the feet */
export const dropStrike = (T0, two) => { const T = Math.max(0.3, r1(T0)); return once((two ? "Drop_Two_" : "Drop_") + id1(T), () => {
  const o = 0.3, L = o + T, hi = two ? { h: { at: [-0.06, 1.78, 0], dir: [0.1, 0.3, -1], gap: 0.19 }, r: { el: [-1, 0.2, 0.5] }, l: { el: [1, 0.2, 0.5] } } : { r: { at: [-0.3, 1.86, -0.02], blade: [0.15, 0.45, -1], el: [-1, 0.1, 0.4], g: "fist" }, l: { at: [0.36, 1.52, 0.48], palm: [0, -0.4, 1], fingers: [0.2, 0.8, 0.6], ...open } };
  const lo = two ? { h: { at: [-0.02, 0.8, 0.56], dir: [0.02, -0.25, 1], gap: 0.19 } } : { r: { at: [-0.08, 0.82, 0.64], blade: [0.05, -0.2, 1], fingers: [0, -0.8, 0.6], el: [-0.7, -0.5, -0.3], g: "fist" }, l: { at: [0.5, 1.0, -0.12], ...open } };
  const mid = two ? { h: GUARD.h } : { r: { at: [-0.3, 1.02, 0.18], blade: [0, 0.35, 1], g: "fist" } };
  return { hit: L / (L + 0.95), off: o, keys: [[0, { ...mid, p: [0, -0.06, 0] }], [0.2, { ...mid, hip: [0.14, 0, 0], chest: [0.34, 0, 0], p: [0, -0.26, -0.03] }],
    [o, { hip: [0.02, 0, 0], chest: [0, 0, 0], p: [0, 0.04, 0.05], fl: { pitch: 0.7 }, fr: { pitch: 0.7 }, ...hi }, "in"],
    [o + T * 0.55, { hip: [-0.05, -0.15, 0], chest: [-0.2, -0.25, 0], head: [0.2, 0, 0], p: [0, 0.02, 0], fl: { d: [0.04, 0.34, 0.24], pitch: 0.4, knee: [0.1, 0.4, 1] }, fr: { d: [-0.04, 0.42, -0.16], pitch: 0.9 }, ...hi }],
    [L - 0.05, { hip: [0.12, -0.05, 0], chest: [0.16, -0.1, 0], head: [0.25, 0, 0], p: [0, -0.1, 0], fl: { d: [0.05, 0.05, 0.24] }, fr: { d: [-0.05, 0.05, -0.1], pitch: 0.4 }, ...(two ? { h: { at: [-0.05, 1.5, 0.42], dir: [0.05, 0.75, 0.6], gap: 0.19 } } : { r: { at: [-0.18, 1.56, 0.5], blade: [0.1, 0.8, 0.6], el: [-0.9, -0.3, 0.2], g: "fist" }, l: { at: [0.42, 1.1, 0.2], ...open } }) }],
    [L + 0.03, { hip: [0.3, 0.05, 0], chest: [0.72, 0.1, 0], head: [0.2, 0, 0], p: [0, -0.42, 0.06], fl: { d: [0.05, 0, 0.32] }, fr: { d: [-0.05, 0, -0.16], pitch: 0.5 }, ...lo }, "in"],
    [L + 0.35, { hip: [0.28, 0.05, 0], chest: [0.7, 0.1, 0], head: [0.16, 0, 0], p: [0, -0.43, 0.06], fl: { d: [0.05, 0, 0.32] }, fr: { d: [-0.05, 0, -0.16], pitch: 0.5 }, ...lo }], [L + 0.95, { ...mid, p: [0, -0.06, 0] }]] };
}); };

/* up onto something as high as H with its edge E metres ahead: jump, catch the
   edge, pull, a knee over, stand up.  end: a pose to finish in */
export const climbEdge = (H0, D0, end) => { const H = r1(Math.max(0.9, H0)), D = r1(Math.max(0.6, D0 || 0.8)); return once(["Climb", id1(H), id1(D), end || ""].join("_"), () => {
  const E = D - 0.42, z0 = Math.max(0, E - 0.4), y0 = Math.max(0, H - 1.92), jump = y0 > 0.02 || z0 > 0.1, Tj = Math.max(0.22, Math.sqrt(2 * y0 / G)), o = 0.36, c = o + Tj;
  const grab = (y, z, el) => both({ w: [-0.21, H + 0.02, E + 0.07], palm: [0.1, -1, 0.15], fingers: [0.12, -0.25, 1], el: el || [-0.7, -0.8, -0.2], g: "claw" }), wall = (y, x) => ({ w: [x, y, E - 0.1], pitch: 0.55, knee: [x * 3, 0.1, 1], still: 1 });
  const hang = Math.min(0.94, H - y0 - 0.9);
  return { hit: c / (c + 1.7), off: o, land: c + 1.05, span: D, keys: [[0, { root: [0, 0], loc: 1 }],
    [0.22, { root: [0, 0], loc: 1, hip: [0.18, 0, 0], chest: [0.3, 0, 0], head: [-0.35, 0, 0], p: [0, jump ? -0.26 : -0.08, -0.05], ...both({ at: [-0.4, 0.98, -0.22], g: "loose" }) }],
    [o, { root: [0, 0], loc: 1, chest: [0, 0, 0], head: [-0.3, 0, 0], p: [0, jump ? 0.05 : 0, 0.06], fl: { pitch: jump ? 0.7 : 0.1 }, fr: { pitch: jump ? 0.7 : 0.1 }, ...both({ at: [-0.24, Math.min(1.9, H - 0.1), 0.34], palm: [0, 0, 1], fingers: [0, 1, 0.3], el: [-0.9, -0.2, 0.3], ...open }) }, "in"],
    [c, { root: [z0, y0], pw: [0, y0 + 0.93, E - 0.36], hip: [-0.05, 0, 0], chest: [0.02, 0, 0], head: [-0.3, 0, 0], fl: { w: [0.13, y0 + 0.12, E - 0.2], pitch: 0.6 }, fr: { w: [-0.13, y0 + 0.02, E - 0.22], pitch: 0.7 }, ...grab() }, "out"],
    [c + 0.18, { root: [z0, y0], pw: [0, y0 + 0.86, E - 0.38], hip: [-0.05, 0, 0], chest: [0.05, 0, 0], head: [-0.3, 0, 0], fl: wall(Math.max(0.05, y0 + 0.3), 0.14), fr: wall(Math.max(0, y0 + 0.1), -0.14), ...grab() }],
    [c + 0.62, { root: [E - 0.2, H - 0.75], pw: [0, H - 0.02, E - 0.26], hip: [0.3, 0, 0], chest: [0.62, 0, 0], head: [-0.05, 0, 0], fl: wall(H - 0.42, 0.16), fr: wall(H - 0.75, -0.14), ...grab(0, 0, [-0.9, 0.3, -0.5]) }],
    [c + 0.95, { root: [E + 0.05, H - 0.2], pw: [-0.02, H + 0.36, E - 0.08], hip: [0.6, 0, 0], chest: [1.05, 0, 0], head: [0.5, 0, 0], fl: { w: [0.2, H + 0.1, E - 0.16], pitch: 1.2, knee: [0.35, -0.4, 1] }, fr: { w: [-0.14, H - 0.42, E - 0.2], pitch: 0.9 }, ...grab(0, 0, [-0.9, 0.1, -0.5]) }],
    [c + 1.25, { root: [E + 0.3, H], pw: [0, H + 0.5, E + 0.16], hip: [0.45, 0, 0], chest: [0.8, 0, 0], head: [0.3, 0, 0], fl: { w: [0.14, H + 0.08, E - 0.06], pitch: 1.1, knee: [0.2, -0.3, 1] }, fr: { w: [-0.14, H, E + 0.5], knee: [-0.15, 0.4, 1] }, l: { w: [0.25, H + 0.05, E + 0.4], palm: [0, -1, 0], fingers: [0.2, -0.2, 1], el: [0.8, 0.1, -0.4], ...open }, r: { w: [-0.18, H + 0.52, E + 0.5], palm: [0, -1, 0.1], fingers: [0.4, -0.3, 1], el: [-0.9, 0.1, -0.2], ...open } }],
    [c + 1.7, { ...(RIDE[end] || {}), root: [D, H], loc: 1 }]] };
}); };

/* up from the side onto a bench or into a saddle whose seat is H high and D away.
   The figure begins facing it and ends turned a quarter to its left. */
export const mount = (seat, H0, D0) => { const H = r1(Math.max(0.5, H0)), D = r1(Math.max(0.45, D0 || 0.75)); return once(["Mount", seat, id1(H), id1(D)].join("_"), () => {
  const q = Math.PI / 2, P = RIDE[seat] || RIDE.drive, bench = seat === "drive", step = bench ? Math.max(0.12, H - 0.85) : Math.max(0.2, H - 0.68), at = D - (bench ? 0.36 : 0.34);
  const grip = (dx, dz) => both({ w: [-0.17, H + (bench ? 0.04 : 0.1), D - (bench ? 0.2 : 0.1)], palm: [0.2, -1, 0.2], fingers: [0.15, -0.15, 1], el: [-0.8, -0.3, -0.5], g: "claw" });
  const foot = { w: [0.08, step, at], still: 1, knee: [0.3, 0.3, 1] };
  const a = [[0, { root: [0, 0, 0], loc: 1 }],
    [0.35, { root: [0, 0, 0], hip: [0.05, 0, 0], chest: [0.16, 0, 0], head: [-0.1, 0, 0], p: [0, -0.03, 0.02], fl: {}, fr: {}, ...grip() }],
    [0.7, { root: [0.02, 0, 0], hip: [0.05, 0, 0], chest: [0.24, 0, 0], head: [-0.05, 0, 0], pw: [-0.04, 0.86, Math.min(0.12, at - 0.3)], fl: foot, fr: { pitch: 0.25 }, ...grip() }],
    [1.12, { root: [at - 0.1, H * 0.45, 0], hip: [0.2, 0, 0], chest: [0.44, 0, 0], head: [0.05, 0, 0], pw: [0.03, step + 0.84, at - 0.08], fl: foot, fr: { w: [-0.14, step + 0.02, at - 0.12], pitch: 0.7 }, ...grip() }]];
  if (bench) a.push(
    [1.5, { root: [D - 0.15, H * 0.8, 0.7], hip: [0.2, 0, 0], chest: [0.4, 0, 0], head: [0.1, 0, 0], pw: [0.12, H + 0.36, D - 0.2], fl: { w: [0.12, step + 0.12, at], pitch: 0.8 }, fr: { w: [0.42, H - 0.42, D + 0.1], yaw: 0.8, still: 0 }, l: { w: [0.3, H + 0.35, D - 0.35], g: "claw", palm: [0, -1, 0] }, r: { w: [-0.12, H + 0.06, D], g: "claw", palm: [0, -1, 0], el: [-0.8, 0.3, -0.5] } }],
    [2.05, { ...P, root: [D, H, q], loc: 1 }]);
  else a.push(
    [1.42, { root: [D - 0.2, H * 0.85, 0.45], hip: [0.35, 0, 0.2], chest: [0.62, 0, 0], head: [0.1, 0.2, 0], pw: [0.06, H + 0.28, D - 0.24], fl: foot, fr: { w: [-0.78, H + 0.3, D - 0.2], pitch: 0.9, knee: [-0.6, 0.3, 1] }, ...grip() }],
    [1.72, { root: [D - 0.06, H, 1.05], hip: [0.25, 0, 0.05], chest: [0.5, 0, 0], head: [0.05, 0.1, 0], pw: [0.02, H + 0.26, D - 0.05], fl: { ...foot, yaw: 1 }, fr: { w: [-0.42, H + 0.16, D + 0.42], yaw: 1.2, pitch: 0.6, knee: [0.4, 0.5, 1] }, ...grip() }],
    [2.1, { ...P, root: [D, H, q], loc: 1 }]);
  return { hit: 0.33, off: 0.72, span: D, quarter: q, land: a[a.length - 1][0] - 0.1, keys: a };
}); };

/* jumping off: up from the seat, over the side, down on both feet.  H: how far down */
export const jumpOff = (seat, H0) => { const H = r1(Math.max(0.3, H0)); return once(["Off", seat, id1(H)].join("_"), () => {
  const top = seat === "top", P = RIDE[seat] || RIDE.drive, y1 = top ? H : Math.max(0.1, H - (seat === "drive" ? 0.42 : 0.6)), h = 0.16, o = top ? 0.34 : 0.5, T1 = Math.sqrt(2 * h / G), T2 = Math.sqrt(2 * (y1 + h) / G), a = o + T1, L = a + T2, cx = seat === "saddle" || seat === "behind";
  const crouch = { hip: [0.3, 0, 0], chest: [0.56, 0, 0], head: [-0.1, 0, 0], p: [0, -0.36, -0.08], r: { at: [-0.38, 0.72, 0.02], palm: [0, -1, 0], fingers: [-0.2, -0.3, 1], el: [-0.8, 0.2, -0.6], g: "claw" }, l: { at: [0.38, 0.72, 0.02], palm: [0, -1, 0], fingers: [0.2, -0.3, 1], el: [0.8, 0.2, -0.6], g: "claw" } };
  const D = T1 + T2;
  return { hit: L / (L + 1.1), off: o, land: L, keys: [[0, { ...P, root: [0, H, 0], loc: 1 }],
    [o - 0.16, { ...crouch, root: [0, y1, 0.25], loc: 1, fl: cx ? { d: [0.2, 0.05, 0.05], knee: [0.7, 0.3, 1] } : { d: [0, 0, 0.1] }, fr: cx ? { d: [-0.18, 0.32, -0.12], pitch: 0.7, knee: [-0.8, 0.4, 0.8] } : { d: [0, 0, 0.14] } }],
    [o, { root: [0.02, y1, 0.5], loc: 1, hip: [0.2, 0, 0], chest: [0.3, 0, 0], p: [0, -0.02, 0.12], fl: { d: [0, 0.02, 0], pitch: 0.8 }, fr: { d: [0, 0.18, 0.1], pitch: 0.8 }, ...WIDE }, "in"],
    [a, { root: [T1 / D, y1 + h, 0.85], loc: 1, hip: [0.12, 0, 0], chest: [0.24, 0, 0], head: [0.15, 0, 0], p: [0, 0.02, 0], fl: { d: [0.03, 0.34, 0.16], pitch: 0.4, knee: [0.2, 0.4, 1] }, fr: { d: [-0.03, 0.38, 0.02], pitch: 0.7, knee: [-0.2, 0.4, 1] }, ...WIDE }, "out"],
    [L, { root: [1, 0, 1], loc: 1, hip: [0.1, 0, 0], chest: [0.2, 0, 0], head: [0.22, 0, 0], p: [0, -0.12, -0.03], fl: { d: [0.05, 0.0, 0.14] }, fr: { d: [-0.06, 0.0, 0.0], pitch: 0.2 }, ...WIDE }, "in"],
    [L + 0.15, { ...LOW, root: [1, 0, 1], loc: 1, ...(H < 1.1 ? { p: [0, -0.36, -0.05], chest: [0.5, 0, 0], r: { at: [-0.44, 0.96, 0.2], g: "loose" } } : {}) }, "out"],
    [L + 0.42, { ...LOW, root: [1, 0, 1], loc: 1, p: [0, H < 1.1 ? -0.32 : -0.5, -0.05], ...(H < 1.1 ? { chest: [0.46, 0, 0], r: { at: [-0.44, 0.96, 0.2], g: "loose" } } : {}) }],
    [L + 0.75, { root: [1, 0, 1], loc: 1, hip: [0.2, 0, 0], chest: [0.34, 0, 0], p: [0, -0.2, 0], fl: { d: [0.06, 0, 0.16] }, fr: { d: [-0.06, 0, -0.12], pitch: 0.2 } }], [L + 1.1, { root: [1, 0, 1], loc: 1 }]] };
}); };

export const MADE_NAMES = Object.keys(MADE);
export const madeHit = name => (specOf(name) || {}).hit;

/* ---------- the library ---------- */

const shared = new Map();

/* clips: the list, or { idle, all }: the standing idle and a function that
   gives the list, so a figure whose shape is known already costs nothing. */
export function createLibrary(clips, rest) {
  const listOf = c => Array.isArray(c) ? c : c && typeof c.values === "function" ? [...c.values()] : Object.values(c || {});
  const lazy = clips && typeof clips.all === "function", idle = lazy ? clips.idle : listOf(clips).find(c => c && c.name === "Idle_Loop");
  if (!idle) throw new Error("The clip library has no standing idle.");
  const rig = makeRig(rest);
  /* figures of one shape share the work */
  const hips = idle.tracks.find(t => /pelvis\.position$/.test(t.name));
  const key = [hips ? [...hips.values.slice(0, 3)].map(v => v.toFixed(3)) : "", ...rig.pos.map(p => p.length().toFixed(3))].join();
  if (shared.has(key)) return shared.get(key);
  /* the places are copied: a figure that changes shape corrects its own clips on the spot */
  const src = new Map(listOf(lazy ? clips.all() : clips).filter(c => c && c.tracks).map(c => [c.name, { name: c.name, duration: c.duration, tracks: c.tracks.map(t => /position$/.test(t.name) ? t.clone() : t) }]));

  const got = new Map(), made3 = new Map(), strides = new Map();
  let solver = null;
  const lib = {
    rig, names: [...new Set([...src.keys(), ...MADE_NAMES])],
    has: name => got.has(name) || src.has(name) || specOf(name) || (/_L$/.test(name) && lib.has(name.slice(0, -2))),
    baked(name) {
      if (got.has(name)) return got.get(name);
      let b = null;
      if (src.has(name)) { b = bakeClip(src.get(name), rig, name); if (/^Pistol_/.test(name)) level(rig, b, name === "Pistol_Aim_Neutral" ? b : lib.baked("Pistol_Aim_Neutral")); }
      else if (specOf(name)) b = (solver || (solver = createSolver(lib)))(name, specOf(name));
      else if (/_L$/.test(name) && lib.has(name.slice(0, -2))) b = mirror(rig, lib.baked(name.slice(0, -2)), name);
      else b = lib.baked("Idle_Loop");
      got.set(name, b);
      return b;
    },
    clip(name) {
      if (!made3.has(name)) {
        const b = lib.baked(name), times = Float32Array.from({ length: b.n }, (_, i) => b.dur * i / (b.n - 1)), tracks = [];
        BONES.forEach((bone, i) => { const v = new Float32Array(b.n * 4); for (let f = 0; f < b.n; f++) v.set(b.q.subarray((f * NB + i) * 4, (f * NB + i) * 4 + 4), f * 4); tracks.push(new THREE.QuaternionKeyframeTrack(bone + ".quaternion", times, v)); });
        ["root", "pelvis"].forEach((bone, i) => { const v = new Float32Array(b.n * 3); for (let f = 0; f < b.n; f++) v.set(b.p.subarray(f * 6 + i * 3, f * 6 + i * 3 + 3), f * 3); tracks.push(new THREE.VectorKeyframeTrack(bone + ".position", times, v)); });
        made3.set(name, new THREE.AnimationClip(name, b.dur, tracks));
      }
      return made3.get(name);
    },
    /* how fast the planted foot travels back under the figure */
    stride(name) {
      if (!strides.has(name)) {
        const b = lib.baked(name), W = quats(), P = places(), ys = { l: [], r: [] }, zs = { l: [], r: [] };
        for (let f = 0; f < b.n; f++) { worldOf(rig, b, f, W, P); for (const s of ["l", "r"]) { ys[s].push(P[INDEX["ball_" + s]].y); zs[s].push(P[INDEX["ball_" + s]].z); } }
        const v = [], low = Math.min(...ys.l, ...ys.r) + 0.035;
        for (const s of ["l", "r"]) for (let f = 1; f < b.n; f++) if (ys[s][f] < low && ys[s][f - 1] < low) v.push((zs[s][f - 1] - zs[s][f]) / (b.dur / (b.n - 1)));
        v.sort((a, c) => a - c);
        strides.set(name, Math.max(0.2, v.length ? v[v.length >> 1] : 1));
      }
      return strides.get(name);
    },
    /* places of every bone in one frame, in the figure's space (for checks) */
    placesAt(name, u) { const b = lib.baked(name), W = quats(), P = places(); worldOf(rig, b, Math.round(u * (b.n - 1)), W, P); return Object.fromEntries(BONES.map((n, i) => [n, P[i].toArray()])); },
  };
  shared.set(key, lib);
  if (shared.size > 24) shared.delete(shared.keys().next().value);
  return lib;
}

/* ---------- reading a baked move ---------- */

/* writes the pose at time t into q (NB * 4) and p (6) */
export function sample(b, t, q, p) {
  const x = Math.min(1, Math.max(0, t / b.dur)) * (b.n - 1), f = Math.min(b.n - 2, Math.floor(x)), u = x - f, a = f * NB * 4, c = a + NB * 4;
  for (let i = 0; i < NB * 4; i += 4) {
    let x0 = b.q[a + i] + (b.q[c + i] - b.q[a + i]) * u, y0 = b.q[a + i + 1] + (b.q[c + i + 1] - b.q[a + i + 1]) * u, z0 = b.q[a + i + 2] + (b.q[c + i + 2] - b.q[a + i + 2]) * u, w0 = b.q[a + i + 3] + (b.q[c + i + 3] - b.q[a + i + 3]) * u;
    const l = 1 / (Math.sqrt(x0 * x0 + y0 * y0 + z0 * z0 + w0 * w0) || 1);
    q[i] = x0 * l; q[i + 1] = y0 * l; q[i + 2] = z0 * l; q[i + 3] = w0 * l;
  }
  for (let k = 0; k < 6; k++) p[k] = b.p[f * 6 + k] + (b.p[f * 6 + 6 + k] - b.p[f * 6 + k]) * u;
}

/* lays pose (q2, p2) over (q, p), each bone by w * mask */
export function blend(q, p, q2, p2, w, mask) {
  for (let b = 0; b < NB; b++) {
    const u = mask ? w * mask[b] : w;
    if (u > 0.0005) THREE.Quaternion.slerpFlat(q, b * 4, q, b * 4, q2, b * 4, Math.min(1, u));
  }
  for (let k = 0; k < 6; k++) { const u = mask ? w * mask[k < 3 ? 0 : 1] : w; p[k] += (p2[k] - p[k]) * u; }
}
