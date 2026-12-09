/** Cel·la CSV amb cometes quan cal (separador «;»: Excel en català/castellà). */
export const csvCel = (v: string | number) => {
  // Un text que comença per = + - @ s'obriria com a fórmula a Excel: es neutralitza (els números queden com a números)
  const s = typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v)
  return /[";\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** Descarrega un CSV amb BOM UTF-8 perquè Excel llegeixi bé els accents. */
export function descarregaCsv(nom: string, capcalera: string[], files: (string | number)[][]) {
  const text = [capcalera, ...files].map((f) => f.map(csvCel).join(';')).join('\r\n')
  const blob = new Blob(['\uFEFF' + text], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = nom
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
