// Gavvy Cam: a retro camera with built-in looks (4S, digicam, film, flip phone…).
// Opened from the camera button in the top bar.
// - live preview through the chosen look; tap the device (bottom right) to pick one, or swipe the preview
// - hold the picture to see the original; ✦ (bottom left of the picture) picks an effect
// - 1:1 / 4:3 / 16:9; pinch, tap .5 / 1 / 2 or drag over them to zoom
// - tap to focus and set the exposure for that spot, then drag up/down to change it
// - flash, self-timer, light leak, date stamp (all optional)
// - every shot goes to the shared gallery (bottom left), where it can be edited, downloaded or saved to Memories.
//   Both of you see every photo; the gallery can show everyone's or just one person's.
// The camera itself (stream, zoom, exposure, drawing) is lib/liveCamera.js, shared with Locket.
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icon, Photo, useFullLayer, useToast } from './ui'
import { useStore } from '../lib/store'
import { moveLocalShots, uploadShot, useShots } from '../lib/camshots'
import { LookDefs, LookIcon } from './LookIcons'
import { FxCards, FxEdit } from './Effects'
import { CameraMessage, EvReset, EvSlider, FocusBox, ZoomControl, fmtZoom, useCameraTouches, useLiveCamera, zoomStops } from './LiveCamera'
import { NO_FILTER_ID, PRESETS, CATS, RATIOS, withFx, presetById, ratioById, makeLeak, stampText, defaultEdits, blobToCanvas, photoDate } from '../lib/retro'

const CamGallery = lazy(() => import('./CamGallery'))

const load = (k, d) => { try { return localStorage.getItem(k) ?? d } catch { return d } }
const save = (k, v) => { try { localStorage.setItem(k, v) } catch { /* ignore */ } }
const TIMERS = [0, 3, 10]
const SRC_MAX = 2560

// A little buzz: Android vibrates; iPhone (Safari 18+) gives a tick from a hidden switch
function haptic() {
  try { navigator.vibrate?.(20) } catch { /* ignore */ }
  try {
    const l = document.createElement('label')
    const i = document.createElement('input')
    i.type = 'checkbox'
    i.setAttribute('switch', '')
    l.appendChild(i)
    l.style.display = 'none'
    document.body.appendChild(l)
    l.click()
    l.remove()
  } catch { /* ignore */ }
}

export default function RetroCam({ onClose, onHome = onClose }) {
  const toast = useToast()
  const root = useRef(null)
  const view = useRef(null), picture = useRef(null)
  const picker = useRef(null)
  const countRef = useRef(null)

  const [presetId, setPresetId] = useState(() => presetById(load('gavvy-retro-preset', '4s')).id)
  const [ratio, setRatio] = useState(() => ratioById(load('gavvy-retro-ratio', '1:1')).id)
  const [flash, setFlash] = useState(() => load('gavvy-retro-flash', 'off') === 'on')
  const [fx, setFxState] = useState(() => {
    try { const v = localStorage.getItem('gavvy-retro-fx'); if (v) return JSON.parse(v) } catch { /* ignore */ }
    return load('gavvy-retro-leak', 'off') === 'on' ? { id: 'leak' } : null // the old Light leak switch
  })
  const setFx = (v) => { setFxState(v); save('gavvy-retro-fx', JSON.stringify(v)) }
  const [fxOpen, setFxOpen] = useState(false) // the ✦ effect panel
  const [fxEdit, setFxEdit] = useState(null) // { was } while editing the chosen effect
  const [stamp, setStamp] = useState(() => load('gavvy-retro-stamp2', 'off') === 'on')
  const [timer, setTimer] = useState(() => Number(load('gavvy-retro-timer', '0')) || 0)
  const [leak, setLeak] = useState(() => makeLeak()) // new for every photo, like the grain
  const shots = useShots()
  const { add } = useStore()
  const [gallery, setGallery] = useState(null) // null | { edit?: id }
  const [raw, setRaw] = useState(false)
  const [count, setCount] = useState(0)
  const [snap, setSnap] = useState(0)
  const [flashing, setFlashing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [drawer, setDrawer] = useState(false) // the look picker
  const [tab, setTab] = useState('all')
  const [menu, setMenu] = useState(false) // ⋯ more
  const [info, setInfo] = useState(false)
  const [evOpen, setEvOpen] = useState(false)
  const [label, setLabel] = useState(0)

  const preset = presetById(presetId)
  const ar = ratioById(ratio).ar
  const edits = useMemo(() => withFx(defaultEdits({ preset: presetId, ratio, stamp, seed: leak.seed, leak }), fx), [presetId, ratio, stamp, leak, fx])

  // ---- camera ----
  const [cam, { status, facing, torch, focus, wide, light, own }] = useLiveCamera(picture, { facing: load('gavvy-retro-facing', 'environment'), edits, onNotice: (text) => toast(text, 'err') })
  const live = status === 'live', on = live || status === 'switching'
  const stops = useMemo(() => zoomStops(wide), [wide])
  const exposure = own.exposure ? 'Exposure' : 'Brightness'
  useEffect(() => cam.show(edits, raw), [cam, edits, raw])
  useEffect(() => cam.pause(Boolean(gallery)), [cam, gallery])
  useEffect(() => () => clearInterval(countRef.current), [])

  // Back and Escape close what's open on top first
  const closePanels = () => { setDrawer(false); setMenu(false); setEvOpen(false); closeFx(true) }
  useFullLayer(root, () => (drawer || menu || fxOpen || evOpen ? closePanels() : onClose()))

  useCameraTouches(view, cam, {
    onDown: () => {
      if (!drawer && !menu && !fxOpen) return false
      setDrawer(false); setMenu(false); closeFx(true) // a tap on the picture closes the picker
      return true
    },
    onSwipe: (d) => step(d),
    onHold: setRaw, // hold still on the picture = see the original
  })

  // photos from before the gallery was shared: move them in
  useEffect(() => { moveLocalShots(add).then((n) => { if (n) toast(`Moved ${n} photo${n === 1 ? '' : 's'} into the shared gallery`) }) }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // ---- looks ----
  const pick = (id) => {
    setPresetId(id)
    save('gavvy-retro-preset', id)
    setLabel((n) => n + 1)
    setDrawer(false)
  }
  const openDrawer = () => {
    if (drawer) { setDrawer(false); return }
    setTab(preset.cat || 'all')
    setMenu(false)
    setEvOpen(false)
    closeFx(true)
    setDrawer(true)
  }
  const step = (d) => {
    const i = PRESETS.findIndex((p) => p.id === presetId)
    pick(PRESETS[(i + d + PRESETS.length) % PRESETS.length].id)
  }

  // ---- effects ----
  const openFx = () => {
    if (fxOpen) { closeFx(true); return }
    setDrawer(false); setMenu(false); setEvOpen(false); setFxOpen(true)
  }
  // keep = true: whatever is being edited stays (✓ or tapping away)
  const closeFx = (keep) => {
    if (fxEdit && !keep) setFx(fxEdit.was)
    setFxEdit(null)
    setFxOpen(false)
  }
  const pickFx = (v) => { setFx(v); if (v?.id === 'leak') setLeak(makeLeak()) }

  // ---- toggles ----
  const toggle = (setter, key, value) => { setter(value); save(key, value === true ? 'on' : value === false ? 'off' : String(value)) }
  const flip = () => save('gavvy-retro-facing', cam.flip())
  const nextRatio = () => {
    const i = RATIOS.findIndex((r) => r.id === ratio)
    toggle(setRatio, 'gavvy-retro-ratio', RATIOS[(i + 1) % RATIOS.length].id)
  }

  // ---- shooting ----
  async function take() {
    setBusy(true)
    haptic()
    try {
      const shot = await cam.shoot(() => ({ source: cam.grab(), edits: cam.edits }), { flash, onScreenLight: setFlashing })
      if (!shot) return
      setSnap((n) => n + 1)
      setLeak(makeLeak())
      await add('cam', await uploadShot(shot.source, shot.edits, new Date()))
    } catch (e) {
      toast(`Couldn't take the photo: ${e?.message || e}`, 'err')
    } finally { setBusy(false) }
  }

  const latestTake = useRef(null)
  latestTake.current = take // the look may change while the timer runs
  const shutter = () => {
    if (count) { clearInterval(countRef.current); setCount(0); return }
    if (!timer) return take()
    let n = timer
    setCount(n)
    countRef.current = setInterval(() => {
      n -= 1
      if (n > 0) { setCount(n); return }
      clearInterval(countRef.current)
      setCount(0)
      latestTake.current()
    }, 1000)
  }

  // a photo from the library: into the gallery, straight to editing
  const onPick = async (e) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    try {
      const [source, date] = await Promise.all([blobToCanvas(f, SRC_MAX), photoDate(f)])
      const row = await add('cam', await uploadShot(source, defaultEdits({ preset: presetId, ratio, stamp }), date))
      setGallery({ edit: row.id })
    } catch { toast("Couldn't open that photo", 'err') }
  }

  const showStamp = stamp && !raw
  const latest = shots[0]

  const looks = PRESETS.filter((p) => p.id === NO_FILTER_ID || tab === 'all' || p.cat === tab)

  return (
    <div className="rc" data-no-pull ref={root} role="dialog" aria-modal="true" aria-label="Gavvy Cam" tabIndex={-1}>
      <LookDefs />
      <div className="rc-top rc-head">
        <button type="button" className="rc-home" onClick={onHome} aria-label="Home"><Icon name="home" /></button>
        <div className="rc-pill">
          <button type="button" className={flash ? 'on' : ''} onClick={() => toggle(setFlash, 'gavvy-retro-flash', !flash)} aria-label={flash ? 'Flash on' : 'Flash off'} aria-pressed={flash}><Icon name={flash ? 'bolt' : 'bolt-off'} /></button>
          <button type="button" className={timer ? 'on' : ''} onClick={() => toggle(setTimer, 'gavvy-retro-timer', TIMERS[(TIMERS.indexOf(timer) + 1) % TIMERS.length])} aria-label={timer ? `Self-timer ${timer} seconds` : 'Self-timer off'}>
            <Icon name="timer" />{timer > 0 && <b>{timer}</b>}
          </button>
          <button type="button" className="txt" onClick={nextRatio} aria-label={`Shape ${ratio}`}><span>{ratio}</span></button>
          <button type="button" className={menu || stamp ? 'on-dot' : ''} onClick={() => { setMenu((m) => !m); setDrawer(false); closeFx(true) }} aria-label="More" aria-expanded={menu}><Icon name="more" /></button>
        </div>
        {menu && (
          <div className="rc-menu" role="menu">
            <button type="button" role="menuitemcheckbox" aria-checked={stamp} onClick={() => toggle(setStamp, 'gavvy-retro-stamp2', !stamp)}><Icon name="cal" />Date stamp<i className={stamp ? 'on' : ''} /></button>
            <button type="button" role="menuitem" onClick={() => { setMenu(false); setInfo(true) }}><Icon name="info" />Camera info</button>
          </div>
        )}
      </div>

      <div className="rc-stage">
        <div className="rc-screen">
        <div
          className={`rc-view ${status === 'switching' ? 'switching' : ''}`}
          ref={view}
          style={{ '--ar': ar }}
        >
          <div className="cam-live" ref={picture} />
          {showStamp && <span className="rc-stamp">{stampText(new Date())}</span>}
          {snap > 0 && <i key={`s${snap}`} className="rc-snap" aria-hidden="true" />}
          {label > 0 && <span key={`l${label}`} className="rc-name">{preset.name}</span>}
          {count > 0 && <span key={`c${count}`} className="rc-count">{count}</span>}
          {raw && <span className="rc-raw">Original</span>}
          {on && !drawer && (light || own.exposure) && <EvReset cam={cam} className="rc-evreset" name={exposure} />}
          {focus && live && <FocusBox key={focus.k} cam={cam} focus={focus} />}
          <CameraMessage status={status} instead="to filter" />
          {on && !drawer && !fxOpen && (
            <>
              {(light || own.exposure) && <EvSlider cam={cam} className={`rc-evbar ${evOpen ? '' : 'key-only'}`} name={exposure} />}
              <div className="rc-ovl">
                <button type="button" className={`rc-round ${fx ? 'on' : ''}`} onClick={openFx} aria-label="Effects" aria-expanded={fxOpen}><Icon name="spark" /></button>
                <ZoomControl key={facing} cam={cam} stops={stops} />
                <button type="button" className={`rc-round ${evOpen ? 'on' : ''}`} onClick={() => setEvOpen((o) => !o)} aria-label={exposure} aria-expanded={evOpen}><Icon name="leak" /></button>
              </div>
            </>
          )}
          {fxOpen && (
            <div className="rc-drawer rc-fx">
              {fxEdit
                ? <FxEdit fx={fx} onChange={setFx} onCancel={() => { setFx(fxEdit.was); setFxEdit(null) }} onDone={() => setFxEdit(null)} />
                : <>
                    <div className="rc-tabs"><button type="button" className="on" tabIndex={-1}>Effect</button></div>
                    <FxCards fx={fx} onPick={pickFx} onEdit={() => setFxEdit({ was: fx })} />
                  </>}
            </div>
          )}
          {drawer && (
            <div className="rc-drawer">
              <div className="rc-tabs" role="tablist" aria-label="Look categories">
                {CATS.map((c) => <button key={c.id} type="button" role="tab" aria-selected={tab === c.id} className={tab === c.id ? 'on' : ''} onClick={() => setTab(c.id)}>{c.name}</button>)}
              </div>
              <div className="rc-sprocket" aria-hidden="true" />
              <div className="rc-looks" role="listbox" aria-label="Looks">
                {looks.map((p) => (
                  <button key={p.id} type="button" role="option" data-id={p.id} aria-selected={p.id === presetId} className={`rc-look ${p.id === presetId ? 'on' : ''}`} onClick={() => pick(p.id)}>
                    <span className="rc-look-ic"><LookIcon id={p.id} /></span>
                    <span className="rc-look-name">{p.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        </div>
      </div>

      <div className="rc-bar">
        <button type="button" className="rc-last" onClick={() => setGallery({})} aria-label={`Gallery, ${shots.length} photos`}>
          {latest ? <Photo key={latest.id} path={latest.view} thumb eager fallback={<Icon name="photo" />} /> : <Icon name="photo" />}
        </button>
        <button type="button" className={`cam-shutter rc-shutter ${count ? 'counting' : ''}`} onClick={shutter} disabled={!live || busy} aria-label={count ? 'Cancel timer' : 'Take photo'}><span /></button>
        <button type="button" className={`rc-dev ${drawer ? 'on' : ''}`} onClick={openDrawer} aria-label={`Look: ${preset.name}. Change look`} aria-expanded={drawer}><LookIcon id={preset.id} /></button>
      </div>
      <div className="rc-bar rc-bar2">
        <button type="button" className="cam-side" onClick={() => picker.current.click()} aria-label="Filter a photo from your library"><Icon name="img-add" /></button>
        <button type="button" className="rc-lookname" onClick={openDrawer} aria-label={`Change look, now ${preset.name}`}><i />{preset.name}</button>
        <button type="button" className="cam-side" onClick={flip} disabled={status === 'starting'} aria-label="Switch camera"><Icon name="flip" /></button>
      </div>

      <input ref={picker} type="file" accept="image/*" hidden onChange={onPick} />
      {flashing && createPortal(<div className="cam-flash" aria-hidden="true" />, document.body)}
      {info && <CameraInfo cam={cam} torch={torch} onClose={() => setInfo(false)} />}
      {gallery && (
        <Suspense fallback={null}>
          <CamGallery shots={shots} startEdit={gallery.edit} onClose={() => setGallery(null)} onHome={onHome} />
        </Suspense>
      )}
    </div>
  )
}

// What this phone's camera really does, in plain words. Nothing here is sent anywhere.
function CameraInfo({ cam, torch, onClose }) {
  const ref = useRef(null)
  useFullLayer(ref, onClose)
  const [now, setNow] = useState(() => cam.info())
  useEffect(() => { const id = setInterval(() => setNow(cam.info()), 1000); return () => clearInterval(id) }, [cam])
  const { zoom, own } = now
  const crop = zoom.shown / zoom.field
  const rows = [
    ['Lens', now.name || 'Unknown'],
    ['Picture', now.width ? `${now.width} × ${now.height}, ${Math.round(now.fps)} a second` : 'Not on'],
    ['Zoom', `${fmtZoom(zoom.shown)} now: ${fmtZoom(zoom.field)} by the camera${crop > 1.02 ? `, ${fmtZoom(crop)} by cropping` : ''}`],
    ['Zoom range', `${fmtZoom(zoom.min)} to ${fmtZoom(zoom.max)}. ${zoom.range ? `The camera does ${fmtZoom(zoom.min)} to ${fmtZoom(Math.min(zoom.max, zoom.range.max))} itself${now.twoCameras ? ', with a second camera below 1x' : ''}, the rest is cropped.` : `This browser can't zoom the camera${now.twoCameras ? ', so below 1x a second camera is used' : ''}. The rest is cropped.`}`],
    ['Focus', own.focus ? 'Follows your tap.' : 'The phone focuses by itself. This browser has no way to point it.'],
    ['Exposure', own.exposure ? 'By the camera, and finer steps in the picture.' : 'Measured where you tap and changed in the picture itself, so it is in the saved photo too.'],
    ['Light', torch ? 'The real lamp.' : 'The screen lights up instead.'],
  ]
  return (
    <div className="rc-ask" ref={ref} role="dialog" aria-modal="true" aria-labelledby="rc-info-title" tabIndex={-1} onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="rc-ask-card rc-info">
        <h3 id="rc-info-title">Camera info</h3>
        <dl>{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        <button type="button" className="btn ghost sm" onClick={onClose}>Close</button>
      </div>
    </div>
  )
}
