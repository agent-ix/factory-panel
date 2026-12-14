import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'
import type { LeadList, LeadRow, LeadTicket, LeadResult as Result, ScopeProject } from '../types'
import { gatedBoard } from './linear'
import { joinRefs } from './scopechoice'
import { track } from './schedule'
import type { Selection } from './selection'
import { getSelection, refreshProgram } from './selection'
import { agoShort, runJson } from './shared'
import { TICKET_ID } from './work'

// One authenticated roster read per program. A lead's closed turn and its outstanding work are
// independent. Only ix-board assigns responsibility and attention, never this view.
const reports = atom({ plugin: 'factory-panel', key: 'leadList' } as const, [] as Result[], { shape: 'leadList-1' })
const owners = atom({ plugin: 'factory-panel', key: 'showOwners' } as const, false)

export function ownersShown($: EngineInterface) { return read($, owners) }
export function toggleOwners($: EngineInterface) { return update($, owners, v => !v) }

const text = (s: unknown): s is string => typeof s === 'string' && !/[\x00-\x1f\x7f]/.test(s)
const count = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0
const words = (xs: unknown): xs is string[] => Array.isArray(xs) && xs.every(text)
const validTicket = (t: LeadTicket) => t && text(t.id) && TICKET_ID.test(t.id) && text(t.title) && text(t.state)
  && text(t.status) && text(t.responsibility) && (t.project_id == null || text(t.project_id))
  && (t.review == null || text(t.review)) && Array.isArray(t.prs)
  && t.prs.every(p => p && count(p.number) && text(p.url) && text(p.state))

// Implements: FR-033-AC-1
export function validReport(value: unknown, program: string, now: number): value is LeadList {
  const list = value as LeadList
  if (!list || list.program !== program || !count(list.observed_ms) || list.observed_ms > now + 1000 ||
    typeof list.complete !== 'boolean' || !Array.isArray(list.leads)) return false
  const seen = new Set<string>()
  return list.leads.every(r => {
    if (!r || !text(r.lane) || !text(r.host) || !/^[^:]+:[^:]+:[^:]+$/.test(r.lane) ||
      r.lane.split(':')[0]!.toLowerCase() !== r.host.toLowerCase() || seen.has(r.lane.toLowerCase())) return false
    seen.add(r.lane.toLowerCase())
    return [r.session, r.role, r.execution, r.assignment, r.responsibility, r.attention].every(v => text(v) && v.length > 0)
      && [r.state_since_ms, r.progress_at_ms, r.occupied, r.slots].every(v => v == null || count(v))
      && (r.progress_source == null || text(r.progress_source))
      && (r.reason == null || text(r.reason)) && words(r.workers) && words(r.history)
      && (r.gaps == null || words(r.gaps)) && (r.next == null || text(r.next)) && (r.primary == null || text(r.primary))
      && Array.isArray(r.tickets) && r.tickets.every(validTicket)
  })
}

// Implements: FR-033-AC-1
export function pollLeadList($: EngineInterface, manual = false): Promise<boolean> {
  return track($, 'leadList', async () => {
    const { program } = await refreshProgram($)
    if (program.status !== 'found') return false
    const rows = await Promise.all(program.programs.map(async ({ name }): Promise<Result> => {
      const result = await gatedBoard($, 'leadList:' + name, async () => {
        const data = await runJson<unknown>($, ['ix-board', '--json', 'lead', 'list', '--program', name], 45_000, 'leadList')
        if (!validReport(data, name, await $.clock.now())) throw new Error('Invalid lead list for ' + name)
        return data
      }, { manual, intervalMs: 60_000 })
      const list = validReport(result.data, name, await $.clock.now()) ? result.data : null
      return { name, list, error: result.error ?? (list ? null : 'Lead list unavailable') }
    }))
    await update($, reports, previous => rows.map(row => row.list ? row : {
      ...row, list: previous.find(p => p.name === row.name)?.list ?? null,
    }))
    $.ui.invalidate('ui.render')
    return rows.every(row => !row.error)
  })
}

export const label = (value: string) => value.toLowerCase().replace(/_/g, ' ').replace(/\bpr\b/g, 'PR')
export const age = (time: number | null | undefined, now: number) =>
  time == null || time > now ? '—' : agoShort(time, now)

// Implements: FR-033-AC-1, FR-033-AC-5
export async function heldLeads($: EngineInterface, now: number) {
  const { program, hosts, identity } = getSelection()
  const localOnly = hosts.source === 'user' && hosts.value === 'local'
  const held = await read($, reports)
  const notes: string[] = []
  const lists: LeadList[] = []
  if (program.status === 'failed') notes.push(program.why)
  else if (program.status === 'pending') notes.push('Reading program…')
  else {
    if (program.unreadable.length) notes.push('Some programs could not be read')
    if (!program.programs.length) notes.push('No program roster for this session')
    for (const { name } of program.programs) {
      const result = held.find(r => r.name === name)
      if (!result) notes.push(name + ' · reading leads…')
      if (result?.error) notes.push(name + ' · ' + result.error)
      if (!result?.list) continue
      const { list } = result
      if (!list.complete) notes.push(name + ' · incomplete evidence')
      if (now - list.observed_ms > 120_000 || result.error) notes.push(name + ' · last known data ' + age(list.observed_ms, now))
      const leads = list.leads.filter(row => !localOnly ||
        (identity.status === 'detected' && row.host.toLowerCase() === identity.host.toLowerCase()))
      lists.push({ ...list, leads })
    }
  }
  if (localOnly && identity.status !== 'detected') notes.push('Local host unknown')
  return { lists, notes }
}

// Implements: FR-033-AC-2
const rank = (r: LeadRow) => {
  switch (r.attention) {
    case 'ACTIONABLE': return 0
    case 'OVERDUE': return 1
    case 'BLOCKED': return 2
    case 'HEALTHY': return 4
    default: return 3
  }
}
export const attention = (r: LeadRow) => rank(r) < 4

// Implements: FR-033-AC-2
export function groups(leads: LeadRow[], alertsOnly: boolean) {
  const hosts = new Map<string, LeadRow[]>()
  for (const row of leads) {
    const key = row.host.toLowerCase()
    const rows = hosts.get(key) ?? []
    rows.push(row)
    hosts.set(key, rows)
  }
  return Array.from(hosts).sort(([a], [b]) => a.localeCompare(b)).flatMap(([host, rows]) => {
    const alerts = rows.filter(attention)
    if (alertsOnly && !alerts.length) return []
    const shown = alertsOnly ? alerts : rows
    const total = (field: 'occupied' | 'slots') => rows.every(r => r[field] != null)
      ? rows.reduce((sum, r) => sum + r[field]!, 0) : '—'
    return [{ host, count: rows.length, alerts: alerts.length, capacity: total('occupied') + '/' + total('slots'),
      shown: shown.sort((a, b) => rank(a) - rank(b) || a.lane.localeCompare(b.lane)) }]
  })
}

// Implements: FR-033-AC-3
const marks: Record<string, string> = { DONE: '✓', CANCELED: '×', BLOCKED: '!', READY: '○', PENDING: '·', ACTIVE: '▶' }
export function strip(tickets: LeadTicket[], width: number) {
  let value = tickets.filter(t => t.status === 'DONE').length + '/' + tickets.length + ' done'
  const prefix = tickets[0]?.id.split('-')[0]
  const sameTeam = tickets.every(t => t.id.split('-')[0] === prefix)
  for (const [i, t] of tickets.entries()) {
    const more = ' +' + (tickets.length - i)
    const id = sameTeam && i > 0 ? t.id.split('-')[1]! : t.id
    const next = value + '  ' + id + (marks[t.status] ?? '?')
    if (next.length + (i === tickets.length - 1 ? 0 : more.length) > width) return value + more
    value = next
  }
  return value
}

// Programs with identical scopes share one card. Match the full ordered refs, never a display name.
// Implements: FR-033-AC-5
export function cardRosters(sel: Selection, address: string, lists: LeadList[]) {
  if (sel.scope.source !== 'program') return lists
  if (sel.program.status !== 'found') return []
  const names = new Set(sel.program.programs.filter(p => joinRefs(p.refs) === address).map(p => p.name))
  return lists.filter(list => names.has(list.program))
}

// Implements: FR-033-AC-5
export function assignedTo(project: ScopeProject, lists: LeadList[]) {
  return lists.flatMap(list => list.leads.flatMap(row => row.tickets.flatMap(t => {
    const match = project.key.startsWith('ticket:')
      ? project.key.slice(7).toUpperCase() === t.id.toUpperCase()
      : project.id !== null && project.id === t.project_id
    const prefix = lists.length > 1 ? list.program + ' · ' : ''
    return match ? [prefix + t.id + ' · ' + row.lane + ' · ' + label(t.responsibility)] : []
  })))
}
