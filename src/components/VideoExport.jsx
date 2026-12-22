// Saving a video with its look: how far it is, and then the button that gives it to the phone. That needs a tap of its
// own: making the video takes longer than a tap counts for.
import { useEffect, useRef, useState } from 'react'
import { useFullLayer, useToast } from './ui'
import { sizeText } from '../lib/camvideos'
import { saveToPhone } from '../lib/retro'

// A question or message over the screen
export function Card({ title, onClose, children }) {
  const root = useRef(null)
  useFullLayer(root, onClose)
  return (
    <div className="rc-ask" ref={root} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="vid-out-title">
      <div className="rc-ask-card">
        <h3 id="vid-out-title">{title}</h3>
        {children}
      </div>
    </div>
  )
}

// done: percent
export const Making = ({ name, done }) => (
  <>
    <div className="vid-making" role="progressbar" aria-label={name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={done}><i style={{ width: `${done}%` }} /></div>
    <p>{done}%. Keep Gavvy open until it’s done.</p>
  </>
)

export function VideoExport({ video, file, onClose }) {
  const toast = useToast()
  const [silent, setSilent] = useState(false)
  const [done, setDone] = useState(0) // percent
  const [made, setMade] = useState(null)
  const [failed, setFailed] = useState(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const stop = new AbortController()
    let out = null
    setFailed(null)
    ;(async () => {
      try {
        const { exportVideo } = await import('../lib/videoExport')
        out = await exportVideo(file, video, { silent, signal: stop.signal, onProgress: (p) => setDone(Math.floor(p * 100)) })
        if (stop.signal.aborted) out.remove(); else setMade(out)
      } catch (e) { if (!stop.signal.aborted) setFailed(e) }
    })()
    return () => { stop.abort(); out?.remove() }
  }, [silent]) // eslint-disable-line react-hooks/exhaustive-deps

  const give = async () => {
    setBusy(true)
    try {
      const how = await saveToPhone(made.blob, new Date(video.date))
      toast(how === 'shared' ? 'Saved' : 'Downloaded')
      onClose()
    } catch (e) {
      if (e?.name !== 'AbortError') toast(e?.name === 'NotAllowedError' ? 'Tap Save to phone again' : `Couldn't save: ${e?.message || e}`, 'err')
      setBusy(false)
    }
  }

  const ask = failed?.code === 'sound'
  return (
    <Card title={made ? 'Your video is ready' : ask ? 'Save without sound?' : failed ? 'Couldn’t save the video' : 'Making your video'} onClose={onClose}>
      {made ? <p>{made.w} × {made.h}, {sizeText(made.blob.size)}</p>
        : ask ? <p>{failed.message}</p>
          : failed ? <p>{failed.message} You can still save the original.</p>
            : <Making name="Making your video" done={done} />}
      <div className="rc-ask-row">
        <button type="button" className="btn ghost sm" onClick={onClose}>{made || (failed && !ask) ? 'Close' : 'Cancel'}</button>
        {made && <button type="button" className="btn sm" onClick={give} disabled={busy}>{busy ? 'Saving…' : 'Save to phone'}</button>}
        {ask && <button type="button" className="btn sm" onClick={() => setSilent(true)}>Save without</button>}
      </div>
    </Card>
  )
}
