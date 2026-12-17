import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, SessionContextUsage, SessionRateLimit } from 'claude-code'

import type { Meter, Usage } from '../types'

const PANE = 'usage-meter'
const TITLE = '用量'
const usage = atom({ plugin: 'usage-meter', key: 'usage' } as const, null, {
  shape: 'usage-1',
})

function meterOf(limits: SessionRateLimit[], kind: string): Meter {
  const hit = limits.find(one => one.kind === kind)
  if (!hit) return { percent: null, resetsAt: null }
  return { percent: hit.percentUsed, resetsAt: hit.resetsAt ?? null }
}

// The app's context meter measures against the compaction window
// (e.g. 400k when autocompact is set near 400k), not the model's full 1M.
function toUsage(context: SessionContextUsage, limits: SessionRateLimit[], windowTokens: number | null): Usage {
  const win = windowTokens ?? context.window
  const tokens = context.tokens ?? null
  const percent = tokens === null || !win ? (context.percent ?? null) : Math.round((tokens / win) * 100)
  return {
    context: { percent, resetsAt: null },
    contextTokens: tokens,
    contextWindow: win,
    session: meterOf(limits, 'five_hour'),
    weekly: meterOf(limits, 'seven_day'),
  }
}

function pct(m: Meter): string {
  return m.percent === null ? '--' : Math.round(m.percent) + '%'
}

function kTokens(n: number | null): string {
  if (n === null) return '?'
  if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M'
  return Math.round(n / 1000) + 'k'
}

function untilText(resetsAt: string | null, now: number): string {
  if (!resetsAt) return ''
  const at = Date.parse(resetsAt)
  if (isNaN(at)) return ''
  const mins = Math.max(0, Math.round((at - now) / 60000))
  const days = Math.floor(mins / 1440)
  const hours = Math.floor((mins % 1440) / 60)
  const rest = mins % 60
  if (days > 0) return days + ' 天 ' + hours + ' 小時後重置'
  if (hours > 0) return hours + ' 小時 ' + rest + ' 分後重置'
  return rest + ' 分後重置'
}

function levelColor(percent: number | null): 'success' | 'warning' | 'error' {
  const p = percent ?? 0
  if (p >= 90) return 'error'
  if (p >= 70) return 'warning'
  return 'success'
}

function statusText(u: Usage): string {
  return 'ctx ' + pct(u.context) + ' · 5h ' + pct(u.session) + ' · wk ' + pct(u.weekly)
}

async function compactWindow($: EngineInterface): Promise<number | null> {
  try {
    const full = await $.session.usage({ breakdown: 'summary' })
    return full.context.breakdown?.rawMaxTokens ?? null
  } catch {
    return null
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'usage-meter',
      description: '開啟用量面板（context / 5 小時 / 每週）',
    })
    const now = await $.session.usage()
    const u = toUsage(now.context, now.rateLimits, await compactWindow($))
    await update($, usage, () => u)
    $.ui.status(statusText(u))
    void $.ui.open({ id: PANE, title: TITLE })
    return next(e)
  })

  on('command.run', { command: 'usage-meter' }, async $ => {
    await $.ui.open({ id: PANE, title: TITLE })
    const u = await read($, usage)
    return { text: u ? statusText(u) : '還沒有用量資料，送出一則訊息後就會出現。' }
  })

  on('session.measure', async ($, e, next) => {
    const u = toUsage(e.context, e.rateLimits, await compactWindow($))
    await update($, usage, () => u)
    $.ui.status(statusText(u))
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const u = await read($, usage)
    if (e.props.hasSurvey || !u) {
      return next(e)
    }
    const { Box, Text } = $.ui.resolve(e)
    const isTerminal = e.surface === 'terminal'
    const track = isTerminal ? 'userMessageBackground' : 'promptBorder'
    const barHeight = isTerminal ? 1 : 0.3

    const bandBar = isTerminal ? 1 : 0.2
    const mini = (label: string, m: Meter) => {
      const width = Math.max(0, Math.min(100, Math.round(m.percent ?? 0)))
      return (
        <Box flexGrow={1} gap="xs" alignItems="center">
          <Text size="caption" dimColor>{label}</Text>
          <Text size="caption" tabular color={levelColor(m.percent)}>{pct(m)}</Text>
          <Box flexGrow={1} height={bandBar} backgroundColor={track}>
            <Box width={width + '%'} height={bandBar} backgroundColor={levelColor(m.percent)} />
          </Box>
        </Box>
      )
    }

    return (
      <Box gap="sm">
        {mini('ctx', u.context)}
        {mini('5h', u.session)}
        {mini('wk', u.weekly)}
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text } = $.ui.resolve(e)
    const u = await read($, usage)
    const now = await $.clock.now()
    const isTerminal = e.surface === 'terminal'
    const track = isTerminal ? 'userMessageBackground' : 'promptBorder'
    const barHeight = isTerminal ? 1 : 0.3

    if (!u) {
      return <Text dimColor>還沒有用量資料，送出一則訊息後就會出現。</Text>
    }

    const row = (label: string, m: Meter, detail: string) => {
      const width = Math.max(0, Math.min(100, Math.round(m.percent ?? 0)))
      return (
        <Box flexDirection="column" gap="xs">
          <Box justifyContent="space-between">
            <Text bold>{label}</Text>
            <Text color={levelColor(m.percent)}>{pct(m)}</Text>
          </Box>
          <Box width="100%" height={barHeight} backgroundColor={track}>
            <Box width={width + '%'} height={barHeight} backgroundColor={levelColor(m.percent)} />
          </Box>
          {detail !== '' && <Text dimColor>{detail}</Text>}
        </Box>
      )
    }

    return (
      <Box flexDirection="column" gap="md">
        {row('Context', u.context, kTokens(u.contextTokens) + ' / ' + kTokens(u.contextWindow) + ' tokens')}
        {row('Session（5 小時）', u.session, u.session.percent === null ? '尚無資料（需訂閱方案）' : untilText(u.session.resetsAt, now))}
        {row('每週', u.weekly, u.weekly.percent === null ? '尚無資料（需訂閱方案）' : untilText(u.weekly.resetsAt, now))}
      </Box>
    )
  })
}
