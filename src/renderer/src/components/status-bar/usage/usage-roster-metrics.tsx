import React from 'react'
import type { UsagePercentageDisplay } from '../../../../../shared/agent-usage/display/usage-percentage-display'
import type { UsageSection } from './usage-headline-sections'
import { UsageBar, UsageValue } from './usage-meter'
import { usagePace, usagePaceLabel } from './usage-pace'
import { useTranslate } from '@/i18n/use-translate'

export function DetailMetric({
  section,
  label,
  display,
  title,
  now,
  blocked = false
}: {
  section: UsageSection
  label: string
  display: UsagePercentageDisplay
  title?: string
  now: number
  blocked?: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const pace = usagePace(section.window, now)
  const paceLabel = usagePaceLabel(section.window.usedPercent, pace, t)
  return (
    <span
      data-usage-window={section.label}
      title={[title, paceLabel].filter(Boolean).join(' · ') || undefined}
      className={`flex shrink-0 items-center gap-1.5 ${blocked ? 'opacity-50' : ''}`}
    >
      <span className="text-[10px] text-muted-foreground">{label}</span>
      <UsageBar
        usedPercent={section.window.usedPercent}
        display={display}
        paceUsedPercent={pace}
        className="h-[5px] w-7"
      />
      <UsageValue
        usedPercent={section.window.usedPercent}
        display={display}
        className="text-[11px]"
      />
      {paceLabel ? <span className="sr-only">{paceLabel}</span> : null}
    </span>
  )
}
