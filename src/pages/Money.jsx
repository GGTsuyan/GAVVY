import { useState } from 'react'
import { useStore } from '../lib/store'
import { fmt, todayISO } from '../lib/dates'
import { DateInput, DeleteButton, EmojiPick, Empty, Fab, Field, Help, Icon, PageHead, Sheet, useForm, useToast } from '../components/ui'

export const money = (n, cur = '₱') => `${n < 0 ? '−' : ''}${cur}${Math.abs(Number(n || 0)).toLocaleString(undefined, { maximumFractionDigits: 2 })}`

export default function Money() {
  const [tab, setTab] = useState('save')
  const [adding, setAdding] = useState(false)
  return (
    <>
      <PageHead title="Money" sub="Save together, split fairly" />
      <div className="seg" role="tablist">
        <button className={tab === 'save' ? 'on' : ''} onClick={() => setTab('save')} role="tab" aria-selected={tab === 'save'}>Savings jars</button>
        <button className={tab === 'split' ? 'on' : ''} onClick={() => setTab('split')} role="tab" aria-selected={tab === 'split'}>Split bills</button>
      </div>
      {tab === 'save' ? <Savings onAdd={() => setAdding('jar')} /> : <Split onAdd={() => setAdding('bill')} />}
      <Fab label={tab === 'save' ? 'New savings jar' : 'Add a bill'} onClick={() => setAdding(tab === 'save' ? 'jar' : 'bill')} />
      {adding === 'jar' && <JarSheet onClose={() => setAdding(false)} />}
      {adding === 'bill' && <BillSheet onClose={() => setAdding(false)} />}
    </>
  )
}

function Savings({ onAdd }) {
  const { list, settings } = useStore()
  const [open, setOpen] = useState(null)
  const cur = settings.currency || '₱'
  const jars = list('savings')
  const deps = list('deposit')
  if (!jars.length) return <Empty title="No savings jars yet" text="Save for a trip, a gift or a date night fund. Track who put in what." action={<button className="btn" onClick={onAdd}>Start a jar</button>} />
  return (
    <>
      <div className="rows">
        {jars.map((j) => {
          const d = deps.filter((x) => x.data.jar === j.id)
          const by = (slot) => d.filter((x) => x.created_by === slot).reduce((s, x) => s + Number(x.data.amount), 0)
          const total = by('1') + by('2')
          const t = Number(j.data.target) || 0
          return (
            <button key={j.id} className="rowi" style={{ display: 'block' }} onClick={() => setOpen(j)}>
              <div className="row">
                <span className="emoji">{j.data.emoji || '🫙'}</span>
                <div className="grow"><div className="t">{j.data.name}</div><div className="s money">{money(total, cur)}{t ? ` of ${money(t, cur)}` : ''}</div></div>
                {t > 0 && <b className="display" style={{ fontSize: '1.3rem' }}>{Math.min(100, Math.round((total / t) * 100))}%</b>}
              </div>
              {t > 0 && (
                <div className="split-bar" aria-label={`${settings.name1} ${money(by('1'), cur)}, ${settings.name2} ${money(by('2'), cur)}`}>
                  <i className="b1" style={{ width: `${Math.max(0, Math.min(100, (by('1') / t) * 100))}%` }} />
                  <i className="b2" style={{ width: `${Math.max(0, Math.min(100, (by('2') / t) * 100))}%` }} />
                </div>
              )}
            </button>
          )
        })}
      </div>
      <div className="legend"><span><i className="sw b1" />{settings.name1}</span><span><i className="sw b2" />{settings.name2}</span></div>
      {open && <JarDetail jar={open} onClose={() => setOpen(null)} />}
    </>
  )
}

function JarDetail({ jar, onClose }) {
  const { list, add, remove, settings, nameOf, meSlot } = useStore()
  const cur = settings.currency || '₱'
  const deps = list('deposit').filter((x) => x.data.jar === jar.id)
  const [amount, setAmount] = useState('')
  const put = async (sign) => {
    const n = Number(amount)
    if (!n) return
    await add('deposit', { jar: jar.id, amount: sign * Math.abs(n), date: todayISO() })
    setAmount('')
  }
  const total = deps.reduce((s, x) => s + Number(x.data.amount), 0)
  return (
    <Sheet title={`${jar.data.emoji || '🫙'} ${jar.data.name}`} onClose={onClose}>
      <p className="display" style={{ fontSize: '2.2rem', lineHeight: 1 }}>{money(total, cur)}</p>
      {jar.data.target > 0 && <p className="small muted" style={{ marginBottom: 14 }}>{money(Math.max(0, jar.data.target - total), cur)} to go</p>}
      <div className="row" style={{ marginBottom: 16 }}>
        <input className="input grow" type="number" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount" aria-label="Amount" />
        <button className="btn sm" onClick={() => put(1)} disabled={!Number(amount)}>Add</button>
        <button className="btn ghost sm" onClick={() => put(-1)} disabled={!Number(amount)}>Take out</button>
      </div>
      {deps.length > 0 && <div className="rows" style={{ marginBottom: 16 }}>
        {deps.map((d) => (
          <div key={d.id} className="rowi">
            <div className="grow"><span className={`who p${d.created_by}`}>{nameOf(d.created_by)}</span><div className="s">{fmt(d.data.date || d.created_at.slice(0, 10))}</div></div>
            <span className="money" style={{ color: d.data.amount < 0 ? 'var(--danger)' : undefined }}>{money(d.data.amount, cur)}</span>
            {d.created_by === meSlot && <button className="icon-btn" onClick={() => remove(d.id)} aria-label="Delete entry"><Icon name="trash" /></button>}
          </div>
        ))}
      </div>}
      <DeleteButton label="Delete jar" onConfirm={() => { deps.forEach((d) => remove(d.id)); remove(jar.id); onClose() }} />
    </Sheet>
  )
}

function JarSheet({ onClose }) {
  const { add } = useStore()
  const [v, setV, bind] = useForm({ name: '', emoji: '✈️', target: '' })
  const save = async () => { if (!v.name.trim()) return; await add('savings', { ...v, name: v.name.trim(), target: Number(v.target) || 0 }); onClose() }
  return (
    <Sheet title="New savings jar" onClose={onClose}>
      <Field label="Saving for"><input {...bind('name')} placeholder="Japan trip" /></Field>
      <div className="field"><span className="field-l">Pick an icon</span><EmojiPick value={v.emoji} onChange={(e) => setV((s) => ({ ...s, emoji: e }))} options={['✈️', '🏠', '💍', '🎁', '🍜', '🐶', '🚗', '📱', '🎄', '🎂', '💰', '❤️']} /></div>
      <Field label="Goal amount (optional)" help="If you set an amount, the jar shows a progress bar. Leave it empty to just keep a running total of what each of you put in."><input type="number" inputMode="decimal" {...bind('target')} placeholder="50000" /></Field>
      <button className="btn block" onClick={save} disabled={!v.name.trim()}>Create jar</button>
    </Sheet>
  )
}

// ---------- split bills ----------
export function balance(bills) {
  const net = { '1': 0, '2': 0 }
  for (const b of bills) {
    const payer = b.data.paidBy, other = payer === '1' ? '2' : '1'
    const owed = b.data.share === 'half' ? b.data.amount / 2 : b.data.amount
    net[payer] += owed; net[other] -= owed
  }
  return net
}

function Split({ onAdd }) {
  const { list, add, settings, nameOf, remove } = useStore()
  const toast = useToast()
  const cur = settings.currency || '₱'
  const bills = list('bill')
  const net = balance(bills)
  const creditor = net['1'] > 0.005 ? '1' : net['2'] > 0.005 ? '2' : null
  const debtor = creditor === '1' ? '2' : '1'
  const amt = creditor ? net[creditor] : 0
  const settle = async () => {
    await add('bill', { label: 'Settled up', amount: Math.round(amt * 100) / 100, paidBy: debtor, share: 'full', settle: true, date: todayISO() })
    toast('Settled up')
  }
  return (
    <>
      <div className="balance">
        {creditor ? <><p className="small muted">{nameOf(debtor)} owes {nameOf(creditor)}</p><p className="display">{money(amt, cur)}</p>
          <button className="btn sm" onClick={settle}>Mark as settled</button></>
          : <><p className="display">All square</p><p className="small muted">Nobody owes anything.</p></>}
        <p className="tiny muted help-inline">How does this work?<Help label="How split bills work">Log every shared bill and who paid. The app keeps a running total of who owes who. When one of you pays the other back, tap “Mark as settled” and it goes back to zero.</Help></p>
      </div>
      {!bills.length ? <Empty title="No shared bills yet" text="Log groceries, dinners or rent and see who owes who." action={<button className="btn" onClick={onAdd}>Add a bill</button>} /> : (
        <div className="rows section">
          {bills.map((b) => (
            <div key={b.id} className="rowi">
              <span className="ic" aria-hidden="true"><Icon name={b.data.settle ? 'check' : 'coin'} /></span>
              <div className="grow">
                <div className="t">{b.data.label}</div>
                <div className="s">{b.data.settle ? `${nameOf(b.data.paidBy)} paid back` : `${nameOf(b.data.paidBy)} paid${b.data.share === 'half' ? ', split evenly' : `, for ${nameOf(b.data.paidBy === '1' ? '2' : '1')}`}`}, {fmt(b.data.date || b.created_at.slice(0, 10))}</div>
              </div>
              <span className="money">{money(b.data.amount, cur)}</span>
              <button className="icon-btn" onClick={() => remove(b.id)} aria-label="Delete bill"><Icon name="trash" /></button>
            </div>
          ))}
        </div>
      )}
    </>
  )
}

function BillSheet({ onClose }) {
  const { add, meSlot, settings } = useStore()
  const [v, setV, bind] = useForm({ label: '', amount: '', paidBy: meSlot, share: 'half', date: todayISO() })
  const save = async () => {
    if (!v.label.trim() || !(Number(v.amount) > 0)) return
    await add('bill', { ...v, label: v.label.trim(), amount: Number(v.amount) })
    onClose()
  }
  return (
    <Sheet title="Add a bill" onClose={onClose}>
      <Field label="What for"><input {...bind('label')} placeholder="Groceries" /></Field>
      <div className="two">
        <Field label="Amount"><input type="number" inputMode="decimal" {...bind('amount')} /></Field>
        <Field label="Date"><DateInput type="date" required {...bind('date')} /></Field>
      </div>
      <Field label="Who paid" help="The person who actually paid the bill. The app works out who owes who from there.">
        <div className="chips">{['1', '2'].map((s) => <button key={s} type="button" className={`chip ${v.paidBy === s ? 'on' : ''}`} onClick={() => setV({ ...v, paidBy: s })}>{s === '1' ? settings.name1 : settings.name2}</button>)}</div>
      </Field>
      <Field label="How to split" help={'Split evenly: each of you owes half. Paid it all for the other: the other person owes the full amount, for example when you paid for their dinner.'}>
        <div className="chips">
          <button type="button" className={`chip ${v.share === 'half' ? 'on' : ''}`} onClick={() => setV({ ...v, share: 'half' })}>Split evenly</button>
          <button type="button" className={`chip ${v.share === 'full' ? 'on' : ''}`} onClick={() => setV({ ...v, share: 'full' })}>Paid it all for the other</button>
        </div>
      </Field>
      <button className="btn block" onClick={save} disabled={!v.label.trim() || !(Number(v.amount) > 0)}>Add bill</button>
    </Sheet>
  )
}
