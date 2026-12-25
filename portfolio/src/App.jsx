import { useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { projectOf } from './data/index.js'
import { sides, site } from './data/site.js'
import { calm, jumpToTop, startSmooth, stopSmooth } from './lib/motion.js'
import { GoContext, OpenContext } from './lib/open.js'
import { Home } from './components/Home.jsx'
import { Nav } from './components/Nav.jsx'
import { Hero } from './components/Hero.jsx'
import { Development } from './components/Development.jsx'
import { Film } from './components/Film.jsx'
import { Experiments } from './components/Experiments.jsx'
import { About } from './components/About.jsx'
import { Experience } from './components/Experience.jsx'
import { OtherSide } from './components/OtherSide.jsx'
import { Contact } from './components/Contact.jsx'
import { ProjectDialog } from './components/ProjectDialog.jsx'

const slugInAddress = () => new URLSearchParams(location.search).get('work')

// '/film' and '/film/' are 'film'; anything unknown is the home page, ''
export const pageIn = (path) => {
  const name = path.replace(/^\/|\/$|\.html$/g, '')
  return Object.hasOwn(sides, name) ? name : ''
}

function Portfolio({ side, paused }) {
  const Work = side === 'film' ? Film : Development
  return (
    <>
      <a className="skip" href="#work">Skip to the work</a>
      <Nav side={side} />
      <main tabIndex={-1}>
        <Hero side={side} paused={paused} />
        <Work />
        <Experiments side={side} />
        <About />
        <Experience side={side} />
        <OtherSide side={side} />
      </main>
      <Contact />
    </>
  )
}

export function App({ start }) {
  const [page, setPage] = useState(start)
  const [project, setProject] = useState(null)
  const from = useRef(null) // where the opened picture was, so the project can grow out of it

  useEffect(() => {
    startSmooth()
    const read = () => { from.current = null; setProject(projectOf(slugInAddress())) }
    // Drawn at once, so the browser can put the scroll back where it was
    const back = () => flushSync(() => { setPage(pageIn(location.pathname)); read() })
    if (slugInAddress()) read()
    addEventListener('popstate', back)
    return () => { removeEventListener('popstate', back); stopSmooth() }
  }, [])

  useEffect(() => { document.title = project ? `${project.title}, ${site.shortName}` : (sides[page] ?? site).title }, [project, page])

  // From one page to another. The clicked picture changes shape into the next page's frame.
  const go = useCallback((next, picture) => {
    const swap = () => {
      history.pushState(null, '', `/${next}`)
      flushSync(() => { setProject(null); setPage(next) })
      jumpToTop()
      document.querySelector('main').focus({ preventScroll: true })
    }
    if (calm() || !document.startViewTransition) { swap(); return }
    if (picture) picture.style.viewTransitionName = 'frame'
    const change = document.startViewTransition(() => {
      if (picture) picture.style.viewTransitionName = ''
      document.documentElement.classList.add('changing', 'changed') // names the frame on the next page
      swap()
    })
    change.finished.finally(() => document.documentElement.classList.remove('changing'))
  }, [])

  // Each project has its own address, and the back button closes it
  const open = useCallback((slug, el) => {
    from.current = el?.getBoundingClientRect() ?? null
    const url = new URL(location.href), inside = url.searchParams.has('work')
    url.searchParams.set('work', slug)
    history[inside ? 'replaceState' : 'pushState']({ opened: inside ? history.state?.opened : true }, '', url)
    setProject(projectOf(slug))
  }, [])
  const close = useCallback(() => {
    if (history.state?.opened) { history.back(); return }
    const url = new URL(location.href)
    url.searchParams.delete('work')
    history.replaceState(null, '', url)
    setProject(null)
  }, [])

  return (
    <GoContext.Provider value={go}>
      <OpenContext.Provider value={open}>
        {page ? <Portfolio key={page} side={page} paused={Boolean(project)} /> : <Home />}
        {project && <ProjectDialog project={project} from={from} onClose={close} />}
      </OpenContext.Provider>
    </GoContext.Provider>
  )
}
