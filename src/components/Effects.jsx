// Gavvy Cam effects (Light Leak, Glow, Soft Light, 180°): the picker cards and their sliders.
// Used on the live camera (✦ panel) and in the editor's Adjust tab.
import { Icon } from './ui'
import { EFFECTS, effectById, fxVal } from '../lib/retro'

export function FxCards({ fx, onPick, onEdit }) {
  return (
    <div className="fx-cards" role="listbox" aria-label="Effects">
      <button type="button" role="option" aria-selected={!fx} className={`fx-card clear ${!fx ? 'on' : ''}`} onClick={() => onPick(null)}>
        <span className="fx-art"><i className="fx-none" /></span>
        <span className="fx-name">Clear</span>
      </button>
      {EFFECTS.map((x) => {
        const on = fx?.id === x.id
        return (
          <button
            key={x.id}
            type="button"
            role="option"
            aria-selected={on}
            className={`fx-card ${on ? 'on' : ''}`}
            onClick={() => (on ? onEdit?.() : onPick({ id: x.id }))}
            aria-label={on && onEdit ? `Edit ${x.name}` : x.name}
          >
            <span className="fx-art"><i className={`fx-ball ${x.id}`} />{on && onEdit && <span className="fx-edit"><Icon name="edit" />Edit</span>}</span>
            <span className="fx-name">{x.name}</span>
          </button>
        )
      })}
    </div>
  )
}

export function FxSliders({ fx, onChange }) {
  const e = effectById(fx?.id)
  if (!e) return null
  return (
    <div className="fx-sliders">
      {e.params.map((p) => {
        const v = fxVal(fx, p.k)
        return (
          <label key={p.k} className="fx-slider">
            <span>{p.label}</span>
            <input type="range" min="0" max="100" step="1" value={v} onChange={(ev) => onChange({ ...fx, [p.k]: Number(ev.target.value) })} onDoubleClick={() => onChange({ ...fx, [p.k]: p.d })} aria-label={`${e.name} ${p.label}`} />
            <b>{v}</b>
          </label>
        )
      })}
    </div>
  )
}

// ✕ puts the settings back, ✓ keeps them
export function FxEdit({ fx, onChange, onCancel, onDone }) {
  return (
    <div className="fx-edit-sheet">
      <div className="fx-edit-head">
        <button type="button" className="fx-circle" onClick={onCancel} aria-label="Cancel"><Icon name="x" /></button>
        <span>Edit {effectById(fx?.id)?.name}</span>
        <button type="button" className="fx-circle" onClick={onDone} aria-label="Done"><Icon name="check" /></button>
      </div>
      <FxSliders fx={fx} onChange={onChange} />
    </div>
  )
}
