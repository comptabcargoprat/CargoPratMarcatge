import { useEffect } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Tema, ToastProvider } from '../ui'
import { ShellGuia, type ItemNav } from './ShellGuia'
import { useAuth } from './Auth'
import { useEstat } from './estat'
import { CursosProvider } from './Cursos'
import Alumnes from './Alumnes'
import Avui from './Avui'
import Marcatges from './Marcatges'
import QrPorta from './QrPorta'
import FitxaAlumne from './FitxaAlumne'
import Incidencies from './Incidencies'
import Calendari from './Calendari'
import Compte from './Compte'
import Configuracio from './Configuracio'
import GestioCursos from './GestioCursos'
import Avisos from './Avisos'
import Informes from './Informes'
import Formadors from './Formadors'
import Auditoria from './Auditoria'
import Diagnostic from './Diagnostic'

type Item = ItemNav
const ITEMS: Item[] = [
  { ruta: 'qr', clau: 'qr', icona: 'qr', grup: 'operativa' },
  { ruta: 'avui', clau: 'avui', icona: 'avui', grup: 'operativa' },
  { ruta: 'marcatges', clau: 'marcatges', icona: 'marcatges', grup: 'operativa' },
  { ruta: 'incidencies', clau: 'senseSortida', icona: 'sortida', grup: 'operativa' },
  { ruta: 'avisos', clau: 'avisos', icona: 'avisos', grup: 'operativa' },
  { ruta: 'alumnes', clau: 'alumnes', icona: 'alumnes', grup: 'gestio' },
  { ruta: 'informes', clau: 'informes', icona: 'informes', grup: 'gestio' },
  { ruta: 'calendari', clau: 'calendari', icona: 'calendari', grup: 'gestio' },
  { ruta: 'cursos', clau: 'cursos', icona: 'cursos', grup: 'gestio', admin: true },
  { ruta: 'formadors', clau: 'formadors', icona: 'formadors', grup: 'gestio', admin: true },
  { ruta: 'configuracio', clau: 'configuracio', icona: 'configuracio', grup: 'sistema' },
  { ruta: 'auditoria', clau: 'auditoria', icona: 'auditoria', grup: 'sistema', admin: true },
  { ruta: 'diagnostic', clau: 'diagnostic', icona: 'diagnostic', grup: 'sistema', admin: true },
  { ruta: 'compte', clau: 'compte', icona: 'compte', grup: 'sistema' },
]

/** Enllaços antics (`/sense-sortida?alumne=…`) cap a la pantalla renomenada. */
function RedirigeIncidencies() {
  const { search } = useLocation()
  return <Navigate to={`/formador/incidencies${search}`} replace />
}

export default function Consola() {
  const { esAdmin } = useAuth()
  const items = ITEMS.filter((i) => !i.admin || esAdmin)
  const { pathname } = useLocation()
  // En tornar a una secció s'obre on s'havia deixat (p. ex. la fitxa d'un alumne); si ja hi ets, el menú porta a l'inici
  const seccio = pathname.split('/')[2] ?? ''
  const [rutes, setRutes] = useEstat<Record<string, string>>('rutes', {})
  useEffect(() => {
    if (seccio && rutes[seccio] !== pathname) setRutes({ ...rutes, [seccio]: pathname })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname])
  const desti = (ruta: string) => (seccio === ruta ? `/formador/${ruta}` : rutes[ruta] ?? `/formador/${ruta}`)
  const pantallaRutes = (
      <Routes>
        <Route index element={<Navigate to="avui" replace />} />
        <Route path="configuracio" element={<Configuracio />} />
        <Route path="compte" element={<Compte />} />
        <Route path="cursos" element={<GestioCursos />} />
        <Route path="calendari" element={<Calendari />} />
        <Route path="alumnes" element={<Alumnes />} />
        <Route path="alumnes/:id" element={<FitxaAlumne />} />
        <Route path="avui" element={<Avui />} />
        <Route path="qr" element={<QrPorta />} />
        <Route path="marcatges" element={<Marcatges />} />
        <Route path="incidencies" element={<Incidencies />} />
        <Route path="sense-sortida" element={<RedirigeIncidencies />} />
        <Route path="avisos" element={<Avisos />} />
        <Route path="informes" element={<Informes />} />
        <Route path="formadors" element={esAdmin ? <Formadors /> : <Navigate to="/formador/avui" replace />} />
        <Route path="auditoria" element={esAdmin ? <Auditoria /> : <Navigate to="/formador/avui" replace />} />
        <Route path="diagnostic" element={esAdmin ? <Diagnostic /> : <Navigate to="/formador/avui" replace />} />
        <Route path="*" element={<Navigate to="avui" replace />} />
      </Routes>
  )
  return (
    <CursosProvider>
      <Tema mode="clar">
        <ToastProvider>
          <ShellGuia items={items} desti={desti} seccio={seccio}>{pantallaRutes}</ShellGuia>
        </ToastProvider>
      </Tema>
    </CursosProvider>
  )
}
