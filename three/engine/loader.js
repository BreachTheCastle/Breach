/* Loads models: glTF (.glb) with meshopt-compressed meshes and KTX2 textures,
   in three sizes.  Files are kept in the browser's cache storage under their
   content hash, so a second visit loads nothing from the network. */

import * as THREE from "../vendor/three.webgpu.js";
import { GLTFLoader } from "../vendor/addons/loaders/GLTFLoader.js";
import { KTX2Loader } from "../vendor/addons/loaders/KTX2Loader.js";
import { MeshoptDecoder } from "../vendor/addons/libs/meshopt_decoder.module.js";

const HERE = new URL(".", import.meta.url);
const ASSETS = new URL("../assets/", HERE);
const CACHE = "bh3d-assets-1";

/* What there is to wear before (or without) three/assets/catalog.json: the one
   body from part 1 in its ranger's clothes.  A safety net, so a figure can
   always be drawn.  "model" and "node" say where a thing sits in the old files. */
const SLOTS = [["torso", "Top", 1], ["arms", "Arms and hands", 1], ["legs", "Legs", 1], ["feet", "Feet", 1],
  ["hood", "Hood"], ["shoulder", "Shoulders"], ["wrist", "Wrists"], ["belt", "Belts"], ["knee", "Knees"]];
const old = (slot, label, node) => ({ slot, set: "ranger", label, model: "human_m", node, bodies: ["m"] });
export const FALLBACK = {
  v: 1, fallback: true,
  bodies: { m: { label: "Broad", base: "human_m" } },
  slots: SLOTS.map(([id, label, need]) => need ? { id, label, need } : { id, label }),
  parts: {
    ranger_body: old("torso", "Ranger's coat", "ranger_body"), ranger_arms: old("arms", "Ranger's sleeves", "ranger_arms"),
    ranger_legs: old("legs", "Ranger's trousers", "ranger_legs"), ranger_feet: old("feet", "Ranger's boots", "ranger_boots"),
    ranger_hood: old("hood", "Ranger's hood", "ranger_hood"), ranger_pauldron: old("shoulder", "Shoulder plate", "ranger_pauldron"),
    ranger_bracers: old("wrist", "Bracers", "ranger_bracers"), ranger_belts: old("belt", "Belts", "ranger_belts"),
    ranger_kneepads: old("knee", "Knee guards", "ranger_kneepads"),
  },
  hair: { parted: { label: "Parted", bodies: ["m"] } },
  beards: {}, hats: {}, plates: {},
  items: { w_sword: { label: "Bronze sword", kind: "sword", hands: 1, model: "sword_bronze" } },
  kinds: { sword: "w_sword" },
};

export function createLoader(E) {
  const ktx2 = new KTX2Loader().setTranscoderPath(new URL("../vendor/addons/libs/basis/", HERE).href).detectSupport(E.renderer);
  const gltf = new GLTFLoader().setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder);
  let manifest = null, catalog = null;
  const got = new Map();
  const state = { total: 0, done: 0, onProgress: null };
  const tell = () => state.onProgress && state.onProgress(state.total ? state.done / state.total : 0);

  async function bytes(file) {
    const url = new URL(file.path, ASSETS).href + "?" + file.hash;
    state.total += file.bytes; tell();
    let res = null, store = null;
    try { store = await caches.open(CACHE); res = await store.match(url); } catch (e) { /* no cache storage: fetch as usual */ }
    if (!res) {
      res = await fetch(url);
      if (!res.ok) throw new Error("Could not load " + file.path);
      if (store) store.put(url, res.clone()).catch(() => {});
    }
    const buf = await res.arrayBuffer();
    state.done += file.bytes; tell();
    return buf;
  }

  const L = {
    state,
    async manifest() {
      if (!manifest) manifest = await (await fetch(new URL("assets.json", ASSETS), { cache: "no-cache" })).json();
      return manifest;
    },
    /* What bodies, clothes, hair, hats and things there are.  Always gives a
       whole catalogue: the built-in one when the file is missing or names
       bodies whose models are not there. */
    catalog() {
      return catalog || (catalog = (async () => {
        let c = null;
        const models = (await L.manifest()).models;
        try {
          const res = await fetch(new URL("catalog.json", ASSETS), { cache: "no-cache" });
          if (res.ok) c = await res.json();
        } catch (e) { /* no catalogue: the built-in one serves */ }
        if (!c || !c.bodies || !c.parts) return FALLBACK;
        const bodies = {};
        for (const b in c.bodies) if (models[c.bodies[b].base]) bodies[b] = c.bodies[b];
        if (!Object.keys(bodies).length) return FALLBACK;
        const all = Object.assign({ hair: {}, beards: {}, hats: {}, items: {}, kinds: {}, plates: {}, slots: FALLBACK.slots }, c, { bodies });
        /* until the arming sword is made, the bronze one stands in for it */
        if (!all.items.w_sword && models.sword_bronze) { all.items = Object.assign({}, FALLBACK.items, all.items); all.kinds = Object.assign({}, FALLBACK.kinds, all.kinds); }
        return all;
      })());
    },
    /* name: a model in assets.json.  lod: 0 large, 1 medium, 2 small; left out,
       the quality step decides. */
    async model(name, lod) {
      const m = (await L.manifest()).models[name];
      if (!m) throw new Error("No model called " + name);
      const i = Math.min(m.files.length - 1, lod ?? E.quality.lod);
      const key = name + ":" + i;
      if (!got.has(key)) {
        got.set(key, bytes(m.files[i]).then(buf => new Promise((ok, no) => gltf.parse(buf, ASSETS.href, ok, no))).then(g => ({ scene: g.scene, clips: g.animations, info: m })));
      }
      return got.get(key);
    },
    /* drops old versions of files from the cache */
    async tidy() {
      try {
        const m = await L.manifest(), keep = new Set();
        Object.values(m.models).forEach(x => x.files.forEach(f => keep.add(new URL(f.path, ASSETS).href + "?" + f.hash)));
        const store = await caches.open(CACHE);
        for (const req of await store.keys()) if (!keep.has(req.url)) store.delete(req);
      } catch (e) { /* nothing to tidy */ }
    },
    dispose() { ktx2.dispose(); },
  };
  return L;
}

export { THREE };
