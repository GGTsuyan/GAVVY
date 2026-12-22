// A Gavvy Cam video on screen: the picture with its look, and the row to play it with.
//   const box = useRef(null)
//   const [player, state] = useVideoPlayer(box, video, { onFail })
//   <VideoPicture box={box} video={video} player={player} state={state} />
//   <VideoControls video={video} player={player} state={state} />
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Icon, Photo } from './ui'
import { videoFile } from '../lib/camvideos'
import { photoUrl } from '../lib/photos'
import { layoutOf } from '../lib/develop/geometry'
import { resolve } from '../lib/develop/model'
import { stampText } from '../lib/retro'
import { createVideoPlayer } from '../lib/videoPlayer'
import { timeText } from '../lib/videoTrack'

const LOADING = { status: 'loading', playing: false, muted: false, seconds: 0 }
const nothing = () => () => {}

// One from this phone, or from the shared gallery: that has a link (video.video) and its look already in it.
async function linkOf(video, fresh) {
  const url = await photoUrl(video.video, fresh)
  if (!url) throw new Error('No link')
  return url
}

// box: the picture's element. start: where to begin, in seconds. tries: goes up to open it again
// Arrow keys, Home and End move through the video and space plays it.
export function useVideoPlayer(box, video, { start, tries = 0, onFail }) {
  const [player, setPlayer] = useState(null)
  const latest = useRef(null)
  latest.current = { video, onFail }
  useEffect(() => {
    let alive = true, p = null
    const fail = (e) => { if (alive) latest.current.onFail(e) }
    const { video } = latest.current
    ;(video.video ? linkOf(video, tries > 0) : videoFile(video)).then((file) => {
      if (!alive) return
      p = createVideoPlayer(box.current, file, video, start)
      p.ready.catch(fail)
      setPlayer(p)
    }).catch(fail)
    return () => { alive = false; p?.dispose(); setPlayer(null) }
  }, [box, video.id, video.video, tries]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!player) return
    const root = box.current.closest('[role=dialog]')
    const onKey = (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.target.closest('[role=dialog]') !== root || e.target.closest('input:not([type=range]), textarea, .ed-side, .ed-crop')) return // those have their own arrow keys
      const key = e.key === ' ' && !e.target.matches('button') ? 'play' : { ArrowLeft: -1, ArrowRight: 1 }[e.key]
      if (!key) return
      e.preventDefault()
      if (key === 'play') player.toggle(); else player.step(key)
    }
    root.addEventListener('keydown', onKey)
    return () => root.removeEventListener('keydown', onKey)
  }, [box, player])
  const state = useSyncExternalStore(player?.subscribe || nothing, player?.getState || (() => LOADING))
  return [player, state]
}

export function BlobImage({ blob, ...rest }) {
  const [url, setUrl] = useState(null)
  useEffect(() => {
    const u = URL.createObjectURL(blob)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [blob])
  return url && <img src={url} alt="" draggable={false} {...rest} />
}

export function VideoPicture({ box, video, player, state }) {
  const { edits } = video
  useLayoutEffect(() => player?.show(edits), [player, edits])
  const ar = useMemo(() => { if (video.video) return video.w / video.h; const { w, h } = layoutOf(resolve(edits), video.w || 9, video.h || 16, 1000); return w / h }, [edits, video.w, video.h, video.video])
  const ready = state.status === 'ready'
  return (
    <div className="rc-view vid-view" style={{ '--ar': ar }}>
      <div className="cam-live" ref={box} />
      {!ready && video.poster && <BlobImage className="vid-poster" blob={video.poster} />}
      {!ready && video.view && <Photo className="vid-poster" path={video.view} thumb eager />}
      {ready && edits.stamp && !video.video && <span className="rc-stamp">{stampText(new Date(video.date))}</span>}
      {ready && <button type="button" className={`vid-big ${state.playing ? 'on' : ''}`} onClick={() => player.toggle()} aria-label={state.playing ? 'Pause' : 'Play'} tabIndex={-1}><i><Icon name="play" /></i></button>}
    </div>
  )
}

export function VideoControls({ video, player, state }) {
  const row = useRef(null), input = useRef(null), read = useRef(null), dragged = useRef(null)
  const { seconds, playing, muted } = state, ready = state.status === 'ready'
  useEffect(() => player?.watch((at) => {
    const share = seconds ? Math.min(1, at / seconds) : 0
    row.current.style.setProperty('--at', `${share * 100}%`)
    input.current.value = share
    input.current.setAttribute('aria-valuetext', `${timeText(at)} of ${timeText(seconds)}`)
    read.current.textContent = timeText(at)
  }), [player, seconds])

  const to = (e) => { const r = row.current.getBoundingClientRect(); player.seek((e.clientX - r.left) / r.width * seconds) }
  const down = (e) => {
    if (!ready || e.button !== 0) return
    row.current.setPointerCapture(e.pointerId)
    dragged.current = { playing }
    player.pause()
    to(e)
  }
  const up = () => {
    if (dragged.current?.playing) player.play()
    dragged.current = null
  }
  return (
    <div className="vid-bar" inert={!ready}>
      <button type="button" className="icon-btn" onClick={() => player.toggle()} aria-label={playing ? 'Pause' : 'Play'}><Icon name={playing ? 'pause' : 'play'} /></button>
      <span className="vid-time" ref={read}>0:00</span>
      <div className="vid-scrub" ref={row} onPointerDown={down} onPointerMove={(e) => { if (dragged.current) to(e) }} onPointerUp={up} onPointerCancel={up}>
        <input ref={input} type="range" min="0" max="1" step="any" defaultValue="0" onInput={(e) => player.seek(Number(e.target.value) * seconds)} aria-label="Position" />
        <div className="ed-rail"><i /><em /></div>
      </div>
      <span className="vid-time">{timeText(seconds || video.dur)}</span>
      {video.sound && <button type="button" className="icon-btn" onClick={() => player.mute(!muted)} aria-label={muted ? 'Sound off' : 'Sound on'} aria-pressed={!muted}><Icon name={muted ? 'sound-off' : 'sound'} /></button>}
    </div>
  )
}
