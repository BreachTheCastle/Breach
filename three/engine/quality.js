/* Quality settings.  One list, four steps, used by every part of the engine.
   Low still has shadows and haze; it only has less of everything. */

export const QUALITY = {
  low:    { name: "low",    pixels: 1,    shadow: 512,  volSteps: 8,  volScale: 0.25, ao: false, aa: "fxaa", dof: false, bloom: true, dust: 160, lod: 1, lights: 1 },
  medium: { name: "medium", pixels: 1.25, shadow: 1024, volSteps: 12, volScale: 0.25, ao: true,  aa: "fxaa", dof: false, bloom: true, dust: 320, lod: 0, lights: 2 },
  high:   { name: "high",   pixels: 1.5,  shadow: 2048, volSteps: 16, volScale: 0.5,  ao: true,  aa: "traa", dof: true,  bloom: true, dust: 520, lod: 0, lights: 3 },
  ultra:  { name: "ultra",  pixels: 2,    shadow: 2048, volSteps: 24, volScale: 0.5,  ao: true,  aa: "traa", dof: true,  bloom: true, dust: 800, lod: 0, lights: 4 },
};

export const STEPS = ["low", "medium", "high", "ultra"];

/* A first guess from what the device says about itself; the engine then
   watches the frame time and steps down if it has to. */
export function guessQuality() {
  const phone = (navigator.maxTouchPoints > 0 && Math.min(screen.width, screen.height) < 820) || /Mobi|Android/i.test(navigator.userAgent);
  const cores = navigator.hardwareConcurrency || 4;
  const mem = navigator.deviceMemory || 4;
  if (phone) return cores >= 8 && mem >= 6 ? "medium" : "low";
  if (cores <= 4 || mem < 4) return "medium";
  return "high";
}

/* Each effect can be switched off on its own, whatever the quality step. */
export const EFFECTS = { tone: true, bloom: true, ao: true, aa: true, dof: true, grade: true, vignette: true, grain: true, haze: true, dust: true };
