import type { BoardView, Escalation, ScopeCard, Machine, RelayView, TeamView, WorkBoard, WorkLead } from '../../types'
import { agoShort } from '../shared'
import { cellBar, loadColor, tempColor, usd } from '../ui/glyphs'
import { ALL_TICKETS, chosenCards, scopeCounts } from '../work'
import type { ScopeFilter } from '../work'

// The band's modules. Each is a pure function of a snapshot of what the panes already collected,
// so a test seeds a snapshot and reads the cell back. A module with nothing to say returns null
// and drops out of the band.

export type ModuleId = 'health' | 'local' | 'scope' | 'queue' | 'lead' | 'lanes' | 'work' | 'attention' | 'relay' | 'team' | 'agents' | 'spend'

export const MODULE_IDS: readonly ModuleId[] = ['health', 'local', 'scope', 'queue', 'lead', 'lanes', 'work', 'attention', 'relay', 'team', 'agents', 'spend']

export type Tone = 'success' | 'warning' | 'error' | 'inactive' | 'claude'

export type Part = { text: string; tone?: Tone; dim?: boolean; bold?: boolean }

/** One module's cell: its text parts, the pane whose full view a press opens, and a detail line when it is not well. */
export type Cell = { id: ModuleId; pane: string; parts: Part[]; alert?: string }

/** What the selection narrows the band to. `teams` empty means every team. */
export type Scope = {
  hosts: 'all' | 'local'
  /** `all`, or the refs shown (`initiative:`, `project:` or `ticket:`), joined by commas. */
  shown: string
  /** Why no scope can be shown: a stored value that is no scope. */
  error?: string | null
  /** Programs that could not be loaded, said beside the cards of those that could. */
  warning?: string | null
  teams: readonly string[]
  /** The session's own team; null when the relay did not say. */
  ownTeam: string | null
  /** True when the user or a declaration chose the teams, so one that matches nothing is worth saying. */
  teamsSelected: boolean
  identity: 'pending' | 'detected' | 'unknown'
}

export type Snapshot = {
  machines: readonly Machine[]
  relay: RelayView
  board: BoardView
  cards: readonly ScopeCard[]
  escalations: readonly Escalation[]
  hiddenEscalations: readonly string[]
  /** Short name of the machine this session runs on, lower-case; '' when unknown. */
  localMachine: string
  scope: Scope
  /** The Team view's tiles per team. */
  teamViews: readonly TeamView[]
  /** True once the scope reports and once ix-board's agents have been read: only then can a team be said to match nothing. */
  cardsLoaded: boolean
  boardLoaded: boolean
  prometheusError: string | null
  /** When the relay check last answered (null: never) and what it last said when it failed. */
  relayAt: number | null
  relayError: string | null
  boardError: string | null
  /** When the snapshot was taken, ms since the epoch. */
  now: number
  work: WorkState
}

/** What the Work view holds: the leads and how their last read went (see WorkMeta), and the scope statuses. */
export type WorkState = { leads: readonly WorkLead[]; at: number | null; relayError: string | null; listed: number; boards: readonly WorkBoard[]; /** what the scope narrows the tickets to */ filter?: ScopeFilter }

// A machine whose relay watcher has not pushed for this long reads as down.
const DOWN_AFTER_SECS = 120

export const machineTone = (m: Machine): Tone => {
  if (m.lastSeenSecs === null) return 'inactive'
  if (m.lastSeenSecs > DOWN_AFTER_SECS) return 'error'
  const worst = [loadColor(m.cpuPct), tempColor(m.tempC), loadColor(m.memPct)]
  return worst.includes('error') ? 'warning' : worst.includes('warning') ? 'warning' : 'success'
}

const pct = (n: number | null): string => (n === null ? '—' : `${Math.round(n)}%`)

const fit = (text: string, max: number): string => (text.length <= max ? text : `${text.slice(0, max - 1)}…`)

const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase()

export const teamOf = (address: string): string => address.split(':')[1] ?? ''

/** The teams whose leads are read and listed; null is every team. */
export const scopeTeams = (scope: Scope): string[] | null => (scope.teams.length > 0 ? [...scope.teams] : null)

/** The cards this scope shows: the chosen scope's where it is held, else the leads' of the selected teams. */
export const shownCards = (all: readonly ScopeCard[], scope: Scope): ScopeCard[] => {
  if (scope.error != null) return []
  const chosen = chosenCards(all, scope.shown)
  if (chosen.length > 0) return chosen
  const teams = scopeTeams(scope)
  const shown = all.filter(f => f.via !== 'chosen' && (teams === null || teams.some(t => same(t, teamOf(f.address)))))
  // Together under each team, in the order the teams are listed.
  if (teams !== null) shown.sort((a, b) => teams.findIndex(t => same(t, teamOf(a.address))) - teams.findIndex(t => same(t, teamOf(b.address))))
  return shown
}

/** The start of the line that says no lane of the teams has a scope. */
export const NO_SCOPE_IN = 'no lane scope in'

/** The one line that says why these cards are shown; null while the session is still being identified. */
export const scopeBanner = (scope: Scope, cards: readonly ScopeCard[], source: 'user' | 'program' | 'default' = 'default'): string | null => {
  if (scope.error != null) return scope.error
  const chosen = chosenCards(cards, scope.shown)
  if (chosen.length > 1) return `program scopes: ${chosen.map(f => f.title ?? f.address).join(', ')}`
  if (chosen.length === 1) return `${source === 'program' ? 'program scope' : 'your choice'}: ${chosen[0]!.title ?? chosen[0]!.address}`
  const teams = scopeTeams(scope)
  if (teams === null) {
    if (scope.identity === 'unknown') return 'could not tell who this session is, showing the scope of every lane'
    return scope.identity === 'pending' ? null : 'lane scopes of every team'
  }
  const has = shownCards(cards, scope).length > 0
  return `${has ? 'lane scopes of' : NO_SCOPE_IN} ${teams.join(', ')}`
}

const scoped = (s: Snapshot): ScopeCard[] => shownCards(s.cards, s.scope)
const pickCard = (s: Snapshot): ScopeCard | undefined => scoped(s)[0]

/** Machines the hosts scope covers: every machine, or this one. */
const hostsOf = (s: Snapshot): readonly Machine[] =>
  s.scope.hosts === 'all' ? s.machines : s.machines.filter(m => m.name.toLowerCase() === s.localMachine)

/** What the scope has to say: who the session is, a stored scope that is unusable, a team nothing answers for. */
export const scopeNotes = (s: Snapshot): string[] => {
  const notes: string[] = []
  if (s.scope.identity === 'unknown') notes.push('could not tell who this session is')
  if (s.scope.error != null) notes.push(s.scope.error)
  if (s.scope.warning != null) notes.push(s.scope.warning)
  const known = new Set([...s.cards.map(f => teamOf(f.address).toLowerCase()), ...s.board.agents.map(a => a.team.toLowerCase())])
  // Only the sources of what is drawn are read, so both that could name a team must have answered,
  // ix-board for a list that holds it.
  if (s.cardsLoaded && s.boardLoaded)
    for (const t of s.scope.teams) if (s.scope.teamsSelected && s.board.teams.some(b => same(b, t)) && !known.has(t.toLowerCase())) notes.push(`team ${t} matched nothing`)
  return notes
}

const progressOf = (f: ScopeCard): { done: number; total: number; inProgress: number } => ({ done: f.header?.done ?? 0, total: f.header?.total ?? 0, inProgress: f.header?.inProgress ?? 0 })

/** The one project a scope is made of, when it is one. */
const onlyProject = (f: ScopeCard) => {
  const all = [...f.initiatives.flatMap(i => i.projects), ...f.loose]
  return f.initiatives.length === 0 && all.length === 1 ? all[0] : undefined
}

const health = (s: Snapshot): Cell | null => {
  const machines = hostsOf(s)
  if (machines.length === 0) return { id: 'health', pane: 'factory', parts: [{ text: 'hosts —', tone: 'inactive' }], alert: s.prometheusError ?? undefined }
  const parts: Part[] = []
  const down: string[] = []
  for (const m of machines) {
    const tone = machineTone(m)
    if (tone === 'error') down.push(m.name)
    parts.push({ text: tone === 'inactive' ? '○' : tone === 'warning' ? '▲' : '●', tone }, { text: ` ${m.name}  ` })
  }
  return { id: 'health', pane: 'factory', parts, alert: down.length > 0 ? `${down.join(', ')} not reporting` : undefined }
}

const local = (s: Snapshot): Cell | null => {
  const m = s.machines.find(x => x.name.toLowerCase() === s.localMachine)
  if (m === undefined) return { id: 'local', pane: 'factory', parts: [{ text: 'local —', tone: 'inactive' }] }
  // Numbers from a watcher that has gone quiet are old: say so instead of drawing them as current.
  if (m.lastSeenSecs === null || m.lastSeenSecs > DOWN_AFTER_SECS)
    return { id: 'local', pane: 'factory', parts: [{ text: `${m.name} ▲ no data`, tone: 'error' }], alert: `${m.name} is not reporting` }
  const parts: Part[] = [
    { text: 'CPU ', dim: true },
    { text: pct(m.cpuPct), tone: loadColor(m.cpuPct) },
    { text: '  Mem ', dim: true },
    { text: pct(m.memPct), tone: loadColor(m.memPct) },
  ]
  if (m.tempC !== null) parts.push({ text: `  ${Math.round(m.tempC)}°`, tone: tempColor(m.tempC) })
  const hot = loadColor(m.cpuPct) === 'error' || loadColor(m.memPct) === 'error' || tempColor(m.tempC) === 'error'
  return { id: 'local', pane: 'factory', parts, alert: hot ? `${m.name} is running hot` : undefined }
}

const scopeCell = (s: Snapshot): Cell | null => {
  if (s.scope.error != null) return { id: 'scope', pane: 'scope', parts: [{ text: 'scope ▲', tone: 'warning' }], alert: s.scope.error }
  const f = pickCard(s)
  if (f === undefined) return null
  const { done, total } = progressOf(f)
  const share = total > 0 ? done / total : null
  const label = f.title ?? onlyProject(f)?.name ?? (f.summary || f.address)
  const parts: Part[] = [
    { text: `${fit(label, 18)} `, bold: true },
    { text: cellBar(share, 8), tone: 'claude' },
    { text: share === null ? ' —' : f.header !== null && (f.header.partial || f.header.oldestAt !== null || f.header.notExpanded > 0) ? ` ~${Math.min(99, Math.round(share * 100))}%` : ` ${Math.round(share * 100)}%` },
  ]
  const count = scoped(s).length
  if (count > 1) parts.push({ text: ` +${count - 1}`, dim: true })
  if (s.scope.warning != null) parts.push({ text: ' ▲', tone: 'warning' })
  return { id: 'scope', pane: 'scope', parts, alert: s.scope.warning ?? f.warnings.find(w => w.kind === 'source')?.text }
}

const queue = (s: Snapshot): Cell | null => {
  const f = pickCard(s)
  if (f === undefined) return null
  const { inProgress } = progressOf(f)
  // An unknown Ready, as of a scope with no header yet, is a dash, never a smaller number.
  const ready = f.header?.ready ?? null
  return { id: 'queue', pane: 'scope', parts: [{ text: `${ready ?? '-'} ready`, tone: (ready ?? 0) > 0 ? 'warning' : undefined }, { text: ` · ${inProgress} doing`, dim: true }] }
}

/** A lead's status from the agents of its work report: failed, else running, else waiting, else done, else unknown. */
export const statusOf = (agents: readonly { status?: string }[] | undefined): string => {
  const has = (status: string) => (agents ?? []).some(a => a.status === status)
  return has('failed') ? 'failed' : has('running') ? 'running' : has('waiting') ? 'waiting' : has('done') ? 'done' : 'unknown'
}

const MARKS: Record<string, { mark: string; tone: Tone }> = {
  working: { mark: '◐', tone: 'claude' },
  running: { mark: '◐', tone: 'claude' },
  idle: { mark: '◌', tone: 'warning' },
  waiting: { mark: '◌', tone: 'warning' },
  failed: { mark: '✕', tone: 'error' },
  done: { mark: '✓', tone: 'success' },
}

const lead = (s: Snapshot): Cell | null => {
  const f = pickCard(s)
  if (f === undefined || f.via === 'chosen') return null
  const agent = s.board.agents.find(a => a.agent === f.address)
  const status = agent?.status ?? f.status
  const { mark, tone } = MARKS[status] ?? { mark: '○', tone: 'inactive' as Tone }
  return { id: 'lead', pane: 'scope', parts: [{ text: 'lead ', dim: true }, { text: `${f.address} ` }, { text: mark, tone }] }
}

const lanes = (s: Snapshot): Cell | null => {
  const teams = s.scope.teams
  const mine = teams.length === 0 ? s.board.agents : s.board.agents.filter(a => teams.some(t => same(t, a.team)))
  if (mine.length === 0) return null
  const count = (status: string) => mine.filter(a => a.status === status).length
  return {
    id: 'lanes',
    pane: 'factory',
    parts: [{ text: `${count('working')} working`, tone: 'claude' }, { text: ` · ${count('idle')} idle`, tone: count('idle') > 0 ? 'warning' : undefined }],
    alert: s.boardError === null ? undefined : `ix-board: ${s.boardError}`,
  }
}

const attention = (s: Snapshot): Cell | null => {
  const open = s.escalations.filter(e => e.status !== 'resolved' && !s.hiddenEscalations.includes(e.id)).length
  if (open === 0) return null
  return { id: 'attention', pane: 'escalations', parts: [{ text: `⚑ ${open} ${open === 1 ? 'escalation' : 'escalations'}`, tone: 'error', bold: true }] }
}

const relay = (s: Snapshot): Cell | null => {
  const r = s.relay
  if (s.relayAt === null && s.relayError === null) return null // not asked yet
  if (s.relayError !== null) return { id: 'relay', pane: 'relay', parts: [{ text: 'relay ▲', tone: 'warning' }], alert: `relay: ${s.relayError}` }
  if (!r.ok) return { id: 'relay', pane: 'relay', parts: [{ text: 'relay ▲', tone: 'warning' }], alert: `relay: ${r.redis || 'not ok'}` }
  const waiting = r.inboxWaiting + r.deadLetters
  if (waiting === 0) return null
  return { id: 'relay', pane: 'relay', parts: [{ text: `relay ${r.inboxWaiting} waiting`, tone: 'warning' }, { text: r.deadLetters > 0 ? ` · ${r.deadLetters} dead` : '', dim: true }] }
}

/** The leads' tickets, their open PRs and the day's merges; an unknown number is a dash, never a smaller one. */
const work = (s: Snapshot): Cell | null => {
  const w = s.work
  if (w.at === null && w.relayError === null) return null // not asked yet
  const filter = w.filter ?? ALL_TICKETS
  const known = w.leads.filter(l => l.readAt !== null)
  const unread = w.leads.length - known.length
  const old = known.filter(l => l.error !== null).length
  // With no report in hand, now or from an earlier read, nothing is known of the tickets.
  const isKnown = known.length > 0 || (unread === 0 && w.relayError === null)
  const c = scopeCounts(w.leads, w.boards, s.now, isKnown, w.listed, filter)
  const dash = (n: number | null, isAtLeast = false) => (n === null ? '—' : `${isAtLeast ? '≥' : ''}${n}`)
  // Each dash of the cell says why, a reason two share once.
  const why = [...new Set([c.prsWhy, c.mergedWhy].filter(r => r !== null))]
  // A lead that was never read, reports nothing or reports old work may hold more tickets and PRs than are counted.
  const isShort = c.reporting < c.listed
  const of = c.tickets !== null && isShort ? ` (${c.reporting}/${c.listed} leads)` : ''
  // A ticket whose project is unknown may be in the scope, so what is counted is a lower bound.
  const isPlaced = c.unplaced === 0
  const parts: Part[] = [
    { text: `${dash(c.tickets, isShort || !isPlaced)} ${c.tickets === 1 ? 'ticket' : 'tickets'}`, tone: c.tickets === null ? 'inactive' : undefined },
    { text: c.tickets === null || isPlaced ? '' : ` +${c.unplaced} unknown project`, dim: true },
    { text: filter.kind === 'unread' ? ' · scope not read' : '', tone: 'warning' },
    { text: `${of}${c.oldTickets > 0 ? ` · +${c.oldTickets} old` : ''}`, dim: true },
    { text: ` · ${dash(c.prsOpen, isShort || c.prsPartial || !isPlaced)} ${c.prsOpen === 1 ? 'PR' : 'PRs'} open`, dim: true },
    { text: ` · ${dash(c.merged, c.mergedPartial)} merged 24h`, dim: true },
    { text: c.oldAt === null ? '' : ` · ix-board ${agoShort(c.oldAt, s.now)} old`, tone: 'warning' },
    { text: why.length === 0 ? '' : ` (${why.join('; ')})`, dim: true },
  ]
  // The merges and PRs are ix-board's: where it fails, the scope's own warning says why.
  const board = scoped(s).flatMap(f => f.warnings).find(x => x.kind === 'source')?.text
  const failed = unread + old
  const earlier = old > 0 ? `, ${old} shown from an earlier read` : ''
  const partly = failed > 0 ? `agent-msg work: ${failed} of ${w.listed} leads not read${earlier}` : undefined
  const alert = w.relayError === null ? (partly ?? board) : `agent-msg work: ${w.relayError}`
  return { id: 'work', pane: 'work', parts, alert }
}

/** The teams the Team view and the team cell read: those selected, whatever the scope. None: every team. */
export const selectedTeams = (scope: Scope): string[] => [...scope.teams]

/**
 * The team views a selection reads: `shown`, those keyed with a selected team, in the selection's order; `unmatched`,
 * the exporter ids with no key, which cannot be matched to one; and the selected teams that have no series. With no
 * team selected every view is shown, those with a key first.
 */
export function viewsOf(views: readonly TeamView[], selected: readonly string[]): { shown: TeamView[]; unmatched: TeamView[]; missing: string[] } {
  const keyed = views.filter(v => v.keyed)
  const unkeyed = views.filter(v => !v.keyed)
  if (selected.length === 0) return { shown: [...keyed, ...unkeyed], unmatched: [], missing: [] }
  const of = (name: string) => keyed.filter(v => same(v.team, name))
  return { shown: selected.flatMap(of), unmatched: unkeyed, missing: selected.filter(name => of(name).length === 0) }
}

/** The views a one-line summary reads: the selected teams that have series, else the ids with no key. */
export const headlineViews = (views: readonly TeamView[], selected: readonly string[]): TeamView[] => {
  const { shown, unmatched } = viewsOf(views, selected)
  return shown.length > 0 ? shown : unmatched
}

/** The tickets closed today of the first team that has a count of them. */
const team = (s: Snapshot): Cell | null => {
  for (const t of headlineViews(s.teamViews, selectedTeams(s.scope))) {
    const { counts, atLeast } = t.days.closures
    const today = counts[counts.length - 1]
    if (today !== null && today !== undefined) return { id: 'team', pane: 'team', parts: [{ text: `${t.team} closed `, dim: true }, { text: `${atLeast ? '≥' : ''}${today}` }] }
  }
  return null
}

const agents = (s: Snapshot): Cell | null => {
  const machines = hostsOf(s)
  if (machines.length === 0) return null
  const sum = (pick: (m: Machine) => number) => machines.reduce((a, m) => a + pick(m), 0)
  return { id: 'agents', pane: 'factory', parts: [{ text: `${sum(m => m.panesWorking)} working`, tone: 'claude' }, { text: ` · ${sum(m => m.panesIdle)} idle`, dim: true }] }
}

const spend = (s: Snapshot): Cell | null => {
  const known = hostsOf(s).filter(m => m.spend24hUsd !== null)
  if (known.length === 0) return null
  return { id: 'spend', pane: 'factory', parts: [{ text: `${usd(known.reduce((a, m) => a + (m.spend24hUsd ?? 0), 0))} / 24h`, dim: true }] }
}

const BUILDERS: Record<ModuleId, (s: Snapshot) => Cell | null> = { health, local, scope: scopeCell, queue, lead, lanes, work, attention, relay, team, agents, spend }

/** Digits 1 to 9 go to the cells in the order drawn; a cell past the ninth has none. */
export const MAX_DIGITS = 9
export const digitFor = (index: number): string | undefined => (index < MAX_DIGITS ? String(index + 1) : undefined)

/** The cells for the listed modules, in order; a module with nothing to say is left out. */
export const buildCells = (ids: readonly string[], s: Snapshot): Cell[] =>
  ids
    .filter((id, i): id is ModuleId => (MODULE_IDS as readonly string[]).includes(id) && ids.indexOf(id) === i)
    .flatMap(id => {
      const cell = BUILDERS[id](s)
      return cell === null ? [] : [cell]
    })
