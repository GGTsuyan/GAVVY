import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useStore } from '../lib/store'
import { daysBetween, fmt, monthsAndDays, timeAgo, todayISO } from '../lib/dates'
import { upcoming } from '../lib/events'
import { MOODS, NUDGES, QUESTIONS } from '../lib/content'
import { useCycle } from '../lib/useCycle'
import { answerStreak } from '../lib/streak'
import { Fab, Field, Icon, Photo, Reactions, Sheet, useToast } from '../components/ui'
import { SigilCrown, Spark } from '../components/sigils'
import { nearestPlace, useWhere } from '../lib/where'
import { monthRange, monthToShow, recapOf, recapText } from '../lib/recap'
import { readLayout, saveLayout } from '../lib/homeLayout'
import EditHome from '../components/EditHome'
import { currentSpot, distanceKm, fmtKm, locationStuck, noteLocation } from '../lib/geo'

const MiniMap = lazy(() => import('../components/MiniMap'))
const LocketStreak = lazy(() => import('./Locket').then((m) => ({ default: m.StreakBadge })))

const VIEWS = { special: SpecialDay, recap: LastMonth, locket: Locket, question: QuestionBand, coming: Timeline, extras: Extras, here: HereBefore, onthisday: OnThisDay }

export default function Home() {
  const [layout, setLayout] = useState(() => readLayout())
  const [editing, setEditing] = useState(false)
  const toast = useToast()
  const change = (l) => {
    setLayout(l)
    if (!saveLayout(l)) toast('This phone is out of space, so Home goes back when you close Gavvy', 'err')
  }
  return (
    <>
      <OrbitHero />
      {layout.order.filter((id) => !layout.hidden.includes(id)).map((id) => { const View = VIEWS[id]; return <View key={id} /> })}
      <button type="button" className="link home-edit-open" onClick={() => setEditing(true)}><Icon name="edit" />Edit Home</button>
      <QuickAdd />
      {editing && <EditHome layout={layout} onChange={change} onClose={() => setEditing(false)} />}
    </>
  )
}

// The drawing in the middle, each of your moods on either side, the count and dates below
function OrbitHero() {
  const { settings } = useStore()
  const today = todayISO()
  const days = settings.startDate ? daysBetween(settings.startDate, today) + 1 : 0
  const md = settings.startDate ? monthsAndDays(settings.startDate) : null
  return (
    <section className="hero orbit" aria-label="Days together">
      <div className="hero-art">
        <SigilCrown />
        <div className="art-frame">
          <img src="/us.webp" alt={`${settings.name1} and ${settings.name2}, hand drawn`} width="832" height="858" />
        </div>
      </div>
      <div className="hero-c">
        <div className="count">{days.toLocaleString()}</div>
        <div className="count-label">days together</div>
        {md && <div className="since">{md.months} months · {md.days} days · since {fmt(settings.startDate)}</div>}
        <Clocks />
      </div>
    </section>
  )
}

// Photo of the day like a Locket widget; beside it, both moods side by side and the nudges below,
// lined up with the top and bottom of the photo
function Locket() {
  const { list, meSlot, partnerSlot, partner, add } = useStore()
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [sent, setSent] = useState(null) // the nudge that just went out (lights up for a moment)
  const lastSent = useRef({}) // emoji -> time, so a double tap doesn't notify twice
  const nudge = async (n) => {
    const now = Date.now()
    if (now - (lastSent.current[n.e] || 0) < 10000) { toast(`${n.e} Already sent, give it a moment`); return }
    lastSent.current[n.e] = now
    setSent(n.e)
    setTimeout(() => setSent((x) => (x === n.e ? null : x)), 1200)
    try {
      await add('nudge', { to: partnerSlot, e: n.e, t: n.t })
      toast(`${n.e} Sent to ${partner}: ${n.s}`)
    } catch { lastSent.current[n.e] = 0 }
  }
  // newest photo from your partner: a Locket snap or their photo of the day
  const theirs = [...list('snap'), ...list('daily-photo')].filter((p) => p.created_by === partnerSlot).sort((a, b) => b.created_at.localeCompare(a.created_at))[0]
  const moods = list('mood')
  const myMood = moods.find((m) => m.created_by === meSlot)
  const theirMood = moods.find((m) => m.created_by === partnerSlot)
  return (
    <section className="section locket-wrap" aria-label="Locket and moods">
      <Link to="/locket" className="locket">
        {theirs ? <Photo path={theirs.data.photo} alt={theirs.data.caption || `Photo from ${partner}`} className="lk-img" />
          : <span className="lk-empty"><Icon name="camera" /><span>No photo from {partner} yet</span></span>}
        <span className="lk-top">
          <span className={`lk-who p${partnerSlot}`}>{partner}</span>
          {theirs && <span className="lk-when">{timeAgo(theirs.created_at)}</span>}
          <Suspense fallback={null}><LocketStreak small /></Suspense>
        </span>
        {theirs?.data.caption && <span className="lk-cap">{theirs.data.caption}</span>}
        <span className="lk-cam" aria-label="Send a photo"><Icon name="camera" /></span>
      </Link>
      <div className="lk-side">
      <div className="lk-moods">
        <button className={`o-side p${meSlot}`} onClick={() => setOpen(true)} aria-label="Share how you feel">
          {myMood ? <span className="f">{myMood.data.e}</span> : <span className="f blank">+</span>}
          <b>You</b>
          <small>{myMood ? myMood.data.k : 'how are you?'}</small>
        </button>
        <div className={`o-side p${partnerSlot}`}>
          {theirMood ? <span className="f">{theirMood.data.e}</span> : <span className="f blank">?</span>}
          <b>{partner}</b>
          <small>{theirMood ? <>{theirMood.data.k}<br />{timeAgo(theirMood.created_at)}</> : 'no mood yet'}</small>
        </div>
      </div>
      <div className="lk-nudges" role="group" aria-label={`Nudge ${partner}`}>
        {NUDGES.map((n) => (
          <button key={n.e} type="button" className={`nudge ${sent === n.e ? 'sent' : ''}`} onClick={() => nudge(n)} aria-label={`${partner}: ${n.t}`} title={n.t}>{n.e}</button>
        ))}
      </div>
      </div>
      {open && <MoodSheet onClose={() => setOpen(false)} />}
    </section>
  )
}

const Dots = ({ a, b }) => {
  const { meSlot, partnerSlot, partner } = useStore()
  return (
    <span className="dots-2" aria-label={`You ${a ? 'done' : 'not yet'}, ${partner} ${b ? 'done' : 'not yet'}`}>
      <i className={`p${meSlot} ${a ? 'on' : ''}`} /><i className={`p${partnerSlot} ${b ? 'on' : ''}`} />
    </span>
  )
}

function QuestionBand() {
  const { list, meSlot, partnerSlot, partner } = useStore()
  const [open, setOpen] = useState(false)
  const today = todayISO()
  const answers = list('answer').filter((a) => a.data.date === today)
  const mine = answers.some((a) => a.created_by === meSlot)
  const theirs = answers.some((a) => a.created_by === partnerSlot)
  const status = mine ? (theirs ? 'You both answered · tap to read' : `Waiting for ${partner}`) : theirs ? `${partner} answered · tap to answer` : 'Tap to answer first'
  return (
    <>
      <button className="q-band" onClick={() => setOpen(true)} id="question">
        <span className="eyebrow">Today's question</span>
        <span className="qq">{questionFor(today)}</span>
        <span className="qs"><Dots a={mine} b={theirs} />{status}</span>
      </button>
      {open && <Sheet title="Today's question" onClose={() => setOpen(false)}><Question bare /></Sheet>}
    </>
  )
}

// Next dates and the cycle on one thorn line
function Timeline() {
  const { settings, list } = useStore()
  const { stats, isTracker, trackerName } = useCycle()
  const all = list('event'), today = todayISO()
  const events = useMemo(() => upcoming(settings, all, 3), [settings, all, today]) // eslint-disable-line react-hooks/exhaustive-deps
  const nodes = events.map((e) => ({ key: e.id, days: e.days, e: e.emoji || '✦', t: e.title, to: '/calendar' }))
  if (stats.last) {
    const until = daysBetween(todayISO(), stats.nextStart)
    const who = isTracker ? 'Your' : `${trackerName}'s`
    if (stats.ongoing) nodes.push({ key: 'cyc', days: 0, label: `Day ${stats.periodDay}`, e: '🩸', t: `${who} period`, to: '/period', cyc: true })
    else if (stats.late) nodes.push({ key: 'cyc', days: 0, label: `${stats.late}d late`, e: '🩸', t: `${who} period`, to: '/period', cyc: true })
    else nodes.push({ key: 'cyc', days: until, e: '🩸', t: `${who} period`, to: '/period', cyc: true })
  }
  nodes.sort((a, b) => a.days - b.days)
  const shown = nodes.slice(0, 4)
  return (
    <section className="section" aria-label="Coming up">
      <div className="section-head"><h2>Coming up</h2><Link to="/calendar">Calendar</Link></div>
      {shown.length === 0 ? <Link to="/calendar?new=1" className="link">Plan something together</Link> : (
        <div className="t-line" style={{ gridTemplateColumns: `repeat(${shown.length}, 1fr)` }}>
          {shown.map((n, i) => (
            <Link key={n.key} to={n.to} className={`t-node ${i === 0 ? 'on' : ''} ${n.cyc ? 'cyc' : ''}`}>
              <span className="n">{n.label || (n.days === 0 ? 'Today' : `${n.days}d`)}</span>
              <span className="e" aria-hidden="true"><span>{n.e}</span></span>
              <span className="t">{n.t}</span>
            </Link>
          ))}
        </div>
      )}
    </section>
  )
}

// Small things: where we are, a doodle, the jar, a time capsule
function Extras() {
  const { list, meSlot, partnerSlot, partner } = useStore()
  const where = useWhere()
  const [sheet, setSheet] = useState(false)
  const [checking, setChecking] = useState(false)
  const today = todayISO()
  const p = where.partner
  const stuck = where.meSharing && locationStuck()
  const jar = list('jar-note').filter((n) => n.data.to === meSlot && !n.data.opened).length
  const capsules = list('letter').filter((l) => l.data.to === meSlot && !l.data.read && l.data.unlockAt === today).length
  const since7 = new Date(Date.now() - 7 * 86400000).toISOString()
  const doodle = list('doodle').find((x) => x.created_by === partnerSlot && x.created_at > since7)
  const whereT = p ? `${partner} · ${p.place ? p.place.name : where.km !== null ? fmtKm(where.km) : timeAgo(p.at)}` : 'Where we are'
  return (
    <section className="section extras" aria-label="More for today">
      <button className={`chip ${stuck ? 'todo' : ''}`} onClick={() => setSheet(true)}><Icon name="pin" />{whereT}</button>
      {doodle && <Link to="/doodle" className="chip todo"><Icon name="edit" />{partner} drew you</Link>}
      {jar > 0 && <Link to="/jar" className="chip todo"><Icon name="jar" />{jar} in your jar</Link>}
      {capsules > 0 && <Link to="/letters" className="chip todo"><Icon name="lock" />Capsule opens</Link>}
      {stuck && <Link to="/settings#location" className="extras-warn">Location is blocked on this phone. See sharing options</Link>}
      {sheet && <Sheet title="Where we are" onClose={() => setSheet(false)}><WhereCard bare onCheckin={(t) => { setSheet(false); setChecking(t) }} /></Sheet>}
      {checking && <CheckinSheet type={checking} onClose={() => setChecking(false)} />}
    </section>
  )
}

function MoodSheet({ onClose }) {
  const { add } = useStore()
  const [pick, setPick] = useState(null)
  const [note, setNote] = useState('')
  const save = async () => {
    if (!pick) return
    await add('mood', { e: pick.e, k: pick.k, note: note.trim() })
    onClose()
  }
  return (
    <Sheet title="How are you feeling?" onClose={onClose}>
      <div className="mood-grid">
        {MOODS.map((m) => (
          <button key={m.k} className={pick?.k === m.k ? 'on' : ''} onClick={() => setPick(m)} aria-pressed={pick?.k === m.k}>
            {m.e}<span>{m.k}</span>
          </button>
        ))}
      </div>
      <Field label="Add a note (optional)"><input value={note} onChange={(e) => setNote(e.target.value)} maxLength={80} placeholder="Long day at work" /></Field>
      <button className="btn block" onClick={save} disabled={!pick}>Share mood</button>
    </Sheet>
  )
}

const questionFor = (date) => QUESTIONS[Math.abs(daysBetween('2025-01-01', date)) % QUESTIONS.length]

function Question({ bare = false }) {
  const { list, meSlot, partnerSlot, partner, add, update } = useStore()
  const today = todayISO()
  const q = questionFor(today)
  const answers = list('answer').filter((a) => a.data.date === today)
  const mine = answers.find((a) => a.created_by === meSlot)
  const theirs = answers.find((a) => a.created_by === partnerSlot)
  const [text, setText] = useState('')
  const [editing, setEditing] = useState(false)
  const streak = answerStreak(list('answer'))

  const submit = async () => {
    const t = text.trim()
    if (!t) return
    if (mine) await update(mine.id, { text: t })
    else await add('answer', { date: today, q, text: t })
    setText(''); setEditing(false)
  }

  return (
    <section className={bare ? '' : 'section'}>
      <div className="question">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <span className="eyebrow">{bare ? '' : "Today's question"}</span>
          {streak.current > 0 && <span className="streak" title={`Best: ${streak.best} days`}><Icon name="flame" />{streak.current}-day streak</span>}
        </div>
        <p className="q">{q}</p>
        {mine && !editing ? (
          <>
            <div className={`answer p${meSlot}`}><div className="who">You</div><div>{mine.data.text}</div><Reactions item={mine} /></div>
            <div className={`answer p${partnerSlot}`}>
              <div className="who">{partner}</div>
              {theirs ? <><div>{theirs.data.text}</div><Reactions item={theirs} /></> : <div className="locked">Waiting for {partner} to answer</div>}
            </div>
            <button className="btn sm" onClick={() => { setText(mine.data.text); setEditing(true) }}>Edit my answer</button>
          </>
        ) : (
          <>
            <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Write your answer" aria-label="Your answer" />
            {theirs && !mine && <p className="tiny muted" style={{ marginTop: 8 }}>{partner} already answered. Answer to see what they said.</p>}
            <button className="btn sm" onClick={submit} disabled={!text.trim()}>Save answer</button>
          </>
        )}
      </div>
      <div style={{ marginTop: 10, textAlign: 'right' }}><Link className="link" to="/goals#answers">See past answers</Link></div>
    </section>
  )
}

// The first week of a month: a look back on the last one
function LastMonth() {
  const { items, settings } = useStore()
  const month = monthToShow(todayISO(), settings.startDate)
  const r = useMemo(() => (month ? recapOf(items, monthRange(month)) : null), [items, month])
  if (!r?.any) return null
  return (
    <section className="section">
      <Link to={`/review?month=${month}`} className="rm-card">
        {r.photos.length > 0 && <span className="rm-pics" aria-hidden="true">{r.photos.slice(-3).map((p) => <Photo key={p.id} path={p.photo} thumb />)}</span>}
        <span className="grow"><b>Our {fmt(`${month}-01`, { month: 'long' })}</b><span className="small muted">{recapText(r)}</span></span>
        <Icon name="right" />
      </Link>
    </section>
  )
}

function OnThisDay() {
  const { list } = useStore()
  const md = todayISO().slice(5)
  const year = todayISO().slice(0, 4)
  const hits = list('memory').filter((m) => m.data.date && m.data.date.slice(5) === md && m.data.date.slice(0, 4) !== year)
  if (!hits.length) return null
  return (
    <section className="section">
      <div className="section-head"><h2>On this day</h2></div>
      <div style={{ display: 'grid', gap: 10 }}>
        {hits.map((m) => (
          <Link to="/memories" key={m.id} className="onthisday" style={{ textDecoration: 'none' }}>
            <Photo path={m.data.photo} className="ph" thumb frame={m.data.frame} fallback={<div className="ph">{m.data.emoji || '💗'}</div>} />
            <div><b>{m.data.title}</b><div className="small muted">{yearsAgo(year, m.data.date)}, {fmt(m.data.date)}</div></div>
          </Link>
        ))}
      </div>
    </section>
  )
}

const yearsAgo = (year, date) => { const n = Number(year) - Number(date.slice(0, 4)); return `${n} year${n === 1 ? '' : 's'} ago` }

function Clocks() {
  const { settings } = useStore()
  const [now, setNow] = useState(() => new Date())
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 30000); return () => clearInterval(t) }, [])
  if (!settings.tz1 || !settings.tz2 || settings.tz1 === settings.tz2) return null
  const time = (tz) => now.toLocaleTimeString(undefined, { timeZone: tz, hour: 'numeric', minute: '2-digit' })
  const day = (tz) => now.toLocaleDateString(undefined, { timeZone: tz, weekday: 'short' })
  const meet = settings.nextMeet && settings.nextMeet >= todayISO() ? daysBetween(todayISO(), settings.nextMeet) : null
  return (
    <div className="clocks line bare">
      <div className="p1"><span className="who">{settings.name1}</span><b>{time(settings.tz1)}</b><span className="tiny muted">{day(settings.tz1)}</span></div>
      <div className="mid">{meet !== null ? <><b>{meet}</b><span className="tiny muted">{meet === 1 ? 'day' : 'days'} to go</span></> : <span className="tiny muted">apart</span>}</div>
      <div className="p2"><span className="who">{settings.name2}</span><b>{time(settings.tz2)}</b><span className="tiny muted">{day(settings.tz2)}</span></div>
    </div>
  )
}

const ordinal = (n) => { const v = n % 100; return n + (['th', 'st', 'nd', 'rd'][(v - 20) % 10] || ['th', 'st', 'nd', 'rd'][v] || 'th') }

// On a monthsary or anniversary: a card with a throwback photo
function SpecialDay() {
  const { settings, list, partner } = useStore()
  if (!settings.startDate) return null
  const today = todayISO()
  const md = monthsAndDays(settings.startDate, today)
  if (md.days !== 0 || md.months < 1) return null
  const years = md.months % 12 === 0 ? md.months / 12 : 0
  const title = years ? `Happy ${ordinal(years)} anniversary` : `Happy ${ordinal(md.months)} monthsary`
  // throwback: a photo from this month last year, else from the month you started, else any photo
  const photos = list('memory').filter((m) => m.data.photo && m.data.date && m.data.date < today)
  const lastYear = `${Number(today.slice(0, 4)) - 1}${today.slice(4, 7)}`
  const pick = photos.find((m) => m.data.date.startsWith(lastYear))
    || photos.find((m) => m.data.date.startsWith(settings.startDate.slice(0, 7)))
    || photos[md.months % Math.max(1, photos.length)]
  const label = pick ? (pick.data.date.startsWith(lastYear) ? 'This month last year' : 'A look back') : null
  return (
    <section className="special" aria-label={title}>
      <div className="special-head">
        <Spark size={14} />
        <span className="eyebrow">{years ? `${years} year${years === 1 ? '' : 's'} today` : `${md.months} months today`}</span>
        <Spark size={14} />
      </div>
      <h2 className="special-title">{title}</h2>
      {pick && (
        <Link to="/memories" className="special-photo">
          <Photo path={pick.data.photo} alt={pick.data.title} className="ph" frame={pick.data.frame} />
          <span className="special-cap"><span className="eyebrow">{label}</span><b>{pick.data.title}</b><span>{fmt(pick.data.date)}</span></span>
        </Link>
      )}
      <Link to="/letters?new=letter" className="btn sm" style={{ marginTop: 14 }}><Icon name="mail" />Write {partner} a letter</Link>
    </section>
  )
}

// A memory made near where you are right now
function HereBefore() {
  const { list } = useStore()
  const { me } = useWhere()
  const today = todayISO()
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem('gavvy-here-hidden') === today } catch { return false } })
  if (!me || hidden) return null
  const hit = list('memory')
    .filter((m) => m.data.lat != null && m.data.date && m.data.date < today)
    .map((m) => ({ m, d: distanceKm(me, m.data) }))
    .filter((x) => x.d <= 0.3)
    .sort((a, b) => a.d - b.d)[0]?.m
  if (!hit) return null
  const n = monthsAndDays(hit.data.date)
  const ago = n.months >= 12 ? `${Math.floor(n.months / 12)} year${n.months >= 24 ? 's' : ''} ago` : n.months ? `${n.months} month${n.months === 1 ? '' : 's'} ago` : `${daysBetween(hit.data.date, today)} days ago`
  const hide = () => { try { localStorage.setItem('gavvy-here-hidden', today) } catch { /* ignore */ } setHidden(true) }
  return (
    <section className="section">
      <div className="section-head"><h2>You were here</h2><button className="link" onClick={hide}>Hide</button></div>
      <Link to="/memories" className="onthisday" style={{ textDecoration: 'none' }}>
        <Photo path={hit.data.photo} className="ph" thumb frame={hit.data.frame} fallback={<div className="ph">{hit.data.emoji || '📍'}</div>} />
        <div><b>{hit.data.title}</b><div className="small muted">Together here {ago}, {fmt(hit.data.date)}{hit.data.location ? ` · ${hit.data.location}` : ''}</div></div>
      </Link>
    </section>
  )
}

// ---------- where we are + check-ins ----------
export const CHECKINS = {
  'home-safe': { i: 'home', t: 'is home safe', me: "I'm home safe" },
  'on-my-way': { i: 'plane', t: 'is on the way', me: 'On my way' },
  here: { i: 'pin', t: 'shared where they are', me: "I'm here" },
}
function WhereCard({ bare = false, onCheckin }) {
  const { list, settings, meSlot, partnerSlot, partner, nameOf } = useStore()
  const where = useWhere()
  const [checking, setChecking] = useState(false)
  const since = new Date(Date.now() - 12 * 3600 * 1000).toISOString()
  const last = list('checkin').find((c) => c.created_by === partnerSlot && c.created_at > since)
  const pts = [where.me && { ...where.me, cls: `p${meSlot}`, label: (settings[`name${meSlot}`] || '?')[0] }, where.partner && { ...where.partner, cls: `p${partnerSlot}`, label: (partner || '?')[0] }].filter(Boolean)
  const p = where.partner
  const stuck = where.meSharing && locationStuck()
  return (
    <section className={bare ? '' : 'section'}>
      {!bare && <div className="section-head"><h2>Where we are</h2><Link to="/places">Places</Link></div>}
      {stuck && <p className="loc-warn small"><Icon name="pin" />Location isn't working on this phone. <Link to="/settings#location">Fix it</Link></p>}
      <div className="where compact">
        {pts.length > 0 && <Suspense fallback={<div className="mini-map" style={{ height: 110 }} />}><MiniMap points={pts} height={110} /></Suspense>}
        <div className="where-body">
          {p ? (
            <div className="where-line">
              <span className={`who-dot p${partnerSlot}`} />
              <div className="grow">
                <b>{partner}{p.place ? ` · at ${p.place.name}` : ''}</b>
                <div className="small muted">{where.km !== null ? `${fmtKm(where.km)} · ` : ''}{p.manual ? 'shared manually' : 'seen'} {timeAgo(p.at)}</div>
              </div>
            </div>
          ) : (
            <p className="small muted">{where.partnerSharing ? `${partner} hasn't opened the app since turning on location.` : `${partner} isn't sharing location.`}{!where.meSharing && <> <Link to="/settings#location">Share yours</Link></>}</p>
          )}
          {last && (
            <div className="checkin-last">
              <Icon name={CHECKINS[last.data.type]?.i || 'pin'} />
              <span>{nameOf(last.created_by)} {CHECKINS[last.data.type]?.t}{last.data.place ? (last.data.type === 'on-my-way' ? ` from ${last.data.place}` : ` at ${last.data.place}`) : ''}{last.data.eta ? ` · there in about ${last.data.eta} min` : ''}<span className="muted"> · {timeAgo(last.created_at)}</span></span>
            </div>
          )}
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <button className="btn sm" onClick={() => (onCheckin || setChecking)('home-safe')}><Icon name="home" />Home safe</button>
            <button className="btn ghost sm" onClick={() => (onCheckin || setChecking)('on-my-way')}>On my way</button>
          </div>
        </div>
      </div>
      {bare && <div style={{ marginTop: 10, textAlign: 'right' }}><Link className="link" to="/places">Our places</Link></div>}
      {checking && <CheckinSheet type={checking} onClose={() => setChecking(false)} />}
    </section>
  )
}

export function CheckinSheet({ type: initial = 'home-safe', onClose }) {
  const { add, partner, settings, meSlot } = useStore()
  const where = useWhere()
  const toast = useToast()
  const [type, setType] = useState(initial)
  const [eta, setEta] = useState('20')
  const [busy, setBusy] = useState(false)
  const send = async () => {
    setBusy(true)
    const got = settings[`shareLoc${meSlot}`] ? await currentSpot({ quick: true }) : null
    if (got) noteLocation(got)
    const spot = got && !got.error ? got : null
    if (spot) await add('ping', spot)
    const place = (spot ? nearestPlace(where.places, spot) : where.me?.place)?.name
    await add('checkin', { type, ...(spot || {}), place: place || '', ...(type === 'on-my-way' ? { eta: Number(eta) } : {}) })
    toast(`Sent to ${partner}`)
    onClose()
  }
  return (
    <Sheet title="Check in" onClose={onClose}>
      <div className="seg" style={{ marginBottom: 16 }}>
        {Object.entries(CHECKINS).map(([k, c]) => <button key={k} className={type === k ? 'on' : ''} onClick={() => setType(k)}>{c.me}</button>)}
      </div>
      {type === 'on-my-way' && (
        <Field label="Getting there in">
          <select value={eta} onChange={(e) => setEta(e.target.value)}>{[5, 10, 20, 30, 45, 60, 90, 120].map((m) => <option key={m} value={m}>{m < 60 ? `${m} minutes` : `${m / 60} hour${m > 60 ? 's' : ''}`}</option>)}</select>
        </Field>
      )}
      <p className="small muted" style={{ marginBottom: 16 }}>{partner} gets a notification{settings[`shareLoc${meSlot}`] ? ' with where you are' : ''}.</p>
      <button className="btn block" disabled={busy} onClick={send}>{busy ? 'Sending…' : 'Send'}</button>
    </Sheet>
  )
}

const QUICK = [
  { to: '/memories?new=1', i: 'photo', t: 'Memory' },
  { to: '/calendar?new=1', i: 'cal', t: 'Event' },
  { to: '/letters?new=letter', i: 'mail', t: 'Letter' },
  { to: '/lists?new=note', i: 'note', t: 'Note' },
  { to: '/jar?new=1', i: 'jar', t: 'Jar note' },
  { to: '/locket', i: 'camera', t: 'Locket photo' },
  { to: '/lists?new=1', i: 'list', t: 'Date idea' },
  { to: '/goals?new=1', i: 'target', t: 'Goal' },
  { action: 'checkin', i: 'home', t: 'Check in' },
  { to: '/doodle', i: 'edit', t: 'Doodle' },
]
function QuickAdd() {
  const [open, setOpen] = useState(false)
  const [checkin, setCheckin] = useState(false)
  const navigate = useNavigate()
  const { settings, meSlot } = useStore()
  const items = meSlot === (settings.trackerSlot || '2') ? [{ to: '/period?new=log', i: 'drop', t: 'Log period' }, ...QUICK] : QUICK
  return (
    <>
      <Fab label="Add something" onClick={() => setOpen(true)} />
      {open && (
        <Sheet title="Add something" onClose={() => setOpen(false)}>
          <div className="quick-grid">
            {items.map((q) => (
              <button key={q.t} className="quick" onClick={() => { setOpen(false); if (q.action) setCheckin(true); else navigate(q.to, { replace: true }) }}>
                <span className="tile-ic" aria-hidden="true"><Icon name={q.i} /></span>{q.t}
              </button>
            ))}
          </div>
        </Sheet>
      )}
      {checkin && <CheckinSheet onClose={() => setCheckin(false)} />}
    </>
  )
}
