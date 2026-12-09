import { LUCIDE } from './lucide'

// Icones Lucide (traç 1,5), definides a lucide.ts.
export type NomIcona =
  | 'ok' | 'rellotge' | 'alerta' | 'espera' | 'info' | 'punt' | 'tanca' | 'calendari'
  | 'avui' | 'alumnes' | 'sortida' | 'avisos' | 'informes' | 'cursos' | 'formadors' | 'configuracio' | 'auditoria' | 'compte'
  | 'esquerra' | 'dreta' | 'enrere'
  | 'qr' | 'marcatges' | 'ordenaAsc' | 'ordenaDesc' | 'ordena'
  | 'entra' | 'assistit' | 'absent' | 'cerca' | 'baixa' | 'amunt' | 'menu' | 'mes' | 'sol' | 'lluna' | 'plega' | 'desplega' | 'filtre' | 'mobil' | 'mobilNo' | 'imprimeix'
  | 'diagnostic' | 'excel' | 'comparteix' | 'copia'

const LUCIDE_DE: Record<NomIcona, string> = {
  ok: 'check', punt: 'circle', rellotge: 'clock', alerta: 'triangle-alert', espera: 'hourglass', info: 'info', tanca: 'x', calendari: 'calendar-days',
  avui: 'layout-dashboard', alumnes: 'users', sortida: 'log-out', avisos: 'bell', informes: 'chart-column', cursos: 'graduation-cap',
  formadors: 'user-cog', configuracio: 'settings', auditoria: 'shield-check', compte: 'circle-user',
  esquerra: 'chevron-left', dreta: 'chevron-right', enrere: 'arrow-left',
  qr: 'qr-code', marcatges: 'history', ordenaAsc: 'arrow-up', ordenaDesc: 'arrow-down', ordena: 'arrow-up-down',
  entra: 'log-in', assistit: 'user-check', absent: 'user-x', cerca: 'search', baixa: 'chevron-down', amunt: 'chevron-up', menu: 'menu', mes: 'ellipsis',
  sol: 'sun', lluna: 'moon', plega: 'panel-left-close', desplega: 'panel-left-open', filtre: 'funnel', mobil: 'smartphone', mobilNo: 'smartphone-slash', imprimeix: 'printer',
  diagnostic: 'activity', excel: 'file-spreadsheet', comparteix: 'share-2', copia: 'copy',
}

export function Icona({ nom, className = 'h-4 w-4' }: { nom: NomIcona; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <g dangerouslySetInnerHTML={{ __html: LUCIDE[LUCIDE_DE[nom]] }} />
    </svg>
  )
}
