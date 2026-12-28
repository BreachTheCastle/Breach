/* The actor: makes a figure stand, walk, sit, fight, cast and react.

     const A = createActor(F, { clips })     clips only when F.clips is missing
     each frame:  F.update(dt); A.update(dt)
     A.stance("stand"|"sneak"|"sit"|"lie"|"kneel"|"down", { now })
     A.stance("drive"|"saddle"|"behind"|"top")   carried by something: see below
     A.move(speed)            metres a second; the steps are matched to it
     A.gear({ r: { k }, l: { k }, out })
     A.act(kind, options)     { done, hit, time, hitAt, hits }
     A.look(point or null)    a point in the world
     A.guard(on)              a fight is on: standing becomes a guard with bent knees
     act("brace"), act("flinch", { from, k }), act("burn")   what the body does by itself:
                              something is about to hit; heat or a blast nearby (from: the
                              way it is in, radians, 0 ahead, + to the left; k: how much,
                              0 to 1); on fire
     A.busy                   true while an act plays
     A.stop()                 fades out what plays and empties the queue

   Jumps and riding.  In "drive", "saddle" and "behind" F.root is the seat, the
   point the figure sits on; in "top" it is the roof under the feet.  There
   move(speed) sets how hard the seat moves, and acts keep to the upper body.
   Acts that travel ("jump", "climb", "off", attack "drop") leave F.root to the
   caller.  What they give back has three things more:
     off, land     the parts of `time` when the feet leave and touch the ground
     now           how far the act is, 0 to 1 (0 while it waits its turn)
     path(u)       where F.root should be at the part u: { f, y, turn }, f the part
                   of the way along the ground, y metres above the start, turn the
                   part of the turn from the old heading to the new one
   So each frame: const p = h.path(h.now); root = from + (to - from) * p.f, start
   height + p.y.
     act("jump", { how: "over"|"across"|"up"|"down", dist, up, res: ""|"fall" })
     act("climb", { seat, up, dist, side })   up from the ground to a seat or roof.
                   For a bench or a saddle the figure stands on its left side
                   (side "r": right side), facing it, and ends facing ahead
     act("off", { how: "climb"|"jump"|"thrown", up, dist, side })   up: how high it was
     act("reins", { how: "flick"|"pull"|"cut"|"shot"|"free" }), act("hitch")

   The actor reads the moves itself (clips.js) and writes the bones after the
   mixer, so nothing left playing on F.mixer can disturb it.  A pose is built
   in layers: the base (standing, walking, sitting ...), arms that carry
   something, the act on top, fingers closed on what is held, the head turning
   to look, and last the arm that holds a shield (see "The shield arm").  Every
   layer has its own fade, so nothing pops.

   Moves the packs lack are made in clips.js from key poses: shooting a bow,
   crossbow and rifle, two-handed swings and thrusts, the spin, the kick, the
   dodges, kneeling, drawing and putting away, doors, the gestures and all
   spells but the hurl.  "hand" picks the arm: some of the packs' clips use
   the right arm and some the left, NATIVE below says which, and the mirror
   copy (name + "_L") serves the other one.                                  */

import * as THREE from "../vendor/three.webgpu.js";
import { createLibrary, sample, blend, BONES, INDEX, PARENTS, FINGERS, madeHit, spec, SEATS, leapFar, dropStrike, climbEdge, mount, jumpOff } from "./clips.js";

const NB = BONES.length;
const smooth = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u);

/* ---------- which bones a layer may move ---------- */
const mask = fn => Float32Array.from(BONES, fn);
const ofArm = (n, s) => new RegExp(`^(clavicle|upperarm|lowerarm|hand)_${s}$|_0\\d_${s}$`).test(n);
/* everything above the hips: for moves whose feet should stay as they are */
const TORSO = mask(n => /spine|neck|Head/.test(n) || ofArm(n, "l") || ofArm(n, "r") ? 1 : 0);
const ARMS = mask(n => ofArm(n, "l") || ofArm(n, "r") ? 1 : 0);
const ARM = { l: mask(n => ofArm(n, "l") ? 1 : 0), r: mask(n => ofArm(n, "r") ? 1 : 0) };

/* ---------- weapon kinds ---------- */
const TWO = new Set(["greatsword", "greataxe", "scythe", "spear", "staff", "bow", "crossbow", "rifle"]);
const POLES = new Set(["spear", "staff"]);
const LONGGUN = new Set(["crossbow", "rifle"]);
const BARE = new Set(["", "fist", "claw", "other", "none"]);
const isTorch = k => k === "torch" || k === "lantern";

/* moves whose own arm is the left one */
const LEFTY = new Set(["Spell_Simple_Enter", "Spell_Simple_Shoot", "Spell_Simple_Exit", "Interact", "PickUp_Table", "Chest_Open", "Idle_Torch_Loop", "Yes", "Punch_Jab", "Shield_OneShot", "Idle_Shield_Loop", "Shield_Block", "Bow_Shoot", "Bow_Idle"]);
const handed = (name, hand) => (LEFTY.has(name) ? hand === "r" : hand === "l") ? name + "_L" : name;

/* the moment of contact in the packs' clips, in seconds, found by eye */
const HIT = {
  Sword_Regular_A: 0.25, Sword_Regular_B: 0.28, Sword_Regular_C: 0.67, Sword_Attack: 0.4, Shield_OneShot: 0.16, Melee_Hook: 0.28, Punch_Jab: 0.24, Punch_Cross: 0.27,
  OverhandThrow: 0.37, Pistol_Shoot: 0.05, Spell_Simple_Shoot: 0.06, PickUp_Table: 0.38, Interact: 0.7, Chest_Open: 0.55, Hit_Chest: 0.03, Hit_Head: 0.03, Hit_Knockback: 0.3,
  Sword_Block: 0.24, Yes: 0.5, Death01: 1.1, LayToIdle: 1.1,
};

/* moves in which the body or the other hand comes to where a shield would be: the arm that holds it goes to the side at once */
const AWAY = /^(Draw_|Stow_|Bow($|_L)|Dodge_|Set_Down|Climb_|Mount_|Off_|Drop_|Leap_|Jump_|NinjaJump_|Land_|Roll|Hit_Knockback|LayToIdle|Burning|Chest_Open|Interact|Door_|Flinch_Duck|(Armed_)?Cast_(Burst|Rise|Touch|Summon|Beam|Ward)|Sword_(Regular|Attack)|Spin_|Threaten)/;
const UPS = ["stand", "sneak", "sit", "lie", "kneel", "down", ...SEATS];
const G = 9.8, mounts = new Set(SEATS);
/* the way of something thrown: up to h above the start, down to `up` above it */
function arc(up, h) {
  const top = Math.max(0, up) + h, a = Math.sqrt(2 * top / G), b = Math.sqrt(2 * (top - up) / G);
  return { T: a + b, y: t => t <= 0 ? 0 : t >= a + b ? up : top - G / 2 * (t - a) * (t - a) };
}
/* The front of a shield, as heights on a coarse grid in its own space: board(x, y) gives how far out it is there,
   or NaN beside it.  Read once from the model, whatever shield it is. */
const boards = new Map(), FINE = 0.03, WIDE = 24;
function boardOf(F, h) {
  const holder = F.held && F.held[h];
  if (!holder || !F.sockets || !F.sockets["arm_" + h]) return null;
  if (boards.has(holder.name)) return boards.get(holder.name);
  const N = WIDE * 2 + 1, z = new Float32Array(N * N).fill(NaN), v = [0, 1, 2].map(() => new THREE.Vector3()), M = new THREE.Matrix4();
  holder.updateWorldMatrix(true, true);
  holder.traverse(m => {
    const p = m.isMesh && m.geometry.attributes.position, ix = p && m.geometry.index;
    if (!p) return;
    M.copy(holder.matrixWorld).invert().multiply(m.matrixWorld);
    for (let t = 0, n = ix ? ix.count : p.count; t + 2 < n; t += 3) {
      v.forEach((a, j) => a.fromBufferAttribute(p, ix ? ix.getX(t + j) : t + j).applyMatrix4(M));
      const [a, b, c] = v, D = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
      if (Math.abs(D) < 1e-10) continue;
      for (let i = Math.max(-WIDE, Math.ceil(Math.min(a.x, b.x, c.x) / FINE)); i <= WIDE && i * FINE <= Math.max(a.x, b.x, c.x); i++) for (let j = Math.max(-WIDE, Math.ceil(Math.min(a.y, b.y, c.y) / FINE)); j <= WIDE && j * FINE <= Math.max(a.y, b.y, c.y); j++) {
        const x = i * FINE, y = j * FINE, u = ((x - a.x) * (c.y - a.y) - (c.x - a.x) * (y - a.y)) / D, w = ((b.x - a.x) * (y - a.y) - (x - a.x) * (b.y - a.y)) / D;
        if (u < 0 || w < 0 || u + w > 1) continue;
        const d = a.z + u * (b.z - a.z) + w * (c.z - a.z), k = (j + WIDE) * N + i + WIDE;
        if (!(z[k] >= d)) z[k] = d;
      }
    }
  });
  const board = (x, y) => { const i = Math.round(x / FINE) + WIDE, j = Math.round(y / FINE) + WIDE; return i < 0 || j < 0 || i >= N || j >= N ? NaN : Math.min(z[j * N + i], 0.11); };
  boards.set(holder.name, board);
  return board;
}
const num = (v, d, lo, hi) => { v = Number(v); return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d; };

/* ---------- a run of moves faded into one another ---------- */
class Mix {
  constructor() { this.list = []; this.q = new Float32Array(NB * 4); this.p = new Float32Array(6); this.a = new Float32Array(NB * 4); this.b = new Float32Array(6); this.c = new Float32Array(NB * 4); this.d = new Float32Array(6); }
  /* e: { b, t, end, rate, loop, dz: [from, to] } */
  add(e, fade) {
    const n = Object.assign({ t: 0, rate: 1, loop: false, end: e.b.dur, dz: null }, e, { fade, w: this.list.length && fade > 0 ? 0 : 1 });
    this.list.push(n);
    return n;
  }
  get top() { return this.list[this.list.length - 1]; }
  step(dt) {
    for (const e of this.list) {
      e.t += dt * e.rate;
      if (e.loop) { const d = e.b.dur; e.t = ((e.t % d) + d) % d; }
      else e.t = e.rate >= 0 ? Math.min(e.t, e.end) : Math.max(e.t, e.end);
      if (e.w < 1) e.w = Math.min(1, e.w + dt / e.fade);
    }
    for (let i = this.list.length - 1; i > 0; i--) if (this.list[i].w >= 1) { this.list.splice(0, i); break; }
    if (this.list.length > 6) this.list.splice(1, this.list.length - 6);
  }
  read() {
    this.list.forEach((e, i) => {
      const q = i ? this.a : this.q, p = i ? this.b : this.p;
      if (e.g) {                                   /* walking: two gaits in step, e.t counts strides */
        sample(e.g.a, e.t * e.g.a.dur, q, p);
        if (e.g.u > 0.001) { sample(e.g.b, e.t * e.g.b.dur, this.c, this.d); blend(q, p, this.c, this.d, e.g.u); }
      } else sample(e.b, e.t, q, p);
      if (e.dz) { const span = Math.abs(e.end - e.from) || 1; p[2] += e.dz[0] + (e.dz[1] - e.dz[0]) * smooth(Math.abs(e.t - e.from) / span); }
      if (i) blend(this.q, this.p, q, p, smooth(e.w));
    });
  }
}

function restOf(F) {
  if (F.rest) return F.rest;
  F.mixer.stopAllAction();                         /* puts the bones back as they were made */
  const out = {};
  for (const n in F.bones) out[n] = { pos: F.bones[n].position.clone(), quat: F.bones[n].quaternion.clone() };
  return out;
}

export function createActor(F, opt = {}) {
  const source = () => opt.clips || (F.clip && F.shapeVersion != null ? { idle: F.clip("Idle_Loop"), all: () => F.clips } : F.clips);
  let lib = createLibrary(source(), restOf(F)), shape = F.shapeVersion || 0, seen = shape, settling = 0;
  F.mixer.stopAllAction();
  let bones = BONES.map(n => F.bones[n] || null);
  const rnd = opt.random || Math.random;

  const S = {
    stance: "stand", guard: false, speed: 0, pace: 0, still: 0, nextFidget: 5 + rnd() * 6, fidget: opt.fidget !== false,
    gear: { r: null, l: null, out: false }, turns: { slash: 0, punch: 0, hurt: 0 },
    base: new Mix(), plan: [], baseName: "", carry: new Map(), acts: [], queue: [],
    look: null, lookYaw: 0, lookPitch: 0, glance: null, breath: rnd() * 6, grip: { r: 0, l: 0 }, floor: 1,
    shield: { r: { on: 0, side: 0, was: null }, l: { on: 0, side: 0, was: null } },
  };
  const Q = new Float32Array(NB * 4), P = new Float32Array(6), q2 = new Float32Array(NB * 4), p2 = new Float32Array(6);

  /* ---------- the base ---------- */

  const kindOf = h => (S.gear.out && S.gear[h] && S.gear[h].k) || "";
  const main = () => { const r = kindOf("r"), l = kindOf("l"); return TWO.has(r) && !l ? r : TWO.has(l) && !r ? l : TWO.has(r) ? r : ""; };
  /* the hand that carries the two-handed thing */
  const mainHand = () => main() && main() === kindOf("r") ? "r" : "l";
  const armed = h => { const k = kindOf(h); return !BARE.has(k) && k !== "shield" && !isTorch(k); };
  const shieldHand = () => kindOf("l") === "shield" ? "l" : kindOf("r") === "shield" ? "r" : null;

  function guardLoop() {
    const r = kindOf("r"), l = kindOf("l"), two = main(), h = mainHand();
    if (two === "bow") return "Guard_Bow";
    if (two) return handed(LONGGUN.has(two) ? "Guard_Gun" : two === "spear" ? "Guard_Pike" : two === "staff" ? "Guard_Staff" : "Guard_Two", h);
    if (r === "pistol" || l === "pistol") return r === "pistol" ? "Pistol_Idle_Loop" : "Pistol_Idle_Loop_L";
    if (r === "shield" || l === "shield") return handed("Guard_Shield", l === "shield" ? "r" : "l");
    if (armed("r")) return "Guard_Blade";
    if (armed("l")) return "Guard_Blade_L";
    return /fist|claw/.test(r + l) ? "Guard_Fist" : "Guard_Bare";
  }
  function readyLoop() {
    if (S.guard && S.stance === "stand") return guardLoop();
    const r = kindOf("r"), l = kindOf("l"), two = main(), h = mainHand();
    if (two) {
      if (two === "bow") return "Bow_Idle";
      return handed(LONGGUN.has(two) ? "Rifle_Idle" : POLES.has(two) ? "Staff_Idle" : "Two_Hand_Idle", h);
    }
    if (r === "pistol" || l === "pistol") return r === "pistol" ? "Pistol_Idle_Loop" : "Pistol_Idle_Loop_L";
    if (r === "shield" || l === "shield") return handed("Idle_Shield_Loop", l === "shield" ? "l" : "r");
    if (armed("r")) return "Sword_Idle";
    if (armed("l")) return "Sword_Idle_L";
    if (isTorch(l)) return "Idle_Torch_Loop";
    if (isTorch(r)) return "Idle_Torch_Loop_L";
    return "Idle_Loop";
  }

  const HOLD = { sit: "Sitting_Idle_Loop", kneel: "Kneel_Idle" };
  function baseChoice() {
    if (S.stance === "sit" || S.stance === "kneel") return { name: HOLD[S.stance] };
    if (S.stance === "lie") return { name: "LayToIdle", hold: 0 };
    if (S.stance === "down") return { name: "Death01", hold: 1 };
    const v = S.speed;
    if (mounts.has(S.stance)) return { name: "Ride_" + S.stance + "_" + (v < 0.3 ? 0 : v < 2.4 ? 1 : v < 6 ? 2 : 3) };
    if (S.stance === "sneak") return v > 0.05 ? { name: "Crouch_Fwd_Loop", gait: v } : { name: "Crouch_Idle_Loop" };
    if (v <= 0.05) return { name: readyLoop() };
    return { name: "Gait", gait: v };
  }

  /* Walk, jog and sprint are one move that grows with the speed: neighbouring
     gaits are mixed so that stride times pace is exactly the speed asked for.
     Gives { a, b, u, pace }: two loops, how much of the second, strides a second */
  function gaitFor(v) {
    const L = ["Walk_Loop", "Jog_Fwd_Loop", "Sprint_Loop"].map(n => { const b = lib.baked(n); return { b, len: lib.stride(n) * b.dur, pace: 1 / b.dur }; });
    L[0].pace *= 1.35;                             /* a brisk walk before it breaks into a run */
    if (v <= L[0].len * L[0].pace) return { a: L[0].b, b: L[1].b, u: 0, pace: Math.max(0.2, v / L[0].len) };
    for (let i = 0; i < 2; i++) {
      const A = L[i], B = L[i + 1];
      if (v > B.len * B.pace && i === 0) continue;
      let lo = 0, hi = 1;
      for (let n = 0; n < 12; n++) { const u = (lo + hi) / 2; if ((A.len + (B.len - A.len) * u) * (A.pace + (B.pace - A.pace) * u) < v) lo = u; else hi = u; }
      return { a: A.b, b: B.b, u: lo, pace: v / (A.len + (B.len - A.len) * lo) };
    }
  }

  function setBase(fade) {
    const c = baseChoice(), top = S.base.top;
    if (c.name !== S.baseName || !top) {
      const b = c.name === "Gait" ? null : lib.baked(c.name), e = { b, loop: true };
      if (c.hold != null) { e.loop = false; e.rate = 0; e.t = c.hold * b.dur; }
      else if (c.name === "Gait") { e.b = { dur: 1 }; e.g = gaitFor(S.pace); S.pace = c.gait; }
      else if (!c.gait) e.t = opt.fidget === false ? 0 : rnd() * b.dur;
      S.base.add(e, fade);
      S.baseName = c.name;
    }
    if (c.name === "Gait") { const g = gaitFor(S.pace), e = S.base.top; e.g = g; e.rate = g.pace; }
    else if (c.gait) S.base.top.rate = Math.max(0.25, Math.min(2.5, S.pace / lib.stride(c.name)));
  }

  const IN = { sit: ["Sitting_Enter", 1], lie: ["LayToIdle", -1.15], kneel: ["Kneel_Enter", 1], down: ["Death01", 1.25] };
  const OUT = { sit: ["Sitting_Exit", 1], lie: ["LayToIdle", 1.05], kneel: ["Kneel_Enter", -1], down: ["LayToIdle", 1.05] };
  const move1 = ([name, rate], dz) => { const b = lib.baked(name); return { b, rate, t: rate > 0 ? 0 : b.dur, from: rate > 0 ? 0 : b.dur, end: rate > 0 ? b.dur : 0, dz, name: "~" + name }; };

  /* where the body ends up after falling, compared with where getting up begins */
  const fallen = () => { const a = lib.baked("Death01"), b = lib.baked("LayToIdle"), o = (a.n - 1) * 6; return -(a.p[o + 4] - b.p[4]); };

  function goto(next, now) {
    const was = S.stance;
    if (next === was) return 0;
    S.stance = next; S.still = 0; S.plan = [];
    if (now) { S.base.list = []; S.baseName = ""; setBase(0); return 0; }
    const lowBoth = (was === "lie" || was === "down") && (next === "lie" || next === "down");
    if (!lowBoth) {
      if (OUT[was]) S.plan.push(move1(OUT[was], was === "down" ? [fallen(), 0] : null));
      if (IN[next]) S.plan.push(move1(IN[next]));
    }
    if (S.plan.length) return startPlan();
    setBase(lowBoth ? 0.7 : 0.4);
    return 0.4;
  }
  function startPlan() {
    let time = 0;
    for (const e of S.plan) time += Math.abs((e.end - e.from) / e.rate) - 0.12;
    const e = S.plan.shift();
    S.base.add(e, 0.22); S.baseName = e.name;
    return time + 0.12;
  }
  function stepBase() {
    const top = S.base.top;
    if (top && S.baseName[0] === "~") {
      if (Math.abs(top.end - top.t) > Math.abs(top.rate) * 0.14) return;          /* still on the way */
      if (S.plan.length) { const e = S.plan.shift(); S.base.add(e, 0.2); S.baseName = e.name; return; }
      const same = S.stance === "lie" || S.stance === "down";
      if (same && top.t !== top.end) return;
      setBase(same ? 0.3 : 0.25);
      return;
    }
    setBase(mounts.has(S.stance) ? 0.5 : S.speed > 0.05 ? 0.22 : 0.3);
  }

  /* ---------- arms that keep carrying while the legs do something else ---------- */
  function wantCarry() {
    const out = new Map(), moving = S.speed > 0.05 || S.stance === "sneak", low = S.stance === "lie" || S.stance === "down";
    if (low) return out;
    const two = main();
    if (mounts.has(S.stance)) {                    /* what is drawn stays ready; a free hand keeps the reins */
      if (two === "bow") out.set("Bow_Idle", [ARM.l, 1]);
      else if (two) out.set(readyLoop(), [ARMS, 1]);
      else for (const h of ["l", "r"]) {
        const k = kindOf(h);
        if (isTorch(k)) out.set(handed("Idle_Torch_Loop", h), [ARM[h], 1]);
        else if (k === "shield") out.set(handed("Idle_Shield_Loop", h), [ARM[h], 1]);
        else if (k === "pistol") out.set(handed("Rifle_Idle", h), [ARM[h], 1]);
        else if (armed(h)) out.set(h === "r" ? "Carry_Blade" : "Carry_Blade_L", [ARM[h], 1]);
      }
      return out;
    }
    if (two && (moving || S.stance === "kneel" || S.stance === "sit")) { if (S.stance !== "sit") out.set(readyLoop(), [ARMS, 0.92]); }
    /* getting up, sitting down, or a still picture of a move that knows nothing of shields */
    const top = S.base.top, between = S.baseName[0] === "~" && !!top && !!top.b && !(S.baseName === "~held" && /Shield|Idle|Lay|Death/.test(top.b.name));
    if (!two) for (const h of ["l", "r"]) {
      const k = kindOf(h);
      if (isTorch(k)) out.set(handed("Idle_Torch_Loop", h), [ARM[h], 1]);
      else if (k === "shield" && (moving || between || S.stance === "kneel" || S.stance === "sit")) out.set(handed("Idle_Shield_Loop", h), [ARM[h], 0.9]);
      else if (k === "pistol" && moving) out.set(handed("Rifle_Idle", h), [ARM[h], 0.7]);
      else if (S.guard && S.speed > 0.05 && armed(h)) out.set(h === "r" ? "Carry_Blade" : "Carry_Blade_L", [ARM[h], 0.72]);      /* on the way to a foe the blade is up */
    }
    return out;
  }
  function stepCarry(dt) {
    const want = wantCarry();
    for (const [n, v] of want) if (!S.carry.has(n)) S.carry.set(n, { b: lib.baked(n), t: 0, w: S.base.list.length ? 0 : v[1], mask: v[0] });
    for (const [n, c] of S.carry) {
      const goal = want.has(n) ? want.get(n)[1] : 0;
      c.w += Math.max(-dt / 0.3, Math.min(dt / 0.3, goal - c.w));
      c.t = (c.t + dt) % c.b.dur;
      if (c.w <= 0 && !goal) S.carry.delete(n);
    }
  }

  /* ---------- acts ---------- */

  /* segs: [[name, { from, to, rate, fade, hit }]...], hits come from the moves */
  function makeAct(segs, o = {}) {
    const list = []; let time = 0; const hits = [];
    segs.forEach(([name, s = {}], i) => {
      const b = lib.baked(name), rate = s.rate || 1, from = s.from ?? (rate > 0 ? 0 : b.dur), end = s.to ?? (rate > 0 ? b.dur : 0), fade = i ? s.fade ?? 0.1 : 0;
      const len = s.loop ? s.loop : Math.abs((end - from) / rate), start = s.start ?? Math.max(0, time - fade);
      const base = name.replace(/_L$/, ""), h = s.hit ?? (HIT[base] ?? (madeHit(base) != null ? madeHit(base) * b.dur : null));
      if (h != null && s.hit !== false) hits.push(start + Math.max(0, (h - from) / rate));
      list.push({ e: { b, t: from, from, end: s.loop ? b.dur : end, rate, loop: !!s.loop, dz: s.dz || null }, start, fade });
      time = start + len;
    });
    if (o.hits) { hits.length = 0; hits.push(...o.hits); }
    if (!hits.length) hits.push(time * 0.4);
    const a = { list, i: 0, t: 0, time, hits, mix: new Mix(), w: 0, inn: o.in ?? 0.14, out: Math.min(o.out ?? 0.24, time * 0.5), body: o.calm && /_L$/.test(segs[0][0]) ? "upper" : o.body || "auto", soft: !!o.soft, low: 0, set: false, cut: null, begin: o.begin, end: o.end, gain: o.gain ?? 1, add: !!o.add, look: o.look ?? 1, marks: (o.marks || []).slice(), air: !!o.air, leap: o.leap != null ? { off: o.off, land: o.land, up: o.leap, path: o.path } : null, lie: o.lie ?? null, moved: !!o.moved, shield: segs.some(([n]) => /Shield/.test(n)), side: segs.some(([n]) => AWAY.test(n)) ? 1 : 0, own: null };
    a.hitP = hits.map(() => { let ok; const p = new Promise(r => { ok = r; }); return { p, ok, at: 0, did: false }; });
    a.doneP = new Promise(r => { a.ok = r; });
    a.handle = { done: a.doneP, hit: a.hitP[0].p, hits: a.hitP.map(x => x.p), time, hitAt: time ? hits[0] / time : 0 };
    if (o.path) {
      Object.assign(a.handle, { off: (o.off || 0) / time, land: (o.land || 0) / time, path: u => o.path(u * time) });
      Object.defineProperty(a.handle, "now", { get: () => Math.min(1, a.t / time) });
    }
    return a;
  }
  function begin(a) {
    a.mix.add(a.list[0].e, 0);
    S.acts.push(a);
    S.still = 0;
    if (a.begin) a.begin();
  }
  const settle = a => { a.hitP.forEach(h => { if (!h.did) { h.did = true; h.ok(); } }); if (!a.set) { a.set = true; a.ok(); if (a.end) a.end(); } };
  const cut = (a, fade) => { if (!a.cut) { a.cut = { t: 0, fade, w: a.w }; settle(a); } };

  function play(a, now) {
    const cur = S.acts.filter(x => !x.cut && !x.soft && x.t < x.time - x.out);
    S.acts.forEach(x => { if (x.soft) cut(x, 0.3); });
    if (now) { cur.forEach(x => cut(x, 0.14)); S.queue.splice(0).forEach(settle); begin(a); }
    else if (cur.length || S.queue.length) { S.queue.push(a); while (S.queue.length > 8) settle(S.queue.shift()); }
    else begin(a);
    return a.handle;
  }

  const legsBusy = () => S.speed > 0.05 || (S.stance !== "stand" && S.stance !== "sneak") || S.baseName[0] === "~";
  function stepActs(dt) {
    for (const a of S.acts) {
      a.t += dt;
      while (a.marks.length && a.t >= a.marks[0][0]) a.marks.shift()[1](a);
      while (a.i < a.list.length - 1 && a.t >= a.list[a.i + 1].start) { a.i++; a.mix.add(a.list[a.i].e, a.list[a.i].fade); }
      a.mix.step(dt);
      a.hits.forEach((h, i) => { const x = a.hitP[i]; if (!x.did && a.t >= h) { x.did = true; x.ok(); } });
      const inW = a.inn > 0 ? smooth(a.t / a.inn) : 1, outW = smooth((a.time - a.t) / a.out);
      a.w = Math.min(inW, outW);
      if (a.cut) { a.cut.t += dt; a.w = a.cut.w * (1 - smooth(a.cut.t / a.cut.fade)); }
      const low = a.body === "whole" ? 0 : mounts.has(S.stance) ? 1 : a.body === "full" ? 0 : a.body === "upper" ? 1 : legsBusy() || (S.guard && a.body === "auto") || (S.stance === "sneak" && a.body !== "fight") ? 1 : 0;
      a.low += Math.max(-dt / 0.2, Math.min(dt / 0.2, low - a.low));
      if (a.t - dt <= 0) a.low = low;
      if (a.t >= a.time) settle(a);
    }
    const last = S.acts[S.acts.length - 1];
    if (S.queue.length && (!last || last.cut || last.t >= last.time - last.out)) begin(S.queue.shift());
    S.acts = S.acts.filter(a => a.cut ? a.cut.t < a.cut.fade : a.t < a.time);
  }
  const partial = new Float32Array(NB);
  function layActs() {
    const low = S.stance === "lie" || S.stance === "down", M = low ? ARMS : TORSO;
    for (const a of S.acts) {
      a.mix.read();
      if (a.add) { jolt(a, M); continue; }
      if (a.low > 0 && !low) face(a.mix.q, a.low * (S.speed > 0.05 ? 0.7 : 1));
      for (let b = 0; b < NB; b++) partial[b] = 1 + (M[b] - 1) * a.low;
      /* a move that knows nothing of shields leaves the arm that holds one alone */
      if (!a.shield) for (const h of ["r", "l"]) if (S.shield[h].on > 0 && a.own !== h && a.own !== "both") for (let b = 0; b < NB; b++) partial[b] *= 1 - ARM[h][b] * S.shield[h].on;
      blend(Q, P, a.mix.q, a.mix.p, a.w * a.gain, partial);
    }
  }

  /* the hips stay with the base, so the back makes up the difference: the
     chest still faces where the act wants it */
  const f1 = new THREE.Quaternion(), f2 = new THREE.Quaternion(), f3 = new THREE.Quaternion(), S1 = INDEX.spine_01 * 4;
  function face(q, w) {
    f1.fromArray(Q, 0).multiply(f3.fromArray(Q, 4)).invert();
    f2.fromArray(q, 0).multiply(f3.fromArray(q, 4)).multiply(f3.fromArray(q, S1));
    f1.multiply(f2);
    f3.fromArray(q, S1).slerp(f1, w).toArray(q, S1);
  }

  /* a flinch is laid on as a change, so it works from any pose and can be made
     stronger than the packs' own */
  const jq = new THREE.Quaternion(), jr = new THREE.Quaternion(), still0 = new THREE.Quaternion();
  function jolt(a, M) {
    const b = a.mix.top.b, end = (b.n - 1) * NB * 4, w = a.w * a.gain;
    for (let i = 1; i < NB; i++) {
      const u = w * (1 + (M[i] - 1) * a.low);
      if (u < 0.001) continue;
      jr.fromArray(b.q, end + i * 4).invert().multiply(jq.fromArray(a.mix.q, i * 4));
      if (jr.w < 0) jr.set(-jr.x, -jr.y, -jr.z, -jr.w);
      jq.copy(still0).slerp(jr, Math.min(1, u / 2)); jr.copy(jq).multiply(jq);      /* halves, so more than all of it is possible */
      jq.fromArray(Q, i * 4).multiply(jr).normalize().toArray(Q, i * 4);
    }
    for (let k = 3; k < 6; k++) P[k] += (a.mix.p[k] - b.p[(b.n - 1) * 6 + k]) * w * (1 - a.low);
  }

  /* small things a standing figure does by itself */
  function stepFidget(dt) {
    const seated = mounts.has(S.stance), quiet = S.fidget && (seated || S.stance === "stand" && S.speed <= 0.05) && !S.acts.length && !S.queue.length && S.baseName[0] !== "~";
    if (!quiet) { if (S.acts.some(a => !a.soft) || S.speed > 0.05) { S.still = 0; S.glance = null; } return; }
    S.still += dt;
    if (S.still < S.nextFidget) return;
    S.still = 0; S.nextFidget = 5 + rnd() * 9;
    const free = !kindOf("r") && !kindOf("l"), x = rnd();
    if (x < 0.5 || !free || seated || S.guard) S.glance = { t: 0, dur: 2.6 + rnd() * 1.6, yaw: (rnd() < 0.5 ? -1 : 1) * (0.35 + rnd() * 0.45), back: rnd() < 0.5 ? -0.6 : 0, pitch: (rnd() - 0.4) * 0.16 };
    else if (x < 0.75) begin(makeAct([[rnd() < 0.5 ? "Shift_Weight" : "Shift_Weight_L"]], { soft: true, in: 0.6, out: 0.6 }));
    else begin(makeAct([[x < 0.93 ? "Idle_FoldArms_Loop" : "Idle_Talking_Loop", { loop: 5 + rnd() * 4, hit: false }]], { soft: true, in: 0.7, out: 0.7 }));
  }

  /* ---------- fingers closed on what is held ---------- */
  function layGrips(dt) {
    for (const h of ["r", "l"]) {
      const k = kindOf(h), goal = k && !BARE.has(k) ? 1 : 0;
      S.grip[h] += Math.max(-dt / 0.15, Math.min(dt / 0.15, goal - S.grip[h]));
      if (S.grip[h] <= 0) continue;
      const b = lib.baked(h === "r" ? "Sword_Idle" : "Sword_Idle_L");
      for (const i of FINGERS[h]) THREE.Quaternion.slerpFlat(Q, i * 4, Q, i * 4, b.q, i * 4, S.grip[h]);
    }
  }

  /* ---------- looking ---------- */
  const W = BONES.map(() => new THREE.Quaternion()), t1 = new THREE.Quaternion(), t2 = new THREE.Quaternion(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), eul = new THREE.Euler(0, 0, 0, "YXZ"), one = new THREE.Quaternion();
  const CHAIN = ["root", "pelvis", "spine_01", "spine_02", "spine_03", "neck_01", "Head"].map(n => INDEX[n]);
  const REST_HEAD = () => lib.rig.world[INDEX.Head];
  /* a turn by yaw, and up or down as seen by somebody who faces `way`: with the chest wound up sideways, a
     nod about the figure's own axis would tip the head over its shoulder */
  const angle = (yaw, pitch, way) => t1.setFromAxisAngle(k0.set(0, 1, 0), yaw).multiply(g0.setFromAxisAngle(k0.set(Math.cos(way), 0, -Math.sin(way)), pitch));
  const k0 = new THREE.Vector3(), g0 = new THREE.Quaternion();
  function layLook(dt) {
    let yaw = 0, pitch = 0, way = 0, calm = S.stance === "lie" || S.stance === "down" ? 0 : 1;
    for (const a of S.acts) calm *= 1 - a.w * (1 - a.look);
    for (const i of CHAIN) { W[i].fromArray(Q, i * 4); if (PARENTS[i] >= 0) W[i].premultiply(W[PARENTS[i]]); }
    if (S.look && F.bones.Head) {
      const top = F.bones.root && F.bones.root.parent || F.root;
      v1.copy(S.look); top.worldToLocal(v1);
      F.bones.Head.getWorldPosition(v2); top.worldToLocal(v2); v2.y += 0.08;
      v1.sub(v2);
      const wantYaw = Math.atan2(v1.x, v1.z), wantPitch = -Math.atan2(v1.y, Math.hypot(v1.x, v1.z));
      /* where the head points already */
      t2.copy(W[INDEX.Head]).multiply(t1.copy(REST_HEAD()).invert());
      v2.set(0, 0, 1).applyQuaternion(t2);
      way = Math.hypot(v2.x, v2.z) > 0.2 ? Math.atan2(v2.x, v2.z) : 0;
      let d = wantYaw - way;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      const behind = Math.max(0, Math.min(1, (Math.abs(d) - 2.2) / 0.6));     /* right behind: no use twisting */
      yaw = Math.max(-1.25, Math.min(1.25, d)) * (1 - behind);
      pitch = Math.max(-0.6, Math.min(0.5, wantPitch + Math.asin(Math.max(-1, Math.min(1, v2.y))))) * (1 - behind);
    } else if (S.glance) {
      const g = S.glance; g.t += dt;
      const u = g.t / g.dur;
      if (u >= 1) S.glance = null;
      else { yaw = u < 0.45 ? g.yaw : g.yaw * g.back; pitch = g.pitch; if (u > 0.82) yaw = 0; }
    }
    const k = 1 - Math.exp(-dt * (S.look ? 7 : 4));
    S.lookYaw += (yaw * calm - S.lookYaw) * k;
    S.lookPitch += (pitch * calm - S.lookPitch) * k;
    if (Math.abs(S.lookYaw) + Math.abs(S.lookPitch) < 0.0005) return;
    for (const [n, part] of S.guard ? [["spine_03", 0.3], ["neck_01", 0.28], ["Head", 0.42]] : [["spine_03", 0.2], ["neck_01", 0.3], ["Head", 0.5]]) {
      const i = INDEX[n], pa = PARENTS[i];
      /* the parent may have turned already: work from its new turn */
      const D = t2.copy(angle(S.lookYaw * part, S.lookPitch * part, way));
      way += S.lookYaw * part;
      const L = one.fromArray(Q, i * 4), pw = W[pa];
      t1.copy(pw).invert().multiply(D).multiply(pw).multiply(L).normalize();
      t1.toArray(Q, i * 4);
      W[i].copy(pw).multiply(t1);
    }
  }

  /* Fades between poses can push a foot through the floor.  Such a leg bends a
     little more, so the sole stays on top.  In a jump the floor is where it was
     until the feet have left it, and then where the jump comes down. */
  const k1 = new THREE.Vector3(), k2 = new THREE.Vector3(), k3 = new THREE.Vector3(), hipP = new THREE.Vector3(), knee = new THREE.Vector3(), ankle = new THREE.Vector3(), aim = new THREE.Vector3(), g1 = new THREE.Quaternion(), g2 = new THREE.Quaternion();
  function layFloor(dt) {
    const flying = S.acts.find(a => a.air && !a.cut), leap = flying && flying.leap;
    let level = 0;
    if (leap) {
      const y = leap.path(flying.t).y, since = flying.t - leap.off;
      if (since < 0.12) { S.floor = Math.min(1, 1 - since / 0.12); level = -y; }
      else { level = leap.up - y; S.floor = level < 0.02 && flying.t > leap.off + (leap.land - leap.off) * 0.5 ? 1 : 0; }
    } else S.floor = flying || (mounts.has(S.stance) && S.stance !== "top") ? 0 : Math.min(1, S.floor + dt / 0.2);
    if (S.floor <= 0) return;
    const pos = lib.rig.pos;
    W[0].fromArray(Q, 0); W[1].fromArray(Q, 4).premultiply(W[0]);
    /* A slow run has a moment with both feet in the air, and somebody who stops in it would seem to hang there:
       the hips come down until a sole is near the ground, nearer the slower they go. */
    let calm = leap || S.stance !== "stand" ? 0 : S.floor;
    for (const a of S.acts) if (!a.add) calm *= 1 - a.w;
    if (calm > 0.01) {
      let low = Infinity;
      for (const s of ["l", "r"]) {
        const it = INDEX["thigh_" + s];
        for (let i = it; i < it + 4; i++) W[i].fromArray(Q, i * 4).premultiply(W[PARENTS[i]]);
        k2.fromArray(P, 3).applyQuaternion(W[0]).add(k1.fromArray(P, 0));
        for (let i = it; i < it + 4; i++) k2.add(k1.copy(pos[i]).applyQuaternion(W[PARENTS[i]]));
        low = Math.min(low, k2.y, k2.y + k1.set(0, 0.09, 0).applyQuaternion(W[it + 3]).y);
      }
      const drop = (low - 0.02 - 0.06 * Math.max(0, Math.min(1, (S.speed - 2) / 3))) * calm;
      if (drop > 0.001) k1.set(0, -Math.min(drop, 0.25), 0).applyQuaternion(g1.copy(W[0]).invert()).add(k2.fromArray(P, 3)).toArray(P, 3);
    }
    for (const s of ["l", "r"]) {
      const it = INDEX["thigh_" + s], ic = it + 1, ia = it + 2, ib = it + 3;
      for (const i of [it, ic, ia, ib]) W[i].fromArray(Q, i * 4).premultiply(W[PARENTS[i]]);
      hipP.fromArray(P, 3).applyQuaternion(W[0]).add(k1.fromArray(P, 0)).add(k1.copy(pos[it]).applyQuaternion(W[1]));
      knee.copy(pos[ic]).applyQuaternion(W[it]).add(hipP);
      ankle.copy(pos[ia]).applyQuaternion(W[ic]).add(knee);
      const ball = k1.copy(pos[ib]).applyQuaternion(W[ia]).y + ankle.y, tip = k2.set(0, 0.09, 0).applyQuaternion(W[ib]).y + ball;
      const under = (level + Math.max(-ball, -tip - 0.005)) * S.floor;
      if (under < 0.002) continue;
      aim.copy(ankle); aim.y += under;
      const a = pos[ic].length(), b = pos[ia].length(), d = k1.copy(aim).sub(hipP), len = Math.min(d.length(), (a + b) * 0.998);
      d.normalize();
      const n = k2.copy(knee).sub(hipP); n.addScaledVector(d, -n.dot(d));
      if (n.lengthSq() < 1e-6) n.set(0, 0, 1).addScaledVector(d, -d.z);
      n.normalize();
      const c = Math.max(-1, Math.min(1, (a * a + len * len - b * b) / (2 * a * len)));
      k3.copy(d).multiplyScalar(c * a).addScaledVector(n, Math.sqrt(1 - c * c) * a).add(hipP);        /* the new knee */
      g1.setFromUnitVectors(knee.sub(hipP).normalize(), k1.copy(k3).sub(hipP).normalize());
      W[it].premultiply(g1); W[ic].premultiply(g1);
      ankle.copy(pos[ia]).applyQuaternion(W[ic]).normalize();
      g1.setFromUnitVectors(ankle, aim.sub(k3).normalize());
      W[ic].premultiply(g1);
      for (const [i, p] of [[it, 1], [ic, it], [ia, ic]]) g2.copy(W[p]).invert().multiply(W[i]).toArray(Q, i * 4);
    }
  }

  /* ---------- the shield arm ----------

     The board hangs on the forearm and its bar is where the fist is while the wrist is straight.  So the wrist
     is kept straight, and what the hand was meant to roll the forearm rolls instead.
     Then there is the body.  Two ways to hold a shield are mixed: the way the move wants it, and "Shield_Side",
     where the board stands beside the body and faces outward and nothing of the body can be in it.  A run and a
     low stance take the second; else a few points of the body are held against the board, and the arm goes to
     the side only as far as they need. */
  const BODY = [["Head", 0, 0.1, 0.03, 0.12, 1], ["neck_01", 0, 0.03, 0, 0.075, 1], ["spine_03", 0, 0.1, 0.01, 0.15, 1], ["spine_02", 0, 0.02, 0, 0.15, 1], ["pelvis", 0, 0, 0, 0.15, 1]];
  const REACHES = { dagger: 0.36, axe: 0.6, mace: 0.6, hammer: 0.6, wand: 0.3, thrown: 0.3 };
  const FW = BONES.map(() => new THREE.Quaternion()), FP = BONES.map(() => new THREE.Vector3()), marks = Array.from({ length: 48 }, () => ({ p: new THREE.Vector3(), soon: new THREE.Vector3(), r: 0, solid: false }));
  const s1 = new THREE.Vector3(), s2 = new THREE.Vector3(), s3 = new THREE.Vector3(), u1 = new THREE.Quaternion(), u2 = new THREE.Quaternion(), u3 = new THREE.Quaternion(), armQ = new Float32Array(16);
  let markN = 0;
  const markAt = (p, r, solid) => { if (markN < marks.length) { const m = marks[markN++]; m.p.copy(p); m.r = r; m.solid = solid; } };
  const limb = (a, b, r0, r1, n) => { for (let i = 0; i < n; i++) markAt(s3.lerpVectors(a, b, i / (n - 1)), r0 + (r1 - r0) * i / (n - 1), false); };
  function bodyMarks(h, dt) {
    const pos = lib.rig.pos, o = h === "l" ? "r" : "l";
    markN = 0;
    for (let i = 0; i < NB; i++) {
      const pa = PARENTS[i];
      FW[i].fromArray(Q, i * 4); FP[i].copy(i < 2 ? s1.fromArray(P, i * 3) : pos[i]);
      if (pa >= 0) { FW[i].premultiply(FW[pa]); FP[i].applyQuaternion(FW[pa]).add(FP[pa]); }
    }
    for (const [n, x, y, z, r, solid] of BODY) { const i = INDEX[n]; markAt(s1.set(x, y, z).applyQuaternion(u1.copy(lib.rig.world[i]).invert().premultiply(FW[i])).add(FP[i]), r, !!solid); }
    for (const s of ["l", "r"]) {
      const t = INDEX["thigh_" + s];
      limb(FP[t], FP[t + 1], 0.11, 0.09, 7); limb(FP[t + 1], FP[t + 2], 0.085, 0.065, 6);
    }
    limb(FP[INDEX["lowerarm_" + o]], FP[INDEX["hand_" + o]], 0.05, 0.04, 3);
    if (armed(o)) {
      const ih = INDEX["hand_" + o], k = kindOf(o), long = REACHES[k] || 0.8;
      s1.set(0, 0.085, 0.03).applyQuaternion(FW[ih]).add(FP[ih]); s2.set(0, 0, 1).applyQuaternion(FW[ih]);
      for (let i = 0; i < 10; i++) markAt(s3.copy(s1).addScaledVector(s2, long * i / 9), 0.045, false);
    }
    /* where each will be in a moment, so the arm is out of the way in time */
    const X = S.shield[h], n = markN * 3, known = X.was && X.was.n === n && dt > 0.001, W0 = known ? X.was : (X.was = { n, a: new Float32Array(marks.length * 3) });
    for (let i = 0; i < markN; i++) { const m = marks[i]; m.soon.copy(m.p); if (known) m.soon.addScaledVector(s1.fromArray(W0.a, i * 3).negate().add(m.p).clampLength(0, 0.15), Math.min(4, 0.09 / dt)); m.p.toArray(W0.a, i * 3); }
  }
  /* how deep the body is in the board, in metres, with the arm at `side` */
  function tryArm(h, side, sideB, board, on) {
    const ic = INDEX["clavicle_" + h], pos = lib.rig.pos, chest = PARENTS[ic];
    for (let k = 0; k < 4; k++) {
      const i = ic + k;
      u1.fromArray(Q, i * 4);
      if (side > 0) u1.slerp(u2.fromArray(sideB.q, i * 4), side);
      if (k === 3) {
        /* the hand, seen from its place at rest: its roll goes to the forearm, the rest of it is dropped */
        u2.copy(u1).multiply(u3.copy(lib.rig.quat[i]).invert());
        if (u2.w < 0) u2.set(-u2.x, -u2.y, -u2.z, -u2.w);
        const l = Math.hypot(u2.y, u2.w) || 1, roll = Math.max(-1.2, Math.min(1.2, 2 * Math.atan2(u2.y / l, u2.w / l)));
        u3.setFromAxisAngle(s1.set(0, 1, 0), roll * on);
        u2.fromArray(armQ, 8).multiply(u3).toArray(armQ, 8);
        u1.slerp(lib.rig.quat[i], on);
      }
      u1.toArray(armQ, k * 4);
    }
    if (!board) return 0;
    u1.copy(FW[chest]); s1.copy(FP[chest]);
    for (let k = 0; k < 3; k++) { s1.add(s2.copy(pos[ic + k]).applyQuaternion(u1)); u1.multiply(u2.fromArray(armQ, k * 4)); }
    const sock = F.sockets["arm_" + h];
    s1.add(s2.copy(sock.position).applyQuaternion(u1)); u1.multiply(sock.quaternion).invert();
    let deep = 0;
    for (let i = 0; i < markN; i++) {
      const m = marks[i];
      for (let k = 0; k < 2; k++) {
        s2.copy(k ? m.soon : m.p).sub(s1).applyQuaternion(u1);
        const z = board(s2.x, s2.y);
        if (z !== z) continue;
        const behind = s2.z + m.r - (z - 0.025), ahead = z - s2.z + m.r;
        const d = m.solid ? behind : Math.min(behind, ahead);
        if (d > deep && s2.z < z + 0.5) deep = d;
      }
    }
    return deep;
  }
  function layShields(dt) {
    for (const h of ["l", "r"]) {
      const X = S.shield[h], on = kindOf(h) === "shield";
      X.on = Math.max(0, Math.min(1, X.on + (on ? dt : -dt) / 0.2));
      if (X.on <= 0) { X.side = 0; X.was = null; continue; }
      const low = (S.stance === "lie" || S.stance === "down") && S.baseName[0] !== "~", sideB = lib.baked(h === "l" ? "Shield_Side" : "Shield_Side_L"), board = low ? null : boardOf(F, h);
      let want = low ? 0 : S.stance === "sneak" || S.stance === "sit" || S.stance === "kneel" || S.stance === "drive" || S.baseName === "~LayToIdle" ? 1 : S.stance === "stand" ? smooth((S.speed - 3.6) / 1.4) : 0, calm = 1;
      for (const a of S.acts) if (!a.cut) { if (a.shield) calm = Math.min(calm, 1 - a.w); else if (a.side && a.t < a.time - a.out) want = Math.max(want, a.side); }
      if (board && calm > 0 && want < 1) {
        bodyMarks(h, dt);
        let best = want, least = Infinity;
        for (let n = 0; n < 6; n++) {
          const at = want + (1 - want) * n / 5, d = tryArm(h, at, sideB, board, X.on);
          if (d < least - 0.004) { least = d; best = at; }
          if (d < 0.006) break;
        }
        want = best;
      }
      want *= calm;
      X.side += (want - X.side) * (1 - Math.exp(-dt * (want > X.side ? 16 : 3.5)));
      if (X.side < 0.002) X.side = 0;
      tryArm(h, X.side, sideB, null, X.on);
      Q.set(armQ, INDEX["clavicle_" + h] * 4);
    }
  }

  function layBreath(dt) {
    S.breath += dt;
    if (S.stance !== "lie" || S.baseName[0] === "~") return;
    const i = INDEX.spine_03;
    t1.setFromAxisAngle(v1.set(1, 0, 0), Math.sin(S.breath * 1.5) * 0.018);
    one.fromArray(Q, i * 4).multiply(t1).toArray(Q, i * 4);
  }

  /* ---------- what each act is made of ---------- */

  const freeHand = () => main() ? (main() === "bow" || mainHand() === "l" ? "r" : "l") : (kindOf("r") && !kindOf("l") && !main()) ? "l" : (kindOf("l") === "shield" || !kindOf("r") ? "r" : "l");
  /* the arm that goes up before the face: a shield's, or the one that is free */
  const upHand = () => { const l = kindOf("l"), r = kindOf("r"); return l === "shield" ? "l" : r === "shield" ? "r" : main() === "bow" ? "r" : main() ? (mainHand() === "l" ? "r" : "l") : l && !r ? "r" : l && r && isTorch(l) ? "r" : "l"; };
  const handOf = o => o.hand === "l" || o.hand === "r" ? o.hand : null;
  /* the hand for everyday things: the right one, unless it holds a shield and the left one does not */
  /* a shield on the other arm: the blade then goes over the hip in front of the body, not across to that side */
  const past = h => (S.gear[h === "l" ? "r" : "l"] || {}).k === "shield";
  const right = () => { const k = h => (S.gear[h] || {}).k; return k("r") === "shield" && k("l") !== "shield" && k("l") ? "l" : "r"; };

  function attack(o) {
    let anim = String(o.anim || "slash"), hand = handOf(o);
    const both = o.hand === "both";
    if (!hand) hand = main() ? (main() === "bow" ? "r" : mainHand()) : armed("r") || !armed("l") ? "r" : "l";
    let k = String(o.k || kindOf(hand) || "");
    const two = both && !/pistol|dagger/.test(k) ? TWO.has(k) || BARE.has(k) === false : TWO.has(k) && !kindOf(hand === "r" ? "l" : "r");
    const H = n => handed(n, hand);
    if (anim === "drop") return drop({ ...o, hand, two });
    if (mounts.has(S.stance)) {                    /* the legs are busy keeping the seat */
      if (anim === "kick") anim = "bash";
      if (anim === "spin") anim = "slash";
      if (anim === "dual") return makeAct([["Ride_Slash", { to: 0.72 }], ["Ride_Slash_L", { fade: 0.2, from: 0.12 }]], { body: "fight", look: 0.35, in: 0.12, out: 0.28 });
      if (!two && anim === "slash" && k !== "fist" && k !== "claw") return makeAct([[H("Ride_Slash")]], { body: "fight", look: 0.35, in: 0.12, out: 0.28 });
    }
    const fight = { body: "fight", look: 0.35, in: 0.12, out: 0.28 };
    if (anim === "shoot" && k === "wand") return cast({ anim: "hurl", hand });
    if (anim === "shoot" && (k === "thrown" || BARE.has(k))) anim = "throw";
    if ((anim === "slash" || anim === "overhead" || anim === "stab") && LONGGUN.has(k)) anim = "bash";
    switch (anim) {
      case "slash": case "swing": case "sweep":
        if (k === "fist" || k === "claw") { if (k === "claw") return makeAct([[H("Melee_Hook")], [H("Melee_Hook_Rec"), { fade: 0.08 }]], { ...fight, in: 0.17 }); return attack({ ...o, anim: "punch" }); }
        if (two) return makeAct([[H("Two_Hand_Sweep")]], fight);
        return makeAct([
          [[H("Sword_Regular_A")], [H("Sword_Regular_A_Rec"), { fade: 0.07, rate: 1.25 }]],
          [[H("Sword_Regular_B")], [H("Sword_Regular_B_Rec"), { fade: 0.07, rate: 1.25 }]],
          [[H("Sword_Regular_C"), { from: 0.22, rate: 1.15 }]],
        ][S.turns.slash++ % 3], { ...fight, in: 0.15 });
      case "overhead": case "chop": return makeAct([[H(two ? "Two_Hand_Overhead" : "Sword_Attack")]], fight);
      case "stab": case "thrust": return makeAct([[H(two ? "Thrust_Two" : "Thrust")]], fight);
      case "spin": return makeAct([[H(two ? "Spin_Two" : "Spin_Sweep")]], { ...fight, body: "full", look: 0 });
      case "bash": {
        const s = kindOf("l") === "shield" || k === "shield" && hand === "l" ? "l" : kindOf("r") === "shield" || k === "shield" ? "r" : null;
        if (s) return makeAct([[handed("Shield_Bash", s === "l" ? "r" : "l")]], fight);
        return makeAct([[H("Melee_Hook")], [H("Melee_Hook_Rec"), { fade: 0.08 }]], { ...fight, in: 0.17 });
      }
      case "punch": {
        const right = o.hand ? hand === "r" : S.turns.punch++ % 2 === 1;
        return makeAct([[right ? "Punch_Cross" : "Punch_Jab"]], { ...fight, in: 0.17 });
      }
      case "kick": return makeAct([[H("Kick")]], { ...fight, body: "full", look: 0.6 });
      case "dual": return makeAct([["Sword_Regular_A"], ["Sword_Regular_A_L", { fade: 0.16, from: 0.03 }], ["Sword_Regular_A_Rec_L", { fade: 0.07, rate: 1.2 }]], { ...fight, in: 0.15 });
      case "shoot":
        if (k === "bow") return makeAct([[handed("Bow_Shoot", hand === "l" && kindOf("r") === "bow" ? "r" : "l")]], { ...fight, look: 0.2 });
        if (k === "crossbow" || k === "rifle") return makeAct([[H(k === "rifle" ? "Rifle_Shoot" : "Crossbow_Shoot")]], { ...fight, look: 0.2 });
        return makeAct([[H("Pistol_Aim_Neutral"), { rate: 0.55, hit: false }], [H("Pistol_Shoot"), { fade: 0.08 }]], { ...fight, in: 0.2, look: 0.4 });
      case "throw": return makeAct([[H("OverhandThrow")]], fight);
      default: return attack({ ...o, anim: k === "bow" || LONGGUN.has(k) || k === "pistol" ? "shoot" : BARE.has(k) ? "punch" : "slash" });
    }
  }

  /* With a shield on the other arm a spell is worked with one hand, and a weapon in it points and lifts as the open hand would */
  const oneArm = (name, hand) => shieldHand() && shieldHand() !== hand && armed(hand) ? "Armed_" + name : name;
  const SPELLS = { beam: "Cast_Beam", burst: "Cast_Burst", rise: "Cast_Rise", touch: "Cast_Touch", ward: "Cast_Ward", summon: "Cast_Summon", wave: "Cast_Wave" };
  function cast(o) {
    const anim = String(o.anim || "hurl"), hand = handOf(o) || freeHand(), spell = { calm: true, body: "fight", look: 0.5, in: 0.16, out: 0.3 };
    if (SPELLS[anim]) return makeAct([[handed(oneArm(SPELLS[anim], hand), hand)]], spell);
    if (main() === "staff" && !handOf(o)) return makeAct([[handed("Staff_Cast", mainHand())]], spell);
    if (anim === "staff") return makeAct([[handed("Staff_Cast", hand)]], spell);
    if (!kindOf(hand)) return makeAct([[handed("Cast_Hurl", hand)]], { ...spell, calm: false, in: 0.14, look: 0.7 });
    return makeAct(["Spell_Simple_Enter", "Spell_Simple_Shoot", "Spell_Simple_Exit"].map((n, i) => [handed(n, hand), { fade: 0.05, hit: i === 1 ? undefined : false }]), spell);
  }

  const EMOTES = { wave: "Wave", point: "Point", shrug: "Shrug", cheer: "Cheer", bow: "Bow", laugh: "Laugh", threaten: "Threaten", beckon: "Beckon", whisper: "Whisper", yell: "Yell" };
  const casual = { calm: true, in: 0.22, out: 0.32 };
  function emote(o) {
    const anim = String(o.anim || "wave"), hand = handOf(o) || freeHand();
    if (anim === "nod" || anim === "yes") return makeAct([["Yes", { rate: 1.15 }]], { ...casual, look: 0.4 });
    if (anim === "dance") return makeAct([["Dance_Loop", { loop: 4, hit: false }]], { in: 0.35, out: 0.4, body: "full", look: 0.3 });
    if (anim === "fold") return makeAct([["Idle_FoldArms_Loop", { loop: 4, hit: false }]], { in: 0.5, out: 0.5 });
    if (anim === "talk") return say({});
    if (anim === "leap") return mounts.has(S.stance) ? MAKE.dodge(o) : makeAct([["Roll", { rate: 1.05, hit: false }]], { in: 0.12, out: 0.25, body: "full", look: 0, hits: [0.12], air: true });
    return makeAct([[handed(anim === "point" && armed(hand) && kindOf(hand) !== "pistol" ? "Point_Blade" : EMOTES[anim] || "Wave", anim === "threaten" && armed("r") ? "r" : hand)]], { ...casual, look: anim === "bow" || anim === "laugh" ? 0 : 0.7, body: anim === "cheer" || anim === "bow" ? "full" : "auto" });
  }
  function say(o) {
    const how = String(o.how || "say");
    if (how === "yell" || how === "shout") { const h = shieldHand() === "r" ? "l" : "r"; return makeAct([[handed(oneArm("Yell", h), h)]], casual); }
    if (how === "whisper") return makeAct([[handed("Whisper", handOf(o) || freeHand())]], casual);
    if (how === "taunt") return makeAct([[handed("Threaten", handOf(o) || right())]], casual);
    return makeAct([[S.stance === "sit" ? "Sitting_Talking_Loop" : "Idle_Talking_Loop", { loop: 2.9, hit: false }]], { in: 0.35, out: 0.45 });
  }

  /* ---------- jumps, and getting on and off ---------- */

  /* After a bad landing the figure lies where it fell for a moment and gets up,
     unless the caller has told it in the meantime to lie or that it is down. */
  const flat = [["Hit_Knockback", { from: 0.24, fade: 0.1, hit: false }], ["LayToIdle", { fade: 0.2, rate: 1.2, hit: false }]];
  const stayDown = at => [at, a => { if (S.stance === "lie" || S.stance === "down") cut(a, 0.35); }];
  const durOf = n => lib.baked(n).dur;

  function jump(o) {
    const bad = o.res === "fall", down = Number(o.up) < 0;
    let how = String(o.how || (down ? "down" : Number(o.up) > 0.5 ? "up" : "across"));
    if (!/^(over|across|up|down)$/.test(how)) how = "over";
    const dist = num(o.dist, { over: 1.5, across: 3, up: 0.9, down: 1.2 }[how], 0, 40), up = num(o.up, { over: 0, across: 0, up: 1, down: -1.5 }[how], -30, 12);
    if (mounts.has(S.stance)) return offAct({ how: "jump", dist, up: Math.abs(up) });
    if (how === "up" && up > 1.2) {
      const n = climbEdge(up, dist), s = spec(n), t = durOf(n), more = bad ? [["Hit_Knockback", { from: 0.04, fade: 0.24, hit: false }], flat[1]] : [];
      return makeAct([[n, {}], ...more], { body: "whole", air: true, in: 0.12, out: 0.25, look: 0, off: s.off, land: s.land, path: x => s.path(Math.min(x, t)), marks: bad ? [stayDown(t + 0.85)] : [] });
    }
    const run = how === "across" || (how === "down" && dist > 2.5), high = how === "over" || how === "up";
    const h = how === "over" ? 0.3 : how === "up" ? 0.22 : how === "down" && !run ? 0.14 : Math.max(0.3, Math.min(1.1, dist * 0.14));
    const way = arc(up, h), T = way.T, segs = [];
    let off;
    if (run) { const n = leapFar(T); off = spec(n).off; segs.push([n, { to: off + T, hit: false }]); }
    else {
      const n = high ? "NinjaJump_Start" : "Jump_Start", d = durOf(n), go = d * 0.115, slow = 0.42, far = d * 0.42;
      off = go / slow + 0.03;
      segs.push([n, { to: go, rate: slow, hit: false }], [n, { from: go * 0.96, to: far, rate: Math.min(1.1, (far - go) / (T * 0.75)), fade: 0.03, hit: false }]);
      const spent = (far - go * 0.96) / Math.min(1.1, (far - go) / (T * 0.75)), rest = T - spent;
      if (rest > 0.02) segs.push([high ? "NinjaJump_Idle_Loop" : "Jump_Loop", { loop: rest + 0.15, fade: 0.12, hit: false }]);
    }
    const land = off + T, deep = up < -1.4;
    if (bad) segs.push(...flat);
    else if (deep) segs.push(["Land_Deep", { fade: 0.12, hit: false }]);
    else segs.push([high ? "NinjaJump_Land" : "Jump_Land", { from: high ? 0.03 : 0.02, fade: 0.1, rate: 1.1, hit: false }]);
    const at = land - (bad ? 0.02 : deep ? 0.02 : 0.08);
    return makeAct(starts(segs, bad ? segs.length - 2 : segs.length - 1, at), { body: "whole", air: true, in: 0.16, out: 0.28, look: 0.2, hits: [land], off, land, leap: up, path: t => ({ f: Math.max(0, Math.min(1, (t - off) / T)), y: way.y(t - off), turn: Math.max(0, Math.min(1, (t - off) / T)) }), marks: bad ? [stayDown(land + 0.7)] : [] });
  }
  /* says when the i-th part should start; the part before it simply holds on */
  const starts = (segs, i, at) => { segs[i][1] = { ...segs[i][1], start: at }; return segs; };

  function drop(o) {
    const up = num(o.up, -1.5, -30, 0.5), dist = num(o.dist, 1.2, 0, 40), way = arc(up, 0.2), n = dropStrike(way.T, o.two), s = spec(n), off = s.off, real = durOf(n) * s.hit - off, k = way.T / real;
    return makeAct([[handed(n, o.hand), { to: off, hit: false }], [handed(n, o.hand), { from: off, to: off + real, rate: 1 / k, fade: 0, hit: false }], [handed(n, o.hand), { from: off + real, fade: 0, hit: false }]],
      { body: "whole", air: true, in: 0.12, out: 0.28, look: 0.2, hits: [off + way.T], off, land: off + way.T, leap: up, path: t => ({ f: Math.max(0, Math.min(1, (t - off) / way.T)), y: way.y(t - off), turn: Math.max(0, Math.min(1, (t - off) / way.T)) }), dist });
  }

  const seatOf = v => ({ in: "sit", top: "top", drive: "drive", saddle: "saddle", behind: "behind" })[v] || "top";
  /* The stance changes under the act, once the act covers all of it. */
  const swapTo = (at, stance) => [at, () => { if (S.stance !== stance) goto(stance, true); }];
  function climb(o) {
    const seat = seatOf(o.seat), sideways = seat !== "top" && seat !== "sit", from = S.stance;
    const up = num(o.up, { top: 2, sit: 0.8, drive: 1.2, saddle: 1.25, behind: 1.25 }[seat], 0.2, 12), dist = num(o.dist, sideways ? 0.75 : 0.8, 0, 6);
    const n = sideways ? mount(seat, up, dist) : climbEdge(up, dist, seat === "top" ? "top" : ""), s = spec(n), t = durOf(n);
    const name = sideways && o.side === "r" ? n + "_L" : n;
    return makeAct([[name, mounts.has(from) ? { from: 0.3 } : {}]], { body: "whole", air: true, in: mounts.has(from) ? 0.3 : 0.12, out: 0.3, look: 0, off: s.off, land: s.land, path: s.path, marks: [swapTo(t * 0.6, seat)] });
  }
  function offAct(o) {
    const how = String(o.how || "climb"), seat = mounts.has(S.stance) ? S.stance : seatOf(o.seat || "top");
    const up = num(o.up, { top: 2, drive: 1.2, saddle: 1.25, behind: 1.25 }[seat], 0.2, 30), side = o.side === "r" ? "_L" : "";
    if (how === "thrown") {
      const top = seat === "top", low = top ? up : Math.max(0.05, up - 0.72), way = arc(-low, 0.25), pre = 0.12, T = way.T, land = pre + T, at = 0.3;   /* the back meets the ground 0.3 s into the clip */
      return makeAct([["Hit_Knockback", { from: 0.06, to: at, rate: (at - 0.06) / land, hit: false }], ["Hit_Knockback", { from: at, fade: 0, hit: false }], ["LayToIdle", { fade: 0.2, rate: 1.1, hit: false }]],
        { body: "whole", air: true, in: 0.14, out: 0.3, look: 0, hits: [land], off: pre, land, path: t => { const u = smooth(t / 0.14); return { f: Math.max(0, Math.min(1, (t - 0.04) / (land - 0.04))), y: (low - up) * u + way.y(t - pre), turn: 0 }; }, marks: [swapTo(0.2, "stand"), stayDown(land + 0.6)] });
    }
    if (how === "jump") { const n = jumpOff(seat, up), s = spec(n), P = s.path; return makeAct([[n + side, {}]], { body: "whole", air: true, in: 0.1, out: 0.3, look: 0.2, hits: [s.land], off: s.off, land: s.land, path: t => { const p = P(t); return { f: p.f, y: p.y - up, turn: p.turn }; }, marks: [swapTo(0.2, "stand")] }); }
    const sideways = seat !== "top", dist = num(o.dist, sideways ? 0.75 : 0.8, 0, 6), n = sideways ? mount(seat, up, dist) : climbEdge(up, dist, "top"), s = spec(n), t = durOf(n), rate = 1.15;
    return makeAct([[sideways && side ? n + "_L" : n, { rate: -rate, to: sideways ? 0.25 : 0.32, hit: false }]], { body: "whole", air: true, in: 0.1, out: 0.25, look: 0, hits: [(t - s.off) / rate], off: (t - s.land) / rate, land: (t - s.off) / rate, path: x => { const p = s.path(t - x * rate); return { f: 1 - p.f, y: p.y - up, turn: 1 - p.turn }; }, marks: [swapTo(0.3, "stand")] });
  }
  function reins(o) {
    const how = String(o.how || "flick");
    if (how === "free" && !mounts.has(S.stance)) return makeAct([["Hitch"]], casual);
    return makeAct([[how === "pull" || how === "stop" ? "Reins_Pull" : /cut|shot|snap/.test(how) ? "Reins_Cut" : "Reins_Flick"]], { in: 0.1, out: 0.3, look: 0.4 });
  }

  const MAKE = {
    attack, cast, emote, say, jump, climb, off: offAct, reins,
    hitch: () => makeAct([["Hitch"]], casual),
    bolt: () => makeAct([["Reins_Cut"]], casual),
    hurt(o) {
      if (o.big && mounts.has(S.stance)) return makeAct([[S.turns.hurt++ % 2 ? "Hit_Head" : "Hit_Chest", { rate: 0.5 }]], { add: true, gain: 2, in: 0.05, out: 0.35, look: 0.1 });
      if (o.big && S.stance !== "down" && S.stance !== "lie") return makeAct([["Hit_Knockback"], ["LayToIdle", { fade: 0.18, rate: 1.25, hit: false }]], { body: "full", in: 0.16, out: 0.3, look: 0 });
      if (S.stance === "down" || S.stance === "lie") return makeAct([["Hit_Chest"]], { add: true, in: 0.04, out: 0.2, gain: 0.6 });
      return makeAct([[S.turns.hurt++ % 2 ? "Hit_Head" : "Hit_Chest", { rate: 0.7 }]], { add: true, gain: 1.5, in: 0.05, out: 0.22, look: 0.2 });
    },
    dodge(o) {
      const h = handOf(o);
      if (mounts.has(S.stance)) return makeAct([[h === "r" ? "Lean_Away_L" : "Lean_Away"]], { in: 0.1, out: 0.3 });
      return makeAct([[h === "l" ? "Dodge_Side" : h === "r" ? "Dodge_Side_L" : o.how === "side" ? (rnd() < 0.5 ? "Dodge_Side" : "Dodge_Side_L") : "Dodge_Back"]], { body: "fight", in: 0.1, out: 0.3 });
    },
    block(o) {
      const s = kindOf("l") === "shield" ? "l" : kindOf("r") === "shield" ? "r" : null, set = { body: "fight", in: 0.08, out: 0.3, look: 0.5 };
      if (s || o.k === "shield") return makeAct([[handed("Shield_Block", s || "l")]], set);
      if (armed("r") || armed("l")) return makeAct([[handed("Sword_Block", armed("r") ? "r" : "l")]], set);
      return makeAct([["Arms_Block"]], set);
    },
    /* Small things the body does by itself.  The hand that holds nothing goes up. */
    brace() {
      const l = kindOf("l"), r = kindOf("r"), two = main(), set = { body: "fight", in: 0.16, out: 0.45, look: 0.55 };
      if (l === "shield" || r === "shield") return makeAct([[handed("Brace_Shield", l === "shield" ? "r" : "l")]], set);
      if (two && two !== "bow" && !LONGGUN.has(two)) return makeAct([[handed("Brace_Two", mainHand())]], set);
      return makeAct([[handed("Brace_Arm", upHand() === "l" ? "r" : "l")]], set);
    },
    flinch(o) {
      const free = upHand(), a = Math.atan2(Math.sin(+o.from || 0), Math.cos(+o.from || 0)), side = a > 0 ? "l" : "r", k = num(o.k, 1, 0, 1);
      const n = Math.abs(a) > 2.3 ? "Flinch_Duck" : Math.abs(a) < 0.6 && kindOf(free) !== "shield" ? "Flinch" : kindOf(free) === "shield" ? "Brace_Shield" : side === free ? "Flinch_Side" : "Flinch_Cross";
      return makeAct([[handed(n, free === "l" ? "r" : "l"), { to: 0.55 + 0.6 * k }]], { body: "fight", in: 0.13, out: 0.42, look: 0.25, gain: 0.45 + 0.55 * k });
    },
    burn() { return makeAct([[handed("Burning", upHand() === "l" ? "r" : "l")]], { body: "fight", in: 0.12, out: 0.4, look: 0.1 }); },
    door(o) {
      const how = String(o.how || "open"), h = handOf(o) || freeHand(), n = s => handed(s, h);
      if (how === "locked") return makeAct([[n("Door_Try_Locked")]], casual);
      if (how === "shut" || how === "close") return makeAct([[n("Door_Pull")]], casual);
      return makeAct([[n("Door_Push"), { rate: how === "ajar" ? 0.75 : 1 }]], casual);
    },
    take(o) { return makeAct([[handed("PickUp_Table", handOf(o) || freeHand())]], casual); },
    drop(o) { return makeAct([[handed("Set_Down", handOf(o) || right())]], casual); },
    use(o) {
      const it = String(typeof o.it === "object" && o.it ? o.it.n || o.it.k || "" : o.it || "").toLowerCase(), h = handOf(o) || freeHand();
      if (/chest|crate|coffer|trunk|lid/.test(it)) return makeAct([[handed("Chest_Open", h)]], casual);
      if (/potion|drink|ale|beer|wine|water|flask|vial|elixir|tonic|food|bread|meat|apple|eat|ration|berry|cheese|stew|brew|draught/.test(it)) return makeAct([[handed("Drink", h)]], casual);
      return makeAct([[handed("Interact", h), { from: 0.12, to: 1.75 }]], casual);
    },
    draw(o) { const h = handOf(o) || right(), k = o.k || (S.gear[h] || {}).k || ""; return makeAct([[handed(TWO.has(k) || o.back ? "Draw_Back" : past(h) ? "Draw_Past" : "Draw_Weapon", h)]], { in: 0.15, out: 0.3 }); },
    stow(o) { const h = handOf(o) || right(), k = o.k || (S.gear[h] || {}).k || ""; return makeAct([[handed(TWO.has(k) || o.back ? "Stow_Back" : past(h) ? "Stow_Past" : "Stow_Weapon", h)]], { in: 0.2, out: 0.3 }); },
  };

  /* falling and rising are changes of stance that report like acts */
  function stanceAct(next, hitAt) {
    const time = goto(next) || 0.3;
    let hit, done;
    const h = { hit: new Promise(r => { hit = r; }), done: new Promise(r => { done = r; }), time, hitAt };
    h.hits = [h.hit];
    S.timers.push({ t: 0, hit: time * hitAt, time, onHit: hit, onDone: done });
    return h;
  }
  S.timers = [];

  const A = {
    get busy() { return S.queue.length > 0 || S.timers.length > 0 || S.acts.some(a => !a.soft && !a.cut); },
    get stanceNow() { return S.stance; },
    get lib() { return lib; },
    state: S,
    set fidget(on) { S.fidget = !!on; },
    get fidget() { return S.fidget; },

    /* gives back how long the change takes, in seconds */
    stance(name, o = {}) {
      const next = UPS.includes(name) ? name : "stand";
      if (next === S.stance) return 0;
      S.acts.forEach(a => { if (a.soft) cut(a, 0.25); });
      return goto(next, o.now);
    },
    guard(on) { on = !!on; if (S.guard === on) return; S.guard = on; S.still = 0; if (on) S.acts.forEach(a => { if (a.soft) cut(a, 0.25); }); },
    move(speed) {
      S.speed = Math.max(0, Number(speed) || 0);
      if (S.speed > 0.05 && (S.stance === "sit" || S.stance === "kneel" || S.stance === "lie")) goto("stand");
      if (S.speed > 0.05) S.acts.forEach(a => { if (a.soft) cut(a, 0.25); });
    },
    gear(g) {
      g = g || {};
      const one = x => x && (x.k || x.n) ? { k: String(x.k || "other") } : null;
      S.gear = { r: one(g.r), l: one(g.l), out: g.out == null ? true : !!g.out };
      S.acts.forEach(a => { if (a.soft) cut(a, 0.3); });
    },
    act(kind, o) {
      o = o && typeof o === "object" ? o : {};
      try {
        if (kind === "fall") { S.acts.forEach(a => cut(a, 0.18)); S.queue.splice(0).forEach(settle); return stanceAct("down", 0.55); }
        if (kind === "rise") return stanceAct("stand", 0.75);
        const make = MAKE[kind];
        if (make) { const a = make(o); a.own = kind === "attack" && o.hand === "both" ? "both" : handOf(o); return play(a, kind === "hurt" || o.now); }
        /* an unknown name: perhaps it is one of the finer names */
        const n = String(kind || "");
        if (EMOTES[n] || /^(nod|dance|yes|leap)$/.test(n)) return play(emote({ ...o, anim: n }), o.now);
        if (SPELLS[n] || n === "hurl") return play(cast({ ...o, anim: n }), o.now);
        if (/heal|bless|spell/.test(n)) return play(cast({ ...o, anim: "rise" }), o.now);
        if (/slash|overhead|stab|spin|bash|punch|kick|dual|shoot|throw/.test(n)) return play(attack({ ...o, anim: n }), o.now);
        return play(MAKE.use(o), o.now);
      } catch (e) {
        console.warn("acts: could not play " + kind, e);
        return { done: Promise.resolve(), hit: Promise.resolve(), hits: [Promise.resolve()], time: 0, hitAt: 0 };
      }
    },
    look(p) { S.look = p ? new THREE.Vector3(p.x ?? p[0] ?? 0, p.y ?? p[1] ?? 0, p.z ?? p[2] ?? 0) : null; },
    stop() { S.acts.forEach(a => cut(a, 0.2)); S.queue.splice(0).forEach(settle); },

    update(dt) {
      dt = Math.min(0.1, Math.max(0, dt || 0));
      /* the figure changed shape: once it has settled, the same moves for the new body */
      if (F.shapeVersion != null && F.shapeVersion !== shape) {
        if (F.shapeVersion !== seen) { seen = F.shapeVersion; settling = 0.2; }
        else if ((settling -= dt) <= 0) { shape = seen; refit(); }
      }
      S.pace += (S.speed - S.pace) * (S.pace < 0.05 ? 1 : 1 - Math.exp(-dt * 9));
      stepBase();
      S.base.step(dt);
      stepCarry(dt);
      stepActs(dt);
      stepFidget(dt);
      S.timers = S.timers.filter(x => { x.t += dt; if (x.t >= x.hit) x.onHit(); if (x.t >= x.time) { x.onDone(); return false; } return true; });

      S.base.read();
      Q.set(S.base.q); P.set(S.base.p);
      for (const c of S.carry.values()) { sample(c.b, c.t, q2, p2); blend(Q, P, q2, p2, smooth(c.w), c.mask); }
      layActs();
      layGrips(dt);
      layFloor(dt);
      layBreath(dt);
      layLook(dt);
      layShields(dt);
      for (let i = 0; i < NB; i++) if (bones[i]) bones[i].quaternion.fromArray(Q, i * 4);
      if (bones[0]) bones[0].position.fromArray(P, 0);
      if (bones[1]) bones[1].position.fromArray(P, 3);
    },
  };
  function refit() {
    lib = createLibrary(source(), restOf(F)); bones = BONES.map(n => F.bones[n] || null);
    const again = e => { if (e.b && e.b.name) e.b = lib.baked(e.b.name); if (e.g) e.g = gaitFor(S.pace); };
    S.base.list.forEach(again); S.plan.forEach(again); S.carry.forEach(again);
    for (const a of [...S.acts, ...S.queue]) { a.mix.list.forEach(again); a.list.forEach(x => again(x.e)); }
  }

  setBase(0);
  return A;
}

/* ---------- everything an actor can do, for a menu ---------- */

const act = (kind, o) => (A, more) => A.act(kind, { ...o, ...more });
const go = (speed, stance = "stand") => A => { A.stance(stance); A.move(speed); return { time: 2.4 }; };
const be = stance => A => { A.move(0); return { time: Math.max(1.2, A.stance(stance) + 0.9) }; };
const ride = (stance, speed) => A => { A.move(speed); return { time: Math.max(2.4, A.stance(stance) + 1) }; };
const soft = name => A => A.act("emote", { anim: name });

export const ACTS = [
  { label: "Stand", list: [
    ["stand", "Stand", be("stand")], ["fold", "Fold the arms", soft("fold")], ["guard", "Stand ready in a fight", A => { A.guard(true); A.stance("stand"); A.move(0); return { time: 2.7 }; }], ["sneak", "Crouch and wait", be("sneak")], ["sit", "Sit down", be("sit")], ["lie", "Lie down", be("lie")], ["kneel", "Kneel", be("kneel")], ["down", "Lie beaten", be("down")] ] },
  { label: "Move", list: [
    ["walk", "Walk", A => go(1.4)(A)], ["jog", "Jog", A => go(3.2)(A)], ["sprint", "Sprint", A => go(6.5)(A)], ["creep", "Sneak along", A => go(0.8, "sneak")(A)] ] },
  { label: "Fight", list: [
    ["slash", "Slash", act("attack", { anim: "slash" })], ["overhead", "Overhead blow", act("attack", { anim: "overhead" })], ["stab", "Stab", act("attack", { anim: "stab" })], ["spin", "Spinning sweep", act("attack", { anim: "spin" })],
    ["bash", "Bash", act("attack", { anim: "bash" })], ["punch", "Punch", act("attack", { anim: "punch" })], ["kick", "Kick", act("attack", { anim: "kick" })], ["dual", "Strike with both hands in turn", act("attack", { anim: "dual" })],
    ["shoot", "Shoot", act("attack", { anim: "shoot" })], ["throw", "Throw", act("attack", { anim: "throw" })], ["block", "Block", act("block")], ["dodge", "Dodge back", act("dodge")], ["dodge_side", "Dodge to the side", act("dodge", { hand: "l" })] ] },
  { label: "Magic", list: [
    ["hurl", "Hurl a spell", act("cast", { anim: "hurl" })], ["beam", "Beam", act("cast", { anim: "beam" })], ["burst", "Burst", act("cast", { anim: "burst" })], ["rise_spell", "Raise power", act("cast", { anim: "rise" })],
    ["touch", "Healing touch", act("cast", { anim: "touch" })], ["ward", "Ward", act("cast", { anim: "ward" })], ["summon", "Summon", act("cast", { anim: "summon" })], ["wave_spell", "Sweeping wave", act("cast", { anim: "wave" })], ["staff", "Cast with a staff", act("cast", { anim: "staff" })] ] },
  { label: "Hurt", list: [
    ["hurt", "Take a hit", act("hurt")], ["hurt_big", "Be knocked down", act("hurt", { big: true })], ["brace", "Brace for a blow", act("brace")], ["flinch", "Flinch from heat ahead", act("flinch", { from: 0 })], ["flinch_l", "Flinch from heat on the left", act("flinch", { from: 1.4 })], ["flinch_r", "Flinch from heat on the right", act("flinch", { from: -1.4 })], ["flinch_back", "Flinch from heat behind", act("flinch", { from: 3 })], ["burn", "Beat out flames", act("burn")], ["fall", "Fall", act("fall")], ["rise", "Get back up", act("rise")] ] },
  { label: "Everyday", list: [
    ["door_open", "Push a door open", act("door", { how: "open" })], ["door_shut", "Pull a door shut", act("door", { how: "shut" })], ["door_locked", "Try a locked door", act("door", { how: "locked" })],
    ["take", "Pick something up", act("take")], ["drop", "Set something down", act("drop")], ["use", "Use something", act("use")], ["drink", "Eat or drink", act("use", { it: "drink" })], ["chest", "Open a chest", act("use", { it: "chest" })],
    ["draw", "Draw a weapon", act("draw")], ["stow", "Put a weapon away", act("stow")],
    ["say", "Talk", act("say")], ["yell", "Yell", act("say", { how: "yell" })], ["whisper", "Whisper", act("say", { how: "whisper" })], ["taunt", "Taunt", act("say", { how: "taunt" })] ] },
  { label: "Gestures", list: [
    ["wave", "Wave", act("emote", { anim: "wave" })], ["point", "Point", act("emote", { anim: "point" })], ["nod", "Nod", act("emote", { anim: "nod" })], ["shrug", "Shrug", act("emote", { anim: "shrug" })], ["cheer", "Cheer", act("emote", { anim: "cheer" })],
    ["bow", "Bow", act("emote", { anim: "bow" })], ["leap", "Dive out of the way", act("emote", { anim: "leap" })], ["laugh", "Laugh", act("emote", { anim: "laugh" })], ["threaten", "Threaten", act("emote", { anim: "threaten" })], ["beckon", "Beckon", act("emote", { anim: "beckon" })], ["dance", "Dance", act("emote", { anim: "dance" })] ] },
  { label: "Jump", list: [
    ["jump_over", "Hop over something low", act("jump", { how: "over", dist: 1.6 })], ["jump_across", "Long jump", act("jump", { how: "across", dist: 4 })], ["jump_up", "Jump up a step", act("jump", { how: "up", dist: 1, up: 0.75 })],
    ["climb_up", "Jump, catch the edge and climb up", act("jump", { how: "up", dist: 1.1, up: 2.4 })], ["climb_low", "Climb onto something chest high", act("jump", { how: "up", dist: 0.8, up: 1.4 })],
    ["jump_down", "Jump down a little", act("jump", { how: "down", dist: 1.1, up: -0.8 })], ["jump_deep", "Jump down far", act("jump", { how: "down", dist: 1.4, up: -2.4 })],
    ["jump_bad", "Long jump that ends badly", act("jump", { how: "across", dist: 3.5, res: "fall" })], ["jump_down_bad", "Jump down and fall", act("jump", { how: "down", dist: 1.2, up: -2, res: "fall" })],
    ["drop_attack", "Jump down onto a foe", act("attack", { anim: "drop", dist: 1.4, up: -1.8 })] ] },
  { label: "Ride", list: [
    ["drive", "Sit and drive", ride("drive", 0)], ["drive_trot", "Drive at a trot", ride("drive", 3.6)], ["drive_gallop", "Drive at a gallop", ride("drive", 8)],
    ["saddle", "Sit in the saddle", ride("saddle", 0)], ["saddle_walk", "Ride at a walk", ride("saddle", 1.5)], ["saddle_trot", "Ride at a trot", ride("saddle", 3.6)], ["saddle_gallop", "Ride at a gallop", ride("saddle", 8)],
    ["behind", "Ride behind somebody", ride("behind", 3.6)], ["top", "Stand on a roof", ride("top", 0)], ["top_gallop", "Stand on a racing roof", ride("top", 8)],
    ["climb_bench", "Climb to the bench", act("climb", { seat: "drive", up: 1.2 })], ["climb_saddle", "Climb into the saddle", act("climb", { seat: "saddle", up: 1.25 })], ["climb_roof", "Climb to a roof", act("climb", { seat: "top", up: 2.1 })],
    ["off_climb", "Climb down", act("off", { how: "climb" })], ["off_jump", "Jump off", act("off", { how: "jump" })], ["off_thrown", "Be thrown off", act("off", { how: "thrown" })],
    ["reins_flick", "Flick the reins", act("reins", { how: "flick" })], ["reins_pull", "Pull the reins", act("reins", { how: "pull" })], ["reins_cut", "The reins are cut", act("reins", { how: "cut" })], ["hitch", "Tie an animal to the carriage", act("hitch")] ] },
].map(g => ({ label: g.label, list: g.list.map(([id, label, run]) => ({ id, label, run })) }));
export const allActs = () => ACTS.flatMap(g => g.list);
