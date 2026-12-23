// Retro camera looks: one small WebGL shader, driven by a few numbers per preset.
// The live preview, the gallery and the saved photo all go through the same shader,
// so what you see is what you get.
//
// Photos edited with version 5 go through the new engine in develop/. Everything older keeps
// rendering here, exactly as it always did.
import { createEngine, heightOf, widthOf } from './develop/engine.js'
import { EFFECTS, RATIOS, effectById, fxOf, fxVal, makeLeak, ratioById, withFx } from './develop/fx.js'
import { layoutOf } from './develop/geometry.js'
import { LOOKS, LOOKS_VERSION } from './develop/looks.js'
import { DEVELOP_VERSION, resolve, toLegacy } from './develop/model.js'

export { EFFECTS, RATIOS, effectById, fxOf, fxVal, makeLeak, ratioById, withFx }

// out: longest side of the saved photo. q: JPEG quality. Lower = crunchier, like the real thing.
export const NO_FILTER_ID = 'none'
const CAMERA_PRESETS = [
  { id: '4s', cat: 'phone', name: '4S', out: 1280, q: 0.72, exp: 1.05, tint: [1.04, 1.03, 0.9], con: 1.04, sat: 0.9, sh: [0, 0.025, 0.01], hi: [0.035, 0.025, -0.02], fade: 0.05, blur: 0.4, grain: 0.035, gsize: 1.4, vig: 0.28, noise: 0.025 },
  { id: 'digicam', cat: 'digicam', name: "Digicam '05", out: 1600, q: 0.84, exp: 1.02, tint: [0.93, 1.0, 1.1], con: 1.2, sat: 1.15, sh: [0, 0.01, 0.03], hi: [0, 0.02, 0.05], fade: 0.02, sharp: 0.7, grain: 0.02, gsize: 1, vig: 0.12, ca: 0.5 },
  { id: 'gold', cat: 'film', name: 'Gold 200', out: 2048, q: 0.9, exp: 1.04, tint: [1.08, 1.0, 0.85], con: 1.08, sat: 1.12, sh: [0.03, 0.012, -0.01], hi: [0.06, 0.04, -0.02], fade: 0.06, grain: 0.06, gsize: 1.6, vig: 0.3 },
  { id: 'disposable', cat: 'film', name: 'Disposable', out: 1600, q: 0.84, exp: 1.03, tint: [1.06, 1.0, 0.9], con: 1.16, sat: 1.06, sh: [0.02, 0, 0.02], hi: [0.04, 0.02, 0], fade: 0.08, blur: 0.25, grain: 0.1, gsize: 2, vig: 0.6, ca: 0.7 },
  { id: 'flip', cat: 'phone', name: 'Flip Phone', out: 640, q: 0.55, exp: 1.1, tint: [1.0, 1.03, 0.95], con: 0.9, sat: 0.78, sh: [0, 0.02, 0], hi: [0.02, 0.02, 0], fade: 0.1, blur: 0.55, noise: 0.06, levels: 24, vig: 0.2 },
  { id: 'mono', cat: 'film', name: 'Mono 400', out: 2048, q: 0.9, mono: [1, 1, 1], con: 1.25, fade: 0.04, grain: 0.12, gsize: 1.8, vig: 0.35 },
  { id: 'polaroid', cat: 'film', name: 'Polaroid', out: 1600, q: 0.88, exp: 1.03, tint: [1.02, 1.0, 0.94], con: 0.92, sat: 0.85, sh: [-0.01, 0.025, 0.045], hi: [0.05, 0.03, 0], fade: 0.12, blur: 0.2, grain: 0.04, gsize: 1.4, vig: 0.3, frame: true },
  { id: 'night', cat: 'digicam', name: 'Night CCD', out: 1024, q: 0.7, exp: 1.7, mono: [0.45, 1, 0.5], con: 1.3, fade: 0.03, blur: 0.3, grain: 0.16, gsize: 1.3, noise: 0.05, vig: 0.7 },
  { id: 'xs', cat: 'phone', name: 'XS', out: 2048, q: 0.86, exp: 1.04, tint: [1.03, 1.0, 0.96], con: 1.1, sat: 1.08, sh: [0, 0.01, 0.02], hi: [0.02, 0.015, 0], fade: 0.02, sharp: 0.4, grain: 0.015, gsize: 1, vig: 0.1 },
  { id: 'vga', cat: 'phone', name: 'VGA Phone', out: 480, q: 0.45, exp: 1.12, tint: [0.98, 1.05, 0.92], con: 1.15, sat: 1.25, sh: [0, 0.03, 0], hi: [0.03, 0.03, -0.02], fade: 0.04, blur: 0.7, noise: 0.09, levels: 16, vig: 0.25 },
  { id: 'cyber', cat: 'digicam', name: "Cyber '03", out: 1280, q: 0.78, exp: 1.06, tint: [0.9, 0.98, 1.12], con: 1.25, sat: 1.2, sh: [0, 0.01, 0.04], hi: [0.02, 0.03, 0.06], fade: 0.03, sharp: 0.9, noise: 0.03, vig: 0.18, ca: 0.9 },
  { id: 'party', cat: 'digicam', name: 'Party Flash', out: 1600, q: 0.8, exp: 1.25, tint: [0.97, 1.0, 1.06], con: 1.35, sat: 1.1, sh: [0, 0, 0.02], hi: [0.05, 0.05, 0.06], sharp: 0.5, grain: 0.03, gsize: 1.2, vig: 0.75 },
  { id: 'pastel', cat: 'film', name: 'Pastel 400', out: 2048, q: 0.9, exp: 1.08, tint: [1.04, 1.0, 0.95], con: 0.88, sat: 0.92, sh: [0.02, 0.02, 0.04], hi: [0.05, 0.035, 0.02], fade: 0.1, grain: 0.05, gsize: 1.5, vig: 0.2 },
  { id: 'cine', cat: 'film', name: 'Cine 800T', out: 2048, q: 0.9, exp: 1.05, tint: [0.9, 1.0, 1.12], con: 1.12, sat: 0.95, sh: [-0.01, 0.03, 0.05], hi: [0.07, 0.03, -0.02], fade: 0.05, blur: 0.15, grain: 0.08, gsize: 1.7, vig: 0.35, ca: 0.4 },
  { id: 'green', cat: 'film', name: 'Green 400', out: 2048, q: 0.9, exp: 1.03, tint: [0.97, 1.04, 0.95], con: 1.1, sat: 1.05, sh: [-0.01, 0.03, 0.01], hi: [0.02, 0.04, 0], fade: 0.06, grain: 0.07, gsize: 1.6, vig: 0.3 },
  { id: 'expired', cat: 'film', name: 'Expired', out: 1600, q: 0.85, exp: 1.08, tint: [1.06, 0.95, 1.0], con: 0.85, sat: 0.75, sh: [0.04, 0, 0.05], hi: [0.06, 0.02, 0.04], fade: 0.18, blur: 0.2, grain: 0.14, gsize: 2, vig: 0.45 },
]
const OLD_PRESETS = [{ id: NO_FILTER_ID, name: 'No filter', out: 2560, q: 0.94 }, ...CAMERA_PRESETS]
const oldPreset = (id) => OLD_PRESETS.find((p) => p.id === id) || CAMERA_PRESETS[0]
// What the pickers show
export const PRESETS = LOOKS.map(({ id, name, cat }) => ({ id, name, cat }))
export const presetById = (id) => PRESETS.find((p) => p.id === id) || PRESETS.find((p) => p.id === '4s')

// Existing edits keep their original rendering.
const CAMERA_PROFILES = {
  '4s': { tint: [1.02, 1.01, 0.96], sat: 0.94, con: 1.02, fade: 0.025, blur: 0.35, grain: 0.018, noise: 0.035, vig: 0.18 },
  flip: { con: 0.97, sat: 0.69, fade: 0.045, blur: 0.45, noise: 0.07, levels: 30, vig: 0.15 },
  xs: { tint: [1.01, 1, 0.99], con: 1.05, sat: 1.04, fade: 0.006, sharp: 0.42, grain: 0.007, vig: 0.08 },
  vga: { out: 480, q: 0.40, sat: 1.12, con: 1.16, blur: 0.28, sharp: 0.16, noise: 0.12, levels: 18, vig: 0.16 },
  digicam: { tint: [0.97, 1, 1.05], con: 1.17, sat: 1.19, sharp: 0.68, noise: 0.025, ca: 0.33 },
  cyber: { tint: [0.89, 0.99, 1.14], con: 1.19, sat: 1.1, sharp: 0.82, noise: 0.048, ca: 0.62 },
  party: { exp: 1.08, tint: [1, 0.99, 1.045], con: 1.29, sat: 1.07, sharp: 0.45, vig: 0.32, noise: 0.045 },
  night: { exp: 1.22, mono: null, tint: [0.94, 0.99, 1.08], con: 1.04, sat: 0.91, sh: [0.005, 0.018, 0.035], fade: 0.025, blur: 0.25, grain: 0.022, noise: 0.16, vig: 0.35 },
  gold: { tint: [1.06, 1.015, 0.93], hi: [0.055, 0.035, -0.02], con: 1.08, sat: 1.09, fade: 0.035, grain: 0.045, gsize: 1.35, shoulder: 0.8 },
  disposable: { tint: [1.04, 1, 0.94], con: 1.14, sat: 1.03, blur: 0.4, corners: 0.55, grain: 0.083, vig: 0.49, ca: 0.56, shoulder: 0.6 },
  mono: { con: 1.19, grain: 0.105, gsize: 1.55, fade: 0.025, shoulder: 0.55 },
  polaroid: { tint: [1.025, 1, 0.955], con: 0.92, sat: 0.81, fade: 0.073, blur: 0.26, grain: 0.034, shoulder: 0.85 },
  pastel: { tint: [1.015, 1, 0.98], sh: [0.025, 0.024, 0.021], hi: [0.025, 0.014, 0.011], con: 0.91, sat: 0.88, fade: 0.055, grain: 0.035, shoulder: 0.95 },
  cine: { tint: [0.93, 1, 1.11], sh: [0, 0.016, 0.036], hi: [0.055, 0.018, 0], con: 1.09, sat: 0.96, fade: 0.031, grain: 0.073, halation: 0.30, shoulder: 0.65 },
  green: { tint: [0.99, 1.035, 0.97], sh: [0, 0.023, 0.008], hi: [0.022, 0.026, 0], con: 1.10, sat: 1.10, foliage: 0.17, fade: 0.04, grain: 0.06, shoulder: 0.7 },
  expired: { tint: [1.075, 0.94, 1.015], con: 0.86, sat: 0.72, fade: 0.13, grain: 0.11, gsize: 1.85, uneven: 0.08, shoulder: 0.45 },
}
export const CAMERA_RENDER_VERSION = 4
const MODERN_PRESETS = Object.fromEntries(OLD_PRESETS.map((p) => [p.id, { ...p, ...CAMERA_PROFILES[p.id] }]))
// Keep earlier saved edits versioned. Update the looks whose reference calls for a different response.
const REVISED_PROFILES = {
  '4s': { blur: 0.18, sharp: 0.23, vig: 0.12 },
  xs: { shoulder: 0.65, sh: [0, 0.008, 0.012], hi: [0.013, 0.011, 0.006] },
  flip: { sampleGrid: 420 },
  vga: { sampleGrid: 300, noise: 0.105 },
  gold: { grain: 0.036, shoulder: 0.72 },
  mono: { con: 1.13, fade: 0.020, shoulder: 0.65 },
  disposable: { corners: 0.64 },
  cine: { halation: 0.42 },
}
const REVISED_PRESETS = Object.fromEntries(OLD_PRESETS.map(({ id }) => [id, { ...MODERN_PRESETS[id], ...REVISED_PROFILES[id] }]))
const profileOf = (e) => {
  const p = oldPreset(e.preset)
  if (e.renderVersion === CAMERA_RENDER_VERSION || e.renderVersion === 3) return REVISED_PRESETS[p.id]
  return e.renderVersion === 2 ? MODERN_PRESETS[p.id] : p
}
// tabs in the look picker
export const CATS = [{ id: 'all', name: 'All' }, { id: 'film', name: 'Film' }, { id: 'phone', name: 'Phones' }, { id: 'digicam', name: 'Digicam' }]

// The editable settings of a new photo. dev: the person's own adjustments, see develop/model.js
export const defaultEdits = (o = {}) => ({ renderVersion: DEVELOP_VERSION, looks: LOOKS_VERSION, preset: '4s', ratio: '1:1', strength: 1, leak: null, fx: null, stamp: false, seed: Math.random(), dev: {}, ...o })
// Photos from before version 5. null = the look's own value
const effGrain = (e) => e.grain ?? profileOf(e).grain ?? 0
const effVig = (e) => e.vig ?? profileOf(e).vig ?? 0

// Polaroid: the photo sits inside a white border with a thick bottom (sizes relative to the width)
function frameRect(w, h) {
  const b = 0.055 * w, bottom = 0.2 * w
  return { x: b / w, y: b / h, w: (w - 2 * b) / w, h: (h - b - bottom) / h }
}

const VERT = `
attribute vec2 p;
varying vec2 vUv;
void main() { vUv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`

const FRAG = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform vec4 uCrop;      // x, y, w, h of the source to use (texture uv)
uniform float uMirror;
uniform vec2 uRes;       // output size in px
uniform float uSeed;
uniform float uRaw;      // 1 = show the original
uniform vec4 uFrame;     // inner photo rect for the polaroid border (w = 0 for none)
uniform float uExp, uCon, uSat, uFade, uBlur, uSharp, uGrain, uGSize, uVig, uCA, uNoise, uLevels, uMono, uStrength, uEv;
uniform vec3 uTint, uSh, uHi, uMonoTint, uWarm;
uniform float uLeak, uLeakSize;
uniform float uModern, uLeakSeed;
uniform vec4 uProfile;   // shoulder, corner softness, foliage response, uneven fade
uniform float uHalation, uSampleGrid, uDiffusion;
uniform sampler2D uDiffuse;
uniform float uFx;       // 0 none, 2 glow, 3 soft light, 4 fisheye (the leak has its own)
uniform vec3 uFxP;       // the effect's settings, 0..1
uniform vec2 uLeakPos;
uniform vec3 uLeakCol;

float hash(vec2 p) { p = mod(p, 4096.0); return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

float stableHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float luminance(vec3 color) { return dot(color, vec3(0.2126, 0.7152, 0.0722)); }
vec3 exposure(vec3 color) {
  vec3 light = pow(clamp(color, 0.0, 1.0), vec3(2.2));
  // A smooth shoulder keeps bright tones separate when adding digital exposure.
  light *= uEv;
  if (uEv > 1.0) light /= 1.0 + light * (1.0 - 1.0 / uEv);
  return pow(clamp(light, 0.0, 1.0), vec3(1.0 / 2.2));
}
vec3 src(vec2 uv) {
  vec2 t = uCrop.xy + vec2(uMirror > 0.5 ? 1.0 - uv.x : uv.x, 1.0 - uv.y) * uCrop.zw;
  return texture2D(uTex, t).rgb;
}

vec3 glowSample(vec2 uv) {
  vec3 light = src(clamp(uv, 0.0, 1.0));
  if (uEv != 1.0) light = exposure(light);
  float peak = max(light.r, max(light.g, light.b));
  float saturation = (peak - min(light.r, min(light.g, light.b))) / max(peak, 0.001);
  float warmth = smoothstep(0.27, 0.58, (light.r - max(light.g, light.b)) / max(peak, 0.001));
  // Saturated red fabric or neon can be bright even when its luminance is low.
  float energy = max(smoothstep(0.47, 0.90, luminance(light)),
    smoothstep(0.50, 0.96, peak) * smoothstep(0.30, 0.68, saturation) * mix(0.50, 1.0, warmth));
  vec3 scatter = mix(light, max(light, light.r * vec3(1.0, 0.48, 0.15)), warmth);
  return scatter * energy;
}

void main() {
  vec2 uv = vUv;
  vec2 top = vec2(uv.x, 1.0 - uv.y); // 0,0 = top-left
  if (uFrame.z > 0.0 && uRaw < 0.5) {
    vec2 q = (top - uFrame.xy) / uFrame.zw;
    if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) {
      float n = hash(floor(uv * uRes) + 7.0) - 0.5;
      gl_FragColor = vec4(vec3(0.955, 0.945, 0.92) + n * 0.03, 1.0);
      return;
    }
    uv = vec2(q.x, 1.0 - q.y);
  }
  vec2 imageRes = uFrame.z > 0.0 ? uRes * uFrame.zw : uRes;
  // 180°: a fisheye lens bends the picture outward; what falls outside the lens goes black
  float lens = 1.0;
  if (uFx > 3.5 && uRaw < 0.5) {
    vec2 d = uv - 0.5;
    if (uModern > 0.5) {
      float amount = uFxP.x;
      vec2 q = d * 2.0 * imageRes / min(imageRes.x, imageRes.y);
      float radius = length(q);
      float bend = 1.0 + amount * 1.45;
      float mapped = tan(min(radius, 1.45) * bend * 0.42) / tan(bend * 0.42);
      uv = 0.5 + d * mix(1.0, mapped / max(radius, 0.0001), amount * 0.9);
      float rim = 1.0 - smoothstep(0.98, 1.02, radius);
      lens = mix(1.0, rim, smoothstep(0.54, 1.0, amount));
    } else {
      vec2 q = d * 2.0 * uRes / max(uRes.x, uRes.y);
      float k = uFxP.x * 1.3;
      uv = 0.5 + d * (1.0 + k * dot(q, q)) / (1.0 + k * 0.55);
      float edge = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
      lens = smoothstep(-0.004, 0.012, edge);
    }
  }
  vec3 o = src(uv);
  if (uRaw > 0.5) { gl_FragColor = vec4(o, 1.0); return; }
  vec2 px = 1.0 / uRes;
  float modern = step(0.5, uModern);
  vec2 framePixel = px * (max(uRes.x, uRes.y) / 900.0);
  vec3 c = o;
  if (uSampleGrid > 0.0) {
    vec2 grid = imageRes * (uSampleGrid / max(imageRes.x, imageRes.y));
    c = mix(c, src((floor(uv * grid) + 0.5) / grid), 0.75);
  }
  if (uCA > 0.0) {
    vec2 off = (uv - 0.5) * mix(px, framePixel, modern) * uCA * 6.0;
    c.r = src(uv + off).r;
    c.b = src(uv - off).b;
  }
  if (uBlur > 0.0 || uSharp > 0.0 || uProfile.y > 0.0) {
    vec2 d = mix(px, framePixel, modern) * 1.5;
    vec3 n = (src(uv + vec2(d.x, 0.0)) + src(uv - vec2(d.x, 0.0)) + src(uv + vec2(0.0, d.y)) + src(uv - vec2(0.0, d.y))) * 0.25;
    c = mix(c, n, min(1.0, uBlur + uProfile.y * smoothstep(0.22, 0.68, length(uv - 0.5))));
    c += (c - n) * uSharp;
  }

  if (modern > 0.5) c = exposure(c);
  c *= uExp * uTint;
  c = (c - 0.5) * uCon + 0.5;
  if (modern > 0.5) {
    vec3 high = max(c - 0.66, 0.0);
    c = min(c, 0.66) + high / (1.0 + high * uProfile.x);
  }
  c = clamp(c, 0.0, 1.0);
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  if (uMono > 0.5) c = vec3(l) * uMonoTint;
  else c = mix(vec3(l), c, uSat);
  c += uSh * (1.0 - l) * (1.0 - l) + uHi * l * l;
  float foliage = max(c.g - max(c.r, c.b), 0.0);
  c.g += uProfile.z * foliage;
  float fade = uFade + uProfile.w * smoothstep(0.12, 1.1, length(top - vec2(0.19, 0.77)));
  c = fade + c * (1.0 - fade);
  c *= uWarm;
  // filter strength: 0 = the original (with exposure), 1 = the full look
  c = mix(clamp((modern > 0.5 ? exposure(o) : o * uEv) * uWarm, 0.0, 1.0), c, uStrength);

  // Glow: light bleeds out of the bright parts (Size = how far, Offset = drifts down-right, Strength)
  // Soft Light: a soft haze over the highlights and lifted shadows, like a mist filter
  if (uDiffusion > 0.5) {
    vec2 aspect = min(imageRes.x, imageRes.y) / imageRes;
    if (uFx < 2.5) {
      // Offset moves the diffuse halo a fraction of its width; the sharp image stays put.
      vec2 drift = vec2(-0.65, 0.76) * aspect * mix(0.002, 0.017, uFxP.x) * uFxP.y;
      vec3 bloom = texture2D(uDiffuse, clamp(uv + drift, 0.0, 1.0)).rgb;
      c = 1.0 - (1.0 - c) * exp(-bloom * (3.1 * uFxP.z));
    } else {
      vec4 mist = texture2D(uDiffuse, uv);
      float amount = uFxP.x;
      vec3 fineDetail = exposure(o) - mist.rgb;
      c -= clamp(fineDetail, -0.23, 0.23) * (0.38 * amount);
      c += (1.0 - c) * mist.a * (0.46 * amount);
      c -= max(c - 0.73, 0.0) * (0.32 * amount);
    }
  } else if (uModern > 1.5 && uFx > 1.5 && uFx < 2.5) {
    if (uFxP.z > 0.0) {
      vec2 aspect = min(imageRes.x, imageRes.y) / imageRes;
      float radius = mix(0.010, 0.145, pow(uFxP.x, 0.78));
      vec2 shift = vec2(-0.60, 0.76) * aspect * radius * uFxP.y * 0.95;
      vec3 core = glowSample(uv);
      vec3 halo = glowSample(uv + shift) * 0.13;
      for (int i = 0; i < 8; i++) {
        float angle = float(i) * 0.785398 + 0.392699;
        vec2 dir = vec2(cos(angle), sin(angle)) * aspect * radius;
        halo += glowSample(uv + shift + dir * 0.24) * 0.046;
        halo += glowSample(uv + shift + dir * 0.59) * 0.041;
        halo += glowSample(uv + shift + dir * 1.10) * 0.022;
      }
      // The inner halo softens detail in bright areas. The wide halo spills onto nearby shadows.
      vec3 spill = 1.0 - exp(-uFxP.z * (halo * 2.7 + core * 0.35));
      c = 1.0 - (1.0 - c) * (1.0 - spill);
    }
  } else if (modern > 0.5 && uFx > 1.5 && uFx < 3.5) {
    bool glow = uFx > 1.5 && uFx < 2.5;
    bool mist = uFx >= 2.5 && uFx < 3.5;
    float amount = glow ? uFxP.z : (mist ? uFxP.x : 0.0);
    float radius = glow ? mix(0.007, 0.048, uFxP.x) : (uModern > 1.5 ? 0.038 : 0.026);
    vec2 aspect = min(imageRes.x, imageRes.y) / imageRes;
    vec2 offset = glow ? vec2(0.6, -1.0) * aspect * radius * uFxP.y * 0.75 : vec2(0.0);
    vec3 scattered = vec3(0.0);
    vec3 nearby = vec3(0.0);
    for (int i = 0; i < 8; i++) {
      float angle = float(i) * 0.785398 + 0.392699;
      vec2 dir = vec2(cos(angle), sin(angle)) * aspect * radius;
      vec3 near = exposure(src(clamp(uv + offset + dir * 0.35, 0.0, 1.0)));
      vec3 far = exposure(src(clamp(uv + offset + dir, 0.0, 1.0)));
      nearby += near;
      scattered += near * smoothstep(0.59, 0.94, luminance(near)) * 0.68;
      scattered += far * smoothstep(0.59, 0.94, luminance(far)) * 0.32;
    }
    scattered /= 8.0;
    float edgeLight = (1.0 - smoothstep(0.63, 0.98, luminance(exposure(o))));
    vec3 bloom = scattered * amount * (glow ? 0.95 : (uModern > 1.5 ? 0.57 : 0.38));
    if (mist) {
      // A diffusion filter reduces bright local contrast and leaves dark uniform areas alone.
      float lit = smoothstep(0.48, 0.9, luminance(exposure(o)));
      vec3 diffusion = (nearby * 0.125 - exposure(o)) * (0.16 * lit * amount);
      c += diffusion;
      c = mix(c, vec3(luminance(c)), amount * lit * 0.10);
      c -= max(c - 0.69, 0.0) * amount * 0.16;
    }
    c += bloom * (1.0 - c) * (glow ? 0.55 + 0.45 * edgeLight : 1.0);

  } else if (modern < 0.5 && uFx > 1.5 && uFx < 3.5) {
    float glow = uFx < 2.5 ? 1.0 : 0.0;
    float r = glow > 0.5 ? 0.006 + uFxP.x * 0.05 : 0.014;
    vec2 aspect = vec2(uRes.y / uRes.x, 1.0) * max(uRes.x, uRes.y) / uRes.y;
    vec2 shift = glow > 0.5 ? vec2(0.7, -1.0) * uFxP.y * r * 0.9 : vec2(0.0);
    vec3 acc = vec3(0.0);
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.7854 + 0.39;
      vec2 dir = vec2(cos(a), sin(a)) * aspect;
      vec3 s1 = src(uv + shift + dir * r);
      vec3 s2 = src(uv + shift + dir * r * 0.45);
      if (glow > 0.5) {
        acc += max(s1 - 0.5, 0.0) + max(s2 - 0.5, 0.0); // only the bright parts glow
      } else {
        acc += s1 + s2;
      }
    }
    acc /= 16.0;
    if (glow > 0.5) {
      vec3 g = clamp(acc * vec3(1.0, 0.8, 0.65) * uFxP.z * 2.6 * uExp, 0.0, 1.0);
      c = 1.0 - (1.0 - c) * (1.0 - g);
    } else {
      vec3 b = clamp(acc * uExp, 0.0, 1.0);
      float k = uFxP.x;
      c = mix(c, 1.0 - (1.0 - c) * (1.0 - b * 0.9), clamp(k * 1.2 * smoothstep(0.2, 0.85, dot(b, vec3(0.333))) + k * 0.3, 0.0, 1.0));
      c = mix(c, c * 0.86 + 0.09, k * 0.8);
    }
  }

  if (uHalation > 0.0) {
    vec2 radius = min(imageRes.x, imageRes.y) / imageRes * 0.019;
    float halo = 0.0;
    for (int i = 0; i < 6; i++) {
      float angle = float(i) * 1.047198;
      vec2 dir = vec2(cos(angle), sin(angle)) * radius;
      float light = luminance(exposure(src(clamp(uv + dir, 0.0, 1.0))));
      halo += smoothstep(0.72, 0.99, light);
    }
    float edgeLight = 1.0 - smoothstep(0.64, 0.96, luminance(exposure(o)));
    c += vec3(1.0, 0.17, 0.055) * halo / 6.0 * edgeLight * uHalation * uStrength;
  }

  vec2 v = top - 0.5;
  c *= 1.0 - uVig * smoothstep(0.25, 0.85, length(v) * 1.2);

  if (uLeak > 0.0) {
    vec2 lp = uLeakPos;
    vec2 lp2 = mix(lp, vec2(0.5), 0.35);
    float g = exp(-dot(top - lp, top - lp) / (uLeakSize * uLeakSize));
    float g2 = exp(-dot(top - lp2, top - lp2) / (uLeakSize * uLeakSize * 0.25));
    vec3 lk = uLeakCol * (g * 0.9 + g2 * 0.35) * uLeak;
    if (modern > 0.5) {
      vec2 axis = lp.x < 0.0 || lp.x > 1.0 ? vec2(0.0, 1.0) : vec2(1.0, 0.0);
      vec2 d = top - lp;
      float across = abs(dot(d, vec2(axis.y, axis.x)));
      float along = dot(d, axis);
      float streak = exp(-pow(across / max(uLeakSize * 0.48, 0.01), 1.3)
        - pow(along / max(uLeakSize * 1.6, 0.01), 2.0));
      float irregular = 0.82 + 0.13 * sin(along * 19.0 + uLeakSeed * 12.0)
        + 0.05 * sin(along * 61.0 + uLeakSeed * 5.0);
      lk = (uLeakCol * (0.23 * g + 0.70 * streak * irregular)
        + vec3(1.0, 0.53, 0.20) * pow(streak, 3.0) * 0.28) * uLeak;
    }
    c = 1.0 - (1.0 - c) * (1.0 - clamp(lk, 0.0, 1.0));
  }

  if (uGrain > 0.0) {
    vec2 cell = floor(uv * uRes / uGSize);
    float n = (modern > 0.5 ? stableHash(cell + uSeed) : hash(cell + uSeed)) - 0.5;
    float mid = 1.0 - abs(l - 0.5) * 1.2;
    c += n * uGrain * (0.5 + mid) * (modern > 0.5 ? uStrength : 1.0);
  }
  if (uNoise > 0.0) {
    vec2 cell = floor(uv * uRes);
    vec3 noise = vec3(hash(cell + uSeed), hash(cell + uSeed + 31.0), hash(cell + uSeed + 67.0));
    if (modern > 0.5) {
      cell = floor(uv / framePixel);
      noise = vec3(stableHash(cell + uSeed), stableHash(cell + uSeed + 31.0), stableHash(cell + uSeed + 67.0));
      noise = mix(vec3(0.5), noise, mix(1.0, 0.30, smoothstep(0.10, 0.73, l)));
    }
    c += (noise - 0.5) * uNoise * uStrength;
  }
  if (uLevels > 0.0) {
    vec3 quantized = floor(c * uLevels + 0.5) / uLevels;
    c = mix(c, quantized, modern > 0.5 ? uStrength : (uStrength > 0.5 ? 1.0 : 0.0));
  }
  c *= lens;
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`

// Extract a continuous highlight layer at a smaller size, before the Gaussian passes.
const DIFFUSION_SOURCE = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uInput;
uniform vec4 uCrop;
uniform vec2 uFootprint;
uniform float uMirror, uEv, uGlow;
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 sampleSource(vec2 uv) {
  vec2 p = uCrop.xy + vec2(uMirror > 0.5 ? 1.0 - uv.x : uv.x, 1.0 - uv.y) * uCrop.zw;
  vec3 c = texture2D(uInput, p).rgb;
  if (uEv == 1.0) return c;
  vec3 linear = pow(c, vec3(2.2)) * uEv;
  if (uEv > 1.0) linear /= 1.0 + linear * (1.0 - 1.0 / uEv);
  return pow(clamp(linear, 0.0, 1.0), vec3(1.0 / 2.2));
}
vec4 extract(vec3 c) {
  if (uGlow < 0.5) return vec4(c, smoothstep(0.47, 0.88, luma(c)));
  float peak = max(c.r, max(c.g, c.b));
  float sat = (peak - min(c.r, min(c.g, c.b))) / max(peak, 0.001);
  float red = smoothstep(0.27, 0.58, (c.r - max(c.g, c.b)) / max(peak, 0.001));
  float signal = max(smoothstep(0.47, 0.90, luma(c)),
    smoothstep(0.50, 0.96, peak) * smoothstep(0.30, 0.68, sat) * mix(0.50, 1.0, red));
  vec3 tint = mix(c, max(c, c.r * vec3(1.0, 0.48, 0.15)), red);
  return vec4(tint * signal, 1.0);
}
void main() {
  vec2 dx = vec2(uFootprint.x, 0.0), dy = vec2(0.0, uFootprint.y);
  gl_FragColor = 0.25 * (extract(sampleSource(vUv + dx + dy)) + extract(sampleSource(vUv - dx + dy))
    + extract(sampleSource(vUv + dx - dy)) + extract(sampleSource(vUv - dx - dy)));
}`

const DIFFUSION_BLUR = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uInput;
uniform vec2 uStep;
uniform float uSigma;
void main() {
  vec4 accum = texture2D(uInput, vUv);
  float weights = 1.0;
  for (int i = 1; i <= 8; i++) {
    float d = float(i);
    float w = exp(-0.5 * (d / uSigma) * (d / uSigma));
    vec2 stepUV = uStep * d;
    accum += (texture2D(uInput, vUv - stepUV) + texture2D(uInput, vUv + stepUV)) * w;
    weights += 2.0 * w;
  }
  gl_FragColor = accum / weights;
}`

const NAMES = ['uTex', 'uCrop', 'uMirror', 'uRes', 'uSeed', 'uRaw', 'uFrame', 'uExp', 'uCon', 'uSat', 'uFade', 'uBlur', 'uSharp', 'uGrain', 'uGSize', 'uVig', 'uCA', 'uNoise', 'uLevels', 'uMono', 'uStrength', 'uEv', 'uTint', 'uSh', 'uHi', 'uMonoTint', 'uWarm', 'uLeak', 'uLeakSize', 'uLeakPos', 'uLeakCol', 'uFx', 'uFxP', 'uModern', 'uProfile', 'uHalation', 'uLeakSeed', 'uSampleGrid', 'uDiffuse', 'uDiffusion']

// The part of a sw x sh source that a w x h photo shows (centred, zoomed in by `zoom`)
export function cropOf(sw, sh, ar, zoom = 1) {
  let cw = sw, ch = sh
  if (sw / sh > ar) cw = sh * ar; else ch = sw / ar
  cw /= zoom; ch /= zoom
  return { x: (sw - cw) / 2, y: (sh - ch) / 2, w: cw, h: ch }
}

// Size of a photo: longest side `long`, shape `ar` (width / height)
export const sizeOf = (long, ar) => (ar >= 1 ? { w: Math.round(long), h: Math.round(long / ar) } : { w: Math.round(long * ar), h: Math.round(long) })

// Draws a source (video, image or canvas) through a look into its own canvas.
export function createRenderer(canvas = document.createElement('canvas'), keep = false) {
  const gl = canvas.getContext('webgl', { preserveDrawingBuffer: keep, premultipliedAlpha: false, antialias: false })
  if (!gl) return null
  const sh = (type, code) => { const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s); return s }
  const programFor = (fragment, names) => {
    const program = gl.createProgram()
    gl.attachShader(program, sh(gl.VERTEX_SHADER, VERT))
    gl.attachShader(program, sh(gl.FRAGMENT_SHADER, fragment))
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null
    return {
      program,
      pos: gl.getAttribLocation(program, 'p'),
      uniforms: Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(program, n)])),
    }
  }
  const main = programFor(FRAG, NAMES)
  if (!main) return null
  const u = main.uniforms
  const buf = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  const use = (pass) => {
    gl.useProgram(pass.program)
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.enableVertexAttribArray(pass.pos)
    gl.vertexAttribPointer(pass.pos, 2, gl.FLOAT, false, 0, 0)
  }
  const bindTexture = (texture) => gl.bindTexture(gl.TEXTURE_2D, texture)
  const makeTexture = () => {
    const texture = gl.createTexture()
    bindTexture(texture)
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
    return texture
  }
  const tex = makeTexture()
  use(main)
  gl.uniform1i(u.uTex, 0)
  gl.uniform1i(u.uDiffuse, 1)

  let diffusion
  function blurPreview(crop, ar, mirror, ev, glow, size) {
    if (diffusion === undefined) {
      const extract = programFor(DIFFUSION_SOURCE, ['uInput', 'uCrop', 'uFootprint', 'uMirror', 'uEv', 'uGlow'])
      const blur = programFor(DIFFUSION_BLUR, ['uInput', 'uStep', 'uSigma'])
      diffusion = extract && blur ? { extract, blur, targets: [0, 1].map(() => ({
        texture: makeTexture(),
        framebuffer: gl.createFramebuffer(),
      })) } : null
    }
    if (!diffusion) return null
    const { extract, blur, targets } = diffusion
    const { w, h } = sizeOf(glow ? 128 : 176, ar)
    if (diffusion.w !== w || diffusion.h !== h) {
      for (const { texture, framebuffer } of targets) {
        bindTexture(texture)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
        gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer)
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
          gl.bindFramebuffer(gl.FRAMEBUFFER, null)
          diffusion = null
          return null
        }
      }
      diffusion.w = w
      diffusion.h = h
    }
    const [a, b] = targets
    gl.viewport(0, 0, w, h)
    use(extract)
    bindTexture(tex)
    gl.bindFramebuffer(gl.FRAMEBUFFER, a.framebuffer)
    gl.uniform4f(extract.uniforms.uCrop, ...crop)
    gl.uniform2f(extract.uniforms.uFootprint, 0.25 / w, 0.25 / h)
    gl.uniform1f(extract.uniforms.uMirror, mirror ? 1 : 0)
    gl.uniform1f(extract.uniforms.uEv, ev)
    gl.uniform1f(extract.uniforms.uGlow, glow ? 1 : 0)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)

    use(blur)
    const sigma = Math.max(0.75, (glow ? 1.05 + 4.9 * size : 2.5) * Math.min(w, h) / 96)
    gl.uniform1f(blur.uniforms.uSigma, sigma)
    for (let i = 0; i < (glow ? 2 : 1); i++) {
      bindTexture(a.texture)
      gl.bindFramebuffer(gl.FRAMEBUFFER, b.framebuffer)
      gl.uniform2f(blur.uniforms.uStep, 1 / w, 0)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      bindTexture(b.texture)
      gl.bindFramebuffer(gl.FRAMEBUFFER, a.framebuffer)
      gl.uniform2f(blur.uniforms.uStep, 0, 1 / h)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    return a.texture
  }

  // e: edits ({ preset, ratio, ev, strength, grain, vig, warm, leak, seed })
  // opts: { long (longest side in px), mirror, zoom, raw, upload, animate }
  function draw(source, e, opts = {}) {
    const sw = source.videoWidth || source.width, sh2 = source.videoHeight || source.height
    if (!sw || !sh2) return false
    const p = profileOf(e)
    const current = e.renderVersion === CAMERA_RENDER_VERSION
    const revised = current || e.renderVersion === 3
    const modern = revised || e.renderVersion === 2
    const ar = ratioById(e.ratio).ar
    const { w, h } = sizeOf(opts.long || 512, ar)
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
    gl.activeTexture(gl.TEXTURE0)
    bindTexture(tex)
    if (opts.upload !== false) {
      try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source) } catch { return false }
    }
    const f = p.frame && !opts.raw ? frameRect(w, h) : null
    const photoAr = f ? (f.w * w) / (f.h * h) : ar
    const c = cropOf(sw, sh2, photoAr, opts.zoom || 1)
    const crop = [c.x / sw, c.y / sh2, c.w / sw, c.h / sh2]
    const fx = fxOf(e)
    const ev = Math.pow(2, (e.ev || 0) * (modern ? 0.70 : 1))
    const glow = fx?.id === 'glow' && fxVal(fx, 'amt') > 0
    const soft = fx?.id === 'soft' && fxVal(fx, 'amt') > 0
    const blurred = current && !opts.raw && (glow || soft)
      ? blurPreview(crop, photoAr, opts.mirror, ev, glow, fxVal(fx, 'size') / 100)
      : null
    gl.viewport(0, 0, w, h)
    use(main)
    gl.activeTexture(gl.TEXTURE1)
    bindTexture(blurred || tex)
    gl.activeTexture(gl.TEXTURE0)
    bindTexture(tex)
    gl.uniform1f(u.uDiffusion, blurred ? 1 : 0)
    gl.uniform4f(u.uCrop, ...crop)
    gl.uniform1f(u.uMirror, opts.mirror ? 1 : 0)
    gl.uniform2f(u.uRes, w, h)
    gl.uniform1f(u.uSeed, ((opts.animate ? Math.random() : e.seed ?? 0.5) * 1000) % 1000)
    gl.uniform1f(u.uRaw, opts.raw ? 1 : 0)
    gl.uniform4f(u.uFrame, f?.x || 0, f?.y || 0, f?.w || 0, f?.h || 1)
    const long = Math.max(w, h)
    gl.uniform1f(u.uModern, revised ? 2 : modern ? 1 : 0)
    gl.uniform1f(u.uSampleGrid, p.sampleGrid ?? 0)
    gl.uniform4f(u.uProfile, p.shoulder ?? 0, p.corners ?? 0, p.foliage ?? 0, p.uneven ?? 0)
    gl.uniform1f(u.uHalation, p.halation ?? 0)
    gl.uniform1f(u.uExp, (p.exp ?? 1) * (modern ? 1 : Math.pow(2, e.ev || 0)))
    gl.uniform1f(u.uCon, p.con ?? 1)
    gl.uniform1f(u.uSat, p.sat ?? 1)
    gl.uniform1f(u.uFade, p.fade ?? 0)
    gl.uniform1f(u.uBlur, p.blur ?? 0)
    gl.uniform1f(u.uSharp, p.sharp ?? 0)
    gl.uniform1f(u.uGrain, effGrain(e))
    gl.uniform1f(u.uGSize, Math.max(modern ? 0.1 : 1, (p.gsize ?? 1) * long / (modern ? 900 : 1600)))
    gl.uniform1f(u.uVig, effVig(e))
    gl.uniform1f(u.uCA, (p.ca ?? 0) * (modern ? 1 : long / 1000))
    gl.uniform1f(u.uNoise, p.noise ?? 0)
    gl.uniform1f(u.uLevels, p.levels ?? 0)
    gl.uniform1f(u.uMono, p.mono ? 1 : 0)
    gl.uniform1f(u.uStrength, e.strength ?? 1)
    gl.uniform1f(u.uEv, ev)
    gl.uniform3fv(u.uTint, p.tint || [1, 1, 1])
    gl.uniform3fv(u.uSh, p.sh || [0, 0, 0])
    gl.uniform3fv(u.uHi, p.hi || [0, 0, 0])
    gl.uniform3fv(u.uMonoTint, p.mono || [1, 1, 1])
    const wm = e.warm || 0
    gl.uniform3fv(u.uWarm, [1 + wm * 0.12, 1 + wm * 0.02, 1 - wm * 0.14])
    const lk = fx?.id === 'leak' ? e.leak : null
    gl.uniform1f(u.uLeak, lk ? fxVal(fx, 'amt') / 80 : 0)
    gl.uniform1f(u.uLeakSize, (lk?.size || 0.3) * (0.4 + fxVal(fx, 'size') / 83))
    const fxN = { glow: 2, soft: 3, fish: 4 }[fx?.id] || 0
    gl.uniform1f(u.uFx, fxN)
    const ps = effectById(fx?.id)?.params || []
    gl.uniform3f(u.uFxP, ...[0, 1, 2].map((i) => (ps[i] ? fxVal(fx, ps[i].k) / 100 : 0)))
    gl.uniform1f(u.uLeakSeed, lk?.seed ?? 0)
    gl.uniform2fv(u.uLeakPos, lk?.pos || [0, 0])
    gl.uniform3fv(u.uLeakCol, lk?.col || [0, 0, 0])
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    return true
  }
  return { canvas, draw, gl }
}

// Date stamp like an old camera: '26 12 03
export const stampText = (d) => `'${String(d.getFullYear()).slice(2)} ${String(d.getMonth() + 1).padStart(2, '0')} ${String(d.getDate()).padStart(2, '0')}`

export function drawStamp(ctx, w, h, date) {
  const fs = Math.round(w * 0.042)
  ctx.save()
  ctx.font = `700 ${fs}px 'JetBrains Mono', ui-monospace, monospace`
  ctx.textAlign = 'right'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = '#FF9A2E'
  ctx.shadowColor = 'rgba(255, 110, 20, .85)'
  ctx.shadowBlur = fs * 0.5
  ctx.globalAlpha = 0.92
  ctx.fillText(stampText(date), w * 0.94, h - w * 0.06)
  ctx.restore()
}

// ---------- version 5 ----------
const MAX_AREA = 16777216 // iPhones refuse a canvas with more pixels than this
let engine = null
// opts.full: as big as the source allows, instead of the look's own size.
// opts.sourceKey: the same key means the same picture, so it isn't sent to the graphics chip again.
// opts.mirror, opts.zoom: for a frame of a video, see lib/videoTrack.js
function renderDeveloped(source, e, date, long, { full = false, sourceKey, mirror, zoom } = {}) {
  if (engine?.lost) { engine.dispose(); engine = null }
  engine ??= createEngine(document.createElement('canvas'), { keep: true })
  if (!engine) return renderCanvas(source, toLegacy(e), date, long, { mirror, zoom }) // no WebGL 2 on this phone
  const p = resolve(e)
  const w = widthOf(source), h = heightOf(source)
  const { natural } = layoutOf(p, w, h, 1000)
  let max = Math.max(64, Math.min(long || Infinity, full ? Infinity : p.out, natural))
  const size = layoutOf(p, w, h, max)
  max = Math.floor(Math.min(max, engine.maxSize, max * Math.min(1, Math.sqrt(MAX_AREA / (size.w * size.h)))))
  if (!engine.draw(source, e, { long: max, sourceKey, mirror, zoom })) throw new Error('Could not process the photo')
  const out = document.createElement('canvas')
  out.width = engine.canvas.width
  out.height = engine.canvas.height
  const ctx = out.getContext('2d')
  ctx.drawImage(engine.canvas, 0, 0)
  if (max > 2600) engine.release() // don't sit on a lot of memory after a big export
  if (p.stamp) drawStamp(ctx, out.width, out.height, date)
  return out
}

let finalR = null
// The finished photo as a canvas: source -> look -> (date stamp). long: cap on the longest side.
// opts: see renderDeveloped (older edits only know mirror and zoom)
export function renderCanvas(source, e, date, long, opts) {
  if (e.renderVersion === DEVELOP_VERSION) return renderDeveloped(source, e, date, long, opts)
  if (!finalR) finalR = createRenderer(document.createElement('canvas'), true)
  const p = profileOf(e)
  const sw = source.videoWidth || source.width, sh = source.videoHeight || source.height
  const c = cropOf(sw, sh, ratioById(e.ratio).ar)
  const max = Math.max(64, Math.min(long || p.out, p.out, Math.max(c.w, c.h)))
  if (!finalR || !finalR.draw(source, e, { ...opts, long: max })) throw new Error('Could not process the photo')
  const out = document.createElement('canvas')
  out.width = finalR.canvas.width
  out.height = finalR.canvas.height
  const ctx = out.getContext('2d')
  ctx.drawImage(finalR.canvas, 0, 0)
  if (e.stamp) drawStamp(ctx, out.width, out.height, date)
  return out
}
export const toBlob = (canvas, q = 0.9) => new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('Could not save the photo'))), 'image/jpeg', q))
const qualityOf = (e) => (e.renderVersion === DEVELOP_VERSION ? resolve(e).q : profileOf(e).q)
export const renderFinal = (source, e, date, opts) => toBlob(renderCanvas(source, e, date, undefined, opts), qualityOf(e))
export const renderThumb = (source, e, date, long = 320, opts) => renderCanvas(source, e, date, long, opts).toDataURL('image/jpeg', 0.78)

// Saves to the phone: the share sheet on phones ("Save Image" puts it in Photos), a download elsewhere.
const ENDINGS = { 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm' }
export async function saveToPhone(blob, date = new Date(), called) {
  const type = /^(video\/|application\/zip)/.test(blob.type) ? blob.type : 'image/jpeg'
  const name = called || `gavvy-${date.toISOString().slice(0, 19).replace(/[-:T]/g, '')}.${ENDINGS[type] || (type === 'image/jpeg' ? 'jpg' : 'mp4')}`
  const file = new File([blob], name, { type })
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file] })
    return 'shared'
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
  return 'downloaded'
}

// A blob (or file) as an upright canvas no bigger than max px
export async function blobToCanvas(blob, max = 2560) {
  const url = URL.createObjectURL(blob)
  try {
    const img = new Image()
    img.decoding = 'async'
    img.src = url
    await img.decode()
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight))
    const c = document.createElement('canvas')
    c.width = Math.round(img.naturalWidth * k)
    c.height = Math.round(img.naturalHeight * k)
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
    return c
  } finally { URL.revokeObjectURL(url) }
}

// When a library photo was taken (falls back to the file date)
export async function photoDate(file) {
  try {
    const exifr = (await import('exifr')).default
    const meta = await exifr.parse(file, ['DateTimeOriginal', 'CreateDate'])
    const d = meta?.DateTimeOriginal || meta?.CreateDate
    if (d instanceof Date && !isNaN(d)) return d
  } catch { /* no date in the photo */ }
  return new Date(file.lastModified || Date.now())
}

// ---------- the Gavvy Cam gallery (kept on this phone, in IndexedDB) ----------
// Each photo keeps its original (unfiltered) shot plus its edits, so the look can be changed any time.
let dbp = null
const db = () => (dbp ??= new Promise((res, rej) => {
  const r = indexedDB.open('gavvy-cam', 1)
  r.onupgradeneeded = () => r.result.createObjectStore('shots', { keyPath: 'id' })
  r.onsuccess = () => res(r.result)
  r.onerror = () => rej(r.error)
}))
async function run(mode, fn) {
  const d = await db()
  return new Promise((res, rej) => {
    const t = d.transaction('shots', mode)
    const req = fn(t.objectStore('shots'))
    t.oncomplete = () => res(req?.result)
    t.onerror = () => rej(t.error)
    t.onabort = () => rej(t.error)
  })
}
export const listShots = async () => ((await run('readonly', (s) => s.getAll())) || []).sort((a, b) => b.at - a.at)
export const putShot = (shot) => run('readwrite', (s) => s.put(shot))
export const deleteShot = (id) => run('readwrite', (s) => s.delete(id))
