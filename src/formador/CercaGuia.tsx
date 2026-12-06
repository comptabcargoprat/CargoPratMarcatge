import { useEffect, useId, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ca } from '../i18n/ca'
import { supabase } from '../lib/supabase'
import { Badge, Icona, type NomIcona } from '../ui'
import { useCursos } from './Cursos'

// TEMA-NOU · Barra de cerca de la capçalera (estètica «guia»): alumnes i pantalles, amb àmbit i ⌘K.
type Alumne = { id: string; num: number; nom: string; estat: 'actiu' | 'baixa' }
export type Pantalla = { ruta: string; text: string; icona: NomIcona }
type Opcio = { clau: string; text: string; sub?: string; icona?: NomIcona; baixa?: boolean; va: () => void }

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

export function CercaGuia({ pantalles, desti }: { pantalles: Pantalla[]; desti: (ruta: string) => string }) {
  const t = ca.formador.guia
  const nav = useNavigate()
  const { cursId } = useCursos()
  const id = useId()
  const camp = useRef<HTMLInputElement>(null)
  const caixa = useRef<HTMLDivElement>(null)
  const seq = useRef(0)
  const [q, setQ] = useState('')
  const [obert, setObert] = useState(false)
  const [ambit, setAmbit] = useState<'global' | 'curs'>('global')
  const [alumnes, setAlumnes] = useState<Alumne[]>([])
  const [actiu, setActiu] = useState(0)

  // Drecera Ctrl/⌘ + K
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        camp.current?.focus()
        setObert(true)
      }
    }
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [])

  // Tanca en clicar fora
  useEffect(() => {
    const f = (e: PointerEvent) => { if (caixa.current && !caixa.current.contains(e.target as Node)) setObert(false) }
    document.addEventListener('pointerdown', f)
    return () => document.removeEventListener('pointerdown', f)
  }, [])

  // Cerca d'alumnes (amb espera i protecció contra respostes antigues)
  useEffect(() => {
    const text = q.trim().replace(/[%_,()\\]/g, ' ').trim()
    if (text.length < 2) { setAlumnes([]); return }
    const mine = ++seq.current
    const espera = window.setTimeout(async () => {
      let qb = supabase.from('alumnes').select('id,num,nom,estat').order('nom').limit(6)
      qb = /^\d+$/.test(text) ? qb.eq('num', Number(text)) : qb.ilike('nom', `%${text}%`)
      if (ambit === 'curs' && cursId) qb = qb.eq('curs_id', cursId)
      const r = await qb
      if (mine === seq.current && !r.error) setAlumnes(r.data as Alumne[])
    }, 220)
    return () => window.clearTimeout(espera)
  }, [q, ambit, cursId])

  const tanca = () => { setObert(false); setQ(''); setAlumnes([]); camp.current?.blur() }
  const nq = norm(q.trim())
  const opcions: Opcio[] = [
    ...(ambit === 'global' && nq ? pantalles.filter((p) => norm(p.text).includes(nq)).map((p) => ({ clau: `p-${p.ruta}`, text: p.text, icona: p.icona, va: () => { nav(desti(p.ruta)); tanca() } })) : []),
    ...alumnes.map((a) => ({ clau: `a-${a.id}`, text: a.nom, sub: `#${a.num}`, baixa: a.estat === 'baixa', va: () => { nav(`/formador/alumnes/${a.id}`); tanca() } })),
  ]
  const nPant = opcions.filter((o) => o.clau.startsWith('p-')).length
  const iActiu = Math.min(actiu, Math.max(opcions.length - 1, 0))

  const tecla = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setObert(true); setActiu((iActiu + 1) % Math.max(opcions.length, 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActiu((iActiu - 1 + opcions.length) % Math.max(opcions.length, 1)) }
    else if (e.key === 'Enter' && opcions[iActiu]) { e.preventDefault(); opcions[iActiu].va() }
    else if (e.key === 'Escape') tanca()
  }

  const fila = (o: Opcio, i: number) => (
    <li key={o.clau} id={`${id}-${i}`} role="option" aria-selected={i === iActiu} className="cp-opcio" data-actiu={i === iActiu || undefined}
      onPointerDown={(e) => e.preventDefault()} onClick={o.va} onMouseEnter={() => setActiu(i)}>
      {o.icona ? <Icona nom={o.icona} className="h-4 w-4 shrink-0" /> : <span className="cp-avatar cp-avatar-s cp-bg-navy" aria-hidden="true">{o.text.slice(0, 1).toUpperCase()}</span>}
      <span className="cp-opcio-text">{o.text}</span>
      {o.sub ? <span className="cp-opcio-sub">{o.sub}</span> : null}
      {o.baixa ? <Badge to="ne">{ca.alumnes.baixa}</Badge> : null}
    </li>
  )

  return (
    <div className="cp-cerca" ref={caixa}>
      <div className="cp-cerca-barra" data-focus={obert || undefined}>
        <Icona nom="cerca" className="h-4 w-4 shrink-0 cp-cerca-lupa" />
        <input
          ref={camp} type="search" value={q} placeholder={t.cerca} aria-label={t.cercaEtiqueta}
          role="combobox" aria-expanded={obert && q.trim().length > 0} aria-controls={`${id}-llista`} aria-activedescendant={opcions.length ? `${id}-${iActiu}` : undefined}
          onFocus={() => setObert(true)} onChange={(e) => { setQ(e.target.value); setObert(true); setActiu(0) }} onKeyDown={tecla}
        />
        <button type="button" className="cp-cerca-ambit" aria-label={t.ambitCanvia} onClick={() => setAmbit(ambit === 'global' ? 'curs' : 'global')}>
          <Icona nom="filtre" className="h-3.5 w-3.5" />{ambit === 'global' ? t.ambitGlobal : t.ambitCurs}
        </button>
        <kbd className="cp-kbd" aria-hidden="true">Ctrl K</kbd>
      </div>
      {obert && q.trim().length > 0 ? (
        <div className="cp-popover cp-resultats">
          <ul id={`${id}-llista`} role="listbox" aria-label={t.cercaEtiqueta}>
            {nPant > 0 ? <li role="presentation" className="cp-grup-etiqueta">{t.cercaPantalles}</li> : null}
            {opcions.slice(0, nPant).map((o, i) => fila(o, i))}
            {opcions.length > nPant ? <li role="presentation" className="cp-grup-etiqueta">{t.cercaAlumnes}</li> : null}
            {opcions.slice(nPant).map((o, i) => fila(o, i + nPant))}
            {opcions.length === 0 ? <li role="presentation" className="cp-buit">{q.trim().length < 2 ? t.cercaMin : t.cercaCap}</li> : null}
          </ul>
        </div>
      ) : null}
    </div>
  )
}
