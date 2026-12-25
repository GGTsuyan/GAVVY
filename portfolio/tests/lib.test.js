import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { development } from '../src/data/development.js'
import { film } from '../src/data/film.js'
import { experiments } from '../src/data/experiments.js'
import { sides } from '../src/data/site.js'
import { about } from '../src/data/about.js'

const slugs = (list) => list.map((p) => p.slug)

test('every slug is used once', () => {
  const all = slugs([...development, ...film])
  assert.equal(new Set(all).size, all.length)
})

test('every picture and preview exists in public/', () => {
  const files = JSON.stringify({ development, film, experiments, about }).match(/"\/[^"]+\.(webp|mp4|jpg|png)"/g).map((s) => s.slice(1, -1))
  assert.ok(files.length > 40)
  for (const f of files) assert.ok(existsSync(new URL(`../public${f}`, import.meta.url)), `missing public${f}`)
})

test('every video has a full version to open', () => {
  for (const f of film) assert.match(f.url, /^https:\/\//, f.slug)
})

test('everything that points at something else finds it', () => {
  const films = slugs(film), all = [...slugs(development), ...films]
  for (const s of Object.values(sides).flatMap((x) => x.reel)) assert.ok(all.includes(s), `reel: nothing is called ${s}`)
  for (const s of [...development.map((d) => d.video), ...experiments.map((e) => e.film)].filter(Boolean)) assert.ok(films.includes(s), `no film is called ${s}`)
})
