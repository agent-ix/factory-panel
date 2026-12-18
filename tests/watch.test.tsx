import { expect } from 'claude-code/testing'
import { test } from './loud'
import type { TestBody } from 'claude-code/testing'
import { trace } from './trace'

import { board, onScreen, paneLines, shows, started } from './scope-kit'
import { pageOf } from './scope-kit'
import { FP, FULLSCREEN, pid, programJson, world } from './world'
import type { World } from './world'

// Tests for watching a program from a session that is not a placed lead, and for the desktop and
// outside-herdr wiring (FR-034).

const P1 = pid(1)
const KEY = 'default'
const run = async ($: Parameters<TestBody>[0], args: string): Promise<string> => ((await $.command.run({ command: 'factory', args } as never)) as { text: string }).text
const stored = (w: World) => JSON.parse(w.files.get(`${FP}/choices/${KEY}.json`) ?? 'null') as { program?: string } | null

/** A session with no relay address, and two programs that ix-board lists without `--mine`. */
function outside(w: World, over: { onlyOne?: boolean } = {}): void {
  w.whoami.value = undefined
  w.program.value = undefined
  w.allPrograms.value = over.onlyOne === true ? [programJson('QSL', { projects: [P1] }, 'QSL release train')] : [programJson('QSL', { projects: [P1] }, 'QSL release train'), programJson('ENG', { tickets: ['ENG-1'] })]
  board(w, { combined: () => pageOf('Release train', 5, 10) })
}
const asked = (w: World) => w.ran.filter(l => l.startsWith('ix-board --json program list'))

for (const surface of ['terminal', 'desktop'] as const) {
  test(`a watched program shows its scope on the ${surface} Scope pane with no lane address`, async ($, on) => {
    trace('FR-034-AC-1')
    const w = world(on, true)
    outside(w)
    w.files.set(`${FP}/choices/${KEY}.json`, JSON.stringify({ program: 'QSL' }))
    await started($, w)
    shows(await paneLines($, surface), /Release train/)
    expect(asked(w).every(l => !l.endsWith('--mine'))).toBe(true)
    expect(asked(w).length).toBeGreaterThan(0)
  })
}

test('a watched program that is not listed is an error, never the scope all', async ($, on) => {
  trace('FR-034-AC-1')
  const w = world(on, true)
  outside(w)
  w.files.set(`${FP}/choices/${KEY}.json`, JSON.stringify({ program: 'GONE' }))
  await started($, w)
  const text = await run($, 'show')
  expect(text).toContain('no program named GONE')
  expect(text).toContain('watching GONE')
})

test('/factory watch stores a named program, picks the only one, and off clears it', async ($, on) => {
  trace('FR-034-AC-2')
  const w = world(on, true)
  outside(w)
  await started($, w)
  const one = await run($, 'watch QSL')
  expect(one).toMatch(/^Watching QSL: .+\(1 project\)\. \/factory watch off stops\.$/)
  expect(one.split('\n')).toHaveLength(1)
  expect(stored(w)?.program).toBe('QSL')
  expect(await run($, 'watch qsl')).toMatch(/^Watching QSL: /)
  const several = await run($, 'watch')
  expect(several).toMatch(/Several programs exist.*QSL, ENG/)
  expect(await run($, 'watch off')).toBe('Stopped watching QSL.')
  expect(stored(w)?.program).toBeUndefined()
  const unknown = await run($, 'watch NOPE')
  expect(unknown).toMatch(/NOPE is not a program.*QSL, ENG/)
  expect(stored(w)?.program).toBeUndefined()

  outside(w, { onlyOne: true })
  const picked = await run($, 'watch')
  expect(picked).toMatch(/^Watching QSL: /)
  expect(picked.split('\n')).toHaveLength(1)
  expect(stored(w)?.program).toBe('QSL')
})

test('a watched program shows its own teams and all hosts where none were chosen', async ($, on) => {
  trace('FR-034-AC-3')
  const w = world(on, true)
  outside(w)
  w.files.set(`${FP}/choices/${KEY}.json`, JSON.stringify({ program: 'QSL' }))
  await started($, w)
  const text = await run($, 'show')
  expect(text).toMatch(/hosts +all/)
  expect(text).toMatch(/teams +QSL/)
  w.files.set(`${FP}/choices/${KEY}.json`, JSON.stringify({ program: 'QSL', teams: ['ENG'], hosts: 'local' }))
  const chosen = await run($, 'show')
  expect(chosen).toMatch(/hosts +local/)
  expect(chosen).toMatch(/teams +ENG/)
})

test('a non-interactive session reads and opens its panes when a docking surface attaches', async ($, on) => {
  trace('FR-034-AC-4')
  const w = world(on, true)
  outside(w)
  w.files.set(`${FP}/choices/${KEY}.json`, JSON.stringify({ program: 'QSL' }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: false })
  expect(w.opens).toEqual([])
  expect(w.ran).not.toContain('agent-msg whoami')
  await $.session.attach({ surface: 'desktop', clientId: 'desktop:default', viewport: FULLSCREEN })
  await w.clock!.advance(1000)
  expect(w.opens.map(o => o.id)).toEqual(['factory', 'scope', 'work', 'leads', 'escalations', 'relay', 'team'])
  expect(w.ran).toContain('agent-msg whoami')
  await onScreen($)
  await w.clock!.advance(1000)
  shows(await paneLines($), /Release train/)
  expect(asked(w).length).toBeGreaterThan(0)
})

test('a session with no surface attached reads and opens nothing', async ($, on) => {
  trace('FR-034-AC-4')
  const w = world(on, true)
  outside(w)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: false })
  await w.clock!.advance(60_000)
  expect(w.opens).toEqual([])
  expect(asked(w)).toEqual([])
  expect(w.ran.filter(l => l.startsWith('agent-msg whoami'))).toEqual([])
})

test('a watch stored in the shared default file is not inherited by a keyed lane session', async ($, on) => {
  trace('FR-034-AC-2')
  const w = world(on, true)
  outside(w)
  w.whoami.value = 'draco:QSL:code  (location)  model unknown'
  w.program.value = programJson('QSL', { projects: [P1] }, 'QSL release train')
  w.files.set(`${FP}/choices/default.json`, JSON.stringify({ program: 'ENG' }))
  await started($, w)
  const text = await run($, 'show')
  expect(text).not.toContain('watching')
  expect(text).toMatch(/hosts +local/)
  expect(asked(w).every(l => l.endsWith('--mine'))).toBe(true)
})

for (const viewport of [{ columns: 100, rows: 30, isFullscreen: false }, { columns: 100, rows: 30 }]) {
  test(`a desktop attach opens the panes when it reports isFullscreen ${String(viewport.isFullscreen)}`, async ($, on) => {
    trace('FR-034-AC-4')
    const w = world(on, true)
    outside(w)
    await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: false })
    await $.session.attach({ surface: 'desktop', clientId: 'desktop:default', viewport })
    expect(w.opens.map(o => o.id)).toEqual(['factory', 'scope', 'work', 'leads', 'escalations', 'relay', 'team'])
  })
}

test('a terminal attach that is not fullscreen opens no pane', async ($, on) => {
  trace('FR-034-AC-4')
  const w = world(on, true)
  outside(w)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.session.attach({ surface: 'terminal', clientId: 'terminal:default', viewport: { columns: 100, rows: 30, isFullscreen: false } })
  expect(w.opens).toEqual([])
})

test('/factory gives the docked answer where only the desktop draws', async ($, on) => {
  trace('FR-034-AC-4')
  const w = world(on, true)
  outside(w)
  w.surfaces.value = ['desktop']
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: false })
  expect(await run($, '')).toMatch(/is focused at the right\./)
  // A reload starts the session again with the desktop still attached and no new attach.
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: false })
  expect(await run($, '')).toMatch(/is focused at the right\./)
})

test('/factory gives the classic answer on a terminal that is not fullscreen, with or without a desktop joined', async ($, on) => {
  trace('FR-034-AC-4')
  const w = world(on, true)
  outside(w)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  w.surfaces.value = ['terminal']
  expect(await run($, '')).toMatch(/Type another cell's number to switch/)
  w.surfaces.value = ['terminal', 'desktop']
  expect(await run($, '')).toMatch(/Type another cell's number to switch/)
})
