// Imprimeix només la zona .zona-impressio, sense la resta de la pàgina
export function imprimeixZona() {
  document.body.classList.add('imprimint-zona')
  const neteja = () => {
    document.body.classList.remove('imprimint-zona')
    window.removeEventListener('afterprint', neteja)
  }
  window.addEventListener('afterprint', neteja)
  window.print()
}
