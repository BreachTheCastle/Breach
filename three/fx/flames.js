/* Fire with a body: many soft puffs that face the camera, each playing a moving
   picture of burning gas (fire.png, made by make_fire.py), drawn in one go.

   A puff both shines and hides what is behind it, so a hundred of them add up to
   a ball with a white-hot middle and smoke in front of flame, not to a bright
   smear.  For that they are drawn from the farthest to the nearest (sort()).
   The colours come from how hot a place is: deep red, orange, yellow, near white.

   A puff is made with S.add({ fire: "boom" | "tongue" | "burnt", ... }) of
   particles.js and moves like every other sprite.  What it reads besides:
     heat   how hot, or [first, last]: 1 a flame, 3 and more the heart of a blast
     hide   how much of its soot is there, 0 to 1
     fr     [first, last] picture of the 64: a boom is a flash at 0, open flame at
            10, breaks up at 25, is smoke from 36 on.  A tongue runs round and round
     fps    pictures a second of a tongue (40)
     soot   the colour of its smoke
     warm   how much the fire around it colours that smoke, 0 to 1, fading with its life
     rough  how far fine whirls tear it (1)
     mid    [x, y, z], wide: the middle and the reach of a burst; a puff on the eye's side of it is thinner, by veil (0.9)
     near   metres over which it thins out in front of a body (a third of its height)
     cool   seconds until it has gone cold, in place of the last heat
   "burnt" lies on the ground: a dark scorch whose cracks glow as long as there is heat. */

import * as THREE from "../vendor/three.webgpu.js";
import {
  attribute, texture, uniform, vec2, vec3, vec4, float, mix, select, cross, normalize, smoothstep, cos, sin, fract, floor, mod, uv, varying, mrt, max, min,
  viewportDepthTexture, perspectiveDepthToViewZ, cameraNear, cameraFar, positionView, step,
  cameraPosition, cameraWorldMatrix, modelWorldMatrixInverse, positionGeometry,
} from "../vendor/three.tsl.js";

export const KIND = { boom: 0, tongue: 1, burnt: 2 };
const MOST = 420, WIDE = 24;

let sheet = null;
function pictures() {
  if (sheet) return sheet;
  sheet = new THREE.TextureLoader().load(new URL("./fire.png", import.meta.url).href, () => { sheet.ok = true; }, undefined, () => { sheet.ok = true; console.warn("The pictures of fire could not be loaded."); });
  sheet.colorSpace = THREE.NoColorSpace;
  sheet.generateMipmaps = true;
  sheet.minFilter = THREE.LinearMipmapLinearFilter; sheet.magFilter = THREE.LinearFilter;
  return sheet;
}

/* fine whirls: two independent soft noises that repeat at the edges */
let grain = null;
function whirls() {
  if (grain) return grain;
  const n = 128, d = new Uint8Array(n * n * 4), rnd = i => { let t = Math.imul(i ^ i >>> 15, 0x2c1b3c6d); t = Math.imul(t ^ t >>> 12, 0x297a2d39); return ((t ^ t >>> 15) >>> 0) / 4294967296; };
  const soft = (x, y, c, s) => { const u = x / n * c, v = y / n * c, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g), k = (p, q) => rnd((p % c) + (q % c) * 97 + s * 7919 + 1); return (k(i, j) * (1 - a) + k(i + 1, j) * a) * (1 - b) + (k(i, j + 1) * (1 - a) + k(i + 1, j + 1) * a) * b; };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let c = 0; c < 4; c++) { let v = 0, a = 0.5; for (let o = 0; o < 4; o++, a *= 0.55) v += (soft(x, y, 6 << o, c * 5 + o) - 0.5) * a; d[(y * n + x) * 4 + c] = Math.max(0, Math.min(255, 128 + v * 250)); }
  grain = new THREE.DataTexture(d, n, n); grain.wrapS = grain.wrapT = THREE.RepeatWrapping; grain.magFilter = THREE.LinearFilter; grain.minFilter = THREE.LinearMipmapLinearFilter; grain.generateMipmaps = true; grain.needsUpdate = true;
  return grain;
}

export function flamesLoaded() { return !!(sheet && sheet.ok); }

export class Flames {
  /* bright: the picture is finished later with its own exposure (the look), so light may be far above white */
  constructor(order, bright, units = 1) {
    this.units = units;      /* scene units in a metre */
    const g = this.geometry = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1);
    g.setIndex(q.index); g.setAttribute("position", q.attributes.position); g.setAttribute("uv", q.attributes.uv);
    this.data = new THREE.InstancedInterleavedBuffer(new Float32Array(MOST * WIDE), WIDE, 1);
    this.data.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < 6; i++) g.setAttribute("i" + i, new THREE.InterleavedBufferAttribute(this.data, 4, i * 4));
    g.instanceCount = 1;
    this.power = uniform(2.6);
    this.mesh = new THREE.Mesh(g, this.paint(bright));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.name = "fx fire";
    this.eye = new THREE.Vector3(0, 9, 9); this.list = []; this.n = 0;
    const back = new THREE.Matrix4();
    this.mesh.onBeforeRender = (r, s, cam) => { if (cam.isPerspectiveCamera) this.eye.setFromMatrixPosition(cam.matrixWorld).applyMatrix4(back.copy(this.mesh.matrixWorld).invert()); };
  }

  paint(bright) {
    const m = new THREE.MeshBasicNodeMaterial();
    const [i0, i1, i2, i3, i4, i5] = [0, 1, 2, 3, 4, 5].map(i => attribute("i" + i, "vec4"));
    const at = i0.xyz, mode = i1.w, eye = modelWorldMatrixInverse.mul(vec4(cameraPosition, 1)).xyz, toEye = normalize(eye.sub(at));
    const safe = v => normalize(v.add(vec3(1e-5, 2e-5, 1e-5)));
    const camR = cameraWorldMatrix.element(0).xyz, camU = cameraWorldMatrix.element(1).xyz;
    const face = mode.lessThan(0.5), flat = mode.greaterThan(0.5).and(mode.lessThan(1.5));
    /* what stands up leans toward the top of the picture when it is seen from above, so it keeps a height there */
    const over = smoothstep(0.55, 0.97, toEye.y.abs()), dir = safe(mix(i1.xyz, camU, over.mul(select(i1.y.greaterThan(0.99), float(1), float(0)))));
    const right = select(face, camR, select(flat, vec3(1, 0, 0), safe(cross(dir, toEye))));
    const up = select(face, camU, select(flat, vec3(0, 0, -1), safe(cross(toEye, right))));
    const c = cos(i0.w), s = sin(i0.w), q = positionGeometry.xy;
    const place = at.add(right.mul(c).add(up.mul(s)).mul(q.x.mul(i4.x))).add(up.mul(c).sub(right.mul(s)).mul(q.y.mul(i4.y))).add(select(flat, vec3(0), toEye.mul(i4.y.mul(0.08))));
    m.positionNode = place;
    const high = varying(place.y.sub(i5.x));      /* how far above the ground this corner is */
    const v = varying(vec4(select(i4.w.greaterThan(0.5), uv().x.oneMinus(), uv().x), uv().y, i4.z, i5.y));
    const a2 = varying(i2), a3 = varying(i3), a5 = varying(i5);
    const p = v.xy, kind = v.z, frame = a2.x, heat = a2.y, hide = a2.z, seed = a3.w, isBurnt = kind.greaterThan(1.5);

    /* ---- the moving picture ---- */
    const n1 = texture(whirls(), p.mul(0.9).add(vec2(seed, seed.mul(1.7).sub(a5.w.mul(0.55))))).rg.sub(0.5);
    const n2 = texture(whirls(), p.mul(2.3).add(vec2(seed.mul(2.3), seed.sub(a5.w.mul(1.1))))).ba.sub(0.5);
    const bent = p.add(n1.mul(0.085).add(n2.mul(0.035)).mul(a5.y)).clamp(0.01, 0.99);
    const cell = f => { const k = floor(f), col = mod(k, 8).add(select(kind.greaterThan(0.5), float(8), float(0))), row = floor(k.div(8)); return vec2(col.add(bent.x).div(16), row.add(bent.y.oneMinus()).div(8).oneMinus()); };
    const f0 = floor(frame), last = select(kind.greaterThan(0.5), mod(f0.add(1), 64), min(f0.add(1), 63));
    const t = mix(texture(pictures(), cell(f0)), texture(pictures(), cell(last)), fract(frame));
    /* soft where it meets the floor, so no straight line shows where a puff is cut by it */
    const foot = smoothstep(0.0, 1.0, high.div(a5.z.max(0.001)));
    /* a flame starts from a round place, not from a straight line */
    const base = select(kind.greaterThan(0.5), smoothstep(0.02, 0.2, bent.y.sub(bent.x.sub(0.5).pow(2).mul(1.5))), float(1));
    /* thin where it comes close to a body or a wall behind it, so nothing is cut into pieces (only where the look draws into a picture of its own) */
    const near = bright ? smoothstep(0.0, 1.0, positionView.z.sub(perspectiveDepthToViewZ(viewportDepthTexture().r, cameraNear, cameraFar)).div(a2.w.max(0.001))).max(step(1.5, kind)) : float(1);
    const light = t.r.mul(t.r).mul(base).mul(near), soot = t.g.mul(hide).mul(foot).mul(base).mul(near);

    /* ---- the burnt place ---- */
    const r = p.sub(0.5).mul(2), far = r.length(), g1 = texture(whirls(), p.mul(0.75).add(seed)), g2 = texture(whirls(), p.mul(2.2).add(seed.mul(3.1)));
    const edge = far.add(g1.r.sub(0.5).mul(0.5)).add(g2.g.sub(0.5).mul(0.3));
    const black = smoothstep(0.86, 0.3, edge).mul(hide).mul(mix(float(0.72), float(1), g2.r)).mul(smoothstep(1.0, 0.88, far)).clamp(0, 0.96);
    const g3 = texture(whirls(), p.mul(6.1).add(seed.mul(1.9)));
    const crack = smoothstep(0.045, 0.0, g2.b.sub(0.5).abs()).mul(smoothstep(0.48, 0.7, g1.g)).mul(g3.r.mul(1.6).sub(0.3).clamp(0, 1)).add(smoothstep(0.6, 0.74, g3.g).mul(smoothstep(0.42, 0.66, g1.b)).mul(0.9)).mul(smoothstep(0.85, 0.25, edge));

    const h = select(isBurnt, crack.mul(heat).mul(0.5), light.mul(heat).mul(mix(float(0.35), float(1), foot))).mul(bright ? 1 : 1.55);
    /* how a hot thing shines: red first, then green, blue only when it is very hot */
    const fire = bright ? vec3(h.mul(1.55), h.pow(1.55).mul(0.5), h.pow(2.3).mul(0.115)).mul(this.power).mul(smoothstep(2.4, 5, h).mul(2).add(1)).min(vec3(26, 17, 7.5))      /* the heart of it is far brighter than paper */
      : vec3(h.mul(-3), h.pow(1.5).mul(-0.34), h.pow(2.6).mul(-0.028)).exp().oneMinus();      /* no brighter than the screen's white */
    const cover = select(isBurnt, black, soot), smoke = select(isBurnt, a3.xyz.mul(0.4), a3.xyz.mul(t.b.mul(0.95).add(0.18)));
    const alpha = max(cover, fire.x.clamp(0, 1).mul(0.85)).clamp(0, 1);
    const rgb = fire.add(smoke.mul(cover)).div(alpha.max(0.004));
    m.colorNode = vec4(rgb, alpha);
    m.mrtNode = mrt({ emissive: vec4(fire.mul(alpha).mul(0.3), alpha) });
    m.transparent = true; m.depthWrite = false; m.fog = false; m.toneMapped = false; m.side = THREE.DoubleSide; m.forceSinglePass = true;
    return m;
  }

  /* p: a sprite of particles.js, u: how far through its life, h: its height now, a: how much of it is there */
  put(p, u, h, a) { this.list.push(p); p.now = [u, h, a]; }

  write(warm, ground) {
    const e = this.eye, d = this.data.array, L = this.list;
    for (const p of L) { const x = p.p[0] - e.x, y = p.p[1] - e.y, z = p.p[2] - e.z; p.away = p.kind === 2 ? 1e9 - p.t : x * x + y * y + z * z; }
    L.sort((a, b) => b.away - a.away);
    const skip = Math.max(0, L.length - MOST);      /* the farthest are left out when there are too many */
    let n = 0;
    for (let i = skip; i < L.length; i++) {
      const p = L[i], [u, h, a] = p.now, o = n++ * WIDE, q = p.fire, lift = p.up ? h * 0.5 : 0, y0 = ground(p.p[0], p.p[2]);
      const frame = p.kind === 1 ? (q.f0 + p.t * q.fps) % 64 : Math.min(62.99, q.f0 + (q.f1 - q.f0) * u);
      /* a puff between the eye and the middle of a burst is thinner, so whoever stands inside shows dark against the fire behind */
      let thin = 1;
      if (q.mid) { const m = q.mid, ex = e.x - m[0], ey = e.y - m[1], ez = e.z - m[2], l = Math.hypot(ex, ey, ez) || 1, s = ((p.p[0] - m[0]) * ex + (p.p[1] - m[1]) * ey + (p.p[2] - m[2]) * ez) / l / q.wide; thin = 1 - q.veil * Math.max(0, Math.min(1, s * 2 + 0.55)) * Math.min(1, 0.4 + p.t / 0.07); }
      const warm2 = q.warm * (1 - u) * (1 - u), k = p.k;
      d[o] = p.p[0]; d[o + 1] = p.p[1] + lift; d[o + 2] = p.p[2]; d[o + 3] = p.rot;
      d[o + 4] = p.dir[0]; d[o + 5] = p.dir[1]; d[o + 6] = p.dir[2]; d[o + 7] = p.mode;
      d[o + 8] = frame; d[o + 9] = (q.cool ? q.h0 * Math.max(0, 1 - p.t / q.cool) ** 2 : q.h0 + (q.h1 - q.h0) * u) * a * (0.12 + 0.88 * thin); d[o + 10] = q.hide * a * thin; d[o + 11] = (q.near || Math.min(0.45, 0.3 * h)) * this.units;
      d[o + 12] = q.soot[0] * k + 0.17 * warm2; d[o + 13] = q.soot[1] * k + 0.045 * warm2; d[o + 14] = q.soot[2] * k + 0.008 * warm2; d[o + 15] = q.seed;
      d[o + 16] = h * p.w; d[o + 17] = h; d[o + 18] = p.kind; d[o + 19] = p.flip;
      d[o + 20] = y0; d[o + 21] = q.rough; d[o + 22] = p.up ? 0.08 * h : Math.min(0.5, 0.35 * h); d[o + 23] = p.t;
    }
    L.length = 0;
    this.n = n;
    if (!n && warm) { d.fill(0, 0, WIDE); n = 1; }
    this.mesh.visible = n > 0;
    if (n) { this.geometry.instanceCount = n; this.data.clearUpdateRanges(); this.data.addUpdateRange(0, n * WIDE); this.data.needsUpdate = true; }
  }
}
