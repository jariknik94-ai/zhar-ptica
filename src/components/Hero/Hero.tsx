import { motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Reveal from '../Reveal/Reveal'
import './Hero.scss'
import HeroHoliday from './HeroHoliday'

interface HeroProps {
  onBookingClick: () => void
}

// Московское время. Правая граница исключена, поэтому 31 января входит целиком.
const holidayStart = Date.parse('2026-12-31T00:00:00+03:00')
const holidayEnd = Date.parse('2027-02-01T00:00:00+03:00')
const maxTimeout = 2 ** 31 - 1

function isHolidayTime(now = Date.now()) {
  return now >= holidayStart && now < holidayEnd
}

function Hero({ onBookingClick }: HeroProps) {
  const [offset, setOffset] = useState(0)
  const [showHoliday, setShowHoliday] = useState(isHolidayTime)
  const navigate = useNavigate()

  useEffect(() => {
    let timer = window.setTimeout(syncHoliday, 0)

    function syncHoliday() {
      window.clearTimeout(timer)
      const now = Date.now()
      setShowHoliday(isHolidayTime(now))

      const nextChange = now < holidayStart ? holidayStart : holidayEnd
      if (now < nextChange) {
        timer = window.setTimeout(syncHoliday, Math.min(nextChange - now, maxTimeout))
      }
    }

    document.addEventListener('visibilitychange', syncHoliday)
    window.addEventListener('pageshow', syncHoliday)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', syncHoliday)
      window.removeEventListener('pageshow', syncHoliday)
    }
  }, [])

  useEffect(() => {
    let ticking = false
    let latestValue = 0

    const handleScroll = () => {
      latestValue = window.scrollY * 0.3

      if (!ticking) {
        ticking = true

        window.requestAnimationFrame(() => {
          setOffset(latestValue)
          ticking = false
        })
      }
    }

    window.addEventListener('scroll', handleScroll, {
      passive: true
    })

    return () => {
      window.removeEventListener('scroll', handleScroll)
    }
  }, [])

  return (
    <section className={showHoliday ? 'hero hero--holiday' : 'hero'}>

      {/* Параллакс фонового свечения */}
      <div
        className='hero-light'
        style={{
          transform: `translate3d(0, ${offset}px, 0)`,
          willChange: 'transform'
        }}
      />

      <div className='container hero-content'>
        <div className='hero-copy'>
          {/* Заголовок */}
          <Reveal direction='up'>
            <motion.h1
              initial={{ opacity: 0, y: 40 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.9,
                ease: 'easeOut'
              }}
            >
              Премиальная реставрация
              пухоперьевых изделий
            </motion.h1>
          </Reveal>

          {/* Описание */}
          <Reveal direction='up' delay={0.2}>
            <motion.p
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.8,
                delay: 0.2
              }}
            >
              Возвращаем мягкость, чистоту и комфорт вашим
              подушкам, одеялам и перинам. Работаем с 2011 года.
            </motion.p>
          </Reveal>

          {/* Основные действия */}
          <Reveal direction='up' delay={0.35}>
            <motion.div
              className='hero-actions'
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.7,
                delay: 0.35
              }}
            >
              {/* Обратный звонок */}
              <div className='hero-action'>
                <button
                  className='cta-price-btn cta-primary'
                  type='button'
                  onClick={onBookingClick}
                >
                  Заказать обратный звонок
                </button>
              </div>

              {/* Прайс-лист */}
              <div className='hero-action hero-price-action'>
                <button
                  className='cta-price-btn cta-secondary'
                  type='button'
                  onClick={() => navigate('/price')}
                >
                  Посмотреть цены
                </button>

                <span className='hero-note'>
                  Подушки · Одеяла · Перины
                </span>
              </div>
            </motion.div>
          </Reveal>
        </div>

        {showHoliday && <HeroHoliday />}
      </div>

    </section>
  )
}

export default Hero
