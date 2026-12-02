import { useState } from 'react'
import { useStore } from '../lib/store'
import { isCloud } from '../lib/supabase'
import { Moth } from '../components/sigils'

const PIN_LEN = 6

export default function Login() {
  const { authed, signIn, setMe, settings } = useStore()
  const [pin, setPin] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  if (authed) {
    return (
      <div className="login">
        <div>
          <div className="login-art"><img src="/us.webp" alt="" width="832" height="858" /></div>
          <h1 style={{ fontSize: '3rem' }}>Who's here?</h1>
          <p className="sub">This phone will remember you.</p>
          <div className="pick">
            <button className="p1" onClick={() => setMe('1')}>{settings.name1}</button>
            <button className="p2" onClick={() => setMe('2')}>{settings.name2}</button>
          </div>
        </div>
      </div>
    )
  }

  const press = async (d) => {
    if (busy) return
    setErr('')
    const next = (pin + d).slice(0, PIN_LEN)
    setPin(next)
    if (next.length === PIN_LEN) {
      setBusy(true)
      try { await signIn(next) } catch (e) { setErr(e.message); setPin('') }
      setBusy(false)
    }
  }

  return (
    <div className="login">
      <div>
        <Moth size={84} className="login-moth" />
        <h1>Gavvy</h1>
        <p className="sub">{isCloud ? 'Enter our PIN' : 'Local mode: enter any 6 digits'}</p>
        <div className={`pin-dots ${err ? 'shake' : ''}`} aria-label={`${pin.length} of ${PIN_LEN} digits`}>
          {Array.from({ length: PIN_LEN }, (_, i) => <i key={i} className={i < pin.length ? 'on' : ''} />)}
        </div>
        <p role="alert" className="small" style={{ color: 'var(--danger)', minHeight: 22, marginTop: -14, marginBottom: 8 }}>{err}</p>
        <div className="keypad">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => <button key={n} onClick={() => press(String(n))}>{n}</button>)}
          <span />
          <button onClick={() => press('0')}>0</button>
          <button className="plain" onClick={() => setPin((p) => p.slice(0, -1))} aria-label="Delete digit">Delete</button>
        </div>
      </div>
    </div>
  )
}
