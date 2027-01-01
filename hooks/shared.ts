import type { EngineInterface } from 'claude-code'
import { ACCENT, BLOCKED, DONE, IN_PROGRESS, READY, STALLED, TRACK } from './ui/glyphs'

// ---------------------------------------------------------------- options

export type Options = {
  refreshSeconds: number
  /** band | status | off: what a classic (non-fullscreen) session shows. */
  inlineView: 'band' | 'status' | 'off'
  /** Whether a docking layout opens the panes at session start; false leaves them to /factory. */
  openOnStart: boolean
}

export const readOptions = (options: Record<string, unknown>): Options => ({
  refreshSeconds: Math.max(5, Number(options.refreshSeconds ?? 15) || 15),
  // Quiet unless asked: nothing is drawn or read until the person opens a view.
  inlineView: ['band', 'status'].includes(String(options.inlineView)) ? (String(options.inlineView) as 'band' | 'status') : 'off',
  openOnStart: ['true', '1', 'yes', 'on'].includes(String(options.openOnStart ?? false).toLowerCase()),
})

export const errorText = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)

/**
 * A timeout reads as one short line (`prometheus: timed out`) that fits a 40-column pane; any
 * other text is unchanged, and so is a bad_data error that only names a `timeout` parameter.
 * The full text stays in the pane's detail.
 */
export const shortError = (source: string, text: string): string =>
  !/invalid parameter/i.test(text) && /\btimed?[ -]?out\b|\btimeout\b|\bno complete answer\b/i.test(text)
    ? `${source}: timed out`
    : text

export const ago = (at: number | null, now: number): string => {
  if (at === null) return 'never'
  const s = Math.max(0, Math.round((now - at) / 1000))
  if (s < 60) return `${s}s ago`
  if (s < 3600) return `${Math.round(s / 60)}m ago`
  if (s < 172_800) return `${Math.round(s / 3600)}h ago`
  return `${Math.round(s / 86_400)}d ago`
}

/** An age without the "ago": 19h, 6m. */
export const agoShort = (at: number, now: number): string => ago(at, now).replace(/ ago$/, '')

/** How long until a moment: "58m", "2h". */
export const until = (at: number, now: number): string => ago(now, at).replace(/ ago$/, '')


/** Execute a bounded host visibility probe. No business source uses this helper. */
export function spawn($: EngineInterface, argv: readonly string[], timeoutMs: number, _purpose?: string) {
  return $.process.run([...argv], { timeoutMs })
}
// ---------------------------------------------------------------- drawing

// The bar tokens of ui/glyphs and status steps from the dataviz reference palette: they read on light and dark surfaces.
// Text never wears them; a mark beside the text carries the state.
export const INK = {
  calm: ACCENT,
  done: DONE,
  doing: IN_PROGRESS,
  stalled: STALLED,
  ready: READY,
  blocked: BLOCKED,
  warning: '#fab219',
  critical: '#d03b3b',
  track: 'rgba(128,128,128,0.22)',
  muted: 'rgba(128,128,128,0.38)',
}
export const CARD_BG = 'rgba(128,128,128,0.08)'
export const CARD_BG_OPEN = 'rgba(128,128,128,0.15)'

/**
 * A horizontal progress bar: a track, then stacked fills for done, in progress, stalled, blocked and ready out of total,
 * in the six tokens of the terminal bar. `stalled` is a part of `inProgress`; `blocked` is taken from what is neither done,
 * in progress nor ready.
 */
export const progressBar = (done: number, total: number, width: number, inProgress = 0, stalled = 0, ready = 0, blocked = 0): string => {
  const h = 6
  const d = total > 0 ? Math.max(0, Math.min(done, total)) : 0
  const i = total > 0 ? Math.max(0, Math.min(inProgress, total - d)) : 0
  const s = Math.max(0, Math.min(stalled, i))
  const r = total > 0 ? Math.max(0, Math.min(ready, total - d - i)) : 0
  const b = total > 0 ? Math.max(0, Math.min(blocked, total - d - i - r)) : 0
  // Each fill runs from the left edge to the end of its own category; later categories sit under earlier ones.
  const extent = (n: number) => (n > 0 ? Math.min(width, Math.max(h, (n / total) * width)) : 0)
  const rect = (w: number, fill: string) =>
    w > 0 ? `<rect x="0" y="0" width="${w.toFixed(1)}" height="${h}" rx="3" fill="${fill}"/>` : ''
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${h}" viewBox="0 0 ${width} ${h}">` +
    rect(width, 'url(#backlog-dots)') +
    `<defs><pattern id="backlog-dots" width="4" height="4" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="0.8" fill="${TRACK}"/></pattern><pattern id="ready-hatch" width="4" height="4" patternUnits="userSpaceOnUse"><path d="M-1 1L1 -1M0 4L4 0M3 5L5 3" fill="none" stroke="${INK.ready}" stroke-width="1"/></pattern></defs>` +
    rect(extent(d + i + b + r), 'url(#ready-hatch)') +
    rect(extent(d + i + b), INK.blocked) +
    rect(extent(d + i), INK.stalled) +
    rect(extent(d + i - s), INK.doing) +
    rect(extent(d), INK.done) +
    `</svg>`
  )
}
// ---------------------------------------------------------------- panes

export type PaneSpec = { id: string; title: string }

/** Runs one startup step; a failure is logged and never stops the steps after it. */
export async function guarded($: EngineInterface, what: string, step: () => Promise<unknown>): Promise<void> {
  try {
    await step()
  } catch (error) {
    $.ui.log(`factory-panel: ${what} failed: ${errorText(error)}`, { to: 'debug' })
  }
}

// The panes this module opened that the host has not placed, by id, and the host's reason.
// A non-empty map means the status line carries a "waiting" message this module wrote.
const waiting = new Map<string, string>()
let waitReason = ''
let waitingText: string | undefined

/** Writes the status line for the current waiting set, or clears it once the set is empty. */
function showWaiting($: EngineInterface, specs: readonly PaneSpec[]): void {
  const titles = specs.filter(s => waiting.has(s.id)).map(s => s.title)
  const text =
    titles.length === 0
      ? undefined
      : `${titles.join(', ')} waiting (${waitReason}). Type /factory to open.`
  if (text === waitingText) return
  waitingText = text
  $.ui.status(text)
}

/**
 * Opens the given panes one at a time and says what the host answered. A pane opened unasked
 * (session start, session.attach) is only drawn once the terminal is wide enough or the person
 * opens it; the host keeps it open and places it then. A refusal is shown in the status line
 * and written to the debug log, not dropped, so a missing sidebar says why. `all` is every
 * pane of the mod, so the message names every pane still waiting, not only those opened now.
 * Never throws.
 */
export async function openPanes(
  $: EngineInterface,
  all: readonly PaneSpec[],
  toOpen: readonly PaneSpec[] = all,
): Promise<void> {
  for (const spec of toOpen) {
    try {
      const opened = await $.ui.open(spec)
      if (opened.isPlaced) waiting.delete(spec.id)
      else {
        waiting.set(spec.id, spec.title)
        waitReason = opened.reason
      }
    } catch (error) {
      waiting.set(spec.id, spec.title)
      waitReason = errorText(error)
    }
  }
  if (waiting.size > 0) {
    $.ui.log(`factory-panel: ${all.filter(s => waiting.has(s.id)).map(s => s.title).join(', ')} waiting: ${waitReason}`, {
      to: 'debug',
    })
  }
  showWaiting($, all)
}

/**
 * Reads which panes the host now lists. A pane that is placed, or that the person closed,
 * leaves the waiting set; the status line is rewritten to the panes still waiting and cleared
 * when none remain (a widened terminal places them).
 */
export async function settlePanes($: EngineInterface, specs: readonly PaneSpec[]): Promise<void> {
  if (waiting.size === 0) return
  const panes = await $.ui.panes()
  for (const id of [...waiting.keys()]) {
    if (!panes.some(p => p.id === id && !p.isPlaced)) waiting.delete(id)
  }
  showWaiting($, specs)
}

/** The specs an attach should open: those still open but unplaced, and any never opened. */
export async function paneIdsToReopen($: EngineInterface): Promise<ReadonlySet<string>> {
  return new Set((await $.ui.panes()).filter(p => !p.isPlaced).map(p => p.id))
}
