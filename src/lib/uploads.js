// Sends the photos waiting on this phone, one by one. One the server refuses never holds up the rest.
export const FIRST_RETRY = 2000
export const MAX_RETRY = 60000
export const REFUSED_RETRY = 36e5 // refused photos are tried again hourly, when back online and at the next launch

// Supabase often answers HTTP 400 with the real code in the body, so look at both
const codes = (e) => [e?.status, e?.statusCode].map(Number).filter((n) => n >= 100 && n < 600)
const words = (e) => `${e?.message || ''} ${e?.code || ''}`

// It got there on an earlier try
export const isStored = (e) => codes(e).includes(409) || /already ?exists|duplicate/i.test(words(e))

// About this one photo, not the signal, the server or the sign-in (an expired one can say 403 too)
export const isRefusal = (e) => {
  const cs = codes(e)
  return cs.length > 0 && cs.every((n) => n >= 400 && n < 500 && ![401, 408, 429].includes(n)) && !/jwt|jws|"exp"/i.test(words(e))
}

export const refusedWhy = (e, thing = 'picture') => {
  const is = (n) => codes(e).includes(n)
  return is(413) || /too large|maximum allowed size/i.test(words(e)) ? 'it’s too big'
    : is(415) || /mime/i.test(words(e)) ? `this type of ${thing} isn’t allowed`
      : is(403) ? 'the server didn’t allow it' : 'the server didn’t accept it'
}
export const refusedMessage = (e) => `A photo couldn’t be sent: ${refusedWhy(e)}. It’s still on this phone`

// list() gives the waiting { path, blob, thumb }, put(path, blob) sends one file, remove(path) takes a photo off the list.
// Nothing here throws.
export function createUploads({ list, put, remove, thumbOf, now = () => Date.now(), setTimer = (fn, ms) => setTimeout(fn, ms), clearTimer = (t) => clearTimeout(t) }) {
  const refused = new Map() // path -> when to try it again
  const told = new Set()
  const gone = new Set() // deleted, maybe while a pass was running
  const messages = [] // not shown yet
  let listener = null
  let running = false
  let sending = null // path being sent now
  let again = false
  let wait = FIRST_RETRY
  let timer = null

  const tell = () => { if (listener) for (const m of messages.splice(0)) listener(m) }

  const send = async (r) => {
    sending = r.path
    try {
      if (r.thumb) await put(thumbOf(r.path), r.thumb)
    } catch (e) {
      if (!isRefusal(e)) throw e // without a preview the app shows the full photo
    }
    await put(r.path, r.blob)
  }

  const pass = async () => {
    let stuck = null
    for (const r of (await list()) || []) {
      if (gone.has(r.path) || refused.get(r.path) > now()) continue
      try {
        await send(r).finally(() => { sending = null })
      } catch (e) {
        if (!isRefusal(e)) throw e
        if (gone.has(r.path)) continue
        refused.set(r.path, now() + REFUSED_RETRY)
        if (!told.has(r.path)) { told.add(r.path); messages.push(refusedMessage(e)); tell() }
        continue
      }
      refused.delete(r.path)
      await remove(r.path).catch((e) => { stuck = e }) // sent, but still on the list
    }
    if (stuck) throw stuck
  }

  const run = async () => {
    if (running) { again = true; return }
    running = true
    clearTimer(timer)
    try {
      do { again = false; await pass() } while (again)
      wait = FIRST_RETRY
      if (refused.size) timer = setTimer(run, Math.max(0, Math.min(...refused.values()) - now()))
    } catch {
      // no signal or a hiccup: try again a bit later
      timer = setTimer(run, wait)
      wait = Math.min(wait * 2, MAX_RETRY)
    } finally {
      running = false
    }
  }

  return {
    run,
    // back online: try everything now, refused ones too
    retryAll: () => { wait = FIRST_RETRY; refused.clear(); return run() },
    isSending: (path) => sending === path,
    forget: (path) => { gone.add(path); refused.delete(path) },
    // fn(msg) once per refused photo. Earlier messages follow a moment later, when the toasts are ready too
    onRefused: (fn) => {
      listener = fn
      Promise.resolve().then(tell)
      return () => { if (listener === fn) listener = null }
    },
  }
}
