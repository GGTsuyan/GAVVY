import { useEffect, useRef, useState } from 'react'

const controls = new WeakMap()

// applyConstraints replaces the prior settings. Keep exposure, zoom, focus and torch together.
export function applyCameraControls(track, patch) {
  if (!track || track.readyState === 'ended') return Promise.resolve()
  let entry = controls.get(track)
  if (!entry) {
    entry = { settings: {}, pending: Promise.resolve(), exposureRequest: 0, zoomRequest: 0 }
    controls.set(track, entry)
  }
  const exposureRequest = 'exposureCompensation' in patch ? ++entry.exposureRequest : null
  const zoomRequest = 'zoom' in patch ? ++entry.zoomRequest : null
  const job = entry.pending.then(async () => {
    if (track.readyState === 'ended') return
    if (exposureRequest !== null && exposureRequest !== entry.exposureRequest) return
    if (zoomRequest !== null && zoomRequest !== entry.zoomRequest) return
    const settings = { ...entry.settings, ...patch }
    const { exposureCompensation, ...advanced } = settings
    const constraints = {
      ...track.getConstraints?.(),
      advanced: Object.entries(advanced).map(([key, value]) => ({ [key]: value })),
    }
    if (exposureCompensation != null) constraints.exposureCompensation = { ideal: exposureCompensation }
    await track.applyConstraints(constraints)
    entry.settings = settings
  })
  entry.pending = job.catch(() => {})
  return job
}

function exposureTarget(track, ev) {
  const range = track?.getCapabilities?.()?.exposureCompensation
  if (!Number.isFinite(range?.min) || !Number.isFinite(range.max) || range.max <= range.min) return null
  const step = range.step > 0 ? range.step : 0
  const value = step ? range.min + Math.round((ev - range.min) / step) * step : ev
  return Math.min(range.max, Math.max(range.min, value))
}

function appliedExposure(track, target) {
  if (target === null) return 0
  const value = track.getSettings?.()?.exposureCompensation
  return Number.isFinite(value) ? value : 0
}

export function useCameraExposure(track, ev) {
  const target = exposureTarget(track, ev)
  const [applied, setApplied] = useState(null)
  const pending = useRef(Promise.resolve())
  useEffect(() => {
    if (target === null) return
    let current = true
    const request = applyCameraControls(track, { exposureCompensation: target })
      .catch(() => {})
      .then(() => { if (current) setApplied({ track, ev: appliedExposure(track, target) }) })
    pending.current = request
    return () => { current = false }
  }, [track, target])

  const hardwareEV = applied?.track === track ? applied.ev : appliedExposure(track, target)
  return {
    digitalEV: ev - hardwareEV,
    exposureLabel: target !== null && applied?.track === track && Math.abs(target - hardwareEV) < 0.05 ? 'Exposure' : 'Brightness',
    async exposureForCapture() {
      await pending.current
      return ev - appliedExposure(track, target)
    },
  }
}

// CSS and the JPEG use the same affine map. Positive values lift toward white without clipping.
export function brightnessCurve(ev) {
  const gain = Math.pow(2, -Math.abs(ev) / 2)
  return { gain, lift: ev > 0 ? 1 - gain : 0 }
}

export function brightnessFilter(ev) {
  if (!ev) return undefined
  const { gain, lift } = brightnessCurve(ev)
  if (!lift) return `brightness(${gain})`
  return `contrast(${gain / (1 + lift)}) brightness(${1 + lift})`
}

export function applyBrightness(ctx, w, h, ev) {
  if (!ev) return
  const { gain, lift } = brightnessCurve(ev)
  const img = ctx.getImageData(0, 0, w, h)
  const data = img.data
  const map = new Uint8ClampedArray(256)
  for (let i = 0; i < map.length; i++) map[i] = i * gain + 255 * lift
  for (let i = 0; i < data.length; i += 4) {
    data[i] = map[data[i]]
    data[i + 1] = map[data[i + 1]]
    data[i + 2] = map[data[i + 2]]
  }
  ctx.putImageData(img, 0, 0)
}
