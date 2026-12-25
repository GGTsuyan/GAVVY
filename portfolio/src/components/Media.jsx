import { useEffect, useRef, useState } from 'react'
import { still, useInView } from '../lib/motion.js'

// Stands in for a picture that hasn't been added yet. Says which project it belongs to and what's missing.
export function Placeholder({ title, note = 'Picture to come', ratio = 16 / 10 }) {
  return (
    <div className="placeholder" style={{ aspectRatio: ratio }} data-placeholder={title}>
      <span className="placeholder-title" aria-hidden="true">{title}</span>
      <span className="placeholder-note">{note}</span>
    </div>
  )
}

// A picture that opens from a letterbox when it comes into view
export function Opening({ children, className = '', ...rest }) {
  const ref = useRef(null)
  const seen = useInView(ref)
  return <div ref={ref} className={`opening ${seen ? 'seen' : ''} ${className}`} {...rest}>{children}</div>
}

// Silent looping clip that only downloads and plays while `play` is true
export function Loop({ src, play, className = '' }) {
  const ref = useRef(null)
  const [wanted, setWanted] = useState(false)
  const [ready, setReady] = useState(false)
  useEffect(() => { if (play && !still()) setWanted(true) }, [play])
  useEffect(() => {
    const v = ref.current
    if (!v || !wanted) return
    v.muted = true // React doesn't write the attribute, and iPhones need it
    if (play && !still()) v.play().catch(() => {})
    else v.pause()
  }, [play, wanted])
  return wanted ? <video ref={ref} className={`loop ${ready && play ? 'on' : ''} ${className}`} src={src} muted loop playsInline preload="auto" aria-hidden="true" tabIndex={-1} onPlaying={() => setReady(true)} /> : null
}

// A video on the page: its still, then a few silent seconds while it's in view. Clicking opens the full video.
export function FilmLink({ item, className = '', children }) {
  const ref = useRef(null)
  const visible = useInView(ref, { once: false, margin: '-12% -4% -12% -4%' })
  return (
    <a className={`film-link ${className}`} style={{ '--ratio': item.ratio }} href={item.url} target="_blank" rel="noreferrer">
      <Opening>
        <span ref={ref} className="film-still">
          {item.poster ? <img src={item.poster.src} alt="" loading="lazy" decoding="async" /> : <Placeholder title={item.title} note="Still to come" ratio={item.ratio} />}
          {item.preview && <Loop src={item.preview} play={visible} />}
          <span className="subtitle still-caption" aria-hidden="true">Watch the full video</span>
        </span>
      </Opening>
      {children}
      <span className="sr"> Opens the full video in a new tab.</span>
    </a>
  )
}
