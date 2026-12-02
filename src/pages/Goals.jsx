import { useEffect, useState } from 'react'
import { useStore } from '../lib/store'
import { fmt, relDays } from '../lib/dates'
import { DeleteButton, Empty, Fab, Field, Icon, PageHead, Sheet, useForm } from '../components/ui'

export default function Goals() {
  const { list, update, meSlot, partnerSlot, nameOf } = useStore()
  const [editing, setEditing] = useState(null)
  const goals = list('goal')
  const active = goals.filter((g) => (g.data.current || 0) < g.data.target)
  const reached = goals.filter((g) => (g.data.current || 0) >= g.data.target)

  // group answers by date, newest first
  const byDate = {}
  for (const a of list('answer')) (byDate[a.data.date] ||= { q: a.data.q, list: [] }).list.push(a)
  const dates = Object.keys(byDate).sort().reverse()

  useEffect(() => { if (location.hash === '#answers') document.getElementById('answers')?.scrollIntoView() }, [])

  const step = (g, d) => update(g.id, { current: Math.max(0, Math.min(g.data.target, (g.data.current || 0) + d * (g.data.step || 1))) })
  const card = (g) => {
    const pct = Math.round(((g.data.current || 0) / g.data.target) * 100)
    return (
      <div key={g.id} className="rowi" style={{ display: 'block' }}>
        <div className="row">
          <span className="emoji">{g.data.emoji || '🎯'}</span>
          <button className="grow" style={{ textAlign: 'left' }} onClick={() => setEditing(g)}>
            <div className="t">{g.data.title}</div>
            <div className="s">{g.data.unit ? `${(g.data.current || 0).toLocaleString()} of ${g.data.target.toLocaleString()} ${g.data.unit}` : `${pct}%`}{g.data.deadline ? `, due ${relDays(g.data.deadline)}` : ''}</div>
          </button>
          <button className="icon-btn" onClick={() => step(g, -1)} aria-label="Decrease">−</button>
          <button className="icon-btn" onClick={() => step(g, 1)} aria-label="Increase"><Icon name="plus" /></button>
        </div>
        <div className="progress" style={{ marginTop: 10 }}><i style={{ width: `${pct}%` }} /></div>
      </div>
    )
  }

  return (
    <>
      <PageHead title="Goals" sub="Things we're working toward" />
      {!goals.length ? (
        <Empty emoji="🎯" title="Set a goal together" text="Savings for a trip, books to read, workouts. Track progress side by side." action={<button className="btn" onClick={() => setEditing('new')}>Add goal</button>} />
      ) : (
        <>
          {active.length > 0 && <div className="rows">{active.map(card)}</div>}
          {reached.length > 0 && <><p className="small muted" style={{ margin: '20px 0 8px' }}>Reached 🎉</p><div className="rows">{reached.map(card)}</div></>}
        </>
      )}

      <section className="section" id="answers">
        <div className="section-head"><h2>Our answers</h2></div>
        {!dates.length ? <p className="muted small">Answer today's question on the home screen to start your collection.</p> : (
          <div className="rows">
            {dates.map((d) => {
              const g = byDate[d]
              const mine = g.list.find((a) => a.created_by === meSlot)
              const theirs = g.list.find((a) => a.created_by === partnerSlot)
              return (
                <div key={d} className="rowi" style={{ display: 'block' }}>
                  <div className="tiny muted">{fmt(d)}</div>
                  <div className="display ital" style={{ margin: '2px 0 8px', fontSize: '1.05rem' }}>{g.q}</div>
                  {[[meSlot, mine], [partnerSlot, theirs]].map(([slot, a]) => (
                    <div key={slot} className={`p${slot}`} style={{ marginTop: 4 }}>
                      <span className="who">{nameOf(slot)}</span>
                      <div className="small">{a ? (mine ? a.data.text : 'Answer this one to see it') : <span className="muted">No answer</span>}</div>
                    </div>
                  ))}
                </div>
              )
            })}
          </div>
        )}
      </section>

      <Fab label="Add goal" onClick={() => setEditing('new')} />
      {editing && <GoalSheet goal={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  )
}

function GoalSheet({ goal, onClose }) {
  const { add, update, remove } = useStore()
  const [v, , bind] = useForm(goal?.data || { title: '', emoji: '🎯', target: 100, current: 0, unit: '', step: 1, deadline: '' })
  const save = async () => {
    if (!v.title.trim() || !(Number(v.target) > 0)) return
    const data = { ...v, title: v.title.trim(), target: Number(v.target), current: Number(v.current) || 0, step: Number(v.step) || 1 }
    if (goal) await update(goal.id, data); else await add('goal', data)
    onClose()
  }
  return (
    <Sheet title={goal ? 'Edit goal' : 'New goal'} onClose={onClose}>
      <div className="row"><Field label="Icon"><input {...bind('emoji')} style={{ width: 64, textAlign: 'center' }} maxLength={4} /></Field>
        <div className="grow"><Field label="Goal"><input {...bind('title')} placeholder="Save for Japan" /></Field></div></div>
      <div className="two">
        <Field label="Target"><input type="number" inputMode="decimal" {...bind('target')} /></Field>
        <Field label="Unit"><input {...bind('unit')} placeholder="pesos, books, km" /></Field>
      </div>
      <div className="two">
        <Field label="Progress so far"><input type="number" inputMode="decimal" {...bind('current')} /></Field>
        <Field label="Each + adds"><input type="number" inputMode="decimal" {...bind('step')} /></Field>
      </div>
      <Field label="Deadline"><input type="date" {...bind('deadline')} /></Field>
      <div className="sheet-actions">
        {goal && <DeleteButton onConfirm={() => { remove(goal.id); onClose() }} />}
        <button className="btn" onClick={save}>Save goal</button>
      </div>
    </Sheet>
  )
}
