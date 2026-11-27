// Token del navegador de l'alumne: 256 bits generats al client; el servidor només en desa el SHA-256.
const CLAU = 'cpm.dispositiu'
let enMemoria: string | null = null

function genera(): string {
  const b = new Uint8Array(32)
  crypto.getRandomValues(b)
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
}

export function tokenDispositiu(): string {
  if (enMemoria) return enMemoria
  try {
    const guardat = localStorage.getItem(CLAU)
    if (guardat && guardat.length >= 32) return (enMemoria = guardat)
    const nou = genera()
    localStorage.setItem(CLAU, nou)
    return (enMemoria = nou)
  } catch {
    // localStorage no disponible (navegador integrat, mode privat): només dura la sessió (R2)
    return (enMemoria ??= genera())
  }
}

export function emmagatzematgePersistent(): boolean {
  try {
    localStorage.setItem('cpm.prova', '1')
    localStorage.removeItem('cpm.prova')
    return true
  } catch {
    return false
  }
}
