import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useStore } from '../lib/store'
import { daysBetween, fmt, todayISO } from '../lib/dates'
import { ord } from '../lib/events'
import { MOODS } from '../lib/content'
import { addMonths, isMonth, monthRange, recapOf, yearNow, yearRange } from '../lib/recap'
import { Empty, Icon, PageHead, Photo } from '../components/ui'

const monthName = (m, opts = { month: 'long', year: 'numeric' }) => fmt(`${m}-01`, opts)

export default function Review() {
  const { settings } = useStore()
  const [params] = useSearchParams()
  const today = todayISO()
  const years = yearNow(settings.startDate, today)
  const [n, setN] = useState(years)
  const now = today.slice(0, 7), first = settings.startDate?.slice(0, 7)
  // ?month=2026-11: from the card on Home and the notification
  const asked = isMonth(params.get('month')) && params.get('month') <= now && params.get('month') >= first ? params.get('month') : null
  const [byMonth, setByMonth] = useState(Boolean(asked))
  const [month, setMonth] = useState(asked || now)
  if (!years) return <><PageHead title="Our year" /><Empty title="Set your start date" text="Add the day you got together in Settings." /></>
  const { from, to } = byMonth ? monthRange(month) : yearRange(settings.startDate, n)
  const partial = to >= today
  return (
    <>
      <PageHead title={byMonth ? 'Our month' : 'Our year'} sub={`${fmt(byMonth && from < settings.startDate ? settings.startDate : from)} to ${partial ? 'today' : fmt(to)}`} />
      <div className="seg" role="group" aria-label="Look back on">
        <button type="button" className={byMonth ? 'on' : ''} aria-pressed={byMonth} onClick={() => setByMonth(true)}>Month</button>
        <button type="button" className={byMonth ? '' : 'on'} aria-pressed={!byMonth} onClick={() => setByMonth(false)}>Year</button>
      </div>
      {byMonth ? <Month month={month} setMonth={setMonth} first={first} now={now} partial={partial} /> : <Year n={n} setN={setN} years={years} from={from} to={to} partial={partial} today={today} />}
    </>
  )
}

function Mosaic({ photos }) {
  if (!photos.length) return null
  return <div className="mosaic section">{photos.map((p) => <Photo key={p.id} path={p.photo} className="mimg" thumb alt={p.title} />)}</div>
}
const Row = ({ icon, emoji, t, s }) => <div className="rowi">{emoji ? <span className="emoji">{emoji}</span> : <span className="ic" aria-hidden="true"><Icon name={icon} /></span>}<div><div className="t">{t}</div><div className="s">{s}</div></div></div>
const Place = ([p, c]) => <Row key={p} icon="pin" t={p} s={`${c} ${c === 1 ? 'memory' : 'memories'}`} />
const Mood = ({ mood: [k, c] }) => <Row emoji={MOODS.find((m) => m.k === k)?.e || '💗'} t="Most shared mood" s={`${k}, ${c} ${c === 1 ? 'time' : 'times'}`} />

// Only shows what there is: a quiet month is short
function Month({ month, setMonth, first, now, partial }) {
  const { items, nameOf } = useStore()
  const r = useMemo(() => recapOf(items, monthRange(month)), [items, month])
  const stats = [[r.memories, 'memory saved', 'memories saved'], [r.taken, 'photo taken', 'photos taken'], [r.answers, 'daily question answered', 'daily questions answered'], [r.dates.length, 'date idea done', 'date ideas done'], [r.trips, 'trip', 'trips']].filter(([v]) => v)
  return (
    <>
      <div className="review-hero rm-hero">
        <button type="button" className="icon-btn" onClick={() => setMonth(addMonths(month, -1))} disabled={month <= first} aria-label="Month before"><Icon name="left" /></button>
        <div aria-live="polite">
          <p className="small muted">{partial ? 'So far in' : 'Looking back on'}</p>
          <p className="display">{monthName(month, { month: 'long' })}</p>
          <p className="small muted">{month.slice(0, 4)}</p>
        </div>
        <button type="button" className="icon-btn" onClick={() => setMonth(addMonths(month, 1))} disabled={month >= now} aria-label="Month after"><Icon name="right" /></button>
      </div>
      {!r.any && <Empty title="A quiet month" text={partial ? 'Photos, memories and answers show up here as you add them.' : 'There’s nothing from this month in Gavvy.'} />}
      <Mosaic photos={r.photos} />
      {stats.length > 0 && <div className="review-grid section">{stats.map(([v, one, many]) => <Stat key={many} v={v} k={v === 1 ? one : many} />)}</div>}
      {r.answer && (
        <section className="section">
          <div className="section-head"><h2>What we said</h2></div>
          <p className="rm-q">{r.answer.q}</p>
          <div className="replies rm-said">{['1', '2'].map((s) => <div key={s} className={`bubble p${s} ${s === '2' ? 'me' : ''}`}><small>{nameOf(s)}</small><span>{r.answer[s]}</span></div>)}</div>
        </section>
      )}
      {(r.places.length > 0 || r.mood || r.dates.length > 0) && (
        <section className="section">
          <div className="section-head"><h2>Highlights</h2></div>
          <div className="rows">
            {r.mood && <Mood mood={r.mood} />}
            {r.places.map(Place)}
            {r.dates.slice(0, 5).map((d) => <Row key={d.id} icon="heart" t={d.data.text} s="Date idea done" />)}
          </div>
        </section>
      )}
    </>
  )
}

function Year({ n, setN, years, from, to, partial, today }) {
  const { items, settings, nameOf } = useStore()
  const r = useMemo(() => recapOf(items, { from, to }), [items, from, to])
  const days = daysBetween(from, partial ? today : to) + 1
  return (
    <>
      {years > 1 && <div className="seg">{Array.from({ length: years }, (_, i) => i + 1).map((y) => <button key={y} className={n === y ? 'on' : ''} onClick={() => setN(y)}>Year {y}</button>)}</div>}

      <div className="review-hero">
        <p className="small muted">{partial ? 'So far in our' : 'Our'}</p>
        <p className="display">{n}{ord(n)} year</p>
        <p className="big">{days}</p>
        <p className="small muted">days of {settings.name1} &amp; {settings.name2}</p>
      </div>

      <Mosaic photos={r.photos} />

      <div className="review-grid section">
        <Stat v={r.memories} k="memories saved" />
        <Stat v={r.dates.length} k="date ideas done" />
        <Stat v={r.answers} k="daily questions answered" />
        <Stat v={r.trips} k={r.trips === 1 ? 'trip' : 'trips'} />
        <Stat v={r.taken} k="photos taken" />
        <Stat v={r.letters['1'] + r.letters['2']} k="letters written" />
      </div>

      <section className="section">
        <div className="section-head"><h2>Who did what</h2></div>
        <div className="rows">
          {[['Letters written', r.letters], ['Nudges sent', r.nudges], ['Love jar notes', r.jar]].map(([label, v]) => (
            <div key={label} className="rowi"><div className="grow t">{label}</div>
              <span className="who p1">{nameOf('1')} {v['1']}</span><span className="who p2" style={{ marginLeft: 12 }}>{nameOf('2')} {v['2']}</span></div>
          ))}
        </div>
      </section>

      {(r.places.length > 0 || r.mood || r.first) && (
        <section className="section">
          <div className="section-head"><h2>Highlights</h2></div>
          <div className="rows">
            {r.first && <Row icon="spark" t="First memory of the year" s={`${r.first.data.title}, ${fmt(r.first.data.date)}`} />}
            {r.places.map(Place)}
            {r.mood && <Mood mood={r.mood} />}
          </div>
        </section>
      )}
    </>
  )
}
const Stat = ({ v, k }) => <div><div className="v">{v}</div><div className="k">{k}</div></div>
