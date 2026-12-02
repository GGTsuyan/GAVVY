import { Link } from 'react-router-dom'
import { useStore } from '../lib/store'
import { PageHead } from '../components/ui'

export default function More() {
  const { list, meSlot } = useStore()
  const unread = list('letter').filter((l) => l.data.to === meSlot && !l.data.read).length
  const links = [
    { to: '/letters', e: '💌', t: 'Letters & notes', s: unread ? `${unread} unread letter${unread > 1 ? 's' : ''}` : 'Write to each other' },
    { to: '/trips', e: '✈️', t: 'Trips', s: 'Plans, budget, packing' },
    { to: '/period', e: '🌸', t: 'Cycle', s: 'Period tracker and predictions' },
    { to: '/goals', e: '🎯', t: 'Goals & answers', s: 'Shared goals, past questions' },
    { to: '/settings', e: '⚙️', t: 'Settings', s: 'Names, dates, backup' },
  ]
  return (
    <>
      <PageHead title="More" />
      <div className="more-grid">
        {links.map((l) => (
          <Link key={l.to} to={l.to}><span className="e" aria-hidden="true">{l.e}</span><b>{l.t}</b><span style={unread && l.to === '/letters' ? { color: 'var(--accent)', fontWeight: 600 } : null}>{l.s}</span></Link>
        ))}
      </div>
    </>
  )
}
