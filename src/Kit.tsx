import { useEffect, useState } from 'react'
import { ca } from './i18n/ca'
import { configPublica, type ConfigPublica } from './lib/api'
import { durada, hora, saldo } from './lib/format'
import { Badge, Button, Card, DataTable, Empty, ErrorState, Field, Modal, Spinner, Stat, Tabs, Tema, ToastProvider, useToast, Logo } from './ui'

const FILES = [
  { id: '1', nom: 'Alumne d\'exemple A', fetes: 372, saldo: 12 },
  { id: '2', nom: 'Alumne d\'exemple B', fetes: 330, saldo: -30 },
]

function Connexio() {
  const [cfg, setCfg] = useState<ConfigPublica | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const carrega = () => {
    setErr(null)
    configPublica().then(setCfg).catch((e: Error) => setErr(e.message))
  }
  useEffect(carrega, [])
  return (
    <Card>
      <h2 className="mb-3 text-lg font-bold">{ca.kit.connexio}</h2>
      {err ? (
        <ErrorState titol={ca.kit.connexioKo} detall={err} onReintenta={carrega} />
      ) : !cfg ? (
        <Spinner />
      ) : (
        <div className="grid gap-3">
          <Badge to="ok">{ca.kit.connexioOk}</Badge>
          <Stat etiqueta={ca.kit.centre} valor={cfg.nom_centre} />
          <Stat etiqueta={ca.kit.any} valor={cfg.any_academic} />
        </div>
      )}
    </Card>
  )
}

function Mostra({ mode }: { mode: 'clar' | 'fosc' }) {
  const [tab, setTab] = useState('a')
  const [obert, setObert] = useState(false)
  const [pin, setPin] = useState('')
  const avisa = useToast()
  return (
    <Tema mode={mode} ple={false}>
      <div className="mx-auto grid max-w-3xl gap-4 p-4 sm:p-6">
        <div className="flex items-center justify-between gap-4">
          <Logo sobreFosc={mode === 'fosc'} />
          <h2 className="text-lg font-bold">{mode === 'clar' ? ca.kit.modeClar : ca.kit.modeFosc}</h2>
        </div>
        <Card>
          <h3 className="mb-3 font-bold">{ca.kit.estats}</h3>
          <div className="flex flex-wrap gap-2">
            <Badge to="ok">{ca.kit.entrada}</Badge>
            <Badge to="av">{ca.kit.sortida}</Badge>
            <Badge to="er">{ca.kit.falta}</Badge>
            <Badge to="pe">{ca.kit.pendent}</Badge>
            <Badge to="in">{ca.kit.informacio}</Badge>
            <Badge to="ne">{ca.kit.neutre}</Badge>
          </div>
          <p className="mt-3 hora">{hora(new Date())} · {durada(390)} · {saldo(80)} · {saldo(-45)}</p>
        </Card>
        <Card className="grid gap-3">
          <Button mida="gran" onClick={() => avisa('ok', `${ca.kit.entrada} ${hora(new Date())}`)}>{ca.kit.boto}</Button>
          <div className="flex flex-wrap gap-2">
            <Button variant="secundari">{ca.kit.botoSecundari}</Button>
            <Button variant="perill">{ca.kit.falta}</Button>
            <Button variant="fantasma" onClick={() => setObert(true)}>{ca.kit.obreModal}</Button>
            <Button carregant>{ca.comu.carregant}</Button>
          </div>
          <Field
            etiqueta={ca.kit.campPin}
            inputMode="numeric"
            maxLength={4}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
            ajuda={ca.kit.ajudaPin}
            error={pin.length > 0 && pin.length < 4 ? ca.kit.errorPin : undefined}
          />
        </Card>
        <Tabs
          pestanyes={[{ id: 'a', etiqueta: ca.kit.pestanyaA }, { id: 'b', etiqueta: ca.kit.pestanyaB }, { id: 'c', etiqueta: ca.kit.pestanyaC }]}
          actiu={tab}
          onCanvi={setTab}
        />
        <DataTable
          id={(f) => f.id}
          files={FILES}
          columnes={[
            { clau: 'nom', titol: ca.kit.taulaAlumne, cel: (f) => f.nom },
            { clau: 'fetes', titol: ca.kit.taulaFetes, cel: (f) => <span className="hora">{durada(f.fetes)}</span>, dreta: true },
            { clau: 'saldo', titol: ca.kit.taulaSaldo, cel: (f) => <Badge to={f.saldo < 0 ? 'er' : 'ok'}>{saldo(f.saldo)}</Badge>, dreta: true },
          ]}
        />
        <Empty titol={ca.kit.buit} text={ca.kit.buitText} />
        <Modal obert={obert} titol={ca.kit.modalTitol} onTanca={() => setObert(false)}>
          <p className="mb-4 text-text2">{ca.kit.modalText}</p>
          <Button onClick={() => setObert(false)}>{ca.comu.tanca}</Button>
        </Modal>
      </div>
    </Tema>
  )
}

export default function Kit() {
  return (
    <ToastProvider>
      <Tema mode="clar" ple={false}>
        <div className="mx-auto grid max-w-3xl gap-4 p-4 sm:p-6">
          <h1 className="text-2xl font-bold">{ca.kit.titol}</h1>
          <Connexio />
        </div>
      </Tema>
      <Mostra mode="clar" />
      <Mostra mode="fosc" />
    </ToastProvider>
  )
}
