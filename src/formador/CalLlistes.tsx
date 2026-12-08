import { useState } from 'react'
import { ca } from '../i18n/ca'
import { rpcFormador } from '../lib/api'
import { dataCurta, hhmm } from '../lib/dates'
import { Button, DataTable, Empty, useToast } from '../ui'
import { Confirma } from './Confirma'
import { EtiquetaColor } from '../ui/EtiquetaColor'
import { missatge, type Excepcio, type Festiu } from './calTipus'
import { COLOR_DEFECTE } from './paleta'

export function CalFestius({ cursId, festius, onNou, onEdita, onCanvi }: {
  cursId: string; festius: Festiu[]; onNou: () => void; onEdita: (data: string) => void; onCanvi: () => void
}) {
  const t = ca.calendari
  const avisa = useToast()
  const [esborra, setEsborra] = useState<Festiu | null>(null)
  const [desant, setDesant] = useState(false)

  const confirma = async () => {
    if (!esborra) return
    setDesant(true)
    try {
      await rpcFormador('f_festiu_esborrar', { p_curs: cursId, p_data: esborra.data })
      avisa('ok', t.festEsborrat)
      onCanvi()
    } catch (e) {
      avisa('er', missatge(e, ca.comu.errorGeneric))
    }
    setEsborra(null)
    setDesant(false)
  }

  return (
    <div className="grid gap-4">
      <div className="flex justify-end"><Button onClick={onNou}>{t.nouFestiu}</Button></div>
      {festius.length === 0 ? (
        <Empty titol={t.festBuit} text={t.festBuitText} accio={<Button onClick={onNou}>{t.nouFestiu}</Button>} />
      ) : (
        <DataTable imprimible={{ titol: ca.impressio.titols.festius }}
          files={festius}
          id={(f) => f.data}
          columnes={[
            { clau: 'data', titol: t.festColData, valor: (f) => dataCurta(f.data), ordre: (f) => f.data, cel: (f) => <span className="font-semibold">{dataCurta(f.data)}</span> },
            { clau: 'nom', titol: t.festColNom, valor: (f) => f.nom, cel: (f) => (f.color ? <EtiquetaColor color={f.color}>{f.nom}</EtiquetaColor> : f.nom) },
            { clau: 'tipus', titol: t.festColTipus, valor: (f) => t.tipus[f.tipus], cel: (f) => <EtiquetaColor color={f.color ?? COLOR_DEFECTE[f.tipus]}>{t.tipus[f.tipus]}</EtiquetaColor> },
            {
              clau: 'accions', titol: '', dreta: true,
              cel: (f) => (
                <span className="inline-flex flex-wrap justify-end gap-2">
                  <Button variant="secundari" onClick={() => onEdita(f.data)}>{ca.comu.edita}</Button>
                  <Button variant="perill" onClick={() => setEsborra(f)}>{ca.comu.esborra}</Button>
                </span>
              ),
            },
          ]}
        />
      )}
      <Confirma obert={esborra !== null} titol={t.festEsborraTitol} text={esborra ? t.festEsborraText(dataCurta(esborra.data)) : ''} si={ca.comu.esborra} carregant={desant} onSi={() => void confirma()} onNo={() => setEsborra(null)} />
    </div>
  )
}

export function CalExcepcions({ cursId, excepcions, onNou, onEdita, onCanvi }: {
  cursId: string; excepcions: Excepcio[]; onNou: () => void; onEdita: (data: string) => void; onCanvi: () => void
}) {
  const t = ca.calendari
  const avisa = useToast()
  const [esborra, setEsborra] = useState<Excepcio | null>(null)
  const [desant, setDesant] = useState(false)

  const confirma = async () => {
    if (!esborra) return
    setDesant(true)
    try {
      await rpcFormador('f_excepcio_esborrar', { p_curs: cursId, p_data: esborra.data })
      avisa('ok', t.excEsborrada)
      onCanvi()
    } catch (e) {
      avisa('er', missatge(e, ca.comu.errorGeneric))
    }
    setEsborra(null)
    setDesant(false)
  }

  return (
    <div className="grid gap-4">
      <div className="flex justify-end"><Button onClick={onNou}>{t.novaExcepcio}</Button></div>
      {excepcions.length === 0 ? (
        <Empty titol={t.excBuit} text={t.excBuitText} accio={<Button onClick={onNou}>{t.novaExcepcio}</Button>} />
      ) : (
        <DataTable imprimible={{ titol: ca.impressio.titols.excepcions }}
          files={excepcions}
          id={(x) => x.data}
          columnes={[
            { clau: 'data', titol: t.excColData, valor: (x) => dataCurta(x.data), ordre: (x) => x.data, cel: (x) => <span className="font-semibold">{dataCurta(x.data)}</span> },
            { clau: 'tipus', titol: t.excColTipus, valor: (x) => t.tipus[x.tipus], cel: (x) => <EtiquetaColor color={x.color ?? COLOR_DEFECTE[x.tipus]}>{t.tipus[x.tipus]}</EtiquetaColor> },
            { clau: 'horari', titol: t.excColHorari, valor: (x) => (x.hora_inici ? `${hhmm(x.hora_inici)}–${hhmm(x.hora_fi)}` : ''), cel: (x) => (x.hora_inici ? <span className="hora">{hhmm(x.hora_inici)}–{hhmm(x.hora_fi)}</span> : '—') },
            { clau: 'motiu', titol: t.excColMotiu, valor: (x) => x.motiu, cel: (x) => x.motiu ?? '—' },
            {
              clau: 'accions', titol: '', dreta: true,
              cel: (x) => (
                <span className="inline-flex flex-wrap justify-end gap-2">
                  <Button variant="secundari" onClick={() => onEdita(x.data)}>{ca.comu.edita}</Button>
                  <Button variant="perill" onClick={() => setEsborra(x)}>{ca.comu.esborra}</Button>
                </span>
              ),
            },
          ]}
        />
      )}
      <Confirma obert={esborra !== null} titol={t.excEsborraTitol} text={esborra ? t.excEsborraText(dataCurta(esborra.data)) : ''} si={ca.comu.esborra} carregant={desant} onSi={() => void confirma()} onNo={() => setEsborra(null)} />
    </div>
  )
}
