import { useEffect, useRef, useState } from 'react'
import { experiments } from '../data/experiments.js'
import { filmOf } from '../data/index.js'
import { Loop } from './Media.jsx'
import { Wave } from './Wave.jsx'

const all = experiments.map((e) => {
  const f = e.film && filmOf(e.film)
  return f ? { title: f.title, kind: f.category, note: e.note, image: f.poster, loop: f.preview, url: f.url, ratio: f.ratio, side: 'film' } : { side: 'dev', ...e }
})

export function Experiments({ side }) {
  const list = all.filter((e) => e.side === side)
  const box = useRef(null), float = useRef(null)
  const [at, setAt] = useState(-1)

  // One picture follows the pointer down the list
  useEffect(() => {
    const el = box.current
    if (!el || !matchMedia('(hover: hover)').matches) return
    let x = 0, y = 0, cx = 0, cy = 0, raf = 0
    const tick = () => {
      cx += (x - cx) * 0.16
      cy += (y - cy) * 0.16
      if (float.current) float.current.style.transform = `translate(${cx.toFixed(1)}px, ${cy.toFixed(1)}px)`
      raf = Math.abs(x - cx) + Math.abs(y - cy) > 0.4 ? requestAnimationFrame(tick) : 0
    }
    const move = (e) => {
      const r = el.getBoundingClientRect()
      x = e.clientX - r.left; y = e.clientY - r.top
      raf ||= requestAnimationFrame(tick)
    }
    const enter = (e) => { move(e); cx = x; cy = y }
    el.addEventListener('pointerenter', enter)
    el.addEventListener('pointermove', move)
    return () => { cancelAnimationFrame(raf); el.removeEventListener('pointerenter', enter); el.removeEventListener('pointermove', move) }
  }, [])

  if (!list.length) return null
  return (
    <section className={`experiments of-${side}`} id="experiments">
      <Wave as="h2" text="Experiments" className="section-title" />
      <ul ref={box} onPointerLeave={() => setAt(-1)}>
        {list.map((e, i) => {
          const pic = e.image
          const inside = (
            <>
              {pic ? <img className="experiment-thumb" src={pic.src} alt="" loading="lazy" /> : <span className="experiment-thumb" />}
              <span className="experiment-title">{e.title}</span>
              <span className="experiment-note">{e.note}</span>
              <span className="experiment-kind">{e.kind}</span>
            </>
          )
          const props = { className: 'experiment', onPointerEnter: () => setAt(i) }
          return (
            <li key={e.title}>
              {e.url ? <a {...props} href={e.url} target="_blank" rel="noreferrer">{inside}<span className="sr"> (opens in a new tab)</span></a>
                : <div {...props}>{inside}</div>}
            </li>
          )
        })}
        <li className={`experiment-float ${list[at]?.image ? 'on' : ''}`} ref={float} aria-hidden="true">
          {list.map((e, i) => e.image && (
            <span key={e.title} className={i === at ? 'on' : ''} style={{ '--ratio': e.ratio ?? 16 / 10 }}>
              <img src={e.image.src} alt="" loading="lazy" />{e.loop && <Loop src={e.loop} play={i === at} />}
            </span>
          ))}
        </li>
      </ul>
    </section>
  )
}
