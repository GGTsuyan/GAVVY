import { useEffect, useRef, useState } from 'react'
import { sides, site } from '../data/site.js'
import { calm, setStill, useMedia, useStill } from '../lib/motion.js'
import { useLink } from '../lib/open.js'
import { reels } from '../lib/reel.js'
import { Loop } from './Media.jsx'
import { Wave } from './Wave.jsx'

const HOLD = { dev: 1500, film: 1900 } // how long each piece stays while you lean on its side

function Half({ side, leaning, onLean, onDone, once }) {
  const s = sides[side], reel = reels[side]
  const shot = useRef(null)
  const link = useLink()
  const [at, setAt] = useState(0)

  useEffect(() => {
    if (!leaning || calm()) return
    const t = setTimeout(() => {
      if (once && at === 2) { setAt(0); onDone() } else setAt((at + 1) % reel.length)
    }, once ? 800 : HOLD[side])
    return () => clearTimeout(t)
  }, [leaning, at, once, onDone, reel.length, side])

  return (
    <a className={`half half-${side}`} {...link(side, () => shot.current)}
      onPointerEnter={(e) => e.pointerType === 'mouse' && onLean(side)}
      onFocus={(e) => e.target.matches(':focus-visible') && onLean(side)} onBlur={() => onLean(null)}>
      <span className="half-shot" ref={shot}>
        {reel.map((r, i) => (
          <span key={r.slug} className={`hero-cut ${i === at ? 'on' : ''}`}>
            <img src={r.src} alt="" fetchPriority={i ? 'low' : 'high'} />
            {r.loop && !once && <Loop src={r.loop} play={leaning && i === at} />}
          </span>
        ))}
      </span>
      <span className="half-text">
        <Wave text={s.line[0]} now delay={side === 'film' ? 0.35 : 0.1} className="half-line" />{' '}
        <Wave text={s.line[1]} now delay={side === 'film' ? 0.5 : 0.25} className="half-line" />
        <span className="half-foot">
          <span className="half-name">{s.name}</span>
          <span className="half-list">{reel.map((r, i) => <span key={r.slug} className={leaning && i === at ? 'on' : ''}>{r.title}{i < reel.length - 1 && ', '}</span>)}</span>
        </span>
      </span>
    </a>
  )
}

// One frame with a cut in it, and one sentence that runs across the cut. Each side is a way in.
export function Home() {
  const [lean, setLean] = useState(null)
  const quiet = useStill()
  const touch = useMedia('(hover: none)')
  const [turn, setTurn] = useState(null)

  // Nothing to hover on a phone, so each side cuts through three pieces once and then rests
  useEffect(() => {
    if (!touch) return
    const t = setTimeout(() => setTurn('dev'), 1300)
    return () => clearTimeout(t)
  }, [touch])
  const [toFilm] = useState(() => () => setTurn('film'))
  const [toRest] = useState(() => () => setTurn(null))

  const now = touch ? turn : lean
  return (
    <main className={`home ${!touch && lean ? `lean-${lean}` : ''}`} tabIndex={-1}>
      <header className="home-top">
        <h1>{site.name}</h1>
        <p>{site.available && <span className="hero-available">{site.availability}</span>} <span>{site.location}</span></p>
      </header>
      <nav className="halves" aria-label="Choose a portfolio" onPointerLeave={() => setLean(null)}>
        <Half side="dev" leaning={now === 'dev'} once={touch} onLean={setLean} onDone={toFilm} />
        <Half side="film" leaning={now === 'film'} once={touch} onLean={setLean} onDone={toRest} />
      </nav>
      <button type="button" className="quiet-button home-motion" onClick={() => setStill(!quiet)}>{quiet ? 'Turn motion on' : 'Turn motion off'}</button>
    </main>
  )
}
