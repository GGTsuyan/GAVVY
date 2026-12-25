import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { App, pageIn } from './App.jsx'
import './styles/index.css'

const root = document.getElementById('root')
const app = <StrictMode><App start={pageIn(location.pathname)} /></StrictMode>
// The build writes each page as finished HTML (scripts/prerender.mjs); in development it starts empty
if (root.firstElementChild) hydrateRoot(root, app)
else createRoot(root).render(app)
