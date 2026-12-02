import { Link } from 'react-router-dom'
import { useStore } from '../lib/store'
import { MORE_GROUPS } from '../lib/nav'
import { Icon } from '../components/ui'
import { Spark } from '../components/sigils'
import { daysBetween, timeAgo, todayISO } from '../lib/dates'
import { useCycle } from '../lib/useCycle'

const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`
const inDays = (n) => (n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n}d`)

// One short live line per tile, so the space says something useful
function useStatus() {
  const { list, meSlot, partnerSlot, partner, settings } = useStore()
  const { stats, isTracker, trackerName } = useCycle()
  const today = todayISO()
  const st = {}
  const letters = list('letter').filter((l) => l.data.to === meSlot)
  const locked = letters.filter((l) => l.data.unlockAt && l.data.unlockAt > today).length
  st['/letters'] = locked ? `${locked} sealed` : letters.length ? plural(letters.length, 'letter') : 'Write one'
  const tat = list('tattoo')
  const forMe = tat.filter((t) => t.data.status === 'for-you' && t.created_by !== meSlot).length
  st['/tattoos'] = forMe ? `${forMe} for you` : tat.length ? plural(tat.length, 'design') : 'Post a design'
  const dood = list('doodle')[0]
  st['/doodle'] = dood ? timeAgo(dood.created_at) : 'Draw first'
  const jar = list('jar-note').filter((n) => n.data.to === meSlot)
  st['/jar'] = jar.length ? `${jar.length} in jar` : 'Drop a note'
  const photos = list('daily-photo').filter((p) => p.data.date === today)
  const mine = photos.some((p) => p.created_by === meSlot), theirs = photos.some((p) => p.created_by === partnerSlot)
  const snap = list('snap').find((x) => x.created_by === partnerSlot)
  st['/locket'] = snap ? `${partner} · ${timeAgo(snap.created_at)}` : 'Send a photo'
  st['/daily'] = mine && theirs ? 'Both posted' : theirs ? `${partner} posted` : mine ? `Waiting on ${partner}` : 'Post today'
  const guessed = list('guess').length
  st['/quiz'] = guessed ? `${guessed} guess${guessed === 1 ? '' : 'es'}` : 'Play'
  const songs = list('song').length
  st['/music'] = songs ? plural(songs, 'song') : 'Add a song'
  const pins = list('memory').filter((m) => m.data.lat != null).length
  st['/map'] = pins ? plural(pins, 'pin') : 'No pins'
  const places = list('place').length
  st['/places'] = places ? `${places} saved` : 'Add home'
  st['/review'] = today.slice(0, 4)
  if (stats.last) {
    const n = stats.ongoing ? null : daysBetween(today, stats.nextStart)
    st['/period'] = stats.ongoing ? `Day ${stats.periodDay}` : stats.late ? `${stats.late}d late` : `Due ${inDays(n)}`
  } else st['/period'] = isTracker ? 'Log a period' : `${trackerName}'s cycle`
  const well = list('wellness').find((w) => w.created_by === meSlot && w.data.date === today)
  st['/wellness'] = well?.data.water ? `${well.data.water} glasses` : 'Log water'
  const trip = list('trip').filter((t) => t.data.start && t.data.start >= today).sort((a, b) => a.data.start.localeCompare(b.data.start))[0]
  st['/trips'] = trip ? `${trip.data.name.split(' ')[0]} ${inDays(daysBetween(today, trip.data.start))}` : 'Plan one'
  const net = { 1: 0, 2: 0 }
  for (const b of list('bill')) { const o = b.data.share === 'half' ? b.data.amount / 2 : b.data.amount; net[b.data.paidBy] += o; net[b.data.paidBy === '1' ? '2' : '1'] -= o }
  const owe = Math.round(Math.abs(net[meSlot]))
  st['/money'] = owe < 1 ? 'All square' : net[meSlot] < 0 ? `You owe ${settings.currency || '₱'}${owe.toLocaleString()}` : `${partner} owes you`
  const wishes = list('wish').filter((w) => !w.data.claimedBy).length
  st['/wishlist'] = wishes ? `${wishes} wish${wishes === 1 ? '' : 'es'}` : 'Add a wish'
  const goals = list('goal').filter((g) => (g.data.current || 0) < g.data.target).length
  st['/goals'] = goals ? `${goals} active` : 'Set a goal'
  return st
}

function XTile({ to, i, t, short, s, badge, status }) {
  return (
    <Link to={to} className={`xtile ${badge ? 'has-badge' : ''}`} aria-label={`${t}: ${badge ? `${badge} new` : status || s}`}>
      <span className="tile-ic" aria-hidden="true"><Icon name={i} /></span>
      <span className="xl">{short || t}</span>
      <span className="xs">{badge ? `${badge} new` : status}</span>
      {badge > 0 && <span className="badge" aria-hidden="true">{badge}</span>}
    </Link>
  )
}

function Group({ title, items, badges, status, cols, className = '' }) {
  return (
    <section className={`xgroup ${className}`} aria-label={title}>
      <h2 className="xtitle"><Spark size={9} />{title}</h2>
      <div className="xgrid" style={{ '--cols': cols || Math.min(4, items.length) }}>
        {items.map((l) => <XTile key={l.to} {...l} badge={badges[l.to]} status={status[l.to]} />)}
      </div>
    </section>
  )
}

export default function More() {
  const { list, meSlot } = useStore()
  const today = todayISO()
  const badges = {
    '/letters': list('letter').filter((l) => l.data.to === meSlot && !l.data.read && (!l.data.unlockAt || l.data.unlockAt <= today)).length,
    '/jar': list('jar-note').filter((n) => n.data.to === meSlot && !n.data.opened).length,
  }
  const status = useStatus()
  const [us, memories, plans, care] = MORE_GROUPS
  return (
    <>
      <h1 className="explore-h">Explore</h1>
      <div className="xgroups">
        <Group {...us} badges={badges} status={status} cols={4} />
        <div className="xrow">
          <Group {...memories} badges={badges} status={status} cols={2} />
          <Group {...care} badges={badges} status={status} cols={2} />
        </div>
        <Group {...plans} badges={badges} status={status} cols={4} />
      </div>
    </>
  )
}
