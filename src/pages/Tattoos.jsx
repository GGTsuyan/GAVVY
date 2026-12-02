// Her tattoo corner: flash and designs, ones made for you, and the ones you got.
import { useMemo, useRef, useState } from 'react'
import { useStore } from '../lib/store'
import { fmt, todayISO } from '../lib/dates'
import { deletePhoto, prefetchPhoto, uploadPhoto, usePhoto } from '../lib/photos'
import { Moth } from '../components/sigils'
import { DeleteButton, Empty, Fab, Field, Icon, PageHead, Photo, Reactions, Sheet, Who, useForm, useNewParam, useToast } from '../components/ui'
import { Lightbox } from './Memories'

const STATUS = {
  idea: { t: 'Design', s: 'Flash or a design to share' },
  'for-you': { t: 'For you', s: 'Made for the other one to claim' },
  claimed: { t: 'Claimed', s: 'Waiting to be tattooed' },
  done: { t: 'Got it', s: 'Tattooed' },
}
const TABS = [['all', 'All'], ['for-you', 'For you'], ['claimed', 'Claimed'], ['done', 'Got it']]

export default function Tattoos() {
  const { list, nameOf } = useStore()
  const [tab, setTab] = useState('all')
  const [editing, setEditing] = useState(null)
  const [viewing, setViewing] = useState(null)
  const [info, setInfo] = useState(null)
  useNewParam(() => setEditing('new'))
  const all = useMemo(() => list('tattoo'), [list])
  const shown = tab === 'all' ? all : all.filter((t) => t.data.status === tab)
  const done = all.filter((t) => t.data.status === 'done').length
  return (
    <>
      <PageHead title="Tattoos" sub={all.length ? `${all.length} design${all.length === 1 ? '' : 's'}, ${done} tattooed` : 'Flash, designs and the ones we got'} />
      {all.length > 0 && (
        <div className="seg" role="tablist">
          {TABS.map(([k, t]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)} role="tab" aria-selected={tab === k}>{t}</button>)}
        </div>
      )}
      {shown.length === 0 ? (
        <Empty title={all.length ? 'Nothing here yet' : 'Start the tattoo corner'} text="Post flash, sketches and designs. Mark one as made for the other to claim it." action={<button className="btn" onClick={() => setEditing('new')}><Icon name="plus" />Add a design</button>} />
      ) : (
        <div className="board">
          {shown.map((t) => (
            <button key={t.id} data-photo-id={t.id} onPointerDown={() => prefetchPhoto(t.data.photo)} className="mem" onClick={() => setViewing(t)}>
              <Photo path={t.data.photo} alt={t.data.title} className="img" thumb fallback={<span className="img blank"><Moth size={40} /></span>} />
              <span className={`tat-status s-${t.data.status}`}>{STATUS[t.data.status]?.t}</span>
              <span className="mem-cap">
                <span className="cap">{t.data.title || 'Untitled'}</span>
                <span className="dt">{t.data.status === 'done' && t.data.doneDate ? `${fmt(t.data.doneDate)}${t.data.placement ? ` · ${t.data.placement}` : ''}` : `by ${nameOf(t.created_by)}`}</span>
              </span>
            </button>
          ))}
        </div>
      )}
      <Fab label="Add design" onClick={() => setEditing('new')} />
      {viewing && !info && <Lightbox items={shown} start={viewing} onClose={() => setViewing(null)} onInfo={(t) => { setViewing(null); setInfo(t) }}
        caption={(t) => `${STATUS[t.data.status]?.t} · by ${nameOf(t.created_by)}${t.data.placement ? ` · ${t.data.placement}` : ''}`} />}
      {info && <Detail id={info.id} onClose={() => setInfo(null)} onEdit={(t) => { setInfo(null); setEditing(t) }} />}
      {editing && <Editor item={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  )
}

function Detail({ id, onClose, onEdit }) {
  const { list, update, remove, add, meSlot, nameOf, partner } = useStore()
  const toast = useToast()
  const item = list('tattoo').find((t) => t.id === id)
  const [doing, setDoing] = useState(false)
  const [placement, setPlacement] = useState('')
  const [date, setDate] = useState(todayISO())
  const [toMemory, setToMemory] = useState(true)
  if (!item) return null
  const d = item.data
  const mine = item.created_by === meSlot
  const claim = async () => { await update(item.id, { status: 'claimed', claimedBy: meSlot, claimedAt: todayISO() }); toast(`Claimed. ${nameOf(item.created_by)} will know.`) }
  const gotIt = async () => {
    await update(item.id, { status: 'done', doneDate: date, placement: placement.trim() || d.placement || '' })
    if (toMemory) await add('memory', { title: `Tattoo: ${d.title || 'new ink'}`, date, category: 'Firsts', photo: d.photo, story: d.note || '', emoji: '🖋️' })
    toast(toMemory ? 'Saved, and added to Memories' : 'Saved')
    setDoing(false)
  }
  return (
    <Sheet title={d.title || 'Design'} onClose={onClose}>
      <div className="mem-detail">
        <Photo path={d.photo} alt={d.title} />
        <p className="small muted" style={{ margin: '12px 0 6px' }}>
          {STATUS[d.status]?.t}{d.status === 'done' && d.doneDate ? `, ${fmt(d.doneDate)}` : ''}{d.placement ? ` · ${d.placement}` : ''}
          {d.status === 'claimed' && d.claimedBy ? ` by ${nameOf(d.claimedBy)}` : ''}
        </p>
        {d.note && <p className="note-body">{d.note}</p>}
        <p style={{ marginTop: 12 }}><Who slot={item.created_by} name={`Drawn by ${nameOf(item.created_by)}`} /></p>
        <Reactions item={item} />
      </div>
      {d.status === 'for-you' && !mine && <button className="btn block" style={{ marginTop: 14 }} onClick={claim}><Icon name="heart" />Claim it</button>}
      {d.status !== 'done' && !doing && <button className={`btn ${d.status === 'for-you' && !mine ? 'ghost' : ''} block`} style={{ marginTop: 10 }} onClick={() => setDoing(true)}><Icon name="check" />Got it tattooed</button>}
      {doing && (
        <div className="panel" style={{ marginTop: 14 }}>
          <div className="two">
            <Field label="When"><input type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} /></Field>
            <Field label="Where on the body"><input value={placement} placeholder={d.placement || 'Forearm'} onChange={(e) => setPlacement(e.target.value)} /></Field>
          </div>
          <label className="row small" style={{ marginBottom: 12 }}><input type="checkbox" checked={toMemory} onChange={(e) => setToMemory(e.target.checked)} /> Also add to Memories</label>
          <button className="btn block" onClick={gotIt}>Save</button>
        </div>
      )}
      <div className="sheet-actions">
        <button className="btn ghost" onClick={() => onEdit(item)}><Icon name="edit" />Edit</button>
        {mine && <DeleteButton onConfirm={async () => { onClose(); await remove(item.id); if (!list('memory').some((m) => m.data.photo === d.photo)) deletePhoto(d.photo) }} />}
      </div>
      {d.status === 'for-you' && mine && <p className="tiny muted" style={{ marginTop: 10 }}>{partner} can claim this one.</p>}
    </Sheet>
  )
}

function Editor({ item, onClose }) {
  const { add, update, partner } = useStore()
  const toast = useToast()
  const [v, setV, bind] = useForm(item?.data || { title: '', note: '', status: 'idea', placement: '' })
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [busy, setBusy] = useState(false)
  const input = useRef(null)
  const existing = usePhoto(item?.data.photo)
  const save = async () => {
    if (!file && !item?.data.photo) return toast('Add a photo of the design', 'err')
    setBusy(true)
    try {
      const photo = file ? await uploadPhoto(file) : item.data.photo
      const data = { ...v, title: v.title.trim(), photo }
      if (item) { await update(item.id, data); if (file) deletePhoto(item.data.photo) } else await add('tattoo', data)
      onClose()
    } catch (e) { toast(`Photo upload failed: ${e.message}`, 'err') }
    setBusy(false)
  }
  return (
    <Sheet title={item ? 'Edit design' : 'New design'} onClose={onClose}>
      <button type="button" className="photo-pick" onClick={() => input.current.click()}>
        {preview || existing ? <img src={preview || existing} alt="" /> : <><Icon name="photo" width="32" height="32" /><span>Add the design</span></>}
      </button>
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) { setFile(f); setPreview(URL.createObjectURL(f)) } }} />
      <Field label="Name"><input {...bind('title')} placeholder="Moth with thorns" maxLength={60} /></Field>
      <Field label="What is it?" help={`“For ${partner}” means ${partner} can claim it. Claimed designs wait in their own tab until you mark them as tattooed.`}>
        <div className="chips">
          {['idea', 'for-you', 'done'].map((k) => (
            <button key={k} type="button" className={`chip ${v.status === k ? 'on' : ''}`} onClick={() => setV((s) => ({ ...s, status: k, ...(k === 'done' && !s.doneDate ? { doneDate: todayISO() } : {}) }))}>
              {k === 'for-you' ? `For ${partner}` : STATUS[k].t}
            </button>
          ))}
        </div>
      </Field>
      <Field label="Where on the body (optional)"><input {...bind('placement')} placeholder="Forearm, back, ribs…" /></Field>
      <Field label="Note (optional)"><textarea {...bind('note')} placeholder="Size, colors, the idea behind it" /></Field>
      <button className="btn block" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save design'}</button>
    </Sheet>
  )
}
