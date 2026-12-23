// The camera and film looks: our own recipes. Each one is a starting point made of the same settings the editor
// has (`dev`), plus `film`: things only the camera or film itself does.
//
// Where they come from (second version, `looks: 2` in the edits; older photos use looksBefore.js):
//   film     worked out from the makers' published data sheets: how sensitive each layer is to each colour and how
//            it darkens with light, then printed on normal paper and compared with a phone's photo of the same colour
//            chart. The matrix, curves and mixer below are the closest fit to that. How the paper and the lab
//            balanced it is an assumption: two labs never agree either. What the paper did to all films alike
//            (yellower greens, paler skies) is mostly taken out again, as a lab's scan does.
//   digital  measured numbers from reviews, and real photos from cameras of that kind (black and white level, tint
//            of the greys, hue of sky, grass and red, noise).
// None of them is an exact copy of a real product, and none carries a maker's name.
//
//   out, q   longest side and JPEG quality of the saved photo. Lower = crunchier, like the real thing.
//   near     the look that comes closest in the old renderer, for phones without WebGL 2
//   dev      see GROUPS in model.js; only what differs from the default
//   film.mat       3x3 colour mixing in linear light, rows = red, green, blue out
//   film.mono      black and white: how much red, green and blue count (instead of mat)
//   film.sh, hi    a colour cast added to the darkest / brightest tones, per channel
//   film.skin      how much skin is kept out of the shadow and highlight tints (0..1)
//   film.shoulder  how gently the brightest tones level off (0..1)
//   film.soft      softness of the lens over the whole picture (0..1); corner = only near the corners
//   film.uneven    fog that's thicker on one side, per channel (0..1)
//   film.noise     digital noise (0..0.2); levels = steps per colour; grid = pixels of a tiny sensor
//   film.grain     size of the grain and noise next to the settings' own (1 = the same). Real grain is finer than those go.
//   film.bleed     colour smeared sideways, as in tape and early phones (0..1)
import { LOOKS_BEFORE } from './looksBefore.js'

export const NO_LOOK = 'none'
export const LOOKS_VERSION = 2

export const LOOKS = [
  { id: 'none', name: 'No filter', out: 2560, q: 0.94, dev: {}, film: {} },
  {
    // Measured in a review lab: colours 21.6% stronger than real life, greys leaning to green-yellow, plenty of
    // fine detail, light noise even at its lowest setting. Highlights go early: no HDR by default yet.
    id: '4s', cat: 'phone', name: '4S', out: 2048, q: 0.86,
    dev: {
      light: { con: 10 },
      color: { sat: 3 },
      curves: { rgb: [[0, 0.012], [0.12, 0.105], [0.5, 0.515], [0.8, 0.845], [0.955, 1], [1, 1]] },
      mix: { red: [0, 5, 0], green: [-3, 4, 0], blue: [4, 4, -3] },
      grade: { glob: { h: 88, s: 8 } },
      fx: { vig: -10 },
      detail: { sharp: 34, radius: 1.1, detail: 40 },
    },
    film: { noise: 0.022, grain: 0.6 },
  },
  {
    // Checked against photos from the phone itself: a bright, slightly hazy picture (black sits at 30 to 50), neutral
    // with a hint of pink in the whites, fine detail smoothed over.
    id: 'six', cat: 'phone', name: '6', near: '4s', out: 2048, q: 0.88,
    dev: {
      light: { exp: 0.2 },
      curves: { rgb: [[0, 0.1], [0.2, 0.235], [0.5, 0.525], [0.8, 0.84], [0.97, 1], [1, 1]] },
      grade: { hi: { h: 330, s: 5 } },
      fx: { vig: -6 },
      detail: { sharp: 30, radius: 1.6 },
    },
    film: { soft: 0.14, noise: 0.008, grain: 0.6 },
  },
  {
    // The first phone to blend several exposures: open shadows, highlights held back, clean. Reviews: a touch more
    // colour than the one before it and slightly cool outdoors.
    id: 'xs', cat: 'phone', name: 'XS', out: 2048, q: 0.9,
    dev: {
      light: { hi: -30, sh: 32, wh: 16, bl: -8 },
      color: { temp: -3, vib: 14 },
      mix: { orange: [2, 0, 3], blue: [0, 6, -5] },
      detail: { sharp: 24, radius: 1.3, detail: 40 },
    },
    film: {  },
  },
  {
    // A clamshell phone. Its tiny early sensor (like the 2002 one we checked): grey-green shadows, a veil over
    // the blacks, half the colour, smeared, few steps between tones.
    id: 'flip', cat: 'phone', name: 'Flip Phone', out: 640, q: 0.55,
    dev: {
      light: { exp: 0.2 },
      color: { sat: -38 },
      curves: { rgb: [[0, 0.11], [0.3, 0.34], [0.6, 0.67], [0.88, 0.97], [1, 1]] },
      mix: { red: [0, 20, 0], orange: [-6, 40, 0], green: [8, -8, 0], blue: [-10, -8, 6] },
      grade: { sh: { h: 160, s: 17 }, hi: { h: 170, s: 7 } },
      fx: { vig: -10 },
    },
    film: { skin: 1, soft: 0.45, noise: 0.07, bleed: 0.8, levels: 36, grid: 420 },
  },
  {
    // One of the first camera phones: 640 pixels wide, blocky, bright places burn out to white, colour smeared over the
    // edges, grey-green shadows.
    id: 'vga', cat: 'phone', name: 'VGA Phone', out: 480, q: 0.42,
    dev: {
      light: { exp: 0.2, con: 28 },
      color: { sat: -20 },
      curves: { rgb: [[0, 0.05], [0.3, 0.28], [0.55, 0.6], [0.88, 1], [1, 1]] },
      mix: { red: [0, 14, 0], orange: [-4, -20, 0], green: [-6, 6, 4], blue: [12, 4, -6] },
      grade: { sh: { h: 155, s: 17 }, hi: { h: 95, s: 12 } },
      fx: { vig: -10 },
      detail: { sharp: 20, radius: 1.6, detail: 40 },
    },
    film: { skin: 1, soft: 0.28, noise: 0.1, bleed: 1, levels: 24, grid: 300 },
  },
  {
    // Checked against photos from three 2004-05 compacts: white and grey stay neutral, blacks are really black,
    // the sun side of white things burns out, blue skies lean to violet, and reds and blues are pushed a little.
    id: 'digicam', cat: 'digicam', name: "Digicam '05", out: 2048, q: 0.88,
    dev: {
      light: { con: 20 },
      color: { sat: -7 },
      curves: { rgb: [[0, 0], [0.1, 0.088], [0.5, 0.52], [0.8, 0.86], [0.93, 1], [1, 1]] },
      mix: { red: [4, 8, -2], orange: [0, -4, 2], yellow: [0, 4, 0], green: [4, 6, 0], aqua: [14, 4, 0], blue: [30, 9, -3] },
      grade: { hi: { h: 255, s: 6 } },
      fx: { vig: -8, ca: 16 },
      detail: { sharp: 62, radius: 1.2, detail: 50 },
    },
    film: { noise: 0.03, grain: 0.7 },
  },
  {
    // Checked against a 2008 pocket camera: warm shadows under slightly cool whites, yellowish greens, strong
    // contrast, and noise reduction that leaves its own fine mottle.
    id: 'compact08', cat: 'digicam', name: "Compact '08", near: 'digicam', out: 2048, q: 0.88,
    dev: {
      light: { con: 22 },
      color: { sat: -8 },
      curves: { rgb: [[0, 0.004], [0.1, 0.082], [0.5, 0.505], [0.8, 0.85], [0.95, 1], [1, 1]] },
      mix: { orange: [2, 2, 0], yellow: [-4, 8, 2], green: [-18, 8, 2], blue: [4, 2, 0] },
      grade: { sh: { h: 48, s: 13 }, hi: { h: 262, s: 8 } },
      fx: { vig: -10, ca: 8 },
      detail: { sharp: 50, radius: 1.1, detail: 60 },
    },
    film: { skin: 0.5, noise: 0.045, grain: 0.8 },
  },
  {
    // Checked against photos from five compacts of 1998 to 2001: heavy blacks, dark midtones, whites that stop just
    // short of white, cyan-blue skies and grass that leans to yellow. One or two megapixels.
    id: 'early', cat: 'digicam', name: "Digicam '00", near: 'digicam', out: 1280, q: 0.82,
    dev: {
      light: { exp: -0.1, con: 24, bl: -12 },
      color: { sat: -8 },
      curves: { rgb: [[0, 0], [0.12, 0.085], [0.5, 0.485], [0.8, 0.83], [0.97, 0.985], [1, 0.99]] },
      mix: { red: [8, 8, -4], yellow: [-6, 6, 0], green: [-14, 6, -4], aqua: [-6, 6, -4], blue: [-20, 8, -6] },
      fx: { vig: -12, ca: 22 },
      detail: { sharp: 72, radius: 1.8, detail: 45 },
    },
    film: { noise: 0.055, bleed: 0.35 },
  },
  {
    // An early-2000s compact with its white balance left on lamp light: everything turns to ice, but blacks
    // stay black. The blue comes from the balance, not from tinted shadows.
    id: 'cyber', cat: 'digicam', name: "Cyber '03", out: 1600, q: 0.82,
    dev: {
      light: { exp: 0.05, con: 22 },
      color: { temp: -22, tint: -3, sat: -9 },
      curves: { rgb: [[0, 0], [0.1, 0.085], [0.5, 0.53], [0.92, 1], [1, 1]] },
      mix: { red: [0, 8, 0], orange: [-4, 14, 4], green: [14, 6, 0], blue: [-14, 4, 4] },
      fx: { vig: -12, ca: 32 },
      detail: { sharp: 68, radius: 1.4, detail: 45 },
    },
    film: { noise: 0.045, grain: 0.8 },
  },
  {
    // A 2000s compact at its highest setting after dark: real gain noise, coloured and worst in the shadows, with the
    // sensor's own faint violet floor, colours a bit drained and lamps that bleed.
    id: 'night', cat: 'digicam', name: 'Night CCD', out: 1600, q: 0.74,
    dev: {
      light: { exp: 0.35, con: 18, sh: 8 },
      color: { sat: -24 },
      curves: { rgb: [[0, 0.035], [0.25, 0.25], [0.6, 0.66], [0.93, 1], [1, 1]] },
      mix: { orange: [0, -4, 0], green: [0, -10, 0], blue: [14, 8, -4] },
      grade: { sh: { h: 262, s: 13 } },
      fx: { vig: -26, bloom: 20, bloomSize: 35 },
      detail: { sharp: 30, radius: 1.6, detail: 30 },
    },
    film: { skin: 0.8, soft: 0.12, noise: 0.17, bleed: 0.5 },
  },
  {
    // Checked against real flash photos from a 1998 and a 2001 compact: a fifth of the picture falls to pure black,
    // reds are strong and lean to orange, shadows have no tint at all.
    id: 'party', cat: 'digicam', name: 'Party Flash', out: 1600, q: 0.84,
    dev: {
      light: { exp: 0.1, con: 34, bl: -22 },
      color: { sat: -13 },
      curves: { rgb: [[0, 0], [0.15, 0.105], [0.5, 0.54], [0.8, 0.88], [0.95, 1], [1, 1]] },
      mix: { red: [10, 14, 0], orange: [0, -12, 4], magenta: [0, 10, 0], blue: [4, 6, -8] },
      fx: { vig: -80, vigMid: 32, vigFeather: 80 },
      detail: { sharp: 40, radius: 1.4, detail: 40 },
    },
    film: { noise: 0.05, grain: 0.8 },
  },
  {
    // A tape camcorder: 480 lines, colour stored at a quarter of the width so it smears sideways, thick outlines added
    // by the camera, bright parts cut off flat.
    id: 'dv', cat: 'digicam', name: 'DV Tape', near: 'digicam', out: 720, q: 0.78,
    dev: {
      light: { exp: 0.1, con: 8 },
      color: { sat: -8 },
      curves: { rgb: [[0, 0.045], [0.25, 0.255], [0.6, 0.64], [0.86, 0.955], [1, 0.965]] },
      mix: { red: [4, 8, -4], blue: [-6, 8, -4] },
      grade: { sh: { h: 240, s: 5 } },
      fx: { vig: -5 },
      detail: { sharp: 85, radius: 2.6, detail: 30 },
    },
    film: { noise: 0.035, bleed: 1, soft: 0.1 },
  },
  {
    // From the maker's data sheet: greens turn olive, reds stay warm, shadows drop a little faster than on a phone.
    // Print grain index 44.
    id: 'gold', cat: 'film', name: 'Gold 200', out: 2048, q: 0.92,
    dev: {
      curves: {
        r: [[0, 0.07], [0.07, 0.077], [0.18, 0.14], [0.36, 0.358], [0.56, 0.606], [0.76, 0.803], [0.9, 0.906], [1, 0.989]],
        g: [[0, 0.043], [0.07, 0.063], [0.18, 0.121], [0.36, 0.316], [0.56, 0.567], [0.76, 0.767], [0.9, 0.868], [1, 0.926]],
        b: [[0, 0.028], [0.07, 0.07], [0.18, 0.118], [0.36, 0.304], [0.56, 0.525], [0.76, 0.704], [0.9, 0.812], [1, 0.87]],
      },
      mix: { red: [-4, 4, 2], orange: [-15, 15, 9], yellow: [-18, 0, 9], green: [-13, -12, -4], aqua: [7, -3, -6], blue: [-26, -6, -3], purple: [-7, -21, 6], magenta: [17, -11, 10] },
      fx: { vig: -10, grain: 22, gsize: 0 },
    },
    film: { shoulder: 0, grain: 0.62, mat: [0.915, 0.036, 0.049, 0.011, 0.99, -0.001, -0.011, 0.022, 0.99] },
  },
  {
    // The everyday 400 film, from the maker's data sheet: like Gold but cleaner in the light tones, a bit cooler and
    // more contrast. Print grain index 46.
    id: 'max400', cat: 'film', name: 'Max 400', near: 'gold', out: 2048, q: 0.92,
    dev: {
      curves: {
        r: [[0, 0.025], [0.07, 0.071], [0.18, 0.128], [0.36, 0.34], [0.56, 0.584], [0.76, 0.772], [0.9, 0.874], [1, 0.935]],
        g: [[0, 0.039], [0.07, 0.06], [0.18, 0.122], [0.36, 0.318], [0.56, 0.566], [0.76, 0.766], [0.9, 0.872], [1, 0.929]],
        b: [[0, 0.022], [0.07, 0.075], [0.18, 0.135], [0.36, 0.317], [0.56, 0.567], [0.76, 0.78], [0.9, 0.889], [1, 0.955]],
      },
      mix: { red: [-7, 2, 0], orange: [-18, 18, 9], yellow: [-17, -2, 10], green: [-4, -11, -8], aqua: [9, -5, -5], blue: [-10, -15, 0], purple: [-3, -9, 10], magenta: [5, -8, 8] },
      fx: { vig: -10, grain: 24, gsize: 0 },
    },
    film: { grain: 0.64, mat: [0.995, 0.001, 0.005, 0.013, 1.056, -0.07, -0.018, 0.035, 0.983] },
  },
  {
    // Portrait film from the maker's data sheet, given two thirds of a stop extra like most people shoot it: light,
    // open, soft greens, skin kept calm. Print grain index 37.
    id: 'pastel', cat: 'film', name: 'Pastel 400', out: 2048, q: 0.92,
    dev: {
      curves: {
        r: [[0, 0.047], [0.07, 0.082], [0.18, 0.178], [0.36, 0.408], [0.56, 0.636], [0.76, 0.805], [0.9, 0.896], [1, 0.954]],
        g: [[0, 0.048], [0.07, 0.076], [0.18, 0.167], [0.36, 0.387], [0.56, 0.622], [0.76, 0.791], [0.9, 0.878], [1, 0.935]],
        b: [[0, 0.046], [0.07, 0.084], [0.18, 0.174], [0.36, 0.384], [0.56, 0.611], [0.76, 0.785], [0.9, 0.872], [1, 0.922]],
      },
      mix: { red: [-5, 5, -9], orange: [-13, 11, 0], yellow: [-10, -3, 0], green: [-16, -18, -3], aqua: [4, -13, -2], blue: [-17, -14, -2], purple: [-7, -18, 7], magenta: [4, -11, 5] },
      fx: { vig: -6, grain: 17, gsize: 0 },
    },
    film: { grain: 0.58, mat: [0.925, 0.06, 0.015, 0.065, 0.903, 0.032, 0.018, 0.031, 0.95] },
  },
  {
    // The fine-grained portrait film, from the maker's data sheet: the calmest colours of them all, true greys.
    id: 'portrait160', cat: 'film', name: 'Portrait 160', near: 'pastel', out: 2048, q: 0.92,
    dev: {
      curves: {
        r: [[0, 0.041], [0.07, 0.087], [0.18, 0.155], [0.36, 0.362], [0.56, 0.585], [0.76, 0.762], [0.9, 0.862], [1, 0.932]],
        g: [[0, 0.069], [0.07, 0.079], [0.18, 0.157], [0.36, 0.351], [0.56, 0.578], [0.76, 0.76], [0.9, 0.857], [1, 0.922]],
        b: [[0, 0.066], [0.07, 0.088], [0.18, 0.172], [0.36, 0.354], [0.56, 0.574], [0.76, 0.767], [0.9, 0.87], [1, 0.935]],
      },
      mix: { red: [-3, 4, -9], orange: [-13, 9, 2], yellow: [-7, 0, 5], green: [-11, -12, 0], aqua: [4, -4, -3], blue: [-14, -3, -4], purple: [-35, -12, 3], magenta: [-13, -12, 0] },
      fx: { vig: -5, grain: 12, gsize: 0 },
    },
    film: { grain: 0.52, mat: [0.888, 0.147, -0.035, 0.054, 0.863, 0.083, 0.016, 0.025, 0.96] },
  },
  {
    // The maker's most colourful print film, from its data sheet: deep blues and reds, cool whites, almost no grain
    // (print grain index under 25).
    id: 'vivid100', cat: 'film', name: 'Vivid 100', near: 'gold', out: 2048, q: 0.92,
    dev: {
      curves: {
        r: [[0, 0.039], [0.07, 0.075], [0.18, 0.101], [0.36, 0.314], [0.56, 0.586], [0.76, 0.766], [0.9, 0.87], [1, 0.927]],
        g: [[0, 0.061], [0.07, 0.063], [0.18, 0.11], [0.36, 0.305], [0.56, 0.58], [0.76, 0.796], [0.9, 0.895], [1, 0.936]],
        b: [[0, 0.022], [0.07, 0.074], [0.18, 0.128], [0.36, 0.316], [0.56, 0.576], [0.76, 0.806], [0.9, 0.916], [1, 0.971]],
      },
      mix: { red: [-8, 19, 2], orange: [-26, 27, 12], yellow: [-22, -5, 17], green: [9, -4, -8], aqua: [12, 11, -7], blue: [-14, 0, 0], purple: [-16, -7, 7], magenta: [6, -6, 2] },
      fx: { vig: -8, grain: 9, gsize: 0 },
    },
    film: { grain: 0.5, mat: [1.015, -0.001, -0.014, 0.007, 1.008, -0.014, -0.023, -0.007, 1.03] },
  },
  {
    // Slide film, straight from its own curves and dyes: no print in between, so blacks are really deep and light
    // tones are clean. Granularity 8 rms.
    id: 'slide100', cat: 'film', name: 'Slide 100', near: 'digicam', out: 2048, q: 0.92,
    dev: {
      curves: {
        r: [[0, 0.019], [0.07, 0.021], [0.18, 0.106], [0.36, 0.333], [0.56, 0.561], [0.76, 0.762], [0.9, 0.873], [1, 0.959]],
        g: [[0, 0], [0.07, 0.002], [0.18, 0.078], [0.36, 0.316], [0.56, 0.557], [0.76, 0.765], [0.9, 0.885], [1, 0.945]],
        b: [[0, 0.02], [0.07, 0.022], [0.18, 0.096], [0.36, 0.322], [0.56, 0.557], [0.76, 0.752], [0.9, 0.846], [1, 0.896]],
      },
      mix: { red: [-5, 17, 0], orange: [-11, 37, 19], yellow: [-12, 12, 18], green: [-16, -3, -6], aqua: [7, -3, -2], blue: [-14, -5, 0], purple: [-8, -10, 14], magenta: [-3, 0, 7] },
      fx: { vig: -6, grain: 11, gsize: 0 },
    },
    film: { grain: 0.5, mat: [0.921, 0.042, 0.037, 0.104, 0.965, -0.069, 0.061, 0.114, 0.824] },
  },
  {
    // The cool rival of Max 400: fresh greens instead of olive ones, blue-green light tones. The maker's own curves
    // were not available, so this starts from Max 400 and follows how the film is described.
    id: 'green', cat: 'film', name: 'Green 400', out: 2048, q: 0.92,
    dev: {
      curves: {
        r: [[0, 0.033], [0.07, 0.07], [0.18, 0.135], [0.36, 0.334], [0.56, 0.555], [0.76, 0.731], [0.9, 0.828], [1, 0.893]],
        g: [[0, 0.046], [0.07, 0.065], [0.18, 0.137], [0.36, 0.329], [0.56, 0.56], [0.76, 0.749], [0.9, 0.854], [1, 0.916]],
        b: [[0, 0.043], [0.07, 0.081], [0.18, 0.151], [0.36, 0.331], [0.56, 0.566], [0.76, 0.768], [0.9, 0.88], [1, 0.948]],
      },
      mix: { red: [-6, 3, 0], orange: [-19, 18, 9], yellow: [5, 2, 10], green: [39, 11, -7], aqua: [12, 5, -6], blue: [-6, -13, 0], purple: [-4, -6, 10], magenta: [4, -8, 7] },
      fx: { vig: -12, grain: 24, gsize: 0 },
    },
    film: { grain: 0.64, mat: [1.018, -0.01, -0.007, 0.02, 1.03, -0.05, -0.014, 0.052, 0.962] },
  },
  {
    // Movie film made for lamp light: daylight turns blue, half corrected here like a lab scan. The layer that
    // stops light from bouncing back is gone, so lamps get a red halo.
    id: 'cine', cat: 'film', name: 'Cine 800T', out: 2048, q: 0.92,
    dev: {
      curves: {
        r: [[0, 0.041], [0.07, 0.081], [0.18, 0.129], [0.36, 0.307], [0.56, 0.52], [0.76, 0.708], [0.9, 0.814], [1, 0.89]],
        g: [[0, 0.069], [0.07, 0.075], [0.18, 0.139], [0.36, 0.328], [0.56, 0.556], [0.76, 0.742], [0.9, 0.843], [1, 0.911]],
        b: [[0, 0.055], [0.07, 0.083], [0.18, 0.158], [0.36, 0.351], [0.56, 0.582], [0.76, 0.773], [0.9, 0.876], [1, 0.941]],
      },
      mix: { red: [-6, 6, 0], orange: [-10, 18, 8], yellow: [-15, 4, 9], green: [0, -14, -5], aqua: [13, 0, -5], blue: [-18, -3, -2], purple: [-24, -9, 8], magenta: [-2, -9, 5] },
      fx: { vig: -16, grain: 30, gsize: 4, hal: 62 },
    },
    film: { grain: 0.68, mat: [0.999, 0.003, -0.001, 0.041, 0.941, 0.018, 0.002, 0.069, 0.929] },
  },
  {
    // Fast consumer film (data sheet) with too little light on it, because the lens is fixed at f/10 and 1/100 s:
    // grey-ish blacks, coarse grain, and a one-piece plastic lens that goes soft, dark and fringed in the corners.
    id: 'disposable', cat: 'film', name: 'Disposable', out: 2048, q: 0.86,
    dev: {
      curves: {
        r: [[0, 0.1], [0.07, 0.111], [0.18, 0.15], [0.36, 0.319], [0.56, 0.551], [0.76, 0.751], [0.9, 0.859], [1, 0.925]],
        g: [[0, 0.105], [0.07, 0.112], [0.18, 0.143], [0.36, 0.294], [0.56, 0.528], [0.76, 0.731], [0.9, 0.847], [1, 0.911]],
        b: [[0, 0.112], [0.07, 0.114], [0.18, 0.153], [0.36, 0.291], [0.56, 0.515], [0.76, 0.728], [0.9, 0.845], [1, 0.912]],
      },
      mix: { red: [4, 6, 3], orange: [-4, 14, 7], yellow: [-14, 3, 9], green: [-4, -13, -6], aqua: [10, -2, -5], blue: [-15, -9, 0], purple: [-9, -13, 7], magenta: [5, -8, 9] },
      fx: { vig: -44, vigMid: 42, vigFeather: 70, grain: 40, gsize: 8, ca: 31 },
    },
    film: { grain: 0.8, soft: 0.2, corner: 0.7, mat: [0.964, 0.005, 0.031, 0.025, 1.026, -0.05, 0.013, 0.043, 0.943] },
  },
  {
    // Instant film holds only about 3 to 3.5 stops: detail goes early at both ends, blacks stop at a blue-green grey,
    // whites at cream. Soft, quiet colour, hardly any grain.
    id: 'polaroid', cat: 'film', name: 'Polaroid', out: 1600, q: 0.9, frame: true,
    dev: {
      curves: {
        r: [[0, 0.147], [0.07, 0.149], [0.18, 0.16], [0.36, 0.328], [0.56, 0.592], [0.76, 0.772], [0.9, 0.831], [1, 0.87]],
        g: [[0, 0.182], [0.07, 0.184], [0.18, 0.196], [0.36, 0.321], [0.56, 0.569], [0.76, 0.754], [0.9, 0.812], [1, 0.841]],
        b: [[0, 0.185], [0.07, 0.187], [0.18, 0.199], [0.36, 0.325], [0.56, 0.564], [0.76, 0.733], [0.9, 0.788], [1, 0.807]],
      },
      mix: { red: [-3, 7, -6], orange: [-10, 12, -3], yellow: [-23, 6, 0], green: [-25, -26, -8], aqua: [9, -19, -8], blue: [-25, -14, -10], purple: [-13, -23, 5], magenta: [7, -10, 7] },
      fx: { vig: -22, grain: 8, gsize: 30 },
    },
    film: { soft: 0.26, mat: [0.847, 0.09, 0.064, 0.135, 0.872, -0.007, 0.052, 0.128, 0.82] },
  },
  {
    // Film kept 15 years too long: a stop of speed gone, age fog eats the shadows, the layers no longer match so
    // everything drifts to pink, big grain, fog creeping in from one side.
    id: 'expired', cat: 'film', name: 'Expired', out: 2048, q: 0.88,
    dev: {
      curves: {
        r: [[0, 0.157], [0.07, 0.159], [0.18, 0.182], [0.36, 0.368], [0.56, 0.629], [0.76, 0.832], [0.9, 0.925], [1, 0.973]],
        g: [[0, 0.128], [0.07, 0.13], [0.18, 0.147], [0.36, 0.316], [0.56, 0.597], [0.76, 0.797], [0.9, 0.881], [1, 0.93]],
        b: [[0, 0.134], [0.07, 0.136], [0.18, 0.157], [0.36, 0.319], [0.56, 0.601], [0.76, 0.82], [0.9, 0.9], [1, 0.931]],
      },
      mix: { red: [2, 0, -10], orange: [-5, 5, -3], yellow: [-13, -2, -4], green: [-13, -27, -7], aqua: [9, -16, -5], blue: [-24, -10, -8], purple: [-9, -33, 2], magenta: [7, -13, 9] },
      fx: { vig: -22, grain: 52, gsize: 14 },
    },
    film: { grain: 0.85, soft: 0.1, uneven: [0.26, 0.1, 0.05], mat: [0.806, 0.107, 0.088, 0.083, 0.899, 0.018, 0.058, 0.076, 0.866] },
  },
  {
    // From the maker's data sheet: this film sees blue almost as well as green and red poorly, so skies come out light
    // and red lips dark. A long straight curve with deep blacks, and grain you can see (17 rms).
    id: 'mono', cat: 'film', name: 'Mono 400', out: 2048, q: 0.92,
    dev: {
      curves: { rgb: [[0, 0.064], [0.05, 0.066], [0.1, 0.07], [0.2, 0.105], [0.3, 0.193], [0.42, 0.373], [0.55, 0.604], [0.7, 0.805], [0.85, 0.914], [1, 0.985]] },
      fx: { vig: -12, grain: 48, gsize: 5 },
    },
    film: { mono: [0.2, 0.43, 0.37], grain: 0.75 },
  },
  {
    // The same black and white film shot at four times its speed and developed longer: hard, inky and rough.
    id: 'monopush', cat: 'film', name: 'Mono 1600', near: 'mono', out: 2048, q: 0.92,
    dev: {
      curves: { rgb: [[0, 0.062], [0.05, 0.062], [0.1, 0.063], [0.2, 0.075], [0.3, 0.132], [0.42, 0.329], [0.55, 0.643], [0.7, 0.884], [0.85, 0.977], [1, 1]] },
      fx: { vig: -16, grain: 78, gsize: 12 },
    },
    film: { mono: [0.2, 0.43, 0.37], grain: 0.85 },
  },
]

const byId = new Map(LOOKS.map((l) => [l.id, l])), before = new Map(LOOKS_BEFORE.map((l) => [l.id, l]))
export const lookById = (id) => byId.get(id) || null
// Same choice as the old renderer for an unknown name
export const FALLBACK_LOOK = byId.get('4s')
// The look these edits were made with: what is saved keeps the recipe it was saved with
export const lookOf = (edits) => (edits?.looks === LOOKS_VERSION ? byId : before).get(edits?.preset) || byId.get(edits?.preset) || (edits?.looks === LOOKS_VERSION ? byId : before).get('4s')
