import { background, experience } from '../data/experience.js'
import { Wave } from './Wave.jsx'

export function Experience({ side }) {
  const study = (
    <div className="background">
      {background.filter((b) => !b.only || b.only === side).map((b) => <div key={b.heading}><h3>{b.heading}</h3><ul>{b.items.map((i) => <li key={i}>{i}</li>)}</ul></div>)}
    </div>
  )
  return (
    <section className="experience" id="experience">
      <Wave as="h2" text="Experience" className="section-title" />
      {side === 'dev' && study}
      <ol className="jobs">
        {experience.map((j) => (
          <li key={j.role} className="job">
            <p className="job-years">{j.years}</p>
            <div>
              <h3>{j.role}</h3>
              <p>{j.text}</p>
              {j.award && <p className="job-award">{j.award}</p>}
            </div>
          </li>
        ))}
      </ol>
      {side !== 'dev' && study}
    </section>
  )
}
