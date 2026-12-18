import type { EngineInterface, On } from 'claude-code'

import { MODULE_IDS } from './band/modules'
import { choiceApplied, scopeBannerNow, scopeDetailNow, scopeHeld, readForCommand } from './scope'
import { readRecords } from './progress'
import { SOURCE_NAMES, selectorErrorList, sourceState } from './sources'
import { ALL, WATCH_KEY, clearChoice, getSelection, listProgramNames, normalizeModules, refreshSelection, writeChoice } from './selection'
import type { Feature, Selection } from './selection'
import { defaultView, isViewId, showView } from './views'
import type { ViewId } from './views'
import { joinRefs, parseRefs, refOf, resolveScope, unresolvedText } from './scopechoice'
import { AGENT_LINES, SHOW_LINES, USER_COMMANDS } from './helptext'
import { fetchTable } from './meter'
import { ago } from './shared'
import type { Options } from './shared'

// The one command. `/factory` opens the detail, `/factory <view>` opens that view, `use`, `scope`,
// `teams`, `hosts`, `show` and `reset` choose and inspect what the panel shows, and `/factory help`
// explains. `/scope`, `/escalations`, `/relay` and `/team` take the arguments of the matching command.

const VALID_HOSTS = 'all, local'
const VALID_MODULES = MODULE_IDS.join(', ')

const CHOICE_HELP = [
  "  Choose:      what to display (your choice for this pane beats the program's scope and the automatic view)",
  ...USER_COMMANDS.map(line => `    ${line}`),
].join('\n')

const AGENT_HELP = ['Agents cannot type /factory. An agent changes what the panel shows with:', ...AGENT_LINES.map(line => `  ${line}`)].join('\n')

const SHOW_HELP = ['In /factory show:', ...SHOW_LINES.map(line => `  ${line}`)].join('\n')

const CLASSIC_HELP = [
  "factory-panel shows the factory's health, your program's progress and what needs you.",
  '  See it:      the line above the prompt. Each cell starts with a number.',
  '  Open more:   /factory, or /factory scope | work | leads | escalations | relay | team | factory',
  "  Switch:      type a cell's number at an empty prompt. r refreshes, Esc closes.",
  CHOICE_HELP,
].join('\n')

const QUIET_CLASSIC_HELP = [
  "factory-panel shows the factory's health, your program's progress and what needs you.",
  '  See it:      type /factory. The line above the prompt is off; set inlineView to band to show it.',
  '  Open more:   /factory, or /factory scope | work | leads | escalations | relay | team | factory',
  '  Switch:      r refreshes, Esc closes the view.',
  CHOICE_HELP,
].join('\n')

const FULLSCREEN_HELP = [
  "factory-panel shows the factory's health, your program's progress and what needs you.",
  '  See it:      the panel at the right of the chat, one tab for each view.',
  '  Open more:   /factory (focuses the panel), or /factory scope | work | leads | escalations | relay | team | factory',
  '  Switch:      click a tab, or type /factory and the view name. r refreshes.',
  CHOICE_HELP,
].join('\n')

export const helpText = (isFullscreen: boolean, _sel: Selection = getSelection(), inlineView: Options['inlineView'] = 'band'): string =>
  `${isFullscreen ? FULLSCREEN_HELP : inlineView === 'off' ? QUIET_CLASSIC_HELP : CLASSIC_HELP}\n\n${AGENT_HELP}\n\n${SHOW_HELP}`

const SOURCE_NOTE: Record<string, string> = { user: 'your choice', program: "the program's scope", default: 'automatic' }

/** Every failing source with its error, and the age of its last success where there is one. */
async function sourceLines($: EngineInterface): Promise<string[]> {
  if (SOURCE_NAMES.every(n => sourceState(n).error === null) && selectorErrorList().length === 0) return []
  const now = await $.clock.now()
  const records = await readRecords($)
  const lines: string[] = []
  for (const source of SOURCE_NAMES) {
    const state = sourceState(source)
    if (state.error === null && !(source === 'ix-board' && selectorErrorList().length > 0)) continue
    // The age of an ix-board selector comes from its record in progress.json; the other sources' from memory.
    const newest = Object.values(records).reduce<number | null>((m, r) => (m === null || r.at_ms > m ? r.at_ms : m), null)
    const at = source === 'ix-board' ? newest : state.okAt
    if (state.error !== null) lines.push(`  ${source}: ${state.error}${at === null ? '' : ` (last success ${ago(at, now)})`}`)
    if (source === 'ix-board')
      for (const e of selectorErrorList()) {
        const rec = records[e.key]
        lines.push(`  ix-board ${e.name}: ${e.error}${rec === undefined ? '' : ` (last success ${ago(rec.at_ms, now)})`}`)
      }
  }
  return lines.length === 0 ? [] : ['Source errors:', ...lines]
}

/** The program lines of `/factory show`: each program's name and who set its scope when, or why there is none. */
async function programLine($: EngineInterface, sel: Selection): Promise<string> {
  const ps = sel.program
  if (ps.status === 'pending') return 'Program: not read yet'
  if (ps.status === 'failed') return `Program: unreadable (${ps.why})`
  const unread = ps.unreadable.map(u => `Program: unreadable (${u.name}: ${u.why})`)
  if (ps.programs.length === 0) return unread.length === 0 ? 'Program: none (no program lists this session)' : unread.join('\n')
  const now = await $.clock.now()
  const found = ps.programs.map(p => {
    if (p.refs.length === 0) return `Program: ${p.name}, no scope set`
    const set = [p.setBy === null ? null : `by ${p.setBy}`, p.setAt === null ? null : ago(p.setAt, now)].filter(Boolean).join(' ')
    return `Program: ${p.name}, scope ${joinRefs(p.refs)}${set === '' ? '' : ` set ${set}`}${p.description === null ? '' : ` (${p.description})`}`
  })
  return [...found, ...unread].join('\n')
}

/** What is shown and where each value came from. */
export const showText = async ($: EngineInterface, sel: Selection): Promise<string> => {
  const line = (name: Feature, value: string, source: string) => `  ${name.padEnd(8)} ${value}   [${source}] ${SOURCE_NOTE[source]}`
  const id = sel.identity
  // The state the panes keep is the host's; a caller without it just has no banner line.
  const banner = await scopeBannerNow($, sel).catch(() => null)
  const detail = await scopeDetailNow($, sel).catch(() => [])
  const chosen = await scopeHeld($).then(held => held.meta.chosen, () => undefined)
  const scope =
    sel.scope.error !== null
      ? `unusable: ${sel.scope.error}`
      : chosen?.value === sel.scope.value && chosen.name !== null && chosen.name !== sel.scope.value
        ? `${chosen.name} (${sel.scope.value})`
        : sel.scope.value
  return [
    id.status === 'detected' ? `Session key: ${sel.key} (address ${id.address}, third segment: ${id.segment})` : `Session key: ${sel.key} (could not tell who this session is)`,
    ...(sel.watch === null ? [] : [`  watching ${sel.watch}   [user] your choice (/factory watch off stops)`]),
    await programLine($, sel),
    line('modules', sel.modules.value.join(', '), sel.modules.source),
    line('hosts', sel.hosts.value, sel.hosts.source),
    line('scope', scope, sel.scope.source),
    line('teams', sel.teams.value.length > 0 ? sel.teams.value.join(', ') : 'every team', sel.teams.source),
    ...(banner === null || sel.scope.error !== null ? [] : [banner]),
    ...(sel.scope.warning === null ? [] : [sel.scope.warning]),
    ...detail,
    sel.hasChoices ? `Your choices: set in ~/.ix/factory-panel/choices/${sel.key}.json. /factory reset clears them.` : 'Your choices: none.',
    ...sel.notes.map(n => `Note: ${n}`),
    ...(await sourceLines($)),
  ].join('\n')
}

const list = (text: string): string[] => text.split(/[\s,]+/).filter(Boolean)

/** A typed command is on screen: one gated read of the scope it is about to print. Where none can be made, what is held is printed. */
const readScope = ($: EngineInterface, changed: boolean): Promise<void> => readForCommand($, changed).catch(() => undefined)

/** After a choice: re-read what it selects and say what is now shown. */
async function applied($: EngineInterface, lead: string): Promise<string> {
  const sel = await choiceApplied($)
  return `${lead}\n${await showText($, sel)}`
}

/** What `/factory scope` with nothing after it says: the scope shown and how to change it. */
function scopeNow(sel: Selection): string {
  const shown = sel.scope.error !== null ? `unusable: ${sel.scope.error}` : sel.scope.value
  return [`Scope: ${shown} [${sel.scope.source}] ${SOURCE_NOTE[sel.scope.source]}.`, 'Type /factory scope <name|ref>[, <name|ref>...] to show another for this pane, or /factory scope all for every lane.'].join('\n')
}

async function choose($: EngineInterface, command: string, rest: string): Promise<string> {
  const failed = async (what: () => Promise<void>, lead: string): Promise<string> => {
    try {
      await what()
    } catch (error) {
      return `Could not save your choice: ${error instanceof Error ? error.message : String(error)}`
    }
    return applied($, lead)
  }
  switch (command) {
    case 'use': {
      const asked = list(rest)
      const modules = normalizeModules(asked)
      if (asked.length === 0) return `/factory use needs module names. The modules are: ${VALID_MODULES}.`
      const unknown = asked.filter(n => !(MODULE_IDS as readonly string[]).includes(n.toLowerCase()))
      if (unknown.length > 0) return `${unknown.join(', ')} is not a module. The modules are: ${VALID_MODULES}.`
      return failed(() => writeChoice($, c => ({ ...c, modules })), `Showing ${modules.join(', ')}.`)
    }
    case 'scope': {
      if (rest.trim().toLowerCase() === ALL) return failed(() => writeChoice($, c => ({ ...c, scope: ALL })), 'Scope: all, for this pane.')
      // Names may hold spaces: only a comma separates two of them.
      const inputs = rest.split(',').map(t => t.trim()).filter(Boolean)
      const resolved = await resolveScope($, inputs)
      if (!resolved.ok) return unresolvedText(resolved)
      const value = joinRefs(resolved.refs)
      const names = resolved.refs.map(r => (r.label === null ? refOf(r.kind, r.id) : `${r.label} (${refOf(r.kind, r.id)})`)).join(', ')
      if (parseRefs(value) === null) return `ix-board resolved "${rest}" to no ref. The scope is unchanged.`
      return failed(() => writeChoice($, c => ({ ...c, scope: value })), `Scope: ${names}, for this pane.`)
    }
    case 'teams': {
      const named = list(rest)
      const teams = named.some(t => t.toLowerCase() === ALL) ? [ALL] : named
      if (teams.length === 0) return '/factory teams needs team names, for example /factory teams QSL,ENG.'
      return failed(() => writeChoice($, c => ({ ...c, teams })), `Teams: ${teams.join(', ')}.`)
    }
    case 'hosts': {
      const hosts = rest.trim().toLowerCase()
      if (hosts !== 'all' && hosts !== 'local') return `"${rest.trim()}" is not a hosts scope. The values are: ${VALID_HOSTS}.`
      return failed(() => writeChoice($, c => ({ ...c, hosts })), `Hosts: ${hosts}.`)
    }
    case 'watch': {
      // One line, not the whole report: `/factory show` has that.
      const said = async (name: string): Promise<string> => `Watching ${name}${await watchedScope()}. /factory watch off stops.`
      const watchedScope = async (): Promise<string> => {
        const sel = await choiceApplied($)
        if (sel.scope.error !== null) return `: ${sel.scope.error}`
        const refs = parseRefs(sel.scope.value) ?? []
        if (refs.length === 0) return ': scope all'
        const first = refs[0]!
        const what = sel.scope.description ?? sel.scope.labels[refOf(first.kind, first.id)] ?? refOf(first.kind, first.id)
        const kinds = ['initiative', 'project', 'ticket'].map(k => [k, refs.filter(r => r.kind === k).length] as const).filter(([, n]) => n > 0)
        return `: ${what} (${kinds.map(([k, n]) => `${n} ${k}${n === 1 ? '' : 's'}`).join(', ')})`
      }
      const quiet = async (what: () => Promise<void>, line: () => Promise<string>): Promise<string> => {
        try {
          await what()
        } catch (error) {
          return `Could not save your choice: ${error instanceof Error ? error.message : String(error)}`
        }
        return line()
      }
      const asked = rest.trim()
      if (asked.toLowerCase() === 'off') {
        const was = getSelection().watch
        return quiet(() => writeChoice($, ({ program: _, ...c }) => c), async () => (await choiceApplied($), was === null ? 'Not watching a program.' : `Stopped watching ${was}.`))
      }
      const found = await listProgramNames($)
      if (!found.ok) return `Could not list the programs: ${found.why}. Watching is unchanged.`
      const names = [...new Set(found.names)]
      if (names.length === 0) return 'ix-board lists no program to watch. Watching is unchanged.'
      const name = asked === '' ? (names.length === 1 ? names[0]! : undefined) : names.find(n => n.toLowerCase() === asked.toLowerCase())
      if (name === undefined) return `${asked === '' ? 'Several programs exist' : `${asked} is not a program`}. Type /factory watch <program>, one of: ${names.join(', ')}.`
      return quiet(() => writeChoice($, c => ({ ...c, [WATCH_KEY]: name })), () => said(name))
    }
    default:
      return failed(() => clearChoice($), "Cleared your choices; the scope follows the program's and everything else the automatic view.")
  }
}

/** Runs one `/factory` command and returns the line to print. */
export async function runFactory($: EngineInterface, options: Options, args: string, isFullscreen: boolean): Promise<string> {
  const text = args.trim()
  const command = (text.split(/\s+/)[0] ?? '').toLowerCase()
  const rest = text.slice(command.length).trim()
  // What the mod has read so far, from memory: it starts no read and no process of its own.
  if (command === 'show' && rest.toLowerCase() === 'fetch') return fetchTable()
  // Every command sees the program and the files as they are now, so a scope set a moment ago counts.
  const sel = await refreshSelection($)
  if (command === 'help' && rest === '') return helpText(isFullscreen, sel, options.inlineView)
  if (command === 'show' && rest === '') {
    await readScope($, false)
    return showText($, sel)
  }
  if (command === 'reset' && rest === '') return choose($, 'reset', '')
  if (command === 'scope' && rest !== '') return choose($, 'scope', rest)
  if (command === 'watch') return choose($, 'watch', rest)
  if (['use', 'teams', 'hosts'].includes(command)) return choose($, command, rest)
  let view: ViewId
  if (text === '') view = defaultView(sel.modules.value)
  else if (isViewId(command) && rest === '') view = command
  else return `"${text}" is not a /factory command.\n\n${helpText(isFullscreen, sel, options.inlineView)}`
  const opened = await showView($, options, view, isFullscreen)
  return view === 'scope' && text !== '' ? `${opened}\n${scopeNow(sel)}` : opened
}

// The terminal says whether it docks panes. The desktop app's commands carry no layout, but it docks them: where a
// desktop client draws and no terminal does, the answer is the docked one. Read when the command runs, so that it
// holds after a reload, which keeps the client attached without a new attach.
async function full($: EngineInterface, e: { presentation?: { isFullscreen?: boolean } }): Promise<boolean> {
  if (e.presentation?.isFullscreen === true) return true
  const surfaces = await $.session.surfaces().catch(() => [])
  return surfaces.includes('desktop') && !surfaces.includes('terminal')
}

/** `/factory` and the per-view aliases, which take the arguments of the matching `/factory` command. */
export function registerRouter(on: On, options: Options): void {
  on('command.run', { command: 'factory' }, async ($, e) => ({ text: await runFactory($, options, e.args ?? '', await full($, e)) }))
  on('command.run', { command: 'scope' }, async ($, e) => ({ text: await runFactory($, options, `scope ${e.args ?? ''}`, await full($, e)) }))
  on('command.run', { command: 'escalations' }, async ($, e) => ({ text: await runFactory($, options, `escalations ${e.args ?? ''}`, await full($, e)) }))
  on('command.run', { command: 'relay' }, async ($, e) => ({ text: await runFactory($, options, `relay ${e.args ?? ''}`, await full($, e)) }))
  on('command.run', { command: 'team' }, async ($, e) => ({ text: await runFactory($, options, `team ${e.args ?? ''}`, await full($, e)) }))
}
