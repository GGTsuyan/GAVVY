import { useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { addDays, daysBetween, fmt, fmtShort, todayISO } from '../lib/dates'
import { cycleStats } from '../lib/period'
import { SYMPTOMS } from '../lib/content'
import { DeleteButton, Empty, Field, Icon, PageHead, Sheet, useForm, useToast } from '../components/ui'

const CARE = {
  Period: 'Warm drinks, a heating pad, comfort food and extra patience go a long way.',
  Follicular: 'Energy is usually rising. A good time for active dates and trying new things.',
  'Fertile window': 'Often a high-energy, social stretch of the cycle.',
  Ovulation: 'Often a high-energy, social stretch of the cycle.',
  Luteal: 'Energy can dip and moods can shift. Cozy nights in and kind words help.',
}

export default function Period() {
  const { list, add, update, settings, saveSettings } = useStore()
  const toast = useToast()
  const today = todayISO()
  const logs = list('period')
  const stats = useMemo(() => cycleStats(logs.map((l) => ({ ...l.data, id: l.id })), settings.cycleLength, settings.periodLength), [logs, settings])
  const [editing, setEditing] = useState(null)
  const [symOpen, setSymOpen] = useState(false)
  const lastItem = stats.last && logs.find((l) => l.id === stats.last.id)
  const ongoing = lastItem && !lastItem.data.end && daysBetween(lastItem.data.start, today) < 12
  const untilNext = stats.nextStart ? daysBetween(today, stats.nextStart) : null
  const symptomsToday = list('symptom').find((s) => s.data.date === today)

  const start = async () => { await add('period', { start: today }); toast('Period logged') }
  const end = async () => { await update(lastItem.id, { end: today }); toast('Marked as ended') }

  const R = 96, C = 2 * Math.PI * R
  const progress = stats.cycleDay ? Math.min(1, stats.cycleDay / stats.cycle) : 0

  return (
    <>
      <PageHead title="Cycle" sub={stats.hasHistory ? `Average cycle ${stats.cycle} days, period ${stats.length} days` : 'Predictions improve after two logged periods'} />

      {!stats.last ? (
        <Empty emoji="🌸" title="Log the first period" text="Tap below on the day it starts. Predictions appear right away." action={
          <div className="row" style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
            <button className="btn" onClick={start}>It started today</button>
            <button className="btn ghost" onClick={() => setEditing({ data: { start: today } })}>Pick a date</button>
          </div>} />
      ) : (
        <>
          <div className="ring-wrap">
            <div className="ring">
              <svg viewBox="0 0 220 220" aria-hidden="true">
                <circle cx="110" cy="110" r={R} fill="none" stroke="var(--paper-2)" strokeWidth="14" />
                <circle cx="110" cy="110" r={R} fill="none" stroke="var(--accent)" strokeWidth="14" strokeLinecap="round" strokeDasharray={`${C * progress} ${C}`} />
              </svg>
              <div className="c">
                {ongoing ? (
                  <><div className="lbl">Period</div><div className="big">Day {daysBetween(lastItem.data.start, today) + 1}</div></>
                ) : untilNext > 0 ? (
                  <><div className="lbl">Next period in</div><div className="big">{untilNext}</div><div className="lbl">days, around {fmtShort(stats.nextStart)}</div></>
                ) : (
                  <><div className="lbl">Period expected</div><div className="big">{untilNext === 0 ? 'Today' : `${-untilNext}d late`}</div></>
                )}
                {stats.phase && !ongoing && <div className="ph">Cycle day {stats.cycleDay}, {stats.phase.toLowerCase()}</div>}
              </div>
            </div>
          </div>

          <div className="row" style={{ justifyContent: 'center', margin: '14px 0 6px', flexWrap: 'wrap' }}>
            {ongoing ? <button className="btn" onClick={end}>Period ended today</button> : <button className="btn" onClick={start}>Period started today</button>}
            <button className="btn ghost" onClick={() => setSymOpen(true)}>{symptomsToday ? 'Edit today’s log' : 'Log symptoms'}</button>
          </div>

          {stats.phase && CARE[stats.phase] && (
            <div className="panel section" style={{ background: 'var(--p1-soft)', border: 0 }}>
              <b className="display">Care tip</b>
              <p className="small" style={{ marginTop: 4 }}>{CARE[stats.phase]}</p>
            </div>
          )}

          <section className="section">
            <div className="section-head"><h2>Coming up</h2></div>
            <div className="rows">
              <div className="rowi"><span className="emoji">🩸</span><div className="grow"><div className="t">Next period</div><div className="s">{fmt(stats.nextStart)}</div></div></div>
              <div className="rowi"><span className="emoji">🌱</span><div className="grow"><div className="t">Fertile window</div><div className="s">{fmtShort(stats.fertileStart)} to {fmtShort(stats.fertileEnd)}</div></div></div>
              <div className="rowi"><span className="emoji">🥚</span><div className="grow"><div className="t">Ovulation (estimate)</div><div className="s">{fmt(stats.ovulation)}</div></div></div>
            </div>
            <p className="tiny muted" style={{ marginTop: 8 }}>Estimates only. Not for contraception or medical decisions.</p>
          </section>

          <section className="section">
            <div className="section-head"><h2>History</h2><button className="link" onClick={() => setEditing({ data: { start: today } })}>Add past period</button></div>
            <div className="rows">
              {[...stats.sorted].reverse().map((p, i, arr) => {
                const item = logs.find((l) => l.id === p.id)
                const prev = arr[i + 1]
                return (
                  <button key={p.id} className="rowi" onClick={() => setEditing(item)}>
                    <div className="grow"><div className="t">{fmt(p.start)}</div><div className="s">{p.end ? `${daysBetween(p.start, p.end) + 1} days` : 'Ongoing or no end logged'}</div></div>
                    {prev && <span className="end small muted">{daysBetween(prev.start, p.start)}-day cycle</span>}
                  </button>
                )
              })}
            </div>
          </section>
        </>
      )}

      <section className="section">
        <div className="section-head"><h2>Settings</h2></div>
        <div className="panel">
          <div className="two">
            <Field label="Usual cycle (days)"><input type="number" min="15" max="60" key={`c${settings.cycleLength}`} defaultValue={settings.cycleLength} onBlur={(e) => { const n = Number(e.target.value); if (n >= 15 && n <= 60 && n !== settings.cycleLength) saveSettings({ cycleLength: n }) }} /></Field>
            <Field label="Usual period (days)"><input type="number" min="1" max="14" key={`p${settings.periodLength}`} defaultValue={settings.periodLength} onBlur={(e) => { const n = Number(e.target.value); if (n >= 1 && n <= 14 && n !== settings.periodLength) saveSettings({ periodLength: n }) }} /></Field>
          </div>
          <label className="row small"><input type="checkbox" checked={settings.showCycleOnCalendar !== false} onChange={(e) => saveSettings({ showCycleOnCalendar: e.target.checked })} /> Show on the shared calendar</label>
          <p className="tiny muted" style={{ marginTop: 8 }}>Used until there are two logged periods, then the real average takes over.</p>
        </div>
      </section>

      {editing && <PeriodSheet item={editing} onClose={() => setEditing(null)} />}
      {symOpen && <SymptomSheet existing={symptomsToday} onClose={() => setSymOpen(false)} />}
    </>
  )
}

function PeriodSheet({ item, onClose }) {
  const { add, update, remove } = useStore()
  const [v, , bind] = useForm({ start: '', end: '', ...item.data })
  const save = async () => {
    if (!v.start) return
    const data = { start: v.start, end: v.end && v.end >= v.start ? v.end : '' }
    if (item.id) await update(item.id, data); else await add('period', data)
    onClose()
  }
  return (
    <Sheet title={item.id ? 'Edit period' : 'Add period'} onClose={onClose}>
      <div className="two">
        <Field label="Started"><input type="date" {...bind('start')} max={todayISO()} /></Field>
        <Field label="Ended"><input type="date" {...bind('end')} min={v.start} max={addDays(todayISO(), 0)} /></Field>
      </div>
      <div className="sheet-actions">
        {item.id && <DeleteButton onConfirm={() => { remove(item.id); onClose() }} />}
        <button className="btn" onClick={save} disabled={!v.start}>Save</button>
      </div>
    </Sheet>
  )
}

function SymptomSheet({ existing, onClose }) {
  const { add, update } = useStore()
  const [tags, setTags] = useState(existing?.data.tags || [])
  const [note, setNote] = useState(existing?.data.note || '')
  const toggle = (t) => setTags((xs) => (xs.includes(t) ? xs.filter((x) => x !== t) : [...xs, t]))
  const save = async () => {
    const data = { date: todayISO(), tags, note: note.trim() }
    if (existing) await update(existing.id, data); else await add('symptom', data)
    onClose()
  }
  return (
    <Sheet title="How's your body today?" onClose={onClose}>
      <div className="chips" style={{ marginBottom: 16 }}>
        {SYMPTOMS.map((s) => <button key={s} className={`chip ${tags.includes(s) ? 'on' : ''}`} onClick={() => toggle(s)} aria-pressed={tags.includes(s)}>{s}</button>)}
      </div>
      <Field label="Note"><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" /></Field>
      <button className="btn block" onClick={save}><Icon name="check" />Save log</button>
    </Sheet>
  )
}
