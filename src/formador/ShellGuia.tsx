import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ca } from '../i18n/ca'
import { Icona, Logo, type NomIcona } from '../ui'
import { iniciais } from '../ui/Grafics'
import { posaMode, useMode } from '../mode'
import { useAuth } from './Auth'
import { CercaGuia } from './CercaGuia'
import { useComptadors, type PendentsCurs } from './comptadors'
import { useCursos } from './Cursos'


// capçalera amb migues, cerca i menú d'usuari, i a mòbil calaix + barra superior + barra inferior.
export type ItemNav = { ruta: string; clau: string; icona: NomIcona; admin?: boolean; grup: 'operativa' | 'gestio' | 'sistema' }

const GRUPS: ItemNav['grup'][] = ['operativa', 'gestio', 'sistema']
const BARRA_INFERIOR = ['avui', 'incidencies', 'calendari', 'informes']

function CommutaMode() {
  const t = ca.formador.guia
  const mode = useMode()
  return (
    <div className="cp-mode">
      <Icona nom="sol" className="h-3.5 w-3.5" />
      <button type="button" role="switch" aria-checked={mode === 'fosc'} aria-label={t.canviaMode} className="cp-switch" onClick={() => posaMode(mode === 'fosc' ? 'clar' : 'fosc')}>
        <span />
      </button>
      <Icona nom="lluna" className="h-3.5 w-3.5" />
    </div>
  )
}

function SelectorCursGuia() {
  const { cursos, cursId, setCursId } = useCursos()
  const t = ca.formador
  if (cursos.length === 0) return null
  const actual = cursos.find((c) => c.id === cursId)
  return (
    <label className="cp-workspace">
      <span className="cp-cp" aria-hidden="true">CP</span>
      <span className="cp-ws-text">{actual?.nom ?? t.cursTriat}</span>
      <Icona nom="baixa" className="h-3.5 w-3.5 shrink-0" />
      <select aria-label={t.cursTriat} value={cursId} onChange={(e) => setCursId(e.target.value)}>
        {cursos.map((c) => <option key={c.id} value={c.id}>{c.nom}{c.actiu ? '' : ' (inactiu)'}</option>)}
      </select>
    </label>
  )
}

/** Bàner sota la capçalera: avisos i incidències pendents als altres cursos, amb enllaç directe. Es pot amagar fins que canviï. */
function AvisAltresCursos({ altres }: { altres: PendentsCurs[] }) {
  const t = ca.formador.guia
  const { cursos, setCursId } = useCursos()
  const navega = useNavigate()
  const signatura = altres.map((x) => `${x.cursId}:${x.avisos}:${x.incidencies}`).join('|')
  const [amagat, setAmagat] = useState(() => { try { return sessionStorage.getItem('cpm.altres.amagat') === signatura } catch { return false } })
  useEffect(() => { try { setAmagat(sessionStorage.getItem('cpm.altres.amagat') === signatura) } catch { setAmagat(false) } }, [signatura])
  if (altres.length === 0 || amagat) return null
  const nom = (id: string) => cursos.find((c) => c.id === id)?.nom ?? t.altresSenseCurs
  const va = (cursId: string, ruta: string) => { setCursId(cursId); navega(`/formador/${ruta}`) }
  const amaga = () => { setAmagat(true); try { sessionStorage.setItem('cpm.altres.amagat', signatura) } catch { /* no es recorda */ } }
  return (
    <div className="cp-altres no-imprimir" role="status" aria-label={t.altresEtiqueta}>
      <Icona nom="alerta" className="h-4 w-4 shrink-0" />
      <p>
        <strong>{t.altresTitol}</strong>{' '}
        {altres.map((x, k) => (
          <span key={x.cursId} className="cp-altres-curs">
            {k > 0 ? ' · ' : ''}{nom(x.cursId)}:{' '}
            {x.avisos > 0 ? <button type="button" onClick={() => va(x.cursId, 'avisos')}>{t.altresAvisos(x.avisos)}</button> : null}
            {x.avisos > 0 && x.incidencies > 0 ? ', ' : ''}
            {x.incidencies > 0 ? <button type="button" onClick={() => va(x.cursId, 'incidencies')}>{t.altresIncid(x.incidencies)}</button> : null}
          </span>
        ))}
      </p>
      <button type="button" className="cp-altres-tanca" aria-label={t.altresAmaga} title={t.altresAmaga} onClick={amaga}><Icona nom="tanca" className="h-4 w-4" /></button>
    </div>
  )
}

function MenuUsuari() {
  const { formador, surt, esAdmin } = useAuth()
  const t = ca.formador
  const [obert, setObert] = useState(false)
  const caixa = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!obert) return
    const clic = (e: PointerEvent) => { if (caixa.current && !caixa.current.contains(e.target as Node)) setObert(false) }
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') setObert(false) }
    document.addEventListener('pointerdown', clic)
    document.addEventListener('keydown', tecla)
    return () => { document.removeEventListener('pointerdown', clic); document.removeEventListener('keydown', tecla) }
  }, [obert])
  if (!formador) return null
  const rol = formador.rol === 'admin' ? t.rolAdmin : t.rolFormador
  return (
    <div className="cp-usuari" ref={caixa}>
      <button type="button" className="cp-usuari-boto" aria-haspopup="menu" aria-expanded={obert} aria-label={t.guia.usuari} onClick={() => setObert(!obert)}>
        <span className="cp-avatar cp-bg-navy" aria-hidden="true">{iniciais(formador.nom)}</span>
        <span className="cp-usuari-text"><strong>{formador.nom}</strong><span>{rol}</span></span>
        <Icona nom="baixa" className="cp-usuari-fletxa h-3.5 w-3.5" />
      </button>
      {obert ? (
        <div className="cp-popover cp-usuari-menu" role="menu">
          <div className="cp-usuari-cap">
            <span className="cp-avatar cp-avatar-l cp-bg-navy" aria-hidden="true">{iniciais(formador.nom)}</span>
            <span><strong>{formador.nom}</strong><span>{formador.email}</span></span>
          </div>
          <hr />
          <Link role="menuitem" to="/formador/compte" onClick={() => setObert(false)}><Icona nom="compte" className="h-4 w-4" />{t.nav.compte}</Link>
          <Link role="menuitem" to="/formador/configuracio" onClick={() => setObert(false)}><Icona nom="configuracio" className="h-4 w-4" />{t.nav.configuracio}</Link>
          {esAdmin ? <Link role="menuitem" to="/formador/auditoria" onClick={() => setObert(false)}><Icona nom="auditoria" className="h-4 w-4" />{t.nav.auditoria}</Link> : null}
          <hr />
          <button role="menuitem" type="button" className="cp-surt" onClick={() => void surt()}><Icona nom="sortida" className="h-4 w-4" />{t.tancaSessio}</button>
          <p className="cp-versio">{t.guia.versio}</p>
        </div>
      ) : null}
    </div>
  )
}

export function ShellGuia({ items, desti, seccio, children }: {
  items: ItemNav[]; desti: (ruta: string) => string; seccio: string; children: ReactNode
}) {
  const t = ca.formador
  const { pathname } = useLocation()
  const { cursId } = useCursos()
  const comptadors = useComptadors(cursId)
  const [rail, setRail] = useState(() => { try { return localStorage.getItem('cpm.guia.rail') === '1' } catch { return false } })
  const [calaix, setCalaix] = useState(false)
  const canviaRail = () => { const n = !rail; setRail(n); try { localStorage.setItem('cpm.guia.rail', n ? '1' : '0') } catch { /* no es recorda */ } }
  useEffect(() => setCalaix(false), [pathname])
  useEffect(() => {
    if (!calaix) return
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') setCalaix(false) }
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [calaix])

  const actual = items.find((i) => i.ruta === seccio)
  const titol = actual ? t.nav[actual.clau] : t.guia.arrel
  const compta = (ruta: string): { n: number | null; to: 'gris' | 'orange' | 'blau' } =>
    ruta === 'alumnes' ? { n: comptadors.alumnes, to: 'gris' }
      : ruta === 'incidencies' ? { n: comptadors.incidencies, to: 'orange' }
        : ruta === 'avisos' ? { n: comptadors.avisos, to: 'blau' }
          : { n: null, to: 'gris' }
  const pantalles = items.map((i) => ({ ruta: i.ruta, text: t.nav[i.clau], icona: i.icona }))

  const enllac = (i: ItemNav) => {
    const c = compta(i.ruta)
    const text = t.nav[i.clau]
    return (
      <Link key={i.ruta} to={desti(i.ruta)} className="cp-nav-link" data-tip={text} aria-current={seccio === i.ruta ? 'page' : undefined}>
        <Icona nom={i.icona} className="h-[18px] w-[18px] shrink-0" />
        <span className="cp-nav-text">{text}</span>
        {c.n ? <span className="cp-nav-compta" data-to={c.to}>{c.n}</span> : null}
      </Link>
    )
  }

  return (
    <div className="cp-app" data-rail={rail || undefined}>
      <aside className="cp-sidebar no-imprimir" data-obert={calaix || undefined} aria-label={t.barraLateral}>
        <div className="cp-brand">
          <Link to={desti('avui')} className="cp-logo" aria-label={ca.comu.centre}><Logo mida="menu" /></Link>
          <span className="cp-iso" aria-hidden="true"><img src={`${import.meta.env.BASE_URL}logo-ocell.png`} alt="" /></span>
          <button type="button" className="cp-colapsa" aria-label={rail ? t.guia.desplega : t.guia.plega} onClick={canviaRail}>
            <Icona nom={rail ? 'desplega' : 'plega'} className="h-[18px] w-[18px]" />
          </button>
          <button type="button" className="cp-tanca-calaix" aria-label={t.guia.tancaMenu} onClick={() => setCalaix(false)}><Icona nom="tanca" className="h-5 w-5" /></button>
        </div>
        <div className="cp-calaix-curs"><SelectorCursGuia /></div>
        <nav className="cp-nav" aria-label={t.barraLateral}>
          {GRUPS.map((g, k) => {
            const del = items.filter((i) => i.grup === g)
            if (del.length === 0) return null
            return (
              <div key={g} className="cp-nav-grup">
                {k > 0 ? <hr /> : null}
                <p className="cp-nav-etiqueta">{t.guia.grups[g]}</p>
                {del.map(enllac)}
              </div>
            )
          })}
        </nav>
        <div className="cp-sidebar-peu"><CommutaMode /></div>
      </aside>
      <div className="cp-calaix-fons" data-visible={calaix || undefined} onClick={() => setCalaix(false)} aria-hidden="true" />

      <div className="cp-principal">
        <header className="cp-capcalera no-imprimir">
          <button type="button" className="cp-hamb" aria-label={t.guia.obreMenu} aria-expanded={calaix} onClick={() => setCalaix(true)}><Icona nom="menu" className="h-5 w-5" /></button>
          <span className="cp-emblema" aria-hidden="true"><img src={`${import.meta.env.BASE_URL}logo-ocell.png`} alt="" /></span>
          <nav className="cp-migues" aria-label="Ruta">
            <span>{t.guia.arrel}</span><Icona nom="dreta" className="h-3.5 w-3.5" /><strong aria-current="page">{titol}</strong>
          </nav>
          <CercaGuia pantalles={pantalles} desti={desti} />
          <div className="cp-accions">
            <SelectorCursGuia />
            <Link to="/formador/avisos" className="cp-icona-boto" aria-label={comptadors.avisosGlobals ? t.guia.campanaNous(comptadors.avisosGlobals) : t.guia.campana}>
              <Icona nom="avisos" className="h-[18px] w-[18px]" />
              {comptadors.avisosGlobals ? <span className="cp-punt-alerta" /> : null}
            </Link>
            <span className="cp-mode-mobil"><CommutaMode /></span>
            <MenuUsuari />
          </div>
        </header>
        <AvisAltresCursos altres={comptadors.altres} />
        <main key={seccio} data-ui="main" className="cp-contingut">{children}</main>
      </div>

      <nav className="cp-bottombar no-imprimir" aria-label={t.barraLateral}>
        {BARRA_INFERIOR.map((r) => items.find((i) => i.ruta === r)).filter((i): i is ItemNav => !!i).map((i) => {
          const c = compta(i.ruta)
          return (
            <Link key={i.ruta} to={desti(i.ruta)} aria-current={seccio === i.ruta ? 'page' : undefined}>
              <span className="cp-bb-icona"><Icona nom={i.icona} className="h-5 w-5" />{c.n && c.to !== 'gris' ? <span className="cp-nav-compta" data-to={c.to}>{c.n}</span> : null}</span>
              {t.nav[i.clau]}
            </Link>
          )
        })}
        <button type="button" onClick={() => setCalaix(true)}><span className="cp-bb-icona"><Icona nom="mes" className="h-5 w-5" /></span>{t.guia.mes}</button>
      </nav>
    </div>
  )
}
