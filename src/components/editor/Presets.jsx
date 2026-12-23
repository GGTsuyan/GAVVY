// The Presets panel: the camera and film looks shown on this very photo, your own presets,
// how strong they are, and copying edits from one photo to another.
import { useEffect, useReducer, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icon, useFullLayer, useToast } from '../ui'
import { useStore } from '../../lib/store'
import { PRESET_KIND, applyCopied, copiedEdits, copyEdits, presetData, presetName, weaker } from '../../lib/campresets'
import { get, hashOf } from '../../lib/develop/model'
import { LOOKS_VERSION } from '../../lib/develop/looks'
import { CATS, NO_FILTER_ID, PRESETS, defaultEdits, renderThumb } from '../../lib/retro'
import { Tabs } from './EditorShell'
import { Slider } from './Slider'
import { change, editable, useEdits } from './useEdits'

const VINTAGE = ['polaroid', 'disposable', 'expired', 'flip', 'vga', 'mono']
const named = (id) => CATS.find((c) => c.id === id)
const TABS = [named('all'), named('film'), { id: 'vintage', name: 'Vintage' }, named('digicam'), named('phone'), { id: 'mine', name: 'Mine' }].map((c) => ({ id: c.id, label: c.name }))
const inTab = (tab, p) => p.id === NO_FILTER_ID || tab === 'all' || (tab === 'vintage' ? VINTAGE.includes(p.id) : p.cat === tab)
const THUMB = 144
const A_FRAME = 2 // thumbnails made per screen refresh, so nothing stutters

// ---------- thumbnails ----------
const made = new WeakMap() // photo -> { small copy, finished thumbnails }
// list: [{ id, edits }]. Gives a function id -> image address, filled in as they get ready.
function useThumbs(history, src, list) {
  const [, again] = useReducer((n) => n + 1, 0)
  const way = useEdits(history, (e) => `${get(e.dev, 'geo.rot')}|${get(e.dev, 'geo.flip')}`)
  if (!made.has(src)) made.set(src, { small: null, done: new Map() })
  const { done } = made.get(src)
  const keyOf = (p) => `${p.id}|${way}|${hashOf(p.edits)}`
  const todo = list.map(keyOf).join()
  useEffect(() => {
    const keep = made.get(src)
    if (!keep.small) {
      const k = Math.min(1, THUMB * 2 / Math.min(src.width, src.height)), c = keep.small = document.createElement('canvas')
      c.width = Math.round(src.width * k)
      c.height = Math.round(src.height * k)
      const ctx = c.getContext('2d')
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(src, 0, 0, c.width, c.height)
    }
    const [rot, flip] = way.split('|')
    const left = list.filter((p) => !done.has(keyOf(p)))
    let raf = 0
    const step = () => {
      if (!history.dragging()) {
        for (const p of left.splice(0, A_FRAME)) {
          const e = { ...defaultEdits({ ratio: '1:1', seed: 0.5 }), ...p.edits, looks: p.edits.looks, fx: null, leak: null, stamp: false }
          e.dev = { ...e.dev, geo: { rot: Number(rot), flip: flip === 'true' } }
          try { done.set(keyOf(p), renderThumb(keep.small, e, new Date(), THUMB, { sourceKey: keep })) } catch { done.set(keyOf(p), '') }
        }
        again()
      }
      if (left.length) raf = requestAnimationFrame(step)
    }
    if (left.length) raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [src, todo]) // eslint-disable-line react-hooks/exhaustive-deps
  return (p) => done.get(keyOf(p))
}

const Card = ({ on, name, image, ...rest }) => (
  <button type="button" className={`rc-card ${on ? 'on' : ''}`} aria-pressed={on} data-on={on || undefined} {...rest}>
    <span className="rc-card-img">{image && <img src={image} alt="" draggable="false" />}</span>
    <span className="rc-card-name">{name}</span>
  </button>
)

// ---------- the panel ----------
// memory: { tab, mine }: kept while the editor is open, also when another tool is. mine: the own preset just put on.
export function Presets({ history, src, memory }) {
  const toast = useToast()
  const { list, add, update, remove } = useStore()
  const reel = useRef(null)
  const [tab, setTab] = useState(memory.tab || 'all')
  const [naming, setNaming] = useState(null) // { id?, name }
  const [, redraw] = useReducer((n) => n + 1, 0)
  // A photo from before the looks were redone keeps its own; tapping the same look again gives it the new one
  const preset = useEdits(history, (e) => e.preset), older = useEdits(history, (e) => e.looks !== LOOKS_VERSION), strength = useEdits(history, (e) => Math.round((e.strength ?? 1) * 100))
  // Still exactly as the preset left it: then its amount can be changed as a whole
  const mineOn = useEdits(history, (e) => (memory.mine && memory.mine.key === JSON.stringify(e) ? memory.mine.id : ''))
  const own = list(PRESET_KIND).filter((x) => x.data?.edits).map((x) => ({ id: x.id, name: x.data.name || 'Preset', edits: x.data.edits }))
  const looks = PRESETS.filter((p) => inTab(tab, p)).map((p) => ({ id: p.id, name: p.name, edits: { preset: p.id, looks: LOOKS_VERSION } }))
  const cards = tab === 'mine' ? own : looks
  const thumb = useThumbs(history, src, cards)
  const current = own.find((p) => p.id === mineOn)

  const pickTab = (t) => { memory.tab = t; setTab(t); reel.current.scrollLeft = 0 }
  useEffect(() => { reel.current.querySelector('[data-on]')?.scrollIntoView({ inline: 'center', block: 'nearest' }) }, [tab])

  const putMine = (p, amount, key) => {
    const from = memory.mine?.id === p.id && mineOn === p.id ? memory.mine.from : history.get()
    change(history, () => {
      const e = applyCopied(from, amount === 100 ? p.edits : weaker(p.edits, amount / 100))
      memory.mine = { id: p.id, from, amount, key: JSON.stringify(e) }
      return e
    }, key)
    redraw()
  }
  const paste = () => { change(history, (e) => applyCopied(e, copiedEdits())); toast('Pasted') }
  const copy = () => { copyEdits(history.get()); redraw(); toast('Copied') }
  const saveName = async (name) => {
    setNaming(null)
    if (naming.id) { update(naming.id, { name }); return }
    const from = history.get(), key = JSON.stringify(editable(from))
    pickTab('mine')
    toast('Preset saved')
    const row = await add(PRESET_KIND, presetData(name, from))
    memory.mine = { id: row.id, from, amount: 100, key }
    redraw()
  }
  const removeMine = () => {
    if (!window.confirm(`Delete the preset "${current.name}" for both of you?`)) return
    memory.mine = null
    remove(current.id)
    redraw()
  }

  return (
    <>
      <Tabs label="Presets" items={TABS} value={tab} onChange={pickTab} />
      <div className="ed-reel" ref={reel} role="group" aria-label="Looks">
        {tab === 'mine' && (
          <button type="button" className="rc-card" onClick={() => setNaming({ name: '' })} aria-label="Save current look as a preset">
            <span className="rc-card-img add"><Icon name="plus" /></span>
            <span className="rc-card-name">New</span>
          </button>
        )}
        {cards.map((p) => (tab === 'mine'
          ? <Card key={p.id} name={p.name} image={thumb(p)} on={p.id === mineOn} onClick={() => putMine(p, 100)} />
          : <Card key={p.id} name={p.name} image={thumb(p)} on={p.id === preset} onClick={() => (p.id !== preset || older) && change(history, (e) => ({ ...e, preset: p.id, looks: LOOKS_VERSION, strength: 1 }))} />))}
      </div>
      <div className="ed-list">
        {current
          ? <Slider key={current.id} label="Preset strength" value={memory.mine.amount} min={0} max={100} def={100} onChange={(v, key) => putMine(current, v, key)} onEnd={history.end} />
          : preset !== NO_FILTER_ID && <Slider key="look" label="Strength" value={strength} min={0} max={100} def={100} onChange={(v, key) => change(history, (e) => ({ ...e, strength: v / 100 }), key)} onEnd={history.end} />}
      </div>
      <div className="ed-actions">
        {current ? (
          <>
            <button type="button" onClick={() => setNaming({ id: current.id, name: current.name })}><Icon name="edit" />Rename</button>
            <button type="button" onClick={removeMine}><Icon name="trash" />Delete</button>
          </>
        ) : (
          <>
            <button type="button" onClick={copy} aria-label="Copy edits"><Icon name="copy" />Copy</button>
            <button type="button" onClick={paste} disabled={!copiedEdits()} aria-label="Paste edits"><Icon name="paste" />Paste</button>
          </>
        )}
        <button type="button" onClick={() => change(history, (e) => ({ ...e, preset: NO_FILTER_ID, strength: 1, fx: null, leak: null, stamp: false, cam: null, dev: {} }))}><Icon name="reset" />Reset all</button>
      </div>
      {naming && createPortal(<NameAsk start={naming.name} onCancel={() => setNaming(null)} onDone={saveName} />, reel.current.closest('.ed'))}
    </>
  )
}

function NameAsk({ start, onCancel, onDone }) {
  const root = useRef(null)
  const [name, setName] = useState(start)
  useFullLayer(root, onCancel)
  return (
    <div className="rc-ask ed-name" ref={root} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="ed-name-title" onClick={(e) => { if (e.target === e.currentTarget) onCancel() }}>
      <form className="rc-ask-card" onSubmit={(e) => { e.preventDefault(); if (presetName(name)) onDone(presetName(name)) }}>
        <h3 id="ed-name-title">{start ? 'Rename preset' : 'New preset'}</h3>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={30} placeholder="Name" aria-label="Name" autoFocus enterKeyHint="done" autoComplete="off" />
        <div className="rc-ask-row">
          <button type="button" className="btn ghost sm" onClick={onCancel}>Cancel</button>
          <button type="submit" className="btn sm" disabled={!presetName(name)}>Save</button>
        </div>
      </form>
    </div>
  )
}
