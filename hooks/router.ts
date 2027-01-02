import type { EngineInterface, On } from 'claude-code'

import { USER_COMMANDS } from './helptext'
import { acknowledge, act, answerText, lookup, openLogical, rpc, type Choice, type Seat } from './m65'
import { list, modules, resetModules, storeModules } from './selection'
import { defaultView, isViewId, showView } from './views'
import type { Options } from './shared'

const help = USER_COMMANDS.join('\n')

export async function choose($: EngineInterface, view: Seat, intent: Choice): Promise<string> {
  const opened = await openLogical($, view)
  if (opened.kind !== 'projection' || opened.projection === null) return answerText(opened)
  const { view: session, selection_revision } = opened.projection
  const result = await act($, { kind: 'select', view: session, expected: selection_revision, intent, intent_id: crypto.randomUUID() })
  $.ui.invalidate('ui.render')
  await acknowledge($, result)
  return answerText(result)
}

export async function refresh($: EngineInterface, view: Seat): Promise<string> {
  const opened = await openLogical($, view)
  if (opened.kind !== 'projection' || opened.projection === null) return answerText(opened)
  const { view: session, selection_revision, phase } = opened.projection
  const result = await act($, phase === 'Unselected'
    ? { kind: 'select', view: session, expected: selection_revision, intent: { choices: [] }, intent_id: crypto.randomUUID() }
    : { kind: 'refresh', view: session, expected: selection_revision, intent_id: crypto.randomUUID() })
  $.ui.invalidate('ui.render')
  await acknowledge($, result)
  return answerText(result)
}

export async function runFactory($: EngineInterface, options: Options, args: string, fullscreen: boolean): Promise<string> {
  const chunks = args.trim().split(/\s+/, 1)
  const verb = (chunks[0] ?? '').toLowerCase()
  const value = args.trim().slice(verb.length).trim()
  if (verb === 'help' && value === '') return help
  if (verb === 'show' && value === '') return answerText(await lookup($, 'scope'))
  if (verb === 'show' && value === 'fetch') {
    return 'Fetch counters are unavailable: no metrics owner is attached to this Panel session.'
  }
  if (verb === 'show' && value === 'actions') {
    const result = await rpc($, { call: 'resume' })
    if (result.kind !== 'actions') return answerText(result)
    return result.actions.map(action => `${action.action.kind} · ${answerText({ kind: 'action', action })}`).join('\n') || 'No pending actions.'
  }
  if (verb === 'scope' && value !== '') return choose($, 'scope', { choices: list(value) })
  if (verb === 'watch' && value !== '') return choose($, 'scope', value.toLowerCase() === 'off' ? { reset: true } : { choices: [`program:${value}`] })
  if (verb === 'use' && value !== '') return storeModules($, list(value))
  if (verb === 'teams' && value !== '') return choose($, 'scope', { teams: list(value) })
  if (verb === 'hosts' && (value === 'local' || value === 'all')) return choose($, 'factory', { hosts: [value] })
  if (verb === 'reset' && value === '') {
    await resetModules($)
    return choose($, 'scope', { reset: true })
  }
  if (value === '' && (verb === '' || isViewId(verb))) return showView($, options, verb === '' ? defaultView(await modules($)) : verb, fullscreen)
  return `Unknown Factory Panel command.\n\n${help}`
}

export function registerRouter(on: On, options: Options): void {
  on('command.run', { command: 'factory' }, async ($, e) => ({ text: await runFactory($, options, e.args ?? '', e.presentation?.isFullscreen === true) }))
  for (const command of ['scope', 'escalations', 'relay', 'team']) {
    on('command.run', { command }, async ($, e) => ({ text: await runFactory($, options, `${command} ${e.args ?? ''}`, e.presentation?.isFullscreen === true) }))
  }
}
