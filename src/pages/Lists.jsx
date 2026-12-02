import { useState } from 'react'
import { useStore } from '../lib/store'
import { LIST_KINDS, SEED_DATES } from '../lib/content'
import { Check, Empty, Icon, PageHead, useToast } from '../components/ui'

export default function Lists() {
  const { list, add, update, remove, nameOf } = useStore()
  const toast = useToast()
  const [tab, setTab] = useState(() => sessionStorage.getItem('gavvy-list-tab') || 'dates')
  const [text, setText] = useState('')
  const kind = LIST_KINDS.find((k) => k.key === tab) || LIST_KINDS[0]
  const items = list('list').filter((i) => i.data.list === kind.key)
  const open = items.filter((i) => !i.data.done)
  const done = items.filter((i) => i.data.done)

  const pickTab = (k) => { setTab(k); sessionStorage.setItem('gavvy-list-tab', k) }
  const submit = async (e) => {
    e.preventDefault()
    const t = text.trim()
    if (!t) return
    setText('')
    await add('list', { list: kind.key, text: t, done: false })
  }
  const seed = async () => { for (const t of SEED_DATES) await add('list', { list: 'dates', text: t, done: false }); toast('Added 10 date ideas') }

  return (
    <>
      <PageHead title="Lists" sub="Things to do, watch, eat and give" />
      <div className="seg" role="tablist">
        {LIST_KINDS.map((k) => <button key={k.key} className={tab === k.key ? 'on' : ''} onClick={() => pickTab(k.key)} role="tab" aria-selected={tab === k.key}>{k.emoji} {k.label}</button>)}
      </div>

      {kind.key === 'dates' && open.length > 1 && <Picker items={open} />}

      <form onSubmit={submit} className="row" style={{ marginBottom: 14 }}>
        <input className="input grow" value={text} onChange={(e) => setText(e.target.value)} placeholder={kind.placeholder} aria-label={`Add to ${kind.label}`} />
        <button className="btn" disabled={!text.trim()} aria-label="Add"><Icon name="plus" /></button>
      </form>

      {items.length === 0 ? (
        <Empty emoji={kind.emoji} title={`${kind.label} is empty`} text="Add the first one above."
          action={kind.key === 'dates' ? <button className="btn soft" onClick={seed}>Add 10 starter ideas</button> : null} />
      ) : (
        <>
          <div className="rows">
            {open.map((i) => <Item key={i.id} i={i} nameOf={nameOf} update={update} remove={remove} />)}
          </div>
          {done.length > 0 && (
            <>
              <p className="small muted" style={{ margin: '22px 0 8px' }}>Done ({done.length})</p>
              <div className="rows">{done.map((i) => <Item key={i.id} i={i} nameOf={nameOf} update={update} remove={remove} />)}</div>
            </>
          )}
        </>
      )}
    </>
  )
}

function Item({ i, nameOf, update, remove }) {
  return (
    <div className={`rowi ${i.data.done ? 'done' : ''}`}>
      <Check on={i.data.done} onClick={() => update(i.id, { done: !i.data.done })} label={i.data.done ? 'Mark not done' : 'Mark done'} />
      <div className="grow">
        <div className="t">{i.data.text}</div>
        <div className={`tiny p${i.created_by}`} style={{ color: 'var(--p, var(--muted))' }}>{nameOf(i.created_by)}</div>
      </div>
      <button className="icon-btn" onClick={() => remove(i.id)} aria-label={`Delete ${i.data.text}`}><Icon name="trash" /></button>
    </div>
  )
}

function Picker({ items }) {
  const [pick, setPick] = useState(null)
  const [rolling, setRolling] = useState(false)
  const roll = () => {
    setRolling(true)
    let n = 0
    const t = setInterval(() => {
      setPick(items[Math.floor(Math.random() * items.length)])
      if (++n > 12) { clearInterval(t); setRolling(false) }
    }, 70)
  }
  return (
    <div className="spin-card" style={{ marginBottom: 18 }}>
      <div className="small muted">Can't decide?</div>
      <div className="pick-t" aria-live="polite">{pick ? pick.data.text : 'Let fate choose our next date'}</div>
      <button className="btn" onClick={roll} disabled={rolling}><Icon name="shuffle" />{pick ? 'Pick again' : 'Pick a date'}</button>
    </div>
  )
}
