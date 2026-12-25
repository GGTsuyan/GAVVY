import { useRef } from 'react'
import { useOpen } from '../lib/open.js'
import { Wave } from './Wave.jsx'

// Title, a line about it, what it's made with, and the ways in
export function ProjectText({ project, titled = true }) {
  const open = useOpen(), ref = useRef(null)
  return (
    <div className="project-text">
      {titled && <Wave as="h3" text={project.title} className="project-title" />}
      <p className="project-category">{project.category}</p>
      <p className="project-summary">{project.summary}</p>
      {project.tech?.length > 0 && <p className="project-tech">{project.tech.join(', ')}</p>}
      <p className="project-links">
        <button ref={ref} type="button" className="button" onClick={() => open(project.slug, ref.current)}>Read more<span className="sr"> about {project.title}</span></button>
        {project.live && <a className="text-link" href={project.live} target="_blank" rel="noreferrer">Visit the site<span className="sr"> of {project.title} (opens in a new tab)</span></a>}
      </p>
    </div>
  )
}
