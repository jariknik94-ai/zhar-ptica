import { domAnimation, LazyMotion } from 'framer-motion'
import { prerender } from 'react-dom/static'
import { StaticRouter } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'
import Home from './pages/Home/Home'
import PricePage from './pages/PricePage/PricePage'
import Politics from './pages/Politics/Politics'
import NotFound from './pages/NotFound/NotFound'

const pages = {
  '/': <Home />,
  '/price': <PricePage />,
  '/privacy': <Politics />,
  '/consent': <Politics showConsent />,
  '/404': <NotFound />,
}

// Render the same components as the client, without running effects, tracking or forms.
export async function renderPage(path: keyof typeof pages) {
  const { prelude } = await prerender(
    <HelmetProvider>
      <StaticRouter location={path}>
        <div data-prerendered="">
          <LazyMotion features={domAnimation} strict>
            {pages[path]}
          </LazyMotion>
        </div>
      </StaticRouter>
    </HelmetProvider>,
  )
  return new Response(prelude).text()
}
