import { StrictMode } from 'react'
import { renderToString } from 'react-dom/server'
import { App } from './App.jsx'
import { contactLinks, sides, site } from './data/site.js'

const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')

export const pages = ['', ...Object.keys(sides)]

export function render(page) {
  const { title, description } = sides[page] ?? site
  const url = site.url.replace(/\/$/, '')
  const meta = (key, value, attr = 'property') => `<meta ${attr}="${key}" content="${esc(value)}" />`
  const person = {
    '@context': 'https://schema.org', '@type': 'Person', name: site.name, alternateName: site.shortName,
    jobTitle: 'Developer and video editor', description: site.description,
    alumniOf: { '@type': 'CollegeOrUniversity', name: 'Holy Angel University' },
    sameAs: contactLinks.filter((c) => c.url.startsWith('http')).map((c) => c.url),
    ...(url && { url }),
  }
  const head = [
    `<title>${esc(title)}</title>`,
    meta('description', description, 'name'),
    url && `<link rel="canonical" href="${url}/${page}" />`,
    url && meta('og:url', `${url}/${page}`),
    meta('og:type', 'website'), meta('og:title', title), meta('og:description', description),
    meta('og:image', `${url}/og${page && `-${page}`}.jpg`), meta('og:image:width', '1200'), meta('og:image:height', '630'),
    meta('twitter:card', 'summary_large_image', 'name'),
    `<script type="application/ld+json">${JSON.stringify(person).replace(/</g, '\\u003c')}</script>`,
  ].filter(Boolean).join('\n    ')
  return { head, html: renderToString(<StrictMode><App start={page} /></StrictMode>) }
}
