// What goes into "Download photos and videos", how the files are called and how they're split into zips.
import { filesIn } from './deletions.js'
import { toISO } from './dates.js'

export const PART_BYTES = 150e6 // more at once is too much for an iPhone
export const FREE_BYTES = 1e9 // Supabase's free plan
const GUESS = { jpg: 6e5, mp4: 2e7 } // when the server didn't say how big a file is

const FOLDERS = { memory: 'Memories', snap: 'Locket', 'daily-photo': 'Locket', cam: 'Gavvy Cam', doodle: 'Doodles', tattoo: 'Tattoos' }
const endingOf = (path) => (/\.mp4$/.test(path) || path.startsWith('data:video') ? 'mp4' : 'jpg')
// Words a file name can have on any computer
const clean = (s) => String(s || '').normalize('NFC').replace(/[\p{Cc}\p{Cf}\\/:*?"<>|]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60).replace(/[. ]+$/, '')
const two = (n) => String(n).padStart(2, '0')

// items -> [{ name, path, date, edits? }]. With edits, it's the finished Gavvy Cam photo: made from the original at path.
export function filesToSave(items) {
  const out = [], used = new Set(), have = new Set()
  const add = (folder, label, path, date, more) => {
    if (!more?.edits && have.has(path)) return // a video that's also in a memory
    if (!more?.edits) have.add(path)
    const end = endingOf(path)
    let name = `${folder}/${label}.${end}`
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${folder}/${label} (${n}).${end}`
    used.add(name.toLowerCase())
    out.push({ name, path, date, ...more })
  }
  const rows = items.filter((it) => it.kind !== 'trash' && it.data).sort((a, b) => ((a.created_at || '') < (b.created_at || '') ? -1 : 1))
  for (const it of rows) {
    const d = it.data, folder = FOLDERS[it.kind] || 'Other'
    if (it.kind === 'cam') {
      const date = new Date(d.date || it.created_at)
      const label = `${toISO(date)} ${two(date.getHours())}.${two(date.getMinutes())}.${two(date.getSeconds())}`
      if (d.photo) {
        add(folder, label, d.photo, date, { edits: d.edits })
        add(`${folder}/Originals`, label, d.photo, date)
      }
      if (d.video) add(folder, label, d.video, date)
      continue
    }
    const stills = new Set((Array.isArray(d.more) ? d.more : []).map((e) => e?.view)) // pictures of videos
    const paths = new Set(filesIn(d))
    if (typeof d.photo === 'string' && d.photo) paths.add(d.photo) // without the cloud, photos are inside the item
    const day = /^\d{4}-\d\d-\d\d/.test(d.date || '') ? d.date.slice(0, 10) : toISO(new Date(it.created_at))
    for (const path of paths) if (!path.endsWith('.th.jpg') && !stills.has(path)) add(folder, [day, clean(d.title || d.caption || d.name)].filter(Boolean).join(' '), path, new Date(`${day}T12:00:00`))
  }
  return out
}

export const sizeOfFile = (f, sizes) => (f.path.startsWith('data:') ? f.path.length * 0.75 : sizes?.get(f.path) || GUESS[endingOf(f.path)])

// Keeps the order. A file that's bigger than a part gets one of its own.
export function splitParts(files, sizes, most = PART_BYTES) {
  const parts = []
  let part = null
  for (const f of files) {
    const size = sizeOfFile(f, sizes)
    if (!part || part.bytes + size > most) parts.push(part = { files: [], bytes: 0 })
    part.files.push(f)
    part.bytes += size
  }
  return parts
}

// Everything in the storage: { sizes: Map(path -> bytes), bytes }. list(prefix, { limit, offset }) gives one page of a folder
// and throws when it can't; folders come without an id.
export async function storedFiles(list, limit = 1000) {
  const sizes = new Map()
  let bytes = 0
  const walk = async (prefix) => {
    for (let offset = 0; ; offset += limit) {
      const page = await list(prefix, { limit, offset })
      for (const f of page) {
        const path = prefix ? `${prefix}/${f.name}` : f.name
        if (!f.id) { await walk(path); continue }
        sizes.set(path, f.metadata?.size || 0)
        bytes += f.metadata?.size || 0
      }
      if (page.length < limit) return
    }
  }
  await walk('')
  return { sizes, bytes }
}

export const mb = (bytes) => (bytes < 995e6 ? `${Math.max(bytes ? 1 : 0, Math.round(bytes / 1e6))} MB` : `${(bytes / 1e9).toFixed(1).replace('.0', '')} GB`)
