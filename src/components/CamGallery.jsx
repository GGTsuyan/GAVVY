// Gavvy Cam gallery: every photo either of you took with Gavvy Cam, shared between both phones.
// Show everyone's, or just Gab's or Avi's. Each photo keeps its original shot, so its look can be changed any time:
// Edit (see components/editor),
// Download (share sheet → Save Image puts it in Photos), or Save to Memories (opens the memory form first).
// Your own videos are in between, but they're only on this phone (lib/camvideos.js) until you share one (VideoShare.jsx):
// then the other person sees a copy, and you keep seeing your own.
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Icon, Photo, useFullLayer, useToast } from './ui'
import { VideoExport } from './VideoExport'
import { VideoShare } from './VideoShare'
import { BlobImage, VideoControls, VideoPicture, useVideoPlayer } from './VideoStage'
import { useStore } from '../lib/store'
import { memoriesWith } from '../lib/album'
import { useCamTalk } from '../lib/camtalk'
import { CamTalk } from './Replies'
import { sameEdits } from '../lib/camshare'
import { removeVideo, sizeText } from '../lib/camvideos'
import { sourceOf, useSharedVideos } from '../lib/camshots'
import { toISO, fmt } from '../lib/dates'
import { layoutOf } from '../lib/develop/geometry'
import { DEVELOP_VERSION, get, resolve } from '../lib/develop/model'
import { presetById, renderCanvas, renderFinal, saveToPhone } from '../lib/retro'
import { photoUrl } from '../lib/photos'
import { isCloud } from '../lib/supabase'
import { timeText } from '../lib/videoTrack'

const PhotoEditor = lazy(() => import('./editor/PhotoEditor'))
const VideoEditor = lazy(() => import('./editor/VideoEditor'))
const MemoryEditor = lazy(() => import('../pages/Memories').then((m) => ({ default: m.Editor })))
const SHAPE_NAMES = { orig: 'Full frame', free: 'Cropped' }
const shapeText = (edits) => { const { ar } = get(edits.dev, 'crop'); return ar ? SHAPE_NAMES[ar] || ar : edits.ratio }
const sizesOf = (edits, src) => {
  if (edits.renderVersion !== DEVELOP_VERSION) return null
  const p = resolve(edits), full = layoutOf(p, src.width, src.height, 1000).natural
  return full > p.out * 1.1 ? { own: p.out, full } : null
}
const editsKey = (shot) => JSON.stringify(shot.edits)
const WHO_KEY = 'gavvy-cam-who'

export default function CamGallery({ shots, videos, startEdit, startOpen, onClose, onHome }) {
  const root = useRef(null)
  useFullLayer(root, onClose)
  const { nameOf, partner } = useStore()
  const shared = useSharedVideos()
  const talkOf = useCamTalk()
  const [open, setOpen] = useState(startEdit || startOpen || null)
  const [editing, setEditing] = useState(startEdit || null)
  // The editor and a new video open right after the gallery, never together with it: Escape and back close the last one that opened
  const [up, setUp] = useState(false)
  useEffect(() => setUp(true), [])
  const [who, setWho] = useState(() => { try { return localStorage.getItem(WHO_KEY) || 'all' } catch { return 'all' } })
  const pickWho = (w) => { setWho(w); try { localStorage.setItem(WHO_KEY, w) } catch { /* ignore */ } }
  const copyOf = (v) => shared.find((s) => s.local === v.id)
  const everything = useMemo(() => [...shots, ...videos, ...shared.filter((s) => !videos.some((v) => v.id === s.local))].sort((a, b) => b.at - a.at), [shots, videos, shared])
  const shown = who === 'all' ? everything : everything.filter((s) => s.by === who)
  const shot = shots.find((s) => s.id === open), video = videos.find((v) => v.id === open), theirs = shared.find((s) => s.id === open)
  // The other person may delete the photo while it's being edited: the edit stays on screen
  const last = useRef(null)
  if (shot) last.current = shot
  const from = useRef(0) // where the video was when its editor opened
  const edited = editing && last.current?.id === editing ? last.current : null
  const WHO = [{ id: 'all', name: 'All' }, { id: '1', name: nameOf('1') }, { id: '2', name: nameOf('2') }]

  return (
    <div className="rc rc-gal" ref={root} role="dialog" aria-modal="true" aria-label="Gallery" tabIndex={-1}>
      <div className="rc-top">
        <div className="rc-side"><button type="button" className="icon-btn" onClick={onClose} aria-label="Back to camera"><Icon name="left" /></button></div>
        <div className="rc-title">Gallery <span>{shown.length}</span></div>
        <div className="rc-side end"><button type="button" className="icon-btn" onClick={onHome} aria-label="Home"><Icon name="home" /></button></div>
      </div>
      <div className="rc-chips rc-who" role="group" aria-label="Who took it">
        {WHO.map((w) => (
          <button key={w.id} type="button" className={`chip ${who === w.id ? 'on' : ''}`} aria-pressed={who === w.id} onClick={() => pickWho(w.id)}>
            {w.id !== 'all' && <i className={`rc-dot p${w.id}`} />}{w.name}
          </button>
        ))}
      </div>
      {shown.length ? (
        <div className="rc-grid">
          {shown.map((s) => {
            const talk = talkOf(s.track ? copyOf(s)?.id : s.id)
            return (
            <button key={s.id} type="button" onClick={() => setOpen(s.id)} aria-label={`${s.track ? `Video, ${timeText(s.dur)}, ${copyOf(s) ? `shared with ${partner}` : 'only on this phone'},` : s.video ? `Video, ${timeText(s.dur)},` : 'Photo'} by ${nameOf(s.by)} from ${fmt(toISO(new Date(s.date)))}${talk ? `, ${talk.text}` : ''}`}>
              {s.track ? <VideoTile video={s} mark={copyOf(s) ? 'share' : 'phone'} /> : s.video ? <VideoTile video={s} /> : <Photo path={s.view} thumb />}
              {who === 'all' && <i className={`rc-dot rc-by p${s.by}`} aria-hidden="true" />}
              {talk && <span className={`rc-talk ${talk.isNew ? 'new' : ''}`} aria-hidden="true">{talk.emoji}{talk.replies > 0 && <><Icon name="chat" />{talk.replies}</>}</span>}
            </button>
            )
          })}
        </div>
      ) : (
        <div className="rc-empty">{who === 'all' ? 'Photos either of you take with Gavvy Cam show up here.' : `Nothing from ${nameOf(who)} yet.`}</div>
      )}
      {shot && !editing && <Viewer shot={shot} onEdit={() => setEditing(shot.id)} onClose={() => setOpen(null)} onHome={onHome} />}
      {up && video && !editing && <VideoViewer key={video.id} video={video} shared={copyOf(video)} onEdit={(at) => { from.current = at; setEditing(video.id) }} onClose={() => setOpen(null)} onHome={onHome} />}
      {up && theirs && <SharedViewer key={theirs.video} video={theirs} onClose={() => setOpen(null)} onHome={onHome} />}
      {up && video && editing && (
        <Suspense fallback={null}>
          <VideoEditor key={editing} video={video} start={from.current} onHome={onHome} onClose={() => setEditing(null)} />
        </Suspense>
      )}
      {up && edited && (
        <Suspense fallback={null}>
          <PhotoEditor key={editing} shot={edited} gone={!shot} onHome={onHome} onClose={() => setEditing(null)} />
        </Suspense>
      )}
    </div>
  )
}

function Viewer({ shot, onEdit, onClose, onHome }) {
  const root = useRef(null)
  useFullLayer(root, onClose)
  const toast = useToast()
  const { remove, nameOf } = useStore()
  const [url, setUrl] = useState(null)
  const [ar, setAr] = useState(null)
  const [sizes, setSizes] = useState(null) // { own, full }: longest sides, when the photo can be saved bigger than its look does
  const [full, setFull] = useState(false)
  const [busy, setBusy] = useState('')
  const [memFile, setMemFile] = useState(null) // the finished photo, while the memory form is open
  const date = new Date(shot.date)

  useEffect(() => {
    let alive = true, u = null
    setUrl(null)
    ;(async () => {
      try {
        const src = await sourceOf(shot)
        const c = renderCanvas(src, shot.edits, date, 1600)
        const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9))
        if (alive && b) { u = URL.createObjectURL(b); setAr(c.width / c.height); setSizes(sizesOf(shot.edits, src)); setUrl(u) }
      } catch { if (alive) toast("Couldn't open this photo", 'err') }
    })()
    return () => { alive = false; if (u) URL.revokeObjectURL(u) }
  }, [shot.photo, editsKey(shot)]) // eslint-disable-line react-hooks/exhaustive-deps

  const finalBlob = async () => renderFinal(await sourceOf(shot), shot.edits, date, { full: full && Boolean(sizes) })

  const download = async () => {
    setBusy('dl')
    try {
      const how = await saveToPhone(await finalBlob(), date)
      toast(how === 'shared' ? 'Saved' : 'Downloaded')
    } catch (e) {
      if (e?.name !== 'AbortError') toast(e?.name === 'NotAllowedError' ? 'Tap Download again' : `Couldn't save: ${e?.message || e}`, 'err')
    } finally { setBusy('') }
  }

  // the finished photo goes into the memory form, so a title, story, place and category can be added first
  const toMemories = async () => {
    setBusy('mem')
    try {
      const blob = await finalBlob()
      setMemFile(new File([blob], 'gavvy-cam.jpg', { type: 'image/jpeg' }))
    } catch (e) {
      toast(`Couldn't prepare the photo: ${e?.message || e}`, 'err')
    } finally { setBusy('') }
  }

  // goes to Recently deleted for 30 days, like everything else
  const del = () => {
    if (!window.confirm('Delete this photo for both of you? It stays in Recently deleted for 30 days.')) return
    remove(shot.id)
    onClose()
  }

  return (
    <div className="rc rc-viewer" ref={root} role="dialog" aria-modal="true" aria-label="Photo" tabIndex={-1}>
      <div className="rc-top">
        <div className="rc-side"><button type="button" className="icon-btn" onClick={onClose} aria-label="Back to gallery"><Icon name="left" /></button></div>
        <div className="rc-title">{fmt(toISO(date))}<span>by {nameOf(shot.by)} · {presetById(shot.edits.preset).name} · {shapeText(shot.edits)}</span></div>
        <div className="rc-side end">
          <button type="button" className="icon-btn" onClick={onHome} aria-label="Home"><Icon name="home" /></button>
          <button type="button" className="icon-btn" onClick={del} aria-label="Delete photo"><Icon name="trash" /></button>
        </div>
      </div>
      <div className="rc-stage">
        {url
          ? <img className="rc-photo" src={url} alt="" style={{ '--ar': ar }} />
          : <Photo path={shot.view} thumb eager className="rc-photo" />}
      </div>
      {sizes && (
        <button type="button" role="switch" aria-checked={full} className="rc-full" onClick={() => setFull(!full)}>Full size<span>{full ? sizes.full : sizes.own} px</span><i className={full ? 'on' : ''} /></button>
      )}
      <CamTalk id={shot.id} />
      <div className="rc-actions">
        <button type="button" onClick={onEdit}><Icon name="edit" />Edit</button>
        <button type="button" onClick={download} disabled={!!busy}><Icon name="download" />{busy === 'dl' ? 'Saving…' : 'Download'}</button>
        <button type="button" onClick={toMemories} disabled={!!busy}><Icon name="heart" />{busy === 'mem' ? 'Opening…' : 'Memories'}</button>
      </div>
      {memFile && (
        <Suspense fallback={null}>
          <MemoryEditor file={memFile} initial={{ date: toISO(date), emoji: '📷' }} onClose={() => setMemFile(null)} />
        </Suspense>
      )}
    </div>
  )
}

const VideoTile = ({ video, mark }) => (
  <>
    {video.view ? <Photo path={video.view} thumb /> : video.poster ? <BlobImage blob={video.poster} /> : <div />}
    {mark && <span className="rc-tile-mark" aria-hidden="true"><Icon name={mark} /></span>}
    <span className="rc-tile-time" aria-hidden="true"><Icon name="play" />{timeText(video.dur)}</span>
  </>
)

// 'the memory “Beach”', when this shared video is also in an album
function useInMemories(video) {
  const memories = useStore().list('memory')
  return useMemo(() => {
    const has = video ? memoriesWith(memories, video) : []
    return has.length > 1 ? `${has.length} memories` : has.length ? `the memory “${has[0].data.title}”` : ''
  }, [memories, video])
}

// shared: its copy in the shared gallery, if there is one
function VideoViewer({ video, shared, onEdit, onClose, onHome }) {
  const root = useRef(null), box = useRef(null)
  useFullLayer(root, onClose)
  const toast = useToast()
  const { partner, remove } = useStore()
  const date = new Date(video.date)
  const [player, state] = useVideoPlayer(box, video, { onFail: (e) => toast(`Couldn't open this video: ${e?.message || e}`, 'err') })
  const [busy, setBusy] = useState(false)
  const [making, setMaking] = useState(false) // the video with its look
  const [sharing, setSharing] = useState(false)
  const kept = useInMemories(shared?.video)
  const edited = shared && !sameEdits(shared.edits, video.edits)

  const save = async () => {
    setBusy(true)
    try {
      const how = await saveToPhone(player.file, date)
      toast(how === 'shared' ? 'Saved' : 'Downloaded')
    } catch (e) {
      if (e?.name !== 'AbortError') toast(e?.name === 'NotAllowedError' ? 'Tap Save original again' : `Couldn't save: ${e?.message || e}`, 'err')
    } finally { setBusy(false) }
  }
  const del = async () => {
    if (!window.confirm(shared
      ? `Delete this video from your phone? It can’t be put back. The copy you shared with ${partner} stays in the gallery for both of you.`
      : 'Delete this video? It’s only on this phone, so it can’t be put back.')) return
    try { await removeVideo(video.id); onClose() } catch (e) { toast(`Couldn't delete it: ${e?.message || e}`, 'err') }
  }
  // Its copy goes to Recently deleted, like everything else
  const unshare = () => {
    if (window.confirm(`Stop sharing this video? ${kept ? `It leaves the gallery, but ${partner} can still see it in ${kept}.` : `${partner} won’t see it anymore.`} Yours stays on this phone.`)) remove(shared.id)
  }

  return (
    <div className="rc rc-viewer vid-viewer" ref={root} role="dialog" aria-modal="true" aria-label="Video" tabIndex={-1}>
      <div className="rc-top">
        <div className="rc-side"><button type="button" className="icon-btn" onClick={onClose} aria-label="Back to gallery"><Icon name="left" /></button></div>
        <div className="rc-title">{fmt(toISO(date))}<span>{presetById(video.edits.preset).name} · {shapeText(video.edits)}</span></div>
        <div className="rc-side end">
          <button type="button" className="icon-btn" onClick={onHome} aria-label="Home"><Icon name="home" /></button>
          <button type="button" className="icon-btn" onClick={del} aria-label="Delete video"><Icon name="trash" /></button>
        </div>
      </div>
      <div className="rc-stage"><VideoPicture box={box} video={video} player={player} state={state} /></div>
      <VideoControls video={video} player={player} state={state} />
      {shared
        ? <p className="vid-note"><Icon name="share" />Shared with {partner}<button type="button" onClick={unshare}>Stop sharing</button></p>
        : <p className="vid-note"><Icon name="phone" />Only on this phone, {sizeText(video.bytes)}</p>}
      {shared && <CamTalk id={shared.id} />}
      <div className="rc-actions">
        <button type="button" onClick={() => onEdit(player.time)} disabled={state.status !== 'ready'}><Icon name="edit" />Edit</button>
        <button type="button" onClick={() => { player.pause(); setMaking(true) }} disabled={!player}><Icon name="download" />Save video</button>
        <button type="button" onClick={save} disabled={busy || !player}><Icon name="copy" />{busy ? 'Saving…' : 'Save original'}</button>
        {isCloud && partner && (!shared || edited) && <button type="button" onClick={() => { player.pause(); setSharing(true) }} disabled={state.status !== 'ready'}><Icon name="share" />{shared ? 'Share again' : 'Share'}</button>}
      </div>
      {sharing && <VideoShare video={video} file={player.file} seconds={state.seconds || video.dur} shared={shared} onClose={() => setSharing(false)} />}
      {making && <VideoExport video={video} file={player.file} onClose={() => setMaking(false)} />}
    </div>
  )
}

// A video from the shared gallery that isn't on this phone: played from the server, with its look already in it
function SharedViewer({ video, onClose, onHome }) {
  const root = useRef(null), box = useRef(null)
  useFullLayer(root, onClose)
  const toast = useToast()
  const { nameOf, remove } = useStore()
  const date = new Date(video.date)
  const [tries, setTries] = useState(0)
  const [noLink, setNoLink] = useState(false)
  const [player, state] = useVideoPlayer(box, video, { tries, onFail: () => setNoLink(true) })
  const [busy, setBusy] = useState(false)
  const kept = useInMemories(video.video)
  const file = useRef(null) // downloaded: stays for a second tap
  const failed = noLink || state.status === 'error'

  const save = async () => {
    setBusy(true)
    try {
      if (!file.current) {
        const url = await photoUrl(video.video, tries > 0), res = url && await fetch(url).catch(() => null)
        if (!res?.ok) throw new Error('check your internet and try again')
        file.current = new Blob([await res.blob()], { type: 'video/mp4' })
      }
      const how = await saveToPhone(file.current, date)
      toast(how === 'shared' ? 'Saved' : 'Downloaded')
    } catch (e) {
      // getting it took longer than a tap counts for
      if (e?.name === 'NotAllowedError') toast('It’s ready. Tap Save to phone again')
      else if (e?.name !== 'AbortError') toast(`Couldn't save: ${e?.message || e}`, 'err')
    } finally { setBusy(false) }
  }
  const del = () => {
    if (!window.confirm(`Delete this video for both of you? It stays in Recently deleted for 30 days.${kept ? ` It’s also in ${kept}, and stays there.` : ''}`)) return
    remove(video.id)
    onClose()
  }

  return (
    <div className="rc rc-viewer vid-viewer" ref={root} role="dialog" aria-modal="true" aria-label="Video" tabIndex={-1}>
      <div className="rc-top">
        <div className="rc-side"><button type="button" className="icon-btn" onClick={onClose} aria-label="Back to gallery"><Icon name="left" /></button></div>
        <div className="rc-title">{fmt(toISO(date))}<span>{presetById(video.edits.preset).name} · {shapeText(video.edits)}</span></div>
        <div className="rc-side end">
          <button type="button" className="icon-btn" onClick={onHome} aria-label="Home"><Icon name="home" /></button>
          <button type="button" className="icon-btn" onClick={del} aria-label="Delete video"><Icon name="trash" /></button>
        </div>
      </div>
      <div className="rc-stage"><VideoPicture box={box} video={video} player={player} state={state} /></div>
      <VideoControls video={video} player={player} state={state} />
      {failed
        ? <p className="vid-note" role="alert">{navigator.onLine ? 'The video didn’t open.' : 'You need internet to play this.'}<button type="button" onClick={() => { setNoLink(false); setTries((n) => n + 1) }}>Try again</button></p>
        : <p className="vid-note"><Icon name="share" />{state.status === 'ready' ? `Shared by ${nameOf(video.by)}, ${sizeText(video.bytes)}` : 'Opening…'}</p>}
      <CamTalk id={video.id} />
      <div className="rc-actions">
        <button type="button" onClick={save} disabled={busy}><Icon name="download" />{busy ? 'Saving…' : 'Save to phone'}</button>
      </div>
    </div>
  )
}
