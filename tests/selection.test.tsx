import { expect } from 'claude-code/testing'
import { test } from './loud'
import type { TestBody } from 'claude-code/testing'
import { trace } from './trace'

import { MODULE_IDS, buildCells, shownCards, scopeNotes, statusOf } from '../hooks/band/modules'
import type { Scope } from '../hooks/band/modules'
import { helpText, runFactory, showText } from '../hooks/router'
import { FALLBACK_MODULES, decide, getSelection, keyOf, modulesToDraw, parseFile, parseIdentity, refreshSelection } from '../hooks/selection'
import type { ScopeCard } from '../types'
import { CLASSIC, FULLSCREEN, FP, HOME, bandCells, bandLine, drawBand, fake$, options, out, programJson, report, settle, startSession, whoamiLine, world, pid, reportsProject } from './world'
import type { World } from './world'

// Tests for the feature selection requirements: relay identity (FR-005), the fallback and the
// features (FR-002, FR-010), the program's scope (FR-011), precedence (FR-012), scoping (FR-013), the
// user's choice and its file (FR-014), the files (FR-015) and that none of it blocks (NFR-004).

const KEY = 'draco_QSL_code'
const P_BETA = pid(11)
const P_RT = pid(12)
const BETA = `project:${P_BETA}`
const RT = `project:${P_RT}`
const choice = (w: World, picked: unknown, key = KEY) => void w.files.set(`${FP}/choices/${key}.json`, typeof picked === 'string' ? picked : JSON.stringify(picked))
/** Reads the files as one refresh would, through the stand-in for `$`. */
const refresh = (w: World) => refreshSelection(fake$(w) as never)
const run = (w: World, args: string, full = false) => runFactory(fake$(w) as never, options(), args, full)
const written = (w: World, kind: 'choices', key = KEY): unknown => JSON.parse(w.files.get(`${FP}/${kind}/${key}.json`) ?? 'null')
const hasNoMark = (text: string) => !/\[(user|program|default)\]/.test(text)
/** `ix-board scope resolve <name>` answers with this ref; other calls go to what was stubbed before. */
function resolvesTo(w: World, name: string, ref: string): void {
  const prior = w.stub.value
  const [kind, id] = ref.split(':') as [string, string]
  w.stub.value = (argv, init) => (argv.join(' ') === `ix-board --json scope resolve ${name}` ? out(JSON.stringify({ refs: [{ kind, id, label: name }] })) : prior?.(argv, init))
}

const row = (name: string, done: number, total: number, inProgress: number) => ({ key: `project:${name}`, ref: name, id: name, name, failed: false, done, total, inProgress, ready: 0, blocked: 0, at: null, old: false, stages: null })
const cardOf = (address: string, summary: string, over: Partial<ScopeCard> = {}): ScopeCard => ({
  address,
  machine: address.split(':')[0]!,
  kind: 'claude',
  summary,
  status: 'working',
  parts: { initiatives: 0, projects: 1, tickets: 0 },
  setAt: null,
  fetchedAt: null,
  initiatives: [],
  loose: [row('ledger', 5, 10, 2)],
  header: { done: 5, total: 10, inProgress: 2, remaining: 5, ready: 4, blocked: 0, stages: [], counted: 1, enumerated: 1, notExpanded: 0, partial: false, oldestAt: null, complete: false },
  warnings: [],
  title: null,
  via: null,
  notes: [],
  selectors: [],
  ...over,
})
const machine = (name: string) => ({ name, lastSeenSecs: 5, leads: 1, panesWorking: 1, panesIdle: 0, panesDone: 0, cpuPct: 10, memPct: 10, tempC: null, spend24hUsd: 3 })
const scope = (over: Partial<Scope> = {}): Scope => ({ hosts: 'local', shown: 'all', teams: ['QSL'], ownTeam: 'QSL', teamsSelected: false, identity: 'detected', ...over })

/** A world whose own lead (draco:QSL:code) has a lane scope and a lane, so every fallback cell has something to say. */
function fullWorld(w: World): void {
  w.leads.set('draco:QSL:code', report('draco:QSL:code', 'QSL layer 4'))
  w.boardAgents.push({ team: 'QSL', agent: 'draco:QSL:code', herdr_status: 'working', machine: 'draco' })
}

/** Starts a session, lets what it reads settle, and draws the classic band. */
async function band($: Parameters<TestBody>[0], view = CLASSIC) {
  await startSession($)
  await settle()
  return drawBand($, view)
}

// ---------------------------------------------------------------- FR-005 relay identity

test('the relay address host1:QSL:code scopes to team QSL and asks nothing', async () => {
  trace("FR-005-AC-1")
  const w = world(() => undefined as never)
  // The real output has the location source and the models after the address.
  w.whoami.value = whoamiLine('host1:QSL:code')
  const sel = await refresh(w)
  expect(sel.identity).toEqual({ status: 'detected', address: 'host1:QSL:code', host: 'host1', team: 'QSL', segment: 'code' })
  expect(sel.teams).toEqual({ value: ['QSL'], source: 'default' })
  expect(w.asks).toEqual([])
})

test('the third segment of the address is not interpreted: plan, code and zzz give the same band', async ($, on) => {
  trace("FR-005-AC-2")
  const w = world(on)
  fullWorld(w)
  const seen: string[][] = []
  for (const segment of ['plan', 'code', 'zzz']) {
    w.whoami.value = `draco:QSL:${segment}`
    w.leads.clear()
    w.leads.set(`draco:QSL:${segment}`, report(`draco:QSL:${segment}`, 'QSL layer 4'))
    const ui = await band($)
    seen.push(await bandCells(ui))
    await ui.unmount()
  }
  expect(seen[0]).toEqual(['local', 'scope', 'lead', 'lanes', 'work'])
  expect(seen[1]).toEqual(seen[0])
  expect(seen[2]).toEqual(seen[0])
})

test('an unreadable whoami output and the text no placement each leave the identity not detected', async () => {
  trace("FR-005-AC-3")
  expect(parseIdentity('agent-msg: this session has no verified Herdr placement')).toEqual({ status: 'unknown' })
  expect(parseIdentity('no placement')).toEqual({ status: 'unknown' })
  expect(parseIdentity('')).toEqual({ status: 'unknown' })
  expect(parseIdentity('a:b')).toEqual({ status: 'unknown' })
  const w = world(() => undefined as never)
  w.whoami.value = undefined
  expect((await refresh(w)).identity).toEqual({ status: 'unknown' })
  expect(await showText(fake$(w) as never, getSelection())).toMatch(/could not tell who this session is/)
})

test('a stored 0.4.0 role answer and a role setting change nothing', { options: { role: 'coordinator' } }, async ($, on) => {
  trace("FR-005-AC-4")
  const w = world(on)
  fullWorld(w)
  w.store.set('role./proj', 'coordinator')
  const ui = await band($)
  expect(await bandCells(ui)).toEqual(['local', 'scope', 'lead', 'lanes', 'work'])
  await ui.unmount()
})

// ---------------------------------------------------------------- FR-002 and FR-010 fallback and features

test('with nothing selected the band shows local, scope, lead, lanes and work and no host list', async ($, on) => {
  trace("FR-002-AC-1", "FR-002-AC-2")
  const w = world(on)
  fullWorld(w)
  const ui = await band($)
  expect(await bandCells(ui)).toEqual(['local', 'scope', 'lead', 'lanes', 'work'])
  expect(await ui.find({ key: 'health' })).toBeUndefined()
  await ui.unmount()
  expect(FALLBACK_MODULES).toEqual(['local', 'scope', 'lead', 'lanes', 'work'])
})

test('with hosts all selected the band names each machine and with hosts local only this one', () => {
  trace("FR-002-AC-3", "FR-013-AC-3")
  const s = { ...snapshotOf(), machines: [machine('draco'), machine('luna'), machine('titan')] }
  const all = decide(parseIdentity('draco:QSL:code'), { hosts: 'all' }, [], false)
  expect(modulesToDraw(all)[0]).toBe('health')
  const named = (hosts: 'all' | 'local') => buildCells(['health'], { ...s, scope: scope({ hosts }) })[0]!.parts.map(p => p.text).join('')
  expect(named('all')).toMatch(/draco.*luna.*titan/)
  expect(named('local')).toMatch(/draco/)
  expect(named('local')).not.toMatch(/luna|titan/)
  expect(modulesToDraw(decide(parseIdentity('draco:QSL:code'), {}, [], false))).not.toContain('health')
})

test('each module of the module-to-view table, selected in turn, draws its cell', () => {
  trace("FR-010-AC-1")
  const esc = { id: 'a', status: 'waiting' as const, ticket: '', lead: '', filed: '', machine: '', kind: '', context: '', options: [], recommendation: '', decision: '', hasDetail: false }
  const s = {
    ...snapshotOf(),
    escalations: [esc],
    relay: { ok: true, redis: 'ok', watchers: [], warnings: 0, deadLetters: 1, inboxWaiting: 2, checks: [] },
    teamViews: [{ team: 'QSL', metrics: [{ key: 'k', label: 'Closures', unit: 'count', value: 3, history: [] }], days: { closures: { counts: [3], atLeast: false, reason: '' } } }] as never,
  }
  for (const id of MODULE_IDS) expect(buildCells([id], s).map(c => c.id)).toEqual([id])
})

test('with the address host1:ENG:arch and nothing selected the band shows the fallback modules and no other', () => {
  trace("FR-010-AC-2")
  const sel = decide(parseIdentity('host1:ENG:arch'), {}, [], false)
  expect(sel.modules).toEqual({ value: [...FALLBACK_MODULES], source: 'default' })
  expect(modulesToDraw(sel)).toEqual([...FALLBACK_MODULES])
})

test('with nothing selected and whoami failing the band shows the fallback modules', async ($, on) => {
  trace("FR-010-AC-3")
  const w = world(on)
  w.whoami.value = undefined
  const sel = decide({ status: 'unknown' }, {}, [], false)
  expect(sel.modules.value).toEqual([...FALLBACK_MODULES])
  expect(modulesToDraw(sel)).toEqual(['health', ...FALLBACK_MODULES])
  w.leads.set('draco:QSL:code', report('draco:QSL:code', 'QSL layer 4'))
  const ui = await band($)
  expect(await bandCells(ui)).toEqual(['health', 'local', 'scope', 'lead', 'work'])
  await ui.unmount()
})

// ---------------------------------------------------------------- FR-009 order and unknown names

test('with the selection scope,nope,scope,local the band shows scope then local, with digits 1 and 2', async ($, on) => {
  trace("FR-009-AC-4")
  const w = world(on)
  fullWorld(w)
  choice(w, { modules: ['scope', 'nope', 'scope', 'local'] })
  const ui = await band($)
  const buttons = await ui.findAll({ type: 'Button' })
  expect(buttons.map(b => b.key)).toEqual(['scope', 'local'])
  expect(buttons.map(b => (b.props as { hotkey?: string }).hotkey)).toEqual(['1', '2'])
  await ui.unmount()
  expect(buildCells(['scope', 'nope', 'scope', 'local'], snapshotOf()).map(c => c.id)).toEqual(['scope', 'local'])
})

// ---------------------------------------------------------------- FR-014 the choice file

test('a choice file with an unknown key applies its known keys, and a modules list that is no list of modules shows the fallback and says why', async () => {
  trace("FR-014-AC-27")
  const w = world(() => undefined as never)
  choice(w, { modules: ['queue'], colour: 'blue', hosts: 'all' })
  const sel = await refresh(w)
  expect(sel.modules.value).toEqual(['queue'])
  expect(sel.hosts.value).toBe('all')
  for (const modules of [[], ['nope', 'zilch'], 'queue', 7]) {
    choice(w, { modules })
    const text = await run(w, 'show')
    expect(getSelection().modules).toEqual({ value: [...FALLBACK_MODULES], source: 'default' })
    expect(text).toMatch(new RegExp(`Note: .*choices/${KEY}.json: modules ignored`))
  }
})

test('a choice file that is not valid JSON or not an object is ignored with one note naming the file and the reason', async () => {
  trace("FR-014-AC-23")
  for (const [text, reason] of [['{ not json', /not valid JSON/], ['["queue"]', /not a JSON object/], ['"queue"', /not a JSON object/]] as const) {
    const w = world(() => undefined as never)
    choice(w, text)
    const shown = await run(w, 'show')
    expect(getSelection().modules).toEqual({ value: [...FALLBACK_MODULES], source: 'default' })
    const notes = getSelection().notes
    expect(notes).toHaveLength(1)
    expect(notes[0]).toContain(`~/.ix/factory-panel/choices/${KEY}.json`)
    expect(notes[0]).toMatch(reason)
    expect(shown).toContain(notes[0]!)
  }
  expect(parseFile('{}', 'f').notes).toEqual([])
})

test('the same malformed choice file over three refreshes is in the band once and in /factory show every time', async ($, on) => {
  trace("FR-014-AC-24")
  const w = world(on, true)
  fullWorld(w)
  choice(w, '{ not json')
  await startSession($)
  await w.clock!.advance(1000)
  const lineNow = async () => {
    const ui = await drawBand($, CLASSIC)
    const line = await bandLine(ui)
    await ui.unmount()
    return line
  }
  const showNow = async () => (await $.command.run({ command: 'factory', args: 'show' })).text
  expect(await lineNow()).toMatch(/choices\/draco_QSL_code\.json: ignored, not valid JSON/)
  expect(await showNow()).toMatch(/Note: .*not valid JSON/)
  await w.clock!.advance(15_000)
  expect(await lineNow()).toBeUndefined()
  expect(await showNow()).toMatch(/Note: .*not valid JSON/)
  await w.clock!.advance(15_000)
  expect(await lineNow()).toBeUndefined()
  expect(await showNow()).toMatch(/Note: .*not valid JSON/)
})

test('with no ~/.ix/factory-panel directory the band shows the fallback, no note, and nothing is created', async ($, on) => {
  trace("FR-014-AC-25")
  const w = world(on)
  w.whoami.value = undefined // no team, so no board read: the Linear cache is the one other writer under this directory
  // No agent, so no ticket to ask ix-board about.
  w.leads.set('draco:QSL:code', report('draco:QSL:code', 'QSL layer 4', []))
  const ui = await band($)
  expect(await bandCells(ui)).toContain('local')
  expect(await bandLine(ui)).toMatch(/could not tell who this session is/)
  expect(getSelection().notes).toEqual([])
  expect(w.writes.filter(p => !p.includes('/progress.json'))).toEqual([])
  await ui.unmount()
})

test('the key file wins over default.json and removing it falls back to default.json', async () => {
  trace("FR-014-AC-14")
  const w = world(() => undefined as never)
  choice(w, { modules: ['queue'] })
  choice(w, { modules: ['lanes'] }, 'default')
  expect((await refresh(w)).modules.value).toEqual(['queue'])
  w.files.delete(`${FP}/choices/${KEY}.json`)
  expect((await refresh(w)).modules.value).toEqual(['lanes'])
})

test('the help gives the commands an agent runs and the commands only the user types', async () => {
  trace("FR-008-AC-6")
  for (const full of [false, true]) {
    const text = helpText(full)
    expect(text).toContain('ix-board scope set --program <P> <name|ref>...')
    expect(text).toContain('ix-board scope set --lane <address> <name|ref>...')
    expect(text).toContain('ix-board --json program list --mine')
    expect(text).toContain('Program: unreadable (<why>)   ix-board program list failed')
    for (const command of ['use', 'scope', 'teams', 'hosts', 'show', 'reset']) expect(text).toContain(`/factory ${command}`)
    expect(text).not.toContain('features/')
  }
})

test('an address that tries to leave the directory gives a key of safe characters and a file directly inside choices', async () => {
  trace("FR-014-AC-26")
  const w = world(() => undefined as never)
  w.whoami.value = 'host1:QSL:../../x'
  const sel = await refresh(w)
  expect(sel.key).toMatch(/^[A-Za-z0-9_.-]+$/)
  expect(keyOf(parseIdentity('host1:QSL:../../x'))).toBe(sel.key)
  const read = w.reads.filter(p => p.startsWith(`${FP}/choices/`))
  expect(read.length).toBeGreaterThan(0)
  for (const p of read) expect(p.slice(`${FP}/choices/`.length)).not.toContain('/')
  expect(read).toContain(`${FP}/choices/${sel.key}.json`)
})

test('a stored scope is all, one ref or a list of refs, and anything else is an error that names the file and the value', () => {
  trace("FR-014-AC-21", "FR-014-AC-22")
  expect(parseFile(JSON.stringify({ scope: 'ALL' }), 'f').picked).toEqual({ scope: 'all' })
  expect(parseFile(JSON.stringify({ scope: BETA }), 'f').picked).toEqual({ scope: BETA })
  expect(parseFile(JSON.stringify({ scope: [RT, 'ticket:qsl-12'] }), 'f').picked).toEqual({ scope: `${RT},ticket:QSL-12` })
  for (const bad of ['own', 'Beta', [], 7, ['project:nope'], `release:${P_RT}`]) {
    const parsed = parseFile(JSON.stringify({ scope: bad, hosts: 'all' }), 'f')
    expect(parsed.picked.scope).toBeUndefined()
    expect(parsed.picked.hosts).toBe('all')
    expect(parsed.picked.scopeError).toBe(`f: scope ${JSON.stringify(bad)} is not all or a list of initiative:, project: or ticket: refs. Type /factory scope <name> or /factory reset`)
  }
  const old = parseFile(JSON.stringify({ focus: BETA }), 'f')
  expect(old.picked.scopeError).toMatch(/^f was written by an earlier factory-panel \(it has a focus key\)\. Type \/factory reset/)
  // An unusable scope is an error, not the program's scope.
  const sel = decide(parseIdentity('draco:QSL:code'), old.picked, old.notes, true, { status: 'found', programs: [{ name: 'QSL', refs: [{ kind: 'project', id: P_BETA, label: 'Beta' }], description: null, setBy: null, setAt: null }], unreadable: [] })
  expect(sel.scope.error).toBe(old.picked.scopeError)
})

// ---------------------------------------------------------------- FR-011 the program's scope

test('the program scope applies where the user chose none, and a session in no program shows all', async () => {
  trace("FR-011-AC-1", "FR-011-AC-3", "FR-011-AC-4")
  const w = world(() => undefined as never)
  w.program.value = programJson('QSL', { projects: [P_BETA] }, undefined, { [P_BETA]: 'Beta' })
  const sel = await refresh(w)
  expect(sel.program).toMatchObject({ status: 'found', programs: [{ name: 'QSL' }] })
  expect(sel.scope).toMatchObject({ value: BETA, source: 'program', labels: { [BETA]: 'Beta' }, error: null })
  w.program.value = programJson('QSL', null)
  expect((await refresh(w)).scope).toMatchObject({ value: 'all', source: 'default' })
  w.program.value = undefined
  const none = await refresh(w)
  expect(none.program).toEqual({ status: 'found', programs: [], unreadable: [] })
  expect(none.scope).toMatchObject({ value: 'all', source: 'default' })
})

test('a program list that cannot run keeps the programs last read', async () => {
  trace("FR-011-AC-1")
  const w = world(() => undefined as never)
  w.program.value = programJson('QSL', { projects: [P_BETA] })
  await refresh(w)
  w.stub.value = argv => (argv.join(' ') === 'ix-board --json program list --mine' ? Promise.reject(new Error('spawn ix-board ENOENT')) : undefined)
  expect((await refresh(w)).scope).toMatchObject({ value: BETA, source: 'program' })
})

test('a file in features/ is not read', async () => {
  trace("FR-011-AC-5")
  const w = world(() => undefined as never)
  w.files.set(`${FP}/features/${KEY}.json`, JSON.stringify({ modules: ['queue'], hosts: 'all' }))
  const sel = await refresh(w)
  expect(sel.modules.source).toBe('default')
  expect(sel.hosts.source).toBe('default')
  expect(w.reads.filter(p => p.includes('/features/'))).toEqual([])
})

// ---------------------------------------------------------------- FR-012 precedence

test('a user choice of a scope beats the program scope', async () => {
  trace("FR-012-AC-1")
  const w = world(() => undefined as never)
  w.program.value = programJson('QSL', { projects: [P_RT] })
  choice(w, { scope: BETA })
  expect((await refresh(w)).scope).toMatchObject({ value: BETA, source: 'user' })
  expect(await run(w, 'show')).toMatch(new RegExp(`scope +${BETA} +\\[user\\]`))
})

test('a user choice of modules and a program scope show the user modules at the program scope', async () => {
  trace("FR-012-AC-2")
  const w = world(() => undefined as never)
  w.program.value = programJson('QSL', { projects: [P_RT] })
  choice(w, { modules: ['queue'] })
  const sel = await refresh(w)
  expect(sel.modules).toEqual({ value: ['queue'], source: 'user' })
  expect(sel.scope).toMatchObject({ value: RT, source: 'program' })
})

test('a user choice of teams ENG shows lanes for ENG although the session is QSL', async ($, on) => {
  trace("FR-012-AC-3")
  const w = world(on)
  w.boardAgents.push({ team: 'ENG', agent: 'a:ENG:code', herdr_status: 'working', machine: 'draco' }, { team: 'QSL', agent: 'b:QSL:code', herdr_status: 'idle', machine: 'draco' }, { team: 'QSL', agent: 'c:QSL:plan', herdr_status: 'idle', machine: 'draco' })
  choice(w, { modules: ['lanes'], teams: ['ENG'] })
  const ui = await band($)
  expect((await ui.find({ key: 'lanes' }))?.text).toBe('1 working · 0 idle')
  await ui.unmount()
})

test('with nothing selected the scope and lead cells show the scope and status of the relay report', async ($, on) => {
  trace("FR-012-AC-4")
  const w = world(on)
  w.leads.set('draco:QSL:code', report('draco:QSL:code', 'QSL layer 4', ['waiting']))
  const ui = await band($)
  expect((await ui.find({ key: 'scope' }))?.text).toMatch(/^QSL layer 4/)
  expect((await ui.find({ key: 'lead' }))?.text).toBe('lead draco:QSL:code ◌')
  await ui.unmount()
})

test('a lead\'s status is derived from the agents of its work report', () => {
  trace("FR-012-AC-7")
  const of = (...s: string[]) => statusOf(s.map(status => ({ status })))
  expect(of('done', 'failed')).toBe('failed')
  expect(of('running', 'waiting')).toBe('running')
  expect(of('waiting', 'done')).toBe('waiting')
  expect(of('done')).toBe('done')
  expect(of('canceled')).toBe('unknown')
  expect(statusOf(undefined)).toBe('unknown')
})

test('a plain /factory with nothing selected asks no question', async () => {
  trace("FR-012-AC-5")
  const w = world(() => undefined as never)
  const text = await run(w, '')
  expect(text).toMatch(/Scope is open/)
  expect(w.asks).toEqual([])
})

test('/factory scope all overrides the program scope and /factory reset returns to it', async () => {
  trace("FR-012-AC-6")
  const w = world(() => undefined as never)
  w.program.value = programJson('QSL', { projects: [P_RT] })
  expect(await run(w, 'scope all')).toMatch(/scope +all +\[user\]/)
  expect(written(w, 'choices')).toEqual({ scope: 'all' })
  expect(await run(w, 'reset')).toMatch(new RegExp(`scope +.*${RT}.* +\\[program\\]`))
})

// ---------------------------------------------------------------- FR-013 scoping

const leads = [cardOf('host1:QSL:code', 'QSL layer 4'), cardOf('host2:ENG:code', 'Payments v2'), cardOf('host3:SWM:code', 'Release train two')]

test('with the default teams only the entry of the session team is shown', () => {
  trace("FR-013-AC-1")
  const own = shownCards(leads, scope())
  expect(own.map(f => f.address)).toEqual(['host1:QSL:code'])
})

test('several selected teams group the lead entries under each, and all teams shows every entry', async ($, on) => {
  trace("FR-013-AC-2")
  expect(shownCards(leads, scope({ teams: ['ENG', 'QSL'] })).map(f => f.address)).toEqual(['host2:ENG:code', 'host1:QSL:code'])
  expect(shownCards(leads, scope({ teams: [] }))).toHaveLength(3)
  const w = world(on)
  for (const f of leads) w.leads.set(f.address, report(f.address, f.summary))
  choice(w, { teams: ['QSL', 'ENG'] })
  await startSession($)
  await settle()
  const ui = await $.ui.mount({ plugin: 'factory-panel', surface: 'terminal', component: 'Pane', requestId: 'scope', props: { title: 'Scope', isFocused: false, bodyColumns: 100, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} } as never })
  const heads = (await ui.findAll({ type: 'Text' })).map(t => t.text).filter(t => t === 'QSL' || t === 'ENG')
  expect(heads).toEqual(['QSL', 'ENG'])
  expect((await ui.findAll({ type: 'Text', text: /SWM|Release train/ }))).toEqual([])
  await ui.unmount()
})

test('a shown scope is drawn instead of the lane cards, whatever the teams', () => {
  trace("FR-013-AC-4")
  const definition = cardOf(BETA, '', { via: 'chosen', title: 'Beta' })
  expect(shownCards([...leads, definition], scope({ shown: BETA })).map(f => f.address)).toEqual([BETA])
  // With the scope all, the lane cards of the selected teams are shown.
  expect(shownCards([...leads, definition], scope()).map(f => f.address)).toEqual(['host1:QSL:code'])
})

test('a chosen scope with no progress held yet blanks neither the view nor the band', async ($, on) => {
  trace("FR-013-AC-5")
  expect(buildCells(['scope'], { ...snapshotOf(), cards: [cardOf(BETA, '', { via: 'chosen', title: 'Beta', header: null, loose: [] })], scope: scope({ shown: BETA }) })).not.toEqual([])
  const w = world(on)
  choice(w, { scope: BETA })
  w.stub.value = argv => (argv.join(' ').startsWith('ix-board --json scope status') ? out('', 1, 'Linear unavailable') : undefined)
  const ui = await band($)
  expect(await bandCells(ui)).toContain('scope')
  await ui.unmount()
})

test('a stored scope that is no scope shows no card and says why', () => {
  trace("FR-013-AC-6")
  const bad = { ...scope({ shown: 'all' }), error: 'f: scope "x" is not all' }
  expect(shownCards(leads, bad)).toEqual([])
  expect(scopeNotes({ ...snapshotOf(), cards: leads, scope: bad })).toContain('f: scope "x" is not all')
})

test('a stored scope of all in any case is all, and teams naming all is every team', async () => {
  trace("FR-013-AC-7", "FR-013-AC-11")
  for (const stored of ['all', 'All', 'ALL']) {
    const w = world(() => undefined as never)
    choice(w, { scope: stored, teams: ['QSL', 'All'] })
    const sel = await refresh(w)
    expect({ value: sel.scope.value, source: sel.scope.source }).toEqual({ value: 'all', source: 'user' })
    expect(sel.teams).toEqual({ value: [], source: 'user' })
  }
})

test('/factory teams all and /factory scope all each set their choice and leave the other', async ($, on) => {
  trace("FR-014-AC-19")
  const w = world(on)
  reportsProject(w, P_BETA, 'Beta')
  resolvesTo(w, 'Beta', BETA)
  await startSession($)
  await settle()
  const command = async (args: string) => ((await $.command.run({ command: 'factory', args } as never)) as { text: string }).text
  await command('scope Beta')
  await command('teams QSL,ENG')
  expect(await command('teams all')).toMatch(/teams +every team +\[user\]/)
  expect(written(w, 'choices')).toEqual({ scope: BETA, teams: ['all'] })
  expect(await command('scope all')).toMatch(/scope +all +\[user\]/)
  expect(written(w, 'choices')).toEqual({ scope: 'all', teams: ['all'] })
})

test('when whoami fails with no teams selection everything shows and the band says it could not tell who the session is', async ($, on) => {
  trace("FR-013-AC-8")
  const unknown = decide({ status: 'unknown' }, {}, [], false)
  const s = scope({ ...{ hosts: unknown.hosts.value, shown: unknown.scope.value, teams: unknown.teams.value }, ownTeam: null, identity: 'unknown' })
  expect(s.hosts).toBe('all')
  expect(shownCards(leads, s)).toHaveLength(3)
  const snap = { ...snapshotOf(), cards: leads, scope: s }
  expect(scopeNotes(snap)).toContain('could not tell who this session is')
  const w = world(on)
  w.whoami.value = undefined
  const ui = await band($)
  expect(await bandLine(ui)).toMatch(/could not tell who this session is/)
  await ui.unmount()
})

test('when whoami fails and teams of ENG are selected cards and lanes show only ENG', () => {
  trace("FR-013-AC-9")
  const s = scope({ ownTeam: null, identity: 'unknown', teams: ['ENG'], teamsSelected: true })
  expect(shownCards(leads, s).map(f => f.address)).toEqual(['host2:ENG:code'])
  const agents = [{ team: 'ENG', agent: 'a', status: 'working', machine: '', paneId: '', title: '', lastTurnAgeSecs: 1 }, { team: 'QSL', agent: 'b', status: 'idle', machine: '', paneId: '', title: '', lastTurnAgeSecs: 1 }]
  const cells = buildCells(['lanes'], { ...snapshotOf(), board: { teams: [], agents, error: null }, scope: s })
  expect(cells[0]!.parts.map(p => p.text).join('')).toBe('1 working · 0 idle')
})

test('lanes show the session team by default and the selected team when teams is set', () => {
  trace("FR-013-AC-10")
  const agents = [{ team: 'ENG', agent: 'a', status: 'working', machine: '', paneId: '', title: '', lastTurnAgeSecs: 1 }, { team: 'QSL', agent: 'b', status: 'idle', machine: '', paneId: '', title: '', lastTurnAgeSecs: 1 }, { team: 'QSL', agent: 'c', status: 'idle', machine: '', paneId: '', title: '', lastTurnAgeSecs: 1 }]
  const lanes = (teams: string[]) => buildCells(['lanes'], { ...snapshotOf(), board: { teams: [], agents, error: null }, scope: scope({ teams }) })[0]!.parts.map(p => p.text).join('')
  expect(lanes(decide(parseIdentity('host1:QSL:code'), {}, [], false).teams.value)).toBe('0 working · 2 idle')
  expect(lanes(decide(parseIdentity('host1:QSL:code'), { teams: ['ENG'] }, [], false).teams.value)).toBe('1 working · 0 idle')
})

// ---------------------------------------------------------------- FR-014 user choice

test('/factory use replaces the modules, a later use replaces them again, and a later session with the same key shows the last', async () => {
  trace("FR-014-AC-1")
  const w = world(() => undefined as never)
  await run(w, 'use queue,lanes')
  expect(getSelection().modules).toEqual({ value: ['queue', 'lanes'], source: 'user' })
  await run(w, 'use scope')
  expect(written(w, 'choices')).toEqual({ modules: ['scope'] })
  world(() => undefined as never) // a new session: nothing remembered but the files
  w.whoami.value = 'draco:QSL:code'
  expect((await refresh(w)).modules).toEqual({ value: ['scope'], source: 'user' })
})

test('scope, teams and hosts each change the named choice and no other', async ($, on) => {
  trace("FR-014-AC-2")
  const w = world(on)
  reportsProject(w, P_RT, 'Release Train')
  resolvesTo(w, 'Release Train', RT)
  await startSession($)
  await settle()
  const command = (args: string) => $.command.run({ command: 'factory', args } as never)
  await command('scope Release Train')
  expect(written(w, 'choices')).toEqual({ scope: RT })
  await command('teams QSL')
  expect(written(w, 'choices')).toEqual({ scope: RT, teams: ['QSL'] })
  await command('hosts all')
  expect(written(w, 'choices')).toEqual({ scope: RT, teams: ['QSL'], hosts: 'all' })
})

test('/factory hosts with a bad value names all and local and leaves the scope unchanged', async () => {
  trace("FR-014-AC-4")
  const w = world(() => undefined as never)
  choice(w, { hosts: 'all' })
  const text = await run(w, 'hosts bogus')
  expect(text).toMatch(/all, local/)
  expect(w.writes.filter(p => !p.includes('/progress.json'))).toEqual([])
  expect(written(w, 'choices')).toEqual({ hosts: 'all' })
})

test('/factory use with an unknown module or no argument names the valid modules and changes nothing', async () => {
  trace("FR-014-AC-5")
  const w = world(() => undefined as never)
  for (const args of ['use bogus', 'use queue,bogus', 'use']) {
    const text = await run(w, args)
    for (const id of MODULE_IDS) expect(text).toContain(id)
  }
  expect(w.writes.filter(p => !p.includes('/progress.json'))).toEqual([])
})

test('/factory teams NOPE keeps NOPE and the band says team NOPE matched nothing', async ($, on) => {
  trace("FR-014-AC-6")
  const w = world(on)
  fullWorld(w)
  await startSession($)
  await settle()
  await $.command.run({ command: 'factory', args: 'teams NOPE' })
  await settle()
  expect(written(w, 'choices')).toEqual({ teams: ['NOPE'] })
  const ui = await drawBand($, CLASSIC)
  expect(await bandLine(ui)).toMatch(/team NOPE matched nothing/)
  await ui.unmount()
})

test('a team is said to match nothing only when the lane scopes and the agents of that team were both read', () => {
  trace("FR-027-AC-19")
  const asked = { ...snapshotOf(), scope: scope({ teams: ['NOPE'], teamsSelected: true }), board: { teams: ['NOPE'], agents: [], error: null } }
  expect(scopeNotes(asked)).toContain('team NOPE matched nothing')
  // A module set that reads only the scope, or only the agents.
  expect(scopeNotes({ ...asked, boardLoaded: false })).toEqual([])
  expect(scopeNotes({ ...asked, cardsLoaded: false })).toEqual([])
  // The agents held were read for another list of teams.
  expect(scopeNotes({ ...asked, board: { teams: ['QSL'], agents: [], error: null } })).toEqual([])
})

test('the queue cell shows an unknown Ready as a dash, never as a smaller number', () => {
  trace("FR-023-AC-10")
  const base = cardOf('draco:QSL:code', 'QSL layer 4')
  const queueText = (ready: number | null) => buildCells(['queue'], { ...snapshotOf(), cards: [{ ...base, header: { ...base.header!, ready } }] })[0]!.parts
  expect(queueText(null).map(p => p.text).join('')).toBe('- ready · 2 doing')
  expect(queueText(null)[0]!.tone).toBeUndefined()
  expect(queueText(4).map(p => p.text).join('')).toBe('4 ready · 2 doing')
  expect(queueText(4)[0]!.tone).toBe('warning')
  const bare = buildCells(['queue'], { ...snapshotOf(), cards: [{ ...base, header: null }] })[0]!.parts
  expect(bare.map(p => p.text).join('')).toMatch(/^- ready/)
  expect(bare[0]!.tone).toBeUndefined()
})

test('/factory show prints each feature with its value and where it came from', async () => {
  trace("FR-014-AC-7")
  const w = world(() => undefined as never)
  w.program.value = programJson('QSL', { projects: [P_RT] })
  choice(w, { modules: ['queue'], teams: ['OPS'] })
  const text = await run(w, 'show')
  expect(text).toMatch(/modules +queue +\[user\]/)
  expect(text).toMatch(/hosts +local +\[default\]/)
  expect(text).toMatch(new RegExp(`scope +.*${RT}.* +\\[program\\]`))
  expect(text).toMatch(/^Program: QSL, scope /m)
  expect(text).toMatch(/teams +OPS +\[user\]/)
})

test('/factory show prints the session key and the third segment of the address', async () => {
  trace("FR-014-AC-8")
  const w = world(() => undefined as never)
  w.whoami.value = 'host1:QSL:code'
  const text = await run(w, 'show')
  expect(text).toContain('host1_QSL_code')
  expect(text).toMatch(/third segment: code\)/)
})

test('/factory reset returns each feature to the program scope or its default and show says so', async () => {
  trace("FR-014-AC-9")
  const w = world(() => undefined as never)
  w.program.value = programJson('QSL', { projects: [P_RT] })
  choice(w, { modules: ['queue'], hosts: 'all', scope: BETA })
  expect(await run(w, 'show')).toMatch(/hosts +all +\[user\]/)
  const reset = await run(w, 'reset')
  expect(reset).toMatch(/hosts +local +\[default\]/)
  expect(reset).toMatch(new RegExp(`scope +.*${RT}.* +\\[program\\]`))
  expect(reset).toMatch(/modules +local, scope, lead, lanes, work +\[default\]/)
  expect(reset).toMatch(/Your choices: none/)
  expect(hasNoMark(reset)).toBe(false)
  expect(await run(w, 'show')).toMatch(/Your choices: none/)
})

test('choices made for one session do not change the band of another', async ($, on) => {
  trace("FR-014-AC-10")
  const w = world(on)
  w.leads.set('host2:ENG:plan', report('host2:ENG:plan', 'Payments v2'))
  w.whoami.value = 'host1:QSL:code'
  await startSession($)
  await settle()
  await $.command.run({ command: 'factory', args: 'use queue' })
  await settle()
  expect(written(w, 'choices', 'host1_QSL_code')).toEqual({ modules: ['queue'] })
  expect(w.files.has(`${FP}/choices/host2_ENG_plan.json`)).toBe(false)
  w.whoami.value = 'host2:ENG:plan'
  const ui = await band($)
  expect(await bandCells(ui)).toContain('local')
  expect(await bandCells(ui)).not.toContain('queue')
  await ui.unmount()
})

test('the help lists use, scope, teams, hosts, show and reset, each with an example', () => {
  trace("FR-014-AC-11")
  const text = helpText(false)
  for (const example of ['/factory use scope,lanes', '/factory scope Release Train', '/factory teams QSL,ENG', '/factory hosts all', '/factory show', '/factory reset']) expect(text).toContain(example)
})

test('the plugin registers /factory and its aliases and no other command', async ($, on) => {
  trace("FR-014-AC-12")
  const w = world(on)
  await startSession($)
  await settle()
  expect([...w.registered].sort()).toEqual(['escalations', 'factory', 'relay', 'scope', 'team'])
})

test('two sessions with the same key leave the last choice in effect for both', async () => {
  trace("FR-014-AC-13")
  const w = world(() => undefined as never)
  await run(w, 'use queue') // the first session
  await run(w, 'use lanes') // the second, same key
  world(() => undefined as never)
  w.whoami.value = 'draco:QSL:code'
  expect((await refresh(w)).modules.value).toEqual(['lanes'])
  expect(written(w, 'choices')).toEqual({ modules: ['lanes'] })
})

// ---------------------------------------------------------------- FR-015 files

test('after a Linear gate refresh the cache is at ~/.ix/factory-panel/linear-gate.json', async ($, on) => {
  trace("FR-015-AC-1", "FR-015-AC-3")
  const w = world(on)
  fullWorld(w)
  await startSession($)
  await drawBand($, CLASSIC)
  await settle()
  expect(w.files.has(`${FP}/linear-gate.json`)).toBe(true)
  expect(w.writes.filter(p => p.includes('/.cache/') || p.includes('/.config/'))).toEqual([])
  expect(w.writes.every(p => p.startsWith(`${FP}/`))).toBe(true)
})

test('only an old cache is read once as the initial cache, later writes go to the new path and the old file is unchanged', async ($, on) => {
  trace("FR-015-AC-2")
  const w = world(on, true)
  fullWorld(w)
  // A Linear-gated read, the reported tickets, cached 30 seconds ago (it is read again once 5 minutes old).
  const at = Date.UTC(2026, 10, 24, 11, 59, 30)
  const old = JSON.stringify({ backoffUntil: null, entries: { 'tickets:qsl': { at, claimAt: null, data: { shape: 3, at, asked: ['QSL-1'], issues: [], unknown: [] } } } })
  w.files.set(`${HOME_CACHE}/linear-gate.json`, old)
  w.files.set(`${FP}/choices/default.json`, JSON.stringify({ modules: ['work'] }))
  await startSession($)
  const standing = await drawBand($, CLASSIC)
  await w.clock!.advance(30_000)
  await settle()
  // The old content answered: ix-board was not asked, and the gate counted a hit for the tickets.
  expect(w.ran.filter(l => l.startsWith('ix-board') && l !== 'ix-board --json program list --mine')).toEqual([])
  expect(w.files.has(`${FP}/linear-gate.json`)).toBe(false)
  const shown = ((await $.command.run({ command: 'factory', args: 'show fetch' } as never)) as { text: string }).text
  expect(shown.split('\n').find(l => l.startsWith('gate:tickets '))).toMatch(/hit/)
  expect(standing).toBeDefined()
  // Once the cached read is old enough the next read goes to the new path.
  await w.clock!.advance(6 * 60_000)
  await settle()
  expect(w.ran.filter(l => l.startsWith('ix-board --json issues')).length).toBeGreaterThan(0)
  expect(w.files.has(`${FP}/linear-gate.json`)).toBe(true)
  expect(w.files.get(`${HOME_CACHE}/linear-gate.json`)).toBe(old)
  expect(w.writes).not.toContain(`${HOME_CACHE}/linear-gate.json`)
})

const HOME_CACHE = `${HOME}/.cache/factory-panel`

// ---------------------------------------------------------------- NFR-004 selection never blocks

test('a whoami that never returns leaves the band painted from the fallback, is given up on after five seconds, and then says the identity is unknown', async ($, on) => {
  trace("NFR-004-M-1")
  const w = world(on, true)
  w.whoamiMode.value = 'hang'
  fullWorld(w)
  const started = startSession($)
  const ui = await drawBand($, CLASSIC)
  expect(await bandCells(ui)).toContain('local')
  expect(await bandLine(ui)).toBeUndefined()
  await ui.unmount()
  expect(w.whoamiTimeout.value).toBe(5000)
  await w.clock!.advance(5000)
  await started
  await w.clock!.advance(1000)
  const after = await drawBand($, CLASSIC)
  expect(await bandCells(after)).toContain('local')
  expect(await bandLine(after)).toMatch(/could not tell who this session is/)
  await after.unmount()
})

test('a missing and a malformed choice file each still draw the band', async ($, on) => {
  trace("NFR-004-M-8")
  const w = world(on)
  fullWorld(w)
  for (const chosen of [undefined, '[1,2', '"x"']) {
    w.files.delete(`${FP}/choices/${KEY}.json`)
    if (chosen !== undefined) choice(w, chosen)
    const ui = await band($)
    expect(await bandCells(ui)).toEqual(['local', 'scope', 'lead', 'lanes', 'work'])
    await ui.unmount()
  }
})

// ---------------------------------------------------------------- helpers

function snapshotOf() {
  return {
    machines: [machine('draco')],
    relay: { ok: true, redis: 'ok', watchers: [], warnings: 0, deadLetters: 0, inboxWaiting: 0, checks: [] },
    board: { teams: ['QSL'], agents: [{ team: 'QSL', agent: 'draco:QSL:code', status: 'working', machine: 'draco', paneId: 'p1', title: '', lastTurnAgeSecs: 3 }], error: null },
    cards: [cardOf('draco:QSL:code', 'QSL layer 4')],
    escalations: [],
    hiddenEscalations: [],
    localMachine: 'draco',
    scope: scope(),
    teamViews: [],
    cardsLoaded: true,
    boardLoaded: true,
    prometheusError: null,
    relayAt: 1,
    relayError: null,
    boardError: null,
    now: Date.UTC(2026, 10, 24, 12, 0),
    work: { leads: [], at: 1, relayError: null, listed: 0, boards: [] },
  } as Parameters<typeof buildCells>[1]
}

// ---------------------------------------------------------------- review follow-ups

test('a choice file that changes the teams re-reads the lanes at the next refresh', async ($, on) => {
  const w = world(on, true)
  w.leads.set('draco:QSL:code', report('draco:QSL:code', 'QSL layer 4'))
  w.leads.set('draco:ENG:code', report('draco:ENG:code', 'Payments v2'))
  await startSession($)
  await w.clock!.advance(1000)
  const band = await drawBand($, CLASSIC)
  await w.clock!.advance(1000)
  const scopeText = async () => (await band.find({ key: 'scope' }))?.text
  expect(await scopeText()).not.toMatch(/\+1$/)
  choice(w, { teams: ['QSL', 'ENG'] })
  await w.clock!.advance(15_000)
  await w.clock!.advance(1000)
  expect(await scopeText()).toMatch(/\+1$/)
})

test('a malformed choice file is noted on every draw of the first band until the next refresh, and not consumed by a layout without a band or by a command', async ($, on) => {
  trace("FR-014-AC-24")
  const w = world(on, true)
  choice(w, '{ not json')
  await startSession($)
  await w.clock!.advance(1000)
  const full = await drawBand($, FULLSCREEN)
  await full.unmount()
  await $.command.run({ command: 'factory', args: 'show' })
  const ui = await drawBand($, CLASSIC)
  expect(await bandLine(ui)).toMatch(/not valid JSON/)
  await ui.unmount()
  // It stays on every draw until the next refresh, and that refresh counts it as shown.
  const again = await drawBand($, CLASSIC)
  expect(await bandLine(again)).toMatch(/not valid JSON/)
  // The refresh comes while the band is on screen.
  await w.clock!.advance(15_000)
  expect(await bandLine(again)).toBeUndefined()
  await again.unmount()
})

test('a malformed key choice file is treated as if it did not exist, so default.json is read', async () => {
  trace("FR-014-AC-23", "FR-014-AC-14")
  const w = world(() => undefined as never)
  choice(w, '[1,2')
  choice(w, { modules: ['queue'], teams: ['OPS'] }, 'default')
  const shown = await run(w, 'show')
  expect(getSelection().modules).toEqual({ value: ['queue'], source: 'user' })
  expect(getSelection().teams).toEqual({ value: ['OPS'], source: 'user' })
  expect(shown).toMatch(/choices\/draco_QSL_code\.json: ignored, not valid JSON/)
  w.files.delete(`${FP}/choices/${KEY}.json`)
  choice(w, '[1,2')
  const before = w.files.get(`${FP}/choices/default.json`)
  const reset = await run(w, 'reset')
  expect(written(w, 'choices')).toEqual({})
  expect(w.files.get(`${FP}/choices/default.json`)).toBe(before)
  expect(w.writes.filter(p => !p.includes('/progress.json'))).toEqual([`${FP}/choices/${KEY}.json`])
  expect(reset).toMatch(/Your choices: none/)
  expect(getSelection().modules).toEqual({ value: [...FALLBACK_MODULES], source: 'default' })
})
