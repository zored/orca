import { useEffect, useMemo, useState } from 'react'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { createWorktreePaletteRequestGuard } from '@/lib/workspace/search/worktrees/worktree-palette-create-action'
import { PALETTE_CLOSE_LINGER_MS } from './worktree-jump-palette-model'
import { WorktreeJumpPaletteSurface } from './worktree-jump-palette-surface'
import { useWorktreeJumpPaletteController } from './use-worktree-jump-palette-controller'
import { useResultsReadyAfterOpeningPaint } from './state/use-results-ready-after-opening-paint'

export default function WorktreeJumpPalette(): React.JSX.Element | null {
  const visible = useAppStoreKey('activeModal', (activeModal) => activeModal === 'worktree-palette')
  const requestedCommandsOnly = useAppStoreKey('modalData', (data) => data.commandsOnly === true)
  const [commandsOnly, setCommandsOnly] = useState(requestedCommandsOnly)
  if (visible && requestedCommandsOnly !== commandsOnly) {
    setCommandsOnly(requestedCommandsOnly)
  }
  const [lingering, setLingering] = useState(visible)
  useEffect(() => {
    if (visible) {
      setLingering(true)
      return
    }
    const timer = window.setTimeout(() => setLingering(false), PALETTE_CLOSE_LINGER_MS)
    return () => window.clearTimeout(timer)
  }, [visible])
  // Reopening must invalidate a pending create lookup from the previous content mount.
  const createLookupGuard = useMemo(() => createWorktreePaletteRequestGuard(), [])

  if (!visible && !lingering) {
    return null
  }
  return (
    <WorktreeJumpPaletteContent
      visible={visible}
      lingering={lingering}
      commandsOnly={commandsOnly}
      createLookupGuard={createLookupGuard}
    />
  )
}

function WorktreeJumpPaletteContent({
  visible,
  lingering,
  commandsOnly,
  createLookupGuard
}: {
  visible: boolean
  lingering: boolean
  commandsOnly: boolean
  createLookupGuard: ReturnType<typeof createWorktreePaletteRequestGuard>
}): React.JSX.Element {
  const { resultsReady, revealResultsNow } = useResultsReadyAfterOpeningPaint(visible)
  const controller = useWorktreeJumpPaletteController({
    visible,
    lingering,
    commandsOnly,
    resultsReady,
    revealResultsNow,
    createLookupGuard
  })
  return (
    <WorktreeJumpPaletteSurface
      controller={controller}
      commandsOnly={commandsOnly}
      resultsReady={resultsReady}
      revealResultsNow={revealResultsNow}
    />
  )
}
