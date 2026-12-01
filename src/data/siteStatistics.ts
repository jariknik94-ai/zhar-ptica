import events from './siteStatisticsEvents.json'

export type SiteStatisticsEvent = keyof typeof events
export type StatisticsPreset = 'day' | 'week' | 'month' | 'year'

export type StatisticsSelection = { period: StatisticsPreset } | { period: 'custom'; from: string; to: string }

export type StatisticsCounts = Record<SiteStatisticsEvent | 'delivered' | 'deliveryErrors', number>

export interface StatisticsReport {
  from: string
  to: string
  today: string
  chart: {
    unit: 'day' | 'week' | 'month'
    monthStep: number
    buckets: Array<{ from: string; to: string; delivered: number }>
  }
  totals: StatisticsCounts
}

export function recordSiteEvent(event: SiteStatisticsEvent) {
  void fetch('/api/site-statistics/events', {
    method: 'POST',
    credentials: 'omit',
    keepalive: true,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(event),
  }).catch(() => {})
}
