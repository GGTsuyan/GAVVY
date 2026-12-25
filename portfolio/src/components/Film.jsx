import { useEffect, useRef, useState } from 'react'
import { film } from '../data/film.js'
import { useMedia, useProgress } from '../lib/motion.js'
import { FilmLink } from './Media.jsx'
import { Wave } from './Wave.jsx'

function Piece({ item }) {
  return (
    <FilmLink item={item} className="piece">
      <span className="piece-title">{item.title}</span>
      <span className="piece-category">{item.category}</span>
      {item.credits && <span className="piece-credits">{item.credits}</span>}
    </FilmLink>
  )
}

// Moves sideways while you scroll down on large screens. On touch screens you swipe it.
function Reel({ items }) {
  const ref = useRef(null), track = useRef(null)
  const pinned = useMedia('(min-width: 1001px) and (pointer: fine) and (prefers-reduced-motion: no-preference)')
  const [far, setFar] = useState(0)

  useEffect(() => {
    if (!pinned) { track.current.style.transform = ''; setFar(0); return }
    const measure = () => setFar(Math.max(0, track.current.scrollWidth - track.current.parentElement.clientWidth))
    const ro = new ResizeObserver(measure)
    ro.observe(track.current)
    ro.observe(track.current.parentElement)
    return () => ro.disconnect()
  }, [pinned])
  useProgress(ref, (p) => { if (pinned) track.current.style.transform = `translate3d(${(-p * far).toFixed(1)}px, 0, 0)` }, 'pinned')

  // Tabbing to a piece that's off to the side scrolls the page to where it can be seen
  const focus = (e) => {
    if (!pinned || !far || !e.target.matches(':focus-visible')) return
    const view = track.current.parentElement
    view.scrollLeft = 0
    const want = Math.min(1, Math.max(0, (e.target.offsetLeft - view.clientWidth * 0.2) / far))
    const top = ref.current.getBoundingClientRect().top + scrollY
    scrollTo({ top: top + want * (ref.current.offsetHeight - innerHeight), behavior: 'instant' })
  }

  return (
    <div className={`reel ${pinned ? 'pinned' : ''}`} ref={ref} style={pinned ? { height: `calc(100vh + ${far}px)` } : undefined}>
      <div className="reel-view">
        <h3 className="reel-title">Ads and launches</h3>
        <div className="reel-window">
          <div className="reel-track" ref={track} onFocus={focus}>{items.map((f) => <Piece key={f.slug} item={f} />)}</div>
        </div>
      </div>
    </div>
  )
}

export function Film() {
  const features = film.filter((f) => f.group === 'feature'), reel = film.filter((f) => f.group === 'reel')
  return (
    <section className="film" id="work">
      <header className="section-head">
        <Wave as="h2" text="Film" className="section-title" />
        <p>Music videos, ads and edits. These are short previews. Open one to watch the full video on Google Drive.</p>
      </header>
      <div className="features">{features.map((f) => <Piece key={f.slug} item={f} />)}</div>
      {reel.length > 0 && <Reel items={reel} />}
    </section>
  )
}
