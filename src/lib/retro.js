// Retro camera looks: one small WebGL shader, driven by a few numbers per preset.
// The live preview and the saved photo go through the same shader, so what you see is what you get.

// out: size of the saved photo (longest side). q: JPEG quality. Lower = crunchier, like the real thing.
export const PRESETS = [
  { id: '4s', name: '4S', out: 1080, q: 0.72, exp: 1.05, tint: [1.04, 1.03, 0.9], con: 1.04, sat: 0.9, sh: [0, 0.025, 0.01], hi: [0.035, 0.025, -0.02], fade: 0.05, blur: 0.4, grain: 0.035, gsize: 1.4, vig: 0.28, noise: 0.025 },
  { id: 'digicam', name: "Digicam '05", out: 1600, q: 0.84, exp: 1.02, tint: [0.93, 1.0, 1.1], con: 1.2, sat: 1.15, sh: [0, 0.01, 0.03], hi: [0, 0.02, 0.05], fade: 0.02, sharp: 0.7, grain: 0.02, gsize: 1, vig: 0.12, ca: 0.5, stamp: true },
  { id: 'gold', name: 'Gold 200', out: 2048, q: 0.9, exp: 1.04, tint: [1.08, 1.0, 0.85], con: 1.08, sat: 1.12, sh: [0.03, 0.012, -0.01], hi: [0.06, 0.04, -0.02], fade: 0.06, grain: 0.06, gsize: 1.6, vig: 0.3 },
  { id: 'disposable', name: 'Disposable', out: 1600, q: 0.84, exp: 1.03, tint: [1.06, 1.0, 0.9], con: 1.16, sat: 1.06, sh: [0.02, 0, 0.02], hi: [0.04, 0.02, 0], fade: 0.08, blur: 0.25, grain: 0.1, gsize: 2, vig: 0.6, ca: 0.7, stamp: true },
  { id: 'flip', name: 'Flip Phone', out: 480, q: 0.55, exp: 1.1, tint: [1.0, 1.03, 0.95], con: 0.9, sat: 0.78, sh: [0, 0.02, 0], hi: [0.02, 0.02, 0], fade: 0.1, blur: 0.55, noise: 0.06, levels: 24, vig: 0.2 },
  { id: 'mono', name: 'Mono 400', out: 2048, q: 0.9, mono: [1, 1, 1], con: 1.25, fade: 0.04, grain: 0.12, gsize: 1.8, vig: 0.35 },
  { id: 'polaroid', name: 'Polaroid', out: 1600, q: 0.88, exp: 1.03, tint: [1.02, 1.0, 0.94], con: 0.92, sat: 0.85, sh: [-0.01, 0.025, 0.045], hi: [0.05, 0.03, 0], fade: 0.12, blur: 0.2, grain: 0.04, gsize: 1.4, vig: 0.3, frame: true },
  { id: 'night', name: 'Night CCD', out: 960, q: 0.7, exp: 1.7, mono: [0.45, 1, 0.5], con: 1.3, fade: 0.03, blur: 0.3, grain: 0.16, gsize: 1.3, noise: 0.05, vig: 0.7 },
]
export const presetById = (id) => PRESETS.find((p) => p.id === id) || PRESETS[0]

// Polaroid: the photo sits inside a white border with a thick bottom (0..1 of the square, from the top-left)
const FRAME = { x: 0.055, y: 0.055, w: 0.89, h: 0.745 }

// A random light leak: a warm glow coming in from one edge
export function makeLeak(seed = Math.random()) {
  const r = (n) => { const x = Math.sin(seed * 9301 + n * 49297) * 233280; return x - Math.floor(x) }
  const edge = Math.floor(r(1) * 4)
  const t = 0.15 + r(2) * 0.7
  const pos = [[t, -0.05], [1.05, t], [t, 1.05], [-0.05, t]][edge]
  const cols = [[1, 0.35, 0.08], [1, 0.15, 0.25], [1, 0.62, 0.15], [0.95, 0.25, 0.05]]
  return { pos, col: cols[Math.floor(r(3) * cols.length)], size: 0.28 + r(4) * 0.3, seed }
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
uniform float uExp, uCon, uSat, uFade, uBlur, uSharp, uGrain, uGSize, uVig, uCA, uNoise, uLevels, uMono;
uniform vec3 uTint, uSh, uHi, uMonoTint;
uniform float uLeak, uLeakSize;
uniform vec2 uLeakPos;
uniform vec3 uLeakCol;

float hash(vec2 p) { p = mod(p, 4096.0); return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

vec3 src(vec2 uv) {
  vec2 t = uCrop.xy + vec2(uMirror > 0.5 ? 1.0 - uv.x : uv.x, 1.0 - uv.y) * uCrop.zw;
  return texture2D(uTex, t).rgb;
}

void main() {
  vec2 uv = vUv;
  vec2 top = vec2(uv.x, 1.0 - uv.y); // 0,0 = top-left
  bool framed = uFrame.z > 0.0 && uRaw < 0.5;
  if (framed) {
    vec2 q = (top - uFrame.xy) / uFrame.zw;
    if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) {
      float n = hash(floor(uv * uRes) + 7.0) - 0.5;
      gl_FragColor = vec4(vec3(0.955, 0.945, 0.92) + n * 0.03, 1.0);
      return;
    }
    uv = vec2(q.x, 1.0 - q.y);
  }
  if (uRaw > 0.5) { gl_FragColor = vec4(src(uv), 1.0); return; }

  vec2 px = 1.0 / uRes;
  vec3 c = src(uv);
  if (uCA > 0.0) {
    vec2 off = (uv - 0.5) * px * uCA * 6.0;
    c.r = src(uv + off).r;
    c.b = src(uv - off).b;
  }
  if (uBlur > 0.0 || uSharp > 0.0) {
    vec2 d = px * 1.5;
    vec3 n = (src(uv + vec2(d.x, 0.0)) + src(uv - vec2(d.x, 0.0)) + src(uv + vec2(0.0, d.y)) + src(uv - vec2(0.0, d.y))) * 0.25;
    c = mix(c, n, uBlur);
    c += (c - n) * uSharp;
  }

  c *= uExp * uTint;
  c = (c - 0.5) * uCon + 0.5;
  c = clamp(c, 0.0, 1.0);
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  if (uMono > 0.5) c = vec3(l) * uMonoTint;
  else c = mix(vec3(l), c, uSat);
  c += uSh * (1.0 - l) * (1.0 - l) + uHi * l * l;
  c = uFade + c * (1.0 - uFade);

  vec2 v = top - 0.5;
  c *= 1.0 - uVig * smoothstep(0.25, 0.85, length(v) * 1.2);

  if (uLeak > 0.0) {
    vec2 lp = uLeakPos;
    float g = exp(-dot(top - lp, top - lp) / (uLeakSize * uLeakSize));
    float g2 = exp(-dot(top - mix(lp, vec2(0.5), 0.35), top - mix(lp, vec2(0.5), 0.35)) / (uLeakSize * uLeakSize * 0.25));
    vec3 lk = uLeakCol * (g * 0.9 + g2 * 0.35) * uLeak;
    c = 1.0 - (1.0 - c) * (1.0 - clamp(lk, 0.0, 1.0));
  }

  if (uGrain > 0.0) {
    float n = hash(floor(uv * uRes / uGSize) + uSeed) - 0.5;
    float mid = 1.0 - abs(l - 0.5) * 1.2;
    c += n * uGrain * (0.5 + mid);
  }
  if (uNoise > 0.0) {
    vec2 cell = floor(uv * uRes);
    c += (vec3(hash(cell + uSeed), hash(cell + uSeed + 31.0), hash(cell + uSeed + 67.0)) - 0.5) * uNoise;
  }
  if (uLevels > 0.0) c = floor(c * uLevels + 0.5) / uLevels;
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`

const NAMES = ['uTex', 'uCrop', 'uMirror', 'uRes', 'uSeed', 'uRaw', 'uFrame', 'uExp', 'uCon', 'uSat', 'uFade', 'uBlur', 'uSharp', 'uGrain', 'uGSize', 'uVig', 'uCA', 'uNoise', 'uLevels', 'uMono', 'uTint', 'uSh', 'uHi', 'uMonoTint', 'uLeak', 'uLeakSize', 'uLeakPos', 'uLeakCol']

// Draws a source (video, image or canvas) through a preset into its own canvas.
export function createRenderer(canvas = document.createElement('canvas'), keep = false) {
  const gl = canvas.getContext('webgl', { preserveDrawingBuffer: keep, premultipliedAlpha: false, antialias: false })
  if (!gl) return null
  const sh = (type, code) => { const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s); return s }
  const prog = gl.createProgram()
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT))
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG))
  gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null
  gl.useProgram(prog)
  const buf = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  const loc = gl.getAttribLocation(prog, 'p')
  gl.enableVertexAttribArray(loc)
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
  const tex = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, tex)
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
  const u = Object.fromEntries(NAMES.map((n) => [n, gl.getUniformLocation(prog, n)]))
  gl.uniform1i(u.uTex, 0)

  // opts: { size, mirror, seed, raw, leak, upload }
  function draw(source, preset, opts = {}) {
    const sw = source.videoWidth || source.width, sh2 = source.videoHeight || source.height
    if (!sw || !sh2) return false
    const size = opts.size || 512
    if (canvas.width !== size || canvas.height !== size) { canvas.width = canvas.height = size }
    gl.viewport(0, 0, size, size)
    if (opts.upload !== false) {
      try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source) } catch { return false }
    }
    const f = preset.frame && !opts.raw ? FRAME : null
    const aspect = f ? f.w / f.h : 1 // shape of the photo area
    let cw = sw, ch = sh2
    if (sw / sh2 > aspect) cw = sh2 * aspect; else ch = sw / aspect
    gl.uniform4f(u.uCrop, (sw - cw) / 2 / sw, (sh2 - ch) / 2 / sh2, cw / sw, ch / sh2)
    gl.uniform1f(u.uMirror, opts.mirror ? 1 : 0)
    gl.uniform2f(u.uRes, size, size)
    gl.uniform1f(u.uSeed, ((opts.seed ?? Math.random()) * 1000) % 1000)
    gl.uniform1f(u.uRaw, opts.raw ? 1 : 0)
    gl.uniform4f(u.uFrame, f?.x || 0, f?.y || 0, f?.w || 0, f?.h || 1)
    const p = preset
    gl.uniform1f(u.uExp, p.exp ?? 1)
    gl.uniform1f(u.uCon, p.con ?? 1)
    gl.uniform1f(u.uSat, p.sat ?? 1)
    gl.uniform1f(u.uFade, p.fade ?? 0)
    gl.uniform1f(u.uBlur, p.blur ?? 0)
    gl.uniform1f(u.uSharp, p.sharp ?? 0)
    gl.uniform1f(u.uGrain, p.grain ?? 0)
    gl.uniform1f(u.uGSize, Math.max(1, (p.gsize ?? 1) * size / 1600))
    gl.uniform1f(u.uVig, p.vig ?? 0)
    gl.uniform1f(u.uCA, (p.ca ?? 0) * size / 1000)
    gl.uniform1f(u.uNoise, p.noise ?? 0)
    gl.uniform1f(u.uLevels, p.levels ?? 0)
    gl.uniform1f(u.uMono, p.mono ? 1 : 0)
    gl.uniform3fv(u.uTint, p.tint || [1, 1, 1])
    gl.uniform3fv(u.uSh, p.sh || [0, 0, 0])
    gl.uniform3fv(u.uHi, p.hi || [0, 0, 0])
    gl.uniform3fv(u.uMonoTint, p.mono || [1, 1, 1])
    const lk = opts.leak
    gl.uniform1f(u.uLeak, lk ? 1 : 0)
    gl.uniform1f(u.uLeakSize, lk?.size || 0.3)
    gl.uniform2fv(u.uLeakPos, lk?.pos || [0, 0])
    gl.uniform3fv(u.uLeakCol, lk?.col || [0, 0, 0])
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    return true
  }
  return { canvas, draw, gl }
}

// Date stamp like an old camera: '26 12 03
export const stampText = (d) => `'${String(d.getFullYear()).slice(2)} ${String(d.getMonth() + 1).padStart(2, '0')} ${String(d.getDate()).padStart(2, '0')}`

function drawStamp(ctx, size, date) {
  const fs = Math.round(size * 0.042)
  ctx.save()
  ctx.font = `700 ${fs}px 'JetBrains Mono', ui-monospace, monospace`
  ctx.textAlign = 'right'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = '#FF9A2E'
  ctx.shadowColor = 'rgba(255, 110, 20, .85)'
  ctx.shadowBlur = fs * 0.5
  ctx.globalAlpha = 0.92
  ctx.fillText(stampText(date), size * 0.94, size * 0.94)
  ctx.restore()
}

let finalR = null
// Full-size photo: source -> preset -> (date stamp) -> JPEG blob
export async function renderFinal(source, preset, { leak, seed, stamp, date }) {
  if (!finalR) finalR = createRenderer(document.createElement('canvas'), true)
  const srcSize = Math.min(source.videoWidth || source.width, source.videoHeight || source.height)
  const size = Math.max(64, Math.min(preset.out, srcSize))
  if (!finalR || !finalR.draw(source, preset, { size, seed, leak })) throw new Error('Could not process the photo')
  const out = document.createElement('canvas')
  out.width = out.height = size
  const ctx = out.getContext('2d')
  ctx.drawImage(finalR.canvas, 0, 0)
  if (stamp && preset.stamp) drawStamp(ctx, size, date)
  return new Promise((res, rej) => out.toBlob((b) => (b ? res(b) : rej(new Error('Could not save the photo'))), 'image/jpeg', preset.q))
}

// Saves to the phone: the share sheet on phones ("Save Image" puts it in Photos), a download elsewhere.
export async function saveToPhone(blob, date = new Date()) {
  const name = `gavvy-${date.toISOString().slice(0, 19).replace(/[-:T]/g, '')}.jpg`
  const file = new File([blob], name, { type: 'image/jpeg' })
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

// A photo from the library, upright, as a canvas no bigger than max px
export async function loadImageFile(file, max = 2048) {
  const url = URL.createObjectURL(file)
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
    let date = null
    try {
      const exifr = (await import('exifr')).default
      const meta = await exifr.parse(file, ['DateTimeOriginal', 'CreateDate'])
      date = meta?.DateTimeOriginal || meta?.CreateDate || null
    } catch { /* no date in the photo */ }
    return { canvas: c, date: date instanceof Date && !isNaN(date) ? date : new Date(file.lastModified || Date.now()) }
  } finally { URL.revokeObjectURL(url) }
}
