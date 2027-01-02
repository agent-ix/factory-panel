import type { EngineInterface } from 'claude-code'

// Pane presentation preferences live here. Scope choices go through M65.
export const MODULE_IDS = ['health', 'local', 'lanes', 'agents', 'spend', 'scope', 'queue', 'lead', 'work', 'attention', 'relay', 'team'] as const
export type ModuleId = typeof MODULE_IDS[number]
const defaults: readonly ModuleId[] = ['local', 'scope', 'lead', 'lanes', 'work']
export const list = (input: string): string[] => input.split(',').map(value => value.trim()).filter(Boolean)
const canonicalModules = (values: readonly string[]): ModuleId[] => MODULE_IDS.filter(id => values.includes(id))

async function key($: EngineInterface): Promise<string> {
  return `modules:${await $.session.id()}`
}
export async function modules($: EngineInterface): Promise<readonly ModuleId[]> {
  const saved = await $.store.get(await key($))
  if (!Array.isArray(saved)) return defaults
  return canonicalModules(saved.filter((value): value is string => typeof value === 'string'))
}
export async function storeModules($: EngineInterface, asked: string[]): Promise<string> {
  const lower = asked.map(value => value.toLowerCase())
  const picks = canonicalModules(lower)
  if (!picks.length || lower.some(value => !picks.includes(value as ModuleId))) return `Choose modules from ${MODULE_IDS.join(', ')}.`
  await $.store.set(await key($), picks)
  $.ui.invalidate('ui.render')
  return `Showing ${picks.join(', ')}.`
}
export async function resetModules($: EngineInterface): Promise<void> {
  await $.store.delete(await key($))
  $.ui.invalidate('ui.render')
}
