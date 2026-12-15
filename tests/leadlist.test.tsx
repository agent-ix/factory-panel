import { expect } from 'claude-code/testing'
import { test } from './loud'
import { trace } from './trace'
import { out, programJson, startSession, world } from './world'
import { decide } from '../hooks/selection'
import { assignedTo, cardRosters, counter, groups, validReport } from '../hooks/leadlist'
import type { LeadList, LeadRow, LeadTicket, ScopeProject } from '../types'

const NOW = Date.UTC(2026, 10, 24, 12, 0)
const lines = async (ui: { findAll: (query: { type: string }) => Promise<{ text?: string }[]> }) =>
  (await ui.findAll({ type: 'Text' })).map(t => t.text).join(' ')
const ticket = (id: string, status: string): LeadTicket => ({
  id, status, title: 'Package checks', project_id: 'abc', state: 'In Progress', responsibility: 'RESOLVE_FINDINGS',
  prs: [{ number: 5769, url: 'https://github.com/agent-ix/fsl/pull/5769', state: 'DRAFT' }], review: 'FAIL',
})
const row: LeadRow = {
  lane: 'titan:QSL:core', host: 'titan', session: 'IDLE', execution: 'IDLE', assignment: 'ASSIGNED',
  responsibility: 'RESOLVE_FINDINGS', attention: 'ACTIONABLE', role: 'code-lead', occupied: 0, slots: 3,
  progress_at_ms: NOW - 600_000, state_since_ms: NOW - 120_000,
  tickets: [ticket('QSL-4471', 'DONE'), ticket('QSL-4473', 'ACTIVE'), ticket('QSL-4474', 'READY')],
  primary: 'QSL-4473', next: 'QSL-4473', reason: 'panel gap', gaps: ['panel gap', 'another gap'],
  workers: ['tester completed'], history: ['RETURNED'],
}
const available: LeadRow = { ...row, lane: 'titan:QSL:review-2', attention: 'HEALTHY', responsibility: 'AVAILABLE', assignment: 'UNASSIGNED', tickets: [] }
const sample: LeadList = { program: 'QSL', observed_ms: NOW, evidence_complete: true, leads: [available, row] }
const pane = { plugin: 'factory-panel', surface: 'terminal', component: 'Pane', requestId: 'leads',
  props: { title: 'Leads', isFocused: true, bodyColumns: 60, placement: 'dock', scroll: { offset: 0, bodyRows: 70 }, view: {} } } as const

test('lead roster refuses wrong programs, duplicate lanes and contradictory host identity', () => {
  trace("FR-033-AC-1")
  expect(validReport(sample, 'QSL', NOW)).toBe(true)
  const project = { ...available, assignment: 'UNKNOWN', attention: 'UNKNOWN', responsibility: 'UNKNOWN', tickets: [] }
  expect(validReport({ ...sample, evidence_complete: false, leads: [project, row] }, 'QSL', NOW)).toBe(true)
  expect(validReport(sample, 'ENG', NOW)).toBe(false)
  const { evidence_complete: _, ...old } = sample
  expect(validReport({ ...old, complete: true }, 'QSL', NOW)).toBe(false)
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

test('Leads leaves one blank line only between visible hosts', async ($, on) => {
  trace("FR-033-AC-2")
  const w = world(on, true)
  w.program.value = programJson('QSL', null)
  const roster = { ...sample, leads: [...sample.leads, { ...available, host: 'luna', lane: 'luna:QSL:x' }] }
  w.stub.value = argv => argv.join(' ') === 'ix-board --json lead list --program QSL' ? out(JSON.stringify(roster)) : undefined
  await startSession($)
  const ui = await $.ui.mount(pane as never)
  await w.clock!.advance(1000)
  const margins = async () => (await ui.findAll({ type: 'Box' }))
    .filter(box => box.key?.startsWith('host-QSL-')).map(box => box.props.marginTop)
  expect(await margins()).toEqual([0, 1])
  await ui.press({ key: 'host-QSL-luna-toggle' })
  expect(await margins()).toEqual([0, 1])
  await ui.press({ key: 'attention' })
  expect(await margins()).toEqual([0])
  await ui.unmount()
})

test('the compact counter counts only completed tickets and leaves empty seats unnumbered', () => {
  trace("FR-033-AC-3")
  expect(counter(row.tickets)).toBe('1/3')
  expect(counter([ticket('A-1', 'CANCELED'), ticket('B-2', 'UNKNOWN')])).toBe('0/2')
  expect(counter([])).toBe('—')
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
  const summary = await lines(ui)
  expect(summary).toContain('resolve findings')
  expect(summary).toContain('available')
  expect(summary).toContain('1/3')
  expect(summary).toContain('○')
  expect(summary).toContain('!')
  expect(summary.match(/\bQSL\b/g)).toHaveLength(1)
  expect(summary).not.toMatch(/\d+ leads|\b(IDLE|ACTIVE)\b|447[134]|5769|panel gap|Package checks/)
  await ui.press({ key: 'attention' })
  expect(await lines(ui)).not.toContain('available')
  await ui.press({ key: 'lane-QSL-titan:QSL:core-toggle' })
  const details = await lines(ui)
  expect(details.match(/QSL-\d+/g)).toEqual(row.tickets.map(t => t.id))
  for (const expected of ['#5769', 'draft', 'FAIL', 'next']) expect(details).toContain(expected)
  expect(details.match(/panel gap/g)).toHaveLength(1)
  expect(details).not.toMatch(/https?:|tester completed|RETURNED|titan:QSL:core/)
  await ui.press({ key: 'lane-QSL-titan:QSL:core-diagnostics' })
  const diagnostics = await lines(ui)
  for (const expected of [row.lane, 'tester completed', 'RETURNED', 'another gap']) expect(diagnostics).toContain(expected)
  expect(diagnostics.match(/panel gap/g)).toHaveLength(1)
  expect((await ui.find({ type: 'Text', text: /panel gap/ }))?.props.wrap).not.toBe('truncate-end')
  await ui.press({ key: 'lane-QSL-titan:QSL:core-toggle' })
  expect(await lines(ui)).not.toMatch(/447[134]|5769|RETURNED/)
  await ui.press({ key: 'host-QSL-titan-toggle' })
  expect(await lines(ui)).not.toContain('resolve findings')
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
  w.stub.value = argv => argv.join(' ') === command ? out(JSON.stringify({ ...sample, evidence_complete: false })) : undefined
  await startSession($)
  const ui = await $.ui.mount({ ...pane, requestId: 'scope', props: { ...pane.props, title: 'Scope' } } as never)
  await w.clock!.advance(1000)
  expect(w.ran.includes(command)).toBe(false)
  await ui.press({ key: 'owners' })
  await w.clock!.advance(1000)
  expect(await lines(ui)).toContain('incomplete evidence')
  expect(await lines(ui)).toContain('QSL-4473 · titan:QSL:core · resolve findings')
  await ui.press({ key: 'owners' })
  expect(await lines(ui)).not.toContain('resolve findings')
  await ui.unmount()
  expect(w.ran.filter(line => line === command)).toHaveLength(1)
})

test('narrow panes distinguish build and child work and retain stale evidence after a failed read', async ($, on) => {
  trace("FR-033-AC-1", "FR-033-AC-3", "FR-033-AC-4")
  const w = world(on, true)
  const command = 'ix-board --json lead list --program QSL'
  w.program.value = programJson('QSL', null)
  const roster = { ...sample, evidence_complete: false, leads: [
    { ...row, execution: 'BUILD', progress_source: 'PR merged' },
    { ...available, session: 'ACTIVE', execution: 'CHILD' },
  ] }
  w.stub.value = argv => argv.join(' ') === command ? out(JSON.stringify(roster)) : undefined
  await startSession($)
  const ui = await $.ui.mount({ ...pane, props: { ...pane.props, bodyColumns: 35 } } as never)
  await w.clock!.advance(1000)
  const summary = await lines(ui)
  expect(summary).toContain('build · resolve findings')
  expect(summary).toContain('child · available')
  expect(summary).toContain('1/3')
  expect(summary).toContain('partial')
  expect(summary.match(/\bQSL\b/g)).toHaveLength(1)
  expect(summary).not.toMatch(/\d+ leads|\b(IDLE|ACTIVE)\b|447[134]|5769/)
  expect((await ui.find({ type: 'Text', text: /●/ }))?.props.color).toBe('success')
  await ui.press({ key: 'lane-QSL-titan:QSL:core-toggle' })
  expect(await lines(ui)).toContain('last PR merged 10m')
  w.stub.value = argv => argv.join(' ') === command ? out('', 1, 'board unavailable') : undefined
  await w.clock!.advance(125_000)
  await ui.press({ key: 'refresh' })
  await w.clock!.advance(1000)
  expect(await lines(ui)).toContain('stale')
  expect(await lines(ui)).toContain('build · resolve findings')
  await ui.unmount()
})

test('a very narrow roster keeps a count and age visible for an offline lead with missing evidence', async ($, on) => {
  trace("FR-033-AC-2", "FR-033-AC-3", "FR-033-AC-4")
  const w = world(on, true)
  w.program.value = programJson('QSL', null)
  const ticketName = 'Qualified name resolution across verification steps and project boundaries'
  const lead = {
    ...row, lane: 'titan:QSL:long-example-lead', session: 'OFFLINE', attention: 'UNKNOWN', next: null,
    tickets: [{ ...ticket('QSL-4473', 'ACTIVE'), title: ticketName }],
  }
  const command = 'ix-board --json lead list --program QSL'
  w.stub.value = argv => argv.join(' ') === command ? out(JSON.stringify({ ...sample, leads: [lead] })) : undefined
  await startSession($)
  const ui = await $.ui.mount({ ...pane, props: { ...pane.props, bodyColumns: 24 } } as never)
  await w.clock!.advance(1000)
  await ui.press({ key: 'attention' })
  const summary = await lines(ui)
  for (const expected of ['×', '?', '0/1', '2m']) expect(summary).toContain(expected)
  expect(summary).not.toMatch(/OFFLINE|4473|Qualified/)
  await ui.press({ key: 'lane-QSL-' + lead.lane + '-toggle' })
  const details = await lines(ui)
  expect(details).toContain('QSL-4473')
  expect(details).toContain('primary')
  await ui.press({ key: 'lane-QSL-' + lead.lane + '-diagnostics' })
  expect(await lines(ui)).toContain(ticketName)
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
