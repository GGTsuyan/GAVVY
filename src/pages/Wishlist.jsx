import { useState } from 'react'
import { useStore } from '../lib/store'
import { Empty, Fab, Field, Icon, PageHead, Sheet, useForm } from '../components/ui'
import { money } from './Money'

export default function Wishlist() {
  const { list, meSlot, partner, update, remove, settings } = useStore()
  const [tab, setTab] = useState('theirs')
  const [adding, setAdding] = useState(false)
  const cur = settings.currency || '₱'
  const wishes = list('wish')
  const mine = wishes.filter((w) => w.created_by === meSlot)
  const theirs = wishes.filter((w) => w.created_by !== meSlot)

  return (
    <>
      <PageHead title="Wishlists" sub={`${partner} can never see what you claim.`} />
      <div className="seg" role="tablist">
        <button className={tab === 'theirs' ? 'on' : ''} onClick={() => setTab('theirs')} role="tab" aria-selected={tab === 'theirs'}>🎁 {partner}'s list</button>
        <button className={tab === 'mine' ? 'on' : ''} onClick={() => setTab('mine')} role="tab" aria-selected={tab === 'mine'}>✨ My list</button>
      </div>

      {tab === 'theirs' ? (
        !theirs.length ? <Empty emoji="🎁" title={`${partner}'s list is empty`} text={`Ask ${partner} to add a few things.`} /> : (
          <div className="rows">
            {theirs.map((w) => {
              const claimed = w.data.claimedBy
              return (
                <div key={w.id} className={`rowi ${w.data.given ? 'done' : ''}`}>
                  <div className="grow">
                    <div className="t">{w.data.text}</div>
                    <div className="s">{[w.data.price && money(w.data.price, cur), w.data.note].filter(Boolean).join(', ')}</div>
                    {claimed && <div className="tiny" style={{ color: 'var(--ok)', fontWeight: 600 }}>{w.data.given ? 'You gave this' : "You're getting this"}</div>}
                  </div>
                  {w.data.link && <a className="icon-btn" href={w.data.link} target="_blank" rel="noreferrer" aria-label="Open link">↗</a>}
                  {!claimed && <button className="btn sm" onClick={() => update(w.id, { claimedBy: meSlot })}>I'll get this</button>}
                  {claimed && !w.data.given && <button className="btn ghost sm" onClick={() => update(w.id, { given: true })}>Given</button>}
                  {claimed && !w.data.given && <button className="icon-btn" onClick={() => update(w.id, { claimedBy: null })} aria-label="Unclaim"><Icon name="x" /></button>}
                </div>
              )
            })}
          </div>
        )
      ) : (
        !mine.length ? <Empty emoji="✨" title="Add things you'd love" text={`${partner} can secretly claim them as gifts.`} action={<button className="btn" onClick={() => setAdding(true)}>Add a wish</button>} /> : (
          <div className="rows">
            {mine.map((w) => (
              <div key={w.id} className="rowi">
                <div className="grow"><div className="t">{w.data.text}</div><div className="s">{[w.data.price && money(w.data.price, cur), w.data.note].filter(Boolean).join(', ')}</div></div>
                {w.data.given && <span className="tiny" style={{ color: 'var(--ok)' }}>Received</span>}
                <button className="icon-btn" onClick={() => remove(w.id)} aria-label={`Remove ${w.data.text}`}><Icon name="trash" /></button>
              </div>
            ))}
          </div>
        )
      )}
      <Fab label="Add a wish" onClick={() => { setTab('mine'); setAdding(true) }} />
      {adding && <WishSheet onClose={() => setAdding(false)} />}
    </>
  )
}

function WishSheet({ onClose }) {
  const { add } = useStore()
  const [v, , bind] = useForm({ text: '', price: '', link: '', note: '' })
  const save = async () => { if (!v.text.trim()) return; await add('wish', { ...v, text: v.text.trim(), price: Number(v.price) || '' }); onClose() }
  return (
    <Sheet title="Add a wish" onClose={onClose}>
      <Field label="What would you love"><input {...bind('text')} placeholder="A film camera" /></Field>
      <div className="two">
        <Field label="Price"><input type="number" inputMode="decimal" {...bind('price')} placeholder="Optional" /></Field>
        <Field label="Size, color…"><input {...bind('note')} placeholder="Optional" /></Field>
      </div>
      <Field label="Link"><input type="url" {...bind('link')} placeholder="Where to buy it" /></Field>
      <button className="btn block" onClick={save} disabled={!v.text.trim()}>Add wish</button>
    </Sheet>
  )
}
