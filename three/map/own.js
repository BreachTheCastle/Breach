/* A player's own model with a skeleton, moving like every other figure.

   The map knows one kind of figure: a recipe, built by figure.js and moved by
   acts.js.  A model somebody brings has other bones, other names and another
   pose at rest, so it is never moved by itself.  A plain figure is built for
   it and its body is kept out of sight (the "driver"), and after every step of
   the driver its pose is carried over to the model's own bones.  Whatever a
   figure can do the model then does too, and nothing else has to know.

     F.root
       rig     the driver: bones, sockets and what the hands hold; its body is hidden
       own     this file's: the model's own bones and skin, one unit tall, scaled to metres

   In this order below:

     1. Names        which of the model's bones is which (mapBones)
     2. The file     a GLB becomes plain lists in our own space (fileModel)
     3. The skin     the model on a figure, and the pose carried over (attach)
     4. For the map  attachOwn, and the two calls figs.js makes (ownOf, wearOwn) */

import * as THREE from "../vendor/three.webgpu.js";
import { uniform, attribute, vec3, materialColor, materialEmissive, smoothstep, max, min } from "../vendor/three.tsl.js";
import { GLTFLoader } from "../vendor/addons/loaders/GLTFLoader.js";
import { grained } from "../engine/materials.js";
import { MeshoptDecoder } from "../vendor/addons/libs/meshopt_decoder.module.js";

const HERE = new URL(".", import.meta.url);

export const LIMITS = { file: 80 << 20, bones: 160 };
const STANDARD = 1.83;                    /* metres: how tall a figure of size 1 stands */
/* Where the paint gives off light when the look asks for a glow: only where the
   color picture is both bright and strongly colored, so lines of fire glow and
   dark cloth, skin and steel do not. */
const GLOW = { bright: [0.16, 0.5], color: [0.45, 0.8], gain: 2.4, even: 0.5, near: 1.6 };

const plain = (text, code) => Object.assign(new Error(text), { plain: true, code });
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/* What a person is told when a file will not do. */
export const TELL = {
  kind: "That file could not be read. It needs to be a GLB file.",
  big: "That file is too big. A model of up to 80 MB can be read.",
  detail: "That model is too detailed to read here.",
  packed: "That file is packed in a way that cannot be read here.",
  gone: "That model could not be found.",
  /* not errors: the model then stands as a still figure, as before */
  bones: "This model has no skeleton, so it will stand still.",
  names: "This model's skeleton is not one we know, so it will stand still.",
  shape: "This model's skeleton is not built like a body with two arms and two legs, so it will stand still.",
};

/* ------------------------------------------------------------------ names */

const SIDES = new Map([["l", "l"], ["left", "l"], ["r", "r"], ["right", "r"]]);
const FRONT = /^(mixamorig|bip|biped|valve|armature|def|cc|base|j|rig|character|skeleton|\d+)$/;
const FINGERS = { thumb: /thumb/, index: /index|pointer/, middle: /middle|^mid$|mid\d/, ring: /ring/, pinky: /pinky|pinkie|little/ };
const LOOSE = /twist|roll/;

/* A bone's name as words: "mixamorig:LeftHandIndex1", "hand_l", "DEF-hand.L",
   "Bip001 L Hand" and "lHand" all have a side and the word "hand" in them. */
function wordsOf(raw) {
  const w = String(raw).replace(/^([LRlr])(?=[A-Z][a-z])/, "$1 ").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/([A-Za-z])(\d)/g, "$1 $2").replace(/(\d)([A-Za-z])/g, "$1 $2")
    .toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  while (w.length > 1 && FRONT.test(w[0])) w.shift();
  let side = "";
  const i = w.findIndex(x => SIDES.has(x));
  if (i >= 0 && w.length > 1) { side = SIDES.get(w[i]); w.splice(i, 1); }
  if (w.length > 1 && w[w.length - 1] === "x") w.pop();          /* some name the middle "head.x" */
  return { side, core: w.join("") };
}

/* Which of our bones each of a model's bones stands for.
   list: [{ name, up }], parents before children, up is -1 at the top.
   Gives { role: [our bone's name or ""], why: "" }, or role: null and why it is
   not a body we know.  Only the head, the hands and the feet are found by
   name; the rest follows from how the bones hang together, since everybody
   names a spine differently. */
export function mapBones(list) {
  const N = list.map(b => wordsOf(b.name)), up = list.map(b => b.up), kids = list.map(() => []);
  up.forEach((p, i) => { if (p >= 0 && p < i) kids[p].push(i); });
  const path = i => { const out = []; for (; i >= 0; i = up[i]) out.push(i); return out; };
  const shared = (...ids) => { let c = path(ids[0]); for (const i of ids.slice(1)) { const s = new Set(path(i)); c = c.filter(x => s.has(x)); } return c.length ? c[0] : -1; };
  const find = (side, ...cores) => { for (const c of cores) { const i = N.findIndex(x => x.side === side && x.core === c); if (i >= 0) return i; } return -1; };
  const head = find("", "head"), hand = { l: find("l", "hand", "wrist"), r: find("r", "hand", "wrist") }, foot = { l: find("l", "foot", "ankle"), r: find("r", "foot", "ankle") };
  if (head < 0 || hand.l < 0 || hand.r < 0 || foot.l < 0 || foot.r < 0) return { role: null, why: "names" };
  const hips = shared(foot.l, foot.r, head), chest = shared(hand.l, hand.r);
  if (hips < 0 || chest < 0 || chest === hips || !path(chest).includes(hips)) return { role: null, why: "shape" };
  const role = list.map(() => "");
  /* the bones strictly between two, from the top down, without the loose ones */
  const between = (low, high) => { const p = path(low), k = p.indexOf(high); return k < 0 ? null : p.slice(1, k).reverse().filter(i => !LOOSE.test(N[i].core)); };
  role[hips] = "pelvis";
  const spine = [...between(chest, hips), chest];
  spine.forEach((i, k) => { role[i] = k === spine.length - 1 ? "spine_03" : k === 0 && spine.length > 2 ? "spine_01" : "spine_02"; });
  role[head] = "Head";
  for (const i of between(head, chest) || (between(head, hips) || []).filter(i => !role[i])) role[i] = "neck_01";
  for (const s of ["l", "r"]) {
    const arm = between(hand[s], chest), leg = between(foot[s], hips);
    if (!arm || !leg || arm.length < 2 || leg.length < 2 || arm.some(i => role[i]) || leg.some(i => role[i])) return { role: null, why: "shape" };
    role[hand[s]] = "hand_" + s; role[foot[s]] = "foot_" + s;
    role[arm.pop()] = "lowerarm_" + s; role[arm.pop()] = "upperarm_" + s;
    for (const i of arm) role[i] = "clavicle_" + s;
    role[leg.pop()] = "calf_" + s; role[leg.pop()] = "thigh_" + s;
    const toe = kids[foot[s]].find(i => /toe|ball/.test(N[i].core));
    if (toe != null) role[toe] = "ball_" + s;
    /* fingers: the highest bone under the hand with the finger's name, and what hangs from it */
    const under = [];
    (function walk(i, d) { for (const k of kids[i]) { under.push([k, d]); if (d < 3) walk(k, d + 1); } })(hand[s], 1);
    under.sort((a, b) => a[1] - b[1]);
    for (const f in FINGERS) {
      const first = under.find(([i]) => !role[i] && FINGERS[f].test(N[i].core));
      if (!first) continue;
      const chain = [first[0]];
      for (let i = first[0]; chain.length < 5;) {
        const next = kids[i].filter(k => !LOOSE.test(N[k].core)), pick = next.find(k => FINGERS[f].test(N[k].core)) ?? (next.length === 1 ? next[0] : -1);
        if (pick < 0) break;
        chain.push(pick); i = pick;
      }
      if (chain.length > 3 && /meta|carpal|palm/.test(N[chain[0]].core)) chain.shift();
      chain.slice(0, 3).forEach((i, k) => { role[i] = f + "_0" + (k + 1) + "_" + s; });
    }
  }
  return { role, why: "" };
}

/* --------------------------------------------------------------- the file */

function wordsOfGlb(buf) {
  if (buf.byteLength > LIMITS.file) throw plain(TELL.big, "big");
  const d = new DataView(buf);
  if (buf.byteLength < 20 || d.getUint32(0, true) !== 0x46546c67 || d.getUint32(4, true) !== 2) throw plain(TELL.kind, "kind");
  const n = d.getUint32(12, true);
  if (d.getUint32(16, true) !== 0x4e4f534a || 20 + n > buf.byteLength) throw plain(TELL.kind, "kind");
  try { return JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, n))); } catch (e) { throw plain(TELL.kind, "kind"); }
}

/* Everything in the file that is skin over bones, or hangs from a bone, as
   plain lists in the file's own space and in the pose the file stands in.
   bake: the color picture's own turn and place go into the corners' places in it. */
function gather(scene, bake) {
  const skinned = [], rigid = [], joints = new Set(), v3 = new THREE.Vector3();
  scene.updateMatrixWorld(true);
  scene.traverse(o => {
    if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
    for (let p = o; p; p = p.parent) if (p.visible === false) return;
    if (o.isSkinnedMesh && o.skeleton && o.geometry.attributes.skinIndex && o.geometry.attributes.skinWeight) { skinned.push(o); for (const b of o.skeleton.bones) if (b) joints.add(b); }
    else rigid.push(o);
  });
  if (!skinned.length || !joints.size) return null;
  /* a skeleton may hang outside the scene that is shown */
  for (const b of joints) { let top = b; while (top.parent) top = top.parent; if (top !== scene) top.updateMatrixWorld(true); }
  const depth = o => { let d = 0; for (let p = o.parent; p; p = p.parent) d++; return d; };
  const order = [...joints].map(o => [o, depth(o)]).sort((a, b) => a[1] - b[1]).map(x => x[0]), at = new Map(order.map((o, i) => [o, i]));
  const above = o => { let p = o.parent; while (p && !at.has(p)) p = p.parent; return p ? at.get(p) : -1; };
  const bones = order.map(o => {
    const b = { name: String((o.userData && o.userData.name) || o.name || "bone").slice(0, 64), up: above(o), pos: new THREE.Vector3(), quat: new THREE.Quaternion() };
    o.matrixWorld.decompose(b.pos, b.quat, v3);
    return b;
  });
  const list = skinned.map(m => ({ m, on: -1 })).concat(rigid.map(m => ({ m, on: above(m) })).filter(x => x.on >= 0));
  let n = 0, t = 0;
  for (const { m } of list) { const g = m.geometry; n += g.attributes.position.count; t += Math.floor((g.index ? g.index.count : g.attributes.position.count) / 3); }
  if (n > 1200000 || t > 2400000) throw plain(TELL.detail, "detail");
  if (!t) return null;

  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), J = new Uint16Array(n * 4), W = new Float32Array(n * 4), K = new Uint16Array(n), I = new Uint32Array(t * 3);
  const mats = [], groups = [], bare = [], e = new Float64Array(16), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Color();
  let C = null, v0 = 0, i0 = 0;
  for (const { m, on } of list) {
    const g = m.geometry, A = g.attributes, mat = Array.isArray(m.material) ? m.material[0] : m.material, count = A.position.count, sk = on < 0 ? m.skeleton : null;
    let mi = mats.indexOf(mat);
    if (mi < 0) { mi = mats.length; mats.push(mat); }
    const map = mat && mat.map, uv = (bake && map && map.channel && A["uv" + map.channel]) || A.uv, tint = mat && mat.vertexColors && A.color;
    let turn = null;
    if (bake && map) { map.updateMatrix(); const x = map.matrix.elements; if (x.some((v, k) => Math.abs(v - (k % 4 === 0 ? 1 : 0)) > 1e-6)) turn = x; }
    if (tint && !C) C = new Uint8Array(n * 3).fill(255);
    /* a bone's whole doing: from where the skin was bound to where the bone stands now */
    const doing = sk && sk.bones.map((bn, k) => bn ? new THREE.Matrix4().multiplyMatrices(bn.matrixWorld, sk.boneInverses[k]).multiply(m.bindMatrix).elements : null);
    const ids = sk && sk.bones.map(bn => bn ? at.get(bn) : -1), still = m.matrixWorld.elements;
    for (let i = 0; i < count; i++) {
      const o = v0 + i;
      let E = still;
      if (sk) {
        let sum = 0, k = 0;
        e.fill(0);
        for (let x = 0; x < 4; x++) {
          const w = A.skinWeight.getComponent(i, x), bi = A.skinIndex.getComponent(i, x), src = w > 0 ? doing[bi] : null;
          if (!src) continue;
          for (let z = 0; z < 16; z++) e[z] += src[z] * w;
          sum += w;
          let had = -1;
          for (let z = 0; z < k; z++) if (J[o * 4 + z] === ids[bi]) had = z;      /* the same bone twice counts once */
          if (had >= 0) W[o * 4 + had] += w; else { J[o * 4 + k] = ids[bi]; W[o * 4 + k] = w; k++; }
        }
        if (sum > 0) { for (let z = 0; z < 16; z++) e[z] /= sum; for (let z = 0; z < k; z++) W[o * 4 + z] /= sum; E = e; }
      } else { J[o * 4] = on; W[o * 4] = 1; }
      a.fromBufferAttribute(A.position, i);
      P[o * 3] = E[0] * a.x + E[4] * a.y + E[8] * a.z + E[12]; P[o * 3 + 1] = E[1] * a.x + E[5] * a.y + E[9] * a.z + E[13]; P[o * 3 + 2] = E[2] * a.x + E[6] * a.y + E[10] * a.z + E[14];
      if (A.normal) {
        b.fromBufferAttribute(A.normal, i);
        a.set(E[0] * b.x + E[4] * b.y + E[8] * b.z, E[1] * b.x + E[5] * b.y + E[9] * b.z, E[2] * b.x + E[6] * b.y + E[10] * b.z).normalize();
        N[o * 3] = a.x; N[o * 3 + 1] = a.y; N[o * 3 + 2] = a.z;
      }
      if (uv) {
        let u = uv.getX(i), v = uv.getY(i);
        if (turn) { const x = u; u = turn[0] * x + turn[3] * v + turn[6]; v = turn[1] * x + turn[4] * v + turn[7]; }
        U[o * 2] = u; U[o * 2 + 1] = v;
      }
      if (tint) { c.fromBufferAttribute(tint, i).convertLinearToSRGB(); C[o * 3] = clamp(Math.round(c.r * 255), 0, 255); C[o * 3 + 1] = clamp(Math.round(c.g * 255), 0, 255); C[o * 3 + 2] = clamp(Math.round(c.b * 255), 0, 255); }
      K[o] = mi;
    }
    const idx = g.index, cnt = Math.floor((idx ? idx.count : count) / 3) * 3, flip = !sk && m.matrixWorld.determinant() < 0, start = i0;
    for (let k = 0; k < cnt; k += 3) {
      const x = idx ? idx.getX(k) : k, y = idx ? idx.getX(k + 1) : k + 1, z = idx ? idx.getX(k + 2) : k + 2;
      I[i0++] = v0 + x; I[i0++] = v0 + (flip ? z : y); I[i0++] = v0 + (flip ? y : z);
    }
    const last = groups[groups.length - 1];
    if (last && last.mi === mi && last.start + last.count === start) last.count += i0 - start; else groups.push({ start, count: i0 - start, mi });
    if (!A.normal) bare.push([v0, v0 + count]);
    v0 += count;
  }
  /* corners that came without a direction get the one of their triangles */
  if (bare.length) {
    const p = k => a.set(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]), q = new THREE.Vector3(), r = new THREE.Vector3(), lacks = k => bare.some(([x, y]) => k >= x && k < y);
    for (let k = 0; k < I.length; k += 3) {
      if (!lacks(I[k])) continue;
      r.copy(p(I[k])); q.copy(p(I[k + 1])).sub(r); b.copy(p(I[k + 2])).sub(r); q.cross(b);
      for (let x = 0; x < 3; x++) { N[I[k + x] * 3] += q.x; N[I[k + x] * 3 + 1] += q.y; N[I[k + x] * 3 + 2] += q.z; }
    }
  }
  return { bones, P, N, U, J, W, K, C, I, mats, groups, left: rigid.length - (list.length - skinned.length) };
}

/* Turns the model to stand as our figures do (feet at 0, up is +Y, facing +Z),
   makes it one unit tall, and writes each bone's place inside its parent. */
function settle(G, role) {
  const B = G.bones, at = n => B[role.indexOf(n)].pos, v = new THREE.Vector3();
  const snap = d => { const a = [Math.abs(d.x), Math.abs(d.y), Math.abs(d.z)], k = a.indexOf(Math.max(...a)); return new THREE.Vector3(k === 0 ? Math.sign(d.x) : 0, k === 1 ? Math.sign(d.y) : 0, k === 2 ? Math.sign(d.z) : 0); };
  const up = snap(v.copy(at("Head")).sub(at("foot_l")).add(at("Head")).sub(at("foot_r")));
  let left = v.copy(at("thigh_l")).sub(at("thigh_r")).clone();
  if (left.length() < 1e-6) left = v.copy(at("upperarm_l")).sub(at("upperarm_r")).clone();
  left = snap(left.addScaledVector(up, -left.dot(up)));
  if (Math.abs(left.dot(up)) > 0.5 || left.lengthSq() < 0.5 || up.lengthSq() < 0.5) return false;
  const turn = new THREE.Matrix4().makeBasis(left, up, left.clone().cross(up)).transpose(), q = new THREE.Quaternion().setFromRotationMatrix(turn), e = turn.elements;
  const n = G.P.length / 3, same = e[0] === 1 && e[5] === 1 && e[10] === 1;
  let low = Infinity, high = -Infinity;
  for (let i = 0; i < n; i++) {
    if (!same) for (const L of [G.P, G.N]) { const x = L[i * 3], y = L[i * 3 + 1], z = L[i * 3 + 2]; L[i * 3] = e[0] * x + e[4] * y + e[8] * z; L[i * 3 + 1] = e[1] * x + e[5] * y + e[9] * z; L[i * 3 + 2] = e[2] * x + e[6] * y + e[10] * z; }
    const y = G.P[i * 3 + 1];
    if (y < low) low = y;
    if (y > high) high = y;
    const l = Math.hypot(G.N[i * 3], G.N[i * 3 + 1], G.N[i * 3 + 2]);
    if (l > 0) { G.N[i * 3] /= l; G.N[i * 3 + 1] /= l; G.N[i * 3 + 2] /= l; } else G.N[i * 3 + 1] = 1;
  }
  const tall = high - low;
  if (!(tall > 1e-9) || !isFinite(tall)) return false;
  for (const b of B) { b.pos.applyMatrix4(turn); b.quat.premultiply(q).normalize(); }
  const mid = B[role.indexOf("pelvis")].pos, ox = mid.x, oz = mid.z, k = 1 / tall;
  for (let i = 0; i < n; i++) { G.P[i * 3] = (G.P[i * 3] - ox) * k; G.P[i * 3 + 1] = (G.P[i * 3 + 1] - low) * k; G.P[i * 3 + 2] = (G.P[i * 3 + 2] - oz) * k; }
  for (const b of B) b.pos.set((b.pos.x - ox) * k, (b.pos.y - low) * k, (b.pos.z - oz) * k);
  const inv = new THREE.Quaternion();
  G.rest = B.map(b => {
    if (b.up < 0) return { name: b.name, up: -1, pos: b.pos.toArray(), quat: b.quat.toArray() };
    inv.copy(B[b.up].quat).invert();
    return { name: b.name, up: b.up, pos: v.copy(b.pos).sub(B[b.up].pos).applyQuaternion(inv).toArray(), quat: inv.clone().multiply(b.quat).normalize().toArray() };
  });
  return true;
}

/* Bones that hold no skin and stand for nothing go.  If there are still too
   many, the outermost ones with the least skin hand theirs to their parents. */
function fewerBones(G, role) {
  const B = G.rest, n = G.P.length / 3, weight = new Float64Array(B.length), to = B.map((b, i) => i);
  const hips = role.indexOf("pelvis");
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let k = 0; k < 4; k++) sum += G.W[i * 4 + k];
    if (!(sum > 0)) { G.J[i * 4] = hips; G.W[i * 4] = 1; for (let k = 1; k < 4; k++) G.W[i * 4 + k] = 0; }
    for (let k = 0; k < 4; k++) weight[G.J[i * 4 + k]] += G.W[i * 4 + k];
  }
  const keep = B.map((b, i) => weight[i] > 0 || !!role[i]);
  for (let i = B.length - 1; i > 0; i--) if (keep[i] && B[i].up >= 0) keep[B[i].up] = true;
  let count = keep.filter(Boolean).length;
  while (count > LIMITS.bones) {
    const leaf = i => keep[i] && !role[i] && B[i].up >= 0 && !B.some((b, k) => keep[k] && to[k] === k && b.up === i);
    let pick = -1;
    for (let i = 0; i < B.length; i++) if (to[i] === i && leaf(i) && (pick < 0 || weight[i] < weight[pick])) pick = i;
    if (pick < 0) return false;
    to[pick] = B[pick].up; weight[B[pick].up] += weight[pick]; keep[pick] = false; count--;
  }
  const end = i => { while (to[i] !== i) i = to[i]; return i; }, fresh = B.map(() => -1);
  let m = 0;
  for (let i = 0; i < B.length; i++) if (keep[i]) fresh[i] = m++;
  /* a kept bone's parent is kept too, so the tree stays whole */
  G.rest = B.filter((b, i) => keep[i]).map(b => ({ ...b, up: b.up < 0 ? -1 : fresh[b.up] }));
  G.role = role.filter((r, i) => keep[i]);
  for (let i = 0; i < n; i++) {
    const got = [];
    for (let k = 0; k < 4; k++) {
      const w = G.W[i * 4 + k];
      if (!(w > 0)) continue;
      const j = fresh[end(G.J[i * 4 + k])], had = got.find(x => x[0] === j);
      if (had) had[1] += w; else got.push([j, w]);
    }
    got.sort((a, b) => b[1] - a[1] || a[0] - b[0]);
    for (let k = 0; k < 4; k++) { G.J[i * 4 + k] = got[k] ? got[k][0] : 0; G.W[i * 4 + k] = got[k] ? got[k][1] : 0; }
  }
  return true;
}

/* Reads a GLB file's bytes with the loader the figures use. */
async function parse(buf, head, renderer) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), needs = [].concat(head.extensionsUsed || [], head.extensionsRequired || []);
  let ktx = null;
  if (needs.includes("KHR_texture_basisu") && renderer) {
    const { KTX2Loader } = await import("../vendor/addons/loaders/KTX2Loader.js");
    ktx = new KTX2Loader().setTranscoderPath(new URL("../vendor/addons/libs/basis/", HERE).href).detectSupport(renderer);
    loader.setKTX2Loader(ktx);
  }
  try { return { gltf: await loader.parseAsync(buf, ""), ktx }; }
  catch (e) { if (ktx) ktx.dispose(); throw plain(/draco|ktx|basis|meshopt|setKTX2Loader/i.test(String(e && e.message)) ? TELL.packed : TELL.kind, "kind"); }
}
const paintsOf = gltf => { const seen = new Set(); for (const s of gltf.scenes || []) s.traverse(x => { for (const m of [].concat(x.material || [])) seen.add(m); }); return [...seen]; };
const picturesOf = m => { const out = []; for (const k in m) if (m[k] && m[k].isTexture) out.push(m[k]); return out; };
/* keep: pictures another paint still shows */
function letPaintGo(m, keep) {
  for (const t of picturesOf(m)) if (!keep || !keep.has(t.image)) { if (t.image && typeof t.image.close === "function") t.image.close(); t.dispose(); }
  m.dispose();
}

/* A model straight from a GLB file's bytes, as it is: nothing is made lighter.
   Gives { n, tris, bones, role, P, N, U, J, W, C, I, groups, mats, tall } or
   throws an Error with a sentence for the person (.plain is set, .code says
   which: bones, names and shape mean "this stands still"). */
export async function fileModel(buf, renderer) {
  const head = wordsOfGlb(buf);
  if (!Array.isArray(head.skins) || !head.skins.length) throw plain(TELL.bones, "bones");
  const { gltf, ktx } = await parse(buf, head, renderer);
  let kept = false;
  try {
    const scene = gltf.scene || (gltf.scenes && gltf.scenes[0]), G = scene && gather(scene, false);
    if (!G) throw plain(TELL.bones, "bones");
    const map = mapBones(G.bones);
    if (!map.role) throw plain(TELL[map.why] || TELL.names, map.why);
    if (!settle(G, map.role)) throw plain(TELL.shape, "shape");
    if (!fewerBones(G, map.role)) throw plain(TELL.detail, "detail");
    const n = G.P.length / 3;
    kept = true;
    /* the paints of what is shown stay; the others are done with */
    const keep = new Set(G.mats.flatMap(m => m ? picturesOf(m).map(t => t.image) : []));
    for (const m of paintsOf(gltf)) if (!G.mats.includes(m)) letPaintGo(m, keep);
    return { n, tris: G.I.length / 3, bones: G.rest, role: G.role, P: G.P, N: G.N, U: G.U, J: G.J, W: G.W, C: G.C, I: n > 65535 ? G.I : Uint16Array.from(G.I), groups: G.groups, mats: G.mats, tall: 1, left: G.left };
  } finally {
    if (!kept) paintsOf(gltf).forEach(m => letPaintGo(m));
    if (ktx) ktx.dispose();
  }
}

/* --------------------------------------------------------------- the skin */

/* One number for every thing drawn: how strongly its own model glows. */
const glow = uniform(0).onObjectUpdate(({ object }) => object.bhGlow || 0);
function glowing(m, near) {
  const c = materialColor.rgb, hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b));
  const lit = smoothstep(GLOW.bright[0], GLOW.bright[1], hi).mul(smoothstep(GLOW.color[0], GLOW.color[1], hi.sub(lo).div(max(hi, 0.0001))));
  /* even: how far darker stretches of a line are lifted to the brightness of the others */
  let e = c.mul(lit).div(max(hi, 0.05).pow(GLOW.even)).mul(GLOW.gain);
  if (near) e = e.add(c.mul(vec3(...near.tint)).mul(attribute("nearGlow", "float")).mul(GLOW.near));
  m.emissiveNode = materialEmissive.add(e.mul(glow));
  return m;
}
/* The light the glowing lines throw on what lies around them (the inside of an
   open coat, a sleeve), worked out once: where the color picture glows, by the
   same rule as above, and how much of that reaches every corner.  It needs no
   lamp.  Gives { at: a number for each corner, tint: [r, g, b] } or null. */
function nearGlow(model) {
  if (typeof document === "undefined") return null;
  const n = model.n, P = model.P, N = model.N, U = model.U, I = model.I, W = new Float32Array(n), S = 256, soft = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const line = v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4, tint = [0, 0, 0];
  for (const g of model.groups) {
    const m = model.mats && model.mats[g.mi], img = m && m.map && m.map.image;
    if (!img || !(img.width > 0)) continue;
    let D = null;
    try { const c = document.createElement("canvas"); c.width = c.height = S; const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0, S, S); D = x.getImageData(0, 0, S, S).data; } catch (e) { continue; }
    const at = v => { v -= Math.floor(v); return Math.min(S - 1, Math.floor(v * S)); }, tc = m.color || { r: 1, g: 1, b: 1 };
    for (let i = g.start; i < g.start + g.count; i += 3) {
      const a = I[i], b = I[i + 1], c = I[i + 2];
      const o = 4 * (at((U[a * 2 + 1] + U[b * 2 + 1] + U[c * 2 + 1]) / 3) * S + at((U[a * 2] + U[b * 2] + U[c * 2]) / 3));
      const r = line(D[o] / 255) * tc.r, gr = line(D[o + 1] / 255) * tc.g, bl = line(D[o + 2] / 255) * tc.b, hi = Math.max(r, gr, bl), lo = Math.min(r, gr, bl);
      const lit = soft(GLOW.bright[0], GLOW.bright[1], hi) * soft(GLOW.color[0], GLOW.color[1], (hi - lo) / Math.max(hi, 0.0001));
      if (lit < 0.05) continue;
      const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2], vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
      const w = lit * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
      W[a] += w / 3; W[b] += w / 3; W[c] += w / 3;
      tint[0] += r / hi * w; tint[1] += gr / hi * w; tint[2] += bl / hi * w;
    }
  }
  const all = tint[0] + tint[1] + tint[2];
  if (!(all > 1e-6)) return null;
  /* the glowing places, gathered in small boxes: weight, place, direction */
  const boxes = new Map(), EDGE = 0.035;
  for (let i = 0; i < n; i++) {
    const w = W[i];
    if (!(w > 0)) continue;
    const id = [0, 1, 2].map(k => Math.floor(P[i * 3 + k] / EDGE)).join();
    let b = boxes.get(id);
    if (!b) boxes.set(id, b = [0, 0, 0, 0, 0, 0, 0]);
    b[0] += w;
    for (let k = 0; k < 3; k++) { b[1 + k] += P[i * 3 + k] * w; b[4 + k] += N[i * 3 + k] * w; }
  }
  const list = [...boxes.values()].sort((a, b) => b[0] - a[0]).slice(0, 260), out = new Float32Array(n), FAR = 0.3 * 0.3;
  for (const b of list) { for (let k = 1; k < 4; k++) b[k] /= b[0]; const l = Math.hypot(b[4], b[5], b[6]) || 1; for (let k = 4; k < 7; k++) b[k] /= l; }
  for (let i = 0; i < n; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2];
    let s = 0;
    for (const b of list) {
      const dx = b[1] - x, dy = b[2] - y, dz = b[3] - z, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > FAR) continue;
      const d = Math.sqrt(d2) + 1e-5, facing = clamp((nx * dx + ny * dy + nz * dz) / d * 0.75 + 0.25, 0, 1), from = clamp(-(b[4] * dx + b[5] * dy + b[6] * dz) / d * 0.6 + 0.4, 0, 1);
      s += b[0] * facing * from / (d2 + 0.0009) * (1 - d2 / FAR);
    }
    out[i] = Math.min(1.5, s);
  }
  const top = Math.max(...tint);
  return { at: out, tint: tint.map(v => v / top) };
}
/* The file's own paint, as one that takes the scene's lights and shadows. */
function paintLike(g, model, near) {
  const m = new THREE.MeshStandardNodeMaterial();
  g = g || {};
  m.name = "own";
  if (g.color && g.color.isColor) m.color.copy(g.color);
  m.map = g.map || null; m.normalMap = g.normalMap || null;
  if (g.normalScale && m.normalScale) m.normalScale.copy(g.normalScale);
  m.roughness = typeof g.roughness === "number" ? g.roughness : 1; m.metalness = typeof g.metalness === "number" ? g.metalness : 0;
  m.roughnessMap = g.roughnessMap || null; m.metalnessMap = g.metalnessMap || null;
  if (g.emissive && g.emissive.isColor) m.emissive.copy(g.emissive);
  m.emissiveMap = g.emissiveMap || null;
  if (typeof g.emissiveIntensity === "number") m.emissiveIntensity = g.emissiveIntensity;
  m.side = g.side === THREE.DoubleSide ? THREE.DoubleSide : THREE.FrontSide;
  m.alphaTest = g.alphaTest > 0 ? g.alphaTest : g.transparent ? 0.5 : 0;
  m.vertexColors = !!(g.vertexColors && model.C);
  /* The same fine weave the made figures wear, so a model of one's own does not stand smooth among them. */
  return grained(glowing(m, near), "cloth1", 1.8);
}

const ZONE = n => /^(upperarm|lowerarm|hand|thumb|index|middle|ring|pinky)/.test(n) ? "arm" : /^(thigh|calf|foot|ball)/.test(n) ? "leg" : n === "Head" ? "head" : n ? "trunk" : "";

/* Where the model's back and hips are, so what is slung there lies on them:
   back(y, x) gives how far back the trunk reaches at a height, side(y, sign)
   how far out the hips do.  One unit is the model's height. */
function probe(model) {
  const zone = model.bones.map((b, j) => { for (let i = j; i >= 0; i = model.bones[i].up) if (model.role[i]) return ZONE(model.role[i]); return ""; });
  const n = model.n, P = model.P, own = new Uint8Array(n);
  for (let i = 0; i < n; i++) { const z = zone[model.J[i * 4]]; own[i] = z === "trunk" ? 1 : z === "leg" ? 2 : 0; }
  return {
    back(y, x0) { let z = Infinity; for (let i = 0; i < n; i++) if (own[i] === 1 && Math.abs(P[i * 3 + 1] - y) < 0.035 && Math.abs(P[i * 3] - x0) < 0.07 && P[i * 3 + 2] < z) z = P[i * 3 + 2]; return z; },
    side(y, sign) { let x = -Infinity; for (let i = 0; i < n; i++) if (own[i] && Math.abs(P[i * 3 + 1] - y) < 0.03 && P[i * 3] * sign > x) x = P[i * 3] * sign; return x; },
  };
}

/* The corners that can come to lie lowest: for each bone the furthest ones it carries, in 26 directions. */
function outermost(model) {
  const n = model.n, P = model.P, J = model.J, W = model.W, nb = model.bones.length, ways = [], best = new Map();
  for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) if (x || y || z) { const l = Math.hypot(x, y, z); ways.push([x / l, y / l, z / l]); }
  for (let i = 0; i < n; i++) {
    let j = J[i * 4], w = W[i * 4];
    for (let c = 1; c < 4; c++) if (W[i * 4 + c] > w) { w = W[i * 4 + c]; j = J[i * 4 + c]; }
    if (j >= nb) continue;
    for (let d = 0; d < 26; d++) {
      const far = P[i * 3] * ways[d][0] + P[i * 3 + 1] * ways[d][1] + P[i * 3 + 2] * ways[d][2], key = j * 26 + d, b = best.get(key);
      if (!b || far > b.far) best.set(key, { far, i });
    }
  }
  return Int32Array.from(new Set([...best.values()].map(b => b.i)));
}

/* What everybody who wears one model shares: its shape, its paint, and where
   its bones stand.  Made when the first figure takes it. */
const shared = new WeakMap();
function sharedOf(model) {
  let T = shared.get(model);
  if (T) return T;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(model.P, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(model.N, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(model.U, 2));
  g.setAttribute("skinIndex", new THREE.BufferAttribute(model.J, 4));
  g.setAttribute("skinWeight", new THREE.BufferAttribute(model.W, 4));
  if (model.C) {
    const c = new Float32Array(model.n * 3), k = new THREE.Color();
    for (let i = 0; i < model.n; i++) { k.setRGB(model.C[i * 3] / 255, model.C[i * 3 + 1] / 255, model.C[i * 3 + 2] / 255, THREE.SRGBColorSpace); c[i * 3] = k.r; c[i * 3 + 1] = k.g; c[i * 3 + 2] = k.b; }
    g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  }
  g.setIndex(new THREE.BufferAttribute(model.I, 1));
  const near = nearGlow(model);
  if (near) g.setAttribute("nearGlow", new THREE.BufferAttribute(near.at, 1));
  const paints = (model.mats && model.mats.length ? model.mats : [null]).map(m => paintLike(m, model, near));
  if (paints.length > 1) for (const x of model.groups) g.addGroup(x.start, x.count, x.mi);
  /* where each bone stands in the model's own space, and the way back from there */
  const q = model.bones.map(() => new THREE.Quaternion()), p = model.bones.map(() => new THREE.Vector3()), one = new THREE.Vector3(1, 1, 1);
  model.bones.forEach((b, j) => {
    q[j].fromArray(b.quat); p[j].fromArray(b.pos);
    if (b.up >= 0) { p[j].applyQuaternion(q[b.up]).add(p[b.up]); q[j].premultiply(q[b.up]); }
  });
  T = { geometry: g, paints, q, p, inverses: model.bones.map((b, j) => new THREE.Matrix4().compose(p[j], q[j], one).invert()), probe: probe(model), outer: outermost(model) };
  shared.set(model, T);
  return T;
}
/* Lets go of a model that will not be shown again: what the graphics card holds of it, and its pictures. */
export function closeModel(model) {
  const T = model && shared.get(model);
  if (T) { T.geometry.dispose(); T.paints.forEach(m => m.dispose()); shared.delete(model); }
  for (const m of (model && model.mats) || []) if (m) letPaintGo(m);
  if (model) model.mats = null;
}

const SOCKETS = { hand_r: "hand_r", hand_l: "hand_l", arm_r: "lowerarm_r", arm_l: "lowerarm_l", back: "spine_03", hip_l: "pelvis", hip_r: "pelvis", head: "Head" };
const LIMBS = [["upperarm", "lowerarm", "hand"], ["thigh", "calf", "foot"]];
const TURNED = 0.9;                       /* radians: the most a leg is turned to point ahead */
const LEG = /^(pelvis|thigh|calf|foot|ball)/;
const DIGITS = ["thumb", "index", "middle", "ring", "pinky"];

/* Puts a model on a figure.  F: a figure from buildFigure, already built.
   model: from fileModel.  o.size: the look's size (1 is a figure's height),
   o.glow: 0 to 1.  Gives S: call S.update() after the figure and its actor
   have moved, and S.dispose() before the figure is thrown away.
     S.root, S.mesh, S.bones   the model's own group, skin and bones
     S.fit                     { shape, size }: what the driver's recipe must be given,
                               so its legs and arms are as long as the model's */
export function attach(F, model, o = {}) {
  const T = sharedOf(model), s = STANDARD * clamp(+o.size || 1, 0.2, 5), role = model.role, nm = model.bones.length;
  const top = new THREE.Group();
  top.name = "own"; top.scale.setScalar(s);
  /* names no clip can have, so the driver's mixer never takes one of these bones for its own */
  const mb = model.bones.map(b => { const x = new THREE.Bone(); x.name = "own " + b.name; x.position.fromArray(b.pos); x.quaternion.fromArray(b.quat); return x; });
  model.bones.forEach((b, j) => (b.up < 0 ? top : mb[b.up]).add(mb[j]));
  const skeleton = new THREE.Skeleton(mb, T.inverses), mesh = new THREE.SkinnedMesh(T.geometry, T.paints.length > 1 ? T.paints : T.paints[0]);
  mesh.name = "own skin";
  mesh.bind(skeleton, new THREE.Matrix4());
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.bhGlow = clamp(+o.glow || 0, 0, 1);
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.5, 0), 0.95);     /* follows the hips, like a figure's */
  top.add(mesh);
  F.root.add(top);

  /* the driver's bones, parents first */
  const dn = Object.keys(F.rest), nd = dn.length, di = {}, db = dn.map(n => F.bones[n]), place = new Map(db.map((b, i) => [b, i]));
  dn.forEach((n, i) => { di[n] = i; });
  const dUp = db.map(b => place.has(b.parent) ? place.get(b.parent) : -1);
  const V = () => new THREE.Vector3(), Qn = () => new THREE.Quaternion();
  const q0 = dn.map(Qn), p0 = dn.map(V), dq = dn.map(Qn), dp = dn.map(V);          /* at rest, and now */
  const mq = model.bones.map(Qn), mp = model.bones.map(V), K = model.bones.map(Qn), C = model.bones.map(Qn);
  const b0p = T.p.map(p => p.clone().multiplyScalar(s)), b0q = T.q, restQ = model.bones.map(b => new THREE.Quaternion().fromArray(b.quat)), restP = model.bones.map(b => new THREE.Vector3().fromArray(b.pos).multiplyScalar(s));
  const mUp = model.bones.map(b => b.up), mTo = role.map(r => r && di[r] != null ? di[r] : -1);
  const R = {};                                   /* our bone's name -> the model's bone (the lowest, when several stand for one) */
  role.forEach((r, j) => { if (r) R[r] = j; });
  const hips = R.pelvis, ONE = new THREE.Quaternion(), t1 = Qn(), t2 = Qn(), v1 = V(), v2 = V(), v3 = V();
  const socks = [], hip = { mid: V(), own: V(), ankle: 0, sole: 0, ratio: 1 };
  /* the driver's own places inside their parents: update() moves its joints onto the model's */
  const r0 = dn.map(n => F.rest[n].pos.clone());
  let seen = -1, k = 1, gone = false, lift = 0;

  function measureRest() {
    k = F.scale;
    for (let i = 0; i < nd; i++) {
      const r = F.rest[dn[i]], p = dUp[i];
      if (p < 0) { q0[i].copy(r.quat); p0[i].copy(r0[i]).multiplyScalar(k); }
      else { q0[i].multiplyQuaternions(q0[p], r.quat); p0[i].copy(r0[i]).multiplyScalar(k).applyQuaternion(q0[p]).add(p0[p]); }
    }
  }

  /* How long the driver's legs and arms must be for this model, as a recipe's
     shape and size.  The numbers 0.13, 0.09, 0.11, 0.15, 0.26 and 0.08 are shape.js's. */
  function fitting() {
    measureRest();
    /* one: metres for one of the rig's own units when the driver's size is 1 */
    const r = F.rest, sh = F.recipe.shape, now = F.recipe.size || 1, one = k / now, len = n => (r[n + "_l"].pos.length() + r[n + "_r"].pos.length()) / 2 * one;
    const span = (a, b) => (b0p[R[a + "_l"]].distanceTo(b0p[R[b + "_l"]]) + b0p[R[a + "_r"]].distanceTo(b0p[R[b + "_r"]])) / 2;
    const legs = span("thigh", "calf") + span("calf", "foot"), arms = span("upperarm", "lowerarm") + span("lowerarm", "hand");
    const leg0 = (len("calf") + len("foot")) / (1 + 0.13 * sh.legs), arm0 = (len("lowerarm") + len("hand")) / (1 + 0.09 * sh.arms), ratio = legs / leg0;
    const size = Math.round(clamp(clamp(s / STANDARD, ratio / 1.13, ratio / 0.87), 0.25, 4) * 1000) / 1000;
    /* shoulders: the collar bone's start and its length widen by different amounts */
    const c0 = p0[di.clavicle_l].x / now / (1 + 0.11 * sh.shoulders + 0.15 * sh.chest), d0 = (p0[di.upperarm_l].x - p0[di.clavicle_l].x) / now / ((1 + 0.26 * sh.shoulders) * (1 + 0.08 * sh.chest));
    const wide = Math.abs(b0p[R.upperarm_l].x - b0p[R.upperarm_r].x) / 2;
    const round = v => Number.isFinite(v) ? Math.round(clamp(v, -1, 1) * 1000) / 1000 : 0;
    return { size, shape: { height: 0, head: 0, neck: 0, shoulders: round((wide / size - c0 - d0) / (0.11 * c0 + 0.26 * d0)), chest: 0, waist: 0, hips: 0, arms: round((arms / (arm0 * size) - 1) / 0.09), legs: round((ratio / size - 1) / 0.13), hands: 0, feet: 0 } };
  }

  /* The turn that brings the model's bone a, already turned by its parent's
     fix, to point at b the way the driver's does at rest. */
  function lean(a, b, parent) {
    const out = parent.clone(), ja = R[a], jb = R[b], ia = di[a], ib = di[b];
    if (ja == null || jb == null || ia == null || ib == null) return out;
    v1.copy(b0p[jb]).sub(b0p[ja]); v2.copy(p0[ib]).sub(p0[ia]);
    if (v1.lengthSq() < 1e-10 || v2.lengthSq() < 1e-10) return out;
    return out.premultiply(t1.setFromUnitVectors(v1.normalize().applyQuaternion(parent), v2.normalize()));
  }
  /* A hand as a whole frame: along the fingers, and across the knuckles to the
     thumb's side.  With that the palms match, whatever the wrist's bone looks like. */
  function frame(pos, wrist, along, first, last) {
    const y = v1.copy(pos[along]).sub(pos[wrist]), z = v2.copy(pos[first]).sub(pos[last]);
    if (y.lengthSq() < 1e-10) return null;
    y.normalize(); z.addScaledVector(y, -z.dot(y));
    if (z.lengthSq() < 1e-10) return null;
    z.normalize();
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(v3.copy(y).cross(z), y, z));
  }

  function measure() {
    dn.forEach((n, i) => r0[i].copy(F.rest[n].pos));      /* the figure has just been given its shape anew, joints too */
    measureRest();
    for (const c of C) c.identity();
    for (const sd of ["l", "r"]) {
      const cs = {};
      for (const [a, b, c] of LIMBS) {
        cs[a] = lean(a + "_" + sd, b + "_" + sd, ONE); cs[b] = lean(b + "_" + sd, c + "_" + sd, cs[a]);
        C[R[a + "_" + sd]].copy(cs[a]); C[R[b + "_" + sd]].copy(cs[b]);
      }
      /* Many models stand with their feet turned out, the whole leg with them.  The
         moves expect a leg that bends straight ahead, so thigh and shin are turned
         about their own length, and the foot on the ground, until the toes point
         as the driver's do. */
      const ft = "foot_" + sd, bl = "ball_" + sd;
      if (R[bl] != null && di[bl] != null) {
        const way = (pos, a, b) => Math.atan2(pos[b].x - pos[a].x, pos[b].z - pos[a].z);
        let by = way(p0, di[ft], di[bl]) - way(b0p, R[ft], R[bl]);
        by = clamp(Math.atan2(Math.sin(by), Math.cos(by)), -TURNED, TURNED);
        for (const [a, b] of [["thigh_" + sd, "calf_" + sd], ["calf_" + sd, ft]]) C[R[a]].premultiply(t1.setFromAxisAngle(v1.copy(p0[di[a]]).sub(p0[di[b]]).normalize(), by));
        C[R[ft]].setFromAxisAngle(v1.set(0, 1, 0), by); C[R[bl]].copy(C[R[ft]]);
      }
      /* the hand: a frame from the knuckles when there are two fingers to go by */
      const got = DIGITS.slice(1).filter(f => R[f + "_01_" + sd] != null && di[f + "_01_" + sd] != null), hand = "hand_" + sd, n = f => f + "_01_" + sd;
      let ch = cs.lowerarm.clone();
      if (got.length >= 2) {
        const along = got.includes("middle") ? "middle" : got[0], first = got[0], last = got[got.length - 1];
        const fm = frame(b0p, R[hand], R[n(along)], R[n(first)], R[n(last)]), fd = fm && frame(p0, di[hand], di[n(along)], di[n(first)], di[n(last)]);
        if (fm && fd) ch = fd.multiply(fm.invert());
      } else if (got.length) ch = lean(hand, n(got[0]), cs.lowerarm);
      C[R[hand]].copy(ch);
      for (const f of DIGITS) {
        let c = ch;
        for (let i = 1; i <= 3; i++) {
          const name = f + "_0" + i + "_" + sd, next = f + "_0" + (i + 1) + "_" + sd;
          if (R[name] == null) break;
          c = R[next] != null ? lean(name, next, c) : c.clone();
          C[R[name]].copy(c);
        }
      }
    }
    for (let j = 0; j < nm; j++) if (mTo[j] >= 0) K[j].copy(q0[mTo[j]]).invert().multiply(C[j]).multiply(b0q[j]);

    /* the hips: the middle between the legs' tops goes where the driver's is */
    const tl = R.thigh_l, tr = R.thigh_r;
    hip.own.copy(b0p[tl]).add(b0p[tr]).multiplyScalar(0.5).sub(b0p[hips]).applyQuaternion(t1.copy(b0q[hips]).invert());
    hip.mid.copy(r0[di.thigh_l]).add(r0[di.thigh_r]).multiplyScalar(0.5);
    const legM = (b0p[tl].distanceTo(b0p[R.calf_l]) + b0p[R.calf_l].distanceTo(b0p[R.foot_l]) + b0p[tr].distanceTo(b0p[R.calf_r]) + b0p[R.calf_r].distanceTo(b0p[R.foot_r])) / 2;
    const legD = ["calf_l", "foot_l", "calf_r", "foot_r"].reduce((s, n) => s + r0[di[n]].length(), 0) / 2 * k;
    hip.ratio = legD > 0 ? legM / legD : 1;
    hip.ankle = (b0p[R.foot_l].y + b0p[R.foot_r].y) / 2;
    hip.sole = (p0[di.foot_l].y + p0[di.foot_r].y) / 2;

    /* what the driver holds and carries goes where the model's hands, back and hips are */
    {
      socks.length = 0;
      for (const name in SOCKETS) if (F.sockets[name] && di[SOCKETS[name]] != null && R[SOCKETS[name]] != null) socks.push({ n: name, g: F.sockets[name], b: di[SOCKETS[name]], j: R[SOCKETS[name]], base: F.sockets[name].position.clone(), size: F.sockets[name].scale.x, scale: 0, add: V() });
    }
    for (const x of socks) {
      const side = x.n.slice(-1), there = p0[x.b].clone().add(x.base.clone().multiplyScalar(k).applyQuaternion(q0[x.b]));     /* where the driver has it, at rest */
      const local = w => x.add.copy(w).sub(b0p[x.j]).applyQuaternion(t1.copy(q0[x.b]).invert()).divideScalar(k);
      x.add.copy(x.base);
      if (x.n.startsWith("hand_")) {
        const f = ["middle", "index", "ring"].find(f => R[f + "_01_" + side] != null && di[f + "_01_" + side] != null);
        if (f) x.add.multiplyScalar(clamp(b0p[R[f + "_01_" + side]].distanceTo(b0p[x.j]) / p0[di[f + "_01_" + side]].distanceTo(p0[x.b]), 0.6, 1.7));
      } else if (x.n.startsWith("arm_")) x.add.y *= clamp(b0p[R["hand_" + side]].distanceTo(b0p[x.j]) / p0[di["hand_" + side]].distanceTo(p0[x.b]), 0.6, 1.7);
      else if (x.n === "back") {
        const up = R.neck_01 != null && di.neck_01 != null ? clamp((b0p[R.neck_01].y - b0p[x.j].y) / Math.max(0.01, p0[di.neck_01].y - p0[x.b].y), 0.5, 1.5) : 1;
        const y = b0p[x.j].y + (there.y - p0[x.b].y) * up, z = T.probe.back(y / s, b0p[x.j].x / s) * s;
        local(v2.set(b0p[x.j].x, y, isFinite(z) ? z - 0.02 * k : b0p[x.j].z + (there.z - p0[x.b].z)));
      } else if (x.n.startsWith("hip_")) {
        const sign = side === "l" ? 1 : -1, y = (b0p[tl].y + b0p[tr].y) / 2 + (there.y - (p0[di.thigh_l].y + p0[di.thigh_r].y) / 2);
        const out = T.probe.side(y / s, sign) * s, z = (b0p[tl].z + b0p[tr].z) / 2 + (there.z - p0[di.thigh_l].z);
        local(v2.set(isFinite(out) ? sign * (out + 0.012 * k) : sign * Math.abs(there.x), y, z));
      } else if (x.n === "head") x.scale = x.size * clamp((model.tall * s - b0p[x.j].y) / Math.max(0.01, F.height - p0[x.b].y), 0.6, 1.8);
      x.g.position.copy(x.add);
      if (x.scale) x.g.scale.setScalar(x.scale);
    }
    F.height = model.tall * s;        /* name tags and the like sit over the model's head, not the driver's */

    /* The moves that are worked out for a body (a second hand on a long haft, a
       hand on an edge) are worked out for the model's back and arms: the rest
       pose they go by gets its lengths.  The legs keep the driver's, which are
       fitted already and stand on the driver's soles. */
    for (let i = 0; i < nd; i++) { dq[i].copy(q0[i]); dp[i].copy(p0[i]); }
    carry(); follow((i, at) => { if (!LEG.test(dn[i])) F.rest[dn[i]].pos.copy(at); });
    seen = ++F.shapeVersion;          /* the actor works its moves out again */
  }

  /* The model's bones from the driver's turns (dq) and hips (dp): each turns as
     its driver bone has turned since rest. */
  function carry() {
    for (let j = 0; j < nm; j++) {
      const b = mb[j], p = mUp[j], d = mTo[j], pq = p < 0 ? ONE : mq[p];
      if (d >= 0) mq[j].multiplyQuaternions(dq[d], K[j]); else mq[j].multiplyQuaternions(pq, restQ[j]);
      t1.copy(pq).invert();
      b.quaternion.multiplyQuaternions(t1, mq[j]);
      if (j === hips) {
        const pe = di.pelvis;
        v1.copy(hip.mid).multiplyScalar(k).applyQuaternion(dq[pe]).add(dp[pe]);
        v1.y = hip.ankle + hip.ratio * (v1.y - hip.sole);              /* soles on the driver's ground, however long the legs */
        v1.y += lift;
        mp[j].copy(hip.own).applyQuaternion(mq[j]).negate().add(v1);
        v2.copy(mp[j]);
        if (p >= 0) v2.sub(mp[p]);
        b.position.copy(v2.applyQuaternion(t1)).divideScalar(s);
      } else if (p < 0) mp[j].copy(restP[j]);
      else mp[j].copy(restP[j]).applyQuaternion(pq).add(mp[p]);
    }
  }
  /* How low the lowest part of the skin is, in metres.  The driver keeps its own body on the floor;
     the model's back, seat and heels are thicker, so without this they sink in when it lies, sits or falls. */
  const down = new Float32Array(nm * 4);
  function lowest() {
    /* only the height is asked for: the second row of each bone's matrix (turned from rest, then put in place) */
    for (let j = 0; j < nm; j++) {
      t1.copy(b0q[j]).invert().premultiply(mq[j]);
      const { x, y, z, w } = t1, a = 2 * (x * y + w * z), b = 1 - 2 * (x * x + z * z), c = 2 * (y * z - w * x), o = b0p[j];
      down[j * 4] = a * s; down[j * 4 + 1] = b * s; down[j * 4 + 2] = c * s; down[j * 4 + 3] = mp[j].y - (a * o.x + b * o.y + c * o.z);
    }
    const P = model.P, J = model.J, W = model.W;
    let low = Infinity;
    for (const i of T.outer) {
      let y = 0, sum = 0;
      for (let c = 0; c < 4; c++) { const w = W[i * 4 + c], j = J[i * 4 + c] * 4; if (w > 0) { sum += w; y += w * (down[j] * P[i * 3] + down[j + 1] * P[i * 3 + 1] + down[j + 2] * P[i * 3 + 2] + down[j + 3]); } }
      if (sum > 0 && y / sum < low) low = y / sum;
    }
    return low;
  }
  /* The driver's joints onto the model's, so whatever is read from the figure's
     bones (where a spell leaves the hand, what a hand holds, where the eyes
     are) is where the model has it.  put(i, at): the place inside the parent. */
  function follow(put) {
    for (let i = 0; i < nd; i++) {
      const p = dUp[i], j = R[dn[i]];
      if (p < 0 || i === di.pelvis) continue;
      if (j != null) { v1.copy(mp[j]).sub(dp[p]).applyQuaternion(t1.copy(dq[p]).invert()).divideScalar(k); dp[i].copy(mp[j]); }
      else { v1.copy(r0[i]); dp[i].copy(v1).multiplyScalar(k).applyQuaternion(dq[p]).add(dp[p]); }
      put(i, v1);
    }
  }
  const toBone = (i, at) => db[i].position.copy(at);

  const S = {
    root: top, mesh, bones: mb, model, fit: null, skeleton,
    /* for the page that checks the work: the numbers behind the last update */
    inside: { dn, di, dq, dp, mq, mp, R, C, hip, socks, b0p, b0q, p0, q0, role },
    /* floor: 0 to 1, how much the ground under the figure counts (not in the saddle, not in the air) */
    lowest,
    update(floor = 0) {
      if (gone) return;
      if (F.shapeVersion !== seen) measure();
      const rig = F.rig.children;
      for (let i = 0; i < rig.length; i++) if (rig[i].isSkinnedMesh) rig[i].visible = false;
      /* the driver's turns in the figure's own space, and where its hips are (nobody else moves its other joints) */
      for (let i = 0; i < nd; i++) {
        const b = db[i], p = dUp[i];
        if (p < 0) { dq[i].copy(b.quaternion); dp[i].copy(b.position).multiplyScalar(k); }
        else { dq[i].multiplyQuaternions(dq[p], b.quaternion); if (i === di.pelvis) dp[i].copy(b.position).multiplyScalar(k).applyQuaternion(dq[p]).add(dp[p]); }
      }
      lift = 0; carry();
      if (floor > 0) { const deep = -lowest(); if (deep > 0.002) { lift = Math.min(deep, 0.3 * s) * Math.min(1, floor); carry(); } }
      follow(toBone);
      mesh.boundingSphere.center.copy(mp[hips]).divideScalar(s);
    },
    dispose() {
      if (gone) return;
      gone = true;
      for (const x of socks) { x.g.position.copy(x.base); x.g.scale.setScalar(x.size); }
      if (F.shapeVersion === seen) {
        for (let i = 0; i < nd; i++) if (dUp[i] >= 0 && i !== di.pelvis) { F.rest[dn[i]].pos.copy(r0[i]); db[i].position.copy(r0[i]); }
        F.shapeVersion++;
      }
      for (const c of F.rig.children) if (c.isSkinnedMesh) c.visible = true;
      top.removeFromParent();
      mesh.dispatchEvent({ type: "dispose" });
      skeleton.dispose();
    },
  };
  S.fit = fitting();
  measure();
  S.update();
  return S;
}

/* ------------------------------------------------------------ for the map */

/* Models in use, by where they come from.  One that nobody wears any more is
   kept for a few seconds: a figure that is built again (a finer one near the
   camera) takes it straight back, with no file to read twice. */
const loaded = new Map(), GRACE = 6000;
async function bring(E, src) {
  if (src.url) {
    let r = null;
    try { r = await fetch(src.url); } catch (e) { throw plain(TELL.gone, "gone"); }
    if (!r.ok) throw plain(TELL.gone, "gone");
    return fileModel(await r.arrayBuffer(), E && E.renderer);
  }
  throw plain(TELL.gone, "gone");
}
function borrow(E, src) {
  const key = src && typeof src.url === "string" && src.url ? "url " + src.url : src && typeof src.rig === "string" && src.rig ? "rig " + src.rig : "";
  if (!key) throw plain(TELL.gone, "gone");
  let L = loaded.get(key);
  if (!L) {
    L = { key, model: null, users: 0, timer: 0, wait: null };
    L.wait = bring(E, src).then(m => (L.model = m), e => { if (loaded.get(key) === L) loaded.delete(key); throw e; });
    L.wait.catch(() => {});
    loaded.set(key, L);
  }
  clearTimeout(L.timer); L.users++;
  return L;
}
function giveBack(L) {
  if (--L.users > 0) return;
  clearTimeout(L.timer);
  L.timer = setTimeout(() => {
    if (L.users > 0) return;
    if (loaded.get(L.key) === L) loaded.delete(L.key);
    L.wait.then(m => { if (L.users <= 0) closeModel(m); }, () => {});
  }, GRACE);
}
/* for checks: how many models are held right now */
export const held = () => loaded.size;

/* Puts somebody's own model on a figure, and keeps it moving with it.
     E, loader   what buildFigure was given
     F, A        a figure from buildFigure (the driver) and its actor from createActor
     src         { url: an address of a GLB file } (for checks and for showing off)
     look        { size, glow }, both may be left out
   At once the driver's body is out of sight.  When the model is there it
   stands under F.root, takes the driver's pose after every A.update, has what
   the driver holds and carries in its own hands, on its own back and hips, and
   F.height is the model's.  The driver's legs and arms are made as long as the
   model's, and stay so through every later F.apply.
   Gives { root, bones, update(), dispose() }; dispose() puts the driver back as
   it was.  Throwing the figure away (F.dispose) takes the model along. */
export async function attachOwn(E, loader, F, A, src, look = {}) {
  const apply = F.apply, update = A && A.update, drop = F.dispose;
  let S = null, L = null, last = null, over = false;
  let asked = { shape: { ...F.recipe.shape }, size: F.recipe.size };
  const hide = () => { const l = F.rig.children; for (let i = 0; i < l.length; i++) if (l[i].isSkinnedMesh) l[i].visible = false; };
  const mine = {
    apply(next) { last = next; asked = { shape: next && next.shape, size: next && next.size }; return apply.call(F, S ? { ...next, ...S.fit } : next); },
    update(dt) { const r = update.call(A, dt); if (S) S.update(A.state.floor); else hide(); return r; },
    dispose() { back(false); return drop.call(F); },
  };
  const out = { root: null, bones: [], skin: null, update() { if (S && !over) S.update(A && A.state ? A.state.floor : 0); }, dispose() { back(true); } };
  /* alive: the driver goes on without the model, so it gets its own shape back */
  function back(alive) {
    if (over) return;
    over = true;
    if (F.apply === mine.apply) F.apply = apply;
    if (A && A.update === mine.update) A.update = update;
    if (F.dispose === mine.dispose) F.dispose = drop;
    if (F.own === out) delete F.own;
    if (S) S.dispose(); else for (const c of F.rig.children) if (c.isSkinnedMesh) c.visible = true;
    if (L) giveBack(L);
    if (alive && S && F.recipe) apply.call(F, { ...F.recipe, shape: asked.shape, size: asked.size }).catch(() => {});
  }
  F.apply = mine.apply; F.dispose = mine.dispose;
  if (A) A.update = mine.update;
  hide();
  try {
    L = borrow(E, src);
    const model = await L.wait;
    if (over) return out;
    S = attach(F, model, look);
    out.root = S.root; out.bones = S.bones; out.skin = S;
    /* the driver's own recipe, as it was last asked for, now with the model's lengths */
    const base = last || F.recipe;
    apply.call(F, { ...base, hold: { ...(base.hold || {}), out: F.recipe.hold.out }, ...S.fit }).catch(() => {});
    S.update();
    F.own = out;
    return out;
  } catch (e) { back(true); throw e; }
}

const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/, HEX32 = /^[0-9a-f]{32}$/;
/* What a recipe says about an own model: fig.own = { rig | url, size, glow }.
   An address is for checks and for showing off, and only a page on this very
   computer may name one. */
function wantOf(fig) {
  const o = fig && typeof fig === "object" ? fig.own : null;
  if (!o || typeof o !== "object") return null;
  const look = { size: clamp(+o.size || 1, 0.2, 5), glow: clamp(+o.glow || 0, 0, 1) };
  let src = null;
  if (typeof o.rig === "string" && HEX32.test(o.rig)) src = { rig: o.rig };
  else if (typeof o.url === "string" && o.url && typeof location !== "undefined" && LOCAL.test(location.hostname)) { try { src = { url: new URL(o.url, location.href).href }; } catch (e) { src = null; } }
  return src ? { src, look, key: JSON.stringify([src, look]) } : null;
}

/* figs.js, for every token of a new state: a person whose look names an own
   model with a skeleton gets a plain recipe that says so, and with it a
   driver.  Everybody else's token comes back as it is. */
export function ownOf(t, c) {
  if (!t || t.kind === "thing" || typeof window === "undefined" || !window.BH3D || typeof window.BH3D.blobGet !== "function") return t;
  const l = c && c.A && typeof c.A.look === "function" ? c.A.look(t) : null;
  if (!l || typeof l.rig !== "string" || !HEX32.test(l.rig)) return t;
  return { ...t, fig: { v: 2, ...(t.fig && t.fig.hold ? { hold: t.fig.hold } : {}), own: { rig: l.rig, size: l.size, glow: l.glow } } };
}

/* figs.js, whenever a figure is dressed: sees to it that P.F wears what its
   recipe names, and nothing when it names nothing.  True while the model is
   still on its way; figs.js then leaves the standee standing.  again() is
   called when the model has arrived or could not come. */
const worn = new WeakMap();
export function wearOwn(P, boot, loader, again) {
  const F = P.F, A = P.A;
  if (!F || !A) return false;
  const want = wantOf(P.t && P.t.fig), had = worn.get(F);
  if (had && want && had.key === want.key) return had.busy;
  if (had) { worn.delete(F); had.off = true; if (had.skin) had.skin.dispose(); F.root.visible = true; }
  if (!want) return false;
  const w = { key: want.key, busy: true, off: false, skin: null };
  worn.set(F, w);
  F.root.visible = false;
  attachOwn({ renderer: boot.renderer, quality: { lod: 2 } }, loader, F, A, want.src, want.look).then(s => {
    w.busy = false;
    if (w.off) { s.dispose(); return; }
    w.skin = s; F.root.visible = true;
  }, e => {
    w.busy = false;
    if (!w.off) F.root.visible = true;
    console.warn("Somebody's own model could not be shown, so a plain figure stands in for it.", e);
  }).then(() => { if (!w.off && again) again(); if (typeof window !== "undefined" && window.BH3D && window.BH3D.wake) window.BH3D.wake(200); });
  return true;
}
