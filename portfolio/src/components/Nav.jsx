import { useEffect, useRef, useState } from 'react'
import { otherSide, sides, site } from '../data/site.js'
import { goTo, hold } from '../lib/motion.js'
import { useLink } from '../lib/open.js'

const LINKS = [['work', 'Work'], ['about', 'About'], ['experience', 'Experience'], ['contact', 'Contact']]

export function Nav({ side }) {
  const link = useLink(), other = otherSide(side)
  const [active, setActive] = useState('')
  const [menu, setMenu] = useState(false)
  const button = useRef(null)

  useEffect(() => {
    const seen = new Map()
    const io = new IntersectionObserver((es) => {
      es.forEach((e) => seen.set(e.target.id, e.isIntersecting))
      setActive(LINKS.find(([id]) => seen.get(id))?.[0] ?? '')
    }, { rootMargin: '-45% 0px -54% 0px' })
    LINKS.forEach(([id]) => { const el = document.getElementById(id); if (el) io.observe(el) })
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    if (!menu) return
    const release = hold()
    const main = document.querySelector('main'), foot = document.querySelector('footer')
    main.inert = foot.inert = true
    document.body.classList.add('locked')
    const key = (e) => { if (e.key === 'Escape') { setMenu(false); button.current.focus() } }
    const wide = matchMedia('(min-width: 761px)'), grew = () => setMenu(false)
    addEventListener('keydown', key)
    wide.addEventListener('change', grew)
    return () => {
      release()
      main.inert = foot.inert = false
      document.body.classList.remove('locked')
      removeEventListener('keydown', key)
      wide.removeEventListener('change', grew)
    }
  }, [menu])

  const here = (e) => { e.preventDefault(); setMenu(false); goTo('top') }
  const go = (e, id) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return
    e.preventDefault()
    setMenu(false)
    history.replaceState(history.state, '', `#${id}`)
    setTimeout(() => goTo(id)) // after the menu has let go of the page
  }

  return (
    <header className={`nav ${menu ? 'open' : ''}`}>
      <a className="nav-name" {...link('')}>{site.shortName}<span className="sr">, choose a portfolio</span></a>
      <nav className="nav-sides" aria-label="Portfolios">
        {Object.entries(sides).map(([id, s]) => <a key={id} {...(id === side ? { href: `/${id}`, onClick: here, 'aria-current': 'page' } : link(id))}>{s.short}</a>)}
      </nav>
      <nav className="nav-links" id="menu" aria-label="Main">
        {LINKS.map(([id, label], i) => (
          <a key={id} href={`#${id}`} onClick={(e) => go(e, id)} aria-current={active === id ? 'true' : undefined} style={{ '--i': i }}>
            <span className="roll" data-text={label}><span>{label}</span></span>
          </a>
        ))}
        <a className="nav-other" {...link(other)}>{sides[other].see}</a>
      </nav>
      <button ref={button} className="nav-menu" type="button" aria-expanded={menu} aria-controls="menu" onClick={() => setMenu(!menu)}>{menu ? 'Close' : 'Menu'}</button>
    </header>
  )
}
