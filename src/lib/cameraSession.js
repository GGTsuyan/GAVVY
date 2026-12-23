// The phone's camera itself: opening it, choosing a lens and sending it settings.
// Only one camera can be on at a time, so there is one stream for the whole app.

// ---------- settings ----------
const sent = new WeakMap()

// applyConstraints replaces everything asked for before, so zoom, focus, exposure and torch are kept together.
// One request at a time per camera. They go in one set: Safari only follows the first set of `advanced`, so with a set
// for each of them the torch (and the zoom) never reached the phone.
export function applyCameraControls(track, patch) {
  if (!track || track.readyState === 'ended') return Promise.resolve()
  let entry = sent.get(track)
  if (!entry) sent.set(track, entry = { settings: {}, pending: Promise.resolve() })
  const job = entry.pending.then(async () => {
    if (track.readyState === 'ended') return
    const settings = { ...entry.settings, ...patch }
    const { exposureCompensation, width, height, ...advanced } = settings
    const constraints = {
      ...track.getConstraints?.(),
      advanced: Object.values(advanced).some((v) => v !== undefined) ? [Object.fromEntries(Object.entries(advanced).filter(([, v]) => v !== undefined))] : [],
    }
    if (exposureCompensation != null) constraints.exposureCompensation = { ideal: exposureCompensation }
    if (width) Object.assign(constraints, { width: { ideal: width }, height: { ideal: height } })
    await track.applyConstraints(constraints)
    entry.settings = settings
  })
  entry.pending = job.catch(() => {})
  return job
}

const LAMP_MS = 450
const lamps = new WeakMap() // what was asked last
// The lamp on or off, and checked: if the camera says it didn't follow, it's asked again for just that
export async function setLamp(track, on) {
  const wrong = () => track.readyState !== 'ended' && track.getSettings?.().torch === !on
  lamps.set(track, on)
  await applyCameraControls(track, { torch: on }).catch(() => {})
  await new Promise((r) => setTimeout(r, LAMP_MS)) // also lets the exposure settle
  if (!wrong() || lamps.get(track) !== on) return // fine, or switched again meanwhile
  await track.applyConstraints({ ...track.getConstraints?.(), advanced: [{ torch: on }] }).catch(() => {})
  if (on) await new Promise((r) => setTimeout(r, LAMP_MS))
}

export const capabilitiesOf = (track) => { try { return track?.getCapabilities?.() || {} } catch { return {} } }
// { min, max, step } of a setting the camera really has, or null
export function rangeOf(track, name) {
  const r = capabilitiesOf(track)[name]
  return Number.isFinite(r?.min) && Number.isFinite(r.max) && r.max > r.min ? r : null
}

// Focusing on a point. Browsers don't list pointsOfInterest as an ability, but a camera that takes it
// also has a focus or exposure mode. iPhones have none of these.
export function canPoint(track) {
  const caps = capabilitiesOf(track)
  if ('pointsOfInterest' in caps) return true
  return Boolean(navigator.mediaDevices?.getSupportedConstraints?.().pointsOfInterest && (caps.focusMode?.length || caps.exposureMode?.length))
}

// ---------- the stream ----------
// Always asked for lying down: some iPhones turn the selfie camera sideways when asked for portrait sizes.
export const SIZES = [[3840, 2160], [2560, 1440], [1920, 1080]]

const live = (s) => Boolean(s?.getVideoTracks().some((t) => t.readyState === 'live'))
let current = null // { stream, key }
let turn = 0
let queue = Promise.resolve()

function drop() {
  current?.stream.getTracks().forEach((t) => t.stop())
  current = null
}
// Turns the camera off, also one that is still opening
export function stopCamera() { turn++; drop() }
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopCamera() })
}

// Opens a camera, or hands back the one that's already on. The newest request wins:
// an older one that finishes late gives its camera back and gets null.
// sound: with the microphone. Both are asked for at once, on iPhones a second request can silence the first.
// Without permission for it (or without a microphone) the camera opens on its own.
export function openCamera({ facing, deviceId = null, size = 0, video = false, sound = false }) {
  const mine = ++turn
  const key = [deviceId || facing, video, sound].join()
  const job = queue.then(async () => {
    if (mine !== turn) return null
    if (current?.key === key && live(current.stream)) return current.stream
    drop()
    const which = deviceId ? { deviceId: { exact: deviceId } } : { facingMode: facing }
    const stream = await ask(which, size, sound).catch((e) => { if (!sound) throw e; return ask(which, size) })
    if (mine !== turn) { stream.getTracks().forEach((t) => t.stop()); return null }
    current = { stream, key }
    // Keep focus, exposure and white balance adjusting on their own where the browser lets us
    const track = stream.getVideoTracks()[0], caps = capabilitiesOf(track)
    const auto = ['focusMode', 'exposureMode', 'whiteBalanceMode'].filter((k) => caps[k]?.includes?.('continuous'))
    if (auto.length) applyCameraControls(track, Object.fromEntries(auto.map((k) => [k, 'continuous']))).catch(() => {})
    return stream
  })
  queue = job.catch(() => {})
  return job
}
async function ask(which, size, sound = false) {
  const get = ([width, height]) => navigator.mediaDevices.getUserMedia({ video: { ...which, width: { ideal: width }, height: { ideal: height }, frameRate: { ideal: 30 } }, audio: sound ? { echoCancellation: false } : false })
  try { return await get(SIZES[size] || SIZES[0]) } catch (e) {
    if (e?.name === 'NotAllowedError' || which.deviceId) throw e
    return get(SIZES[2])
  }
}

// ---------- lenses ----------
// Names are in the phone's language, so what a camera can do counts first and its name second
const ULTRA = /ultra|ультра|сверхшир|超広角|超广角|超廣角|초광각|울트라/i
const MULTI = /dual wide|triple/i // several lenses in one camera
const FRONT = /front|user|face|selfie|frontal|avant|vorder|anterior|前面|前置|フロント|전면|фронт/i
const BACK = /back|rear|environment|trasera|traseira|arrière|rück|posteriore|背面|后置|後置|후면|задн/i
const abilities = (d) => { try { return d.getCapabilities?.() || {} } catch { return {} } }

// wide: a back camera that zooms out below 1x by itself (the phone swaps lenses without a pause)
// ultra: a separate ultra wide camera, for phones without the first kind
export function pickLenses(devices) {
  const backs = devices.filter((d) => d.kind === 'videoinput').map((d) => ({ d, caps: abilities(d) })).filter(({ d, caps }) => {
    if (caps.facingMode?.length) return caps.facingMode.includes('environment')
    return BACK.test(d.label) && !FRONT.test(d.label)
  })
  const reach = (z) => z.max / z.min
  const wide = backs.filter(({ caps }) => caps.zoom?.min > 0 && caps.zoom.min < 0.95).sort((a, b) => reach(b.caps.zoom) - reach(a.caps.zoom))[0]
  // Not every browser tells what a camera can do before it's opened: then go by the name
  const named = backs.find(({ d, caps }) => !caps.zoom && MULTI.test(d.label))
  const ultra = backs.find(({ d }) => ULTRA.test(d.label) && !/dual|triple/i.test(d.label))
  return { wide: (wide || named)?.d.deviceId || null, ultra: ultra?.d.deviceId || null }
}
// Only complete once the camera has been allowed
export const findLenses = async () => pickLenses(await navigator.mediaDevices.enumerateDevices?.().catch(() => []) || [])
