// @vitest-environment jsdom
import React from 'react'
import { createRoot } from 'react-dom/client'
import { act } from 'react-dom/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  hiddenNativeSessions, nativeFooterForm, nativeSessionLabel, nativeSessionMeta, NativeSessionFinder,
} from '../src/native-session-finder.js'

vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
const roots: Array<ReturnType<typeof createRoot>> = []
afterEach(async () => {
  for (const root of roots.splice(0)) await act(async () => root.unmount())
  document.body.innerHTML = ''
})

function observable<T>(initial: T) {
  let value = initial
  const listeners = new Set<() => void>()
  return {
    getSnapshot: () => value,
    subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } },
    set(next: T) { value = next; for (const listener of [...listeners]) listener() },
  }
}

const updatedAt = new Date(2026, 11, 25, 14, 4).getTime()
function sessionState(current: string, rows: Record<string, any>) {
  const ids = Object.keys(rows)
  return {
    ids,
    byId: Object.fromEntries(ids.map(id => [id, {
      id, displayTitle: id, blank: false, updatedAt,
      retainedBy: id === current ? { mainView: 1 } : {},
      projectionValues: { agentPreset: 'standard' },
      ...rows[id],
    }])),
  }
}
const hiddenClaude = { blank: true, cwd: 'E:\\work\\project-a', projectionValues: { agentPreset: 'native-cli-claude' } }
const hiddenCodex = { blank: true, cwd: 'E:\\dev-day', projectionValues: { agentPreset: 'native-cli-codex' } }

describe('hidden native terminal sessions', () => {
  it('lists only blank, non-current, non-archived native preview sessions in list order', () => {
    const state = sessionState('session-current-native', {
      'session-main': {},
      'session-claude': hiddenClaude,
      'session-standard': { blank: true },
      'session-codex': hiddenCodex,
      'session-generic-claude': { blank: true, projectionValues: { agentPreset: 'claude' } },
      'session-nonblank-native': { blank: false, projectionValues: { agentPreset: 'native-cli-agy' } },
      'session-archived-native': { blank: true, projectionValues: { agentPreset: 'native-cli-agy' } },
      'session-current-native': { blank: true, projectionValues: { agentPreset: 'native-cli-agy' } },
      'session-child': { blank: true, origin: 'subagent', projectionValues: { agentPreset: 'native-cli-agy' } },
    })
    expect(hiddenNativeSessions(state, ['session-archived-native'])).toEqual([
      { sessionId: 'session-claude', preset: 'claude', cwd: 'E:\\work\\project-a', updatedAt },
      { sessionId: 'session-codex', preset: 'codex', cwd: 'E:\\dev-day', updatedAt },
    ])
    expect(hiddenNativeSessions(state, ['session-claude', 'session-codex', 'session-archived-native'])).toEqual([])
    expect(hiddenNativeSessions(undefined as any)).toEqual([])
  })

  it('labels rows by CLI and folder/time without exposing transcript text', () => {
    expect(nativeSessionLabel({ preset: 'claude' })).toBe('Claude · 原生终端')
    expect(nativeSessionLabel({ preset: 'codex' })).toBe('Codex · 原生终端')
    expect(nativeSessionMeta({ preset: 'claude', cwd: 'E:\\work\\project-a', updatedAt }, updatedAt + 60_000))
      .toBe('project-a · 14:04')
    const previousDay = new Date(2026, 11, 24, 9, 5).getTime()
    expect(nativeSessionMeta({ preset: 'claude', cwd: '/home/work/project-b/', updatedAt: previousDay }, updatedAt))
      .toBe('project-b · 12-24 09:05')
  })

  it('uses a labelled footer seat only when the shared row has room for every label', () => {
    expect(nativeFooterForm(null, true)).toBe('label')
    expect(nativeFooterForm(null, false)).toBe('icon')
    expect(nativeFooterForm({ lane: false, wrapped: false, count: 3, rowWidth: 248 }, true)).toBe('label')
    expect(nativeFooterForm({ lane: true, wrapped: true, count: 3, rowWidth: 248 }, true)).toBe('label')
    expect(nativeFooterForm({ lane: true, wrapped: false, count: 1, rowWidth: 248 }, true)).toBe('label')
    expect(nativeFooterForm({ lane: true, wrapped: false, count: 2, rowWidth: 248 }, true)).toBe('label')
    expect(nativeFooterForm({ lane: true, wrapped: false, count: 2, rowWidth: 243 }, true)).toBe('icon')
    expect(nativeFooterForm({ lane: true, wrapped: false, count: 3, rowWidth: 360 }, true)).toBe('icon')
    expect(nativeFooterForm({ lane: true, wrapped: false, count: 1, rowWidth: 248 }, false)).toBe('icon')
  })
})

async function mountFinder(overrides: Record<string, unknown> = {}, rows: any[] = []) {
  const sessions = observable(sessionState('session-main', {
    'session-main': {}, 'session-claude': hiddenClaude, 'session-codex': hiddenCodex,
  }))
  const inventoryStore = observable({ rows, loaded: true, loading: false, error: null, revision: 1 })
  const refresh = vi.fn(async () => true)
  const inventory = { ...inventoryStore, refresh }
  const workspaces = { list: observable({ archivedSessionIds: [] as string[] }) }
  const openSession = vi.fn()
  const props = { wide: true, sessions: { list: sessions }, inventory, workspaces, openSession, ...overrides }
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  roots.push(root)
  await act(async () => { root.render(React.createElement(NativeSessionFinder, props)) })
  return {
    container, sessions, inventoryStore, inventory, workspaces, openSession, refresh,
    async render(next: Record<string, unknown> = {}) {
      await act(async () => { root.render(React.createElement(NativeSessionFinder, { ...props, ...next })) })
    },
  }
}

describe('official sidebar footer native session finder', () => {
  it('does not treat archived candidates as recoverable without the archive authority', async () => {
    const { container } = await mountFinder({ workspaces: undefined })
    expect(container.querySelector('[data-native-cli-session-finder]')).toBeNull()
  })

  it('renders nothing while every native preview is current, nonblank, or archived', async () => {
    const { container, sessions, workspaces } = await mountFinder()
    await act(async () => {
      sessions.set(sessionState('session-main', { 'session-main': {}, 'session-other': { blank: false, projectionValues: { agentPreset: 'native-cli-agy' } } }))
    })
    expect(container.querySelector('[data-native-cli-session-finder]')).toBeNull()
    await act(async () => {
      sessions.set(sessionState('session-main', { 'session-main': {}, 'session-claude': hiddenClaude }))
    })
    expect(container.querySelectorAll('[data-native-cli-finder-trigger]')).toHaveLength(1)
    await act(async () => { workspaces.list.set({ archivedSessionIds: ['session-claude'] }) })
    expect(container.querySelector('[data-native-cli-session-finder]')).toBeNull()
  })

  it('opens a list of hidden native sessions, shows live status, and reopens the exact Session', async () => {
    const { container, openSession, refresh } = await mountFinder({}, [{ sessionId: 'session-claude', status: 'running' }])
    const trigger = container.querySelector('[data-native-cli-finder-trigger]') as HTMLButtonElement
    expect(trigger.getAttribute('aria-label')).toBe('原生终端会话，2 个待找回')
    expect(trigger.textContent).toContain('原生终端会话')
    expect(container.querySelector('[data-native-cli-session-finder]')?.getAttribute('data-form')).toBe('label')
    expect(container.querySelector('[data-native-cli-finder-panel]')).toBeNull()
    expect(refresh).not.toHaveBeenCalled()
    await act(async () => { trigger.click(); await Promise.resolve() })
    const panel = container.querySelector('[data-native-cli-finder-panel]')!
    expect(panel.getAttribute('role')).toBe('dialog')
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(panel.textContent).toContain('CLI 自己的历史仍由各 CLI 自己管理')
    const rows = [...panel.querySelectorAll('button[data-native-cli-session-id]')] as HTMLButtonElement[]
    expect(rows).toHaveLength(2)
    expect(rows[0].getAttribute('data-native-cli-session-id')).toBe('session-claude')
    expect(rows[0].textContent).toContain('Claude · 原生终端')
    expect(rows[0].textContent).toContain('project-a')
    expect(rows[0].textContent).toContain('运行中')
    expect(rows[0].querySelector('[data-native-cli-session-state]')?.getAttribute('data-native-cli-session-state')).toBe('running')
    expect(rows[1].textContent).toContain('Codex · 原生终端')
    expect(rows[1].querySelector('[data-native-cli-session-state]')).toBeNull()
    await act(async () => { rows[0].click() })
    expect(openSession).toHaveBeenCalledTimes(1)
    expect(openSession).toHaveBeenCalledWith('session-claude')
    expect(container.querySelector('[data-native-cli-finder-panel]')).toBeNull()
  })

  it('uses the compact rail trigger and dismisses with Escape, outside pointer, or a successful reopen', async () => {
    const { container, openSession, refresh } = await mountFinder({ wide: false })
    const trigger = container.querySelector('[data-native-cli-finder-trigger]') as HTMLButtonElement
    expect(container.querySelector('[data-native-cli-session-finder]')?.getAttribute('data-wide')).toBe('false')
    expect(container.querySelector('[data-native-cli-session-finder]')?.getAttribute('data-form')).toBe('icon')
    expect(container.querySelector('.dsh-ncsf-label')).toBeNull()
    expect(trigger.getAttribute('title')).toContain('点击找回')
    await act(async () => { trigger.click(); await Promise.resolve() })
    expect(container.querySelector('[data-native-cli-finder-panel]')).not.toBeNull()
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    expect(container.querySelector('[data-native-cli-finder-panel]')).toBeNull()
    expect(document.activeElement).toBe(trigger)
    await act(async () => { trigger.click(); await Promise.resolve() })
    expect(container.querySelector('[data-native-cli-finder-panel]')).not.toBeNull()
    await act(async () => { document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })) })
    expect(container.querySelector('[data-native-cli-finder-panel]')).toBeNull()
    await act(async () => { trigger.click(); await Promise.resolve() })
    const row = container.querySelector('[data-native-cli-session-id="session-claude"]') as HTMLButtonElement
    await act(async () => { row.click() })
    expect(openSession).toHaveBeenCalledWith('session-claude')
    expect(container.querySelector('[data-native-cli-finder-panel]')).toBeNull()
    expect(refresh).toHaveBeenCalledTimes(3)
  })

  it('keeps the list open with an actionable error when official navigation refuses', async () => {
    const openSession = vi.fn(() => { throw new Error('会话已归档') })
    const { container } = await mountFinder({ openSession })
    await act(async () => {
      ;(container.querySelector('[data-native-cli-finder-trigger]') as HTMLButtonElement).click()
      await Promise.resolve()
    })
    await act(async () => {
      ;(container.querySelector('[data-native-cli-session-id="session-claude"]') as HTMLButtonElement).click()
    })
    expect(openSession).toHaveBeenCalledWith('session-claude')
    expect(container.querySelector('[data-native-cli-finder-panel]')).not.toBeNull()
    expect(container.querySelector('[data-native-cli-finder-error]')?.textContent).toContain('会话已归档')
  })
})
