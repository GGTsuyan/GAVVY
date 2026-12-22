// One zip of the photo backup. load(path) gives a file's Blob and throws when it can't.
// -> { zip, missed }: files that couldn't be had after a second try. When it's the internet, the sign-in or the server,
// it throws instead, so nothing is left out because of that.
import { createZip } from './zip.js'

const finish = async (blob, f) => {
  if (!f.edits) return blob
  const { blobToCanvas, renderFinal } = await import('./retro.js')
  return renderFinal(await blobToCanvas(blob), f.edits, f.date)
}
// The server says it doesn't have this file
const isGone = (e) => /not.?found/i.test(`${e?.message} ${e?.error}`) || [e?.status, e?.statusCode].some((c) => Number(c) === 404)
const pause = (ms) => new Promise((r) => setTimeout(r, ms))

const AHEAD = 4 // downloads at the same time
const ENOUGH = 8 // this many failed in a row: it's not the files

export async function makeZip({ files, extra = [], load, signal, onProgress, signedIn = async () => true, finished = finish, offline = () => !navigator.onLine, wait = 1500 }) {
  const zip = createZip(), missed = []
  for (const [name, blob] of extra) await zip.add(name, blob)
  // A finished photo and its original are the same download
  const coming = new Map()
  const get = (path) => {
    if (!coming.has(path)) {
      const p = load(path)
      p.catch(() => { if (coming.get(path) === p) coming.delete(path) })
      coming.set(path, p)
    }
    return coming.get(path)
  }
  let row = 0
  for (let i = 0; i < files.length; i++) {
    const f = files[i], near = new Set(files.slice(i, i + AHEAD).map((x) => x.path))
    for (const path of coming.keys()) if (!near.has(path)) coming.delete(path)
    for (const path of near) get(path)
    for (let again = 0; ; again++) {
      signal.throwIfAborted()
      try {
        await zip.add(f.name, await finished(await get(f.path), f), f.date)
        row = 0
        break
      } catch (e) {
        signal.throwIfAborted()
        if (offline()) throw new Error('There’s no internet right now.')
        if (!again) { await pause(wait); continue }
        if (!(await signedIn())) throw new Error('You’re signed out. Sign in and try again.')
        if (!isGone(e) && ++row >= ENOUGH) throw new Error('The photos aren’t coming through. Try again in a bit.')
        missed.push(f)
        break
      }
    }
    onProgress(i + 1)
  }
  signal.throwIfAborted()
  return { zip: zip.finish(), missed }
}
