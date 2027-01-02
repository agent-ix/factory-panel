import type { EngineInterface } from 'claude-code'

import { openLogical, type Seat } from './m65'
import type { Options } from './shared'

export type ViewId = Exclude<Seat, 'band'>
export const VIEW_IDS: readonly ViewId[] = ['factory', 'scope', 'work', 'leads', 'escalations', 'relay', 'team']
export const VIEW_SPECS: Record<ViewId, { id: ViewId; title: string }> = {
  factory: { id: 'factory', title: 'Factory' },
  scope: { id: 'scope', title: 'Scope' },
  work: { id: 'work', title: 'Work' },
  leads: { id: 'leads', title: 'Leads' },
  escalations: { id: 'escalations', title: 'Escalations' },
  relay: { id: 'relay', title: 'Message' },
  team: { id: 'team', title: 'Team' },
}

export const isViewId = (text: string): text is ViewId => (VIEW_IDS as readonly string[]).includes(text)
export const defaultView = (modules: readonly string[]): ViewId => (modules.includes('scope') ? 'scope' : 'factory')

/** Replacing a classic pane withdraws a seat. */
export async function showView($: EngineInterface, _options: Options, view: ViewId, isFullscreen: boolean): Promise<string> {
  const spec = VIEW_SPECS[view]
  if (!isFullscreen) {
    for (const other of VIEW_IDS) {
      if (other !== view) await $.ui.close({ id: other }).catch(() => undefined)
    }
  }
  const opened = await $.ui.open({ ...spec, focus: true, closeOnEscape: true, ...(isFullscreen ? {} : { rows: 14 }) })
  void openLogical($, view).then(() => $.ui.invalidate('ui.render'))
  if (!opened.isPlaced) return `${spec.title} is waiting: ${opened.reason}`
  return isFullscreen ? `${spec.title} is focused at the right.` : `${spec.title} is open. Type another cell's number to switch, r refreshes, Esc dismisses.`
}
