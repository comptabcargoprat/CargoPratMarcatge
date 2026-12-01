import { ca } from '../i18n/ca'
import { Button, Modal } from '../ui'

/** Diàleg de confirmació per a accions que no es poden desfer. */
export function Confirma({ obert, titol, text, si, carregant, onSi, onNo }: {
  obert: boolean; titol: string; text: string; si: string; carregant?: boolean; onSi: () => void; onNo: () => void
}) {
  return (
    <Modal obert={obert} titol={titol} onTanca={onNo}>
      <p className="mb-4 text-text2">{text}</p>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secundari" onClick={onNo}>{ca.comu.cancela}</Button>
        <Button variant="perill" carregant={carregant} onClick={onSi}>{si}</Button>
      </div>
    </Modal>
  )
}
