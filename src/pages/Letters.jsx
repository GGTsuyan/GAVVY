import { useState } from 'react'
import { useStore } from '../lib/store'
import { daysBetween, fmt, timeAgo, todayISO } from '../lib/dates'
import { DateInput, DeleteButton, Empty, Fab, Field, Icon, PageHead, Sheet, Who, useForm, useNewParam, useToast } from '../components/ui'

const OPEN_WHEN = ['', 'you miss me', 'you can’t sleep', 'you’re sad', 'you need a laugh', 'we had a fight', 'it’s your birthday']

export default function Letters() {
  const [composing, setComposing] = useState(false)
  useNewParam(() => setComposing(true))
  return (
    <>
      <PageHead title="Letters" sub="Words for each other" />
      <LetterList onWrite={() => setComposing(true)} />
      <Fab label="Write a letter" onClick={() => setComposing(true)} />
      {composing && <LetterEditor onClose={() => setComposing(false)} />}
    </>
  )
}

function LetterList({ onWrite }) {
  const { list, meSlot, nameOf, update, remove } = useStore()
  const toast = useToast()
  const today = todayISO()
  const [reading, setReading] = useState(null)
  const locked = (l) => l.data.unlockAt && l.data.unlockAt > today
  const letters = list('letter')
  const toMe = letters.filter((l) => l.data.to === meSlot)
  const fromMe = letters.filter((l) => l.created_by === meSlot)

  const open = (l) => {
    if (l.data.to === meSlot && locked(l)) return toast(`This time capsule opens on ${fmt(l.data.unlockAt)}`)
    setReading(l)
    if (l.data.to === meSlot && !l.data.read) update(l.id, { read: true, readAt: new Date().toISOString() })
  }
  const title = (l) => (l.data.openWhen ? `Open when ${l.data.openWhen}` : l.data.title || 'A letter')

  if (!letters.length) return <Empty title="No letters yet" text="Write something they can open anytime, or save one for a hard day." action={<button className="btn" onClick={onWrite}>Write a letter</button>} />

  const card = (l, incoming) => (
    <button key={l.id} className={`envelope p${l.created_by} ${incoming && !l.data.read ? 'sealed' : ''} ${locked(l) ? 'capsule' : ''}`} onClick={() => open(l)}>
      <div className="to">{incoming ? `From ${nameOf(l.created_by)}` : `To ${nameOf(l.data.to)}`}</div>
      <div className="ttl">{title(l)}</div>
      {incoming && locked(l)
        ? <div className="prev">Time capsule. Opens {fmt(l.data.unlockAt)}, in {daysBetween(today, l.data.unlockAt)} days.</div>
        : incoming && !l.data.read
        ? <div className="prev">Sealed. Tap to open.</div>
        : <div className="prev">{l.data.body}</div>}
      <div className="tiny muted" style={{ marginTop: 6 }}>
        {fmt(l.created_at.slice(0, 10))}{!incoming && (locked(l) ? `, locked until ${fmt(l.data.unlockAt)}` : l.data.read ? `, opened ${timeAgo(l.data.readAt || l.updated_at)}` : ', not opened yet')}
      </div>
    </button>
  )

  return (
    <>
      {toMe.length > 0 && <><h2 style={{ margin: '4px 0 10px' }}>For you</h2><div className="letters">{toMe.map((l) => card(l, true))}</div></>}
      {fromMe.length > 0 && <><h2 style={{ margin: '28px 0 10px' }}>You sent</h2><div className="letters">{fromMe.map((l) => card(l, false))}</div></>}
      {reading && (
        <Sheet title={title(reading)} onClose={() => setReading(null)}>
          <p><Who slot={reading.created_by} name={`From ${nameOf(reading.created_by)}`} /></p>
          <div className="letter-body">{reading.data.body}</div>
          {reading.created_by === meSlot && <DeleteButton onConfirm={() => { remove(reading.id); setReading(null) }} />}
        </Sheet>
      )}
    </>
  )
}

function LetterEditor({ onClose }) {
  const { add, partnerSlot, partner } = useStore()
  const [v, , bind] = useForm({ title: '', body: '', openWhen: '', unlockAt: '' })
  const send = async () => {
    if (!v.body.trim()) return
    await add('letter', { to: partnerSlot, title: v.title.trim(), body: v.body.trim(), openWhen: v.openWhen, unlockAt: v.unlockAt, read: false })
    onClose()
  }
  return (
    <Sheet title={`A letter for ${partner}`} onClose={onClose}>
      <Field label="Kind of letter">
        <select {...bind('openWhen')}>
          {OPEN_WHEN.map((o) => <option key={o} value={o}>{o ? `Open when ${o}` : 'Open anytime'}</option>)}
        </select>
      </Field>
      {!v.openWhen && <Field label="Title"><input {...bind('title')} placeholder="Just because" maxLength={80} /></Field>}
      <Field label="Time capsule: lock until (optional)"><DateInput type="date" {...bind('unlockAt')} min={todayISO()} /></Field>
      <Field label="Letter"><textarea {...bind('body')} style={{ minHeight: 220, fontFamily: 'var(--display)', fontSize: '1.05rem' }} placeholder={`Dear ${partner},`} /></Field>
      <button className="btn block" onClick={send} disabled={!v.body.trim()}><Icon name="mail" />{v.unlockAt ? 'Seal time capsule' : 'Send letter'}</button>
    </Sheet>
  )
}

