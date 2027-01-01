import type { EngineInterface, RenderInput } from 'claude-code'
import { lookup, type Answer, type Seat } from './m65'
import { isOnView } from './onview'

/** Visibility limits local presentation demand and does not govern the Rust refresh clock. */
export async function visibleProjection($: EngineInterface, e: RenderInput, seat: Seat): Promise<Answer | null> {
  if (e.surface === 'terminal' && !(await isOnView($))) return null
  if (e.component === 'Pane' && e.surface === 'terminal' && e.props.placement !== 'widget') {
    const placed = await $.ui.panes().catch(() => undefined)
    if (placed !== undefined && !placed.some(pane => pane.id === seat && pane.isPlaced)) return null
  }
  return lookup($, seat)
}
