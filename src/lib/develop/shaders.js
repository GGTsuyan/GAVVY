// The engine's shaders (WebGL 2). Every picture inside the engine is stored top row first and
// gamma-encoded (sRGB), like the source; light sums happen in linear light.
//
// Precision: highp wherever positions or linear light are involved. iPhones run mediump as real
// 16-bit floats, which is plenty for small blur maps but not for coordinates in a 4000 px photo.

export const VERTEX = `#version 300 es
in vec2 p;
out vec2 vUv;
void main() { vUv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`

const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision mediump sampler2D;
in highp vec2 vUv;
out vec4 outColor;
`
const COMMON = `
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float min3(vec3 c) { return min(c.r, min(c.g, c.b)); }
float max3(vec3 c) { return max(c.r, max(c.g, c.b)); }
vec3 toLinear(vec3 c) {
  c = max(c, 0.0);
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
}
vec3 toGamma(vec3 c) {
  c = max(c, 0.0);
  return mix(c * 12.92, 1.055 * pow(max(c, 1e-6), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
// The exposure shoulder: straight near black, easing into white. k = 0 changes nothing.
float squeeze(float x, float k) { return x / pow(1.0 + pow(max(x, 0.0), 1.5) * k, 1.0 / 1.5); }
// Runs the shoulder on the strongest and weakest channel and keeps the middle one in proportion,
// so a bright orange never turns yellow (the way raw converters apply tone curves).
vec3 squeezeColor(vec3 c, float k) {
  float lo = min3(c), hi = max3(c);
  float a = squeeze(lo, k), b = squeeze(hi, k);
  return a + (c - lo) * ((b - a) / max(hi - lo, 1e-6));
}
// Colour stored at a quarter of the width, as on tape: the brightness stays, the colour runs sideways
vec3 smear(vec3 c, highp sampler2D tex, vec2 uv, float d, float amount) {
  vec3 far = (texture(tex, uv + vec2(d * 0.5, 0.0)).rgb + texture(tex, uv - vec2(d * 0.5, 0.0)).rgb
    + texture(tex, uv + vec2(d * 1.5, 0.0)).rgb + texture(tex, uv - vec2(d * 1.5, 0.0)).rgb) * 0.25;
  float y = luma(c);
  return clamp(y + mix(c - y, far - luma(far), amount), 0.0, 1.0);
}
// Spreads rounding errors of an 8-bit result so smooth skies don't show steps.
// Less than half a step either way (with room for half-float rounding): exact values stay exact.
float dither(vec2 px) { return (fract(52.9829189 * fract(dot(px, vec2(0.06711056, 0.00583715)))) - 0.5) * (0.86 / 255.0); }
`

// A: straightens, crops and resizes the source, and undoes lens faults
export const GEOMETRY = `${HEAD}
uniform highp sampler2D uTex;
uniform vec2 uSize;      // source size in pixels
uniform mat3 uH;         // see geometry.js
uniform vec4 uS;
uniform float uDist;
uniform int uTaps;       // samples per side when shrinking
uniform bool uCubic;
uniform bool uOpen;      // the edge of the source may show
uniform float uCA;       // red grows, blue shrinks
uniform float uLensVig;
uniform vec4 uFish;      // amount, x and y scale to a round lens, zoom that keeps the corners filled
uniform float uDither;
${COMMON}
float fishBlack = 1.0;
vec2 fisheye(vec2 uv) {
  vec2 d = uv - 0.5;
  float radius = length(d * uFish.yz);
  float bend = 1.0 + uFish.x * 1.45;
  float mapped = tan(min(radius, 1.45) * bend * 0.42) / tan(bend * 0.42);
  // Past half way the edge of the round lens itself comes into view, complete at the starting setting (70)
  float rim = 1.0 - smoothstep(0.985, 1.015, radius);
  fishBlack = mix(1.0, rim, smoothstep(0.5, 0.7, uFish.x));
  return 0.5 + d * mix(1.0, mapped / max(radius, 1e-4), uFish.x * 0.9) * uFish.w;
}
vec2 lens(vec2 uv) { vec3 h = uH * vec3(uv, 1.0); return h.xy / max(h.z, 0.02); }
vec2 toSource(vec2 p, float grow) { p *= grow; return 0.5 + vec2(dot(uS.xy, p), dot(uS.zw, p)); }

// Catmull-Rom: keeps a rotated or enlarged photo crisp where plain smoothing would blur it
vec3 cubic(vec2 uv) {
  vec2 at = uv * uSize, base = floor(at - 0.5) + 0.5, f = at - base;
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
  vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f);
  vec2 w12 = w1 + w2, p0 = (base - 1.0) / uSize, p3 = (base + 2.0) / uSize, p12 = (base + w2 / w12) / uSize;
  vec3 c = (texture(uTex, vec2(p12.x, p0.y)).rgb * w12.x + texture(uTex, vec2(p0.x, p0.y)).rgb * w0.x + texture(uTex, vec2(p3.x, p0.y)).rgb * w3.x) * w0.y
    + (texture(uTex, vec2(p12.x, p12.y)).rgb * w12.x + texture(uTex, vec2(p0.x, p12.y)).rgb * w0.x + texture(uTex, vec2(p3.x, p12.y)).rgb * w3.x) * w12.y
    + (texture(uTex, vec2(p12.x, p3.y)).rgb * w12.x + texture(uTex, vec2(p0.x, p3.y)).rgb * w0.x + texture(uTex, vec2(p3.x, p3.y)).rgb * w3.x) * w3.y;
  return clamp(c, 0.0, 1.0);
}
// Averages the whole area one output pixel covers, so fine patterns don't shimmer when shrunk
vec3 area(vec2 uv, vec2 dx, vec2 dy) {
  if (uCubic) return cubic(uv);
  if (uTaps < 2) return texture(uTex, uv).rgb;
  vec3 sum = vec3(0.0);
  float n = float(uTaps);
  for (int y = 0; y < uTaps; y++) for (int x = 0; x < uTaps; x++) {
    vec2 o = (vec2(x, y) + 0.5) / n - 0.5;
    sum += texture(uTex, uv + dx * o.x + dy * o.y).rgb;
  }
  return sum / (n * n);
}
void main() {
  vec2 p = lens(uFish.x > 0.0 ? fisheye(vUv) : vUv);
  float r2 = dot(p, p);
  p *= (1.0 + uDist * r2) / (1.0 + uDist);
  vec2 uv = toSource(p, 1.0);
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  vec3 c = area(uv, dx, dy);
  if (uCA != 0.0) {
    c.r = area(toSource(p, 1.0 + uCA), dx, dy).r;
    c.b = area(toSource(p, 1.0 - uCA), dx, dy).b;
  }
  if (uLensVig > 0.0) {
    // Dark corners are missing light, so give it back as exposure
    float gain = 1.0 + uLensVig * dot(p, p);
    c = toGamma(squeezeColor(toLinear(c) * gain, 1.0 - pow(gain, -1.5)));
  }
  float cover = fishBlack;
  if (uOpen || uFish.x > 0.0) {
    vec2 edge = min(uv, 1.0 - uv) / max(abs(dx) + abs(dy), 1e-6) + 0.5;
    cover *= clamp(edge.x, 0.0, 1.0) * clamp(edge.y, 0.0, 1.0);
  }
  outColor = vec4(c + dither(gl_FragCoord.xy) * uDither, cover);
}`

// Shrinks by averaging (for the small maps)
export const SHRINK = `${HEAD}
uniform sampler2D uTex;
uniform vec2 uCell;      // size of one output pixel, 0..1
uniform int uTaps;
uniform int uMode;       // 0 copy, 1 bright light only, 2 mist: the picture + how bright it is, 3 glow effect
${COMMON}
vec4 pick(vec4 s) {
  if (uMode == 0) return s;
  float l = luma(s.rgb);
  if (uMode == 2) return vec4(s.rgb, smoothstep(0.47, 0.88, l)) * s.a;
  if (uMode == 3) {
    // Lit areas and strong colours, warm ones first: red fabric or neon glows even when it isn't very bright
    float peak = max3(s.rgb), sat = (peak - min3(s.rgb)) / max(peak, 0.001);
    float warm = smoothstep(0.27, 0.58, (s.r - max(s.g, s.b)) / max(peak, 0.001));
    float lit = max(smoothstep(0.47, 0.90, l), smoothstep(0.50, 0.96, peak) * smoothstep(0.30, 0.68, sat) * mix(0.5, 1.0, warm));
    return vec4(mix(s.rgb, max(s.rgb, s.r * vec3(1.0, 0.48, 0.15)), warm) * lit, 1.0) * s.a;
  }
  // Only real light sources count: near white, or a strongly lit colour such as neon.
  // The brightest get extra, since the camera cut off how bright they really were.
  float key = max(l, max3(s.rgb) * 0.88);
  float w = smoothstep(0.74, 0.98, key);
  return vec4(toLinear(s.rgb) * w * (1.0 + 1.5 * w * w), 1.0) * s.a;
}
void main() {
  vec4 sum = vec4(0.0);
  float n = float(uTaps);
  for (int y = 0; y < uTaps; y++) for (int x = 0; x < uTaps; x++)
    sum += pick(texture(uTex, vUv + ((vec2(x, y) + 0.5) / n - 0.5) * uCell));
  outColor = sum / (n * n);
}`

// One direction of a gaussian blur
export const BLUR = `${HEAD}
uniform sampler2D uTex;
uniform vec2 uStep;
uniform float uSigma;    // in steps
uniform int uRadius;
uniform int uMode;       // 0 plain, 1 first pass of the tone maps, 2 brightness only
${COMMON}
vec4 pick(vec2 uv) {
  vec4 s = texture(uTex, uv);
  if (uMode == 0) return s;
  float l = luma(s.rgb);
  if (uMode == 2) return vec4(l);
  float veil = min3(s.rgb);
  return vec4(l, l * l, veil, veil * veil);
}
void main() {
  vec4 sum = pick(vUv);
  float total = 1.0;
  for (int i = 1; i <= uRadius; i++) {
    float d = float(i), w = exp(-0.5 * d * d / (uSigma * uSigma));
    sum += (pick(vUv - uStep * d) + pick(vUv + uStep * d)) * w;
    total += 2.0 * w;
  }
  outColor = sum / total;
}`

// Guided filter (He et al.): from averages and spread to "keep this edge" / "smooth this area".
// The result follows edges exactly, which is what keeps halos out of highlights, shadows and clarity.
export const GUIDE = `${HEAD}
uniform sampler2D uTex;
uniform float uEps;
void main() {
  vec4 m = texture(uTex, vUv);
  vec2 spread = max(vec2(m.y - m.x * m.x, m.w - m.z * m.z), 0.0);
  vec2 a = spread / (spread + uEps);
  outColor = vec4(a.x, m.x * (1.0 - a.x), a.y, m.z * (1.0 - a.y));
}`

// The colour of the haze: the average of the haziest parts, as a single pixel
export const AIR = `${HEAD}
uniform sampler2D uTex;
${COMMON}
void main() {
  vec4 sum = vec4(vec3(1.0), 1.0) * 1e-3;
  for (int y = 0; y < 24; y++) for (int x = 0; x < 24; x++) {
    vec3 c = texture(uTex, (vec2(x, y) + 0.5) / 24.0).rgb;
    float w = pow(min3(c), 8.0);
    sum += vec4(c * w, w);
  }
  vec3 air = sum.rgb / sum.a;
  // Half way to neutral, so a blue sky isn't mistaken for blue haze
  outColor = vec4(mix(vec3(luma(air)), air, 0.5), 1.0);
}`

export const MIX = `${HEAD}
uniform sampler2D uTex, uSecond;
uniform float uShare;
void main() { outColor = mix(texture(uTex, vUv), texture(uSecond, vUv), uShare); }`

// Noise reduction: averages neighbours that look alike, at growing distances
// (edge-avoiding wavelets, Dammertz et al.). Brightness and colour have their own strength.
export const DENOISE = `${HEAD}
uniform highp sampler2D uTex;
uniform vec2 uStep;
uniform vec2 uKeep;      // how different a neighbour may be: brightness, colour
uniform vec2 uAmount;
uniform float uDither;
${COMMON}
void main() {
  vec4 s = texture(uTex, vUv);
  float y0 = luma(s.rgb);
  vec3 c0 = s.rgb - y0;
  float sumY = y0, totalY = 1.0, totalC = 1.0;
  vec3 sumC = c0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    if (i == 0 && j == 0) continue;
    vec3 n = texture(uTex, vUv + vec2(i, j) * uStep).rgb;
    float y = luma(n), dy = y - y0, near = (i == 0 || j == 0) ? 0.5 : 0.25;
    vec3 c = n - y, dc = c - c0;
    float wy = near * exp(-dy * dy / (2.0 * uKeep.x * uKeep.x));
    // Colour may only spread between places of similar brightness and colour: no bleeding
    float wc = near * exp(-dot(dc, dc) / (2.0 * uKeep.y * uKeep.y) - dy * dy / 0.02);
    sumY += y * wy; totalY += wy;
    sumC += c * wc; totalC += wc;
  }
  float y1 = mix(y0, sumY / totalY, uAmount.x);
  vec3 c1 = mix(c0, sumC / totalC, uAmount.y);
  outColor = vec4(y1 + c1 + dither(gl_FragCoord.xy) * uDither, s.a);
}`

// Sharpening, texture and the softness of cheap lenses
export const DETAIL = `${HEAD}
uniform highp sampler2D uTex, uFine, uWide; // the picture, brightness blurred a little, and more
uniform vec2 uPixel;     // one pixel of a 1600 px photo
uniform float uSharp, uFineness, uMask, uTexture;
uniform float uSoft, uCorner;
uniform vec3 uGrid;      // cells across, cells down, amount
uniform float uBleed;    // colour smeared sideways
uniform float uDither;
${COMMON}
void main() {
  vec4 s = texture(uTex, vUv);
  vec3 c = s.rgb;
  // A tiny sensor: the picture is made of a few big samples
  if (uGrid.z > 0.0) c = mix(c, texture(uTex, (floor(vUv * uGrid.xy) + 0.5) / uGrid.xy).rgb, uGrid.z);
  float blurry = min(1.0, uSoft + uCorner * smoothstep(0.22, 0.68, length(vUv - 0.5)));
  if (blurry > 0.0) {
    vec2 d = uPixel * 2.7;
    vec3 n = (texture(uTex, vUv + vec2(d.x, 0.0)).rgb + texture(uTex, vUv - vec2(d.x, 0.0)).rgb
      + texture(uTex, vUv + vec2(0.0, d.y)).rgb + texture(uTex, vUv - vec2(0.0, d.y)).rgb) * 0.25;
    c = mix(c, n, blurry);
  }
  if (uBleed > 0.0) c = smear(c, uTex, vUv, uPixel.x * 5.0, uBleed);
  float y = luma(s.rgb), add = 0.0;
  if (uSharp > 0.0) {
    float d = y - texture(uFine, vUv).r;
    // Low detail works on clear edges only; high detail brings up every small texture
    d *= mix(smoothstep(0.0, 0.02, abs(d)), 1.0, sqrt(uFineness));
    float amount = uSharp;
    if (uMask > 0.0) {
      vec2 e = max(uPixel, 1.0 / vec2(textureSize(uFine, 0))) * 1.5;
      vec2 g = vec2(texture(uFine, vUv + vec2(e.x, 0.0)).r - texture(uFine, vUv - vec2(e.x, 0.0)).r,
        texture(uFine, vUv + vec2(0.0, e.y)).r - texture(uFine, vUv - vec2(0.0, e.y)).r);
      amount *= mix(1.0, smoothstep(0.15, 1.0, length(g) / (0.16 * uMask)), min(1.0, uMask * 5.0));
    }
    // The limit stops bright and dark outlines from growing around strong edges
    float limit = mix(0.07, 0.22, uFineness);
    d *= amount;
    add += d / (1.0 + abs(d) / limit);
  }
  if (uTexture != 0.0) {
    // Medium-small detail; strong edges are left out so they don't grow outlines
    float d = y - texture(uWide, vUv).r;
    add += d * exp(-d * d / 0.02) * uTexture * (uTexture > 0.0 ? 1.1 : 0.85);
  }
  outColor = vec4(clamp(c + add, 0.0, 1.0) + dither(gl_FragCoord.xy) * uDither, s.a);
}`

// E: all colour and light, in one go. It exists in three forms that share the same colour maths:
//   DEVELOP  the full quality one
//   CUBE     works out the colour part for a grid of colours, as one small picture
//   LIVE     the camera preview: looks colours up in that picture instead of working them out per pixel
export const GRID = 33 // steps per channel in the colour table
const SHARED = `${HEAD}
const float GRID = ${GRID}.0;
uniform highp sampler2D uTex;      // the photo, after geometry and detail
uniform sampler2D uBase;     // guided filter: brightness (x, y) and haze (z, w)
uniform sampler2D uClarity;
uniform highp sampler2D uLut; // see bake.js
uniform highp sampler2D uCube;
uniform sampler2D uAir, uBloomMap, uHalMap, uFxMap, uNoise, uArea;
uniform vec2 uRes;           // canvas size
uniform vec4 uInner;         // where the photo sits on the canvas (px)
uniform bool uRaw;
uniform mat3 uMatrix;        // white balance x exposure x film colours
uniform float uSqueeze, uGain;
uniform vec4 uTone;          // shadows, highlights, clarity, dehaze
uniform bvec4 uTables;       // which rows of the table are used
uniform vec3 uVib;           // vibrance, saturation, how much skin is kept out of the look's tints
uniform vec4 uGlow;          // bloom, halation, how much colour they keep, exposure
uniform vec4 uVig;           // amount, start, end
uniform vec3 uFxP;           // glow: strength, drift | soft light: 0, 0, amount
uniform vec2 uDrift;
uniform vec4 uLeak;          // position, size, amount
uniform vec4 uLeakCol;       // colour, seed
uniform vec4 uGrain;         // amount, fine scale, rough scale, roughness
uniform vec4 uSensor;        // noise, its scale, levels, share
uniform vec2 uSeed;
uniform vec3 uUneven;
uniform vec4 uMono;          // black and white: how much red, green and blue count, and how much of it
uniform bool uCalm;          // even out small colour differences before the mixer sets the brightness
uniform vec4 uNear;          // live preview, instead of the detail pass: softness, corners, sharpening, distance
uniform vec3 uGrid;
uniform vec2 uBleed;         // live preview: colour smeared sideways, and how far
${COMMON}
const mat3 LMS = mat3(0.4122214708, 0.2119034982, 0.0883024619, 0.5363325363, 0.6806995451, 0.2817188376, 0.0514459929, 0.1073969566, 0.6299787005);
const mat3 LMS_LAB = mat3(0.2104542553, 1.9779984951, 0.0259040371, 0.7936177850, -2.4285922050, 0.7827717662, -0.0040720468, 0.4505937099, -0.8086757660);
const mat3 LAB_LMS = mat3(1.0, 1.0, 1.0, 0.3963377774, -0.1055613458, -0.0894841775, 0.2158037573, -0.0638541728, -1.2914855480);
const mat3 LMS_RGB = mat3(4.0767416621, -1.2684380046, -0.0041960863, -3.3077115913, 2.6097574011, -0.7034186147, 0.2309699292, -0.3413193965, 1.7076147010);
const float ROW = 0.25;

vec4 table(float x, float row) { return texture(uLut, vec2((clamp(x, 0.0, 1.0) * 1023.0 + 0.5) / 1024.0, (row + 0.5) * ROW)); }
float follow(float l) { // where a source brightness ends up after exposure
  return toGamma(vec3(squeeze(toLinear(vec3(l)).r * uGain, uSqueeze))).r;
}
// Too bright for the screen: fade towards white instead of clipping one channel after another
vec3 fitBright(vec3 c) { float m = max3(c); return m > 1.0 ? mix(c / m, vec3(1.0), 1.0 - 1.0 / m) : c; }
vec3 toLab(vec3 rgb) { return LMS_LAB * pow(max(LMS * max(rgb, 0.0), 1e-9), vec3(1.0 / 3.0)); }
// 1 for the hues of skin, from very light to very deep, 0 for other or much stronger colours
float skinLike(float hue, float chroma) {
  float away = (fract(hue) * 360.0 - 53.0) / 24.0;
  return exp(-away * away) * (1.0 - smoothstep(0.13, 0.2, chroma));
}
float spared = 0.0; // how much of the look's shadow and highlight tints this pixel is spared (your own always count)
vec2 calm = vec2(0.0); // from this pixel's colour to the colour around it
// What the mixer's luminance does to a colour. The eased start keeps greys and faint tints steady.
float mixLight(vec3 lab) {
  vec2 ab = lab.yz + calm * lab.x;
  float lum = table(fract(atan(ab.y, ab.x) / 6.2831853), 1.0).z * smoothstep(-0.02, 0.13, length(ab)) * smoothstep(0.0, 0.02, length(ab));
  return lum * (lum > 0.0 ? 0.48 * (1.0 - lab.x) : 0.4 * lab.x);
}
vec3 fromLab(vec3 lab) { vec3 r = LAB_LMS * lab; return LMS_RGB * (r * r * r); }
vec3 color(vec3 rgb) {
  vec3 lab = toLab(rgb);
  float chroma = length(lab.yz);
  vec2 dir = lab.yz / max(chroma, 1e-5);
  float hue = atan(dir.y, dir.x) / 6.2831853;
  if (uTables.z) {
    // Greys have no real hue, so the mixer fades out before it reaches them
    vec4 m = table(fract(hue), 1.0);
    float on = smoothstep(0.012, 0.06, chroma);
    float t = m.x * on, s = sin(t), c = cos(t);
    dir = vec2(dir.x * c - dir.y * s, dir.x * s + dir.y * c);
    lab.x += mixLight(lab) * (1.0 - uMono.w);
    chroma *= mix(1.0, m.y, on);
  }
  if (uVib.x != 0.0) {
    // Muted colours gain most, vivid ones little, skin tones hardly at all
    float room = 1.0 / (1.0 + chroma * chroma * 60.0), skin = skinLike(hue, chroma);
    float v = uVib.x > 0.0 ? 1.25 * room * smoothstep(0.0, 0.025, chroma) : 0.45 + 0.4 * room;
    chroma *= 1.0 + uVib.x * v * (1.0 - 0.7 * skin);
  }
  chroma *= uVib.y;
  lab.yz = dir * chroma;
  if (uTables.w) {
    vec4 g = table(lab.x, 2.0);
    lab = vec3(g.z, lab.yz + g.xy - table(lab.x, 3.0).xy * spared);
  }
  vec3 r = fromLab(lab);
  if (min3(r) < -1e-4 || max3(r) > 1.0001) {
    // More colourful than a screen can show: find the most it can, at the same hue and brightness
    float fits = 0.0, tooMuch = 1.0;
    for (int i = 0; i < 8; i++) {
      float k = 0.5 * (fits + tooMuch);
      vec3 t = fromLab(vec3(lab.x, lab.yz * k));
      if (min3(t) < -1e-4 || max3(t) > 1.0001) tooMuch = k; else fits = k;
    }
    r = fromLab(vec3(lab.x, lab.yz * fits));
  }
  return clamp(r, 0.0, 1.0);
}
// How much of the look's tints a colour is spared: only skin is
float sparing(vec3 own) {
  float chroma = length(own.yz);
  return uVib.z * skinLike(atan(own.z, own.y) / 6.2831853, chroma) * smoothstep(0.008, 0.024, chroma);
}
// White balance, exposure, film colours and black and white
vec3 expose(vec3 c) {
  c = max(uMatrix * toLinear(c), 0.0);
  if (uMono.w > 0.0) {
    // Black and white film: the mixer's luminance decides how bright each colour turns out
    float g = dot(c, uMono.rgb);
    if (uTables.z) { float L = pow(max(g, 1e-9), 1.0 / 3.0); L += mixLight(vec3(L, toLab(c).yz)); g = L * L * L; }
    c = mix(c, vec3(g), uMono.w);
  }
  return toGamma(squeezeColor(c, uSqueeze));
}
vec3 curves(vec3 c) {
  if (uTables.x) {
    // Contrast and curves, on the strongest and weakest channel so hues hold
    float lo = min3(c), hi = max3(c);
    float a = table(lo, 0.0).a, b = table(hi, 0.0).a;
    c = a + (c - lo) * ((b - a) / max(hi - lo, 1e-5));
  }
  if (uTables.y) c = vec3(table(c.r, 0.0).r, table(c.g, 0.0).g, table(c.b, 0.0).b);
  return c;
}
bool colors() { return uTables.z || uTables.w || uVib.x != 0.0 || uVib.y != 1.0; }
// Film grain from a tile of soft noise, laid down twice at different angles and sizes so
// neither a grid nor a repeat shows. Its smaller copies fade out, just like real grain seen from afar.
vec3 grain(vec2 at, float fine, float rough, float mixing) {
  vec2 turned = vec2(at.x * 0.8 - at.y * 0.6, at.x * 0.6 + at.y * 0.8);
  vec3 a = texture(uNoise, at * fine + uSeed).rgb - 0.5;
  vec3 b = texture(uNoise, turned * rough + uSeed.yx + 0.37).gbr - 0.5;
  // Two layers add up to the same strength whatever the mix
  return (a * (1.0 - mixing) + b * mixing) / sqrt((1.0 - mixing) * (1.0 - mixing) + mixing * mixing);
}
float hash(vec2 p) { vec3 q = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
`
// The table: blue picks one of GRID squares next to each other, red and green the place in it
export const CUBE = `${SHARED}
void main() {
  vec2 at = gl_FragCoord.xy - 0.5;
  vec3 c = vec3(mod(at.x, GRID), at.y, floor(at.x / GRID)) / (GRID - 1.0);
  if (uVib.z > 0.0) spared = sparing(toLab(toLinear(c)));
  c = curves(fitBright(expose(c)));
  if (colors()) c = toGamma(color(toLinear(c)));
  outColor = vec4(c, 1.0);
}`
const MAIN = `
vec3 lookUp(vec3 c) {
  c = clamp(c, 0.0, 1.0) * (GRID - 1.0);
  float square = min(floor(c.b), GRID - 2.0);
  vec2 at = vec2((c.r + 0.5) / GRID + square, (c.g + 0.5) / GRID) / vec2(GRID, 1.0);
  return mix(texture(uCube, at).rgb, texture(uCube, at + vec2(1.0 / GRID, 0.0)).rgb, c.b - square);
}
void main() {
  vec2 at = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) - uInner.xy; // px from the photo's top-left
  if (min(at.x, at.y) < 0.0 || at.x > uInner.z || at.y > uInner.w) {
    // Polaroid paper
    float n = hash(floor(at * 900.0 / max(uRes.x, uRes.y))) - 0.5;
    outColor = vec4(vec3(0.955, 0.945, 0.92) + n * 0.022, 1.0);
    return;
  }
  vec2 uv = at / uInner.zw;
  vec4 s = texelFetch(uTex, ivec2(at), 0);
  vec3 c = s.rgb;
  if (uRaw) { outColor = vec4(c * s.a + dither(gl_FragCoord.xy), 1.0); return; }
  if (uNear.w > 0.0) {
    if (uGrid.z > 0.0) c = mix(c, texture(uTex, (floor(uv * uGrid.xy) + 0.5) / uGrid.xy).rgb, uGrid.z);
    vec2 d = uNear.w / uInner.zw;
    vec3 n = (texture(uTex, uv + vec2(d.x, 0.0)).rgb + texture(uTex, uv - vec2(d.x, 0.0)).rgb
      + texture(uTex, uv + vec2(0.0, d.y)).rgb + texture(uTex, uv - vec2(0.0, d.y)).rgb) * 0.25;
    float fine = luma(s.rgb - n) * uNear.z;
    c = mix(c, n, min(1.0, uNear.x + uNear.y * smoothstep(0.22, 0.68, length(uv - 0.5))));
    if (uBleed.x > 0.0) c = smear(c, uTex, uv, uBleed.y, uBleed.x);
    c = clamp(c + fine / (1.0 + abs(fine) * 10.0), 0.0, 1.0);
  }
  float l0 = luma(c);
#ifdef LIVE
  c = lookUp(c);
#else
  float base = l0;
  vec3 own = uCalm || uVib.z > 0.0 ? toLab(toLinear(c)) : vec3(0.0);
  if (uVib.z > 0.0) spared = sparing(own);
  if (uCalm) {
    // Skin and fabric are full of tiny colour differences. Where the area has nearly the same colour
    // as this pixel, the mixer goes by the area; across an edge the pixel keeps its own.
    vec3 area = toLab(toLinear(texture(uArea, uv).rgb));
    vec2 d = area.yz / max(area.x, 0.05) - own.yz / max(own.x, 0.05);
    calm = d * exp(-dot(d, d) / 0.008);
  }

  if (uTone.x != 0.0 || uTone.y != 0.0 || uTone.w != 0.0) {
    vec4 m = texture(uBase, uv);
    base = clamp(m.x * l0 + m.y, 0.0, 1.0);
    if (uTone.w > 0.0) {
      // Haze adds an even veil of light: work out how thick it is here and take it away
      vec3 air = max(texture(uAir, vec2(0.5)).rgb, 0.35);
      float veil = clamp((m.z * min3(c) + m.w) / luma(air), 0.0, 1.0);
      float clear = max(0.3, 1.0 - 0.8 * uTone.w * veil);
      // A white wall or an empty sky has the colour of haze itself. There's nothing to bring back
      // there, so it's left alone, and fine detail is never made much stronger than colour noise can bear.
      clear = min(1.0, clear * max(1.0, 0.16 / max(abs(base - luma(air)), 1e-3)));
      float extra = (l0 - base) * max(0.0, 1.0 / clear - 1.7);
      // Brightness gets the full correction, colour a little less: near-white walls would turn blotchy
      vec3 clean = (c - air) / clear + air;
      c = max(mix(vec3(luma(clean)), clean, pow(clear, 0.45)) - extra, 0.0);
      base = clamp((base - luma(air)) / clear + luma(air), 0.0, 1.0);
      l0 = luma(c);
    } else if (uTone.w < 0.0) {
      vec3 air = mix(texture(uAir, vec2(0.5)).rgb, vec3(0.9), 0.5);
      c = mix(c, air, -uTone.w * 0.55);
      base = mix(base, luma(air), -uTone.w * 0.55);
      l0 = luma(c);
    }
  }

  c = expose(c);

  float lift = 1.0;
  if (uTone.x != 0.0 || uTone.y != 0.0) {
    // Brighten or darken whole areas by how bright the area is, so detail inside them is kept
    // A strong red has a low brightness but isn't a shadow, so vivid colours are lifted less.
    float b = follow(base), vivid = max3(c) - luma(c), d = 1.0 - min(1.0, b + (uTone.x > 0.0 ? 0.6 * vivid : 0.0));
    lift += uTone.x * (uTone.x > 0.0 ? 1.6 : 0.85) * d * d * d;
    if (uTone.y > 0.0) lift += uTone.y * 1.6 * b * b * (1.0 - b);
    else {
      // Pulled down as a whole, but the detail inside keeps its full contrast
      float pull = -uTone.y * 1.1 * b * b * (1.04 - b), now = follow(l0);
      lift -= pull * clamp(b / max(now, 0.02), 0.0, 1.5);
    }
  }
  if (uTone.z != 0.0) {
    vec4 m = texture(uClarity, uv);
    float now = follow(l0), d = now - follow(clamp(m.x * l0 + m.y, 0.0, 1.0));
    float l = clamp(now * lift, 0.0, 1.0);
    float mid = smoothstep(0.0, 0.3, l) * (1.0 - smoothstep(0.7, 1.0, l));
    lift *= 1.0 + d * uTone.z * mid * (uTone.z > 0.0 ? 1.6 : 0.9) / max(now, 0.05);
  }
  c *= max(lift, 0.0);
  if (uTone.x > 0.0 && lift > 1.0) c = mix(vec3(luma(c)), c, pow(lift, -0.35)); // more light, not more colour
  c = fitBright(c);

  c = curves(c);
  if (max3(uUneven) > 0.0) c += (1.0 - c) * uUneven * smoothstep(0.12, 1.1, length(uv - vec2(0.19, 0.77)));

  bool recolor = colors();
#endif
  bool light = uGlow.x > 0.0 || uGlow.y > 0.0 || uVig.x != 0.0;
#ifdef LIVE
  if (light) {
    vec3 x = toLinear(c);
#else
  if (recolor || light) {
    vec3 x = toLinear(c);
    if (recolor) x = color(x);
#endif
    if (uGlow.x > 0.0) {
      vec3 b = texture(uBloomMap, uv).rgb;
      b = mix(vec3(luma(b)), b, uGlow.z) * uGlow.w;
      x = 1.0 - (1.0 - x) * exp(-b * uGlow.x);
    }
    if (uGlow.y > 0.0) {
      // Light that went through the film and bounced back: a red-orange rim around bright lights
      float h = luma(texture(uHalMap, uv).rgb) * uGlow.w;
      h /= 1.0 + 3.0 * h * h * h * h; // a lamp is small; a whole bright sky shouldn't outline everything in red
      float outside = 1.0 - smoothstep(0.6, 0.95, luma(s.rgb));
      vec3 red = mix(vec3(0.35), vec3(1.0, 0.20, 0.045), uGlow.z);
      x += (1.0 - x) * red * (1.0 - exp(-h * uGlow.y)) * outside;
    }
    if (uVig.x != 0.0) {
      float r = length(uv - 0.5) * 1.41421356; // 1 in the corners, whatever the shape
      float stops = smoothstep(uVig.y, uVig.z, r) * uVig.x;
      x *= exp2(stops);
      if (stops > 0.0) x = squeezeColor(x, 1.0 - exp2(-1.5 * stops));
    }
    c = toGamma(x);
  }

  if (uFxP.x > 0.0) {
    vec3 g = texture(uFxMap, clamp(uv + uDrift, 0.0, 1.0)).rgb;
    g = mix(vec3(luma(g)), g, uGlow.z) * uGlow.w;
    c = 1.0 - (1.0 - c) * exp(-g * uFxP.x);
  }
  if (uFxP.z > 0.0) {
    // Soft light: a mist filter. Bright parts spread a haze, fine contrast calms down.
    vec4 mist = texture(uFxMap, uv);
    vec3 fine = mix(vec3(l0 - luma(mist.rgb)), s.rgb - mist.rgb, uGlow.z);
    c -= clamp(fine, -0.23, 0.23) * (0.38 * uFxP.z);
    c += (1.0 - c) * mist.a * (0.46 * uFxP.z);
    c -= max(c - 0.73, 0.0) * (0.32 * uFxP.z);
  }
  if (uLeak.w > 0.0) {
    vec2 d = uv - uLeak.xy;
    float size = uLeak.z;
    float g = exp(-dot(d, d) / (size * size));
    vec2 axis = uLeak.x < 0.0 || uLeak.x > 1.0 ? vec2(0.0, 1.0) : vec2(1.0, 0.0);
    float across = abs(dot(d, axis.yx)), along = dot(d, axis);
    float streak = exp(-pow(across / max(size * 0.48, 0.01), 1.3) - pow(along / max(size * 1.6, 0.01), 2.0));
    float uneven = 0.82 + 0.13 * sin(along * 19.0 + uLeakCol.w * 12.0) + 0.05 * sin(along * 61.0 + uLeakCol.w * 5.0);
    vec3 leak = (uLeakCol.rgb * (0.23 * g + 0.70 * streak * uneven) + vec3(1.0, 0.53, 0.20) * streak * streak * streak * 0.28) * uLeak.w;
    leak /= pow(1.0 + leak * leak * leak * leak, vec3(0.25)); // eases into full strength instead of clipping
    c = 1.0 - (1.0 - c) * (1.0 - leak);
  }
  if (uGrain.x > 0.0 || uSensor.x > 0.0) {
    float l = clamp(luma(c), 0.0, 1.0);
    if (uGrain.x > 0.0) {
      // Strongest in the midtones, almost gone in pure black and white
      vec3 n = grain(at, uGrain.y, uGrain.z, uGrain.w);
      n = mix(vec3(n.r), n, 0.12 * uGlow.z);
      c += n * uGrain.x * (0.18 + 0.82 * sqrt(max(4.0 * l * (1.0 - l), 0.0)));
    }
    if (uSensor.x > 0.0) {
      // Digital noise: coloured, and worst in the dark
      vec3 n = grain(at.yx, uSensor.y, uSensor.y * 0.45, 0.3);
      n = mix(vec3(n.g), n, uGlow.z);
      c += n * uSensor.x * mix(1.0, 0.30, smoothstep(0.10, 0.73, l));
    }
  }
  if (uSensor.w > 0.0) c = mix(c, floor(c * uSensor.z + 0.5) / uSensor.z, uSensor.w);
  outColor = vec4(clamp(c, 0.0, 1.0) * s.a + dither(gl_FragCoord.xy), 1.0);
}`
export const DEVELOP = SHARED + MAIN
export const LIVE = SHARED.replace('#version 300 es', '#version 300 es\n#define LIVE') + MAIN
