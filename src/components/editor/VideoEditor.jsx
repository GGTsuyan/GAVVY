// The video editor: the photo editor's tools with a Gavvy Cam video as the picture. Only the settings are saved and
// a fresh small picture for the gallery; the video itself stays as it was recorded.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useToast } from '../ui'
import { VideoControls, useVideoPlayer } from '../VideoStage'
import { readVideo, storeError, updateVideo } from '../../lib/camvideos'
import { layoutOf } from '../../lib/develop/geometry'
import { resolve, wholeOf } from '../../lib/develop/model'
import { stampText } from '../../lib/retro'
import { EditorShell } from './EditorShell'
import { rawOf } from './Preview'
import { Stage } from './Stage'
import { Cropping, useEditor } from './useEditor'
import { editable, useEdits } from './useEdits'

// start: where the video was, in seconds
export default function VideoEditor({ video, start, onClose, onHome }) {
  const toast = useToast()
  const box = useRef(null)
  const [player, state] = useVideoPlayer(box, video, { start, onFail: (e) => toast(`Couldn't open this video: ${e?.message || e}`, 'err') })
  const [src, setSrc] = useState(null) // one moment of it, for the small pictures of the looks
  const ready = state.status === 'ready'
  const size = useMemo(() => (ready ? player.size : null), [ready, player])
  const { history, raw, cropping, zoom, onBasic, shell, stage } = useEditor(video.edits, src, size)

  useEffect(() => {
    if (!ready) return
    if (player.basic) onBasic()
    try { setSrc(player.still()) } catch (e) { toast(`Couldn't open this video: ${e.message}`, 'err') }
  }, [ready, player]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (cropping) player.pause() }, [cropping, player])

  const save = async () => {
    const edits = history.get()
    player.pause()
    const { poster } = await readVideo(player.file, { ...video, edits }).catch(() => ({}))
    // Without a picture the gallery makes one later (tidyVideos)
    await updateVideo(video.id, { edits, poster, tries: 0 }).catch((e) => { throw new Error(storeError(e)) })
  }

  return (
    <EditorShell label="Edit video" {...shell} onSave={save} onClose={onClose} onHome={onHome}>
      <Stage {...stage}>
        <Picture box={box} player={player} history={history} size={size} date={video.date} raw={raw} whole={cropping} zoom={zoom} />
        {src && cropping && <Cropping history={history} size={size} />}
      </Stage>
      <VideoControls video={video} player={player} state={state} />
    </EditorShell>
  )
}

// Passes the settings on to the player without React: a slider moves many times a second
function Picture({ box, player, history, size, date, raw, whole, zoom }) {
  const stamp = useEdits(history, (e) => Boolean(e.stamp))
  useEffect(() => {
    if (!size) return
    const view = box.current.closest('.ed-view')
    const show = () => {
      const saved = editable(history.get()), edits = raw ? rawOf(saved, size.width, size.height) : saved
      const p = resolve(edits, raw), { w, h } = layoutOf(whole ? wholeOf(p) : p, size.width, size.height, 1000)
      view.style.setProperty('--ar', w / h)
      view.dataset.ready = ''
      player.show(edits, { raw, whole, zoom, fast: history.dragging() })
    }
    show()
    return history.subscribe(show)
  }, [box, player, history, size, raw, whole, zoom])
  return (
    <div className="ed-canvas vid-canvas">
      <div className="cam-live" ref={box} />
      {stamp && !raw && !whole && <span className="rc-stamp">{stampText(new Date(date))}</span>}
    </div>
  )
}
