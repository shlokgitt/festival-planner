import { useEffect, useMemo, useRef, useState } from 'react'
import { EVENTS, VENUES, inr, label, simulate } from './planner'
import './App.css'
import './theme.css'

const STAGE_LABELS = [
  'Initial plan',
  'Speaker cancellation',
  'Budget reduction',
  'Venue closures',
  'Festival complete',
]

function SummaryCard({ label: title, value, detail }) {
  return (
    <article className="summary-card">
      <span>{title}</span>
      <strong>{value}</strong>
      {detail && <small>{detail}</small>}
    </article>
  )
}

function App() {
  const [loadProgress, setLoadProgress] = useState(() =>
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 100 : 0,
  )
  const [entered, setEntered] = useState(false)
  const [blockV04, setBlockV04] = useState(false)
  const [speakerCancels, setSpeakerCancels] = useState(true)
  const [budgetCut, setBudgetCut] = useState(true)
  const [venuesClose, setVenuesClose] = useState(true)
  const [reducedBudget, setReducedBudget] = useState(350000)
  const [shown, setShown] = useState(0)
  const [current, setCurrent] = useState(0)
  const [savedName, setSavedName] = useState('')
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')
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

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined

    const timer = window.setInterval(() => {
      setLoadProgress((progress) => {
        const next = Math.min(progress + 1, 100)
        if (next === 100) window.clearInterval(timer)
        return next
      })
    }, 22)

    return () => window.clearInterval(timer)
  }, [])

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
  const nextChange = STAGE_LABELS[shown + 1]
  const previewEvents = Object.entries(stage.plan)
    .sort(([, first], [, second]) => first.slot - second.slot)
    .slice(0, 3)

  const moveScene = (event) => {
    if (event.pointerType !== 'mouse') return
    const bounds = event.currentTarget.getBoundingClientRect()
    const horizontal = (event.clientX - bounds.left) / bounds.width - 0.5
    const vertical = (event.clientY - bounds.top) / bounds.height - 0.5
    event.currentTarget.style.setProperty('--light-x', `${(horizontal + 0.5) * 100}%`)
    event.currentTarget.style.setProperty('--light-y', `${(vertical + 0.5) * 100}%`)
    event.currentTarget.style.setProperty('--scene-rotate-x', `${-vertical * 4}deg`)
    event.currentTarget.style.setProperty('--scene-rotate-y', `${horizontal * 5}deg`)
    event.currentTarget.style.setProperty('--scene-x', `${horizontal * 12}px`)
    event.currentTarget.style.setProperty('--scene-y', `${vertical * 12}px`)
  }

  const resetScene = (event) => {
    event.currentTarget.style.setProperty('--light-x', '50%')
    event.currentTarget.style.setProperty('--light-y', '50%')
    event.currentTarget.style.setProperty('--scene-rotate-x', '0deg')
    event.currentTarget.style.setProperty('--scene-rotate-y', '0deg')
    event.currentTarget.style.setProperty('--scene-x', '0px')
    event.currentTarget.style.setProperty('--scene-y', '0px')
  }

  const tiltPreview = (event) => {
    if (event.pointerType !== 'mouse') return
    const bounds = event.currentTarget.getBoundingClientRect()
    const horizontal = (event.clientX - bounds.left) / bounds.width - 0.5
    const vertical = (event.clientY - bounds.top) / bounds.height - 0.5
    event.currentTarget.style.setProperty('--light-x', `${(horizontal + 0.5) * 100}%`)
    event.currentTarget.style.setProperty('--light-y', `${(vertical + 0.5) * 100}%`)
    event.currentTarget.style.setProperty('--tilt-x', `${-vertical * 9}deg`)
    event.currentTarget.style.setProperty('--tilt-y', `${horizontal * 10}deg`)
  }

  const resetPreviewTilt = (event) => {
    event.currentTarget.style.setProperty('--light-x', '50%')
    event.currentTarget.style.setProperty('--light-y', '50%')
    event.currentTarget.style.setProperty('--tilt-x', '0deg')
    event.currentTarget.style.setProperty('--tilt-y', '0deg')
  }

  const trackPanelLight = (event) => {
    if (event.pointerType !== 'mouse') return
    const bounds = event.currentTarget.getBoundingClientRect()
    event.currentTarget.style.setProperty('--light-x', `${((event.clientX - bounds.left) / bounds.width) * 100}%`)
    event.currentTarget.style.setProperty('--light-y', `${((event.clientY - bounds.top) / bounds.height) * 100}%`)
  }

  useEffect(() => {
    const elements = document.querySelectorAll('.reveal:not(.is-visible)')
    if (!('IntersectionObserver' in window)) {
      elements.forEach((element) => element.classList.add('is-visible'))
      return undefined
    }

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible')
          observer.unobserve(entry.target)
        }
      })
    }, { threshold: 0.12 })

    elements.forEach((element) => observer.observe(element))
    return () => observer.disconnect()
  }, [current, entered])

  const goTo = (index) => {
    setShown((existing) => Math.max(existing, index))
    setCurrent(index)
    requestAnimationFrame(() => plannerRef.current?.scrollIntoView({ behavior: 'smooth' }))
  }

  const reset = () => {
    setShown(0)
    setCurrent(0)
  }

  const getSession = () => ({
    version: 1,
    name: savedName || 'Untitled festival',
    savedAt: new Date().toISOString(),
    configuration: { blockV04, speakerCancels, budgetCut, venuesClose, reducedBudget },
  })

  const persistSession = () => {
    const name = savedName.trim()
    if (!name) {
      setNotice('Enter a name to save this plan.')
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
    reset()
    setNotice(`Loaded "${name}".`)
  }

  const exportSession = () => {
    const blob = new Blob([JSON.stringify(getSession(), null, 2)], {
      type: 'application/json',
    })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `${(savedName || 'festival-plan').trim().replace(/\s+/g, '-').toLowerCase()}.json`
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
        throw new Error('That file is not a festival plan export.')
      }
      setSavedName(session.name || file.name.replace(/\.json$/i, '') || 'Imported plan')
      setBlockV04(Boolean(configuration.blockV04))
      setSpeakerCancels(configuration.speakerCancels !== false)
      setBudgetCut(configuration.budgetCut !== false)
      setVenuesClose(configuration.venuesClose !== false)
      setReducedBudget(Number(configuration.reducedBudget) || 350000)
      reset()
      setNotice(`Imported "${session.name || file.name}".`)
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not import that JSON file.')
    } finally {
      event.target.value = ''
    }
  }

  const visibleEvents = Object.entries(EVENTS).filter(([eventId, event]) => {
    const plan = stage.plan[eventId]
    const status = !plan
      ? 'CANCELLED'
      : stage.status[eventId] === 'COMPLETED'
        ? 'COMPLETED'
        : moved.has(eventId)
          ? 'MOVED'
          : 'SCHEDULED'
    const matchesQuery = `${eventId} ${event.name}`.toLowerCase().includes(query.toLowerCase())
    return matchesQuery && (statusFilter === 'ALL' || status === statusFilter)
  })

  if (!entered) {
    return (
      <main className="loading-screen">
        <div className="loading-brand">U<span>●</span></div>
        <div className="loading-content">
          <p className="eyebrow">COLLEGE FESTIVAL PLANNER</p>
          <h1>Make room<br />for the moments.</h1>
          <p className="loading-description">
            Your schedule is coming together. Get ready to plan and adapt.
          </p>
          <div className="loading-meter">
            <div className="loading-meter-label">
              <span>{loadProgress === 100 ? 'Your planner is ready' : 'Preparing your planner'}</span>
              <span>{loadProgress}%</span>
            </div>
            <div
              className="loading-track"
              role="progressbar"
              aria-label="Preparing festival planner"
              aria-valuemin="0"
              aria-valuemax="100"
              aria-valuenow={loadProgress}
            >
              <span style={{ width: `${loadProgress}%` }} />
            </div>
          </div>
          {loadProgress === 100 && (
            <button className="button-primary enter-button" onClick={() => setEntered(true)}>
              Enter the planner <span aria-hidden="true">↗</span>
            </button>
          )}
        </div>
        <div className="loading-footer">
          <span>30 events</span><span>10 venues</span><span>50 volunteers</span>
        </div>
      </main>
    )
  }

  return (
    <main>
      <header className="page-header">
        <div>
          <a className="wordmark" href="#top" aria-label="Festival planner home">UTSAV <span>●</span></a>
        </div>
        <a className="header-link" href="#planner" onClick={(event) => {
          event.preventDefault()
          goTo(0)
        }}>Open planner <span aria-hidden="true">↘</span></a>
      </header>

      <section className="intro reveal" id="top">
        <div className="intro-copy">
          <p className="eyebrow">FESTIVAL PLANNING, MADE FLEXIBLE</p>
          <h1>A plan that<br />moves with you.</h1>
          <p>Build your schedule, then see how it adapts when the unexpected happens.</p>
          <button className="button-primary intro-button" onClick={() => goTo(0)}>
            Explore the schedule <span aria-hidden="true">↓</span>
          </button>
        </div>
        <div className="intro-visual" onPointerMove={moveScene} onPointerLeave={resetScene}>
          <div className="visual-orbit orbit-one" aria-hidden="true" />
          <div className="visual-orbit orbit-two" aria-hidden="true" />
          <div className="preview-float">
            <article
              className="floating-card schedule-preview"
              onPointerMove={tiltPreview}
              onPointerLeave={resetPreviewTilt}
            >
              <div className="preview-heading">
                <div>
                  <span className="preview-overline">PLANNING SNAPSHOT</span>
                  <h2>Festival schedule</h2>
                </div>
                <span className="preview-indicator" aria-label="Plan ready" />
              </div>
              <div className="preview-events">
                {previewEvents.map(([eventId, plan]) => (
                  <div className="preview-event" key={eventId}>
                    <span className="preview-time">{label(plan.slot)}</span>
                    <span className="preview-name">{EVENTS[eventId].name}</span>
                    <span className="preview-venue">{plan.venue}</span>
                  </div>
                ))}
              </div>
              <div className="preview-footer">
                <span>{stage.metrics.conf} events scheduled</span>
                <span>{inr(stage.metrics.remain)} left</span>
              </div>
            </article>
          </div>
          <div className="floating-stat stat-events">
            <span className="label-dot" />
            <div><strong>{stage.metrics.conf}/30</strong><small>events planned</small></div>
          </div>
          <div className="floating-stat stat-venues">
            <span className="stat-mark">↗</span>
            <div><strong>{inr(stage.metrics.remain)}</strong><small>budget available</small></div>
          </div>
        </div>
        <a className="scroll-cue" href="#planner" onClick={(event) => {
          event.preventDefault()
          goTo(0)
        }}>
          <span className="scroll-line" /> Scroll to explore
        </a>
      </section>

      <section className="planner-panel reveal" ref={plannerRef} id="planner" onPointerMove={trackPanelLight}>
        <div className="panel-heading">
          <div>
            <p className="eyebrow">SCHEDULE OVERVIEW</p>
            <h2>{stage.title}</h2>
          </div>
          <button className="button-secondary" onClick={reset}>Start over</button>
        </div>

        <nav
          className="progress"
          aria-label="Schedule stages"
          style={{ '--progress': `${(shown / (STAGE_LABELS.length - 1)) * 100}%` }}
        >
          {STAGE_LABELS.map((title, index) => (
            <button
              key={title}
              className={`progress-step ${index === current ? 'active' : ''} ${index < shown ? 'done' : ''}`}
              disabled={index > shown}
              aria-current={index === current ? 'step' : undefined}
              onClick={() => goTo(index)}
            >
              <span>{index < shown ? '✓' : index + 1}</span>
              {title}
            </button>
          ))}
        </nav>

        <div className="stage-message" key={`message-${current}`}>
          <p>{stage.note}</p>
          {shown < 4 && (
            <button className="button-primary" onClick={() => goTo(shown + 1)}>
              Apply next change: {nextChange}
            </button>
          )}
        </div>

        <div className="summary-grid">
          <SummaryCard
            key={`events-${current}`}
            label="Events on schedule"
            value={`${stage.metrics.conf} / 30`}
            detail={previous ? `${stage.metrics.conf - previous.conf >= 0 ? '+' : ''}${stage.metrics.conf - previous.conf} since previous stage` : 'Current plan'}
          />
          <SummaryCard key={`cost-${current}`} label="Total cost" value={inr(stage.metrics.spend)} detail={`Budget: ${inr(stage.metrics.budget)}`} />
          <SummaryCard key={`remaining-${current}`} label="Budget remaining" value={inr(stage.metrics.remain)} detail={stage.metrics.remain < 0 ? 'Over budget' : 'Available to spend'} />
          <SummaryCard key={`volunteers-${current}`} label="Unassigned volunteers" value={`${stage.metrics.idle} / 50`} detail="Volunteers with no shifts" />
        </div>

        {stage.errors.length > 0 && (
          <p className="validation-error" role="alert">
            Schedule needs attention: {stage.errors.join(', ')}
          </p>
        )}

        {current > 0 && current < 4 && (
          <section className="changes" aria-labelledby="changes-heading">
            <div className="section-heading">
              <h3 id="changes-heading">Changes at this stage</h3>
              <span>{stage.log.length} {stage.log.length === 1 ? 'change' : 'changes'}</span>
            </div>
            {stage.log.length ? (
              <ul>
                {stage.log.map((entry) => (
                  <li key={`${entry[0]}-${entry[1]}`}>
                    <span className={`change-tag ${entry[1].toLowerCase()}`}>{entry[1]}</span>
                    <strong>{entry[0]} · {EVENTS[entry[0]].name}</strong>
                    <span>{entry[2] && entry[3] ? `${entry[2]} → ${entry[3]}` : entry[5]}</span>
                    {entry[2] && entry[3] && <small>{entry[5]}</small>}
                  </li>
                ))}
              </ul>
            ) : <p className="empty-state">No events changed at this stage.</p>}
          </section>
        )}

        <section className="schedule" aria-labelledby="schedule-heading">
          <div className="section-heading schedule-heading">
            <div>
              <h3 id="schedule-heading">Event schedule</h3>
              <p>Search events or filter by status.</p>
            </div>
            <div className="table-filters">
              <label>
                <span className="sr-only">Search events</span>
                <input
                  type="search"
                  placeholder="Search events"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </label>
              <label>
                <span className="sr-only">Filter by status</span>
                <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                  <option value="ALL">All statuses</option>
                  <option value="SCHEDULED">Scheduled</option>
                  <option value="MOVED">Moved</option>
                  <option value="COMPLETED">Completed</option>
                  <option value="CANCELLED">Cancelled</option>
                </select>
              </label>
            </div>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Priority</th>
                  <th>Time</th>
                  <th>Venue</th>
                  <th>Volunteers</th>
                  <th>Status</th>
                  <th className="numeric">Cost</th>
                </tr>
              </thead>
              <tbody>
                {visibleEvents.length ? visibleEvents.map(([eventId, event], index) => {
                  const plan = stage.plan[eventId]
                  const status = !plan
                    ? 'CANCELLED'
                    : stage.status[eventId] === 'COMPLETED'
                      ? 'COMPLETED'
                      : moved.has(eventId)
                        ? 'MOVED'
                        : 'SCHEDULED'
                  return (
                    <tr className="schedule-row" style={{ '--row-index': index }} key={eventId}>
                      <td><span className="event-id">{eventId}</span><strong>{event.name}</strong></td>
                      <td>{event.priority} / 5</td>
                      <td>{plan ? label(plan.slot) : '—'}</td>
                      <td>{plan ? `${VENUES[plan.venue][0]} (${VENUES[plan.venue][1]})` : '—'}</td>
                      <td>{plan ? `${plan.vols.length} assigned` : `0 / ${event.minimum}`}</td>
                      <td><span className={`status-pill ${status.toLowerCase()}`}>{status.toLowerCase()}</span></td>
                      <td className="numeric">{plan ? inr(plan.cost) : '—'}</td>
                    </tr>
                  )
                }) : (
                  <tr><td className="empty-state" colSpan="7">No events match those filters.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <details className="settings">
          <summary>Plan settings and saved plans</summary>
          <div className="settings-content">
            <h3>Disruptions</h3>
            <div className="settings-grid">
              <label><input type="checkbox" checked={speakerCancels} onChange={(event) => setSpeakerCancels(event.target.checked)} /> Speaker cancels</label>
              <label><input type="checkbox" checked={budgetCut} onChange={(event) => setBudgetCut(event.target.checked)} /> Sponsor reduces budget</label>
              <label><input type="checkbox" checked={venuesClose} onChange={(event) => setVenuesClose(event.target.checked)} /> V03 and V06 close</label>
              <label><input type="checkbox" checked={blockV04} onChange={(event) => setBlockV04(event.target.checked)} /> V04 also unavailable at D2 14-16</label>
              <label className="budget-setting">
                New budget
                <input
                  type="number"
                  min="0"
                  step="5000"
                  value={reducedBudget}
                  disabled={!budgetCut}
                  onChange={(event) => setReducedBudget(Math.max(0, Number(event.target.value) || 0))}
                />
              </label>
            </div>

            <h3>Save or move a plan</h3>
            <div className="saved-plan-controls">
              <label>
                Plan name
                <input value={savedName} placeholder="For example, Spring festival" onChange={(event) => setSavedName(event.target.value)} />
              </label>
              <button className="button-secondary" onClick={persistSession}>Save in browser</button>
              <button className="button-secondary" onClick={exportSession}>Download JSON</button>
              <button className="button-secondary" onClick={() => fileRef.current?.click()}>Import JSON</button>
              <input ref={fileRef} className="hidden-file" type="file" accept=".json,application/json" onChange={importSession} />
              {Object.keys(savedSessions).length > 0 && (
                <label>
                  Load saved plan
                  <select defaultValue="" onChange={(event) => event.target.value && loadSession(event.target.value)}>
                    <option value="" disabled>Choose a saved plan</option>
                    {Object.keys(savedSessions).sort().map((name) => <option key={name}>{name}</option>)}
                  </select>
                </label>
              )}
            </div>
            {notice && <p className="session-notice" role="status">{notice}</p>}
          </div>
        </details>
      </section>

      <footer className="page-footer">
        Sample festival data · Each event takes one time slot · Completed events are not changed when replanning
      </footer>
    </main>
  )
}

export default App
