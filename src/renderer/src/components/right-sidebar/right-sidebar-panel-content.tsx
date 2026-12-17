import { useAppStoreKey } from '@/store/use-app-store-keys'
import { Suspense } from 'react'
import { lazyWithRetry as lazy } from '@/app-shell/startup/lazy-with-retry'
import type { ActiveRightSidebarTab } from '../../../../shared/ui-chrome/ui-chrome-types'
import { physicalWorkspaceOf } from '../../../../shared/workspace/identity/person-workspace-key'
import { isFolderRepo } from '../../../../shared/repository/repo-kind'
import { useRepoById } from '@/store/repos/use-repository-catalog'
import { useActiveWorktree } from '@/store/workspaces/selection/use-selected-worktree'

import { rightSidebarPanelLoaders } from './right-sidebar-panel-loaders'
import { RightSidebarPanelLoadingState } from './RightSidebarPanelLoadingState'

const FileExplorer = lazy(rightSidebarPanelLoaders.explorer)
const FolderWorkspaceSourceControl = lazy(rightSidebarPanelLoaders.folderSourceControl)
const SourceControl = lazy(rightSidebarPanelLoaders.sourceControl)
const ChecksPanel = lazy(rightSidebarPanelLoaders.checks)
const PortsPanel = lazy(rightSidebarPanelLoaders.ports)
const AiVaultSidebarPanel = lazy(rightSidebarPanelLoaders.vault)
const FolderWorkspaceWorktreesPanel = lazy(rightSidebarPanelLoaders.workspaces)
const FolderWorkspacePrChecksPanel = lazy(rightSidebarPanelLoaders.prChecks)
const BotActivityPanel = lazy(rightSidebarPanelLoaders.botActivity)
const BotConnectorsPanel = lazy(rightSidebarPanelLoaders.botConnectors)
const BotChatsPanel = lazy(rightSidebarPanelLoaders.botChats)
const BotPeoplePanel = lazy(rightSidebarPanelLoaders.botPeople)
const NestedSourceControl = lazy(() =>
  import('./folder-workspaces/nested-source-control-panel').then((module) => ({
    default: module.NestedSourceControlPanel
  }))
)

type RightSidebarPanelContentProps = {
  effectiveTab: ActiveRightSidebarTab
  tabTitle: string | undefined
  rightSidebarOpen: boolean
  focusVaultSearch: boolean
  onVaultSearchFocusHandled: () => void
}

export function RightSidebarPanelContent({
  effectiveTab,
  tabTitle,
  rightSidebarOpen,
  focusVaultSearch,
  onVaultSearchFocusHandled
}: RightSidebarPanelContentProps): React.JSX.Element {
  const isFolderWorkspace = useAppStoreKey('activeWorkspaceKey', (activeWorkspaceKey) =>
    activeWorkspaceKey ? physicalWorkspaceOf(activeWorkspaceKey).startsWith('folder:') : false
  )
  const worktree = useActiveWorktree()
  const repo = useRepoById(worktree?.repoId ?? null)
  const hostId = useAppStoreKey('activeWorkspaceExecutionHostId')
  return (
    <div
      className="flex min-h-0 flex-1 flex-col overflow-hidden"
      // Bot panel rows open their hover cards outside this rect's left edge, covering nothing in it.
      data-right-sidebar-panel=""
    >
      <Suspense fallback={<RightSidebarPanelLoadingState tab={effectiveTab} title={tabTitle} />}>
        {effectiveTab === 'explorer' && <FileExplorer />}
        {effectiveTab === 'source-control' &&
          (isFolderWorkspace ? (
            rightSidebarOpen && <FolderWorkspaceSourceControl />
          ) : worktree && repo && isFolderRepo(repo) ? (
            rightSidebarOpen && (
              <div className="scrollbar-sleek min-h-0 flex-1 overflow-y-auto">
                <NestedSourceControl
                  worktree={`id:${physicalWorkspaceOf(worktree.id)}`}
                  hostId={hostId ?? worktree.hostId ?? null}
                  folderPath={worktree.path}
                />
              </div>
            )
          ) : (
            <SourceControl />
          ))}
        {effectiveTab === 'checks' && <ChecksPanel />}
        {/* SSH forwarding needs raw ports.detect data absent from the workspace-scoped status popover. */}
        {effectiveTab === 'ports' && (
          <PortsPanel isVisible={rightSidebarOpen && effectiveTab === 'ports'} />
        )}
        {effectiveTab === 'vault' && (
          <AiVaultSidebarPanel
            focusSearch={focusVaultSearch}
            onFocusSearchHandled={onVaultSearchFocusHandled}
          />
        )}
        {effectiveTab === 'workspaces' && <FolderWorkspaceWorktreesPanel />}
        {effectiveTab === 'pr-checks' && (
          <FolderWorkspacePrChecksPanel
            isVisible={rightSidebarOpen && effectiveTab === 'pr-checks'}
          />
        )}
        {effectiveTab === 'bot-activity' && <BotActivityPanel />}
        {effectiveTab === 'bot-connectors' && <BotConnectorsPanel />}
        {effectiveTab === 'bot-chats' && <BotChatsPanel />}
        {effectiveTab === 'bot-people' && <BotPeoplePanel />}
        {/* Plugin panels render in RetainedPluginPanels, which can keep one alive while hidden. */}
      </Suspense>
    </div>
  )
}
