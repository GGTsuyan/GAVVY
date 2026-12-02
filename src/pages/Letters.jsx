import { useState } from 'react'
import { useStore } from '../lib/store'
import { daysBetween, fmt, timeAgo, todayISO } from '../lib/dates'
import { DeleteButton, Empty, Fab, Field, Icon, PageHead, Sheet, Who, useForm, useToast, useNewParam } from '../components/ui'

const OPEN_WHEN = ['', 'you miss me', 'you can’t sleep', 'you’re sad', 'you need a laugh', 'we had a fight', 'it’s your birthday']

export default function Letters() {
  const [tab, setTab] = useState('letters')
  const [composing, setComposing] = useState(false)
  useNewParam((v) => { setTab(v === 'note' ? 'notes' : 'letters'); setComposing(v === 'note' ? 'note' : 'letter') })
  return (
    <>
      <PageHead title={tab === 'letters' ? 'Letters' : 'Notes'} sub={tab === 'letters' ? 'Words for each other' : 'Shared notes for both of us'} />
      <div className="seg" role="tablist">
        <button className={tab === 'letters' ? 'on' : ''} onClick={() => setTab('letters')} role="tab" aria-selected={tab === 'letters'}>Letters</button>
        <button className={tab === 'notes' ? 'on' : ''} onClick={() => setTab('notes')} role="tab" aria-selected={tab === 'notes'}>Notes</button>
      </div>
      {tab === 'letters' ? <LetterList onWrite={() => setComposing('letter')} /> : <NoteList onWrite={(n) => setComposing(n || 'note')} />}
      <Fab label={tab === 'letters' ? 'Write a letter' : 'New note'} onClick={() => setComposing(tab === 'letters' ? 'letter' : 'note')} />
      {composing === 'letter' && <LetterEditor onClose={() => setComposing(false)} />}
      {composing && composing !== 'letter' && <NoteEditor note={composing === 'note' ? null : composing} onClose={() => setComposing(false)} />}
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
      <Field label="Time capsule: lock until (optional)"><input type="date" {...bind('unlockAt')} min={todayISO()} /></Field>
      <Field label="Letter"><textarea {...bind('body')} style={{ minHeight: 220, fontFamily: 'var(--display)', fontSize: '1.05rem' }} placeholder={`Dear ${partner},`} /></Field>
      <button className="btn block" onClick={send} disabled={!v.body.trim()}><Icon name="mail" />{v.unlockAt ? 'Seal time capsule' : 'Send letter'}</button>
    </Sheet>
  )
}

function NoteList({ onWrite }) {
  const { list, nameOf } = useStore()
  const notes = [...list('note')].sort((a, b) => (b.data.pinned ? 1 : 0) - (a.data.pinned ? 1 : 0) || b.updated_at.localeCompare(a.updated_at))
  if (!notes.length) return <Empty title="No notes yet" text="Grocery lists, plans, things to remember." action={<button className="btn" onClick={() => onWrite()}>New note</button>} />
  return (
    <div className="rows">
      {notes.map((n) => (
        <button key={n.id} className="rowi" onClick={() => onWrite(n)}>
          <div className="grow" style={{ minWidth: 0 }}>
            <div className="t">{n.data.pinned && <Icon name="pin" className="inline-ic" />}{n.data.title || 'Untitled'}</div>
            <div className="s" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{n.data.body}</div>
          </div>
          <div className="end tiny muted">{timeAgo(n.updated_at)}<div className={`p${n.created_by}`} style={{ color: 'var(--p)' }}>{nameOf(n.created_by)}</div></div>
        </button>
      ))}
    </div>
  )
}

function NoteEditor({ note, onClose }) {
  const { add, update, remove } = useStore()
  const [v, setV, bind] = useForm(note?.data || { title: '', body: '', pinned: false })
  const save = async () => {
    if (!v.title.trim() && !v.body.trim()) return onClose()
    if (note) await update(note.id, v); else await add('note', v)
    onClose()
  }
  return (
    <Sheet title={note ? 'Edit note' : 'New note'} onClose={onClose}>
      <Field label="Title"><input {...bind('title')} placeholder="Untitled" /></Field>
      <Field label="Note"><textarea {...bind('body')} style={{ minHeight: 200 }} /></Field>
      <label className="row small" style={{ marginBottom: 14 }}>
        <input type="checkbox" checked={!!v.pinned} onChange={(e) => setV((s) => ({ ...s, pinned: e.target.checked }))} /> Pin to top
      </label>
      <div className="sheet-actions">
        {note && <DeleteButton onConfirm={() => { remove(note.id); onClose() }} />}
        <button className="btn" onClick={save}>Save note</button>
      </div>
    </Sheet>
  )
}
