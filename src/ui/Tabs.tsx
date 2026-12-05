// Control segmentat accessible (fletxes per canviar de pestanya).
export type Pestanya = { id: string; etiqueta: string }

export function Tabs({ pestanyes, actiu, onCanvi }: { pestanyes: Pestanya[]; actiu: string; onCanvi: (id: string) => void }) {
  const mou = (i: number) => onCanvi(pestanyes[(i + pestanyes.length) % pestanyes.length].id)
  return (
    <div data-ui="tabs" role="tablist" className="inline-flex rounded-xl border border-vora bg-elevat p-1">
      {pestanyes.map((p, i) => {
        const on = p.id === actiu
        return (
          <button
            key={p.id}
            role="tab"
            type="button"
            aria-selected={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onCanvi(p.id)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight') mou(i + 1)
              if (e.key === 'ArrowLeft') mou(i - 1)
            }}
            className={`min-h-10 rounded-lg px-4 text-[15px] font-semibold ${on ? 'bg-primari text-white' : 'text-text2 hover:text-text'}`}
          >
            {p.etiqueta}
          </button>
        )
      })}
    </div>
  )
}
