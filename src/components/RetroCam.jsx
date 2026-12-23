// Gavvy Cam: a retro camera with built-in looks (4S, digicam, film, flip phone…).
// Opened from the camera button in the top bar.
// - live preview through the chosen look; tap the device (bottom right) to pick one, or swipe the preview
// - hold the picture to see the original; ✦ (bottom left of the picture) picks an effect
// - 1:1 / 4:3 / 16:9; pinch, tap .5 / 1 / 2 or drag over them to zoom
// - tap to focus and set the exposure for that spot, then drag up/down to change it
// - the sliders button: ISO, shutter speed and white balance by hand (lib/cameraManual.js)
// - flash, self-timer, light leak, date stamp (all optional)
// - VIDEO records with sound. The look, shape, zoom and exposure you see are kept next to the untouched recording.
//   Videos stay on this phone (lib/camvideos.js), unless you share one from the gallery.
// - every photo goes to the shared gallery (bottom left), where it can be edited, downloaded or saved to Memories.
//   Both of you see every photo; the gallery can show everyone's or just one person's.
// The camera itself (stream, zoom, exposure, drawing) is lib/liveCamera.js, shared with Locket.
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icon, Photo, useFullLayer, useToast } from './ui'
import { useStore } from '../lib/store'
import { moveLocalShots, uploadShot, useShots } from '../lib/camshots'
import { freeSpace, importVideo, isVideo, tidyVideos, useVideos } from '../lib/camvideos'
import { LOW_SPACE, canRecord, dropUnsaved, startRecording, unsavedVideo } from '../lib/videoRecorder'
import { timeText } from '../lib/videoTrack'
import { BlobImage } from './VideoStage'
import { LookDefs, LookIcon } from './LookIcons'
import { FxCards, FxEdit } from './Effects'
import { CamSettings, manualText } from './CamSettings'
import { AUTO, isAuto, timeLabel } from '../lib/cameraManual'
import { CameraMessage, EvReset, EvSlider, FocusBox, ZoomControl, fmtZoom, useCameraTouches, useLiveCamera, zoomStops } from './LiveCamera'
import { NO_FILTER_ID, PRESETS, CATS, RATIOS, withFx, presetById, ratioById, makeLeak, stampText, defaultEdits, blobToCanvas, photoDate, saveToPhone } from '../lib/retro'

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
  const { add, meSlot } = useStore()
  const videos = useVideos(meSlot)
  const [gallery, setGallery] = useState(null) // null | { edit?: id, open?: id }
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
  const [manual, setManual] = useState(AUTO) // ISO, shutter and white balance; back to auto every time the camera is opened
  const [dials, setDials] = useState(false)
  const [label, setLabel] = useState(0)
  const rec = useRef(null) // the recording going on
  const space = useRef(Infinity)
  const [adding, setAdding] = useState(null) // how much of a picked video is saved, 0..1
  const [unsaved, setUnsaved] = useState(unsavedVideo)

  const preset = presetById(presetId)
  const ar = ratioById(ratio).ar
  const base = useMemo(() => withFx(defaultEdits({ preset: presetId, ratio, stamp, seed: leak.seed, leak }), fx), [presetId, ratio, stamp, leak, fx])

  // ---- camera ----
  const [cam, { status, facing, mode, sound, recording, torch, focus, wide, light, own, manual: byHand }] = useLiveCamera(picture, { facing: load('gavvy-retro-facing', 'environment'), edits: base, onNotice: (text) => toast(text, 'err') })
  // The part of ISO and white balance the camera can't do itself is done in the picture, so it's saved with it
  const { gain, temp, exposing } = byHand
  // A photo has its slow shutter in it; a video is recorded sharp and gets it when it's played and saved
  const open = mode === 'video' ? byHand.shutter : 0
  const edits = useMemo(() => (gain || temp || open ? { ...base, cam: { gain, wb: temp, ...(open && { time: open }) } } : base), [base, gain, temp, open])
  useEffect(() => cam.setManual(manual), [cam, manual])
  const video = mode === 'video', live = status === 'live', on = live || status === 'switching'
  const stops = useMemo(() => zoomStops(wide), [wide])
  const exposure = own.exposure ? 'Exposure' : 'Brightness'
  useEffect(() => cam.show(edits, raw), [cam, edits, raw])
  useEffect(() => cam.pause(Boolean(gallery)), [cam, gallery])
  useEffect(() => () => clearInterval(countRef.current), [])

  // Back and Escape close what's open on top first
  const closePanels = () => { setDrawer(false); setMenu(false); setEvOpen(false); setDials(false); closeFx(true) }
  useFullLayer(root, () => { if (recording) rec.current?.stop(); else if (drawer || menu || fxOpen || evOpen || dials) closePanels(); else onClose() })

  useCameraTouches(view, cam, {
    onDown: () => {
      if (exposing) return true
      if (!drawer && !menu && !fxOpen && !dials) return false
      setDrawer(false); setMenu(false); setDials(false); closeFx(true) // a tap on the picture closes the picker
      return true
    },
    onSwipe: (d) => { if (!recording) step(d) },
    onHold: setRaw, // hold still on the picture = see the original
  })

  // Everything in Gavvy Cam is inside this layer. A touch that starts at the left edge is ours, so the phone doesn't take it
  // for its own swipe back either. Not on buttons and fields: those would stop working.
  useEffect(() => {
    const el = root.current
    const edge = (e) => { if (e.cancelable && e.touches[0].clientX <= 20 && !e.target.closest('button, a, label, input, textarea, select')) e.preventDefault() }
    el.addEventListener('touchstart', edge, { passive: false })
    return () => el.removeEventListener('touchstart', edge)
  }, [])

  // photos from before the gallery was shared: move them in
  useEffect(() => { moveLocalShots(add).then((n) => { if (n) toast(`Moved ${n} photo${n === 1 ? '' : 's'} into the shared gallery`) }) }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // recordings that were cut short
  useEffect(() => { tidyVideos() }, [])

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
    closePanels()
    setDrawer(true)
  }
  const step = (d) => {
    const i = PRESETS.findIndex((p) => p.id === presetId)
    pick(PRESETS[(i + d + PRESETS.length) % PRESETS.length].id)
  }

  // ---- effects ----
  const openFx = () => {
    if (fxOpen) { closeFx(true); return }
    closePanels(); setFxOpen(true)
  }
  const openDials = () => {
    if (dials) { setDials(false); return }
    closePanels(); setDials(true)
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
      const shot = await cam.shoot(async () => {
        const made = cam.edits, slow = await cam.expose()
        return slow === null ? null : { source: slow || cam.grab(), edits: made }
      }, { flash, onScreenLight: setFlashing })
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

  // ---- video ----
  // The look, shape and effects can't change while recording: the whole video has the ones it started with
  const setMode = (m) => {
    if (m === mode) return
    if (m === 'video' && !canRecord()) { toast('This browser can’t record videos', 'err'); return }
    clearInterval(countRef.current)
    setCount(0)
    cam.setMode(m)
    if (m === 'video') freeSpace().then((v) => { space.current = v })
  }
  const noSound = video && live && !sound
  useEffect(() => { if (noSound) toast('No sound: the microphone is blocked', 'err') }, [noSound, toast])
  // Nothing may be waited for in here, see startRecording
  const film = () => {
    if (rec.current) { rec.current.stop(); return }
    if (space.current < LOW_SPACE) { toast('This phone is too full to record a video. Free up some space first', 'err'); return }
    try { rec.current = startRecording(cam, { by: meSlot, edits, onEnd }) } catch (e) { toast(`Couldn't start recording: ${e?.message || e}`, 'err'); return }
    haptic()
    closePanels()
  }
  // Also called when the camera was closed meanwhile
  const onEnd = ({ why, error }) => {
    rec.current = null
    setLeak(makeLeak())
    setUnsaved(unsavedVideo())
    freeSpace().then((v) => { space.current = v })
    if (error?.empty) toast('That was too short to save', 'err')
    else if (error) toast('The video couldn’t be kept. Open Gavvy Cam to save it to your phone', 'err')
    else if (why === 'full') toast('This phone is almost full, so the recording stopped. It’s saved')
    else if (why === 'interrupted') toast('The recording stopped. It’s saved')
  }
  const lamp = video && recording && flash && torch
  useEffect(() => { if (lamp) { cam.setTorch(true); return () => cam.setTorch(false) } }, [cam, lamp])

  // a photo from the library: into the gallery, straight to editing. A video stays on this phone.
  const onPick = async (e) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    if (isVideo(f)) {
      setAdding(0)
      try {
        const { id } = await importVideo(f, { by: meSlot, edits: defaultEdits({ preset: presetId, stamp }), onProgress: setAdding })
        setGallery({ open: id })
      } catch (e) { toast(e.message, 'err') } finally { setAdding(null) }
      return
    }
    try {
      const [source, date] = await Promise.all([blobToCanvas(f, SRC_MAX), photoDate(f)])
      const row = await add('cam', await uploadShot(source, defaultEdits({ preset: presetId, ratio, stamp }), date))
      setGallery({ edit: row.id })
    } catch { toast("Couldn't open that photo", 'err') }
  }

  const showStamp = stamp && !raw
  const latest = shots[0], latestVideo = videos[0]
  const videoLast = latestVideo && !(latest?.at > latestVideo.at)
  const inGallery = `Gallery, ${shots.length} photo${shots.length === 1 ? '' : 's'}${videos.length ? ` and ${videos.length} video${videos.length === 1 ? '' : 's'}` : ''}`

  const looks = PRESETS.filter((p) => p.id === NO_FILTER_ID || tab === 'all' || p.cat === tab)

  return (
    <div className={`rc rc-cam ${recording ? 'filming' : ''} ${exposing ? 'exposing' : ''}`} data-no-pull ref={root} role="dialog" aria-modal="true" aria-label="Gavvy Cam" tabIndex={-1}>
      <LookDefs />
      <div className="rc-top rc-head">
        <button type="button" className="rc-home" onClick={onHome} aria-label="Home"><Icon name="home" /></button>
        {recording && <RecTime rec={rec} />}
        <div className="rc-pill">
          <button type="button" className={flash ? 'on' : ''} onClick={() => toggle(setFlash, 'gavvy-retro-flash', !flash)} disabled={video && !torch} aria-label={video && !torch ? 'No light on this camera' : flash ? 'Flash on' : 'Flash off'} aria-pressed={flash}><Icon name={flash && !(video && !torch) ? 'bolt' : 'bolt-off'} /></button>
          <button type="button" className={`rc-idle ${timer && !video ? 'on' : ''}`} onClick={() => toggle(setTimer, 'gavvy-retro-timer', TIMERS[(TIMERS.indexOf(timer) + 1) % TIMERS.length])} disabled={video} aria-label={video ? 'The self-timer is for photos' : timer ? `Self-timer ${timer} seconds` : 'Self-timer off'}>
            <Icon name="timer" />{timer > 0 && !video && <b>{timer}</b>}
          </button>
          <button type="button" className="rc-idle txt" onClick={nextRatio} aria-label={`Shape ${ratio}`}><span>{ratio}</span></button>
          <button type="button" className={`rc-idle ${dials ? 'on' : ''} ${isAuto(manual) ? '' : 'on-dot'}`} onClick={openDials} disabled={!light} aria-label={`ISO, shutter and white balance${isAuto(manual) ? '' : `: ${manualText(manual)}`}`} aria-expanded={dials}><Icon name="sliders" /></button>
          <button type="button" className={`rc-idle ${menu || stamp ? 'on-dot' : ''}`} onClick={() => { setMenu((m) => !m); setDrawer(false); setDials(false); closeFx(true) }} aria-label="More" aria-expanded={menu}><Icon name="more" /></button>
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
        <div className={`rc-view ${status === 'switching' ? 'switching' : ''}`} ref={view} style={{ '--ar': ar }}>
          <div className="cam-live" ref={picture} />
          {showStamp && <span className="rc-stamp">{stampText(new Date())}</span>}
          {snap > 0 && <i key={`s${snap}`} className="rc-snap" aria-hidden="true" />}
          {label > 0 && <span key={`l${label}`} className="rc-name">{preset.name}</span>}
          {count > 0 && <span key={`c${count}`} className="rc-count">{count}</span>}
          {raw && <span className="rc-raw">Original</span>}
          <div className="rc-set">
            {on && !drawer && (light || own.exposure) && <EvReset cam={cam} className="rc-evreset" name={exposure} />}
            {on && !drawer && !dials && !isAuto(manual) && <button type="button" className="rc-chip rc-idle" onClick={openDials} aria-label={`Set by hand: ${manualText(manual)}. Change`}>{manualText(manual)}</button>}
          </div>
          {exposing > 0 && <span className="rc-hold" role="status"><b>Hold still</b><i style={{ animationDuration: `${exposing}s` }} />{timeLabel(exposing)}</span>}
          {dials && <CamSettings now={byHand} value={manual} onChange={setManual} />}
          {focus && live && <FocusBox key={focus.k} cam={cam} focus={focus} />}
          <CameraMessage status={status} instead="to filter" />
          {on && !drawer && !fxOpen && !dials && (
            <>
              {(light || own.exposure) && <EvSlider cam={cam} className={`rc-evbar ${evOpen ? '' : 'key-only'}`} name={exposure} />}
              <div className="rc-ovl">
                <button type="button" className={`rc-round rc-fxbtn rc-idle ${fx ? 'on' : ''}`} onClick={openFx} aria-label="Effects" aria-expanded={fxOpen}><Icon name="spark" /></button>
                <ZoomControl key={facing} cam={cam} stops={stops} />
                <button type="button" className={`rc-round rc-evbtn ${evOpen ? 'on' : ''}`} onClick={() => setEvOpen((o) => !o)} disabled={!(light || own.exposure)} aria-label={exposure} aria-expanded={evOpen}><Icon name="leak" /></button>
              </div>
            </>
          )}
          {noSound && <span className="rc-mute"><Icon name="mic-off" />No sound</span>}
          {adding !== null && <span className="rc-adding" role="status">Adding video {Math.round(adding * 100)}%</span>}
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

      <div className="rc-deck">
        <div className="ed-tabs rc-modes rc-idle" role="group" aria-label="Camera mode">
          {['photo', 'video'].map((m) => <button key={m} type="button" className={m === mode ? 'on' : ''} aria-pressed={m === mode} onClick={() => setMode(m)} disabled={busy}>{m}</button>)}
        </div>
        <div className="rc-bar">
          <button type="button" className="rc-last rc-idle" onClick={() => setGallery({})} aria-label={inGallery}>
            {videoLast ? (latestVideo.poster ? <BlobImage key={latestVideo.id} blob={latestVideo.poster} /> : <Icon name="play" />)
              : latest ? <Photo key={latest.id} path={latest.view} thumb eager fallback={<Icon name="photo" />} /> : <Icon name="photo" />}
          </button>
          <button type="button" className={`cam-shutter rc-shutter ${mode} ${count ? 'counting' : ''}`} onClick={video ? film : shutter} disabled={!recording && (!live || busy)}
            aria-label={recording ? 'Stop recording' : video ? 'Record' : count ? 'Cancel timer' : 'Take photo'}><span /></button>
          <button type="button" className={`rc-dev rc-idle ${drawer ? 'on' : ''}`} onClick={openDrawer} aria-label={`Look: ${preset.name}. Change look`} aria-expanded={drawer}><LookIcon id={preset.id} /></button>
        </div>
        <div className="rc-bar rc-bar2 rc-idle">
          <button type="button" className="cam-side" onClick={() => picker.current.click()} disabled={adding !== null} aria-label="Add a photo or video from your library"><Icon name="img-add" /></button>
          <button type="button" className="rc-lookname" onClick={openDrawer} aria-label={`Change look, now ${preset.name}`}><i />{preset.name}</button>
          <button type="button" className="cam-side rc-flip" onClick={flip} disabled={status === 'starting'} aria-label="Switch camera"><Icon name="flip" /></button>
        </div>
      </div>
      <span className="cam-hidden" role="status">{recording ? 'Recording' : ''}</span>

      <input ref={picker} type="file" accept="image/*,video/*" hidden onChange={onPick} />
      {flashing && createPortal(<div className="cam-flash" aria-hidden="true" />, document.body)}
      {info && <CameraInfo cam={cam} torch={torch} onClose={() => setInfo(false)} />}
      {unsaved && !recording && <Unsaved video={unsaved} onClose={() => setUnsaved(null)} />}
      {gallery && (
        <Suspense fallback={null}>
          <CamGallery shots={shots} videos={videos} startEdit={gallery.edit} startOpen={gallery.open} onClose={() => setGallery(null)} onHome={onHome} />
        </Suspense>
      )}
    </div>
  )
}

// How long it has been recording. Writes to the page itself, so the camera isn't drawn again for it.
function RecTime({ rec }) {
  const text = useRef(null)
  useEffect(() => {
    const show = () => { if (rec.current) text.current.textContent = timeText(rec.current.seconds) }
    show()
    const id = setInterval(show, 200)
    return () => clearInterval(id)
  }, [rec])
  return <span className="rc-time" role="timer" aria-label="Recording time"><i /><span ref={text}>0:00</span></span>
}

// The recording didn't fit on the phone: don't lose it
function Unsaved({ video, onClose }) {
  const ref = useRef(null)
  const toast = useToast()
  useFullLayer(ref, onClose)
  const save = async () => {
    try {
      await saveToPhone(video.blob, new Date(video.date))
      dropUnsaved()
      onClose()
    } catch (e) { if (e?.name !== 'AbortError') toast(e?.name === 'NotAllowedError' ? 'Tap Save to phone again' : `Couldn't save: ${e?.message || e}`, 'err') }
  }
  return (
    <div className="rc-ask" ref={ref} role="dialog" aria-modal="true" aria-labelledby="rc-unsaved-title" tabIndex={-1}>
      <div className="rc-ask-card">
        <h3 id="rc-unsaved-title">Video not kept</h3>
        <p>{video.why}. Save the video to your phone now, or it will be gone when the app closes.</p>
        <div className="rc-ask-row">
          <button type="button" className="btn danger sm" onClick={() => { if (window.confirm('Delete this video?')) { dropUnsaved(); onClose() } }}>Delete</button>
          <button type="button" className="btn sm" onClick={save}>Save to phone</button>
        </div>
      </div>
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
    ['Exposure', own.exposure ? 'By the camera, and finer steps in the picture.' : 'Measured where you tap and changed in the picture itself, so it is in the saved photo or video too.'],
    ['ISO', now.hw?.iso ? 'Set in the camera itself.' : 'Your browser can’t set the camera’s own ISO. The picture is brightened or darkened instead, with grain to match. 200 is what the phone chose.'],
    ['Shutter', now.hw?.time ? 'Fast speeds are set in the camera itself. 1/15 and slower add up its pictures.' : now.slow ? '1/15 and slower: real camera pictures are added up for that long. Faster can’t be set in a browser on this phone. In a video every picture is blurred that way.' : 'Can’t be changed on this phone.'],
    ['White balance', now.hw?.wb ? 'Set in the camera itself, the rest in the picture.' : 'Changed in the picture. 5500 K is how the phone sees it.'],
    ...(now.mode === 'video' ? [['Sound', now.sound ? 'Recorded by the microphone.' : 'The microphone is blocked.']] : []),
    ['Light', now.mode === 'video' ? (torch ? 'The real lamp, while recording.' : 'None on this camera.') : torch ? 'The real lamp.' : 'The screen lights up instead.'],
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
