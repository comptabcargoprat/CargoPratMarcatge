import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { Badge, type To } from './Badge'

type Av = { id: number; to: To; text: string }
const Ctx = createContext<(to: To, text: string) => void>(() => {})
export const useToast = () => useContext(Ctx)

// aria-live: els lectors de pantalla anuncien el resultat de cada acció.
export function ToastProvider({ children }: { children: ReactNode }) {
  const [llista, setLlista] = useState<Av[]>([])
  const avisa = useCallback((to: To, text: string) => {
    const id = Date.now() + Math.random()
    setLlista((l) => [...l, { id, to, text }])
    setTimeout(() => setLlista((l) => l.filter((x) => x.id !== id)), 4000)
  }, [])
  return (
    <Ctx.Provider value={avisa}>
      {children}
      <div aria-live="polite" className="no-imprimir pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4">
        {llista.map((a) => (
          <div key={a.id} data-ui="toast" className="pointer-events-auto rounded-2xl border border-vora bg-targeta p-2 shadow-lg">
            <Badge to={a.to}>{a.text}</Badge>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  )
}
