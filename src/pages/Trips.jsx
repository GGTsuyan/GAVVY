import { useState } from 'react'
import { useStore } from '../lib/store'
import { addDays, daysBetween, fmt, fmtShort, todayISO } from '../lib/dates'
import { Check, DateInput, DeleteButton, EmojiPick, Empty, Fab, Field, Icon, PageHead, Sheet, useForm } from '../components/ui'

const money = (n, cur = '₱') => `${cur}${Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`

export default function Trips() {
  const { list } = useStore()
  const [openId, setOpenId] = useState(null)
  const [editing, setEditing] = useState(null)
  const trips = [...list('trip')].sort((a, b) => (a.data.start || '9').localeCompare(b.data.start || '9'))
  const today = todayISO()
  const current = openId && trips.find((t) => t.id === openId)
  if (current) return <TripDetail trip={current} onBack={() => setOpenId(null)} onEdit={() => setEditing(current)} editing={editing} setEditing={setEditing} />

  const upcomingTrips = trips.filter((t) => !t.data.end || t.data.end >= today)
  const past = trips.filter((t) => t.data.end && t.data.end < today).reverse()
  const row = (t) => {
    const d = t.data
    const until = d.start ? daysBetween(today, d.start) : null
    return (
      <button key={t.id} className="rowi" onClick={() => setOpenId(t.id)}>
        <span className="emoji">{d.emoji || '✈️'}</span>
        <div><div className="t">{d.name}</div><div className="s">{d.start ? `${fmtShort(d.start)}${d.end ? ` to ${fmtShort(d.end)}` : ''}` : 'No dates yet'}</div></div>
        {until !== null && until > 0 && <span className="end small muted">in {until} days</span>}
        {until !== null && until <= 0 && d.end >= today && <span className="end small" style={{ color: 'var(--accent)', fontWeight: 600 }}>Happening now</span>}
      </button>
    )
  }
  return (
    <>
      <PageHead title="Trips" sub="Plan the next adventure" />
      {!trips.length ? (
        <Empty title="No trips planned" text="Add a trip to track the budget, packing and day plans together." action={<button className="btn" onClick={() => setEditing('new')}>Plan a trip</button>} />
      ) : (
        <>
          {upcomingTrips.length > 0 && <div className="rows">{upcomingTrips.map(row)}</div>}
          {past.length > 0 && <><h2 style={{ margin: '28px 0 10px' }}>Past trips</h2><div className="rows">{past.map(row)}</div></>}
        </>
      )}
      <Fab label="Plan a trip" onClick={() => setEditing('new')} />
      {editing && <TripEditor trip={editing === 'new' ? null : editing} onClose={(id) => { setEditing(null); if (id) setOpenId(id) }} />}
    </>
  )
}

function TripEditor({ trip, onClose }) {
  const { add, update, remove, list } = useStore()
  const [v, setV, bind] = useForm(trip?.data || { name: '', emoji: '✈️', start: '', end: '', budget: '', currency: '₱' })
  const save = async () => {
    if (!v.name.trim()) return
    const data = { ...v, name: v.name.trim(), budget: Number(v.budget) || 0 }
    if (trip) { await update(trip.id, data); onClose() } else { const r = await add('trip', data); onClose(r?.id) }
  }
  const del = async () => {
    for (const s of list('trip-item').filter((x) => x.data.trip === trip.id)) remove(s.id)
    await remove(trip.id); onClose()
  }
  return (
    <Sheet title={trip ? 'Edit trip' : 'New trip'} onClose={() => onClose()}>
      <Field label="Where to"><input {...bind('name')} placeholder="Baguio weekend" /></Field>
      <div className="field"><span className="field-l">Pick an icon</span><EmojiPick value={v.emoji} onChange={(e) => setV((s) => ({ ...s, emoji: e }))} options={['✈️', '🏖️', '🏔️', '🏙️', '🚗', '🚆', '⛺', '🗼', '🎢', '🍜', '🌸', '❤️']} /></div>
      <div className="two">
        <Field label="From"><DateInput type="date" required {...bind('start')} /></Field>
        <Field label="To"><DateInput type="date" {...bind('end')} min={v.start} /></Field>
      </div>
      <div className="row">
        <Field label="Currency" help="Change this if the trip is abroad, for example ¥ for Japan."><input {...bind('currency')} style={{ width: 72, textAlign: 'center' }} maxLength={3} /></Field>
        <div className="grow"><Field label="Budget" help="How much you plan to spend in total. Expenses you log on the trip count against it, so you can see what's left."><input type="number" inputMode="decimal" {...bind('budget')} placeholder="0" /></Field></div>
      </div>
      <div className="sheet-actions">
        {trip && <DeleteButton label="Delete trip" onConfirm={del} />}
        <button className="btn" onClick={save} disabled={!v.name.trim()}>Save trip</button>
      </div>
    </Sheet>
  )
}

function TripDetail({ trip, onBack, onEdit, editing, setEditing }) {
  const { list, add, update, remove, nameOf } = useStore()
  const [tab, setTab] = useState('plan')
  const d = trip.data
  const sub = list('trip-item').filter((x) => x.data.trip === trip.id)
  const expenses = sub.filter((x) => x.data.type === 'expense')
  const packing = sub.filter((x) => x.data.type === 'pack').sort((a, b) => a.created_at.localeCompare(b.created_at))
  const plan = sub.filter((x) => x.data.type === 'plan').sort((a, b) => `${a.data.day}${a.data.time || ''}`.localeCompare(`${b.data.day}${b.data.time || ''}`))
  const spent = expenses.reduce((s, e) => s + Number(e.data.amount || 0), 0)
  const pct = d.budget ? Math.min(100, (spent / d.budget) * 100) : 0
  const cur = d.currency || '₱'
  const days = d.start && d.end ? Array.from({ length: daysBetween(d.start, d.end) + 1 }, (_, i) => addDays(d.start, i)) : []

  const [line, setLine] = useState({ text: '', amount: '', day: days[0] || '', time: '' })
  const addLine = async (e) => {
    e.preventDefault()
    if (!line.text.trim()) return
    if (tab === 'money') { if (!Number(line.amount)) return; await add('trip-item', { trip: trip.id, type: 'expense', label: line.text.trim(), amount: Number(line.amount) }) }
    if (tab === 'pack') await add('trip-item', { trip: trip.id, type: 'pack', text: line.text.trim(), done: false })
    if (tab === 'plan') await add('trip-item', { trip: trip.id, type: 'plan', text: line.text.trim(), day: line.day || '', time: line.time })
    setLine((l) => ({ ...l, text: '', amount: '', time: '' }))
  }

  return (
    <>
      <button className="btn ghost sm" onClick={onBack} style={{ marginBottom: 14 }}><Icon name="left" />All trips</button>
      <header className="page-head">
        <div><h1>{d.emoji} {d.name}</h1><p>{d.start ? `${fmt(d.start)}${d.end ? ` to ${fmt(d.end)}` : ''}` : 'No dates yet'}</p></div>
        <button className="icon-btn" onClick={onEdit} aria-label="Edit trip"><Icon name="edit" /></button>
      </header>

      {d.budget > 0 && (
        <div className="panel" style={{ marginBottom: 18 }}>
          <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
            <span className="small muted">Spent</span>
            <span className="money"><b>{money(spent, cur)}</b> <span className="muted">of {money(d.budget, cur)}</span></span>
          </div>
          <div className="progress"><i style={{ width: `${pct}%`, background: spent > d.budget ? 'var(--danger)' : undefined }} /></div>
          <p className="tiny muted" style={{ marginTop: 6 }}>{spent > d.budget ? `${money(spent - d.budget, cur)} over budget` : `${money(d.budget - spent, cur)} left`}</p>
        </div>
      )}

      <div className="seg" role="tablist">
        {[['plan', 'Plan'], ['pack', 'Packing'], ['money', 'Expenses']].map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)} role="tab" aria-selected={tab === k}>{l}</button>)}
      </div>

      <form onSubmit={addLine} style={{ display: 'grid', gap: 8, marginBottom: 14 }}>
        {tab === 'plan' && days.length > 0 && (
          <div className="two">
            <select className="input" value={line.day} onChange={(e) => setLine({ ...line, day: e.target.value })} aria-label="Day">
              {days.map((x, i) => <option key={x} value={x}>Day {i + 1}, {fmtShort(x)}</option>)}
            </select>
            <DateInput className="input" type="time" value={line.time} onChange={(e) => setLine({ ...line, time: e.target.value })} aria-label="Time" />
          </div>
        )}
        <div className="row">
          <input className="input grow" value={line.text} onChange={(e) => setLine({ ...line, text: e.target.value })}
            placeholder={tab === 'plan' ? 'Breakfast at the night market' : tab === 'pack' ? 'Sunscreen' : 'Hotel deposit'} aria-label="Item" />
          {tab === 'money' && <input className="input" style={{ width: 110 }} type="number" inputMode="decimal" value={line.amount} onChange={(e) => setLine({ ...line, amount: e.target.value })} placeholder="Amount" aria-label="Amount" />}
          <button className="btn" aria-label="Add"><Icon name="plus" /></button>
        </div>
      </form>

      {tab === 'plan' && (plan.length ? (
        <div className="rows">{plan.map((p) => (
          <div key={p.id} className="rowi">
            <div className="grow"><div className="t">{p.data.text}</div><div className="s">{p.data.day ? `Day ${days.indexOf(p.data.day) + 1}, ${fmtShort(p.data.day)}` : 'Anytime'}{p.data.time ? ` at ${p.data.time}` : ''}</div></div>
            <button className="icon-btn" onClick={() => remove(p.id)} aria-label="Delete"><Icon name="trash" /></button>
          </div>))}
        </div>) : <p className="muted small">Add stops, meals and activities for each day.</p>)}

      {tab === 'pack' && (packing.length ? (
        <div className="rows">{packing.map((p) => (
          <div key={p.id} className={`rowi ${p.data.done ? 'done' : ''}`}>
            <Check on={p.data.done} onClick={() => update(p.id, { done: !p.data.done })} label="Packed" />
            <span className="t grow">{p.data.text}</span>
            <button className="icon-btn" onClick={() => remove(p.id)} aria-label="Delete"><Icon name="trash" /></button>
          </div>))}
        </div>) : <p className="muted small">Build a packing list you can both tick off.</p>)}

      {tab === 'money' && (expenses.length ? (
        <div className="rows">{expenses.map((x) => (
          <div key={x.id} className="rowi">
            <div className="grow"><div className="t">{x.data.label}</div><div className={`tiny p${x.created_by}`} style={{ color: 'var(--p)' }}>Paid by {nameOf(x.created_by)}</div></div>
            <span className="money">{money(x.data.amount, cur)}</span>
            <button className="icon-btn" onClick={() => remove(x.id)} aria-label="Delete"><Icon name="trash" /></button>
          </div>))}
        </div>) : <p className="muted small">Log what you spend to keep the budget honest.</p>)}

      {editing && <TripEditor trip={editing} onClose={() => setEditing(null)} />}
    </>
  )
}
