import { useEffect, useRef, useState } from 'react'
import Lenis from 'lenis'

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const KEY = 'motion'

// ---------- the visitor's choice ----------
const listeners = new Set()
export const still = () => document.documentElement.classList.contains('still')
export function setStill(on) {
  document.documentElement.classList.toggle('still', on)
  try { localStorage.setItem(KEY, on ? 'off' : 'on') } catch { /* private mode */ }
  on ? stopSmooth() : startSmooth()
  listeners.forEach((f) => f(on))
}
export function useStill() {
  const [on, set] = useState(false)
  useEffect(() => { set(still()); listeners.add(set); return () => listeners.delete(set) }, [])
  return on
}

// True when nothing should move by itself
export const calm = () => still() || reduced()

// ---------- smooth scrolling ----------
let lenis = null, held = 0
export function startSmooth() {
  // Touch screens already scroll smoothly, and better than any script does
  if (lenis || still() || reduced() || !window.matchMedia('(pointer: fine)').matches) return
  lenis = new Lenis({ autoRaf: true, lerp: 0.12 })
  if (held) lenis.stop()
}
export function stopSmooth() { lenis?.destroy(); lenis = null }
export function jumpToTop() {
  lenis?.scrollTo(0, { immediate: true, force: true })
  scrollTo({ top: 0, behavior: 'instant' })
}
export function hold() {
  held++
  lenis?.stop()
  return () => { held--; if (!held) lenis?.start() }
}
export function goTo(target) {
  const el = typeof target === 'string' ? document.getElementById(target) : target
  if (!el) return
  if (lenis) lenis.scrollTo(el, { duration: 1.3, easing: (t) => 1 - (1 - t) ** 4 })
  else el.scrollIntoView({ behavior: still() || reduced() ? 'auto' : 'smooth' })
}

// ---------- one scroll listener for everything ----------
const watchers = new Set()
let queued = false
const run = () => { queued = false; watchers.forEach((f) => f()) }
const ask = () => { if (!queued) { queued = true; requestAnimationFrame(run) } }
function watch(f) {
  if (!watchers.size) { addEventListener('scroll', ask, { passive: true }); addEventListener('resize', ask) }
  watchers.add(f)
  ask()
  return () => {
    watchers.delete(f)
    if (!watchers.size) { removeEventListener('scroll', ask); removeEventListener('resize', ask) }
  }
}

// Calls fn(progress, element) while the element is on or near the screen.
//   'through'  0 when its top enters at the bottom, 1 when its bottom leaves at the top
//   'pinned'   0 when its top reaches the top, 1 when its bottom reaches the bottom
export function useProgress(ref, fn, mode = 'through') {
  const latest = useRef(fn)
  latest.current = fn
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let near = false
    const io = new IntersectionObserver(([e]) => { near = e.isIntersecting; ask() }, { rootMargin: '25%' })
    io.observe(el)
    const off = watch(() => {
      if (!near) return
      const r = el.getBoundingClientRect(), h = innerHeight
      const p = mode === 'pinned' ? -r.top / Math.max(1, r.height - h) : (h - r.top) / (r.height + h)
      latest.current(Math.min(1, Math.max(0, p)), el)
    })
    return () => { io.disconnect(); off() }
  }, [ref, mode])
}

// True once the element has come into view (stays true), or live with { once: false }
export function useInView(ref, { once = true, margin = '0px 0px -12% 0px' } = {}) {
  const [seen, set] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { set(true); if (once) io.disconnect() } else if (!once) set(false)
    }, { rootMargin: margin })
    io.observe(el)
    return () => io.disconnect()
  }, [ref, once, margin])
  return seen
}

export const useMedia = (query) => {
  const [hit, set] = useState(false)
  useEffect(() => {
    const m = matchMedia(query), f = () => set(m.matches)
    f()
    m.addEventListener('change', f)
    return () => m.removeEventListener('change', f)
  }, [query])
  return hit
}
