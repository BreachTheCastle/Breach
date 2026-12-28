/* The air: haze that light travels through, and dust that drifts in it.

   The haze is a ray-marched volume.  Lights put on its layer scatter in it
   and their shadows cut shafts through it, so a figure in front of a torch
   throws a dark wedge into the air.  It is drawn at reduced size, jittered
   and blurred (post.js), which keeps it smooth and cheap. */

import * as THREE from "../vendor/three.webgpu.js";
import { Fn, texture3D, uniform, vec3, vec4, float, time, screenCoordinate, interleavedGradientNoise, instanceIndex, hash, positionLocal, uv, smoothstep, mix, fract, sin, cos, cameraPosition, frameId } from "../vendor/three.tsl.js";
import { ImprovedNoise } from "../vendor/addons/math/ImprovedNoise.js";

export const HAZE_LAYER = 10;

function noiseTexture(size = 48) {
  /* tiles: built from noise sampled on a torus, so drifting never shows a seam */
  const data = new Uint8Array(size * size * size), n = new ImprovedNoise();
  let i = 0;
  const f = 3;
  for (let z = 0; z < size; z++) for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const a = x / size, b = y / size, c = z / size;
    let v = 0;
    for (let dx = 0; dx < 2; dx++) for (let dy = 0; dy < 2; dy++) for (let dz = 0; dz < 2; dz++) {
      const w = (dx ? a : 1 - a) * (dy ? b : 1 - b) * (dz ? c : 1 - c);
      v += w * n.noise((a - dx) * f, (b - dy) * f, (c - dz) * f);
    }
    data[i++] = Math.max(0, Math.min(255, 128 + 190 * v));
  }
  const t = new THREE.Data3DTexture(data, size, size, size);
  t.format = THREE.RedFormat;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}

/* box: { size:[x,y,z], center:[x,y,z] }.  Lights that should shine in the
   haze are added with air.lit(light). */
export function createAir(E, o = {}) {
  const size = o.size || [8, 5, 8], center = o.center || [0, size[1] / 2 - 0.2, 0];
  const noise = noiseTexture();
  const u = {
    density: uniform(o.density ?? 0.11), drift: uniform(o.drift ?? 0.035), floor: uniform(o.floor ?? 0.35),
    dustColor: uniform(new THREE.Color(o.dustColor ?? "#ffd9a8")),
    lamp: uniform(new THREE.Vector3(0, 1.6, 0)), lampColor: uniform(new THREE.Color("#ff9b47")), lampPower: uniform(1),
  };

  const mat = new THREE.VolumeNodeMaterial();
  mat.fog = false;
  mat.steps = E.quality.volSteps || 12;
  /* a different start along each ray, changing every frame, hides the steps */
  mat.offsetNode = interleavedGradientNoise(screenCoordinate.add(float(frameId).mod(8).mul(5.59)));
  mat.scatteringNode = Fn(({ positionRay }) => {
    const move = vec3(time.mul(u.drift), time.mul(u.drift).mul(0.35), time.mul(u.drift).mul(-0.6));
    const a = texture3D(noise, positionRay.mul(0.16).add(move), 0).r;
    const b = texture3D(noise, positionRay.mul(0.47).sub(move.mul(1.7)), 0).r;
    const wisps = a.mul(1.3).mul(b.add(0.35));
    /* thicker near the ground */
    const low = smoothstep(2.6, 0.0, positionRay.y).mul(u.floor).add(1.0 - 0.35);
    return u.density.mul(wisps).mul(low);
  });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), mat);
  mesh.position.set(center[0], center[1], center[2]);
  mesh.receiveShadow = true;
  mesh.layers.disableAll();
  mesh.layers.enable(HAZE_LAYER);
  mesh.name = "haze";
  mesh.passLayers = new THREE.Layers();
  mesh.passLayers.disableAll();
  mesh.passLayers.enable(HAZE_LAYER);
  E.scene.add(mesh);
  E.volume = mesh;

  /* dust: small motes, each on its own slow loop, lit by the nearest lamp */
  const half = vec3(size[0] / 2, size[1] / 2, size[2] / 2);
  const dm = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const id = float(instanceIndex);
  const seed = vec3(hash(id), hash(id.add(31.7)), hash(id.add(77.3)));
  const t = time.mul(0.02).add(seed.x.mul(40));
  const sway = vec3(sin(t.mul(3.1).add(seed.y.mul(6.28))), sin(t.mul(2.3).add(seed.z.mul(6.28))).mul(0.6), cos(t.mul(2.7).add(seed.x.mul(6.28)))).mul(0.22);
  const rise = vec3(0, fract(seed.y.add(time.mul(0.006).mul(seed.z.add(0.5)))), 0);
  const where = vec3(seed.x, 0, seed.z).add(rise).sub(0.5).mul(half.mul(2)).mul(vec3(0.78, 0.9, 0.78)).add(sway).add(vec3(center[0], center[1], center[2]));
  dm.positionNode = where;
  dm.scaleNode = mix(float(0.004), float(0.011), hash(id.add(5.1)));
  const d = where.sub(u.lamp).length();
  const lampLight = u.lampColor.mul(u.lampPower).div(d.mul(d).mul(1.4).add(0.35));
  const twinkle = sin(time.mul(mix(float(0.7), float(2.2), seed.z)).add(seed.x.mul(50))).mul(0.5).add(0.5);
  const round = smoothstep(0.5, 0.12, uv().sub(0.5).length());
  dm.colorNode = u.dustColor.mul(0.05).add(lampLight.mul(0.5)).mul(mix(float(0.35), float(1), twinkle));
  dm.opacityNode = round.mul(0.9);
  let dust = null;
  const makeDust = () => {
    if (dust) { E.scene.remove(dust); dust.geometry.dispose(); dust = null; }
    if (!E.fx.dust || matchMedia("(prefers-reduced-motion: reduce)").matches && !o.motion) return;
    dust = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), dm, E.quality.dust);
    dust.frustumCulled = false;
    dust.name = "dust";
    E.scene.add(dust);
  };
  makeDust();
  E.onQuality.add(makeDust);

  return {
    mesh, u,
    /* this light shines in the haze, and its shadows cut through it */
    lit(light) { light.layers.enable(HAZE_LAYER); return light; },
    lamp(pos, color, power = 1) { u.lamp.value.copy(pos); u.lampColor.value.set(color); u.lampPower.value = power; },
    refresh: makeDust,
  };
}
