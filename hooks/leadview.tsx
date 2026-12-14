import { atom, read, update } from 'claude-code'
import type { On } from 'claude-code'
import { age, attention, groups, heldLeads, label, pollLeadList, strip } from './leadlist'
import type { LeadRow } from '../types'
import { CARD_BG } from './shared'
import { ACCENT } from './ui/glyphs'

export const PANE_SPEC = { id: 'leads', title: 'Leads' }
const attentionOnly = atom({ plugin: 'factory-panel', key: 'leadAttention' } as const, false)
const folds = atom({ plugin: 'factory-panel', key: 'leadFolds' } as const, [] as string[])
const toggle = (list: string[], key: string) => list.includes(key) ? list.filter(k => k !== key) : [...list, key]
const tone = (row: LeadRow) => row.attention === 'OVERDUE' || row.attention === 'BLOCKED' ? 'error'
  : attention(row) ? 'warning' : row.session === 'ACTIVE' ? 'success' : 'subtle'

// Implements: FR-033-AC-2, FR-033-AC-3, FR-033-AC-4
export function registerLeadView(on: On): void {
  on('ui.render', { component: 'Pane', requestId: 'leads' }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const now = await $.clock.now()
    const [{ lists, notes }, only, folded] = await Promise.all([
      heldLeads($, now), read($, attentionOnly), read($, folds),
    ])
    const width = Math.max(24, e.props.bodyColumns ?? 60)
    const narrow = width < 55
    const total = lists.flatMap(list => list.leads)
    const alerts = total.filter(attention).length
    if (e.props.placement === 'widget') return <Text>{lists.length ? total.length + ' leads · ' + alerts + ' to check' + (notes.length ? ' · ⚠' : '') : notes.join(' · ')}</Text>
    const flip = (key: string) => void update($, folds, keys => toggle(keys, key))
    const lead = (program: string, row: LeadRow) => {
      const key = 'lane-' + program + '-' + row.lane
      const expanded = folded.includes(key)
      const name = row.lane.split(':').slice(2).join(':')
      const duration = age(row.state_since_ms, now)
      const what = label(row.responsibility)
      const activity = ['BUILD', 'CHILD'].includes(row.execution) ? label(row.execution) + ' · ' + what : what
      const mark = attention(row) ? row.attention === 'UNKNOWN' ? '?' : '!' : row.session === 'ACTIVE' ? '●' : '○'
      return (
        <Box key={key} flexDirection="column" paddingLeft={1}>
          <Box flexDirection="row" gap={1} alignItems="center">
            <Text color={tone(row)}>{mark}</Text>
            <Box width={narrow ? Math.max(9, width - 19) : Math.min(21, Math.floor(width / 3))}>
              <Button key={key + '-toggle'} plain label={(expanded ? '▾ ' : '▸ ') + name} onPress={() => flip(key)} />
            </Box>
            <Box width={7}><Text size="caption" color={tone(row)}>{row.session}</Text></Box>
            {!narrow && <Box flexGrow={1}><Text wrap="truncate-end">{activity}</Text></Box>}
            <Text size="caption" dimColor tabular>{duration}</Text>
          </Box>
          {narrow && <Text>{activity}</Text>}
          {row.tickets.length > 0
            ? <Text dimColor size="caption" tabular>{strip(row.tickets, width - 4)}</Text>
            : <Text dimColor size="caption">{label(row.assignment)}</Text>}
          {expanded && (
            <Box flexDirection="column" paddingLeft={1}>
              <Text weight="semibold">{row.lane} · {label(row.role)}</Text>
              <Text color={tone(row)}>{label(row.attention)} · {what}</Text>
              <Text>{label(row.assignment)} · {label(row.execution)} · {row.occupied ?? '—'}/{row.slots ?? '—'} slots</Text>
              <Text dimColor>In state {duration} · last {row.progress_source ?? 'commit'} {age(row.progress_at_ms, now)}</Text>
              {row.primary && <Text>Primary · {row.primary}</Text>}
              {row.next && <Text>Next · {row.next}</Text>}
              {row.reason && <Text>{row.reason}</Text>}
              {row.gaps?.map((gap, i) => <Text key={'gap-' + i} color="warning">Gap · {gap}</Text>)}
              {row.tickets.map((t, i) => (
                <Box key={key + '-ticket-' + i} flexDirection="column">
                  <Text weight="semibold">{t.id} · {t.title}</Text>
                  <Text dimColor>{t.state} · {label(t.responsibility)}</Text>
                  {t.prs.map((pr, j) => <Text key={'pr-' + j}>#{pr.number} · {label(pr.state)} · {pr.url}</Text>)}
                  {t.review && <Text>Review · {t.review}</Text>}
                </Box>
              ))}
              {row.workers.map((worker, i) => <Text key={'worker-' + i}>Worker · {worker}</Text>)}
              {row.history.map((event, i) => <Text key={'event-' + i} dimColor>Recovery · {event}</Text>)}
            </Box>
          )}
        </Box>
      )
    }
    return (
      <Box flexDirection="column" gap={1}>
        <Box flexDirection="row" justifyContent="space-between">
          <Text weight="semibold" size="heading">Leads</Text>
          <Button key="attention" plain hotkey="a" label={only ? 'a all leads' : 'a attention ' + alerts} onPress={() => void update($, attentionOnly, v => !v)} />
          <Button key="refresh" plain hotkey="r" label="↻" onPress={() => void pollLeadList($, true)} />
        </Box>
        {notes.map((note, i) => <Text key={'note-' + i} color="warning">{note}</Text>)}
        {lists.map(list => {
          const hosts = groups(list.leads, only)
          return (
            <Box key={list.program} flexDirection="column" gap={1}>
              <Box flexDirection="row" justifyContent="space-between">
                <Text weight="semibold" color={ACCENT}>{list.program} · {list.leads.length} leads</Text>
                <Text size="caption" dimColor>sample {age(list.observed_ms, now)}</Text>
              </Box>
              {!hosts.length && <Text dimColor>{only ? 'No attention flags in this sample' : 'No matching leads'}</Text>}
              {hosts.map(group => {
                const key = 'host-' + list.program + '-' + group.host
                const closed = folded.includes(key)
                return (
                  <Box key={key} flexDirection="column" padding={1} backgroundColor={CARD_BG}>
                    <Box flexDirection={narrow ? 'column' : 'row'} justifyContent="space-between">
                      <Button key={key + '-toggle'} plain label={(closed ? '▸ ' : '▾ ') + group.host.toUpperCase() + ' · ' + group.count} onPress={() => flip(key)} />
                      <Text size="caption" color={group.alerts ? 'warning' : 'subtle'}>{group.capacity} slots · {group.alerts} to check</Text>
                    </Box>
                    {!closed && group.shown.map(row => lead(list.program, row))}
                  </Box>
                )
              })}
            </Box>
          )
        })}
        <Text dimColor size="caption">Age in state · ! attention · ? unknown · r refresh</Text>
      </Box>
    )
  })
}
