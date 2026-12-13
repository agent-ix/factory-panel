import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'
import type { WorkLead, WorkSignal } from '../types'

import { track } from './schedule'
import { ago, agoShort, spawn } from './shared'
import { TICKET_ID } from './work'

const workSignals = atom({ plugin: 'factory-panel', key: 'workSignals' } as const, null as WorkSignal[] | null, { shape: 'workSignals-2' })
const WINDOW_MS = 5 * 60_000

const record = (value: unknown): Record<string, unknown> | undefined =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : undefined
const count = (n: unknown): number | null => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 ? n : null
const token = (v: unknown): string | null => typeof v === 'string' && /^[A-Z_]{1,40}$/.test(v) ? v : null

/** An absent worker list means zero only with explicit coverage and matching occupancy. */
// Implements: FR-028-AC-53
function nativeOf(duty: Record<string, unknown> | undefined): WorkSignal['native'] {
  if (duty?.native_complete !== true) return null
  const occupied = count(duty.occupied)
  const slots = count(duty.slots)
  const rows = duty.worker_reconciliation === undefined ? [] : duty.worker_reconciliation
  if (occupied === null || slots === null || slots < 1 || !Array.isArray(rows)) return null
  const active = []
  const seen = new Set<string>()
  for (const row of rows) {
    if (['completed', 'stopped', 'retired'].includes(row?.outcome)) continue
    if (!['running', 'waiting'].includes(row?.outcome) || typeof row.worker !== 'string' ||
        !/^[a-f0-9]{16}$/.test(row.worker) || seen.has(row.worker) ||
        typeof row.ticket !== 'string' || (row.ticket !== '' && !TICKET_ID.test(row.ticket))) return null
    seen.add(row.worker)
    active.push({ ticket: row.ticket as string, status: row.outcome as string })
  }
  return active.length === occupied ? { occupied, slots, active } : null
}

/** Decode only the newest observation per lane. Older entries must not resurrect a withdrawn duty.
 */
// Implements: FR-028-AC-52
// Implements: FR-028-AC-53
export function observations(rows: unknown[], now: number): WorkSignal[] {
  const latest = new Map<string, { at: number; evidence: unknown }>()
  for (const item of rows) {
    const row = record(item)
    const at = count(row?.observed_ms)
    if (typeof row?.lane !== 'string' || at === null || now - at > WINDOW_MS) continue
    const address = row.lane.toLowerCase()
    const prior = latest.get(address)
    if (prior === undefined || at >= prior.at) latest.set(address, { at, evidence: prior?.at === at ? null : row.evidence })
  }
  const signals: WorkSignal[] = []
  for (const [address, { at, evidence }] of latest) {
    if (typeof evidence !== 'string' || at > now) continue
    try {
      const items: unknown = JSON.parse(evidence)
      if (!Array.isArray(items)) continue
      const matches = items.filter(e => e?.source === 'fleet.signals')
      if (matches.length !== 1 || matches[0].ts_ms !== at || typeof matches[0].item !== 'string') continue
      const signal = record(JSON.parse(matches[0].item))
      if (signal === undefined) continue
      const input = record(signal.relay_input)
      const progress = record(signal.progress)
      const duty = record(signal.continuation)
      const session = typeof duty?.session === 'string' && duty.session.trim() ? duty.session : null
      if ((duty?.native_complete === true || duty?.session !== undefined) && !session) continue
      signals.push({
        address, at, scopeAt: count(signal.scope_set_at_ms),
        session,
        native: nativeOf(duty),
        gaps: Array.isArray(duty?.gaps) ? duty.gaps.length : null,
        turn: typeof signal.turn_open === 'boolean' ? signal.turn_open : null,
        queued: count(input?.queued), inFlight: count(input?.in_flight),
        commitAge: count(progress?.commit_age_secs), quiet: progress?.quiet === true,
        status: token(duty?.status), action: token(duty?.action),
        ticket: typeof duty?.ticket === 'string' && TICKET_ID.test(duty.ticket) ? duty.ticket : null,
      })
    } catch {
      // A malformed lane does not hide independent observations from other lanes.
    }
  }
  return signals
}

/** A single local read while one or more leads are expanded. Never run a live probe.
 */
// Implements: FR-028-AC-51
export function pollSignals($: EngineInterface): Promise<boolean> {
  return track($, 'workSignals', async () => {
    let result: WorkSignal[] | null = null
    try {
      const ran = await spawn($, ['ix-board', '--json', 'fleet', 'ledger', 'query', 'lane_tick_rows', '--since', '5m'], 3_000, 'workSignals')
      if (ran.exitCode === 0 && !ran.isStdoutTruncated) {
        const rows = record(JSON.parse(ran.stdout))?.rows
        if (Array.isArray(rows)) result = observations(rows, await $.clock.now())
      }
    } catch {
      // A missing ledger or an older binary leaves the ticket rows and watcher alerts usable.
    }
    await update($, workSignals, () => result)
    return result !== null
  })
}

// Implements: FR-028-AC-52
// Implements: FR-028-AC-53
function matches(s: WorkSignal, lead: WorkLead): boolean {
  return lead.error === null && lead.readAt !== null && s.scopeAt === (lead.scope?.at ?? null)
    && (lead.reportedAt ?? 0) <= s.at && (s.session === null || s.session === lead.session)
}

/** Replace the display projection only. Preserve the cached report for older producers. */
// Implements: FR-028-AC-53
export function observedLead(signals: WorkSignal[] | null, lead: WorkLead, now: number): WorkLead {
  const s = signals?.find(item => item.address === lead.address.toLowerCase())
  if (!s?.native || !s.session || !s.scopeAt || s.at > now || now - s.at > WINDOW_MS || !matches(s, lead)) return lead
  const agents = s.native.active.map(worker => ({
    name: '', role: '', status: worker.status, reportedAt: s.at,
    ticket: lead.scope?.tickets.includes(worker.ticket) ? worker.ticket : '',
  }))
  const status = agents.some(a => a.status === 'running') ? 'running' : agents.length ? 'waiting' : 'unknown'
  return { ...lead, agents, reportedAt: s.at, status }
}

/** Only show a duty for the current assignment and the selected tickets.
 */
// Implements: FR-028-AC-52
// Implements: FR-028-AC-53
export function signalLine(signals: WorkSignal[] | null, lead: WorkLead | undefined, visible: readonly string[], now: number): string {
  const s = signals?.find(item => item.address === lead?.address.toLowerCase())
  if (s === undefined || lead === undefined || s.at > now || now - s.at > WINDOW_MS) return signals === null ? 'Fleet ledger unavailable' : 'No recent fleet sample'
  if (!matches(s, lead)) return 'Fleet sample predates the current report or cannot be verified'
  const parts = [
    'Sample ' + ago(s.at, now),
    'turn ' + (s.turn === true ? 'open' : s.turn === false ? 'closed' : 'unknown'),
    s.queued === null || s.inFlight === null ? 'relay unknown' : 'relay ' + s.queued + ' queued, ' + s.inFlight + ' in flight',
    s.commitAge === null ? 'branch unknown' : 'branch commit ' + agoShort(s.at - s.commitAge * 1000, now) + ' ago' + (s.quiet ? ' (quiet)' : ''),
  ]
  if (s.native && s.session && s.scopeAt) {
    const assigned = s.native.active.filter(w => lead.scope?.tickets.includes(w.ticket)).length
    parts.push(`workers ${s.native.occupied}/${s.native.slots} · ${assigned} attributed · ${s.native.occupied - assigned} unattributed`)
  } else if (s.session) parts.push('worker coverage unknown')
  if (s.gaps) parts.push(`${s.gaps} evidence gap${s.gaps === 1 ? '' : 's'}`)
  if (s.status === 'CONTINUE') {
    if (s.scopeAt !== null && s.action && s.ticket && visible.includes(s.ticket) && lead.scope?.tickets.includes(s.ticket)) {
      parts.push(s.ticket + ' ' + s.action.toLowerCase().replaceAll('_', ' '))
    }
  } else parts.push('duty ' + (s.status ?? 'UNKNOWN').toLowerCase().replaceAll('_', ' '))
  return parts.join(' · ')
}

// Implements: FR-028-AC-52
export async function signalsHeld($: EngineInterface): Promise<WorkSignal[] | null> {
  const signals = await read($, workSignals)
  return Array.isArray(signals) ? signals : null
}
