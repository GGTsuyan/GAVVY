import { useStore } from '../lib/store'
import { addDays, fmt, todayISO } from '../lib/dates'
import { PageHead, useToast } from '../components/ui'

const GOAL = 8

export default function Wellness() {
  const { list, add, update, meSlot, partnerSlot, partner, settings, nameOf } = useStore()
  const toast = useToast()
  const today = todayISO()
  const logs = list('wellness')
  const get = (slot, date) => logs.find((l) => l.created_by === slot && l.data.date === date)
  const mine = get(meSlot, today)
  const theirs = get(partnerSlot, today)

  const save = async (patch) => {
    if (mine) await update(mine.id, patch)
    else await add('wellness', { date: today, water: 0, sleep: '', ...patch })
  }
  const nudge = async (e, t, msg) => { await add('nudge', { to: partnerSlot, e, t }); toast(msg) }
  const water = mine?.data.water || 0
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6))

  return (
    <>
      <PageHead title="Sleep & water" sub="Look after each other" />
      <div className="panel">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <b className="display" style={{ fontSize: '1.3rem' }}>Your water today</b>
          <span className="small muted">{water} of {GOAL} glasses</span>
        </div>
        <div className="glasses" role="group" aria-label="Glasses of water">
          {Array.from({ length: GOAL }, (_, i) => (
            <button key={i} className={i < water ? 'on' : ''} onClick={() => save({ water: i < water ? i : i + 1 })} aria-label={`${i + 1} glasses`}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z" /></svg>
            </button>
          ))}
        </div>
        <label className="field" style={{ marginTop: 14, marginBottom: 0 }}>
          <span>Hours slept last night</span>
          <input type="number" step="0.5" min="0" max="16" inputMode="decimal" key={mine?.data.sleep} defaultValue={mine?.data.sleep ?? ''}
            onBlur={(e) => { const n = e.target.value === '' ? '' : Number(e.target.value); if (n !== (mine?.data.sleep ?? '')) save({ sleep: n }) }} placeholder="7.5" />
        </label>
      </div>

      <section className="section">
        <div className={`mood-card p${partnerSlot}`}>
          <div className="nm">{partner} today</div>
          <p style={{ marginTop: 6 }}>💧 {theirs?.data.water || 0} of {GOAL} glasses{theirs?.data.sleep !== undefined && theirs?.data.sleep !== '' ? `, 🌙 ${theirs.data.sleep}h sleep` : ''}</p>
          <div className="row" style={{ marginTop: 12, flexWrap: 'wrap' }}>
            <button className="btn sm" onClick={() => nudge('💧', 'reminds you to drink water', `Reminded ${partner} to drink water`)}>Remind to drink water</button>
            <button className="btn ghost sm" onClick={() => nudge('🌙', 'says it is time to sleep', `Told ${partner} to get some sleep`)}>Tell to sleep</button>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="section-head"><h2>This week</h2>
          <div className="legend" style={{ margin: 0 }}><span><i className="sw b1" />{settings.name1}</span><span><i className="sw b2" />{settings.name2}</span></div>
        </div>
        <div className="panel">
          <div className="week-head small muted"><span /><span>Water (glasses)</span><span>Sleep (hours)</span></div>
          {week.map((d) => (
            <div key={d} className="week-row">
              <span className="tiny muted">{fmt(d, { weekday: 'short' })}</span>
              {['water', 'sleep'].map((k) => (
                <div key={k} className="week-bars">
                  {['1', '2'].map((slot) => {
                    const v = Number(get(slot, d)?.data[k]) || 0
                    const max = k === 'water' ? GOAL : 10
                    return <div key={slot} className="wb" title={`${nameOf(slot)}: ${v}${k === 'water' ? ' glasses' : 'h'}`}><i className={`b${slot}`} style={{ width: `${Math.min(100, (v / max) * 100)}%` }} /></div>
                  })}
                </div>
              ))}
            </div>
          ))}
        </div>
      </section>
    </>
  )
}
