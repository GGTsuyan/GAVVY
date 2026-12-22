// The frame around an editor: top bar, the picture, the row of tools and the panel of the open tool,
// with undo, saving and leaving. It knows nothing about photos.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Icon, useFullLayer, useToast } from '../ui'

const useHistory = (history, pick) => useSyncExternalStore(history.subscribe, () => pick(history))

// tools: [{ id, label, icon, panel, changed(), canReset(), reset() }]
// onSave(): saves what's in the history; throws when that didn't work
export function EditorShell({ label, history, ready, tools, tool, onTool, compare, onCompare, onSave, onClose, onHome, children }) {
  const root = useRef(null), dock = useRef(null), panel = useRef(null)
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState(null) // where to go after "Save your edit?"
  const saving = useRef(false), then = useRef(null)
  const canUndo = useHistory(history, (h) => h.canUndo()), canRedo = useHistory(history, (h) => h.canRedo())
  const changed = useHistory(history, () => tools.filter((t) => t.changed()).map((t) => t.id).join())
  const open = tools.find((t) => t.id === tool)
  const canReset = useHistory(history, () => Boolean(open?.canReset()))

  const save = async (go) => {
    then.current = go
    if (saving.current) return
    history.end()
    if (!history.changed()) { go(); return }
    saving.current = true
    setBusy(true)
    try {
      await onSave()
      then.current()
    } catch (e) {
      toast(`Couldn't save the edit: ${e?.message || e}`, 'err')
      setAsking(null)
    } finally {
      saving.current = false
      setBusy(false)
    }
  }
  // Leaving while it saves waits for the save, so a failed one still leaves the edit on screen
  const leave = (go) => {
    if (saving.current) then.current = go
    else if (history.changed()) setAsking(() => go)
    else go()
  }
  useFullLayer(root, () => leave(onClose))

  useEffect(() => {
    const onKey = (e) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || saving.current || e.target.closest?.('input:not([type=range]), textarea') || root.current.querySelector('[role=dialog]')) return
      const k = e.key.toLowerCase()
      if (k !== 'z' && k !== 'y') return
      e.preventDefault()
      if (k === 'y' || e.shiftKey) history.redo(); else history.undo()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [history])

  useEffect(() => {
    if (panel.current) panel.current.scrollTop = 0
    const smooth = !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const row = dock.current, button = row.querySelector('[aria-expanded=true]')
    if (button && row.scrollWidth > row.clientWidth) row.scrollTo({ left: button.offsetLeft - (row.clientWidth - button.offsetWidth) / 2, behavior: smooth ? 'smooth' : 'auto' })
  }, [tool])

  return (
    <div className={`rc ed ${open ? '' : 'closed'}`} ref={root} role="dialog" aria-modal="true" aria-label={label} aria-busy={busy} tabIndex={-1} data-no-pull data-no-swipe>
      <div className="ed-top">
        <button type="button" className="icon-btn" onClick={() => leave(onClose)} aria-label="Close"><Icon name="x" /></button>
        <span className="ed-top-mid">
          <button type="button" className="icon-btn" onClick={history.undo} disabled={!canUndo || busy} aria-label="Undo"><Icon name="undo" /></button>
          <button type="button" className="icon-btn" onClick={history.redo} disabled={!canRedo || busy} aria-label="Redo"><Icon name="redo" /></button>
          <button type="button" className={`icon-btn ${compare ? 'on' : ''}`} onClick={() => onCompare(!compare)} aria-pressed={compare} aria-label="Show the original"><Icon name="compare" /></button>
        </span>
        <button type="button" className="icon-btn" onClick={() => leave(onHome)} aria-label="Home"><Icon name="home" /></button>
        <button type="button" className="ed-save" onClick={() => save(onClose)} disabled={busy || !ready}>{busy ? 'Saving…' : 'Save'}</button>
      </div>
      <div className="ed-stage-area" inert={busy}>{children}</div>
      <div className="ed-side" inert={busy || !ready}>
        <div className="ed-dock">
          <div className="ed-tools" ref={dock} role="group" aria-label="Tools">
            {tools.map((t) => (
              <button key={t.id} type="button" className={t.id === tool ? 'on' : ''} aria-expanded={t.id === tool} aria-controls="ed-panel" onClick={() => { history.end(); onTool(t.id === tool ? null : t.id) }}
                aria-label={changed.split(',').includes(t.id) ? `${t.label}, changed` : t.label}>
                <Icon name={t.icon} /><span>{t.label}</span>{changed.split(',').includes(t.id) && <i />}
              </button>
            ))}
          </div>
          <button type="button" className="ed-reset" onClick={() => open.reset()} disabled={!canReset} aria-label={open ? `Reset ${open.label}` : 'Reset'}><Icon name="reset" /><span>Reset</span></button>
        </div>
        {open && <div className="ed-panel" id="ed-panel" key={open.id} ref={panel} role="region" aria-label={open.label}>{open.panel()}</div>}
      </div>
      {asking && <AskSave busy={busy} onKeep={() => setAsking(null)} onDiscard={asking} onSave={() => save(asking)} />}
    </div>
  )
}

function AskSave({ busy, onKeep, onDiscard, onSave }) {
  const root = useRef(null)
  const keep = () => { if (!busy) onKeep() }
  useFullLayer(root, keep)
  return (
    <div className="rc-ask" ref={root} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="ed-ask-title" onClick={(e) => { if (e.target === e.currentTarget) keep() }}>
      <div className="rc-ask-card">
        <h3 id="ed-ask-title">Save your edit?</h3>
        <p>Your changes aren’t saved yet.</p>
        <div className="rc-ask-row">
          <button type="button" className="btn ghost sm" onClick={keep} disabled={busy}>Keep editing</button>
          <button type="button" className="btn danger sm" onClick={onDiscard} disabled={busy}>Discard</button>
          <button type="button" className="btn sm" onClick={onSave} disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </div>
    </div>
  )
}

// A row of words to switch between. items: [{ id, label, dot, mark }]
export function Tabs({ label, items, value, onChange }) {
  return (
    <div className="ed-tabs" role="group" aria-label={label}>
      {items.map((t) => (
        <button key={t.id} type="button" className={t.id === value ? 'on' : ''} aria-pressed={t.id === value} onClick={() => onChange(t.id)} style={t.color && { '--tab': t.color }}>{t.label}</button>
      ))}
    </div>
  )
}
