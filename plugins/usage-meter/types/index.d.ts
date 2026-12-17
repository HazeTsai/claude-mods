export type Meter = { percent: number | null; resetsAt: string | null }
export type Usage = {
  context: Meter
  contextTokens: number | null
  contextWindow: number | null
  session: Meter
  weekly: Meter
}

declare module 'claude-code' {
  interface PluginState {
    'usage-meter': { usage: Shaped<Usage | null> }
  }
}
