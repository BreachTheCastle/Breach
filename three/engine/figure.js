/* The figure builder.  A figure is a recipe, a small piece of data, never a
   saved model: the same recipe gives the same figure in the Forge, on the
   sheet and on the map.  three/FIGURES.md has the recipe and what a figure
   offers; keep the two together.

   How a figure is put together:

     F.root                  the caller's: place it, turn it, scale it
       rig                   scaled by the figure's height and size
         root (Bone) ...     one set of bones for this figure
         a SkinnedMesh for each part, sharing its kit's geometry and paint

   Every kit has its own list of bones and its own inverse bind matrices, so
   each kit a figure wears gets a Skeleton of its own over the same bones.
   The body's shape goes into those matrices (see shape.js).

   In the small size (a crowd on the map) the parts of one kit that share a
   material are joined into one mesh, since what a crowd costs is the number of
   things to draw.  Figures dressed alike share the joined mesh's geometry. */

import * as THREE from "../vendor/three.webgpu.js";
import { grainReady, dress, dressMesh, colorSet, gridOf, joinStuff, stuffMixed, TUCK_MOST } from "./materials.js";
import { SHAPE, readRest, shapeBody, fitClip } from "./shape.js";
import { FALLBACK } from "./loader.js";

export { SHAPE };
export const RECIPE_VERSION = 2;
export const COLORS = {
  skin: "#ffffff", hair: "#33241c", eyes: "#ffffff",
  cloth1: "#6a2c1f", cloth2: "#22315c", leather: "#ffffff", metal: "#c79a3c",
};

/* ---------------------------------------------------------------- recipe */

let known = null;                 /* the catalogue, once a figure or loader has read it */
const HEX = /^#[0-9a-f]{6}$/i, NAME = /^[A-Za-z0-9_]{1,48}$/;
const isObj = x => !!x && typeof x === "object" && !Array.isArray(x);
const has = (o, k) => !!o && typeof k === "string" && Object.prototype.hasOwnProperty.call(o, k);
const clamp = (x, a, b, d) => { x = typeof x === "string" && x.trim() ? Number(x) : x; return typeof x === "number" && isFinite(x) ? Math.max(a, Math.min(b, x)) : d; };
const fits = (thing, body) => !thing.bodies || thing.bodies.includes(body);

/* before the catalogue is read, a part's name still says where it goes */
const SLOT_OF = { body: "torso", arms: "arms", legs: "legs", feet: "feet", hood: "hood", pauldron: "shoulder", bracers: "wrist", belts: "belt", kneepads: "knee" };

/* Always gives back a whole, safe recipe.  With no catalogue read yet, names
   are only checked for their form, so nothing saved is lost too early;
   buildFigure checks again when it knows what there is. */
export function checkRecipe(any, cat = known) {
  let r = isObj(any) ? any : {};
  if (r.v === 1 || (r.v === undefined && (r.body === "human_m" || r.hide || r.hand_r))) r = upgrade(r);
  const C = cat || FALLBACK, sure = !!cat;
  const ok = (list, k) => typeof k === "string" && NAME.test(k) && (sure ? has(list, k) : true);
  const bodies = Object.keys(C.bodies);
  const body = ok(C.bodies, r.body) ? r.body : bodies.includes("m") ? "m" : bodies[0];

  const shape = {};
  for (const k of SHAPE) shape[k] = Math.round(clamp(isObj(r.shape) ? r.shape[k] : 0, -1, 1, 0) * 1000) / 1000;

  const slots = C.slots, worn = {}, plates = {}, armour = C.plates || {};
  for (const p of Array.isArray(r.wear) ? r.wear.slice(0, 60) : []) {
    /* armour is worn like the rest, one plate for each of its own places */
    if (has(armour, p) || (!sure && typeof p === "string" && /^plate_/.test(p) && NAME.test(p))) {
      const place = has(armour, p) ? armour[p].slot || p : p;
      if (!plates[place] && (!sure || !armour[p].fit || armour[p].fit[body])) plates[place] = p;
      continue;
    }
    if (!ok(C.parts, p)) continue;
    const part = has(C.parts, p) ? C.parts[p] : { slot: SLOT_OF[p.split("_").pop()] };
    if (part.slot && !worn[part.slot] && (!sure || fits(part, body))) worn[part.slot] = p;
  }
  for (const s of slots) if (s.need && !worn[s.id]) {
    const could = Object.keys(C.parts).filter(p => C.parts[p].slot === s.id && fits(C.parts[p], body));
    const p = could.find(x => C.parts[x].set === "ranger") || could[0];
    if (p) worn[s.id] = p;
  }

  const pick = (list, k) => k && ok(list, k) && (!sure || fits(list[k], body)) ? k : "";
  const colors = {};
  for (const k in COLORS) colors[k] = isObj(r.colors) && HEX.test(r.colors[k] || "") ? r.colors[k].toLowerCase() : COLORS[k];

  const h = isObj(r.hold) ? r.hold : {}, two = k => k && has(C.items, k) && C.items[k].hands === 2;
  const hand = k => sure && has(C.items, k) && C.items[k].hands === 0 ? "" : pick(C.items, k);
  let right = hand(h.r), left = hand(h.l);
  if (two(left)) { right = right || left; left = ""; }
  if (two(right)) left = "";

  const pose = isObj(r.pose) ? r.pose : {};
  return {
    v: RECIPE_VERSION, body, shape,
    wear: slots.map(s => worn[s.id]).filter(Boolean).concat(Object.values(plates).sort()),
    hair: pick(C.hair, r.hair), beard: pick(C.beards, r.beard), brows: r.brows === 0 || r.brows === false ? 0 : 1, hat: pick(C.hats, r.hat),
    colors,
    hold: { r: right, l: left, out: h.out === 0 || h.out === false ? 0 : 1 },
    back: sure && has(C.items, r.back) && C.items[r.back].hands ? "" : pick(C.items, r.back),
    pose: { clip: typeof pose.clip === "string" && NAME.test(pose.clip) ? pose.clip : "Idle_Loop", at: clamp(pose.at, 0, 60, 0) },
    base: typeof r.base === "string" && (r.base === "" || NAME.test(r.base)) ? r.base : "stone",
    size: clamp(r.size, 0.25, 4, 1),
  };
}

/* part 1's recipes named what NOT to show, and the parts by older names; its
   cloth also came out half as bright as the colour asked for */
function upgrade(r) {
  const colors = Object.assign({}, isObj(r.colors) ? r.colors : {});
  for (const k of ["cloth1", "cloth2"]) if (HEX.test(colors[k] || "")) colors[k] = "#" + new THREE.Color(colors[k]).multiplyScalar(0.49).getHexString();
  const hide = new Set(Array.isArray(r.hide) ? r.hide : []);
  const parts = ["body", "arms", "legs", "feet", "hood", "pauldron", "bracers", "belts", "kneepads"];
  const item = k => k === "sword_bronze" ? "w_sword" : typeof k === "string" ? k : "";
  return {
    v: 2, body: "m", colors,
    wear: parts.filter(p => !hide.has("ranger_" + p) && !(p === "feet" && hide.has("ranger_boots"))).map(p => "ranger_" + p),
    hair: hide.has("hair_parted") ? "" : "parted", brows: hide.has("brows") ? 0 : 1,
    hold: { r: item(r.hand_r), l: item(r.hand_l), out: 1 },
    pose: { clip: r.clip, at: 0 },
  };
}

/* ------------------------------------------------------- what is in a kit */

const kits = new WeakMap(), libs = new WeakMap(), boxes = new WeakMap();

/* A loaded kit, taken apart once: its bones at rest, and its parts by name. */
function kitOf(model) {
  if (kits.has(model)) return kits.get(model);
  const kit = { parts: new Map(), rest: null, bones: [] };
  model.scene.updateMatrixWorld(true);
  model.scene.traverse(o => {
    if (!o.isSkinnedMesh) return;
    let n = o;
    while (n.parent && (!n.name || /^mesh_\d/.test(n.name))) n = n.parent;
    const s = o.skeleton, size = new THREE.Vector3(), M = new THREE.Matrix4();
    const piece = {
      geometry: o.geometry, material: o.material, skeleton: s,
      names: s.bones.map(b => b.name),
      /* our bones are never scaled, so a kit's scaled bones pass that on here */
      inverses: s.boneInverses.map((m, i) => M.makeScale(...s.bones[i].getWorldScale(size).toArray()).multiply(m).clone()),
      grid: gridOf(o),
    };
    if (!kit.parts.has(n.name)) kit.parts.set(n.name, []);
    kit.parts.get(n.name).push(piece);
    if (!kit.bones.length) kit.bones = s.bones;
  });
  if (kit.bones.length) kit.rest = readRest(kit.bones);
  kits.set(model, kit);
  return kit;
}

/* Several parts of one kit as one geometry, shared by everybody who wears just
   those, and thrown away when nobody does.  Give it back with dropJoined. */
function takeJoined(kit, key, pieces) {
  if (!kit.joined) kit.joined = new Map();
  let j = kit.joined.get(key);
  if (!j) {
    const names = Object.keys(pieces[0].piece.geometry.attributes).filter(n => pieces.every(p => p.piece.geometry.attributes[n]));
    const total = pieces.reduce((n, p) => n + p.piece.geometry.attributes.position.count, 0), geo = new THREE.BufferGeometry();
    for (const n of names) {
      const Kind = n === "color" ? Uint8Array : n === "skinIndex" ? Uint16Array : Float32Array, size = pieces[0].piece.geometry.attributes[n].itemSize;
      const to = new THREE.BufferAttribute(new Kind(total * size), size, n === "color");
      let at = 0;
      for (const p of pieces) {
        const from = p.piece.geometry.attributes[n];
        for (let i = 0; i < from.count; i++, at++) for (let c = 0; c < size; c++) to.setComponent(at, c, n === "color" && c === 3 ? 1 - Math.max(0, p.tuck) / TUCK_MOST : from.getComponent(i, c));
      }
      geo.setAttribute(n, to);
    }
    const index = [];
    let start = 0;
    for (const p of pieces) {
      const g = p.piece.geometry, count = g.attributes.position.count;
      for (let i = 0, n = g.index ? g.index.count : count; i < n; i++) index.push(start + (g.index ? g.index.getX(i) : i));
      start += count;
    }
    geo.setIndex(total > 65535 ? new THREE.Uint32BufferAttribute(index, 1) : new THREE.Uint16BufferAttribute(index, 1));
    kit.joined.set(key, j = { geometry: geo, uses: 0 });
  }
  j.uses++;
  return j.geometry;
}
function dropJoined(kit, key) {
  const j = kit.joined && kit.joined.get(key);
  if (j && --j.uses <= 0) { j.geometry.dispose(); kit.joined.delete(key); }
}

/* Armour: rigid pieces, each riding on one bone, some with a mirrored copy on
   the left.  They are drawn as a skin of their own with three places for each
   plate in the catalogue (right, left, and the same bone again but shaped like
   the belly, for the lower edge of a breastplate): so all of a figure's armour
   can be one mesh, and the body's shape widens it just as it widens the body
   underneath. */
const plated = new WeakMap(), plateKits = [];
function plateOf(model, id, body, cat, base) {
  const ids = Object.keys(cat.plates), at = ids.indexOf(id) * 3;
  if (!plated.has(model)) {
    const joined = joinStuff(model.scene);
    if (!joined) return null;
    const g = joined.geometry, n = g.attributes.position.count, both = cat.plates[id].mirror ? 2 : 1, index = [];
    const idx = g.index.array, geo = new THREE.BufferGeometry(), bone = new Uint16Array(n * both * 4), weight = new Float32Array(n * both * 4);
    for (const k in g.attributes) {
      const a = g.attributes[k], to = new a.array.constructor(a.array.length * both);
      for (let s = 0; s < both; s++) to.set(a.array, s * a.array.length);
      geo.setAttribute(k, new THREE.BufferAttribute(to, a.itemSize, a.normalized));
    }
    /* the left copy is turned inside out by its mirroring, so its triangles run the other way */
    for (let i = 0; i < idx.length; i += 3) index.push(idx[i], idx[i + 1], idx[i + 2]);
    if (both > 1) for (let i = 0; i < idx.length; i += 3) index.push(n + idx[i], n + idx[i + 2], n + idx[i + 1]);
    const belly = cat.plates[id].bone === "spine_03", y = g.attributes.position;
    let foot = 0;
    for (let i = 0; i < n; i++) foot = Math.min(foot, y.getY(i));
    for (let i = 0; i < n * both; i++) {
      const low = belly && foot < 0 ? THREE.MathUtils.smoothstep(y.getY(i) / foot, 0, 1) : 0;
      bone[i * 4] = at + (i < n ? 0 : 1); weight[i * 4] = 1 - low;
      bone[i * 4 + 1] = at + 2; weight[i * 4 + 1] = low;
    }
    geo.setAttribute("skinIndex", new THREE.BufferAttribute(bone, 4));
    geo.setAttribute("skinWeight", new THREE.BufferAttribute(weight, 4));
    geo.setIndex(new THREE.Uint16BufferAttribute(index, 1));
    plated.set(model, geo);
  }
  let kit = plateKits.find(k => k.cat === cat && k.base === base);
  if (!kit) {
    const names = [], shapes = [], inverses = [], p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    for (const k of ids) {
      const plate = cat.plates[k], left = plate.bone.replace(/_r$/, "_l");
      for (const [fit, bone, like] of [[plate.fit, plate.bone], [plate.left, left], [plate.fit, plate.bone, "belly"]]) {
        const f = fit && fit[body], M = new THREE.Matrix4();
        if (f) M.compose(p.fromArray(f.pos), q.fromArray(f.turn), s.fromArray(f.scale)).premultiply(new THREE.Matrix4().makeScale(...base.at[bone].size.toArray()));
        names.push(bone); shapes.push(like && bone === "spine_03" ? like : bone); inverses.push(M);
      }
    }
    plateKits.push(kit = { cat, base, names, shapes, inverses, skeleton: { uuid: "plates_" + body } });
  }
  return { geometry: plated.get(model), material: stuffMixed(), skeleton: kit.skeleton, names: kit.names, shapes: kit.shapes, inverses: kit.inverses, grid: null };
}
const PLATES = [{}, {}, {}];        /* joined armour, for each size */

/* the clips, and the skeleton they were made on */
function libraryOf(model) {
  if (!libs.has(model)) {
    const bones = [];
    model.scene.traverse(o => { if (o.isBone) bones.push(o); });
    libs.set(model, { clips: new Map(model.clips.map(c => [c.name, c])), rest: readRest(bones) });
  }
  return libs.get(model);
}

/* A thing to hold or to wear on the head, ready to be put in a scene.  Its
   stuffs are painted in one mesh; the empty markers in it (fx_flame and such)
   are kept, so callers still find them by name. */
const bodies = new WeakMap();
function thingOf(model, colors) {
  if (!bodies.has(model)) {
    const joined = joinStuff(model.scene);
    if (!joined) bodies.set(model, model.scene);
    else {
      const one = model.scene.clone(true), old = [];
      one.traverse(x => { if (x.isMesh) old.push(x); });
      /* a mesh that other things hang from stays, as an empty place */
      for (const x of old) if (!x.children.some(c => !old.includes(c))) x.removeFromParent();
        else { const g = new THREE.Group(); g.name = x.name; g.position.copy(x.position); g.quaternion.copy(x.quaternion); g.scale.copy(x.scale); x.parent.add(g); [...x.children].forEach(c => g.add(c)); x.removeFromParent(); }
      one.add(new THREE.Mesh(joined.geometry, stuffMixed()));
      bodies.set(model, one);
    }
  }
  return dress(bodies.get(model).clone(true), colors);
}

/* Takes something out of the scene for good.  The renderer keeps what it made
   for each mesh until it is told the mesh is done with; the geometry and the
   paint are shared and stay. */
function letGo(o) {
  o.removeFromParent();
  o.traverse(x => { if (x.isMesh) x.dispatchEvent({ type: "dispose" }); });
}

function boxOf(model) {
  if (!boxes.has(model)) boxes.set(model, new THREE.Box3().setFromObject(model.scene));
  return boxes.get(model);
}

/* --------------------------------------------------------- where things go */

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rx = a => new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), a);
const ry = a => new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), a);
/* a turn that sends a thing's +Y along y and its +Z as near to z as can be */
function aim(y, z) {
  const Y = y.clone().normalize(), X = Y.clone().cross(z).normalize(), Z = X.clone().cross(Y);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
}

/* The hands, in the hand bone's own space: along the fingers is +Y, the thumb
   is at +Z.  The haft lies across the palm, its edge to the knuckles. */
const GRIP = { pos: V(0, 0.085, 0.03), turn: rx(Math.PI / 2).multiply(ry(Math.PI)) };
/* A gun's barrel runs on from the forearm, its sights on the thumb's side.
   This is the turn from the grip above to that one. */
const GUNS = new Set(["pistol", "rifle", "crossbow"]);
const LEVEL = GRIP.turn.clone().invert().multiply(aim(V(0, 1, 0), V(0, 0, -1)));
/* The rest, in the body's space at rest (see shape.js), hung from a bone. */
const SPOTS = {
  back:  { bone: "spine_03", pos: V(0, 1.33, -0.15), turn: ry(Math.PI) },
  hip_l: { bone: "pelvis", pos: V(0.17, 1.0, 0.05), turn: aim(V(0.14, -0.79, -0.6), V(0, -0.6, 0.79)) },
  hip_r: { bone: "pelvis", pos: V(-0.17, 1.0, 0.05), turn: aim(V(-0.14, -0.79, -0.6), V(0, -0.6, 0.79)) },
  head:  { bone: "Head", pos: null, turn: new THREE.Quaternion() },
};
/* put away, these go on the back; the rest hang at the hip */
const ON_BACK = new Set(["greatsword", "greataxe", "spear", "staff", "scythe", "bow", "crossbow", "rifle", "shield"]);
/* A plate on the forearm that carries a shield is worn a quarter turn round the arm (round the bone's length, +Y), so that
   its boss points down past the elbow and not out through the board, which lies along the arm's outer side. */
const ROUND = { r: new THREE.Matrix4().makeRotationY(Math.PI / 2), l: new THREE.Matrix4().makeRotationY(-Math.PI / 2) };
/* how far each layer keeps under the ones over it, in metres (see materials.js) */
const TUCK = { skin: 0.03, legs: 0.02, arms: 0.01, torso: 0.007, feet: 0.004, head: 0.006, eyes: 0.006 };
const COOL = /staff|wand|orb|crystal|arcane/;

/* ----------------------------------------------------------- the figure */

export async function buildFigure(E, loader, recipe, o = {}) {
  const lod = o.lod, join = o.join ?? lod === 2;
  const [cat, clipsModel] = await Promise.all([loader.catalog(), loader.model("humanoid", 0), grainReady()]);
  known = cat;
  const lib = libraryOf(clipsModel);

  const root = new THREE.Group(), rig = new THREE.Group();
  root.name = "figure"; rig.name = "rig";
  root.add(rig);
  const mixer = new THREE.AnimationMixer(root);
  const bones = {}, rest = {}, sockets = {}, parts = {}, held = { r: null, l: null }, kept = { r: null, l: null };
  const colors = colorSet(COLORS), cool = Object.assign({}, colors, { glow: { value: new THREE.Color("#86c4ff") } });
  const ball = new THREE.Sphere(V(0, 0.95, 0), 1.5);   /* one rough bound for the whole figure */
  const skins = new Map();        /* kit model name -> { skeleton, names, inverses, used } */
  const worn = new Map();         /* part key -> SkinnedMesh */
  const things = {};              /* place (r, l, back, hat) -> { key, holder, info, model } */
  const fitted = new Map();       /* clip name -> { clip, fit } */
  let all = null, now = null, base = null, shaped = null, current = null, still = false, turn = 0, latest = null, gone = false;

  /* what a recipe needs from the loader: model name -> loaded model */
  const partAt = (body, id) => {
    const p = cat.parts[id];
    return p && { model: p.model || body + "_" + p.set, node: p.node || id };
  };
  const plan = r => {
    const at = cat.bodies[r.body].base, list = [["head", at], ["eyes", at]];
    const hat = r.hat && cat.hats[r.hat];
    /* some armour takes the place of a piece of clothing (which stays in the recipe) */
    const armour = r.wear.filter(p => has(cat.plates, p)), away = new Set(armour.flatMap(p => cat.plates[p].hides || []));
    /* belts with big buckles stand out further than a breastplate does */
    const chest = armour.some(p => cat.plates[p].slot === "chest");
    const clothes = r.wear.filter(p => has(cat.parts, p) && !away.has(p) && !(chest && cat.parts[p].slot === "belt"));
    const hood = clothes.find(p => cat.parts[p].slot === "hood");
    const covered = (hat && hat.hair === "hide") || (hood && cat.parts[hood].hair !== "keep");
    if (r.brows) list.push(["brows", at]);
    if (r.beard) list.push([cat.beards[r.beard].part || r.beard, at]);
    /* under a hat the hair is cropped short, so the back of the head is not
       bald; the longer styles would come through.  A hood covers it all. */
    const style = !r.hair ? "" : !covered ? r.hair : hat && cat.hair.buzzed && fits(cat.hair.buzzed, r.body) ? "buzzed" : "";
    if (style) list.push([cat.hair[style].part || "hair_" + style, at]);
    const bare = new Set();
    for (const id of clothes) {
      if (hat && id === hood) continue;             /* a hat takes the hood's place */
      const p = partAt(r.body, id), skin = cat.parts[id].skin;
      list.push([p.node, p.model, id]);
      /* patches of the body for where this part leaves it bare */
      for (const s of (skin && skin[r.body]) || []) bare.add(s);
    }
    for (const s of bare) list.push([s, at]);
    return {
      base: at, parts: list.map(([node, model, id]) => ({ node, model, id: id || node, key: model + "/" + node }))
        .concat(armour.map(id => ({ node: id, model: cat.plates[id].model || id, id, key: "plates/" + id, plate: true }))),
      things: { r: [r.hold.r, cat.items], l: [r.hold.l, cat.items], back: [r.back, cat.items], hat: [r.hat, cat.hats] },
    };
  };
  const modelOf = (id, list) => list[id].model || id;
  async function fetchAll(p) {
    const names = new Set([p.base, ...p.parts.map(x => x.model)]), models = {};
    for (const k in p.things) if (p.things[k][0]) names.add(modelOf(...p.things[k]));
    await Promise.all([...names].map(async n => {
      try { models[n] = await loader.model(n, lod); }
      catch (e) { if (n === p.base) throw e; console.warn("A part of the figure is missing: " + n); }
    }));
    return models;
  }

  function takeBones(kit) {
    base = kit.rest;
    for (const n of base.order) {
      if (!bones[n]) { bones[n] = new THREE.Bone(); bones[n].name = n; }
      const up = base.at[n].parent;
      (up ? bones[up] : rig).add(bones[n]);
    }
    /* bones first: a clip finds its bone before anything else of that name */
    if (bones.root) { rig.children.splice(rig.children.indexOf(bones.root), 1); rig.children.unshift(bones.root); }
    for (const n in SPOTS) if (!sockets[n] && bones[SPOTS[n].bone]) { sockets[n] = new THREE.Group(); sockets[n].name = "socket_" + n; bones[SPOTS[n].bone].add(sockets[n]); }
    for (const s of ["r", "l"]) for (const [n, b] of [["hand_" + s, "hand_" + s], ["arm_" + s, "lowerarm_" + s]]) if (!sockets[n] && bones[b]) { sockets[n] = new THREE.Group(); sockets[n].name = "socket_" + n; bones[b].add(sockets[n]); }
  }

  function skinFor(name, piece) {
    /* pieces of one kit share a skin; the key also tells two skins in one file apart */
    const key = name + "/" + piece.skeleton.uuid;
    if (!skins.has(key)) {
      const s = new THREE.Skeleton(piece.names.map(n => bones[n] || bones.root), piece.inverses.map(m => m.clone()));
      skins.set(key, { skeleton: s, names: piece.shapes || piece.names, inverses: piece.inverses, plates: name === "plates" });
      if (shaped) warpSkin(skins.get(key));
    }
    return skins.get(key);
  }
  function warpSkin(s) {
    s.names.forEach((n, i) => {
      const w = shaped.warp[n], to = s.skeleton.boneInverses[i], arm = s.plates && n.startsWith("lowerarm_") ? n.slice(-1) : "";
      if (arm && things[arm] && things[arm].info.kind === "shield") to.multiplyMatrices(ROUND[arm], s.inverses[i]);   /* see ROUND */
      else to.copy(s.inverses[i]);
      if (w) to.premultiply(w);
    });
  }

  function reshape(r, fresh) {
    shaped = shapeBody(base, r.shape);
    rig.scale.setScalar(shaped.scale * r.size);
    for (const n in shaped.rest) {
      const a = shaped.rest[n];
      if (!rest[n]) rest[n] = { pos: V(0, 0, 0), quat: new THREE.Quaternion() };
      rest[n].pos.copy(a.pos); rest[n].quat.copy(a.quat);
      bones[n].position.copy(a.pos);
      if (fresh) bones[n].quaternion.copy(a.quat);
    }
    skins.forEach(warpSkin);
    fitted.forEach(f => f.fit(shaped));
    /* a slighter body than the one the spots were measured on */
    const broad = Math.min(1, Math.abs(base.at.upperarm_l.p.x / lib.rest.at.upperarm_l.p.x)), slim = V(broad, 1, 0.35 + 0.65 * broad);
    for (const n in SPOTS) {
      const g = sockets[n], b = base.at[SPOTS[n].bone];
      if (!g) continue;
      /* Every body is posed by the clips' own turns, so things hang straight in
         those; a hat follows the head's own shape instead. */
      const own = lib.rest.at[SPOTS[n].bone], q = (n === "head" ? b : own).turn.clone().invert();
      if (SPOTS[n].pos) g.position.copy(SPOTS[n].pos).sub(own.p).multiply(slim).applyQuaternion(q);
      else g.position.set(0, 0, 0);
      if (shaped.warp[SPOTS[n].bone]) g.position.applyMatrix4(shaped.warp[SPOTS[n].bone]);
      g.quaternion.copy(q).multiply(SPOTS[n].turn);
    }
    if (sockets.head) sockets.head.scale.setScalar(shaped.head);
    for (const s of ["r", "l"]) {
      const h = sockets["hand_" + s], a = sockets["arm_" + s];
      if (h) { h.position.copy(GRIP.pos).multiplyScalar(shaped.hands); h.quaternion.copy(GRIP.turn); }
      if (a) {
        /* a shield's grip lies in the fist, where a hilt would, and its back along the outer side of the forearm, its top toward the thumb */
        const out = s === "r" ? 1 : -1, hand = shaped.rest["hand_" + s];
        a.position.copy(GRIP.pos).multiplyScalar(shaped.hands).applyQuaternion(hand.quat).add(hand.pos);
        a.position.x += 0.008 * out;
        a.quaternion.copy(aim(V(0, 0, 1), V(out, 0, 0)));
      }
    }
    F.scale = rig.scale.x; F.legs = shaped.legs * F.scale;
    F.height = (headY() + 0.235 * shaped.head) * F.scale;
    F.shapeVersion++;
    /* whatever is showing takes the new lengths at once */
    mixer.update(0);
  }
  function headY() {
    let y = 0;
    const p = V(0, 0, 0), chain = [];
    for (let n = "Head"; n; n = base.at[n].parent) chain.push(n);
    for (const n of chain) p.applyQuaternion(shaped.rest[n].quat).add(shaped.rest[n].pos);
    y = p.y;
    return y;
  }

  /* ---- things held, worn on the head or the back ---- */
  function putThings(p, models, r) {
    for (const k in p.things) {
      const [id, list] = p.things[k], old = things[k];
      const model = id && models[modelOf(id, list)], key = model ? id : "";
      if ((old ? old.key : "") !== key) {
        if (old) letGo(old.holder);
        delete things[k];
        if (model) {
          const holder = new THREE.Group();
          holder.name = id;
          holder.add(thingOf(model, COOL.test(id) ? cool : colors));
          things[k] = { key, holder, info: list[id], model };
        }
      }
    }
    if (shaped) skins.forEach(warpSkin);   /* a shield taken up or laid down turns the plate on that forearm (see ROUND) */
    place(r);
  }
  function place(r) {
    const out = r.hold.out;
    held.r = held.l = null;
    for (const k of ["r", "l"]) {
      const t = things[k];
      kept[k] = t && !out ? t.holder : null;
      if (!t) continue;
      const h = t.holder, kind = t.info.kind;
      /* a bow is held in the left hand; the right one draws it */
      const side = kind === "bow" && !things.l ? "l" : k;
      if (out) held[side] = h;
      h.position.set(0, 0, 0); h.quaternion.identity(); h.scale.setScalar(1);
      if (out) {
        sockets[(kind === "shield" ? "arm_" : "hand_") + side].add(h);
        if (GUNS.has(kind)) h.quaternion.copy(LEVEL);
        /* turned a little about its grip, so the thick end of a bracer stays behind the board */
        if (kind === "shield") h.quaternion.setFromAxisAngle(V(0, 1, 0), side === "l" ? -0.12 : 0.12);
      }
      else if (t.info.hands === 2 || ON_BACK.has(kind)) {
        sockets.back.add(h);
        const b = boxOf(t.model), mid = (b.min.y + b.max.y) / 2;
        if (kind === "shield") h.position.set(0, -0.02, 0.05 - Math.min(0, b.min.z));
        else {
          /* slung across: the end in the hand up over the right shoulder */
          const down = kind === "greatsword" || mid > 0.3;
          const dir = down ? V(-0.5, -0.86, 0) : V(0.42, 0.9, 0);
          h.quaternion.copy(aim(dir, V(0, 0, 1)));
          h.position.copy(dir).normalize().multiplyScalar(-mid).add(V(0, 0, 0.035 + (things.l && things.l.info.kind === "shield" ? -0.01 : 0)));
        }
      } else {
        (k === "r" ? sockets.hip_l : sockets.hip_r).add(h);
        /* claws and a coiled whip reach out over the knuckles: let that side hang down */
        if (kind === "claw" || kind === "whip") h.quaternion.copy(rx(-Math.PI / 2));
      }
    }
    /* a pack or quiver lies on the back, anything put away lies on that */
    const under = things.back ? boxOf(things.back.model).max.z : 0;
    if (things.back) sockets.back.add(things.back.holder);
    for (const k of ["r", "l"]) if (things[k] && things[k].holder.parent === sockets.back) things[k].holder.position.z += Math.max(0, under * 0.8);
    if (things.hat) {
      const t = things.hat, fit = t.info.fit && t.info.fit[r.body];
      sockets.head.add(t.holder);
      t.holder.position.fromArray((fit && fit.pos) || [0, 0, 0]);
      t.holder.scale.setScalar((fit && fit.scale) || 1);
    }
  }

  /* ---- everything is loaded: change over in one go ---- */
  function swap(p, models, r) {
    const newBody = !now || now.body !== r.body;
    if (newBody) takeBones(kitOf(models[p.base]));
    /* what to show: one mesh for each piece, or one for each material of a kit */
    const want = new Map();
    for (const x of p.parts) {
      if (x.plate) {
        const piece = models[x.model] && plateOf(models[x.model], x.id, r.body, cat, kitOf(models[p.base]).rest);
        const at = join ? "plates" : x.key;
        if (piece && !want.has(at)) want.set(at, { model: "plates", kit: PLATES[lod ?? 0] || PLATES[0], pieces: [] });
        if (piece) want.get(at).pieces.push({ piece, tuck: -0.036, id: x.id, node: r.body + x.key });
        continue;
      }
      const kit = models[x.model] && kitOf(models[x.model]), pieces = kit && kit.parts.get(x.node);
      if (!pieces) { if (kit) console.warn("The kit " + x.model + " has no part called " + x.node); continue; }
      const tuck = TUCK[cat.parts[x.id] ? cat.parts[x.id].slot : x.id.split("_")[0]] || 0;
      pieces.forEach((piece, i) => {
        const at = join ? x.model + "/" + piece.material.uuid + "/" + piece.skeleton.uuid : x.key + "/" + i;
        if (!want.has(at)) want.set(at, { model: x.model, kit, pieces: [] });
        want.get(at).pieces.push({ piece, tuck, id: x.id, node: x.key + "/" + i });
      });
    }
    const show = new Map();
    want.forEach(w => { w.pieces.sort((a, b) => a.node < b.node ? -1 : 1); show.set(w.pieces.map(q => q.node).join("+"), w); });
    worn.forEach((m, key) => { if (!show.has(key)) { letGo(m); m.bhDrop(); worn.delete(key); } });
    for (const n in parts) delete parts[n];
    show.forEach((w, key) => {
      if (!worn.has(key)) {
        const { piece, tuck } = w.pieces[0], one = w.pieces.length === 1;
        const m = new THREE.SkinnedMesh(one ? piece.geometry : takeJoined(w.kit, key, w.pieces), piece.material);
        m.bhDrop = one ? () => {} : () => dropJoined(w.kit, key);
        m.name = "part_" + w.pieces.map(q => q.id).join("+");
        m.bind(skinFor(w.model, piece).skeleton, new THREE.Matrix4());
        m.boundingSphere = ball;
        dressMesh(m, colors, piece.grid);
        /* the face is painted by its distance from the head's bone, which sits a little lower in the slim head */
        if (base.at.Head && w.pieces.some(q => q.id === "head")) m.bhHead = base.at.Head.p.clone().add(V(0, r.body === "f" ? 0.009 : 0, 0));
        m.bhTuck = one || tuck < 0 ? tuck : 0;
        if (w.pieces.every(q => q.id === "eyes" || q.id === "brows")) m.castShadow = false;   /* they lie on the head */
        rig.add(m);
        worn.set(key, m);
      }
      for (const q of w.pieces) if (!parts[q.id]) parts[q.id] = worn.get(key);
    });
    /* skins no part wears any more */
    const inUse = new Set();
    worn.forEach(m => inUse.add(m.skeleton));
    skins.forEach((s, key) => { if (!inUse.has(s.skeleton)) { s.skeleton.dispose(); skins.delete(key); } });
    if (newBody || JSON.stringify(now.shape) !== JSON.stringify(r.shape) || now.size !== r.size) reshape(r, newBody);
    putThings(p, models, r);
    now = F.recipe = r;
  }

  function startPose(r) {
    if (still) { F.pose(r.pose.clip, r.pose.at) || F.pose("Idle_Loop", 0); }
    else F.play(r.pose.clip) || F.play("Idle_Loop");
  }

  const clipNamed = name => {
    if (!lib.clips.has(name)) return null;
    if (!fitted.has(name)) {
      const f = fitClip(lib.clips.get(name), lib.rest);
      f.fit(shaped);
      fitted.set(name, f);
    }
    return fitted.get(name).clip;
  };

  const F = {
    root, rig, bones, rest, mixer, sockets, held, kept, parts, colors, recipe: null,
    scale: 1, legs: 1, height: 1.8, shapeVersion: 0,
    get clips() { return all || (all = [...lib.clips.keys()].map(clipNamed)); },
    clip: clipNamed,

    /* Change anything.  Colours, and the shape of the same body, change at
       once; the rest is loaded first and then changes over in one go.  When
       calls overlap the last one wins, and all of them end when it does. */
    apply(next) {
      const r = checkRecipe(next, cat), id = ++turn;
      F.setColors(r.colors);
      if (now && now.body === r.body && (JSON.stringify(now.shape) !== JSON.stringify(r.shape) || now.size !== r.size)) {
        reshape(r, false);
        now.shape = r.shape; now.size = r.size;
      }
      return latest = (async () => {
        const p = plan(r), models = await fetchAll(p);
        if (gone) return F;
        if (id !== turn) return latest;
        const was = now;
        swap(p, models, r);
        if (was && (was.pose.clip !== r.pose.clip || (still && was.pose.at !== r.pose.at))) startPose(r);
        else mixer.update(0);
        return F;
      })();
    },
    setColors(c) {
      for (const k in c) if (has(COLORS, k) && HEX.test(c[k] || "")) { colors[k].value.set(c[k]); if (F.recipe) F.recipe.colors[k] = c[k].toLowerCase(); }
    },
    /* draw or put away what the hands hold, at once (nothing to load) */
    setOut(out) { now.hold.out = out ? 1 : 0; place(now); },

    play(name, fade = 0.25) {
      const clip = clipNamed(name);
      if (!clip) return false;
      still = false;
      const act = mixer.clipAction(clip);
      act.paused = false;
      act.reset().fadeIn(fade).play();
      if (current && current !== act) current.fadeOut(fade);
      current = act;
      return true;
    },
    /* a still pose: one moment of a clip, for portraits and screenshots */
    pose(name, at = 0) {
      const clip = clipNamed(name);
      if (!clip) return false;
      still = true;
      mixer.stopAllAction();
      current = mixer.clipAction(clip);
      current.reset().play();
      current.time = Math.min(at, clip.duration);
      current.paused = true;
      mixer.update(0);
      follow();
      return true;
    },
    update(dt) { mixer.update(dt); follow(); },
    dispose() {
      gone = true;
      mixer.stopAllAction();
      mixer.uncacheRoot(root);
      for (const k in things) { letGo(things[k].holder); delete things[k]; }
      worn.forEach(m => { letGo(m); m.bhDrop(); });
      root.removeFromParent();
      skins.forEach(s => s.skeleton.dispose());
      held.r = held.l = kept.r = kept.l = null;
      skins.clear(); worn.clear(); rig.clear();
    },
  };
  /* the bound goes where the hips go (falls, rolls, dashes) */
  function follow() {
    const r = bones.root, p = bones.pelvis;
    if (r && p) ball.center.copy(p.position).applyQuaternion(r.quaternion).add(r.position);
  }

  await F.apply(recipe);
  F.play(now.pose.clip, 0) || F.play("Idle_Loop", 0);
  mixer.update(0);
  return F;
}
