// Limits for a Gavvy Cam video in the shared gallery. The copy that goes up is smaller than the one saved to the phone:
// 720p at most, and the longer it is the more it's compressed, so it always fits what the server takes.
export const MOST_SECONDS = 180 // longer than this it would look bad
export const MOST_BYTES = 45e6 // the server takes 50 MB per file
const AIM = 40e6 // phones don't hit the asked size exactly
const BEST = 3.5e6
const SOUND = 192000

// Bits per second for the picture, and about how many bytes the file gets with it (or less)
export const shareRate = (seconds) => Math.round(Math.min(BEST, AIM * 8 / seconds - SOUND))
export const shareBytes = (seconds) => (shareRate(seconds) + SOUND) * seconds / 8

// The server gives an item's fields back in another order
const sorted = (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]])) : v)
export const sameEdits = (a, b) => JSON.stringify(a, sorted) === JSON.stringify(b, sorted)
