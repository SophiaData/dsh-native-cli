/** Recover native CLI previews that DSH's official sidebar hides as blank, non-current Sessions. */
import React from 'react'
import { presets } from './panel-core.js'
import { nativePresetOfSession } from './native-preset.js'
import { mainViewSessionId } from './session-cli-mode.js'

const h = React.createElement
const EMPTY = Object.freeze([])
const EMPTY_ARCHIVED = Object.freeze([])
const noopSubscribe = () => () => {}
const emptyInventory = () => ({ rows: EMPTY })
const statusText = { running: '运行中', exited: '已退出', cleaning: '清理中' }
const panelId = 'dsh-native-cli-session-finder'
let installed = false

/**
 * Pure selection over the public Sessions snapshot. DSH's workspace tree keeps
 * only the current blank Session visible; the list itself still holds every
 * non-archived native-cli preview. Never synthesize a DSH turn or change the
 * Session's blank/title state: this preview's transcript belongs to the CLI.
 */
export function hiddenNativeSessions(sessions, archivedIds = EMPTY_ARCHIVED) {
  if (!sessions || !Array.isArray(sessions.ids) || !sessions.byId) return []
  const current = mainViewSessionId(sessions)
  const archived = new Set(Array.isArray(archivedIds) ? archivedIds : [])
  const rows = []
  for (const sessionId of sessions.ids) {
    if (typeof sessionId !== 'string' || sessionId === current || archived.has(sessionId)) continue
    const summary = sessions.byId[sessionId]
    if (!summary || summary.blank !== true) continue
    if (summary.origin === 'subagent' || summary.origin === 'side') continue
    const preset = nativePresetOfSession(sessions, sessionId)
    if (preset === null) continue
    rows.push({
      sessionId, preset,
      cwd: typeof summary.cwd === 'string' ? summary.cwd : '',
      updatedAt: Number.isFinite(summary.updatedAt) ? summary.updatedAt : 0,
    })
  }
  return rows
}

export function nativeSessionLabel(row) {
  const cli = presets.find(item => item.id === row?.preset)?.name ?? String(row?.preset ?? '')
  return `${cli} · 原生终端`
}

/** Short local folder/date label only; never reads or displays CLI transcript content. */
export function nativeSessionMeta(row, now = Date.now()) {
  const parts = []
  if (typeof row?.cwd === 'string' && row.cwd) {
    const folder = row.cwd.replace(/[\\/]+$/, '').split(/[\\/]/).pop()
    if (folder) parts.push(folder)
  }
  const at = Number(row?.updatedAt)
  if (Number.isFinite(at) && at > 0) {
    const d = new Date(at), n = new Date(now), p = value => String(value).padStart(2, '0')
    const time = `${p(d.getHours())}:${p(d.getMinutes())}`
    parts.push(d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate()
      ? time : `${p(d.getMonth() + 1)}-${p(d.getDate())} ${time}`)
  }
  return parts.join(' · ')
}

/**
 * The sidebar footer is a shared lane: this package is not its only occupant.
 * Measure the actual host row before asking for a labelled seat, matching the
 * documented footer capacity rule (112px of label per seat, 4px between seats,
 * 16px inset; at most two labelled seats). Otherwise keep a compact icon seat.
 */
function measureFooterLane(entry, view) {
  if (!entry || typeof view?.getComputedStyle !== 'function') return null
  let node = entry
  while (node && node.parentElement) {
    const row = node.parentElement
    const style = view.getComputedStyle(row)
    if (style.display === 'contents') { node = row; continue }
    if (style.display !== 'flex' && style.display !== 'inline-flex') {
      if (row.children.length === 1) { node = row; continue }
      return null
    }
    const facts = {
      row, lane: String(style.flexDirection ?? '').startsWith('row'), wrapped: style.flexWrap !== 'nowrap',
      count: 1, rowWidth: Number(row.clientWidth) || 0,
    }
    if (!facts.lane) return facts
    const collect = container => {
      for (const child of Array.from(container.children ?? [])) {
        const childStyle = view.getComputedStyle(child)
        if (childStyle.display === 'contents') { collect(child); continue }
        if (child === node || child.contains?.(entry)) continue
        const rect = typeof child.getBoundingClientRect === 'function' ? child.getBoundingClientRect() : null
        if (childStyle.position !== 'fixed' && childStyle.position !== 'absolute'
          && rect && rect.width > 0 && rect.height > 0) facts.count += 1
      }
    }
    collect(row)
    return facts
  }
  return null
}

export function nativeFooterForm(facts, wide) {
  if (!wide) return 'icon'
  if (!facts || !facts.lane || facts.wrapped) return 'label'
  if (facts.count > 2) return 'icon'
  return facts.rowWidth >= facts.count * 112 + (facts.count - 1) * 4 + 16 ? 'label' : 'icon'
}

const css = `
.dsh-ncsf { position: relative; flex: none; display: block; box-sizing: border-box; width: 36px; min-width: 36px; height: 36px; margin: 4px 2px; }
.dsh-ncsf[data-form='label'] { flex: 0 1 auto; width: fit-content; min-width: 36px; max-width: 100%; height: 42px; }
.dsh-ncsf-trigger { box-sizing: border-box; display: flex; align-items: center; justify-content: center; gap: 0; width: 36px; height: 36px; margin: 0; padding: 0; border: 0; border-radius: var(--dsw-radius-md, 12px); background: transparent; color: var(--dsw-alias-label-primary, #111827); font: inherit; font-size: 14px; line-height: 22px; text-align: start; cursor: pointer; overflow: visible; }
.dsh-ncsf[data-form='label'] .dsh-ncsf-trigger { width: auto; max-width: 100%; min-width: 36px; height: 42px; justify-content: flex-start; gap: var(--dsh-sidebar-label-gap, 6px); padding: 0 calc(var(--dsh-sidebar-row-padding, 12px) - var(--dsh-sidebar-paint-inset, 3px)); border-inline: var(--dsh-sidebar-paint-inset, 3px) solid transparent; background-clip: padding-box; overflow: hidden; }
.dsh-ncsf-trigger:hover, .dsh-ncsf-trigger[aria-expanded='true'] { background: var(--dsw-alias-interactive-bg-hover, rgba(15, 23, 42, .06)); }
.dsh-ncsf-trigger:focus-visible, .dsh-ncsf-open:focus-visible { outline: 2px solid var(--dsw-alias-label-secondary, #5b6575); outline-offset: -2px; }
.dsh-ncsf-icon { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 18px; height: 18px; }
.dsh-ncsf[data-form='label'] .dsh-ncsf-icon { width: 16px; height: 16px; }
.dsh-ncsf-label { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-ncsf-count { flex: none; color: var(--dsw-alias-label-tertiary, #87909e); font-size: 12px; line-height: 16px; font-variant-numeric: tabular-nums; }
.dsh-ncsf[data-form='icon'] .dsh-ncsf-count { position: absolute; top: -4px; right: -4px; min-width: 15px; height: 15px; padding: 0 3px; border-radius: 8px; background: var(--dsw-alias-button-elevated-fill, #fff); box-sizing: border-box; font-size: 10px; line-height: 15px; text-align: center; pointer-events: none; }
.dsh-ncsf-panel { position: fixed; isolation: isolate; z-index: 30; width: 336px; max-width: calc(100vw - 24px); max-height: 60vh; overflow-y: auto; padding: 8px; box-sizing: border-box; border: 1px solid var(--dsw-alias-border-l1, transparent); border-radius: 12px; background: var(--dsw-specific-menu, var(--dsw-alias-bg-layer-1, #fff)); color: var(--dsw-alias-label-primary, #111827); box-shadow: var(--dsw-elevation-prominent, 0 8px 28px rgba(0, 0, 0, .18)); font-family: inherit; font-size: 13px; }
.dsh-ncsf-title { margin: 6px 8px 2px; font-size: 14px; font-weight: 500; line-height: 20px; }
.dsh-ncsf-note { margin: 0 8px 6px; color: var(--dsw-alias-label-tertiary, #87909e); font-size: 11.5px; line-height: 17px; white-space: normal; }
.dsh-ncsf-list { display: flex; flex-direction: column; gap: 2px; margin: 0; padding: 0; list-style: none; }
.dsh-ncsf-open { display: flex; align-items: center; gap: 9px; width: 100%; padding: 8px; border: 0; border-radius: 8px; background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.dsh-ncsf-open:hover { background: var(--dsw-alias-interactive-bg-hover, rgba(15, 23, 42, .06)); }
.dsh-ncsf-text { display: flex; flex-direction: column; flex: 1; min-width: 0; gap: 1px; }
.dsh-ncsf-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; font-weight: 500; line-height: 18px; }
.dsh-ncsf-meta { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dsw-alias-label-tertiary, #87909e); font-size: 11.5px; line-height: 16px; }
.dsh-ncsf-state { flex: none; color: var(--dsw-alias-label-tertiary, #87909e); font-size: 11px; line-height: 16px; }
.dsh-ncsf-error { margin: 6px 8px 4px; color: var(--dsw-alias-state-error-primary, #b42318); font-size: 12px; line-height: 18px; white-space: normal; }
`

export function installNativeSessionFinderStyle() {
  if (installed || typeof document === 'undefined') return
  if (!document.getElementById('dsh-native-cli-session-finder-style')) {
    const style = document.createElement('style')
    style.id = 'dsh-native-cli-session-finder-style'
    style.textContent = css
    document.head.appendChild(style)
  }
  installed = true
}

function TerminalIcon({ size = 16 }) {
  return h('svg', { width: size, height: size, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor',
    strokeWidth: 1.35, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, 'data-native-cli-finder-icon': true },
    h('rect', { x: 1.8, y: 2.5, width: 12.4, height: 11, rx: 2 }),
    h('path', { d: 'M4.4 6 6.6 8 4.4 10M8 10h3.4' }))
}

/**
 * Registered only in DSH's public `sidebar.footer.action` slot. When no hidden
 * native Session exists it renders nothing. Each result navigates only to its
 * exact Session through DSH's own `uiWorkspace.openSession`; the existing preset
 * driver then attaches the Host-owned terminal (or starts none until wanted).
 */
export function NativeSessionFinder({ wide = true, sessions, inventory, workspaces, openSession }) {
  React.useEffect(() => { installNativeSessionFinderStyle() }, [])
  const list = sessions.list
  const subscribeSessions = React.useCallback(listener => list.subscribe(listener), [list])
  const getSessions = React.useCallback(() => list.getSnapshot(), [list])
  const sessionSnapshot = React.useSyncExternalStore(subscribeSessions, getSessions)
  const subscribeInventory = React.useCallback(listener => inventory?.subscribe?.(listener) ?? (() => {}), [inventory])
  const getInventory = React.useCallback(() => inventory?.getSnapshot?.() ?? emptyInventory(), [inventory])
  const inventorySnapshot = React.useSyncExternalStore(subscribeInventory, getInventory)
  const workspaceList = workspaces?.list
  const subscribeArchived = React.useCallback(listener => workspaceList?.subscribe?.(listener) ?? (() => {}), [workspaceList])
  const getArchived = React.useCallback(() => workspaceList?.getSnapshot?.()?.archivedSessionIds ?? EMPTY_ARCHIVED, [workspaceList])
  const archivedIds = React.useSyncExternalStore(subscribeArchived, getArchived)
  const hasArchiveSource = typeof workspaceList?.getSnapshot === 'function' && typeof workspaceList.subscribe === 'function'
  const hidden = React.useMemo(() => hasArchiveSource ? hiddenNativeSessions(sessionSnapshot, archivedIds) : [],
    [hasArchiveSource, sessionSnapshot, archivedIds])
  const [open, setOpen] = React.useState(false)
  const [anchor, setAnchor] = React.useState(undefined)
  const [error, setError] = React.useState('')
  // Start compact: a wide labelled row is admitted only after the shared
  // footer lane is measured in a layout effect before paint.
  const [form, setForm] = React.useState('icon')
  const rootRef = React.useRef(null)
  const triggerRef = React.useRef(null)
  const panelRef = React.useRef(null)
  const [viewport, setViewport] = React.useState(() => ({
    width: typeof window === 'undefined' ? 0 : window.innerWidth,
    height: typeof window === 'undefined' ? 0 : window.innerHeight,
  }))

  React.useEffect(() => {
    if (typeof window === 'undefined') return
    const resized = () => setViewport({ width: window.innerWidth, height: window.innerHeight })
    window.addEventListener('resize', resized)
    return () => window.removeEventListener('resize', resized)
  }, [])
  React.useLayoutEffect(() => {
    if (typeof window === 'undefined') return
    const facts = measureFooterLane(rootRef.current, window)
    const sync = () => {
      const next = nativeFooterForm(measureFooterLane(rootRef.current, window), wide)
      setForm(previous => previous === next ? previous : next)
    }
    sync()
    const row = facts?.row ?? null
    let resizeObserver
    let mutationObserver
    if (typeof globalThis.ResizeObserver === 'function' && rootRef.current) {
      resizeObserver = new globalThis.ResizeObserver(sync)
      resizeObserver.observe(rootRef.current)
      if (row) resizeObserver.observe(row)
    }
    if (typeof globalThis.MutationObserver === 'function' && row) {
      mutationObserver = new globalThis.MutationObserver(sync)
      mutationObserver.observe(row, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class', 'hidden'] })
    }
    window.addEventListener('resize', sync)
    return () => {
      window.removeEventListener('resize', sync)
      resizeObserver?.disconnect()
      mutationObserver?.disconnect()
    }
  }, [wide, hidden.length])
  React.useLayoutEffect(() => {
    if (!open) return
    const rect = rootRef.current?.getBoundingClientRect?.()
    if (rect) setAnchor({ left: Math.max(8, rect.left), bottom: viewport.height - rect.top + 8 })
  }, [open, viewport])
  React.useEffect(() => {
    if (!open || !anchor) return
    panelRef.current?.querySelector?.('button[data-native-cli-session-id]')?.focus?.()
  }, [open, anchor])
  React.useEffect(() => {
    if (hidden.length === 0) setOpen(false)
  }, [hidden.length])
  React.useEffect(() => {
    if (!open) return
    const outside = event => {
      if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false)
    }
    const escape = event => {
      if (event.key !== 'Escape') return
      setOpen(false)
      triggerRef.current?.focus?.()
    }
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('keydown', escape)
    try { void Promise.resolve(inventory?.refresh?.()).catch(() => {}) } catch { /* display never depends on the inventory refresh */ }
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('keydown', escape)
    }
  }, [open, inventory])
  if (hidden.length === 0) return null

  const choose = row => {
    try {
      openSession(row.sessionId)
      setError('')
      setOpen(false)
    } catch (failure) {
      setError(`未能打开该原生终端会话：${failure instanceof Error ? failure.message : String(failure)}`)
    }
  }
  const terminals = Array.isArray(inventorySnapshot?.rows) ? inventorySnapshot.rows : EMPTY
  const labelForm = form === 'label'
  return h('div', { ref: rootRef, className: 'dsh-ncsf', 'data-native-cli-session-finder': true,
    'data-wide': wide ? 'true' : 'false', 'data-form': form },
  open && anchor && h('section', { ref: panelRef, className: 'dsh-ncsf-panel', id: panelId, role: 'dialog', 'aria-label': '原生终端会话',
    'data-native-cli-finder-panel': true, style: { left: `${anchor.left}px`, bottom: `${anchor.bottom}px` } },
  h('div', { className: 'dsh-ncsf-title' }, '原生终端会话'),
  h('p', { className: 'dsh-ncsf-note' }, '重开会回到该会话；终端已结束时，会重新启动本机 CLI。CLI 自己的历史仍由各 CLI 自己管理。'),
  error && h('p', { className: 'dsh-ncsf-error', role: 'alert', 'data-native-cli-finder-error': true }, error),
  h('ul', { className: 'dsh-ncsf-list' }, hidden.map(row => {
    const terminal = terminals.find(item => item?.sessionId === row.sessionId)
    const state = statusText[terminal?.status]
    return h('li', { key: row.sessionId }, h('button', { type: 'button', className: 'dsh-ncsf-open',
      'data-native-cli-session-id': row.sessionId, 'aria-label': `重新打开 ${nativeSessionLabel(row)}，${nativeSessionMeta(row)}`,
      onClick: () => choose(row) },
    h('span', { className: 'dsh-ncsf-icon' }, h(TerminalIcon, { size: 16 })),
    h('span', { className: 'dsh-ncsf-text' },
      h('span', { className: 'dsh-ncsf-name' }, nativeSessionLabel(row)),
      h('span', { className: 'dsh-ncsf-meta' }, nativeSessionMeta(row))),
    state && h('span', { className: 'dsh-ncsf-state', 'data-native-cli-session-state': terminal.status }, state)))
  }))),
  h('button', { ref: triggerRef, type: 'button', className: 'dsh-ncsf-trigger', 'data-native-cli-finder-trigger': true,
    'aria-expanded': open, 'aria-controls': panelId,
    ...(labelForm ? {} : { title: '原生终端会话 · 点击找回' }),
    'aria-label': `原生终端会话，${hidden.length} 个待找回`, onClick: () => { setError(''); setOpen(value => !value) } },
  h('span', { className: 'dsh-ncsf-icon' }, h(TerminalIcon, { size: labelForm ? 16 : 18 })),
  labelForm && h('span', { className: 'dsh-ncsf-label' }, '原生终端会话'),
  h('span', { className: 'dsh-ncsf-count', 'aria-hidden': true }, String(hidden.length))))
}
