import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/bricolage-grotesque/latin-600.css'
import '@fontsource/source-sans-3/latin-400.css'
import '@fontsource/source-sans-3/latin-600.css'
import './styles/global.css'
import { applyHardwareClass } from './lib/hardware'
import App from './App.tsx'

// Low-power machines get opaque panels and no backdrop blur (see tokens.css).
applyHardwareClass()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
