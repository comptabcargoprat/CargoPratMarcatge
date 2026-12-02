import { useCallback, useMemo, useState } from 'react'
import { ca } from '../i18n/ca'
import { rpcAlumne, type AuthAlumne } from '../lib/api'
import Pagina from './Pagina'
import Menu from './Menu'
import Avis from './Avis'
import Historial from './Historial'
import Avisos from './Avisos'
import { CODIS_PERDUT, type Estat, type PreAvis, type Vista } from './tipus'

/** Sessió d'alumne ja autenticat: menú i subpantalles S2–S5 (el mòbil i el PC la comparteixen). */
export default function Sessio({
  auth, estatInicial, onPerdut, onTanca,
}: {
  auth: AuthAlumne
  estatInicial: Estat
  onPerdut: (codi: string, missatge: string) => void
  onTanca?: () => void // PC: tanca la sessió després de marcar
}) {
  const [estat, setEstat] = useState(estatInicial)
  const [vista, setVista] = useState<Vista>('menu')
  const [pre, setPre] = useState<PreAvis>({})

  const refresca = useCallback(async () => {
    const r = await rpcAlumne<Estat>('alumne_estat', { p_auth: auth })
    if (r.ok) setEstat(r as unknown as Estat)
    else if (CODIS_PERDUT.includes(r.codi)) onPerdut(r.codi, r.missatge)
  }, [auth, onPerdut])

  const ctx = useMemo(() => ({ auth, onPerdut }), [auth, onPerdut])
  const torna = () => { setVista('menu'); void refresca() }
  const obre = (v: Vista, p: PreAvis = {}) => { setPre(p); setVista(v) }

  return (
    <Pagina curs={estat.alumne.curs ?? undefined}>
      {vista === 'menu' && <Menu ctx={ctx} estat={estat} onRefresca={refresca} onObre={obre} onTanca={onTanca} />}
      {vista === 'avis' && <Avis ctx={ctx} estat={estat} pre={pre} onEnrere={torna} />}
      {vista === 'historial' && <Historial ctx={ctx} estat={estat} onEnrere={torna} />}
      {vista === 'avisos' && <Avisos ctx={ctx} onEnrere={torna} onNou={() => obre('avis')} />}
      <span className="sr-only">{ca.comu.app}</span>
    </Pagina>
  )
}
