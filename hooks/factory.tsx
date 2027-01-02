import type { EngineInterface, On, RenderInput } from 'claude-code'

import { acknowledge, act, answerText, projectionText, reasonText, type Projection, type Row } from './m65'
import { refresh } from './router'
import { visibleProjection } from './visible'
import { isViewId, VIEW_SPECS } from './views'
import { commandControl } from './relay'

const text = new Map<string, string>()

function notice($: EngineInterface, id: string, message: string): void {
  text.set(id, message)
  $.ui.invalidate('ui.render')
}

function valueRow($: EngineInterface, e: RenderInput, projection: Projection, row: Row, key: string, age: number | null) {
  const { Box, Text } = $.ui.resolve(e)
  return (
    <Box key={key} flexDirection="column">
      <Box flexDirection="row" gap={1}>
        <Text weight="semibold">{row.label}</Text>
        <Text>{row.value}</Text>
        <Text dimColor>{age === null ? 'age unknown' : `${Math.floor(age / 1000)}s old`}</Text>
      </Box>
      {row.detail !== null && <Text dimColor>{row.detail}</Text>}
      {commandControl($, e, projection, row, message => notice($, projection.view, message))}
    </Box>
  )
}

/** Draw the owner projection in the existing terminal, desktop and widget placements. */
export function registerPanes(on: On): void {
  on('ui.render', { component: 'Pane' }, async ($, e, next) => {
    if (!isViewId(e.requestId)) return next(e)
    const id = e.requestId
    const answer = await visibleProjection($, e, id)
    const { Box, Text, Button } = $.ui.resolve(e)
    const projection = answer?.kind === 'projection' ? answer.projection : null
    const title = VIEW_SPECS[id].title
    const status = answer === null ? 'View is off screen.' : answerText(answer)
    const recolor = projection?.aged || projection?.reason ? 'warning' : 'subtle'
    if (e.props.placement === 'widget') return <Text color={recolor}>{title} · {status}</Text>
    return (
      <Box flexDirection="column">
        <Box flexDirection="row" gap={1}>
          <Text weight="semibold">{title}</Text>
          <Button key="refresh" plain label="Refresh" hotkey="r" onPress={async () => {
            notice($, projection?.view ?? id, await refresh($, id))
          }} />
          {projection !== null && projection.phase !== 'Closed' && <Button key="close-view" plain label="Close view" onPress={async () => {
            const result = await act($, { kind: 'close', view: projection.view, expected: projection.selection_revision, intent_id: crypto.randomUUID() })
            notice($, projection.view, answerText(result))
            if (result.kind === 'action' && result.action.disposition.status === 'applied' && result.action.disposition.operation === 'close_view') await $.ui.close({ id })
            await acknowledge($, result)
          }} />}
        </Box>
        <Text color={recolor}>{projection === null ? status : projectionText(projection)}</Text>
        {projection?.slices.map((slice, index) => (
          <Box key={`${slice.key.id}:${index}`} flexDirection="column">
            {slice.gap !== null && <Text color="warning">{slice.key.id} · {reasonText(slice.gap)}</Text>}
            {slice.rows.map((row, item) => valueRow($, e, projection, row, `${index}/${item}`, slice.age_ms))}
          </Box>
        ))}
        {text.get(projection?.view ?? id) && <Text size="caption">{text.get(projection?.view ?? id)}</Text>}
        {e.props.placement === 'inline' && <Text dimColor size="caption">r refresh · Esc dismiss</Text>}
      </Box>
    )
  })
}
