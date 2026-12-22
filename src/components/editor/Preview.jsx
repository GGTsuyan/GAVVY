// Draws the edited photo straight into a canvas, at most once per screen refresh, without React:
// it listens to the history itself.
import { useEffect, useLayoutEffect, useRef } from 'react'
import { createEngine, heightOf, widthOf } from '../../lib/develop/engine'
import { layoutOf } from '../../lib/develop/geometry'
import { lookById } from '../../lib/develop/looks'
import { DEVELOP_VERSION, resolve, wholeOf } from '../../lib/develop/model'
import { drawStamp, renderCanvas } from '../../lib/retro'
import { editable } from './useEdits'

const MOST = 2048 // longest side when zoomed in
const LOST_MS = 1500 // how long the graphics chip gets to come back by itself

// The original with a border's crop, so comparing shows the same part of the photo
const raws = new WeakMap()
export function rawOf(edits, w, h) {
  if (edits.dev.crop || !lookById(edits.preset)?.frame) return edits
  if (!raws.has(edits)) {
    const { rect: r, frame: f } = layoutOf(resolve(edits), w, h, 1000)
    raws.set(edits, { ...edits, dev: { ...edits.dev, crop: { ar: 'free', x: r.x / f.w, y: r.y / f.h, w: r.w / f.w, h: r.h / f.h } } })
  }
  return raws.get(edits)
}

// whole: the uncropped frame. onBasic: this phone has no WebGL 2, the older renderer is used.
export function Preview({ history, src, date, raw, whole, zoom, onBasic, onFail }) {
  const box = useRef(null), flat = useRef(null)
  const now = useRef(null), again = useRef(() => {})
  now.current = { raw, whole, zoom, onBasic, onFail }

  useEffect(() => {
    const view = box.current.closest('.ed-view'), stage = view.parentElement, top = flat.current, ctx = top.getContext('2d')
    const w = widthOf(src), h = heightOf(src)
    let engine = null, canvas = null, events = null, raf = 0, timer = 0, room = null, told = false

    const start = () => {
      canvas = document.createElement('canvas')
      engine = createEngine(canvas)
      if (!engine) { now.current.onBasic(); return }
      box.current.prepend(canvas)
      events = new AbortController()
      canvas.addEventListener('webglcontextrestored', ask, { signal: events.signal })
      canvas.addEventListener('webglcontextlost', () => { timer = setTimeout(() => { if (engine.lost) { stop(); start(); ask() } }, LOST_MS) }, { signal: events.signal })
    }
    const stop = () => {
      clearTimeout(timer)
      events?.abort()
      engine?.dispose(true)
      canvas?.remove()
      engine = null
    }
    const ask = () => { raf ||= requestAnimationFrame(draw) }
    again.current = ask

    function draw() {
      raf = 0
      const { raw: r, whole: all, zoom: z } = now.current
      const saved = history.get(), old = !engine || (saved.renderVersion !== DEVELOP_VERSION && !r && !all)
      const edits = r && engine ? rawOf(editable(saved), w, h) : editable(saved)
      let p = resolve(edits, r)
      if (all) p = wholeOf(p)
      // As big as the screen can show, but no sharper than the finished photo
      const { w: a, h: b, natural } = layoutOf(p, w, h, 1000)
      const css = getComputedStyle(stage)
      room ??= [stage.clientWidth - parseFloat(css.paddingLeft) * 2, stage.clientHeight - parseFloat(css.paddingTop) * 2]
      const fit = Math.min(room[0] / a, room[1] / b) * Math.max(a, b) * Math.min(2, window.devicePixelRatio || 1)
      const long = Math.max(64, Math.round(Math.min(fit * z, MOST, Math.max(fit, natural), all || r ? Infinity : p.out)))
      try {
        if (old) {
          const c = r ? plain(src, w, h, a / b, long) : renderCanvas(src, saved, date, long)
          top.width = c.width
          top.height = c.height
          ctx.drawImage(c, 0, 0)
        } else {
          if (!engine.draw(src, edits, { long, raw: r, whole: all, sourceKey: 1, fast: history.dragging() })) {
            if (engine.lost) return // drawn again when it's back
            throw engine.error || new Error('Could not draw')
          }
          const stamp = p.stamp && !r && !all, size = `${canvas.width}x${canvas.height}${stamp}`
          if (top.dataset.size !== size) {
            top.width = canvas.width
            top.height = canvas.height
            if (stamp) drawStamp(ctx, top.width, top.height, date)
          }
          top.dataset.size = size
        }
        if (old) top.dataset.size = ''
        if (canvas) canvas.style.visibility = old ? 'hidden' : ''
        view.style.setProperty('--ar', old ? top.width / top.height : a / b)
        view.dataset.ready = ''
      } catch (e) {
        if (!told) now.current.onFail(e)
        told = true
      }
    }

    start()
    const off = history.subscribe(ask)
    const sizes = new ResizeObserver(() => { room = null; ask() })
    sizes.observe(stage)
    const shown = () => { if (!document.hidden) ask() } // phones may clear it in the background
    document.addEventListener('visibilitychange', shown)
    ask()
    return () => {
      off()
      sizes.disconnect()
      document.removeEventListener('visibilitychange', shown)
      cancelAnimationFrame(raf)
      again.current = () => {}
      stop()
    }
  }, [src]) // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => again.current(), [raw, whole, zoom])

  return <div className="ed-canvas" ref={box} role="img" aria-label={raw ? 'The original photo' : 'The edited photo'}><canvas ref={flat} /></div>
}

// The untouched middle part, for phones without WebGL 2
function plain(src, w, h, ar, long) {
  const c = document.createElement('canvas'), cw = Math.min(w, h * ar), ch = cw / ar
  c.width = Math.round(ar >= 1 ? long : long * ar)
  c.height = Math.round(ar >= 1 ? long / ar : long)
  c.getContext('2d').drawImage(src, (w - cw) / 2, (h - ch) / 2, cw, ch, 0, 0, c.width, c.height)
  return c
}
