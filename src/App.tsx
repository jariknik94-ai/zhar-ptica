import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { domAnimation, LazyMotion } from 'framer-motion'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'

import CookiePopup from './components/CookiePopup/CookiePopup'
import ScrollToTop from './components/ScrollToTop/ScrollToTop'
import { readAnalyticsConsent } from './data/analyticsConsent'
import { recordPageView } from './data/siteStatistics'

const Home = lazy(() => import('./pages/Home/Home'))
const PricePage = lazy(() => import('./pages/PricePage/PricePage.tsx'))
const Politics = lazy(() => import('./pages/Politics/Politics'))
const StatisticsPage = lazy(() => import('./pages/StatisticsPage/StatisticsPage'))
const NotFound = lazy(() => import('./pages/NotFound/NotFound'))

function LegacyPoliticsRedirect() {
  const { search, hash } = useLocation()

  return <Navigate to={{ pathname: '/privacy', search, hash }} replace />
}

function AppContent() {
  const { pathname } = useLocation()
  const page = pathname.toLowerCase().replace(/\/+$/, '') || '/'
  const lastPage = useRef('')
  const [analyticsVisible, setAnalyticsVisible] = useState(() => readAnalyticsConsent() === null)

  useEffect(() => {
    if (lastPage.current === page) return
    lastPage.current = page

    recordPageView(page)
  }, [page])

  useEffect(() => {
    // Читаем сохранённую тему и применяем её ко всему документу.
    const savedTheme = localStorage.getItem('theme')
    document.documentElement.dataset.theme =
      savedTheme === 'light' ? 'light' : 'dark'
  }, [])

  return (
    <>
      <Suspense fallback={null}>
        <Routes>
          <Route path='/' element={<Home analyticsVisible={analyticsVisible} />} />
          <Route path='/price' element={<PricePage />} />
          <Route path='/privacy' element={<Politics />} />
          <Route path='/consent' element={<Politics showConsent />} />
          <Route path='/stats' element={<StatisticsPage />} />
          <Route path='/politics' element={<LegacyPoliticsRedirect />} />
          <Route path='*' element={<NotFound />} />
        </Routes>
        <ScrollToTop />
      </Suspense>

      {page !== '/stats' && <CookiePopup visible={analyticsVisible} setVisible={setAnalyticsVisible} />}
    </>
  )
}

function App() {
  return (
    <BrowserRouter>
      <LazyMotion features={domAnimation} strict>
        <AppContent />
      </LazyMotion>
    </BrowserRouter>
  )
}

export default App
