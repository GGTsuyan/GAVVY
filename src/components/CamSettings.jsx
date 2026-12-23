// ISO, shutter speed and white balance by hand, for Gavvy Cam. What they do: lib/cameraManual.js
import { useState } from 'react'
import { Slider } from './editor/Slider'
import { ISO_BASE, WB_BASE, WB_MAX, WB_MIN, WB_STEP, isAuto, timeLabel } from '../lib/cameraManual'

const near = (list, v) => list.reduce((best, x, i) => (Math.abs(Math.log(x / v)) < Math.abs(Math.log(list[best] / v)) ? i : best), 0)
const TEMPERATURE = 'linear-gradient(90deg, #4E8FE0, #A9C4E6 32%, #F1ECE6 50%, #F0B064 74%, #E07A1E)'

const isoText = (m) => (m.iso === null ? 'Auto' : `${m.iso}`)
const timeText = (m) => (m.time === null ? 'Auto' : timeLabel(m.time))
const wbText = (m) => (m.wb === null ? 'Auto' : `${m.wb}K`)
// "ISO 800 · 1/4 · 3200K", or nothing while all three are on auto
export const manualText = (m) => (isAuto(m) ? '' : [m.iso && `ISO ${m.iso}`, m.time && timeText(m), m.wb && wbText(m)].filter(Boolean).join(' · '))

// now: what the camera says about them (getState().manual)
export function CamSettings({ now, value, onChange, video }) {
  const [tab, setTab] = useState('iso')
  const put = (key, v) => onChange((m) => ({ ...m, [key]: v })) // sliders keep the first function they get, so it can't rely on `value`
  const { isos, times } = now
  const slider = tab === 'iso'
    ? <Slider key="iso" label="Brighter, with more grain" min={0} max={isos.length - 1} def={near(isos, ISO_BASE)} value={near(isos, value.iso ?? ISO_BASE)} name="ISO" auto={value.iso === null} format={(i) => `${isos[i]}`} onChange={(i) => put('iso', isos[i])} onEnd={() => {}} />
    : tab === 'wb'
      ? <Slider key="wb" label="Cooler to warmer" min={WB_MIN} max={WB_MAX} step={WB_STEP} def={WB_BASE} value={value.wb ?? WB_BASE} name="White balance" auto={value.wb === null} format={(k) => `${k} K`} track={TEMPERATURE} onChange={(k) => put('wb', k)} onEnd={() => {}} />
      : times.length > 1
        ? <Slider key="time" label="Slower blurs what moves" min={0} max={times.length - 1} def={0} value={value.time === null ? 0 : near(times, value.time)} name="Shutter speed" auto={value.time === null} format={(i) => timeLabel(times[i])} onChange={(i) => put('time', times[i])} onEnd={() => {}} />
        : null
  return (
    <div className="rc-drawer rc-manual">
      <div className="rc-dials" role="tablist" aria-label="Camera settings">
        {[['iso', 'ISO', isoText], ['time', 'Shutter', timeText], ['wb', 'WB', wbText]].map(([id, name, text]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} className={`${tab === id ? 'on' : ''} ${value[id] === null ? '' : 'set'}`} onClick={() => setTab(id)} aria-label={`${name}, ${text(value)}`}>
            <small>{name}</small><b>{id === 'time' && !slider && tab === 'time' ? '–' : text(value)}</b>
          </button>
        ))}
      </div>
      <div className="rc-dial-row">
        {slider || <p className="rc-dial-none">{video ? 'Shutter speed is for photos.' : 'This phone can’t change it.'}</p>}
        {slider && <button type="button" className={`rc-auto ${value[tab] === null ? 'on' : ''}`} aria-pressed={value[tab] === null} onClick={() => put(tab, value[tab] === null ? { iso: ISO_BASE, wb: WB_BASE, time: times[0] }[tab] : null)}>Auto</button>}
      </div>
    </div>
  )
}
