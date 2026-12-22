import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import consentText from '../../data/analyticsConsent.v1.json'
import {
  analyticsConsentKey,
  clearMetrikaData,
  loadMetrika,
  openAnalyticsSettings,
  queueAnalyticsRevocation,
  readAnalyticsConsent,
  registerAnalyticsConsent,
  saveAnalyticsConsent,
  sendPendingAnalyticsRevocations,
} from '../../data/analyticsConsent'
import './CookiePopup.scss'

function CookiePopup({ visible, setVisible }: { visible: boolean; setVisible: (visible: boolean) => void }) {
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const banner = useRef<HTMLDivElement>(null)
  const settingsTrigger = useRef<HTMLButtonElement>(null)
  const requestId = useRef<string>(null)

  useEffect(() => {
    const applySavedChoice = () => {
      void sendPendingAnalyticsRevocations()
      void loadMetrika().then(result => { if (result === 'invalid') setVisible(true) })
    }
    applySavedChoice()

    const openSettings = (event: Event) => {
      if (event instanceof CustomEvent && event.detail instanceof HTMLButtonElement) {
        settingsTrigger.current = event.detail
      }
      setVisible(true)
      banner.current?.focus({ preventScroll: true })
    }
    const syncChoice = (event: StorageEvent) => {
      if (event.storageArea !== localStorage || (event.key !== analyticsConsentKey && event.key !== null)) return

      if (event.key === null || (event.oldValue?.startsWith('{') && event.oldValue !== event.newValue)) {
        location.reload()
        return
      }

      setVisible(readAnalyticsConsent() === null)
      applySavedChoice()
    }

    window.addEventListener(openAnalyticsSettings, openSettings)
    window.addEventListener('storage', syncChoice)
    window.addEventListener('online', applySavedChoice)
    return () => {
      window.removeEventListener(openAnalyticsSettings, openSettings)
      window.removeEventListener('storage', syncChoice)
      window.removeEventListener('online', applySavedChoice)
    }
  }, [setVisible])

  useEffect(() => {
    if (visible && settingsTrigger.current) banner.current?.focus({ preventScroll: true })
  }, [visible])

  function closeSettings() {
    setError('')
    setVisible(false)
    settingsTrigger.current?.focus({ preventScroll: true })
    settingsTrigger.current = null
  }

  async function allowMetrika() {
    if (saving) return
    setSaving(true)
    setError('')

    try {
      const previous = readAnalyticsConsent()
      if (!previous || previous === 'rejected') {
        requestId.current ??= crypto.randomUUID()
        const grant = await registerAnalyticsConsent(requestId.current)
        if (grant === 'refresh') {
          requestId.current = null
          setError('Обновите страницу и подтвердите выбор ещё раз.')
          return
        }
        if (!grant) throw new Error('Согласие не подтверждено')

        if (readAnalyticsConsent() !== previous) {
          queueAnalyticsRevocation(grant.receipt)
          void sendPendingAnalyticsRevocations()
          requestId.current = null
          return
        }

        saveAnalyticsConsent(grant)
        requestId.current = null
      }

      const result = await loadMetrika()
      if (result === 'invalid') {
        setError('Согласие нужно подтвердить заново.')
        return
      }
      if (result === 'unavailable') {
        setError('Не удалось проверить согласие. Попробуйте ещё раз.')
        return
      }
      closeSettings()
    } catch {
      setError('Не удалось сохранить согласие. Попробуйте ещё раз.')
    } finally {
      setSaving(false)
    }
  }

  function rejectMetrika() {
    const previous = readAnalyticsConsent()
    try {
      if (previous && previous !== 'rejected') queueAnalyticsRevocation(previous.receipt)
      saveAnalyticsConsent('rejected')
    } catch {
      setError('Браузер заблокировал сохранение настроек.')
      return
    }
    requestId.current = null

    const hadConsent = previous !== null && previous !== 'rejected'
    if (hadConsent) void sendPendingAnalyticsRevocations()
    try {
      clearMetrikaData()
    } finally {
      if (hadConsent) location.reload()
      else closeSettings()
    }
  }

  if (!visible) return null
  const current = readAnalyticsConsent()

  return (
    <div
      className="cookie"
      ref={banner}
      tabIndex={-1}
      role="region"
      aria-label="Настройки аналитики"
      aria-busy={saving}
    >
      <div className="cookie__card">
        <div className="cookie__details">
          <p className="cookie__text">
            {consentText.text} {consentText.privacyLead}{' '}
            <Link to="/privacy" className="cookie__link">{consentText.privacyLink}</Link>.
          </p>
          {current && current !== 'rejected' && (
            <p className="cookie__text cookie__receipt">Номер согласия {current.receipt}</p>
          )}
          {error && <p className="cookie__text" role="alert">{error}</p>}
        </div>

        <div className="cookie__actions">
          <button
            className="cookie__btn cookie__btn--accept"
            onClick={allowMetrika}
            disabled={saving}
          >
            {consentText.allowLabel}
          </button>
          <button
            className="cookie__btn cookie__btn--reject"
            onClick={rejectMetrika}
            disabled={saving}
          >
            {consentText.rejectLabel}
          </button>
        </div>
      </div>
    </div>
  )
}

export default CookiePopup
