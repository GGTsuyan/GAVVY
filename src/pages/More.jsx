import { Link } from 'react-router-dom'
import { useStore } from '../lib/store'
import { MORE_GROUPS } from '../lib/nav'
import { Icon, PageHead } from '../components/ui'
import { Spark } from '../components/sigils'
import { todayISO } from '../lib/dates'

function Tile({ to, i, t, s, badge }) {
  return (
    <Link to={to} className={`tile ${badge ? 'has-badge' : ''}`}>
      <span className="tile-ic" aria-hidden="true"><Icon name={i} /></span>
      <b>{t}</b>
      <span className="tile-s">{badge ? `${badge} waiting for you` : s}</span>
      {badge > 0 && <span className="badge" aria-hidden="true">{badge}</span>}
    </Link>
  )
}

export default function More() {
  const { list, meSlot } = useStore()
  const today = todayISO()
  const badges = {
    '/letters': list('letter').filter((l) => l.data.to === meSlot && !l.data.read && (!l.data.unlockAt || l.data.unlockAt <= today)).length,
    '/jar': list('jar-note').filter((n) => n.data.to === meSlot && !n.data.opened).length,
  }
  return (
    <>
      <PageHead title="Explore" sub="Everything else" />
      {MORE_GROUPS.map((g) => (
        <section key={g.title} className="section">
          <h2 className="group-title"><Spark size={10} />{g.title}</h2>
          <div className="tiles">
            {g.items.map((l) => <Tile key={l.to} {...l} badge={badges[l.to]} />)}
          </div>
        </section>
      ))}
      <section className="section">
        <div className="tiles">
          <Tile to="/settings" i="gear" t="Settings" s="Names, notifications, backup" />
        </div>
      </section>
    </>
  )
}
