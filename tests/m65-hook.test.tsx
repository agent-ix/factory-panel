import type { EngineInterface } from 'claude-code'
import { expect } from 'claude-code/testing'
import { test } from './loud'
import { trace } from './trace'

import { answerText, openLogical, projectionText, rpc } from '../hooks/m65'
import { herdrOnView, tmuxOnView } from '../hooks/onview'
import type { Answer, Call, Projection } from '../hooks/m65'

type Envelope = { version: number; request_id: string; input: Call }
type Reply = (input: Call) => Answer

function client(reply: Reply) {
  const calls: Call[] = []
  const requests: Envelope[] = []
  const value = {
    env: { get: async (name: string) => name === 'HOME' ? '/home/test' : undefined },
    session: { id: async () => 'session-1' },
    process: {
      run: async (argv: readonly string[], init?: { stdin?: string }) => {
        expect(argv).toEqual(['/home/test/.local/bin/factory-panel', 'request'])
        const request = JSON.parse(init?.stdin ?? '') as Envelope
        requests.push(request)
        calls.push(request.input)
        return {
          exitCode: 0,
          stdout: JSON.stringify({ version: 1, request_id: request.request_id, answer: reply(request.input) }),
          stderr: '',
          isStdoutTruncated: false,
          isStderrTruncated: false,
        }
      },
    },
    store: { get: async () => undefined, set: async () => undefined, delete: async () => undefined },
    ui: { invalidate: () => undefined },
  } as unknown as EngineInterface
  return { value, calls, requests }
}

const unselected = (view = 'view-1'): Projection => ({
  view,
  kind: 'scope',
  revision: 1,
  selection_revision: 0,
  phase: 'Unselected',
  selected: null,
  reason: null,
  current_empty: false,
  aged: false,
  slices: [],
})

test('M65 IPC sends one versioned request to the installed absolute endpoint', async () => {
  trace('FR-1620-AC-1')
  const { value, calls, requests } = client(() => ({ kind: 'projection', projection: unselected() }))
  const answer = await rpc(value, { call: 'locate', view_kind: 'scope', slot: 'session-1' })
  expect(answer).toEqual({ kind: 'projection', projection: unselected() })
  expect(calls).toEqual([{ call: 'locate', view_kind: 'scope', slot: 'session-1' }])
  expect(requests[0]?.version).toBe(1)
  expect(requests[0]?.request_id).toMatch(/^[0-9a-f-]{36}$/)
})

test('opening a logical view reserves once, reads back, and acknowledges its original action', async () => {
  trace('FR-1620-AC-1', 'FR-1620-AC-7')
  let projectionReads = 0
  const { value, calls } = client(input => {
    if (input.call === 'locate') {
      projectionReads += 1
      return { kind: 'projection', projection: projectionReads === 1 ? null : unselected() }
    }
    if (input.call === 'prepare') {
      return {
        kind: 'action',
        action: {
          id: 'action-1',
          action: input.action,
          disposition: { status: 'prepared' },
          effect_status: null,
        },
      }
    }
    if (input.call === 'apply') {
      return {
        kind: 'action',
        action: {
          id: input.action_id,
          action: input.action,
          disposition: { status: 'applied', view: 'view-1', operation: 'open_view', effect: null, reason: null },
          effect_status: null,
        },
      }
    }
    return { kind: 'acknowledged' }
  })
  const answer = await openLogical(value, 'scope')
  expect(answer).toEqual({ kind: 'projection', projection: unselected() })
  expect(calls.map(call => call.call)).toEqual(['locate', 'prepare', 'apply', 'locate', 'acknowledge'])
  const prepare = calls[1]
  expect(prepare?.call).toBe('prepare')
  if (prepare?.call === 'prepare' && prepare.action.kind === 'open') {
    expect(prepare.action.open_id).toMatch(/^[0-9a-f-]{36}$/)
  } else {
    throw new Error('logical open did not prepare an M65 open action')
  }
})

test('operator text reports typed refusals and does not invent a current empty reading', () => {
  trace('FR-1620-AC-4', 'FR-1620-AC-6')
  expect(answerText({ kind: 'error', code: 'transport' })).toMatch(/service unavailable/)
  expect(projectionText(unselected())).toBe('Unselected')
  const empty = { ...unselected(), phase: 'NoData' as const, current_empty: true }
  expect(projectionText(empty)).toBe('No data (verified)')
})

test('the on-view helpers fail open when placement evidence is absent and reject a known hidden pane', () => {
  trace('FR-027-AC-20', 'FR-027-AC-22')
  const hidden = JSON.stringify({ result: { snapshot: {
    focused_tab_id: 'tab-2',
    panes: [{ pane_id: 'pane-1', tab_id: 'tab-1', agent_session: { value: 'session-1' } }],
    layouts: [{ tab_id: 'tab-1', zoomed: false, focused_pane_id: 'pane-1' }],
  } } })
  expect(herdrOnView('not json', 'session-1')).toBe(true)
  expect(herdrOnView(hidden, 'session-1')).toBe(false)
  expect(tmuxOnView('0 0 1 []\n')).toBe(false)
  expect(tmuxOnView('not tmux data')).toBe(true)
})
