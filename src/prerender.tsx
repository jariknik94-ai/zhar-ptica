import { prerender } from 'react-dom/static'
import { StaticRouter } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'
import Home from './pages/Home/Home'
import PricePage from './pages/PricePage/PricePage'

// Render the same components as the client, without running effects, tracking or forms.
export async function renderPage(path: '/' | '/price') {
  const Page = path === '/' ? Home : PricePage
  const { prelude } = await prerender(
    <HelmetProvider>
      <StaticRouter location={path}>
        <div data-prerendered="">
          <Page />
        </div>
      </StaticRouter>
    </HelmetProvider>,
  )
  return new Response(prelude).text()
}
