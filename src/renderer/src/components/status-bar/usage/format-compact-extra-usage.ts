import type { ProviderRateLimits } from '../../../../../shared/agent-usage/rate-limits/rate-limit-types'
import { formatCurrencyAmount } from '../../../../../shared/agent-usage/display/currency-format'
import {
  formatCreditCount,
  roundCreditCount
} from '../../../../../shared/agent-usage/display/credit-count-format'
import { formatPrepaidBalanceSummary } from '../../../../../shared/agent-usage/display/prepaid-balance-format'
import type { Translate } from '@/i18n/use-translate'
import { clampUsedPercent } from '../../../../../shared/agent-usage/display/usage-percentage-display'

/** A provider's extra-usage balance as a short chip label, e.g. "40 credits"; blank when off. */
export function formatCompactExtraUsage(
  balance: ProviderRateLimits['extraUsage'],
  t: Translate
): string {
  if (!balance?.enabled) {
    return ''
  }
  if (balance.unit === 'credits') {
    if (balance.unlimited) {
      return t('auto.components.status.bar.StatusBar.4025a6f62f', 'Unlimited')
    }
    const count = roundCreditCount(balance.balance)
    return t('auto.components.status.bar.StatusBar.a95969101f', '{{value0}} credits', {
      count,
      defaultValue_one: '{{value0}} credit',
      value0: formatCreditCount(count)
    })
  }
  return balance.balance === null
    ? ''
    : t('auto.components.status.bar.StatusBar.4fba7dc1e7', '{{value0}} bal', {
        value0: formatCurrencyAmount(balance.balance, balance.currencyCode)
      })
}

/** The balance a chip with no usage window shows (e.g. OpenCode Zen); the chip text and its title both use it. */
export function formatBalanceOnlyLabel(p: ProviderRateLimits, t: Translate): string {
  return p.prepaidBalance
    ? formatPrepaidBalanceSummary(p.prepaidBalance)
    : formatCompactExtraUsage(p.extraUsage, t)
}

// Treat 99.5% as capped to tolerate rounding before revealing spendable overage.
const CAP_THRESHOLD_PERCENT = 99.5

export function isExtraUsageActive(p: ProviderRateLimits): boolean {
  if (
    !p.extraUsage ||
    !p.extraUsage.enabled ||
    (p.extraUsage.unit === 'currency' &&
      (p.extraUsage.balance === null || p.extraUsage.balance <= 0))
  ) {
    return false
  }
  return [p.session, p.weekly, p.monthly, p.fableWeekly].some(
    (w) => w != null && clampUsedPercent(w.usedPercent) >= CAP_THRESHOLD_PERCENT
  )
}
