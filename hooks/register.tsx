import type { EngineInterface, Register, RenderViewport } from 'claude-code'

import { registerPanes } from './factory'
import { renderBand } from './band'
import { registerRouter } from './router'
import { resetOnView } from './onview'
import { guarded, openPanes, paneIdsToReopen, readOptions, settlePanes } from './shared'
import { VIEW_IDS, VIEW_SPECS } from './views'

const PANES = VIEW_IDS.map(id => VIEW_SPECS[id])
const SETTLE_MS = 15_000
const everOpened = new Set<string>()
let isLayoutDecided = false
let isBeating = false
const HINT = 'panes open beside the chat in the fullscreen layout. Type /factory to open them here.'

function decideLayout($: EngineInterface, viewport: RenderViewport | undefined, inlineView: string, openOnStart: boolean): void {
  if (isLayoutDecided || viewport?.isFullscreen === undefined) return
  isLayoutDecided = true
  if (viewport.isFullscreen !== true) {
    if (inlineView === 'off') $.ui.status(HINT)
    return
  }
  if (!openOnStart) return
  PANES.forEach(pane => everOpened.add(pane.id))
  void guarded($, 'pane open', async () => {
    await openPanes($, PANES)
    $.clock.every(SETTLE_MS, () => void guarded($, 'pane settle', () => settlePanes($, PANES)))
  })
}

export const register: Register = (on, rawOptions) => {
  const options = readOptions(rawOptions as Record<string, unknown>)
  registerPanes(on)
  registerRouter(on, options)
  on('session.start', async ($, e, next) => {
    resetOnView()
    if (!isBeating) {
      isBeating = true
      $.clock.every(Math.min(15000, options.refreshSeconds * 1000), () => $.ui.invalidate('ui.render'))
    }
    return next(e)
  })
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    decideLayout($, e.viewport, options.inlineView, options.openOnStart)
    if (e.viewport?.isFullscreen !== true && options.inlineView !== 'off' && !e.props.hasSurvey
      && !(options.inlineView === 'band' && e.props.isCollapsed)) {
      const band = await renderBand($, e, options)
      if (band !== null) return band
    }
    return next(e)
  })
  on('session.attach', async ($, e, next) => {
    if (options.openOnStart && (e.viewport?.isFullscreen === true || e.surface === 'desktop')) {
      const waiting = await paneIdsToReopen($).catch(() => new Set<string>())
      const reopen = PANES.filter(pane => waiting.has(pane.id) || !everOpened.has(pane.id))
      reopen.forEach(pane => everOpened.add(pane.id))
      await openPanes($, PANES, reopen)
      await settlePanes($, PANES)
    }
    return next(e)
  })
}
