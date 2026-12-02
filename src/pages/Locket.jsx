// Locket: send each other photos any time. The newest one from your partner shows on Home.
import { useEffect, useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { fmt, timeAgo } from '../lib/dates'
import { deletePhoto, uploadPhoto } from '../lib/photos'
import { Empty, Icon, PageHead, Photo, Reactions, Sheet, useToast } from '../components/ui'
import Camera, { stopShared as stopCamera } from '../components/Camera'
import { photoStreak } from '../lib/streak'

export default function Locket() {
  const { list, partnerSlot, meSlot, partner } = useStore()
  const [tab, setTab] = useState('theirs')
  const [viewing, setViewing] = useState(null)
  useEffect(() => stopCamera, []) // camera off as soon as you leave Locket
  // Older "photo of the day" pictures live here too, newest first
  const snaps = [...list('snap'), ...list('daily-photo')].sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
  const shown = useMemo(() => snaps.filter((s) => s.created_by === (tab === 'theirs' ? partnerSlot : meSlot)), [snaps, tab, partnerSlot, meSlot])
  return (
    <>
      <PageHead title="Locket" sub={`Send ${partner} a photo, any time`}>
        <StreakBadge />
      </PageHead>
      <Sender />
      <section className="section">
        <div className="seg" role="tablist" style={{ marginBottom: 14 }}>
          <button className={tab === 'theirs' ? 'on' : ''} onClick={() => setTab('theirs')}>From {partner}</button>
          <button className={tab === 'mine' ? 'on' : ''} onClick={() => setTab('mine')}>Sent</button>
        </div>
        {shown.length === 0 ? <Empty title={tab === 'theirs' ? `Nothing from ${partner} yet` : 'You haven’t sent any yet'} text={tab === 'theirs' ? 'Their photos land here and on Home.' : 'Take one above.'} /> : (
          <div className="snap-grid">
            {shown.map((s) => (
              <button key={s.id} className="snap-th" onClick={() => setViewing(s)}>
                <Photo path={s.data.photo} alt={s.data.caption || ''} thumb />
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

export function StreakBadge({ small }) {
  const { list, meSlot, partner } = useStore()
  const st = photoStreak([...list('snap'), ...list('daily-photo')])
  if (!st.current && !small) return <span className="streak" title="Both send a photo every day to start a streak"><Icon name="flame" />Start a streak</span>
  if (!st.current) return null
  const hint = st.todayDone ? 'You both sent one today' : st.mine(meSlot) ? `Waiting for ${partner} today` : 'Send one today to keep it'
  return <span className={`streak ${small ? 'sm' : ''}`} title={`${hint}. Best: ${st.best} days`}><Icon name="flame" />{st.current}{small ? '' : `-day streak`}</span>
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
      const photo = await uploadPhoto(shot, { maxSize: 2048, quality: 0.9 })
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
  const { list, nameOf, meSlot, remove, update } = useStore()
  const item = [...list('snap'), ...list('daily-photo')].find((x) => x.id === stale.id) || stale
  const [text, setText] = useState('')
  const theirs = item.created_by !== meSlot
  const replies = item.data.replies || []
  const reply = async (e) => {
    e.preventDefault()
    const t = text.trim()
    if (!t) return
    setText('')
    await update(item.id, { replies: [...replies, { by: meSlot, text: t, at: new Date().toISOString() }] })
  }
  return (
    <Sheet title={`From ${nameOf(item.created_by)}`} onClose={onClose}>
      <div className="snap-big"><Photo path={item.data.photo} alt={item.data.caption || ''} /></div>
      {item.data.caption && <p className="snap-cap">{item.data.caption}</p>}
      <p className="small muted" style={{ marginTop: 6 }}>{fmt(item.created_at.slice(0, 10))}, {timeAgo(item.created_at)}</p>
      <Reactions item={item} />
      {replies.length > 0 && (
        <div className="replies">
          {replies.map((r) => <div key={r.at} className={`bubble p${r.by} ${r.by === meSlot ? 'me' : ''}`}><span>{r.text}</span><small>{timeAgo(r.at)}</small></div>)}
        </div>
      )}
      <form className="row reply-row" onSubmit={reply}>
        <input className="input grow" value={text} onChange={(e) => setText(e.target.value)} placeholder={theirs ? `Reply to ${nameOf(item.created_by)}` : 'Add a message'} maxLength={140} aria-label="Reply" />
        <button className="btn" disabled={!text.trim()} aria-label="Send reply"><Icon name="right" /></button>
      </form>
      {!theirs && <button className="btn danger sm" style={{ marginTop: 10 }} onClick={() => { remove(item.id); deletePhoto(item.data.photo); onClose() }}><Icon name="trash" />Delete</button>}
    </Sheet>
  )
}
