import type { EngineInterface, RenderSurface } from 'claude-code'

import type { ModuleId } from './band/modules'
import { pollCapacity } from './capacity'
import { originOf } from './endpoints'
import { pollEscalationDetail, pollEscalations } from './escalations'
import { pollBoard, pollDoctor, pollHerdr, pollPrometheus } from './factory'
import { maybeWriteFile, meter } from './meter'
import { isOnView, resetOnView } from './onview'
import { pollRelay } from './relay'
import { isDue, markStale, track } from './schedule'
import type { SourceId } from './schedule'
import { factoryDir, getSelection, refreshProgram, refreshSelection } from './selection'
import { guarded, writeWhole } from './shared'
import type { Options } from './shared'
import { pollRetro, pollTeam } from './team'
import { pollLeadList } from './leadlist'
import { pollLanes } from './worklane'
import { pollEvents, pollProjects, pollTickets, pollWork } from './workview'
import { pollSignals } from './worksignals'
import { pollScope } from './scope'
import { VIEW_SPECS } from './views'
import type { ViewId } from './views'

// A source is read only while something on screen draws its data. The engine runs a view's
// ui.render hook only while it draws that view: not for a tab behind another, a closed pane, a
// pane or band under a dialog, or either while the detailed transcript is up. So each drawing asks
// here for the sources behind it, and a heartbeat that redraws the sites keeps them coming. With
// nothing drawn nothing is asked, and nothing is read. The engine does draw into a terminal nobody
// can see, so a terminal drawing also has to pass hooks/onview.ts.

export type Surface = ViewId | 'band'

/** Where a drawing is made: the surface that asked for it and, for a pane, its seat there. */
export type Seat = { client: RenderSurface; placement?: 'dock' | 'inline' | 'widget' }

/** Sources read from this machine alone, which need no check that the view is on screen. */
const isLocal = (id: SourceId): boolean => id === 'selection' || id === 'program'

/** A drawing has to stand this long before it counts: panes opened one after another are each drawn for a moment. */
export const SETTLE_MS = 150
/** The longest the sites go without being redrawn, so that a source that has come due is read. */
export const HEARTBEAT_MS = 15 * 1000

const PANE_SOURCES: Record<ViewId, readonly SourceId[]> = {
  // The Factory pane reads `ix-board agents` only while its chip is open (factorySources of hooks/factory.tsx).
  factory: ['selection', 'prometheus', 'herdr', 'relay'],
  scope: ['selection', 'program', 'scope'],
  // What more the Work pane reads depends on what is open in it (workSources of hooks/workview.tsx).
  leads: ['selection', 'program', 'leadList'],
  work: ['selection', 'program', 'work'],
  // The list, and the detail of the rows the pane draws; the band's cell counts the list alone.
  escalations: ['escalations', 'escalationDetail'],
  relay: ['announcements'],
  team: ['selection', 'team', 'retro', 'capacity'],
}

const MODULE_SOURCES: Record<ModuleId, readonly SourceId[]> = {
  health: ['prometheus'],
  local: ['prometheus'],
  agents: ['prometheus'],
  spend: ['prometheus'],
  scope: ['program', 'scope'],
  queue: ['program', 'scope'],
  lead: ['program', 'scope', 'board'],
  lanes: ['board'],
  attention: ['escalations'],
  relay: ['relay'],
  team: ['team'],
  work: ['program', 'scope', 'work', 'tickets'],
}

/**
 * The sources a pane draws. The Factory widget (desktop, minimized) shows no agents and no teams, and the Team widget
 * no capacity.
 */
export const paneSources = (view: ViewId, isWidget = false): readonly SourceId[] => {
  if (!isWidget) return PANE_SOURCES[view]
  return view === 'factory' ? ['prometheus', 'herdr', 'relay'] : PANE_SOURCES[view].filter(s => s !== 'capacity')
}

/**
 * The sources the band's selected modules draw. A module with nothing to say draws no cell, but its
 * source is still read while the band is up, or its cell could never appear.
 */
export const bandSources = (modules: readonly ModuleId[]): readonly SourceId[] => [...new Set<SourceId>(['selection', ...modules.flatMap(m => MODULE_SOURCES[m])])]

/** The scope and teams the leads, lanes and retro health were read for. */
let lastScope: string | undefined

/** Re-reads who the session is, its program where asked, and what it chose; a changed scope or teams value makes what was read for it stale. */
async function readScope($: EngineInterface, withProgram = false): Promise<boolean> {
  await (withProgram ? refreshProgram($) : refreshSelection($, true))
  const now = `${getSelection().scope.error ?? getSelection().scope.value}\u0000${getSelection().teams.value.join(',')}`
  // The first refresh only records the scope: the first reads already wait for it.
  if (lastScope !== undefined && lastScope !== now) markStale('scope', 'board', 'work', 'tickets', 'projects', 'membership', 'retro')
  lastScope = now
  $.ui.invalidate('ui.render')
  return true
}

export function refreshScope($: EngineInterface): Promise<boolean> {
  return track($, 'selection', () => readScope($))
}

// Implements: FR-028-AC-51
function readSource($: EngineInterface, options: Options, id: SourceId): Promise<unknown> {
  switch (id) {
    case 'selection':
      return refreshScope($)
    case 'prometheus':
      return pollPrometheus($, options)
    case 'herdr':
      return pollHerdr($)
    case 'relay':
      return pollDoctor($)
    case 'board':
      return pollBoard($, options)
    case 'scope':
      return pollScope($)
    case 'escalations':
      return pollEscalations($)
    case 'escalationDetail':
      return pollEscalationDetail($)
    case 'announcements':
      return pollRelay($)
    case 'team':
      return pollTeam($, options)
    case 'leadList':
      return pollLeadList($)
    case 'work':
      return pollWork($)
    case 'events':
      return pollEvents($)
    case 'tickets':
      return pollTickets($)
    case 'workLanes':
      return pollLanes($, options)
    case 'workSignals':
      return pollSignals($)
    case 'projects':
      return pollProjects($)
    case 'membership':
      return pollScope($, false, false, true)
    case 'retro':
      return pollRetro($)
    case 'capacity':
      return pollCapacity($, options)
    // The program's scope, where a drawing uses it; its lookup is gated by its own interval.
    case 'program':
      return readScope($, true)
    // The identity lookup is part of the selection's refresh.
    case 'whoami':
      return Promise.resolve()
  }
}

/** Drawings, by surface and view, with a read already waiting out SETTLE_MS: the sources of the latest drawing. */
const pending = new Map<string, readonly SourceId[]>()

export function resetVisible(): void {
  pending.clear()
  lastScope = undefined
  resetOnView()
}

/** False for a pane the host no longer shows: closed, behind another tab, or waiting for a wider terminal. */
async function isShown($: EngineInterface, id: string): Promise<boolean> {
  try {
    return (await $.ui.panes()).some(p => p.id === id && p.isShown && p.isPlaced)
  } catch {
    // With no list to ask, the drawing is the evidence.
    return true
  }
}

/** The sources behind a drawing that can be read now. */
function dueNow(options: Options, sources: readonly SourceId[], now: number): SourceId[] {
  // A view can be drawn before session start has found the metrics address. Nothing is asked of an
  // unknown address, so it counts as no read; the redraw that ends session start asks.
  const isFound = originOf(options.prometheusUrl) !== undefined
  return sources.filter(id => (isFound || !NEEDS_ENDPOINT.has(id)) && isDue(id, now))
}

async function readDue($: EngineInterface, options: Options, surface: Surface, seat: Seat): Promise<void> {
  // What a view reads can change while its drawing settles: opening a fold of the Work pane asks for more.
  const key = `${seat.client} ${surface}`
  const sources = pending.get(key) ?? []
  pending.delete(key)
  // The list of panes and herdr or tmux speak of the terminal. Elsewhere, and for a widget, nothing
  // says what is on screen, so the drawing is taken as the evidence.
  const isTerminal = seat.client === 'terminal'
  if (surface !== 'band' && isTerminal && seat.placement !== 'widget' && !(await isShown($, VIEW_SPECS[surface].id))) {
    const at = await $.clock.now()
    for (const id of sources) if (isDue(id, at)) meter.skip(id, 'not-shown')
    return
  }
  const at = await $.clock.now()
  const ready = dueNow(options, sources, at)
  if (originOf(options.prometheusUrl) === undefined) for (const id of sources) if (NEEDS_ENDPOINT.has(id) && isDue(id, at)) meter.skip(id, 'no-endpoint')
  if (ready.length === 0) return
  // The selection (the choice files) and the program (a local ix-board read) need no view check, so a drawing whose only
  // due sources are those asks herdr or tmux nothing.
  const isOnlySelection = ready.every(isLocal)
  let isSeen = true
  if (isTerminal && !isOnlySelection) {
    isSeen = await isOnView($)
    if (!isSeen) for (const id of dueNow(options, sources, await $.clock.now())) if (!isLocal(id)) meter.skip(id, 'off-view')
  }
  // Asked again after the waits, and started at once, so that two drawings do not start one read twice.
  const due = dueNow(options, sources, await $.clock.now()).filter(id => isSeen || isLocal(id))
  // The selection is started first: the scope and the lanes wait for the scope it decides.
  await Promise.all(due.map(id => guarded($, `${id} read`, () => readSource($, options, id))))
  await maybeWriteFile($, async session => `${await factoryDir($)}/meter-${session.replace(/[^\w.-]/g, '_')}.json`, (path, text) => writeWhole($, path, text))
}

/** The sources asked of Prometheus, which wait for its address. */
const NEEDS_ENDPOINT: ReadonlySet<SourceId> = new Set(['prometheus', 'team', 'capacity', 'workLanes'])

/**
 * Called by every drawing of a view. Reads nothing itself (a drawing may not write state): when a
 * source behind the view is due, the read starts once the drawing has stood for SETTLE_MS.
 */
export async function drawn($: EngineInterface, options: Options, surface: Surface, sources: readonly SourceId[], seat: Seat): Promise<void> {
  const key = `${seat.client} ${surface}`
  if (pending.has(key)) return void pending.set(key, sources)
  const now = await $.clock.now()
  if (!sources.some(id => isDue(id, now))) return
  // Another drawing may have scheduled the read while the clock was asked.
  const isScheduled = pending.has(key)
  pending.set(key, sources)
  if (!isScheduled) void $.clock.after(SETTLE_MS, () => void readDue($, options, surface, seat))
}
