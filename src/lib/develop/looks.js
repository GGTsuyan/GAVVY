// The camera and film looks: our own recipes, inspired by how these cameras and films are described.
// None of them is an exact copy of a real product. Each one is a starting point made of the same
// settings the editor has (`dev`), plus `film`: things only the camera or film itself does.
//
//   out, q   longest side and JPEG quality of the saved photo. Lower = crunchier, like the real thing.
//   dev      see GROUPS in model.js; only what differs from the default
//   film.mat       3x3 colour mixing in linear light, rows = red, green, blue out
//   film.mono      black and white: how much red, green and blue count (instead of mat)
//   film.sh, hi    a colour cast added to the darkest / brightest tones, per channel
//   film.skin      how much skin is kept out of the shadow and highlight tints (0..1)
//   film.shoulder  how gently the brightest tones level off (0..1)
//   film.soft      softness of the lens over the whole picture (0..1); corner = only near the corners
//   film.uneven    fog that's thicker on one side, per channel (0..1)
//   film.noise     digital noise (0..0.2); levels = steps per colour; grid = pixels of a tiny sensor
export const NO_LOOK = 'none'

export const LOOKS = [
  { id: 'none', name: 'No filter', out: 2560, q: 0.94, dev: {}, film: {} },
  {
    // An early good phone: bright and creamy, whites go early, blues lean to cyan, fine detail a bit smeared
    id: '4s', cat: 'phone', name: '4S', out: 1280, q: 0.72,
    dev: {
      light: { exp: 0.15 },
      color: { temp: 5, tint: -4, vib: 6 },
      curves: { rgb: [[0, 0.035], [0.25, 0.25], [0.5, 0.54], [0.76, 0.82], [0.96, 1], [1, 1]] },
      mix: { orange: [-6, -8, 4], green: [-14, 4, 4], blue: [-24, -8, 8] },
      grade: { sh: { h: 165, s: 9 }, hi: { h: 52, s: 13 } },
      fx: { vig: -12, grain: 5, gsize: 22 },
      detail: { sharp: 18, radius: 1.6, detail: 40 },
    },
    film: { skin: 0.7, soft: 0.18, noise: 0.035 },
  },
  {
    // A mid-2000s compact: clean cool white, loud primaries, whites clip hard, outlines sharpened in camera
    id: 'digicam', cat: 'digicam', name: "Digicam '05", out: 1600, q: 0.84,
    dev: {
      light: { con: 20 },
      color: { temp: -3, sat: 8 },
      curves: { rgb: [[0, 0], [0.1, 0.082], [0.5, 0.52], [0.8, 0.84], [0.95, 1], [1, 1]] },
      grade: { mid: { h: 210, s: 6 }, hi: { h: 208, s: 13 } },
      mix: { red: [0, 14, -4], orange: [0, -14, 4], yellow: [0, 10, 0], green: [6, 16, 0], aqua: [0, 16, 0], blue: [-20, 22, 0] },
      fx: { vig: -10, grain: 5, gsize: 0, ca: 20 },
      detail: { sharp: 55, radius: 1.4, detail: 50 },
    },
    film: { skin: 0.8, noise: 0.03 },
  },
  {
    // Sunny consumer film: rich yellows and reds, warm greens, quiet blues, highlights that ease off
    id: 'gold', cat: 'film', name: 'Gold 200', out: 2048, q: 0.9,
    dev: {
      light: { exp: 0.1 },
      color: { temp: 4 },
      curves: { rgb: [[0, 0.03], [0.12, 0.1], [0.35, 0.36], [0.6, 0.67], [0.82, 0.87], [1, 0.965]], b: [[0, 0.01], [0.5, 0.485], [1, 0.97]] },
      mix: { red: [8, 10, -3], orange: [-8, -2, 3], yellow: [-14, 16, 2], green: [-26, 2, 0], aqua: [0, -10, 0], blue: [-14, -14, 0] },
      grade: { sh: { h: 25, s: 9 }, mid: { h: 45, s: 7 }, hi: { h: 42, s: 14 } },
      fx: { vig: -18, grain: 14, gsize: 16 },
    },
    film: { skin: 0.85, shoulder: 0.4 },
  },
  {
    // A plastic lens and a tiny flash: soft dark corners, coarse grain, warm middle, green-cyan shadows
    id: 'disposable', cat: 'film', name: 'Disposable', out: 1600, q: 0.84,
    dev: {
      light: { exp: 0.05, con: 12 },
      color: { temp: 6, sat: -10 },
      curves: { rgb: [[0, 0.085], [0.2, 0.21], [0.5, 0.52], [0.8, 0.86], [1, 0.98]] },
      mix: { red: [6, 14, 0], orange: [-2, -4, 2], yellow: [-8, 6, 0], green: [10, -16, -6], blue: [-24, -14, -4] },
      grade: { sh: { h: 176, s: 24 }, mid: { h: 26, s: 13 }, hi: { h: 30, s: 22 } },
      fx: { vig: -50, vigMid: 42, vigFeather: 70, grain: 32, gsize: 46, ca: 31 },
    },
    film: { skin: 0.95, soft: 0.3, corner: 0.64 },
  },
  {
    // A clamshell phone: washed out, little colour, grey-green, smeared, few steps between tones
    id: 'flip', cat: 'phone', name: 'Flip Phone', out: 640, q: 0.55,
    dev: {
      light: { exp: 0.3 },
      color: { tint: -6, sat: -34 },
      curves: { rgb: [[0, 0.1], [0.3, 0.35], [0.6, 0.68], [0.9, 0.97], [1, 1]] },
      mix: { orange: [-8, 22, 0], green: [10, -10, 0], blue: [-20, -10, 6] },
      grade: { sh: { h: 150, s: 14 }, hi: { h: 110, s: 5 } },
      fx: { vig: -7 },
    },
    film: { skin: 0.85, soft: 0.45, noise: 0.07, levels: 36, grid: 420 },
  },
  {
    // Classic fast black and white: firm middle contrast, visible grain, reds and skin a little lighter, skies darker
    id: 'mono', cat: 'film', name: 'Mono 400', out: 2048, q: 0.9,
    dev: {
      curves: { rgb: [[0, 0.02], [0.2, 0.14], [0.45, 0.46], [0.7, 0.78], [0.9, 0.93], [1, 0.97]] },
      mix: { red: [0, 0, 12], orange: [0, 0, 6], blue: [0, 0, -14] },
      fx: { vig: -22, grain: 42, gsize: 30 },
    },
    film: { mono: [0.34, 0.54, 0.12], shoulder: 0.3 },
  },
  {
    // Instant film: soft and low in contrast, cyan-green blacks that never get dark, cream whites, muted colour
    id: 'polaroid', cat: 'film', name: 'Polaroid', out: 1600, q: 0.88, frame: true,
    dev: {
      light: { exp: 0.25 },
      color: { sat: -14 },
      curves: { rgb: [[0, 0.11], [0.2, 0.24], [0.5, 0.54], [0.8, 0.82], [1, 0.94]] },
      mix: { red: [14, -12, 4], orange: [0, 8, 2], yellow: [-10, -8, 0], green: [18, -22, 0], blue: [-34, -20, 4], purple: [0, -20, 0] },
      grade: { sh: { h: 178, s: 27 }, hi: { h: 50, s: 26 } },
      fx: { vig: -26, grain: 9, gsize: 22 },
    },
    film: { skin: 0.92, shoulder: 0.2, soft: 0.26 },
  },
  {
    // A small sensor after dark: pushed exposure, violet-blue shadows full of colour noise, lamps that bloom
    id: 'night', cat: 'digicam', name: 'Night CCD', out: 1024, q: 0.7,
    dev: {
      light: { exp: 0.25, con: 14, sh: 16 },
      color: { sat: -6 },
      curves: { rgb: [[0, 0.04], [0.25, 0.25], [0.6, 0.65], [0.95, 1], [1, 1]] },
      mix: { orange: [0, -4, 0], green: [0, -14, 0], blue: [16, 14, -4] },
      grade: { sh: { h: 256, s: 26 }, mid: { h: 250, s: 7 } },
      fx: { vig: -34, grain: 8, gsize: 17, bloom: 20, bloomSize: 35 },
    },
    film: { skin: 0.92, soft: 0.25, noise: 0.16 },
  },
  {
    // A newer phone that blends exposures: open shadows, held highlights, clean, slightly warm and lively
    id: 'xs', cat: 'phone', name: 'XS', out: 2048, q: 0.86,
    dev: {
      light: { exp: 0.05, hi: -34, sh: 38, wh: 18, bl: -8 },
      color: { temp: 5, vib: 24 },
      mix: { orange: [2, 0, 4], green: [-6, 4, 0], blue: [-4, 8, -6] },
      detail: { sharp: 25, radius: 1.6, detail: 40 },
    },
    film: {},
  },
  {
    // One of the first camera phones: blocky, noisy, harsh, blown yellow-green whites, greenish shadows
    id: 'vga', cat: 'phone', name: 'VGA Phone', out: 480, q: 0.4,
    dev: {
      light: { exp: 0.2, con: 30 },
      color: { sat: 4 },
      curves: { rgb: [[0, 0.04], [0.3, 0.28], [0.55, 0.59], [0.9, 1], [1, 1]] },
      mix: { red: [0, 16, 0], orange: [-4, -22, 0], green: [-10, 10, 4], blue: [14, 6, -6] },
      grade: { sh: { h: 155, s: 17 }, hi: { h: 75, s: 20 } },
      fx: { vig: -6 },
      detail: { sharp: 14, radius: 1.6, detail: 40 },
    },
    film: { skin: 1, soft: 0.28, noise: 0.105, levels: 24, grid: 300 },
  },
  {
    // An early-2000s compact set to "cool": ice-blue whites, cyan skies, blue shadows, porcelain skin, bright fringes
    id: 'cyber', cat: 'digicam', name: "Cyber '03", out: 1280, q: 0.78,
    dev: {
      light: { exp: 0.05, con: 22 },
      color: { temp: -5 },
      curves: { rgb: [[0, 0.02], [0.25, 0.23], [0.5, 0.53], [0.93, 1], [1, 1]] },
      mix: { red: [0, 6, 0], orange: [-4, 2, 4], yellow: [6, 0, 0], green: [16, 8, 0], aqua: [0, 14, 0], blue: [-30, 12, 6] },
      grade: { sh: { h: 228, s: 24 }, mid: { h: 212, s: 16 }, hi: { h: 205, s: 22 } },
      fx: { vig: -16, ca: 35 },
      detail: { sharp: 64, radius: 1.6, detail: 45 },
    },
    film: { skin: 0.95, noise: 0.05 },
  },
  {
    // Straight flash in a dark room: a bright hard centre falling off to black, vivid reds, neutral whites
    id: 'party', cat: 'digicam', name: 'Party Flash', out: 1600, q: 0.8,
    dev: {
      light: { exp: 0.1, con: 30 },
      color: { sat: -3 },
      curves: { rgb: [[0, 0], [0.15, 0.12], [0.5, 0.54], [0.8, 0.87], [0.97, 1], [1, 1]] },
      mix: { red: [0, 16, 0], orange: [0, -18, 4], magenta: [0, 14, 0], blue: [6, 10, -8] },
      grade: { sh: { h: 265, s: 10 } },
      fx: { vig: -76, vigMid: 32, vigFeather: 80, grain: 10, gsize: 12 },
      detail: { sharp: 32, radius: 1.6, detail: 40 },
    },
    film: { skin: 0.7, noise: 0.045 },
  },
  {
    // Portrait film: low contrast, open shadows, peach highlights, gentle skin, pale greens and blues, fine grain
    id: 'pastel', cat: 'film', name: 'Pastel 400', out: 2048, q: 0.9,
    dev: {
      light: { exp: 0.4 },
      color: { temp: 4, sat: -4 },
      curves: { rgb: [[0, 0.055], [0.2, 0.24], [0.5, 0.58], [0.75, 0.81], [1, 0.97]] },
      mix: { red: [4, -10, 10], orange: [-2, 12, 7], yellow: [-8, -12, 12], green: [12, -24, 16], aqua: [0, -10, 12], blue: [-24, 0, 14], purple: [0, -10, 10] },
      grade: { sh: { h: 215, s: 7 }, hi: { h: 28, s: 5 } },
      fx: { vig: -8, grain: 11, gsize: 14 },
    },
    film: { skin: 0.6, shoulder: 0.25 },
  },
  {
    // Movie film for lamp light: teal lifted shadows, cool daylight, red-orange halos around lights
    id: 'cine', cat: 'film', name: 'Cine 800T', out: 2048, q: 0.9,
    dev: {
      light: { exp: 0.15, con: 8 },
      color: { temp: -5 },
      curves: { rgb: [[0, 0.06], [0.2, 0.2], [0.5, 0.51], [0.8, 0.86], [1, 0.97]] },
      mix: { red: [10, 6, 0], orange: [0, 4, 2], yellow: [-16, -6, 0], green: [22, -22, -6], aqua: [0, 6, -4], blue: [-14, 6, -4] },
      grade: { sh: { h: 198, s: 25 }, mid: { h: 212, s: 10 }, hi: { h: 215, s: 14 } },
      fx: { vig: -24, grain: 26, gsize: 34, hal: 60, ca: 14 },
    },
    film: { skin: 0.95, shoulder: 0.4, soft: 0.12 },
  },
  {
    // Cool everyday film: lively greens, green-cyan shadows, deep blues, skin kept pink-orange
    id: 'green', cat: 'film', name: 'Green 400', out: 2048, q: 0.9,
    dev: {
      light: { exp: 0.15, con: 24 },
      color: { tint: -2 },
      curves: { rgb: [[0, 0.025], [0.25, 0.23], [0.5, 0.52], [0.8, 0.86], [1, 0.97]] },
      mix: { red: [-6, 6, 0], orange: [-8, 2, 2], yellow: [16, 6, 0], green: [10, 26, -4], aqua: [0, 14, -4], blue: [4, 12, -10] },
      grade: { sh: { h: 158, s: 18 }, mid: { h: 188, s: 8 }, hi: { h: 180, s: 8 } },
      fx: { vig: -20, grain: 25, gsize: 30 },
    },
    film: { skin: 0.92, shoulder: 0.15 },
  },
  {
    // Film kept far too long: weak contrast, no real black, pink-magenta drift, warm fog creeping in from one side, big grain
    id: 'expired', cat: 'film', name: 'Expired', out: 1600, q: 0.85,
    dev: {
      light: { exp: 0.3 },
      color: { sat: -20 },
      curves: { r: [[0, 0.17], [0.5, 0.56], [1, 0.97]], g: [[0, 0.11], [0.5, 0.485], [1, 0.9]], b: [[0, 0.18], [0.5, 0.5], [1, 0.86]] },
      mix: { yellow: [-14, -10, 0], green: [-24, -30, 0], blue: [24, -14, 6] },
      fx: { vig: -30, grain: 40, gsize: 46 },
    },
    film: { shoulder: 0.3, soft: 0.2, uneven: [0.34, 0.12, 0.05] },
  },
]

const byId = new Map(LOOKS.map((l) => [l.id, l]))
export const lookById = (id) => byId.get(id) || null
// Same choice as the old renderer for an unknown name
export const FALLBACK_LOOK = byId.get('4s') || LOOKS[0]
