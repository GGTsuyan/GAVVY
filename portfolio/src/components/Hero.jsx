import { useEffect, useRef, useState } from 'react'
import { sides, site } from '../data/site.js'
import { goTo, useInView, useStill } from '../lib/motion.js'
import { useOpen } from '../lib/open.js'
import { reels } from '../lib/reel.js'
import { Loop } from './Media.jsx'
import { Wave } from './Wave.jsx'

const HOLD = 3400 // how long each piece stays

function Clock() {
  const [time, set] = useState('')
  useEffect(() => {
    const show = () => set(new Intl.DateTimeFormat('en', { hour: 'numeric', minute: '2-digit', timeZone: site.timeZone }).format(new Date()))
    show()
    const t = setInterval(show, 10000)
    return () => clearInterval(t)
  }, [])
  return time ? <>, {time} right now</> : null
}

export function Hero({ side, paused }) {
  const reel = reels[side], [lead, about] = sides[side].intro
  const box = useRef(null), frame = useRef(null)
  const open = useOpen()
  const [at, setAt] = useState(0)
  const [stopped, setStopped] = useState(false)
  const [over, setOver] = useState(false)
  const quiet = useStill()
  const visible = useInView(box, { once: false, margin: '0px' })
  const runs = visible && !paused && !stopped && !over && !quiet && reel.length > 1

  useEffect(() => {
    if (!runs || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = setTimeout(() => setAt((at + 1) % reel.length), HOLD)
    return () => clearTimeout(t)
  }, [runs, at, reel.length])

  const now = reel[at]
  const Frame = now?.url ? 'a' : 'button' // a video opens where it's hosted, a project opens here
  return (
    <section className="hero" id="top" ref={box} style={{ '--ratio': now?.ratio.toFixed(4) }}>
      <h1 className="hero-name">
        {site.nameLines.map((line, i) => <Wave key={line} text={line} now delay={0.1 + i * 0.12} className={`hero-line line-${i + 1}`} />)}
      </h1>

      {now && <Frame ref={frame} className="hero-frame" aria-label={now.url ? `Watch ${now.title} (opens in a new tab)` : `Open ${now.title}`}
        {...(now.url ? { href: now.url, target: '_blank', rel: 'noreferrer' } : { type: 'button', onClick: () => open(now.slug, frame.current) })}>
        <span onPointerEnter={(e) => e.pointerType === 'mouse' && setOver(true)} onPointerLeave={() => setOver(false)}>
          {reel.map((r, i) => (
            <span key={r.slug} className={`hero-cut ${i === at ? 'on' : ''}`}>
              <img src={r.src} alt="" fetchPriority={i ? 'low' : 'high'} loading={i ? 'lazy' : 'eager'} />
              {r.loop && <Loop src={r.loop} play={i === at && visible && !paused} />}
            </span>
          ))}
        </span>
      </Frame>}

      <div className="hero-foot">
        <p className="hero-intro"><strong>{lead}</strong> {about}</p>
        <div className="hero-side">
          {now && (
            <p className="hero-now">
              <span className="subtitle">{now.title}</span>
              {reel.length > 1 && !quiet && <button type="button" className="quiet-button" onClick={() => setStopped(!stopped)}>{stopped ? 'Play' : 'Pause'}</button>}
            </p>
          )}
          <p className="hero-status">
            {site.available && <span className="hero-available">{site.availability}</span>}
            <span>{site.location}<Clock /></span>
          </p>
        </div>
        <a className="button hero-go" href="#work" onClick={(e) => { e.preventDefault(); goTo('work') }}>See the work</a>
      </div>
    </section>
  )
}
