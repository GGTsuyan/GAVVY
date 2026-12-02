// Locket: send each other photos any time. The newest one from your partner shows on Home.
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useStore } from '../lib/store'
import { fmt, timeAgo } from '../lib/dates'
import { deletePhoto, uploadPhoto } from '../lib/photos'
import { Empty, Icon, PageHead, Photo, Reactions, Sheet, useToast } from '../components/ui'
import Camera from '../components/Camera'

export default function Locket() {
  const { list, partnerSlot, meSlot, partner } = useStore()
  const [tab, setTab] = useState('theirs')
  const [viewing, setViewing] = useState(null)
  const snaps = list('snap')
  const shown = useMemo(() => snaps.filter((s) => s.created_by === (tab === 'theirs' ? partnerSlot : meSlot)), [snaps, tab, partnerSlot, meSlot])
  return (
    <>
      <PageHead title="Locket" sub={`Send ${partner} a photo, any time`} />
      <Sender />
      <Link to="/daily" className="daily-link"><Icon name="camera" /><span className="grow">Photo of the day<span className="small muted">One photo each, every day</span></span><Icon name="right" className="chev" /></Link>
      <section className="section">
        <div className="seg" role="tablist" style={{ marginBottom: 14 }}>
          <button className={tab === 'theirs' ? 'on' : ''} onClick={() => setTab('theirs')}>From {partner}</button>
          <button className={tab === 'mine' ? 'on' : ''} onClick={() => setTab('mine')}>Sent</button>
        </div>
        {shown.length === 0 ? <Empty title={tab === 'theirs' ? `Nothing from ${partner} yet` : 'You haven’t sent any yet'} text={tab === 'theirs' ? 'Their photos land here and on Home.' : 'Take one above.'} /> : (
          <div className="snap-grid">
            {shown.map((s) => (
              <button key={s.id} className="snap-th" onClick={() => setViewing(s)}>
                <Photo path={s.data.photo} alt={s.data.caption || ''} />
                <span>{timeAgo(s.created_at)}</span>
              </button>
            ))}
          </div>
        )}
      </section>
      {viewing && <SnapViewer item={viewing} onClose={() => setViewing(null)} />}
    </>
  )
}

function Sender() {
  const { add, partner } = useStore()
  const toast = useToast()
  const [shot, setShot] = useState(null) // Blob or File
  const [caption, setCaption] = useState('')
  const [busy, setBusy] = useState(false)
  const preview = useMemo(() => (shot ? URL.createObjectURL(shot) : null), [shot])
  const send = async () => {
    setBusy(true)
    try {
      const photo = await uploadPhoto(shot)
      await add('snap', { photo, caption: caption.trim() })
      toast(`Sent to ${partner}`)
      setShot(null); setCaption('')
    } catch (e) { toast(`Couldn't send: ${e.message}`, 'err') }
    setBusy(false)
  }
  if (!shot) return <Camera onShot={setShot} label={`Take a photo for ${partner}`} />
  return (
    <div className="cam">
      <div className="cam-view"><img src={preview} alt="Your photo" /></div>
      <input className="input" style={{ marginTop: 12 }} value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Add a message" maxLength={60} />
      <div className="row" style={{ gap: 8, marginTop: 12 }}>
        <button className="btn ghost" onClick={() => setShot(null)} disabled={busy}>Retake</button>
        <button className="btn grow" onClick={send} disabled={busy}><Icon name="heart" />{busy ? 'Sending…' : `Send to ${partner}`}</button>
      </div>
    </div>
  )
}

export function SnapViewer({ item: stale, onClose }) {
  const { list, nameOf, meSlot, remove } = useStore()
  const item = list('snap').find((x) => x.id === stale.id) || stale
  return (
    <Sheet title={`From ${nameOf(item.created_by)}`} onClose={onClose}>
      <div className="snap-big"><Photo path={item.data.photo} alt={item.data.caption || ''} /></div>
      {item.data.caption && <p className="snap-cap">{item.data.caption}</p>}
      <p className="small muted" style={{ marginTop: 6 }}>{fmt(item.created_at.slice(0, 10))}, {timeAgo(item.created_at)}</p>
      <Reactions item={item} />
      {item.created_by === meSlot && <button className="btn danger sm" style={{ marginTop: 14 }} onClick={() => { remove(item.id); deletePhoto(item.data.photo); onClose() }}><Icon name="trash" />Delete</button>}
    </Sheet>
  )
}
