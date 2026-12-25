import { useRef } from 'react'
import { otherSide, sides } from '../data/site.js'
import { useLink } from '../lib/open.js'
import { reels } from '../lib/reel.js'
import { useProgress } from '../lib/motion.js'

// The way into the other portfolio. A slit that opens as you scroll to it.
export function OtherSide({ side }) {
  const ref = useRef(null), shot = useRef(null)
  const link = useLink()
  const other = otherSide(side), s = sides[other]
  useProgress(ref, (p, el) => el.style.setProperty('--p', Math.min(1, p * 1.8).toFixed(3)))
  return (
    <a className={`other other-${other}`} ref={ref} {...link(other, () => shot.current)}>
      <span className="other-shot" ref={shot}>{reels[other][0] && <img src={reels[other][0].src} alt="" loading="lazy" decoding="async" />}</span>
      <span className="other-line">{s.invite}</span>
      <span className="button">{s.see}</span>
    </a>
  )
}
