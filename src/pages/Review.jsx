import { useState } from 'react'
import { useStore } from '../lib/store'
import { addDays, daysBetween, fmt, parseISO, toISO, todayISO } from '../lib/dates'
import { ord } from '../lib/events'
import { MOODS } from '../lib/content'
import { Empty, Icon, PageHead, Photo } from '../components/ui'

// Year N runs from the Nth-1 anniversary to the Nth anniversary
function yearRange(start, n) {
  const s = parseISO(start)
  const from = toISO(new Date(s.getFullYear() + n - 1, s.getMonth(), s.getDate()))
  const to = addDays(toISO(new Date(s.getFullYear() + n, s.getMonth(), s.getDate())), -1)
  return { from, to }
}

export default function Review() {
  const { settings, list, nameOf } = useStore()
  const today = todayISO()
  const years = settings.startDate ? Math.floor(daysBetween(settings.startDate, today) / 365.25) + 1 : 0
  const [n, setN] = useState(years)
  if (!years) return <><PageHead title="Our year" /><Empty title="Set your start date" text="Add the day you got together in Settings." /></>
  const { from, to } = yearRange(settings.startDate, n)
  const inRange = (d) => d && d >= from && d <= to
  const byDate = (k, f = (x) => x.created_at.slice(0, 10)) => list(k).filter((x) => inRange(f(x)))

  const stats = (() => {
    const mems = byDate('memory', (m) => m.data.date)
    const photos = mems.filter((m) => m.data.photo)
    const places = {}
    for (const m of mems) if (m.data.location) places[m.data.location] = (places[m.data.location] || 0) + 1
    const moodCount = {}
    for (const m of byDate('mood')) moodCount[m.data.k] = (moodCount[m.data.k] || 0) + 1
    const topMood = Object.entries(moodCount).sort((a, b) => b[1] - a[1])[0]
    const per = (k) => { const xs = byDate(k); return { '1': xs.filter((x) => x.created_by === '1').length, '2': xs.filter((x) => x.created_by === '2').length } }
    return {
      mems, photos: [...photos, ...byDate('daily-photo', (p) => p.data.date)].slice(0, 9),
      places: Object.entries(places).sort((a, b) => b[1] - a[1]).slice(0, 5),
      letters: per('letter'), nudges: per('nudge'), jar: per('jar-note'),
      answers: new Set(byDate('answer', (a) => a.data.date).map((a) => a.data.date)).size,
      dates: list('list').filter((i) => i.data.list === 'dates' && i.data.done && inRange(i.updated_at.slice(0, 10))).length,
      trips: byDate('trip', (t) => t.data.start || t.created_at.slice(0, 10)),
      dailies: byDate('daily-photo', (p) => p.data.date).length,
      topMood, first: [...mems].sort((a, b) => a.data.date.localeCompare(b.data.date))[0],
    }
  })()

  const partial = to >= today
  const days = daysBetween(from, partial ? today : to) + 1
  return (
    <>
      <PageHead title="Our year" sub={`${fmt(from)} to ${partial ? 'today' : fmt(to)}`} />
      {years > 1 && <div className="seg">{Array.from({ length: years }, (_, i) => i + 1).map((y) => <button key={y} className={n === y ? 'on' : ''} onClick={() => setN(y)}>Year {y}</button>)}</div>}

      <div className="review-hero">
        <p className="small muted">{partial ? 'So far in our' : 'Our'}</p>
        <p className="display">{n}{ord(n)} year</p>
        <p className="big">{days}</p>
        <p className="small muted">days of {settings.name1} &amp; {settings.name2}</p>
      </div>

      {stats.photos.length > 0 && (
        <div className="mosaic section">{stats.photos.map((p) => <Photo key={p.id} path={p.data.photo} className="mimg" thumb alt={p.data.title || p.data.caption || ''} />)}</div>
      )}

      <div className="review-grid section">
        <Stat v={stats.mems.length} k="memories saved" />
        <Stat v={stats.dates} k="date ideas done" />
        <Stat v={stats.answers} k="daily questions answered" />
        <Stat v={stats.trips.length} k={stats.trips.length === 1 ? 'trip' : 'trips'} />
        <Stat v={stats.dailies} k="photos of the day" />
        <Stat v={stats.letters['1'] + stats.letters['2']} k="letters written" />
      </div>

      <section className="section">
        <div className="section-head"><h2>Who did what</h2></div>
        <div className="rows">
          {[['Letters written', stats.letters], ['Nudges sent', stats.nudges], ['Love jar notes', stats.jar]].map(([label, v]) => (
            <div key={label} className="rowi"><div className="grow t">{label}</div>
              <span className="who p1">{nameOf('1')} {v['1']}</span><span className="who p2" style={{ marginLeft: 12 }}>{nameOf('2')} {v['2']}</span></div>
          ))}
        </div>
      </section>

      {(stats.places.length > 0 || stats.topMood || stats.first) && (
        <section className="section">
          <div className="section-head"><h2>Highlights</h2></div>
          <div className="rows">
            {stats.first && <div className="rowi"><span className="ic" aria-hidden="true"><Icon name="spark" /></span><div><div className="t">First memory of the year</div><div className="s">{stats.first.data.title}, {fmt(stats.first.data.date)}</div></div></div>}
            {stats.places.map(([p, c]) => <div key={p} className="rowi"><span className="ic" aria-hidden="true"><Icon name="pin" /></span><div><div className="t">{p}</div><div className="s">{c} {c === 1 ? 'memory' : 'memories'}</div></div></div>)}
            {stats.topMood && <div className="rowi"><span className="emoji">{MOODS.find((m) => m.k === stats.topMood[0])?.e}</span><div><div className="t">Most shared mood</div><div className="s">{stats.topMood[0]}, {stats.topMood[1]} times</div></div></div>}
          </div>
        </section>
      )}
    </>
  )
}
const Stat = ({ v, k }) => <div><div className="v">{v}</div><div className="k">{k}</div></div>
