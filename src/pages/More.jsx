import { Link } from 'react-router-dom'
import { useStore } from '../lib/store'
import { MORE_GROUPS } from '../lib/nav'
import { Icon } from '../components/ui'
import { Spark } from '../components/sigils'
import { todayISO } from '../lib/dates'

function XTile({ to, i, t, short, s, badge }) {
  return (
    <Link to={to} className={`xtile ${badge ? 'has-badge' : ''}`} aria-label={`${t}: ${badge ? `${badge} new` : s}`}>
      <span className="tile-ic" aria-hidden="true"><Icon name={i} /></span>
      <span className="xl">{badge ? `${badge} new` : short || t}</span>
      {badge > 0 && <span className="badge" aria-hidden="true">{badge}</span>}
    </Link>
  )
}

function Group({ title, items, badges, cols, className = '' }) {
  return (
    <section className={`xgroup ${className}`} aria-label={title}>
      <h2 className="xtitle"><Spark size={9} />{title}</h2>
      <div className="xgrid" style={{ '--cols': cols || Math.min(4, items.length) }}>
        {items.map((l) => <XTile key={l.to} {...l} badge={badges[l.to]} />)}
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
  const [us, memories, plans, care] = MORE_GROUPS
  return (
    <>
      <h1 className="explore-h">Explore</h1>
      <div className="xgroups">
        <Group {...us} badges={badges} cols={4} />
        <div className="xrow">
          <Group {...memories} badges={badges} cols={3} />
          <Group {...care} badges={badges} cols={2} />
        </div>
        <Group {...plans} badges={badges} cols={4} />
      </div>
    </>
  )
}
