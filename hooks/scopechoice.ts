import type { EngineInterface } from 'claude-code'

import type { ScopeOption } from '../types'
import { CALL_TIMEOUT_MS, limited, projectName, roadmapNames } from './board'
import { isUuid, nameFor, readFile } from './progress'
import { spawn } from './shared'

// A scope is an ordered list of refs: `initiative:<Linear ID>`, `project:<Linear ID>` or `ticket:<identifier>`, the
// form ix-board writes and accepts back. What the panel shows is held as one string: `all`, or the refs joined by
// commas. Names and refs are resolved by `ix-board scope resolve`; nothing is matched here.

export type RefKind = 'initiative' | 'project' | 'ticket'
export type Ref = { kind: RefKind; id: string }
/** A ref as ix-board prints it: what it names, its id and, where it was resolved, its name. */
export type ScopeRef = { kind: RefKind; id: string; label: string | null }

/** The scope value that narrows nothing; selection.ts exports the same. */
const ALL = 'all'

const TICKET = /^[A-Za-z][A-Za-z0-9]*-\d+$/

/**
 * A ref of the form `kind:id`; null where the text is none. A `strict` ref, as a person's stored choice must be, has a
 * Linear ID for an initiative or project and an identifier for a ticket; a ref ix-board or the relay gave is taken as
 * given.
 */
export function parseRef(value: string, strict = true): Ref | null {
  const m = /^(initiative|project|ticket):(.+)$/i.exec(value.trim())
  if (m === null) return null
  const kind = m[1]!.toLowerCase() as RefKind
  const id = m[2]!.trim()
  if (!strict) return id === '' || id.includes(',') ? null : { kind, id }
  if (kind === 'ticket') return TICKET.test(id) ? { kind, id: id.toUpperCase() } : null
  return isUuid(id) ? { kind, id: id.toLowerCase() } : null
}

export const refOf = (kind: RefKind, id: string): string => `${kind}:${id}`

/** The refs of a scope value, in order; null for `all`, and for a value that is no list of refs. */
export function parseRefs(value: string): Ref[] | null {
  if (value.trim().toLowerCase() === ALL) return null
  const refs = value.split(',').map(t => parseRef(t, false))
  return refs.length === 0 || refs.some(r => r === null) ? null : (refs as Ref[])
}

/** The scope value of some refs: `all` where there are none. */
export const joinRefs = (refs: readonly { kind: RefKind; id: string }[]): string => (refs.length === 0 ? ALL : refs.map(r => refOf(r.kind, r.id)).join(','))

/** The refs of an ix-board or relay scope that are well formed, each once. */
export function scopeRefs(raw: unknown): ScopeRef[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  return raw.flatMap((r): ScopeRef[] => {
    if (typeof r !== 'object' || r === null) return []
    const o = r as Record<string, unknown>
    const ref = typeof o.kind === 'string' && typeof o.id === 'string' ? parseRef(`${o.kind}:${o.id}`, false) : null
    if (ref === null) return []
    const key = refOf(ref.kind, ref.id)
    if (seen.has(key)) return []
    seen.add(key)
    return [{ ...ref, label: typeof o.label === 'string' && o.label.trim() !== '' ? o.label : null }]
  })
}

/** The name of a ref, or its kind and the start of its id where no name is known. */
export const labelOf = (value: string, name: string | null | undefined): string => {
  const ref = parseRef(value, false)
  return name ?? (ref === null ? value : ref.kind === 'ticket' ? ref.id : `${ref.kind} ${ref.id.slice(0, 8)}`)
}

/**
 * The refs with their Linear names, in the order given: from the labels known, the progress already held, else
 * `ix-board roadmap`, else, for a project the roadmap does not hold, `ix-board project-chunk`. A ticket is named by its
 * identifier.
 */
export async function namesOf($: EngineInterface, refs: readonly string[], onError?: (why: string) => void, known: Readonly<Record<string, string>> = {}): Promise<ScopeOption[]> {
  const file = await readFile($)
  const options: ScopeOption[] = refs.flatMap(value => {
    const ref = parseRef(value, false)
    if (ref === null) return []
    const key = refOf(ref.kind, ref.id)
    const held = known[key] ?? (ref.kind === 'project' ? nameFor(file, ref.id)?.name : ref.kind === 'initiative' ? file.initiatives[ref.id]?.name : ref.id)
    return [{ value: key, kind: ref.kind, id: ref.id, name: held ?? null }]
  })
  if (options.some(o => o.name === null)) {
    const roadmap = await roadmapNames($)
    for (const o of options) o.name ??= roadmap.get(o.value) ?? null
  }
  await Promise.all(options.filter(o => o.name === null && o.kind === 'project').map(async o => void (o.name = await projectName($, o.id, onError))))
  return options
}

// ---------------------------------------------------------------- resolving names

export type Resolved = { ok: true; refs: ScopeRef[] } | { ok: false; error: string; input: string; candidates: ScopeRef[] }

/** How long `ix-board scope resolve` may take: it may read Linear. */
export const RESOLVE_TIMEOUT_MS = CALL_TIMEOUT_MS

/** Resolves names or refs to refs with `ix-board scope resolve`. Never throws: a failure is said in `error`. */
export async function resolveScope($: EngineInterface, inputs: readonly string[]): Promise<Resolved> {
  let ran: Awaited<ReturnType<typeof spawn>>
  try {
    ran = await limited(() => spawn($, ['ix-board', '--json', 'scope', 'resolve', ...inputs], RESOLVE_TIMEOUT_MS, 'scope resolve'))
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error), input: inputs.join(', '), candidates: [] }
  }
  let body: Record<string, unknown> | null = null
  try {
    const parsed: unknown = JSON.parse(ran.stdout)
    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) body = parsed as Record<string, unknown>
  } catch {
    // Said below with what ix-board printed.
  }
  if (ran.exitCode === 0 && body !== null && Array.isArray(body.refs)) {
    const refs = scopeRefs(body.refs)
    if (refs.length > 0) return { ok: true, refs }
    return { ok: false, error: 'ix-board resolved no ref', input: inputs.join(', '), candidates: [] }
  }
  if (body !== null && typeof body.error === 'string')
    return { ok: false, error: body.error, input: typeof body.input === 'string' ? body.input : inputs.join(', '), candidates: scopeRefs(body.candidates) }
  const said = ran.stderr.trim().split('\n').pop() || ran.stdout.trim().split('\n').pop() || `ix-board exited ${ran.exitCode}`
  return { ok: false, error: said, input: inputs.join(', '), candidates: [] }
}

/** What a failed resolve says, with the candidates to choose from where ix-board gave some. */
export function unresolvedText(r: Extract<Resolved, { ok: false }>): string {
  const why =
    r.error === 'ambiguous'
      ? `"${r.input}" names more than one thing; use one of these refs`
      : r.error === 'unknown'
        ? `ix-board knows nothing named "${r.input}"`
        : `ix-board could not resolve "${r.input}": ${r.error}`
  const lines = r.candidates.map(c => `  ${refOf(c.kind, c.id)}  ${c.label ?? ''}`.trimEnd())
  return [`${why}. The scope is unchanged.`, ...(lines.length === 0 ? [] : [r.error === 'ambiguous' ? 'Candidates:' : 'Did you mean:', ...lines])].join('\n')
}
