import { useRef } from 'react'
import { useInView } from '../lib/motion.js'

// Large text whose letters rise out of a slot, one after another.
// `now`: play right away (the name at the top) instead of when scrolled to.
export function Wave({ as: Tag = 'span', text, now = false, delay = 0, className = '', ...rest }) {
  const ref = useRef(null)
  const seen = useInView(ref)
  let i = 0
  const total = text.replace(/\s/g, '').length
  const step = Math.min(0.035, 0.5 / total)
  return (
    <Tag ref={ref} className={`wave ${now ? 'now' : ''} ${seen ? 'seen' : ''} ${className}`} {...rest}>
      <span className="sr">{text}</span>
      <span aria-hidden="true">
        {text.split(' ').map((word, w) => (
          <span key={w}>{w > 0 && ' '}
            <span className="wave-word">
              {[...word].map((c, k) => <span key={k} className="wave-char" style={{ '--d': `${(delay + i++ * step).toFixed(3)}s` }}>{c}</span>)}
            </span>
          </span>
        ))}
      </span>
    </Tag>
  )
}
