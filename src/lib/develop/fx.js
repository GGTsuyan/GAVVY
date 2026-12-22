// Photo shapes and creative effects: plain data shared by the old renderer and the new engine.

// Photo shapes, held upright like a phone: width / height
export const RATIOS = [
  { id: '1:1', ar: 1 },
  { id: '4:3', ar: 3 / 4 },
  { id: '16:9', ar: 9 / 16 },
]
export const ratioById = (id) => RATIOS.find((r) => r.id === id) || RATIOS[0]

// Effects, picked from the ✦ panel on the camera or in the editor under Effects. One at a time.
// Each setting is 0..100; d = where it starts.
export const EFFECTS = [
  { id: 'leak', name: 'Light Leak', params: [{ k: 'amt', label: 'Intensity', d: 80 }, { k: 'size', label: 'Size', d: 50 }] },
  { id: 'glow', name: 'Glow', params: [{ k: 'size', label: 'Size', d: 60 }, { k: 'off', label: 'Offset', d: 30 }, { k: 'amt', label: 'Strength', d: 60 }] },
  { id: 'soft', name: 'Soft Light', params: [{ k: 'amt', label: 'Intensity', d: 45 }] },
  { id: 'fish', name: '180°', params: [{ k: 'amt', label: 'Intensity', d: 70 }] },
]
export const effectById = (id) => EFFECTS.find((x) => x.id === id) || null
// the effect on a photo (photos from before effects only had a light leak)
export const fxOf = (e) => (e.fx?.id ? e.fx : e.leak ? { id: 'leak' } : null)
export const fxVal = (fx, k) => fx?.[k] ?? effectById(fx?.id)?.params.find((p) => p.k === k)?.d ?? 0

// A random light leak: a warm glow coming in from one edge
export function makeLeak(seed = Math.random()) {
  const r = (n) => { const x = Math.sin(seed * 9301 + n * 49297) * 233280; return x - Math.floor(x) }
  const edge = Math.floor(r(1) * 4)
  const t = 0.15 + r(2) * 0.7
  const pos = [[t, -0.05], [1.05, t], [t, 1.05], [-0.05, t]][edge]
  const cols = [[1, 0.35, 0.08], [1, 0.15, 0.25], [1, 0.62, 0.15], [0.95, 0.25, 0.05]]
  return { pos, col: cols[Math.floor(r(3) * cols.length)], size: 0.28 + r(4) * 0.3, seed }
}
// edits for switching to an effect (null = Clear)
export const withFx = (e, fx) => ({ ...e, fx: fx || null, leak: fx?.id === 'leak' ? (e.leak || makeLeak()) : null })
