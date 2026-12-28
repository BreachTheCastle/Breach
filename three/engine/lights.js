/* Light the painter's way: one clear main light, a cool light from behind to
   draw the outline, and darks that are a colour, never black or grey. */

import * as THREE from "../vendor/three.webgpu.js";
import { screenUV, vec3, mix, smoothstep, uniform, mx_noise_float, float, fog, rangeFogFactor } from "../vendor/three.tsl.js";

/* The surroundings a shiny thing reflects.  Made here from a few coloured
   panels instead of a downloaded photograph: a night-blue room with one warm
   window and a cool one. */
export function makeEnvironment(E, o = {}) {
  const s = new THREE.Scene();
  const wall = new THREE.Mesh(new THREE.SphereGeometry(20, 24, 12), new THREE.MeshBasicMaterial({ color: o.room ?? "#0b1226", side: THREE.BackSide }));
  s.add(wall);
  const panel = (color, power, pos, size) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size[0], size[1]), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
    m.position.fromArray(pos);
    m.lookAt(0, 1, 0);
    s.add(m);
  };
  panel(o.warm ?? "#ff9a4a", 5, o.warmAt ?? [-6, 2.5, 3], [5, 6]);
  panel(o.cool ?? "#5f86d8", 3.2, o.coolAt ?? [6, 7, -7], [9, 7]);
  panel("#26345e", 1.6, [0, 12, 0], [22, 22]);
  panel("#1a1420", 1, [0, -6, 0], [22, 22]);
  const pm = new THREE.PMREMGenerator(E.renderer);
  const rt = pm.fromScene(s, 0.06);
  E.scene.environment = rt.texture;
  E.scene.environmentIntensity = o.power ?? 0.5;
  pm.dispose();
  s.traverse(x => { if (x.isMesh) { x.geometry.dispose(); x.material.dispose(); } });
  return rt.texture;
}

/* A dark navy backdrop that is painted, not flat: lighter low down, with slow
   mottling like a washed canvas. */
export function navyBackdrop(E, o = {}) {
  const top = uniform(new THREE.Color(o.top ?? "#050914")), low = uniform(new THREE.Color(o.low ?? "#131d3d"));
  const y = screenUV.y;
  const wash = mx_noise_float(vec3(screenUV.x.mul(2.2), y.mul(2.6), float(3.7))).mul(0.5).add(0.5);
  const glow = smoothstep(0.95, 0.1, screenUV.sub(vec3(0.5, 0.58, 0).xy).length());
  const paint = mix(top, low, smoothstep(0.1, 0.9, y.oneMinus().mul(0.55).add(glow.mul(0.45)))).mul(mix(float(0.86), float(1.12), wash));
  /* a painted dome, not scene.background: the haze pass must see nothing behind it */
  const dome = new THREE.Mesh(new THREE.SphereGeometry(90, 24, 12), new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false }));
  dome.material.colorNode = paint;
  dome.name = "backdrop";
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  E.scene.add(dome);
  E.scene.background = null;
  /* far things fade into the very same paint, so the ground has no edge */
  E.scene.fogNode = fog(paint, rangeFogFactor(o.near ?? 3.5, o.far ?? 10));
}

/* A cool light from behind and above: it outlines the figure against the dark. */
export function rimLight(E, o = {}) {
  const l = new THREE.DirectionalLight(o.color ?? "#7fa6ff", o.power ?? 2.4);
  l.position.fromArray(o.from ?? [3.5, 6, -5]);
  l.target.position.fromArray(o.at ?? [0, 1, 0]);
  const c = l.shadow.camera;
  c.left = c.bottom = -(o.span ?? 3); c.right = c.top = o.span ?? 3; c.near = 0.5; c.far = 20;
  l.shadow.bias = -0.0008; l.shadow.normalBias = 0.03; l.shadow.radius = 4;
  E.scene.add(l, l.target);
  return l;
}

/* The fill: sky above, bounce below.  Keeps the darks a deep blue. */
export function fillLight(E, o = {}) {
  const l = new THREE.HemisphereLight(o.sky ?? "#3b55a8", o.ground ?? "#2a1a18", o.power ?? 0.55);
  E.scene.add(l);
  return l;
}
