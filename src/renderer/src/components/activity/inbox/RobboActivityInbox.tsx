import { useCallback, useMemo, useState, useSyncExternalStore } from 'react'
import { useNow } from '@/lib/window-activity/use-now'
import { useBots, useBotsEnabled, refreshBots, subscribeToBotChanges } from '@/lib/bot-catalog'
import { readBotHostListed } from '@/lib/bot-catalog-snapshot'
import { InboxBotReader, mergeInboxRows, type InboxBotRead } from './inbox-bots'
import {
  InboxHostReader,
  readCachedInboxHost,
  useInboxSources,
  type InboxHostRead
} from './inbox-hosts'
import { inboxKey, type InboxCoverage, type InboxPlace } from './inbox-model'
import { InboxPanel } from './InboxPanel'

export default function RobboActivityInbox({
  compact = false,
  onBack
}: {
  compact?: boolean
  onBack?: () => void
}): React.JSX.Element {
  const sources = useInboxSources()
  const botsEnabled = useBotsEnabled()
  const bots = useBots(botsEnabled)
  const [hostReads, setHostReads] = useState<Record<string, InboxHostRead>>({})
  const [botReads, setBotReads] = useState<Record<string, InboxBotRead>>({})
  const [attempt, setAttempt] = useState(0)
  const now = useNow(30_000)
  const reportHost = useCallback((key: string, read: InboxHostRead) => {
    setHostReads((previous) => ({ ...previous, [key]: read }))
  }, [])
  const reportBot = useCallback((key: string, read: InboxBotRead) => {
    setBotReads((previous) => ({ ...previous, [key]: read }))
  }, [])
  const sourcePlaces = useMemo(
    () => new Map<string, InboxPlace>(sources.map((source) => [source.key, source])),
    [sources]
  )
  const listed = useSyncExternalStore(subscribeToBotChanges, () =>
    sources.map((source) => (readBotHostListed(source.hostId) ? '1' : '0')).join('')
  )
  const botsWithSource = useMemo(
    () =>
      bots.flatMap((bot) => {
        const place = sourcePlaces.get(bot.hostId)
        return place ? [{ bot, place, key: inboxKey(place, 'bot', bot.id) }] : []
      }),
    [bots, sourcePlaces]
  )
  const reads = useMemo(
    () =>
      sources.map(
        (source) =>
          hostReads[JSON.stringify([source.key, source.revision])] ?? readCachedInboxHost(source)
      ),
    [sources, hostReads]
  )
  const rows = useMemo(
    () =>
      mergeInboxRows(
        reads.flatMap((entry) => entry.rows),
        botsWithSource.flatMap(({ key }) => botReads[key]?.rows ?? [])
      ),
    [reads, botsWithSource, botReads]
  )
  const coverage = useMemo(() => {
    const coverageByHost = new Map<string, { place: InboxPlace; status: InboxCoverage }>()
    const botsPartial = new Set(
      botsWithSource
        .filter(({ key }) => botReads[key]?.partial !== false)
        .map(({ place }) => place.key)
    )
    reads.forEach((read, index) => {
      const botsReady =
        !botsEnabled || (listed[index] === '1' && !botsPartial.has(sources[index].key))
      const status = read.coverage === 'live' && !botsReady ? 'partial' : read.coverage
      for (const place of read.places) {
        coverageByHost.set(place.key, { place, status })
      }
    })
    return coverageByHost
  }, [reads, listed, botsEnabled, botsWithSource, botReads, sources])
  return (
    <>
      {sources.map((source) => (
        <InboxHostReader
          key={JSON.stringify([source.key, source.revision])}
          source={source}
          report={reportHost}
          attempt={attempt}
        />
      ))}
      {botsWithSource.map(({ bot, place, key }) => (
        <InboxBotReader
          key={`${key}:${attempt}`}
          bot={bot}
          place={place}
          places={sourcePlaces}
          now={now}
          report={reportBot}
        />
      ))}
      <InboxPanel
        rows={rows}
        coverage={coverage}
        now={now}
        compact={compact}
        onBack={onBack}
        onRetry={() => {
          setAttempt((value) => value + 1)
          if (botsEnabled) {
            void refreshBots()
          }
        }}
      />
    </>
  )
}
