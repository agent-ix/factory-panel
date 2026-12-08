import { expect } from 'claude-code/testing'
import { test } from './loud'
import type { TestBody } from 'claude-code/testing'
import { trace } from './trace'

import { scopeBanner } from '../hooks/band/modules'
import { LEAD, board, choose, hides, lead, pageLines, pageOf, paneButtons, paneLines, shows, started, statusCalls } from './scope-kit'
import { getSelection, parsePrograms } from '../hooks/selection'
import { saveShown } from '../hooks/progress'
import { CLASSIC, FP, drawBand, fake$, out, pid, programJson, report, roadmapJson, world } from './world'
import type { World } from './world'

// Tests for the banner that says why these cards are shown (FR-019), for the program's scope (FR-011) and for the
// user's scope choice (FR-020): `all`, or refs `ix-board scope resolve` gives, shown by their names.

const P1 = pid(1)
const P2 = pid(2)
const I1 = pid(9)
const STABLE = `project:${P1}`
const ALPHA = `initiative:${I1}`
const STABLE_NAME = 'FSL stability: red main and blowups'

const shown = async ($: Parameters<TestBody>[0]): Promise<string> => (await $.command.run({ command: 'factory', args: 'show' } as never)).text as string
const run = async ($: Parameters<TestBody>[0], args: string): Promise<string> => ((await $.command.run({ command: 'factory', args } as never)) as { text: string }).text
const stored = (w: World, key = 'draco_QSL_code') => JSON.parse(w.files.get(`${FP}/choices/${key}.json`) ?? 'null') as { scope?: unknown } | null

/**
 * A lane whose scope is the initiative FSL Alpha, whose one project is P2, and the project P1, which no initiative of
 * the roadmap holds, so that `project-chunk` names it.
 */
function linear(w: World, over: { initiative?: string; laneless?: boolean; unnamed?: boolean } = {}): void {
  if (over.laneless !== true) lead(w, { initiatives: [I1], projects: [P1] }, 'FSL alpha summary')
  board(w, { combined: args => pageOf(args[1] === P1 ? STABLE_NAME : 'Alpha work', 5, 10) })
  const prior = w.stub.value
  w.stub.value = (argv, init) => {
    const line = argv.join(' ')
    if (line === 'ix-board --json roadmap') return out(roadmapJson([{ id: I1, name: over.initiative ?? 'FSL Alpha', projects: [{ id: P2, name: 'Alpha work' }] }]))
    if (line === `ix-board --json project-chunk ${P1}`) return over.unnamed ? out('', 1, 'no such project') : out(JSON.stringify({ name: STABLE_NAME }))
    if (over.unnamed && line.startsWith('ix-board --json scope status')) return out('', 1, 'no such project')
    return prior?.(argv, init)
  }
}

/** What `ix-board scope resolve` answers, by the inputs joined with `|`; anything else is unknown. */
function resolves(w: World, answers: Record<string, { kind: string; id: string; label?: string }[] | { error: string; candidates: { kind: string; id: string; label?: string }[] }>): void {
  const prior = w.stub.value
  w.stub.value = (argv, init) => {
    if (argv.slice(0, 4).join(' ') !== 'ix-board --json scope resolve') return prior?.(argv, init)
    const inputs = argv.slice(4)
    const answer = answers[inputs.join('|')]
    if (answer === undefined) return out(JSON.stringify({ error: 'unknown', input: inputs.join(' '), candidates: [] }), 3)
    if (!Array.isArray(answer)) return out(JSON.stringify({ error: answer.error, input: inputs.join(' '), candidates: answer.candidates }), 3)
    return out(JSON.stringify({ refs: answer }))
  }
}

/** Every text line and button label of the Work view. */
async function workLines($: Parameters<TestBody>[0]): Promise<string[]> {
  const ui = await $.ui.mount({ plugin: 'factory-panel', surface: 'terminal', component: 'Pane', requestId: 'work', props: { title: 'Work', isFocused: false, bodyColumns: 100, placement: 'dock', scroll: { offset: 0, bodyRows: 60 }, view: {} } } as never)
  const lines = (await ui.findAll({ type: 'Text' })).map(t => t.text ?? '')
  const buttons = (await ui.findAll({ type: 'Button' })).map(b => String((b.props as { label?: string }).label ?? ''))
  await ui.unmount()
  return [...lines, ...buttons]
}

// ---------------------------------------------------------------- FR-019 the banner

test('the name of the chosen scope is the line of the pane and of /factory show', async ($, on) => {
  trace("FR-019-AC-1")
  const w = world(on, true)
  linear(w)
  choose(w, STABLE)
  await started($, w)
  const lines = await pageLines($)
  shows(lines, new RegExp(`^your choice: ${STABLE_NAME}$`))
  hides(lines, /^your choice: project:/)
})

test('the default scope says the lane scopes of the session team', async ($, on) => {
  trace("FR-019-AC-2")
  const w = world(on, true)
  lead(w, null)
  await started($, w)
  expect((await shown($)).split('\n')).toContain('lane scopes of QSL')
})

test('several chosen teams are named, and all teams says every team', async ($, on) => {
  trace("FR-019-AC-3", "FR-019-AC-10")
  const w = world(on, true)
  lead(w, null)
  w.files.set(`${FP}/choices/draco_QSL_code.json`, JSON.stringify({ teams: ['QSL', 'ENG'] }))
  await started($, w)
  expect((await shown($)).split('\n')).toContain('lane scopes of QSL, ENG')
  await $.command.run({ command: 'factory', args: 'teams all' } as never)
  expect((await shown($)).split('\n')).toContain('lane scopes of every team')
})

test('an identified session whose team has no lane with a scope says no lane scope in that team', async ($, on) => {
  trace("FR-019-AC-4")
  const w = world(on, true)
  w.leads.set('draco:ENG:code', report('draco:ENG:code', 'Payments v2'))
  await started($, w)
  expect((await shown($)).split('\n')).toContain('no lane scope in QSL')
})

test('whoami failing with no choice says it could not tell who the session is', async ($, on) => {
  trace("FR-019-AC-5")
  const w = world(on, true)
  w.whoami.value = undefined
  lead(w, null)
  await started($, w)
  expect((await shown($)).split('\n')).toContain('could not tell who this session is, showing the scope of every lane')
})

test('the program scope names its card and its banner by its refs where it has no description', async ($, on) => {
  trace("FR-019-AC-6", "FR-011-AC-1")
  const w = world(on, true)
  linear(w)
  w.program.value = programJson('QSL', { initiatives: [I1] })
  await started($, w)
  const text = await shown($)
  expect(text.split('\n')).toContain('program scope: FSL Alpha')
  expect(text).toMatch(new RegExp(`^  scope +FSL Alpha \\(${ALPHA}\\) +\\[program\\]`, 'm'))
  expect(text).toMatch(new RegExp(`^Program: QSL, scope ${ALPHA} set by draco:QSL:arch`, 'm'))
  shows(await paneButtons($), /^▾ FSL Alpha$/)
  // No lane report is read for a shown scope.
  expect(w.ran.filter(l => l.startsWith('agent-msg work --lead'))).toEqual([])
})

test('a program scope with a description is named by it', async ($, on) => {
  trace("FR-011-AC-6")
  const w = world(on, true)
  linear(w)
  w.program.value = programJson('QSL', { initiatives: [I1] }, 'finish the alpha')
  await started($, w)
  expect((await shown($)).split('\n')).toContain('program scope: finish the alpha')
  shows(await paneButtons($), /^▾ finish the alpha$/)
})

test('a stored scope that is no scope names the file and the value, draws no card and is never all', async ($, on) => {
  trace("FR-019-AC-7", "FR-014-AC-21", "FR-013-AC-6")
  const w = world(on, true)
  lead(w, null, 'Release train')
  choose(w, 'FSL alpha')
  await started($, w)
  for (const bad of ['FSL alpha', [], 'release:1', [STABLE, 'nope']]) {
    choose(w, bad)
    await run($, 'show')
    const lines = await pageLines($)
    shows(lines, /~\/\.ix\/factory-panel\/choices\/draco_QSL_code\.json: scope .* is not all or a list of initiative:, project: or ticket: refs\. Type \/factory scope <name> or \/factory reset/)
    hides(lines, /Release train/)
    hides(lines, /lane scopes of/)
    expect(await shown($)).toMatch(/^  scope +unusable: /m)
    shows(await workLines($), /^Scope: unusable$/)
  }
})

test('a choice file an earlier version wrote, with a focus key, shows no scope and says to type /factory reset', async ($, on) => {
  trace("FR-014-AC-22")
  const w = world(on, true)
  lead(w, null, 'Release train')
  w.files.set(`${FP}/choices/draco_QSL_code.json`, JSON.stringify({ focus: STABLE }))
  await started($, w)
  const lines = await pageLines($)
  shows(lines, /choices\/draco_QSL_code\.json was written by an earlier factory-panel \(it has a focus key\)\. Type \/factory reset/)
  hides(lines, /Release train/)
  await run($, 'reset')
  expect(stored(w)).toEqual({})
  shows(await pageLines($), /Release train/)
})

test('whoami failing with a chosen scope says your choice', async ($, on) => {
  trace("FR-019-AC-8")
  const w = world(on, true)
  w.whoami.value = undefined
  linear(w)
  choose(w, ALPHA, 'default')
  await started($, w)
  expect((await shown($)).split('\n')).toContain('your choice: FSL Alpha')
  const detected = { hosts: 'local', teams: [], ownTeam: 'QSL', teamsSelected: false } as const
  expect(scopeBanner({ ...detected, shown: STABLE, identity: 'unknown' }, [{ via: 'chosen', address: STABLE, title: 'Beta' } as never], 'user')).toBe('your choice: Beta')
  expect(scopeBanner({ ...detected, shown: STABLE, identity: 'detected' }, [{ via: 'chosen', address: STABLE, title: 'Beta' } as never], 'program')).toBe('program scope: Beta')
  expect(scopeBanner({ ...detected, shown: 'all', identity: 'unknown' }, [])).toBe('could not tell who this session is, showing the scope of every lane')
  expect(scopeBanner({ ...detected, shown: 'all', identity: 'detected' }, [])).toBe('lane scopes of every team')
})

// ---------------------------------------------------------------- FR-011 the program's scope

test('a session no program lists shows all and /factory show says why', async ($, on) => {
  trace("FR-011-AC-3")
  const w = world(on, true)
  lead(w, null)
  await started($, w)
  const text = await shown($)
  expect(text).toContain('Program: none (no program lists this session)')
  expect(text).toMatch(/^  scope +all +\[default\]/m)
})

test('a program list that fails is an error on the pane, the band and /factory show, never all', async ($, on) => {
  trace("FR-011-AC-8")
  const w = world(on, true)
  lead(w, null, 'Release train')
  const prior = w.stub.value
  w.stub.value = (argv, init) => (argv.join(' ') === 'ix-board --json program list --mine' ? out('', 3, 'error: invalid program scope: scope file has no version') : prior?.(argv, init))
  await started($, w)
  const said = 'ix-board program list failed: error: invalid program scope: scope file has no version'
  const lines = await pageLines($)
  shows(lines, new RegExp(`^${said}\\. Fix it, or type /factory scope <name>`))
  shows(lines, /^program scope unreadable$/)
  hides(lines, /Release train/)
  hides(lines, /lane scopes of/)
  const text = await shown($)
  expect(text).toContain('Program: unreadable (error: invalid program scope: scope file has no version)')
  expect(text).toMatch(new RegExp(`^  scope +unusable: ${said}`, 'm'))
  // A choice for the pane still shows: only where the program's scope would apply is it an error.
  w.files.set(`${FP}/choices/draco_QSL_code.json`, JSON.stringify({ scope: 'all' }))
  const chosen = await shown($)
  expect(chosen).toMatch(/^  scope +all +\[user\]/m)
  expect(chosen).not.toContain('unusable')
})

test('only empty programs and unreadable lists are no program: output without both lists of named programs is a failure', () => {
  trace("FR-011-AC-3", "FR-011-AC-8", "FR-011-AC-10")
  expect(parsePrograms('{"programs":[],"unreadable":[]}')).toEqual({ status: 'found', programs: [], unreadable: [] })
  expect(parsePrograms('{"programs":[],"unreadable":[{"program":"QSL","path":"/x/QSL.toml","error":"scope file has no version"}]}')).toEqual({ status: 'found', programs: [], unreadable: [{ name: 'QSL', why: 'scope file has no version' }] })
  // No unreadable key is not the documented answer.
  expect(parsePrograms('{"programs":[]}').status).toBe('failed')
  expect(parsePrograms('{"programs":[],"unreadable":[{"program":"QSL"}]}').status).toBe('failed')
  expect(parsePrograms(JSON.stringify({ programs: [programJson('QSL', { projects: [P1] }), programJson('ENG', null)], unreadable: [] }))).toMatchObject({ status: 'found', programs: [{ name: 'QSL', refs: [{ kind: 'project', id: P1 }] }, { name: 'ENG', refs: [] }] })
  expect(parsePrograms('not json').status).toBe('failed')
  expect(parsePrograms('{"program":"QSL"}').status).toBe('failed')
  expect(parsePrograms('{"error":"no_program","workspace":"w1"}').status).toBe('failed')
  expect(parsePrograms('{"programs":[{"lanes":[]}],"unreadable":[]}').status).toBe('failed')
})

test('a program ix-board could not load is said on the pane, the band and /factory show, never all', async ($, on) => {
  trace("FR-011-AC-10")
  const w = world(on, true)
  lead(w, null, 'Release train')
  w.unreadable.value = [{ program: 'QSL', path: '/x/QSL.toml', error: 'scope file has no version' }]
  await started($, w)
  const said = 'program scope unreadable: QSL: scope file has no version'
  const lines = await pageLines($)
  shows(lines, new RegExp(`^${said}$`))
  hides(lines, /Release train/)
  hides(lines, /lane scopes of/)
  const text = await shown($)
  expect(text).toContain('Program: unreadable (QSL: scope file has no version)')
  expect(text).toMatch(new RegExp(`^  scope +unusable: ${said}`, 'm'))
  const band = await drawBand($, CLASSIC)
  await w.clock!.advance(1000)
  expect((await band.find({ key: 'scope' }))?.text).toBe('scope ▲')
})

test('a program ix-board could not load is said beside the cards of the programs it could', async ($, on) => {
  trace("FR-011-AC-10")
  const w = world(on, true)
  linear(w)
  w.program.value = programJson('ENG', { projects: [P1] })
  w.unreadable.value = [{ program: 'QSL', path: '/x/QSL.toml', error: 'scope file has no version' }]
  await started($, w)
  const said = 'program scope unreadable: QSL: scope file has no version'
  shows(await paneButtons($), new RegExp(`^▾ ${STABLE_NAME}$`))
  shows(await paneLines($), new RegExp(`^${said}$`))
  const text = await shown($)
  expect(text).toMatch(new RegExp(`^Program: ENG, scope ${STABLE}`, 'm'))
  expect(text).toContain('Program: unreadable (QSL: scope file has no version)')
  expect(text).toMatch(/^  scope +.*\(project:\S+\) +\[program\]/m)
  expect(text.split('\n')).toContain(said)
  const band = await drawBand($, CLASSIC)
  await w.clock!.advance(1000)
  const cell = await band.find({ key: 'scope' })
  expect(cell?.text).toMatch(/ ▲$/)
})

test('two programs show one card each with its own progress, the band shows the first and +1, and a pane choice shows only itself', async ($, on) => {
  trace("FR-011-AC-9", "FR-019-AC-6")
  const w = world(on, true)
  linear(w)
  w.program.value = [programJson('QSL', { projects: [P1] }), programJson('ENG', { initiatives: [I1] }, 'the alpha')]
  await started($, w)
  const buttons = await paneButtons($)
  shows(buttons, /^▾ QSL$/)
  shows(buttons, /^▾ ENG$/)
  const text = await shown($)
  expect(text).toMatch(new RegExp(`^Program: QSL, scope ${STABLE} set by draco:QSL:arch`, 'm'))
  expect(text).toMatch(new RegExp(`^Program: ENG, scope ${ALPHA} set by draco:ENG:arch.*\\(the alpha\\)$`, 'm'))
  expect(text.split('\n')).toContain('program scopes: QSL, ENG')
  // Each card has the progress of its own refs.
  // QSL reads its project; ENG its initiative, whose one project is P2.
  expect([...statusCalls(w)].sort()).toEqual([`--project ${P1}`, `--project ${P2}`])
  const band = await drawBand($, CLASSIC)
  await w.clock!.advance(1000)
  expect((await band.find({ key: 'scope' }))?.text).toMatch(/^QSL .* \+1$/)
  const file = JSON.parse(w.files.get(`${FP}/progress.json`) ?? '{}') as { scopes?: Record<string, { value: string; program: string | null }> }
  expect(file.scopes?.draco_QSL_code).toMatchObject({ value: `${STABLE},${ALPHA}`, program: 'QSL, ENG' })
  // A choice for the pane outranks every program's scope.
  choose(w, STABLE)
  const chosen = await shown($)
  expect(chosen).toMatch(/^  scope .*\[user\]/m)
  // The pane reads the choice file at its next refresh.
  await w.clock!.advance(16_000)
  hides(await paneButtons($), /^▾ ENG$/)
})

test('naming the scope shown keeps every record and initiative in progress.json, and a file that cannot be read is not rewritten', async (_$, on) => {
  trace("FR-011-AC-7")
  const w = world(on)
  const file = `${FP}/progress.json`
  const disk = { [`project:${P1}`]: { at_ms: 1, seen_ms: Date.UTC(2026, 10, 24, 11, 0), done: 1, total: 2, inProgress: 0 }, initiatives: { [`initiative:${I1}`]: { at_ms: 1, seen_ms: Date.UTC(2026, 10, 24, 11, 0), projects: [{ id: P2, name: 'Alpha work' }] } } }
  w.files.set(file, JSON.stringify(disk))
  const now = Date.UTC(2026, 10, 24, 12, 0)
  await saveShown(fake$(w) as never, 'draco_QSL_code', { value: ALPHA, source: 'program', program: 'QSL' }, now)
  const after = JSON.parse(w.files.get(file)!) as Record<string, unknown>
  expect(after[`project:${P1}`]).toEqual(disk[`project:${P1}`])
  expect(after.initiatives).toEqual(disk.initiatives)
  expect(after.scopes).toEqual({ draco_QSL_code: { value: ALPHA, source: 'program', program: 'QSL', at_ms: now, seen_ms: now } })
  // A read that fails for another reason than a missing file leaves the file as it is.
  const before = w.files.get(file)
  const writes = w.writes.length
  const locked = { ...fake$(w), fs: { ...fake$(w).fs, read: async () => { throw new Error('EACCES: permission denied') } } }
  await saveShown(locked as never, 'draco_QSL_code', { value: 'all', source: 'user', program: 'QSL' }, now + 1000)
  expect(w.files.get(file)).toBe(before)
  expect(w.writes.length).toBe(writes)
})

test('a program with no scope shows all and says no scope is set', async ($, on) => {
  trace("FR-011-AC-4")
  const w = world(on, true)
  lead(w, null)
  w.program.value = programJson('QSL', null)
  await started($, w)
  const text = await shown($)
  expect(text).toContain('Program: QSL, no scope set')
  expect(text).toMatch(/^  scope +all +\[default\]/m)
  expect(text.split('\n')).toContain('lane scopes of QSL')
})

test('a changed program scope is shown within 30 seconds', async ($, on) => {
  trace("FR-011-AC-2")
  const w = world(on, true)
  linear(w)
  w.program.value = programJson('QSL', { projects: [P1] })
  await started($, w)
  shows(await paneButtons($), new RegExp(`^▾ ${STABLE_NAME}$`))
  w.program.value = programJson('QSL', { initiatives: [I1] }, 'the alpha')
  await w.clock!.advance(31_000)
  shows(await paneButtons($), /^▾ the alpha$/)
})

test('a file in features/ is not read and changes nothing', async ($, on) => {
  trace("FR-011-AC-5")
  const w = world(on, true)
  lead(w, null)
  w.files.set(`${FP}/features/draco_QSL_code.json`, JSON.stringify({ modules: ['work'], scope: STABLE }))
  await started($, w)
  await shown($)
  expect(w.reads.filter(p => p.includes('/features/'))).toEqual([])
  expect((await shown($)).split('\n')).toContain('lane scopes of QSL')
})

test('progress.json names the scope each session shows, its source and its program', async ($, on) => {
  trace("FR-011-AC-7")
  const w = world(on, true)
  linear(w)
  w.program.value = programJson('QSL', { projects: [P1] })
  await started($, w)
  const file = () => (JSON.parse(w.files.get(`${FP}/progress.json`) ?? '{}') as { scopes?: Record<string, { value: string; source: string; program: string | null }> }).scopes?.draco_QSL_code
  expect(file()).toMatchObject({ value: STABLE, source: 'program', program: 'QSL' })
  choose(w, 'all')
  await run($, 'show')
  expect(file()).toMatchObject({ value: 'all', source: 'user', program: 'QSL' })
})

// ---------------------------------------------------------------- FR-020 the scope choice

test('/factory scope with a name stores the ref ix-board resolves and shows its name', async ($, on) => {
  trace("FR-020-AC-2", "FR-014-AC-3")
  const w = world(on, true)
  linear(w)
  resolves(w, { [STABLE_NAME]: [{ kind: 'project', id: P1, label: STABLE_NAME }] })
  await started($, w)
  const said = await run($, `scope ${STABLE_NAME}`)
  expect(said).toMatch(new RegExp(`^Scope: ${STABLE_NAME} \\(${STABLE}\\), for this pane\\.$`, 'm'))
  expect(said).toContain(`${STABLE_NAME} (${STABLE})`)
  expect(stored(w)).toEqual({ scope: STABLE })
  await w.clock!.advance(1000)
  shows(await pageLines($), new RegExp(`^your choice: ${STABLE_NAME}$`))
  shows(await workLines($), /^Scope: FSL stability.*$/)
})

test('an ambiguous name is refused with the candidates listed, and the choice is unchanged', async ($, on) => {
  trace("FR-020-AC-3")
  const w = world(on, true)
  linear(w)
  resolves(w, { [STABLE_NAME]: { error: 'ambiguous', candidates: [{ kind: 'project', id: P1, label: STABLE_NAME }, { kind: 'initiative', id: I1, label: STABLE_NAME }] } })
  await started($, w)
  const said = await run($, `scope ${STABLE_NAME}`)
  expect(said).toContain(`"${STABLE_NAME}" names more than one thing; use one of these refs. The scope is unchanged.`)
  expect(said).toContain(`  ${STABLE}  ${STABLE_NAME}`)
  expect(said).toContain(`  ${ALPHA}  ${STABLE_NAME}`)
  expect(stored(w)).toBeNull()
})

test('an unknown name is refused, and nothing is matched against the lanes', async ($, on) => {
  trace("FR-020-AC-4")
  const w = world(on, true)
  linear(w)
  resolves(w, {})
  await started($, w)
  for (const name of [LEAD, 'FSL alpha summary', 'FSL']) {
    const said = await run($, `scope ${name}`)
    expect(said).toContain(`ix-board knows nothing named "${name}". The scope is unchanged.`)
  }
  expect(stored(w)).toBeNull()
})

test('/factory scope with two inputs resolves both in one call and stores both refs in order', async ($, on) => {
  trace("FR-020-AC-5")
  const w = world(on, true)
  linear(w)
  resolves(w, { 'FSL Alpha|QSL-12': [{ kind: 'initiative', id: I1, label: 'FSL Alpha' }, { kind: 'ticket', id: 'QSL-12', label: 'a ticket' }] })
  await started($, w)
  await run($, 'scope FSL Alpha, QSL-12')
  expect(w.ran.filter(l => l.startsWith('ix-board --json scope resolve'))).toEqual(['ix-board --json scope resolve FSL Alpha QSL-12'])
  expect(stored(w)).toEqual({ scope: [ALPHA, 'ticket:QSL-12'] })
})

test('a shown project nothing names is drawn by its kind and the start of its ID', async ($, on) => {
  trace("FR-020-AC-6")
  const w = world(on, true)
  linear(w, { unnamed: true })
  choose(w, STABLE)
  await started($, w)
  shows(await paneButtons($), /^▾ project 00000000$/)
})

test('a chosen project shows ix-board’s progress over that project alone', async ($, on) => {
  trace("FR-020-AC-7")
  const w = world(on, true)
  linear(w)
  choose(w, STABLE)
  await started($, w)
  expect(statusCalls(w)).toEqual([`--project ${P1}`])
  const lines = await pageLines($)
  shows(lines, /^5\/10$/)
  hides(lines, /FSL alpha summary/)
})

test('a chosen initiative is expanded to its projects by ix-board', async ($, on) => {
  trace("FR-020-AC-8", "FR-021-AC-2")
  const w = world(on, true)
  linear(w)
  choose(w, ALPHA)
  await started($, w)
  expect(statusCalls(w)).toEqual([`--project ${P2}`])
  shows(await paneLines($), /Alpha work/)
})

test('a chosen ref that no lane reports stays applied, and no lane is read for it', async ($, on) => {
  trace("FR-020-AC-9", "FR-020-AC-11")
  const w = world(on, true)
  linear(w, { laneless: true })
  lead(w, null, 'Release train')
  choose(w, ALPHA)
  await started($, w)
  expect((await shown($)).split('\n')).toContain('your choice: FSL Alpha')
  expect(w.ran.filter(l => l.startsWith('agent-msg focuses') || l.startsWith('agent-msg work --lead'))).toEqual([])
})

// ---------------------------------------------------------------- the work reports of the lanes

test('a lead with no report is silent in own mode, and a lead whose work show fails is named with its error', async ($, on) => {
  trace("FR-018-AC-2")
  const w = world(on, true)
  w.leads.set('draco:QSL:code', null) // `agent-msg work show` prints null for a lead that has reported nothing
  w.leads.set('draco:QSL:plan', undefined) // and fails for one it cannot resolve
  await started($, w)
  const lines = await pageLines($)
  shows(lines, /^agent-msg work: draco:QSL:plan: no report$/)
  hides(lines, /draco:QSL:code:/)
  hides(lines, /null/)
})

test('a lead with no report at all draws no error', async ($, on) => {
  trace("FR-018-AC-2")
  const w = world(on, true)
  w.leads.set('draco:QSL:code', null)
  await started($, w)
  hides(await pageLines($), /^agent-msg work: /)
})

test('the banner says no lane has a scope only where no lane of the teams has one', async () => {
  trace("FR-019-AC-2", "FR-019-AC-4")
  const entry = (address: string) => ({ address, via: null }) as never
  const scope = { hosts: 'local', teams: ['QSL'], ownTeam: 'QSL', teamsSelected: false, shown: 'all', identity: 'detected' } as const
  expect(scopeBanner(scope, [entry('draco:ENG:code')])).toBe('no lane scope in QSL')
  expect(scopeBanner(scope, [entry('draco:ENG:code'), entry('DRACO:qsl:code')])).toBe('lane scopes of QSL')
})
