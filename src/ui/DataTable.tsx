import type { ReactNode } from 'react'

export type Columna<T> = { clau: string; titol: string; cel: (f: T) => ReactNode; dreta?: boolean }

// Taula a escriptori, targetes a mòbil.
export function DataTable<T>({ columnes, files, id }: { columnes: Columna<T>[]; files: T[]; id: (f: T) => string }) {
  return (
    <>
      <div className="hidden overflow-x-auto rounded-2xl border border-vora bg-targeta md:block">
        <table className="w-full border-collapse text-[15px]">
          <thead>
            <tr className="border-b border-vora bg-elevat text-left text-[13px] text-text2">
              {columnes.map((c) => (
                <th key={c.clau} scope="col" className={`px-4 py-2.5 font-semibold ${c.dreta ? 'text-right' : ''}`}>{c.titol}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {files.map((f) => (
              <tr key={id(f)} className="border-b border-vora last:border-0">
                {columnes.map((c) => (
                  <td key={c.clau} className={`px-4 py-3 ${c.dreta ? 'text-right' : ''}`}>{c.cel(f)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="grid gap-3 md:hidden">
        {files.map((f) => (
          <li key={id(f)} className="rounded-2xl border border-vora bg-targeta p-4">
            <dl className="grid gap-2">
              {columnes.map((c) => (
                <div key={c.clau} className="flex items-baseline justify-between gap-4">
                  <dt className="text-[13px] text-text2">{c.titol}</dt>
                  <dd className="text-right">{c.cel(f)}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
    </>
  )
}
