// @vitest-environment happy-dom
import { expect, test } from 'vitest'
import { findKeybindingConflicts } from '../../../../../shared/keybindings/formatting'
import { keybindingMatchesAction } from '../../../../../shared/keybindings/matching'
import { inboxKeyCommand } from './inbox-keyboard'
import { inboxMessage, visibleInboxRows, type InboxRow } from './inbox-model'

function row(
  key: string,
  at: number,
  waiting: boolean,
  unread: boolean | null,
  host: InboxRow['place']['hostId'] = 'local'
): InboxRow {
  return {
    key,
    title: key,
    place: { key: host, label: host, hostId: host, target: { kind: 'local' } },
    at,
    activityAt: at,
    status: waiting ? 'waiting' : 'done',
    waiting,
    unread,
    preview: 'match',
    completed: !waiting,
    children: [],
    destination: { kind: 'bot', open: () => {} }
  }
}

test('orders every match by recency and intersects unread, Needs me and host', () => {
  const rows = [
    row('old waiting', 1, true, true),
    row('new read', 5, false, false),
    row('unknown read state', 3, true, null),
    row('other host', 4, true, true, 'ssh:remote'),
    row('manually marked unread', 2, true, false)
  ]
  const filters = {
    archive: false,
    needsMe: false,
    unreadOnly: false,
    host: null,
    query: ''
  }
  const marks = {
    archived: () => false,
    unread: (entry: InboxRow) => (entry.key === 'manually marked unread' ? true : entry.unread)
  }
  expect(visibleInboxRows(rows, filters, marks).visible.map((entry) => entry.key)).toEqual([
    'new read',
    'other host',
    'unknown read state',
    'manually marked unread',
    'old waiting'
  ])
  expect(
    visibleInboxRows(
      rows,
      { ...filters, needsMe: true, unreadOnly: true, host: 'local' },
      marks
    ).visible.map((entry) => entry.key)
  ).toEqual(['manually marked unread', 'old waiting'])
  expect(
    visibleInboxRows(rows, { ...filters, query: 'match' }, marks).visible.map((entry) => entry.key)
  ).toEqual([
    'new read',
    'other host',
    'unknown read state',
    'manually marked unread',
    'old waiting'
  ])
})

test('hides only matching working rows by default and restores them when toggled', () => {
  const local = { ...row('working local', 4, false, true), status: 'working' as const }
  const rows = [
    local,
    { ...local, key: 'working read', unread: false },
    { ...row('working remote', 3, false, true, 'ssh:remote'), status: 'working' as const },
    { ...row('monitoring', 2, false, true), status: 'monitoring' as const },
    row('waiting', 1, true, true)
  ]
  const filters = { archive: false, needsMe: false, unreadOnly: true, host: 'local', query: '' }
  const marks = { archived: () => false, unread: (entry: InboxRow) => entry.unread }
  const hidden = visibleInboxRows(rows, filters, marks)
  expect(hidden.visible.map((entry) => entry.key)).toEqual(['monitoring', 'waiting'])
  expect(hidden.hiddenWorking).toBe(1)
  const shown = visibleInboxRows(rows, { ...filters, showWorking: true }, marks)
  expect(shown.visible.map((entry) => entry.key)).toEqual([
    'working local',
    'monitoring',
    'waiting'
  ])
  expect(shown.hiddenWorking).toBe(0)
  expect(visibleInboxRows(rows, { ...filters, needsMe: true }, marks).hiddenWorking).toBe(0)
})

test('Inbox commands leave text input, native controls and modified app shortcuts alone', () => {
  const inbox = document.createElement('section')
  const search = document.createElement('input')
  const button = document.createElement('button')
  const outside = document.createElement('div')
  inbox.append(search, button)
  let command: ReturnType<typeof inboxKeyCommand>
  inbox.addEventListener('keydown', (event) => {
    command = inboxKeyCommand(event, inbox)
  })
  function press(target: HTMLElement, key: string, options?: KeyboardEventInit) {
    command = null
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...options }))
    return command
  }
  expect(press(inbox, 'a')).toBe('all')
  expect(press(inbox, 'n')).toBe('needs-me')
  expect(press(inbox, 'u')).toBe('unread')
  expect(press(inbox, 'h')).toBe('hosts')
  expect(press(inbox, '/')).toBe('search')
  expect(press(inbox, 'j', { repeat: true })).toBe('next')
  expect(press(inbox, 'ArrowUp')).toBe('previous')
  expect(press(inbox, 'Enter')).toBe('open')
  expect(press(inbox, 'A', { shiftKey: true })).toBe('archive')
  expect(press(inbox, 'z')).toBe('undo')
  expect(press(button, 'Enter')).toBeNull()
  expect(press(search, 'u')).toBeNull()
  expect(press(search, 'Escape')).toBeNull()
  expect(press(inbox, 'Escape')).toBeNull()
  expect(press(inbox, 'u', { metaKey: true })).toBeNull()
  expect(press(inbox, 'u', { ctrlKey: true })).toBeNull()
  expect(press(inbox, 'u', { repeat: true })).toBeNull()
  expect(press(outside, 'u')).toBeNull()
})

test('Focus Inbox has a conflict-free chord that works in terminal-first mode', () => {
  const id = 'sidebar.inbox.focus'
  for (const platform of ['darwin', 'linux', 'win32'] as const) {
    const chord =
      platform === 'darwin'
        ? { key: 'U', code: 'KeyU', shiftKey: true, metaKey: true }
        : { key: 'F8', code: 'F8', shiftKey: true, ctrlKey: true }
    expect(
      keybindingMatchesAction(id, chord, platform, undefined, {
        context: 'terminal',
        terminalShortcutPolicy: 'terminal-first'
      })
    ).toBe(true)
    expect(
      findKeybindingConflicts(platform, undefined, {
        includeMainProcessInterception: true,
        relevantActionIds: [id]
      })
    ).toEqual([])
  }
})

test('strips only a leading TLDR header and preserves Markdown in the body', () => {
  expect(inboxMessage({ tldr: '**TLDR:** ✅ Fixed `main`', preview: '' })).toBe('✅ Fixed `main`')
  expect(inboxMessage({ preview: 'tldr: **Fixed**' })).toBe('**Fixed**')
  expect(inboxMessage({ preview: 'Document the TLDR: format' })).toBe('Document the TLDR: format')
})
