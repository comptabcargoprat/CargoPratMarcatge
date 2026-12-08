import { ca } from '../i18n/ca'
import { Tabs } from '../ui'
import { useEstat } from './estat'
import Generador from './Generador'
import ResumCurs from './ResumCurs'

/** Informes: resum per alumne del curs (F6) i generador d'informes (Bloc 2). */
export default function Informes() {
  const [pestanya, setPestanya] = useEstat<string>('informes.pestanya', 'resum')
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-bold">{ca.informes.titol}</h1>
        <Tabs
          pestanyes={[{ id: 'resum', etiqueta: ca.generador.pestanyaResum }, { id: 'generador', etiqueta: ca.generador.pestanyaGenerador }]}
          actiu={pestanya} onCanvi={setPestanya}
        />
      </div>
      {pestanya === 'generador' ? <Generador /> : <ResumCurs />}
    </div>
  )
}
