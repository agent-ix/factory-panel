import type { EngineInterface, RenderInput } from 'claude-code'
import { acknowledge, act, lookup, openLogical, type Answer, type Seat } from './m65'
import { isOnView } from './onview'

const ambientSelections = new Map<string, string>()

/** Visibility limits local presentation demand and does not govern the Rust refresh clock. */
export async function visibleProjection($: EngineInterface, e: RenderInput, seat: Seat): Promise<Answer | null> {
  if (e.surface === 'terminal' && !(await isOnView($))) return null
  if (e.component === 'Pane' && e.surface === 'terminal' && e.props.placement !== 'widget') {
    const placed = await $.ui.panes().catch(() => undefined)
    if (placed !== undefined && !placed.some(pane => pane.id === seat && pane.isPlaced)) return null
  }
  const opened = await openLogical($, seat)
  if (opened.kind !== 'projection' || opened.projection === null || opened.projection.phase !== 'Unselected') return opened
  const { view, selection_revision } = opened.projection
  const key = `${view}:${selection_revision}`
  let intent_id = ambientSelections.get(key)
  if (intent_id === undefined) {
    intent_id = crypto.randomUUID()
    ambientSelections.set(key, intent_id)
  }
  const result = await act($, { kind: 'select', view, expected: selection_revision, intent: {}, intent_id })
  await acknowledge($, result)
  if (result.kind === 'action' && result.action.disposition.status === 'applied' && result.action.disposition.reason === null) {
    return lookup($, seat)
  }
  return result
}
