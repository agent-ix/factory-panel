import type { EngineInterface, Register, RenderViewport } from 'claude-code'

import { PANE_SPEC as ESCALATIONS_PANE, registerEscalations, startEscalations } from './escalations'
import { PANE_SPEC as FACTORY_PANE, factorySources, registerFactory, startFactory } from './factory'
import { PANE_SPEC as SCOPE_PANE, registerScope, resetScope, startScope } from './scope'
import { PANE_SPEC as RELAY_PANE, registerRelay, resetRelay, startRelay } from './relay'
import { PANE_SPEC as TEAM_PANE, registerTeam, startTeam } from './team'
import { PANE_SPEC as WORK_PANE, registerWork, resetWork, workSources } from './workview'
import { resolveEndpoints } from './endpoints'
import { ownersShown } from './leadlist'
import { PANE_SPEC as LEADS_PANE, registerLeadView } from './leadview'
import { resetLeads } from './leads'
import { bandPlan, renderBand, startBand, syncStatus } from './band'
import { resetLinearSample } from './linear'
import { resetMeter, resetMeterFile } from './meter'
import { resetSchedule, setRefresh } from './schedule'
import { resetSelection } from './selection'
import { registerRouter } from './router'
import { guarded, openPanes, paneIdsToReopen, readOptions, settlePanes } from './shared'
import { desktopAttached, desktopDetached, isViewId, resetDesktop } from './views'
import { HEARTBEAT_MS, bandSources, drawn, paneSources, refreshScope, resetVisible } from './visible'

// Each pane lives in its own file; open panes show as tabs beside the chat.
const PANES = [FACTORY_PANE, SCOPE_PANE, WORK_PANE, LEADS_PANE, ESCALATIONS_PANE, RELAY_PANE, TEAM_PANE]
const SETTLE_MS = 15_000
// Ids this session has opened at least once; one the person closed afterwards is not reopened.
const everOpened = new Set<string>()
// An unasked pane is seated inline above the prompt, over the chat, unless the terminal runs
// the fullscreen layout that docks it beside the transcript. session.start cannot tell which
// layout is coming, so the panes are opened only once a render event reports it: docked
// layouts open them, any other layout leaves them to /factory (an open the person asked for).
// A session with no surface (`-p`, an SDK host that draws nothing) never reads or opens anything; a
// surface that attaches (the terminal's own render, the desktop app, a phone) is what makes it draw.
let isScopeRead = false
let isLayoutDecided = false
// The heartbeat is started once per process, however often a session starts.
let isBeating = false

const HINT = 'panes open beside the chat in the fullscreen layout. Type /factory to open them here.'

/** Opens the panes once the layout is known to dock them; otherwise leaves a hint. */
function decideLayout($: EngineInterface, viewport: RenderViewport | undefined, inlineView: string, openOnStart: boolean): void {
  if (isLayoutDecided || viewport?.isFullscreen === undefined) return
  isLayoutDecided = true
  if (viewport.isFullscreen !== true) {
    if (inlineView === 'off') $.ui.status(HINT)
    return
  }
  if (!openOnStart) return
  PANES.forEach(p => everOpened.add(p.id))
  // The settle timer starts after the opens answer: it reads the panes the host now lists.
  void guarded($, 'pane open', async () => {
    await openPanes($, PANES)
    $.clock.every(SETTLE_MS, () => void guarded($, 'pane settle', () => settlePanes($, PANES)))
  })
}

export const register: Register = (on, rawOptions) => {
  const options = readOptions(rawOptions as Record<string, unknown>)
  setRefresh(options.refreshSeconds)

  // Registered ahead of the views' own drawings, so it hears every draw of a pane and passes it on.
  on('ui.render', { component: 'Pane' }, async ($, e, next) => {
    if (isViewId(e.requestId)) {
      const isWidget = e.props.placement === 'widget'
      const sources = e.requestId === 'work' ? await workSources($, isWidget) : e.requestId === 'factory' ? await factorySources($, isWidget) : paneSources(e.requestId, isWidget)
      const showOwners = e.requestId === 'scope' && !isWidget && await ownersShown($)
      await drawn($, options, e.requestId, showOwners ? [...sources, 'leadList'] : sources, { client: e.surface, placement: e.props.placement })
    }
    return next(e)
  })
  registerFactory(on, options)
  registerScope(on, options)
  registerWork(on, options)
  registerLeadView(on)
  registerEscalations(on, options)
  registerRelay(on, options)
  registerTeam(on, options)
  registerRouter(on, options)

  // One session-start hook for the whole mod: each pane registers its command (a failing one is
  // logged, the others carry on). Nothing is polled here: a view's sources are read while it is
  // drawn (hooks/visible.ts). The panes are not opened here: see above.
  on('session.start', async ($, e, next) => {
    isScopeRead = e.isInteractive
    resetSelection()
    resetDesktop()
    resetLeads()
    resetScope()
    resetWork()
    resetSchedule()
    resetVisible()
    resetMeter()
    resetRelay()
    resetMeterFile()
    resetLinearSample()
    // The band paints from the fallback at once; who the session is, what a skill declared and
    // what the user chose follow when `agent-msg whoami` and the files answer (never waited for).
    // A session with nobody at it draws nothing and asks nothing.
    if (e.isInteractive) void guarded($, 'Selection', () => refreshScope($))
    if (!isBeating) {
      isBeating = true
      $.clock.every(Math.min(HEARTBEAT_MS, options.refreshSeconds * 1000), () => $.ui.invalidate('ui.render'))
    }
    await guarded($, 'Endpoint discovery', () => resolveEndpoints($, options))
    await guarded($, 'Factory start', () => startFactory($, options))
    await guarded($, 'Scope start', () => startScope($, options))
    await guarded($, 'Escalations start', () => startEscalations($, options))
    await guarded($, 'Relay start', () => startRelay($, options))
    await guarded($, 'Team start', () => startTeam($, options))
    await guarded($, 'Band start', () => startBand($))
    // The first draw happens before this hook finishes; draw again now the state is in.
    $.ui.invalidate('ui.render')
    return next(e)
  })

  // The prompt band is drawn on every terminal, so its first render carries the layout. The
  // hook adds nothing to the band.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    decideLayout($, e.viewport, options.inlineView, options.openOnStart)
    // A classic layout has no dock, so the band is the compact view; fullscreen keeps its panes.
    // A layout the host has not reported counts as classic: a band is harmless, a blank is not.
    if (e.viewport?.isFullscreen !== true && (options.inlineView === 'band' || options.inlineView === 'status')) {
      // A survey holds the whole slot, and a collapsed band draws nothing of its cells; the status line stays.
      const isHidden = e.props.hasSurvey || (options.inlineView === 'band' && e.props.isCollapsed)
      const plan = bandPlan(options)
      if (!isHidden && !plan.off) await drawn($, options, 'band', bandSources(plan.ids), { client: e.surface })
      await syncStatus($, options, false)
      if (options.inlineView === 'band') {
        const band = await renderBand($, e, options)
        if (band !== null) return band
      }
    }
    return next(e)
  })

  // A surface joining later (the desktop app, a phone) reports its own layout; a pane opened
  // before it came waits undrawn and is placed now. Only a docking layout opens panes, and a
  // pane the person closed stays closed.
  // A desktop session may count as non-interactive, so the attach, not isInteractive, is what reads the selection.
  on('session.detach', async ($, e, next) => {
    desktopDetached(e.clientId)
    return next(e)
  })

  on('session.attach', async ($, e, next) => {
    if (e.surface === 'desktop') desktopAttached(e.clientId)
    if (!isScopeRead) {
      isScopeRead = true
      void guarded($, 'Selection', () => refreshScope($))
    }
    // The desktop app docks panes whatever layout it reports.
    if (options.openOnStart && (e.viewport?.isFullscreen === true || e.surface === 'desktop')) {
      const waiting = await paneIdsToReopen($).catch(() => new Set<string>())
      const reopen = PANES.filter(p => waiting.has(p.id) || !everOpened.has(p.id))
      reopen.forEach(p => everOpened.add(p.id))
      await openPanes($, PANES, reopen)
      await settlePanes($, PANES)
    }
    return next(e)
  })
}
