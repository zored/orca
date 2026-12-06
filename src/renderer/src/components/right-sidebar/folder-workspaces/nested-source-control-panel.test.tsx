// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { NestedSourceControlSnapshot } from '../../../../../shared/folder-workspaces/nested-source-control'
import { NestedSourceControlPanel } from './nested-source-control-panel'

const rpc = vi.hoisted(() => ({ call: vi.fn() }))
vi.mock('@/runtime/rpc/calls/runtime-rpc-call', () => ({ callRuntimeRpc: rpc.call }))

afterEach(() => {
  cleanup()
  rpc.call.mockReset()
})

it('does not mix a pending local scan with the same workspace on a paired host', async () => {
  const local = Promise.withResolvers<NestedSourceControlSnapshot>()
  const remote = Promise.withResolvers<NestedSourceControlSnapshot>()
  rpc.call.mockReturnValueOnce(local.promise).mockReturnValueOnce(remote.promise)
  const mounted = render(
    <NestedSourceControlPanel worktree="folder:same" folderPath="/forest" hostId="local" />
  )
  mounted.rerender(
    <NestedSourceControlPanel worktree="folder:same" folderPath="/forest" hostId="runtime:remote" />
  )
  await act(async () =>
    remote.resolve({
      repositories: [{ path: 'remote-broken', changes: [], error: 'Cannot read repository' }],
      truncated: false
    })
  )
  await act(async () =>
    local.resolve({
      repositories: [{ path: 'local-repo', changes: [{ path: 'file', xy: ' M' }] }],
      truncated: false
    })
  )
  expect(screen.getByText('remote-broken')).toBeTruthy()
  expect(screen.getByText('Cannot read repository')).toBeTruthy()
  expect(screen.queryByText('local-repo')).toBeNull()
})
