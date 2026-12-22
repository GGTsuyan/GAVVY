// Square in-app camera, like Locket.
// - .5 / 1 / 2 on the back camera, pinch, or drag over the buttons for everything in between
// - flash: the real torch when the camera has one, otherwise a bright screen flash
// - one camera stream is kept while you stay on Locket (Retake reuses it), and turned off when you leave
// - tap to focus and set the brightness for that spot, then drag up/down to brighten or darken
// The photo is saved as you see it, selfies mirrored, like the iPhone Camera app. See lib/liveCamera.js.
import { useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from './ui'
import { CameraMessage, EvReset, EvSlider, FocusBox, ZoomControl, useCameraTouches, useLiveCamera, zoomStops } from './LiveCamera'

const OUT = 2048 // longest side of the saved photo
const PLAIN = { renderVersion: 5, preset: 'none', ratio: '1:1', dev: {} }
const load = (k, d) => { try { return localStorage.getItem(k) || d } catch { return d } }
const save = (k, v) => { try { localStorage.setItem(k, v) } catch { /* ignore */ } }

export default function Camera({ onShot, label = 'Take photo' }) {
  const view = useRef(null), picture = useRef(null)
  const gallery = useRef(null), native = useRef(null)
  const [cam, { status, facing, focus, wide, light, own }] = useLiveCamera(picture, { facing: load('gavvy-cam', 'user'), edits: PLAIN, plain: true, keep: true })
  useCameraTouches(view, cam, { scroll: true })
  const [flash, setFlash] = useState(() => load('gavvy-flash', 'off') === 'on')
  const [flashing, setFlashing] = useState(false)
  const [busy, setBusy] = useState(false)

  const back = facing === 'environment', live = status === 'live'
  const on = live || status === 'switching'
  const exposure = own.exposure ? 'Exposure' : 'Brightness'
  const stops = useMemo(() => (back ? zoomStops(wide) : [1]), [back, wide])
  const toggleFlash = () => { const n = !flash; save('gavvy-flash', n ? 'on' : 'off'); setFlash(n) }

  const shoot = async () => {
    if (busy) return
    setBusy(true)
    let blob = null
    try {
      const picked = await cam.shoot(() => cam.finished(OUT), { flash, onScreenLight: setFlashing })
      if (picked) blob = await new Promise((res) => picked.toBlob(res, 'image/jpeg', 0.92))
    } catch { /* no picture: the button is there to try again */ } finally { setBusy(false) }
    if (blob) onShot(blob)
  }
  const pick = (e) => { const f = e.target.files?.[0]; if (f) onShot(f); e.target.value = '' }

  return (
    <div className="cam">
      <div className={`cam-view ${status === 'switching' ? 'switching' : ''}`} ref={view}>
        <div className="cam-live" ref={picture} />
        {focus && live && <FocusBox key={focus.k} cam={cam} focus={focus} />}
        {on && (light || own.exposure) && <EvReset cam={cam} className="cam-ev" name={exposure} />}
        <button className="cam-native" onClick={() => native.current.click()}><Icon name="camera" />Camera app</button>
        {on && (
          <button className={`cam-flash-btn ${flash ? 'on' : ''}`} onClick={toggleFlash} aria-label={flash ? 'Flash on' : 'Flash off'} aria-pressed={flash}>
            <Icon name={flash ? 'bolt' : 'bolt-off'} />
          </button>
        )}
        {on && <ZoomControl key={facing} cam={cam} stops={stops} quiet={!back} />}
        {on && (light || own.exposure) && <EvSlider cam={cam} className="rc-evbar key-only" name={exposure} />}
        <CameraMessage status={status} instead="" />
      </div>
      <div className="cam-bar">
        <button className="cam-side" onClick={() => gallery.current.click()} aria-label="Pick from photos"><Icon name="photo" /></button>
        <button className="cam-shutter" onClick={shoot} disabled={!live || busy} aria-label={label}><span /></button>
        <button className="cam-side" onClick={() => save('gavvy-cam', cam.flip())} aria-label="Switch camera"><Icon name="flip" /></button>
      </div>
      {/* Opens the phone's own camera app (best quality, real flash and lenses) */}
      <input ref={native} type="file" accept="image/*" capture="environment" hidden onChange={pick} />
      <input ref={gallery} type="file" accept="image/*" hidden onChange={pick} />
      {flashing && createPortal(<div className="cam-flash" aria-hidden="true" />, document.body)}
    </div>
  )
}
