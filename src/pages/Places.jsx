import { Suspense, lazy, useState } from 'react'
import { useStore } from '../lib/store'
import { useWhere } from '../lib/where'
import { currentSpot, geocode, locationError, locationPermission, reverseGeocode } from '../lib/geo'
import { EmojiPick, Empty, Fab, Field, Icon, PageHead, Sheet, useNewParam, useToast } from '../components/ui'

const MiniMap = lazy(() => import('../components/MiniMap'))
const EMOJI = ['🏠', '🎨', '💼', '🏫', '☕', '🏋️', '👪', '💒', '🍜', '🌳', '🛍️', '📍']

export default function Places() {
  const { places } = useWhere()
  const [editing, setEditing] = useState(null)
  useNewParam(() => setEditing('new'))
  return (
    <>
      <PageHead title="Places" sub="Saved spots, so Home can say “at the studio”" />
      {places.length ? (
        <>
          <Suspense fallback={<div className="mini-map" style={{ height: 200 }} />}>
            <MiniMap height={200} points={places.map((p) => ({ lat: p.data.lat, lng: p.data.lng, cls: 'place', label: p.data.emoji || '📍' }))} />
          </Suspense>
          <div className="rows section">
            {places.map((p) => (
              <button key={p.id} className="rowi" onClick={() => setEditing(p)}>
                <span className="emoji" aria-hidden="true">{p.data.emoji || '📍'}</span>
                <div className="grow"><div className="t">{p.data.name}</div><div className="s">{p.data.address || 'Saved spot'} · within {p.data.radius || 150} m</div></div>
                <Icon name="right" />
              </button>
            ))}
          </div>
        </>
      ) : (
        <Empty title="No places yet" text="Save home, work or the studio. When one of you is there, Home shows it." action={<button className="btn" onClick={() => setEditing('new')}>Add a place</button>} />
      )}
      <Fab label="Add place" onClick={() => setEditing('new')} />
      {editing && <PlaceSheet item={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  )
}

function PlaceSheet({ item, onClose }) {
  const { add, update, remove } = useStore()
  const toast = useToast()
  const [f, setF] = useState(item?.data || { name: '', emoji: '🏠', radius: 150 })
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState('')
  const set = (patch) => setF((x) => ({ ...x, ...patch }))
  const here = async () => {
    setBusy('here')
    const s = await currentSpot()
    if (s.error) { setBusy(''); return toast(locationError(s.error, await locationPermission()), 'err') }
    set({ lat: s.lat, lng: s.lng, address: await reverseGeocode(s.lat, s.lng) })
    setBusy('')
  }
  const search = async () => {
    if (!q.trim()) return
    setBusy('search')
    const r = await geocode(q)
    setBusy('')
    if (!r) return toast('Could not find that address', 'err')
    set({ ...r, address: q.trim() })
  }
  const save = async () => {
    const data = { ...f, name: f.name.trim(), radius: Number(f.radius) }
    if (item) await update(item.id, data); else await add('place', data)
    onClose()
  }
  return (
    <Sheet title={item ? 'Edit place' : 'New place'} onClose={onClose}>
      <Field label="Name"><input value={f.name} placeholder="Home, Avi's studio…" onChange={(e) => set({ name: e.target.value })} /></Field>
      <Field label="Icon"><EmojiPick value={f.emoji} onChange={(emoji) => set({ emoji })} options={EMOJI} /></Field>
      <Field label="Where is it?">
        <div className="row" style={{ gap: 8 }}>
          <input value={q} placeholder="Search an address" onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && search()} />
          <button className="btn ghost sm" onClick={search} disabled={!!busy}>{busy === 'search' ? '…' : 'Find'}</button>
        </div>
        <button className="btn ghost sm" style={{ marginTop: 8 }} onClick={here} disabled={!!busy}><Icon name="pin" />{busy === 'here' ? 'Finding you…' : 'Use where I am now'}</button>
        {f.lat != null && <p className="small" style={{ marginTop: 8 }}><Icon name="check" /> {f.address || `${f.lat}, ${f.lng}`}</p>}
      </Field>
      <Field label={`Counts as “there” within ${f.radius} m`} help="How close you need to be for Home to say you're at this place. 150 m suits a house; use more for a campus or mall.">
        <input type="range" min="50" max="1000" step="50" value={f.radius} onChange={(e) => set({ radius: Number(e.target.value) })} />
      </Field>
      <button className="btn block" disabled={!f.name.trim() || f.lat == null} onClick={save}>Save place</button>
      {item && <button className="btn ghost block" style={{ marginTop: 10 }} onClick={() => { remove(item.id); onClose() }}>Delete</button>}
    </Sheet>
  )
}
