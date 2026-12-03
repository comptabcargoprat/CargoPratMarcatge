import { useEffect } from 'react'
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { ca } from '../i18n/ca'
import { Empty, Logo, Select, Tema, ToastProvider } from '../ui'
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

type Item = { ruta: string; clau: string; admin?: boolean }
const ITEMS: Item[] = [
  { ruta: 'avui', clau: 'avui' },
  { ruta: 'alumnes', clau: 'alumnes' },
  { ruta: 'sense-sortida', clau: 'senseSortida' },
  { ruta: 'avisos', clau: 'avisos' },
  { ruta: 'informes', clau: 'informes' },
  { ruta: 'calendari', clau: 'calendari' },
  { ruta: 'cursos', clau: 'cursos', admin: true },
  { ruta: 'formadors', clau: 'formadors', admin: true },
  { ruta: 'configuracio', clau: 'configuracio' },
  { ruta: 'auditoria', clau: 'auditoria', admin: true },
  { ruta: 'compte', clau: 'compte' },
]

function Properament({ clau }: { clau: string }) {
  return (
    <div className="grid gap-4">
      <h1 className="text-2xl font-bold">{ca.formador.nav[clau]}</h1>
      <Empty titol={ca.formador.nav[clau]} text={ca.formador.properament} />
    </div>
  )
}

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
  return (
    <CursosProvider>
      <Tema mode="clar">
        <ToastProvider>
          <div className="flex min-h-dvh">
            <nav aria-label={ca.formador.barraLateral} className="no-imprimir hidden w-56 shrink-0 flex-col gap-1 border-r border-vora bg-targeta p-3 md:flex">
              <div className="mb-3 px-1"><Logo mida="menu" /></div>
              {items.map((i) => (
                <Link key={i.ruta} to={desti(i.ruta)} aria-current={seccio === i.ruta ? 'page' : undefined} className={classeNav({ isActive: seccio === i.ruta })}>
                  {ca.formador.nav[i.clau]}
                </Link>
              ))}
            </nav>
            <div className="flex min-w-0 flex-1 flex-col">
              <header className="no-imprimir flex items-center justify-between gap-3 border-b border-vora bg-targeta px-4 py-2">
                <span className="md:hidden"><Logo mida="menu" /></span>
                {enAlumnes ? <span /> : <span className="hidden text-[13px] font-semibold text-text2 md:block">{ca.formador.cursTriat}</span>}
                {enAlumnes ? null : <SelectorCurs />}
              </header>
              <main className="mx-auto w-full max-w-6xl flex-1 p-4 pb-24 sm:p-6 md:pb-6">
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
                  {ITEMS.filter((i) => !['configuracio', 'compte', 'cursos', 'calendari', 'alumnes', 'avui', 'senseSortida'].includes(i.clau)).map((i) => (
                    <Route key={i.ruta} path={`${i.ruta}/*`} element={<Properament clau={i.clau} />} />
                  ))}
                  <Route path="*" element={<Navigate to="avui" replace />} />
                </Routes>
              </main>
            </div>
          </div>
          <nav aria-label={ca.formador.barraLateral} className="no-imprimir fixed inset-x-0 bottom-0 z-40 flex overflow-x-auto border-t border-vora bg-targeta md:hidden">
            {items.map((i) => (
              <Link key={i.ruta} to={desti(i.ruta)} aria-current={seccio === i.ruta ? 'page' : undefined} className={classeNavMobil({ isActive: seccio === i.ruta })}>
                {ca.formador.nav[i.clau]}
              </Link>
            ))}
          </nav>
        </ToastProvider>
      </Tema>
    </CursosProvider>
  )
}
