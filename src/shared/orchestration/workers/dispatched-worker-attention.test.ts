import { expect, it } from 'vitest'
import { getDefaultNotificationSettings } from '../../notifications/notification-settings-defaults'
import { isCoordinatorWorkerNotificationMuted } from './dispatched-worker-attention'

it('mutes child dispatches by default without muting a coordinator or another opted-in dispatch', () => {
  const defaults = getDefaultNotificationSettings()
  const readChild = () => ({
    taskId: 'task',
    dispatchId: 'child',
    parentPaneKey: 'coordinator-pane'
  })
  const readTerminalChild = () => ({
    taskId: 'task',
    dispatchId: 'terminal-child',
    parentTerminalHandle: 'coordinator-terminal'
  })
  expect(isCoordinatorWorkerNotificationMuted(defaults, readChild)).toBe(true)
  expect(isCoordinatorWorkerNotificationMuted(undefined, readTerminalChild)).toBe(true)
  expect(isCoordinatorWorkerNotificationMuted(defaults, () => undefined)).toBe(false)
  expect(
    isCoordinatorWorkerNotificationMuted(defaults, () => ({
      taskId: 'task',
      dispatchId: 'coordinator',
      orchestrationRunId: 'run'
    }))
  ).toBe(false)
  const override = { ...defaults, unmutedCoordinatorWorkerDispatchIds: ['child'] }
  expect(isCoordinatorWorkerNotificationMuted(override, readChild)).toBe(false)
  expect(isCoordinatorWorkerNotificationMuted(override, readTerminalChild)).toBe(true)
  expect(isCoordinatorWorkerNotificationMuted({ muteCoordinatorWorkers: false }, readChild)).toBe(
    false
  )
})
