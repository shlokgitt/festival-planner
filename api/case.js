import { EVENTS, N, VENUES, simulate } from '../src/planner.js'

const OPTION_FIELDS = new Set([
  'blockV04',
  'speakerCancels',
  'budgetCut',
  'venuesClose',
  'reducedBudget',
  'manualChanges',
])
const MAX_BODY_BYTES = 64 * 1024
const MAX_MANUAL_CHANGES = 120

class RequestError extends Error {
  constructor(message) {
    super(message)
    this.name = 'RequestError'
    this.statusCode = 400
  }
}

function respond(res, status, payload) {
  res.setHeader('Cache-Control', 'no-store, max-age=0')
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  return res.status(status).json(payload)
}

function parseBody(req) {
  const contentType = req.headers?.['content-type']
  if (contentType && !contentType.toLowerCase().includes('application/json')) {
    const error = new RequestError('Content-Type must be application/json.')
    error.statusCode = 415
    throw error
  }

  let body = req.body
  if (typeof body === 'string') {
    if (Buffer.byteLength(body, 'utf8') > MAX_BODY_BYTES) {
      const error = new RequestError('Request body exceeds the 64 KB limit.')
      error.statusCode = 413
      throw error
    }
    try {
      body = JSON.parse(body)
    } catch {
      throw new RequestError('Request body must contain valid JSON.')
    }
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new RequestError('Request body must be a JSON object.')
  }

  if (Buffer.byteLength(JSON.stringify(body), 'utf8') > MAX_BODY_BYTES) {
    const error = new RequestError('Request body exceeds the 64 KB limit.')
    error.statusCode = 413
    throw error
  }
  return body
}

function extractOptions(body) {
  const wrappers = ['configuration', 'options'].filter((key) =>
    Object.hasOwn(body, key),
  )
  if (wrappers.length > 1) {
    throw new RequestError('Use either "configuration" or "options", not both.')
  }

  let options = body
  if (wrappers.length === 1) {
    const wrapper = wrappers[0]
    const unexpected = Object.keys(body).filter((key) => key !== wrapper && key !== 'caseId')
    if (unexpected.length) {
      throw new RequestError(`Unexpected top-level field(s): ${unexpected.join(', ')}.`)
    }
    options = body[wrapper]
  } else if (Object.hasOwn(body, 'caseId')) {
    options = { ...body }
    delete options.caseId
  }

  if (!options || typeof options !== 'object' || Array.isArray(options)) {
    throw new RequestError('Planner options must be a JSON object.')
  }

  const unsupported = Object.keys(options).filter((key) => !OPTION_FIELDS.has(key))
  if (unsupported.length) {
    throw new RequestError(`Unsupported planner option(s): ${unsupported.join(', ')}.`)
  }
  return options
}

function readBoolean(options, key, fallback) {
  if (!Object.hasOwn(options, key)) return fallback
  if (typeof options[key] !== 'boolean') {
    throw new RequestError(`"${key}" must be true or false.`)
  }
  return options[key]
}

function readManualChanges(value) {
  if (value === undefined) return []
  if (!Array.isArray(value) || value.length > MAX_MANUAL_CHANGES) {
    throw new RequestError(`"manualChanges" must be an array of up to ${MAX_MANUAL_CHANGES} entries.`)
  }

  return value.map((change, index) => {
    if (!change || typeof change !== 'object' || Array.isArray(change)) {
      throw new RequestError(`manualChanges[${index}] must be an object.`)
    }
    if (!Number.isInteger(change.stageIndex) || change.stageIndex < 0 || change.stageIndex > 3) {
      throw new RequestError(`manualChanges[${index}].stageIndex must be an integer from 0 to 3.`)
    }
    if (typeof change.eventId !== 'string' || !Object.hasOwn(EVENTS, change.eventId)) {
      throw new RequestError(`manualChanges[${index}].eventId is not a known event.`)
    }

    if (change.type === 'cancel') {
      if (change.reason !== undefined && typeof change.reason !== 'string') {
        throw new RequestError(`manualChanges[${index}].reason must be a string.`)
      }
      return {
        stageIndex: change.stageIndex,
        eventId: change.eventId,
        type: 'cancel',
        reason: (change.reason || 'manually cancelled by organizer').slice(0, 200),
      }
    }

    if (change.type !== 'move') {
      throw new RequestError(`manualChanges[${index}].type must be "move" or "cancel".`)
    }
    if (!Number.isInteger(change.slot) || change.slot < 0 || change.slot >= N) {
      throw new RequestError(`manualChanges[${index}].slot must be an integer from 0 to ${N - 1}.`)
    }
    if (typeof change.venue !== 'string' || !Object.hasOwn(VENUES, change.venue)) {
      throw new RequestError(`manualChanges[${index}].venue is not a known venue.`)
    }
    return {
      stageIndex: change.stageIndex,
      eventId: change.eventId,
      type: 'move',
      slot: change.slot,
      venue: change.venue,
    }
  })
}

function formatStage(stage, stageIndex) {
  return {
    stageIndex,
    title: stage.title,
    note: stage.note,
    plan: stage.plan,
    status: stage.status,
    metrics: stage.metrics,
    score: stage.score,
    errors: stage.errors,
    changes: stage.log.map(([eventId, type, from, to, costDelta, reason]) => ({
      eventId,
      eventName: EVENTS[eventId].name,
      type,
      from,
      to,
      costDelta,
      reason,
    })),
  }
}

export default function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return respond(res, 405, { ok: false, error: 'Use POST with a JSON request body.' })
  }

  const startedAt = Date.now()
  try {
    const body = parseBody(req)
    if (
      body.caseId !== undefined &&
      (typeof body.caseId !== 'string' || body.caseId.length > 100)
    ) {
      throw new RequestError('"caseId" must be a string of at most 100 characters.')
    }

    const options = extractOptions(body)
    if (
      Object.hasOwn(options, 'reducedBudget') &&
      (!Number.isFinite(options.reducedBudget) ||
        options.reducedBudget < 0 ||
        options.reducedBudget > 500000)
    ) {
      throw new RequestError('"reducedBudget" must be a number from 0 to 500000.')
    }

    const blockV04 = readBoolean(options, 'blockV04', false)
    const plannerOptions = {
      speakerCancels: readBoolean(options, 'speakerCancels', true),
      budgetCut: readBoolean(options, 'budgetCut', true),
      venuesClose: readBoolean(options, 'venuesClose', true),
      reducedBudget: options.reducedBudget ?? 350000,
      manualChanges: readManualChanges(options.manualChanges),
    }
    const stages = simulate(blockV04, plannerOptions).map(formatStage)

    return respond(res, 200, {
      ok: true,
      caseId: body.caseId ?? null,
      elapsedMs: Date.now() - startedAt,
      stages,
      final: stages[stages.length - 1],
    })
  } catch (error) {
    if (error instanceof RequestError) {
      return respond(res, error.statusCode, { ok: false, error: error.message })
    }
    console.error('Festival case request failed:', error)
    return respond(res, 500, { ok: false, error: 'The planner could not process this case.' })
  }
}
