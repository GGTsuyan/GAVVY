// Search everything: memories, notes, lists, letters, events, places, songs,
// trips, wishlists, tattoos and goals, plus the app's own pages (type "calendar", "notes", "camera"…).
// Opened from the magnifier in the top bar.
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../lib/store'
import { fmt, todayISO } from '../lib/dates'
import { MORE_GROUPS } from '../lib/nav'
import { Icon, Photo, Sheet } from './ui'

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

// kind -> how to show it and where it lives
export const SOURCES = [
  { kind: 'memory', label: 'Memory', icon: 'photo', to: '/memories', title: (d) => d.title, text: (d) => [d.story, d.location, d.category], sub: (d) => [d.date && fmt(d.date), d.location].filter(Boolean).join(' · ') },
  { kind: 'note', label: 'Note', icon: 'note', to: '/lists', title: (d) => d.title || 'Note', text: (d) => [d.body], sub: (d) => d.body },
  { kind: 'list', label: 'List', icon: 'list', to: '/lists', title: (d) => d.text, text: () => [], sub: () => '' },
  { kind: 'letter', label: 'Letter', icon: 'mail', to: '/letters', title: (d) => d.title || 'Letter', text: (d) => [d.body, d.openWhen], sub: (d) => d.body },
  { kind: 'event', label: 'Event', icon: 'cal', to: '/calendar', title: (d) => d.title, text: (d) => [d.note], sub: (d) => [d.date && fmt(d.date), d.time].filter(Boolean).join(' · ') },
  { kind: 'place', label: 'Place', icon: 'pin', to: '/places', title: (d) => d.name, text: () => [], sub: () => '' },
  { kind: 'song', label: 'Song', icon: 'music', to: '/music', title: (d) => d.title, text: (d) => [d.artist, d.note], sub: (d) => d.artist },
  { kind: 'trip', label: 'Trip', icon: 'plane', to: '/trips', title: (d) => d.name, text: () => [], sub: (d) => [d.start && fmt(d.start), d.end && fmt(d.end)].filter(Boolean).join(' – ') },
  { kind: 'wish', label: 'Wishlist', icon: 'gift', to: '/wishlist', title: (d) => d.text, text: (d) => [d.note], sub: (d) => d.note },
  { kind: 'tattoo', label: 'Tattoo', icon: 'ink', to: '/tattoos', title: (d) => d.title || 'Design', text: (d) => [d.note, d.placement], sub: (d) => d.placement },
  { kind: 'goal', label: 'Goal', icon: 'target', to: '/goals', title: (d) => d.title, text: () => [], sub: () => '' },
]

// The app's pages, with other words people might type for them
const EXTRA_WORDS = {
  '/': 'home today dashboard start',
  '/memories': 'photos pictures album gallery moments',
  '/more': 'explore everything features all',
  '/lists': 'notes lists todo to-do checklist groceries',
  '/calendar': 'events dates schedule plans anniversary birthday countdown',
  '/settings': 'settings profile account notifications theme preferences',
  '/letters': 'letter notes time capsule open when mail',
  '/tattoos': 'ink flash design',
  '/doodle': 'draw drawing sketch paint',
  '/jar': 'jar love notes',
  '/locket': 'photo widget send picture selfie',
  '/quiz': 'quiz questions game',
  '/review': 'year review wrapped recap',
  '/music': 'songs music spotify',
  '/map': 'map places travel',
  '/places': 'home work location',
  '/trips': 'travel vacation packing budget',
  '/money': 'savings split bills expenses budget',
  '/wishlist': 'gifts presents wishlist',
  '/goals': 'goals questions answers',
  '/period': 'period cycle menstruation pms fertile',
  '/wellness': 'sleep water health wellness',
}
export const FEATURES = [
  { to: '/', i: 'home', t: 'Home', s: 'Today, countdowns, streaks' },
  { to: '/memories', i: 'photo', t: 'Memories', s: 'Our photo album' },
  { to: '/lists', i: 'list', t: 'Lists & notes', s: 'Notes, to-dos, checklists' },
  { to: '/calendar', i: 'cal', t: 'Calendar', s: 'Events and dates' },
  { to: '/more', i: 'spark', t: 'Explore', s: 'Every feature' },
  ...MORE_GROUPS.flatMap((g) => g.items),
  { to: '/settings', i: 'gear', t: 'Settings', s: 'Profile, notifications, sign out' },
  { to: '#camera', i: 'camera', t: 'Gavvy Cam', s: 'Retro camera with film looks', words: 'camera cam retro film digicam filters 4s disposable polaroid gallery' },
].map((f) => ({ ...f, all: norm(`${f.t} ${f.short || ''} ${f.s} ${f.words || EXTRA_WORDS[f.to] || ''}`), title: norm(f.t) }))

export default function Search({ onClose, onCamera }) {
  const { byKind, meSlot } = useStore()
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const today = todayISO()

  const results = useMemo(() => {
    const words = norm(q).split(/\s+/).filter(Boolean)
    if (!words.length) return []
    const out = []
    for (const src of SOURCES) {
      for (const it of byKind[src.kind] || []) {
        const d = it.data || {}
        // letters: only ones you can already read
        if (src.kind === 'letter' && it.created_by !== meSlot && (d.to !== meSlot || (d.unlockAt && d.unlockAt > today))) continue
        const title = norm(src.title(d))
        const all = `${title} ${norm(src.text(d).join(' '))}`
        if (!words.every((w) => all.includes(w))) continue
        out.push({ it, src, score: (words.every((w) => title.includes(w)) ? 2 : 0) + (title.startsWith(words[0]) ? 1 : 0) })
      }
    }
    return out.sort((a, b) => b.score - a.score || (b.it.created_at || '').localeCompare(a.it.created_at || '')).slice(0, 60)
  }, [q, byKind, meSlot, today])

  // pages: every word has to start a word in the page's name or description
  const pages = useMemo(() => {
    const words = norm(q).split(/\s+/).filter(Boolean)
    if (!words.length) return []
    const starts = (text, w) => text.split(/[^a-z0-9]+/).some((x) => x.startsWith(w))
    return FEATURES
      .filter((f) => words.every((w) => starts(f.all, w)))
      .map((f) => ({ f, score: words.every((w) => starts(f.title, w)) ? 1 : 0 }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)
      .map((x) => x.f)
  }, [q])
  const go = (f) => { onClose(); if (f.to === '#camera') onCamera?.(); else navigate(f.to) }

  const open = (r) => { onClose(); navigate(r.src.to) }
  return (
    <Sheet title="Search" onClose={onClose} from="top">
      <div className="search-box">
        <Icon name="search" />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Memories, notes, places, or a page like Calendar…" aria-label="Search" enterKeyHint="search" autoComplete="off" />
      </div>
      {q.trim() && pages.length > 0 && (
        <div className="rows search-results">
          {pages.map((f) => (
            <button key={f.to} type="button" className="rowi" onClick={() => go(f)}>
              <span className="ic" aria-hidden="true"><Icon name={f.i} /></span>
              <span className="grow" style={{ minWidth: 0 }}>
                <span className="t search-t">{f.t}</span>
                <span className="s search-s">Open · {f.s}</span>
              </span>
              <Icon name="right" width="16" height="16" />
            </button>
          ))}
        </div>
      )}
      {q.trim() && (
        results.length ? (
          <div className="rows search-results">
            {results.map((r) => (
              <button key={r.it.id} type="button" className="rowi" onClick={() => open(r)}>
                {r.it.data.photo
                  ? <Photo path={r.it.data.photo} className="search-ph" thumb frame={r.it.data.frame} />
                  : <span className="ic" aria-hidden="true"><Icon name={r.src.icon} /></span>}
                <span className="grow" style={{ minWidth: 0 }}>
                  <span className="t search-t">{r.src.title(r.it.data)}</span>
                  <span className="s search-s">{r.src.label}{r.src.sub(r.it.data) ? ` · ${r.src.sub(r.it.data)}` : ''}</span>
                </span>
              </button>
            ))}
          </div>
        ) : !pages.length && <p className="small muted search-none">Nothing found for “{q.trim()}”.</p>
      )}
    </Sheet>
  )
}
