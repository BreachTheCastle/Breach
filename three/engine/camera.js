/* The camera: orbit, zoom and pan with soft stops, and named views it can
   glide to.  The Forge and the map both use it. */

import * as THREE from "../vendor/three.webgpu.js";
import { OrbitControls } from "../vendor/addons/controls/OrbitControls.js";

export function createCamera(E, o = {}) {
  const c = new OrbitControls(E.camera, E.canvas);
  c.enableDamping = true; c.dampingFactor = 0.08;
  c.minDistance = o.min ?? 1.2; c.maxDistance = o.max ?? 12;
  c.minPolarAngle = 0.25; c.maxPolarAngle = o.floor ?? 1.52;   /* never under the floor */
  c.enablePan = o.pan ?? true;
  c.zoomToCursor = true;
  const views = {};
  let glide = null;
  const C = {
    controls: c, views,
    set(v) {
      E.camera.position.fromArray(v.from);
      c.target.fromArray(v.at);
      if (v.fov) { E.camera.fov = v.fov; E.camera.updateProjectionMatrix(); }
      c.update();
    },
    /* a view may give a different camera for an upright screen */
    pick(name) {
      const v = views[name];
      if (!v) return null;
      return v.tall && E.camera.aspect < 0.8 ? Object.assign({}, v, v.tall) : v;
    },
    go(name, seconds = 0.9) {
      const v = C.pick(name);
      if (!v) return;
      if (!seconds) { glide = null; return C.set(v); }
      glide = { t: 0, d: seconds, p0: E.camera.position.clone(), a0: c.target.clone(), p1: new THREE.Vector3().fromArray(v.from), a1: new THREE.Vector3().fromArray(v.at) };
    },
    update(dt) {
      if (glide) {
        glide.t = Math.min(1, glide.t + dt / glide.d);
        const k = glide.t * glide.t * (3 - 2 * glide.t);
        E.camera.position.lerpVectors(glide.p0, glide.p1, k);
        c.target.lerpVectors(glide.a0, glide.a1, k);
        if (glide.t >= 1) glide = null;
      }
      c.update();
      /* what the camera looks at stays sharp */
      if (E.u) E.u.focus.value = E.camera.position.distanceTo(c.target);
    },
    dispose() { c.dispose(); },
  };
  E.updaters.add(C.update);
  return C;
}
