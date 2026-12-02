import { Link } from 'react-router-dom'
import { useStore } from '../lib/store'
import { MORE_GROUPS } from '../lib/nav'
import { PageHead } from '../components/ui'
import { todayISO } from '../lib/dates'

export default function More() {
  const { list, meSlot } = useStore()
  const today = todayISO()
  const badges = {
    '/letters': list('letter').filter((l) => l.data.to === meSlot && !l.data.read && (!l.data.unlockAt || l.data.unlockAt <= today)).length,
    '/jar': list('jar-note').filter((n) => n.data.to === meSlot && !n.data.opened).length,
  }
  return (
    <>
      <PageHead title="More" />
      {MORE_GROUPS.map((g) => (
        <section key={g.title} style={{ marginBottom: 26 }}>
          <h2 style={{ marginBottom: 10 }}>{g.title}</h2>
          <div className="more-grid">
            {g.items.map((l) => (
              <Link key={l.to} to={l.to}>
                <span className="e" aria-hidden="true">{l.e}</span><b>{l.t}</b>
                <span style={badges[l.to] ? { color: 'var(--p1)', fontWeight: 600 } : null}>
                  {badges[l.to] ? `${badges[l.to]} waiting for you` : l.s}
                </span>
              </Link>
            ))}
          </div>
        </section>
      ))}
      <div className="more-grid"><Link to="/settings"><span className="e" aria-hidden="true">⚙️</span><b>Settings</b><span>Names, notifications, backup</span></Link></div>
    </>
  )
}
