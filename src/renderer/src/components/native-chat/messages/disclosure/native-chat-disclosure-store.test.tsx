// @vitest-environment happy-dom
import { act, cleanup, render } from '@testing-library/react'
import { useLayoutEffect } from 'react'
import { afterEach, expect, it } from 'vitest'
import { NativeChatFindOpenContext } from '../../viewport/find/native-chat-find-query'
import {
  NativeChatDisclosureContext,
  useNativeChatDisclosure,
  useNativeChatDisclosures,
  type NativeChatDisclosure
} from './native-chat-disclosure-store'

afterEach(cleanup)

it('preserves reader disclosures across Find and a remounted transcript row', () => {
  let current: NativeChatDisclosure[] = []
  function Rows(): null {
    const previouslyOpen = useNativeChatDisclosure('open', false)
    const previouslyClosed = useNativeChatDisclosure('closed', false)
    useLayoutEffect(() => {
      current = [previouslyOpen, previouslyClosed]
    }, [previouslyOpen, previouslyClosed])
    return null
  }

  function Transcript({ find, revision }: { find: boolean; revision: number }) {
    const store = useNativeChatDisclosures()
    return (
      <NativeChatDisclosureContext value={store}>
        <NativeChatFindOpenContext value={find}>
          <Rows key={revision} />
        </NativeChatFindOpenContext>
      </NativeChatDisclosureContext>
    )
  }

  const view = render(<Transcript find={false} revision={0} />)
  act(() => current[0].setOpen(true))
  expect(current.map(({ open }) => open)).toEqual([true, false])

  view.rerender(<Transcript find revision={1} />)
  expect(current.map(({ open }) => open)).toEqual([true, true])
  act(() => current[0].setOpen(false))

  view.rerender(<Transcript find={false} revision={1} />)
  expect(current.map(({ open }) => open)).toEqual([true, false])
})
