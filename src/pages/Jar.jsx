import { useState } from 'react'
import { useStore } from '../lib/store'
import { fmt } from '../lib/dates'
import { Icon, PageHead, Sheet, useToast, useNewParam } from '../components/ui'

const PROMPTS = ['I love the way you…', 'My favorite memory of us is…', 'You make me feel…', 'I am proud of you because…', 'The cutest thing you do is…', 'I can’t wait to…']

export default function Jar() {
  const { list, add, update, meSlot, partnerSlot, partner } = useStore()
  const toast = useToast()
  const notes = list('jar-note')
  const mineWaiting = notes.filter((n) => n.data.to === meSlot && !n.data.opened)
  const mineOpened = notes.filter((n) => n.data.to === meSlot && n.data.opened).sort((a, b) => (b.data.openedAt || '').localeCompare(a.data.openedAt || ''))
  const theirsWaiting = notes.filter((n) => n.data.to === partnerSlot && !n.data.opened).length
  const [text, setText] = useState('')
  useNewParam(() => setTimeout(() => { const t = document.querySelector('textarea[aria-label="Note"]'); t?.scrollIntoView({ block: 'center' }); t?.focus() }, 50))
  const [pulled, setPulled] = useState(null)

  const pull = () => {
    const n = mineWaiting[Math.floor(Math.random() * mineWaiting.length)]
    setPulled(n)
    update(n.id, { opened: true, openedAt: new Date().toISOString() })
  }
  const drop = async () => {
    if (!text.trim()) return
    await add('jar-note', { to: partnerSlot, text: text.trim(), opened: false })
    setText('')
    toast(`Dropped into ${partner}'s jar`)
  }

  return (
    <>
      <PageHead title="Love jar" sub={`Little notes for each other. Pull one out whenever you need it.`} />
      <div className="jar-wrap">
        <div className="jar" aria-label={`${mineWaiting.length} notes in your jar`}>
          <div className="lid" />
          <div className="glass">
            {Array.from({ length: Math.min(mineWaiting.length, 18) }, (_, i) => <i key={i} style={{ '--r': `${(i * 37) % 50 - 25}deg`, '--x': `${(i * 23) % 70}%`, '--y': `${Math.floor(i / 4) * 16}px` }} />)}
          </div>
        </div>
        <p className="display" style={{ fontSize: '1.4rem', marginTop: 12 }}>{mineWaiting.length ? `${mineWaiting.length} note${mineWaiting.length === 1 ? '' : 's'} from ${partner}` : 'Your jar is empty'}</p>
        <button className="btn" style={{ marginTop: 12 }} onClick={pull} disabled={!mineWaiting.length}>Pull a note</button>
      </div>

      <section className="section">
        <div className="section-head"><h2>Fill {partner}'s jar</h2><span className="small muted">{theirsWaiting} waiting</span></div>
        <div className="chips" style={{ marginBottom: 10 }}>{PROMPTS.map((p) => <button key={p} className="chip" onClick={() => setText(p.replace('…', ' '))}>{p}</button>)}</div>
        <textarea className="input" style={{ minHeight: 90 }} value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a little note" aria-label="Note" />
        <button className="btn block" style={{ marginTop: 10 }} onClick={drop} disabled={!text.trim()}><Icon name="heart" />Drop it in</button>
      </section>

      {mineOpened.length > 0 && (
        <section className="section">
          <div className="section-head"><h2>Notes you've opened</h2></div>
          <div className="rows">{mineOpened.map((n) => <div key={n.id} className="rowi"><div><div className="t display ital" style={{ fontSize: '1.15rem' }}>{n.data.text}</div><div className="s">{fmt((n.data.openedAt || n.created_at).slice(0, 10))}</div></div></div>)}</div>
        </section>
      )}
      {pulled && (
        <Sheet title={`From ${partner}`} onClose={() => setPulled(null)}>
          <div className="letter-body" style={{ textAlign: 'center', fontSize: '1.6rem' }}>{pulled.data.text}</div>
          <button className="btn block" onClick={() => setPulled(null)}>Keep it</button>
        </Sheet>
      )}
    </>
  )
}
