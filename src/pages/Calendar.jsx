import { useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { fmt, toISO, todayISO } from '../lib/dates'
import { occursOn, upcoming } from '../lib/events'
import { useCycle } from '../lib/useCycle'
import { EVENT_EMOJI } from '../lib/content'
import { DateInput, DeleteButton, Fab, Field, Icon, PageHead, Sheet, useForm, useNewParam } from '../components/ui'

const fmtTime = (t) => { const [h, m] = t.split(':').map(Number); return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) }
const DOW = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']
const PERIOD_LABEL = { period: 'Period', predicted: 'Period expected', fertile: 'Fertile window', ovulation: 'Ovulation (estimate)' }

export default function Calendar() {
  const { list, settings } = useStore()
  const today = todayISO()
  const [cursor, setCursor] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1) })
  const [sel, setSel] = useState(today)
  const [editing, setEditing] = useState(null)
  useNewParam(() => setEditing({ data: { date: todayISO() } }))

  const events = list('event')
  const memories = list('memory')
  const { map: cycleMap } = useCycle()
  const pmap = settings.showCycleOnCalendar === false ? {} : cycleMap

  const cells = useMemo(() => {
    const first = new Date(cursor)
    const offset = (first.getDay() + 6) % 7
    const start = new Date(first.getFullYear(), first.getMonth(), 1 - offset)
    return Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d })
  }, [cursor])

  const special = (iso) => {
    const out = []
    if (settings.startDate && iso >= settings.startDate) {
      if (iso.slice(5) === settings.startDate.slice(5) && iso !== settings.startDate) out.push({ emoji: '💍', title: 'Our anniversary' })
      else if (iso.slice(8) === settings.startDate.slice(8) && iso !== settings.startDate) out.push({ emoji: '🌹', title: 'Monthsary' })
      if (iso === settings.startDate) out.push({ emoji: '❤️', title: 'The day it all started' })
    }
    return out
  }
  const dayEvents = (iso) => events.filter((e) => occursOn(e.data, iso))
  const dayMems = (iso) => memories.filter((m) => m.data.date === iso)

  const move = (n) => setCursor((c) => new Date(c.getFullYear(), c.getMonth() + n, 1))
  const selEvents = dayEvents(sel), selMems = dayMems(sel), selSpecial = special(sel)
  const next = upcoming(settings, events, 10)

  return (
    <>
      <PageHead title="Calendar" />
      <div className="panel">
        <div className="cal-head">
          <button className="icon-btn" onClick={() => move(-1)} aria-label="Previous month"><Icon name="left" /></button>
          <h2>{cursor.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h2>
          <button className="icon-btn" onClick={() => move(1)} aria-label="Next month"><Icon name="right" /></button>
        </div>
        <div className="cal" role="grid">
          {DOW.map((d) => <div key={d} className="dow">{d}</div>)}
          {cells.map((d) => {
            const iso = toISO(d)
            const ev = dayEvents(iso).length + special(iso).length
            const mem = dayMems(iso).length
            const cls = ['day', d.getMonth() !== cursor.getMonth() && 'out', iso === today && 'today', iso === sel && 'sel', pmap[iso]].filter(Boolean).join(' ')
            return (
              <button key={iso} className={cls} onClick={() => setSel(iso)} aria-label={`${fmt(iso)}${ev ? `, ${ev} events` : ''}`} aria-pressed={iso === sel}>
                {d.getDate()}
                {(ev > 0 || mem > 0) && <span className="dots">{ev > 0 && <i />}{mem > 0 && <i className="m" />}</span>}
              </button>
            )
          })}
        </div>
        <div className="legend">
          <span><i className="dot" />Event</span>
          <span><i className="dot m" />Memory</span>
          {Object.keys(pmap).length > 0 && <>
            <span><i className="sw period" />Period</span>
            <span><i className="sw predicted" />Expected</span>
            <span><i className="sw fertile" />Fertile</span>
          </>}
        </div>
      </div>

      <section className="section">
        <div className="section-head"><h2>{sel === today ? 'Today' : fmt(sel, { weekday: 'long', month: 'long', day: 'numeric' })}</h2>
          <button className="link" onClick={() => setEditing({ data: { date: sel } })}>Add event</button>
        </div>
        {selEvents.length + selMems.length + selSpecial.length === 0 && !pmap[sel] ? (
          <p className="muted small">Nothing planned.</p>
        ) : (
          <div className="rows">
            {selSpecial.map((s) => <div key={s.title} className="rowi"><span className="emoji">{s.emoji}</span><span className="t">{s.title}</span></div>)}
            {pmap[sel] && <div className="rowi"><span className="ic" aria-hidden="true"><Icon name="drop" /></span><span className="t">{PERIOD_LABEL[pmap[sel]]}</span></div>}
            {selEvents.map((e) => (
              <button key={e.id} className="rowi" onClick={() => setEditing(e)}>
                <span className="emoji">{e.data.emoji || '📅'}</span>
                <div><div className="t">{e.data.title}</div>{(e.data.time || e.data.note) && <div className="s">{[e.data.time && fmtTime(e.data.time), e.data.note].filter(Boolean).join(', ')}</div>}</div>
                {e.data.repeat && e.data.repeat !== 'none' && <span className="end tiny muted">Every {e.data.repeat === 'yearly' ? 'year' : 'month'}</span>}
              </button>
            ))}
            {selMems.map((m) => <div key={m.id} className="rowi"><span className="ic" aria-hidden="true"><Icon name="photo" /></span><span className="t">{m.data.title}</span></div>)}
          </div>
        )}
      </section>

      {next.length > 0 && (
        <section className="section">
          <div className="section-head"><h2>Countdowns</h2></div>
          <div className="rows">
            {next.map((e) => (
              <button key={e.id + e.date} className="rowi" onClick={() => e.item && setEditing(e.item)} disabled={!e.item}>
                <span className="emoji">{e.emoji}</span>
                <div><div className="t">{e.title}</div><div className="s">{fmt(e.date)}</div></div>
                <span className="end"><b className="display" style={{ fontSize: '1.3rem' }}>{e.days === 0 ? 'Today' : e.days}</b>{e.days > 0 && <div className="tiny muted">days</div>}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <Fab label="Add event" onClick={() => setEditing({ data: { date: sel } })} />
      {editing && <EventSheet item={editing} onClose={() => setEditing(null)} />}
    </>
  )
}

function EventSheet({ item, onClose }) {
  const { add, update, remove } = useStore()
  const isNew = !item.id
  const [v, setV, bind] = useForm({ title: '', emoji: '📅', repeat: 'none', note: '', ...item.data })
  const save = async () => {
    if (!v.title.trim() || !v.date) return
    const data = { ...v, title: v.title.trim() }
    if (isNew) await add('event', data); else await update(item.id, data)
    onClose()
  }
  return (
    <Sheet title={isNew ? 'New event' : 'Edit event'} onClose={onClose}>
      <div className="chips" style={{ marginBottom: 14 }}>
        {EVENT_EMOJI.map((e) => <button key={e} className={`chip ${v.emoji === e ? 'on' : ''}`} onClick={() => setV((s) => ({ ...s, emoji: e }))} aria-label={`Icon ${e}`}>{e}</button>)}
      </div>
      <Field label="What"><input {...bind('title')} placeholder="Avi's birthday" maxLength={80} /></Field>
      <div className="two">
        <Field label="Date"><DateInput type="date" required {...bind('date')} /></Field>
        <Field label="Time"><DateInput type="time" {...bind('time')} /></Field>
      </div>
      <div className="two">
        <Field label="Repeats">
          <select {...bind('repeat')}><option value="none">Never</option><option value="yearly">Every year</option><option value="monthly">Every month</option></select>
        </Field>
        <Field label="Note"><input {...bind('note')} placeholder="Optional" /></Field>
      </div>
      <div className="sheet-actions">
        {!isNew && <DeleteButton onConfirm={() => { remove(item.id); onClose() }} />}
        <button className="btn" onClick={save} disabled={!v.title.trim() || !v.date}>Save event</button>
      </div>
    </Sheet>
  )
}
