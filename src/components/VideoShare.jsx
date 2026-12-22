// Putting a video in the shared gallery. Nothing leaves the phone before Share is tapped here. Then a smaller copy
// with the look is made and sent, and only once it's there it shows up for the other person.
import { useEffect, useRef, useState } from 'react'
import { useToast } from './ui'
import { Card, Making } from './VideoExport'
import { sizeText } from '../lib/camvideos'
import { MOST_BYTES, MOST_SECONDS, shareBytes, shareRate } from '../lib/camshare'
import { createVideoUpload, deletePhoto, uploadPhoto } from '../lib/photos'
import { useStore } from '../lib/store'
import { timeText } from '../lib/videoTrack'

// file: the original, seconds: how long it is. shared: what's in the gallery now, which gets replaced
export function VideoShare({ video, file, seconds, shared, onClose }) {
  const toast = useToast()
  const { list, add, update, partner } = useStore()
  const [step, setStep] = useState('ask') // ask | make | send
  const [done, setDone] = useState(0) // percent
  const [failed, setFailed] = useState(null)
  const job = useRef({}) // the copy and its upload: kept for when sending has to be tried again
  const stop = useRef(null)
  const now = useRef(null)
  now.current = shared
  useEffect(() => () => {
    stop.current?.abort()
    job.current.made?.remove()
    job.current.upload?.drop()
  }, [])

  const share = async (silent = false) => {
    const { signal } = stop.current = new AbortController(), ready = job.current
    const start = (name) => { setStep(name); setDone(0) }
    const onProgress = (p) => setDone(Math.floor(p * 100))
    let rest = null
    setFailed(null)
    start(ready.made ? 'send' : 'make')
    try {
      const { exportVideo, stayAwake } = await import('../lib/videoExport')
      signal.throwIfAborted()
      rest = stayAwake()
      if (!ready.made) {
        const made = await exportVideo(file, video, { silent, rate: shareRate(seconds), signal, onProgress })
        if (signal.aborted || made.blob.size > MOST_BYTES) {
          made.remove()
          signal.throwIfAborted()
          throw new Error('It came out too big. Share a shorter video, or save this one and send it another way.')
        }
        Object.assign(ready, { made, upload: createVideoUpload(made.blob) })
      }
      const { made, upload } = ready
      start('send')
      await upload.send({ signal, onProgress })
      const view = video.poster ? await uploadPhoto(video.poster) : null
      if (signal.aborted) { deletePhoto(view); return }
      const old = now.current
      const data = {
        video: upload.path, view, edits: video.edits, date: video.date, at: old?.at || Date.now(),
        dur: seconds, w: made.w, h: made.h, bytes: made.blob.size, sound: made.sound, local: video.id,
      }
      if (old) { update(old.id, data); deletePhoto(old.video); deletePhoto(old.view) } else add('cam', data)
      upload.keep()
      toast(`Shared with ${partner}`)
      onClose()
    } catch (e) { if (!signal.aborted) setFailed(e) } finally { rest?.() }
  }

  if (failed) {
    const ask = failed.code === 'sound', again = step === 'send' && failed.code !== 'refused'
    return (
      <Card title={ask ? 'Share without sound?' : 'Couldn’t share the video'} onClose={onClose}>
        <p>{failed.message}{again && ' Your copy is ready, so it only has to be sent.'}</p>
        <div className="rc-ask-row">
          <button type="button" className="btn ghost sm" onClick={onClose}>{ask || again ? 'Cancel' : 'Close'}</button>
          {ask && <button type="button" className="btn sm" onClick={() => share(true)}>Share without</button>}
          {again && <button type="button" className="btn sm" onClick={() => share()}>Try again</button>}
        </div>
      </Card>
    )
  }
  if (step !== 'ask') {
    const title = step === 'make' ? 'Making a smaller copy' : `Sending it to ${partner}`
    return (
      <Card title={title} onClose={onClose}>
        <Making name={title} done={done} />
        <div className="rc-ask-row"><button type="button" className="btn ghost sm" onClick={onClose}>Cancel</button></div>
      </Card>
    )
  }
  if (seconds > MOST_SECONDS) {
    return (
      <Card title="Too long to share" onClose={onClose}>
        <p>This video is {timeText(seconds)} long. The shared gallery takes videos up to {timeText(MOST_SECONDS)}. You can still save it to your phone.</p>
        <div className="rc-ask-row"><button type="button" className="btn ghost sm" onClick={onClose}>Close</button></div>
      </Card>
    )
  }
  // Deleted ones still take up room for 30 days
  const used = [...list('cam'), ...list('trash').map((t) => t.data.row)].reduce((sum, it) => sum + (it?.data?.video ? it.data.bytes : 0), 0)
  return (
    <Card title={shared ? `Share with ${partner} again?` : `Share with ${partner}?`} onClose={onClose}>
      <p>{shared ? `${partner} will see it with your new changes, instead of the one that’s there now.` : `${partner} will see it in the shared gallery.`} A smaller copy with the look is sent, up to about {sizeText(shareBytes(seconds))}. The original stays on your phone.</p>
      <p className="vid-room">Shared videos: {used ? sizeText(used) : '0 MB'}. There’s about 1 GB for all videos and photos together.</p>
      <div className="rc-ask-row">
        <button type="button" className="btn ghost sm" onClick={onClose}>Cancel</button>
        <button type="button" className="btn sm" onClick={() => share()}>Share</button>
      </div>
    </Card>
  )
}
