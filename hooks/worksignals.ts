import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'
import type { WorkLead, WorkSignal } from '../types'

import { track } from './schedule'
import { ago, agoShort, spawn } from './shared'
import { TICKET_ID } from './work'

const workSignals = atom({ plugin: 'factory-panel', key: 'workSignals' } as const, null as WorkSignal[] | null, { shape: 'workSignals-1' })
const WINDOW_MS = 5 * 60_000

const record = (value: unknown): Record<string, unknown> | undefined =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : undefined
const count = (n: unknown): number | null => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 ? n : null
const token = (v: unknown): string | null => typeof v === 'string' && /^[A-Z_]{1,40}$/.test(v) ? v : null

/** Decode only the newest observation per lane. Older entries must not resurrect a withdrawn duty.
 */
// Implements: FR-028-AC-52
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
      signals.push({
        address, at, scopeAt: count(signal.scope_set_at_ms),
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

/** Only show a duty for the current assignment and the selected tickets.
 */
// Implements: FR-028-AC-52
export function signalLine(signals: WorkSignal[] | null, lead: WorkLead | undefined, visible: readonly string[], now: number): string {
  const s = signals?.find(item => item.address === lead?.address.toLowerCase())
  if (s === undefined || lead === undefined || s.at > now || now - s.at > WINDOW_MS) return signals === null ? 'Fleet ledger unavailable' : 'No recent fleet sample'
  if (lead.error !== null || lead.readAt === null || s.scopeAt !== (lead.scope?.at ?? null) || (lead.reportedAt ?? 0) > s.at) return 'Fleet sample predates the current report or cannot be verified'
  const parts = [
    'Sample ' + ago(s.at, now),
    'turn ' + (s.turn === true ? 'open' : s.turn === false ? 'closed' : 'unknown'),
    s.queued === null || s.inFlight === null ? 'relay unknown' : 'relay ' + s.queued + ' queued, ' + s.inFlight + ' in flight',
    s.commitAge === null ? 'branch unknown' : 'branch commit ' + agoShort(s.at - s.commitAge * 1000, now) + ' ago' + (s.quiet ? ' (quiet)' : ''),
  ]
  if (s.status === 'CONTINUE') {
    if (s.scopeAt !== null && s.action && s.ticket && visible.includes(s.ticket) && lead.scope?.tickets.includes(s.ticket)) {
      parts.push(s.ticket + ' ' + s.action.toLowerCase().replaceAll('_', ' '))
    }
  } else parts.push('duty ' + (s.status ?? 'UNKNOWN').toLowerCase().replaceAll('_', ' '))
  return parts.join(' · ')
}

// Implements: FR-028-AC-52
export async function signalsHeld($: EngineInterface): Promise<WorkSignal[] | null> {
  return read($, workSignals)
}
