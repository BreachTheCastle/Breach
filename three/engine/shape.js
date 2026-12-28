/* The shape of a body: eleven numbers from -1 to 1 that make one skeleton tall
   or short, broad or slight, long in the leg or big in the hand.

   How it is done, so that nothing is ever sheared or torn:

   - Each bone gets a stretch A: what happens to the flesh around it, measured
     from the bone's own start, in the pose the body was made in.
   - A bone's children start where that stretch puts them, so lengths follow
     by themselves and the joints stay inside the flesh.
   - The bones themselves only move.  They are never scaled: the stretch goes
     into the skin's binding (the inverse bind matrices, see warp below), which
     touches the flesh of that one bone and nothing further down.  A turned
     elbow under a scaled shoulder would shear; here there is no such thing.

   Everything is worked out in the body's own space at rest: metres, Y up,
   feet at 0, facing +Z, arms straight out. */

import * as THREE from "../vendor/three.webgpu.js";

export const SHAPE = ["height", "head", "neck", "shoulders", "chest", "waist", "hips", "arms", "legs", "hands", "feet"];

const SIDES = ["l", "r"];
const FINGERS = /^(thumb|index|middle|ring|pinky)_/;

/* How far each number goes at 1 (and as far the other way at -1). */
const AMOUNT = {
  height: 0.12,                                   /* of the whole figure */
  head: 0.16,
  neck: [0.5, 0.05],                             /* longer, thinner */
  shoulders: [0.26, 0.11],                        /* collar bones longer, upper chest wider */
  chest: [0.15, 0.25, 0.08],                       /* wider, deeper, arms carried further out */
  waist: [0.3, 0.36],                            /* wider, deeper */
  hips: [0.2, 0.18, 0.13],                       /* wider, deeper, thighs thicker */
  arms: [0.09, 0.22],                            /* longer, thicker */
  legs: [0.13, 0.05],
  hands: 0.24,
  feet: 0.22,
};

/* Reads a skeleton at rest: where every bone is, which way it is turned, and
   what it hangs from.  bones: the Bone objects of a loaded model. */
export function readRest(bones) {
  const at = {}, order = [], q = new THREE.Quaternion();
  let top = bones[0];
  while (top.parent) top = top.parent;
  top.updateMatrixWorld(true);
  const known = new Set(bones.map(b => b.name));
  const walk = o => {
    if (o.isBone && known.has(o.name)) {
      const p = new THREE.Vector3(), turn = new THREE.Quaternion(), size = new THREE.Vector3();
      o.matrixWorld.decompose(p, turn, size);
      let up = o.parent;
      while (up && !(up.isBone && known.has(up.name))) up = up.parent;
      at[o.name] = { name: o.name, parent: up ? up.name : null, p, turn, size };
      order.push(o.name);
    }
    o.children.forEach(walk);
  };
  walk(top);
  for (const n of order) {
    const b = at[n], up = b.parent && at[b.parent];
    b.local = up ? b.p.clone().sub(up.p).applyQuaternion(q.copy(up.turn).invert()) : b.p.clone();
    b.quat = up ? q.copy(up.turn).invert().multiply(b.turn).clone() : b.turn.clone();
  }
  return { at, order, legs: legLength(at) };
}

function legLength(at, side = "l") {
  const a = at["thigh_" + side], b = at["calf_" + side], c = at["foot_" + side];
  return a && b && c ? a.p.distanceTo(b.p) + b.p.distanceTo(c.p) : 1;
}

const box = (x, y, z) => new THREE.Matrix3().set(x, 0, 0, 0, y, 0, 0, 0, z);
/* along a direction by one amount, across it by another */
function limb(n, long, thick) {
  const d = long - thick;
  return new THREE.Matrix3().set(
    thick + d * n.x * n.x, d * n.x * n.y, d * n.x * n.z,
    d * n.x * n.y, thick + d * n.y * n.y, d * n.y * n.z,
    d * n.x * n.z, d * n.y * n.z, thick + d * n.z * n.z);
}

/* rest: what readRest gave.  shape: the recipe's eleven numbers.
   Gives { scale, rest: {name: {pos, quat}}, warp: {name: Matrix4}, hands, head, legs }
     scale  the whole figure's scale from its height
     rest   every bone's place and turn inside its parent, after shape
     warp   goes in front of each bone's inverse bind matrix; "belly" is extra
     hands, head   how much bigger those are, for the things put on them
     legs   leg length in metres */
export function shapeBody(rest, shape = {}) {
  const at = rest.at, v = k => Math.max(-1, Math.min(1, Number(shape[k]) || 0));
  const A = {}, dir = new THREE.Vector3();
  const along = (a, b, long, thick) => { if (at[a] && at[b]) A[a] = limb(dir.copy(at[b].p).sub(at[a].p).normalize(), long, thick); };

  const head = 1 + AMOUNT.head * v("head"), hands = 1 + AMOUNT.hands * v("hands"), feet = 1 + AMOUNT.feet * v("feet");
  A.Head = box(head, head, head);
  along("neck_01", "Head", 1 + AMOUNT.neck[0] * v("neck"), (1 - AMOUNT.neck[1] * v("neck")) * (1 + (head - 1) * 0.5));

  const wide = 1 + AMOUNT.chest[0] * v("chest") + AMOUNT.shoulders[1] * v("shoulders"), deep = 1 + AMOUNT.chest[1] * v("chest");
  A.spine_03 = box(wide, 1, deep);
  const wx = 1 + AMOUNT.waist[0] * v("waist"), wz = 1 + AMOUNT.waist[1] * v("waist");
  A.spine_01 = box(wx, 1, wz);
  /* between waist and chest: some of each */
  A.spine_02 = box(wx * 0.6 + wide * 0.4, 1, wz * 0.6 + deep * 0.4);
  A.pelvis = box((1 + AMOUNT.hips[0] * v("hips")) * 0.8 + wx * 0.2, 1, (1 + AMOUNT.hips[1] * v("hips")) * 0.8 + wz * 0.2);

  const reach = (1 + AMOUNT.shoulders[0] * v("shoulders")) * (1 + AMOUNT.chest[2] * v("chest"));
  const armL = 1 + AMOUNT.arms[0] * v("arms"), armT = 1 + AMOUNT.arms[1] * v("arms");
  const legL = 1 + AMOUNT.legs[0] * v("legs"), legT = 1 + AMOUNT.legs[1] * v("legs"), thigh = legT + AMOUNT.hips[2] * v("hips");
  for (const s of SIDES) {
    A["clavicle_" + s] = box(reach, 1, 1 + (deep - 1) * 0.6);
    along("upperarm_" + s, "lowerarm_" + s, armL, armT);
    along("lowerarm_" + s, "hand_" + s, armL, 1 + (armT - 1) * 0.75);
    A["hand_" + s] = box(hands, hands, hands);
    along("thigh_" + s, "calf_" + s, legL, thigh);
    along("calf_" + s, "foot_" + s, legL, legT);
    A["foot_" + s] = box(feet, feet, feet);
    A["ball_" + s] = box(feet, feet, feet);
  }
  for (const n of rest.order) if (FINGERS.test(n)) A[n] = box(hands, hands, hands);

  /* every bone starts where its parent's stretch puts it */
  const place = {};
  for (const n of rest.order) {
    const b = at[n], up = b.parent && at[b.parent];
    place[n] = up ? b.p.clone().sub(up.p).applyMatrix3(A[b.parent] || new THREE.Matrix3()).add(place[b.parent]) : b.p.clone();
  }
  /* the soles go back to the ground: everything but the root moves up or down */
  if (at.foot_l && at.foot_r) {
    const sole = Math.min(...SIDES.map(s => place["foot_" + s].y - at["foot_" + s].p.y * feet));
    for (const n of rest.order) if (at[n].parent) place[n].y -= sole;
  }

  const out = { scale: 1 + AMOUNT.height * v("height"), rest: {}, warp: {}, soles: [], hands, head, legs: 0 };
  const q = new THREE.Quaternion(), R = new THREE.Matrix4(), M = new THREE.Matrix4();
  for (const n of rest.order) {
    const b = at[n], up = b.parent && at[b.parent];
    out.rest[n] = { pos: up ? place[n].clone().sub(place[b.parent]).applyQuaternion(q.copy(up.turn).invert()) : place[n].clone(), quat: b.quat.clone() };
    if (!A[n]) continue;
    /* the stretch, seen from the bone's own turned space */
    R.makeRotationFromQuaternion(b.turn);
    out.warp[n] = R.clone().invert().multiply(M.setFromMatrix3(A[n])).multiply(R);
  }
  /* the waist's stretch as the top of the chest sees it, for the lower edge of a
     breastplate, which hangs from the chest but lies over the belly */
  if (at.spine_01 && at.spine_03) {
    const a = at.spine_01, c = at.spine_03, A1 = A.spine_01;
    const t = c.p.clone().sub(a.p).applyMatrix3(A1).add(place.spine_01).sub(place.spine_03);
    R.makeRotationFromQuaternion(c.turn);
    out.warp.belly = R.clone().invert().multiply(M.setFromMatrix3(A1).setPosition(t)).multiply(R);
  }
  /* three points under each foot, held by the foot and the ball of the foot */
  if (at.ball_l && at.ball_r) for (const s of SIDES) {
    const f = place["foot_" + s], b = place["ball_" + s], back = n => q.copy(at[n].turn).invert();
    out.soles.push({
      side: s,
      heel: new THREE.Vector3(0, -f.y, -0.05 * feet).applyQuaternion(back("foot_" + s)),
      ball: new THREE.Vector3(0, -b.y, 0).applyQuaternion(back("ball_" + s)),
      toe: new THREE.Vector3(0, -b.y, 0.085 * feet).applyQuaternion(back("ball_" + s)),
    });
  }
  out.legs = place.thigh_l && place.calf_l && place.foot_l ? place.thigh_l.distanceTo(place.calf_l) + place.calf_l.distanceTo(place.foot_l) : 1;
  return out;
}

/* A clip made for one body, on another: turns stay, the hips and the root
   travel as far as these legs reach, and nothing else moves or scales.
   Where the lowest the soles ever get is a little under or over the ground,
   the hips are set that much higher or lower, so feet stand on it.
   Gives { clip, fit(shaped) }; fit may be called again when the shape
   changes, even while the clip plays. */
export function fitClip(clip, from) {
  const tracks = [], moving = {};
  for (const t of clip.tracks) {
    const dot = t.name.lastIndexOf("."), bone = t.name.slice(0, dot), what = t.name.slice(dot + 1);
    if (what === "quaternion") tracks.push(t);
    else if (what === "position" && (bone === "pelvis" || bone === "root")) {
      const own = t.clone();
      tracks.push(own);
      moving[bone] = { own, src: t.values };
    }
  }
  return {
    clip: new THREE.AnimationClip(clip.name, clip.duration, tracks),
    fit(shaped) {
      const k = shaped.legs / from.legs;
      for (const n in moving) {
        const a = from.at[n].local.toArray(), b = shaped.rest[n].pos.toArray(), v = moving[n].own.values, s = moving[n].src;
        for (let i = 0; i < s.length; i++) v[i] = b[i % 3] + (s[i] - a[i % 3]) * k;
      }
      if (!moving.pelvis || !shaped.soles.length) return;
      const low = lowest(clip, moving, shaped);
      if (low < -0.07 || low > 0.04) return;                  /* lying down, or in the air */
      const up = new THREE.Vector3(0, -low, 0).applyQuaternion(shaped.rest.root.quat.clone().invert()).toArray(), v = moving.pelvis.own.values;
      for (let i = 0; i < v.length; i++) v[i] += up[i % 3];
    },
  };
}

/* how a clip turns the legs, looked up once at even moments */
const looked = new WeakMap();
const LEGS = ["root", "pelvis", ...SIDES.flatMap(s => ["thigh_" + s, "calf_" + s, "foot_" + s, "ball_" + s])];
function lookUp(clip) {
  if (!looked.has(clip)) {
    const n = Math.max(2, Math.min(48, Math.ceil(clip.duration * 20))), times = [], turns = {};
    for (let i = 0; i < n; i++) times.push(clip.duration * i / (n - 1));
    for (const b of LEGS) {
      const t = clip.tracks.find(x => x.name === b + ".quaternion");
      if (t) { const f = t.createInterpolant(new Float32Array(4)); turns[b] = times.map(x => new THREE.Quaternion().fromArray(f.evaluate(x))); }
    }
    looked.set(clip, { times, turns });
  }
  return looked.get(clip);
}

/* the lowest any sole comes over the whole clip, in metres */
function lowest(clip, moving, shaped) {
  const { times, turns } = lookUp(clip), rest = shaped.rest;
  const read = n => moving[n] && moving[n].own.createInterpolant(new Float32Array(3)), at = { root: read("root"), pelvis: read("pelvis") };
  const p = new THREE.Vector3(), a = new THREE.Vector3(), q = new THREE.Quaternion(), hipP = new THREE.Vector3(), hipQ = new THREE.Quaternion();
  let low = Infinity;
  times.forEach((time, i) => {
    const turn = b => turns[b] ? turns[b][i] : rest[b].quat;
    const step = b => { p.add(a.copy(rest[b].pos).applyQuaternion(q)); q.multiply(turn(b)); };
    p.copy(rest.root.pos); if (at.root) p.fromArray(at.root.evaluate(time));
    q.copy(turn("root"));
    p.add(a.fromArray(at.pelvis.evaluate(time)).applyQuaternion(q)); q.multiply(turn("pelvis"));
    hipP.copy(p); hipQ.copy(q);
    for (const s of shaped.soles) {
      p.copy(hipP); q.copy(hipQ);
      step("thigh_" + s.side); step("calf_" + s.side); step("foot_" + s.side);
      low = Math.min(low, p.y + a.copy(s.heel).applyQuaternion(q).y);
      step("ball_" + s.side);
      low = Math.min(low, p.y + a.copy(s.ball).applyQuaternion(q).y, p.y + a.copy(s.toe).applyQuaternion(q).y);
    }
  });
  return low;
}
