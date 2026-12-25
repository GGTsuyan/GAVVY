import { useEffect, useLayoutEffect, useRef } from 'react'
import { after, filmOf } from '../data/index.js'
import { hold, still } from '../lib/motion.js'
import { useOpen } from '../lib/open.js'
import { FilmLink, Placeholder } from './Media.jsx'

function Project({ item }) {
  const video = item.video && filmOf(item.video)
  const pictures = [item.thumb, ...(item.gallery ?? [])].filter(Boolean)
  return (
    <div className="case">
      <h2 id="dialog-title" className="case-title">{item.title}</h2>
      <div className="case-lead">
        <p>{item.summary}</p>
        <dl className="facts">
          <div><dt>Kind</dt><dd>{item.category}</dd></div>
          {item.tech?.length > 0 && <div><dt>Made with</dt><dd>{item.tech.join(', ')}</dd></div>}
          {(item.live || item.github) && (
            <div><dt>Links</dt><dd>
              {item.live && <a className="text-link" href={item.live} target="_blank" rel="noreferrer">Visit the site<span className="sr"> (opens in a new tab)</span></a>}
              {item.github && <a className="text-link" href={item.github} target="_blank" rel="noreferrer">Code on GitHub<span className="sr"> (opens in a new tab)</span></a>}
            </dd></div>
          )}
        </dl>
      </div>
      {pictures[0] ? <img className="case-main" src={pictures[0].src} alt={pictures[0].alt} width={pictures[0].w} height={pictures[0].h} /> : <Placeholder title={item.title} note="Screenshots to come" />}
      {video && <FilmLink item={video} className="case-film"><span className="piece-title">{video.title}</span><span className="piece-category">{video.category}</span></FilmLink>}
      {item.story?.length > 0 && <div className="case-story">{item.story.map((s) => <section key={s.heading}><h3>{s.heading}</h3><p>{s.text}</p></section>)}</div>}
      {pictures.length > 1 && <div className="case-gallery">{pictures.slice(1).map((g) => <img key={g.src} src={g.src} alt={g.alt} width={g.w} height={g.h} style={{ '--ratio': g.w / g.h }} loading="lazy" />)}</div>}
    </div>
  )
}

export function ProjectDialog({ project, from, onClose }) {
  const ref = useRef(null)
  const open = useOpen()
  const next = after(project)

  useLayoutEffect(() => {
    const d = ref.current, release = hold()
    const back = document.activeElement
    d.showModal()
    document.body.classList.add('locked')
    // Grows out of the picture that was clicked
    const r = from.current
    if (!still() && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const start = r ? `inset(${Math.max(0, r.top)}px ${Math.max(0, innerWidth - r.right)}px ${Math.max(0, innerHeight - r.bottom)}px ${Math.max(0, r.left)}px)` : 'inset(50% 0 50% 0)'
      d.animate({ clipPath: [start, 'inset(0px)'] }, { duration: 650, easing: 'cubic-bezier(.76,0,.18,1)' })
    }
    return () => {
      release()
      document.body.classList.remove('locked')
      d.close()
      back?.focus?.({ preventScroll: true })
    }
  }, [from])
  useEffect(() => { ref.current.scrollTop = 0 }, [project.slug])

  return (
    <dialog ref={ref} className="dialog" aria-labelledby="dialog-title" data-lenis-prevent onCancel={(e) => { e.preventDefault(); onClose() }}>
      <div className="dialog-bar"><button type="button" className="dialog-close" onClick={onClose}>Close</button></div>
      <Project key={project.slug} item={project} />
      {next && next.slug !== project.slug && (
        <button type="button" className="dialog-next" onClick={() => open(next.slug)}>
          <span>Next</span><span className="dialog-next-title">{next.title}</span>
        </button>
      )}
    </dialog>
  )
}
