import { filmOf, projectOf } from '../data/index.js'
import { sides } from '../data/site.js'

// What to show in the frame for each piece of work, and the shape of its picture
const shot = (slug) => {
  const f = filmOf(slug)
  if (f) return f.poster && { slug, title: f.title, src: f.poster.src, ratio: f.ratio, loop: f.preview, url: f.url }
  const p = projectOf(slug)
  if (p?.loop && p.poster) return { slug, title: p.title, src: p.poster.src, ratio: p.poster.w / p.poster.h, loop: p.loop }
  const pic = p?.stage === 'formats' ? p.formats[0] : p?.thumb
  return pic && { slug, title: p.title, src: pic.src, ratio: pic.w / pic.h }
}

export const reels = Object.fromEntries(Object.entries(sides).map(([side, s]) => [side, s.reel.map(shot).filter(Boolean)]))
