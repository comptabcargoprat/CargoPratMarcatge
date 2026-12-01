import { ca } from '../i18n/ca'
import { Spinner, Tema } from '../ui'
import { AuthProvider, useAuth } from './Auth'
import Consola from './Consola'
import Login from './Login'

function Porta() {
  const { fase } = useAuth()
  if (fase === 'carregant')
    return (
      <Tema mode="clar">
        <div className="grid min-h-dvh place-items-center"><Spinner etiqueta={ca.comu.carregant} /></div>
      </Tema>
    )
  return fase === 'dins' ? <Consola /> : <Login />
}

export default function Formador() {
  const t = ca.formador
  return (
    <AuthProvider
      textInactivitat={t.sessioTancada}
      textNoAutoritzat={t.noAutoritzat + ' ' + t.noAutoritzatText}
      textContrasenyaRepetida={t.contrasenyaRepetida}
      textContrasenyaDebil={t.contrasenyaDebil}
    >
      <Porta />
    </AuthProvider>
  )
}
