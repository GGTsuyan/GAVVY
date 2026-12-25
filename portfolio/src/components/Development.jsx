import { development } from '../data/development.js'
import { Formats, Looks, Screens, Wide } from './Stages.jsx'
import { Wave } from './Wave.jsx'

const STAGES = { formats: Formats, looks: Looks, wide: Wide, screens: Screens }

export function Development() {
  return (
    <section className="development" id="work">
      <header className="section-head">
        <Wave as="h2" text="Development" className="section-title" />
        <p>Apps, interfaces and tools. Most of them came from wanting the thing to exist. You can try two of them right here.</p>
      </header>
      {development.map((p) => {
        const Stage = STAGES[p.stage] ?? Screens
        return <article key={p.slug} id={p.slug} className="project" aria-label={p.title}><Stage project={p} /></article>
      })}
    </section>
  )
}
