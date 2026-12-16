import { atom, read, update } from 'claude-code'
import type { On } from 'claude-code'
import { age, attention, counter, groups, heldLeads, label, pollLeadList } from './leadlist'
import type { LeadRow } from '../types'
import { CARD_BG } from './shared'
import { ACCENT } from './ui/glyphs'

export const PANE_SPEC = { id: 'leads', title: 'Leads' }
const attentionOnly = atom({ plugin: 'factory-panel', key: 'leadAttention' } as const, false)
const folds = atom({ plugin: 'factory-panel', key: 'leadFolds' } as const, [] as string[])
const toggle = (list: string[], key: string) => list.includes(key) ? list.filter(k => k !== key) : [...list, key]
const sessions: Record<string, string> = { ACTIVE: '●', IDLE: '○', OFFLINE: '×' }
const marks: Record<string, string> = { DONE: '✓', CANCELED: '×', BLOCKED: '!', READY: '○', PENDING: '·', ACTIVE: '▶' }
const clip = (s: string, limit: number) => s.length > limit ? s.slice(0, limit - 1) + '…' : s

// Implements: FR-033-AC-1, FR-033-AC-2, FR-033-AC-3, FR-033-AC-4
export function registerLeadView(on: On): void {
  on('ui.render', { component: 'Pane', requestId: 'leads' }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const now = await $.clock.now()
    const [{ lists, alerts: notes }, only, folded] = await Promise.all([
      heldLeads($, now), read($, attentionOnly), read($, folds),
    ])
    const width = Math.max(24, e.props.bodyColumns ?? 60)
    const narrow = width < 46
    const total = lists.flatMap(list => list.leads)
    const alerts = total.filter(attention).length
    if (e.props.placement === 'widget') return <Text>{lists.length
      ? lists.map(l => l.program).join(', ') + ' · ' + alerts + ' to check' + (notes.length || lists.some(l => l.stale || !l.evidence_complete) ? ' · ⚠' : '')
      : notes.join(' · ')}</Text>
    const flip = (key: string) => void update($, folds, keys => toggle(keys, key))
    const controls = (
      <Box flexDirection="row" flexShrink={0} gap={1}>
        <Button key="attention" plain hotkey="a" label={only ? 'all' : (narrow ? '!' : 'attention ') + alerts} onPress={() => void update($, attentionOnly, v => !v)} />
        <Button key="refresh" plain hotkey="r" label="↻" onPress={() => void pollLeadList($, true)} />
      </Box>
    )
    const countWidth = total.reduce((max, row) => Math.max(max, counter(row.tickets).length), 3)
    const nameWidth = Math.max(6, Math.min(20, Math.floor(width / 3), width - countWidth - 15))
    const lead = (program: string, row: LeadRow) => {
      const key = 'lane-' + program + '-' + row.lane
      const expanded = folded.includes(key)
      const diagnostics = key + '-diagnostics'
      const verbose = folded.includes(diagnostics)
      const name = row.lane.split(':').slice(2).join(':')
      const what = label(['ACTIVE', 'IDLE'].includes(row.responsibility) ? row.role : row.responsibility)
      const activity = ['BUILD', 'CHILD'].includes(row.execution) ? label(row.execution) + ' · ' + what : what
      const flag = !attention(row) ? '' : row.attention !== 'UNKNOWN' ? '!' : sessions[row.session] ? '?' : ''
      const warning = row.attention === 'OVERDUE' || row.attention === 'BLOCKED' ? 'error' : 'warning'
      const gaps = [...new Set([...(row.gaps ?? []), ...(row.reason && attention(row) ? [row.reason] : [])])]
      return (
        <Box key={key} flexDirection="column">
          <Box flexDirection="row" gap={1} alignItems="center">
            <Box width={2} flexShrink={0} flexDirection="row">
              <Text color={row.session === 'ACTIVE' ? 'success' : row.session === 'IDLE' ? 'subtle' : 'warning'}>{sessions[row.session] ?? '?'}</Text>
              {flag && <Text color={warning}>{flag}</Text>}
            </Box>
            <Box width={nameWidth} flexShrink={0}>
              <Button key={key + '-toggle'} plain label={(expanded ? '▾ ' : '▸ ') + clip(name, nameWidth - 2)} onPress={() => flip(key)} />
            </Box>
            <Box width={countWidth} flexShrink={0} justifyContent="flex-end" flexDirection="row">
              <Text tabular>{counter(row.tickets)}</Text>
            </Box>
            {width >= 30 && <Box flexGrow={1}><Text wrap="truncate-end">{activity}</Text></Box>}
            <Box flexShrink={0} flexGrow={width < 30 ? 1 : 0} flexDirection="row" justifyContent="flex-end">
              <Text size="caption" dimColor tabular>{age(row.state_since_ms, now)}</Text>
            </Box>
          </Box>
          {expanded && (
            <Box flexDirection="column" paddingLeft={3}>
              {width < 30 && <Text>{activity}</Text>}
              {verbose ? gaps.map((gap, i) => <Text key={'gap-' + i} color={warning}>{gap}</Text>)
                : gaps.length > 0 && <Text color={warning} wrap="truncate-end">{gaps[0]}{gaps.length > 1 ? ' +' + (gaps.length - 1) : ''}</Text>}
              {row.tickets.map((t, i) => {
                const focus = row.next === t.id ? 'next' : row.primary === t.id ? 'primary' : ''
                const pulls = t.prs.map(pr => '#' + pr.number + ' ' + label(pr.state))
                const badge = pulls.length ? pulls[0] + (pulls.length > 1 ? ' +' + (pulls.length - 1) : '') : ''
                const id = [marks[t.status] ?? '?', t.id, focus].filter(Boolean).join(' ')
                const heading = <Text color={t.status === 'BLOCKED' ? 'warning' : focus ? ACCENT : undefined}>{id}</Text>
                if (verbose) return (
                  <Box key={'detail-' + i} flexDirection="column">
                    {heading}
                    <Text>{t.title}</Text>
                    <Text dimColor>{[t.state, label(t.responsibility), ...pulls].join(' · ')}</Text>
                    {t.review && <Text>{t.review}</Text>}
                  </Box>
                )
                const compact = width - id.length - badge.length - (t.review?.length ?? 0) < 18
                return (
                  <Box key={key + '-ticket-' + i} flexDirection="column">
                    <Box flexDirection="row" gap={1}>
                      {heading}
                      <Box flexGrow={1}><Text wrap="truncate-end">{t.title}</Text></Box>
                      {!compact && t.review && <Text>{t.review}</Text>}
                      {!compact && badge && <Text dimColor>{badge}</Text>}
                    </Box>
                    {compact && (badge || t.review) && <Text dimColor wrap="truncate-end">{[badge, t.review].filter(Boolean).join(' · ')}</Text>}
                  </Box>
                )
              })}
              <Box flexDirection={narrow ? 'column' : 'row'} gap={narrow ? 0 : 1}>
                <Button key={diagnostics} plain label={verbose ? '▾ diagnostics' : '▸ diagnostics'} onPress={() => flip(diagnostics)} />
                {row.progress_at_ms != null && <Text dimColor wrap="truncate-end">last {row.progress_source ?? 'commit'} {age(row.progress_at_ms, now)}</Text>}
              </Box>
              {verbose && (
                <Box flexDirection="column" paddingLeft={1}>
                  <Text weight="semibold">{row.lane} · {label(row.role)}</Text>
                  <Text>{label(row.session)} · {label(row.execution)} · {label(row.attention)} · {label(row.assignment)} · {row.occupied ?? '—'}/{row.slots ?? '—'} slots</Text>
                  {row.reason && !gaps.includes(row.reason) && <Text>{row.reason}</Text>}
                  {row.workers.map((worker, i) => <Text key={'worker-' + i}>Worker · {worker}</Text>)}
                  {row.history.map((event, i) => <Text key={'event-' + i} dimColor>Recovery · {event}</Text>)}
                </Box>
              )}
            </Box>
          )}
        </Box>
      )
    }
    return (
      <Box flexDirection="column">
        {!lists.length && controls}
        {notes.map((note, i) => <Text key={'note-' + i} color="warning">{note}</Text>)}
        {lists.map((list, index) => {
          const hosts = groups(list.leads, only)
          return (
            <Box key={list.program} flexDirection="column">
              <Box flexDirection="row" gap={1}>
                <Text weight="semibold" color={ACCENT}>{list.program}</Text>
                {(list.stale || !list.evidence_complete) && <Text color="warning">{list.stale ? 'stale' : 'partial'}</Text>}
                <Box flexGrow={1}><Text size="caption" dimColor>{age(list.observed_ms, now)}</Text></Box>
                {index === 0 && controls}
              </Box>
              {!hosts.length && <Text dimColor>{only ? 'No attention flags in this sample' : 'No matching leads'}</Text>}
              {hosts.map((group, hostIndex) => {
                const key = 'host-' + list.program + '-' + group.host
                const closed = folded.includes(key)
                return (
                  <Box key={key} flexDirection="column" marginTop={hostIndex === 0 ? 0 : 1} paddingX={1} backgroundColor={CARD_BG}>
                    <Box flexDirection="row" justifyContent="space-between">
                      <Button key={key + '-toggle'} plain label={(closed ? '▸ ' : '▾ ') + group.host.toUpperCase() + ' · ' + group.count} onPress={() => flip(key)} />
                      <Text size="caption" color={group.alerts ? 'warning' : 'subtle'}>{group.capacity}{!narrow && ' slots'}{group.alerts > 0 && (narrow ? ' !' + group.alerts : ' · ' + group.alerts + ' to check')}</Text>
                    </Box>
                    {!closed && group.shown.map(row => lead(list.program, row))}
                  </Box>
                )
              })}
            </Box>
          )
        })}
      </Box>
    )
  })
}
