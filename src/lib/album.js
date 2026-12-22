// A memory with more than one photo or video.
//   data.photo: the cover, like in every memory (older versions of the app show just that one)
//   data.more:  the others in order: { photo } or a shared Gavvy Cam video, { video, view, dur, w, h }
// A memory with only videos has the picture of the first one as its cover.
export const MOST = 20

const keyOf = (e) => e.photo || e.video
const pick = (e) => (e.video ? { video: e.video, view: e.view, dur: e.dur, w: e.w, h: e.h } : { photo: e.photo })

// Everything in it, the cover first
export function albumOf(data) {
  const more = Array.isArray(data?.more) ? data.more.filter((e) => e && keyOf(e)) : []
  const still = more.some((e) => e.video && e.view === data.photo)
  const all = [...(data?.photo && !still ? [{ photo: data.photo }] : []), ...more.map(pick)]
  const seen = new Set() // both of you can have moved the same photo
  return all.filter((e) => !seen.has(keyOf(e)) && seen.add(keyOf(e)))
}

// The other way around. A photo is the cover before a video is.
export function albumData(entries) {
  const cover = entries.find((e) => e.photo)
  if (!cover) return { photo: entries[0]?.view || null, more: entries.map(pick) }
  return { photo: cover.photo, more: entries.filter((e) => e !== cover).map(pick) }
}

export function moveEntry(entries, i, to) {
  if (i < 0 || to < 0 || i >= entries.length || to >= entries.length) return entries
  const out = [...entries]
  out.splice(to, 0, ...out.splice(i, 1))
  return out
}

// What the full-screen viewer swipes through: each memory's album, then the next memory.
// The first one keeps the memory's id, because the viewer grows out of the tile with that id.
export function slidesOf(memories) {
  const withPhotos = memories.map((memory) => ({ memory, all: albumOf(memory.data) })).filter((x) => x.all.length)
  return withPhotos.flatMap(({ memory, all }, nth) => all.map((e, k) => ({
    ...memory,
    id: k ? `${memory.id}#${k}` : memory.id,
    data: { ...memory.data, photo: e.photo || e.view, video: e.video },
    memory, nth, outOf: withPhotos.length, k, of: all.length,
  })))
}

// "3 photos and a video"
export function albumText(entries) {
  const v = entries.filter((e) => e.video).length, p = entries.length - v
  const some = (n, one) => (n === 1 ? `1 ${one}` : `${n} ${one}s`)
  return [p && some(p, 'photo'), v && some(v, 'video')].filter(Boolean).join(' and ')
}

// Memories that have this video in them
export const memoriesWith = (memories, video) => memories.filter((m) => albumOf(m.data).some((e) => e.video === video))
