import { useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { fmt, todayISO } from '../lib/dates'
import { deletePhoto, uploadPhoto } from '../lib/photos'
import { Empty, Icon, PageHead, Photo, Reactions, Sheet, useToast } from '../components/ui'
import Camera from '../components/Camera'

export default function Daily() {
  const { list, meSlot, partnerSlot, partner, nameOf } = useStore()
  const today = todayISO()
  const [viewing, setViewing] = useState(null)
  const posts = list('daily-photo')
  const byDate = useMemo(() => {
    const m = {}
    for (const p of posts) (m[p.data.date] ||= {})[p.created_by] = p
    return m
  }, [posts])
  const mine = byDate[today]?.[meSlot]
  const theirs = byDate[today]?.[partnerSlot]
  const past = Object.keys(byDate).filter((d) => d !== today).sort().reverse()

  return (
    <>
      <PageHead title="Photo of the day" sub="One photo each. Post yours to see theirs." />
      <div className="duo">
        <div className={`daily-slot p${meSlot}`}>
          <div className="who-l">You</div>
          {mine ? <button onClick={() => setViewing(mine)}><Photo path={mine.data.photo} className="dimg" alt={mine.data.caption} /></button> : <Poster />}
          {mine?.data.caption && <div className="cap">{mine.data.caption}</div>}
          {mine && <Reactions item={mine} />}
        </div>
        <div className={`daily-slot p${partnerSlot}`}>
          <div className="who-l">{partner}</div>
          {theirs && mine ? <button onClick={() => setViewing(theirs)}><Photo path={theirs.data.photo} className="dimg" alt={theirs.data.caption} /></button>
            : <div className="dimg locked">{theirs ? <><Icon name="heart" width="26" height="26" /><span>{partner} posted. Post yours to see it.</span></> : <span>Waiting for {partner}</span>}</div>}
          {theirs && mine && theirs.data.caption && <div className="cap">{theirs.data.caption}</div>}
          {theirs && mine && <Reactions item={theirs} />}
        </div>
      </div>

      <section className="section">
        <div className="section-head"><h2>Our days</h2></div>
        {!past.length ? <Empty title="Your photo diary starts today" text="Every day you both post, it lands here side by side." /> : (
          <div className="daily-feed">
            {past.map((d) => (
              <div key={d} className="daily-row">
                <div className="tiny muted">{fmt(d, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</div>
                <div className="duo">
                  {['1', '2'].map((slot) => {
                    const p = byDate[d][slot]
                    return p ? <button key={slot} onClick={() => setViewing(p)}><Photo path={p.data.photo} className="dimg sm" alt={p.data.caption} /></button>
                      : <div key={slot} className="dimg sm locked"><span className="tiny">{nameOf(slot)} skipped</span></div>
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
      {viewing && <Viewer item={viewing} onClose={() => setViewing(null)} />}
    </>
  )
}

function Poster() {
  const { add } = useStore()
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [file, setFile] = useState(null)
  const [caption, setCaption] = useState('')
  const [busy, setBusy] = useState(false)
  const post = async () => {
    setBusy(true)
    try {
      const photo = await uploadPhoto(file)
      await add('daily-photo', { date: todayISO(), photo, caption: caption.trim() })
      toast('Posted')
    } catch (e) { toast(`Upload failed: ${e.message}`, 'err') }
    setBusy(false)
  }
  return (
    <div>
      {file ? <div className="dimg pick"><img src={URL.createObjectURL(file)} alt="" /></div>
        : open ? <Camera onShot={(f) => { setFile(f); setOpen(false) }} label="Take today's photo" />
        : <button className="dimg pick" onClick={() => setOpen(true)}><Icon name="camera" width="28" height="28" /><span>Add today's photo</span></button>}
      {file && <>
        <input className="input" style={{ marginTop: 8 }} value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Caption (optional)" maxLength={80} />
        <div className="row" style={{ gap: 6, marginTop: 8 }}>
          <button className="btn ghost sm" onClick={() => { setFile(null); setOpen(true) }} disabled={busy}>Retake</button>
          <button className="btn sm grow" onClick={post} disabled={busy}>{busy ? 'Posting…' : 'Post'}</button>
        </div>
      </>}
    </div>
  )
}

function Viewer({ item: stale, onClose }) {
  const { nameOf, meSlot, remove, list } = useStore()
  const item = list('daily-photo').find((x) => x.id === stale.id) || stale
  return (
    <Sheet title={fmt(item.data.date)} onClose={onClose}>
      <div className="mem-detail"><Photo path={item.data.photo} alt={item.data.caption} /></div>
      <p style={{ marginTop: 10 }}><span className={`who p${item.created_by}`}>{nameOf(item.created_by)}</span></p>
      {item.data.caption && <p className="note-body" style={{ marginTop: 4 }}>{item.data.caption}</p>}
      <Reactions item={item} />
      {item.created_by === meSlot && <button className="btn danger sm" style={{ marginTop: 14 }} onClick={() => { remove(item.id); deletePhoto(item.data.photo); onClose() }}><Icon name="trash" />Delete photo</button>}
    </Sheet>
  )
}
