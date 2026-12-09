/**
 * Escriptor mínim de .xlsx (Office Open XML) sense dependències: un llibre de fulls amb text, números, dates i
 * una capçalera en negreta amb filtre i fila congelada. Les cel·les de text són sempre text (mai fórmules).
 * El ZIP es comprimeix amb CompressionStream('deflate-raw') si el navegador el té; si no, s'emmagatzema sense comprimir.
 */

export type CelXlsx = string | number | null | { data: string } | { dataHora: string }
export type FullXlsx = { nom: string; capcalera: string[]; files: CelXlsx[][]; filtre?: boolean }

const enc = new TextEncoder()
const esc = (s: string) =>
  s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Lletres de columna: 0 → A, 26 → AA */
export const lletraCol = (i: number): string => {
  let s = ''
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s
  return s
}

/** Número de sèrie d'Excel (sistema 1900) d'una data ISO local (sense fus). */
export function serialExcel(iso: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(iso)
  if (!m) return null
  const dies = (Date.UTC(+m[1], +m[2] - 1, +m[3]) - Date.UTC(1899, 11, 30)) / 86400000
  return dies + (m[4] ? (+m[4] * 60 + +m[5]) / 1440 : 0)
}

function xmlFull(f: FullXlsx): string {
  const amples = f.capcalera.map((c, j) => {
    let max = c.length
    for (const fila of f.files.slice(0, 500)) {
      const v = fila[j]
      const l = typeof v === 'string' ? v.length : v === null ? 0 : typeof v === 'number' ? String(v).length : 'dataHora' in v ? 16 : 10
      if (l > max) max = l
    }
    return Math.min(60, Math.max(8, max + 2))
  })
  const cols = amples.map((w, j) => `<col min="${j + 1}" max="${j + 1}" width="${w}" customWidth="1"/>`).join('')
  const cel = (v: CelXlsx, r: number, j: number, cap = false): string => {
    const ref = `${lletraCol(j)}${r}`
    if (v === null || v === '') return ''
    if (cap) return `<c r="${ref}" s="1" t="inlineStr"><is><t xml:space="preserve">${esc(String(v))}</t></is></c>`
    if (typeof v === 'number') return Number.isFinite(v) ? `<c r="${ref}"><v>${v}</v></c>` : ''
    if (typeof v === 'string') return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`
    const s = serialExcel('data' in v ? v.data : v.dataHora)
    if (s === null) return ''
    return `<c r="${ref}" s="${'data' in v ? 2 : 3}"><v>${s}</v></c>`
  }
  const fila = (cs: CelXlsx[], r: number, cap = false) => `<row r="${r}">${cs.map((v, j) => cel(v, r, j, cap)).join('')}</row>`
  const dades = [fila(f.capcalera, 1, true), ...f.files.map((x, i) => fila(x, i + 2))].join('')
  const ultima = `${lletraCol(Math.max(f.capcalera.length - 1, 0))}${f.files.length + 1}`
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
    + `<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
    + `<cols>${cols}</cols><sheetData>${dades}</sheetData>`
    + (f.filtre !== false && f.files.length > 0 ? `<autoFilter ref="A1:${ultima}"/>` : '')
    + '</worksheet>'
}

const STYLES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
  + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
  + '<numFmts count="2"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy\\ hh:mm"/></numFmts>'
  + '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>'
  + '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'
  + '<fill><patternFill patternType="solid"><fgColor rgb="FFE6F2FA"/><bgColor indexed="64"/></patternFill></fill></fills>'
  + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
  + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
  + '<cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
  + '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>'
  + '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>'
  + '<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs>'
  + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'

const nomFull = (n: string) => esc(n.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31).trim() || 'Full')

// ---- ZIP ----
const TAULA_CRC = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0 }
  return t
})()
export function crc32(d: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < d.length; i++) c = TAULA_CRC[(c ^ d[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

async function deflate(d: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined') return null
  try {
    const cs = new CompressionStream('deflate-raw')
    const w = cs.writable.getWriter()
    void w.write(d as BufferSource).then(() => w.close()).catch(() => undefined)
    return new Uint8Array(await new Response(cs.readable).arrayBuffer())
  } catch { return null }
}

type Entrada = { nom: string; dades: Uint8Array }
export async function zip(entrades: Entrada[]): Promise<Uint8Array<ArrayBuffer>> {
  const trossos: Uint8Array[] = []
  const central: Uint8Array[] = []
  let pos = 0
  const ara = new Date()
  const hora = (ara.getHours() << 11) | (ara.getMinutes() << 5) | (ara.getSeconds() >> 1)
  const data = ((Math.max(ara.getFullYear(), 1980) - 1980) << 9) | ((ara.getMonth() + 1) << 5) | ara.getDate()
  for (const e of entrades) {
    const nom = enc.encode(e.nom)
    const crc = crc32(e.dades)
    const def = await deflate(e.dades)
    const comprimit = def && def.length < e.dades.length ? def : null
    const cos = comprimit ?? e.dades
    const metode = comprimit ? 8 : 0
    const lh = new DataView(new ArrayBuffer(30))
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, metode, true)
    lh.setUint16(10, hora, true); lh.setUint16(12, data, true); lh.setUint32(14, crc, true)
    lh.setUint32(18, cos.length, true); lh.setUint32(22, e.dades.length, true); lh.setUint16(26, nom.length, true); lh.setUint16(28, 0, true)
    trossos.push(new Uint8Array(lh.buffer), nom, cos)
    const ch = new DataView(new ArrayBuffer(46))
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, metode, true)
    ch.setUint16(12, hora, true); ch.setUint16(14, data, true); ch.setUint32(16, crc, true)
    ch.setUint32(20, cos.length, true); ch.setUint32(24, e.dades.length, true); ch.setUint16(28, nom.length, true)
    ch.setUint32(42, pos, true)
    central.push(new Uint8Array(ch.buffer), nom)
    pos += 30 + nom.length + cos.length
  }
  const midaCentral = central.reduce((s, x) => s + x.length, 0)
  const fi = new DataView(new ArrayBuffer(22))
  fi.setUint32(0, 0x06054b50, true); fi.setUint16(8, entrades.length, true); fi.setUint16(10, entrades.length, true)
  fi.setUint32(12, midaCentral, true); fi.setUint32(16, pos, true)
  const tots = [...trossos, ...central, new Uint8Array(fi.buffer)]
  const out = new Uint8Array(new ArrayBuffer(tots.reduce((s, x) => s + x.length, 0)))
  let o = 0
  for (const x of tots) { out.set(x, o); o += x.length }
  return out
}

/** Construeix el .xlsx com a bytes. */
export async function construeixXlsx(fulls: FullXlsx[]): Promise<Uint8Array<ArrayBuffer>> {
  const e = (nom: string, text: string): Entrada => ({ nom, dades: enc.encode(text) })
  const cap = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
  return zip([
    e('[Content_Types].xml', cap + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
      + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'
      + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
      + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
      + fulls.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')
      + '</Types>'),
    e('_rels/.rels', cap + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
    e('xl/workbook.xml', cap + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'
      + fulls.map((f, i) => `<sheet name="${nomFull(f.nom)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') + '</sheets></workbook>'),
    e('xl/_rels/workbook.xml.rels', cap + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      + fulls.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')
      + `<Relationship Id="rId${fulls.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`),
    e('xl/styles.xml', STYLES),
    ...fulls.map((f, i) => e(`xl/worksheets/sheet${i + 1}.xml`, xmlFull(f))),
  ])
}

export async function descarregaXlsx(nom: string, fulls: FullXlsx[]) {
  const bytes = await construeixXlsx(fulls)
  const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = nom
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
