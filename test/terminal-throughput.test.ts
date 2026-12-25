import { describe, expect, it, vi } from 'vitest'
import { nativePanelState } from '../src/panel-core.js'

const row = {
  id: 'terminal-a', status: 'running', exitCode: null, cols: 100, rows: 28,
  preset: 'claude', cwd: 'C:\\work', pid: 4100, startedAt: '2026-12-25T00:00:00.000Z', sessionId: 'session-a',
}
const bytes = (text: string) => Buffer.from(text, 'utf8').toString('base64')

async function attached() {
  let onItem!: (item: unknown) => boolean
  const transport = {
    list: vi.fn(async (): Promise<any[]> => []), launch: vi.fn(async () => ({ sessionId: 'session-a', terminal: { ...row } })),
    input: vi.fn(async () => undefined), resize: vi.fn(async () => undefined), close: vi.fn(async () => ({ exitCode: 0 })),
    stream: vi.fn((_request: unknown, listener: typeof onItem) => { onItem = listener; return vi.fn() }),
  }
  const panel = nativePanelState({ transport, sessionId: 'session-a' })
  await panel.launch('claude')
  expect(onItem({ type: 'ready', id: 'terminal-a', snapshotBytes: 0 })).toBe(false)
  return { panel, onItem }
}

describe('terminal output routing for high-frequency bytes', () => {
  it('notifies the emulator pull subscriber synchronously without publishing React snapshots per chunk', async () => {
    const { panel, onItem } = await attached()
    const react = vi.fn()
    const output = vi.fn()
    panel.subscribe(react)
    const offOutput = panel.subscribeOutput(output)
    try {
      const before = panel.getSnapshot()
      const chunks = ['\x1b[32m', 'chunk-1', '\x1b[0m', '\r\n', '中文']
      for (const text of chunks) expect(onItem({ type: 'chunk', id: 'terminal-a', b64: bytes(text) })).toBe(false)
      expect(output).toHaveBeenCalledTimes(chunks.length)
      expect(react).not.toHaveBeenCalled()
      const joined = chunks.join('')
      expect(panel.getSnapshot()).not.toBe(before)
      expect(panel.getSnapshot()).toMatchObject({ phase: 'running', text: joined, outputRevision: before.outputRevision + chunks.length })
      expect(panel.readOutput(before.renderEpoch, 0)).toMatchObject({ text: joined, end: joined.length })

      expect(onItem({ type: 'exit', id: 'terminal-a', exitCode: 0 })).toBe(true)
      expect(react).toHaveBeenCalledTimes(1)
      expect(panel.getSnapshot()).toMatchObject({ phase: 'exited', exitCode: 0, text: joined })
      expect(panel.readOutput(before.renderEpoch, null)).toMatchObject({ text: joined })
      expect(output).toHaveBeenCalledTimes(chunks.length)
    } finally {
      offOutput()
      panel.dispose()
    }
  })

  it('keeps ordinary snapshot subscribers updated when no direct output consumer is attached', async () => {
    const { panel, onItem } = await attached()
    const regular = vi.fn()
    const offRegular = panel.subscribe(regular)
    try {
      const before = panel.getSnapshot().outputRevision
      onItem({ type: 'chunk', id: 'terminal-a', b64: bytes('legacy-subscriber') })
      expect(regular).toHaveBeenCalledTimes(1)
      expect(panel.getSnapshot()).toMatchObject({ text: 'legacy-subscriber', outputRevision: before + 1 })
    } finally {
      offRegular()
      panel.dispose()
    }
  })

  it('detaches direct output consumers individually and on dispose', async () => {
    const { panel, onItem } = await attached()
    const output = vi.fn()
    const offOutput = panel.subscribeOutput(output)
    onItem({ type: 'chunk', id: 'terminal-a', b64: bytes('first') })
    expect(output).toHaveBeenCalledTimes(1)
    offOutput()
    onItem({ type: 'chunk', id: 'terminal-a', b64: bytes('second') })
    expect(output).toHaveBeenCalledTimes(1)
    expect(panel.getSnapshot().text).toBe('firstsecond')

    const later = vi.fn()
    panel.subscribeOutput(later)
    panel.dispose()
    onItem({ type: 'chunk', id: 'terminal-a', b64: bytes('after-dispose') })
    expect(later).not.toHaveBeenCalled()
    expect(typeof panel.subscribeOutput(output)).toBe('function')
  })
})
