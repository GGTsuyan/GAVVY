// Short replies under a photo: data.replies = [{ by, text, at }]. In Locket, and in the Gavvy Cam gallery.
import { useEffect, useState } from 'react'
import { byTime, markTalkSeen } from '../lib/camtalk'
import { timeAgo } from '../lib/dates'
import { useStore } from '../lib/store'
import { Icon, Reactions, Sheet } from './ui'

export function Replies({ item }) {
  const { nameOf, meSlot, update } = useStore()
  const [text, setText] = useState('')
  const replies = byTime(item.data.replies)
  const reply = async (e) => {
    e.preventDefault()
    const t = text.trim()
    if (!t) return
    setText('')
    await update(item.id, { replies: [...replies, { by: meSlot, text: t, at: new Date().toISOString() }] })
  }
  return (
    <>
      {replies.length > 0 && (
        <div className="replies">
          {replies.map((r) => <div key={r.at + r.by} className={`bubble p${r.by} ${r.by === meSlot ? 'me' : ''}`}><span>{r.text}</span><small>{timeAgo(r.at)}</small></div>)}
        </div>
      )}
      <form className="row reply-row" onSubmit={reply}>
        <input className="input grow" value={text} onChange={(e) => setText(e.target.value)} placeholder={item.created_by !== meSlot ? `Reply to ${nameOf(item.created_by)}` : 'Add a message'} maxLength={140} aria-label="Reply" />
        <button className="btn" disabled={!text.trim()} aria-label="Send reply"><Icon name="right" /></button>
      </form>
    </>
  )
}

// One row under a photo or shared video in the Gavvy Cam gallery. The replies open on top, so the photo stays big.
export function CamTalk({ id }) {
  const { list, partner } = useStore()
  const [open, setOpen] = useState(false)
  const item = list('cam').find((x) => x.id === id)
  useEffect(() => { if (item) markTalkSeen(item) }, [item])
  if (!item || !partner) return null
  const replies = byTime(item.data.replies), last = replies.at(-1)
  return (
    <div className="cam-talk">
      <Reactions item={item} timed />
      <button type="button" className={`cam-reply ${last ? `has p${last.by}` : ''}`} onClick={() => setOpen(true)} aria-label={last ? `Replies: ${replies.length}. Last: ${last.text}` : 'Reply'}>
        <Icon name="chat" /><span>{last ? last.text : 'Reply'}</span>{replies.length > 1 && <b>{replies.length}</b>}
      </button>
      {open && <Sheet title="Replies" onClose={() => setOpen(false)}><Replies item={item} /></Sheet>}
    </div>
  )
}
