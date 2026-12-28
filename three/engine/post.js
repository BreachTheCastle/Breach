/* Post effects, in the order a frame passes through them:

     scene  ->  ambient occlusion  ->  haze (volumetric light)  ->  bloom on
     what glows  ->  depth of field  ->  anti-aliasing  ->  filmic tone
     mapping (AgX)  ->  colour grading  ->  vignette  ->  grain

   Every one can be switched off (E.fx), and the quality step decides how
   much each costs. */

import * as THREE from "../vendor/three.webgpu.js";
import { pass, mrt, output, emissive, velocity, screenUV, screenCoordinate, uniform, vec2, vec3, vec4, float, mix, smoothstep, dot, renderOutput, interleavedGradientNoise, time, fract } from "../vendor/three.tsl.js";
import { bloom } from "../vendor/addons/tsl/display/BloomNode.js";
import { ao } from "../vendor/addons/tsl/display/GTAONode.js";
import { fxaa } from "../vendor/addons/tsl/display/FXAANode.js";
import { traa } from "../vendor/addons/tsl/display/TRAANode.js";
import { dof } from "../vendor/addons/tsl/display/DepthOfFieldNode.js";
import { gaussianBlur } from "../vendor/addons/tsl/display/GaussianBlurNode.js";

const LUMA = vec3(0.2126, 0.7152, 0.0722);

export function lookUniforms(E) {
  if (E.u) return E.u;
  const L = E.look;
  E.u = {
    bloom: uniform(L.bloom), haze: uniform(L.haze), focus: uniform(L.focus), blur: uniform(L.blur),
    vignette: uniform(L.vignette), grain: uniform(L.grain), warmth: uniform(L.warmth),
    shadowTint: uniform(new THREE.Color(0.055, 0.075, 0.16)),   /* deep blue in the darks */
    lightTint: uniform(new THREE.Color(1.0, 0.93, 0.82)),       /* warm in the lights */
  };
  return E.u;
}

export function buildPost(E) {
  const { renderer, scene, camera, quality: Q, fx } = E;
  const u = lookUniforms(E);
  const pipe = new THREE.RenderPipeline(renderer);
  pipe.outputColorTransform = false;

  const useTRAA = fx.aa && Q.aa === "traa";
  const scenePass = pass(scene, camera);
  scenePass.setMRT(mrt(useTRAA ? { output, emissive, velocity } : { output, emissive }));
  const depth = scenePass.getTextureNode("depth");
  let hdr = scenePass.getTextureNode("output").rgb;

  if (fx.ao && Q.ao) {
    const a = ao(depth, null, camera);
    a.resolutionScale = 0.5;
    a.radius.value = 0.35;
    a.distanceFallOff.value = 1;
    a.thickness.value = 1;
    const soft = gaussianBlur(a.getTextureNode(), null, 2);
    hdr = hdr.mul(mix(float(1), soft.r, 0.8));
  }

  if (fx.haze && E.volume && Q.volSteps) {
    const vm = E.volume.material;
    vm.steps = Q.volSteps;
    vm.depthNode = depth.sample(screenUV);
    const vp = pass(scene, camera, { depthBuffer: false });
    vp.setLayers(E.volume.passLayers);
    vp.setResolutionScale(Q.volScale);
    const soft = gaussianBlur(vp, uniform(0.6), Q.volScale < 0.5 ? 3 : 4);
    /* light scattered by the haze is added on top of the scene */
    hdr = hdr.add(soft.rgb.mul(u.haze));
  }

  if (fx.bloom && Q.bloom) {
    const glow = bloom(scenePass.getTextureNode("emissive"), 1, 0.6, 0);
    hdr = hdr.add(glow.rgb.mul(u.bloom));
  }

  let img = vec4(hdr, 1);
  if (fx.dof && Q.dof) {
    /* gentle: what the camera looks at stays pin sharp, only what lies well
       behind or in front of it softens */
    const z = scenePass.getViewZNode();
    const soft = dof(img, z, u.focus, float(4), u.blur.mul(Q.name === "ultra" ? 1.3 : 1));
    const away = z.negate().sub(u.focus).abs().div(u.focus);
    img = mix(img, soft, smoothstep(0.3, 0.75, away));
  }
  if (useTRAA) img = traa(img, depth, scenePass.getTextureNode("velocity"), camera);

  let c = fx.tone ? renderOutput(img) : img;
  if (fx.aa && !useTRAA) c = fxaa(c);
  let rgb = c.rgb;

  if (fx.grade) {
    /* warm lights against cool darks, and darks that keep their colour */
    const l = dot(rgb, LUMA);
    rgb = rgb.mul(mix(vec3(1), u.lightTint, smoothstep(0.35, 0.95, l).mul(u.warmth)));
    rgb = rgb.add(u.shadowTint.mul(smoothstep(0.5, 0.0, l)).mul(0.55));
    const grey = vec3(dot(rgb, LUMA));
    rgb = mix(grey, rgb, 1.08);                                    /* a little more colour */
    rgb = mix(rgb, rgb.mul(rgb).mul(rgb.mul(-2).add(3)), 0.22);    /* a gentle S-curve */
  }
  if (fx.vignette) {
    const d = screenUV.sub(0.5).mul(vec2(1.0, 0.82)).length();
    rgb = rgb.mul(mix(float(1), smoothstep(0.86, 0.28, d), u.vignette.mul(0.6)));
  }
  if (fx.grain) {
    const n = interleavedGradientNoise(screenCoordinate.add(fract(time.mul(7.13)).mul(64))).sub(0.5);
    rgb = rgb.add(n.mul(u.grain));
  }
  pipe.outputNode = vec4(rgb, 1);
  return pipe;
}
