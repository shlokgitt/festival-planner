import { useMemo, useRef, useState } from 'react'
import {
  EVENTS,
  VENUES,
  inr,
  label,
  simulate,
} from './planner'
import './App.css'

function Metric({ title, value, change }) {
  return (
    <div className="metric">
      <span>{title}</span>
      <strong>{value}</strong>
      {change !== undefined && (
        <small className={change > 0 ? 'positive' : change < 0 ? 'negative' : ''}>
          {change >= 0 ? '+' : ''}{change.toLocaleString('en-IN')}
        </small>
      )}
    </div>
  )
}

function App() {
  const [blockV04, setBlockV04] = useState(false)
  const [speakerCancels, setSpeakerCancels] = useState(true)
  const [budgetCut, setBudgetCut] = useState(true)
  const [venuesClose, setVenuesClose] = useState(true)
  const [reducedBudget, setReducedBudget] = useState(350000)
  const [shown, setShown] = useState(0)
  const [current, setCurrent] = useState(0)
  const [savedName, setSavedName] = useState('')
  const [savedSessions, setSavedSessions] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('utsav-darbar-sessions') || '{}')
    } catch {
      return {}
    }
  })
  const [notice, setNotice] = useState('')
  const plannerRef = useRef(null)
  const fileRef = useRef(null)

  const stages = useMemo(
    () => simulate(blockV04, {
      speakerCancels,
      budgetCut,
      venuesClose,
      reducedBudget,
    }),
    [blockV04, speakerCancels, budgetCut, venuesClose, reducedBudget],
  )
  const stage = stages[current]
  const moved = new Set(stage.log.filter((entry) => entry[1] === 'MOVED').map((entry) => entry[0]))
  const previous = stage.previous

  const difference = (value, previousValue) =>
    previous ? value - previousValue : undefined

  const goTo = (index) => {
    setShown((existing) => Math.max(existing, index))
    setCurrent(index)
    requestAnimationFrame(() => plannerRef.current?.scrollIntoView({ behavior: 'smooth' }))
  }

  const getSession = () => ({
    version: 1,
    name: savedName || 'Untitled festival',
    savedAt: new Date().toISOString(),
    configuration: {
      blockV04,
      speakerCancels,
      budgetCut,
      venuesClose,
      reducedBudget,
    },
  })

  const persistSession = () => {
    const name = savedName.trim()
    if (!name) {
      setNotice('Enter a session name before saving.')
      return
    }
    const next = { ...savedSessions, [name]: getSession() }
    localStorage.setItem('utsav-darbar-sessions', JSON.stringify(next))
    setSavedSessions(next)
    setNotice(`Saved "${name}" in this browser.`)
  }

  const loadSession = (name) => {
    const session = savedSessions[name]
    if (!session) return
    const configuration = session.configuration || {}
    setSavedName(name)
    setBlockV04(Boolean(configuration.blockV04))
    setSpeakerCancels(configuration.speakerCancels !== false)
    setBudgetCut(configuration.budgetCut !== false)
    setVenuesClose(configuration.venuesClose !== false)
    setReducedBudget(Number(configuration.reducedBudget) || 350000)
    setShown(0)
    setCurrent(0)
    setNotice(`Loaded "${name}".`)
  }

  const exportSession = () => {
    const blob = new Blob([JSON.stringify(getSession(), null, 2)], {
      type: 'application/json',
    })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `${(savedName || 'utsav-darbar').trim().replace(/\s+/g, '-').toLowerCase()}.json`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  const importSession = async (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    try {
      const session = JSON.parse(await file.text())
      const configuration = session.configuration
      if (!configuration || typeof configuration !== 'object') {
        throw new Error('The selected JSON is not a festival session export.')
      }
      setSavedName(session.name || file.name.replace(/\.json$/i, '') || 'Imported festival')
      setBlockV04(Boolean(configuration.blockV04))
      setSpeakerCancels(configuration.speakerCancels !== false)
      setBudgetCut(configuration.budgetCut !== false)
      setVenuesClose(configuration.venuesClose !== false)
      setReducedBudget(Number(configuration.reducedBudget) || 350000)
      setShown(0)
      setCurrent(0)
      setNotice(`Imported "${session.name || file.name}".`)
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not import this JSON file.')
    } finally {
      event.target.value = ''
    }
  }

  const applyNext = () => {
    if (shown >= 4) return
    goTo(shown + 1)
  }

  const reset = () => {
    setShown(0)
    setCurrent(0)
  }

  return (
    <main>
      <header className="site-header">
        <div className="crest" aria-hidden="true">⚜</div>
        <h1>Utsav Darbar</h1>
        <div className="tag">The Royal Festival Replanner</div>
      </header>
      <div className="ornament" aria-hidden="true" />

      <p className="subtitle">
        5,000 guests · 50 volunteers · 10 venues · 30 events · a treasury of INR 5,00,000.
        Issue each decree and watch the court adapt; events already held are sealed and never altered.
      </p>

      <section className="hero">
        <h2>Welcome</h2>
        <p className="lead">
          Plan a college festival, then watch the plan repair itself when things go wrong.
        </p>
        <div className="cta">
          <button className="primary" onClick={() => goTo(0)}>▶ Start the demo</button>
          <button onClick={() => goTo(4)}>Skip to final result</button>
          <button onClick={() => document.getElementById('how')?.scrollIntoView({ behavior: 'smooth' })}>
            How it works
          </button>
        </div>
      </section>

      <section className="steps" id="how">
        {[
          ['1', 'See the plan', '30 events are placed across 10 venues with enough volunteers and money.'],
          ['2', 'Apply updates', 'A speaker cancels, the sponsor cuts the budget, and two venues close.'],
          ['3', 'Read what changed', 'Every stage lists moves and cancellations with spend and remaining funds.'],
        ].map(([number, title, text]) => (
          <article className="step" key={number}>
            <i>{number}</i>
            <h3>{title}</h3>
            <p>{text}</p>
          </article>
        ))}
      </section>

      <p className="legend">
        Status colours:
        <span className="status completed">COMPLETED</span>
        <span className="status scheduled">SCHEDULED</span>
        <span className="status moved">MOVED</span>
        <span className="status cancelled">CANCELLED</span>
      </p>

      <div ref={plannerRef} id="planner">
        <div className="bar">
          {stages.map((item, index) => (
            <button
              key={item.title}
              className={index === current ? 'on' : ''}
              disabled={index > shown}
              onClick={() => goTo(index)}
            >
              {index === 0 ? 'Initial' : index === 4 ? 'Final' : `Update ${index}`}
            </button>
          ))}
          <button className="primary" disabled={shown >= 4} onClick={applyNext}>
            Apply next update ▶
          </button>
          <button onClick={reset}>Reset</button>
          <label className="what-if">
            <input
              type="checkbox"
              checked={blockV04}
              onChange={(event) => {
                setBlockV04(event.target.checked)
                setShown(0)
                setCurrent(0)
              }}
            />
            What-if: V04 unavailable at D2 14-16
          </label>
        </div>

        <h2>{stage.title}</h2>
        <div className="note">{stage.note}</div>

        <div className="metrics">
          <Metric
            title="Total spend"
            value={inr(stage.metrics.spend)}
            change={difference(stage.metrics.spend, previous?.spend)}
          />
          <Metric title="Budget" value={inr(stage.metrics.budget)} />
          <Metric title="Remaining funds" value={inr(stage.metrics.remain)} />
          <Metric
            title="Confirmed events"
            value={`${stage.metrics.conf}/30`}
            change={difference(stage.metrics.conf, previous?.conf)}
          />
          <Metric title="Completed" value={stage.metrics.done} />
          <Metric title="Cancelled" value={stage.metrics.canc} />
          <Metric
            title="Priority points"
            value={stage.metrics.pts}
            change={difference(stage.metrics.pts, previous?.pts)}
          />
          <Metric title="Volunteers with no shift" value={`${stage.metrics.idle}/50`} />
        </div>

        {stage.errors.length ? (
          <p className="error">Validator: {stage.errors.join(', ')}</p>
        ) : (
          <p className="check">
            ✓ Validator: capacity, time conflicts, minimum staffing, availability, cost arithmetic,
            budget and frozen completed events all pass.
          </p>
        )}

        <h2>Schedule</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Event</th>
                <th>P</th>
                <th>Slot</th>
                <th>Room (seats)</th>
                <th>Staff (min)</th>
                <th>Status</th>
                <th>Cost</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(EVENTS).map(([eventId, event]) => {
                const plan = stage.plan[eventId]
                if (!plan) {
                  return (
                    <tr key={eventId}>
                      <td>{eventId}</td>
                      <td>{event.name}</td>
                      <td>{event.priority}</td>
                      <td>-</td>
                      <td>-</td>
                      <td>0 ({event.minimum})</td>
                      <td className="status cancelled">CANCELLED</td>
                      <td>0</td>
                    </tr>
                  )
                }
                const status =
                  stage.status[eventId] === 'COMPLETED'
                    ? 'COMPLETED'
                    : moved.has(eventId)
                      ? 'MOVED'
                      : 'SCHEDULED'
                return (
                  <tr key={eventId}>
                    <td>{eventId}</td>
                    <td>{event.name}</td>
                    <td>{event.priority}</td>
                    <td>{label(plan.slot)}</td>
                    <td>{plan.venue} ({VENUES[plan.venue][1]})</td>
                    <td>
                      {plan.vols.length} ({event.minimum}):{' '}
                      {plan.vols.map((volunteer) => volunteer.slice(2)).join(',')}
                    </td>
                    <td className={`status ${status.toLowerCase()}`}>{status}</td>
                    <td>{plan.cost.toLocaleString('en-IN')}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {current > 0 && current < 4 && (
          <>
            <h2>Change log</h2>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Event</th>
                    <th>Change</th>
                    <th>From</th>
                    <th>To</th>
                    <th>Cost Δ</th>
                    <th>Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {stage.log.length ? stage.log.map((entry) => (
                    <tr key={`${entry[0]}-${entry[1]}`}>
                      <td>{entry[0]} {EVENTS[entry[0]].name}</td>
                      <td className={`status ${entry[1].toLowerCase()}`}>{entry[1]}</td>
                      <td>{entry[2]}</td>
                      <td>{entry[3]}</td>
                      <td>{`${entry[4] >= 0 ? '+' : ''}${entry[4].toLocaleString('en-IN')}`}</td>
                      <td className="reason">{entry[5]}</td>
                    </tr>
                  )) : (
                    <tr><td colSpan="6">No changes</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      <section className="footer">
        <div>
          <h3>Shipped in the 48-hour sprint</h3>
          <ul>
            <li>Constraint-based React planner</li>
            <li>Replanning that freezes completed events</li>
            <li>Three disruptions and a reasoned change log</li>
            <li>Built-in validation at every stage</li>
          </ul>
        </div>
        <div>
          <h3>Cut for time</h3>
          <ul>
            <li>Greedy search, not an optimal solver</li>
            <li>One-slot events and fixed disruptions</li>
            <li>Synthetic venue, event and volunteer data</li>
            <li>No file import or saved sessions</li>
          </ul>
        </div>
        <p>⚜ Hackathon prototype · all data is fictional ⚜</p>
      </section>
    </main>
  )
}

export default App
