import type { EngineInterface } from 'claude-code'

export type Seat = 'band' | 'factory' | 'scope' | 'work' | 'leads' | 'escalations' | 'relay' | 'team'
export type Ref = { owner: string; id: string; revision: number }
export type Reason = { cause: string; owner: string; retry_at: { milliseconds: number; domain: Ref } | null }
export type RowAction = { kind: 'message'; recipient: Ref } | { kind: 'answer'; escalation: Ref; expected_status: string }
export type Row = { label: string; value: string; detail: string | null; action?: RowAction }
export type Projection = {
  view: string
  kind: Seat
  revision: number
  selection_revision: number
  phase: 'Unselected' | 'Resolving' | 'Selected' | 'Fetching' | 'Fresh' | 'Partial' | 'NoData' | 'Stale' | 'Failed' | 'Closed'
  selected: { scope: { label: string }; source: 'explicit' | 'lead' | 'default' } | null
  reason: Reason | null
  current_empty: boolean
  aged: boolean
  slices: { key: Ref; rows: Row[]; age_ms: number | null; gap: Reason | null }[]
}
export type Command = (Extract<RowAction, { kind: 'message' }> & { text: string })
  | (Extract<RowAction, { kind: 'answer' }> & { decision: string })
export type Choice = { choices?: string[]; teams?: string[]; hosts?: string[]; reset?: boolean }
export type Action = { kind: 'open'; view_kind: Seat; slot: string; open_id: string }
  | { kind: 'select'; view: string; expected: number; intent: Choice; intent_id: string }
  | { kind: 'refresh' | 'close'; view: string; expected: number; intent_id: string }
  | { kind: 'command'; view: string; expected: number; intent: Command; intent_id: string }
export type ActionRecord = {
  id: string
  action: Action
  disposition: { status: 'prepared' } | { status: 'rejected'; reason: Reason }
    | { status: 'applied'; view: string; operation: string; effect: string | null; reason: Reason | null }
  effect_status: { state: string; reason?: Reason } | null
}
export type Answer = { kind: 'projection'; projection: Projection | null }
  | { kind: 'action'; action: ActionRecord } | { kind: 'actions'; actions: ActionRecord[] }
  | { kind: 'acknowledged' } | { kind: 'unavailable'; reason: Reason } | { kind: 'error'; code: string }
export type Call = { call: 'locate'; view_kind: Seat; slot: string } | { call: 'project'; view: string }
  | { call: 'prepare'; action: Action } | { call: 'apply'; action_id: string; action: Action }
  | { call: 'resume' } | { call: 'acknowledge'; action_id: string }

type Envelope = { version?: number; request_id?: string; answer?: Answer }
export const unavailable = 'Factory Panel service unavailable. Install the matching factory-panel binary and start factory-panel serve.'

/** One bounded call to the absolute user-installed endpoint. */
export async function rpc($: EngineInterface, input: Call): Promise<Answer> {
  try {
    const home = await $.env.get('HOME')
    if (home === undefined || !home.startsWith('/')) return { kind: 'error', code: 'transport' }
    const request_id = crypto.randomUUID()
    const result = await $.process.run([`${home}/.local/bin/factory-panel`, 'request'], {
      stdin: JSON.stringify({ version: 1, request_id, input }), timeoutMs: 3500,
    })
    if (result.exitCode !== 0 || result.isStdoutTruncated) return { kind: 'error', code: 'transport' }
    const message = JSON.parse(result.stdout) as Envelope
    if (message.version !== 1 || message.request_id !== request_id || typeof message.answer?.kind !== 'string') {
      return { kind: 'error', code: 'protocol' }
    }
    return message.answer
  } catch {
    return { kind: 'error', code: 'transport' }
  }
}

/** Host session is a routing hint. Rust authenticates enrollment and the view. */
export async function lookup($: EngineInterface, view: Seat): Promise<Answer> {
  const answer = await rpc($, { call: 'locate', view_kind: view, slot: await $.session.id() })
  if (answer.kind === 'projection' && answer.projection !== null && answer.projection.kind !== view) return { kind: 'error', code: 'protocol' }
  return answer
}

/** The service recovers the durable original before any repeat apply. */
export async function act($: EngineInterface, action: Action): Promise<Answer> {
  const prepared = await rpc($, { call: 'prepare', action })
  if (prepared.kind !== 'action') return prepared
  const record = prepared.action
  return rpc($, { call: 'apply', action_id: record.id, action: record.action })
}

export async function acknowledge($: EngineInterface, answer: Answer): Promise<void> {
  if (answer.kind === 'action' && (answer.action.effect_status === null || ['settled', 'refused', 'suppressed'].includes(answer.action.effect_status.state))) {
    await rpc($, { call: 'acknowledge', action_id: answer.action.id })
  }
}

/** Explicit open or reconnect. The host can place a pane while the authority is unavailable. */
export async function openLogical($: EngineInterface, view: Seat): Promise<Answer> {
  const held = await lookup($, view)
  if (held.kind !== 'projection' || held.projection !== null) return held
  const opened = await act($, { kind: 'open', view_kind: view, slot: await $.session.id(), open_id: crypto.randomUUID() })
  if (opened.kind !== 'action' || opened.action.disposition.status !== 'applied' || opened.action.disposition.reason !== null) return opened
  const projection = await lookup($, view)
  if (projection.kind === 'projection' && projection.projection !== null) await acknowledge($, opened)
  return projection
}

export function reasonText(reason: Reason): string {
  const text = `${reason.owner.toUpperCase()} ${reason.cause.replaceAll('_', ' ')}`
  return reason.retry_at === null ? text : `${text} · retry at ${reason.retry_at.milliseconds} ms (${reason.retry_at.domain.id})`
}

/** Present a Rust disposition without inferring owner success. */
export function answerText(answer: Answer): string {
  switch (answer.kind) {
    case 'error': return answer.code === 'transport' ? unavailable : `Factory Panel · ${answer.code.replaceAll('_', ' ')}`
    case 'unavailable': return reasonText(answer.reason)
    case 'action': {
      const { disposition, effect_status } = answer.action
      if (disposition.status === 'prepared') return 'Action prepared.'
      if (disposition.status === 'rejected') return reasonText(disposition.reason)
      if (disposition.reason !== null) return reasonText(disposition.reason)
      if (effect_status?.reason) return reasonText(effect_status.reason)
      if (effect_status !== null) return `Owner handoff · ${effect_status.state}`
      return disposition.operation.replaceAll('_', ' ')
    }
    case 'projection': return answer.projection === null ? 'Open a Factory Panel view first.' : projectionText(answer.projection)
    case 'actions': return `${answer.actions.length} unresolved or unacknowledged actions`
    case 'acknowledged': return 'Action acknowledged.'
  }
}

export function projectionText(view: Projection): string {
  const scope = view.selected === null ? '' : `${view.selected.scope.label} · ${view.selected.source} · `
  if (view.reason !== null) return `${scope}${view.phase} · ${reasonText(view.reason)}`
  if (view.current_empty) return `${scope}No data (verified)`
  if (view.aged && view.phase === 'NoData') return `${scope}Previous empty observation aged`
  return `${scope}${view.phase}`
}
