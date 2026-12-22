// What the photo and the video editor share: the history, the tools with their panels, comparing, zooming and cropping.
import { useMemo, useRef, useState } from 'react'
import { useToast } from '../ui'
import { createHistory } from '../../lib/editHistory'
import { cropBox, cropDrag } from '../../lib/develop/crop'
import { NO_FILTER_ID } from '../../lib/retro'
import { CropFrame } from './CropFrame'
import { Presets } from './Presets'
import { BASIC_TOOLS, DEVELOP_TOOLS } from './panels'
import { change, editable, useEdits } from './useEdits'

const PRESETS_TOOL = {
  id: 'presets', label: 'Presets', icon: 'layers', panel: (o) => <Presets {...o} />, changed: () => false,
  canReset: (e) => e.preset !== NO_FILTER_ID, reset: (e) => ({ ...e, preset: NO_FILTER_ID, strength: 1 }),
}

// src: a canvas with the picture, once it's there. size: { width, height } of the original, if src is a smaller copy.
// shell, stage: what EditorShell and Stage need. onBasic(): this phone has no WebGL 2.
export function useEditor(edits, src, size = src) {
  const toast = useToast()
  const [history] = useState(() => createHistory(edits))
  const [tool, setTool] = useState('presets')
  const [basic, setBasic] = useState(false)
  const [held, setHeld] = useState(false), [compare, setCompare] = useState(false)
  const [zoom, setZoom] = useState(1)
  const memory = useRef({})
  const raw = held || compare, cropping = tool === 'crop' && !basic

  const tools = useMemo(() => [PRESETS_TOOL, ...(basic ? BASIC_TOOLS : DEVELOP_TOOLS)].map((t) => {
    const e = () => editable(history.get())
    return {
      ...t,
      panel: () => src && t.panel({ history, src, size, memory: memory.current }),
      changed: () => t.changed(e()),
      canReset: () => (t.canReset || t.changed)(e()),
      reset: () => change(history, t.reset),
    }
  }), [basic, history, src, size])

  return {
    history, raw, cropping, zoom,
    onBasic: () => { setBasic(true); toast('Only the basic tools work on this phone') },
    shell: { history, ready: Boolean(src), tools, tool, onTool: setTool, compare, onCompare: setCompare },
    stage: { still: cropping || !src, badge: raw ? 'Original' : '', onHold: setHeld, onZoom: setZoom },
  }
}

export function Cropping({ history, size: { width, height } }) {
  const box = JSON.parse(useEdits(history, (e) => JSON.stringify(cropBox(e, width, height))))
  return <CropFrame box={box} begin={() => cropDrag(editable(history.get()), width, height)} onChange={(tool, b, key) => change(history, (e) => tool.apply(e, b), key)} onEnd={history.end} />
}
