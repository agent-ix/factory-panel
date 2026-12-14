import { expect } from 'claude-code/testing'
import { test } from './loud'
import { trace } from './trace'
import { out, programJson, startSession, world } from './world'
import { decide } from '../hooks/selection'
import { assignedTo, cardRosters, groups, strip, validReport } from '../hooks/leadlist'
import type { LeadList, LeadRow, LeadTicket, ScopeProject } from '../types'

const NOW = Date.UTC(2026, 10, 24, 12, 0)
const ticket = (id: string, status: string): LeadTicket => ({
  id, status, title: 'Package checks', project_id: 'abc', state: 'In Progress', responsibility: 'RESOLVE_FINDINGS',
  prs: [{ number: 5769, url: 'https://github.com/agent-ix/fsl/pull/5769', state: 'DRAFT' }], review: 'FAIL',
})
const row: LeadRow = {
  lane: 'titan:QSL:core', host: 'titan', session: 'IDLE', execution: 'IDLE', assignment: 'ASSIGNED',
  responsibility: 'RESOLVE_FINDINGS', attention: 'ACTIONABLE', role: 'code-lead', occupied: 0, slots: 3,
  progress_at_ms: NOW - 600_000, state_since_ms: NOW - 120_000,
  tickets: [ticket('QSL-4471', 'DONE'), ticket('QSL-4473', 'ACTIVE'), ticket('QSL-4474', 'READY')],
  primary: 'QSL-4473', next: 'QSL-4473', gaps: ['panel gap'], workers: ['tester completed'], history: ['RETURNED'],
}
const available: LeadRow = { ...row, lane: 'titan:QSL:review-2', attention: 'HEALTHY', responsibility: 'AVAILABLE', assignment: 'UNASSIGNED', tickets: [] }
const sample: LeadList = { program: 'QSL', observed_ms: NOW, complete: true, leads: [available, row] }
const pane = { plugin: 'factory-panel', surface: 'terminal', component: 'Pane', requestId: 'leads',
  props: { title: 'Leads', isFocused: true, bodyColumns: 60, placement: 'dock', scroll: { offset: 0, bodyRows: 70 }, view: {} } } as const

test('lead roster refuses wrong programs, duplicate lanes and contradictory host identity', () => {
  trace("FR-033-AC-1")
  expect(validReport(sample, 'QSL', NOW)).toBe(true)
  const project = { ...available, assignment: 'UNKNOWN', attention: 'UNKNOWN', responsibility: 'UNKNOWN', tickets: [] }
  expect(validReport({ ...sample, complete: false, leads: [project, row] }, 'QSL', NOW)).toBe(true)
  expect(validReport(sample, 'ENG', NOW)).toBe(false)
  expect(validReport({ ...sample, leads: [row, row] }, 'QSL', NOW)).toBe(false)
  expect(validReport({ ...sample, leads: [{ ...row, host: 'luna' }] }, 'QSL', NOW)).toBe(false)
  expect(validReport({ ...sample, observed_ms: NOW + 2000 }, 'QSL', NOW)).toBe(false)
})

test('host groups retain capacity and seat counts under the attention filter', () => {
  trace("FR-033-AC-2")
  const rows = [...sample.leads, { ...row, host: 'luna', lane: 'luna:QSL:x', attention: 'UNKNOWN', occupied: null }]
  const hosts = groups(rows, false)
  expect(hosts.map(h => h.host)).toEqual(['luna', 'titan'])
  expect(hosts[0]!.capacity).toBe('—/3')
  expect(hosts[1]!.shown.map(r => r.lane)).toEqual([row.lane, available.lane])
  const titan = groups(rows, true)[1]!
  expect([titan.count, titan.alerts, titan.capacity, titan.shown.length]).toEqual([2, 1, '0/6', 1])
})

test('ticket strips preserve scope order, count done only and bound narrow rows', () => {
  trace("FR-033-AC-3")
  expect(strip(row.tickets, 52)).toBe('1/3 done  QSL-4471✓  4473▶  4474○')
  expect(strip(row.tickets, 24)).toBe('1/3 done  QSL-4471✓ +2')
  expect(strip([ticket('A-1', 'CANCELED'), ticket('B-2', 'UNKNOWN')], 60)).toBe('0/2 done  A-1×  B-2?')
})

test('Leads reads one program on demand and allows inspection without per-lead commands', async ($, on) => {
  trace("FR-033-AC-1", "FR-033-AC-2", "FR-033-AC-3", "FR-033-AC-4")
  const w = world(on, true)
  w.program.value = programJson('QSL', null)
  const command = 'ix-board --json lead list --program QSL'
  w.stub.value = argv => argv.join(' ') === command ? out(JSON.stringify(sample)) : undefined
  await startSession($)
  await w.clock!.advance(1000)
  expect(w.ran.includes(command)).toBe(false)
  const ui = await $.ui.mount(pane as never)
  await w.clock!.advance(1000)
  const lines = async () => (await ui.findAll({ type: 'Text' })).map(t => t.text).join(' ')
  expect(await lines()).toContain('resolve findings')
  expect(await lines()).toContain('available')
  await ui.press({ key: 'attention' })
  expect(await lines()).not.toContain('available')
  await ui.press({ key: 'lane-QSL-titan:QSL:core-toggle' })
  const details = await lines()
  for (const expected of ['QSL-4474', '#5769', 'FAIL', 'tester completed', 'RETURNED', 'last commit', 'panel gap', 'Primary · QSL-4473', 'Next · QSL-4473']) expect(details).toContain(expected)
  await ui.press({ key: 'host-QSL-titan-toggle' })
  expect(await lines()).not.toContain('resolve findings')
  await ui.unmount()
  await w.clock!.advance(180_000)
  expect(w.ran.filter(line => line === command)).toHaveLength(1)
})

test('Scope links exact ticket and project owners and keeps colliding titles separate', () => {
  trace("FR-033-AC-5")
  expect(assignedTo({ key: 'ticket:QSL-4473', id: null } as ScopeProject, [sample])).toEqual(['QSL-4473 · titan:QSL:core · resolve findings'])
  expect(assignedTo({ key: 'project:abc', id: 'abc' } as ScopeProject, [sample])).toHaveLength(3)
  expect(assignedTo({ key: 'project:other', id: 'other' } as ScopeProject, [sample])).toHaveLength(0)
})

test('Scope asks for the same roster only when owners are shown and marks partial data', async ($, on) => {
  trace("FR-033-AC-1", "FR-033-AC-5")
  const w = world(on, true)
  w.program.value = programJson('QSL', { tickets: ['QSL-4473'] })
  const command = 'ix-board --json lead list --program QSL'
  w.stub.value = argv => argv.join(' ') === command ? out(JSON.stringify({ ...sample, complete: false })) : undefined
  await startSession($)
  const ui = await $.ui.mount({ ...pane, requestId: 'scope', props: { ...pane.props, title: 'Scope' } } as never)
  await w.clock!.advance(1000)
  expect(w.ran.includes(command)).toBe(false)
  const lines = async () => (await ui.findAll({ type: 'Text' })).map(t => t.text).join(' ')
  await ui.press({ key: 'owners' })
  await w.clock!.advance(1000)
  expect(await lines()).toContain('incomplete evidence')
  expect(await lines()).toContain('QSL-4473 · titan:QSL:core · resolve findings')
  await ui.press({ key: 'owners' })
  expect(await lines()).not.toContain('resolve findings')
  await ui.unmount()
  expect(w.ran.filter(line => line === command)).toHaveLength(1)
})

test('narrow panes distinguish build and child work and retain stale evidence after a failed read', async ($, on) => {
  trace("FR-033-AC-1", "FR-033-AC-4")
  const w = world(on, true)
  const command = 'ix-board --json lead list --program QSL'
  w.program.value = programJson('QSL', null)
  const roster = { ...sample, leads: [{ ...row, execution: 'BUILD', progress_source: 'PR merged' }, { ...available, execution: 'CHILD' }] }
  w.stub.value = argv => argv.join(' ') === command ? out(JSON.stringify(roster)) : undefined
  await startSession($)
  const ui = await $.ui.mount({ ...pane, props: { ...pane.props, bodyColumns: 35 } } as never)
  await w.clock!.advance(1000)
  const lines = async () => (await ui.findAll({ type: 'Text' })).map(t => t.text).join(' ')
  expect(await lines()).toContain('build · resolve findings')
  expect(await lines()).toContain('child · available')
  expect(await lines()).toContain(' +1')
  await ui.press({ key: 'lane-QSL-titan:QSL:core-toggle' })
  expect(await lines()).toContain('last PR merged 10m')
  w.stub.value = argv => argv.join(' ') === command ? out('', 1, 'board unavailable') : undefined
  await w.clock!.advance(125_000)
  await ui.press({ key: 'refresh' })
  await w.clock!.advance(1000)
  expect(await lines()).toContain('last known data')
  expect(await lines()).toContain('build · resolve findings')
  await ui.unmount()
})

test('Scope separates program owners on overlapping cards and labels owners on shared cards', () => {
  trace("FR-033-AC-5")
  const lists = [sample, { ...sample, program: 'Other' }]
  const program = (name: string, ids: string[]) => ({
    name, refs: ids.map(id => ({ id, kind: 'project' as const, label: null })),
    description: null, setBy: null, setAt: null,
  })
  const selection = (ids: string[]) => decide({ status: 'unknown' }, {}, [], false, {
    status: 'found', unreadable: [], programs: [program('QSL', ['abc']), program('Other', ids)],
  })
  const overlap = selection(['abc', 'def'])
  expect(cardRosters(overlap, 'project:abc', lists)).toEqual([sample])
  const shared = cardRosters(selection(['abc']), 'project:abc', lists)
  const lines = assignedTo({ key: 'project:abc', id: 'abc' } as ScopeProject, shared)
  expect(lines[0]).toContain('QSL · QSL-4471')
  expect(lines[3]).toContain('Other · QSL-4471')
})
