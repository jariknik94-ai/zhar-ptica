import events from './siteStatisticsEvents.json'

export type PageViewMetric = keyof typeof events.pages
export type SiteStatisticsEvent = PageViewMetric | keyof typeof events.actions
export type StatisticsPreset = 'day' | 'week' | 'month' | 'year'

export type StatisticsSelection = { period: StatisticsPreset } | { period: 'custom'; from: string; to: string }

export type StatisticsCounts = Record<SiteStatisticsEvent | 'delivered' | 'deliveryErrors', number>
export type PageViewCounts = Record<PageViewMetric, number>

export const pageViewMetrics = Object.keys(events.pages) as PageViewMetric[]
const pageMetricsByPath = new Map(pageViewMetrics.map(metric => [events.pages[metric].path, metric]))

export interface StatisticsReport {
  from: string
  to: string
  today: string
  chart: {
    unit: 'day' | 'week' | 'month'
    monthStep: number
    buckets: Array<{ from: string; to: string; delivered: number; pageViews?: PageViewCounts }>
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

export function recordPageView(path: string) {
  const metric = pageMetricsByPath.get(path)
  if (metric) recordSiteEvent(metric)
}
