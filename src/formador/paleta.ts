// Paleta tancada del calendari: 8 colors per als períodes lectius, 4 per als festius i 4 per a les excepcions
// horàries. Cap color es repeteix entre categories. Els tons surten de la guia d'estil.
export type Categoria = 'lectiu' | 'festiu' | 'excepcio'

export type Color =
  | 'menta' | 'bosc' | 'turquesa' | 'cian' | 'cel' | 'mari' | 'indigo' | 'pissarra'
  | 'roig' | 'carmesi' | 'lavanda' | 'pruna'
  | 'groc' | 'ambre' | 'taronja' | 'teula'

export const PALETA: Record<Categoria, { clau: Color; hex: string }[]> = {
  lectiu: [
    { clau: 'menta', hex: '#6FD8AE' }, // verd menta suau
    { clau: 'bosc', hex: '#166534' }, // verd bosc fosc
    { clau: 'turquesa', hex: '#14B8A6' },
    { clau: 'cian', hex: '#06B6D4' },
    { clau: 'cel', hex: '#7DD3FC' }, // blau cel suau
    { clau: 'mari', hex: '#1E3A8A' }, // blau marí fosc
    { clau: 'indigo', hex: '#4F46E5' }, // índigo fred
    { clau: 'pissarra', hex: '#64748B' }, // gris pissarra
  ],
  festiu: [
    { clau: 'roig', hex: '#FCA5A5' }, // vermell suau
    { clau: 'carmesi', hex: '#9F1239' }, // carmesí fosc
    { clau: 'lavanda', hex: '#C4B5FD' }, // lavanda suau
    { clau: 'pruna', hex: '#581C87' }, // pruna fosc
  ],
  excepcio: [
    { clau: 'groc', hex: '#FDE68A' }, // groc suau
    { clau: 'ambre', hex: '#F59E0B' },
    { clau: 'taronja', hex: '#FDBA74' }, // taronja suau
    { clau: 'teula', hex: '#C2410C' }, // taronja teula fosc
  ],
}

export const HEX: Record<Color, string> = Object.fromEntries(Object.values(PALETA).flat().map((c) => [c.clau, c.hex])) as Record<Color, string>

export const CATEGORIES: Categoria[] = ['lectiu', 'festiu', 'excepcio']

/** Categoria de cada tipus de dia (només els que es pinten amb la paleta). */
export const CATEGORIA_TIPUS: Record<string, Categoria> = {
  lectiu: 'lectiu', festiu: 'festiu', no_lectiu: 'festiu', horari_especial: 'excepcio', lectiu_extra: 'excepcio',
}

/** Color quan no se n'ha triat cap. */
export const COLOR_DEFECTE: Record<string, Color> = {
  lectiu: 'menta', festiu: 'roig', no_lectiu: 'lavanda', horari_especial: 'ambre', lectiu_extra: 'groc',
}

export const permet = (cat: Categoria, c: Color | null) => c === null || PALETA[cat].some((x) => x.clau === c)
