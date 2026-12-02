import { Suspense, lazy, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useStore } from '../lib/store'
import { daysBetween, fmt, fmtShort, monthsAndDays, timeAgo, todayISO } from '../lib/dates'
import { upcoming } from '../lib/events'
import { MOODS, NUDGES, QUESTIONS } from '../lib/content'
import { useCycle } from '../lib/useCycle'
import { phaseOf } from '../lib/period'
import { answerStreak } from '../lib/streak'
import { Fab, Field, Icon, Photo, Reactions, Sheet, useToast } from '../components/ui'
import { SigilCrown, Spark } from '../components/sigils'
import { nearestPlace, useWhere } from '../lib/where'
import { currentSpot, distanceKm, fmtKm, locationStuck, noteLocation } from '../lib/geo'

const MiniMap = lazy(() => import('../components/MiniMap'))

export default function Home() {
  const { settings, meSlot } = useStore()
  const today = todayISO()
  const days = settings.startDate ? daysBetween(settings.startDate, today) + 1 : 0
  const md = settings.startDate ? monthsAndDays(settings.startDate) : null
  const tracker = meSlot === (settings.trackerSlot || '2')

  return (
    <>
      <section className="hero" aria-label="Days together">
        <div className="hero-art">
          <SigilCrown />
          <div className="art-frame">
            <img src="/us.webp" alt={`${settings.name1} and ${settings.name2}, hand drawn`} width="832" height="858" />
          </div>
        </div>
        <div className="hero-c">
          <div className="count">{days.toLocaleString()}</div>
          <div className="count-label">days together</div>
          <div className="names"><b className="n1">{settings.name1}</b><Spark size={10} /><b className="n2">{settings.name2}</b></div>
        </div>
        {md && <div className="since">{md.months} months · {md.days} days · since {fmt(settings.startDate)}</div>}
      </section>

      <Clocks />
      <SpecialDay />
      <UsNow />
      <TodayPanel />
      <NextPanel tracker={tracker} />
      <HereBefore />
      <OnThisDay />
      <QuickAdd />
    </>
  )
}

// ---------- panels: one style, rows inside ----------
function Panel({ title, link, children }) {
  return (
    <section className="pg" aria-label={title}>
      <div className="pg-head"><span>{title}</span>{link}</div>
      {children}
    </section>
  )
}

function Row({ to, onClick, lead, t, s, end, hot, tClass = '' }) {
  const body = (
    <>
      <span className={`lead ${hot ? 'hot' : ''}`} aria-hidden="true">{lead}</span>
      <span className="grow"><span className={`t ${tClass}`}>{t}</span>{s && <span className={`s ${hot === 's' ? 'hot' : ''}`}>{s}</span>}</span>
      {end !== undefined ? end : (to || onClick) ? <Icon name="right" className="chev" /> : null}
    </>
  )
  if (to) return <Link to={to} className="pg-row">{body}</Link>
  if (onClick) return <button className="pg-row" onClick={onClick}>{body}</button>
  return <div className="pg-row">{body}</div>
}

const Dots = ({ a, b }) => {
  const { meSlot, partnerSlot, partner } = useStore()
  return (
    <span className="dots-2" aria-label={`You ${a ? 'done' : 'not yet'}, ${partner} ${b ? 'done' : 'not yet'}`}>
      <i className={`p${meSlot} ${a ? 'on' : ''}`} /><i className={`p${partnerSlot} ${b ? 'on' : ''}`} />
    </span>
  )
}

// Moods, the partner's latest nudge, and sending one back
function UsNow() {
  const { list, meSlot, partnerSlot, partner, add } = useStore()
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const moods = list('mood')
  const mine = moods.find((m) => m.created_by === meSlot)
  const theirs = moods.find((m) => m.created_by === partnerSlot)
  const nudge = list('nudge').find((n) => n.data.to === meSlot)
  const fresh = nudge && Date.now() - new Date(nudge.created_at) < 1000 * 60 * 60 * 24
  const send = async (n) => { await add('nudge', { to: partnerSlot, e: n.e, t: n.t }); toast(`Sent to ${partner} ${n.e}`) }
  return (
    <Panel title="Us now">
      <Row onClick={() => setOpen(true)} lead={<span className={`face p${meSlot} ${mine ? '' : 'blank'}`}>{mine ? mine.data.e : '+'}</span>}
        t={<><b className={`p${meSlot} who`}>You</b>{mine ? ` feel ${mine.data.k}` : ''}</>}
        s={mine ? `${mine.data.note ? `“${mine.data.note}” · ` : ''}${timeAgo(mine.created_at)} · tap to change` : 'Tap to share how you feel'} />
      <Row lead={<span className={`face p${partnerSlot} ${theirs ? '' : 'blank'}`}>{theirs ? theirs.data.e : '·'}</span>}
        t={<><b className={`p${partnerSlot} who`}>{partner}</b>{theirs ? ` feels ${theirs.data.k}` : ''}</>}
        s={theirs ? `${theirs.data.note ? `“${theirs.data.note}” · ` : ''}${timeAgo(theirs.created_at)}` : 'No mood yet'} end={null} />
      {fresh && <Row lead={<span className="emo">{nudge.data.e}</span>} t={`${partner} ${nudge.data.t}`} s={timeAgo(nudge.created_at)} end={null} />}
      <div className="pg-row nudges-row">
        <span className="grow s">Send {partner}</span>
        {NUDGES.map((n) => (
          <button key={n.e} className="nudge" onClick={() => send(n)} aria-label={`Send ${n.t}`} title={n.t}><span aria-hidden="true">{n.e}</span></button>
        ))}
      </div>
      {open && <MoodSheet onClose={() => setOpen(false)} />}
    </Panel>
  )
}

// Question, photo of the day, where we are, and little extras
function TodayPanel() {
  const { list, meSlot, partnerSlot, partner } = useStore()
  const where = useWhere()
  const [sheet, setSheet] = useState(null) // 'question' | 'where'
  const [checking, setChecking] = useState(false)
  const today = todayISO()
  const photos = list('daily-photo').filter((p) => p.data.date === today)
  const posted = photos.some((p) => p.created_by === meSlot)
  const partnerPosted = photos.some((p) => p.created_by === partnerSlot)
  const answers = list('answer').filter((a) => a.data.date === today)
  const answered = answers.some((a) => a.created_by === meSlot)
  const partnerAnswered = answers.some((a) => a.created_by === partnerSlot)
  const jar = list('jar-note').filter((n) => n.data.to === meSlot && !n.data.opened).length
  const capsules = list('letter').filter((l) => l.data.to === meSlot && !l.data.read && l.data.unlockAt === today).length
  const since7 = new Date(Date.now() - 7 * 86400000).toISOString()
  const doodle = list('doodle').find((x) => x.created_by === partnerSlot && x.created_at > since7)
  const since12 = new Date(Date.now() - 12 * 3600 * 1000).toISOString()
  const checkin = list('checkin').find((c) => c.created_by === partnerSlot && c.created_at > since12)
  const p = where.partner
  const stuck = where.meSharing && locationStuck()
  const whereT = p ? `${partner}${p.place ? ` · at ${p.place.name}` : where.km !== null ? ` · ${fmtKm(where.km)}` : ''}` : where.partnerSharing ? `${partner} hasn't been seen yet` : `${partner} isn't sharing location`
  const whereS = stuck ? "Your location isn't working. Tap to fix"
    : checkin ? `${CHECKINS[checkin.data.type]?.me.replace("I'm ", '')} · ${timeAgo(checkin.created_at)}`
    : p ? `Seen ${timeAgo(p.at)}` : 'Home safe · On my way'
  const qStatus = answered ? (partnerAnswered ? 'You both answered' : `Waiting for ${partner}`) : partnerAnswered ? `${partner} answered. Answer to see it` : 'Answer to unlock theirs'
  return (
    <Panel title="Today">
      <Row onClick={() => setSheet('question')} lead={<Icon name="quiz" />} hot={!answered} t={questionFor(today)} tClass="qt" s={qStatus} end={<Dots a={answered} b={partnerAnswered} />} />
      <Row to="/daily" lead={<Icon name="camera" />} hot={!posted} t="Photo of the day" s={posted ? (partnerPosted ? 'You both posted' : `Waiting for ${partner}`) : partnerPosted ? `${partner} posted. Post yours to see it` : 'Post yours'} end={<Dots a={posted} b={partnerPosted} />} />
      <Row onClick={() => setSheet('where')} lead={<Icon name="pin" />} hot={stuck ? 's' : false} t={whereT} s={whereS} />
      {doodle && <Row to="/doodle" lead={<Photo path={doodle.data.photo} alt="" className="thumb" />} t={`${partner} drew you this`} s={`${timeAgo(doodle.created_at)} · draw back`} />}
      {jar > 0 && <Row to="/jar" lead={<Icon name="jar" />} hot t={`${jar} note${jar === 1 ? '' : 's'} in your love jar`} s={`From ${partner}`} />}
      {capsules > 0 && <Row to="/letters" lead={<Icon name="lock" />} hot t="A time capsule opens today" s={`From ${partner}`} />}
      {sheet === 'question' && <Sheet title="Today's question" onClose={() => setSheet(null)}><Question bare /></Sheet>}
      {sheet === 'where' && <Sheet title="Where we are" onClose={() => setSheet(null)}><WhereCard bare onCheckin={(t) => { setSheet(null); setChecking(t) }} /></Sheet>}
      {checking && <CheckinSheet type={checking} onClose={() => setChecking(false)} />}
    </Panel>
  )
}

// The next few dates and the cycle, as plain lines
function NextPanel({ tracker }) {
  const { settings, list } = useStore()
  const items = useMemo(() => upcoming(settings, list('event'), 3), [settings, list])
  const cycle = <CycleRow key="cycle" />
  const events = items.map((e) => (
    <Row key={e.id} to="/calendar" lead={<span className="num">{e.days === 0 ? 'Today' : <>{e.days}<small>d</small></>}</span>}
      t={`${e.emoji || ''} ${e.title}`.trim()} s={fmtShort(e.date)} end={null} />
  ))
  if (!items.length && !cycle) return null
  return (
    <Panel title="Coming up" link={<Link to="/calendar">Calendar</Link>}>
      {tracker && cycle}
      {events.length ? events : <Row to="/calendar?new=1" lead={<Icon name="plus" />} t="Plan something together" />}
      {!tracker && cycle}
    </Panel>
  )
}

function CycleRow() {
  const { settings } = useStore()
  const { stats, logFor, isTracker, trackerName } = useCycle()
  if (!stats.last) return null
  const today = todayISO()
  const phase = phaseOf(stats)
  const until = daysBetween(today, stats.nextStart)
  const who = isTracker ? 'Your' : `${trackerName}'s`
  let n, t
  if (stats.ongoing) { n = stats.periodDay; t = `${who} period, day ${stats.periodDay}` }
  else if (stats.late) { n = stats.late; t = `${who} period is ${stats.late} day${stats.late === 1 ? '' : 's'} late` }
  else if (until === 0) { n = '0'; t = `${who} period may start today` }
  else { n = until; t = `${who} period` }
  let tip = null
  if (isTracker && stats.ongoing && !logFor(today)?.flow) tip = "Log today's flow"
  else if (isTracker && settings.trackPill && !logFor(today)?.pill) tip = 'Log your pill'
  else if (!stats.ongoing && !stats.late && until > 0 && until <= 2) tip = isTracker ? 'Pack pads or a cup' : `Stock up on ${trackerName}'s comfort food`
  return (
    <Row to="/period" lead={<span className="num cyc">{n}{!stats.ongoing && !stats.late && until > 0 && <small>d</small>}</span>}
      t={t} s={tip || `Cycle day ${stats.cycleDay}, ${phase?.toLowerCase()}`} hot={tip ? 's' : false} end={null} />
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
            <Photo path={m.data.photo} className="ph" fallback={<div className="ph">{m.data.emoji || '💗'}</div>} />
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
    <div className="clocks line">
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
          <Photo path={pick.data.photo} alt={pick.data.title} className="ph" />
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
        <Photo path={hit.data.photo} className="ph" fallback={<div className="ph">{hit.data.emoji || '📍'}</div>} />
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
                <div className="small muted">{where.km !== null ? `${fmtKm(where.km)} · ` : ''}seen {timeAgo(p.at)}</div>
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
  { to: '/daily', i: 'camera', t: 'Photo of the day' },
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
              <button key={q.t} className="quick" onClick={() => { setOpen(false); if (q.action) setCheckin(true); else navigate(q.to) }}>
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
