// The photo editor: a Gavvy Cam photo in the editor's frame. Only settings are saved, never the original:
// edits + a fresh small picture for the gallery.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useToast } from '../ui'
import { useStore } from '../../lib/store'
import { deletePhoto } from '../../lib/photos'
import { sourceOf, uploadView } from '../../lib/camshots'
import { createHistory } from '../../lib/editHistory'
import { cropBox, cropDrag } from '../../lib/develop/crop'
import { NO_FILTER_ID } from '../../lib/retro'
import { CropFrame } from './CropFrame'
import { EditorShell } from './EditorShell'
import { Presets } from './Presets'
import { Preview } from './Preview'
import { Stage } from './Stage'
import { BASIC_TOOLS, DEVELOP_TOOLS } from './panels'
import { change, editable, useEdits } from './useEdits'

const PRESETS_TOOL = {
  id: 'presets', label: 'Presets', icon: 'layers', panel: (o) => <Presets {...o} />, changed: () => false,
  canReset: (e) => e.preset !== NO_FILTER_ID, reset: (e) => ({ ...e, preset: NO_FILTER_ID, strength: 1 }),
}

// shot: the photo as it is now. gone: the other person deleted it.
export default function PhotoEditor({ shot, gone, onClose, onHome }) {
  const toast = useToast()
  const { update } = useStore()
  const [history] = useState(() => createHistory(shot.edits))
  const [src, setSrc] = useState(null)
  const [tool, setTool] = useState('presets')
  const [basic, setBasic] = useState(false)
  const [held, setHeld] = useState(false), [compare, setCompare] = useState(false)
  const [zoom, setZoom] = useState(1)
  const memory = useRef({})
  const now = useRef(null)
  now.current = { shot, gone }
  const date = useMemo(() => new Date(shot.date), [shot.date])
  const raw = held || compare, cropping = tool === 'crop' && !basic

  useEffect(() => { sourceOf(shot).then(setSrc).catch(() => toast("Couldn't open this photo", 'err')) }, [shot.photo]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (gone) toast('This photo was just deleted', 'err') }, [gone, toast])

  const save = async () => {
    const lost = () => { if (now.current.gone) throw new Error('it was deleted. Put it back in Settings, under Recently deleted') }
    lost()
    const edits = history.get()
    const view = await uploadView(src, edits, date)
    try { lost() } catch (e) { deletePhoto(view); throw e }
    const { id, view: before } = now.current.shot
    update(id, { edits, view }) // kept on this phone right away and sent as soon as there's signal
    if (before && before !== view) deletePhoto(before)
  }

  const tools = useMemo(() => [PRESETS_TOOL, ...(basic ? BASIC_TOOLS : DEVELOP_TOOLS)].map((t) => {
    const e = () => editable(history.get())
    return {
      ...t,
      panel: () => src && t.panel({ history, src, size: src, memory: memory.current }),
      changed: () => t.changed(e()),
      canReset: () => (t.canReset || t.changed)(e()),
      reset: () => change(history, t.reset),
    }
  }), [basic, history, src])

  return (
    <EditorShell label="Edit photo" history={history} ready={Boolean(src)} tools={tools} tool={tool} onTool={setTool} compare={compare} onCompare={setCompare} onSave={save} onClose={onClose} onHome={onHome}>
      <Stage still={cropping || !src} badge={raw ? 'Original' : ''} onHold={setHeld} onZoom={setZoom}>
        {src && <Preview history={history} src={src} date={date} raw={raw} whole={cropping} zoom={zoom} onBasic={() => { setBasic(true); toast('Only the basic tools work on this phone') }} onFail={(e) => toast(`Couldn't draw the photo: ${e.message}`, 'err')} />}
        {src && cropping && <Cropping history={history} src={src} />}
      </Stage>
    </EditorShell>
  )
}

function Cropping({ history, src }) {
  const box = JSON.parse(useEdits(history, (e) => JSON.stringify(cropBox(e, src.width, src.height))))
  return <CropFrame box={box} begin={() => cropDrag(editable(history.get()), src.width, src.height)} onChange={(tool, b, key) => change(history, (e) => tool.apply(e, b), key)} onEnd={history.end} />
}
