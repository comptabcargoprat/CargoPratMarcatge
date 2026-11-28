import { useEffect, useState } from 'react'

/** Hora del servidor «HH:MM:SS» que avança sola entre consultes. */
export default function Rellotge({ base }: { base: string }) {
  const [t0] = useState(() => performance.now())
  const [ara, setAra] = useState(t0)
  useEffect(() => {
    const id = setInterval(() => setAra(performance.now()), 1000)
    return () => clearInterval(id)
  }, [])
  const [h, m, s] = base.split(':').map(Number)
  const total = (h * 3600 + m * 60 + s + Math.floor((ara - t0) / 1000)) % 86400
  const p = (n: number) => String(n).padStart(2, '0')
  return <span className="hora">{`${p(Math.floor(total / 3600))}:${p(Math.floor((total % 3600) / 60))}:${p(total % 60)}`}</span>
}
