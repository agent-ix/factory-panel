import type { EngineInterface } from 'claude-code'

import { MODULE_IDS } from './band/modules'
import type { ModuleId, Scope } from './band/modules'
import { isDue, track } from './schedule'
import { joinRefs, parseRef, parseRefs, refOf, scopeRefs } from './scopechoice'
import type { ScopeRef } from './scopechoice'
import { saveShown } from './progress'
import { errorText, spawn } from './shared'

// What the panel shows is selected per feature: modules, hosts, scope and teams. The scope is that of the session's
// programs, from `ix-board program list --mine` (one card for each where there are several), unless the user chose
// another for this pane with `/factory scope`. Modules, hosts and teams are the user's choice
// (`/factory use|teams|hosts`), else the defaults from the relay (`agent-msg whoami`). Every choice is kept in
// choices/<key>.json; the mod writes nothing else to select. Nothing here asks a question.

/** The modules shown when the user selects none. */
export const FALLBACK_MODULES: readonly ModuleId[] = ['local', 'scope', 'lead', 'lanes', 'work']

export const FEATURES = ['modules', 'hosts', 'scope', 'teams'] as const
export type Feature = (typeof FEATURES)[number]
/** The choice-file key that names the program a session watches; it is a choice, not a displayed feature. */
export const WATCH_KEY = 'program'
/** The scope value, and the teams entry, that narrow nothing. */
export const ALL = 'all'
export type Source = 'user' | 'program' | 'default'
export type Hosts = 'all' | 'local'

/** `agent-msg whoami` gives up after this long: the band never waits longer than that. */
export const WHOAMI_TIMEOUT_MS = 5000
/** `ix-board program list` reads local files and herdr: it gives up after this long. */
export const PROGRAM_TIMEOUT_MS = 10_000

export type Identity =
  | { status: 'pending' | 'unknown' }
  | { status: 'detected'; address: string; host: string; team: string; segment: string }

/** One program the session belongs to, with its scope. */
type ApprovedQueue = { name: string; lanes: string[]; approved: number; target: number }
export type ProgramInfo = { name: string; teams?: string[]; refs: ScopeRef[]; description: string | null; setBy: string | null; setAt: number | null; queues?: ApprovedQueue[] }

/**
 * The session's programs as `ix-board program list --mine` gave them: none, one, or several where one coordinator runs
 * more than one, with those it could not load. `failed` where the command failed: the programs' scopes are not known.
 */
export type Program = { status: 'pending' } | { status: 'failed'; why: string } | { status: 'found'; programs: ProgramInfo[]; unreadable: Unreadable[] }

/** A program that may be the session's but that ix-board could not load, and why. */
export type Unreadable = { name: string; why: string }

/** One program's part of the scope shown, where the session has more than one program with a scope. */
export type ProgramPart = { name: string; value: string; description: string | null }

/** The values the choice file selects; a feature it does not select is absent. `scopeError` is why its scope is unusable. */
export type Picked = { modules?: ModuleId[]; hosts?: Hosts; scope?: string; teams?: string[]; program?: string; scopeError?: string }

export type ShownScope = {
  /** `all`, or the refs shown, joined by commas. */
  value: string
  source: Source
  /** The names of the refs, by ref, where known. */
  labels: Record<string, string>
  description: string | null
  /** Why no scope can be shown: a stored value that is no scope. Never shown as `all`. */
  error: string | null
  /** One part for each program with a scope, where there is more than one: each is a card of its own. */
  parts: ProgramPart[]
  /** The programs ix-board could not load, said beside the cards of those it could; null where there are none. */
  warning: string | null
}

export type Selection = {
  identity: Identity
  program: Program
  /** The file name of the session: its address with `:` and anything outside [A-Za-z0-9_.-] as `_`. */
  key: string
  modules: { value: ModuleId[]; source: Source }
  hosts: { value: Hosts; source: Source }
  scope: ShownScope
  teams: { value: string[]; source: Source }
  /** Notes about files or values that were ignored, each naming the file and the reason. */
  notes: string[]
  /** The program this session watches by its own choice, instead of the programs that list it; null where it watches none. */
  watch: string | null
  /** True when the user has a choice file with at least one choice. */
  hasChoices: boolean
}

// ---------------------------------------------------------------- pure parts

/** The module names in a list, in order, unknown names dropped and repeats after the first. */
export const normalizeModules = (names: readonly string[]): ModuleId[] =>
  names
    .map(t => t.trim().toLowerCase())
    .filter((t): t is ModuleId => (MODULE_IDS as readonly string[]).includes(t))
    .filter((t, i, all) => all.indexOf(t) === i)

/**
 * Reads `host:team:segment` out of `agent-msg whoami`: the first word of any line that has that
 * form (the real output is `host:team:segment  (location)  <models>`); `unknown` when none does.
 */
export const parseIdentity = (text: string): Identity => {
  for (const raw of text.split('\n')) {
    const m = /^([^\s:]+):([^\s:]+):([^\s:]+)$/.exec(raw.trim().split(/\s+/)[0] ?? '')
    if (m) return { status: 'detected', address: `${m[1]}:${m[2]}:${m[3]}`, host: m[1]!, team: m[2]!, segment: m[3]! }
  }
  return { status: 'unknown' }
}

/** The file name of a session: `default` without a placement. */
export const keyOf = (identity: Identity): string =>
  identity.status === 'detected' ? identity.address.replace(/:/g, '_').replace(/[^A-Za-z0-9_.-]/g, '_') : 'default'

/** The policy lists approvals, including spent tickets. Only the watcher proves readiness. */
// Implements: FR-028-AC-54
function queuesOf(value: unknown): ApprovedQueue[] {
  if (typeof value !== 'object' || !value || !('queues' in value) || !Array.isArray(value.queues)) return []
  const result: ApprovedQueue[] = []
  for (const q of value.queues) {
    if (typeof q?.name !== 'string' || !/^[A-Za-z0-9_.-]{1,64}$/.test(q.name) ||
        !Number.isSafeInteger(q.target_inventory) || q.target_inventory < 1 ||
        !Array.isArray(q.lanes) || !q.lanes.every((l: unknown) => typeof l === 'string' && /^[^:]+:[^:]+:[^:]+$/.test(l)) ||
        !Array.isArray(q.tickets) || !q.tickets.length || new Set(q.tickets).size !== q.tickets.length ||
        !q.tickets.every((t: unknown) => typeof t === 'string' && /^[A-Z][A-Z0-9]*-\d+$/.test(t))) return []
    result.push({ name: q.name, lanes: q.lanes, approved: q.tickets.length, target: q.target_inventory })
  }
  return result
}

// Implements: FR-028-AC-54
export function queueLine(program: Program, address: string): string | null {
  if (program.status !== 'found' || program.unreadable.length) return null
  const matches = program.programs.flatMap(p => p.queues ?? []).filter(q => q.lanes.some(l => l.toLowerCase() === address.toLowerCase()))
  const queue = matches.length === 1 ? matches[0] : undefined
  return queue ? `Queue ${queue.name} · ${queue.approved} approved in total · target ${queue.target} per lane` : null
}

/** The teams (second address segment) of a program's coordinator and lanes, once each, in order. */
// Implements: FR-034-AC-3
function teamsOf(coordinator: unknown, lanes: unknown): string[] {
  const addresses = [coordinator, ...(Array.isArray(lanes) ? lanes.map(l => (typeof l === 'object' && l !== null ? (l as { address?: unknown }).address : l)) : [])]
  const teams = addresses.map(a => (typeof a === 'string' ? /^[^\s:]+:([^\s:]+):[^\s:]+$/.exec(a)?.[1] : undefined)).filter((t): t is string => t !== undefined)
  return teams.filter((t, i) => teams.indexOf(t) === i)
}

/** One program object of `ix-board program list --mine --json`; null where it names no program. */
// Implements: FR-028-AC-54
function programOf(v: unknown): ProgramInfo | null {
  if (typeof v !== 'object' || v === null || typeof (v as { program?: unknown }).program !== 'string') return null
  const o = v as { program: string; scope?: unknown; automation?: unknown; coordinator?: unknown; lanes?: unknown }
  const queues = queuesOf(o.automation)
  const teams = teamsOf(o.coordinator, o.lanes)
  const scope = typeof o.scope === 'object' && o.scope !== null ? (o.scope as Record<string, unknown>) : null
  return {
    name: o.program,
    ...(teams.length ? { teams } : {}),
    ...(queues.length ? { queues } : {}),
    refs: scope === null ? [] : scopeRefs(scope.refs),
    description: scope !== null && typeof scope.description === 'string' && scope.description.trim() !== '' ? scope.description : null,
    setBy: scope !== null && typeof scope.set_by === 'string' ? scope.set_by : null,
    setAt: scope !== null && typeof scope.set_at_ms === 'number' ? scope.set_at_ms : null,
  }
}

/** What `ix-board --json program list --mine` printed: `{"programs": [...]}`, an empty list being no program. */
export function parsePrograms(text: string): Program {
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    return { status: 'failed', why: 'it printed text that is not JSON' }
  }
  const list = typeof json === 'object' && json !== null ? (json as { programs?: unknown }).programs : undefined
  if (!Array.isArray(list)) return { status: 'failed', why: 'it printed no programs list' }
  const unreadable = (json as { unreadable?: unknown }).unreadable
  if (!Array.isArray(unreadable)) return { status: 'failed', why: 'it printed no unreadable list' }
  const programs = list.map(programOf)
  if (programs.some(p => p === null)) return { status: 'failed', why: 'it printed a program with no name' }
  const bad = unreadable.map(u => (typeof u === 'object' && u !== null && typeof u.program === 'string' && typeof u.error === 'string' ? { name: u.program as string, why: u.error as string } : null))
  if (bad.some(u => u === null)) return { status: 'failed', why: 'it printed an unreadable program with no name or error' }
  return { status: 'found', programs: programs as ProgramInfo[], unreadable: bad as Unreadable[] }
}

/** `ignored` is true when the whole file was set aside, as if it did not exist. */
export type Parsed = { picked: Picked; notes: string[]; ignored?: boolean }

/** What is said of a stored scope that is no scope: never `all`, always what to type. */
const badScope = (file: string, value: unknown): string =>
  `${file}: scope ${JSON.stringify(value)} is not all or a list of initiative:, project: or ticket: refs. Type /factory scope <name> or /factory reset`

/** Reads a choice file's text. A file that is not a JSON object is ignored whole. */
export function parseFile(text: string, file: string): Parsed {
  const picked: Picked = {}
  const notes: string[] = []
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    return { picked, notes: [`${file}: ignored, not valid JSON`], ignored: true }
  }
  if (typeof json !== 'object' || json === null || Array.isArray(json)) return { picked, notes: [`${file}: ignored, not a JSON object`], ignored: true }
  const o = json as Record<string, unknown>
  for (const k of Object.keys(o)) {
    if ((FEATURES as readonly string[]).includes(k) || k === WATCH_KEY) continue
    if (k === 'focus') {
      // A file an earlier version wrote: its value is not read, and nothing is shown in its place.
      picked.scopeError = `${file} was written by an earlier factory-panel (it has a focus key). Type /factory reset, then /factory scope <name>`
      notes.push(picked.scopeError)
    } else notes.push(`${file}: ignored unknown key ${k}`)
  }
  const strings = (v: unknown): string[] | null => (Array.isArray(v) && v.every(x => typeof x === 'string') ? (v as string[]) : null)
  if ('modules' in o) {
    const list = strings(o.modules)
    const known = list === null ? [] : normalizeModules(list)
    if (list === null) notes.push(`${file}: modules ignored, not a list of names`)
    else if (known.length === 0) notes.push(`${file}: modules ignored, ${list.length === 0 ? 'the list is empty' : 'no known module name'}`)
    else picked.modules = known
  }
  if ('hosts' in o) {
    const v = typeof o.hosts === 'string' ? o.hosts.trim().toLowerCase() : ''
    if (v === 'all' || v === 'local') picked.hosts = v
    else notes.push(`${file}: hosts ignored, must be all or local`)
  }
  if ('scope' in o && picked.scopeError === undefined) {
    const v = o.scope
    const list = typeof v === 'string' ? [v] : strings(v)
    const refs = list?.map(x => parseRef(x))
    if (typeof v === 'string' && v.trim().toLowerCase() === ALL) picked.scope = ALL
    else if (refs !== undefined && refs.length > 0 && refs.every(r => r !== null)) picked.scope = joinRefs(refs as { kind: 'initiative' | 'project' | 'ticket'; id: string }[])
    else {
      picked.scopeError = badScope(file, v)
      notes.push(picked.scopeError)
    }
  }
  if (WATCH_KEY in o) {
    const v = typeof o[WATCH_KEY] === 'string' ? (o[WATCH_KEY] as string).trim() : ''
    if (v === '') notes.push(`${file}: program ignored, must be a program name`)
    else picked.program = v
  }
  if ('teams' in o) {
    const list = strings(o.teams)?.map(t => t.trim()).filter(Boolean)
    if (list === undefined || list.length === 0) notes.push(`${file}: teams ignored, must be a list of team names`)
    else picked.teams = list.filter((t, i) => list.indexOf(t) === i)
  }
  return { picked, notes }
}

/** The teams a list selects; none, where it names `all`, which is every team. */
const teamsValue = (list: readonly string[]): string[] => (list.some(t => t.toLowerCase() === ALL) ? [] : [...list])

/** The scope shown: the user's for this pane, else the program's, else all. A stored value that is no scope is an error. */
function shownScope(program: Program, choice: Picked): ShownScope {
  const labels: Record<string, string> = {}
  const programs = program.status === 'found' ? program.programs : []
  for (const p of programs) for (const r of p.refs) if (r.label !== null) labels[refOf(r.kind, r.id)] = r.label
  const scoped = programs.filter(p => p.refs.length > 0)
  const unread = program.status === 'found' ? program.unreadable : []
  const warning = unread.length === 0 ? null : unread.map(u => `program scope unreadable: ${u.name}: ${u.why}`).join('; ')
  if (choice.scopeError !== undefined) return { value: ALL, source: 'user', labels, description: null, error: choice.scopeError, parts: [], warning: null }
  if (choice.scope !== undefined) {
    const refs = parseRefs(choice.scope)
    // Where the user chose exactly a program's refs, the program's description still says what they are.
    const same = scoped.find(p => joinRefs(p.refs) === choice.scope)
    return { value: refs === null ? ALL : choice.scope, source: 'user', labels, description: same?.description ?? null, error: null, parts: [], warning: null }
  }
  // Programs that could not be listed show no scope in place of theirs: never all.
  if (program.status === 'failed') return { value: ALL, source: 'program', labels, description: null, error: `ix-board program list failed: ${program.why}. Fix it, or type /factory scope <name> to choose a scope for this pane`, parts: [], warning: null }
  // A program that could not be loaded may be the one whose scope applies: never all in its place.
  if (scoped.length === 0 && warning !== null) return { value: ALL, source: 'program', labels, description: null, error: warning, parts: [], warning: null }
  if (scoped.length === 0) return { value: ALL, source: 'default', labels, description: null, error: null, parts: [], warning: null }
  const refs = scoped.flatMap(p => p.refs).filter((r, i, all) => all.findIndex(o => o.kind === r.kind && o.id === r.id) === i)
  // Programs with the same refs share one card.
  const parts: ProgramPart[] = []
  for (const p of scoped) {
    const value = joinRefs(p.refs)
    const same = parts.find(x => x.value === value)
    if (same === undefined) parts.push({ name: p.name, value, description: p.description })
    else same.name = `${same.name}, ${p.name}`
  }
  if (parts.length === 1) return { value: parts[0]!.value, source: 'program', labels, description: scoped[0]!.description, error: null, parts: [], warning }
  return { value: joinRefs(refs), source: 'program', labels, description: null, error: null, parts, warning }
}

/** Decides each feature from the highest source that selects it. */
export function decide(identity: Identity, choice: Picked, notes: string[], hasChoices: boolean, program: Program = { status: 'pending' }): Selection {
  const unknown = identity.status === 'unknown'
  const pick = <T,>(c: T | undefined, dflt: T): { value: T; source: Source } => (c !== undefined ? { value: c, source: 'user' } : { value: dflt, source: 'default' })
  // A watched program's own teams show where no teams are chosen, whoever the session is.
  const watched = choice.program !== undefined && program.status === 'found' ? program.programs[0]?.teams : undefined
  const teams = pick<string[]>(choice.teams, watched ?? (identity.status === 'detected' ? [identity.team] : []))
  return {
    identity,
    program,
    key: keyOf(identity),
    modules: pick<ModuleId[]>(choice.modules, [...FALLBACK_MODULES]),
    // With no way to tell who the session is, the automatic scope is the whole factory.
    hosts: pick<Hosts>(choice.hosts, unknown || choice.program !== undefined ? 'all' : 'local'),
    scope: shownScope(program, choice),
    teams: { value: teamsValue(teams.value), source: teams.source },
    notes,
    watch: choice.program ?? null,
    hasChoices,
  }
}

/** The scope the band's modules read. */
export const scopeOf = (s: Selection): Scope => ({
  hosts: s.hosts.value,
  shown: s.scope.value,
  error: s.scope.error,
  warning: s.scope.warning,
  teams: s.teams.value,
  ownTeam: s.identity.status === 'detected' ? s.identity.team : null,
  teamsSelected: s.teams.source !== 'default',
  identity: s.identity.status,
})

/** What a read of the scope is asked for: what is held answers this scope and these teams only. */
export const scopeKeyOf = (scope: { shown: string; error?: string | null; teams: readonly string[] }): string => `${scope.error == null ? scope.shown : 'error'}\u0000${scope.teams.join(',')}`

/** The modules to draw: the selection, with the host list first wherever the hosts scope is `all`. */
export const modulesToDraw = (s: Selection): ModuleId[] =>
  s.hosts.value === 'all' && !s.modules.value.includes('health') ? ['health', ...s.modules.value] : s.modules.value

// ---------------------------------------------------------------- state

const pendingSelection = (): Selection => decide({ status: 'pending' }, {}, [], false)

let current: Selection = pendingSelection()
let homeDir: string | undefined
/** The note found by the latest refresh that no band has drawn yet, with the content it was found for. */
let pendingNote: { key: string; text: string; drawn: boolean } | undefined
/** The content of the last note a band drew, so an unchanged file does not repeat it. */
let shownNoteKey = ''
let ready: Promise<void> = Promise.resolve()
let identity: Identity = { status: 'pending' }
let lookup: Promise<void> | undefined
let program: Program = { status: 'pending' }
let programLookup: Promise<void> | undefined
/** The program a read of `program` was made for: null for the session's own, else the watched name. */
let programFor: string | null = null
/** The scope last written to progress.json, so that an unchanged one is not written again. */
let savedShown = ''
/** Counts the resets, so that a lookup started before one does not set the program after it. */
let generation = 0

export const getSelection = (): Selection => current
/**
 * The note a band that is being drawn now shows. It stays on every draw until the next refresh;
 * a draw marks it drawn, and the refresh after that counts the content as shown. A refresh never
 * clears a note nobody has drawn, and a layout without a band never draws it.
 */
export function takeBandNote(): string | undefined {
  if (pendingNote === undefined) return undefined
  pendingNote.drawn = true
  return pendingNote.text
}
/** Resolves once the first identity lookup has answered or given up. */
export const selectionReady = (): Promise<void> => ready

/** Forgets everything the mod learned: a new session starts from the fallback. */
export function resetSelection(): void {
  generation++
  current = pendingSelection()
  identity = { status: 'pending' }
  program = { status: 'pending' }
  shownNoteKey = ''
  savedShown = ''
  pendingNote = undefined
  lookup = undefined
  programLookup = undefined
  programFor = null
  ready = Promise.resolve()
}

export async function home($: EngineInterface): Promise<string> {
  if (homeDir !== undefined) return homeDir
  const ran = await spawn($, ['printenv', 'HOME'], 5_000)
  homeDir = ran.stdout.trim()
  return homeDir
}

/** The directory of the mod's own state. */
export async function factoryDir($: EngineInterface): Promise<string> {
  return `${await home($)}/.ix/factory-panel`
}

/** Asks the relay who this session is; false when it could not say. */
async function lookupIdentity($: EngineInterface): Promise<boolean> {
  try {
    const who = await spawn($, ['agent-msg', 'whoami'], WHOAMI_TIMEOUT_MS, 'selection')
    identity = who.exitCode === 0 ? parseIdentity(who.stdout) : { status: 'unknown' }
  } catch {
    identity = { status: 'unknown' }
  }
  return identity.status === 'detected'
}

/**
 * Asks ix-board for the session's programs and their scopes. An empty list is an answer; a call that cannot run keeps
 * the programs last read. False only for a call that could not run.
 */
// Implements: FR-028-AC-54
async function lookupProgram($: EngineInterface, watch: string | null): Promise<boolean> {
  const started = generation
  try {
    const ran = await spawn($, ['ix-board', '--json', 'program', 'list', ...(watch === null ? ['--mine'] : [])], PROGRAM_TIMEOUT_MS, 'program')
    if (started !== generation) return false
    programFor = watch
    program = ran.exitCode === 0 ? watched(parsePrograms(ran.stdout), watch) : { status: 'failed', why: ran.stderr.trim().split('\n').pop() || ran.stdout.trim().split('\n').pop() || `ix-board exited ${ran.exitCode}` }
    return true
  } catch (error) {
    if (started === generation && program.status === 'pending') program = { status: 'failed', why: errorText(error) }
    if (started === generation && program.status === 'found') {
      program = { ...program, programs: program.programs.map(({ queues: _queues, ...rest }) => rest) }
    }
    return false
  }
}

const shown = (file: string, base: string): string => file.replace(base, '~/.ix/factory-panel')

/**
 * Reads `<dir>/<key>.json`, else `<dir>/default.json`. A file that is missing or ignored (not a JSON
 * object, not valid JSON) counts as if it did not exist, so the next one is read; what an ignored
 * file said is a note. `raw` is what was read, to tell a changed file from an unchanged one.
 */
async function readParsed($: EngineInterface, dir: string, key: string, base: string): Promise<{ parsed: Parsed; raw: string }> {
  const notes: string[] = []
  let raw = ''
  for (const name of key === 'default' ? ['default'] : [key, 'default']) {
    const file = `${dir}/${name}.json`
    let text: string
    try {
      text = await $.fs.read(file)
    } catch {
      continue // missing: try the next
    }
    const parsed = parseFile(text, shown(file, base))
    raw += text
    notes.push(...parsed.notes)
    // The program a session watches is its own: the shared default file never gives it to a keyed session.
    const { program: _watched, ...shared } = parsed.picked
    if (!parsed.ignored) return { parsed: { picked: name === key ? parsed.picked : shared, notes }, raw }
  }
  return { parsed: { picked: {}, notes }, raw }
}

/** The choices stored for this session, as the mod would apply them. */
async function readChoice($: EngineInterface, base: string, key: string): Promise<{ parsed: Parsed; raw: string; any: boolean }> {
  const found = await readParsed($, `${base}/choices`, key, base)
  const { scopeError: _, ...picked } = found.parsed.picked
  return { ...found, any: Object.keys(picked).length > 0 }
}

/**
 * Reads the identity (until it is known), the program and the choices, and decides each feature. Never throws and
 * never waits on a missing file. The identity lookup gives up after five seconds and leaves the session unidentified.
 * A `timed` refresh asks a relay that could not say less and less often, and ix-board for the program every 30
 * seconds; a refresh behind a command always asks.
 */
export function refreshSelection($: EngineInterface, timed = false): Promise<Selection> {
  const refreshed = readSelection($, timed, !timed)
  // Whatever waits for the selection waits for the files too, not only for the identity.
  if (identity.status !== 'detected') ready = refreshed.then(() => undefined)
  return refreshed
}

/**
 * Reads the program as well, where it is due: what draws or uses the scope calls this, so that a session with nothing on
 * screen asks ix-board nothing.
 */
export function refreshProgram($: EngineInterface): Promise<Selection> {
  return readSelection($, true, true)
}

/** Where every program is listed, a watched one is the single program named; no program of that name is a failure. */
// Implements: FR-034-AC-1
export function watched(read: Program, watch: string | null): Program {
  if (watch === null || read.status !== 'found') return read
  const same = (name: string) => name.toLowerCase() === watch.toLowerCase()
  const programs = read.programs.filter(p => same(p.name))
  const unreadable = read.unreadable.filter(u => same(u.name))
  if (programs.length === 0 && unreadable.length === 0) return { status: 'failed', why: `no program named ${watch}` }
  return { status: 'found', programs, unreadable }
}

/** Every program's name as `ix-board program list` gives them, for `/factory watch`. */
// Implements: FR-034-AC-2
export async function listProgramNames($: EngineInterface): Promise<{ ok: true; names: string[] } | { ok: false; why: string }> {
  try {
    const ran = await spawn($, ['ix-board', '--json', 'program', 'list'], PROGRAM_TIMEOUT_MS, 'program')
    if (ran.exitCode !== 0) return { ok: false, why: ran.stderr.trim().split('\n').pop() || `ix-board exited ${ran.exitCode}` }
    const read = parsePrograms(ran.stdout)
    if (read.status !== 'found') return { ok: false, why: read.status === 'failed' ? read.why : 'ix-board printed nothing' }
    return { ok: true, names: [...read.programs.map(p => p.name), ...read.unreadable.map(u => u.name)] }
  } catch (error) {
    return { ok: false, why: errorText(error) }
  }
}

/** Whether the program has been read once, well or not. */
export const programRead = (): boolean => program.status !== 'pending'

async function readSelection($: EngineInterface, timed: boolean, withProgram: boolean): Promise<Selection> {
  try {
    if (identity.status !== 'detected' && (lookup !== undefined || !timed || isDue('whoami', await $.clock.now()))) {
      lookup ??= track($, 'whoami', () => lookupIdentity($))
        .then(() => undefined)
        .finally(() => {
          lookup = undefined
        })
      await lookup
    }
    const base = await factoryDir($)
    const key = keyOf(identity)
    const choice = await readChoice($, base, key)
    const watch = choice.parsed.picked.program ?? null
    // A program named by a choice is asked for at once when the choice has changed since the last read.
    if (withProgram && (programLookup !== undefined || !timed || watch !== programFor || program.status === 'pending' || isDue('program', await $.clock.now()))) {
      programLookup ??= track($, 'program', () => lookupProgram($, watch))
        .then(() => undefined)
        .finally(() => {
          programLookup = undefined
        })
      await programLookup
    }
    const notes = [...choice.parsed.notes]
    // A note is kept for the next band that is drawn, unless that content has already been shown.
    const noteKey = notes.length === 0 ? '' : `${choice.raw}\u0000${notes.join('\n')}`
    if (pendingNote?.drawn === true) shownNoteKey = pendingNote.key
    pendingNote = notes.length > 0 && noteKey !== shownNoteKey ? { key: noteKey, text: notes.join(' · '), drawn: false } : undefined
    if (notes.length === 0) shownNoteKey = ''
    current = decide(identity, choice.parsed.picked, notes, choice.any, program)
    await recordShown($, current)
  } catch (error) {
    $.ui.log(`factory-panel: selection failed: ${errorText(error)}`, { to: 'debug' })
    current = decide(identity, {}, [], false, program)
  }
  return current
}

/** Names the scope this session shows in progress.json, where an agent can see that its change arrived. */
async function recordShown($: EngineInterface, sel: Selection): Promise<void> {
  const programName = sel.program.status === 'found' && sel.program.programs.length > 0 ? sel.program.programs.map(p => p.name).join(', ') : null
  const entry = { value: sel.scope.error === null ? sel.scope.value : 'error', source: sel.scope.source, program: programName, ...(sel.scope.error === null ? {} : { error: sel.scope.error }) }
  const text = JSON.stringify(entry)
  if (text === savedShown || sel.identity.status === 'pending') return
  savedShown = text
  await saveShown($, sel.key, entry, await $.clock.now()).catch(() => undefined)
}

/** Writes a change to the user's choices for this session's key. */
export async function writeChoice($: EngineInterface, change: (c: Picked) => Picked): Promise<void> {
  const base = await factoryDir($)
  const { parsed } = await readChoice($, base, current.key)
  const { scopeError: _, ...kept } = change(parsed.picked)
  const body: Record<string, unknown> = { ...kept }
  // A scope is stored as `all`, one ref, or a list of refs.
  if (kept.scope !== undefined) {
    const refs = parseRefs(kept.scope)
    body.scope = refs === null ? ALL : refs.length === 1 ? refOf(refs[0]!.kind, refs[0]!.id) : refs.map(r => refOf(r.kind, r.id))
  }
  await $.fs.write(`${base}/choices/${current.key}.json`, `${JSON.stringify(body, null, 2)}\n`)
}

/** Clears the user's choices for this session's key. */
export async function clearChoice($: EngineInterface): Promise<void> {
  await $.fs.write(`${await factoryDir($)}/choices/${current.key}.json`, '{}\n')
}
