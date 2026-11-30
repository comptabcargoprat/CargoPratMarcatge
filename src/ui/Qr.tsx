import { useEffect, useState } from 'react'
import QRCode from 'qrcode'

/** QR com a SVG (sense CDN ni serveis externs). El text és una cadena: dependència estable. */
export function Qr({ text, mida = 220, etiqueta }: { text: string; mida?: number; etiqueta: string }) {
  const [svg, setSvg] = useState('')
  useEffect(() => {
    let viu = true
    QRCode.toString(text, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' }).then((s) => {
      if (viu) setSvg(s)
    })
    return () => {
      viu = false
    }
  }, [text])
  return (
    <div
      role="img"
      aria-label={etiqueta}
      className="inline-block rounded-xl border border-vora bg-white p-2 [&>svg]:block [&>svg]:h-full [&>svg]:w-full"
      style={{ width: mida, height: mida }}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  )
}
