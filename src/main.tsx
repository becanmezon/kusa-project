import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// 起動できた印（index.html の「起動できないときの保険」に知らせる）。少し待ってから消す
setTimeout(() => {
  (window as unknown as { __kusaBooted?: () => void }).__kusaBooted?.()
}, 5000)
