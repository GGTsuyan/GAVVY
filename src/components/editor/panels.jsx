// The panels of the editor's tools. They only read and change the settings in the history,
// so they work for anything that has the same settings.
import { useState } from 'react'
import { Icon } from '../ui'
import { FxCards } from '../Effects'
import { effectById, fxOf, fxVal, makeLeak, withFx } from '../../lib/develop/fx'
import { mirror, setShape, shapeOf, turn, upright } from '../../lib/develop/crop'
import { lookById } from '../../lib/develop/looks'
import { BANDS, CHANNELS, ZONES, controlOf, get, resetGroup, set } from '../../lib/develop/model'
import { Tabs } from './EditorShell'
import { CurveEditor } from './CurveEditor'
import { Slider, signed } from './Slider'
import { Wheel } from './Wheel'
import { change, useEdits } from './useEdits'

// ---------- one setting ----------
const lookHas = (e, key) => e.strength !== 0 && get(lookById(e.preset)?.dev, key) !== controlOf(key).default
const inUse = (e, keys) => keys.some((k) => get(e.dev, k) !== controlOf(k).default || lookHas(e, k))
// Settings that say how an effect looks do nothing until there is some of that effect
const TINTS = ZONES.flatMap((z) => [`grade.${z}.s`, `grade.${z}.l`])
const NEEDS = {
  'fx.vigMid': ['fx.vig'], 'fx.vigFeather': ['fx.vig'], 'fx.gsize': ['fx.grain'], 'fx.grough': ['fx.grain'], 'fx.bloomSize': ['fx.bloom'],
  'detail.radius': ['detail.sharp'], 'detail.detail': ['detail.sharp'], 'detail.mask': ['detail.sharp'], 'grade.blend': TINTS, 'grade.bal': TINTS,
}
const LOOKS = {
  'light.exp': { format: (v) => signed(v.toFixed(2)) },
  'color.temp': { track: 'linear-gradient(90deg, #3F74D6, #8D8885 50%, #E3A033)' },
  'color.tint': { track: 'linear-gradient(90deg, #45A650, #8D8885 50%, #C04BB4)' },
  'color.vib': { track: 'linear-gradient(90deg, #77716F, #8C6B6B 45%, #6C8B62 60%, #4F78B8 80%, #B04FA0)' },
  'color.sat': { track: 'linear-gradient(90deg, #77716F, #A4483F 40%, #B99A35 55%, #3E9A56 70%, #3C67CF 85%, #B83DB0)' },
  'geo.str': { format: (v) => `${signed(v.toFixed(1))}°`, gain: 0.35 },
  // Below 100 the edge of the photo would show
  'geo.scale': { min: 100, format: (v) => `${v}%` },
  'detail.radius': { format: (v) => v.toFixed(1) },
}

export function Control({ history, k, label, track }) {
  const ctl = controlOf(k), look = LOOKS[k] || {}, needs = NEEDS[k]
  const value = useEdits(history, (e) => get(e.dev, k))
  const idle = useEdits(history, (e) => Boolean(needs) && !inUse(e, needs))
  return (
    <Slider label={label || ctl.label} value={value} min={look.min ?? ctl.min} max={ctl.max} step={ctl.step} def={ctl.default} format={look.format} gain={look.gain} track={track || look.track} disabled={idle}
      onChange={(v, key) => change(history, (e) => ({ ...e, dev: set(e.dev, k, v) }), key)} onEnd={history.end} />
  )
}
export const Controls = ({ history, keys }) => <div className="ed-list">{keys.map((k) => <Control key={k} history={history} k={k} />)}</div>

// ---------- colour mix ----------
const DOTS = { red: '#E0322F', orange: '#EE8A2B', yellow: '#EBD13C', green: '#41B24C', aqua: '#36C2C2', blue: '#3B68E0', purple: '#8445DE', magenta: '#DC3FC4' }
export function ColorMix({ history }) {
  const [band, setBand] = useState('red')
  const changed = useEdits(history, (e) => Object.keys(e.dev.mix || {}).join())
  const i = BANDS.indexOf(band), c = DOTS[band]
  const tracks = { hue: `linear-gradient(90deg, ${DOTS[BANDS[(i + 7) % 8]]}, ${c} 50%, ${DOTS[BANDS[(i + 1) % 8]]})`, sat: `linear-gradient(90deg, #6E6866, ${c})`, lum: `linear-gradient(90deg, #171212, ${c} 50%, #FFF8F2)` }
  return (
    <>
      <div className="ed-dots" role="group" aria-label="Color">
        {BANDS.map((b) => (
          <button key={b} type="button" className={`${b === band ? 'on' : ''} ${changed.split(',').includes(b) ? 'changed' : ''}`} style={{ '--c': DOTS[b] }} aria-pressed={b === band} aria-label={changed.split(',').includes(b) ? `${b}, changed` : b} onClick={() => setBand(b)}><i /></button>
        ))}
      </div>
      <div className="ed-list">
        {['hue', 'sat', 'lum'].map((x) => <Control key={band + x} history={history} k={`mix.${band}.${x}`} track={tracks[x]} />)}
      </div>
    </>
  )
}

// ---------- colour grading ----------
const ZONE_TABS = [{ id: 'sh', label: 'Shadows' }, { id: 'mid', label: 'Midtones' }, { id: 'hi', label: 'Highlights' }, { id: 'glob', label: 'Global' }]
export function Grading({ history }) {
  const [zone, setZone] = useState('sh')
  const h = useEdits(history, (e) => get(e.dev, `grade.${zone}.h`)), s = useEdits(history, (e) => get(e.dev, `grade.${zone}.s`))
  return (
    <>
      <Tabs label="Tones" items={ZONE_TABS} value={zone} onChange={setZone} />
      <div className="ed-grade">
        <Wheel key={zone} label={ZONE_TABS.find((z) => z.id === zone).label} h={h} s={s} onEnd={history.end}
          onChange={(h2, s2, key) => change(history, (e) => ({ ...e, dev: set(set(e.dev, `grade.${zone}.h`, h2), `grade.${zone}.s`, s2) }), key)} />
        <div className="ed-list">
          <Control key={zone} history={history} k={`grade.${zone}.l`} label="Luminance" />
          <Control history={history} k="grade.blend" />
          <Control history={history} k="grade.bal" />
        </div>
      </div>
    </>
  )
}

// ---------- effects ----------
const FX_TABS = [
  { id: 'main', label: 'Presence', keys: ['fx.tex', 'fx.cla', 'fx.deh', 'fx.fade', 'fx.ca'] },
  { id: 'glow', label: 'Bloom', keys: ['fx.bloom', 'fx.bloomSize', 'fx.hal'] },
  { id: 'grain', label: 'Grain', keys: ['fx.grain', 'fx.gsize', 'fx.grough'] },
  { id: 'vig', label: 'Vignette', keys: ['fx.vig', 'fx.vigMid', 'fx.vigFeather'] },
  { id: 'extra', label: 'Extras' },
]
export function Effects({ history, only }) {
  const [tab, setTab] = useState(only || 'main')
  return (
    <>
      {!only && <Tabs label="Effects" items={FX_TABS} value={tab} onChange={setTab} />}
      {tab === 'extra' ? <Extras history={history} /> : <Controls key={tab} history={history} keys={FX_TABS.find((t) => t.id === tab).keys} />}
    </>
  )
}
function Extras({ history }) {
  const fx = JSON.parse(useEdits(history, (e) => JSON.stringify(fxOf(e))))
  const stamp = useEdits(history, (e) => Boolean(e.stamp))
  return (
    <>
      <FxCards fx={fx} onPick={(v) => change(history, (e) => withFx(e, v))} />
      <div className="ed-list">
        {effectById(fx?.id)?.params.map((p) => (
          <Slider key={fx.id + p.k} label={p.label} value={fxVal(fx, p.k)} min={0} max={100} def={p.d}
            onChange={(v, key) => change(history, (e) => ({ ...e, fx: { ...fxOf(e), [p.k]: v } }), key)} onEnd={history.end} />
        ))}
      </div>
      <div className="ed-actions">
        <button type="button" aria-pressed={stamp} className={stamp ? 'on' : ''} onClick={() => change(history, (e) => ({ ...e, stamp: !e.stamp }))}><Icon name="cal" />Date stamp</button>
        {fx?.id === 'leak' && <button type="button" onClick={() => change(history, (e) => ({ ...e, leak: makeLeak() }))}><Icon name="shuffle" />New leak</button>}
      </div>
    </>
  )
}

// ---------- curves ----------
const CURVE_TABS = [{ id: 'rgb', label: 'RGB' }, { id: 'r', label: 'Red', color: '#FF5B54' }, { id: 'g', label: 'Green', color: '#58C466' }, { id: 'b', label: 'Blue', color: '#6A93FF' }]
export function Curves({ history }) {
  const [ch, setCh] = useState('rgb')
  const points = JSON.parse(useEdits(history, (e) => JSON.stringify(get(e.dev, `curves.${ch}`))))
  const tab = CURVE_TABS[CHANNELS.indexOf(ch)]
  return (
    <CurveEditor key={ch} label={tab.label} color={tab.color} points={points} onEnd={history.end} onChange={(p, key) => change(history, (e) => ({ ...e, dev: set(e.dev, `curves.${ch}`, p) }), key)}>
      <Tabs label="Channel" items={CURVE_TABS} value={ch} onChange={setCh} />
    </CurveEditor>
  )
}

// ---------- geometry and crop ----------
function Turns({ history }) {
  return (
    <div className="ed-actions">
      <button type="button" onClick={() => change(history, turn)}><Icon name="rotate" />Rotate</button>
      <button type="button" onClick={() => change(history, mirror)}><Icon name="mirror" />Flip</button>
    </div>
  )
}
export const GEO_KEYS = ['geo.v', 'geo.h', 'geo.str', 'geo.aspect', 'geo.scale', 'geo.x', 'geo.y']
export const Geometry = ({ history }) => <><Controls history={history} keys={GEO_KEYS} /><Turns history={history} /></>

const SHAPES = [['orig', 'Original'], ['free', 'Free'], ['1:1'], ['4:5'], ['5:4'], ['3:4'], ['4:3'], ['9:16'], ['16:9']]
export const shapeName = (id) => SHAPES.find((s) => s[0] === id)?.[1] || id
// size: { width, height } of the photo itself. only: the shapes a phone without WebGL 2 can do.
export function Crop({ history, size, basic }) {
  const shape = useEdits(history, shapeOf)
  const pick = (id) => change(history, (e) => {
    if (!basic) return setShape(e, id, size.width, size.height)
    return { ...e, ratio: { '1:1': '1:1', '3:4': '4:3', '9:16': '16:9' }[id], dev: resetGroup(e.dev, 'crop') }
  })
  return (
    <>
      <div className="ed-shapes" role="group" aria-label="Shape">
        {SHAPES.filter(([id]) => !basic || ['1:1', '3:4', '9:16'].includes(id)).map(([id]) => {
          const [w, h] = id.includes(':') ? id.split(':').map(Number) : id === 'orig' ? [size.width, size.height] : [1, 1]
          const k = 18 / Math.max(w, h)
          return <button key={id} type="button" className={id === shape ? 'on' : ''} aria-pressed={id === shape} onClick={() => pick(id)}><i className={id === 'free' ? 'free' : ''} style={{ width: w * k, height: h * k }} />{shapeName(id)}</button>
        })}
      </div>
      {!basic && <><div className="ed-list"><Control history={history} k="geo.str" /></div><Turns history={history} /></>}
    </>
  )
}

// ---------- which tools there are, and what "reset" means for each ----------
const many = (e, keys) => ({ ...e, dev: keys.reduce((d, k) => set(d, k, controlOf(k).default), e.dev) })
const FRAMING = ['geo.rot', 'geo.flip', 'geo.str']
const used = (e, keys) => keys.some((k) => get(e.dev, k) !== controlOf(k).default)
const group = (id, label, icon, panel) => ({ id, label, icon, panel, changed: (e) => Boolean(e.dev[id]), reset: (e) => ({ ...e, dev: resetGroup(e.dev, id) }) })
const listed = (id, label, icon, keys) => group(id, label, icon, (o) => <Controls history={o.history} keys={keys} />)

export const DEVELOP_TOOLS = [
  listed('light', 'Light', 'leak', ['light.exp', 'light.con', 'light.hi', 'light.sh', 'light.wh', 'light.bl']),
  listed('color', 'Color', 'drop', ['color.temp', 'color.tint', 'color.vib', 'color.sat']),
  group('mix', 'Color Mix', 'palette', (o) => <ColorMix {...o} />),
  group('grade', 'Grading', 'circles', (o) => <Grading {...o} />),
  { ...group('fx', 'Effects', 'spark', (o) => <Effects {...o} />), changed: (e) => Boolean(e.dev.fx || e.fx || e.stamp), reset: (e) => ({ ...withFx(e, null), stamp: false, dev: resetGroup(e.dev, 'fx') }) },
  listed('detail', 'Detail', 'detail', ['detail.sharp', 'detail.radius', 'detail.detail', 'detail.mask', 'detail.nr', 'detail.cnr']),
  listed('optics', 'Optics', 'lens', ['optics.dist', 'optics.ca', 'optics.vig']),
  { ...group('geo', 'Geometry', 'perspective', (o) => <Geometry {...o} />), changed: (e) => used(e, GEO_KEYS.filter((k) => k !== 'geo.str')), canReset: (e) => Boolean(e.dev.geo), reset: (e) => { const u = upright(e); return { ...u, dev: resetGroup(u.dev, 'geo') } } },
  group('curves', 'Curves', 'curve', (o) => <Curves {...o} />),
  { ...group('crop', 'Crop', 'crop', (o) => <Crop {...o} />), changed: (e) => Boolean(e.dev.crop) || used(e, FRAMING), reset: (e) => { const u = many(upright(e), FRAMING); return { ...u, dev: resetGroup(u.dev, 'crop') } } },
]
// What a phone without WebGL 2 can still do
export const BASIC_TOOLS = [
  listed('light', 'Light', 'leak', ['light.exp']),
  listed('color', 'Color', 'drop', ['color.temp']),
  { ...DEVELOP_TOOLS.find((t) => t.id === 'fx'), panel: (o) => <Effects {...o} only="extra" /> },
  { ...DEVELOP_TOOLS.find((t) => t.id === 'crop'), panel: (o) => <Crop {...o} basic /> },
]
