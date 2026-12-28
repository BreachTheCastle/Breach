/* ============================================================================
   The Fight tab's map in 3D.
   It draws the same map the flat view draws (fsModel for the Oracle, fsPlayerModel for players) and never decides anything itself:
   what players may see is taken out before it gets here. Everything on screen is built from shapes made in this file.
   index.html hands over its own map functions once, with BH3D.start(api). Needs vendor/three.js.
     BH3D.mount(who, box)   puts the picture into a box on the page
     BH3D.show(m, who)      draws a map
     BH3D.point(e), .hit()  the space and the thing under the pointer, for the map's tools
     BH3D.turnKeys(keys)    W, A, S and D as seen from the camera
     BH3D.camKey(code)      W, A, S or D held with nobody chosen: the camera glides that way
     BH3D.readMini(file)    a figure from an STL, ZIP or GLB file, made small enough to send
     BH3D.look(key)         brings a space into view when it is near the edge or off screen
     BH3D.miniPut(bytes)    keeps a figure's BHM1 bytes on this device and gives back its id (32 hex digits); it goes online for the table when the figure is used. A figure faces +z with y up; turn 0 keeps that.
   One space is 1 unit wide. x is right, z is down the map, y is up.
   ============================================================================ */
window.BH3D = (() => {
"use strict";
const T = window.THREE, V3 = T.Vector3, STEP = 0.32, FLOOR = 1.55, WALL = 1.12, TAU = Math.PI * 2;
let A = null, U = 1, camKey = null;                       // the page's own map functions, and units per map pixel
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t, ease = t => 1 - (1 - t) ** 3;
const rnd = s => { const x = Math.sin(s * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const seed = s => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h % 99991); };
const C = c => new T.Color(c);

/* ---------- Shapes ---------- */
/** One colored piece, moved into place. Pieces are joined by join(). */
function part(geo, col, at = [0, 0, 0], rot = [0, 0, 0], size = [1, 1, 1]) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone(), m = new T.Matrix4().compose(new V3(...at), new T.Quaternion().setFromEuler(new T.Euler(...rot)), new V3(...size)); g.applyMatrix4(m);
  const n = g.attributes.position.count, c = C(col), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[3 * i] = c.r; a[3 * i + 1] = c.g; a[3 * i + 2] = c.b; } g.setAttribute("color", new T.BufferAttribute(a, 3)); return g;
}
function join(list, flat) {
  const n = list.reduce((s, g) => s + g.attributes.position.count, 0), out = new T.BufferGeometry();
  for (const k of ["position", "normal", "color"]) { const a = new Float32Array(n * 3); let o = 0; for (const g of list) { a.set(g.attributes[k].array, o); o += g.attributes[k].array.length; } out.setAttribute(k, new T.BufferAttribute(a, 3)); }
  if (flat) out.computeVertexNormals(); list.forEach(g => g.dispose()); return out;
}
const box = (w, h, d) => new T.BoxGeometry(w, h, d), cyl = (a, b, h, n = 10) => new T.CylinderGeometry(a, b, h, n), ball = (r, a = 12, b = 9) => new T.SphereGeometry(r, a, b), cone = (r, h, n = 8) => new T.ConeGeometry(r, h, n), rock = (r, d = 0) => new T.DodecahedronGeometry(r, d), ring = (r, t, a = 8, b = 24) => new T.TorusGeometry(r, t, a, b), lathe = (pts, n = 16) => new T.LatheGeometry(pts.map(p => new T.Vector2(p[0], p[1])), n);
/** Triangles from corner lists, each with its own brightness. */
class Solid {
  constructor() { this.p = []; this.c = []; }
  tri(a, b, c, s) { this.p.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) this.c.push(s, s, s); }
  /** A flat-topped stone from a corner list (x, z), with a worn edge. */
  stone(poly, y0, y1, bevel, s) {
    const n = poly.length, cx = poly.reduce((a, p) => a + p[0], 0) / n, cz = poly.reduce((a, p) => a + p[1], 0) / n, inn = poly.map(([x, z]) => { const d = Math.hypot(x - cx, z - cz) || 1, k = Math.max(0.3, 1 - bevel / d); return [cx + (x - cx) * k, cz + (z - cz) * k]; });
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = poly[i], b = poly[j], c = inn[i], d = inn[j], ym = y1 - bevel * 0.7;
      this.tri([cx, y1, cz], [d[0], y1, d[1]], [c[0], y1, c[1]], s);
      this.tri([c[0], y1, c[1]], [d[0], y1, d[1]], [b[0], ym, b[1]], s * 0.96); this.tri([c[0], y1, c[1]], [b[0], ym, b[1]], [a[0], ym, a[1]], s * 0.96);
      this.tri([a[0], ym, a[1]], [b[0], ym, b[1]], [b[0], y0, b[1]], s * 0.8); this.tri([a[0], ym, a[1]], [b[0], y0, b[1]], [a[0], y0, a[1]], s * 0.8);
    }
  }
  done() { const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(this.p, 3)); g.setAttribute("color", new T.Float32BufferAttribute(this.c, 3)); g.computeVertexNormals(); return g; }
}
/** Cuts a corner list along a line through (x, z) at an angle. */
function cut(poly, x, z, a) {
  const nx = Math.cos(a), nz = Math.sin(a), side = p => (p[0] - x) * nx + (p[1] - z) * nz, l = [], r = [];
  poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length], s = side(p), t = side(q); (s >= 0 ? l : r).push(p); if (s * t < 0) { const k = s / (s - t), m = [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; l.push(m); r.push(m); } });
  return [l, r].filter(x => x.length > 2);
}
const shrink = (poly, d) => { const n = poly.length, cx = poly.reduce((a, p) => a + p[0], 0) / n, cz = poly.reduce((a, p) => a + p[1], 0) / n; return poly.map(([x, z]) => { const L = Math.hypot(x - cx, z - cz) || 1, k = Math.max(0.4, 1 - d / L); return [cx + (x - cx) * k, cz + (z - cz) * k]; }); };

/* ---------- Pictures made here: stone grain, a soft glow, words ---------- */
function canvas(w, h) { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; }
function grainTexture() {
  const n = 256, c = canvas(n, n), x = c.getContext("2d"), im = x.createImageData(n, n), noise = (px, py, f, s) => { const X = px / n * f, Y = py / n * f, i = Math.floor(X), j = Math.floor(Y), u = X - i, v = Y - j, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v), r = (a, b) => rnd(((a % f) + f) % f + (((b % f) + f) % f) * 57 + s * 131); return mix(mix(r(i, j), r(i + 1, j), su), mix(r(i, j + 1), r(i + 1, j + 1), su), sv); };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let v = noise(i, j, 4, 1) * 0.36 + noise(i, j, 11, 2) * 0.28 + noise(i, j, 29, 3) * 0.2 + noise(i, j, 83, 4) * 0.16; const crack = Math.abs(noise(i, j, 7, 9) - 0.5); if (crack < 0.012) v *= 0.55; const o = 4 * (j * n + i); im.data[o] = im.data[o + 1] = im.data[o + 2] = clamp(v * 255, 0, 255); im.data[o + 3] = 255; }
  x.putImageData(im, 0, 0); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.NoColorSpace; t.anisotropy = 4; return t;
}
function glowTexture() { const c = canvas(64, 64), x = c.getContext("2d"), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.25, "rgba(255,255,255,.55)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c); }
const words = new Map();
/** Words lying on the ground. */
function wordPlane(text, size, col) {
  const id = text + "|" + col; let w = words.get(id);
  if (!w) { const c = canvas(8, 8), x = c.getContext("2d"), font = "800 52px Georgia, serif"; x.font = font; c.width = Math.min(2048, Math.ceil(x.measureText(text).width) + 24); c.height = 76; x.font = font; x.textBaseline = "middle"; x.lineJoin = "round"; x.lineWidth = 10; x.strokeStyle = "rgba(14,9,7,.85)"; x.strokeText(text, 12, 40); x.fillStyle = col; x.fillText(text, 12, 40); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; w = { t, r: c.width / c.height }; words.set(id, w); if (words.size > 160) { const k = words.keys().next().value; words.get(k).t.dispose(); words.delete(k); } }
  const m = new T.Mesh(new T.PlaneGeometry(size * w.r, size), new T.MeshBasicMaterial({ map: w.t, transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.renderOrder = 3; return m;
}

/* ---------- Light and fog: every space has its own, kept in two small pictures the shapes read from ---------- */
const uni = { uT: { value: 0 }, uFl: { value: 1 }, uL: { value: null }, uA: { value: null }, uBox: { value: null }, uGrain: { value: null }, uY: { value: 0 }, uPic: { value: null }, uPicBox: { value: null }, uOut: { value: 0 }, uSee: { value: null }, uSeeBox: { value: { x: 0, y: 0, z: 1, w: 1, isVector4: true } }, uSeeOn: { value: 0 } };
/** Teaches a material about the light of each space. how: local (the grain moves with it), pic (a battlemap picture lies on it), water, thick (walls read the space they face), born (rises out of the dark) */
function lit(mat, how = {}) {
  mat.onBeforeCompile = s => {
    for (const k in uni) s.uniforms[k] = uni[k];
    s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\nvarying vec3 vP; varying vec3 vN; varying vec3 vQ; uniform float uT;${how.born ? "\nattribute float aBorn;" : ""}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n${how.born ? "transformed.y -= pow(1. - clamp((uT - aBorn) * 2.4, 0., 1.), 3.) * .9;" : ""}\n vec4 bw = vec4(transformed, 1.); vec3 bn = normal;\n#ifdef USE_INSTANCING\n bw = instanceMatrix * bw; bn = mat3(instanceMatrix) * bn;\n#endif\n bw = modelMatrix * bw; vP = bw.xyz; vN = normalize(mat3(modelMatrix) * bn); vQ = position;`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vP; varying vec3 vN; varying vec3 vQ; uniform sampler2D uL, uA, uGrain, uPic, uSee; uniform vec4 uBox, uPicBox, uSeeBox; uniform float uT, uFl, uY, uOut, uSeeOn;
      vec2 bhAt(vec2 p) { return (p - uBox.xy) / uBox.zw; }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
      { vec3 a = abs(vN), g = ${how.local ? "vQ * 1.7" : "vP * .62"}; vec2 q = a.y > .6 ? g.xz : a.x > a.z ? g.zy : g.xy; float n = texture2D(uGrain, q).r; diffuseColor.rgb *= mix(${how.local ? ".86, 1.1" : ".58, 1.32"}, n);
      ${how.local ? "" : "float n2 = texture2D(uGrain, q * .13 + .37).r, n3 = texture2D(uGrain, q.yx * .29 + .11).r; diffuseColor.rgb *= mix(vec3(.88, .94, 1.05), vec3(1.1, 1.02, .88), smoothstep(.3, .7, n2)); diffuseColor.rgb *= 1. - .24 * smoothstep(.55, .72, n3);"}
      ${how.thick ? "if (a.y < .6) diffuseColor.rgb *= mix(.6, 1.08, smoothstep(0., 1.05, vP.y - uY));" : ""}
      ${how.pic ? "diffuseColor.rgb = texture2D(uPic, (vP.xz - uPicBox.xy) / uPicBox.zw).rgb * mix(.86, 1.08, n) * (a.y > .6 ? 1. : .5);" : ""}
      ${how.water ? "float w = texture2D(uGrain, vP.xz * .33 + vec2(uT * .021, uT * .013)).r + texture2D(uGrain, vP.xz * .47 - vec2(uT * .017, uT * .024)).r; diffuseColor.rgb *= mix(.72, 1.25, smoothstep(.7, 1.3, w)); diffuseColor.rgb += smoothstep(1.12, 1.3, w) * vec3(.16, .22, .24);" : ""} }`)
      .replace("#include <opaque_fragment>", `{ vec2 at = vP.xz${how.thick ? " + vN.xz * .34" : ""}; vec4 L = texture2D(uL, bhAt(at)), M = texture2D(uA, bhAt(at));
      ${how.thick ? "if (vN.y > .5) { for (int i = 0; i < 4; i++) { vec2 o = i == 0 ? vec2(.34, 0.) : i == 1 ? vec2(-.34, 0.) : i == 2 ? vec2(0., .34) : vec2(0., -.34); vec4 l2 = texture2D(uL, bhAt(vP.xz + o)); if (l2.a > L.a) { L = l2; M = texture2D(uA, bhAt(vP.xz + o)); } } }" : ""}
      ${how.thick || how.local ? "" : "if (vN.y > .5) outgoingLight *= mix(.56, 1., smoothstep(.46, .72, M.a));"}
      float v = L.a; if (uSeeOn > .5) { vec4 S = texture2D(uSee, (at - uSeeBox.xy) / uSeeBox.zw); v = min(v, max(S.r, .3 * S.g)); } v = max(v, uOut); outgoingLight *= M.rgb + L.rgb * uFl; float y = dot(outgoingLight, vec3(.3, .55, .15)); outgoingLight = mix(y * vec3(.62, .74, 1.), outgoingLight, smoothstep(.25, .85, v)) * v; outgoingLight *= clamp(1. + (vP.y - uY) * .22, .35, 1.); }
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => "bh" + JSON.stringify(how); return mat;
}
const mats = {};
function materials() {
  const std = (o, how) => lit(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, ...o }), how);
  Object.assign(mats, {
    floor: std({}, { born: 1 }), pic: std({}, { born: 1, pic: 1 }), wall: std({}, { born: 1, thick: 1 }), scatter: std({}, { born: 1 }), prop: std({}, { local: 1 }), metal: std({ roughness: 0.42, metalness: 0.55 }, { local: 1 }),
    water: std({ transparent: true, opacity: 0.82, roughness: 0.16 }, { born: 1, water: 1 }), ember: new T.MeshBasicMaterial({ vertexColors: true })
  });
  lit(mats.ember, { born: 1 });
}

/* ---------- The pieces a map is built from ---------- */
const kit = {};
function buildKit(square) {
  if (kit.for === square) return; for (const k in kit) if (kit[k]?.dispose) kit[k].dispose(); for (const k in kit) delete kit[k]; kit.for = square;
  const P = A.pt().map(([x, y]) => [x * U, y * U]), E = Math.hypot(P[1][0] - P[0][0], P[1][1] - P[0][1]); kit.E = E; kit.P = P;
  // Six paving patterns: each space is cut into a few worn stones.
  for (let v = 0; v < 6; v++) { let l = [shrink(P, 0.012)]; const cuts = [1, 2, 2, 3, 1, 3][v]; for (let c = 0; c < cuts; c++) { const big = l.reduce((a, b) => { const w = q => Math.max(...q.map(p => p[0])) - Math.min(...q.map(p => p[0])) + Math.max(...q.map(p => p[1])) - Math.min(...q.map(p => p[1])); return w(b) > w(a) ? b : a; }), cx = big.reduce((a, p) => a + p[0], 0) / big.length, cz = big.reduce((a, p) => a + p[1], 0) / big.length; l = l.filter(x => x !== big).concat(cut(big, cx + (rnd(v * 9 + c) - 0.5) * 0.16, cz + (rnd(v * 7 + c + 50) - 0.5) * 0.16, rnd(v * 5 + c * 3 + 9) * Math.PI)); }
    const S = new Solid(); l.forEach((q, i) => S.stone(shrink(q, 0.014), -0.16, (rnd(v * 31 + i * 7) - 0.5) * 0.028, 0.026, 0.86 + rnd(v * 13 + i) * 0.28)); kit["tile" + v] = S.done(); }
  { const S = new Solid(); S.stone(shrink(P, 0.002), -0.16, 0, 0.02, 1); kit.soft = S.done(); }
  { const S = new Solid(); S.stone(shrink(P, 0.006), -0.5, 0.5, 0.004, 1); kit.under = S.done(); }
  { const S = new Solid(); const Q = shrink(P, 0.02); for (let i = 0; i < Q.length; i++) S.tri([0, 0, 0], [Q[(i + 1) % Q.length][0], 0, Q[(i + 1) % Q.length][1]], [Q[i][0], 0, Q[i][1]], 1); kit.flat = S.done(); }
  { const S = new Solid(), Q = shrink(P, 0.03), I = shrink(P, 0.1); for (let i = 0; i < Q.length; i++) { const j = (i + 1) % Q.length, a = [Q[i][0], 0, Q[i][1]], b = [Q[j][0], 0, Q[j][1]], c = [I[i][0], 0, I[i][1]], d = [I[j][0], 0, I[j][1]]; S.tri(c, d, b, 1); S.tri(c, b, a, 1); } kit.rim = S.done(); }
  // Walls: courses of bricks along x, as long as a side of a space.
  const brick = (S, x0, x1, y0, y1, d, s) => S.stone([[x0, -d], [x1, -d], [x1, d], [x0, d]], y0, y1, 0.012, s);
  for (let v = 0; v < 4; v++) { const S = new Solid(), rows = 5, h = WALL / rows; for (let r = 0; r < rows; r++) { const at = r % 2 ? [-E / 2, -E / 2 + E * (0.28 + rnd(v + r) * 0.1), E / 2] : [-E / 2, -E / 2 + E * (0.52 + rnd(v * 3 + r) * 0.16), E / 2]; for (let i = 0; i + 1 < at.length; i++) brick(S, at[i] + 0.006, at[i + 1] - 0.006, r * h - 0.02, (r + 1) * h - 0.012, 0.085 + (rnd(v * 17 + r * 5 + i) - 0.5) * 0.022, 0.8 + rnd(v * 11 + r * 3 + i) * 0.36); } brick(S, -E / 2, E / 2, WALL - 0.015, WALL + 0.055, 0.115, 1.12); kit["wall" + v] = S.done(); }
  { const S = new Solid(), h = 0.42; for (let r = 0; r < 2; r++) for (let i = 0; i < 2; i++) brick(S, -E / 2 + i * E / 2 + 0.006, -E / 2 + (i + 1) * E / 2 - 0.006, r * h / 2 - 0.02, (r + 1) * h / 2 - 0.012, 0.09 + rnd(r * 3 + i) * 0.02, 0.9 + rnd(r + i * 5) * 0.25); brick(S, -E / 2, E / 2, h - 0.015, h + 0.05, 0.12, 1.12); kit.low = S.done(); }
  const eight = (r, n = 8) => Array.from({ length: n }, (_, i) => [Math.cos(i / n * TAU + TAU / n / 2) * r, Math.sin(i / n * TAU + TAU / n / 2) * r]);
  { const S = new Solid(); for (let r = 0; r < 4; r++) S.stone(eight(0.128 + (rnd(r) - 0.5) * 0.012, 6), r * WALL / 4 - 0.02, (r + 1) * WALL / 4, 0.014, 0.84 + rnd(r + 4) * 0.25); S.stone(eight(0.155, 6), WALL - 0.01, WALL + 0.085, 0.02, 1.16); kit.post = S.done(); }
  { const S = new Solid(); S.stone(eight(0.37), -0.02, 0.15, 0.03, 1); S.stone(eight(0.3), 0.14, 0.24, 0.03, 1.05); for (let r = 0; r < 3; r++) S.stone(eight(0.235 + r * -0.006), 0.23 + r * 0.38, 0.61 + r * 0.38, 0.016, 0.9 + rnd(r) * 0.2); S.stone(eight(0.3), 1.36, 1.47, 0.03, 1.05); S.stone(eight(0.36), 1.46, 1.6, 0.03, 1.12); kit.pillar = S.done(); }
  { const S = new Solid(); let l = [shrink(P, 0.004)]; for (let i = 0; i < 3; i++) l = l.flatMap((q, j) => cut(q, (rnd(i * 5 + j) - 0.5) * 0.3, (rnd(i * 9 + j) - 0.5) * 0.3, rnd(i * 3 + j + 2) * Math.PI)); l.forEach((q, i) => S.stone(q, -0.1, WALL * (0.94 + rnd(i * 7) * 0.3), 0.07, 0.8 + rnd(i) * 0.35)); kit.rockface = S.done(); }
  kit.rubble = join([0, 1, 2, 3, 4, 5].map(i => part(rock(0.05 + rnd(i) * 0.075), i % 2 ? "#ffffff" : "#d8d8d8", [Math.cos(i * 1.9) * (0.1 + rnd(i + 9) * 0.24), 0.02, Math.sin(i * 1.9) * (0.1 + rnd(i + 9) * 0.24)], [i, i * 2, 0], [1, 0.75, 1])), true);
  kit.tuft = join(Array.from({ length: 11 }, (_, i) => part(cone(0.018, 0.14 + rnd(i) * 0.1, 3), i % 3 ? "#ffffff" : "#dfe8c0", [Math.cos(i * 2.4) * rnd(i + 3) * 0.36, 0.07, Math.sin(i * 2.4) * rnd(i + 3) * 0.36], [(rnd(i) - 0.5) * 0.5, 0, (rnd(i + 5) - 0.5) * 0.5])), true);
  kit.crates = join([[-0.12, 0.15, 0.03, 0.3, 0.1], [0.17, 0.11, -0.1, 0.22, -0.4], [-0.08, 0.41, 0, 0.21, 0.5]].flatMap(([x, y, z, s, r]) => [part(box(s, s, s), "#a87b45", [x, y, z], [0, r, 0]), ...[-1, 1].map(o => part(box(s * 1.05, s * 0.14, s * 1.05), "#7b5529", [x, y + o * s * 0.42, z], [0, r, 0]))]).concat(part(cyl(0.1, 0.1, 0.26, 10), "#8a5f34", [0.12, 0.13, 0.22])), true);
  kit.tree = join([part(cyl(0.055, 0.1, 0.6, 7), "#6b4a2e", [0, 0.3, 0]), part(rock(0.42, 1), "#55773a", [0, 0.86, 0], [0.4, 0, 0], [1, 0.8, 1]), part(rock(0.32, 1), "#6a8c46", [0.14, 1.14, 0.08], [0, 1, 0], [1, 0.8, 1]), part(rock(0.24, 1), "#486832", [-0.2, 1.06, -0.12])], true);
  // A door: a stone frame, and a leaf that hangs from its left side.
  const W = E * 0.78, H = 0.96; kit.doorW = W;
  { const S = new Solid(); for (const s of [-1, 1]) brick(S, s > 0 ? W / 2 : -E / 2, s > 0 ? E / 2 : -W / 2, -0.02, H + 0.02, 0.125, 1.02); brick(S, -E / 2, E / 2, H, WALL + 0.07, 0.135, 1.12); kit.frame = S.done(); }
  const planks = Math.max(3, Math.round(W / 0.12)), pw = W / planks, leaf = (wood, band) => join([...Array.from({ length: planks }, (_, i) => part(box(pw - 0.006, H - 0.02 - rnd(i) * 0.012, 0.048), wood[i % wood.length], [pw * (i + 0.5), H / 2, 0])), ...[0.2, 0.72].flatMap(y => [part(box(W * 0.94, 0.062, 0.066), band, [W * 0.47, H * y + 0.03, 0]), ...[0.15, 0.5, 0.82].map(x => part(ball(0.014, 6, 5), "#cfc6b4", [W * x, H * y + 0.03, 0.034])), ...[0.15, 0.5, 0.82].map(x => part(ball(0.014, 6, 5), "#cfc6b4", [W * x, H * y + 0.03, -0.034]))]), ...[1, -1].map(s => part(ring(0.036, 0.009, 6, 14), "#d2a24a", [W * 0.86, H * 0.47, s * 0.042]))]);
  kit.oak = leaf(["#8d5f35", "#7c5230", "#96683c"], "#3b3836"); kit.iron = leaf(["#6a7078", "#5d636b"], "#33363b");
  kit.lock = join([part(box(0.1, 0.085, 0.05), "#e0ab3a"), part(ring(0.034, 0.011, 6, 14), "#bfc4ca", [0, 0.05, 0])]);
  { const bars = []; for (let i = 0; i < 5; i++) bars.push(part(cyl(0.012, 0.012, WALL - 0.42, 6), "#4a4d52", [-E / 2 + E * (i + 0.5) / 5, 0.42 + (WALL - 0.42) / 2, 0])); bars.push(part(box(E, 0.08, 0.2), "#a39b8e", [0, WALL + 0.01, 0])); kit.bars = join(bars); }
  kit.grate = join([-2, -1, 0, 1, 2].flatMap(i => [part(box(0.025, 0.03, 0.74), "#5a4a38", [i * 0.15, 0, 0]), part(box(0.74, 0.03, 0.025), "#5a4a38", [0, 0, i * 0.15])]));
  kit.stake = join([0, 1, 2, 3, 4].map(i => part(cone(0.035, 0.2, 5), "#d9cfc2", [Math.cos(i * 2.2) * 0.2, 0.08, Math.sin(i * 2.2) * 0.2], [(rnd(i) - 0.5) * 0.3, 0, 0])), true);
}

/* ---------- Things that stand on a map ---------- */
const wood = "#8a5f35", dark = "#5b3d22", iron = "#4c4f55", stone = "#a19a8f", gold = "#e0ab3a";
const PROPS = {
  chest: () => [part(box(0.46, 0.2, 0.3), wood, [0, 0.12, 0]), part(cyl(0.15, 0.15, 0.46, 12), "#9a6c3e", [0, 0.22, 0], [0, 0, Math.PI / 2]), ...[-0.17, 0.17].map(x => part(cyl(0.157, 0.157, 0.05, 12), iron, [x, 0.22, 0], [0, 0, Math.PI / 2])), part(box(0.09, 0.1, 0.03), gold, [0, 0.21, 0.16])],
  fire: () => [...[0, 1, 2, 3].map(i => part(cyl(0.035, 0.04, 0.46, 6), dark, [0, 0.07, 0], [Math.PI / 2 - 0.25, 0, i * 0.8])), ...Array.from({ length: 9 }, (_, i) => part(rock(0.065), "#7d766c", [Math.cos(i / 9 * TAU) * 0.28, 0.03, Math.sin(i / 9 * TAU) * 0.28]))],
  lamp: () => [part(cyl(0.1, 0.13, 0.05, 8), iron, [0, 0.03, 0]), part(cyl(0.02, 0.026, 0.62, 7), iron, [0, 0.34, 0]), part(cyl(0.085, 0.045, 0.1, 8), iron, [0, 0.68, 0])],
  tree: () => [part(cyl(0.05, 0.1, 0.6, 7), "#6b4a2e", [0, 0.3, 0]), part(rock(0.38, 1), "#55773a", [0, 0.86, 0], [0.4, 0, 0], [1, 0.8, 1]), part(rock(0.3, 1), "#6a8c46", [0.12, 1.12, 0.06], [0, 1, 0], [1, 0.8, 1])],
  rock: () => [part(rock(0.27), "#8d867b", [0, 0.16, 0], [0.4, 0.2, 0], [1.1, 0.85, 1]), part(rock(0.14), "#7d766c", [0.24, 0.08, 0.14])],
  table: () => [part(box(0.8, 0.05, 0.5), wood, [0, 0.36, 0]), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => part(box(0.05, 0.34, 0.05), dark, [x * 0.34, 0.17, z * 0.19])), part(cyl(0.035, 0.03, 0.08, 8), "#c9b27a", [0.18, 0.42, 0.06])],
  barrel: () => [part(lathe([[0, 0], [0.15, 0], [0.19, 0.12], [0.2, 0.22], [0.19, 0.32], [0.15, 0.44], [0, 0.44]], 14), wood), ...[0.1, 0.34].map(y => part(cyl(0.193, 0.193, 0.035, 14), iron, [0, y, 0]))],
  trap: () => [part(box(0.62, 0.03, 0.62), "#6d655b", [0, 0.015, 0]), ...Array.from({ length: 9 }, (_, i) => part(cone(0.04, 0.24, 6), "#c9cdd3", [(i % 3 - 1) * 0.18, 0.14, (Math.floor(i / 3) - 1) * 0.18]))],
  stairs: () => [0, 1, 2, 3, 4].map(i => part(box(0.62, 0.14 * (i + 1), 0.15), stone, [0, 0.07 * (i + 1), 0.3 - i * 0.15])),
  altar: () => [part(box(0.74, 0.12, 0.46), stone, [0, 0.06, 0]), part(box(0.56, 0.3, 0.32), "#8f887d", [0, 0.27, 0]), part(box(0.8, 0.1, 0.5), "#b3aca0", [0, 0.46, 0])],
  statue: () => [part(cyl(0.26, 0.3, 0.18, 8), stone, [0, 0.09, 0]), part(lathe([[0, 0.18], [0.17, 0.18], [0.13, 0.5], [0.16, 0.74], [0.07, 0.84], [0, 0.84]], 10), "#b7b1a6"), part(ball(0.085), "#b7b1a6", [0, 0.92, 0]), part(box(0.03, 0.66, 0.05), "#aaa498", [0, 0.5, 0.17])],
  key: () => [part(ring(0.085, 0.026, 8, 18), gold, [-0.13, 0.05, 0], [Math.PI / 2, 0, 0]), part(cyl(0.022, 0.022, 0.3, 8), gold, [0.08, 0.05, 0], [0, 0, Math.PI / 2]), part(box(0.035, 0.03, 0.08), gold, [0.2, 0.05, 0.045]), part(box(0.03, 0.03, 0.06), gold, [0.13, 0.05, 0.04])],
  flag: () => [part(cyl(0.1, 0.13, 0.06, 8), stone, [0, 0.03, 0]), part(cyl(0.018, 0.022, 1.15, 7), dark, [0, 0.6, 0]), part(box(0.42, 0.28, 0.015), "#9c2b22", [0.22, 1, 0])],
  skull: () => [part(ball(0.12), "#e4dcc8", [0, 0.13, 0]), part(box(0.12, 0.07, 0.1), "#d8cfb9", [0, 0.05, 0.06]), ...[-0.045, 0.045].map(x => part(ball(0.03, 8, 6), "#1c1512", [x, 0.13, 0.105]))],
  star: () => [part(new T.IcosahedronGeometry(0.13), "#f0b93c", [0, 0.3, 0], [0.4, 0.3, 0], [1, 1.4, 1])],
  cart: () => [part(box(0.68, 0.06, 0.42), wood, [0, 0.26, 0]), ...[-0.2, 0.2].map(z => part(box(0.68, 0.17, 0.03), wood, [0, 0.36, z])), part(box(0.44, 0.04, 0.05), dark, [0.5, 0.25, 0]), ...[[-0.2, -0.25], [0.2, -0.25], [-0.2, 0.25], [0.2, 0.25]].map(([x, z]) => part(cyl(0.15, 0.15, 0.04, 14), dark, [x, 0.15, z], [Math.PI / 2, 0, 0]))],
  lever: () => [part(box(0.32, 0.1, 0.2), stone, [0, 0.05, 0]), part(cyl(0.018, 0.02, 0.36, 7), iron, [0.08, 0.24, 0], [0, 0, -0.5]), part(ball(0.042), "#b3301f", [0.165, 0.4, 0])],
  plate: () => [part(box(0.62, 0.04, 0.62), "#7d766c", [0, 0.02, 0]), part(box(0.46, 0.05, 0.46), "#b3aca0", [0, 0.045, 0])],
  portal: () => [part(ring(0.38, 0.065, 8, 26), "#6e6789", [0, 0.48, 0]), part(new T.CircleGeometry(0.35, 26), "#8f6cf0", [0, 0.48, 0.005]), part(new T.CircleGeometry(0.35, 26), "#8f6cf0", [0, 0.48, -0.005], [0, Math.PI, 0]), part(box(0.5, 0.1, 0.22), stone, [0, 0.05, 0])],
  ladder: () => [...[-0.13, 0.13].map(x => part(cyl(0.022, 0.022, 1.5, 7), wood, [x, 0.74, 0], [-0.12, 0, 0])), ...[0, 1, 2, 3, 4, 5].map(i => part(cyl(0.016, 0.016, 0.26, 6), dark, [0, 0.14 + i * 0.24, 0.07 - i * 0.029], [0, 0, Math.PI / 2]))],
  note: () => [part(box(0.28, 0.012, 0.36), "#eadfc0", [0, 0.02, 0], [0, 0.3, 0]), ...[-0.1, -0.04, 0.02, 0.08].map(z => part(box(0.2, 0.004, 0.014), "#6b5a45", [z * 0.3, 0.029, z], [0, 0.3, 0]))],
  // Scenery for the outdoors, and furniture for the indoors.
  pine: () => [part(cyl(0.045, 0.075, 0.42, 7), "#5a3d26", [0, 0.21, 0]), ...[0, 1, 2, 3].map(i => part(cone(0.4 - i * 0.085, 0.42, 8), ["#2f5a36", "#37663d", "#3f7245", "#4a7f4f"][i], [0, 0.5 + i * 0.26, 0], [0, i * 0.6, 0]))],
  palm: () => [...[0, 1, 2, 3, 4].map(i => part(cyl(0.05 - i * 0.004, 0.058 - i * 0.004, 0.3, 7), i % 2 ? "#8a6a43" : "#7a5c39", [i * i * 0.012, 0.15 + i * 0.28, 0], [0, 0, -i * 0.07])), ...[0, 1, 2, 3, 4, 5, 6].map(i => part(box(0.62, 0.02, 0.16), i % 2 ? "#4f8a3c" : "#5d9a45", [0.19 + Math.cos(i / 7 * TAU) * 0.27, 1.42, Math.sin(i / 7 * TAU) * 0.27], [0, -i / 7 * TAU, -0.42])), part(ball(0.055, 8, 6), "#5b3d22", [0.2, 1.42, 0.05])],
  cactus: () => [part(cyl(0.1, 0.11, 0.8, 9), "#4d8a4a", [0, 0.4, 0]), part(ball(0.1, 9, 6), "#4d8a4a", [0, 0.8, 0]), part(cyl(0.06, 0.06, 0.2, 8), "#57964f", [0.17, 0.42, 0], [0, 0, Math.PI / 2]), part(cyl(0.06, 0.06, 0.3, 8), "#57964f", [0.26, 0.57, 0]), part(ball(0.06, 8, 6), "#57964f", [0.26, 0.72, 0]), part(cyl(0.055, 0.055, 0.16, 8), "#458043", [-0.15, 0.3, 0], [0, 0, Math.PI / 2]), part(cyl(0.055, 0.055, 0.22, 8), "#458043", [-0.22, 0.41, 0]), part(ball(0.055, 8, 6), "#458043", [-0.22, 0.52, 0])],
  bush: () => [part(rock(0.24, 1), "#4f7a3a", [0, 0.17, 0], [0.3, 0, 0], [1.1, 0.75, 1]), part(rock(0.17, 1), "#5f8c45", [0.2, 0.14, 0.1], [0, 1, 0]), part(rock(0.15, 1), "#456b33", [-0.19, 0.12, -0.08], [1, 0, 0]), ...[0, 1, 2, 3].map(i => part(ball(0.022, 6, 5), "#c0392b", [Math.cos(i * 1.9) * 0.2, 0.26 + (i % 2) * 0.05, Math.sin(i * 1.9) * 0.18]))],
  deadtree: () => [part(cyl(0.05, 0.1, 0.8, 7), "#4f4035", [0, 0.4, 0], [0, 0, 0.06]), part(cyl(0.022, 0.04, 0.5, 6), "#4f4035", [0.16, 0.92, 0], [0, 0, -0.7]), part(cyl(0.02, 0.036, 0.44, 6), "#5a4a3d", [-0.15, 0.86, 0.04], [0.2, 0, 0.8]), part(cyl(0.014, 0.024, 0.3, 5), "#5a4a3d", [0.02, 1.02, -0.1], [-0.6, 0, 0.1]), part(cyl(0.012, 0.02, 0.24, 5), "#4f4035", [0.33, 1.16, 0], [0, 0, 0.2])],
  boulder: () => [part(rock(0.4), "#8a8479", [0, 0.27, 0], [0.5, 0.3, 0.1], [1.15, 0.8, 1]), part(rock(0.24), "#7a746a", [0.34, 0.14, 0.2], [0.2, 1, 0]), part(rock(0.15), "#9a9488", [-0.34, 0.09, -0.18])],
  stump: () => [part(cyl(0.17, 0.21, 0.26, 10), "#6b4a2e", [0, 0.13, 0]), part(cyl(0.155, 0.155, 0.012, 10), "#c9a877", [0, 0.264, 0]), part(cyl(0.085, 0.085, 0.014, 10), "#b08f60", [0, 0.266, 0]), part(box(0.07, 0.07, 0.2), "#5b3d22", [0.2, 0.04, 0.05], [0, 0.5, 0])],
  log: () => [part(cyl(0.13, 0.14, 0.82, 10), "#6b4a2e", [0, 0.14, 0], [0, 0, Math.PI / 2]), ...[-0.412, 0.412].map(x => part(cyl(0.118, 0.118, 0.012, 10), "#c9a877", [x, 0.14, 0], [0, 0, Math.PI / 2])), part(cyl(0.03, 0.04, 0.16, 6), "#5b3d22", [0.12, 0.28, 0], [0, 0, -0.3])],
  mushroom: () => [[0, 0, 1], [0.2, 0.12, 0.62], [-0.17, 0.16, 0.5]].flatMap(([x, z, k]) => [part(cyl(0.035 * k, 0.05 * k, 0.26 * k, 7), "#e9e0cc", [x, 0.13 * k, z]), part(new T.SphereGeometry(0.17 * k, 10, 6, 0, TAU, 0, Math.PI / 2), "#b3301f", [x, 0.25 * k, z]), part(ball(0.022 * k, 6, 5), "#f4efe2", [x + 0.07 * k, 0.37 * k, z + 0.04 * k])]),
  crystal: () => [[0, 0, 0.62, 0], [0.16, 0.06, 0.4, 0.4], [-0.14, 0.1, 0.34, -0.45], [0.02, -0.16, 0.28, 0.2]].map(([x, z, h, lean], i) => part(lathe([[0, 0], [0.075, 0], [0.065, h * 0.8], [0, h]], 6), ["#7fd6e8", "#69c3dd", "#93e0ee", "#5fb7d6"][i], [x, 0, z], [lean * 0.5, 0, lean])),
  well: () => [part(lathe([[0.2, 0], [0.34, 0], [0.34, 0.36], [0.2, 0.36]], 12), "#8f887d"), part(new T.CircleGeometry(0.2, 12), "#27485a", [0, 0.2, 0], [-Math.PI / 2, 0, 0]), ...[-0.3, 0.3].map(x => part(box(0.05, 0.62, 0.05), dark, [x, 0.66, 0])), part(cyl(0.03, 0.03, 0.62, 7), wood, [0, 0.9, 0], [0, 0, Math.PI / 2]), ...[-1, 1].map(s2 => part(box(0.8, 0.03, 0.34), "#7a4a35", [0, 1.04, s2 * 0.13], [s2 * 0.55, 0, 0])), part(cyl(0.07, 0.055, 0.1, 8), wood, [0.08, 0.6, 0])],
  crate: () => [part(box(0.4, 0.4, 0.4), "#9a6c3e", [0, 0.2, 0]), ...[-1, 1].flatMap(s2 => [part(box(0.42, 0.05, 0.42), dark, [0, 0.2 + s2 * 0.175, 0]), part(box(0.05, 0.42, 0.42), dark, [s2 * 0.185, 0.2, 0])]), part(box(0.26, 0.26, 0.26), "#8a5f35", [0.26, 0.13, 0.3], [0, 0.5, 0])],
  bed: () => [part(box(0.46, 0.14, 0.86), wood, [0, 0.14, 0]), part(box(0.42, 0.08, 0.8), "#e8e0cf", [0, 0.25, 0]), part(box(0.44, 0.09, 0.5), "#7a2a22", [0, 0.27, 0.16]), part(box(0.3, 0.07, 0.16), "#f4efe2", [0, 0.31, -0.3]), part(box(0.5, 0.42, 0.05), dark, [0, 0.21, -0.45]), part(box(0.5, 0.24, 0.05), dark, [0, 0.12, 0.45])],
  chair: () => [part(box(0.3, 0.04, 0.3), wood, [0, 0.26, 0]), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => part(box(0.04, 0.26, 0.04), dark, [x * 0.12, 0.13, z * 0.12])), part(box(0.3, 0.34, 0.04), wood, [0, 0.46, -0.13]), ...[-0.12, 0.12].map(x => part(box(0.04, 0.4, 0.04), dark, [x, 0.46, -0.13]))],
  shelf: () => [part(box(0.74, 0.96, 0.24), dark, [0, 0.48, 0]), ...[0.14, 0.4, 0.66].flatMap((y, r2) => Array.from({ length: 7 }, (_, i) => part(box(0.07, 0.17 + rnd(i + r2 * 9) * 0.05, 0.16), ["#7a2a22", "#2f5a36", "#3d5a80", "#c9b27a", "#5b3d6b"][(i + r2 * 2) % 5], [-0.27 + i * 0.09, y + 0.09, 0.05]))), ...[0.12, 0.38, 0.64, 0.9].map(y => part(box(0.7, 0.03, 0.25), wood, [0, y, 0.01]))],
  fence: () => [...[-0.38, 0, 0.38].map(x => part(box(0.06, 0.5, 0.06), dark, [x, 0.25, 0])), ...[0.2, 0.4].map(y => part(box(0.92, 0.05, 0.03), wood, [0, y, 0.02]))],
  column: () => [part(box(0.44, 0.1, 0.44), stone, [0, 0.05, 0]), part(lathe([[0, 0.1], [0.17, 0.1], [0.15, 0.2], [0.14, 0.98], [0.18, 1.06], [0, 1.06]], 12), "#b7b1a6"), part(box(0.42, 0.08, 0.42), stone, [0, 1.1, 0])],
  grave: () => [part(box(0.46, 0.06, 0.22), "#6f695f", [0, 0.03, 0]), part(box(0.36, 0.42, 0.09), "#9a948a", [0, 0.27, 0]), part(cyl(0.18, 0.18, 0.09, 12), "#9a948a", [0, 0.44, 0], [Math.PI / 2, 0, 0], [1, 1, 0.55]), part(box(0.04, 0.2, 0.012), "#6f695f", [0, 0.34, 0.05]), part(box(0.14, 0.04, 0.012), "#6f695f", [0, 0.38, 0.05])],
  anvil: () => [part(cyl(0.16, 0.19, 0.24, 8), "#6b4a2e", [0, 0.12, 0]), part(box(0.2, 0.1, 0.14), iron, [0, 0.29, 0]), part(box(0.36, 0.09, 0.16), "#5c6068", [0, 0.38, 0]), part(cone(0.07, 0.2, 8), "#5c6068", [0.27, 0.38, 0], [0, 0, -Math.PI / 2])],
  sign: () => [part(cyl(0.025, 0.03, 0.8, 7), dark, [0, 0.4, 0]), part(box(0.5, 0.26, 0.035), wood, [0, 0.72, 0.03]), ...[0.76, 0.68].map(y => part(box(0.34, 0.016, 0.01), "#3b2a1a", [0, y, 0.052]))],
  camp: () => [part(cone(0.46, 0.62, 4), "#a58a5c", [0, 0.31, 0], [0, Math.PI / 4, 0]), part(cone(0.16, 0.36, 3), "#2b2018", [0, 0.17, 0.25], [-0.45, 0, 0])]
};
/** A plain figure for someone without a picture or a mini, shaped after what their name says. */
function figure(t) {
  const w = String(t.name || "").toLowerCase(), h = seed(t.id), skin = ["#d9a77f", "#8f5d3c", "#c58b62", "#e6bd97"][h % 4], cloth = t.col || t.color || (t.kind === "foe" ? "#7a2a22" : "#3d5a80"), deep = "#" + C(cloth).multiplyScalar(0.45).getHexString();
  if (/wolf|hound|dog|bear|boar|rat|cat|lion|spider|beast|horse/.test(w)) return [part(ball(0.17), "#6d6257", [0, 0.3, 0], [0, 0, 0], [0.85, 0.85, 1.6]), part(ball(0.11), "#7b7064", [0, 0.42, 0.29]), part(box(0.08, 0.07, 0.14), "#5a5047", [0, 0.39, 0.4]), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => part(cyl(0.035, 0.028, 0.26, 6), "#5a5047", [x * 0.09, 0.13, z * 0.17])), ...[-1, 1].map(x => part(cone(0.035, 0.09, 4), "#5a5047", [x * 0.06, 0.54, 0.27])), part(cyl(0.02, 0.035, 0.24, 6), "#6d6257", [0, 0.4, -0.34], [-0.9, 0, 0])];
  if (/warden|golem|construct|ogre|giant|troll|guardian|statue/.test(w)) { const b = /golem|warden|construct|guardian/.test(w) ? "#b08a48" : "#7e8a62", d = "#" + C(b).multiplyScalar(0.55).getHexString(); return [part(box(0.4, 0.34, 0.26), b, [0, 0.56, 0]), part(box(0.3, 0.12, 0.22), d, [0, 0.34, 0]), ...[-1, 1].flatMap(x => [part(box(0.13, 0.3, 0.16), d, [x * 0.11, 0.16, 0]), part(ball(0.12, 10, 7), b, [x * 0.27, 0.68, 0]), part(box(0.12, 0.38, 0.14), d, [x * 0.3, 0.45, 0.03]), part(ball(0.022, 6, 5), "#ffb347", [x * 0.045, 0.85, 0.105])]), part(box(0.19, 0.17, 0.18), b, [0, 0.83, 0.02]), part(cyl(0.028, 0.028, 0.72, 8), dark, [0.3, 0.42, 0.18], [0.5, 0, 0]), part(box(0.3, 0.17, 0.17), iron, [0.3, 0.74, 0.35], [0.5, 0, 0])]; }
  if (/dead|skelet|bone|ghoul|zombie|lich|wight/.test(w)) return [part(lathe([[0, 0.02], [0.17, 0.02], [0.12, 0.3], [0.09, 0.45], [0, 0.45]], 9), "#4a4438"), ...[0, 1, 2].map(i => part(ring(0.075 - i * 0.008, 0.013, 5, 12), "#ddd4bd", [0, 0.44 + i * 0.05, 0], [Math.PI / 2, 0, 0])), part(cyl(0.017, 0.017, 0.22, 6), "#ddd4bd", [0, 0.5, 0]), part(ball(0.082), "#e6decb", [0, 0.68, 0]), part(box(0.075, 0.04, 0.06), "#d5ccb5", [0, 0.62, 0.04]), ...[-1, 1].map(x => part(ball(0.021, 6, 5), "#1c1512", [x * 0.03, 0.69, 0.072])), ...[-1, 1].map(x => part(cyl(0.014, 0.014, 0.3, 6), "#ddd4bd", [x * 0.13, 0.42, 0.06], [-0.5, 0, x * 0.25])), part(box(0.022, 0.42, 0.05), "#8d9096", [0.17, 0.5, 0.2], [0.35, 0, 0])];
  const mage = /witch|mage|wizard|priest|sage|oracle|conduit|sorcer|scholar|cult/.test(w) || (t.kind === "pc" && h % 3 === 0), bow = /archer|hunter|scout|lookout|ranger|robber/.test(w);
  return [part(lathe([[0, 0.02], [0.18, 0.02], [0.15, 0.16], [0.11, 0.38], [0.125, 0.54], [0.05, 0.6], [0, 0.6]], 14), cloth), part(lathe([[0.2, 0.03], [0.185, 0.2], [0.15, 0.44], [0.1, 0.58], [0.09, 0.57], [0.13, 0.42], [0.17, 0.2], [0.185, 0.03]], 14), deep, [0, 0, -0.035]), part(cyl(0.122, 0.13, 0.035, 14), dark, [0, 0.36, 0]), part(ball(0.085), skin, [0, 0.69, 0.012]), part(ball(0.101, 12, 8), deep, [0, 0.71, -0.022], [-0.35, 0, 0], [1, 1.04, 1]),
    ...[-1, 1].map(x => part(cyl(0.032, 0.036, 0.26, 7), cloth, [x * 0.145, 0.44, 0.06], [-0.55, 0, x * 0.2])), ...[-1, 1].map(x => part(ball(0.034, 8, 6), skin, [x * 0.16, 0.34, 0.14])),
    ...(mage ? [part(cone(0.12, 0.26, 10), deep, [0, 0.88, -0.03], [-0.15, 0, 0]), part(cyl(0.17, 0.17, 0.014, 16), deep, [0, 0.77, -0.012], [-0.12, 0, 0]), part(cyl(0.014, 0.018, 0.9, 7), dark, [0.17, 0.45, 0.16]), part(new T.IcosahedronGeometry(0.052), "#7fd0ff", [0.17, 0.94, 0.16])]
      : bow ? [part(new T.TorusGeometry(0.24, 0.013, 6, 16, Math.PI), dark, [0.17, 0.42, 0.16], [0, Math.PI / 2, Math.PI / 2]), part(cyl(0.05, 0.045, 0.26, 8), dark, [-0.05, 0.56, -0.14], [0.3, 0, 0.3])]
      : [part(box(0.03, 0.46, 0.055), "#c3c9d1", [0.165, 0.6, 0.19], [0.3, 0, 0]), part(box(0.15, 0.025, 0.045), gold, [0.165, 0.36, 0.115], [0.3, 0, 0]), part(cyl(0.13, 0.13, 0.03, 16), deep, [-0.19, 0.4, 0.13], [Math.PI / 2, 0, 0.5]), part(ball(0.035, 8, 6), gold, [-0.195, 0.4, 0.15])])];
}

/* ---------- The scene ---------- */
let R, scene, cam, sun, sky, host, labels, W = null, glow, still, movers, over, live2, raf = 0, last = 0, wakeTill = 0, bad = "", lamps = [], flames = [];
const batches = {}, doors = new Map(), minis = new Map(), born = new Map(), tags = new Map(), bubs = new Map(), geoOf = new Map();
const view = { x: 0, z: 0, y: 0, d: 14, yaw: 0, pitch: 0.95, base: 0, over: 0, tx: 0, tz: 0, ty: 0, td: 14, tyaw: 0, tpitch: 0.95 };
let model = null, who = "", sig = "", lightSig = "", seenView = null, hover = null, ptr = { x: 0, y: 0 }, drag = null, slow = 0, ratio = 1, coneSig = "", overSig = "";
const fingers = new Map(), ray = new T.Raycaster(), tmpM = new T.Matrix4(), tmpQ = new T.Quaternion(), tmpV = new V3(), tmpS = new V3(), UP = new V3(0, 1, 0);
const L2 = { w: 0, h: 0, a: null, b: null, fa: null, fb: null, ta: null, tb: null, busy: false };

function setup() {
  host = document.createElement("div"); host.className = "fs-svg fs-3d"; host.tabIndex = 0; host.setAttribute("role", "application");
  R = new T.WebGLRenderer({ antialias: true, powerPreference: "high-performance" }); R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.12; R.shadowMap.enabled = true; R.shadowMap.type = T.PCFShadowMap; R.shadowMap.autoUpdate = false; ratio = Math.min(1.75, devicePixelRatio || 1);
  labels = document.createElement("div"); labels.className = "fs-3l"; host.append(R.domElement, labels);
  scene = new T.Scene(); { const cv = document.createElement("canvas"); cv.width = 4; cv.height = 256; const g = cv.getContext("2d"), gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, "#1b2434"); gr.addColorStop(0.55, "#10141d"); gr.addColorStop(1, "#06070a"); g.fillStyle = gr; g.fillRect(0, 0, 4, 256); const bt = new T.CanvasTexture(cv); bt.colorSpace = T.SRGBColorSpace; scene.background = bt; }   // a night sky behind the table instead of a black void
  dustMake();
  cam = new T.PerspectiveCamera(36, 1, 0.3, 260);
  uni.uGrain.value = grainTexture(); uni.uBox.value = { x: 0, y: 0, z: 1, w: 1, isVector4: true }; uni.uPicBox.value = { x: 0, y: 0, z: 1, w: 1, isVector4: true }; glow = glowTexture(); uni.uPic.value = glow; uni.uSee.value = glow; materials(); lightImage(2, 2);
  sky = new T.HemisphereLight("#bccdf5", "#4a3526", 0.92); sun = new T.DirectionalLight("#ffd9a3", 3.15); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.025; scene.add(sky, sun, sun.target);
  for (let i = 0; i < 3; i++) { const p = new T.PointLight("#ffb14a", 0, 9, 1.6); lamps.push(p); scene.add(p); } if (window.BHLOOK) BHLOOK.setup({ T, R, scene, sky, sun, lamps, uni });   /* the look: real lights and the finishing (three/map/look.js) */
  still = new T.Group(); movers = new T.Group(); over = new T.Group(); live2 = new T.Group(); scene.add(still, movers, over, live2);
  R.domElement.addEventListener("webglcontextlost", e => { e.preventDefault(); A.broke("The 3D map stopped, so this is the old flat one. Reload the page to get it back.", true); });
  new ResizeObserver(() => { size(); wake(); }).observe(host); listen();
}
/** Setting the size empties the picture and builds its buffers again, even at the same size, and mount() asks on every step someone takes. So it only happens when something really changed. */
function size() { const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; const now = [w, h, ratio, window.devicePixelRatio].join(); if (R.sized === now) return; R.sized = now; R.setPixelRatio(ratio); R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
function lightImage(w, h) {
  if (L2.w === w && L2.h === h) return false; for (const t of [L2.ta, L2.tb]) t?.dispose(); Object.assign(L2, { w, h, a: new Float32Array(w * h * 4), b: new Float32Array(w * h * 4), fa: new Float32Array(w * h * 4), fb: new Float32Array(w * h * 4) });
  const tx = () => { const t = new T.DataTexture(new Uint8Array(w * h * 4), w, h, T.RGBAFormat, T.UnsignedByteType); t.magFilter = t.minFilter = T.LinearFilter; t.colorSpace = T.NoColorSpace; return t; }; L2.ta = tx(); L2.tb = tx(); uni.uL.value = L2.ta; uni.uA.value = L2.tb; return true;
}
/** Puts what is wanted on screen step by step, so light and fog melt instead of jumping. */
function lightStep(k) {
  let more = false; for (const [now, to, t] of [[L2.fa, L2.a, L2.ta], [L2.fb, L2.b, L2.tb]]) { const o = t.image.data; for (let i = 0; i < to.length; i++) { const d = to[i] - now[i]; if (d > 0.004 || d < -0.004) { now[i] += d * k; more = true; } else now[i] = to[i]; o[i] = now[i] * 255; } t.needsUpdate = true; } L2.busy = more;
}

/* ---------- Many pieces of one kind, drawn at once ---------- */
/** Cuts a flat outline [x, y, ...] into triangles, as indexes of its points. */
function ears(l) {
  const n = l.length / 2, idx = Array.from({ length: n }, (_, i) => i), out = []; let area = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n; area += l[2 * i] * l[2 * j + 1] - l[2 * j] * l[2 * i + 1]; } if (area < 0) idx.reverse();
  const cross = (a, b, c) => (l[2 * b] - l[2 * a]) * (l[2 * c + 1] - l[2 * a + 1]) - (l[2 * b + 1] - l[2 * a + 1]) * (l[2 * c] - l[2 * a]), inside = (a, b, c, q) => cross(a, b, q) >= 0 && cross(b, c, q) >= 0 && cross(c, a, q) >= 0;
  for (let guard = 0; idx.length > 3 && guard < 4000; guard++) {
    let cut = false; for (let i = 0; i < idx.length; i++) { const a = idx[(i + idx.length - 1) % idx.length], b = idx[i], c = idx[(i + 1) % idx.length]; if (cross(a, b, c) <= 0 || idx.some(q => q !== a && q !== b && q !== c && inside(a, b, c, q))) continue; out.push(a, b, c); idx.splice(i, 1); cut = true; break; }
    if (!cut) { for (let i = 1; i < idx.length - 1; i++) out.push(idx[0], idx[i], idx[i + 1]); idx.length = 0; }
  }
  if (idx.length === 3) out.push(idx[0], idx[1], idx[2]); return out;
}
/** The floor of spaces that are not whole squares or hexagons, as one piece. */
let cutM = null;
function cutFloors(list) {
  if (cutM) { still.remove(cutM); cutM.geometry.dispose(); cutM.dispose(); cutM = null; } if (!list.length) return;
  const pos = [], col = [], ix = []; for (const o of list) for (const l of o.s) { if (!Array.isArray(l) || l.length < 6) continue; const at = pos.length / 3; for (let i = 0; i < l.length; i += 2) { pos.push(l[i] * U, o.y + 0.002, l[i + 1] * U); col.push(o.c.r, o.c.g, o.c.b); } const t = ears(l); for (let i = 0; i < t.length; i += 3) ix.push(at + t[i], at + t[i + 2], at + t[i + 1]); }
  if (!ix.length) return; const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(pos.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setAttribute("color", new T.Float32BufferAttribute(col, 3)); g.setIndex(ix); g.setAttribute("aBorn", new T.InstancedBufferAttribute(new Float32Array([-9]), 1));
  cutM = new T.InstancedMesh(g, mats.floor, 1); cutM.setMatrixAt(0, new T.Matrix4()); cutM.instanceColor = new T.InstancedBufferAttribute(new Float32Array([1, 1, 1]), 3); cutM.frustumCulled = false; cutM.receiveShadow = true; still.add(cutM);
}
/** The space on each side of a wall, whether it follows the grid or runs free. */
const endsOf = e => A.ends ? A.ends(e) : e.split("|");
function put(kind, mat, x, y, z, rot, col, s = 1, sy = s, when = 0, shade = 1) { const id = kind + "|" + mat, b = batches[id] || (batches[id] = { kind, mat, n: 0, l: [] }); b.l.push(x, y, z, rot, s, sy, col.r * shade, col.g * shade, col.b * shade, when); b.n++; }
function flush() {
  for (const id in batches) {
    const b = batches[id]; if (b.n && (!b.m || b.cap < b.n || b.geo !== kit[b.kind])) {
      if (b.m) { still.remove(b.m); b.m.geometry.dispose(); b.m.dispose(); } b.cap = Math.ceil(b.n * 1.4) + 8; b.geo = kit[b.kind]; const g = new T.BufferGeometry(); for (const k of ["position", "normal", "color"]) g.setAttribute(k, b.geo.attributes[k].clone()); b.born = new T.InstancedBufferAttribute(new Float32Array(b.cap), 1); g.setAttribute("aBorn", b.born);
      b.m = new T.InstancedMesh(g, mats[b.mat], b.cap); b.m.frustumCulled = false; b.m.castShadow = !["water", "ember"].includes(b.mat) && !/^(tile|soft|under)/.test(b.kind); b.m.receiveShadow = true; b.m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(b.cap * 3), 3); still.add(b.m);
    }
    if (!b.m) continue; b.m.visible = b.n > 0; b.m.count = b.n;
    for (let i = 0, o = 0; i < b.n; i++, o += 10) { const l = b.l; tmpM.compose(tmpV.set(l[o], l[o + 1], l[o + 2]), tmpQ.setFromAxisAngle(UP, l[o + 3]), tmpS.set(l[o + 4], l[o + 5], l[o + 4])); tmpM.toArray(b.m.instanceMatrix.array, i * 16); const c = b.m.instanceColor.array; c[3 * i] = l[o + 6]; c[3 * i + 1] = l[o + 7]; c[3 * i + 2] = l[o + 8]; b.born.array[i] = l[o + 9]; }
    b.m.instanceMatrix.needsUpdate = b.m.instanceColor.needsUpdate = b.born.needsUpdate = true; b.l = []; b.n = 0;
  }
}

/* ---------- Where things are ---------- */
const topOf = k => A.fl(k) * FLOOR + (+model.cells[k]?.e || 0) * STEP - (model.cells[k]?.k === "water" ? 0.12 : 0);
const at3 = k => { if (typeof k === "object") return k; const p = A.xy(k); return { x: p.x * U, z: p.y * U, y: topOf(k) }; };
const PAPER = /^#?(f3e3c3)$/i, STONE = "#a3988a";
/** What the ground is made of, guessed from its color: grass, earth, or paving stones. */
function groundOf(x, g) {
  let c = A.col(x.col, ["cover", "full", "rough", "wall", "danger", "water"].includes(x.k) ? "" : A.col(g.col, "")); if (!c || PAPER.test(c)) return { c: C(STONE), is: "tile" };
  const k = C(c), h = k.getHSL({}, T.SRGBColorSpace); if (h.s > 0.16 && h.h > 0.17 && h.h < 0.47) return { c: k.multiplyScalar(0.8), is: "grass" }; if (h.s > 0.34 && h.h > 0.03 && h.h < 0.14 && h.l < 0.6) return { c: k.multiplyScalar(0.85), is: "earth" }; if (h.s > 0.28 && h.h > 0.07 && h.h <= 0.17 && h.l >= 0.6) return { c: k.multiplyScalar(0.92), is: "sand" }; if (h.l > 0.86 && h.s < 0.6) return { c: k, is: "snow" }; return { c: k, is: "tile" };
}

/* ---------- Building the map ---------- */
function shownCells(m) {
  const F = m.floor || 0, out = []; for (const k in m.cells) { const f = A.fl(k); if (f === F) out.push(k); else if (F > 0 && f >= 0 && f < F) { let ok = true; for (let g = f + 1; g <= F && ok; g++) { const x = m.cells[A.on(k, g)]; if (x && !x.gap) ok = false; } if (ok) out.push(k); } } return out;
}
function build(m, fresh) {
  const now = uni.uT.value, keys = shownCells(m), set = new Set(keys), cells = m.cells, pic = m.bg && uni.uPic.value !== glow, wallC = C("#96897b"), woodC = C("#ffffff"), next = new Set();
  const F = m.floor || 0, low = F < 0 ? -1 : 0;
  const when = k => { next.add(k); let b = born.get(k); if (b == null) { b = fresh ? -9 : now + rnd(seed(k)) * 0.16; born.set(k, b); } return b; };
  const cuts = []; let grassy = 0; for (const k of keys) if (groundOf(cells[k], A.kind(cells[k].k)).is === "grass") grassy++;
  for (const k of keys) {
    const x = cells[k], g = A.kind(x.k), p = at3(k), s = seed(k), r = rnd(s), gr = groundOf(x, g), b = when(k), turn = A.square() ? (s % 4) * Math.PI / 2 : (s % 6) * Math.PI / 3, c = gr.c.clone().multiplyScalar(0.88 + r * 0.24), hid = x.h ? 0.45 : 1, f = A.fl(k);
    if (x.gap) put("grate", "scatter", p.x, p.y - 0.02, p.z, 0, woodC, 1.25, 1, b);
    else if (x.k === "wall") put("rockface", "wall", p.x, p.y, p.z, turn, wallC, 1, 0.9 + r * 0.2, b, hid * 0.8);
    else {
      const flatPic = pic && f === 0 && x.k === "open" && !x.col;
      if (x.k === "water") { put("soft", "floor", p.x, p.y - 0.16, p.z, 0, C("#5d6a63"), 1, 1, b, hid); put("flat", "water", p.x, p.y, p.z, 0, C(A.col(x.col, A.col(g.col, "#6fa9c4"))).multiplyScalar(x.dp > 2 ? 0.42 : x.dp > 1 ? 0.62 : 0.85), 1.05, 1, b, hid); }
      else if (x.k === "danger") { put("soft", "ember", p.x, p.y - 0.05, p.z, 0, C(A.col(x.col, "#ff6a21")), 0.99, 1, b); put("tile" + (s % 6), "floor", p.x, p.y - 0.005, p.z, turn, C("#4d3f39"), 0.94, 1, b, hid); put("stake", "scatter", p.x, p.y, p.z, r * 6, C("#8d7f74"), 1, 1, b); }
      else if (Array.isArray(x.s) && x.s.length) cuts.push({ s: x.s, y: p.y, c: c.clone().multiplyScalar(hid) });   // a space a slanted or round wall cuts through: only its real outline is floor
      else put(flatPic || gr.is !== "tile" ? "soft" : "tile" + (s % 6), flatPic ? "pic" : "floor", p.x, p.y, p.z, gr.is === "tile" && !flatPic ? turn : 0, c, 1, 1, b, hid);
      if (gr.is === "grass") put("tuft", "scatter", p.x, p.y, p.z, r * 6, c.clone().multiplyScalar(1.12), 0.9 + r * 0.4, 0.7 + r * 0.7, b);
      if (x.k === "rough") put("rubble", "scatter", p.x, p.y, p.z, r * 6, gr.is === "tile" ? C("#9d9184") : c, 1.1, 1, b);
      if (x.k === "cover") put(gr.is === "grass" || grassy > keys.length / 3 ? "rubble" : "crates", "scatter", p.x, p.y, p.z, r * 6, gr.is === "grass" ? C("#8d867b") : woodC, gr.is === "grass" ? 1.7 : 1, gr.is === "grass" ? 2.2 : 1, b, hid);
      if (x.k === "full" || (g.cover === 2 && !["wall", "full"].includes(x.k))) { const tree = gr.is === "grass" || grassy > keys.length / 3; put(tree ? "tree" : "pillar", "scatter", p.x, p.y, p.z, r * 6, tree ? woodC : C("#aaa093"), 1, 0.95 + r * 0.1, b, hid); }   // green ground grows a tree, whatever the rest of the map is
    }
    // The ground under it, wherever a side can be seen.
    if (f >= 0 && f <= F && !x.gap && !x.s) { const thick = f > 0 && !(+x.e) ? 0.14 : p.y - f * FLOOR + (low ? 0.4 : 0.34); if (f > 0 || +x.e > 0 || A.near(k).some(n => !set.has(n) || topOf(n) < p.y - 0.05)) put("under", "wall", p.x, p.y - 0.09 - thick / 2, p.z, 0, C(gr.is === "tile" ? "#6f655a" : "#5e4a35"), 1, thick, b, hid); }
  }
  for (const k of [...born.keys()]) if (!next.has(k)) born.delete(k);
  cutFloors(cuts);
  // Walls and what else stands between two spaces.
  const posts = new Map(), P = kit.P, seenDoors = new Set(), note = (x, z, y, h, b) => { const id = Math.round(x * 50) + "," + Math.round(z * 50) + "," + Math.round(y * 9), w = posts.get(id); if (!w || w.h < h) posts.set(id, { x, z, y, h, b }); };
  for (const e in m.edges) {
    const z = A.e(m.edges[e]), s = A.side(e), [a, b] = endsOf(e), ws = e.startsWith("w:") && s ? clamp(Math.hypot(s[2] - s[0], s[3] - s[1]) * U / kit.E, 0.35, 2) : 1; if (!s || !(set.has(a) || set.has(b)) || A.fl(a) !== F && !(set.has(a) && set.has(b))) continue;
    const ya = set.has(a) ? topOf(a) : -9, yb = set.has(b) ? topOf(b) : -9, hi = Math.max(ya, yb), lo = Math.min(ya < -8 ? hi : ya, yb < -8 ? hi : yb), x = (s[0] + s[2]) / 2 * U, y = (s[1] + s[3]) / 2 * U, rot = -Math.atan2(s[3] - s[1], s[2] - s[0]), bn = Math.max(set.has(a) ? born.get(a) ?? -9 : -9, set.has(b) ? born.get(b) ?? -9 : -9), q = seed(e), flip = q % 2 ? Math.PI : 0;
    if (z.k === "door") { doorAt(e, z, x, hi, y, rot, m.edit); seenDoors.add(e); note(s[0] * U, s[1] * U, lo, hi - lo + WALL, bn); note(s[2] * U, s[3] * U, lo, hi - lo + WALL, bn); continue; }
    if (z.k === "low" || z.k === "window") { put("low", "wall", x, hi, y, rot, wallC, ws, 1, bn, 0.92 + rnd(q) * 0.16); if (z.k === "window") { put("bars", "scatter", x, hi, y, rot, woodC, 1, 1, bn); note(s[0] * U, s[1] * U, lo, hi - lo + WALL, bn); note(s[2] * U, s[3] * U, lo, hi - lo + WALL, bn); } continue; }
    put("wall" + q % 4, "wall", x, lo, y, rot + flip, wallC, ws, (hi - lo + WALL) / WALL, bn, 0.92 + rnd(q) * 0.16); note(s[0] * U, s[1] * U, lo, hi - lo + WALL, bn); note(s[2] * U, s[3] * U, lo, hi - lo + WALL, bn);
  }
  posts.forEach(p => put("post", "wall", p.x, p.y, p.z, rnd(p.x * 9 + p.z * 7), wallC, 1, p.h / WALL, p.b, 0.95));
  for (const [e, d] of doors) if (!seenDoors.has(e)) { still.remove(d.g); doors.delete(e); }
  if (window.BHLOOK) { if (window.BHGROUND) BHGROUND.build({ A, U, m, keys, set, batches, still, doors, kit, topOf, groundOf, cutFloors, WALL, pic }); else if (window.BHGROUND !== 0) { window.BHGROUND = 0; import("./three/map/ground.js").then(g => { window.BHGROUND = g; sig = ""; if (model) show(model, who); }, e => console.warn("The new ground could not start.", e)); } }   /* the look: one ground and real walls (three/map/ground.js) */
  flush(); shadowSoon();
}
function doorAt(e, z, x, y, zz, rot, edit) {
  const metal = /iron|steel|metal|brass|bronze/i.test(z.desc || "") || !!z.lock, to = z.open ? 1.72 : z.ajar ? 0.42 : 0; let d = doors.get(e);
  if (d && d.metal !== metal) { still.remove(d.g); d = null; }
  if (!d) { const g = new T.Group(), fr = new T.Mesh(kit.frame, wallMat()), lf = new T.Mesh(metal ? kit.iron : kit.oak, mats.prop), piv = new T.Group(), lock = new T.Mesh(kit.lock, mats.metal); piv.position.x = -kit.doorW / 2; piv.add(lf); lock.position.set(kit.doorW * 0.86, 0.36, 0.06); piv.add(lock); g.add(fr, piv); for (const o of [fr, lf]) { o.castShadow = o.receiveShadow = true; } still.add(g); d = { g, piv, lock, metal, a: to, v: 0 }; doors.set(e, d); }
  d.g.position.set(x, y, zz); d.g.rotation.y = rot; d.lock.visible = !!(edit && z.lock); if (d.to !== to) { d.to = to; wake(1600); }
}
let wallM = null; const wallMat = () => { if (!wallM) { wallM = lit(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, color: "#96897b" }), { thick: 1 }); } return wallM; };
let shadowT = 0, shadowSkip = false; const shadowSoon = (ms = 700) => { shadowT = Math.max(shadowT, performance.now() + ms); wake(ms + 60); };

/* ---------- How bright each space is, and what is remembered ---------- */
/** Fog that follows the walls: a picture of what is seen right now (red) and what was ever seen (green), from the outlines the page sends. Without them the spaces decide. */
let seeSig = "", seeTex = null;
function seeImage(m) {
  if (m.edit || !m.look || !A.bits) { uni.uSeeOn.value = 0; seeSig = ""; return; }
  const keys = shownCells(m), B = m.been, id = sig + JSON.stringify(m.look) + (B ? B.b + "," + B.x + "," + B.y : "") + keys.filter(k => m.cells[k].all).join(); if (id === seeSig) return; seeSig = id;
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; const grow = (x, y) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }; for (const k of keys) { const p = A.xy(k); grow(p.x, p.y); } for (const l of Object.values(m.look)) for (let i = 0; i + 1 < l.length; i += 2) grow(l[i], l[i + 1]);
  if (x0 > x1) { uni.uSeeOn.value = 0; return; } x0 -= A.w * 2; y0 -= A.w * 2; x1 += A.w * 2; y1 += A.w * 2;
  const px = Math.min(8 / A.w, 2048 / (x1 - x0), 2048 / (y1 - y0)), cv = document.createElement("canvas"); cv.width = Math.max(2, Math.ceil((x1 - x0) * px)); cv.height = Math.max(2, Math.ceil((y1 - y0) * px)); const g = cv.getContext("2d"); g.fillStyle = "#000"; g.fillRect(0, 0, cv.width, cv.height); g.globalCompositeOperation = "lighter";
  if (B && B.w > 0 && B.h > 0) { const bits = A.bits(B), small = document.createElement("canvas"); small.width = B.w; small.height = B.h; const sg = small.getContext("2d"), im = sg.createImageData(B.w, B.h); for (let i = 0; i < B.w * B.h; i++) { im.data[4 * i + 1] = bits[i] ? 255 : 0; im.data[4 * i + 3] = 255; } sg.putImageData(im, 0, 0); g.imageSmoothingEnabled = true; g.drawImage(small, (B.x - x0) * px, (B.y - y0) * px, B.w * B.n * px, B.h * B.n * px); }
  const path = l => { g.beginPath(); for (let i = 0; i + 1 < l.length; i += 2) g[i ? "lineTo" : "moveTo"]((l[i] - x0) * px, (l[i + 1] - y0) * px); g.closePath(); };
  g.fillStyle = g.strokeStyle = "#ffff00"; g.lineJoin = "round"; g.lineWidth = A.w * 0.18 * px; for (const l of Object.values(m.look)) { if (!Array.isArray(l) || l.length < 6) continue; path(l); g.fill(); g.stroke(); }
  for (const k of keys) { const x = m.cells[k]; if (!x.all) continue; if (Array.isArray(x.s) && x.s.length) for (const l of x.s) { path(l); g.fill(); g.stroke(); } else { const p = A.xy(k), r = A.w * 0.62; g.fillRect((p.x - r - x0) * px, (p.y - r - y0) * px, 2 * r * px, 2 * r * px); } }
  seeTex?.dispose(); seeTex = new T.CanvasTexture(cv); seeTex.flipY = false; seeTex.colorSpace = T.NoColorSpace; seeTex.magFilter = seeTex.minFilter = T.LinearFilter; seeTex.generateMipmaps = false; uni.uSee.value = seeTex; Object.assign(uni.uSeeBox.value, { x: x0 * U, y: y0 * U, z: (x1 - x0) * U, w: (y1 - y0) * U }); uni.uSeeOn.value = 1; wake();
}
const AMB = { bright: [1, 1, 1], dim: [0.34, 0.4, 0.58], dark: [0.045, 0.05, 0.085] };
function light(m) {
  const F = m.floor || 0, edit = !!m.edit, keys = shownCells(m); if (!keys.length) return;
  const gl = m.tokens.map(t => ({ t, g: edit ? A.glow(t.id) : t.glow })).filter(x => x.t.at && x.g && !x.g.off && A.fl(x.t.at) === F && !(edit && x.t.hide));
  const id = sig + m.light + JSON.stringify([gl.map(x => [x.t.at, x.g]), (m.mine || []).map(i => { const t = m.tokens.find(y => y.id === i); return t && [t.at, t.dark]; }), edit ? m.lit ? [...m.lit].length + [...m.lit].join() : "" : keys.filter(k => m.cells[k].d).join(), m.areas.map(a => a.light ? a.light + Object.keys(a.cells).length : "")]); if (id === lightSig) return; lightSig = id;
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const k of keys) { const [c, r] = A.rc(k); x0 = Math.min(x0, c); x1 = Math.max(x1, c); y0 = Math.min(y0, r); y1 = Math.max(y1, r); } x0 -= 2; y0 -= 2; x1 += 2; y1 += 2;
  const w = 2 * (x1 - x0 + 1) + 1, h = y1 - y0 + 1, sq = A.square(), rh = sq ? 1 : 1.5 / Math.sqrt(3), big = lightImage(w, h) || L2.x0 !== x0 || L2.y0 !== y0 || L2.who !== who; Object.assign(L2, { x0, y0, who });
  // Each space covers 2 dots across; every other row of hexes starts half a space further.
  Object.assign(uni.uBox.value, sq ? { x: x0, y: y0, z: w / 2, w: h } : { x: x0, y: (y0 * rh + 1 / Math.sqrt(3)) - rh / 2, z: w / 2, w: h * rh });
  const a = L2.a.fill(0), b = L2.b.fill(0), all = AMB[m.light] || AMB.bright, own = A.areaOf(m, "light"), lines = gl.length ? A.linesOf(m).hard : [], lampAt = {}, mild = edit ? 0.5 : 0;
  if (edit) for (let i = 3; i < a.length; i += 4) a[i] = 0.5;
  for (const { t, g } of gl) { const c = C(A.col(g.col, "#ffb14a")), r1 = +g.r1 || 0, r2 = Math.min(40, +g.r2 || 1), pw = m.light === "bright" ? 0.55 : 1.25; for (const k of A.disc(t.at, r2)) { if (!m.cells[k] || !A.sees(lines, t.at, k, m.cells)) continue; const n = A.dist(t.at, k), f = pw * (n <= r1 ? 1 - 0.35 * n / (r1 + 1) : 0.62 * (1 - (n - r1) / (r2 - r1 + 1))), o = lampAt[k] = lampAt[k] || [0, 0, 0]; o[0] += (0.35 + c.r * 0.65) * f; o[1] += (0.35 + c.g * 0.65) * f; o[2] += (0.35 + c.b * 0.65) * f; } }
  const us = (m.mine || []).map(i => m.tokens.find(t => t.id === i)).filter(t => t?.at);
  for (const k of keys) {
    const [c, r] = A.rc(k), x = m.cells[k], am = AMB[own[k]] || all, lp = lampAt[k], v = edit ? (x.h ? 0.6 : m.lit && !m.lit.has(k) ? 0.62 : 1) : x.d ? 0.3 : 1; let near = 0; for (const u of us) { const n = A.dist(u.at, k), far = Math.max(1, +u.dark || 0); if (n <= far) near = Math.max(near, 0.42 * (1 - n / (far + 2))); }
    const i0 = 2 * (c - x0) + (sq ? 0 : r & 1); for (const i of [i0, i0 + 1]) { const o = 4 * ((r - y0) * w + i); if (o < 0 || o + 3 >= a.length) continue; if (lp) { a[o] = Math.min(1, lp[0]); a[o + 1] = Math.min(1, lp[1]); a[o + 2] = Math.min(1, lp[2]); } a[o + 3] = v; for (let j = 0; j < 3; j++) b[o + j] = Math.min(1, Math.max(am[j], near) * (1 - mild) + mild); b[o + 3] = 1; }
  }
  // Rock and empty space take the light of what is beside them, so walls never fade at their foot.
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = 4 * (y * w + x); if (b[o + 3]) continue; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = 4 * ((y + dy) * w + x + dx); if (x + dx < 0 || x + dx >= w || y + dy < 0 || y + dy >= h || b[q + 3] !== 1) continue; for (let j = 0; j < 3; j++) { b[o + j] = Math.max(b[o + j], b[q + j]); a[o + j] = Math.max(a[o + j], a[q + j] * 0.8); } } }
  if (big) { L2.fa.set(a); L2.fb.set(b); } L2.busy = true;
  // The strongest three lights also shade the walls and figures near them.
  lamps.forEach((p, i) => { const x = gl[i]; p.userData.on = !!x; if (!x) { p.intensity = 0; return; } const q = at3(x.t.at); p.position.set(q.x, q.y + 0.85, q.z); p.color.set(A.col(x.g.col, "#ffb14a")); p.distance = Math.max(4, +x.g.r2 || 4); p.userData.v = m.light === "bright" ? 2.2 : 5; p.intensity = p.userData.v; }); if (window.BHLOOK) BHLOOK.lamps({ m, gl, A, at3, x0, y0 });
  wake(900);
}

/* ---------- People and things ---------- */
const BASE = { r: 0.36, h: 0.075 };
let baseGeo = null, ringGeo = null, cardGeo = null;
function baseParts() { if (baseGeo) return; baseGeo = join([part(lathe([[0, 0], [BASE.r, 0], [BASE.r, 0.035], [BASE.r * 0.93, BASE.h], [0, BASE.h]], 28), "#2b2724")]); ringGeo = ring(BASE.r * 0.965, 0.018, 6, 32); ringGeo.rotateX(Math.PI / 2); }
/** A photo on a card with a round top, like a paper figure. */
function cardShape() { if (cardGeo) return cardGeo; const w = 0.31, h = 0.8, p = [], uv = [], ix = [], out = []; for (let i = 0; i <= 14; i++) { const a = Math.PI * i / 14; out.push([Math.cos(a) * w, h - w + Math.sin(a) * w]); } out.push([-w, 0], [w, 0]); p.push(0, h / 2, 0); uv.push(0.5, 0.5); out.forEach(([x, y]) => { p.push(x, y, 0); uv.push(0.5 + x / (2 * w), clamp((y - (h - 2 * w)) / (2 * w), 0, 1)); }); for (let i = 1; i <= out.length; i++) ix.push(0, i, i % out.length + 1); const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(p, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); return cardGeo = g; }
const pics = new Map();
function picture(src) { let t = pics.get(src); if (!t) { t = new T.TextureLoader().load(src, () => wake()); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; pics.set(src, t); if (pics.size > 80) { const k = pics.keys().next().value; pics.get(k).dispose(); pics.delete(k); } } return t; }
const cached = (id, make) => { let g = geoOf.get(id); if (!g) { g = make(); geoOf.set(id, g); } return g; };
const ghostly = (mat, o) => { const c = lit(mat.clone(), mat.map ? {} : { local: 1 }); c.transparent = true; c.opacity = o; return c; };
/* ---------- Animals, carts and carriages: plain shapes until better models take their place. They face +z, 1 unit = 1 step. ---------- */
const RIG = { carriage: { l: 2.2, w: 1.3, h: 1.2, lead: 2.3 }, wagon: { l: 2.6, w: 1.4, h: 0.72, lead: 2.5 }, cart: { l: 1.5, w: 1.1, h: 0.66, lead: 1.7 }, animal: { l: 1.4, w: 0.55, h: 0.95, lead: 0 } };
const SEAT = { carriage: { drive: 0.66, top: 1.14, in: 0.36 }, wagon: { drive: 0.66, top: 0.44 }, cart: { drive: 0.6, top: 0.42 }, animal: { saddle: 0.6, behind: 0.6 } };
const COAT = { horse: ["#7b4a2a", "#5f3820", "#a9825c", "#3b322e", "#8f8a84"], ox: ["#8a6a4a"], lizard: ["#5f7a45"], wolf: ["#777c84"], boar: ["#5b4034"] };
function rigShape(t, col) {
  const g = t.rig, z = RIG[g.k] || RIG.cart, out = [], P = (geo, c, at, rot, size) => out.push(part(geo, c, at, rot, size));
  if (g.k === "animal") {
    const T0 = COAT[g.look] || COAT.horse, c = A.col(t.tone, T0[[...t.id].reduce((n, x) => n + x.charCodeAt(0), 0) % T0.length]), low = g.look === "lizard" || g.look === "boar" || g.look === "wolf", y = low ? 0.4 : 0.52, fat = g.look === "ox" ? 1.2 : g.look === "boar" ? 1.1 : 0.95, hoof = "#2a1c14";
    P(ball(0.2, 14, 10), c, [0, y, -0.02], [0, 0, 0], [fat * 0.9, 0.95, 2.3]); P(ball(0.19, 12, 9), c, [0, y + 0.02, 0.26], [0, 0, 0], [fat, 1.05, 1]); P(ball(0.19, 12, 9), c, [0, y + 0.02, -0.3], [0, 0, 0], [fat, 1.05, 1]);
    for (const [x, q] of [[-1, 0.28], [1, 0.28], [-1, -0.34], [1, -0.34]]) { P(cyl(0.055, 0.035, y, 7), c, [x * 0.12 * fat, y / 2, q]); P(cyl(0.042, 0.05, 0.06, 7), hoof, [x * 0.12 * fat, 0.03, q]); }
    if (g.look === "horse" || !COAT[g.look]) { P(cyl(0.075, 0.13, 0.44, 9), c, [0, y + 0.24, 0.46], [0.65, 0, 0]); P(ball(0.095, 10, 8), c, [0, y + 0.41, 0.66], [0.5, 0, 0], [0.8, 0.85, 1.75]); P(box(0.035, 0.42, 0.09), hoof, [0, y + 0.3, 0.39], [0.65, 0, 0]); for (const x of [-1, 1]) P(cone(0.024, 0.07, 5), c, [x * 0.045, y + 0.5, 0.55]); P(cyl(0.045, 0.015, 0.4, 7), hoof, [0, y - 0.1, -0.55], [-0.35 + Math.PI, 0, 0]); }
    else if (g.look === "ox") { P(ball(0.13, 10, 8), c, [0, y + 0.08, 0.56], [0.3, 0, 0], [0.95, 0.95, 1.35]); for (const x of [-1, 1]) P(cone(0.03, 0.22, 6), "#efe6d2", [x * 0.17, y + 0.2, 0.56], [0, 0, x * -1.1]); P(cyl(0.02, 0.015, 0.36, 6), hoof, [0, y - 0.08, -0.52]); }
    else if (g.look === "lizard") { P(ball(0.11, 10, 8), c, [0, y + 0.08, 0.62], [0, 0, 0], [1, 0.7, 2]); P(cone(0.13, 0.75, 9), c, [0, y - 0.04, -0.78], [-Math.PI / 2 - 0.15, 0, 0]); for (let i = 0; i < 6; i++) P(cone(0.04, 0.1, 5), "#3f552c", [0, y + 0.22, 0.34 - i * 0.16]); }
    else { P(ball(0.13, 10, 8), c, [0, y + 0.12, 0.54], [0, 0, 0], [0.95, 0.9, 1.1]); P(cyl(0.05, 0.075, 0.2, 8), c, [0, y + 0.08, 0.7], [Math.PI / 2, 0, 0]); for (const x of [-1, 1]) { P(cone(0.04, 0.1, 5), c, [x * 0.075, y + 0.27, 0.5]); if (g.look === "boar") P(cone(0.018, 0.12, 5), "#efe6d2", [x * 0.07, y + 0.1, 0.74]); } P(cyl(g.look === "wolf" ? 0.06 : 0.02, 0.02, 0.32, 7), c, [0, y, -0.58], [-2.4, 0, 0]); }
    if (g.war) P(cyl(0.215, 0.215, 0.5, 16), "#7d2323", [0, y + 0.02, -0.02], [Math.PI / 2, 0, 0], [fat * 0.94, 1, 0.98]); if (!g.on) { P(ball(0.13, 12, 8), "#4a2a18", [0, y + 0.19, 0], [0, 0, 0], [0.95, 0.42, 1.35]); P(ball(0.06, 8, 6), "#4a2a18", [0, y + 0.23, -0.15], [0, 0, 0], [1.4, 0.8, 0.7]); for (const x of [-1, 1]) P(box(0.02, 0.24, 0.05), "#2a1c14", [x * 0.205 * fat, y - 0.02, 0.02]); }
    else { P(box(0.44 * fat, 0.06, 0.06), "#2a1c14", [0, y + 0.1, 0.36]); for (const x of [-1, 1]) P(cyl(0.012, 0.012, 1.3, 5), "#2a1c14", [x * 0.17, y - 0.02, -0.42], [Math.PI / 2, 0, 0]); }
    return out;
  }
  const L = z.l, W = z.w, trim = "#3a2415", wheels = g.k === "cart" ? [0] : [-L * 0.3, L * 0.27];
  for (const q of wheels) { P(cyl(0.03, 0.03, W + 0.1, 7), trim, [0, 0.27, q], [0, 0, Math.PI / 2]); for (const x of [-1, 1]) { P(new T.TorusGeometry(0.24, 0.035, 6, 18), "#2a1c14", [x * (W / 2 + 0.02), 0.27, q], [0, Math.PI / 2, 0]); for (let i = 0; i < 4; i++) P(box(0.03, 0.46, 0.03), "#7a5a38", [x * (W / 2 + 0.02), 0.27, q], [i * Math.PI / 4, 0, 0]); P(cyl(0.05, 0.05, 0.09, 8), "#8a8178", [x * (W / 2 + 0.03), 0.27, q], [0, 0, Math.PI / 2]); } }
  P(box(W * 0.8, 0.08, L * 0.96), trim, [0, 0.36, 0]); P(box(0.07, 0.07, z.lead - L / 2 + 0.35), trim, [0, 0.36, L / 2 + (z.lead - L / 2) / 2]); P(box((g.k === "cart" ? 0.6 : 0.95), 0.06, 0.06), trim, [0, 0.4, L / 2 + 0.16]);
  if (g.k === "carriage") {
    const b = -0.21, l = L - 0.46; P(box(W - 0.06, 0.72, l), col, [0, 0.76, b]); P(box(W + 0.06, 0.06, l + 0.08), trim, [0, 1.13, b]); P(box(W - 0.02, 0.05, l + 0.04), trim, [0, 0.72, b]);
    for (const x of [-1, 1]) { P(box(0.03, 0.62, 0.5), "#6b4226", [x * (W / 2 - 0.02), 0.74, b]); for (const q of [-0.55, 0, 0.55]) P(box(0.035, 0.24, 0.3), "#1d2530", [x * (W / 2 - 0.015), 0.92, b + q]); P(cyl(0.05, 0.05, 0.12, 8), "#e8b54a", [x * (W / 2 + 0.02), 0.86, l / 2 + b + 0.02]); P(box(0.03, 0.08, l), "#8a6a3a", [x * (W / 2 - 0.02), 1.2, b]); }
    P(box(W * 0.74, 0.1, 0.36), "#5a3820", [0, 0.62, L / 2 - 0.3]); P(box(W * 0.74, 0.3, 0.05), "#5a3820", [0, 0.5, L / 2 - 0.05]);
  } else {
    P(box(W, 0.05, L), "#6b4a2e", [0, 0.42, 0]); for (const x of [-1, 1]) { P(box(0.05, 0.24, L), col, [x * W / 2, 0.55, 0]); } P(box(W, 0.24, 0.05), col, [0, 0.55, -L / 2]); P(box(W, 0.24, 0.05), col, [0, 0.55, L / 2]); P(box(W * 0.86, 0.06, 0.26), "#5a3820", [0, 0.62, L / 2 - 0.3]);
  }
  return out;
}
function makeMini(t) {
  baseParts(); const g = new T.Group(), body = new T.Group(), thing = t.kind === "thing", col = A.col(t.col, A.col(t.color, thing ? "#8a5a10" : t.kind === "foe" ? "#8c1c13" : "#3d5a80")), faint = t.hide || t.sneak ? 0.5 : 0, own = []; let tall = 0.95;
  const add = (geo, mat, y = 0) => { if (faint) { mat = ghostly(mat, faint); own.push(mat); } const m = new T.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; m.position.y = y; body.add(m); return m; };
  const mini = !thing && t.mini && miniGet(t.mini, () => { const x = minis.get(t.id); if (x) { x.look = ""; A.redraw(); } });
  if (t.rig) { add(cached("r" + [t.rig.k, t.rig.look, t.rig.war, t.rig.on ? 1 : 0, t.tone, col, t.rig.k === "animal" ? t.id : ""].join("|"), () => join(rigShape(t, col))), mats.prop); tall = (RIG[t.rig.k] || RIG.cart).h; }
  else if (thing && !A.pic(t.pic)) { const icon = PROPS[t.icon] ? t.icon : "star"; add(cached("p" + icon + (icon === "barrel" || icon === "flag" ? col : ""), () => join(PROPS[icon]())), mats.prop); tall = { tree: 1.4, pine: 1.55, palm: 1.6, cactus: 0.95, deadtree: 1.35, well: 1.2, shelf: 1.05, column: 1.2, sign: 0.95, boulder: 0.6, bed: 0.5, chair: 0.7, grave: 0.62, crate: 0.45, anvil: 0.5, fence: 0.55, crystal: 0.75, flag: 1.2, ladder: 1.5, statue: 1.05, portal: 0.95, lamp: 0.8, camp: 0.65, table: 0.45, altar: 0.55, barrel: 0.48, chest: 0.42 }[icon] || 0.35; }
  else {
    add(baseGeo, mats.prop); const rm = lit(new T.MeshStandardMaterial({ color: col, roughness: 0.5, emissive: C(col), emissiveIntensity: 0.25 }), {}); own.push(rm); const r = new T.Mesh(ringGeo, rm); r.position.y = 0.05; body.add(r);
    if (mini) { const f = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: t.miniLook?.metal ? 0.6 : 0.05, color: mini.colored ? "#ffffff" : A.col(t.miniLook?.col, "#b9b2a6") }); own.push(lit(f, { local: 1 })); const x = add(mini.geo, f, BASE.h * 0.8), s = clamp(+t.miniLook?.size || 1, 0.4, 2.5); x.scale.setScalar(s); x.rotation.y = (+t.miniLook?.turn || 0) * Math.PI / 180; tall = mini.h * s + 0.1; }
    else if (A.pic(t.cut)) { const tx = picture(t.cut), f = lit(new T.MeshStandardMaterial({ map: tx, side: T.DoubleSide, alphaTest: 0.4, roughness: 0.75, emissive: "#ffffff", emissiveMap: tx, emissiveIntensity: 0.14 }), {}); own.push(f); const geo = cached("cutout", () => new T.PlaneGeometry(0.9, 0.9).translate(0, 0.45, 0)); add(geo, f, BASE.h); tall = 0.95; }   // a photo with its background cut away stands on the base by itself
  else if (A.pic(t.pic)) { const f = lit(new T.MeshStandardMaterial({ map: picture(t.pic), side: T.DoubleSide, roughness: 0.7, emissive: "#ffffff", emissiveMap: picture(t.pic), emissiveIntensity: 0.12 }), {}), k = lit(new T.MeshStandardMaterial({ color: col, side: T.DoubleSide, roughness: 0.6 }), {}); own.push(f, k); const a = add(cardShape(), f, BASE.h), b = add(cardShape(), k, BASE.h - 0.012); b.scale.set(1.09, 1.045, 1); b.position.z = -0.012; a.position.z = 0.004; const c = add(cardShape(), f, BASE.h); c.rotation.y = Math.PI; c.position.z = -0.026; tall = 0.95; }
    else add(cached("f" + [t.name, t.kind, t.col, t.color, seed(t.id) % 12].join("|"), () => join(figure({ ...t, col }))), mats.prop, BASE.h * 0.8);
  }
  g.add(body); return { g, body, tall, own };
}
function drop(id) { const x = minis.get(id); if (!x) return; movers.remove(x.g); x.own.forEach(m => m.dispose()); minis.delete(id); const l = tags.get(id); if (l) { l.remove(); tags.delete(id); } }
/** The way around walls from one space to another, only for show. */
function wayTo(m, a, b) {
  if (A.dist(a, b) > 24 || !m.cells[a] || !m.cells[b]) return [b]; const prev = { [a]: "" }, todo = [a]; for (let i = 0; i < todo.length && i < 2600; i++) { const k = todo[i]; if (k === b) break; for (const n of [...A.near(k), ...(A.fl(a) !== A.fl(b) ? [A.on(k, A.fl(k) + 1), A.on(k, A.fl(k) - 1)] : [])]) { if (prev[n] != null || !m.cells[n] || A.kind(m.cells[n].k).cost === 0) continue; const x = A.e(m.edges[A.edge(k, n)]); if (x.k === "wall" || (x.k === "door" && !x.open)) continue; prev[n] = k; todo.push(n); } }
  if (prev[b] == null) return [b]; const out = []; for (let q = b; q && q !== a; q = prev[q]) out.unshift(q); return out;
}
function people(m, fresh) {
  const F = m.floor || 0, keep = new Set(), by = {}; const list = m.tokens.filter(t => t.at && (m.edit || m.cells[t.at]) && (A.fl(t.at) <= F || (F >= 0 && A.fl(t.at) === F + 1)) && (A.fl(t.at) >= F || F > 0) && (A.fl(t.at) >= F || shownSet.has(t.at))).map(t => { const l = t.kind !== "thing" && A.look(t); return l ? { ...t, mini: l.id, miniLook: l } : t; });
  for (const t of list) (by[t.at] = by[t.at] || []).push(t);
  for (const t of list) {
    keep.add(t.id); const look = JSON.stringify([t.kind, t.name, t.pic ? t.pic.length + t.pic.slice(-24) : "", t.cut ? t.cut.length + t.cut.slice(-24) : "", t.col, t.color, t.hide, t.sneak, t.icon, t.mini, t.miniLook, t.rig && [t.rig.k, t.rig.look, t.rig.war, t.rig.on, t.tone]]); let x = minis.get(t.id);
    if (!x || x.look !== look) { const was = x; if (x) { movers.remove(x.g); x.own.forEach(o => o.dispose()); } x = { ...(was || { p: null, path: [], at: "", yaw: seed(t.id) % 6, lift: 0, lean: 0 }), ...makeMini(t), look }; movers.add(x.g); minis.set(t.id, x); }
    const mates = by[t.at].filter(o => !(o.s > 1) && !o.xy), n = mates.length, i = mates.indexOf(t), a = i / n * TAU - Math.PI / 2, mid = t.xy && A.xy(t.at); x.t = t; x.off = mid ? { x: (t.xy[0] - mid.x) * U, z: (t.xy[1] - mid.y) * U } : n > 1 && i >= 0 ? { x: Math.cos(a) * Math.min(0.34, 0.2 + n * 0.02), z: Math.sin(a) * Math.min(0.34, 0.2 + n * 0.02) } : { x: 0, z: 0 }; x.size = (t.s > 1 ? t.s * (t.kind === "thing" ? 1 : 1.05) : 1) * (n > 1 && i >= 0 ? n > 4 ? 0.5 : n > 2 ? 0.6 : 0.72 : 1); if (t.ride) x.size = t.s > 1 ? t.s : 0.82; const under = t.ride && list.find(o => o.id === t.ride.on); x.up = under?.rig ? SEAT[under.rig.k]?.[t.ride.seat] || 0 : 0; if ((t.rig || t.ride) && t.face != null) x.yawTo = Math.PI / 2 - t.face * Math.PI / 180;
    if (t.xy && t.way && t.way.id !== x.way && x.p && !fresh && ["drive", "gallop", "jump"].includes(t.way.how) && t.way.p?.length > 1 && drag?.dropped !== t.id) {   // driven or jumped: it follows its way in the time that takes, so everything stays together
      const p = t.way.p.map(q => onGround(q[0], q[1], q[2] || 0, 0)), far = [0]; for (let j = 1; j < p.length; j++) far.push(far[j - 1] + Math.hypot(p[j].x - p[j - 1].x, p[j].z - p[j - 1].z)); x.run = { p, far, ms: Math.max(80, +t.way.ms || 400), t: performance.now(), hop: t.way.how === "jump" ? clamp(+t.way.hop || 1, 0.05, 1) : 0, turn: x.yaw }; x.way = t.way.id; x.at = t.at; x.path = []; continue;
    }
    if (t.walk && m.live?.on) continue;   // the clock moves this one
    const newWay = t.xy && t.way && t.way.id !== x.way && t.way.p?.length > 2; x.way = t.way?.id;   /* a way walked freely, corner by corner */
    if (x.at !== t.at) { if (!x.p || fresh || !x.at) { const q = at3(t.at); x.p = { x: q.x + x.off.x, y: q.y, z: q.z + x.off.z }; x.path = []; } else { x.path = drag?.dropped === t.id || (t.xy && A.dist(x.at, t.at) <= 2 && !newWay) ? [t.at] : newWay ? [...t.way.p.slice(1, -1).map(p => onGround(p[0], p[1], p[2] || 0, 0)), t.at] : wayTo(m, x.path[x.path.length - 1] || x.at, t.at).reduce((l, k) => (l.push(k), l), [...x.path]); if (x.path.length > 40) x.path = x.path.slice(-1); } x.at = t.at; }
  }
  for (const id of [...minis.keys()]) if (!keep.has(id)) drop(id); if (drag) drag.dropped = ""; if (window.BHFIG) BHFIG.people({ m, who, fresh, minis, doors, A, at3, onGround }); flamesFor(m); wake(400);
}
let shownSet = new Set();
function flamesFor(m) {
  const want = m.tokens.filter(t => t.at && minis.has(t.id)).map(t => ({ t, g: m.edit ? A.glow(t.id) : t.glow })).filter(x => (x.g && !x.g.off) || (x.t.icon === "fire" && !x.g)); while (flames.length > want.length) scene.remove(flames.pop()); while (flames.length < want.length) { const g = new T.Group(); for (let i = 0; i < 3; i++) g.add(new T.Sprite(new T.SpriteMaterial({ map: glow, blending: T.AdditiveBlending, depthWrite: false, transparent: true }))); flames.push(g); scene.add(g); }
  want.forEach(({ t, g }, i) => { const f = flames[i], c = A.col(g?.col, "#ff9a3c"), thing = t.kind === "thing"; f.userData = { id: t.id, up: thing ? t.icon === "fire" ? 0.2 : t.icon === "lamp" ? 0.8 : 0.45 : 0.75, side: thing ? 0 : 0.24, big: t.icon === "fire" ? 1.5 : t.icon === "lamp" ? 1 : 0.7, fl: g ? g.fl : 1 }; f.children[0].material.color.set(c); f.children[1].material.color.set("#fff0c0"); f.children[2].material.color.set(c); });
}
/** Moves everyone a little closer to where they should be. Says if anyone is still on the way. */
function walkStep(dt, t) {
  let busy = false; const m = model, live = m.live?.on ? A.clock(m.live) : 0;
  for (const [id, x] of minis) {
    const tk = x.t; let goal = null, speed = x.pace || 5.2;   /* x.pace: a figure walks at its own pace (three/map/figs.js) */
    if (tk.walk && m.live?.on) { const w = A.when(tk, live); if (w.at && m.cells[w.at]) { if (x.at !== w.at) { const far = x.at && A.dist(x.at, w.at) > 2; x.from = far || !x.p ? null : { ...x.p }; x.at = w.at; x.since = t; } const q = at3(w.at); if (!x.from) x.p = { x: q.x, y: q.y, z: q.z }; else { const k = clamp((t - x.since) * 1000 / tk.walk.ms, 0, 1); x.p = { x: mix(x.from.x, q.x, k), y: mix(x.from.y, q.y, k), z: mix(x.from.z, q.z, k) }; } x.yawTo = Math.PI / 2 - w.face * Math.PI / 180; x.g.visible = A.fl(w.at) === (m.floor || 0); } else x.g.visible = false; busy = true; }
    else {
      x.g.visible = true; if (!x.p) continue; if (drag?.id === id && drag.on) { x.p.x = mix(x.p.x, drag.x, Math.min(1, dt * 18)); x.p.z = mix(x.p.z, drag.z, Math.min(1, dt * 18)); x.p.y = mix(x.p.y, drag.y, Math.min(1, dt * 14)); x.lift = mix(x.lift, 0.42, Math.min(1, dt * 12)); busy = true; }
      else if (x.run) {
        const R0 = x.run, k = clamp((performance.now() - R0.t) / R0.ms, 0, 1), all = R0.far[R0.far.length - 1] || 1, want = (R0.hop ? k : k < 0.5 ? 2 * k * k * 0.6 + k * 0.4 : (1 - 2 * (1 - k) ** 2) * 0.6 + k * 0.4) * all; let j = 1; while (j < R0.far.length - 1 && R0.far[j] < want) j++; const a = R0.p[j - 1], b = R0.p[j], w = clamp((want - R0.far[j - 1]) / (R0.far[j] - R0.far[j - 1] || 1), 0, 1), air = R0.hop ? clamp((k - 1 + R0.hop) / R0.hop, 0, 1) : 0;
        x.p = { x: mix(a.x, b.x, w), y: air > 0 ? mix(R0.p[R0.p.length - 2].y, R0.p[R0.p.length - 1].y, air) : mix(a.y, b.y, w), z: mix(a.z, b.z, w) }; x.lift = air > 0 ? Math.sin(air * Math.PI) * clamp(all * 0.22, 0.35, 0.9) : 0; if (Math.hypot(b.x - a.x, b.z - a.z) > 0.02 && !tk.rig?.on && k < 0.97 && !tk.ride) x.yawTo = Math.atan2(b.x - a.x, b.z - a.z); if (k >= 1) { x.run = null; if ((tk.rig || tk.ride) && tk.face != null) x.yawTo = Math.PI / 2 - tk.face * Math.PI / 180; } busy = true;
      }
      else {
        const k = x.path[0] || x.at, q = at3(k), last = x.path.length < 2; goal = { x: q.x + (last ? x.off.x : 0), y: q.y, z: q.z + (last ? x.off.z : 0) }; if (x.path.length > 5 && !x.pace) speed = 5.2 * x.path.length / 5;
        const dx = goal.x - x.p.x, dz = goal.z - x.p.z, d = Math.hypot(dx, dz), dy = goal.y - x.p.y; /* Someone who walks freely is sent as a row of nearby spots. Reaching each just as the next is due makes one even walk of them, where the usual pace runs and waits by turns, and the way from spot to spot is steadier to face than the way to the next one. */ if (tk.xy && last && (!x.aim || x.aim.x !== goal.x || x.aim.z !== goal.z)) { const now = performance.now(), was = x.aim; x.rate = clamp(d / clamp((now - (x.heard || 0)) / 1000, 0.08, 0.6), speed * 0.1, speed * 1.5); x.heard = now; x.aim = { x: goal.x, z: goal.z }; if (was && tk.kind !== "thing" && Math.hypot(goal.x - was.x, goal.z - was.z) > 0.01) x.yawTo = Math.atan2(goal.x - was.x, goal.z - was.z); } if (tk.xy && last && x.rate) speed = x.rate; if (d > 0.004 || Math.abs(dy) > 0.004) { busy = true; const st = Math.min(1, speed * dt / Math.max(d, Math.abs(dy) * 0.7, 0.0001)); x.p.x += dx * st; x.p.z += dz * st; x.p.y += dy * Math.min(1, st * 1.3); if (d > 0.05 && tk.kind !== "thing" && !(tk.xy && last && x.rate)) x.yawTo = Math.atan2(dx, dz); if (tk.rig || tk.ride) x.yawTo = Math.PI / 2 - (tk.face || 0) * Math.PI / 180; x.hop = (x.hop || 0) + dt * speed; if (st >= 1) x.path.shift(); } else { if (x.path.length) { x.path.shift(); busy = true; } x.hop = 0; }
        x.lift = mix(x.lift, d > 0.02 && tk.kind !== "thing" && !tk.ride ? Math.abs(Math.sin((x.hop || 0) * Math.PI)) * 0.1 : 0, Math.min(1, dt * 20)); if (x.lift > 0.003) busy = true;
      }
    }
    if (tk.eye && !tk.walk) { x.yawTo = Math.PI / 2 - A.when(tk, live).face * Math.PI / 180; if (tk.eye.turn && m.live?.on) busy = true; }
    if (x.yawTo != null) { let d = ((x.yawTo - x.yaw + Math.PI) % TAU + TAU) % TAU - Math.PI; if (Math.abs(d) > 0.01) { x.yaw += d * Math.min(1, dt * 11); busy = true; } }
    if (Math.abs((x.up || 0) - (x.seat || 0)) > 0.004) { x.seat = mix(x.seat || 0, x.up || 0, Math.min(1, dt * 9)); busy = true; } const lie = tk.down || (tk.rig && (tk.rig.down || tk.rig.broke)) ? tk.rig && tk.rig.k !== "animal" ? 0.16 : 1 : 0; if (Math.abs(lie - x.lean) > 0.004) { x.lean = mix(x.lean, lie, Math.min(1, dt * 7)); busy = true; }
    if (x.p) x.g.position.set(x.p.x, x.p.y + x.lift + (x.seat || 0) + 0.012, x.p.z); x.g.scale.setScalar(x.size); x.body.rotation.set(0, tk.kind === "thing" && !tk.rig ? 0 : x.yaw, 0); x.body.rotation.z = x.lean * 1.45; x.body.position.y = x.lean * 0.16;
    const a = 1 - (tk.walk && m.cells[x.at]?.d ? 0.5 : 0); x.g.userData.a = a;
  }
  return busy;
}

/* ---------- Marks on the ground: reach, picks, plans, shapes, the ruler ---------- */
const flatMat = (col, o, add) => new T.MeshBasicMaterial({ color: col, transparent: true, opacity: o, depthWrite: false, side: T.DoubleSide, ...(add ? { blending: T.AdditiveBlending } : {}) });
function clear(g) { for (const o of [...g.children]) { g.remove(o); if (o.geometry && !o.userData.keep) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); if (o.material) o.material.dispose(); } }
function marks(to, keys, col, o, kind = "flat", s = 0.9, up = 0.02) { keys = keys.filter(k => typeof k === "object" || model.cells[k] || kind === "rim"); if (!keys.length) return; const m = new T.InstancedMesh(kit[kind], flatMat(col, o), keys.length); m.userData.keep = true; keys.forEach((k, i) => { const p = at3(k); m.setMatrixAt(i, tmpM.makeScale(s, 1, s).setPosition(p.x, p.y + up, p.z)); }); m.frustumCulled = false; m.renderOrder = 2; to.add(m); return m; }
/** A flat ribbon along points, whole or in dashes. */
function ribbon(to, pts, w, col, o = 0.9, dash = 0) {
  const p = [], put4 = (a, b) => { const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1, nx = -dz / L * w / 2, nz = dx / L * w / 2; p.push(a.x + nx, a.y, a.z + nz, b.x + nx, b.y, b.z + nz, b.x - nx, b.y, b.z - nz, a.x + nx, a.y, a.z + nz, b.x - nx, b.y, b.z - nz, a.x - nx, a.y, a.z - nz); };
  for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i], b = pts[i + 1], L = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), n = dash ? Math.max(1, Math.round(L / dash)) : 1; for (let j = 0; j < n; j++) { const s = j / n, e = dash ? (j + 0.58) / n : 1, at = k => ({ x: mix(a.x, b.x, k), y: mix(a.y, b.y, k), z: mix(a.z, b.z, k) }); put4(at(s), at(e)); } }
  const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(p, 3)); const m = new T.Mesh(g, flatMat(col, o)); m.renderOrder = 4; m.frustumCulled = false; to.add(m); return m;
}
const onGround = (x, y, f = 0, up = 0.035) => { const k = A.at(x, y, f), c = model.cells[k]; return { x: x * U, z: y * U, y: (c ? topOf(k) : f * FLOOR) + up }; };
/** Where someone really stands, which is seldom the middle of a space. */
const spotOf = t => t.xy ? onGround(t.xy[0], t.xy[1], A.fl(t.at), 0) : at3(t.at);
/** An arrow through the air, from one figure to another. */
function arrow(to, a, b, col) { const n = 14, pts = [], h = 0.45 + Math.hypot(b.x - a.x, b.z - a.z) * 0.12; for (let i = 0; i <= n; i++) { const t = 0.06 + 0.86 * i / n; pts.push({ x: mix(a.x, b.x, t), z: mix(a.z, b.z, t), y: mix(a.y, b.y, t) + 0.6 + Math.sin(t * Math.PI) * h }); } ribbon(to, pts, 0.09, col, 0.92); const e = pts[n], q = pts[n - 1], tip = new T.Mesh(cone(0.11, 0.26, 10), flatMat(col, 0.95)); tip.position.set(e.x, e.y, e.z); tip.quaternion.setFromUnitVectors(UP, new V3(e.x - q.x, e.y - q.y, e.z - q.z).normalize()); tip.renderOrder = 4; to.add(tip); }
function overlays(m) {
  const X = A.extra(m, who), F = m.floor || 0, id = sig + JSON.stringify([X, m.shapes, m.pen.length, m.pen.at(-1)?.p.length, m.texts, m.areas.map(a => [a.name, a.hide]), m.tokens.map(t => [t.id, t.at, t.xy, t.turn])]); if (id === overSig) return; overSig = id; clear(over); const here = [...shownSet].filter(k => A.fl(k) === F), by = i => m.tokens.find(t => t.id === i);
  const near = Object.keys(X.reach || {}).filter(k => A.fl(k) === F); marks(over, near.filter(k => !X.reach[k].far), "#3aa8ff", 0.22); marks(over, near.filter(k => !X.reach[k].far), "#9bd6ff", 0.7, "rim", 0.97, 0.022); marks(over, near.filter(k => X.reach[k].far), "#7cc4ff", 0.13);
  for (const [l, c, o, w] of [[X.area?.far, "#ffd766", 0.75, 0.05], [X.area?.near, "#8fd2ff", 0.95, 0.075]]) for (const p of l || []) ribbon(over, [...p, p[0]].map(q => onGround(q[0], q[1], F, 0.05)), w, c, o);   /* where they can walk */
  if (m.cells[X.sel]) marks(over, [X.sel], "#ffb52e", 0.95, "rim", 1, 0.028);
  spots = []; for (const a of m.areas) { if (a.hide || !a.name) continue; const l = Object.keys(a.cells).filter(k => A.fl(k) === F && m.cells[k] && m.cells[k].k !== "wall").map(at3); if (!l.length) continue; const cx = l.reduce((s, p) => s + p.x, 0) / l.length, cz = l.reduce((s, p) => s + p.z, 0) / l.length, at = l.reduce((b, p) => Math.hypot(p.x - cx, p.z - cz) < Math.hypot(b.x - cx, b.z - cz) ? p : b); spots.push({ t: a.name, c: "fs-3a", x: at.x, y: at.y + 0.05, z: at.z, far: 70 }); }
  for (const k of here) if (m.cells[k].n) { const p = at3(k); spots.push({ t: m.cells[k].n.slice(0, 24), c: "fs-3p", x: p.x, y: p.y + 0.05, z: p.z + 0.3, far: 24 }); }
  for (const t of m.texts) if ((+t.f || 0) === F && t.t) { const p = onGround(+t.x, +t.y, F, 0.04), w = wordPlane(t.t, [0.24, 0.36, 0.58, 0.95][clamp(+t.s || 2, 1, 4) - 1], A.col(t.col, "#fff4dc")); w.position.set(p.x, p.y, p.z); if (t.hide) w.material.opacity = 0.5; over.add(w); }
  for (const s of m.shapes) if ((+s.f || 0) === F) { const c = A.col(s.col, "#e0402e"), l = here.filter(k => A.inShape(s, k)); marks(over, l, c, s.hide ? 0.16 : 0.34, "flat", 0.98, 0.024); marks(over, l, c, s.hide ? 0.3 : 0.75, "rim", 0.99, 0.026); }
  for (const s of m.pen) if ((+s.f || 0) === F && s.p?.length > 3) { const l = []; for (let i = 0; i < s.p.length; i += 2) l.push(onGround(s.p[i], s.p[i + 1], F)); ribbon(over, l, 0.075, A.col(s.col, "#c0392b")); }
  for (const [i, p] of Object.entries(m.plans || {})) { const t = by(i); if (!t?.at || !p.at || p.at === t.at || !m.cells[p.at]) continue; const c = A.col(t.col, A.col(t.color, "#3d5a80")), l = [t.at, ...wayTo(m, t.at, p.at)].map(k => { const q = at3(k); return { x: q.x, y: q.y + 0.045, z: q.z }; }), end = p.to ? onGround(p.to[0], p.to[1], A.fl(p.at), 0) : p.at; if (t.xy) l[0] = onGround(t.xy[0], t.xy[1], A.fl(t.at), 0.045); if (p.to) l[l.length - 1] = { ...end, y: end.y + 0.045 }; ribbon(over, l, 0.1, "#ffffff", 0.85, 0.32); ribbon(over, l.map(q => ({ ...q, y: q.y + 0.004 })), 0.06, c, 1, 0.32); const s = p.to ? 0.55 : 0.8; marks(over, [end], c, 0.55, "flat", s, 0.03); marks(over, [end], "#ffffff", 0.95, "rim", s + 0.06, 0.034); }
  for (const [f, t] of X.aims || []) { const a = by(f), b = by(t); if (a?.at && b?.at && A.fl(a.at) === F && a.at !== b.at) arrow(over, spotOf(a), spotOf(b), "#ff3b26"); }
  if (X.mind) { const a = X.mind, p = at3(a.from), q = at3(a.to); if (a.to !== a.from) { ribbon(over, [a.from, ...wayTo(m, a.from, a.to)].map(k => { const z = at3(k); return { x: z.x, y: z.y + 0.05, z: z.z }; }), 0.09, "#e0301e", 0.95, 0.32); marks(over, [a.to], "#e0301e", 0.5); } if (a.aim) arrow(over, a.to === a.from ? p : q, at3(a.aim), "#ff3b26"); }
  const turn = m.tokens.find(t => t.turn && t.at); over.userData.turn = turn?.id || ""; wake();
}
let ruleSig = "", spots = [], spotEls = [];
/** What changes with the pointer: the tool in hand, the ruler. */
function pointerMarks() {
  if (!model) return; const X = A.hand(who, hover), id = JSON.stringify(X); if (id === ruleSig) return; ruleSig = id; clear(live2); rule.textContent = ""; rule.hidden = true;
  if (window.BHLOOK) BHLOOK.pointer((X.keys || []).filter(k => model.cells[k]).map(k => at3(k)), X.col);   /* a soft round light instead of the square */ else
  if (X.keys?.length) { marks(live2, X.keys.filter(k => model.cells[k]), X.col, 0.45, "flat", 0.95, 0.03); marks(live2, X.keys, X.col, 0.95, "rim", 1, 0.034); }
  if (X.path?.p.length > 1) { const c = ["#ffffff", "#ffd766", "#ff7a5c"][X.path.far] || "#ffffff", l = X.path.p.map(q => onGround(q[0], q[1], q[2] || 0, 0.06)), e = l[l.length - 1]; ribbon(live2, l, 0.08, c, 0.95, 0.22); marks(live2, [{ ...e, y: e.y - 0.03 }], c, 0.9, "rim", 0.6, 0.034); rule.hidden = false; rule.textContent = X.path.say; rule._p = new V3(e.x, e.y + 0.45, e.z); }
  if (X.side) { const s = A.side(X.side); if (s) ribbon(live2, [onGround(s[0], s[1], model.floor || 0, 0.06), onGround(s[2], s[3], model.floor || 0, 0.06)], 0.16, "#ffb52e"); }
  if (X.rule) { const a = at3(X.rule.a), b = at3(X.rule.b); ribbon(live2, [{ ...a, y: a.y + 0.06 }, { ...b, y: b.y + 0.06 }], 0.09, "#58b8ff", 0.95, 0.3); rule.hidden = false; rule.textContent = X.rule.say; rule._p = new V3(b.x, b.y + 0.5, b.z); }
  wake();
}
const rule = document.createElement("div"); rule.className = "fs-3r"; rule.hidden = true;
/** Where patrols walk and what they see. */
const cones = new Map();
function watch() {
  const m = model, on = m.live?.on, now = on ? A.clock(m.live) : 0, F = m.floor || 0, seen = new Set(); if (on) for (const t of m.tokens) {
    if (t.kind !== "foe" || t.down || (!t.walk && !t.eye)) continue; const w = A.when(t, now); if (!w.at || !m.cells[w.at] || A.fl(w.at) !== F || (who === "p" && !A.canSee(m, w.at))) continue; const x = minis.get(t.id);
    if (t.walk && m.live.routes !== 0) { const id = "r" + t.id, key = sig.length + t.walk.p.join(); seen.add(id); let c = cones.get(id); if (!c || c.key !== key) { if (c) { scene.remove(c.g); clear(c.g); } const g = new T.Group(), ks = [...new Set(t.walk.p.filter(k => k && m.cells[k] && A.fl(k) === F))]; marks(g, ks, A.col(t.col, A.col(t.color, "#ff6a4a")), 0.8, "flat", 0.13, 0.026); scene.add(g); cones.set(id, { g, key }); } }
    if (t.eye && !t.pal) { const id = "c" + t.id, face = Math.round(w.face / 3), key = [w.at, face, t.eye.far, t.eye.wide, sig.length].join(); seen.add(id); let c = cones.get(id); if (!c) { const g = new T.Group(); for (const [col, o] of [["#ffd24a", 0.24], ["#ff5a2a", 0.24]]) { const q = new T.Mesh(new T.BufferGeometry(), flatMat(col, o)); q.renderOrder = 2; q.frustumCulled = false; g.add(q); } scene.add(g); cones.set(id, c = { g, key: "" }); }
      if (c.key !== key) { c.key = key; [1, 0.5].forEach((s, i) => { const l = (A.cone(w.at, face * 3, t.eye.far * s, t.eye.wide, A.linesOf(m).hard, m.cells).match(/-?[\d.]+ -?[\d.]+/g) || []).map(q => q.split(" ").map(Number)); if (t.eye.wide >= 360) l.unshift([0, 0], l[0]); else if (l[0][0] || l[0][1]) l.unshift([0, 0]); const p = []; for (let j = 1; j + 1 < l.length; j++) p.push(0, 0, 0, l[j][0] * U, 0, l[j][1] * U, l[j + 1][0] * U, 0, l[j + 1][1] * U); c.g.children[i].geometry.setAttribute("position", new T.Float32BufferAttribute(p, 3)); if (window.BHLOOK) BHLOOK.cone(c.g.children[i]);   /* the look: a soft wash in place of a flat fill */ }); }
      const p = x?.p || at3(w.at); c.g.position.set(p.x, topOf(w.at) + 0.03, p.z); const faint = who === "p" && m.cells[w.at].d ? 0.5 : 1; c.g.children[0].material.opacity = c.g.children[1].material.opacity = 0.24 * faint; }
  }
  for (const [id, c] of cones) if (!seen.has(id)) { scene.remove(c.g); clear(c.g); cones.delete(id); } return on;
}

/* ---------- Names and speech, over the picture ---------- */
function placeLabels() {
  const w = host.clientWidth, h = host.clientHeight, show = (el, x, y, z) => { tmpV.set(x, y, z).project(cam); if (tmpV.z > 1 || Math.abs(tmpV.x) > 1.1 || Math.abs(tmpV.y) > 1.15) { el.style.display = "none"; return; } el.style.display = ""; el.style.transform = `translate(${((tmpV.x + 1) / 2 * w).toFixed(1)}px,${((1 - tmpV.y) / 2 * h).toFixed(1)}px)`; };
  spots.forEach((s, i) => { let el = spotEls[i]; if (!el) { el = document.createElement("div"); el.append(document.createElement("i")); labels.prepend(el); spotEls[i] = el; } if (el._t !== s.t) el.firstChild.textContent = el._t = s.t; if (el.className !== s.c) el.className = s.c; if (view.d > s.far) el.style.display = "none"; else show(el, s.x, s.y, s.z); }); while (spotEls.length > spots.length) spotEls.pop().remove();
  for (const [id, x] of minis) { const t = x.t, sel = A.sel() === id, name = t.name && (t.kind !== "thing" || sel) ? t.name : ""; let l = tags.get(id); if (!name || !x.g.visible) { if (l) { l.remove(); tags.delete(id); } continue; } if (!l) { l = document.createElement("div"); l.className = "fs-3n"; l.append(document.createElement("b")); labels.append(l); tags.set(id, l); } const txt = (t.name.length > 18 ? t.name.slice(0, 17) + "…" : t.name) + (t.n > 0 ? " ×" + t.n : ""); if (l._t !== txt) l.firstChild.textContent = l._t = txt; const cl = "fs-3n " + t.kind + (sel ? " sel" : "") + (t.turn ? " turn" : "") + (t.down ? " down" : ""); if (l.className !== cl) l.className = cl; if (view.d > 60 && !sel && !t.turn) { l.style.display = "none"; continue; } const p = x.g.position; show(l, p.x, p.y + (t.down ? 0.4 : x.tall * x.size + 0.12), p.z); }
  for (const [id, b] of bubs) { const x = minis.get(b.who); if (!x || Date.now() > b.till || !x.g.visible) { b.el.remove(); bubs.delete(id); continue; } const p = x.g.position; show(b.el, p.x, p.y + x.tall * x.size + 0.34, p.z); }
  if (!rule.hidden && rule._p) show(rule, rule._p.x, rule._p.y, rule._p.z);
}
function talk(m) { const said = A.talk(m); const live = new Set(); for (const s of said) { live.add(s.id); if (bubs.has(s.id) || !minis.has(s.who)) continue; const el = document.createElement("div"); el.className = "fs-3b " + s.how + (s.part ? " part" : ""); el.append(Object.assign(document.createElement("span"), { textContent: s.t })); labels.append(el); bubs.set(s.id, { el, who: s.who, till: s.till }); } for (const [id, b] of bubs) if (!live.has(id)) { b.el.remove(); bubs.delete(id); } if (bubs.size) wake(300); }

/* ---------- Dust in the air, and embers rising from every flame ---------- */
let dust = null; const DUST = 220, EMB = 70, calmAir = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
function dustMake() {
  const n = DUST + EMB, g = new T.BufferGeometry(), seed = new Float32Array(n * 4); for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
  g.setAttribute("position", new T.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute("color", new T.BufferAttribute(new Float32Array(n * 3), 3));
  const cv = document.createElement("canvas"); cv.width = cv.height = 32; const c = cv.getContext("2d"), gr = c.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.4, "rgba(255,255,255,.45)"); gr.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = gr; c.fillRect(0, 0, 32, 32);
  dust = new T.Points(g, new T.PointsMaterial({ size: 0.17, map: new T.CanvasTexture(cv), transparent: true, depthWrite: false, blending: T.AdditiveBlending, vertexColors: true, sizeAttenuation: true })); dust.frustumCulled = false; dust.userData.seed = seed; dust.renderOrder = 5; scene.add(dust);
}
function dustStep(t) {
  if (!dust) return false; const on = !calmAir && !A.building?.() && slow < 32; dust.visible = on; if (!on) return false;
  const s = dust.userData.seed, p = dust.geometry.attributes.position.array, c = dust.geometry.attributes.color.array, R = 9, Y = uni.uY.value, mod = (a, b) => ((a % b) + b) % b, fl = flames.filter(f => f.visible);
  for (let i = 0; i < DUST; i++) { const a = s[4 * i], b = s[4 * i + 1], d = s[4 * i + 2], e = s[4 * i + 3], x = mod(a * 2 * R + t * (a - 0.5) * 0.14 - view.x, 2 * R) - R, z = mod(d * 2 * R + t * (e - 0.5) * 0.14 - view.z, 2 * R) - R, y = mod(b * 2.6 + t * 0.035 * (0.4 + e), 2.6), f = Math.max(0, 1 - (x * x + z * z) / (R * R)) * Math.min(1, y * 3, (2.6 - y) * 3) * (0.3 + 0.5 * Math.sin(t * 0.8 + e * 6.28) ** 2); p[3 * i] = view.x + x; p[3 * i + 1] = Y + 0.15 + y; p[3 * i + 2] = view.z + z; c[3 * i] = f; c[3 * i + 1] = f * 0.86; c[3 * i + 2] = f * 0.62; }
  for (let j = 0; j < EMB; j++) { const i = DUST + j, a = s[4 * i], b = s[4 * i + 1], d = s[4 * i + 2], e = s[4 * i + 3], F = fl.length ? fl[j % fl.length] : null; if (!F) { c[3 * i] = c[3 * i + 1] = c[3 * i + 2] = 0; continue; } const life = (t * (0.3 + 0.3 * a) + b) % 1, f = (1 - life) ** 1.5 * 0.95; p[3 * i] = F.position.x + (d - 0.5) * 0.22 + Math.sin(t * 2.1 + e * 6.28) * 0.09 * life; p[3 * i + 1] = F.position.y + life * 1.25; p[3 * i + 2] = F.position.z + (e - 0.5) * 0.22 + Math.cos(t * 1.7 + a * 6.28) * 0.09 * life; c[3 * i] = f; c[3 * i + 1] = f * 0.5; c[3 * i + 2] = f * 0.14; }
  dust.geometry.attributes.position.needsUpdate = dust.geometry.attributes.color.needsUpdate = true; return true;
}

/* ---------- Every frame ---------- */
function wake(ms = 250) { wakeTill = Math.max(wakeTill, performance.now() + ms); if (!raf && host?.isConnected) { last = performance.now(); raf = requestAnimationFrame(tick); } }
/* With the new engine some of the work for a picture is done by other files.  An error there must not end the map: it is told, the
   picture is drawn without that part, and when it happens again and again the new look makes way for the plain drawing. */
const hurt = {};
function safely(name, f) { try { const r = f(); hurt[name] = 0; return r; } catch (e) { const n = hurt[name] = (hurt[name] || 0) + 1; if (n <= 3) console.error("The map goes on without this part of a picture: " + name + ".", e); if (n === 5 && window.BHLOOK?.stop) BHLOOK.stop("The new look stopped, so the map is drawn plainly until the page is loaded again."); } }
function tick(ms) {
  const began = performance.now(); raf = 0; if (!host.isConnected || !model) return; const gap = ms - last, dt = Math.min(0.25, gap / 1000); last = ms; uni.uT.value += dt; const t = uni.uT.value;
  let busy = ms < wakeTill, calm = false; A.use(model);
  const k = 1 - Math.exp(-dt * 13); if (view.tpitch < lowest(view.td)) view.tpitch = lowest(view.td); for (const a of ["x", "y", "z", "d", "yaw", "pitch"]) { const d = view["t" + a] - view[a]; if (Math.abs(d) > (a === "d" ? 0.004 : 0.0006)) { view[a] += d * k; busy = true; } else view[a] = view["t" + a]; }
  if (stand(k)) busy = true; if (window.BHLOOK && safely("ground", () => window.BHGROUND?.tick?.({ dt, view, cam }))) busy = true;   /* the look's walls rise behind what a low camera looks at */
  if (walkStep(dt, t)) { busy = true; shadowT = Math.max(shadowT, ms + 40); }
  for (const d of doors.values()) { if (Math.abs(d.to - d.a) > 0.002 || Math.abs(d.v) > 0.01) { for (let n = Math.ceil(dt / 0.012), h = dt / n, i = 0; i < n; i++) { d.v += ((d.to - d.a) * 95 - d.v * 13.5) * h; d.a += d.v * h; if (!d.to && d.a < 0) { d.a = -d.a * 0.3; d.v = -d.v * 0.25; } } d.piv.rotation.y = -d.a; busy = true; shadowT = Math.max(shadowT, ms + 60); } else if (d.a !== d.to) { d.a = d.to; d.v = 0; d.piv.rotation.y = -d.a; } }
  if (L2.busy) { lightStep(1 - Math.exp(-dt * 9)); busy = true; }
  if (watch()) busy = true;
  uni.uFl.value = flames.some(f => f.userData.fl) ? 0.93 + 0.05 * Math.sin(t * 9.1) + 0.035 * Math.sin(t * 23.7) : 1; lamps.forEach((p, i) => { if (p.userData.on) p.intensity = p.userData.v * (uni.uFl.value + 0.05 * Math.sin(t * 17 + i * 3)); });
  for (const f of flames) { const x = minis.get(f.userData.id); f.visible = !!x?.g.visible; if (!f.visible) continue; calm = true; const u = f.userData, s = x.size, fl = u.fl ? 1 : 0; f.position.set(x.g.position.x + Math.cos(x.yaw) * u.side * s, x.g.position.y + u.up * s, x.g.position.z - Math.sin(x.yaw) * u.side * s); f.children.forEach((q, i) => { const w = u.big * s * [0.52, 0.2, 1.5][i] * (1 + fl * 0.13 * Math.sin(t * (11 + i * 5) + i)); q.scale.set(w * (i === 2 ? 1 : 0.72), w * (i === 2 ? 1 : 1.35), 1); q.position.y = (i === 2 ? 0 : 0.06) + fl * 0.02 * Math.sin(t * 13 + i * 2); q.material.opacity = [0.75, 0.9, 0.22][i]; }); }
  if (window.BHFIG) { const f = safely("figures", () => BHFIG.step({ dt, minis, flames, drag, cam })) || { busy: true }; if (f.busy) busy = true; if (f.calm) calm = true; if (f.shadow) shadowT = Math.max(shadowT, ms + 1); }   /* the new figures, when the new engine draws */
  if (dustStep(t)) calm = true; if (batches["flat|water"]?.m?.visible) calm = true; if (turnRing(t)) calm = true; if (bubs.size) calm = true;
  // The shadow follows the camera, and is drawn again only while something moves.
  const reach = clamp(view.d * 0.95, 9, 34), sx = Math.round(view.x), sz = Math.round(view.z); if (sun.userData.r !== Math.round(reach) || sun.userData.x !== sx || sun.userData.z !== sz) { Object.assign(sun.userData, { r: Math.round(reach), x: sx, z: sz }); const c = sun.shadow.camera; c.left = c.bottom = -reach; c.right = c.top = reach; c.near = 1; c.far = 90; c.updateProjectionMatrix(); sun.position.set(sx - 16, view.y + 30, sz + 13); sun.target.position.set(sx, view.y, sz); shadowT = Math.max(shadowT, ms + 40); } if (ms < shadowT) { if (slow > 20 && (shadowSkip = !shadowSkip)) shadowT = Math.max(shadowT, ms + 60); else R.shadowMap.needsUpdate = true; } /* a machine that is behind redraws its shadows every other picture: half the shadow work, and nobody sees a shadow move at 30 a second */
  if (window.BHLOOK && safely("lights", () => BHLOOK.tick({ dt, t, ms, began, flames, minis, view, cam, sun, model, turn: over.userData.turn, sel: A.sel(), rings: [turnMesh, selMesh] }))) calm = true;   /* the look's lights follow their lamps */ if (window.BHLOOK) safely("drawing", () => R.render(scene, cam)); else R.render(scene, cam); placeLabels();
  // Slow machines get fewer dots, then smaller shadows.
  if (busy && gap < (window.BHLOOK ? 70 : 400)) { slow = slow * 0.94 + gap * 0.06;   /* with the look on, single long stops (new paints being made) don't count as a slow machine */ frames++; if (frames > 50 && slow > 27 && ratio > 0.62) { ratio = Math.max(0.6, ratio * 0.8); frames = 0; size(); } else if (frames > 160 && slow > 30 && sun.castShadow && !window.BHLOOK) { sun.castShadow = false; frames = 0; } }
  if (busy) raf = requestAnimationFrame(tick); else if (calm && !document.hidden) setTimeout(() => { if (!raf) raf = requestAnimationFrame(tick); }, 24);
}
let frames = 0, turnMesh = null, selMesh = null;
function turnRing(t) {
  if (!turnMesh) { const g = ring(0.47, 0.028, 6, 36); g.rotateX(Math.PI / 2); turnMesh = new T.Mesh(g, flatMat("#ffd23c", 0.95)); selMesh = new T.Mesh(g, flatMat("#ff9a2e", 0.95)); scene.add(turnMesh, selMesh); }
  const a = minis.get(over.userData.turn), s = minis.get(A.sel()); turnMesh.visible = !!a?.g.visible; selMesh.visible = !!s?.g.visible && s !== a; if (a) { turnMesh.position.copy(a.g.position).y += 0.03; turnMesh.scale.setScalar(a.size * (1.04 + 0.07 * Math.sin(t * 4.5))); } if (s) { selMesh.position.copy(s.g.position).y += 0.03; selMesh.scale.setScalar(s.size); } return turnMesh.visible;
}

/* ---------- The camera and the pointer ---------- */
const tanV = () => Math.tan(cam.fov * Math.PI / 360);
/* Close views, only with the look on: near the ground of a small part of the map the camera may go very low, and then it looks at people's chests instead of at the floor, so they are seen from the side with the place behind them. From tabletop distance nothing differs. */
const closeUp = () => !!(window.BHLOOK && window.BH3D_BOOT), fade = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, CHEST = 0.75, OVER = 0.22;
/** The lowest the camera may stand at a distance (an angle above the floor), and the nearest it may come. */
const lowest = d => closeUp() ? mix(0.052, 0.24, fade(6, 11, d)) : 0.24, nearest = () => closeUp() ? 1.4 : 2.6;
/** The ground under a spot, never lower than the floor that is shown. rock: how much to add where solid rock stands. */
function groundAt(x, z, rock = 0) { const F = model?.floor || 0, k = model && A.at(x / U, z / U, F), c = k && model.cells[k]; return c ? Math.max(F * FLOOR, topOf(k)) + (c.k === "wall" ? rock : 0) : Math.max(F * FLOOR, window.BHGROUND?.last?.()?.heightAt?.(x, z) || 0); }   /* off the map the look's rock can stand higher */
/** Puts the camera where the view says. True while it still moves. k: how far it eases in this picture. */
function stand(k) {
  const cp = Math.cos(view.pitch), sp = Math.sin(view.pitch), x = view.x + Math.sin(view.yaw) * cp * view.d, z = view.z + Math.cos(view.yaw) * cp * view.d;
  if (!closeUp()) { cam.position.set(x, view.y + sp * view.d, z); cam.lookAt(view.x, view.y, view.z); return false; }
  const near = (1 - fade(5, 10, view.d)) * (1 - fade(0.45, 0.9, view.pitch)), base = near && near * (groundAt(view.x, view.z) - view.y), foot = view.y + sp * view.d;   /* near: 1 close and low, 0 from the tabletop */
  let moves = false; const ease = (key, to) => { const d = to - view[key]; if (Math.abs(d) > 0.002) { view[key] += d * k; moves = true; } else view[key] = to; }; ease("base", base); ease("over", Math.max(0, groundAt(x, z, WALL) + OVER - foot - view.base));
  cam.position.set(x, Math.max(foot + view.base + view.over, groundAt(x, z) + OVER * 0.6), z); cam.lookAt(view.x, view.y + view.base + near * CHEST, view.z); return moves;
}
/** What a spot on the screen means for zooming: a place on the floor, or, looking along the ground, a place beside what the camera looks at. */
function zoomSpot(x, y) { if (!closeUp() || view.tpitch > 0.45 || view.td > 10) return onPlane(aim(x, y), view.ty); const n = new V3(Math.sin(view.yaw), 0, Math.cos(view.yaw)); return aim(x, y).intersectPlane(new T.Plane(n, -(n.x * view.x + n.z * view.z)), new V3()); }
/** Takes the flat map's view as an order to look there, unless the camera itself wrote it. */
function readView(jump) {
  const v = A.views[who]; if (!v) return; const id = [v.x, v.y, v.w].map(n => n.toFixed(1)).join(); if (id === seenView && !jump) return; seenView = id;
  view.tx = (v.x + v.w / 2) * U; view.tz = (v.y + v.h / 2) * U; view.ty = (model?.floor || 0) * FLOOR; view.td = clamp(v.w * U / (2 * tanV() * Math.max(0.6, cam.aspect)) * 0.96, closeUp() ? nearest() : 3.2, 90); if (closeUp() && view.td === nearest()) writeView(); if (jump) for (const a of ["x", "y", "z", "d", "yaw", "pitch"]) view[a] = view["t" + a]; wake();
}
function writeView() { const v = A.views[who]; if (!v) return; const w = view.td / 0.96 * 2 * tanV() * Math.max(0.6, cam.aspect) / U, h = w * host.clientHeight / Math.max(1, host.clientWidth); Object.assign(v, { x: view.tx / U - w / 2, y: view.tz / U - h / 2, w, h, mine: true }); seenView = [v.x, v.y, v.w].map(n => n.toFixed(1)).join(); }
function aim(x, y) { const r = R.domElement.getBoundingClientRect(); ray.setFromCamera(new T.Vector2((x - r.left) / r.width * 2 - 1, 1 - (y - r.top) / r.height * 2), cam); return ray.ray; }
const plane = new T.Plane(new V3(0, 1, 0), 0);
function onPlane(r, y) { plane.constant = -y; return r.intersectPlane(plane, new V3()); }
/** The space under a spot on the screen: the highest ground the line of sight meets first. */
function spaceAt(x, y) {
  const r = aim(x, y), F = model?.floor || 0, hs = new Set([0]); if (model) for (const k of shownSet) hs.add(+model.cells[k].e || 0); let best = null;
  for (const e of [...hs].sort((a, b) => b - a)) for (const f of F > 0 ? Array.from({ length: F + 1 }, (_, i) => F - i) : [F]) { const p = onPlane(r, f * FLOOR + e * STEP); if (!p) continue; const k = A.at(p.x / U, p.z / U, f), c = model?.cells[k]; if (c && shownSet.has(k) && (+c.e || 0) === e) { const d = p.distanceTo(r.origin); if (!best || d < best.d) best = { x: p.x / U, y: p.z / U, k, d }; } }
  if (best) return best; const p = onPlane(r, F * FLOOR) || new V3(view.x, 0, view.z); return { x: p.x / U, y: p.z / U, k: A.at(p.x / U, p.z / U, F) };
}
/** What stands under a spot on the screen: a figure or thing first, then a door or a wall that says something. */
function thingAt(x, y) {
  const r = aim(x, y); let best = "", bd = 1e9; const a = new V3(), b = new V3(), q = new V3();
  const im = new T.Matrix4(), rb = new T.Box3(), rr = new T.Ray(), rh = new V3(); for (const [id, m] of minis) { const z = m.g.visible && m.t.rig && (RIG[m.t.rig.k] || RIG.cart); if (!z) continue; im.makeRotationY(m.yaw).setPosition(m.g.position).invert(); rr.copy(r).applyMatrix4(im); rb.min.set(-z.w / 2, 0, -z.l / 2); rb.max.set(z.w / 2, m.t.rig.down ? 0.4 : z.h * 0.9, z.l / 2); if (rr.intersectBox(rb, rh)) { const d = rh.distanceTo(rr.origin) + 0.35; if (d < bd) { bd = d; best = id; } } }   // whoever sits on it is picked first
  for (const [id, m] of minis) { if (!m.g.visible || m.t.rig) continue; const p = m.g.position, h = m.t.down ? 0.25 : Math.max(0.25, m.tall) * m.size; a.set(p.x, p.y + 0.05, p.z); b.set(p.x, p.y + h * 0.9, p.z); const d2 = r.distanceSqToSegment(a, b, q), rad = (m.t.kind === "thing" ? 0.27 : 0.29) * m.size; if (d2 < rad * rad) { const d = q.distanceTo(r.origin); if (d < bd) { bd = d; best = id; } } }
  const inv = new T.Matrix4(), bx = new T.Box3(), lr = new T.Ray(), hit = new V3(), F = model.floor || 0;
  for (const e in model.edges) { const z = A.e(model.edges[e]); if (!(z.k === "door" || z.k === "window" || z.desc || (model.edit && A.building()))) continue; const s = A.side(e), [ka, kb] = endsOf(e); if (!s || A.fl(ka) !== F || !(shownSet.has(ka) || shownSet.has(kb))) continue; const y0 = Math.max(shownSet.has(ka) ? topOf(ka) : -9, shownSet.has(kb) ? topOf(kb) : -9); inv.makeRotationY(-Math.atan2(s[3] - s[1], s[2] - s[0])).setPosition((s[0] + s[2]) / 2 * U, y0, (s[1] + s[3]) / 2 * U).invert(); lr.copy(r).applyMatrix4(inv); const E = kit.E / 2; bx.min.set(-E, 0, -0.14); bx.max.set(E, z.k === "low" ? 0.45 : WALL, 0.14); if (lr.intersectBox(bx, hit)) { const d = hit.distanceTo(lr.origin); if (d < bd - 0.15) { bd = d; best = "e:" + e; } } }
  return best;
}
function pan(dx, dy) { const s = 2 * tanV() * view.td / Math.max(1, host.clientHeight), c = Math.cos(view.tyaw), n = Math.sin(view.tyaw), u = -dx * s, v = -dy * s / Math.max(0.35, Math.sin(view.tpitch)); view.tx += u * c + v * n; view.tz += -u * n + v * c; writeView(); wake(); }
function orbit(dx, dy) { view.tyaw -= dx * 0.0062; view.tpitch = clamp(view.tpitch + dy * 0.005, lowest(view.td), 1.53); wake(); }
function zoom(by, x, y) { const p = x == null ? null : zoomSpot(x, y), was = view.td; view.td = clamp(view.td * by, nearest(), 90); if (p && Math.hypot(p.x - view.tx, p.z - view.tz) < was * 2.5) { const k = 1 - view.td / was; view.tx += (p.x - view.tx) * k; view.tz += (p.z - view.tz) * k; } writeView(); wake(); }
function snap() { view.x = view.tx; view.z = view.tz; view.yaw = view.tyaw; view.pitch = view.tpitch; }
function listen() {
  host.addEventListener("contextmenu", e => e.preventDefault());
  host.addEventListener("wheel", e => { e.preventDefault(); e.stopPropagation(); zoom(Math.exp(clamp(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240) * 0.0016), e.clientX, e.clientY); }, { passive: false });
  host.addEventListener("pointerdown", e => {
    ptr = { x: e.clientX, y: e.clientY }; const touch = e.pointerType === "touch"; if (!model) return; A.use(model); if (touch) fingers.set(e.pointerId, [e.clientX, e.clientY]);
    const grab = o => { drag = { px: e.clientX, py: e.clientY, sx: e.clientX, sy: e.clientY, ...o }; e.stopPropagation(); if (!touch) e.preventDefault(); host.focus({ preventScroll: true }); try { host.setPointerCapture(e.pointerId); } catch (x) {} };
    if (touch && fingers.size === 2) { if (!drag) A.abort(); else if (drag.id) { drag.on = false; } const l = [...fingers.values()]; grab({ do: "two", d: Math.hypot(l[0][0] - l[1][0], l[0][1] - l[1][1]), a: Math.atan2(l[1][1] - l[0][1], l[1][0] - l[0][0]), mx: (l[0][0] + l[1][0]) / 2, my: (l[0][1] + l[1][1]) / 2 }); return; }
    if (e.button === 2) { grab({ do: "orbit", hit: thingAt(e.clientX, e.clientY), p: spaceAt(e.clientX, e.clientY) }); return; } /* a drag turns the camera, a plain press opens the menu */ if (e.button === 1) { grab({ do: "pan" }); return; } if (e.button) return;
    const how = A.press(who); if (how === "tool") return;   // drawing tools use the page's own pointer code
    const h = thingAt(e.clientX, e.clientY), p = spaceAt(e.clientX, e.clientY); grab({ do: "pan", tap: true, hit: h, p, id: how === "move" && h && !h.startsWith("e:") && minis.has(h) ? h : "" });
  });
  host.addEventListener("pointermove", e => {
    ptr = { x: e.clientX, y: e.clientY }; if (!model) return; if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [e.clientX, e.clientY]); const g = drag;
    if (!g) { if (e.pointerType !== "touch" && !e.buttons) { A.use(model); const h = thingAt(e.clientX, e.clientY), p = spaceAt(e.clientX, e.clientY); hover = p; host.style.cursor = A.press(who) === "tool" ? "crosshair" : h ? "pointer" : "grab"; pointerMarks(); } return; }
    e.stopPropagation(); if (g.do === "two") { if (fingers.size < 2) return; const l = [...fingers.values()], d = Math.hypot(l[0][0] - l[1][0], l[0][1] - l[1][1]), a = Math.atan2(l[1][1] - l[0][1], l[1][0] - l[0][0]), mx = (l[0][0] + l[1][0]) / 2, my = (l[0][1] + l[1][1]) / 2; let da = a - g.a; if (da > Math.PI) da -= TAU; if (da < -Math.PI) da += TAU; view.tyaw += da; pan(mx - g.mx, 0); view.tpitch = clamp(view.tpitch + (my - g.my) * 0.005, lowest(view.td), 1.53); zoom(g.d / Math.max(12, d)); Object.assign(g, { d, a, mx, my }); snap(); return; }
    if (!g.moved && Math.hypot(e.clientX - g.sx, e.clientY - g.sy) < 6) return; g.moved = true; const dx = e.clientX - g.px, dy = e.clientY - g.py; g.px = e.clientX; g.py = e.clientY;
    if (g.do === "orbit") { orbit(dx, dy); return; }
    if (g.id) { A.use(model); const p = spaceAt(e.clientX, e.clientY), k = model.cells[p.k] ? topOf(p.k) : (model.floor || 0) * FLOOR; Object.assign(g, { on: true, x: p.x * U, z: p.y * U, y: k, k: p.k }); A.ruler(who, g.id, p.k); pointerMarks(); wake(); return; }
    pan(dx, dy); view.x = view.tx; view.z = view.tz;
  });
  const up = e => {
    fingers.delete(e.pointerId); const g = drag; if (!g) return; e.stopPropagation(); if (g.do === "two") { if (!fingers.size) drag = null; return; } drag = null; if (g.id) A.ruler(who, "", ""); if (e.type === "pointercancel") { wake(); return; }
    if (g.id && g.moved) { const el = document.elementFromPoint(e.clientX, e.clientY), over2 = host.contains(el); drag = { dropped: g.id }; const x = minis.get(g.id); if (x) x.path = []; A.drop(g.id, over2 ? g.k : "", over2 ? "" : el, { x: g.x / U, y: g.z / U }); drag = null; pointerMarks(); wake(); return; }
    if (g.do === "orbit" && !g.moved && g.p) { A.menu?.(who, { x: g.p.x, y: g.p.y, k: g.p.k }, g.hit, e.clientX, e.clientY); return; }
    if (g.tap && !g.moved) A.tap(who, { x: g.p.x, y: g.p.y, k: g.p.k }, g.hit);
  };
  host.addEventListener("pointerup", up); host.addEventListener("pointercancel", up); host.addEventListener("pointerleave", () => { if (!drag) { hover = null; pointerMarks(); } });
  const held = new Set(); let turning = 0; const go = () => { turning = 0; if (!held.size || !host.isConnected) return; const s = view.td * 0.02; if (held.has("KeyZ") || held.has("KeyQ")) view.tyaw -= 0.045; if (held.has("KeyC") || held.has("KeyE")) view.tyaw += 0.045; if (held.has("ArrowLeft") || held.has("KeyA")) pan(14, 0); if (held.has("ArrowRight") || held.has("KeyD")) pan(-14, 0); if (held.has("ArrowUp") || held.has("KeyW")) pan(0, 14); if (held.has("ArrowDown") || held.has("KeyS")) pan(0, -14); if (held.has("PageUp")) view.tpitch = clamp(view.tpitch + 0.03, lowest(view.td), 1.53); if (held.has("PageDown")) view.tpitch = clamp(view.tpitch - 0.03, lowest(view.td), 1.53); wake(); turning = requestAnimationFrame(go); };
  document.addEventListener("keydown", e => { if (!host.isConnected || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.("input, textarea, select, [contenteditable]")) return; const spin = /^Key[ZCQE]$/.test(e.code); if (!spin && !(e.target === host && /^(Arrow|Page)/.test(e.code))) return; e.preventDefault(); e.stopPropagation(); held.add(e.code); if (!turning) go(); }, true);
  camKey = code => { held.add(code); if (!turning) go(); return true; };
  document.addEventListener("keyup", e => held.delete(e.code)); addEventListener("blur", () => held.clear()); document.addEventListener("visibilitychange", () => { if (!document.hidden) wake(); });
}

/* ---------- Drawing a map ---------- */
let picSrc = "";
function show(m, w) {
  if (!host) setup(); A.use(m); U = 1 / A.w; model = m; const F = m.floor || 0, fresh = who !== w || !sig, sq = A.square(); if (who !== w) { for (const id of [...minis.keys()]) drop(id); born.clear(); lightSig = overSig = ruleSig = ""; seenView = null; }
  who = w; buildKit(sq); uni.uY.value = F * FLOOR; uni.uOut.value = 0; host.dataset.fsmap = w; if (w === "o") host.id = "fsSvg"; else host.removeAttribute("id"); if (!rule.isConnected) labels.append(rule);
  if ((m.bg?.src || "") !== picSrc) { picSrc = m.bg?.src || ""; if (uni.uPic.value !== glow) uni.uPic.value.dispose(); uni.uPic.value = glow; uni.uSee.value = glow; if (picSrc && A.pic(picSrc)) { const s = picSrc; new T.TextureLoader().load(s, t => { if (s !== picSrc) { t.dispose(); return; } t.colorSpace = T.SRGBColorSpace; t.flipY = false; t.anisotropy = 4; t.needsUpdate = true; uni.uPic.value = t; sig = ""; show(model, who); }); } } if (m.bg) Object.assign(uni.uPicBox.value, { x: m.bg.x * U, y: m.bg.y * U, z: m.bg.w * U, w: m.bg.w * m.bg.ratio * U });
  let id = m.grid + F + !!m.edit + (m.bg ? "b" : ""); for (const k in m.cells) { const c = m.cells[k]; id += k + c.k + (c.col || "") + (c.e || "") + (c.gap || "") + (c.dp || "") + (c.h || "") + (c.s ? JSON.stringify(c.s) : "") + ";"; } id += JSON.stringify(m.edges) + JSON.stringify(m.kinds || {});
  if (id !== sig) { const far = sig && !fresh && sig.slice(0, 6) !== id.slice(0, 6); sig = id; shownSet = new Set(shownCells(m)); if (far) born.clear(); build(m, fresh || far); }
  people(m, fresh); light(m); seeImage(m); overlays(m); pointerMarks(); talk(m); readView(fresh); wake();
}
function mount(w, el) {
  if (!host) setup(); if (el !== host) { const f = document.activeElement === host; host.setAttribute("aria-label", el.getAttribute("aria-label") || "Fight map"); el.replaceWith(host); if (f) host.focus({ preventScroll: true }); } size(); wake();
}

/* ---------- Minis from a file ---------- */
/** Joins corners that sit in the same spot. Takes loose triangles, gives { v: corners, f: triangles }. */
function weld(p) { const map = new Map(), v = [], f = new Uint32Array(p.length / 3); let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < p.length; i++) { const a = i % 3; if (p[i] < lo[a]) lo[a] = p[i]; if (p[i] > hi[a]) hi[a] = p[i]; } const q = 60000 / Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], 1e-6); for (let i = 0; i < p.length; i += 3) { const id = Math.round((p[i] - lo[0]) * q) + 65536 * (Math.round((p[i + 1] - lo[1]) * q) + 65536 * Math.round((p[i + 2] - lo[2]) * q)); let n = map.get(id); if (n == null) { n = v.length / 3; map.set(id, n); v.push(p[i], p[i + 1], p[i + 2]); } f[i / 3] = n; } return { v, f, from: map }; }
/** Fewer triangles with the same shape: the edges that matter least are folded away first (quadric error, after Garland and Heckbert). */
async function fewer(v, f, want, step) {
  const nv = v.length / 3; let nt = f.length / 3; const q = new Float64Array(nv * 10), P = Float64Array.from(v), tri = Uint32Array.from(f), dead = new Uint8Array(nt), dirty = new Uint8Array(nt), N = new Float64Array(nt * 3), err = new Float64Array(nt * 4), start = new Uint32Array(nv), many = new Uint32Array(nv), rim = new Uint8Array(nv); let refs = [], left = nt;
  const Q = (a, b, i) => q[a * 10 + i] + (b < 0 ? 0 : q[b * 10 + i]);
  const cost = (a, b, x, y, z) => { const m = i => Q(a, b, i); return m(0) * x * x + 2 * m(1) * x * y + 2 * m(2) * x * z + 2 * m(3) * x + m(4) * y * y + 2 * m(5) * y * z + 2 * m(6) * y + m(7) * z * z + 2 * m(8) * z + m(9); }, best = [0, 0, 0];
  const edge = (a, b) => { const m = i => Q(a, b, i), det = m(0) * (m(4) * m(7) - m(5) * m(5)) - m(1) * (m(1) * m(7) - m(5) * m(2)) + m(2) * (m(1) * m(5) - m(4) * m(2)); if (Math.abs(det) > 1e-9 && !(rim[a] && rim[b])) { const c0 = m(4) * m(7) - m(5) * m(5), c1 = m(1) * m(7) - m(2) * m(5), c2 = m(1) * m(5) - m(2) * m(4); best[0] = -(m(3) * c0 - m(6) * c1 + m(8) * c2) / det; best[1] = -(-m(3) * c1 + m(6) * (m(0) * m(7) - m(2) * m(2)) - m(8) * (m(0) * m(5) - m(1) * m(2))) / det; best[2] = -(m(3) * c2 - m(6) * (m(0) * m(5) - m(1) * m(2)) + m(8) * (m(0) * m(4) - m(1) * m(1))) / det; const mx = (P[3 * a] + P[3 * b]) / 2 - best[0], my = (P[3 * a + 1] + P[3 * b + 1]) / 2 - best[1], mz = (P[3 * a + 2] + P[3 * b + 2]) / 2 - best[2], L = (P[3 * a] - P[3 * b]) ** 2 + (P[3 * a + 1] - P[3 * b + 1]) ** 2 + (P[3 * a + 2] - P[3 * b + 2]) ** 2; if (mx * mx + my * my + mz * mz < L * 4) return cost(a, b, best[0], best[1], best[2]); }
    let e = 1e99; for (const t of [0, 1, 0.5]) { const x = mix(P[3 * a], P[3 * b], t), y = mix(P[3 * a + 1], P[3 * b + 1], t), z = mix(P[3 * a + 2], P[3 * b + 2], t), c = cost(a, b, x, y, z); if (c < e) { e = c; best[0] = x; best[1] = y; best[2] = z; } } return e; };
  const errs = t => { let m = 1e99; for (let j = 0; j < 3; j++) { const e = edge(tri[3 * t + j], tri[3 * t + (j + 1) % 3]); err[4 * t + j] = e; if (e < m) m = e; } err[4 * t + 3] = m; };
  const refsNow = () => { many.fill(0); for (let t = 0; t < nt; t++) if (!dead[t]) for (let j = 0; j < 3; j++) many[tri[3 * t + j]]++; let s = 0; for (let i = 0; i < nv; i++) { start[i] = s; s += many[i]; many[i] = 0; } refs = new Array(s); for (let t = 0; t < nt; t++) if (!dead[t]) for (let j = 0; j < 3; j++) { const a = tri[3 * t + j]; refs[start[a] + many[a]++] = t * 4 + j; } };
  for (let t = 0; t < nt; t++) { const a = 3 * tri[3 * t], b = 3 * tri[3 * t + 1], c = 3 * tri[3 * t + 2]; let x = (P[b + 1] - P[a + 1]) * (P[c + 2] - P[a + 2]) - (P[b + 2] - P[a + 2]) * (P[c + 1] - P[a + 1]), y = (P[b + 2] - P[a + 2]) * (P[c] - P[a]) - (P[b] - P[a]) * (P[c + 2] - P[a + 2]), z = (P[b] - P[a]) * (P[c + 1] - P[a + 1]) - (P[b + 1] - P[a + 1]) * (P[c] - P[a]); const L = Math.hypot(x, y, z); if (L < 1e-14 || a === b || b === c || a === c) { dead[t] = 1; left--; continue; } x /= L; y /= L; z /= L; N[3 * t] = x; N[3 * t + 1] = y; N[3 * t + 2] = z; const d = -(x * P[a] + y * P[a + 1] + z * P[a + 2]), k = [x * x, x * y, x * z, x * d, y * y, y * z, y * d, z * z, z * d, d * d]; for (let j = 0; j < 3; j++) { const o = 10 * tri[3 * t + j]; for (let i = 0; i < 10; i++) q[o + i] += k[i]; } }
  { const seen = new Map(); for (let t = 0; t < nt; t++) if (!dead[t]) for (let j = 0; j < 3; j++) { const a = tri[3 * t + j], b = tri[3 * t + (j + 1) % 3], id = Math.min(a, b) * nv + Math.max(a, b); seen.set(id, (seen.get(id) || 0) + 1); } for (const [id, n] of seen) if (n === 1) { rim[Math.floor(id / nv)] = 1; rim[id % nv] = 1; } }
  for (let t = 0; t < nt; t++) if (!dead[t]) errs(t); refsNow();
  const flips = (x, y, z, a, b, gone) => { for (let k = 0; k < many[a]; k++) { const r = refs[start[a] + k], t = r >> 2, s = r & 3; if (dead[t]) continue; const i = tri[3 * t + (s + 1) % 3], j = tri[3 * t + (s + 2) % 3]; if (i === b || j === b) { gone[k] = 1; continue; } gone[k] = 0; let ax = P[3 * i] - x, ay = P[3 * i + 1] - y, az = P[3 * i + 2] - z, bx = P[3 * j] - x, by = P[3 * j + 1] - y, bz = P[3 * j + 2] - z; const la = Math.hypot(ax, ay, az) || 1e-12, lb = Math.hypot(bx, by, bz) || 1e-12; ax /= la; ay /= la; az /= la; bx /= lb; by /= lb; bz /= lb; if (Math.abs(ax * bx + ay * by + az * bz) > 0.999) return true; const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, L = Math.hypot(nx, ny, nz) || 1e-12; if ((nx * N[3 * t] + ny * N[3 * t + 1] + nz * N[3 * t + 2]) / L < 0.2) return true; } return false; };
  const size = Math.max(...[0, 1, 2].map(a => { let l = 1e9, h = -1e9; for (let i = a; i < P.length; i += 3) { if (P[i] < l) l = P[i]; if (P[i] > h) h = P[i]; } return h - l; })), unit = (size / 1000) ** 2;
  for (let round = 0; round < 90 && left > want; round++) {
    if (round % 5 === 0 && round) refsNow(); dirty.fill(0); const limit = unit * 0.0003 * (round + 3) ** 4; const g0 = [], g1 = [];
    for (let t = 0; t < nt && left > want; t++) {
      if (dead[t] || dirty[t] || err[4 * t + 3] > limit) continue;
      for (let j = 0; j < 3; j++) { if (err[4 * t + j] > limit) continue; const a = tri[3 * t + j], b = tri[3 * t + (j + 1) % 3]; if (rim[a] !== rim[b]) continue; edge(a, b); const [x, y, z] = best; g0.length = many[a]; g1.length = many[b]; if (flips(x, y, z, a, b, g0) || flips(x, y, z, b, a, g1)) continue;
        P[3 * a] = x; P[3 * a + 1] = y; P[3 * a + 2] = z; for (let i = 0; i < 10; i++) q[10 * a + i] += q[10 * b + i]; const s0 = refs.length, fix = (n, gone) => { for (let k = 0; k < many[n]; k++) { const r = refs[start[n] + k], u = r >> 2; if (dead[u]) continue; if (gone[k]) { dead[u] = 1; left--; continue; } tri[3 * u + (r & 3)] = a; dirty[u] = 1; errs(u); refs.push(r); } }; fix(a, g0); fix(b, g1); start[a] = s0; many[a] = refs.length - s0; break; }
    }
    if (round % 4 === 3) { step?.(clamp((f.length / 3 - left) / Math.max(1, f.length / 3 - want), 0, 1)); await new Promise(r => setTimeout(r)); }
  }
  const map = new Int32Array(nv).fill(-1), ov = [], of = []; for (let t = 0; t < nt; t++) if (!dead[t]) for (let j = 0; j < 3; j++) { const a = tri[3 * t + j]; if (map[a] < 0) { map[a] = ov.length / 3; ov.push(P[3 * a], P[3 * a + 1], P[3 * a + 2]); } of.push(map[a]); } return { v: ov, f: of };
}
/** The triangles in an STL file, as loose corners. */
function readStl(buf) {
  const d = new DataView(buf), n = buf.byteLength > 84 ? d.getUint32(80, true) : 0; if (n && 84 + n * 50 === buf.byteLength || (n && 84 + n * 50 < buf.byteLength && !/^solid[\s\S]{0,400}facet/.test(new TextDecoder().decode(new Uint8Array(buf, 0, 500))))) { const p = new Float32Array(n * 9); for (let i = 0; i < n; i++) for (let j = 0; j < 9; j++) p[i * 9 + j] = d.getFloat32(84 + i * 50 + 12 + j * 4, true); return p; }
  const p = [], re = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/g, s = new TextDecoder().decode(buf); let m; while ((m = re.exec(s))) p.push(+m[1], +m[2], +m[3]); if (p.length < 9) throw new Error("This file has no figure in it."); return Float32Array.from(p);
}
/** The first figure inside a ZIP file. */
async function unzip(buf) {
  const d = new DataView(buf), u = new Uint8Array(buf); let e = buf.byteLength - 22; while (e >= 0 && d.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error("This ZIP file can't be opened."); let at = d.getUint32(e + 16, true); const n = d.getUint16(e + 10, true);
  for (let i = 0; i < n; i++) { const how = d.getUint16(at + 10, true), size = d.getUint32(at + 20, true), full = d.getUint32(at + 24, true), nl = d.getUint16(at + 28, true), xl = d.getUint16(at + 30, true), cl = d.getUint16(at + 32, true), off = d.getUint32(at + 42, true), name = new TextDecoder().decode(u.subarray(at + 46, at + 46 + nl)); at += 46 + nl + xl + cl; if (!/\.(stl|glb)$/i.test(name) || /__MACOSX/.test(name)) continue; if (full > 3e8) throw new Error("The figure in this ZIP file is too big."); const s = off + 30 + d.getUint16(off + 26, true) + d.getUint16(off + 28, true), b = u.slice(s, s + size); return { name, buf: how === 0 ? b.buffer : await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer() }; }
  throw new Error("There's no STL or GLB file in this ZIP.");
}
/** The triangles in a GLB file with a color for each corner. */
async function readGlb(buf) {
  const d = new DataView(buf); if (d.getUint32(0, true) !== 0x46546c67) throw new Error("This GLB file can't be read."); const jl = d.getUint32(12, true), J = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jl))), bin = 20 + jl + 8; if ((J.extensionsRequired || []).length) throw new Error("This GLB file is packed in a way the map can't read. Export it without compression."); const pos = [], col = [], shots = {};
  const read = i => { const a = J.accessors[i], v = J.bufferViews[a.bufferView], w = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type], [get, sz, div] = { 5126: ["getFloat32", 4, 1], 5125: ["getUint32", 4, 1], 5123: ["getUint16", 2, 65535], 5121: ["getUint8", 1, 255] }[a.componentType], st = v.byteStride || w * sz, o = bin + (v.byteOffset || 0) + (a.byteOffset || 0), out = new Float64Array(a.count * w); for (let j = 0; j < a.count; j++) for (let k = 0; k < w; k++) out[j * w + k] = d[get](o + j * st + k * sz, true) / (a.normalized ? div : 1); return { a: out, w }; };
  const shot = async i => { if (shots[i]) return shots[i]; const im = J.images[J.textures[i].source], v = J.bufferViews[im.bufferView], bm = await createImageBitmap(new Blob([new Uint8Array(buf, bin + (v.byteOffset || 0), v.byteLength)], { type: im.mimeType })), w = Math.min(1024, bm.width), h = Math.min(1024, bm.height), c = canvas(w, h), x = c.getContext("2d"); x.drawImage(bm, 0, 0, w, h); return shots[i] = { w, h, d: x.getImageData(0, 0, w, h).data }; };
  const walk = async (i, M) => { const n = J.nodes[i], L = new T.Matrix4(); if (n.matrix) L.fromArray(n.matrix); else L.compose(new V3(...(n.translation || [0, 0, 0])), new T.Quaternion(...(n.rotation || [0, 0, 0, 1])), new V3(...(n.scale || [1, 1, 1]))); const W2 = M.clone().multiply(L);
    if (n.mesh != null) for (const p of J.meshes[n.mesh].primitives) { if (p.mode != null && p.mode !== 4) continue; const P = read(p.attributes.POSITION), ix = p.indices != null ? read(p.indices).a : Float64Array.from({ length: P.a.length / 3 }, (_, j) => j), mt = J.materials?.[p.material]?.pbrMetallicRoughness || {}, f = (mt.baseColorFactor || [1, 1, 1]).slice(0, 3).map(c => Math.round((c ** (1 / 2.2)) * 255)), tx = mt.baseColorTexture && p.attributes.TEXCOORD_0 != null ? await shot(mt.baseColorTexture.index) : null, uv = tx && read(p.attributes.TEXCOORD_0).a, q = new V3(); for (const j of ix) { q.set(P.a[3 * j], P.a[3 * j + 1], P.a[3 * j + 2]).applyMatrix4(W2); pos.push(q.x, q.y, q.z); if (tx) { const u = ((uv[2 * j] % 1) + 1) % 1, v = ((uv[2 * j + 1] % 1) + 1) % 1, o = 4 * (Math.min(tx.h - 1, Math.floor(v * tx.h)) * tx.w + Math.min(tx.w - 1, Math.floor(u * tx.w))); col.push(tx.d[o] * f[0] / 255, tx.d[o + 1] * f[1] / 255, tx.d[o + 2] * f[2] / 255); } else col.push(...f); } }
    for (const c of n.children || []) await walk(c, W2); };
  for (const r of J.scenes?.[J.scene || 0]?.nodes || J.nodes.map((_, i) => i)) await walk(r, new T.Matrix4()); if (pos.length < 9) throw new Error("This file has no figure in it."); return { pos: Float32Array.from(pos), col };
}
/** Reads a figure from a file and makes it light: { bytes: Uint8Array, tris, from }. */
async function readMini(file, step) {
  if (file.size > 2.2e8) throw new Error("That file is over 220 MB. Pick a smaller one."); let name = file.name, buf = await file.arrayBuffer(); if (/\.zip$/i.test(name) || new DataView(buf).getUint32(0, true) === 0x04034b50) ({ name, buf } = await unzip(buf)); const glb = /\.glb$/i.test(name) || new DataView(buf).getUint32(0, true) === 0x46546c67, src = glb ? await readGlb(buf) : { pos: readStl(buf) }; if (src.pos.length / 9 > 1.6e6) throw new Error("That figure is too detailed for the map. Pick a smaller file.");
  if (!glb) for (let i = 0; i < src.pos.length; i += 3) { const y = src.pos[i + 1]; src.pos[i + 1] = src.pos[i + 2]; src.pos[i + 2] = -y; }   // STL files stand on their z side
  step?.(0.02); await new Promise(r => setTimeout(r)); const W2 = weld(src.pos), from = W2.f.length / 3, S = from > 15000 ? await fewer(W2.v, W2.f, 14000, step) : { v: W2.v, f: W2.f }; let rgb = null;
  if (src.col) { const n = S.v.length / 3, cell = new Map(), lo = [0, 1, 2].map(a => { let l = 1e9; for (let i = a; i < src.pos.length; i += 3) l = Math.min(l, src.pos[i]); return l; }), hi = [0, 1, 2].map(a => { let l = -1e9; for (let i = a; i < src.pos.length; i += 3) l = Math.max(l, src.pos[i]); return l; }), q = 48 / Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]), key = (x, y, z) => x + 64 * (y + 64 * z); for (let i = 0; i < src.pos.length; i += 3) { const k = key(...[0, 1, 2].map(a => Math.floor((src.pos[i + a] - lo[a]) * q))); let l = cell.get(k); if (!l) cell.set(k, l = []); if (l.length < 60) l.push(i); } rgb = new Uint8Array(n * 3); for (let i = 0; i < n; i++) { const p = [S.v[3 * i], S.v[3 * i + 1], S.v[3 * i + 2]], c = p.map((x, a) => Math.floor((x - lo[a]) * q)); let b = -1, bd = 1e99; for (let dx = -1; dx < 2; dx++) for (let dy = -1; dy < 2; dy++) for (let dz = -1; dz < 2; dz++) for (const j of cell.get(key(c[0] + dx, c[1] + dy, c[2] + dz)) || []) { const e = (src.pos[j] - p[0]) ** 2 + (src.pos[j + 1] - p[1]) ** 2 + (src.pos[j + 2] - p[2]) ** 2; if (e < bd) { bd = e; b = j; } } for (let a = 0; a < 3; a++) rgb[3 * i + a] = b < 0 ? 170 : src.col[b + a]; } }
  const n = S.v.length / 3, m = S.f.length, wide = n > 65535, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < S.v.length; i++) { lo[i % 3] = Math.min(lo[i % 3], S.v[i]); hi[i % 3] = Math.max(hi[i % 3], S.v[i]); }
  const span = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1, out = new ArrayBuffer(28 + n * 6 + m * (wide ? 4 : 2) + (rgb ? n * 3 : 0)), o = new DataView(out); o.setUint32(0, 0x314d4842, true); o.setUint32(4, n, true); o.setUint32(8, m, true); o.setUint32(12, (wide ? 1 : 0) + (rgb ? 2 : 0), true); for (let a = 0; a < 3; a++) o.setFloat32(16 + 4 * a, (hi[a] - lo[a]) / span, true); let at = 28; for (let i = 0; i < n * 3; i++, at += 2) o.setUint16(at, Math.round((S.v[i] - lo[i % 3]) / span * 65535), true); for (let i = 0; i < m; i++, at += wide ? 4 : 2) wide ? o.setUint32(at, S.f[i], true) : o.setUint16(at, S.f[i], true); if (rgb) new Uint8Array(out).set(rgb, at); return { bytes: new Uint8Array(out), tris: m / 3, from };
}
/** A figure from its small form, standing on the middle of a space, with dark paint in its folds so the detail reads. */
function openMini(bytes) {
  const d = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); if (bytes.byteLength < 28 || d.getUint32(0, true) !== 0x314d4842) throw new Error("That isn't a figure."); const n = d.getUint32(4, true), m = d.getUint32(8, true), fl = d.getUint32(12, true), wide = fl & 1, ex = [16, 20, 24].map(o => d.getFloat32(o, true)); if (n > 400000 || m > 1.5e6 || bytes.byteLength !== 28 + n * 6 + m * (wide ? 4 : 2) + (fl & 2 ? n * 3 : 0) || !ex.every(v => v >= 0 && v <= 1.001) || !(Math.max(...ex) > 0.5)) throw new Error("That figure is damaged.");   /* its longest side is 1 by how readMini writes it */
  const p = new Float32Array(n * 3), ix = new Uint32Array(m); let at = 28; for (let i = 0; i < n * 3; i++, at += 2) p[i] = d.getUint16(at, true) / 65535; for (let i = 0; i < m; i++, at += wide ? 4 : 2) { ix[i] = wide ? d.getUint32(at, true) : d.getUint16(at, true); if (ix[i] >= n) throw new Error("That figure is damaged."); }
  // As tall as other figures, but never wider than its space by much.
  const s = Math.min(0.98 / Math.max(ex[1], 0.05), 0.98 / Math.max(ex[0], ex[2], 0.05)); for (let i = 0; i < n; i++) { p[3 * i] = (p[3 * i] - ex[0] / 2) * s; p[3 * i + 1] *= s; p[3 * i + 2] = (p[3 * i + 2] - ex[2] / 2) * s; }
  const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(p, 3)); g.setIndex(new T.BufferAttribute(ix, 1)); g.computeVertexNormals(); const N = g.attributes.normal.array, sum = new Float32Array(n), cnt = new Float32Array(n), add = (a, b) => { const x = p[3 * b] - p[3 * a], y = p[3 * b + 1] - p[3 * a + 1], z = p[3 * b + 2] - p[3 * a + 2], L = Math.hypot(x, y, z) || 1; sum[a] += (x * N[3 * a] + y * N[3 * a + 1] + z * N[3 * a + 2]) / L; cnt[a]++; }; for (let i = 0; i < m; i += 3) for (let j = 0; j < 3; j++) { add(ix[i + j], ix[i + (j + 1) % 3]); add(ix[i + j], ix[i + (j + 2) % 3]); }
  let fold = sum.map((v, i) => v / (cnt[i] || 1)); for (let r = 0; r < 2; r++) { const q = fold.slice(), c = new Float32Array(n).fill(1); for (let i = 0; i < m; i += 3) for (let j = 0; j < 3; j++) { const a = ix[i + j], b = ix[i + (j + 1) % 3]; q[a] += fold[b]; c[a]++; q[b] += fold[a]; c[b]++; } fold = q.map((v, i) => v / c[i]); }
  const c = new Float32Array(n * 3), k = new T.Color(); for (let i = 0; i < n; i++) { const w = clamp(1 - fold[i] * 2.6, 0.3, 1.3) * mix(0.82, 1.06, clamp(p[3 * i + 1], 0, 1)); if (fl & 2) k.setRGB(bytes[at + 3 * i] / 255, bytes[at + 3 * i + 1] / 255, bytes[at + 3 * i + 2] / 255, T.SRGBColorSpace); else k.setRGB(1, 1, 1); c[3 * i] = k.r * w; c[3 * i + 1] = k.g * w; c[3 * i + 2] = k.b * w; } g.setAttribute("color", new T.BufferAttribute(c, 3)); return { geo: g, h: ex[1] * s, colored: !!(fl & 2), tris: m / 3 };
}
/** A small turning picture of a figure, for choosing how it looks. */
function preview(box2, mini, look) {
  const r = new T.WebGLRenderer({ antialias: true, alpha: true }), sc = new T.Scene(), c = new T.PerspectiveCamera(32, 1, 0.1, 20), mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 }), m = new T.Mesh(mini.geo, mat), l = new T.DirectionalLight("#fff0d8", 3), b = new T.Mesh(cyl(0.36, 0.38, 0.06, 32), new T.MeshStandardMaterial({ color: "#2b2724" })); l.position.set(-1.5, 3, 2); sc.add(new T.HemisphereLight("#dfe8ff", "#6a5848", 1.6), l, m, b); b.position.y = -0.03; r.setSize(260, 260); r.setPixelRatio(Math.min(2, devicePixelRatio)); box2.replaceChildren(r.domElement); let on = true, a = 0.4; const go = () => { if (!on || !box2.isConnected) { r.dispose(); r.forceContextLoss(); return; } a += 0.008; mat.color.set(mini.colored ? "#ffffff" : look.col || "#b9b2a6"); mat.metalness = look.metal ? 0.6 : 0.05; m.scale.setScalar(+look.size || 1); m.rotation.y = (+look.turn || 0) * Math.PI / 180; c.position.set(Math.sin(a) * 2.5, 1.35, Math.cos(a) * 2.5); c.lookAt(0, 0.45, 0); r.render(sc, c); requestAnimationFrame(go); }; go(); return () => { on = false; };
}

/* ---------- Minis are kept on this device, and chosen in a small window ---------- */
const kept = new Map(), waits = new Map(), tries = new Map(), sent = new Set(); let dbWait = null;
const db = () => dbWait || (dbWait = new Promise((ok, no) => { const r = indexedDB.open("bh-minis", 1); r.onupgradeneeded = () => r.result.createObjectStore("m"); r.onsuccess = () => ok(r.result); r.onerror = () => { dbWait = null; no(r.error); }; }));
const dbDo = (mode, f) => db().then(d => new Promise((ok, no) => { const t = d.transaction("m", mode), q = f(t.objectStore("m")); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); }));
/** A figure by its id. The first ask fetches it, and then() of everyone who asked meanwhile is called once it is here. One that isn't to be had is asked for again a few times, because a figure can reach the others a moment before it has finished saving online. */
function miniGet(id, then) {
  const m = kept.get(id); if (m && m !== 1) return m;
  if (then) { const l = waits.get(id) || []; l.push(then); waits.set(id, l); }
  if (m === 1 || typeof id !== "string") return null; kept.set(id, 1);
  const fail = () => { kept.delete(id); const n = (tries.get(id) || 0) + 1; tries.set(id, n); if (n <= 4 && waits.has(id)) setTimeout(() => { if (!kept.has(id)) miniGet(id); }, 4000 * n); else waits.delete(id); };
  dbDo("readonly", s => s.get(id)).catch(() => null).then(async b => {
    if (!b && A.cloudGet && /^[0-9a-f]{32}$/.test(id)) { const t = await A.cloudGet(id); if (t) { const raw = atob(t); b = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) b[i] = raw.charCodeAt(i); if (await hashOf(b) !== id) return fail(); /* only the bytes this id was made from */ openMini(b); dbDo("readwrite", s => s.put(b, id)).catch(() => {}); } }   // someone else's figure: fetched once, then kept on this device
    if (!b) return fail(); kept.set(id, openMini(new Uint8Array(b))); tries.delete(id); const l = waits.get(id) || []; waits.delete(id); l.forEach(f => { try { f(); } catch (e) { console.error(e); } });
  }).catch(fail); return null;
}
/** A figure's id: 32 hex digits made from its own bytes, so the same figure is the same everywhere. */
const hashOf = async bytes => [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].slice(0, 16).map(b => b.toString(16).padStart(2, "0")).join("");
async function miniPut(bytes) {
  let id = "m" + Math.random().toString(36).slice(2, 12); try { id = await hashOf(bytes); } catch (e) {}
  const mini = openMini(bytes); await dbDo("readwrite", s => s.put(bytes, id)); kept.set(id, mini);
  return id;
}
/** Saves a figure online so the others at the table see it too. Asked for when the figure is used, once a visit; it waits for the saving, but not for long. */
async function miniShare(id) {
  if (!A.cloudPut || !A.shared?.() || sent.has(id) || !/^[0-9a-f]{32}$/.test(id || "")) return;
  const got = await dbDo("readonly", s => s.get(id)).catch(() => null); if (!got) return; const bytes = got instanceof Uint8Array ? got : new Uint8Array(got);
  let t = ""; for (let i = 0; i < bytes.length; i += 8192) t += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
  if (await Promise.race([A.cloudPut(id, btoa(t)), new Promise(ok => setTimeout(ok, 6000, false))])) sent.add(id);
}
/** The window for picking a figure. o: { name, look, done(look or null) } */
function miniDialog(o) {
  const look = { size: 1, turn: 0, col: "#b9b2a6", metal: false, ...(o.look || {}) }, box = document.createElement("div"); let stop = null, mini = null;
  box.className = "fs-minibox"; box.innerHTML = `<div role="dialog" aria-modal="true" aria-label="3D figure"><h3></h3><p class="hint">Pick the STL file you bought from HeroForge. The ZIP it comes in works too, and so does a GLB file. The map makes it light enough to play with.</p><div class="row"><label class="fs-tool"><input type="file" accept=".stl,.zip,.glb" hidden>Choose a file</label></div><div class="say" aria-live="polite"></div><div class="pic" hidden></div><div class="knobs" hidden><label>Size <input type="range" data-k="size" min="0.5" max="2" step="0.05"></label><label>Turn <input type="range" data-k="turn" min="0" max="345" step="15"></label><label class="c">Color <input type="color" data-k="col"></label><label class="c"><input type="checkbox" data-k="metal"> Metal</label></div><p class="hint" data-where></p><div class="row"><button class="fs-tool on" data-b="ok" disabled>Use it</button><button class="fs-tool" data-b="none">No figure</button><button class="fs-tool" data-b="x">Cancel</button></div></div>`;
  const $ = q => box.querySelector(q), say = $(".say"), close = () => { stop?.(); box.remove(); removeEventListener("keydown", esc, true); }, esc = e => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
  $("h3").textContent = "A 3D figure for " + (o.name || "this one"); $("[data-where]").textContent = A.shared?.() ? "When you press Use it, the figure is saved online so everyone at your table sees it on the new map." : "The figure is kept on this device.";
  const draw = () => { if (!mini) return; $(".pic").hidden = $(".knobs").hidden = false; $('[data-b="ok"]').disabled = false; box.querySelectorAll(".c").forEach(x => { x.hidden = mini.colored; }); box.querySelectorAll("[data-k]").forEach(i => { if (i.type === "checkbox") i.checked = !!look[i.dataset.k]; else i.value = look[i.dataset.k]; }); stop?.(); stop = preview($(".pic"), mini, look); };
  if (look.id) { mini = miniGet(look.id, () => { mini = miniGet(look.id); draw(); }); if (!mini) say.textContent = "Fetching the figure you chose before."; }
  box.addEventListener("input", e => { const i = e.target, k = i.dataset.k; if (k) look[k] = i.type === "checkbox" ? i.checked : i.type === "range" ? +i.value : i.value; });
  $("input[type=file]").addEventListener("change", async e => {
    const f = e.target.files[0]; e.target.value = ""; if (!f) return; say.textContent = "Reading the file.";
    try { const r = await readMini(f, p => { say.textContent = `Making it lighter: ${Math.round(p * 100)}%`; }); look.id = await miniPut(r.bytes); mini = miniGet(look.id); say.textContent = `Ready. ${Math.round(r.tris).toLocaleString()} triangles${r.from > r.tris ? `, down from ${Math.round(r.from).toLocaleString()}` : ""}, ${Math.round(r.bytes.length / 1024)} KB.`; draw(); }
    catch (err) { console.error(err); say.textContent = /figure|file|ZIP|GLB|MB|detailed/.test(err?.message || "") ? err.message : "That file couldn't be read. It needs to be an STL, ZIP or GLB file."; }
  });
  box.addEventListener("click", e => { const b = e.target.closest("[data-b]")?.dataset.b; if (!b && e.target !== box) return; close(); if (b === "ok") { const l = { id: look.id, size: +look.size, turn: +look.turn, col: look.col, metal: !!look.metal }; miniShare(l.id).catch(() => {}).then(() => o.done(l)); } if (b === "none") o.done(null); });
  addEventListener("keydown", esc, true); document.body.append(box); if (mini) draw();
}

return {
  start(api) { A = api; U = 1 / A.w; }, mount, show, wake, readMini, openMini, preview, miniDialog, miniGet, miniPut, miniShare, setView: () => { if (model) readView(); }, look: k => { if (!model) return; A.use(model); const p = at3(k), r = host.getBoundingClientRect(), v = new V3(p.x, p.y, p.z).project(cam); if (Math.abs(v.x) > 0.8 || Math.abs(v.y) > 0.8) { view.tx = p.x; view.tz = p.z; writeView(); wake(); } }, marks: pointerMarks,
  point: e => { A.use(model); const p = spaceAt(e.clientX, e.clientY); return { x: p.x, y: p.y, k: p.k }; }, hit: e => thingAt(e?.clientX ?? ptr.x, e?.clientY ?? ptr.y),
  /** W, A, S and D as seen on screen: up is always away from the camera. */
  camKey: code => !!camKey && camKey(code),
  turnKeys: keys => { const x = (keys.has("d") ? 1 : 0) - (keys.has("a") ? 1 : 0), y = (keys.has("s") ? 1 : 0) - (keys.has("w") ? 1 : 0); if (!x && !y) return keys; const c = Math.cos(view.tyaw), s = Math.sin(view.tyaw), a = Math.round(Math.atan2(-x * s + y * c, x * c + y * s) / (Math.PI / 4)) * Math.PI / 4, X = Math.round(Math.cos(a)), Y = Math.round(Math.sin(a)); return new Set([X > 0 && "d", X < 0 && "a", Y > 0 && "s", Y < 0 && "w"].filter(Boolean)); },
  shows: el => !!host && host.contains(el),
  /** How long one whole picture takes to draw, shadows included, in ms. For tests. */
  bench: (n = 30) => { const gl = R.getContext(), px = new Uint8Array(4), t = performance.now(); for (let i = 0; i < n; i++) { R.shadowMap.needsUpdate = true; R.render(scene, cam); } gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const x = gl.getExtension("WEBGL_debug_renderer_info"); return { ms: (performance.now() - t) / n, gpu: x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : "" }; },
  /** Where a space is on the screen, for tests. */
  where: k => { A.use(model); const p = at3(k), r = R.domElement.getBoundingClientRect(), v = new V3(p.x, p.y, p.z).project(cam); return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height }; }, top: (on = view.tpitch < 1.5) => { if (on && view.tpitch < 1.5) view.tilt = view.tpitch; view.tpitch = on ? 1.53 : view.tilt || 0.95; wake(); }, /* straight down, and back to the tilt it had */ center: id => { const x = minis.get(id); if (!x) return false; view.tx = x.p.x; view.tz = x.p.z; wake(); return true; }, pose: id => { const x = minis.get(id); return x && x.p ? { x: x.p.x / U, y: x.p.z / U, yaw: x.yaw } : null; }, /* where a figure is drawn right now, for the tests */ stats: () => ({ ms: slow, ratio, calls: R?.info.render.calls, tris: R?.info.render.triangles, view: { ...view }, minis: minis.size, shown: [...minis.values()].filter(x => x.g.visible).length, dust: !!dust?.visible, doors: [...doors].map(([e, d]) => [e, d.a, d.to]) })
};
})();
