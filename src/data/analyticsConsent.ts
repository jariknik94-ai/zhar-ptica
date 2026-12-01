import consentText from './analyticsConsent.v1.json'

export const openAnalyticsSettings = 'open-analytics-settings'
export const analyticsConsentKey = 'analyticsConsentV2'
const legacyConsentKey = 'analyticsConsentV1'
const revocationPrefix = 'analyticsConsentRevocation:'
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

interface AnalyticsGrant {
  receipt: string
  version: number
}

type AnalyticsConsent = AnalyticsGrant | 'rejected'

export function readAnalyticsConsent(): AnalyticsConsent | null {
  try {
    const choice = localStorage.getItem(analyticsConsentKey)
    if (choice === 'rejected' || (!choice && localStorage.getItem(legacyConsentKey) === 'rejected')) return 'rejected'
    if (!choice) return null
    return parseGrant(JSON.parse(choice))
  } catch {
    return null
  }
}

function parseGrant(value: unknown): AnalyticsGrant | null {
  if (!value || typeof value !== 'object' || !('receipt' in value) || !('version' in value)) return null
  const { receipt, version } = value
  return typeof receipt === 'string' && uuid.test(receipt) && typeof version === 'number' && Number.isInteger(version)
    ? { receipt, version }
    : null
}

export function saveAnalyticsConsent(choice: AnalyticsConsent) {
  localStorage.setItem(analyticsConsentKey, choice === 'rejected' ? choice : JSON.stringify(choice))
}

function postChoice(body: object) {
  return fetch('/api/analytics-consent', {
    method: 'POST',
    credentials: 'omit',
    cache: 'no-store',
    keepalive: true,
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(8_000),
    body: JSON.stringify(body),
  })
}

export async function registerAnalyticsConsent(requestId: string): Promise<AnalyticsGrant | 'refresh' | null> {
  const response = await postChoice({ action: 'accept', requestId, version: consentText.version })
  if (response.status === 409) return 'refresh'
  if (!response.ok) return null
  const grant = parseGrant(await response.json())
  return grant?.version === consentText.version ? grant : null
}

export function queueAnalyticsRevocation(receipt: string) {
  localStorage.setItem(`${revocationPrefix}${receipt}`, '1')
}

export async function sendPendingAnalyticsRevocations() {
  try {
    const pending = Object.keys(localStorage).filter(key => key.startsWith(revocationPrefix))
    await Promise.all(pending.map(async key => {
      const receipt = key.slice(revocationPrefix.length)
      const response = await postChoice({ action: 'revoke', receipt })
      if (response.ok) localStorage.removeItem(key)
    }))
  } catch {
    // Повторим при следующем открытии сайта или восстановлении соединения.
  }
}

let metrikaLoaded = false

export async function loadMetrika() {
  const consent = readAnalyticsConsent()
  if (!consent || consent === 'rejected') return
  if (metrikaLoaded) return 'active'

  try {
    const response = await postChoice({ action: 'check', ...consent })
    const current = readAnalyticsConsent()
    if (!current || current === 'rejected' || current.receipt !== consent.receipt) return
    if (metrikaLoaded) return 'active'

    if (response.status === 404) {
      localStorage.removeItem(analyticsConsentKey)
      return 'invalid'
    }
    if (!response.ok) return 'unavailable'
  } catch {
    return 'unavailable'
  }

  const counterId = 109601977
  const queue: unknown[][] = []
  const ym = Object.assign((...args: unknown[]) => { queue.push(args) }, {
    a: queue,
    l: Date.now(),
  })
  Object.assign(window, { ym })
  ym(counterId, 'init', {
    ssr: true,
    clickmap: true,
    ecommerce: 'dataLayer',
    referrer: document.referrer,
    url: location.href,
    trackLinks: true,
    accurateTrackBounce: true,
    webvisor: true,
  })

  const script = document.createElement('script')
  script.src = `https://mc.yandex.ru/metrika/tag.js?id=${counterId}`
  script.async = true
  document.head.append(script)
  metrikaLoaded = true
  return 'active'
}

export function clearMetrikaData() {
  for (const storage of [localStorage, sessionStorage]) {
    for (const key of Object.keys(storage)) {
      if (key.startsWith('_ym')) storage.removeItem(key)
    }
  }

  for (const cookie of document.cookie.split(';')) {
    const name = cookie.split('=')[0].trim()
    if (!name.startsWith('_ym')) continue

    document.cookie = `${name}=; Max-Age=0; Path=/`
    document.cookie = `${name}=; Max-Age=0; Path=/; Domain=${location.hostname}`
  }
}
