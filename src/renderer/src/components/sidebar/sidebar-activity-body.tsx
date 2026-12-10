import React, { useRef, useState } from 'react'
import { lazyWithRetry } from '@/app-shell/startup/lazy-with-retry'
import { useAppStore } from '@/store'
import { useTranslate } from '@/i18n/use-translate'
import { selectRailPageHidesWorkspaceList } from '@/components/app-rail/app-rail-layout'
import {
  forgetInboxSidebarFocus,
  useInboxSidebarVisit
} from '../activity/inbox/inbox-sidebar-focus'
import { InboxViewTabs } from '../activity/inbox/inbox-view-tabs'
import type { SidebarAgentsListProps } from '../activity/sidebar/SidebarAgentsList'

const SidebarAgentsList = lazyWithRetry(() => import('../activity/sidebar/SidebarAgentsList'))
const ActivityInbox = lazyWithRetry(() => import('../activity/inbox/ActivityInbox'))
const RobboActivityInbox = lazyWithRetry(() => import('../activity/inbox/RobboActivityInbox'))

export function SidebarActivityBody({
  inbox,
  countTarget,
  ...props
}: SidebarAgentsListProps & {
  inbox: boolean
  /** The header's slot after its Activity title, for the inbox's row count. */
  countTarget?: HTMLElement | null
}): React.JSX.Element | null {
  const hiddenByRailPage = useAppStore(selectRailPageHidesWorkspaceList)
  const t = useTranslate()
  const [inboxSelected, setInboxSelected] = useState(true)
  const showInbox = useInboxSidebarVisit() || inboxSelected
  const setShowInbox = (selected: boolean): void => {
    if (!selected) {
      forgetInboxSidebarFocus()
    }
    setInboxSelected(selected)
  }
  const activityTab = useRef<HTMLButtonElement>(null)
  const active = props.active && !hiddenByRailPage
  return (
    <>
      {active && (
        <>
          <InboxViewTabs
            inbox={showInbox}
            onChange={setShowInbox}
            activityRef={activityTab}
            activityLabel={
              inbox ? t('appRail.activity', 'Activity') : t('activity.inbox.threads', 'Threads')
            }
          />
          {showInbox ? (
            <RobboActivityInbox
              sidebar
              onBack={() => {
                setShowInbox(false)
                activityTab.current?.focus()
              }}
            />
          ) : inbox ? (
            <ActivityInbox
              actionsTarget={props.optionsTarget}
              countTarget={countTarget}
              readFilter={props.readFilter}
              setReadFilter={props.setReadFilter}
            />
          ) : null}
        </>
      )}
      {!inbox && <SidebarAgentsList {...props} active={active && !showInbox} />}
    </>
  )
}
