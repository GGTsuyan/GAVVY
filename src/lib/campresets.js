// Gavvy Cam: your own presets (shared by both phones, as items of kind 'campreset') and copied edits.
import { withFx } from './develop/fx.js'
import { DEVELOP_VERSION, clean, copyable, controlOf, get, set, upgrade, CHANNELS, GROUPS } from './develop/model.js'

export const PRESET_KIND = 'campreset'
const NAME_MAX = 30
const COPIED_KEY = 'gavvy-cam-copied'

export const presetName = (name) => String(name ?? '').trim().replace(/\s+/g, ' ').slice(0, NAME_MAX)
export const presetData = (name, edits) => ({ name: presetName(name), edits: copyable(upgrade(edits)) })

// Puts copied settings on a photo. Its own framing and shape stay.
export function applyCopied(edits, copied) {
  const e = upgrade(edits), from = upgrade({ ...copied, renderVersion: DEVELOP_VERSION })
  const { geo, crop } = e.dev
  const strength = Number.isFinite(from.strength) ? Math.min(1, Math.max(0, from.strength)) : 1
  const dev = clean({ ...from.dev, geo, crop })
  return withFx({ ...e, preset: from.preset ?? 'none', looks: from.looks, strength, stamp: Boolean(from.stamp), dev }, from.fx)
}

// The same settings, weaker: 0 = nothing, 1 = as saved. Amounts shrink; sizes, hues and the like stay.
export function weaker(copied, k) {
  let dev = clean(copied?.dev)
  for (const { key } of GROUPS.flatMap((g) => g.controls)) {
    const ctl = controlOf(key)
    if (!ctl.shape && typeof ctl.default === 'number') dev = set(dev, key, ctl.default + (get(dev, key) - ctl.default) * k)
  }
  for (const ch of CHANNELS) if (dev.curves?.[ch]) dev = set(dev, `curves.${ch}`, dev.curves[ch].map(([x, y]) => [x, x + (y - x) * k]))
  return { ...copied, strength: (copied?.strength ?? 1) * k, dev }
}

// ---------- copy and paste ----------
let copied // undefined: not looked up yet
export function copyEdits(edits) {
  copied = copyable(upgrade(edits))
  try { localStorage.setItem(COPIED_KEY, JSON.stringify(copied)) } catch { /* it still works until the app closes */ }
}
export function copiedEdits() {
  if (copied === undefined) {
    try { copied = JSON.parse(localStorage.getItem(COPIED_KEY)) } catch { /* nothing saved */ }
    if (!copied || typeof copied !== 'object' || Array.isArray(copied)) copied = null
  }
  return copied
}
