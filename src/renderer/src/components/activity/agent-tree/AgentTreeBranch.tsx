import { memo, useState, type MouseEvent, type ReactNode } from 'react'
import { ChevronDown, ChevronRight, Crown, ExternalLink, Folder, Monitor, X } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { openBotHomeTab } from '@/lib/bot-catalog'
import { useAppStore } from '@/store'
import { cn } from '@/lib/class-names'
import { activateAndRevealWorkspace } from '@/lib/workspace/activation/worktree-activation'
import { Button } from '@/components/ui/button'
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/components/ui/hover-card'
import { AgentTypeIcon } from '@/components/agent/icons/agent-type-icon'
import { BotAvatar } from '@/components/bots/BotAvatar'
import { openBotItem } from '@/components/bots/items/bot-item-open'
import { openInboxRow } from '../inbox/inbox-actions'
import type { AgentTreeNode } from './agent-tree-model'
import {
  treeNodeName,
  treeNodeRow,
  treePreview,
  treeStatus,
  treeStatusLabel
} from './agent-tree-presentation'

const dotStyle = {
  working: 'bg-status-warning',
  waiting: 'bg-status-warning-foreground',
  failed: 'bg-destructive',
  idle: 'bg-muted-foreground',
  sleeping: 'border border-muted-foreground',
  done: 'bg-status-success'
}

function NodeIcon({ node }: { node: AgentTreeNode }): React.JSX.Element {
  switch (node.kind) {
    case 'bot':
    case 'items':
    case 'item':
      return <BotAvatar bot={node.bot} className="size-4 rounded-sm text-2xs" />
    case 'session':
    case 'coordinator':
      return <AgentTypeIcon agentType={node.row.agent} />
    case 'host':
      return <Monitor className="size-3.5 text-muted-foreground" />
    case 'unowned':
    case 'workspace':
      return <Folder className="size-3.5 text-muted-foreground" />
  }
}

async function openNode(node: AgentTreeNode, copy: (id: string) => void): Promise<boolean> {
  switch (node.kind) {
    case 'bot':
      return openBotHomeTab(node.bot, { rpc: {}, onChatOpened: copy })
    case 'item':
    case 'items': {
      if (!(await openBotHomeTab(node.bot, { rpc: {}, onChatOpened: copy }))) {
        return false
      }
      if (node.kind === 'item') {
        openBotItem(node.bot, node.item.uid)
      } else {
        const state = useAppStore.getState()
        state.setRightSidebarTab('bot-activity')
        state.setRightSidebarOpen(true)
      }
      return true
    }
    case 'workspace':
      return (
        activateAndRevealWorkspace(node.context.workspace.worktreeId, {
          executionHostId: node.context.place.hostId,
          revealInSidebar: true
        }) !== false
      )
    case 'session':
    case 'coordinator':
      if (!(await openInboxRow(node.row))) {
        return false
      }
      if (node.row.sessionAddress) {
        copy(node.row.sessionAddress)
      } else if (node.row.destination.kind === 'chat') {
        copy(node.row.destination.sessionId)
      }
      return true
    case 'unowned':
    case 'host':
      return false
  }
}

export type AgentTreeBranchActions = {
  toggle: (node: AgentTreeNode, recursive: boolean) => void
  close: (node: AgentTreeNode) => Promise<void>
  collapsed: (node: AgentTreeNode) => boolean
  canDismiss: (node: AgentTreeNode) => boolean
}

export const AgentTreeBranch = memo(function AgentTreeBranch({
  node,
  depth,
  actions
}: {
  node: AgentTreeNode
  depth: number
  actions: AgentTreeBranchActions
}): React.JSX.Element {
  const t = useTranslate()
  const [pending, setPending] = useState(false)
  const name = treeNodeName(node, t)
  const row = treeNodeRow(node)
  const status = row ? treeStatus(row) : null
  const preview = row ? treePreview(row) : ''
  const expandable = node.children.length > 0
  const collapsed = actions.collapsed(node)
  const session = node.kind === 'session' || node.kind === 'coordinator'
  const isOpenable = node.kind !== 'unowned' && node.kind !== 'host'
  const canCloseSession =
    session &&
    (node.row.destination.kind === 'chat' ||
      (node.row.destination.kind === 'terminal' && node.row.destination.handle !== undefined))
  const close = (): void => {
    setPending(true)
    void actions
      .close(node)
      .catch(() => {
        toast.error(t('activity.agentTree.closeFailed', 'Could not close this session'))
      })
      .finally(() => setPending(false))
  }
  const open = (): void => {
    setPending(true)
    void openNode(node, (id) => {
      void window.api.ui.writeClipboardText(id).then(
        () => toast.success(t('activity.agentTree.copied', 'ID copied'), { duration: 1500 }),
        () => toast.error(t('activity.agentTree.copyFailed', 'Could not copy the ID'))
      )
    })
      .then((opened) => {
        if (!opened) {
          throw new Error('Orca could not activate the destination')
        }
      })
      .catch(() => {
        toast.error(t('activity.inbox.openFailed', 'This surface could not be opened'))
      })
      .finally(() => setPending(false))
  }
  const toggle = (event: MouseEvent<HTMLButtonElement>): void =>
    actions.toggle(node, event.shiftKey)
  const label =
    expandable && !isOpenable ? (
      <button type="button" className="min-w-0 truncate text-left" onClick={toggle}>
        {name}
      </button>
    ) : isOpenable ? (
      <button
        type="button"
        className="min-w-0 truncate text-left"
        onClick={open}
        disabled={pending}
      >
        {name}
      </button>
    ) : (
      <span className="truncate">{name}</span>
    )
  let lead: ReactNode = label
  if (preview) {
    lead = (
      <HoverCard openDelay={350} closeDelay={100}>
        <HoverCardTrigger asChild>{label}</HoverCardTrigger>
        <HoverCardContent variant="workspace-details" align="start" side="bottom">
          <div className="font-semibold">{name}</div>
          <div className="mt-1.5 whitespace-pre-wrap break-words">{preview}</div>
        </HoverCardContent>
      </HoverCard>
    )
  }
  return (
    <li data-agent-tree-branch="">
      <div
        className={cn(
          'border-border',
          node.kind === 'bot' || node.kind === 'host' ? 'bg-secondary font-semibold' : 'bg-card',
          node.kind === 'coordinator' && 'border-ring/50 font-medium',
          node.kind === 'workspace' && 'font-semibold'
        )}
        data-agent-tree-card=""
        data-kind={node.kind}
        data-depth={Math.min(depth, 2)}
      >
        <span className="flex size-4 shrink-0 items-center justify-center">
          <NodeIcon node={node} />
        </span>
        {node.kind === 'coordinator' && <Crown className="size-3 shrink-0 text-muted-foreground" />}
        {lead}
        {row?.unread && (
          <span
            className="size-1.5 shrink-0 rounded-full bg-ring"
            aria-label={t('activity.agentTree.unread', 'Unread')}
          />
        )}
        {status && (
          <span
            className={cn('size-1.5 shrink-0 rounded-full', dotStyle[status])}
            aria-label={treeStatusLabel(status, t)}
            title={treeStatusLabel(status, t)}
          />
        )}
        {session && node.row.live && (
          <span className="shrink-0 text-3xs text-muted-foreground">
            {t('activity.agentTree.live', 'Live')}
          </span>
        )}
        {depth === 0 && node.kind === 'bot' && (
          <span className="truncate text-3xs text-muted-foreground">{node.place.label}</span>
        )}
        <div className="ml-auto flex shrink-0 items-center gap-0.5">
          {expandable && (
            <>
              <Button
                type="button"
                variant="ghost-inset"
                size="icon-xs"
                aria-expanded={!collapsed}
                title={t('activity.agentTree.recursiveHint', 'Shift-click to include descendants')}
                aria-label={
                  collapsed
                    ? t('activity.agentTree.expandBranch', 'Expand branch')
                    : t('activity.agentTree.collapseBranch', 'Collapse branch')
                }
                onClick={toggle}
              >
                {collapsed ? <ChevronRight /> : <ChevronDown />}
              </Button>
              {collapsed && (
                <span className="text-3xs tabular-nums text-muted-foreground">
                  {node.children.length}
                </span>
              )}
            </>
          )}
          {isOpenable && (
            <span
              data-agent-tree-hover-action={node.kind !== 'workspace' && !session ? '' : undefined}
            >
              <Button
                type="button"
                variant="ghost-inset"
                size="icon-xs"
                disabled={pending}
                aria-label={t('activity.agentTree.openInOrca', 'Open in Orca')}
                onClick={open}
              >
                <ExternalLink />
              </Button>
            </span>
          )}
          {(canCloseSession || actions.canDismiss(node)) && (
            <span data-agent-tree-hover-action="">
              <Button
                type="button"
                variant="ghost-inset"
                size="icon-xs"
                disabled={pending}
                aria-label={
                  canCloseSession
                    ? t('activity.agentTree.closeSession', 'Close session')
                    : t('activity.agentTree.dismissGroup', 'Hide empty group')
                }
                onClick={close}
              >
                <X />
              </Button>
            </span>
          )}
        </div>
      </div>
      {expandable && !collapsed && (
        <ul data-agent-tree-children="">
          {node.children.map((child) => (
            <AgentTreeBranch key={child.id} node={child} depth={depth + 1} actions={actions} />
          ))}
        </ul>
      )}
    </li>
  )
})
