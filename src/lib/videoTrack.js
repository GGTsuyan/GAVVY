// What the camera screen did to the raw frames while recording: how far they were cropped (zoom) and how much
// light was added. The recording itself stays untouched; playing it back does the same again, frame by frame.
//   [[seconds, crop, stops], ...] and only where something changed
import { get, set } from './develop/model.js'

const round = (v, by) => Math.round(v * by) / by

// frame(at): `at` in seconds on any steady clock, counted from the first one
export function createTrack() {
  const list = []
  let from = null, last = 0
  return {
    list,
    frame(at, crop, ev) {
      from ??= at
      last = Math.max(last, at - from)
      const c = round(Math.max(1, crop), 1e3), e = round(ev, 20) + 0, was = list.at(-1)
      if (!was || was[1] !== c || was[2] !== e) list.push([round(last, 1e3), c, e])
    },
    get seconds() { return last },
  }
}

// Half a frame early: the times in the file are rounded a little differently
const EARLY = 0.012
export function trackAt(track, seconds) {
  if (!track?.length) return { crop: 1, ev: 0 }
  let lo = 0, hi = track.length - 1
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2)
    if (track[mid][0] <= seconds + EARLY) lo = mid; else hi = mid - 1
  }
  return { crop: track[lo][1], ev: track[lo][2] }
}

// The edits with that much light on top of the person's own exposure
export const withLight = (edits, ev) => (ev ? { ...edits, dev: set(edits.dev, 'light.exp', get(edits.dev, 'light.exp') + ev) } : edits)

// The same for one picture after the other: gives the same object back while nothing changes, so the engine
// doesn't have to work everything out again for each of them
export function createLight() {
  let from = null, stops = 0, lit = null
  return (edits, ev) => {
    if (from !== edits || stops !== ev) { from = edits; stops = ev; lit = withLight(edits, ev) }
    return lit
  }
}

export function timeText(seconds) {
  const s = Math.max(0, Math.floor(seconds || 0)), two = (v) => `${v}`.padStart(2, '0')
  return s < 3600 ? `${Math.floor(s / 60)}:${two(s % 60)}` : `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`
}
