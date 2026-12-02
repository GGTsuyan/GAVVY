import { useEffect, useState } from 'react'
import { useStore } from '../lib/store'
import { fmt, relDays } from '../lib/dates'
import { DateInput, DeleteButton, Empty, Fab, Field, Help, Icon, PageHead, Sheet, useForm, useNewParam } from '../components/ui'

const num = (n) => Number(n || 0).toLocaleString()
const stepText = (d, cur) => { const k = kindOf(d); const n = d.step || 1; return k === 'money' ? `${cur}${num(n)}` : k === 'percent' ? `${n}%` : num(n) }
const progressText = (d, cur, pct) => {
  const k = kindOf(d)
  if (k === 'money') return `${cur}${num(d.current)} of ${cur}${num(d.target)} · ${pct}%`
  if (k === 'percent') return `${pct}% done`
  return `${num(d.current)} of ${num(d.target)} ${d.unit}`
}

export default function Goals() {
  const { list, update, meSlot, partnerSlot, nameOf, settings } = useStore()
  const cur = settings.currency || '₱'
  const [editing, setEditing] = useState(null)
  useNewParam(() => setEditing('new'))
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
            <div className="s">{progressText(g.data, cur, pct)}{g.data.deadline ? ` · due ${relDays(g.data.deadline)}` : ''}</div>
          </button>
          <button className="icon-btn" onClick={() => step(g, -1)} aria-label={`Take away ${stepText(g.data, cur)}`}>−</button>
          <button className="step-btn" onClick={() => step(g, 1)} aria-label={`Add ${stepText(g.data, cur)}`}>+{stepText(g.data, cur)}</button>
        </div>
        <div className="progress" style={{ marginTop: 10 }}><i style={{ width: `${pct}%` }} /></div>
      </div>
    )
  }

  return (
    <>
      <PageHead title="Goals" sub="Things we're working toward" />
      {!goals.length ? (
        <Empty title="Set a goal together" text="Savings for a trip, books to read, workouts. Track progress side by side." action={<button className="btn" onClick={() => setEditing('new')}>Add goal</button>} />
      ) : (
        <>
          {active.length > 0 && <div className="rows">{active.map(card)}</div>}
          {reached.length > 0 && <><p className="small muted" style={{ margin: '20px 0 8px' }}>Reached</p><div className="rows">{reached.map(card)}</div></>}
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

const ICONS = ['✈️', '💰', '🏠', '📚', '🏃', '💍', '🎁', '🍜', '🐶', '❤️', '🎯', '⭐']
const KINDS = [
  { k: 'money', t: 'Money', s: 'Saving up' },
  { k: 'count', t: 'Count', s: 'Books, workouts' },
  { k: 'percent', t: 'Percent', s: 'Rough progress' },
]
// Older goals have no kind: guess it from the unit
const kindOf = (d) => d.kind || (d.unit === '%' ? 'percent' : d.unit ? 'count' : 'percent')

function GoalSheet({ goal, onClose }) {
  const { add, update, remove, settings } = useStore()
  const cur = settings.currency || '₱'
  const [v, setV, bind] = useForm(goal ? { ...goal.data, kind: kindOf(goal.data) } : { title: '', emoji: '✈️', kind: 'money', target: '', current: '', unit: '', step: '', deadline: '' })
  const pickKind = (k) => setV((s) => ({ ...s, kind: k, ...(k === 'percent' ? { target: 100, unit: '%' } : { unit: k === 'money' ? '' : s.unit === '%' ? '' : s.unit }) }))
  const target = Number(v.target)
  const save = async () => {
    if (!v.title.trim() || !(target > 0)) return
    const step = Number(v.step) || (v.kind === 'money' ? Math.max(1, Math.round(target / 20)) : v.kind === 'percent' ? 10 : 1)
    const data = { ...v, title: v.title.trim(), target: v.kind === 'percent' ? 100 : target, current: Number(v.current) || 0, step, unit: v.kind === 'money' ? cur : v.kind === 'percent' ? '%' : v.unit.trim() }
    if (goal) await update(goal.id, data); else await add('goal', data)
    onClose()
  }
  const unitWord = v.kind === 'money' ? cur : v.kind === 'percent' ? '%' : v.unit || 'things'
  return (
    <Sheet title={goal ? 'Edit goal' : 'New goal'} onClose={onClose}>
      <Field label="What's the goal?"><input {...bind('title')} placeholder="Trip to Japan" maxLength={60} /></Field>
      <div className="field">
        <span className="field-l">Pick an icon</span>
        <div className="icon-pick">
          {ICONS.map((e) => <button key={e} type="button" className={v.emoji === e ? 'on' : ''} onClick={() => setV((s) => ({ ...s, emoji: e }))} aria-label={`Icon ${e}`} aria-pressed={v.emoji === e}>{e}</button>)}
        </div>
      </div>
      <div className="field">
        <span className="field-l">How do you measure it?<Help>Money is for saving up. Count is for things you tally, like books read or gym visits. Percent is for goals you just estimate, like “wedding planning is about 40% done”.</Help></span>
        <div className="kind-pick">
          {KINDS.map((k) => (
            <button key={k.k} type="button" className={v.kind === k.k ? 'on' : ''} onClick={() => pickKind(k.k)} aria-pressed={v.kind === k.k}>
              <b>{k.t}</b><span>{k.s}</span>
            </button>
          ))}
        </div>
      </div>
      {v.kind === 'money' && (
        <div className="two">
          <Field label="How much do you need?"><div className="affix"><span>{cur}</span><input type="number" inputMode="decimal" {...bind('target')} placeholder="50000" /></div></Field>
          <Field label="Saved so far"><div className="affix"><span>{cur}</span><input type="number" inputMode="decimal" {...bind('current')} placeholder="0" /></div></Field>
        </div>
      )}
      {v.kind === 'count' && (
        <>
          <Field label="What are you counting?" help="The word shown next to the number, like books, workouts, km or dates."><input {...bind('unit')} placeholder="books" maxLength={20} /></Field>
          <div className="two">
            <Field label={`How many ${v.unit || 'in total'}?`}><input type="number" inputMode="numeric" {...bind('target')} placeholder="12" /></Field>
            <Field label="Done so far"><input type="number" inputMode="numeric" {...bind('current')} placeholder="0" /></Field>
          </div>
        </>
      )}
      {v.kind === 'percent' && (
        <Field label="How far along are you? (%)"><input type="number" inputMode="numeric" min="0" max="100" {...bind('current')} placeholder="0" /></Field>
      )}
      <Field label="Each tap of + adds" help={`On the goals list, the + button adds this much in one tap, so you don't have to type. For example ${cur}500 if you usually save ${cur}500 at a time. Leave empty and we pick something sensible.`}>
        <div className="affix">{v.kind === 'money' && <span>{cur}</span>}<input type="number" inputMode="decimal" {...bind('step')} placeholder={v.kind === 'money' ? (target ? String(Math.max(1, Math.round(target / 20))) : '500') : v.kind === 'percent' ? '10' : '1'} />{v.kind !== 'money' && <span>{unitWord}</span>}</div>
      </Field>
      <Field label="Finish by (optional)" help="Set a date and the goal shows how many days are left."><DateInput type="date" {...bind('deadline')} /></Field>
      <div className="sheet-actions">
        {goal && <DeleteButton onConfirm={() => { remove(goal.id); onClose() }} />}
        <button className="btn" onClick={save} disabled={!v.title.trim() || !(v.kind === 'percent' || target > 0)}>Save goal</button>
      </div>
    </Sheet>
  )
}
