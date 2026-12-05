import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import Inici from './alumne/Inici'
import Mobil from './alumne/Mobil'
import Pc from './alumne/Pc'
import Formador from './formador/Index'
import Kit from './Kit'
import { AlternaTema } from './ui' // TEMA-NOU

// HashRouter: GitHub Pages no té reescriptura de rutes.
export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route path="/" element={<Inici />} />
        <Route path="/q/:tokenPorta" element={<Mobil />} />
        <Route path="/pc/:tokenPc" element={<Pc />} />
        <Route path="/formador/*" element={<Formador />} />
        <Route path="/kit" element={<Kit />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <AlternaTema /> {/* TEMA-NOU */}
    </HashRouter>
  )
}
