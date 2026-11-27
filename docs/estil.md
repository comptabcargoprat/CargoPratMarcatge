# Estil visual · CargoPratMarcatge

Guia per a tots els fils de desenvolupament. Idioma de la interfície: **català**. Base: l'app actual (Cargo Prat SAS) amb millores.

## 1. Identitat (es manté)

- Logo `logo` de Cargo Prat (PNG transparent, 1202×682) a la capçalera, amb el curs (`2026/2027`) al costat.
- Tipografies: **Plus Jakarta Sans** (text) i **JetBrains Mono** (hores, identificadors). Allotjades al propi lloc, no des de Google Fonts.
- Base slate: fons `slate-50`, targetes blanques amb vora `slate-200`, cantonades `rounded-xl`/`rounded-2xl`.
- Vista de l'alumne en **mode fosc** (`slate-950`/`900`/`800`); vista de formadors en **mode clar**.
- Capçalera: icona en caixa tintada + títol + subtítol `slate-500`.
- Pestanyes com a control segmentat (`bg-slate-100`, activa blanca o `slate-900`).
- Insígnies arrodonides amb vora i fons tintat.
- Taules a escriptori, targetes a mòbil.

## 2. Colors

| Ús | Color | Nota |
|---|---|---|
| Blau de marca (logo) | `#0095D6` | Decoratiu, gràfics, ratlles. No per a text petit amb fons blanc |
| Primari (botons, enllaços, pestanya activa) | `#0077B3` | Contrast ≈ 4,9:1 amb blanc (AA) |
| Gris de marca (logo) | `#65696B` | Títols secundaris, contrast ≈ 5,5:1 sobre blanc |
| Entrada / correcte / resolt | `emerald` | |
| Sortida / pendent | `amber` | |
| Error / festiu / rebutjat | `rose` | |
| A l'espera de l'alumne | `purple` | |
| Informació | `sky` | |

Proposta: el blau del logo substitueix l'índigo de l'app actual com a color primari. Pendent de confirmació de l'usuari.

Sobre fons fosc, el logo va dins d'un requadre blanc arrodonit (el gris de "CARGO" no té prou contrast sobre fosc).

## 3. Millores respecte a l'app actual

- Tokens de disseny en un únic tema Tailwind v4 (`@theme`).
- Kit únic de components: `Button`, `Badge`, `Card`, `Tabs`, `Modal`, `DataTable`.
- Mida mínima de cos 13 px i secundari 12 px (avui hi ha molt de 10-11 px).
- Contrast AA: no usar `slate-400` sobre blanc per a text útil.
- Botons tàctils d'almenys 44 px. Botó de fitxar gran i únic, segons l'estat (entrada o sortida).
- L'estat mai només per color: icona + text + color. Menys dependència d'emojis.
- Estats de càrrega, buit i error a totes les pantalles. Focus visible i navegació amb teclat.
- Tots els textos en un únic fitxer de cadenes.
- Amplada de contingut responsiva, no un 80 % fix.
- Estils d'impressió per als informes.
- Tipografies allotjades al propi lloc (RGPD: Google Fonts envia la IP de l'alumne a Google).
