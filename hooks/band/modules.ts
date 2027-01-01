import type { ModuleId } from '../selection'
import type { ViewId } from '../views'

/** Module navigation remains presentation metadata. */
export const panes: Record<ModuleId, ViewId> = {
  health: 'factory', local: 'factory', lanes: 'work', agents: 'factory', spend: 'factory', scope: 'scope',
  queue: 'scope', lead: 'leads', work: 'work', attention: 'escalations', relay: 'relay', team: 'team',
}
