// The photo editor: a Gavvy Cam photo in the editor's frame. Only settings are saved, never the original:
// edits + a fresh small picture for the gallery.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useToast } from '../ui'
import { useStore } from '../../lib/store'
import { deletePhoto } from '../../lib/photos'
import { sourceOf, uploadView } from '../../lib/camshots'
import { EditorShell } from './EditorShell'
import { Preview } from './Preview'
import { Stage } from './Stage'
import { Cropping, useEditor } from './useEditor'

// shot: the photo as it is now. gone: the other person deleted it.
export default function PhotoEditor({ shot, gone, onClose, onHome }) {
  const toast = useToast()
  const { update } = useStore()
  const [src, setSrc] = useState(null)
  const { history, raw, cropping, zoom, onBasic, shell, stage } = useEditor(shot.edits, src)
  const now = useRef(null)
  now.current = { shot, gone }
  const date = useMemo(() => new Date(shot.date), [shot.date])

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

  return (
    <EditorShell label="Edit photo" {...shell} onSave={save} onClose={onClose} onHome={onHome}>
      <Stage {...stage}>
        {src && <Preview history={history} src={src} date={date} raw={raw} whole={cropping} zoom={zoom} onBasic={onBasic} onFail={(e) => toast(`Couldn't draw the photo: ${e.message}`, 'err')} />}
        {src && cropping && <Cropping history={history} size={src} />}
      </Stage>
    </EditorShell>
  )
}
