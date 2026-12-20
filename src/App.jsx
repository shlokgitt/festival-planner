import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { EVENTS, N, VENUES, inr, label, simulate } from './planner'
import './App.css'
import './theme.css'

const STAGE_LABELS = [
  'Initial plan',
  'Speaker cancellation',
  'Venue closures',
  'Budget reduction',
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

function normalizeManualChanges(value) {
  if (!Array.isArray(value)) return []
  return value.filter((change) => {
    if (!change || typeof change !== 'object') return false
    if (!Number.isInteger(change.stageIndex) || change.stageIndex < 0 || change.stageIndex > 3) {
      return false
    }
    if (typeof change.eventId !== 'string' || !EVENTS[change.eventId]) return false
    if (change.type === 'cancel') return true
    return change.type === 'move' &&
      Number.isInteger(change.slot) &&
      change.slot >= 0 &&
      change.slot < N &&
      typeof change.venue === 'string' &&
      Object.hasOwn(VENUES, change.venue)
  }).map((change) => change.type === 'cancel'
    ? {
        stageIndex: change.stageIndex,
        eventId: change.eventId,
        type: 'cancel',
        reason: typeof change.reason === 'string'
          ? change.reason.slice(0, 200)
          : 'manually cancelled by organizer',
      }
    : {
        stageIndex: change.stageIndex,
        eventId: change.eventId,
        type: 'move',
        slot: change.slot,
        venue: change.venue,
      })
}

function LaunchTransition({ step, target }) {
  const isSchedule = target === 'schedule'
  const heading = step >= 3
    ? isSchedule ? 'Your schedule is ready' : 'Your event page is ready'
    : isSchedule ? 'Opening your schedule' : 'Opening your event page'
  const steps = isSchedule
    ? [
        'Loading your event schedule',
        'Checking venue and volunteer conflicts',
        'Getting your schedule controls ready',
      ]
    : [
        'Building your schedule',
        'Checking venues and volunteers',
        'Preparing the event dashboard',
      ]

  return (
    <div className="launch-overlay" role="status" aria-live="polite">
      <section className={`launch-card${step >= 3 ? ' is-ready' : ''}`}>
        <div className="launch-card-heading">
          <span className="launch-mark">U<span>●</span></span>
          <div>
            <small>FESTIVAL PLANNER</small>
            <strong>{heading}</strong>
          </div>
          <span className="launch-live"><i /> LIVE</span>
        </div>
        <div className="launch-timeline">
          {steps.map((text, index) => {
            const complete = step > index
            const active = step === index
            return (
              <div
                className={`launch-step${complete ? ' complete' : ''}${active ? ' active' : ''}`}
                key={text}
              >
                <span className="launch-node">{complete ? '✓' : index + 1}</span>
                <span>{text}</span>
                <span className="launch-check" aria-hidden="true">{complete ? '✓' : ''}</span>
              </div>
            )
          })}
        </div>
        <div className="launch-footer">
          <span>{step >= 4 ? 'Ready to go' : 'Getting everything in place'}</span>
          <span className="launch-status-dot" />
        </div>
      </section>
    </div>
  )
}

function App() {
  const [loadProgress, setLoadProgress] = useState(() =>
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 100 : 0,
  )
  const [entered, setEntered] = useState(false)
  const [entering, setEntering] = useState(false)
  const [launchStep, setLaunchStep] = useState(0)
  const [launchTarget, setLaunchTarget] = useState(null)
  const [blockV04, setBlockV04] = useState(false)
  const [speakerCancels, setSpeakerCancels] = useState(true)
  const [budgetCut, setBudgetCut] = useState(true)
  const [venuesClose, setVenuesClose] = useState(true)
  const [reducedBudget, setReducedBudget] = useState(350000)
  const [shown, setShown] = useState(0)
  const [current, setCurrent] = useState(0)
  const [manualChanges, setManualChanges] = useState([])
  const [editingEvent, setEditingEvent] = useState(null)
  const [moveSlot, setMoveSlot] = useState('')
  const [moveVenue, setMoveVenue] = useState('')
  const [actionError, setActionError] = useState('')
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
  const launchTimersRef = useRef([])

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

  useEffect(() => () => {
    launchTimersRef.current.forEach((timer) => window.clearTimeout(timer))
  }, [])

  const stages = useMemo(
    () => simulate(blockV04, {
      speakerCancels,
      budgetCut,
      venuesClose,
      reducedBudget,
      manualChanges,
    }),
    [blockV04, speakerCancels, budgetCut, venuesClose, reducedBudget, manualChanges],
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
    setEditingEvent(null)
    setActionError('')
    requestAnimationFrame(() => plannerRef.current?.scrollIntoView({ behavior: 'smooth' }))
  }

  const reset = () => {
    setShown(0)
    setCurrent(0)
    setManualChanges([])
    setEditingEvent(null)
    setActionError('')
  }

  const startPlannerTransition = (target) => {
    if (entering) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      if (target === 'planner') setEntered(true)
      else goTo(0)
      return
    }

    setEntering(true)
    setLaunchTarget(target)
    setLaunchStep(0)
    launchTimersRef.current = [
      window.setTimeout(() => setLaunchStep(1), 460),
      window.setTimeout(() => setLaunchStep(2), 930),
      window.setTimeout(() => setLaunchStep(3), 1430),
      window.setTimeout(() => setLaunchStep(4), 1900),
      window.setTimeout(() => {
        setEntering(false)
        setLaunchTarget(null)
        setLaunchStep(0)
        if (target === 'planner') setEntered(true)
        else goTo(0)
      }, 2450),
    ]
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
      manualChanges,
    },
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
    setManualChanges(normalizeManualChanges(configuration.manualChanges))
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
      setManualChanges(normalizeManualChanges(configuration.manualChanges))
      setNotice(`Imported "${session.name || file.name}".`)
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not import that JSON file.')
    } finally {
      event.target.value = ''
    }
  }

  const recordManualChange = (change) => {
    setManualChanges((existing) => [
      ...existing.filter(
        (item) => item.stageIndex !== change.stageIndex || item.eventId !== change.eventId,
      ),
      change,
    ])
    setEditingEvent(null)
    setActionError('')
  }

  const cancelEvent = (eventId) => {
    if (!stage.plan[eventId] || stage.status[eventId] === 'COMPLETED') return
    if (!window.confirm(`Cancel ${EVENTS[eventId].name}? The schedule and budget will be recalculated.`)) {
      return
    }
    recordManualChange({
      stageIndex: current,
      eventId,
      type: 'cancel',
      reason: 'Manually cancelled by organizer',
    })
    setNotice(`${EVENTS[eventId].name} cancelled. The schedule has been recalculated.`)
  }

  const startMove = (eventId) => {
    const plan = stage.plan[eventId]
    if (!plan || stage.status[eventId] === 'COMPLETED') return
    setEditingEvent(eventId)
    setActionError('')
    setMoveSlot(String(plan.slot))
    setMoveVenue(plan.venue)
  }

  const venuesForMove = (eventId, slotValue) => {
    const event = EVENTS[eventId]
    const slot = Number(slotValue)
    const offered = stage.allowed[eventId]
    return Object.entries(VENUES)
      .filter(([venueId, [, capacity]]) =>
        capacity >= event.demand &&
        (!offered || offered.includes(venueId)) &&
        (stage.closed[venueId] == null || stage.closed[venueId] > slot) &&
        !stage.holds.includes(`${venueId}${slot}`) &&
        !Object.entries(stage.plan).some(([id, plan]) =>
          id !== eventId && plan.slot === slot && plan.venue === venueId,
        ),
      )
      .map(([venueId]) => venueId)
  }

  const slotsForMove = (eventId) => Array.from({ length: N }, (_, slot) => slot)
    .filter((slot) => slot >= Math.max(stage.now, EVENTS[eventId].window[0]) &&
      slot <= EVENTS[eventId].window[1])

  const applyMove = () => {
    if (!editingEvent || moveSlot === '') return
    const slot = Number(moveSlot)
    if (!venuesForMove(editingEvent, moveSlot).includes(moveVenue)) {
      setActionError('Choose a venue with enough seats that is available at the selected time.')
      return
    }
    if (stage.plan[editingEvent].slot === slot && stage.plan[editingEvent].venue === moveVenue) {
      setActionError('That event is already scheduled at this time and venue.')
      return
    }
    const change = {
      stageIndex: current,
      eventId: editingEvent,
      type: 'move',
      slot,
      venue: moveVenue,
    }
    const preview = simulate(blockV04, {
      speakerCancels,
      budgetCut,
      venuesClose,
      reducedBudget,
      manualChanges: [
        ...manualChanges.filter(
          (item) => item.stageIndex !== current || item.eventId !== editingEvent,
        ),
        change,
      ],
    })[current]
    const moveError = preview.errors.find((error) =>
      error.startsWith(`${editingEvent}: manual move`),
    )
    if (moveError) {
      setActionError(moveError)
      return
    }
    setActionError('')
    recordManualChange(change)
    setNotice(`${EVENTS[editingEvent].name} moved. The schedule has been validated.`)
  }

  const clearManualChanges = () => {
    setManualChanges([])
    setEditingEvent(null)
    setActionError('')
    setNotice('Manual changes cleared. Automatic scheduling is restored.')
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

  const launchOverlay = entering && launchTarget
    ? createPortal(
        <LaunchTransition step={launchStep} target={launchTarget} />,
        document.body,
      )
    : null

  if (!entered) {
    return (
      <main className={`loading-screen${entering ? ' is-entering' : ''}`}>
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
            <button
              className="button-primary enter-button"
              onClick={() => startPlannerTransition('planner')}
              disabled={entering}
            >
              Enter the planner <span aria-hidden="true">↗</span>
            </button>
          )}
        </div>
        <div className="loading-footer">
          <span>30 events</span><span>10 venues</span><span>50 volunteers</span>
        </div>
        {launchOverlay}
      </main>
    )
  }

  return (
    <main className="planner-app-enter">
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
          <button
            className="button-primary intro-button"
            onClick={() => startPlannerTransition('schedule')}
            disabled={entering}
          >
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

        <section className="case-score" aria-labelledby="score-heading">
          <div className="score-heading">
            <div>
              <p className="eyebrow">DEMO RUBRIC</p>
              <h3 id="score-heading">Case score estimate</h3>
            </div>
            <strong>{stage.score.total}<span> / 100</span></strong>
          </div>
          <div className="score-breakdown">
            {stage.score.categories.map((category) => {
              const percent = category.earned / category.possible * 100
              return (
                <div className="score-category" key={category.name}>
                  <div className="score-label">
                    <span>{category.name}</span>
                    <span>{category.earned} / {category.possible}</span>
                  </div>
                  <div
                    className="score-track"
                    role="progressbar"
                    aria-label={category.name}
                    aria-valuemin="0"
                    aria-valuemax={category.possible}
                    aria-valuenow={category.earned}
                  >
                    <span style={{ width: `${percent}%` }} />
                  </div>
                </div>
              )
            })}
          </div>
          <details className="score-method">
            <summary>How this estimate is calculated</summary>
            <p>
              Completion is proportional to feasible events completed. Budget efficiency compares
              event coverage with the share of budget spent. Resource allocation reflects volunteers
              assigned at least one shift. Disruption points accrue as the three updates are applied.
              Consistency points require clean validation and a change log matching the schedule.
            </p>
          </details>
        </section>

        {stage.errors.length > 0 && (
          <p className="validation-error" role="alert">
            Schedule needs attention: {stage.errors.join(', ')}
          </p>
        )}

        {current < 4 && (current > 0 || stage.log.length > 0) && (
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
              <p>Automatic replanning is on. Upcoming events can also be moved or cancelled manually.</p>
            </div>
            <div className="table-filters">
              {manualChanges.length > 0 && (
                <button className="button-secondary" onClick={clearManualChanges}>
                  Clear manual edits ({manualChanges.length})
                </button>
              )}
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
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleEvents.length ? visibleEvents.map(([eventId, event], index) => {
                  const plan = stage.plan[eventId]
                  const canEdit = Boolean(
                    plan && stage.status[eventId] !== 'COMPLETED' && plan.slot >= stage.now,
                  )
                  const isEditing = editingEvent === eventId
                  const validVenues = isEditing ? venuesForMove(eventId, moveSlot) : []
                  const status = !plan
                    ? 'CANCELLED'
                    : stage.status[eventId] === 'COMPLETED'
                      ? 'COMPLETED'
                      : moved.has(eventId)
                        ? 'MOVED'
                        : 'SCHEDULED'
                  const manuallyChanged = manualChanges.some(
                    (change) => change.eventId === eventId && change.stageIndex <= current,
                  )
                  return (
                    <tr className="schedule-row" style={{ '--row-index': index }} key={eventId}>
                      <td><span className="event-id">{eventId}</span><strong>{event.name}</strong></td>
                      <td>{event.priority} / 5</td>
                      <td>{plan ? label(plan.slot) : '—'}</td>
                      <td>{plan ? `${VENUES[plan.venue][0]} (${VENUES[plan.venue][1]})` : '—'}</td>
                      <td>{plan ? `${plan.vols.length} assigned` : `0 / ${event.minimum}`}</td>
                      <td>
                        <span className={`status-pill ${status.toLowerCase()}`}>{status.toLowerCase()}</span>
                        {manuallyChanged && <span className="manual-badge">manual</span>}
                      </td>
                      <td className="numeric">{plan ? inr(plan.cost) : '—'}</td>
                      <td className="event-actions">
                        {canEdit ? (
                          <div className="action-controls">
                            <button
                              className="button-secondary action-button"
                              onClick={() => {
                                if (isEditing) {
                                  setEditingEvent(null)
                                  setActionError('')
                                } else {
                                  startMove(eventId)
                                }
                              }}
                              aria-expanded={isEditing}
                            >
                              {isEditing ? 'Close' : 'Move'}
                            </button>
                            <button
                              className="button-secondary action-button cancel-action"
                              onClick={() => cancelEvent(eventId)}
                            >
                              Cancel
                            </button>
                            {isEditing && (
                              <div className="move-editor">
                                <label>
                                  New time
                                  <select value={moveSlot} onChange={(change) => {
                                    const nextSlot = change.target.value
                                    setMoveSlot(nextSlot)
                                    const options = venuesForMove(eventId, nextSlot)
                                    if (!options.includes(moveVenue)) setMoveVenue(options[0] || '')
                                  }}>
                                    {slotsForMove(eventId).map((slot) => (
                                      <option value={slot} key={slot}>{label(slot)}</option>
                                    ))}
                                  </select>
                                </label>
                                <label>
                                  Venue
                                  <select value={moveVenue} onChange={(change) => setMoveVenue(change.target.value)}>
                                    {validVenues.map((venueId) => (
                                      <option value={venueId} key={venueId}>
                                        {venueId} · {VENUES[venueId][0]} ({VENUES[venueId][1]} seats)
                                      </option>
                                    ))}
                                  </select>
                                </label>
                                {validVenues.length === 0 && (
                                  <small>No suitable venue is available at this time.</small>
                                )}
                                {actionError && <p className="move-error" role="alert">{actionError}</p>}
                                <button
                                  className="button-primary action-button"
                                  disabled={validVenues.length === 0}
                                  onClick={applyMove}
                                >
                                  Apply move
                                </button>
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="locked-label">
                            {stage.status[eventId] === 'COMPLETED' ? 'Locked · completed' : '—'}
                          </span>
                        )}
                      </td>
                    </tr>
                  )
                }) : (
                  <tr><td className="empty-state" colSpan="8">No events match those filters.</td></tr>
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
      {launchOverlay}
    </main>
  )
}

export default App
