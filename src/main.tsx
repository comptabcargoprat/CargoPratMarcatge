import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './index.css'
import './tema.nou.css' // TEMA-NOU
import './tema.vidre.css' // TEMA-NOU
import './tema.guia.css' // TEMA-NOU

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
