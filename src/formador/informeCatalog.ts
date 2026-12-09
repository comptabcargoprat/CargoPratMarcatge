import { ca } from '../i18n/ca'
import { durada, saldo } from '../lib/format'

export type Entitat = 'alumnes' | 'marcatges' | 'incidencies' | 'avisos' | 'dispositius' | 'cursos' | 'formadors'
export const ENTITATS: Entitat[] = ['alumnes', 'marcatges', 'incidencies', 'avisos', 'dispositius', 'cursos', 'formadors']
export type Tipus = 'text' | 'num' | 'data' | 'durada' | 'saldo' | 'pct' | 'bool' | 'xarxa' | 'estat' | 'origen' | 'tipusMarca' | 'incidencia' | 'categoria' | 'dataHora' | 'estatDisp' | 'estatAvis' | 'rol'
export type Def = { clau: string; tipus: Tipus; grup: keyof typeof ca.generador.grups; defecte?: boolean; sensible?: boolean }

const d = (clau: string, tipus: Tipus, grup: Def['grup'], extra: Partial<Def> = {}): Def => ({ clau, tipus, grup, ...extra })

/** Catàleg tancat: ha de coincidir amb les llistes c_* de `f_informe` (24.Informes.sql + 26.InformesC.sql). El text lliure dels avisos no hi és (pot contenir dades de salut). */
export const CATALEG: Record<Entitat, Def[]> = {
  alumnes: [
    d('num', 'num', 'id', { defecte: true }), d('nom', 'text', 'id', { defecte: true }), d('curs', 'text', 'id', { defecte: true }),
    d('estat', 'estat', 'id', { defecte: true }), d('data_inici', 'data', 'id'), d('data_baixa', 'data', 'id'), d('sense_acces', 'bool', 'id'),
    d('pin', 'text', 'acces', { sensible: true }), d('dispositius_n', 'num', 'acces'), d('dispositius_info', 'text', 'acces'), d('ultim_us', 'dataHora', 'acces'),
    d('avisos_nous', 'num', 'seguiment'),
    d('esperades', 'durada', 'assist'), d('fetes', 'durada', 'assist'), d('saldo', 'saldo', 'assist'), d('ampliades', 'durada', 'assist'),
    d('assist', 'pct', 'assist'), d('dies_assistits', 'num', 'assist'), d('dies_lectius', 'num', 'assist'),
    d('faltes', 'num', 'assist'), d('faltes_avisades', 'num', 'assist'), d('faltes_sense_avis', 'num', 'assist'), d('sense_sortida', 'num', 'assist'),
  ],
  marcatges: [
    d('dia', 'data', 'marca', { defecte: true }), d('hora', 'text', 'marca', { defecte: true }), d('tipus', 'tipusMarca', 'marca', { defecte: true }),
    d('alumne', 'text', 'alumne', { defecte: true }), d('num', 'num', 'alumne'), d('curs', 'text', 'alumne'),
    d('origen', 'origen', 'detall', { defecte: true }), d('equip', 'text', 'detall'), d('xarxa', 'xarxa', 'detall'), d('motiu', 'text', 'detall'),
    d('creat_per', 'text', 'detall'), d('avis', 'bool', 'detall'), d('anulat', 'bool', 'detall'), d('anulat_motiu', 'text', 'detall'),
  ],
  incidencies: [
    d('tipus', 'incidencia', 'marca', { defecte: true }), d('dia', 'data', 'marca', { defecte: true }), d('hora_entrada', 'text', 'marca'),
    d('alumne', 'text', 'alumne', { defecte: true }), d('num', 'num', 'alumne'), d('curs', 'text', 'alumne', { defecte: true }),
    d('avis_categoria', 'categoria', 'avis'), d('avis_marca', 'tipusMarca', 'avis'), d('avis_hora', 'text', 'avis'),
  ],
  avisos: [
    d('dia', 'data', 'avis', { defecte: true }), d('categoria', 'categoria', 'avis', { defecte: true }), d('alumne', 'text', 'alumne', { defecte: true }),
    d('num', 'num', 'alumne'), d('curs', 'text', 'alumne', { defecte: true }), d('estat', 'estatAvis', 'avis', { defecte: true }),
    d('marca', 'tipusMarca', 'avis'), d('hora', 'text', 'avis'), d('marca_creada', 'bool', 'avis'),
    d('creat_el', 'data', 'seguiment'), d('revisat_per', 'text', 'seguiment'), d('revisat_el', 'data', 'seguiment'),
  ],
  dispositius: [
    d('alumne', 'text', 'alumne', { defecte: true }), d('num', 'num', 'alumne'), d('curs', 'text', 'alumne', { defecte: true }),
    d('info', 'text', 'disp', { defecte: true }), d('estat', 'estatDisp', 'disp', { defecte: true }), d('vinculat_el', 'dataHora', 'disp'),
    d('ultim_us', 'dataHora', 'disp', { defecte: true }), d('dies_sense_us', 'num', 'disp'),
    d('desvinculat_el', 'dataHora', 'seguiment'), d('desvinculat_motiu', 'text', 'seguiment'), d('desvinculat_per', 'text', 'seguiment'),
  ],
  cursos: [
    d('nom', 'text', 'curs', { defecte: true }), d('any_academic', 'text', 'curs'), d('horari', 'text', 'curs'), d('actiu', 'bool', 'curs', { defecte: true }),
    d('alumnes_total', 'num', 'alumnes', { defecte: true }), d('alumnes_actius', 'num', 'alumnes', { defecte: true }), d('alumnes_baixa', 'num', 'alumnes'),
    d('data_inici', 'data', 'calendari'), d('data_fi', 'data', 'calendari'), d('periodes_n', 'num', 'calendari'), d('festius_n', 'num', 'calendari'),
    d('avisos_nous', 'num', 'seguiment'), d('incidencies', 'num', 'seguiment'), d('dispositius_n', 'num', 'seguiment'),
    d('assist_mitjana', 'pct', 'seguiment'), d('creat_el', 'data', 'curs'),
  ],
  formadors: [
    d('nom', 'text', 'persona', { defecte: true }), d('email', 'text', 'persona', { defecte: true }), d('rol', 'rol', 'persona', { defecte: true }),
    d('actiu', 'bool', 'persona', { defecte: true }), d('creat_el', 'data', 'persona'), d('darrer_acces', 'dataHora', 'activitat'),
    d('ha_entrat', 'bool', 'activitat'), d('marques_creades', 'num', 'activitat'), d('avisos_revisats', 'num', 'activitat'),
  ],
}

/** Entitats que només veuen els administradors. */
export const ENTITATS_ADMIN: Entitat[] = ['formadors']

export const titolColumna = (e: Entitat, clau: string) => ca.generador.cols[e][clau] ?? clau
export const COLS_TOTALS = new Set(['esperades', 'fetes', 'saldo', 'ampliades', 'assist', 'dies_assistits', 'dies_lectius', 'faltes', 'faltes_avisades', 'faltes_sense_avis', 'sense_sortida'])

const g = ca.generador
const ddmmaaaa = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}`

/** Text tal com es mostra, s'ordena (per a text) i s'imprimeix. */
export function formata(tipus: Tipus, v: unknown): string {
  if (v === null || v === undefined || v === '') return ''
  switch (tipus) {
    case 'data': return ddmmaaaa(String(v))
    case 'dataHora': { const s = String(v); return `${ddmmaaaa(s)} ${s.slice(11, 16)}` }
    case 'durada': return durada(Number(v))
    case 'saldo': return saldo(Number(v))
    case 'pct': return `${v}%`
    case 'bool': return v ? g.si : g.no
    case 'xarxa': return v ? g.alCentre : g.fora
    case 'estat': return g.estatLabels[String(v)] ?? String(v)
    case 'origen': return g.origenLabels[String(v)] ?? String(v)
    case 'tipusMarca': return g.tipusLabels[String(v)] ?? String(v)
    case 'incidencia': return g.incLabels[String(v)] ?? String(v)
    case 'categoria': return g.catLabels[String(v)] ?? String(v)
    case 'estatDisp': return g.estatDispLabels[String(v)] ?? String(v)
    case 'estatAvis': return g.estatAvisLabels[String(v)] ?? String(v)
    case 'rol': return g.rolLabels[String(v)] ?? String(v)
    default: return String(v)
  }
}

/** Valor per ordenar quan el text no ordena bé (números, durades, dates). */
export function ordreDe(tipus: Tipus, v: unknown): string | number | null {
  if (v === null || v === undefined || v === '') return null
  if (tipus === 'num' || tipus === 'durada' || tipus === 'saldo' || tipus === 'pct') return Number(v)
  if (tipus === 'data' || tipus === 'dataHora') return String(v)
  return null
}

/** Valor per al CSV: números sense format perquè Excel pugui operar-hi. */
export function valorCsv(tipus: Tipus, v: unknown): string | number {
  if (v === null || v === undefined || v === '') return ''
  if (tipus === 'num' || tipus === 'durada' || tipus === 'saldo' || tipus === 'pct') return Number(v)
  return formata(tipus, v)
}
export const titolCsv = (tipus: Tipus, titol: string) => (tipus === 'durada' || tipus === 'saldo' ? `${titol} (min)` : tipus === 'pct' ? `${titol} (%)` : titol)

export type Config = {
  entitat: Entitat
  columnes: string[]
  ambit: 'actiu' | 'tots' | 'triats' | 'sense'
  triats: string[]
  estat: 'tots' | 'actiu' | 'baixa'
  preset: 'curs' | 'mes' | 'mesAnt' | 'mida'
  des: string
  fins: string
  origen: string
  tipus: string
  anulats: boolean
  actiu: '' | 'si' | 'no'              // cursos i formadors
  estatDisp: '' | 'actiu' | 'desvinculat'
  estatAvis: '' | 'nou' | 'revisat'
  categoria: string
  grafics: GraficCfg[]
}

/** Un gràfic del resultat: s'agrupa per una columna i es mesura amb un recompte o amb una suma/mitjana. */
export type GraficCfg = {
  tipus: 'barres' | 'pastis' | 'anell'
  agrupa: string
  mesura: 'comptar' | 'suma' | 'mitjana'
  columna?: string                      // columna numèrica (suma i mitjana)
}
export const MAX_GRAFICS = 4

export const CONFIG_BASE: Config = {
  entitat: 'alumnes', columnes: [], ambit: 'actiu', triats: [], estat: 'tots', preset: 'curs', des: '', fins: '', origen: '', tipus: '', anulats: false,
  actiu: '', estatDisp: '', estatAvis: '', categoria: '', grafics: [],
}
export const defectes = (e: Entitat) => CATALEG[e].filter((c) => c.defecte).map((c) => c.clau)

/** Models de sèrie: es poden aplicar tal qual o com a punt de partida. */
export const MODELS: { id: string; nom: string; config: Partial<Config> & Pick<Config, 'entitat' | 'columnes'> }[] = [
  { id: 'alumnesBasica', nom: g.models_.alumnesBasica, config: { entitat: 'alumnes', columnes: ['num', 'nom', 'curs', 'estat'] } },
  { id: 'alumnesPin', nom: g.models_.alumnesPin, config: { entitat: 'alumnes', columnes: ['num', 'nom', 'curs', 'pin'], estat: 'actiu' } },
  { id: 'alumnesDisp', nom: g.models_.alumnesDisp, config: { entitat: 'alumnes', columnes: ['num', 'nom', 'curs', 'dispositius_n', 'dispositius_info', 'ultim_us'], estat: 'actiu' } },
  { id: 'alumnesAssist', nom: g.models_.alumnesAssist, config: { entitat: 'alumnes', columnes: ['nom', 'curs', 'esperades', 'fetes', 'saldo', 'ampliades', 'assist', 'faltes', 'faltes_avisades', 'sense_sortida'] } },
  { id: 'marcatgesPeriode', nom: g.models_.marcatgesPeriode, config: { entitat: 'marcatges', columnes: ['dia', 'hora', 'tipus', 'alumne', 'curs', 'origen', 'equip', 'xarxa'], preset: 'mes' } },
  { id: 'incidenciesPend', nom: g.models_.incidenciesPend, config: { entitat: 'incidencies', columnes: ['tipus', 'dia', 'alumne', 'curs', 'hora_entrada', 'avis_categoria'] } },
  { id: 'cursosResum', nom: g.models_.cursosResum, config: { entitat: 'cursos', ambit: 'tots', actiu: 'si',
    columnes: ['nom', 'horari', 'alumnes_total', 'alumnes_actius', 'alumnes_baixa', 'assist_mitjana'],
    grafics: [{ tipus: 'barres', agrupa: 'nom', mesura: 'suma', columna: 'alumnes_actius' }] } },
  { id: 'avisosPend', nom: g.models_.avisosPend, config: { entitat: 'avisos', ambit: 'tots', estatAvis: 'nou', preset: 'mida',
    columnes: ['dia', 'categoria', 'alumne', 'curs', 'marca', 'hora'],
    grafics: [{ tipus: 'anell', agrupa: 'categoria', mesura: 'comptar' }] } },
  { id: 'marcatgesOrigen', nom: g.models_.marcatgesOrigen, config: { entitat: 'marcatges', preset: 'mes',
    columnes: ['dia', 'hora', 'tipus', 'alumne', 'curs', 'origen'],
    grafics: [{ tipus: 'anell', agrupa: 'origen', mesura: 'comptar' }, { tipus: 'barres', agrupa: 'dia', mesura: 'comptar' }] } },
  { id: 'dispositiusActius', nom: g.models_.dispositiusActius, config: { entitat: 'dispositius', ambit: 'tots', estatDisp: 'actiu', estat: 'actiu',
    columnes: ['alumne', 'curs', 'info', 'vinculat_el', 'ultim_us', 'dies_sense_us'] } },
  { id: 'formadorsLlista', nom: g.models_.formadorsLlista, config: { entitat: 'formadors', actiu: 'si', columnes: ['nom', 'email', 'rol', 'darrer_acces', 'marques_creades'] } },
]
