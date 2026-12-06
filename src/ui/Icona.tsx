import { useTemaNou } from '../tema'
import { LUCIDE } from './lucide'

// Les icones marcades amb TEMA-NOU només existeixen a la nova estètica (Lucide, traç 1,5).
export type NomIcona =
  | 'ok' | 'rellotge' | 'alerta' | 'espera' | 'info' | 'punt' | 'tanca' | 'calendari'
  | 'avui' | 'alumnes' | 'sortida' | 'avisos' | 'informes' | 'cursos' | 'formadors' | 'configuracio' | 'auditoria' | 'compte' // TEMA-NOU
  | 'esquerra' | 'dreta' | 'enrere' // TEMA-NOU
  | 'entra' | 'assistit' | 'absent' | 'cerca' | 'baixa' | 'amunt' | 'menu' | 'mes' | 'sol' | 'lluna' | 'plega' | 'desplega' | 'filtre' // TEMA-NOU

const TRACES: Partial<Record<NomIcona, string>> = {
  ok: 'M5 13l4 4L19 7',
  rellotge: 'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
  alerta: 'M12 8v5m0 3.5v.01M10.3 3.9L2.5 17.5a2 2 0 0 0 1.7 3h15.6a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
  espera: 'M7 4h10M7 20h10M8 4c0 5 4 5 4 8s-4 3-4 8m8-16c0 5-4 5-4 8s4 3 4 8',
  info: 'M12 11v6m0-10v.01M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
  punt: 'M12 12m-2 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  tanca: 'M6 6l12 12M18 6L6 18',
  calendari: 'M8 3v3m8-3v3M4 9.5h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z',
}

// TEMA-NOU · Equivalent Lucide de cada icona a la nova estètica.
const NOU: Partial<Record<NomIcona, string>> = {
  ok: 'check', rellotge: 'clock', alerta: 'triangle-alert', espera: 'hourglass', info: 'info', tanca: 'x', calendari: 'calendar-days',
  avui: 'layout-dashboard', alumnes: 'users', sortida: 'log-out', avisos: 'bell', informes: 'chart-column', cursos: 'graduation-cap',
  formadors: 'user-cog', configuracio: 'settings', auditoria: 'shield-check', compte: 'circle-user',
  esquerra: 'chevron-left', dreta: 'chevron-right', enrere: 'arrow-left',
  entra: 'log-in', assistit: 'user-check', absent: 'user-x', cerca: 'search', baixa: 'chevron-down', amunt: 'chevron-up', menu: 'menu', mes: 'ellipsis',
  sol: 'sun', lluna: 'moon', plega: 'panel-left-close', desplega: 'panel-left-open', filtre: 'funnel',
}

export function Icona({ nom, className = 'h-4 w-4' }: { nom: NomIcona; className?: string }) {
  const nou = useTemaNou() // TEMA-NOU
  const lucide = nou ? NOU[nom] : undefined // TEMA-NOU
  const traç = TRACES[nom]
  if (!lucide && !traç) return null
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={lucide ? 1.5 : 2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {lucide ? <g dangerouslySetInnerHTML={{ __html: LUCIDE[lucide] }} /> : <path d={traç} />}
    </svg>
  )
}

/** TEMA-NOU · Símbol de text (‹ › ← ✓) a l'estètica actual; icona Lucide a la nova. */
export function Glif({ nom, glif, className = 'h-5 w-5' }: { nom: 'esquerra' | 'dreta' | 'enrere' | 'ok'; glif: string; className?: string }) {
  const nou = useTemaNou()
  return nou ? <Icona nom={nom} className={className} /> : <>{glif}</>
}
