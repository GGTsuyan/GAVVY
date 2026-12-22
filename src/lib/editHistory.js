// Undo and redo for an editor, kept outside React: a slider can change the picture many times a second
// and only the parts of the screen that show that value have to follow. Works for any plain data.
// States are never changed in place; set() takes a new one.
const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b)

export function createHistory(first, max = 100) {
  let steps = [first], at = 0, drag = null
  const listeners = new Set()
  const tell = () => { for (const f of [...listeners]) f() }

  // The finger is up: the whole drag stays as one step, or none when it ended where it began
  function end() {
    if (drag === null) return
    drag = null
    if (at > 0 && same(steps[at], steps[at - 1])) { steps = steps.slice(0, at); at-- }
    tell()
  }
  function go(by) {
    end()
    if (at + by < 0 || at + by >= steps.length) return
    at += by
    tell()
  }
  return {
    first,
    get: () => steps[at],
    // key: changes with the same key belong together (one drag) until end()
    set(state, key = null) {
      if (key !== null && key === drag) steps[at] = state
      else {
        end()
        if (same(state, steps[at])) return
        steps = [...steps.slice(0, at + 1), state].slice(-max)
        at = steps.length - 1
        drag = key
      }
      tell()
    },
    end,
    undo: () => go(-1),
    redo: () => go(1),
    canUndo: () => at > 0,
    canRedo: () => at < steps.length - 1,
    dragging: () => drag !== null,
    changed: () => !same(steps[at], first),
    subscribe(f) { listeners.add(f); return () => listeners.delete(f) },
  }
}
