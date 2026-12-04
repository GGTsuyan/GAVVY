import { useEffect, useState } from 'react'
import { applyCameraControls } from './cameraExposure'

function hardwareZoom(track) {
  const zoom = track?.getSettings?.()?.zoom
  return Number.isFinite(zoom) && zoom > 0 ? zoom : 1
}

// A supported constraint can still be ignored. Crop only the portion that the track did not apply.
export function useCameraZoom(track, wanted) {
  const range = track?.getCapabilities?.()?.zoom
  const supported = Number.isFinite(range?.min) && Number.isFinite(range.max) && range.min > 0 && range.max > range.min
  const target = supported ? Math.min(range.max, Math.max(range.min, wanted)) : null
  const [applied, setApplied] = useState(null)
  const [failedWide, setFailedWide] = useState(null)

  useEffect(() => {
    if (target === null) return
    let active = true
    const frame = requestAnimationFrame(async () => {
      await applyCameraControls(track, { zoom: target }).catch(() => {})
      if (!active) return
      const actual = hardwareZoom(track)
      setApplied({ track, zoom: actual })
      if (target < 0.95 && actual >= 0.95) setFailedWide(track)
    })
    return () => { active = false; cancelAnimationFrame(frame) }
  }, [track, target])

  const actual = applied?.track === track ? applied.zoom : supported ? hardwareZoom(track) : 1
  return {
    wideMinimum: supported && failedWide !== track && range.min <= 0.6 ? range.min : null,
    wideFailed: failedWide === track && track !== null,
    digital: Math.max(1, wanted / actual),
    cropForCapture: () => Math.max(1, wanted / (supported ? hardwareZoom(track) : 1)),
  }
}
