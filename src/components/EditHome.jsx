// The sheet behind "Edit Home": show, hide and move its sections. Changes show on Home right away.
import { useEffect, useRef } from 'react'
import { DEFAULT_LAYOUT, SECTIONS, isDefault, moveSection, toggleSection } from '../lib/homeLayout'
import { Check, Icon, Sheet } from './ui'

const infoOf = (id) => SECTIONS.find((s) => s.id === id)

export default function EditHome({ layout, onChange, onClose }) {
  const rows = useRef(null)
  const moved = useRef(null)
  // A row that moves loses the focus; give it back, so it can be moved again from a keyboard or with VoiceOver
  useEffect(() => {
    if (!moved.current) return
    const { id, by } = moved.current
    moved.current = null
    const [up, down] = rows.current.querySelectorAll(`[data-section="${id}"] .icon-btn`)
    const [want, other] = by < 0 ? [up, down] : [down, up]
    ;(want.disabled ? other : want).focus({ preventScroll: true })
  }, [layout])
  const move = (id, by) => { moved.current = { id, by }; onChange(moveSection(layout, id, by)) }
  return (
    <Sheet title="Edit Home" onClose={onClose}>
      <p className="small muted home-edit-hint">Choose what you see and in what order. Only for this phone.</p>
      <div className="rows home-edit" ref={rows}>
        {layout.order.map((id, i) => {
          const { name, hint } = infoOf(id), on = !layout.hidden.includes(id)
          return (
            <div key={id} data-section={id} className={`rowi ${on ? '' : 'off'}`}>
              <Check on={on} onClick={() => onChange(toggleSection(layout, id))} label={`Show ${name}`} />
              <div className="grow"><span className="t">{name}</span>{hint && <span className="s">{hint}</span>}</div>
              <button type="button" className="icon-btn" onClick={() => move(id, -1)} disabled={i === 0} aria-label={`Move ${name} up`}><Icon name="up" /></button>
              <button type="button" className="icon-btn" onClick={() => move(id, 1)} disabled={i === layout.order.length - 1} aria-label={`Move ${name} down`}><Icon name="down" /></button>
            </div>
          )
        })}
      </div>
      <button type="button" className="btn ghost block home-edit-reset" onClick={() => onChange(DEFAULT_LAYOUT)} disabled={isDefault(layout)}><Icon name="reset" />Reset</button>
    </Sheet>
  )
}
