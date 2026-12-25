import { useRef } from 'react'
import { about } from '../data/about.js'
import { useProgress } from '../lib/motion.js'
import { Opening } from './Media.jsx'

export function About() {
  const text = useRef(null)
  const words = about.statement.split(' ')
  // Words light up as you read down the page
  useProgress(text, (p, el) => {
    const lit = ((p - 0.18) / 0.42) * words.length
    ;[...el.children].forEach((w, i) => w.classList.toggle('lit', i < lit))
  })
  return (
    <section className="about" id="about">
      <h2 className="sr">About</h2>
      <Opening className="about-photo">
        <img src={about.photo.src} alt={about.photo.alt} width={about.photo.w} height={about.photo.h} loading="lazy" decoding="async" />
      </Opening>
      <div className="about-text">
        <p className="about-statement" ref={text}>{words.map((w, i) => <span key={i}>{w} </span>)}</p>
        <div className="about-sides">
          {about.sides.map((s) => <div key={s.heading}><h3>{s.heading}</h3><p>{s.text}</p></div>)}
        </div>
      </div>
    </section>
  )
}
