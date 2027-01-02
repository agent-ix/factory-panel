import type { EngineInterface, RenderInput } from 'claude-code'
import { acknowledge, act, answerText, type Command, type Projection, type Row } from './m65'

type Draft = { text: string; confirmed: boolean }
const drafts = new Map<string, Draft>()

/** Send or answer only a target bound to an authorized owner row. */
export function commandControl($: EngineInterface, e: RenderInput, projection: Projection, row: Row, notice: (message: string) => void) {
  const target = row.action
  if (target === undefined || projection.aged || projection.phase === 'Closed') return null
  const { Input, Button, Box } = $.ui.resolve(e)
  const ref = target.kind === 'message' ? target.recipient : target.escalation
  const key = `${projection.view}:${projection.revision}:${ref.owner}:${ref.id}:${ref.revision}`
  const draft = drafts.get(key) ?? { text: '', confirmed: false }
  const label = target.kind === 'message' ? 'Send' : 'Answer'
  const submit = async () => {
    if (!draft.text.trim()) return
    if (!draft.confirmed) {
      drafts.set(key, { text: draft.text, confirmed: true })
      $.ui.invalidate('ui.render')
      return
    }
    const intent: Command = target.kind === 'message' ? { ...target, text: draft.text } : { ...target, decision: draft.text }
    const result = await act($, { kind: 'command', view: projection.view, expected: projection.selection_revision, intent, intent_id: crypto.randomUUID() })
    notice(answerText(result))
    if (result.kind === 'action') drafts.delete(key)
    await acknowledge($, result)
  }
  return <Box flexDirection="row" gap={1}>
    <Input key={`${key}/text`} placeholder={target.kind === 'message' ? 'Type a message' : 'Type a decision'} value={draft.text}
      onInput={value => { drafts.set(key, { text: value, confirmed: false }); $.ui.invalidate('ui.render') }} onSubmit={submit} />
    <Button key={`${key}/submit`} label={draft.confirmed ? `Confirm ${label.toLowerCase()}` : label} onPress={submit} />
    {draft.confirmed && <Button key={`${key}/cancel`} plain label="Cancel" onPress={() => { drafts.delete(key); $.ui.invalidate('ui.render') }} />}
  </Box>
}
