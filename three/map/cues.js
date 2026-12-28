/* Between what happens on the map (figs.js) and what flies, burns and glows
   (fx.js).  figs.js says when a hand lets go, when a blow lands and when a move
   begins; this file finds the places (the string, the muzzle, the tip of the
   blade, the chest of the target) and asks fx.js for the picture.

     launch({ e, from, to })   the moment it counts.  Gives back the seconds until it arrives
     land({ e, on })           it reaches one of them
     act({ kind, e, on, hit, time })   any move begins
     heal({ on }), step(dt)    step gives back true while something is still to be seen

   Without fx.js, or when it fails, nothing is drawn and nothing else changes. */

import * as THREE from "../vendor/three.webgpu.js";

const FAR = /^(bow|crossbow|pistol|rifle|wand|thrown)$/, LIGHT = { bright: 1, dim: 0.6, dark: 0.35 };

export async function createCues(boot, inside) {
  const { createFx } = await import("./fx.js");
  const box = new THREE.Box3(), size = new THREE.Vector3(), swings = [];
  let fx = null, scene = null, clock = 0;
  function get() {
    if (!boot.scene) return null;
    if (fx && scene === boot.scene) return fx;
    if (fx) fx.dispose();
    scene = boot.scene;
    fx = createFx(scene, { step: 1, lamps: window.BHLOOK && BHLOOK.spell ? 0 : 2,      /* the look has its own lights for spells */ ground: (x, z) => { const C = inside.C, w = C && C.A && C.A.w; return w && C.onGround ? C.onGround(x * w, z * w, 0, 0).y : 0; }, shade: () => LIGHT[inside.C && inside.C.m.light] || 0.8 });
    return fx;
  }

  /* ---------- places ---------- */
  const at = o => { o.updateWorldMatrix(true, false); return new THREE.Vector3().setFromMatrixPosition(o.matrixWorld); };
  const foot = P => P.world ? new THREE.Vector3(P.world.x, P.world.y, P.world.z) : P.x && P.x.p ? new THREE.Vector3(P.x.p.x, P.x.p.y, P.x.p.z) : null;
  function chest(P) {
    if (P.F && P.F.bones.spine_03) return at(P.F.bones.spine_03);
    const p = foot(P);
    if (p) p.y += 0.6 * Math.min(1.6, P.x.tall || 1);
    return p;
  }
  const held = (P, h) => P.F && P.F.held && P.F.held[h] || null;
  const mark = (o, n) => { let m = null; if (o) o.traverse(c => { if (c.name === n) m = c; }); return m; };
  function hand(P, h, ...names) {
    if (!P.F) return chest(P);
    for (const k of [h, h === "l" ? "r" : "l"]) for (const n of names) { const m = mark(held(P, k), n); if (m) return at(m); }
    const b = P.F.bones["hand_" + h];
    return b ? at(b) : chest(P);
  }
  /* the end of a blade that is farthest from the hand, once for each thing held */
  function tipOf(o) {
    if (o.userData.tip) return o.userData.tip;
    const back = new THREE.Matrix4(), b = new THREE.Box3();
    o.updateWorldMatrix(true, true); back.copy(o.matrixWorld).invert();
    o.traverse(m => { if (m.isMesh) { m.geometry.boundingBox || m.geometry.computeBoundingBox(); box.copy(m.geometry.boundingBox).applyMatrix4(new THREE.Matrix4().multiplyMatrices(back, m.matrixWorld)); b.union(box); } });
    if (b.isEmpty()) return null;
    b.getSize(size); b.getCenter(box.min);
    const k = size.x > size.y && size.x > size.z ? "x" : size.y > size.z ? "y" : "z", tip = box.min.clone();
    tip[k] = Math.abs(b.max[k]) > Math.abs(b.min[k]) ? b.max[k] : b.min[k];
    return o.userData.tip = tip;
  }

  const missed = e => e.res === "miss";
  return {
    get fx() { return fx; },
    launch({ e, from, to }) {
      const F = get(), T = to[0];
      if (!F) return undefined;
      const h = e.hand === "l" ? "l" : "r", goal = T ? chest(T) : null, k = e.w && e.w.k || "";
      if (e.k === "cast") {
        const q = { anim: e.anim || "hurl", el: e.el || "force", from: hand(from, h, "fx_glow"), to: goal, hit: !missed(e) };
        if (to.length > 1 && /^(hurl|beam|touch)$/.test(q.anim)) { const all = to.map(P => F.cast({ ...q, to: chest(P) }).land); return Math.min(...all); }
        if (/^(burst|wave|ward|summon)$/.test(q.anim) && to.length) q.area = Math.max(1.2, ...to.map(P => { const p = chest(P); return p && goal ? p.distanceTo(goal) + 0.7 : 0; }));
        return F.cast(q).land;
      }
      const thrown = e.anim === "throw" || k === "thrown";
      if (e.anim !== "shoot" && !thrown) return undefined;
      const n = String(e.w && e.w.n || "");
      return F.shot({ kind: thrown ? "thrown" : FAR.test(k) ? k : "bow", what: /axe|hatchet/i.test(n) || k === "axe" ? "axe" : /spear|javelin/i.test(n) || k === "spear" ? "spear" : "knife", el: e.el || "", from: hand(from, h, "fx_nock", "fx_muzzle", "fx_glow"), to: goal, hit: !missed(e) }).land;
    },
    land({ e, on }) {
      const F = get();
      if (!F || e.k !== "attack" || missed(e) || /^(shoot|throw)$/.test(e.anim || "")) return;
      const P = inside.person && e.who ? inside.find(e.who) : null;
      F.impact({ at: chest(on), from: P ? chest(P) : null, el: e.el || "", kind: e.w && e.w.k || "fist", crit: e.res === "crit" });
    },
    act({ kind, e, on, hit, time }) {
      const F = get();
      if (!F || !on.F) return;
      if (kind === "cast") F.glow({ who: on.F, el: e.el || "force", hand: e.hand, time: Math.max(0.3, hit) });
      else if (kind === "attack" && !/^(shoot|throw|bash|punch|kick)$/.test(e.anim || "")) for (const h of e.hand === "both" ? ["r", "l"] : [e.hand === "l" ? "l" : "r"]) { const o = held(on, h); if (o) swings.push({ P: on, o, from: clock + hit - 0.16, till: clock + hit + 0.12, el: e.el || "", s: null }); }
      else if (kind === "fall" || kind === "off" || kind === "jump") swings.push({ P: on, dust: true, from: clock + (kind === "fall" ? time * 0.6 : time * 0.7), till: Infinity });
    },
    heal({ on }) { const F = get(); if (F) F.heal({ at: foot(on) }); },
    step(dt) {
      clock += dt;
      const F = get();
      if (!F) return false;
      for (let i = swings.length - 1; i >= 0; i--) {
        const w = swings[i];
        if (!w.P.F || clock > w.till) { swings.splice(i, 1); continue; }
        if (clock < w.from) continue;
        if (w.dust) { F.dust({ at: foot(w.P) }); swings.splice(i, 1); continue; }
        const tip = tipOf(w.o);
        if (!tip) { swings.splice(i, 1); continue; }
        w.o.updateWorldMatrix(true, false);
        const p = tip.clone().applyMatrix4(w.o.matrixWorld), g = new THREE.Vector3().setFromMatrixPosition(w.o.matrixWorld);
        if (w.s) w.s.add([g, p]); else w.s = F.swing({ points: [[g, p]], el: w.el, live: 1 });
      }
      F.update(dt);
      return F.busy > 0 || swings.length > 0;
    },
  };
}
