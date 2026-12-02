import { useState } from 'react'
import { useStore } from '../lib/store'
import { Empty, Fab, Field, Icon, PageHead, Sheet, useForm } from '../components/ui'

const source = (url = '') => /spotify/.test(url) ? 'Spotify' : /youtu/.test(url) ? 'YouTube' : /apple/.test(url) ? 'Apple Music' : url ? 'Link' : ''

export default function Music() {
  const { list, nameOf, meSlot, remove } = useStore()
  const [adding, setAdding] = useState(false)
  const songs = list('song')
  return (
    <>
      <PageHead title="Our playlist" sub="Songs that remind us of each other" />
      {!songs.length ? <Empty title="No songs yet" text="Add the song that was playing on your first date." action={<button className="btn" onClick={() => setAdding(true)}>Add a song</button>} /> : (
        <div className="rows">
          {songs.map((s) => (
            <div key={s.id} className="rowi">
              <span className="ic" aria-hidden="true"><Icon name="music" /></span>
              <div className="grow" style={{ minWidth: 0 }}>
                <div className="t">{s.data.title}{s.data.artist && <span className="muted"> by {s.data.artist}</span>}</div>
                {s.data.note && <div className="s ital">“{s.data.note}”</div>}
                <div className={`tiny p${s.created_by}`} style={{ color: 'var(--p)' }}>{nameOf(s.created_by)}</div>
              </div>
              {s.data.link && <a className="btn ghost sm" href={s.data.link} target="_blank" rel="noreferrer">{source(s.data.link)}</a>}
              {s.created_by === meSlot && <button className="icon-btn" onClick={() => remove(s.id)} aria-label={`Remove ${s.data.title}`}><Icon name="trash" /></button>}
            </div>
          ))}
        </div>
      )}
      <Fab label="Add a song" onClick={() => setAdding(true)} />
      {adding && <SongSheet onClose={() => setAdding(false)} />}
    </>
  )
}

function SongSheet({ onClose }) {
  const { add } = useStore()
  const [v, , bind] = useForm({ title: '', artist: '', link: '', note: '' })
  const save = async () => { if (!v.title.trim()) return; await add('song', { ...v, title: v.title.trim() }); onClose() }
  return (
    <Sheet title="Add a song" onClose={onClose}>
      <Field label="Song"><input {...bind('title')} placeholder="Song title" /></Field>
      <Field label="Artist"><input {...bind('artist')} placeholder="Optional" /></Field>
      <Field label="Link"><input {...bind('link')} type="url" placeholder="Spotify or YouTube link" /></Field>
      <Field label="Why this song"><input {...bind('note')} placeholder="It was playing when…" /></Field>
      <button className="btn block" onClick={save} disabled={!v.title.trim()}>Add song</button>
    </Sheet>
  )
}
