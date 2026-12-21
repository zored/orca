// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { publishBots } from '@/lib/bot-catalog-snapshot'
import { useAppStore } from '@/store'
import { makeFolderWorkspace } from '@/store/folder-workspaces/folder-workspace.test-fixture'
import { makeTestBot } from '../../../../shared/bots/bot.test-fixture'
import { resolveWindowShortcutAction } from '../../../../shared/keybindings/window-shortcut-policy'
import { resolveZoomShortcutDirection } from '../../../../shared/keybindings/zoom-shortcut-direction'
import { useBotsKeyboardCyclePublication } from './bots-keyboard-cycle-publication'
import { jumpToBotIndexFromShortcut } from './bot-digit-shortcut'

afterEach(() => {
  cleanup()
  publishBots([])
  useAppStore.setState(useAppStore.getInitialState(), true)
})

function commandDigit(key: string): void {
  const action = resolveWindowShortcutAction({ key, code: `Digit${key}`, meta: true }, 'darwin', {
    'workspace.selectByIndex': ['Mod+1'],
    'zoom.reset': ['Mod+0']
  })
  if (action?.type !== 'jumpToBotIndex') {
    throw new Error(`Expected a bot shortcut, got ${action?.type}`)
  }
  act(() => jumpToBotIndexFromShortcut(action.index))
}

it('selects bots in sidebar order from a project, skipping groups and keeping a missing slot inert', () => {
  const rows = ['z', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'a'].map((id) => ({
    kind: 'bot' as const,
    id: `local/${id}`,
    bot: makeTestBot({ id, name: id, folderWorkspaceId: id }),
    home: makeFolderWorkspace({ id, folderPath: `/tmp/${id}` })
  }))
  publishBots(rows.map(({ bot }) => bot).toReversed())
  useAppStore.setState({
    activeView: 'terminal',
    activeWorktreeId: 'repo::project',
    collapsedGroups: new Set(),
    folderWorkspaces: rows.map(({ home }) => home)
  })
  for (const { home } of rows) {
    useAppStore.getState().createUnifiedTab(`folder:${home.id}`, 'agent-session', {
      entityId: `side-${home.id}`,
      label: 'Side',
      activate: true
    })
  }
  commandDigit('1')
  expect(useAppStore.getState().activeWorktreeId).toBe('folder:a')
  useAppStore.setState({ activeWorktreeId: 'repo::project' })
  const sidebar = renderHook(
    (count: number) =>
      useBotsKeyboardCyclePublication(
        {
          entries: [{ kind: 'group', id: 'group' }, ...rows.slice(0, count)],
          listRef: { current: null },
          listShown: false,
          onOpenBot: () => {}
        },
        [],
        false
      ),
    { initialProps: 10 }
  )
  commandDigit('1')
  expect(useAppStore.getState().activeWorktreeId).toBe('folder:z')
  expect(useAppStore.getState().getActiveTab('folder:z')?.entityId).toBe('side-z')
  act(() => useAppStore.setState({ activeWorktreeId: 'repo::project' }))
  commandDigit('0')
  expect(useAppStore.getState().activeWorktreeId).toBe('folder:a')
  sidebar.rerender(9)
  act(() => useAppStore.setState({ activeWorktreeId: 'repo::project' }))
  commandDigit('0')
  expect(useAppStore.getState().activeWorktreeId).toBe('repo::project')
  sidebar.unmount()
  useAppStore.setState({ activeView: 'activity', sidebarBody: 'agents' })
  commandDigit('9')
  expect(useAppStore.getState().activeWorktreeId).toBe('folder:i')
  expect(useAppStore.getState().activeView).toBe('terminal')
})

it('reserves only unmodified Command digits on macOS, including in the zoom handler', () => {
  const zero = { key: '0', code: 'Digit0', metaKey: true }
  expect(resolveZoomShortcutDirection(zero, 'darwin', { 'zoom.reset': ['Mod+0'] })).toBeNull()
  for (const modifier of ['ctrlKey', 'altKey', 'shiftKey']) {
    expect(resolveWindowShortcutAction({ ...zero, [modifier]: true }, 'darwin')?.type).not.toBe(
      'jumpToBotIndex'
    )
  }
  expect(resolveWindowShortcutAction({ key: '2', ctrlKey: true }, 'darwin')).toEqual({
    type: 'jumpToTabIndex',
    index: 1
  })
  expect(resolveWindowShortcutAction({ key: '0', ctrlKey: true }, 'linux')).toEqual({
    type: 'zoom',
    direction: 'reset'
  })
  expect(resolveWindowShortcutAction({ key: '2', ctrlKey: true }, 'win32')).toEqual({
    type: 'jumpToWorktreeIndex',
    index: 1
  })
})
