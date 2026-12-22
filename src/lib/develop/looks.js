// The camera and film looks. Each one is a starting point made of the same settings the editor has
// (`dev`), plus `film`: things only the camera or film itself does.
//
//   out, q   longest side and JPEG quality of the saved photo. Lower = crunchier, like the real thing.
//   dev      see GROUPS in model.js; only what differs from the default
//   film.mat       3x3 colour mixing in linear light, rows = red, green, blue out
//   film.mono      black and white: how much red, green and blue count (instead of mat)
//   film.sh, hi    a colour cast added to the darkest / brightest tones, per channel
//   film.shoulder  how gently the brightest tones level off (0..1)
//   film.soft      softness of the lens over the whole picture (0..1); corner = only near the corners
//   film.uneven    fog that's thicker on one side (0..1)
//   film.noise     digital noise (0..0.2); levels = steps per colour; grid = pixels of a tiny sensor
export const NO_LOOK = 'none'

export const LOOKS = [
  { id: 'none', name: 'No filter', out: 2560, q: 0.94, dev: {}, film: {} },
  {
    id: '4s', cat: 'phone', name: '4S', out: 1280, q: 0.72,
    dev: {
      light: { exp: 0.2, con: 14 },
      color: { temp: 3, tint: -18, sat: -5 },
      fx: { vig: -14, grain: 8, gsize: 22, fade: 14 },
      detail: { sharp: 14, radius: 1.6, detail: 40 },
    },
    film: { sh: [0, 0.025, 0.01], hi: [0.035, 0.025, -0.02], soft: 0.18, noise: 0.035 },
  },
  {
    id: 'digicam', cat: 'digicam', name: "Digicam '05", out: 1600, q: 0.84,
    dev: {
      light: { exp: 0.15, con: 36 },
      color: { temp: -16, tint: -4, sat: 11 },
      fx: { vig: -14, grain: 8, gsize: 0, ca: 18 },
      detail: { sharp: 41, radius: 1.6, detail: 40 },
    },
    film: { sh: [0, 0.01, 0.03], hi: [0, 0.02, 0.05], noise: 0.025 },
  },
  {
    id: 'gold', cat: 'film', name: 'Gold 200', out: 2048, q: 0.9,
    dev: {
      light: { exp: 0.2, con: 34 },
      color: { temp: 16, tint: -12, sat: 5 },
      fx: { vig: -35, grain: 15, gsize: 20, fade: 24 },
    },
    film: { sh: [0.03, 0.012, -0.01], hi: [0.055, 0.035, -0.02], shoulder: 0.72 },
  },
  {
    id: 'disposable', cat: 'film', name: 'Disposable', out: 1600, q: 0.84,
    dev: {
      light: { exp: 0.3, con: 25 },
      color: { temp: 10, tint: -13, sat: 3 },
      fx: { vig: -56, grain: 35, gsize: 46, fade: 24, ca: 31 },
    },
    film: { sh: [0.02, 0, 0.02], hi: [0.04, 0.02, 0], shoulder: 0.6, soft: 0.4, corner: 0.64 },
  },
  {
    id: 'flip', cat: 'phone', name: 'Flip Phone', out: 640, q: 0.55,
    dev: {
      light: { exp: 0.4, con: 11 },
      color: { temp: -2, tint: -32, sat: -30 },
      fx: { vig: -17, fade: 24 },
    },
    film: { sh: [0, 0.02, 0], hi: [0.02, 0.02, 0], soft: 0.45, noise: 0.07, levels: 30, grid: 420 },
  },
  {
    id: 'mono', cat: 'film', name: 'Mono 400', out: 2048, q: 0.9,
    dev: {
      light: { exp: -0.05, con: 30 },
      fx: { vig: -40, grain: 44, gsize: 29, fade: 4 },
    },
    film: { mono: [0.3, 0.59, 0.11], shoulder: 0.65 },
  },
  {
    id: 'polaroid', cat: 'film', name: 'Polaroid', out: 1600, q: 0.88, frame: true,
    dev: {
      light: { exp: 0.3, con: -24 },
      color: { temp: 8, tint: -9, sat: -17 },
      fx: { vig: -35, grain: 14, gsize: 22, fade: 29 },
    },
    film: { sh: [-0.01, 0.025, 0.045], hi: [0.05, 0.03, 0], shoulder: 0.85, soft: 0.26 },
  },
  {
    id: 'night', cat: 'digicam', name: 'Night CCD', out: 1024, q: 0.7,
    dev: {
      light: { exp: 0.6, con: 50 },
      color: { temp: -18, tint: 16, sat: -7 },
      fx: { vig: -40, grain: 9, gsize: 17, fade: 23 },
    },
    film: { sh: [0.005, 0.018, 0.035], soft: 0.25, noise: 0.16 },
  },
  {
    id: 'xs', cat: 'phone', name: 'XS', out: 2048, q: 0.86,
    dev: {
      light: { exp: 0.15, con: 16 },
      color: { temp: 3, sat: 2 },
      fx: { vig: -9, grain: 3, gsize: 0, fade: 2 },
      detail: { sharp: 25, radius: 1.6, detail: 40 },
    },
    film: { sh: [0, 0.008, 0.012], hi: [0.013, 0.011, 0.006], shoulder: 0.65 },
  },
  {
    id: 'vga', cat: 'phone', name: 'VGA Phone', out: 480, q: 0.4,
    dev: {
      light: { exp: 0.5, con: 51 },
      color: { temp: -12, tint: -66, sat: 3 },
      fx: { vig: -18, fade: 14 },
      detail: { sharp: 10, radius: 1.6, detail: 40 },
    },
    film: { sh: [0, 0.03, 0], hi: [0.03, 0.03, -0.02], soft: 0.28, noise: 0.105, levels: 18, grid: 300 },
  },
  {
    id: 'cyber', cat: 'digicam', name: "Cyber '03", out: 1280, q: 0.78,
    dev: {
      light: { exp: 0.2, con: 53 },
      color: { temp: -62, tint: -8 },
      fx: { vig: -21, fade: 5, ca: 35 },
      detail: { sharp: 49, radius: 1.6, detail: 40 },
    },
    film: { sh: [0, 0.01, 0.04], hi: [0.02, 0.03, 0.06], noise: 0.048 },
  },
  {
    id: 'party', cat: 'digicam', name: 'Party Flash', out: 1600, q: 0.8,
    dev: {
      light: { exp: 0.25, con: 76 },
      color: { tint: 18, sat: 3 },
      fx: { vig: -37, grain: 13, gsize: 12 },
      detail: { sharp: 27, radius: 1.6, detail: 40 },
    },
    film: { sh: [0, 0, 0.02], hi: [0.05, 0.05, 0.06], noise: 0.045 },
  },
  {
    id: 'pastel', cat: 'film', name: 'Pastel 400', out: 2048, q: 0.9,
    dev: {
      light: { exp: 0.4, con: -14 },
      color: { temp: 3, tint: -6, sat: -10 },
      fx: { vig: -23, grain: 15, gsize: 27, fade: 27 },
    },
    film: { sh: [0.025, 0.024, 0.021], hi: [0.025, 0.014, 0.011], shoulder: 0.95 },
  },
  {
    id: 'cine', cat: 'film', name: 'Cine 800T', out: 2048, q: 0.9,
    dev: {
      light: { exp: 0.2, con: 37 },
      color: { temp: -26, tint: 18, sat: -5 },
      fx: { vig: -40, grain: 31, gsize: 35, fade: 15, hal: 42, ca: 22 },
    },
    film: { sh: [0, 0.016, 0.036], hi: [0.055, 0.018, 0], shoulder: 0.65, soft: 0.15 },
  },
  {
    id: 'green', cat: 'film', name: 'Green 400', out: 2048, q: 0.9,
    dev: {
      light: { exp: 0.25, con: 21 },
      color: { temp: -6, tint: -29, sat: 2 },
      mix: { yellow: [0, 8, 0], green: [0, 18, 0] },
      fx: { vig: -35, grain: 25, gsize: 31, fade: 9 },
    },
    film: { sh: [0, 0.023, 0.008], hi: [0.022, 0.026, 0], shoulder: 0.7 },
  },
  {
    id: 'expired', cat: 'film', name: 'Expired', out: 1600, q: 0.85,
    dev: {
      light: { exp: 0.6, con: -41 },
      color: { temp: 34, tint: 84, sat: -21 },
      fx: { vig: -52, grain: 46, gsize: 41, fade: 58 },
    },
    film: { sh: [0.04, 0, 0.05], hi: [0.06, 0.02, 0.04], shoulder: 0.45, soft: 0.2, uneven: 0.08 },
  },
]

const byId = new Map(LOOKS.map((l) => [l.id, l]))
export const lookById = (id) => byId.get(id) || null
// Same choice as the old renderer for an unknown name
export const FALLBACK_LOOK = byId.get('4s') || LOOKS[0]
