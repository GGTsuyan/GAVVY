import { useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { useCycle } from '../lib/useCycle'
import { addDays, daysBetween, fmt, fmtShort, toISO, todayISO } from '../lib/dates'
import { FLOWS, phaseOf, pregnancyChance, symptomPatterns } from '../lib/period'
import { CYCLE_MOODS, DISCHARGE, INTIMACY, SYMPTOMS } from '../lib/content'
import { DateInput, Empty, Field, Help, Icon, PageHead, Sheet, useNewParam, useToast } from '../components/ui'

const TIPS = {
  Period: { self: 'Rest when you can. Heat, water and iron-rich food help with cramps.', partner: "Bring warm drinks, a heating pad and {n}'s favorite snacks. Be extra patient." },
  'Period expected': { self: 'Your period could start any day. Keep pads or a cup with you.', partner: "{n}'s period could start any day. Stock up on comfort food." },
  Late: { self: 'Stress, travel and sleep can delay a period. Take a test if you might be pregnant.', partner: "{n}'s period is late. Ask gently how {n} feels and be supportive." },
  Follicular: { self: 'Energy usually rises now. Good days for workouts and plans.', partner: "{n}'s energy is usually rising now. Plan an active date." },
  'Fertile window': { self: 'Higher chance of pregnancy these days.', partner: 'Higher chance of pregnancy these days.' },
  Ovulation: { self: 'Estimated ovulation today. Highest chance of pregnancy.', partner: 'Estimated ovulation today. Highest chance of pregnancy.' },
  Luteal: { self: 'Energy can dip. Sleep, protein and gentle movement help.', partner: "{n}'s energy can dip now. Cozy nights in and kind words help." },
  PMS: { self: 'PMS days: cravings and mood swings are normal. Go easy on yourself.', partner: 'PMS days: {n} may feel moody or tired. Be gentle and bring treats.' },
}


export default function Period() {
  const { settings, saveSettings } = useStore()
  const { days, stats, map, logFor, saveDay, trackerName, trackerSlot, isTracker } = useCycle()
  const toast = useToast()
  const today = todayISO()
  const [logDate, setLogDate] = useState(null)
  const [editMode, setEditMode] = useState(false)
  const [adding, setAdding] = useState(false)
  useNewParam(() => setLogDate(today))
  const phase = phaseOf(stats)
  const todayLog = logFor(today)

  const startPeriod = async () => { await saveDay(today, { flow: 'medium' }); toast('Period logged. Log the flow each day it continues.') }

  return (
    <>
      <PageHead title="Cycle" sub={isTracker ? 'Your cycle' : `${trackerName}'s cycle`} />
      <FloImport logFor={logFor} saveDay={saveDay} name={trackerName} toast={toast} />

      {!stats.last ? (
        <Empty title="Log the first period" text="Tap below on the day it starts, or mark past period days on the calendar. Predictions appear right away." action={
          <div className="row" style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
            <button className="btn" onClick={startPeriod}>Period started today</button>
            <button className="btn ghost" onClick={() => setAdding(true)}>Add past periods</button>
          </div>} />
      ) : (
        <>
          <Ring stats={stats} phase={phase} />
          <div className="row" style={{ justifyContent: 'center', margin: '16px 0 4px', flexWrap: 'wrap' }}>
            {stats.ongoing
              ? <button className="btn" onClick={() => setLogDate(today)}>Log today's flow</button>
              : <button className="btn" onClick={startPeriod}>Period started today</button>}
            <button className="btn ghost" onClick={() => setLogDate(today)}><Icon name="plus" />{todayLog ? 'Edit today' : 'Log symptoms'}</button>
          </div>
          {phase && !stats.ongoing && <p className="small muted" style={{ textAlign: 'center', marginTop: 10 }}>Chance of pregnancy today: <b style={{ color: 'var(--ink)' }}>{pregnancyChance(phase)}</b><Help label="About the chance of pregnancy">A rough estimate from where you are in the cycle. It is highest in the fertile window around ovulation. Never rely on it as birth control.</Help></p>}
          {todayLog && <LogSummary log={todayLog} />}
          {phase && TIPS[phase] && (
            <div className="tip section">
              <b className="display">{isTracker ? 'For you today' : `How to care for ${trackerName}`}</b>
              <p className="small">{TIPS[phase][isTracker ? 'self' : 'partner'].replaceAll('{n}', trackerName)}</p>
            </div>
          )}
        </>
      )}

      <section className="section">
        <CycleCalendar map={map} logFor={logFor} editMode={editMode} setEditMode={setEditMode}
          onDay={(iso) => (editMode ? saveDay(iso, { flow: logFor(iso)?.flow && logFor(iso).flow !== 'spotting' ? '' : 'medium' }) : setLogDate(iso))} />
      </section>

      {stats.last && (
        <>
          <section className="section">
            <div className="section-head"><h2>Predictions</h2><Help label="How predictions work">Worked out from the periods you have logged. The more cycles you log, the more accurate they get. Until two periods are logged, the usual lengths in Settings below are used.</Help></div>
            <div className="rows">
              <Pred e="drop" t="Next period" s={stats.late ? `${fmt(stats.nextStart)}, ${stats.late} days late` : `${fmt(stats.nextStart)}, ${rel(stats.nextStart)}`} />
              <Pred e="moon" t="PMS" s={`${fmtShort(stats.pmsStart)} to ${fmtShort(stats.pmsEnd)}`} />
              <Pred e="spark" t="Fertile window" s={`${fmtShort(stats.fertileStart)} to ${fmtShort(stats.fertileEnd)}`} />
              <Pred e="target" t="Ovulation (estimate)" s={`${fmt(stats.ovulation)}, ${rel(stats.ovulation)}`} />
            </div>
            <p className="tiny muted" style={{ marginTop: 8 }}>Predictions are estimates from the logged history. Don't use them as birth control.</p>
          </section>
          <Insights stats={stats} days={days} />
          <History stats={stats} onAdd={() => setAdding(true)} />
        </>
      )}

      <section className="section">
        <div className="section-head"><h2>Settings</h2></div>
        <div className="panel">
          <Field label="Whose cycle is tracked">
            <select value={trackerSlot} onChange={(e) => saveSettings({ trackerSlot: e.target.value })}>
              <option value="1">{settings.name1}</option><option value="2">{settings.name2}</option>
            </select>
          </Field>
          {stats.hasHistory ? (
            <div className="avg-box">
              <div><span className="v">{stats.cycle}</span><span className="k">day cycle</span></div>
              <div><span className="v">{stats.length}</span><span className="k">day period</span></div>
              <p className="tiny muted">Averages from {isTracker ? 'your' : `${trackerName}'s`} logged periods. They update by themselves every time a new period is logged.</p>
            </div>
          ) : (
            <div className="two">
              <NumberSetting label="Cycle length" k="cycleLength" min={15} max={60} help="Days from the first day of one period to the first day of the next. 28 is common, anything from 21 to 35 is normal." />
              <NumberSetting label="Period length" k="periodLength" min={1} max={14} help="How many days bleeding usually lasts. Most periods last 3 to 7 days." />
            </div>
          )}
          <label className="row small" style={{ marginBottom: 10 }}><input type="checkbox" checked={!!settings.trackPill} onChange={(e) => saveSettings({ trackPill: e.target.checked })} /> Track birth control pill</label>
          <label className="row small"><input type="checkbox" checked={settings.showCycleOnCalendar !== false} onChange={(e) => saveSettings({ showCycleOnCalendar: e.target.checked })} /> Show on the shared calendar</label>
          {!stats.hasHistory && <p className="tiny muted" style={{ marginTop: 10 }}>These are only a starting guess. Once two periods are logged, the real averages replace them.</p>}
          {stats.last && <button className="btn ghost sm" style={{ marginTop: 14 }} onClick={() => copyReport(stats, days, trackerName, toast)}><Icon name="note" />Copy summary for a doctor</button>}
        </div>
      </section>

      {adding && <PastSheet logFor={logFor} saveDay={saveDay} toast={toast} onClose={() => setAdding(false)} />}
      {logDate && <DayLogSheet date={logDate} log={logFor(logDate)} stats={stats} onSave={saveDay} onClose={() => setLogDate(null)} trackPill={settings.trackPill} />}
    </>
  )
}

const rel = (d) => { const n = daysBetween(todayISO(), d); return n === 0 ? 'today' : n > 0 ? `in ${n} day${n === 1 ? '' : 's'}` : `${-n} day${n === -1 ? '' : 's'} ago` }
const Pred = ({ e, t, s }) => <div className="rowi"><span className="ic" aria-hidden="true"><Icon name={e} /></span><div className="grow"><div className="t">{t}</div><div className="s">{s}</div></div></div>

function NumberSetting({ label, k, min, max, help }) {
  const { settings, saveSettings } = useStore()
  return (
    <Field label={label} help={help}>
      <input type="number" min={min} max={max} key={`${k}${settings[k]}`} defaultValue={settings[k]}
        onBlur={(e) => { const n = Number(e.target.value); if (n >= min && n <= max && n !== settings[k]) saveSettings({ [k]: n }) }} />
    </Field>
  )
}

function Ring({ stats, phase }) {
  const today = todayISO()
  const untilNext = daysBetween(today, stats.nextStart)
  const n = stats.cycle
  const start = stats.last.start
  const periodEnd = addDays(start, stats.length - 1)
  // one tick per cycle day, coloured by what that day is
  const ticks = Array.from({ length: n }, (_, i) => {
    const iso = addDays(start, i)
    const kind = iso <= periodEnd ? 'period' : iso === stats.ovulation ? 'ovu' : iso >= stats.fertileStart && iso <= stats.fertileEnd ? 'fertile' : 'plain'
    const ang = (i / n) * 2 * Math.PI - Math.PI / 2
    const isToday = i + 1 === stats.cycleDay
    const r1 = isToday ? 74 : kind === 'plain' ? 86 : 80
    const r2 = isToday ? 106 : 98
    return { i, kind, past: i + 1 < stats.cycleDay, isToday, x1: 110 + r1 * Math.cos(ang), y1: 110 + r1 * Math.sin(ang), x2: 110 + r2 * Math.cos(ang), y2: 110 + r2 * Math.sin(ang), sx: 110 + 108 * Math.cos(ang), sy: 110 + 108 * Math.sin(ang) }
  })
  const now = ticks.find((t) => t.isToday)
  return (
    <div className="ring-wrap">
      <div className="ring">
        <svg viewBox="0 0 220 220" aria-hidden="true">
          <circle cx="110" cy="110" r="70" fill="none" stroke="var(--line)" strokeWidth="1" />
          <circle cx="110" cy="110" r="102" fill="none" stroke="var(--line)" strokeWidth="1" strokeDasharray="2 5" />
          {ticks.map((t) => (
            <line key={t.i} x1={t.x1} y1={t.y1} x2={t.x2} y2={t.y2} className={`tk ${t.kind} ${t.past ? 'past' : ''} ${t.isToday ? 'now' : ''}`} />
          ))}
          {now && <path className="now-star" transform={`translate(${now.sx} ${now.sy}) scale(.55) translate(-12 -12)`} d="M12 0C12.8 7 14 10.5 24 12C14 13.5 12.8 17 12 24C11.2 17 10 13.5 0 12C10 10.5 11.2 7 12 0Z" />}
        </svg>
        <div className="c">
          {stats.ongoing ? (
            <><div className="lbl">Period</div><div className="big">Day {stats.periodDay}</div></>
          ) : stats.late ? (
            <><div className="lbl">Period is late by</div><div className="big">{stats.late}</div><div className="lbl">day{stats.late === 1 ? '' : 's'}</div></>
          ) : untilNext === 0 ? (
            <><div className="lbl">Period expected</div><div className="big">Today</div></>
          ) : (
            <><div className="lbl">Period in</div><div className="big">{untilNext}</div><div className="lbl">day{untilNext === 1 ? '' : 's'}</div></>
          )}
          <div className="ph">Cycle day {stats.cycleDay}</div>
          {phase && !stats.ongoing && <div className="tiny muted" style={{ marginTop: 2 }}>{phase}</div>}
        </div>
      </div>
    </div>
  )
}

function LogSummary({ log }) {
  const tags = [log.flow && `${FLOWS.find((f) => f.k === log.flow)?.label} flow`, ...(log.symptoms || []), ...(log.moods || []),
    log.discharge && log.discharge !== 'None' && `${log.discharge} discharge`, log.sex && log.sex !== 'None' && `${log.sex} sex`,
    log.temp && `${log.temp}°`, log.pill && 'Pill taken'].filter(Boolean)
  if (!tags.length && !log.note) return null
  return (
    <div className="chips" style={{ justifyContent: 'center', marginTop: 12 }}>
      {tags.map((t) => <span key={t} className="chip">{t}</span>)}
      {log.note && <span className="chip">“{log.note}”</span>}
    </div>
  )
}

const DOW = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']
function CycleCalendar({ map, logFor, onDay, editMode, setEditMode }) {
  const [cursor, setCursor] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1) })
  const today = todayISO()
  const cells = useMemo(() => {
    const offset = (cursor.getDay() + 6) % 7
    return Array.from({ length: 42 }, (_, i) => new Date(cursor.getFullYear(), cursor.getMonth(), 1 - offset + i))
  }, [cursor])
  const move = (n) => setCursor((c) => new Date(c.getFullYear(), c.getMonth() + n, 1))
  return (
    <div className={`panel ${editMode ? 'editing' : ''}`}>
      <div className="cal-head">
        <button className="icon-btn" onClick={() => move(-1)} aria-label="Previous month"><Icon name="left" /></button>
        <h2>{cursor.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h2>
        <button className="icon-btn" onClick={() => move(1)} aria-label="Next month"><Icon name="right" /></button>
      </div>
      <div className="cal">
        {DOW.map((d) => <div key={d} className="dow">{d}</div>)}
        {cells.map((d) => {
          const iso = toISO(d)
          const log = logFor(iso)
          const future = iso > today
          const cls = ['day', d.getMonth() !== cursor.getMonth() && 'out', iso === today && 'today', map[iso], log?.flow === 'spotting' && 'spot'].filter(Boolean).join(' ')
          const hasLog = log && (log.symptoms?.length || log.moods?.length || log.note || log.temp || (log.sex && log.sex !== 'None') || log.pill)
          return (
            <button key={iso} className={cls} onClick={() => onDay(iso)} disabled={future && editMode}
              aria-label={`${fmt(iso)}${map[iso] ? `, ${map[iso]}` : ''}${hasLog ? ', has log' : ''}`}>
              {d.getDate()}
              {hasLog ? <span className="dots"><i className="log" /></span> : null}
            </button>
          )
        })}
      </div>
      <div className="legend">
        <span><i className="sw period" />Period</span>
        <span><i className="sw predicted" />Predicted</span>
        <span><i className="sw fertile" />Fertile</span>
        <span><i className="sw ovulation" />Ovulation</span>
        <span><i className="dot log" />Logged</span>
      </div>
      <div className="row" style={{ marginTop: 14, justifyContent: 'space-between' }}>
        <span className="tiny muted">{editMode ? 'Tap days to add or remove period days.' : 'Tap a day to log how it went.'}</span>
        <button className={`btn sm ${editMode ? '' : 'ghost'}`} onClick={() => setEditMode(!editMode)}>{editMode ? 'Done' : 'Edit period days'}</button>
      </div>
    </div>
  )
}

function ChipGroup({ options, value, onChange, multi }) {
  const on = (o) => (multi ? (value || []).includes(o) : value === o)
  const toggle = (o) => onChange(multi ? (on(o) ? value.filter((x) => x !== o) : [...(value || []), o]) : (on(o) ? '' : o))
  return <div className="chips" style={{ marginBottom: 16 }}>{options.map((o) => <button key={o} type="button" className={`chip ${on(o) ? 'on' : ''}`} onClick={() => toggle(o)} aria-pressed={on(o)}>{o}</button>)}</div>
}

function DayLogSheet({ date, log, stats, onSave, onClose, trackPill }) {
  const [v, setV] = useState({ flow: '', symptoms: [], moods: [], discharge: '', sex: '', temp: '', pill: false, note: '', ...(log || {}) })
  const set = (k) => (val) => setV((s) => ({ ...s, [k]: val }))
  const p = [...stats.periods].reverse().find((x) => x.start <= date)
  const cd = p ? daysBetween(p.start, date) + 1 : null
  const save = async () => {
    const { id, ...rest } = v
    await onSave(date, { ...rest, temp: rest.temp ? Number(rest.temp) : '' })
    onClose()
  }
  return (
    <Sheet title={date === todayISO() ? 'Today' : fmt(date, { weekday: 'long', month: 'long', day: 'numeric' })} onClose={onClose}>
      {cd && cd <= 60 && <p className="small muted" style={{ marginTop: -8, marginBottom: 14 }}>Cycle day {cd}</p>}
      <h3 className="log-h">Flow</h3>
      <div className="flow-pick" role="radiogroup" aria-label="Flow">
        {FLOWS.map((f, i) => (
          <button key={f.k} type="button" role="radio" aria-checked={v.flow === f.k} className={v.flow === f.k ? 'on' : ''} onClick={() => set('flow')(f.k)}>
            <span className="drops" aria-hidden="true">{[0, 1, 2, 3, 4].slice(0, i).map((n) => <i key={n} />)}</span>{f.label}
          </button>
        ))}
      </div>
      <h3 className="log-h">Symptoms</h3>
      <ChipGroup options={SYMPTOMS} value={v.symptoms} onChange={set('symptoms')} multi />
      <h3 className="log-h">Mood</h3>
      <ChipGroup options={CYCLE_MOODS} value={v.moods} onChange={set('moods')} multi />
      <h3 className="log-h">Discharge <Help label="Why log discharge">Discharge changes through the cycle. Clear and stretchy, like egg white, usually means the fertile window. Logging it helps spot patterns.</Help></h3>
      <ChipGroup options={DISCHARGE} value={v.discharge} onChange={set('discharge')} />
      <h3 className="log-h">Sex</h3>
      <ChipGroup options={INTIMACY} value={v.sex} onChange={set('sex')} />
      <div className="two">
        <Field label="Temperature (°C)" help="Basal body temperature: take it right after waking, before getting up. A small rise of about 0.3°C after ovulation can confirm it happened."><input type="number" step="0.01" inputMode="decimal" value={v.temp} onChange={(e) => set('temp')(e.target.value)} placeholder="36.5" /></Field>
        {trackPill && <label className="field"><span>Pill</span><button type="button" className={`chip ${v.pill ? 'on' : ''}`} style={{ minHeight: 46 }} onClick={() => set('pill')(!v.pill)}>{v.pill ? 'Taken' : 'Not taken'}</button></label>}
      </div>
      <Field label="Note"><input value={v.note} onChange={(e) => set('note')(e.target.value)} placeholder="Anything else" /></Field>
      <button className="btn block" onClick={save}><Icon name="check" />Save log</button>
    </Sheet>
  )
}

function Insights({ stats, days }) {
  const patterns = useMemo(() => symptomPatterns(days, stats), [days, stats])
  const cycles = stats.cycles.filter((c) => c.valid).slice(-6)
  const max = Math.max(35, ...cycles.map((c) => c.length))
  return (
    <section className="section">
      <div className="section-head"><h2>Insights</h2></div>
      <div className="stat-row">
        <div><div className="v">{stats.cycle}</div><div className="k">avg cycle, days</div></div>
        <div><div className="v">{stats.length}</div><div className="k">avg period, days</div></div>
        <div><div className="v">{stats.regular === null ? '–' : stats.regular ? 'Regular' : 'Irregular'}</div><div className="k">{stats.variation !== null ? `varies by ${stats.variation} days` : 'needs 3 cycles'}</div></div>
      </div>

      {cycles.length > 0 && (
        <div className="panel" style={{ marginTop: 14 }}>
          <div className="row" style={{ justifyContent: 'space-between', marginBottom: 12, flexWrap: 'wrap' }}>
            <b className="display" style={{ fontSize: '1.2rem' }}>Recent cycles</b>
            <div className="legend" style={{ margin: 0 }}><span><i className="sw bar-p" />Period</span><span><i className="sw bar-c" />Rest of cycle</span></div>
          </div>
          <div className="cycle-chart" role="table" aria-label="Recent cycles">
            {cycles.map((c) => (
              <div key={c.start} className="cbar" role="row" title={`${fmt(c.start)}: ${c.length}-day cycle, ${c.periodLength}-day period`}>
                <span className="cl" role="cell">{fmtShort(c.start)}</span>
                <div className="track" role="cell" aria-label={`${c.periodLength}-day period, ${c.length}-day cycle`}>
                  <i className="p" style={{ width: `${(c.periodLength / max) * 100}%` }} />
                  <i className="c" style={{ width: `${((c.length - c.periodLength) / max) * 100}%` }} />
                </div>
                <span className="cv" role="cell">{c.length}d</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {patterns.length > 0 && (
        <div className="rows" style={{ marginTop: 14 }}>
          {patterns.map((s) => (
            <div key={s.name} className="rowi">
              <div className="grow"><div className="t">{s.name}</div><div className="s">Logged {s.n} time{s.n === 1 ? '' : 's'}{s.median ? `, usually around cycle day ${s.median}` : ''}</div></div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

// Fill every day of a period with a medium flow, keeping days already logged as bleeding
async function fillPeriod(from, to, logFor, saveDay) {
  let n = 0
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const f = logFor(d)?.flow
    if (f && f !== 'spotting') continue
    await saveDay(d, { flow: 'medium' }); n++
  }
  return n
}

// Past periods copied from the old tracker app (Flo), added with one tap
const FLO_HISTORY = [
  { from: '2026-09-08', to: '2026-09-13' },
  { from: '2026-10-12', to: '2026-10-17' },
  { from: '2026-11-15', to: '2026-11-20' },
]
function FloImport({ logFor, saveDay, name, toast }) {
  const [busy, setBusy] = useState(false)
  const missing = FLO_HISTORY.filter((p) => !logFor(p.from)?.flow)
  if (!missing.length) return null
  const run = async () => {
    setBusy(true)
    for (const p of missing) await fillPeriod(p.from, p.to, logFor, saveDay)
    toast(`${missing.length} past period${missing.length === 1 ? '' : 's'} added`)
  }
  return (
    <div className="tip section">
      <b className="display">Add {name}'s past periods from Flo?</b>
      <p className="small">{FLO_HISTORY.map((p) => `${fmtShort(p.from)} to ${fmtShort(p.to)}`).join(', ')}. Predictions will use these right away.</p>
      <button className="btn sm" style={{ marginTop: 10 }} disabled={busy} onClick={run}>{busy ? 'Adding…' : 'Add them'}</button>
    </div>
  )
}

function PastSheet({ logFor, saveDay, toast, onClose }) {
  const [rows, setRows] = useState([{ from: '', to: '' }])
  const [busy, setBusy] = useState(false)
  const set = (i, k, v) => setRows((r) => r.map((x, j) => (j === i ? { ...x, [k]: v, ...(k === 'from' && !x.to && v ? { to: addDays(v, 4) } : {}) } : x)))
  const valid = rows.filter((r) => r.from && r.to && r.from <= r.to && daysBetween(r.from, r.to) < 15 && r.from <= todayISO())
  const save = async () => {
    setBusy(true)
    for (const r of valid) await fillPeriod(r.from, r.to > todayISO() ? todayISO() : r.to, logFor, saveDay)
    toast(`${valid.length} period${valid.length === 1 ? '' : 's'} added`)
    onClose()
  }
  return (
    <Sheet title="Add past periods" onClose={onClose}>
      <p className="small muted" style={{ marginBottom: 14 }}>Enter the first and last day of each period. Copy them from another app or your notes.</p>
      {rows.map((r, i) => (
        <div key={i} className="two">
          <Field label="First day"><DateInput type="date" required value={r.from} max={todayISO()} onChange={(e) => set(i, 'from', e.target.value)} /></Field>
          <Field label="Last day"><DateInput type="date" value={r.to} min={r.from || undefined} onChange={(e) => set(i, 'to', e.target.value)} /></Field>
        </div>
      ))}
      <button className="btn ghost sm" onClick={() => setRows((r) => [...r, { from: '', to: '' }])}><Icon name="plus" />Another period</button>
      <button className="btn block" style={{ marginTop: 18 }} disabled={!valid.length || busy} onClick={save}>{busy ? 'Adding…' : `Add ${valid.length || ''} period${valid.length === 1 ? '' : 's'}`}</button>
    </Sheet>
  )
}

function History({ stats, onAdd }) {
  const rows = [...stats.periods].reverse()
  return (
    <section className="section">
      <div className="section-head"><h2>Period history</h2><button className="link" onClick={onAdd}>Add past</button></div>
      <div className="rows">
        {rows.map((p, i) => {
          const prev = rows[i + 1]
          return (
            <div key={p.start} className="rowi">
              <div className="grow"><div className="t">{fmt(p.start)}</div><div className="s">{daysBetween(p.start, p.end) + 1}-day period{i === 0 && stats.ongoing ? ', ongoing' : ''}</div></div>
              {prev && <span className="end small muted">{daysBetween(prev.start, p.start)}-day cycle</span>}
            </div>
          )
        })}
      </div>
    </section>
  )
}

function copyReport(stats, days, name, toast) {
  const lines = [
    `Cycle summary for ${name} (${fmt(todayISO())})`,
    `Average cycle: ${stats.cycle} days. Average period: ${stats.length} days.${stats.variation !== null ? ` Cycle length varies by ${stats.variation} days.` : ''}`,
    `Last period started: ${fmt(stats.last.start)}.${stats.late ? ` Currently ${stats.late} days late.` : ''}`,
    '', 'Recent periods:',
    ...[...stats.periods].reverse().slice(0, 8).map((p) => `- ${fmt(p.start)} to ${fmt(p.end)} (${daysBetween(p.start, p.end) + 1} days)`),
    '', 'Most logged symptoms:',
    ...symptomPatterns(days, stats, 8).map((s) => `- ${s.name}: ${s.n} times${s.median ? `, around cycle day ${s.median}` : ''}`),
  ]
  navigator.clipboard?.writeText(lines.join('\n')).then(() => toast('Summary copied'), () => toast('Copy failed', 'err'))
}
