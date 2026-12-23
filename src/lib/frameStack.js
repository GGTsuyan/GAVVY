// A slow shutter made of real frames: they're added up in linear light, the way light adds up on film, so moving
// things blur and still things get cleaner. The brightness stays the same (the average, not the sum).
//   add(frame, seconds)   keeps a running average for the preview: `canvas`, always up to date
//                         (videos too: played back and saved from the untouched recording it's done again)
//   expose(...)           starts the photo: every frame from then on counts the same, at full size
const VERTEX = `#version 300 es
in vec2 aPos; out vec2 vUv; uniform vec4 uPart;
void main() { vec2 uv = aPos * 0.5 + 0.5; vUv = uPart.xy + uv * uPart.zw; gl_Position = vec4(aPos, 0.0, 1.0); }`
const IN = `#version 300 es
precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uTex; uniform float uAlpha;
void main() { vec3 c = texture(uTex, vUv).rgb; o = vec4(mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)), uAlpha); }`
const OUT = `#version 300 es
precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uTex; uniform float uScale;
void main() {
  vec3 c = clamp(texture(uTex, vUv).rgb * uScale, 0.0, 1.0);
  c = mix(c * 12.92, 1.055 * pow(max(c, 1e-6), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
  o = vec4(c + n / 255.0, 1.0);
}`
const PREVIEW = 1920
const WHOLE = [0, 0, 1, 1]

// null where the phone can't add up light finely enough
export function createStack() {
  const canvas = document.createElement('canvas')
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true })
  if (!gl) return null
  const dispose = () => { gl.getExtension('WEBGL_lose_context')?.loseContext(); canvas.width = canvas.height = 1 }
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) { dispose(); return null }

  const compile = (fs) => {
    const p = gl.createProgram()
    for (const [type, src] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s) }
    gl.bindAttribLocation(p, 0, 'aPos')
    gl.linkProgram(p)
    const at = {}
    return { p, at: (n) => (at[n] ??= gl.getUniformLocation(p, n)) }
  }
  const texture = () => {
    const t = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, t)
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR)
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE)
    return t
  }
  const layer = (w, h) => {
    const tex = texture(), fb = gl.createFramebuffer()
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    return { tex, fb, w, h, ok }
  }
  const drop = (l) => { if (l) { gl.deleteTexture(l.tex); gl.deleteFramebuffer(l.fb) } }

  const light = compile(IN), show = compile(OUT)
  const buf = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  const frame = texture()
  {
    const probe = layer(4, 4)
    drop(probe)
    if (!probe.ok || !gl.getProgramParameter(light.p, gl.LINK_STATUS) || !gl.getProgramParameter(show.p, gl.LINK_STATUS)) { dispose(); return null }
  }

  let live = null, last = 0, shot = null
  const pass = (prog, tex, to, w, h, part, name, value) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, to)
    gl.viewport(0, 0, w, h)
    gl.useProgram(prog.p)
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.uniform4f(prog.at('uPart'), ...part)
    gl.uniform1f(prog.at(name), value)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  const size = (w, h) => { if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h } }

  return {
    canvas,
    // video: a <video>, a video frame or a canvas. seconds: how long the shutter is open. at: when this frame was taken, in seconds
    add(video, seconds, at) {
      const vw = video.videoWidth ?? video.displayWidth ?? video.width, vh = video.videoHeight ?? video.displayHeight ?? video.height
      if (!vw || gl.isContextLost()) return false
      gl.bindTexture(gl.TEXTURE_2D, frame)
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
      try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video) } catch { return false }
      gl.enable(gl.BLEND)
      if (shot) {
        gl.blendFunc(gl.ONE, gl.ONE)
        pass(light, frame, shot.fb, shot.w, shot.h, shot.part, 'uAlpha', 1)
        shot.count++
        shot.from ??= at
        shot.span = at - shot.from
        gl.disable(gl.BLEND)
        return true
      }
      const k = Math.min(1, PREVIEW / Math.max(vw, vh)), w = Math.round(vw * k), h = Math.round(vh * k)
      let keep = 0
      if (live?.w !== w || live.h !== h) { drop(live); live = layer(w, h) }
      else if (at > last && at - last < 1) keep = Math.exp(-(at - last) / (seconds / 2)) // as old on average as in the photo
      last = at
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
      pass(light, frame, live.fb, w, h, WHOLE, 'uAlpha', 1 - keep)
      gl.disable(gl.BLEND)
      size(w, h)
      pass(show, live.tex, null, w, h, WHOLE, 'uScale', 1)
      return true
    },
    // The next frame has nothing to do with the last one
    restart() { last = Infinity },
    // The middle 1/crop of the picture, w x h pixels, mirrored for selfies
    expose({ w, h, crop, mirror }) {
      drop(shot)
      const side = 1 / crop, x = (1 - side) / 2
      shot = Object.assign(layer(w, h), { count: 0, from: undefined, span: 0, part: mirror ? [x + side, x, -side, side] : [x, x, side, side] })
      if (!shot.ok) { drop(shot); shot = null }
      return Boolean(shot)
    },
    get progress() { return shot ? { count: shot.count, span: shot.span } : null },
    // The finished photo as a canvas of its own, or null. Frees the memory it took.
    develop() {
      const s = shot
      shot = null
      if (!s) return null
      let out = null
      if (s.count && !gl.isContextLost()) {
        size(s.w, s.h)
        pass(show, s.tex, null, s.w, s.h, WHOLE, 'uScale', 1 / s.count)
        out = document.createElement('canvas')
        out.width = s.w
        out.height = s.h
        out.getContext('2d').drawImage(canvas, 0, 0)
      }
      drop(s)
      if (live) { size(live.w, live.h); pass(show, live.tex, null, live.w, live.h, WHOLE, 'uScale', 1) }
      return out
    },
    get lost() { return gl.isContextLost() },
    dispose() { drop(live); drop(shot); live = shot = null; dispose() },
  }
}
