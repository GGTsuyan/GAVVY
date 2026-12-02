// Shared notes: grocery lists, plans, things to remember. Lives in the Lists tab.
import { useStore } from '../lib/store'
import { timeAgo } from '../lib/dates'
import { DeleteButton, Empty, Field, Icon, Sheet, useForm } from './ui'

export function NoteList({ onWrite }) {
  const { list, nameOf } = useStore()
  const notes = [...list('note')].sort((a, b) => (b.data.pinned ? 1 : 0) - (a.data.pinned ? 1 : 0) || b.updated_at.localeCompare(a.updated_at))
  if (!notes.length) return <Empty title="No notes yet" text="Grocery lists, plans, things to remember." action={<button className="btn" onClick={() => onWrite()}>New note</button>} />
  return (
    <div className="rows">
      {notes.map((n) => (
        <button key={n.id} className="rowi" onClick={() => onWrite(n)}>
          <div className="grow" style={{ minWidth: 0 }}>
            <div className="t">{n.data.pinned && <Icon name="pin" className="inline-ic" />}{n.data.title || 'Untitled'}</div>
            <div className="s" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{n.data.body}</div>
          </div>
          <div className="end tiny muted">{timeAgo(n.updated_at)}<div className={`p${n.created_by}`} style={{ color: 'var(--p)' }}>{nameOf(n.created_by)}</div></div>
        </button>
      ))}
    </div>
  )
}

export function NoteEditor({ note, onClose }) {
  const { add, update, remove } = useStore()
  const [v, setV, bind] = useForm(note?.data || { title: '', body: '', pinned: false })
  const save = async () => {
    if (!v.title.trim() && !v.body.trim()) return onClose()
    if (note) await update(note.id, v); else await add('note', v)
    onClose()
  }
  return (
    <Sheet title={note ? 'Edit note' : 'New note'} onClose={onClose}>
      <Field label="Title"><input {...bind('title')} placeholder="Untitled" /></Field>
      <Field label="Note"><textarea {...bind('body')} style={{ minHeight: 200 }} /></Field>
      <label className="row small" style={{ marginBottom: 14 }}>
        <input type="checkbox" checked={!!v.pinned} onChange={(e) => setV((s) => ({ ...s, pinned: e.target.checked }))} /> Pin to top
      </label>
      <div className="sheet-actions">
        {note && <DeleteButton onConfirm={() => { remove(note.id); onClose() }} />}
        <button className="btn" onClick={save}>Save note</button>
      </div>
    </Sheet>
  )
}
