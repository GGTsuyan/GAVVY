import { memo, useState } from 'react'
import { useStore } from '../lib/store'
import { LIST_KINDS, SEED_DATES } from '../lib/content'
import { Check, DateInput, Empty, Fab, Field, Icon, PageHead, Sheet, useNewParam, useToast } from '../components/ui'
import { fmt, todayISO } from '../lib/dates'
import { NoteEditor, NoteList } from '../components/Notes'

export default function Lists() {
  const { list, add, update, remove, nameOf } = useStore()
  const toast = useToast()
  const [tab, setTab] = useState(() => sessionStorage.getItem('gavvy-list-tab') || 'dates')
  const [text, setText] = useState('')
  const [planning, setPlanning] = useState(null)
  const [note, setNote] = useState(null) // note being edited, or 'new'
  useNewParam((v) => {
    if (v === 'note') { pickTab('notes'); setNote('new'); return }
    pickTab('dates'); setTimeout(() => document.querySelector('form .input')?.focus(), 50)
  })
  const kind = LIST_KINDS.find((k) => k.key === tab) || LIST_KINDS[0]
  const items = list('list').filter((i) => i.data.list === kind.key)
  const open = items.filter((i) => !i.data.done)
  const done = items.filter((i) => i.data.done)

  const pickTab = (k) => { setTab(k); sessionStorage.setItem('gavvy-list-tab', k) }
  const submit = async (e) => {
    e.preventDefault()
    const t = text.trim()
    if (!t) return
    setText('')
    await add('list', { list: kind.key, text: t, done: false })
  }
  const seed = async () => { for (const t of SEED_DATES) await add('list', { list: 'dates', text: t, done: false }); toast('Added 10 date ideas') }

  return (
    <>
      <PageHead title="Lists" sub="Notes, ideas and things to do" />
      <div className="seg" role="tablist">
        {[{ key: 'notes', label: 'Notes' }, ...LIST_KINDS].map((k) => <button key={k.key} className={tab === k.key ? 'on' : ''} onClick={() => pickTab(k.key)} role="tab" aria-selected={tab === k.key}>{k.label}</button>)}
      </div>

      {tab === 'notes' ? (
        <>
          <NoteList onWrite={(n) => setNote(n || 'new')} />
          <Fab label="New note" onClick={() => setNote('new')} />
        </>
      ) : (<>

      {kind.key === 'dates' && open.length > 1 && <Picker items={open} onPlan={setPlanning} onDone={(i) => { update(i.id, { done: true }); toast('Marked as done') }} />}

      <form onSubmit={submit} className="row" style={{ marginBottom: 14 }}>
        <input className="input grow" value={text} onChange={(e) => setText(e.target.value)} placeholder={kind.placeholder} aria-label={`Add to ${kind.label}`} />
        <button className="btn" disabled={!text.trim()} aria-label="Add"><Icon name="plus" /></button>
      </form>

      {items.length === 0 ? (
        <Empty title={`${kind.label} is empty`} text="Add the first one above."
          action={kind.key === 'dates' ? <button className="btn soft" onClick={seed}>Add 10 starter ideas</button> : null} />
      ) : (
        <>
          <div className="rows">
            {open.map((i) => <Item key={i.id} i={i} nameOf={nameOf} update={update} remove={remove} onPlan={kind.key === 'dates' ? setPlanning : null} />)}
          </div>
          {done.length > 0 && (
            <>
              <p className="small muted" style={{ margin: '22px 0 8px' }}>Done ({done.length})</p>
              <div className="rows">{done.map((i) => <Item key={i.id} i={i} nameOf={nameOf} update={update} remove={remove} />)}</div>
            </>
          )}
        </>
      )}
      </>)}
      {note && <NoteEditor note={note === 'new' ? null : note} onClose={() => setNote(null)} />}
      {planning && <PlanSheet idea={planning} onClose={() => setPlanning(null)} />}
    </>
  )
}

function PlanSheet({ idea, onClose }) {
  const { add, update } = useStore()
  const toast = useToast()
  const [date, setDate] = useState(idea.data.plannedFor || todayISO())
  const [time, setTime] = useState('19:00')
  const save = async () => {
    await add('event', { title: idea.data.text, emoji: '🌙', date, time, repeat: 'none', note: 'Date night', ideaId: idea.id })
    await update(idea.id, { plannedFor: date })
    toast(`Planned for ${fmt(date)}`)
    onClose()
  }
  return (
    <Sheet title="Plan this date" onClose={onClose}>
      <p className="display ital" style={{ fontSize: '1.4rem', marginBottom: 14 }}>{idea.data.text}</p>
      <div className="two">
        <Field label="Day"><DateInput type="date" value={date} min={todayISO()} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Time"><DateInput type="time" value={time} onChange={(e) => setTime(e.target.value)} /></Field>
      </div>
      <button className="btn block" onClick={save} disabled={!date}><Icon name="cal" />Add to calendar</button>
    </Sheet>
  )
}

// memo: typing in the box above would otherwise draw every row again
const Item = memo(function Item({ i, nameOf, update, remove, onPlan }) {
  return (
    <div className={`rowi ${i.data.done ? 'done' : ''}`}>
      <Check on={i.data.done} onClick={() => update(i.id, { done: !i.data.done })} label={i.data.done ? 'Mark not done' : 'Mark done'} />
      <div className="grow">
        <div className="t">{i.data.text}</div>
        <div className="tiny"><span className={`p${i.created_by}`} style={{ color: 'var(--p, var(--muted))' }}>{nameOf(i.created_by)}</span>{i.data.plannedFor && <span className="muted">, planned for {fmt(i.data.plannedFor)}</span>}</div>
      </div>
      {onPlan && !i.data.done && <button className="icon-btn" onClick={() => onPlan(i)} aria-label={`Plan ${i.data.text}`} title="Plan it"><Icon name="cal" /></button>}
      <button className="icon-btn" onClick={() => remove(i.id)} aria-label={`Delete ${i.data.text}`}><Icon name="trash" /></button>
    </div>
  )
})

function Picker({ items, onPlan, onDone }) {
  const [pick, setPick] = useState(null)
  const [rolling, setRolling] = useState(false)
  const [tick, setTick] = useState(0)
  const roll = () => {
    setRolling(true)
    const steps = 18 + Math.floor(Math.random() * 8)
    let n = 0, last = pick
    // slows down like a wheel coming to a stop
    const step = () => {
      let next = items[Math.floor(Math.random() * items.length)]
      if (items.length > 1) while (next === last) next = items[Math.floor(Math.random() * items.length)]
      last = next; setPick(next); setTick((t) => t + 1)
      if (++n < steps) setTimeout(step, 40 + n * n * 0.9)
      else setRolling(false)
    }
    step()
  }
  const landed = pick && !rolling
  return (
    <div className={`spin-card ${landed ? 'landed' : ''}`} style={{ marginBottom: 18 }}>
      <div className="eyebrow">{landed ? 'Tonight we…' : 'Date roulette'}</div>
      <div className="reel" aria-live="polite">
        <span key={tick} className={`pick-t ${rolling ? 'spin' : ''}`}>{pick ? pick.data.text : 'Spin and let fate choose our next date'}</span>
      </div>
      {landed ? (
        <div className="row" style={{ justifyContent: 'center', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn" onClick={() => onPlan(pick)}><Icon name="cal" />Plan it</button>
          <button className="btn ghost" onClick={() => { onDone(pick); setPick(null) }}><Icon name="check" />We did it</button>
          <button className="btn ghost" onClick={roll}><Icon name="shuffle" />Spin again</button>
        </div>
      ) : (
        <button className="btn" onClick={roll} disabled={rolling}><Icon name="shuffle" />{rolling ? 'Spinning…' : 'Spin'}</button>
      )}
    </div>
  )
}
