import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import './styles.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
)

// iPhone only shows :active (tap feedback) when the page listens for touches
document.addEventListener('touchstart', () => {}, { passive: true })

// The app opens from the copy saved on the phone (fast, works offline). A new version downloads in
// the background; switch to it right away if the app only just opened, otherwise the next time
// you come back to it, so nothing reloads while you're using it.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  const opened = Date.now()
  const hadWorker = !!navigator.serviceWorker.controller
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}))
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadWorker) return // first install: this page is already the newest
    if (Date.now() - opened < 6000) { location.reload(); return }
    const onShow = () => { if (!document.hidden) location.reload() }
    document.addEventListener('visibilitychange', onShow)
  })
}
