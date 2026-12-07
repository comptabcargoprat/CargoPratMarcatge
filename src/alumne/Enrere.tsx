import { ca } from '../i18n/ca'
import { Button, Icona } from '../ui'

/** Botó «Torna al menú» a dalt de les subpantalles. */
export default function Enrere({ onClick }: { onClick: () => void }) {
  return (
    <div>
      <Button variant="secundari" onClick={onClick}>
        <span aria-hidden="true"><Icona nom="enrere" /></span> {ca.alumne.enrereMenu}
      </Button>
    </div>
  )
}
