// Writes the finished pages into dist, so they're readable before (and without) JavaScript:
// index.html (the choice), dev.html and film.html
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { pages, render } from '../.ssr/entry-server.js'

const file = (name) => new URL(`../dist/${name}.html`, import.meta.url)
const page = readFileSync(file('index'), 'utf8')
if (!page.includes('<!--app-->') || !page.includes('<!--head-->')) throw new Error('index.html lost its placeholders')
for (const name of pages) {
  const { head, html } = render(name)
  writeFileSync(file(name || 'index'), page.replace('<!--head-->', () => head).replace('<!--app-->', () => html))
  console.log(`Prerendered dist/${name || 'index'}.html (${Math.round(html.length / 1024)} kB)`)
}
rmSync(new URL('../.ssr', import.meta.url), { recursive: true })
