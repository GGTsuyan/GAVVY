import { contactLinks, site } from '../data/site.js'
import { goTo, setStill, useStill } from '../lib/motion.js'
import { Wave } from './Wave.jsx'

export function Contact() {
  const still = useStill()
  const [first, ...rest] = contactLinks
  const out = (c) => (c.url.startsWith('http') ? { target: '_blank', rel: 'noreferrer' } : {})
  return (
    <footer className="contact" id="contact">
      <h2 className="contact-title">
        <Wave text="Got a song, a product" />
        <Wave text="or half an idea?" delay={0.15} />
      </h2>
      <div className="contact-body">
        <p className="contact-invite">Tell me about it. I’m happy to build it, film it, or help you work out which one it needs.</p>
        {first && <a className="contact-main" href={first.url} {...out(first)}><span className="contact-label">{first.label}</span><span className="contact-handle">{first.handle}</span></a>}
        <ul className="contact-links">
          {rest.map((c) => <li key={c.label}><a href={c.url} {...out(c)}><span className="roll" data-text={c.label}><span>{c.label}</span></span></a></li>)}
        </ul>
      </div>
      <div className="foot">
        <span>{site.name}</span>
        <button type="button" onClick={() => setStill(!still)}>{still ? 'Turn motion on' : 'Turn motion off'}</button>
        <a href="#top" onClick={(e) => { e.preventDefault(); goTo('top') }}>Back to top</a>
      </div>
    </footer>
  )
}
