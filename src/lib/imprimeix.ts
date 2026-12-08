export type Orientacio = 'vertical' | 'horitzontal'

// Imprimeix només la zona .zona-impressio, sense la resta de la pàgina.
// L'orientació s'aplica amb un @page temporal que es retira en acabar d'imprimir.
export function imprimeixZona(opcions?: { orientacio?: Orientacio }) {
  document.body.classList.add('imprimint-zona')
  let estil: HTMLStyleElement | null = null
  if (opcions?.orientacio) {
    estil = document.createElement('style')
    estil.textContent = `@page { size: A4 ${opcions.orientacio === 'horitzontal' ? 'landscape' : 'portrait'}; margin: 1cm; }`
    document.head.appendChild(estil)
  }
  const neteja = () => {
    document.body.classList.remove('imprimint-zona')
    estil?.remove()
    window.removeEventListener('afterprint', neteja)
  }
  window.addEventListener('afterprint', neteja)
  window.print()
}
