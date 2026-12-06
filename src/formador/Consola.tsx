import { useEffect } from 'react'
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { ca } from '../i18n/ca'
import { Icona, Logo, Select, Tema, ToastProvider } from '../ui'
import { useGuia, useTemaNou } from '../tema' // TEMA-NOU
import { ShellGuia, type ItemNav } from './ShellGuia' // TEMA-NOU
import { useAuth } from './Auth'
import { useEstat } from './estat'
import { CursosProvider, useCursos } from './Cursos'
import Alumnes from './Alumnes'
import Avui from './Avui'
import FitxaAlumne from './FitxaAlumne'
import SenseSortida from './SenseSortida'
import Calendari from './Calendari'
import Compte from './Compte'
import Configuracio from './Configuracio'
import GestioCursos from './GestioCursos'
import Avisos from './Avisos'
import Informes from './Informes'
import Formadors from './Formadors'
import Auditoria from './Auditoria'

type Item = ItemNav
const ITEMS: Item[] = [
  { ruta: 'avui', clau: 'avui', icona: 'avui', grup: 'operativa' },
  { ruta: 'alumnes', clau: 'alumnes', icona: 'alumnes', grup: 'operativa' },
  { ruta: 'sense-sortida', clau: 'senseSortida', icona: 'sortida', grup: 'operativa' },
  { ruta: 'avisos', clau: 'avisos', icona: 'avisos', grup: 'operativa' },
  { ruta: 'informes', clau: 'informes', icona: 'informes', grup: 'gestio' },
  { ruta: 'calendari', clau: 'calendari', icona: 'calendari', grup: 'gestio' },
  { ruta: 'cursos', clau: 'cursos', icona: 'cursos', grup: 'gestio', admin: true },
  { ruta: 'formadors', clau: 'formadors', icona: 'formadors', grup: 'gestio', admin: true },
  { ruta: 'configuracio', clau: 'configuracio', icona: 'configuracio', grup: 'sistema' },
  { ruta: 'auditoria', clau: 'auditoria', icona: 'auditoria', grup: 'sistema', admin: true },
  { ruta: 'compte', clau: 'compte', icona: 'compte', grup: 'sistema' },
]

function SelectorCurs() {
  const { cursos, cursId, setCursId } = useCursos()
  if (cursos.length === 0) return <span className="text-[13px] text-text2">{ca.formador.capCurs}</span>
  return (
    <Select aria-label={ca.formador.cursTriat} value={cursId} onChange={(e) => setCursId(e.target.value)} className="w-48 sm:w-64">
      {cursos.map((c) => (
        <option key={c.id} value={c.id}>
          {c.nom}
          {c.actiu ? '' : ' (inactiu)'}
        </option>
      ))}
    </Select>
  )
}

const classeNav = ({ isActive }: { isActive: boolean }) =>
  `flex min-h-11 items-center rounded-xl px-3 text-[15px] font-semibold ${isActive ? 'bg-primari text-white' : 'text-text hover:bg-elevat'}`
const classeNavMobil = ({ isActive }: { isActive: boolean }) =>
  `flex min-h-12 shrink-0 items-center px-4 text-[14px] font-semibold ${isActive ? 'border-t-4 border-primari text-primari' : 'border-t-4 border-transparent text-text2'}`

export default function Consola() {
  const nou = useTemaNou() // TEMA-NOU
  const guia = useGuia() // TEMA-NOU
  const { esAdmin } = useAuth()
  const items = ITEMS.filter((i) => !i.admin || esAdmin)
  // A «Alumnes» el curs es tria a la pròpia pantalla (filtre i assignació), no a la capçalera
  const { pathname } = useLocation()
  const enAlumnes = pathname.includes('/alumnes') || pathname.includes('/sense-sortida')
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
        <Route path="sense-sortida" element={<SenseSortida />} />
        <Route path="avisos" element={<Avisos />} />
        <Route path="informes" element={<Informes />} />
        <Route path="formadors" element={esAdmin ? <Formadors /> : <Navigate to="/formador/avui" replace />} />
        <Route path="auditoria" element={esAdmin ? <Auditoria /> : <Navigate to="/formador/avui" replace />} />
        <Route path="*" element={<Navigate to="avui" replace />} />
      </Routes>
  )
  // TEMA-NOU · estètica «guia»: estructura pròpia (barra lateral, capçalera, calaix i barra inferior)
  if (guia) {
    return (
      <CursosProvider>
        <Tema mode="clar">
          <ToastProvider>
            <ShellGuia items={items} desti={desti} seccio={seccio} enAlumnes={enAlumnes}>{pantallaRutes}</ShellGuia>
          </ToastProvider>
        </Tema>
      </CursosProvider>
    )
  }
  return (
    <CursosProvider>
      <Tema mode="clar">
        <ToastProvider>
          <div className="flex min-h-dvh">
            <nav data-ui="nav" aria-label={ca.formador.barraLateral} className="no-imprimir hidden w-56 shrink-0 flex-col gap-1 border-r border-vora bg-targeta p-3 md:flex">
              <div className="mb-3 px-1"><Logo mida="menu" /></div>
              {items.map((i) => (
                <Link key={i.ruta} data-ui="nav-link" to={desti(i.ruta)} aria-current={seccio === i.ruta ? 'page' : undefined} className={classeNav({ isActive: seccio === i.ruta })}>
                  {nou ? <Icona nom={i.icona} className="h-[18px] w-[18px] shrink-0" /> : null}{/* TEMA-NOU */}
                  {ca.formador.nav[i.clau]}
                </Link>
              ))}
            </nav>
            <div className="flex min-w-0 flex-1 flex-col">
              <header data-ui="topbar" className="no-imprimir flex items-center justify-between gap-3 border-b border-vora bg-targeta px-4 py-2">
                <span className="md:hidden"><Logo mida="menu" /></span>
                {enAlumnes ? <span /> : <span className="hidden text-[13px] font-semibold text-text2 md:block">{ca.formador.cursTriat}</span>}
                {enAlumnes ? null : <SelectorCurs />}
              </header>
              <main key={seccio} data-ui="main" className="mx-auto w-full max-w-6xl flex-1 p-4 pb-24 sm:p-6 md:pb-6">
                {pantallaRutes}
              </main>
            </div>
          </div>
          <nav data-ui="nav-mobil" aria-label={ca.formador.barraLateral} className="no-imprimir fixed inset-x-0 bottom-0 z-40 flex overflow-x-auto border-t border-vora bg-targeta md:hidden">
            {items.map((i) => (
              <Link key={i.ruta} data-ui="nav-link" to={desti(i.ruta)} aria-current={seccio === i.ruta ? 'page' : undefined} className={classeNavMobil({ isActive: seccio === i.ruta })}>
                {nou ? <Icona nom={i.icona} className="h-5 w-5" /> : null}{/* TEMA-NOU */}
                {ca.formador.nav[i.clau]}
              </Link>
            ))}
          </nav>
        </ToastProvider>
      </Tema>
    </CursosProvider>
  )
}
