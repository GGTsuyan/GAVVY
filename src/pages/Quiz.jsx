import { useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { Empty, Field, Icon, PageHead } from '../components/ui'

const LANGS = { W: 'Words of affirmation', A: 'Acts of service', G: 'Receiving gifts', T: 'Quality time', P: 'Physical touch' }
// Each pair: [statement, language] vs [statement, language]
const PAIRS = [
  [['I like hearing that I am appreciated', 'W'], ['I like it when you help me with chores', 'A']],
  [['A surprise gift makes my day', 'G'], ['A long uninterrupted talk makes my day', 'T']],
  [['I feel loved when you hug me', 'P'], ['I feel loved when you tell me you are proud of me', 'W']],
  [['I love when you take something off my plate', 'A'], ['I love a small thoughtful present', 'G']],
  [['Holding hands means a lot to me', 'P'], ['Doing something together means a lot to me', 'T']],
  [['Sweet texts matter to me', 'W'], ['Undivided attention matters to me', 'T']],
  [['Cuddles after a long day help most', 'P'], ['You handling dinner after a long day helps most', 'A']],
  [['A souvenir from your trip touches me', 'G'], ['A compliment out of nowhere touches me', 'W']],
  [['I want us to have regular date nights', 'T'], ['I want you to fix things before I ask', 'A']],
  [['A kiss hello is important to me', 'P'], ['Getting a little gift for no reason is important to me', 'G']],
  [['I feel close when you notice and praise my effort', 'W'], ['I feel close when we sit together, no phones', 'T']],
  [['You running an errand for me says love', 'A'], ['You sitting close to me says love', 'P']],
  [['I keep gifts and notes you gave me', 'G'], ['I remember the time we spent together most', 'T']],
  [['A massage when I am stressed helps', 'P'], ['Encouraging words when I am stressed help', 'W']],
  [['Help with something I dread feels loving', 'A'], ['A flower picked just for me feels loving', 'G']],
]
const KNOW_ME = [
  'My comfort food', 'My dream travel destination', 'My favorite color', 'What I would do with a free day',
  'My biggest pet peeve', 'My favorite movie', 'My go-to drink order', 'What scares me most',
  'My favorite way to be comforted', 'Song I could listen to forever', 'My dream job', 'My favorite memory of us',
]

export default function Quiz() {
  const [tab, setTab] = useState('love')
  return (
    <>
      <PageHead title="Quizzes" sub="Learn each other a little better" />
      <div className="seg" role="tablist">
        <button className={tab === 'love' ? 'on' : ''} onClick={() => setTab('love')} role="tab" aria-selected={tab === 'love'}>💞 Love languages</button>
        <button className={tab === 'know' ? 'on' : ''} onClick={() => setTab('know')} role="tab" aria-selected={tab === 'know'}>🧠 How well do you know me</button>
      </div>
      {tab === 'love' ? <LoveLanguages /> : <KnowMe />}
    </>
  )
}

function LoveLanguages() {
  const { list, add, update, meSlot, partnerSlot, partner, settings } = useStore()
  const results = list('lovelang')
  const mine = results.find((r) => r.created_by === meSlot)
  const theirs = results.find((r) => r.created_by === partnerSlot)
  const [taking, setTaking] = useState(!mine)
  const [i, setI] = useState(0)
  const [picks, setPicks] = useState([])

  const choose = async (lang) => {
    const next = [...picks, lang]
    if (next.length < PAIRS.length) { setPicks(next); setI(i + 1); return }
    const scores = Object.fromEntries(Object.keys(LANGS).map((k) => [k, next.filter((x) => x === k).length]))
    if (mine) await update(mine.id, { scores }); else await add('lovelang', { scores })
    setTaking(false); setPicks([]); setI(0)
  }

  if (taking) {
    const [a, b] = PAIRS[i]
    return (
      <div className="panel">
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}><span className="small muted">Question {i + 1} of {PAIRS.length}</span>{mine && <button className="link" onClick={() => setTaking(false)}>Cancel</button>}</div>
        <div className="progress" style={{ marginBottom: 18 }}><i style={{ width: `${(i / PAIRS.length) * 100}%` }} /></div>
        <p className="display ital" style={{ fontSize: '1.4rem', marginBottom: 14 }}>Which feels more true?</p>
        <div style={{ display: 'grid', gap: 10 }}>
          <button className="choice" onClick={() => choose(a[1])}>{a[0]}</button>
          <button className="choice" onClick={() => choose(b[1])}>{b[0]}</button>
        </div>
      </div>
    )
  }

  const top = (r) => r && Object.entries(r.data.scores).sort((x, y) => y[1] - x[1])[0][0]
  return (
    <>
      <div className="duo">
        {[[meSlot, 'You', mine], [partnerSlot, partner, theirs]].map(([slot, name, r]) => (
          <div key={slot} className={`mood-card p${slot}`}>
            <div className="nm">{name}</div>
            <div className="display" style={{ fontSize: '1.3rem', fontWeight: 600, marginTop: 6 }}>{r ? LANGS[top(r)] : 'Not taken yet'}</div>
          </div>
        ))}
      </div>
      <div className="panel section">
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 12, flexWrap: 'wrap' }}>
          <b className="display" style={{ fontSize: '1.2rem' }}>Side by side</b>
          <div className="legend" style={{ margin: 0 }}><span><i className="sw b1" />{settings.name1}</span><span><i className="sw b2" />{settings.name2}</span></div>
        </div>
        {Object.entries(LANGS).map(([k, label]) => (
          <div key={k} className="ll-row">
            <span className="small">{label}</span>
            {['1', '2'].map((slot) => {
              const r = results.find((x) => x.created_by === slot)
              const v = r ? r.data.scores[k] : 0
              return <div key={slot} className="ll-track" title={`${slot === '1' ? settings.name1 : settings.name2}: ${v} of 6`}><i className={`b${slot}`} style={{ width: `${(v / 6) * 100}%` }} /><span className="tiny muted">{r ? v : ''}</span></div>
            })}
          </div>
        ))}
      </div>
      <button className="btn ghost block section" onClick={() => setTaking(true)}>{mine ? 'Retake the quiz' : 'Take the quiz'}</button>
    </>
  )
}

function KnowMe() {
  const { list, add, update, meSlot, partnerSlot, partner } = useStore()
  const about = list('aboutme')
  const guesses = list('guess')
  const myAnswers = Object.fromEntries(about.filter((a) => a.created_by === meSlot).map((a) => [a.data.q, a]))
  const theirAnswers = Object.fromEntries(about.filter((a) => a.created_by === partnerSlot).map((a) => [a.data.q, a]))
  const myGuesses = Object.fromEntries(guesses.filter((g) => g.created_by === meSlot).map((g) => [g.data.q, g]))
  const theirGuesses = guesses.filter((g) => g.created_by === partnerSlot)
  const [mode, setMode] = useState('guess')
  const [draft, setDraft] = useState({})

  const toGuess = KNOW_ME.filter((q) => theirAnswers[q])
  const score = Object.values(myGuesses).filter((g) => g.data.correct).length
  const judged = Object.values(myGuesses).filter((g) => g.data.correct !== undefined).length
  const theirScore = theirGuesses.filter((g) => g.data.correct).length

  const saveAbout = async (q) => {
    const a = (draft[q] || '').trim(); if (!a) return
    if (myAnswers[q]) await update(myAnswers[q].id, { a }); else await add('aboutme', { q, a })
    setDraft({ ...draft, [q]: '' })
  }
  const saveGuess = async (q) => {
    const g = (draft[q] || '').trim(); if (!g) return
    await add('guess', { q, guess: g })
    setDraft({ ...draft, [q]: '' })
  }

  return (
    <>
      <div className="stat-row" style={{ marginBottom: 16 }}>
        <div><div className="v">{judged ? `${score}/${judged}` : '–'}</div><div className="k">you know {partner}</div></div>
        <div><div className="v">{theirGuesses.length ? `${theirScore}/${theirGuesses.filter((g) => g.data.correct !== undefined).length}` : '–'}</div><div className="k">{partner} knows you</div></div>
        <div><div className="v">{Object.keys(myAnswers).length}/{KNOW_ME.length}</div><div className="k">your answers</div></div>
      </div>
      <div className="seg">
        <button className={mode === 'guess' ? 'on' : ''} onClick={() => setMode('guess')}>Guess {partner}</button>
        <button className={mode === 'about' ? 'on' : ''} onClick={() => setMode('about')}>About me</button>
      </div>
      {mode === 'about' ? (
        <div className="rows">
          {KNOW_ME.map((q) => (
            <div key={q} className="rowi" style={{ display: 'block' }}>
              <div className="t">{q}</div>
              {myAnswers[q] && !(q in draft && draft[q] !== '') ? (
                <div className="row"><span className="grow s">{myAnswers[q].data.a}</span><button className="link" onClick={() => setDraft({ ...draft, [q]: myAnswers[q].data.a })}>Edit</button></div>
              ) : (
                <div className="row" style={{ marginTop: 6 }}>
                  <input className="input grow" value={draft[q] || ''} onChange={(e) => setDraft({ ...draft, [q]: e.target.value })} placeholder="Your answer" aria-label={q} />
                  <button className="btn sm" onClick={() => saveAbout(q)} disabled={!(draft[q] || '').trim()}>Save</button>
                </div>
              )}
            </div>
          ))}
        </div>
      ) : !toGuess.length ? (
        <Empty emoji="🧠" title={`${partner} hasn't answered yet`} text={`Once ${partner} fills in "About me", you can guess. Fill in yours meanwhile.`} />
      ) : (
        <div className="rows">
          {toGuess.map((q) => {
            const g = myGuesses[q]
            return (
              <div key={q} className="rowi" style={{ display: 'block' }}>
                <div className="t">{q.replace('My', `${partner}'s`).replace('I ', `${partner} `).replace(' me ', ` ${partner} `).replace(' us', ' you two')}</div>
                {!g ? (
                  <div className="row" style={{ marginTop: 6 }}>
                    <input className="input grow" value={draft[q] || ''} onChange={(e) => setDraft({ ...draft, [q]: e.target.value })} placeholder="Your guess" aria-label={`Guess: ${q}`} />
                    <button className="btn sm" onClick={() => saveGuess(q)} disabled={!(draft[q] || '').trim()}>Guess</button>
                  </div>
                ) : (
                  <div style={{ marginTop: 6 }}>
                    <div className="s">You guessed: <b style={{ color: 'var(--ink)' }}>{g.data.guess}</b></div>
                    <div className="s">{partner} said: <b style={{ color: 'var(--ink)' }}>{theirAnswers[q].data.a}</b></div>
                    {g.data.correct === undefined ? (
                      <div className="row" style={{ marginTop: 8 }}>
                        <button className="btn sm" onClick={() => update(g.id, { correct: true })}><Icon name="check" />Got it</button>
                        <button className="btn ghost sm" onClick={() => update(g.id, { correct: false })}>Missed</button>
                      </div>
                    ) : <div className="tiny" style={{ marginTop: 4, color: g.data.correct ? 'var(--ok)' : 'var(--muted)' }}>{g.data.correct ? 'Got it ✓' : 'Missed'}</div>}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </>
  )
}
