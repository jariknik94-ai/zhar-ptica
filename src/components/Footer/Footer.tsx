import type { Ref } from 'react'
import { Link } from 'react-router-dom'
import { openAnalyticsSettings } from '../../data/analyticsConsent'
import './Footer.scss'

function Footer({ ref }: { ref?: Ref<HTMLElement> }) {
  const currentYear = new Date().getFullYear()

  return (
    <footer className="footer" ref={ref}>
      <div className="container footer__inner">

        <div className="footer__brand">
          <h3>Ателье «Жар птица»</h3>
          <p className="footer__desc">
            Реставрация пухоперьевых изделий премиального качества
          </p>
        </div>

        <div className="footer__meta">
          <span>© 2011–{currentYear} Все права защищены</span>
        </div>

        <div className="footer__cookies">
          <Link to="/privacy">
            Политика обработки персональных данных
          </Link>
          <button
            type="button"
            onClick={(event) => window.dispatchEvent(new CustomEvent(openAnalyticsSettings, { detail: event.currentTarget }))}
          >
            Настройки аналитики
          </button>
        </div>

      </div>
    </footer>
  )
}

export default Footer
