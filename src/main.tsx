import React from 'react'
import ReactDOM from 'react-dom/client'
import { HelmetProvider } from 'react-helmet-async'

import App from './App'
import './styles/global.scss'

// На готовых страницах отдельный контейнер сохраняет исходный HTML до запуска маршрута.
const mount = document.getElementById('app') ?? document.getElementById('root')!

ReactDOM.createRoot(mount).render(
  <React.StrictMode>
    <HelmetProvider>
      <App />
    </HelmetProvider>
  </React.StrictMode>
)
