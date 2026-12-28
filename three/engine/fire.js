/* Fire: a flame that is drawn, not a picture of one; the light it throws,
   which wavers the way firelight does; and sparks that rise from it. */

import * as THREE from "../vendor/three.webgpu.js";
import { uv, time, uniform, vec3, float, mix, smoothstep, mx_noise_float, instanceIndex, hash, fract, sin } from "../vendor/three.tsl.js";

/* o: { size, color, power, shadow }.  Returns { group, light, update }.
   Add group where the flame sits; call E.updaters.add(fire.update). */
export function createFire(E, o = {}) {
  const size = o.size ?? 1;
  const group = new THREE.Group();
  group.name = "fire";
  const seed = Math.random() * 100;

  const flame = k => {
    const m = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const p = uv(), t = time.mul(1.0).add(seed + k * 7.3);
    const y = p.y;
    const n1 = mx_noise_float(vec3(p.x.mul(3.2), y.mul(2.4).sub(t.mul(1.9)), t.mul(0.5)));
    const n2 = mx_noise_float(vec3(p.x.mul(7.5).add(4), y.mul(5.5).sub(t.mul(3.4)), t.mul(0.9)));
    const x = p.x.sub(0.5).mul(2).add(n1.mul(0.42).mul(y)).add(n2.mul(0.14).mul(y));
    const width = mix(float(0.8), float(0.08), y.pow(1.1)).mul(smoothstep(0.0, 0.16, y).mul(0.55).add(0.45));
    const d = x.abs().div(width);
    const body = smoothstep(1.0, 0.25, d).mul(smoothstep(0.0, 0.05, y)).mul(smoothstep(1.0, 0.5, y.add(n1.mul(0.22))));
    const core = smoothstep(0.75, 0.0, d).mul(smoothstep(0.75, 0.05, y));
    const c = mix(vec3(0.9, 0.1, 0.01), vec3(1.0, 0.42, 0.06), body);
    const hot = mix(c, vec3(1.0, 0.66, 0.22), core.mul(core));
    m.colorNode = vec3(0);
    m.emissiveNode = hot.mul(body).mul(k ? 1.8 : 2.8);
    m.opacityNode = body;
    m.roughness = 1; m.metalness = 0;
    const g = new THREE.PlaneGeometry(0.34 * size, 0.5 * size);
    g.translate(0, 0.25 * size - 0.1 * size, 0);
    const mesh = new THREE.Mesh(g, m);
    mesh.renderOrder = 5;
    return mesh;
  };
  const a = flame(0), b = flame(1);
  b.scale.set(0.75, 0.82, 1);
  group.add(a, b);

  /* sparks */
  const sm = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const id = float(instanceIndex);
  const life = fract(time.mul(mix(float(0.22), float(0.5), hash(id))).add(hash(id.add(3.3))));
  const turn = hash(id.add(9.1)).mul(6.283);
  const out = life.mul(0.16).mul(size).add(sin(time.mul(2.2).add(id)).mul(0.03).mul(life));
  sm.positionNode = vec3(sin(turn).mul(out), life.mul(0.9).mul(size).add(0.12 * size), sin(turn.add(1.57)).mul(out));
  sm.scaleNode = mix(float(0.012), float(0.004), life).mul(size);
  sm.colorNode = mix(vec3(1.0, 0.62, 0.2), vec3(1.0, 0.2, 0.03), life).mul(smoothstep(1.0, 0.6, life)).mul(4);
  sm.opacityNode = smoothstep(0.5, 0.1, uv().sub(0.5).length()).mul(smoothstep(0.0, 0.06, life));
  const sparks = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), sm, o.sparks ?? 14);
  sparks.frustumCulled = false;
  group.add(sparks);

  const light = new THREE.PointLight(o.color ?? "#ffb070", o.power ?? 14, o.reach ?? 14, 2);
  light.position.set(0, 0.2 * size, 0.06 * size);
  light.shadow.bias = -0.004;
  light.shadow.normalBias = 0.03;
  light.shadow.radius = 9;
  light.shadow.camera.near = 0.08;
  light.shadow.camera.far = o.reach ?? 14;
  group.add(light);
  const power = light.intensity, home = light.position.clone();
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const tmp = new THREE.Vector3(), quat = new THREE.Quaternion(), eul = new THREE.Euler();

  return {
    group, light,
    update(dt, t) {
      /* cylindrical billboards: the flame turns to face the camera */
      group.getWorldPosition(tmp);
      const ang = Math.atan2(E.camera.position.x - tmp.x, E.camera.position.z - tmp.z) - eul.setFromQuaternion(group.getWorldQuaternion(quat), 'YXZ').y;
      a.rotation.y = ang; b.rotation.y = ang + 1.1;
      if (still || o.steady) return;
      const s = t * 1.0 + seed;
      const f = 0.5 * Math.sin(s * 9.1) + 0.3 * Math.sin(s * 15.7 + 1.3) + 0.2 * Math.sin(s * 23.3 + 4.1);
      light.intensity = power * (1 + 0.09 * f);
      light.position.set(home.x + 0.012 * Math.sin(s * 7.3), home.y + 0.012 * Math.sin(s * 11.1), home.z + 0.012 * Math.cos(s * 8.7));
    },
  };
}
