// The image engine: one WebGL 2 renderer for photos and video, preview and export.
//   A geometry  source -> straightened, cropped picture at the wanted size
//   B maps      small edge-following maps for highlights, shadows, clarity, dehaze
//   C detail    noise reduction, sharpening, texture
//   D glow      blurred light sources for bloom, halation, glow and soft light
//   E develop   all colour and light, straight to the canvas
// Every pass is kept until something it depends on changes, so moving a colour slider only runs E.
import { bake, LUT } from './bake.js'
import { layoutOf, mappingOf } from './geometry.js'
import { BANDS, detailKey, geometryKey, resolve, wholeOf } from './model.js'
import { AIR, BLUR, CUBE, DENOISE, DETAIL, DEVELOP, GEOMETRY, GRID, GUIDE, LIVE, MIX, SHRINK, VERTEX } from './shaders.js'

const MAP = 256 // longest side of the small maps
const BIG = 4e6 // above this many pixels, pictures are kept in 8 bits per colour to save memory
const TILE = 512 // size of the noise tile
const NOISE_SPREAD = 0.16 // how strongly the tile varies
const GRAIN = 0.1 // how strongly full grain varies in the midtones (1 = black to white)
const UNITS = { uTex: 0, uBase: 1, uClarity: 2, uLut: 3, uAir: 4, uBloomMap: 5, uHalMap: 6, uFxMap: 7, uNoise: 8, uFine: 1, uWide: 2, uSecond: 1, uArea: 9, uCube: 1 }

// Works for a video, an image, a canvas or a video frame
export const widthOf = (s) => s.videoWidth || s.naturalWidth || s.displayWidth || s.width || 0
export const heightOf = (s) => s.videoHeight || s.naturalHeight || s.displayHeight || s.height || 0

// Soft noise that tiles: random values, blurred by about one texel so grains are round, not square
function noiseTile() {
  const n = TILE, mask = n - 1, out = new Uint8Array(n * n * 4)
  const a = new Float32Array(n * n), b = new Float32Array(n * n)
  const w = [0.399, 0.242, 0.054]
  let s = 0x9e3779b9
  const rnd = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296 }
  for (let ch = 0; ch < 4; ch++) {
    for (let i = 0; i < a.length; i++) a[i] = rnd() + rnd() - 1
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const r = y * n
      b[r + x] = w[0] * a[r + x] + w[1] * (a[r + ((x + 1) & mask)] + a[r + ((x - 1) & mask)]) + w[2] * (a[r + ((x + 2) & mask)] + a[r + ((x - 2) & mask)])
    }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const v = w[0] * b[y * n + x] + w[1] * (b[((y + 1) & mask) * n + x] + b[((y - 1) & mask) * n + x]) + w[2] * (b[((y + 2) & mask) * n + x] + b[((y - 2) & mask) * n + x])
      // the blur leaves a spread of 0.115: stretch it to NOISE_SPREAD
      out[(y * n + x) * 4 + ch] = Math.max(0, Math.min(255, Math.round((0.5 + v * NOISE_SPREAD / 0.115) * 255)))
    }
  }
  return out
}

// Returns null when the browser has no WebGL 2 (iPhones before iOS 15): use the old renderer then.
// keep: the canvas holds its picture after drawing (needed to copy it somewhere else)
// eightBit: pretend the phone has no float textures, for testing
export function createEngine(canvas = document.createElement('canvas'), { keep = false, eightBit = false } = {}) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: keep })
  if (!gl) return null

  const maxSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096
  let ready = false, lost = false, dead = false, error = null
  let buffer, blank, lutTex, lutSized, noiseTex, sourceTex, fbo, float
  let programs, targets
  const passes = { upload: 0, geometry: 0, maps: 0, detail: 0, glow: 0, cube: 0, develop: 0 } // how often each one ran
  const lut = new Float32Array(LUT * 4 * 4)
  const seedAt = new Float32Array(2)

  // What the last drawing was made of
  let src = null, plan = null
  let version = 0 // counts everything that changes a picture, so later passes know they're out of date
  let sourceV = 0, geoV = 0, geoFrom = '', detailV = 0, detailFrom = '', baseFrom = 0, clarityFrom = 0, airFrom = 0, areaFrom = 0, statsFrom = 0, smallFrom = 0, brightFrom = 0
  const blurFrom = { bloom: { v: 0, key: 0 }, hal: { v: 0, key: 0 }, fx: { v: 0, key: 0 } }
  let uniformsFor = {} // which plan each form of the last pass has its settings from
  let cubeFrom = null

  function forget() {
    src = null; plan = null; sourceV = 0; geoV = 0; geoFrom = ''; detailV = 0; detailFrom = ''
    baseFrom = 0; clarityFrom = 0; airFrom = 0; areaFrom = 0; statsFrom = 0; smallFrom = 0; brightFrom = 0
    for (const from of Object.values(blurFrom)) from.v = 0
    uniformsFor = {}
    cubeFrom = null
  }

  function texture(filter = gl.LINEAR, wrap = gl.CLAMP_TO_EDGE) {
    const t = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap)
    return t
  }

  function start() {
    forget()
    programs = {}
    targets = {}
    noiseTex = null
    sourceTex = null
    buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    gl.disable(gl.DITHER)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    fbo = gl.createFramebuffer()
    gl.activeTexture(gl.TEXTURE0)
    blank = texture()
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]))
    lutTex = null
    lutSized = false
    float = false
    if (!eightBit && (gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) {
      // Having the extension isn't a promise: check that drawing into a half-float picture works
      const t = texture()
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, 4, 4, 0, gl.RGBA, gl.HALF_FLOAT, null)
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0)
      float = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.deleteTexture(t)
    }
    ready = true
  }

  // Compiled the first time it's needed
  function use(name, fragment) {
    let p = programs[name]
    if (!p) {
      const program = gl.createProgram()
      const parts = [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]].map(([type, code]) => {
        const s = gl.createShader(type)
        gl.shaderSource(s, code)
        gl.compileShader(s)
        gl.attachShader(program, s)
        return s
      })
      gl.bindAttribLocation(program, 0, 'p')
      gl.linkProgram(program)
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        const why = parts.map((s) => gl.getShaderInfoLog(s)).join('\n') || gl.getProgramInfoLog(program)
        parts.forEach((s) => gl.deleteShader(s))
        gl.deleteProgram(program)
        throw new Error(`Shader ${name}: ${why}`)
      }
      parts.forEach((s) => gl.deleteShader(s))
      p = { program }
      gl.useProgram(program)
      const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS)
      for (let i = 0; i < count; i++) {
        const u = gl.getActiveUniform(program, i).name
        p[u] = gl.getUniformLocation(program, u)
        if (u in UNITS) gl.uniform1i(p[u], UNITS[u])
      }
      programs[name] = p
    }
    gl.useProgram(p.program)
    return p
  }

  // A reusable picture to draw into. It's only made again when its size or kind changes.
  // grey: one channel only, for brightness. big: 8 bits per colour (grey ones stay finer: they get amplified).
  function target(name, w, h, big = false, grey = false) {
    const kind = grey ? (float ? 'greyHalf' : 'greyByte') : float && !big ? 'half' : 'byte'
    let t = targets[name]
    if (!t) t = targets[name] = { tex: texture(), w: 0, h: 0, kind: '' }
    if (t.w !== w || t.h !== h || t.kind !== kind) {
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, t.tex)
      if (kind === 'half') gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null)
      else if (kind === 'greyHalf') gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, w, h, 0, gl.RED, gl.HALF_FLOAT, null)
      else if (kind === 'greyByte') gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, w, h, 0, gl.RED, gl.UNSIGNED_BYTE, null)
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
      t.w = w; t.h = h; t.kind = kind
    }
    return t
  }
  function drop(...names) {
    for (const n of names) if (targets[n]) { gl.deleteTexture(targets[n].tex); delete targets[n] }
  }
  // Full-size pictures are let go as soon as they've been used: several of them at once is more than
  // a phone can spare. The next drawing starts over, which is fine after an export.
  function dropBig(...names) {
    drop(...names)
    geoFrom = ''
  }
  function bind(unit, tex) {
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, tex)
  }
  function drawTo(t) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0)
    gl.viewport(0, 0, t.w, t.h)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }

  // ---------- source ----------
  function upload(source, key, w, h) {
    if (src && key !== undefined && key !== null && src.key === key && src.w === w && src.h === h) return
    let from = source
    const k = maxSize / Math.max(w, h)
    if (k < 1) { // bigger than the phone's graphics chip can hold
      from = document.createElement('canvas')
      from.width = Math.floor(w * k)
      from.height = Math.floor(h * k)
      from.getContext('2d').drawImage(source, 0, 0, from.width, from.height)
    }
    if (!sourceTex) sourceTex = texture()
    bind(0, sourceTex)
    src = null // stays that way if the picture can't be read
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, from)
    src = { key, w, h, texW: from === source ? w : from.width, texH: from === source ? h : from.height }
    sourceV = ++version
    passes.upload++
  }

  // ---------- A ----------
  function geometry() {
    const { inner } = plan.layout
    if (geoFrom === plan.geoKey && geoV > sourceV) return
    const big = inner.w * inner.h > BIG
    const out = target('photo', inner.w, inner.h, big)
    const u = use('geometry', GEOMETRY), { map } = plan
    bind(0, sourceTex)
    const { p } = plan
    // How many source pixels go into one output pixel
    const ratio = Math.max(plan.shown.w * src.texW / src.w / inner.w, plan.shown.h * src.texH / src.h / inner.h) * Math.max(1, p.geo.scale < 100 ? 100 / p.geo.scale : 1)
    gl.uniform2f(u.uSize, src.texW, src.texH)
    gl.uniformMatrix3fv(u.uH, true, map.h)
    gl.uniform4fv(u.uS, map.s)
    gl.uniform1f(u.uDist, map.dist)
    gl.uniform1i(u.uTaps, Math.min(16, Math.max(1, Math.ceil(ratio / 1.4 - 0.01))))
    gl.uniform1i(u.uCubic, ratio <= 1.02 && !plan.exact ? 1 : 0)
    gl.uniform1i(u.uOpen, map.open ? 1 : 0)
    gl.uniform1f(u.uCA, p.raw ? 0 : p.optics.ca / 100 * 0.004 + p.fx.ca / 100 * 0.012)
    gl.uniform1f(u.uLensVig, p.raw ? 0 : p.optics.vig / 100 * 1.5)
    const { fish } = plan
    gl.uniform4f(u.uFish, fish.amt, fish.x, fish.y, fish.zoom)
    gl.uniform1f(u.uDither, out.kind === 'byte' ? 1 : 0)
    drawTo(out)
    geoV = ++version
    geoFrom = plan.geoKey
    passes.geometry++
  }

  // ---------- small maps ----------
  function shrink(from, name, w, h, mode = 0) {
    const out = target(name, w, h)
    const u = use('shrink', SHRINK)
    bind(0, from.tex)
    gl.uniform2f(u.uCell, 1 / w, 1 / h)
    gl.uniform1i(u.uTaps, Math.min(16, Math.max(1, Math.ceil(Math.max(from.w / w, from.h / h) / 1.6 - 0.01))))
    gl.uniform1i(u.uMode, mode)
    drawTo(out)
    return out
  }
  // Blurs `from` into `name`, by way of `other`. sigma and stride in pixels of `from`'s size.
  function blur(from, name, other, w, h, sigma, mode = 0, stride = 1) {
    const grey = mode === 2
    const radius = Math.min(16, Math.max(1, Math.ceil(sigma * 2.6 / stride)))
    const a = target(other, w, h, false, grey)
    let u = use('blur', BLUR)
    bind(0, from.tex)
    gl.uniform1f(u.uSigma, sigma / stride)
    gl.uniform1i(u.uRadius, radius)
    gl.uniform1i(u.uMode, mode)
    gl.uniform2f(u.uStep, stride / w, 0)
    drawTo(a)
    const b = target(name, w, h, false, grey)
    bind(0, a.tex)
    gl.uniform1i(u.uMode, 0)
    gl.uniform2f(u.uStep, 0, stride / h)
    drawTo(b)
    return b
  }

  // ---------- B ----------
  function maps() {
    const { p, mapW: w, mapH: h, calm } = plan
    const base = p.light.hi || p.light.sh || p.fx.deh, clarity = p.fx.cla
    if (!base && !clarity && !calm) return
    if ((!base || baseFrom === geoV) && (!clarity || clarityFrom === geoV) && (!p.fx.deh || airFrom === geoV) && (!calm || areaFrom === geoV)) return
    if (smallFrom !== geoV) { shrink(targets.photo, 'small', w, h); smallFrom = geoV }
    if (calm && areaFrom !== geoV) { blur(targets.small, 'area', 'swap', w, h, 0.007 * MAP); areaFrom = geoV }
    if ((base || clarity) && statsFrom !== geoV) { blur(targets.small, 'stats', 'swap', w, h, 0.02 * MAP, 1); statsFrom = geoV }
    const guide = (name, eps) => {
      const t = target('guide', w, h)
      const u = use('guide', GUIDE)
      bind(0, targets.stats.tex)
      gl.uniform1f(u.uEps, eps)
      drawTo(t)
      blur(t, name, 'swap', w, h, 0.02 * MAP)
    }
    if (base && baseFrom !== geoV) { guide('base', 0.005); baseFrom = geoV }
    // Clarity lets more of the bigger shapes through than the light sliders do
    if (clarity && clarityFrom !== geoV) { guide('clarity', 0.01); clarityFrom = geoV }
    if (p.fx.deh && airFrom !== geoV) {
      const t = target('air', 1, 1)
      use('air', AIR)
      bind(0, targets.small.tex)
      drawTo(t)
      airFrom = geoV
    }
    passes.maps++
  }

  // ---------- C ----------
  // Returns the picture the develop pass should read
  function detail() {
    const { p, layout: { inner }, detailOn, noiseOn } = plan
    if (!detailOn) return targets.photo
    if (detailFrom === plan.detailKey && detailV > geoV) return targets[plan.detailOut]
    const { w, h } = inner, big = w * h > BIG
    // Sizes are counted in pixels of a 1600 px photo, so a small preview and a big export match
    const px = Math.max(w, h) / 1600
    let from = targets.photo
    if (noiseOn) {
      const nr = p.detail.nr / 100, cnr = p.detail.cnr / 100
      const rounds = cnr > 0 ? 4 : 3
      for (let i = 0; i < rounds; i++) {
        const out = target(i % 2 ? 'cleanB' : 'cleanA', w, h, big)
        const u = use('denoise', DENOISE)
        bind(0, from.tex)
        const step = px * 2 ** i
        gl.uniform2f(u.uStep, step / w, step / h)
        gl.uniform2f(u.uKeep, (0.008 + 0.1 * nr ** 1.6) / (1 + i * 0.5), 0.02 + 0.14 * cnr)
        gl.uniform2f(u.uAmount, i < 3 ? Math.min(1, nr * 2.5) : 0, Math.min(1, cnr * 2.5))
        gl.uniform1f(u.uDither, out.kind === 'byte' ? 1 : 0)
        drawTo(out)
        from = out
      }
      plan.detailOut = rounds % 2 ? 'cleanA' : 'cleanB'
      if (big) dropBig('photo', rounds % 2 ? 'cleanB' : 'cleanA')
    }
    if (plan.sharpOn) {
      const clean = from
      const spread = (sigma, name) => { const s = Math.max(0.3, sigma * px); return blur(clean, name, 'swapBig', w, h, s, 2, Math.max(1, s / 3)) }
      const fine = p.detail.sharp ? spread(p.detail.radius * 1.1, 'fine') : null
      const wide = p.fx.tex ? spread(4, 'wide') : null
      const out = target('detail', w, h, big)
      const u = use('detail', DETAIL)
      bind(0, clean.tex)
      bind(1, fine?.tex || blank)
      bind(2, wide?.tex || blank)
      gl.uniform2f(u.uPixel, px / w, px / h)
      gl.uniform1f(u.uSharp, p.detail.sharp / 33)
      gl.uniform1f(u.uFineness, p.detail.detail / 100)
      gl.uniform1f(u.uMask, p.detail.mask / 100)
      gl.uniform1f(u.uTexture, p.fx.tex / 100)
      gl.uniform1f(u.uSoft, p.film.soft)
      gl.uniform1f(u.uCorner, p.film.corner)
      const grid = p.film.grid / Math.max(w, h)
      gl.uniform3f(u.uGrid, w * grid, h * grid, p.film.gridMix)
      gl.uniform1f(u.uBleed, p.film.bleed)
      gl.uniform1f(u.uDither, out.kind === 'byte' ? 1 : 0)
      drawTo(out)
      plan.detailOut = 'detail'
      if (big) dropBig('photo', 'cleanA', 'cleanB', 'fine', 'wide', 'swapBig')
    }
    detailV = ++version
    detailFrom = plan.detailKey
    passes.detail++
    return targets[plan.detailOut]
  }

  // ---------- D ----------
  // A soft copy: the wider the blur, the smaller the picture it's done on
  function softCopy(from, name, sigma) {
    const long = sigma * MAP <= 6 ? 256 : sigma * 128 <= 6 ? 128 : sigma * 64 <= 6 ? 64 : 32
    const w = Math.max(1, Math.round(from.w * long / MAP)), h = Math.max(1, Math.round(from.h * long / MAP))
    const small = long === MAP ? from : shrink(from, `${name}Small`, w, h)
    return blur(small, name, `${name}Swap`, w, h, Math.max(0.6, sigma * long))
  }
  // Light falls off quickly near its source and then lingers: a narrow and a wide blur together
  function halo(from, name, sigma, share) {
    const near = softCopy(from, `${name}Near`, sigma), far = softCopy(from, `${name}Far`, sigma * 2.6)
    const out = target(name, near.w, near.h)
    const u = use('mix', MIX)
    bind(0, near.tex)
    bind(1, far.tex)
    gl.uniform1f(u.uShare, share)
    drawTo(out)
  }
  function glow() {
    const { p, mapW: w, mapH: h, short } = plan
    const v = geoV, { creative } = p
    let ran = false
    // Out of date: another picture underneath, or another size
    const stale = (name, on, key) => {
      const from = blurFrom[name]
      if (!on || (from.v === v && from.key === key)) return false
      from.v = v
      from.key = key
      ran = true
      return true
    }
    const bright = () => {
      if (brightFrom !== v) shrink(targets.photo, 'bright', w, h, 1)
      brightFrom = v
      return targets.bright
    }
    if (stale('bloom', p.fx.bloom > 0, p.fx.bloomSize)) halo(bright(), 'bloom', 0.008 * 7 ** (p.fx.bloomSize / 100), 0.45)
    if (stale('hal', p.fx.hal > 0, 0)) halo(bright(), 'hal', 0.0065, 0.5)
    if (stale('fx', creative?.id === 'glow', creative?.size)) softCopy(shrink(targets.photo, 'lit', w, h, 3), 'fx', (0.015 + 0.072 * creative.size / 100) * short)
    if (stale('fx', creative?.id === 'soft', -1)) softCopy(shrink(targets.photo, 'mist', w, h, 2), 'fx', 0.026 * short)
    if (ran) passes.glow++
  }

  // ---------- E ----------
  // One of the three forms of the last pass, with all its settings
  function useDevelop(name, fragment) {
    const { p, layout: { w, h, inner }, baked } = plan
    const u = use(name, fragment)
    if (uniformsFor[name] !== plan) {
      const long = Math.max(inner.w, inner.h), { fx, film, light, color, creative, leak } = p
      gl.uniform2f(u.uRes, w, h)
      gl.uniform4f(u.uInner, inner.x, inner.y, inner.w, inner.h)
      gl.uniform1i(u.uRaw, p.raw ? 1 : 0)
      gl.uniformMatrix3fv(u.uMatrix, true, baked.matrix)
      gl.uniform1f(u.uSqueeze, baked.squeeze)
      gl.uniform1f(u.uGain, baked.gain)
      gl.uniform4f(u.uTone, light.sh / 100, light.hi / 100, fx.cla / 100, fx.deh / 100)
      gl.uniform4i(u.uTables, baked.master ? 1 : 0, baked.channels ? 1 : 0, baked.mixer ? 1 : 0, baked.grading ? 1 : 0)
      gl.uniform3f(u.uVib, color.vib / 100, 1 + color.sat / 100, film.skin)
      // Glows lose their colour along with the picture, and grow with exposure
      const keep = (1 - film.mono) * (1 + Math.min(0, color.sat) / 100)
      gl.uniform4f(u.uGlow, fx.bloom / 100 * 2.6, fx.hal / 100 * 4.5, keep, Math.min(3, Math.max(0.2, baked.gain ** 0.7)))
      const middle = 0.3 + 0.7 * fx.vigMid / 100, feather = 0.01 + 0.7 * fx.vigFeather / 100
      gl.uniform4f(u.uVig, fx.vig / 100 * (fx.vig < 0 ? 3.2 : 1.7), Math.max(0, middle - feather), middle + feather, 0)
      const glowFx = creative?.id === 'glow' ? creative : null
      const reach = glowFx ? (0.002 + 0.015 * glowFx.size / 100) * glowFx.off / 100 * 1.6 : 0
      const side = Math.min(inner.w, inner.h)
      gl.uniform2f(u.uDrift, -0.65 * reach * side / inner.w, -0.76 * reach * side / inner.h)
      gl.uniform3f(u.uFxP, glowFx ? glowFx.amt / 100 * 3.1 : 0, 0, creative?.id === 'soft' ? creative.amt / 100 : 0)
      gl.uniform4f(u.uLeak, leak?.pos[0] ?? 0, leak?.pos[1] ?? 0, (leak?.size ?? 0.3) * (0.4 + (creative?.size ?? 50) / 83), leak ? creative.amt / 80 : 0)
      gl.uniform4f(u.uLeakCol, leak?.col[0] ?? 0, leak?.col[1] ?? 0, leak?.col[2] ?? 0, leak?.seed ?? 0)
      // Noise is laid out on a 900 px picture. A grain is about 2.5 texels of the tile wide.
      const scale = (px) => 2.5 / TILE / (px * long / 900)
      const size = 4.5 ** (fx.gsize / 100) * film.grain, rough = fx.grough / 100
      gl.uniform4f(u.uGrain, fx.grain / 100 * GRAIN / NOISE_SPREAD, scale(size), scale(size * 2.3), 0.08 + 0.5 * rough)
      gl.uniform4f(u.uSensor, film.noise * 0.3 / NOISE_SPREAD, scale(1.2 * film.grain), film.levels || 1, film.levelsMix)
      gl.uniform3fv(u.uUneven, film.uneven)
      gl.uniform4f(u.uMono, ...film.grey, film.mono)
      gl.uniform1i(u.uCalm, plan.calm ? 1 : 0)
      const px = long / 1600, near = plan.live && plan.detailWanted
      gl.uniform4f(u.uNear, film.soft, film.corner, p.detail.sharp / 33, near ? px * (film.soft || film.corner ? 2.7 : 1.7 * p.detail.radius) : 0)
      gl.uniform3f(u.uGrid, inner.w * film.grid / long, inner.h * film.grid / long, film.gridMix)
      gl.uniform2f(u.uBleed, film.bleed, px * 5 / inner.w)
      uniformsFor[name] = plan
    }
    return u
  }
  function develop(photo, time) {
    const { p, layout, baked } = plan
    const { w, h } = layout
    if (p.fx.grain > 0 || p.film.noise > 0) makeNoise()
    if (plan.cube && cubeFrom !== baked) {
      const t = target('cube', GRID * GRID, GRID)
      useDevelop('cube', CUBE)
      bind(3, lutTex || blank)
      drawTo(t)
      cubeFrom = baked
      passes.cube++
    }
    const u = plan.cube ? useDevelop('live', LIVE) : useDevelop('develop', DEVELOP)
    // The grain moves 24 times a second in a video and stays put in a photo.
    // The same moment always gets the same grain, in the preview and in the saved file.
    const t = time === undefined || time === null ? p.seed * 97 : p.seed * 97 + Math.floor(time * 24 + 1e-4)
    seedAt[0] = (t * 0.754877666) % 1
    seedAt[1] = (t * 0.569840291) % 1
    gl.uniform2fv(u.uSeed, seedAt)
    bind(0, photo.tex)
    bind(1, plan.cube ? targets.cube.tex : p.light.hi || p.light.sh || p.fx.deh ? targets.base.tex : blank)
    bind(2, p.fx.cla ? targets.clarity.tex : blank)
    bind(3, lutTex || blank)
    bind(4, p.fx.deh ? targets.air.tex : blank)
    bind(5, p.fx.bloom > 0 ? targets.bloom.tex : blank)
    bind(6, p.fx.hal > 0 ? targets.hal.tex : blank)
    bind(7, p.creative?.id === 'glow' || p.creative?.id === 'soft' ? targets.fx.tex : blank)
    bind(8, noiseTex || blank)
    bind(9, plan.calm ? targets.area.tex : blank)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, w, h)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    passes.develop++
  }

  function makeNoise() {
    if (noiseTex) return
    gl.activeTexture(gl.TEXTURE8)
    noiseTex = texture(gl.LINEAR_MIPMAP_LINEAR, gl.REPEAT)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, TILE, TILE, 0, gl.RGBA, gl.UNSIGNED_BYTE, noiseTile())
    gl.generateMipmap(gl.TEXTURE_2D)
  }

  // Works out sizes, matrices and tables. Only when something changed, never for each video frame.
  function planFor(edits, w, h, long, mirror, zoom, raw, fast, live, whole) {
    // Zooming changes the plan for every frame, but not the colours
    const same = plan && plan.edits === edits && plan.raw === raw && plan.whole === whole
    const p = same ? plan.p : whole ? wholeOf(resolve(edits, raw)) : resolve(edits, raw)
    let layout = layoutOf(p, w, h, long)
    if (Math.max(layout.w, layout.h) > maxSize) layout = layoutOf(p, w, h, maxSize)
    const { inner, rect } = layout
    const map = mappingOf(p, layout, { mirror, zoom, fit: !whole })
    const shown = { w: rect.w / zoom / map.auto, h: rect.h / zoom / map.auto }
    // Source pixels land exactly on output pixels: copy them, don't resample
    const { geo, optics } = p
    const exact = shown.w === inner.w && shown.h === inner.h && !geo.str && !geo.h && !geo.v && !geo.aspect && !geo.x && !geo.y && geo.scale === 100 && !optics.dist && p.creative?.id !== 'fish' && src.texW === src.w
    const side = Math.min(inner.w, inner.h), long2 = Math.max(inner.w, inner.h)
    const fish = { amt: p.creative?.id === 'fish' ? p.creative.amt / 100 : 0, x: 2 * inner.w / side, y: 2 * inner.h / side, zoom: 1 }
    if (fish.amt) {
      // Until the round edge hides the corners, zoom just enough that the bent corners stay inside the photo
      const bend = 1 + fish.amt * 1.45
      let most = 1
      for (let r = 1; r <= Math.hypot(inner.w, inner.h) / side + 0.01; r += 0.02) most = Math.max(most, 1 + ((Math.tan(Math.min(r, 1.45) * bend * 0.42) / Math.tan(bend * 0.42)) / r - 1) * fish.amt * 0.9)
      const t = Math.min(1, Math.max(0, (fish.amt - 0.5) / 0.2))
      fish.zoom = 1 / most + (1 - 1 / most) * t * t * (3 - 2 * t)
    }
    const baked = same ? plan.baked : bake(p, lut)
    if (!same && (baked.master || baked.channels || baked.mixer || baked.grading)) {
      if (!lutTex) lutTex = texture()
      bind(0, lutTex)
      if (lutSized) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, LUT, 4, gl.RGBA, gl.FLOAT, lut)
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, LUT, 4, 0, gl.RGBA, gl.FLOAT, lut)
      lutSized = true
    }
    const noiseOn = !fast && !live && (p.detail.nr > 0 || p.detail.cnr > 0)
    const detailWanted = Boolean(p.detail.sharp || p.film.soft || p.film.corner || p.film.gridMix || p.film.bleed)
    const sharpOn = !live && (detailWanted || Boolean(p.fx.tex))
    // The preview can look its colours up, as long as they don't depend on the place in the picture
    const { light, fx, film, color } = p
    const cube = live && !raw && !light.hi && !light.sh && !fx.cla && !fx.deh && !film.uneven.some(Boolean) &&
      Boolean(film.mono || color.vib || color.sat || baked.master || baked.channels || baked.mixer || baked.grading)
    return {
      cube, edits, w0: w, h0: h, long, mirror, zoom, raw, fast, live, whole,
      p, layout, map, shown, exact, fish, baked,
      mapW: Math.max(1, Math.round(inner.w * MAP / long2)), mapH: Math.max(1, Math.round(inner.h * MAP / long2)), short: side / long2,
      calm: !live && BANDS.some((b) => p.mix[b][2]), detailWanted, noiseOn, sharpOn, detailOn: noiseOn || sharpOn,
      detailOut: plan?.detailOut,
      geoKey: `${geometryKey(p)}|${layout.w}x${layout.h}|${mirror}|${zoom}|${raw}|${whole}`,
      detailKey: `${detailKey(p)}|${noiseOn}`,
    }
  }

  // Draws one picture. Returns false when there's nothing to draw yet or the graphics chip was lost.
  // edits: never change this object in place; pass a new one, or the change isn't noticed.
  // opts: long (longest side, px), mirror, zoom, raw (the original, same geometry), time (s, video),
  //   sourceKey (same key = same picture: skips sending it again), fast (skip noise reduction while dragging),
  //   live (camera preview: sharpness and lens softness are estimated in the last pass, noise reduction
  //   and texture are left out), whole (the uncropped frame, for the crop tool: empty corners stay black)
  function draw(source, edits, { long = 512, mirror = false, zoom = 1, raw = false, time, sourceKey, fast = false, live = false, whole = false } = {}) {
    if (dead || lost) return false
    if (gl.isContextLost()) { lost = true; return false }
    const w = widthOf(source), h = heightOf(source)
    if (!w || !h) return false
    try {
      if (!ready) start()
      try { upload(source, sourceKey, w, h) } catch { return false } // a video frame that isn't readable yet
      if (!plan || plan.edits !== edits || plan.w0 !== w || plan.h0 !== h || plan.long !== long || plan.mirror !== mirror || plan.zoom !== zoom || plan.raw !== raw || plan.fast !== fast || plan.live !== live || plan.whole !== whole) {
        plan = planFor(edits, w, h, long, mirror, zoom, raw, fast, live, whole)
      }
      const { layout } = plan
      if (canvas.width !== layout.w || canvas.height !== layout.h) { canvas.width = layout.w; canvas.height = layout.h }
      geometry()
      maps()
      glow() // before detail, which may let go of the picture this reads
      const photo = detail()
      develop(photo, time)
      error = null
      return true
    } catch (e) {
      error = e
      plan = null
      if (gl.isContextLost()) lost = true
      else console.error('Gavvy Cam engine:', e)
      return false
    }
  }

  // The canvas as { width, height, data }, top row first. Right after draw(), or any time with `keep`.
  function readPixels() {
    const { width, height } = canvas
    const data = new Uint8ClampedArray(width * height * 4), row = width * 4
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, data)
    const line = new Uint8ClampedArray(row)
    for (let y = 0; y < height >> 1; y++) {
      const a = y * row, b = (height - 1 - y) * row
      line.set(data.subarray(a, a + row))
      data.copyWithin(a, b, b + row)
      data.set(line, b)
    }
    return { width, height, data }
  }

  // A small copy of the source as RGBA bytes. The same sourceKey in the next draw() draws exactly this frame.
  function peek(source, w, h, sourceKey) {
    if (dead || lost) return null
    try {
      if (!ready) start()
      upload(source, sourceKey, widthOf(source), heightOf(source))
    } catch { return null }
    const out = target('peek', w, h, true)
    const u = use('shrink', SHRINK)
    bind(0, sourceTex)
    gl.uniform2f(u.uCell, 1 / w, 1 / h)
    gl.uniform1i(u.uTaps, 8)
    gl.uniform1i(u.uMode, 0)
    drawTo(out)
    const data = new Uint8Array(w * h * 4)
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data)
    return data
  }

  // Gives the picture memory back but keeps the compiled shaders, e.g. after a full-size export
  function release() {
    if (!ready || lost) return
    drop(...Object.keys(targets))
    if (sourceTex) gl.deleteTexture(sourceTex)
    sourceTex = null
    forget()
    canvas.width = canvas.height = 1
  }

  const onLost = (e) => { e.preventDefault(); lost = true; ready = false } // preventDefault lets it come back
  const onRestored = () => { lost = false } // everything is made again by the next draw()
  canvas.addEventListener('webglcontextlost', onLost)
  canvas.addEventListener('webglcontextrestored', onRestored)

  // forGood: also give the graphics context back (browsers allow only a few), the canvas can't be used again
  function dispose(forGood = false) {
    if (dead) return
    dead = true
    canvas.removeEventListener('webglcontextlost', onLost)
    canvas.removeEventListener('webglcontextrestored', onRestored)
    if (ready && !lost) {
      drop(...Object.keys(targets))
      for (const t of [blank, lutTex, noiseTex, sourceTex]) if (t) gl.deleteTexture(t)
      for (const p of Object.values(programs)) gl.deleteProgram(p.program)
      gl.deleteFramebuffer(fbo)
      gl.deleteBuffer(buffer)
      forget()
    }
    if (forGood) gl.getExtension('WEBGL_lose_context')?.loseContext()
  }

  return {
    canvas, gl, maxSize, passes, draw, peek, readPixels, release, dispose,
    get lost() { return lost },
    get error() { return error },
    get textures() { return Object.keys(targets).length + [blank, lutTex, noiseTex, sourceTex].filter(Boolean).length },
  }
}
