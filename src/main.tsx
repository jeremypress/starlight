import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { PALETTE } from '../design/palette.ts'

// Lets CSS use the palette's background color (the area around the game canvas)
document.documentElement.style.setProperty('--space', PALETTE.space)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
