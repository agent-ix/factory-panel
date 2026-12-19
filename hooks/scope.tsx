import { atom, read, update } from 'claude-code'
import type { EngineInterface, On } from 'claude-code'

import type { ChosenScope, ScopeInitiative, ScopeMeta, ScopeProject, ScopeCard, ScopeWarning, SourceError } from '../types'
import { widgets } from './ui/widgets'
import { ACCENT } from './ui/glyphs'
import { CARD_BG, after, ago, agoShort, errorText, progressBar } from './shared'
import { SCOPE_REUSE_MS, listLeads, readLead } from './leads'
import type { LeadRead, WorkReport } from './leads'
import { REFRESH_BUDGET_MS, resetBoard, selectorsOfRefs } from './board'
import { loadProgress, progressKeyOf } from './progressview'
import { holdBoard, keepBoards } from './work'
import type { Selector } from './board'
import { labelOf, namesOf, parseRefs, scopeRefs } from './scopechoice'
import { STALE_MS } from './progress'
import { setSelectorErrors, sourceClear, sourceFailed, sourceOk } from './sources'
import { scopeDetail } from './showscope'
import { isDue, markStale, track } from './schedule'
import { NO_SCOPE_IN, scopeBanner, scopeTeams, shownCards, statusOf, teamOf } from './band/modules'
import { assignedTo, cardRosters, heldLeads, ownersShown, pollLeadList, toggleOwners } from './leadlist'
import { getSelection, programRead, refreshProgram, refreshSelection, scopeKeyOf, scopeOf, selectionReady } from './selection'
import type { Selection } from './selection'
import type { Options } from './shared'

// The Scope pane. The scope shown is the programs' (`ix-board program list --mine`) or the one the user chose for this
// pane (`/factory scope`): one card (one per program where there are several), its progress from `ix-board scope status` over its refs. Where neither names any, the
// scope is `all`, and the pane shows one card for each lane of the selected teams that has a scope of its own, as the
// lane's relay work report gives it (`agent-msg work show`).

const PANE = 'scope'
const TITLE = 'Scope'
export const PANE_SPEC = { id: PANE, title: TITLE }
export const NO_SELECTORS = 'no selectors'
/** The first drawing of a choice waits at most this long for the leads' reports; the rest are drawn when they answer. */
const FIRST_DRAW_MS = 5_000

const cards = atom({ plugin: 'factory-panel', key: 'cards' } as const, [] as ScopeCard[], {
  shape: 'cards-8',
})
const scopeMeta = atom(
  { plugin: 'factory-panel', key: 'scopeMeta' } as const,
  { at: null, busy: false, error: null, errors: [] } as ScopeMeta,
  { shape: 'scopeMeta-5' },
)
export const scopeCollapsed = atom({ plugin: 'factory-panel', key: 'scopeCollapsed' } as const, [] as string[])
const scopeShowDone = atom({ plugin: 'factory-panel', key: 'scopeShowDone' } as const, false)
/** Whether the footer warning is expanded to its full messages. */
const scopeWarnings = atom({ plugin: 'factory-panel', key: 'scopeWarnings' } as const, false)

// ---------------------------------------------------------------- data

type Entry = { view: ScopeCard; selectors: Selector[] }

const blank = (address: string): ScopeCard => ({
  address,
  machine: address.split(':')[0] ?? '',
  kind: '',
  summary: '',
  status: 'unknown',
  parts: { initiatives: 0, projects: 0, tickets: 0 },
  setAt: null,
  fetchedAt: null,
  initiatives: [],
  loose: [],
  header: null,
  warnings: [],
  title: null,
  via: null,
  notes: [],
  selectors: [],
})

const countsOf = (selectors: readonly Selector[]): ScopeCard['parts'] => ({
  initiatives: selectors.filter(s => s.kind === 'initiative').length,
  projects: selectors.filter(s => s.kind === 'project').length,
  tickets: selectors.filter(s => s.kind === 'ticket').length,
})

/** The card of a lane's own scope, from the `scope` of its work report. */
const leadEntry = (lead: string, report: WorkReport, note: string | null): Entry => {
  const selectors = selectorsOfRefs(scopeRefs(report.scope?.refs))
  return {
    view: {
      ...blank(report.binding?.address ?? lead),
      notes: note === null ? [] : [note],
      machine: report.binding?.machine ?? lead.split(':')[0] ?? '',
      kind: report.binding?.kind ?? '',
      summary: report.scope?.description ?? '',
      status: statusOf(report.agents),
      parts: countsOf(selectors),
      setAt: typeof report.scope?.set_at_ms === 'number' ? report.scope.set_at_ms : null,
      selectors,
    },
    selectors,
  }
}

/** The card of the shown scope: its progress is ix-board's over its refs. */
function chosenEntry(value: string, title: string, labels: Readonly<Record<string, string>>, partOf?: string): Entry {
  const selectors = selectorsOfRefs((parseRefs(value) ?? []).map(r => ({ ...r, label: labels[`${r.kind}:${r.id}`] ?? null })))
  return {
    view: { ...blank(value), kind: 'scope', title, summary: '', via: 'chosen', selectors, parts: countsOf(selectors), ...(partOf === undefined ? {} : { partOf }) },
    selectors,
  }
}

/** The title of the shown scope: the names of its refs, as known now. */
const titleOf = (value: string, names: readonly { value: string; name: string | null }[]): string =>
  (parseRefs(value) ?? []).map(r => labelOf(`${r.kind}:${r.id}`, names.find(n => n.value === `${r.kind}:${r.id}`)?.name)).join(', ')

/** Whether a read has finished for the scope and teams now selected, so that what it did not find is known to be absent. */
const isRead = (meta: ScopeMeta, sel: Selection): boolean => meta.at !== null && meta.scope === scopeKeyOf(scopeOf(sel))

/** The banner line for the scopes now held; `/factory show` prints the same line. */
export async function scopeBannerNow($: EngineInterface, sel: Selection): Promise<string | null> {
  const scope = scopeOf(sel)
  const all = await read($, cards)
  const banner = scopeBanner(scope, all, sel.scope.source)
  if (isRead(await read($, scopeMeta), sel)) return banner
  // Before a read, that no lane reports a scope is not known.
  return banner?.startsWith(NO_SCOPE_IN) ? null : banner
}

/**
 * The lines of `/factory show` for the cards the selection shows: how old the data is, or that it is not read yet,
 * then notes, totals, and every initiative and project with its numbers.
 */
export async function scopeDetailNow($: EngineInterface, sel: Selection): Promise<string[]> {
  const all = await read($, cards)
  const meta = await read($, scopeMeta)
  const now = await $.clock.now()
  if (sel.scope.error !== null) return []
  const shown = shownCards(all, scopeOf(sel))
  const detail = scopeDetail(shown, now)
  if (!isRead(meta, sel)) {
    const failure = meta.error ?? meta.errors.find(e => e.source === 'agent-msg work')?.text
    const why = running !== null ? ': it is being read now, run /factory show again' : failure === undefined ? '' : `: the last read failed: ${failure}`
    return [`scope data: not read yet${why}`, ...detail]
  }
  const answered = shown.flatMap(f => (f.fetchedAt === null ? [] : [f.fetchedAt]))
  const age = `scope data: read ${ago(meta.at!, now)}${answered.length === 0 ? '' : `, progress from ${ago(Math.min(...answered), now)}`}`
  return [age, ...detail]
}

/** One refresh at a time: a tick that arrives during one is run once, after it. */
let running: Promise<void> | null = null
let again = false
let againManual = false
let againAnew = false
let againFull = false

/**
 * Reads every card. `anew` reads the lanes' reports again even where the other view has just read them. `isMembership`
 * reads only which tickets the shown scope holds, for the Work tab: its one scope status, and no lane or name.
 */
export function pollScope($: EngineInterface, manual = false, anew = manual, isMembership = false): Promise<void> {
  if (running !== null) {
    again = true
    againFull ||= !isMembership
    againManual ||= manual
    againAnew ||= anew
    return running
  }
  running = (async () => {
    try {
      let asManual = manual
      let asAnew = anew
      let isFirstPass = true
      let isNarrow = isMembership
      do {
        again = false
        againManual = false
        againAnew = false
        againFull = false
        const narrow = isNarrow
        const how = asManual
        const reuse = asAnew ? 0 : SCOPE_REUSE_MS
        const early = isFirstPass
        isFirstPass = false
        await track($, narrow ? 'membership' : 'scope', () => readScopeCards($, how, reuse, early, narrow))
        asManual = againManual
        asAnew = againAnew
        isNarrow = !againFull
      } while (again)
    } finally {
      running = null
    }
  })()
  return running
}

/** How long a typed command waits for the read it asks for before it answers with what is held. */
export const COMMAND_WAIT_MS = 5_000

/**
 * The read a typed command asks for. A command is on screen, so the scope is read although no view may be drawn,
 * through the same gates as a view's reads: ix-board is never asked sooner than its gate allows. A choice (`changed`)
 * reads for what is now selected; otherwise only a source that is due is read, and a read under way is waited for.
 */
export async function readForCommand($: EngineInterface, changed: boolean): Promise<void> {
  const reading = changed || isDue('scope', await $.clock.now()) ? pollScope($, false, changed) : running
  if (reading !== null) await Promise.race([reading, after($, COMMAND_WAIT_MS)])
}

/** The cards held and how they were read, which the Work view filters by. */
export async function scopeHeld($: EngineInterface): Promise<{ cards: ScopeCard[]; meta: ScopeMeta }> {
  const [held, meta] = await Promise.all([read($, cards), read($, scopeMeta)])
  return { cards: held, meta }
}

/** Whether a read of the scope has ended, well or not: the scope statuses it asked for are then held. */
export async function scopeWasRead($: EngineInterface): Promise<boolean> {
  const meta = await read($, scopeMeta)
  return meta.at !== null || meta.error !== null
}

/**
 * Reads what a choice just written selects: the selection, and marks what the scope reads as due at the next drawing of
 * a view that shows it. A typed command, which answers in words, reads the scope as well.
 */
export async function choiceApplied($: EngineInterface, isCommand = true): Promise<Selection> {
  const sel = await refreshSelection($)
  markStale('scope', 'board', 'work', 'tickets', 'projects', 'membership', 'retro')
  // Where none can be made, what is held is drawn.
  if (isCommand) await readForCommand($, true).catch(() => undefined)
  $.ui.invalidate('ui.render')
  return sel
}

/** Forgets the refresh state of an earlier session; the tests start each session from nothing. */
export function resetScope(): void {
  resetBoard()
  running = null
  again = false
  againManual = false
  againAnew = false
  againFull = false
}

/**
 * One refresh of every card; false when the relay could not be read (ix-board's reads have their own gate). With
 * `early`, lane scopes not yet drawn are drawn from the reports in after FIRST_DRAW_MS, and another refresh is asked for.
 */
async function readScopeCards($: EngineInterface, manual: boolean, reuseMs: number, early: boolean, isMembership: boolean): Promise<boolean> {
  // With no scope shown there is no membership to read.
  if (isMembership) {
    await selectionReady()
    if (!programRead()) await refreshProgram($)
    if (parseRefs(getSelection().scope.value) === null || getSelection().scope.error !== null) return true
  }
  await update($, scopeMeta, m => ({ ...m, busy: true }))
  try {
    // The scope needs to know who this session is, and its program, before it knows what to read.
    await selectionReady()
    if (!programRead()) await refreshProgram($)
    const sel = getSelection()
    const scope = scopeOf(sel)
    const teams = scopeTeams(scope)
    const heldFor = scopeKeyOf(scope)
    const errors: SourceError[] = []
    // A stored value that is no scope shows nothing: the pane says the error instead.
    if (sel.scope.error !== null) {
      await update($, cards, () => [])
      await keepBoards($, new Set())
      const now = await $.clock.now()
      await update($, scopeMeta, m => ({ ...m, at: now, busy: false, error: null, errors, heldFor, scope: heldFor, chosen: undefined }))
      return true
    }
    const choice = parseRefs(scope.shown) === null ? null : scope.shown

    // Where the leads cannot be listed nothing is known of them: this read says nothing about what is absent.
    let listed = true
    // The same where some leads have not answered yet.
    let isPartial = false
    const isNewChoice = (await read($, scopeMeta)).scope !== heldFor
    const gather = async (): Promise<{ lead: string; report: WorkReport; note: string | null }[]> => {
      let leads: string[]
      try {
        leads = (await listLeads($, reuseMs === 0 ? 0 : undefined)).filter(a => teams === null || teams.some(t => t.toLowerCase() === teamOf(a).toLowerCase()))
      } catch (error) {
        listed = false
        errors.push({ source: 'agent-msg work', text: errorText(error) })
        sourceFailed('agent-msg work', errorText(error))
        return []
      }
      const answered: LeadRead[] = []
      const all = Promise.all(leads.map(async lead => void answered.push(await readLead($, lead, reuseMs))))
      isPartial = early && !isMembership && isNewChoice && (await Promise.race([all.then(() => false), after($, FIRST_DRAW_MS)]))
      if (!isPartial) await all
      else {
        listed = false
        again = true
        againFull = true
        againManual ||= manual
      }
      const reports = [...answered]
      // A lead another session is reading says nothing yet, so this read says nothing about what is absent.
      if (reports.some(r => r.pending === true)) listed = false
      const failedReads = reports.flatMap(r => (r.error === null ? [] : [{ lead: r.address, error: r.error }]))
      // A failure is shown for the leads inside the team filter, and, when every lead is read, any lead if all of them
      // failed (one with no live agent is normal there).
      const shownFails = failedReads.filter(() => teams !== null || failedReads.length === reports.length)
      // Whether the relay failed is told once every lead has answered.
      if (isPartial) return drawn(reports, await $.clock.now())
      if (shownFails.length > 0) {
        const text = shownFails.map(x => `${x.lead}: ${x.error}`).join(' · ')
        errors.push({ source: 'agent-msg work', text })
        sourceFailed('agent-msg work', text)
      } else sourceOk('agent-msg work', await $.clock.now())
      return drawn(reports, await $.clock.now())
    }
    // A report that could not be read now is drawn as it was last read, and says so.
    const drawn = (reports: readonly LeadRead[], now: number): { lead: string; report: WorkReport; note: string | null }[] =>
      reports.flatMap(r => (r.report ? [{ lead: r.address, report: r.report, note: r.error === null ? null : `work report not read, as read ${ago(r.at, now)}` }] : []))

    // A shown scope is drawn as itself, from its own scope status: no lane report is read for it.
    const prior = await read($, scopeMeta)
    let chosen: ChosenScope | undefined
    if (choice !== null) {
      const held = prior.chosen?.value === choice ? prior.chosen.name : null
      chosen = { value: choice, name: sel.scope.description ?? held ?? titleOf(choice, Object.entries(sel.scope.labels).map(([value, name]) => ({ value, name }))) }
    }
    const reports = choice !== null ? [] : await gather()
    // No lead was asked, so a failure of an earlier read of them says nothing of what is drawn now.
    if (choice !== null) sourceClear('agent-msg work')

    const leadEntries = reports.map(r => leadEntry(r.lead, r.report, r.note)).filter(e => e.selectors.length > 0 || e.view.summary !== '')
    // Several programs: one card for each, with its own progress.
    const parts = choice !== null && sel.scope.source === 'program' ? sel.scope.parts : []
    const entries: Entry[] =
      chosen === undefined ? leadEntries : parts.length > 0 ? parts.map(p => chosenEntry(p.value, p.name, sel.scope.labels, chosen!.value)) : [chosenEntry(chosen.value, chosen.name ?? chosen.value, sel.scope.labels)]
    if (isMembership && chosen === undefined) {
      const now = await $.clock.now()
      await update($, scopeMeta, m => ({ ...m, at: now, busy: false, error: null, errors, heldFor, chosen }))
      return errors.length === 0
    }
    // The programs' cards keep the order ix-board lists them in.
    if (parts.length === 0) entries.sort((a, b) => a.view.address.localeCompare(b.view.address))

    // Each source is drawn when it answers: the reports first, with the progress of the last refresh.
    const before = await read($, cards)
    const first = entries.map(e => {
      const prior = before.find(f => f.address === e.view.address)
      const noSelectors = e.selectors.length === 0
      return { ...e.view, ...(prior === undefined ? {} : { initiatives: prior.initiatives, loose: prior.loose, header: prior.header, warnings: prior.warnings, fetchedAt: prior.fetchedAt }), notes: [...e.view.notes, ...(noSelectors ? [NO_SELECTORS] : [])] }
    })
    await update($, cards, () => first)
    await update($, scopeMeta, m => ({ ...m, errors, heldFor, chosen }))
    // The Work tab keeps the answers of the cards now shown only, so that none of an earlier scope places a ticket.
    await keepBoards($, new Set(entries.filter(e => e.selectors.length > 0).map(e => progressKeyOf(e.selectors))))

    // The shown scope's refs are named beside the progress where no description or label names them.
    const unnamed = chosen !== undefined && parts.length === 0 && sel.scope.description === null ? (parseRefs(chosen.value) ?? []).map(r => `${r.kind}:${r.id}`).filter(v => sel.scope.labels[v] === undefined) : []
    const naming = isMembership || unnamed.length === 0 ? Promise.resolve() : namesOf($, parseRefs(chosen!.value)!.map(r => `${r.kind}:${r.id}`), undefined, sel.scope.labels).then(async names => {
      const name = titleOf(chosen!.value, names)
      chosen = { ...chosen!, name }
      await update($, scopeMeta, m => ({ ...m, chosen }))
      await update($, cards, list => list.map(f => (f.via === 'chosen' && f.address === chosen!.value ? { ...f, title: name } : f)))
    })
    const failed = new Map<string, { name: string; error: string }>()
    // The 30 seconds of the refresh count from here, the first ix-board call, not from the lookups above.
    const endsAt = (await $.clock.now()) + REFRESH_BUDGET_MS
    await Promise.all(
      entries.map(async e => {
        if (e.selectors.length === 0) return
        const loaded = await loadProgress($, e.selectors, manual, endsAt, failed)
        // Another session is reading and has left nothing yet: this card has not answered.
        await holdBoard($, progressKeyOf(e.selectors), loaded?.board ?? { board: null, at: null, error: null })
        if (loaded === null) return
        const { progress } = loaded
        await update($, cards, list => list.map(f => (f.address === e.view.address ? { ...f, ...progress, notes: [...e.view.notes, ...(progress.notes ?? [])] } : f)))
      }),
    )
    await naming.catch(() => undefined)
    // A source nobody asks any more says nothing: ix-board when no card has a selector.
    if (entries.every(e => e.selectors.length === 0)) sourceClear('ix-board')
    setSelectorErrors(failed)
    const now = await $.clock.now()
    // With nothing to draw and reports still coming in, the views keep saying that the scope is being read.
    // A membership read says nothing of the other cards, so it claims no read of the scope.
    await update($, scopeMeta, m => ({ at: isPartial && entries.length === 0 ? m.at : now, busy: isPartial, error: null, errors, heldFor, chosen, ...(listed && !isMembership ? { scope: heldFor } : isMembership && m.scope !== undefined ? { scope: m.scope } : {}) }))
    return errors.length === 0
  } catch (error) {
    await update($, scopeMeta, m => ({ ...m, busy: false, error: errorText(error) }))
    return false
  }
}

/** Where the scope shown comes from, in a few words: the header's caption. */
export const sourceText = (sel: Selection): string => {
  const names = sel.program.status === 'found' ? sel.program.programs.map(p => p.name) : []
  const program = names.length === 0 ? null : `${names.length === 1 ? 'program' : 'programs'} ${names.join(', ')}`
  if (sel.scope.error !== null) return sel.scope.source === 'program' ? 'program scope unreadable' : 'stored scope unusable'
  if (sel.scope.source === 'user') return parseRefs(sel.scope.value) === null ? 'all lanes, your choice' : 'your choice for this pane'
  if (sel.scope.source === 'program') return program ?? 'program'
  return program === null ? 'all lanes: no program' : `all lanes: ${program} ${names.length === 1 ? 'has' : 'have'} no scope`
}

async function toggleCollapsed($: EngineInterface, address: string): Promise<void> {
  await update($, scopeCollapsed, list =>
    list.includes(address) ? list.filter(a => a !== address) : [...list, address],
  )
}

async function toggleWarnings($: EngineInterface): Promise<void> {
  await update($, scopeWarnings, v => !v)
}

async function toggleShowDone($: EngineInterface): Promise<void> {
  await update($, scopeShowDone, v => !v)
}

// ---------------------------------------------------------------- pane

/** Registers the command; called once at session start. register.tsx opens the pane, and hooks/visible.ts reads while it is drawn. */
export async function startScope($: EngineInterface, _options: Options): Promise<void> {
  await $.command.register({ name: 'scope', description: 'Same as /factory scope' })
}

export function registerScope(on: On, _options: Options): void {
  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const els = $.ui.resolve(e)
    const { Box, Text, Button } = els
    const { segmentBar, progressRow, legend } = widgets(els)
    const Svg = e.surface !== 'terminal' && 'Svg' in els ? els.Svg : null
    const [all, meta, collapsed, showDone, warnOpen] = await Promise.all([
      read($, cards),
      read($, scopeMeta),
      read($, scopeCollapsed),
      read($, scopeShowDone),
      read($, scopeWarnings),
    ])
    const now = await $.clock.now()
    const width = Math.max(30, e.props.bodyColumns ?? 60)
    // Only the cards the selection shows; the team scope groups them under each team.
    const sel = getSelection()
    const scope = scopeOf(sel)
    const list = sel.scope.error === null ? shownCards(all, scope) : []
    const notice = sel.scope.error
    // Under each team's name where the cards of several teams are listed.
    const grouped = list.every(f => f.via !== 'chosen') && new Set(list.map(f => teamOf(f.address).toLowerCase())).size > 1
    const banner = sel.scope.error === null ? scopeBanner(scope, all, sel.scope.source) : null

    const bar = (done: number, inProgress: number, stalled: number, ready: number, blocked: number, total: number, cells: number) =>
      Svg && (
      <Svg source={progressBar(done, total, cells * 7, inProgress, stalled, ready, blocked)} alt={`${done} of ${total} done`} width={cells * 7} height={6} />
      )

    if (e.props.placement === 'widget') {
      const first = list[0]
      const done = first?.header?.done ?? 0
      const total = first?.header?.total ?? 0
      return (
        <Box flexDirection="row" gap={1}>
          <Text weight="semibold">{notice !== null ? 'scope ▲' : `${list.length} ${list.length === 1 ? 'scope' : 'scopes'}`}</Text>
          {first && total > 0 && <Text dimColor>· {Math.min(first.header && (first.header.partial || first.header.oldestAt !== null || first.header.notExpanded > 0) ? 99 : 100, Math.round((100 * done) / total))}% {first.title ?? first.address}</Text>}
        </Box>
      )
    }

    /** A bare UUID in a name is shown as its first 8 characters, on one line. */
    const shortId = (n: string) => n.replace(/\b([0-9a-f]{8})-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '$1')
    const age = (at: number) => agoShort(at, now)
    const isDone = (p: ScopeProject) => !p.failed && p.total > 0 && p.done >= p.total
    const oldNote = (at: number | null) => (at === null ? null : `includes old data (oldest ${age(at)})`)

    /** The columns every bar of the card shares: set by the card before its rows are drawn. */
    let cols = { name: 16, bar: 12 }
    /** The count column is a constant: `999/999 13m` fits, so no row's content ever moves a bar. */
    const COUNT = 12
    const clip = (t: string, cells: number) => (t.length > cells ? `${t.slice(0, Math.max(1, cells - 1))}…` : t)

    /** One row: a name (or a button) in the name column, a bar of the shared width and `done/total` in the right column; a failed one has a dim empty bar and a dash. */
    const row = (key: string, name: any, x: { done: number; total: number; inProgress: number; stalled: number | null; ready: number | null; blocked: number | null; failed: boolean; ageText?: string; stale?: boolean }, indent: number) => {
      const total = x.failed ? 1 : x.total
      const done = x.failed ? 0 : x.done
      const inProgress = x.failed ? 0 : x.inProgress
      const [stalled, ready, blocked] = x.failed ? [0, 0, 0] : [x.stalled ?? 0, x.ready ?? 0, x.blocked ?? 0]
      return (
        <Box key={key} flexDirection="row" gap={1} alignItems="center">
          <Box width={cols.name + indent} paddingLeft={indent}>{name}</Box>
          {Svg ? bar(done, inProgress, stalled, ready, blocked, total, cols.bar - indent) : segmentBar(`${key}-bar`, done, inProgress, stalled, ready, blocked, total, cols.bar - indent)}
          <Box width={COUNT} flexDirection="row" justifyContent="flex-end">
            <Text dimColor size="caption" tabular wrap="truncate-end">{x.failed ? '—' : `${x.done}/${x.total}`}</Text>
            {!x.failed && x.ageText ? <Text dimColor={!x.stale} color={x.stale ? 'warning' : undefined} size="caption" tabular>{` ${x.ageText}`}</Text> : null}
          </Box>
        </Box>
      )
    }

    const INDENT = 2
    // Implements: FR-033-AC-5
    const ownership = await ownersShown($) ? await heldLeads($, now) : null
    const projectLabel = (p: ScopeProject) => shortId(p.name)
    const projectRow = (p: ScopeProject, prefix: string, indent: number, address: string) => {
      const label = clip(projectLabel(p), cols.name)
      const dim = p.failed || isDone(p) || p.old
      const summary = row(`${prefix}-${p.key}`, <Text dimColor={dim} wrap="truncate-end">{label}</Text>, { ...p, ageText: !p.failed && p.old && p.at !== null ? age(p.at) : '', stale: p.at !== null && now - p.at > STALE_MS }, indent)
      if (!ownership) return summary
      const assignments = assignedTo(p, cardRosters(sel, address, ownership.lists))
      return (
        <Box key={`${prefix}-${p.key}-owners`} flexDirection="column">
          {summary}
          {assignments.map((line, i) => <Text key={'owner-' + i} size="caption" dimColor>{'  ' + line}</Text>)}
        </Box>
      )
    }

    const plural = (n: number) => (n === 1 ? '1 initiative not expanded' : `${n} initiatives not expanded`)
    /** The prose of one card, shown only in the footer expansion. */
    const proseOf = (f: ScopeCard): string[] => {
      const lines: string[] = []
      const hd = f.header
      for (const i of f.initiatives) {
        if (i.failed !== null) {
          lines.push(`${i.name}: ${i.failed}`)
          continue
        }
        for (const p of i.projects) if (!p.failed) lines.push(`${i.name} / ${p.name}: ${p.total - p.done} remaining · ready ${p.ready ?? '-'} · blocked ${p.blocked ?? '-'}`)
        const old = oldNote(i.oldestAt)
        lines.push(`${i.name}: ${i.counted} of ${i.enumerated} projects${i.partial ? ', partial' : ''}${old === null ? '' : `, ${old}`}`)
      }
      if (f.loose.length > 0 && f.initiatives.length > 0) lines.push(`not in a selected initiative: ${f.loose.map(p => p.name).join(', ')}`)
      if (hd !== null) {
        const old = oldNote(hd.oldestAt)
        lines.push(`total: ${hd.counted} of ${hd.enumerated} projects${hd.partial ? ', partial' : ''}${old === null ? '' : `, ${old}`}${hd.notExpanded > 0 ? `, ${plural(hd.notExpanded)}` : ''}`)
        if (hd.stages.length > 0) lines.push(hd.stages.map(([k, v]) => `${k} ${v}`).join(' · '))
      } else if (f.initiatives.some(i => i.failed !== null)) lines.push(plural(f.initiatives.filter(i => i.failed !== null).length))
      lines.push(...f.notes)
      return lines
    }

    const card = (f: ScopeCard) => {
      const hd = f.header
      const uncertain = hd !== null && (hd.partial || hd.oldestAt !== null)
      const pct = hd === null || hd.total === 0 ? null : Math.min(uncertain ? 99 : 100, Math.round((100 * hd.done) / hd.total))
      const barDone = hd === null ? 0 : uncertain && hd.total > 0 ? Math.min(hd.done, hd.total - 1) : hd.done
      const isOpen = !collapsed.includes(f.address)
      const hiddenCount = [...f.initiatives.flatMap(i => i.projects), ...f.loose].filter(isDone).length
      const visible = (list: ScopeProject[]) => (showDone ? list : list.filter(p => !isDone(p)))
      // Two fixed bar columns, functions of the card width only: top-level rows start their bar at A, child rows at A plus the
      // indent, both ending at the same right edge, so no bar moves when rows come, go, collapse or fail.
      const nameCol = Math.max(10, Math.floor(width * 0.35))
      cols = { name: nameCol, bar: Math.max(6 + INDENT, width - 3 - nameCol - COUNT - 2) }

      // The overall bar spans the card: the width minus the count column, on one row with the total.
      const headBar = Math.max(8, width - 3 - COUNT - 1)

      const initiativeBlock = (i: ScopeInitiative) => {
        const shut = collapsed.includes(i.key)
        const label = clip(`${shut ? '▸' : '▾'} ${shortId(i.name)}`, cols.name)
        const iu = i.partial || i.oldestAt !== null
        const done = iu && i.total > 0 ? Math.min(i.done, i.total - 1) : i.done
        const name = <Button key={`ini-${f.address}-${i.key}`} plain label={label} onPress={() => void toggleCollapsed($, i.key)} />
        return (
          <Box key={`init-${f.address}-${i.key}`} flexDirection="column">
            {row(`irow-${f.address}-${i.key}`, name, { done, total: i.total, inProgress: i.inProgress, stalled: i.stalled, ready: i.ready, blocked: i.blocked, failed: i.failed !== null || i.counted === 0 }, 0)}
            {!shut && i.failed === null && visible(i.projects).map(p => projectRow(p, `${f.address}-${i.key}`, INDENT, f.address))}
          </Box>
        )
      }

      return (
        <Box key={f.address} flexDirection="column" padding={1} gap={1} backgroundColor={CARD_BG}>
          <Box flexDirection="row" justifyContent="space-between" alignItems="center">
            <Button key={`scope-${f.address}`} plain label={`${isOpen ? '▾' : '▸'} ${f.title ?? f.address}`} onPress={() => void toggleCollapsed($, f.address)} />
            {pct !== null && (
              <Text weight="semibold" size="heading" tabular color={Svg ? undefined : ACCENT}>{pct}%</Text>
            )}
          </Box>

          {f.summary && <Text dimColor size="caption">{f.summary}</Text>}

          {hd !== null && (
            <Box flexDirection="column">
              <Box key={`head-${f.address}`} flexDirection="row" gap={1} alignItems="center">
                {Svg ? bar(barDone, hd.inProgress, hd.stalled ?? 0, hd.ready ?? 0, hd.blocked ?? 0, hd.total, headBar) : segmentBar(`all-${f.address}`, barDone, hd.inProgress, hd.stalled ?? 0, hd.ready ?? 0, hd.blocked ?? 0, hd.total, headBar)}
                <Box width={COUNT} justifyContent="flex-end">
                  <Text dimColor size="caption" tabular>{hd.done}/{hd.total}</Text>
                </Box>
              </Box>
              {legend()}
            </Box>
          )}

          {isOpen && (f.initiatives.length > 0 || f.loose.length > 0) && (
            <Box flexDirection="column">
              {f.initiatives.map(initiativeBlock)}
              {visible(f.loose).map(p => projectRow(p, `${f.address}-loose`, 0, f.address))}
            </Box>
          )}

          {isOpen && hiddenCount > 0 && (
            <Button key={`done-${f.address}`} plain label={showDone ? 'hide complete' : `+ ${hiddenCount} complete`} onPress={() => void toggleShowDone($)} />
          )}

          <Box flexDirection="row" justifyContent="space-between">
            <Text dimColor size="caption">{f.kind}</Text>
            <Text dimColor size="caption" tabular>
              {[f.setAt !== null && `set ${age(f.setAt)}`, f.fetchedAt !== null && `synced ${age(f.fetchedAt)}`].filter(Boolean).join(' · ')}
            </Text>
          </Box>
        </Box>
      )
    }

    // Every error of the pane folds into one list: the failed projects and initiatives of each card (a project once), and the source errors.
    const seen = new Set<string>()
    const warnings: ScopeWarning[] = []
    for (const f of list) {
      for (const w of f.warnings) {
        const id = `${w.kind}:${w.id ?? w.name}`
        if (!seen.has(id)) {
          seen.add(id)
          warnings.push(w)
        }
      }
    }
    for (const x of meta.errors) warnings.push({ kind: 'source', name: x.source, text: x.text, id: null })
    if (meta.error) warnings.push({ kind: 'source', name: 'refresh', text: meta.error, id: null })
    const messages = warnings.map(w => (w.kind === 'source' ? `${w.name}: ${w.text}` : `${w.name}${w.id !== null ? ` (${w.id})` : ''}: ${w.text}`))
    const prose = [...(banner === null ? [] : [banner]), ...list.flatMap(proseOf)]

    return (
      <Box flexDirection="column" gap={1}>
        <Box flexDirection="row" justifyContent="space-between" alignItems="center">
          <Box flexDirection="row" gap={1} alignItems="center">
            <Text weight="semibold" size="heading">Scope</Text>
            <Text dimColor size="caption">{sourceText(sel)}</Text>
          </Box>
          <Button key="owners" plain label={ownership ? "o hide owners" : "o owners"} hotkey="o" onPress={() => void toggleOwners($)} />
          <Button key="refresh" plain label="↻" hotkey="r" onPress={() => { void pollScope($, true); if (ownership) void pollLeadList($, true) }} />
        </Box>

        {ownership?.notes.map((note, i) => <Text key={'owner-note-' + i} color="warning">{note}</Text>)}
        {notice !== null && <Text color="warning">{notice}</Text>}
        {notice === null && sel.scope.warning !== null && <Text color="warning">{sel.scope.warning}</Text>}

        {list.length === 0 && notice === null && (
          <Text dimColor>
            {meta.busy || meta.at === null
              ? 'Reading the scope…'
              : 'No program scope, and no lane of these teams has a scope. Set one with ix-board scope set --program <P> <name|ref>...'}
          </Text>
        )}

        {list.map((f, i) => (
          <Box key={f.address} flexDirection="column" gap={1}>
            {grouped && (i === 0 || teamOf(list[i - 1]!.address).toLowerCase() !== teamOf(f.address).toLowerCase()) && (
              <Text weight="semibold">{teamOf(f.address)}</Text>
            )}
            {card(f)}
          </Box>
        ))}

        {warnings.length > 0 && warnOpen && (
          <Box key="warnings" flexDirection="column">
            {messages.map((t, i) => (
              <Text key={`w-${i}`} color="warning" size="caption">{t}</Text>
            ))}
            {prose.map((t, i) => (
              <Text key={`p-${i}`} dimColor size="caption">{t}</Text>
            ))}
          </Box>
        )}
        <Box flexDirection="row" justifyContent="flex-end" gap={2} alignItems="center">
          {warnings.length > 0 && (
            <Box key="warnings-chip" flexDirection="row" gap={1}>
              <Text color="warning">⚠</Text>
              <Button key="warnings-toggle" plain label={String(warnings.length)} onPress={() => void toggleWarnings($)} />
            </Box>
          )}
          <Text color="subtle" size="caption">
            {meta.busy ? 'refreshing…' : `updated ${ago(meta.at, now)}`}
          </Text>
        </Box>
        {e.props.placement === 'inline' && (
          <Text dimColor size="caption">
            Type a band number to switch views · r refresh · Esc close
          </Text>
        )}
      </Box>
    )
  })
}
