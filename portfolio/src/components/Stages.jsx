import { useRef, useState } from 'react'
import { useInView, useProgress } from '../lib/motion.js'
import { useOpen } from '../lib/open.js'
import { AspectFrame } from './AspectFrame.jsx'
import { Loop, Opening, Placeholder } from './Media.jsx'
import { ProjectText } from './ProjectText.jsx'

// ---------- one file, four formats: rename it and the frame changes shape ----------
export function Formats({ project }) {
  const [at, setAt] = useState(0)
  const list = project.formats
  const base = project.title.replace(/\.\w+$/, '')
  const rename = (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
    if (!step) return
    e.preventDefault()
    const next = (at + step + list.length) % list.length
    setAt(next)
    e.currentTarget.children[next].focus()
  }
  return (
    <div className="stage-formats">
      <div className="formats-head">
        <h3 className="project-title">{base}<span className="formats-ext">.{list[at].ext}</span></h3>
        <div className="formats-tabs" role="tablist" aria-label="Rename the file" onKeyDown={rename}>
          {list.map((f, i) => (
            <button key={f.ext} type="button" role="tab" id={`tab-${f.ext}`} aria-selected={i === at} aria-controls="format-panel" tabIndex={i === at ? 0 : -1} onClick={() => setAt(i)}>.{f.ext}</button>
          ))}
        </div>
        <ProjectText project={project} titled={false} />
      </div>
      <div className="formats-show" role="tabpanel" id="format-panel" aria-labelledby={`tab-${list[at].ext}`}>
        <AspectFrame items={list} at={at} render={(f) => (f.files
          ? <ul className="formats-files">{f.files.map((n) => <li key={n}>{n}</li>)}</ul>
          : <img src={f.src} alt={f.alt} width={f.w} height={f.h} loading="lazy" decoding="async" />)} />
        <p className="subtitle formats-caption">{list[at].caption}</p>
      </div>
    </div>
  )
}

// ---------- screenshots ----------
export function Screens({ project }) {
  const ref = useRef(null), open = useOpen(), pic = useRef(null)
  useProgress(ref, (p, el) => el.style.setProperty('--p', p.toFixed(4)))
  return (
    <div className={`stage-screens side-${project.side ?? 'left'}`} ref={ref}>
      <ProjectText project={project} />
      <button type="button" className="screens-show" ref={pic} onClick={() => open(project.slug, pic.current)} aria-label={`Open ${project.title}`}>
        <Opening className="screens-main">
          {project.thumb
            ? <img src={project.thumb.src} alt={project.thumb.alt} width={project.thumb.w} height={project.thumb.h} loading="lazy" decoding="async" />
            : <Placeholder title={project.title} note="Screenshots to come" />}
        </Opening>
        {project.phone && <span className="screens-phone"><img src={project.phone.src} alt={project.phone.alt} width={project.phone.w} height={project.phone.h} loading="lazy" decoding="async" /></span>}
      </button>
    </div>
  )
}

// ---------- full width, with a silent loop ----------
export function Wide({ project }) {
  const ref = useRef(null), open = useOpen()
  const visible = useInView(ref, { once: false, margin: '-20% 0px -20% 0px' })
  const pic = project.poster ?? project.thumb
  return (
    <div className="stage-wide">
      <button type="button" className="wide-show" ref={ref} onClick={() => open(project.slug, ref.current)} aria-label={`Open ${project.title}`}>
        <Opening>
          {pic ? <img src={pic.src} alt={pic.alt} width={pic.w} height={pic.h} loading="lazy" decoding="async" /> : <Placeholder title={project.title} />}
          {project.loop && <Loop src={project.loop} play={visible} />}
        </Opening>
      </button>
      <ProjectText project={project} />
    </div>
  )
}

// ---------- film looks: drag across the picture to compare ----------
export function Looks({ project }) {
  const [at, setAt] = useState(1)
  const [cut, setCut] = useState(38)
  return (
    <div className="stage-looks">
      <div className="looks-show" style={{ '--cut': `${cut}%` }}>
        {project.looks.map((l, i) => <img key={l.name} className={i === at ? 'on' : ''} src={l.src} alt={i === at ? `${project.thumb.alt.replace(/, with.*/, '')}, with the ${l.name} look` : ''} width={project.thumb.w} height={project.thumb.h} loading="lazy" decoding="async" />)}
        <img className="looks-before" src={project.original} alt="" width={project.thumb.w} height={project.thumb.h} loading="lazy" decoding="async" />
        <span className="looks-line" aria-hidden="true" />
        <input type="range" min="0" max="100" value={cut} onChange={(e) => setCut(+e.target.value)} aria-label="Compare the original with the look" />
        <span className="subtitle looks-caption" aria-hidden="true">{project.looks[at].name}</span>
      </div>
      <div className="looks-side">
        <ProjectText project={project} />
        <ul className="looks-list" aria-label="Looks">
          {project.looks.map((l, i) => <li key={l.name}><button type="button" aria-pressed={i === at} onClick={() => setAt(i)}>{l.name}</button></li>)}
        </ul>
      </div>
    </div>
  )
}
