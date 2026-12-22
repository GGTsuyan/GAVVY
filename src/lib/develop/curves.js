// Tone curves: a list of [x, y] points (0..1), joined by a smooth line that never overshoots
// (monotone cubic interpolation, Fritsch-Carlson).

export const MIN_GAP = 0.004 // closest two points may sit
export const MAX_POINTS = 16
export const LINEAR = Object.freeze([Object.freeze([0, 0]), Object.freeze([1, 1])])

const clamp01 = (v) => Math.min(1, Math.max(0, v))
const round = (v) => Math.round(v * 10000) / 10000

// Tidies points from the editor or from saved data. null = nothing usable, or just the straight line.
export function cleanCurve(points) {
  if (!Array.isArray(points)) return null
  const list = points
    .slice(0, 64)
    .filter((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]))
    .map((p) => [round(clamp01(p[0])), round(clamp01(p[1]))])
    .sort((a, b) => a[0] - b[0])
  const out = []
  for (const p of list) if (!out.length || p[0] - out[out.length - 1][0] >= MIN_GAP) out.push(p)
  if (out.length > MAX_POINTS) out.splice(MAX_POINTS - 1, out.length - MAX_POINTS)
  if (out.length < 2 || isLinear(out)) return null
  return out
}

// Straight from corner to corner: does nothing
export const isLinear = (points) => !points || (points[0][0] <= 0 && points[points.length - 1][0] >= 1 && points.every(([x, y]) => Math.abs(x - y) < 1e-4))

// points -> a function of x. Left of the first point and right of the last one it stays flat.
export function curveFn(points) {
  if (isLinear(points)) return (x) => x
  const n = points.length
  const slope = [], m = new Array(n)
  for (let i = 0; i < n - 1; i++) slope.push((points[i + 1][1] - points[i][1]) / (points[i + 1][0] - points[i][0]))
  m[0] = slope[0]
  m[n - 1] = slope[n - 2]
  for (let i = 1; i < n - 1; i++) m[i] = slope[i - 1] * slope[i] <= 0 ? 0 : (slope[i - 1] + slope[i]) / 2
  // Pull tangents in where they would make the line overshoot its two points
  for (let i = 0; i < n - 1; i++) {
    if (slope[i] === 0) { m[i] = 0; m[i + 1] = 0; continue }
    const a = m[i] / slope[i], b = m[i + 1] / slope[i], s = a * a + b * b
    if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * slope[i]; m[i + 1] = t * b * slope[i] }
  }
  return (x) => {
    if (x <= points[0][0]) return points[0][1]
    if (x >= points[n - 1][0]) return points[n - 1][1]
    let i = 0
    while (x > points[i + 1][0]) i++
    const h = points[i + 1][0] - points[i][0], t = (x - points[i][0]) / h, t2 = t * t, t3 = t2 * t
    return (2 * t3 - 3 * t2 + 1) * points[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * points[i + 1][1] + (t3 - t2) * h * m[i + 1]
  }
}

// The curve as n evenly spaced values, for drawing it
export const sampleCurve = (points, n = 256) => { const f = curveFn(points); return Array.from({ length: n }, (_, i) => f(i / (n - 1))) }
