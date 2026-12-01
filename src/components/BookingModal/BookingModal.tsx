import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'

import type { ChangeEvent, FormEvent, MouseEvent } from 'react'

import bookingConsent from '../../data/bookingConsent.v1.json'
import './BookingModal.scss'

const PHONE_MASK = /^\+7-\(\d{3}\)-\d{3}-\d{2}-\d{2}$/

/**
 * Форматирование российского номера телефона.
 * Результат: +7-(999)-999-99-99
 */
function formatPhone(value: string): string {
  let digits = value.replace(/\D/g, '')

  if (digits.startsWith('8')) {
    digits = `7${digits.slice(1)}`
  }

  if (!digits.startsWith('7')) {
    digits = `7${digits}`
  }

  digits = digits.slice(0, 11)

  const operatorCode = digits.slice(1, 4)
  const firstPart = digits.slice(4, 7)
  const secondPart = digits.slice(7, 9)
  const thirdPart = digits.slice(9, 11)

  let result = '+7'

  if (operatorCode) result += `-(${operatorCode}`
  if (digits.length >= 4) result += ')'
  if (firstPart) result += `-${firstPart}`
  if (secondPart) result += `-${secondPart}`
  if (thirdPart) result += `-${thirdPart}`

  return result
}

function isValidPhone(phone: string): boolean {
  return PHONE_MASK.test(phone)
}

export interface BookingDraft {
  name: string
  phone: string
  comment: string
  accepted: boolean
}

interface BookingModalProps {
  isOpen: boolean
  mode?: 'popup' | 'modal'
  initialDraft?: BookingDraft
  onClose: () => void
  onOpenConsent: (draft: BookingDraft) => void
}

function BookingModal({ isOpen, mode = 'popup', initialDraft, onClose, onOpenConsent }: BookingModalProps) {
  const [name, setName] = useState(initialDraft?.name ?? '')
  const [phone, setPhone] = useState(initialDraft?.phone ?? '')
  const [comment, setComment] = useState(initialDraft?.comment ?? '')
  const [isPersonalDataAccepted, setIsPersonalDataAccepted] = useState(initialDraft?.accepted ?? false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isSuccess, setIsSuccess] = useState(false)
  const [error, setError] = useState('')
  const dialogRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    if (!isOpen || mode !== 'modal') return

    const dialog = dialogRef.current
    const previouslyFocused = document.activeElement
    const previousOverflow = document.body.style.overflow
    dialog?.showModal()
    document.body.style.overflow = 'hidden'

    return () => {
      dialog?.close()
      document.body.style.overflow = previousOverflow
      if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus()
    }
  }, [isOpen, mode])


  const handleClose = () => {
    if (isSubmitting) return
    setIsSuccess(false)
    onClose()
  }

  const handleNameChange = (e: ChangeEvent<HTMLInputElement>) => {
    setName(e.target.value)

    if (error) setError('')
  }

  const handlePhoneChange = (e: ChangeEvent<HTMLInputElement>) => {
    setPhone(formatPhone(e.target.value))

    if (error) setError('')
  }

  const handleCommentChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    setComment(e.target.value)

    if (error) setError('')
  }

  const handleConsentChange = (e: ChangeEvent<HTMLInputElement>) => {
    setIsPersonalDataAccepted(e.target.checked)

    if (error) setError('')
  }

  const handleOpenConsent = (event: MouseEvent<HTMLAnchorElement>) => {
    if (isSubmitting) {
      event.preventDefault()
      return
    }
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return

    onOpenConsent({ name, phone, comment, accepted: isPersonalDataAccepted })
  }

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()

    if (isSubmitting) return

    setError('')

    const trimmedName = name.trim()
    const trimmedPhone = phone.trim()
    const trimmedComment = comment.trim()

    if (!trimmedName) {
      return setError('Пожалуйста, укажите Ваше имя')
    }

    if (!trimmedPhone) {
      return setError('Пожалуйста, укажите номер телефона')
    }

    if (!isValidPhone(trimmedPhone)) {
      return setError(
        'Введите телефон в формате +7-(999)-999-99-99'
      )
    }

    if (!isPersonalDataAccepted) {
      return setError(
        'Необходимо согласиться на обработку персональных данных'
      )
    }

    try {
      setIsSubmitting(true)

      const response = await fetch('/api/booking', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: trimmedName,
          phone: trimmedPhone,
          comment: trimmedComment,
          consent: { accepted: isPersonalDataAccepted, version: bookingConsent.version },
        }),
      })

      let data: {
        success?: boolean
        message?: string
      }

      try {
        data = await response.json()
      } catch {
        throw new Error('Сервер вернул некорректный ответ')
      }

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || 'Не удалось отправить заявку'
        )
      }

      setIsSuccess(true)

      setName('')
      setPhone('')
      setComment('')
      setIsPersonalDataAccepted(false)
    } catch (err) {
      console.error('Booking error:', err)

      setError(
        err instanceof Error
          ? err.message
          : 'Не удалось отправить заявку'
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  if (!isOpen) return null

  const content = (
    <div className='booking-popup'>
      <div className='booking-popup__header'>
        <div>
          <h2 id='booking-title'>
            {isSuccess
              ? 'Заявка отправлена!'
              : 'Нужна помощь?'}
          </h2>

          <p id='booking-description'>
            {isSuccess
              ? 'Мы свяжемся с Вами в ближайшее время.'
              : 'Закажите обратный звонок и мы обязательно с Вами свяжемся'}
          </p>
        </div>

        <button
          className='booking-popup__close'
          type='button'
          onClick={handleClose}
          disabled={isSubmitting}
          aria-label='Закрыть'
        >
          &times;
        </button>
      </div>

      {!isSuccess && (
        <form
          className='booking-popup__form ym-hide-content'
          onSubmit={handleSubmit}
          noValidate
        >
          <input
            type='text'
            aria-label='Ваше имя'
            placeholder='Ваше имя *'
            value={name}
            onChange={handleNameChange}
            disabled={isSubmitting}
            autoComplete='name'
            required
            aria-required='true'
          />

          <input
            type='tel'
            aria-label='Номер телефона'
            placeholder='+7-(___)-___-__-__ *'
            value={phone}
            onChange={handlePhoneChange}
            disabled={isSubmitting}
            autoComplete='tel'
            inputMode='tel'
            maxLength={18}
            required
            aria-required='true'
          />

          <textarea
            aria-label='Комментарий'
            placeholder='Комментарий (необязательно)'
            value={comment}
            onChange={handleCommentChange}
            disabled={isSubmitting}
          />

          <label className='booking-popup__consent'>
            <input
              className='booking-popup__consent-input'
              type='checkbox'
              checked={isPersonalDataAccepted}
              onChange={handleConsentChange}
              disabled={isSubmitting}
              required
              aria-required='true'
            />

            <span
              className='booking-popup__consent-checkbox'
              aria-hidden='true'
            />

            <span className='booking-popup__consent-text'>
              Даю{' '}
              <Link
                to='/consent'
                state={{ fromBooking: true }}
                onClick={handleOpenConsent}
              >
                согласие на обработку персональных данных
              </Link>
            </span>
          </label>

          {error && (
            <p
              className='booking-popup__error'
              role='alert'
            >
              {error}
            </p>
          )}

          <button
            type='submit'
            disabled={isSubmitting}
          >
            {isSubmitting
              ? 'Отправляем...'
              : 'Заказать вызов'}
          </button>
        </form>
      )}

      {isSuccess && (
        <button
          className='booking-popup__success-button'
          type='button'
          onClick={handleClose}
        >
          Закрыть
        </button>
      )}
    </div>
  )

  if (mode === 'popup') return content

  return createPortal(
    <dialog
      ref={dialogRef}
      className='booking-dialog'
      aria-labelledby='booking-title'
      aria-describedby='booking-description'
      onCancel={(event) => {
        event.preventDefault()
        handleClose()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) handleClose()
      }}
    >
      {content}
    </dialog>,
    document.body,
  )
}

export default BookingModal
