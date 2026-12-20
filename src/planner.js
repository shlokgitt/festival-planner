export const N = 12
export const TIMES = ['09-11', '11-13', '14-16', '16-18']
export const RATE = 150
export const MAX_LOAD = 6
export const DIST_PEN = 1500
export const INF = 10 ** 12

export const VENUES = {
  V01: ['Main Auditorium', 1500, 18000],
  V02: ['Open Air Theatre', 1000, 12000],
  V03: ['Seminar Hall A', 250, 5500],
  V04: ['Seminar Hall B', 220, 7000],
  V05: ['Lecture Hall 1', 120, 2500],
  V06: ['Lecture Hall 2', 150, 3000],
  V07: ['Computer Lab', 80, 2000],
  V08: ['Sports Arena', 800, 9000],
  V09: ['Food Court Stage', 180, 3500],
  V10: ['Conference Room', 60, 1500],
}

export const EVENTS = {}
const ev = (id, name, demand, priority, minimum, base, preferred, window = [0, 11]) => {
  EVENTS[id] = { name, demand, priority, minimum, base, preferred, window }
}

ev('E01', 'Inauguration', 1400, 5, 6, 15000, 0)
ev('E02', 'Keynote: AI for Bharat', 900, 5, 5, 18000, 1)
ev('E03', 'Battle of Bands', 950, 4, 6, 22000, 3)
ev('E04', 'Classical Dance Night', 700, 3, 5, 9000, 7)
ev('E05', 'Hackathon Kickoff', 220, 4, 3, 4000, 1)
ev('E06', 'Coding Contest', 70, 3, 2, 2500, 2)
ev('E07', 'Robotics Showcase', 240, 3, 3, 6000, 4)
ev('E08', 'Photography Exhibit', 150, 2, 2, 2000, 5)
ev('E09', 'Women in Tech Talk', 200, 4, 3, 7000, 5)
ev('E10', 'Startup Pitch', 180, 3, 3, 5000, 5)
ev('E11', 'Quiz Bowl', 100, 2, 2, 1500, 2)
ev('E12', 'Open Mic', 180, 2, 2, 2500, 7)
ev('E13', 'Film Screening', 120, 2, 2, 3000, 8)
ev('E14', 'Robotics Workshop', 200, 4, 4, 9000, 6, [6, 11])
ev('E15', 'Gaming Arena', 230, 3, 4, 6000, 9)
ev('E16', 'Food Fest', 600, 3, 5, 8000, 4)
ev('E17', 'Debate', 120, 2, 2, 1200, 3)
ev('E18', 'Alumni Meet', 150, 2, 2, 3500, 10)
ev('E19', 'Fashion Show', 800, 4, 6, 16000, 11)
ev('E20', 'Tech Expo', 500, 3, 5, 12000, 8)
ev('E21', 'Art Workshop', 60, 2, 2, 1800, 4)
ev('E22', 'Poetry Slam', 100, 2, 2, 1000, 9)
ev('E23', 'Cultural Parade', 1000, 4, 6, 8000, 2)
ev('E24', 'DJ Night', 1500, 4, 7, 24000, 10)
ev('E25', 'Treasure Hunt', 80, 2, 2, 1500, 10)
ev('E26', 'AI/ML Panel', 200, 3, 3, 6000, 10)
ev('E27', 'Career Fair', 450, 4, 5, 10000, 8)
ev('E28', 'Yoga & Wellness', 100, 1, 2, 1000, 0)
ev('E29', 'Closing Ceremony', 1300, 5, 6, 12000, 11)
ev('E30', 'Awards & Prizes', 350, 3, 3, 3000, 11)

export const VOLS = Array.from({ length: 50 }, (_, i) => `VL${String(i + 1).padStart(2, '0')}`)
export const AVAIL = VOLS.map((_, i) => {
  const k = i % 5
  return (slot) =>
    k === 0 ||
    (k === 1 && slot % 4 < 2) ||
    (k === 2 && slot % 4 >= 2) ||
    (k === 3 && slot < 8) ||
    (k === 4 && slot >= 4)
})

export const label = (slot) => `D${Math.floor(slot / 4) + 1} ${TIMES[slot % 4]}`
export const inr = (n) => `INR ${Math.round(n).toLocaleString('en-IN')}`
export const cost = (eventId, venueId, staffCount) =>
  EVENTS[eventId].base + VENUES[venueId][2] + staffCount * RATE

const clone = (value) => JSON.parse(JSON.stringify(value))
export const spend = (state) =>
  Object.values(state.plan).reduce((total, plan) => total + plan.cost, 0)

function occ(plan) {
  const venueBusy = {}
  const volunteerBusy = {}
  const load = {}

  for (const [eventId, p] of Object.entries(plan)) {
    venueBusy[`${p.slot}${p.venue}`] = eventId
    for (const volunteer of p.vols) {
      volunteerBusy[`${p.slot}${volunteer}`] = eventId
      load[volunteer] = (load[volunteer] || 0) + 1
    }
  }
  return { venueBusy, volunteerBusy, load }
}

function find(state, eventId, now, preferred, previousVols, left, constraints = {}) {
  const event = EVENTS[eventId]
  const { venueBusy, volunteerBusy, load } = occ(state.plan)
  let best = null
  const allowed = state.allow[eventId] || Object.keys(VENUES)
  const venues = constraints.venue ? allowed.filter((id) => id === constraints.venue) : allowed
  const firstSlot = Math.max(now, event.window[0], constraints.slot ?? 0)
  const lastSlot = Math.min(event.window[1], constraints.slot ?? N - 1)

  for (let slot = firstSlot; slot <= lastSlot; slot += 1) {
    const free = VOLS.filter(
      (volunteer, i) =>
        AVAIL[i](slot) &&
        !volunteerBusy[`${slot}${volunteer}`] &&
        (load[volunteer] || 0) < MAX_LOAD,
    )
    if (free.length < event.minimum) continue

    for (const venueId of venues) {
      if (
        VENUES[venueId][1] < event.demand ||
        (state.closed[venueId] ?? INF) <= slot ||
        state.holds.has(`${venueId}${slot}`) ||
        venueBusy[`${slot}${venueId}`]
      ) continue

      const nextCost = cost(eventId, venueId, event.minimum)
      if (left != null && nextCost > left) continue
      const score = nextCost + DIST_PEN * Math.abs(slot - preferred)
      if (!best || score < best.score) {
        best = { score, slot, venueId, cost: nextCost, free }
      }
    }
  }

  if (!best) return null
  const staff = [...best.free].sort((a, b) => {
    const previousDifference =
      (previousVols.includes(a) ? 0 : 1) - (previousVols.includes(b) ? 0 : 1)
    if (previousDifference) return previousDifference
    const loadDifference = (load[a] || 0) - (load[b] || 0)
    if (loadDifference) return loadDifference
    return a.localeCompare(b)
  }).slice(0, event.minimum)

  return { slot: best.slot, venue: best.venueId, vols: staff, cost: best.cost }
}

function explain(state, eventId, slot) {
  const event = EVENTS[eventId]
  const { venueBusy } = occ(state.plan)
  return (state.allow[eventId] || []).map((venueId) => {
    const [, capacity] = VENUES[venueId]
    if (capacity < event.demand) {
      return `${venueId} ${capacity} seats < ${event.demand} needed → rejected`
    }
    if (
      (state.closed[venueId] ?? INF) <= slot ||
      state.holds.has(`${venueId}${slot}`)
    ) {
      return `${venueId} unavailable at ${label(slot)}`
    }
    if (venueBusy[`${slot}${venueId}`]) {
      return `${venueId} busy at ${label(slot)}`
    }
    return `${venueId} ${capacity} seats fits`
  }).join('; ')
}

function replan(state, now, before, manualChanges = []) {
  for (const [eventId, plan] of Object.entries(state.plan)) {
    if (plan.slot < now) state.status[eventId] = 'COMPLETED'
  }

  const pending = []
  for (const eventId of Object.keys(state.plan)) {
    if (state.status[eventId] === 'COMPLETED') continue
    const plan = state.plan[eventId]
    let cause = null
    if ((state.closed[plan.venue] ?? INF) <= plan.slot) {
      cause = `${VENUES[plan.venue][0]} (${plan.venue}) closed from ${label(state.closed[plan.venue])}`
    } else if (state.holds.has(`${plan.venue}${plan.slot}`)) {
      cause = `${plan.venue} on hold`
    }
    if (cause) {
      pending.push([eventId, plan.slot, plan.vols, cause])
      delete state.plan[eventId]
    }
  }

  for (const eventId in EVENTS) {
    if (!state.plan[eventId] && state.status[eventId] === 'UNPLANNED' && !state.hard[eventId]) {
      pending.push([eventId, EVENTS[eventId].preferred, [], 'initial placement'])
    }
  }

  while (spend(state) > state.budget) {
    const upcoming = Object.keys(state.plan).filter((id) => state.status[id] !== 'COMPLETED')
    if (!upcoming.length) break
    const lowest = [...upcoming].sort((a, b) =>
      EVENTS[a].priority - EVENTS[b].priority ||
      state.plan[b].cost - state.plan[a].cost ||
      a.localeCompare(b),
    )[0]
    state.why[lowest] =
      `budget cut to ${inr(state.budget)}: lowest priority (P${EVENTS[lowest].priority}) per rupee`
    state.status[lowest] = 'CANCELLED'
    delete state.plan[lowest]
  }

  pending.sort((a, b) =>
    EVENTS[b[0]].priority - EVENTS[a[0]].priority ||
    a[0].localeCompare(b[0]),
  )

  for (const [eventId, preferred, previousVols, cause] of pending) {
    const left = state.budget - spend(state)
    const extra = state.allow[eventId] ? explain(state, eventId, preferred) : ''
    let placed = find(state, eventId, now, preferred, previousVols, left)

    if (!placed) {
      const cheapest = find(state, eventId, now, preferred, previousVols, null)
      if (cheapest && cheapest.cost > left) {
        const candidates = Object.keys(state.plan)
          .filter((id) =>
            state.status[id] !== 'COMPLETED' &&
            EVENTS[id].priority < EVENTS[eventId].priority,
          )
          .sort((a, b) =>
            EVENTS[a].priority - EVENTS[b].priority ||
            state.plan[b].cost - state.plan[a].cost ||
            a.localeCompare(b),
          )

        const needed = cheapest.cost - left
        let freed = 0
        const drop = []
        for (const id of candidates) {
          if (freed >= needed) break
          drop.push(id)
          freed += state.plan[id].cost
        }

        if (freed >= needed) {
          for (const id of drop) {
            state.why[id] =
              `funds reallocated to higher-priority ${eventId} (P${EVENTS[eventId].priority})`
            state.status[id] = 'CANCELLED'
            delete state.plan[id]
          }
          placed = find(
            state,
            eventId,
            now,
            preferred,
            previousVols,
            state.budget - spend(state),
          )
        }
      }
    }

    if (!placed) {
      state.status[eventId] = 'CANCELLED'
      state.why[eventId] =
        `${cause}; no feasible slot/room/staff within ${inr(state.budget - spend(state))}`
      continue
    }

    state.plan[eventId] = placed
    state.status[eventId] = 'SCHEDULED'
    if (cause !== 'initial placement') {
      state.why[eventId] = cause + (extra ? `; ${extra}` : '')
    }
  }

  const logBefore = Object.keys(before).length > 0 || manualChanges.length === 0
    ? before
    : clone(state.plan)
  const manualErrors = []
  for (const change of manualChanges) {
    const eventId = change.eventId
    if (!EVENTS[eventId] || !state.plan[eventId]) {
      manualErrors.push(`${eventId}: manual change skipped because the event is not scheduled`)
      continue
    }
    if (state.status[eventId] === 'COMPLETED' || state.plan[eventId].slot < now) {
      manualErrors.push(`${eventId}: completed events cannot be changed`)
      continue
    }

    if (change.type === 'cancel') {
      delete state.plan[eventId]
      state.status[eventId] = 'CANCELLED'
      state.why[eventId] = change.reason || 'manually cancelled by organizer'
      continue
    }

    const original = state.plan[eventId]
    delete state.plan[eventId]
    const moved = find(
      state,
      eventId,
      now,
      change.slot,
      original.vols,
      state.budget - spend(state),
      { slot: change.slot, venue: change.venue },
    )
    if (!moved) {
      state.plan[eventId] = original
      manualErrors.push(
        `${eventId}: manual move to ${label(change.slot)} ${change.venue} is infeasible`,
      )
      continue
    }
    state.plan[eventId] = moved
    state.status[eventId] = 'SCHEDULED'
    state.why[eventId] = `manually moved by organizer to ${label(moved.slot)} ${moved.venue}`
  }

  const log = []
  const hasBefore = Object.keys(logBefore).length > 0
  for (const eventId in EVENTS) {
    const beforePlan = logBefore[eventId]
    const afterPlan = state.plan[eventId]
    if (beforePlan && state.status[eventId] === 'COMPLETED') continue

    if (beforePlan && !afterPlan) {
      log.push([
        eventId,
        'CANCELLED',
        `${label(beforePlan.slot)} ${beforePlan.venue}`,
        '-',
        -beforePlan.cost,
        state.why[eventId] || '',
      ])
    } else if (beforePlan && afterPlan) {
      if (beforePlan.slot !== afterPlan.slot || beforePlan.venue !== afterPlan.venue) {
        log.push([
          eventId,
          'MOVED',
          `${label(beforePlan.slot)} ${beforePlan.venue}`,
          `${label(afterPlan.slot)} ${afterPlan.venue}`,
          afterPlan.cost - beforePlan.cost,
          state.why[eventId] || '',
        ])
      } else if (beforePlan.vols.join() !== afterPlan.vols.join()) {
        log.push([eventId, 'RESTAFFED', '', '', 0, 'volunteers changed'])
      }
    } else if (afterPlan && hasBefore) {
      log.push([
        eventId,
        'ADDED',
        '-',
        `${label(afterPlan.slot)} ${afterPlan.venue}`,
        afterPlan.cost,
        'newly placed',
      ])
    }
  }
  return { log, logBefore, manualErrors }
}

export function validate(state, frozen) {
  const errors = []
  const venueSlots = new Set()
  const volunteerSlots = new Set()
  const load = {}

  for (const [eventId, plan] of Object.entries(state.plan)) {
    const event = EVENTS[eventId]
    if (VENUES[plan.venue][1] < event.demand) errors.push(`${eventId}: capacity`)
    if (
      state.status[eventId] !== 'COMPLETED' &&
      (state.closed[plan.venue] ?? INF) <= plan.slot
    ) errors.push(`${eventId}: venue closed`)
    if (venueSlots.has(`${plan.slot}${plan.venue}`)) {
      errors.push(`${eventId}: venue double-booked`)
    }
    venueSlots.add(`${plan.slot}${plan.venue}`)
    if (plan.slot < event.window[0] || plan.slot > event.window[1]) {
      errors.push(`${eventId}: window`)
    }
    if (state.hard[eventId]) errors.push(`${eventId}: speaker out`)
    if (new Set(plan.vols).size < event.minimum) errors.push(`${eventId}: understaffed`)

    for (const volunteer of plan.vols) {
      const volunteerIndex = VOLS.indexOf(volunteer)
      if (!AVAIL[volunteerIndex](plan.slot)) errors.push(`${eventId}: ${volunteer} unavailable`)
      if (volunteerSlots.has(`${plan.slot}${volunteer}`)) {
        errors.push(`${eventId}: ${volunteer} conflict`)
      }
      volunteerSlots.add(`${plan.slot}${volunteer}`)
      load[volunteer] = (load[volunteer] || 0) + 1
    }
    if (plan.cost !== cost(eventId, plan.venue, plan.vols.length)) {
      errors.push(`${eventId}: cost`)
    }
  }

  if (Object.values(load).some((count) => count > MAX_LOAD)) {
    errors.push('volunteer overload')
  }
  if (spend(state) > state.budget) {
    errors.push(`over budget ${spend(state)} > ${state.budget}`)
  }
  for (const [eventId, plan] of Object.entries(frozen || {})) {
    if (JSON.stringify(state.plan[eventId]) !== JSON.stringify(plan)) {
      errors.push(`${eventId}: completed event altered`)
    }
  }
  return errors
}

export function metrics(state) {
  const ids = Object.keys(state.plan)
  const total = spend(state)
  return {
    spend: total,
    remain: state.budget - total,
    conf: ids.length,
    pts: ids.reduce((sum, id) => sum + EVENTS[id].priority, 0),
    idle: 50 - new Set(ids.flatMap((id) => state.plan[id].vols)).size,
    done: ids.filter((id) => state.status[id] === 'COMPLETED').length,
    canc: 30 - ids.length,
    budget: state.budget,
  }
}

function changeLogMatches(before, after, status, log) {
  const expected = new Map()
  const hasBefore = Object.keys(before).length > 0

  for (const eventId in EVENTS) {
    const oldPlan = before[eventId]
    const newPlan = after[eventId]
    if (oldPlan && status[eventId] === 'COMPLETED') continue

    if (oldPlan && !newPlan) {
      expected.set(eventId, ['CANCELLED', -oldPlan.cost])
    } else if (oldPlan && newPlan) {
      if (oldPlan.slot !== newPlan.slot || oldPlan.venue !== newPlan.venue) {
        expected.set(eventId, ['MOVED', newPlan.cost - oldPlan.cost])
      } else if (oldPlan.vols.join() !== newPlan.vols.join()) {
        expected.set(eventId, ['RESTAFFED', 0])
      }
    } else if (newPlan && hasBefore) {
      expected.set(eventId, ['ADDED', newPlan.cost])
    }
  }

  return expected.size === log.length &&
    log.every(([eventId, type, , , delta]) => {
      const expectedChange = expected.get(eventId)
      return expectedChange?.[0] === type && expectedChange[1] === delta
    })
}

function scorecard(stageMetrics, errors, stageIndex, options, changeLogValid) {
  const eventErrors = new Set(
    errors.map((error) => error.match(/^(E\d+):/)?.[1]).filter(Boolean),
  )
  const feasibleCompleted = Math.max(0, stageMetrics.done - eventErrors.size)
  const completion = 30 * feasibleCompleted / Object.keys(EVENTS).length
  const budgetShare = stageMetrics.budget > 0
    ? stageMetrics.spend / stageMetrics.budget
    : Infinity
  const eventCoverage = stageMetrics.conf / Object.keys(EVENTS).length
  const budgetEfficiency = budgetShare > 0 && budgetShare <= 1
    ? 20 * Math.min(1, eventCoverage / budgetShare)
    : 0
  const assignedVolunteers = 50 - stageMetrics.idle
  const resources = 20 * assignedVolunteers / 50
  const adaptationsApplied =
    (stageIndex >= 1 && options.speakerCancels !== false ? 1 : 0) +
    (stageIndex >= 2 && options.venuesClose !== false ? 1 : 0) +
    (stageIndex >= 3 && options.budgetCut !== false ? 1 : 0)
  const adaptation = 20 * adaptationsApplied / 3
  const consistency = errors.length === 0 && changeLogValid ? 10 : 0
  const categories = [
    { name: 'Completed events', earned: completion, possible: 30 },
    { name: 'Budget efficiency', earned: budgetEfficiency, possible: 20 },
    { name: 'Resource allocation', earned: resources, possible: 20 },
    { name: 'Disruption response', earned: adaptation, possible: 20 },
    { name: 'Schedule and cost consistency', earned: consistency, possible: 10 },
  ]

  return {
    total: Math.round(categories.reduce((sum, item) => sum + item.earned, 0)),
    categories: categories.map((item) => ({
      ...item,
      earned: Math.round(item.earned * 10) / 10,
    })),
  }
}

export function simulate(blockV04 = false, options = {}) {
  const speakerCancels = options.speakerCancels !== false
  const budgetCut = options.budgetCut !== false
  const venuesClose = options.venuesClose !== false
  const reducedBudget = options.reducedBudget ?? 350000

  const state = {
    budget: 500000,
    closed: {},
    holds: new Set(blockV04 ? ['V046'] : []),
    allow: {},
    hard: {},
    plan: {},
    status: {},
    why: {},
  }
  for (const eventId in EVENTS) state.status[eventId] = 'UNPLANNED'

  const stages = []
  let previous = null
  let frozen = {}

  const stage = (title, now, applyUpdate, note) => {
    const before = clone(state.plan)
    applyUpdate()
    const stageIndex = stages.length
    const { log, logBefore, manualErrors } = replan(
      state,
      now,
      stageIndex ? before : {},
      (options.manualChanges || []).filter((change) => change.stageIndex === stageIndex),
    )
    const errors = [...validate(state, frozen), ...manualErrors]
    frozen = {}
    for (const [eventId, plan] of Object.entries(state.plan)) {
      if (state.status[eventId] === 'COMPLETED') frozen[eventId] = clone(plan)
    }
    const current = metrics(state)
    stages.push({
      title,
      note,
      plan: clone(state.plan),
      status: { ...state.status },
      now,
      closed: { ...state.closed },
      holds: [...state.holds],
      allowed: { ...state.allow },
      log,
      metrics: current,
      score: scorecard(
        current,
        errors,
        stages.length,
        { speakerCancels, venuesClose, budgetCut },
        changeLogMatches(logBefore, state.plan, state.status, log),
      ),
      previous,
      errors,
    })
    previous = current
  }

  stage(
    'Stage 0 · Initial plan',
    0,
    () => {},
    'Budget INR 5,00,000. Events placed by priority at their timetable slot in the cheapest adequate room.',
  )
  stage(
    'Update 1 · Speaker cancels',
    2,
    () => {
      if (speakerCancels) {
        state.hard.E09 = 'speaker cancelled'
        state.why.E09 =
          'speaker Dr Anita Rao withdrew, no substitute; frees room, staff and funds'
        state.status.E09 = 'CANCELLED'
        delete state.plan.E09
      }
    },
    speakerCancels
      ? 'Clock D1 14-16 · slots before it are completed. E09 loses its speaker.'
      : 'Clock D1 14-16 · slots before it are completed. No speaker update was enabled.',
  )
  stage(
    'Update 2 · V03 and V06 close',
    5,
    () => {
      if (venuesClose) {
        state.closed.V03 = 5
        state.closed.V06 = 5
        state.allow.E14 = ['V05', 'V04']
      }
    },
    'Clock D2 11-13. V03 and V06 close. Facilities offer a 120-seat V05 and a 220-seat V04 for the workshop.',
  )
  stage(
    'Update 3 · Sponsor withdraws, budget −30%',
    5,
    () => {
      if (budgetCut) state.budget = reducedBudget
    },
    budgetCut
      ? `Clock D2 11-13. Budget falls to ${inr(reducedBudget)}; completed spend is sunk and counts against the cap.`
      : 'Clock D2 11-13. The sponsor budget cut was not enabled.',
  )
  stage(
    'Final · Festival closed',
    12,
    () => {},
    'Everything still scheduled has been delivered.',
  )

  return stages
}
