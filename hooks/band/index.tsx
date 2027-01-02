import type { EngineInterface, RenderElement, RenderInput } from 'claude-code'
import { answerText } from '../m65'
import { modules } from '../selection'
import { showView, VIEW_SPECS } from '../views'
import { visibleProjection } from '../visible'
import type { Options } from '../shared'
import { panes } from './modules'

export async function renderBand($: EngineInterface, e: RenderInput, options: Options): Promise<RenderElement | null> {
  const visible = await visibleProjection($, e, 'band')
  if (visible === null) return null
  const projection = visible.kind === 'projection' ? visible.projection : null
  const cells = await modules($)
  if (options.inlineView === 'status') {
    $.ui.status(answerText(visible))
    return null
  }
  const { Box, Text, Button } = $.ui.resolve(e)
  return <Box flexDirection="column">
    <Box flexDirection="row" gap={2}>
      {cells.map((cell, index) => {
        const row = projection?.slices.find(slice => slice.key.id === cell)?.rows[0]
        const pane = panes[cell]
        return <Button key={cell} plain hotkey={String((index + 1) % 10)} label={row === undefined ? VIEW_SPECS[pane].title : `${row.value} ${row.label}`}
          onPress={() => void showView($, options, pane, false)} />
      })}
    </Box>
    <Text dimColor>{answerText(visible)}</Text>
  </Box>
}
