# CargoPrat — Guía de Estilo y Sistema de Diseño UI (AI Spec)

> **Instrucciones para la IA:** Utiliza este documento como **fuente única de verdad** para diseñar, maquetar o refactorizar cualquier pantalla de la plataforma **CargoPrat** (gestión de control horario, asistencia de alumnado/personal, cursos y auditoría). Todo el contenido visual debe mantener coherencia absoluta con el menú lateral actual, soportar **Modo Claro**, **Modo Oscuro** y **Responsive Móvil (`< 768px`)**.
>
> **Idioma de la interfaz:** Todos los textos visibles de la UI (menús, botones, cabeceras, badges, placeholders y estados) deben redactarse en **catalán** siguiendo la nomenclatura oficial del sistema.

---

## 1. Identidad de Marca y Paleta Real CargoPrat

Extraída directamente del logotipo oficial de **CARGO Prat** y su menú actual:

- **Azul Cerúleo Corporativo (`--cp-brand-blue` / `#0095D9`):** Color del ala/flecha y tipografía *"Prat"* del logotipo. Es el color protagonista para identidad, estados activos, gráficos principales y foco.
- **Azul Accesible de Texto/Acción (`--cp-accent`):** `#007CB8` en modo claro (garantiza contraste WCAG AA en texto sobre fondo tintado) y `#38BDF8` en modo oscuro.
- **Gris Antracita (`--cp-charcoal` / `#4B5055`):** Color de la tipografía *"CARGO"* del logotipo. Aporta sobriedad técnica en tipografías y elementos neutros.
- **Azul Marino Estructural (`--cp-navy` / `#0B3C5D`):** Tono profundo complementario al cerúleo para botones primarios sólidos, series base de gráficos y jerarquía alta.
- **Naranja Operativo (`--cp-orange` / `#EA580C`):** Color de énfasis secundario reservado para alertas críticas (ej. *Sense sortida*, incidencias abiertas, retrasos) y CTAs de alta prioridad.

### Regla de tratamiento del Logotipo (`CARGO Prat`)
- **En Modo Claro:** Se muestra el logotipo original en la cabecera del menú lateral (`width: ~136px`, sin recuadro artificial, con padding generoso).
- **En Modo Oscuro:** Dado que la palabra *"CARGO"* es gris antracita oscura, el logotipo debe alojarse sobre una píldora limpia blanca/clara (`background: rgba(255, 255, 255, 0.94); padding: 6px 12px; border-radius: 10px;`) o usar su versión monocroma/invertida para preservar el contraste.
- **En Sidebar Colapsado (`72px`):** Mostrar únicamente el isotipo compacto (pájaro/emblema) o badge `CP` de `38x38px`.

---

## 2. Arquitectura del Menú Lateral (Sidebar)

La barra lateral sigue la estética **Seamless Surface** (mismo fondo limpio que las tarjetas, sin bloques oscuros estridentes en modo claro) y replica exactamente los ítems actuales de la aplicación:

### Ítems oficiales de navegación
1. `Avui` *(Dashboard operativo diario y resumen en tiempo real)*
2. `Alumnes` *(Listado, asistencia y estado del alumnado)*
3. `Sense sortida` *(Alerta operativa de fichajes sin salida registrada)*
4. `Avisos` *(Centro de notificaciones y mensajería)*
5. `Informes` *(Analítica con gráficos de barras, quesitos y anillos)*
6. `Calendari` *(Cuadrícula mensual completa de turnos, cursos y festivos)*
7. `Cursos` *(Gestión de formaciones activas)*
8. `Formadors` *(Equipo docente y asignación)*
9. `Configuració` *(Parámetros del sistema)*
10. `Auditoria` *(Registro inmutable de trazabilidad y logs)*
11. `El meu compte` *(Perfil, preferencias y cierre de sesión)*

> **Agrupación opcional recomendada:** Para mejorar el escaneo visual cuando se amplíe la barra, pueden agruparse con micro-etiquetas en mayúsculas (`11px`, `letter-spacing: 0.08em`, `--text-muted`) y un divisor fino (`1px solid var(--border-subtle)`) separando la operativa diaria, la gestión académica y el bloque de sistema/cuenta (`Configuració`, `Auditoria`, `El meu compte`).

### Anatomía del ítem activo (según captura actual de `Auditoria`)
- Fondo tintado azul hielo suave (`--cp-accent-soft`).
- Borde fino perimetral sutil (`1px solid var(--cp-accent-border)`).
- Icono lineal (`1.5px` de grosor) y texto en `--cp-accent` con peso `600` (`semi-bold`).
- Radio de esquina: `8px–10px`, altura `40px`.

### Estados de la barra lateral
- **Expandida (`256px`):** Logo superior + botón colapsador `<` + iconos con etiqueta y badges/tags opcionales + **Switch de tema Sol/Luna** en el pie.
- **Colapsada / Rail (`72px`):** Solo iconos centrados (`46x46px`), badges numéricos flotando en la esquina superior derecha del icono y **tooltip de alto contraste** (`--bg-tooltip`) al hacer hover.

---

## 3. Declaración de Tokens CSS (Claro y Oscuro)

```css
:root {
  /* --- Tipografía --- */
  --font-sans: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;

  /* --- Escala Tipográfica --- */
  --text-xs: 0.6875rem;   /* 11px - Micro-etiquetas de sección */
  --text-sm: 0.8125rem;   /* 13px - Subtítulos, badges, inputs */
  --text-base: 0.875rem;  /* 14px - Ítems menú, cuerpo UI, tablas */
  --text-md: 1rem;        /* 16px - Títulos de tarjeta */
  --text-lg: 1.25rem;     /* 20px - Mes calendario, subsecciones */
  --text-xl: 1.5rem;      /* 24px - Títulos H1 de vista */
  --text-2xl: 1.875rem;   /* 30px - Cifras KPI */

  /* --- Geometría & Layout --- */
  --sidebar-width-expanded: 256px;
  --sidebar-width-collapsed: 72px;
  --topbar-height-desktop: 68px;
  --topbar-height-mobile: 56px;
  --bottombar-height-mobile: 64px;

  --radius-sm: 6px;       /* Tooltips, mini-pills */
  --radius-md: 8px;       /* Ítems nav, botones, inputs */
  --radius-lg: 12px;      /* Cards, popovers, calendarios */
  --radius-pill: 9999px;  /* Badges, switches, avatares */

  --transition-fast: 150ms cubic-bezier(0.4, 0, 0.2, 1);
  --transition-layout: 240ms cubic-bezier(0.4, 0, 0.2, 1);

  /* ========================================================================
     MODO CLARO (LIGHT THEME — DEFAULT)
     ======================================================================== */
  --bg-canvas: #F8FAFC;
  --bg-surface: #FFFFFF;
  --bg-surface-subtle: #F1F5F9;
  --bg-popover: #FFFFFF;
  --bg-tooltip: #0F172A;

  --text-primary: #0F172A;
  --text-secondary: #475569;
  --text-muted: #64748B;
  --text-on-tooltip: #FFFFFF;
  --text-on-brand: #FFFFFF;

  --border-subtle: #E2E8F0;
  --border-strong: #CBD5E1;

  /* Marca CargoPrat */
  --cp-brand-blue: #0095D9;       /* Azul exacto del logo "Prat" */
  --cp-charcoal: #4B5055;         /* Gris antracita del logo "CARGO" */
  --cp-navy: #0B3C5D;             /* Marino estructural (CTAs primarios / gráficos) */
  --cp-navy-hover: #082D47;
  --cp-navy-soft: rgba(11, 60, 93, 0.08);

  --cp-accent: #007CB8;           /* Azul accesible para texto/icono activo */
  --cp-accent-soft: rgba(0, 149, 217, 0.09);
  --cp-accent-border: rgba(0, 149, 217, 0.24);

  --cp-orange: #EA580C;           /* Énfasis operativo ("Sense sortida" / alertas) */
  --cp-orange-hover: #C2410C;
  --cp-orange-soft: rgba(234, 88, 12, 0.10);

  /* Semánticos */
  --status-success: #059669;
  --status-success-soft: rgba(5, 150, 105, 0.10);
  --status-warning: #D97706;
  --status-warning-soft: rgba(217, 119, 6, 0.10);
  --status-danger: #DC2626;
  --status-danger-soft: rgba(220, 38, 38, 0.10);
  --status-info: #0095D9;

  /* Sombras */
  --shadow-card: 0 1px 2px 0 rgba(15, 23, 42, 0.04);
  --shadow-btn: 0 2px 6px -1px rgba(15, 23, 42, 0.06);
  --shadow-popover: 0 10px 30px -5px rgba(15, 23, 42, 0.10), 0 4px 10px -4px rgba(15, 23, 42, 0.05);
}

/* ==========================================================================
   MODO OSCURO (DARK THEME)
   ========================================================================== */
[data-theme="dark"] {
  --bg-canvas: #0A0E14;
  --bg-surface: #0F141B;
  --bg-surface-subtle: #171E28;
  --bg-popover: #141B24;
  --bg-tooltip: #F8FAFC;

  --text-primary: #F1F5F9;
  --text-secondary: #94A3B8;
  --text-muted: #64748B;
  --text-on-tooltip: #0F172A;
  --text-on-brand: #FFFFFF;

  --border-subtle: #1E2733;
  --border-strong: #2D394A;

  --cp-brand-blue: #38BDF8;
  --cp-charcoal: #CBD5E1;
  --cp-navy: #257BB5;
  --cp-navy-hover: #318AC7;
  --cp-navy-soft: rgba(37, 123, 181, 0.18);

  --cp-accent: #38BDF8;
  --cp-accent-soft: rgba(56, 189, 248, 0.12);
  --cp-accent-border: rgba(56, 189, 248, 0.28);

  --cp-orange: #FB923C;
  --cp-orange-hover: #F97316;
  --cp-orange-soft: rgba(251, 146, 60, 0.14);

  --status-success: #34D399;
  --status-success-soft: rgba(52, 211, 153, 0.14);
  --status-warning: #FBBF24;
  --status-warning-soft: rgba(251, 191, 36, 0.14);
  --status-danger: #F87171;
  --status-danger-soft: rgba(248, 113, 113, 0.14);
  --status-info: #38BDF8;

  --shadow-card: none;
  --shadow-btn: none;
  --shadow-popover: 0 16px 36px -6px rgba(0, 0, 0, 0.55), 0 0 0 1px var(--border-subtle);
}
```

---

## 4. Cabecera Superior y Barra de Búsqueda

La cabecera superior (`68px` fija en desktop) unifica contexto, búsqueda y acciones rápidas:

1. **Migas de pan (*Breadcrumb*):** `CargoPrat > [Vista actual]` (ej. `CargoPrat > Auditoria`).
2. **Barra de búsqueda inteligente (`.cp-search-bar`):**
   - Altura `40px`, ancho máximo `440px`, fondo `--bg-surface-subtle` que pasa a `--bg-surface` con anillo de foco `--cp-accent-soft` al escribir.
   - Incluye: **Icono lupa** + **Input** (*"Cercar alumnes, registres, cursos o incidències..."*) + **Selector de ámbito conmutable** (`Aquesta vista` / `Global`) + **Badge de atajo** (`⌘K`).
3. **Acciones derechas:**
   - **Selector de Centro / Workspace (`.cp-btn-workspace`):** Píldora elevada con iniciales `CP`, centro actual (`El Prat · Formació ⌄`).
   - **Campana de avisos:** Botón cuadrado `38x38px` con punto de alerta `--cp-orange`.
   - **Trigger de Usuario + Popover flotante:** Avatar circular con iniciales/foto, nombre y rol; al pulsar despliega una tarjeta elevada (`width: 248px`, `border-radius: 12px`) con cabecera de usuario, divisor, accesos rápidos y versión en el pie.

---

## 5. Taxonomía de Botones y Componentes Base

Todos los iconos del sistema deben ser **lineales minimalistas (`stroke-width: 1.5px`, puntas redondeadas)**. Todas las cifras de horas, porcentajes, DNI, fechas y tablas deben usar `font-variant-numeric: tabular-nums`.

### Jerarquía de Botones (`height: 40px` desktop / `46px` móvil)
1. **Primario Sólido (`.cp-btn-primary`):** Fondo `--cp-navy`, texto blanco. Uso: acciones principales de gestión (*Exportar informe*, *Desar canvis*).
2. **Énfasis Operativo (`.cp-btn-accent`):** Fondo `--cp-orange`, texto blanco. Uso: acciones críticas o de registro inmediato (*Fitxar sortida*, *Resoldre sense sortida*).
3. **Botón Elevado con Icono Circular (`.cp-btn-pill-icon`):** Fondo `--bg-surface`, borde `1px solid var(--border-subtle)`, sombra sutil y un **círculo tintado a la izquierda** (`26px`) con icono en verde (`--status-success-soft`), azul (`--cp-accent-soft`) o naranja (`--cp-orange-soft`). Uso: acciones de creación o apertura rápida (*+ Nou alumne*, *+ Nou torn*).
4. **Soft / Tintado (`.cp-btn-soft`):** Fondo `--cp-accent-soft`, texto `--cp-accent`. Uso: acciones secundarias destacadas (*Iniciar pausa*, *Avui*).
5. **Outline (`.cp-btn-outline`):** Fondo `--bg-surface`, borde `1px solid var(--border-subtle)`. Uso: acciones neutras (*Descarregar PDF*).

### Tarjetas (`Cards`), Tabs y Badges
- **Tarjetas (`.cp-card`):** Fondo `--bg-surface`, borde `1px solid var(--border-subtle)`, `border-radius: 12px`, `padding: 24px`. Sin sombras pesadas.
- **Badges de estado (`.cp-badge`):** Píldoras redondeadas con el patrón *fondo tintado al 10% + texto saturado*:
  - Validado / Activo: `--status-success-soft` / `--status-success`
  - En curso / Informativo: `--cp-accent-soft` / `--cp-accent`
  - Pendiente / Sense sortida: `--cp-orange-soft` / `--cp-orange`
  - Error / Festivo / Baja: `--status-danger-soft` / `--status-danger`
- **Summary Strip:** Franja horizontal de 3–4 columnas para metadatos de contexto (*Centre*, *Alumnes actius*, *Període*) + badge de estado a la derecha.
- **Activity Feed:** Lista vertical con divisor `1px` entre filas, avatar circular izquierdo, nombre + acción y marca temporal alineada a la derecha.

---

## 6. Estándares de Visualización de Datos (Gráficos y Calendario)

Para mantener la limpieza visual, **prohibido usar gráficos con degradados estridentes o bordes 3D**. Todos los gráficos deben implementarse en SVG limpio usando exclusivamente las variables `--cp-navy`, `--cp-brand-blue`, `--cp-accent`, `--cp-orange` y `--status-success`.

### 6.1 KPI Cards con Sparkline
- Grid de 4 columnas en desktop (`2x2` en tablet/móvil).
- Parte superior: etiqueta, cifra grande (`30px`, `tabular-nums`), delta porcentual y un **icono en círculo tintado** (`38x38px`).
- Parte inferior: mini gráfico de línea/área (*sparkline*) pegado al borde inferior de la card con relleno translúcido al 10%.

### 6.2 Gráficos de Barras
- Líneas guía horizontales discontinuas (`stroke-dasharray: 4 4`, `--border-subtle`).
- Barras con esquinas superiores redondeadas (`rx="4"` o `rx="5"`).
- **Barras agrupadas o comparativas:** Serie 1 en `--cp-navy`, Serie 2 en `--cp-accent`, Serie 3 (alertas/ausencias) en `--cp-orange`.
- Leyenda superior derecha con puntos de color de `8px`.

### 6.3 Gráficos de Quesito (Pie & Donut)
- **Quesito Sólido (*Pie Chart*):** Porciones llenas hasta el centro separadas únicamente por un trazo limpio del color del fondo (`stroke: var(--bg-surface); stroke-width: 2px`), acompañado de leyenda lateral en dos columnas (punto de color + etiqueta + valor/porcentaje).
- **Quesito Donut Multi-segmento:** Anillo grueso (`stroke-width: 22`) con cifra total y subtítulo centrados en el interior.
- **Tarjetas de Anillos de Progreso (Grid 3 columnas):** Anillo único (`132x132px`, `stroke-linecap: round`) mostrando fracción centrada (ej. `18/20`), debajo lista de 3 indicadores con puntos de estado (verde/naranja/gris) y enlace inferior `Veure detall ⌄`.

### 6.4 Cuadrícula de Calendario Mensual Completo (`7x5`)
- Cabecera con flechas `< Mes Any >`, botón `Avui` y leyenda horizontal de 5 estados.
- Rejilla de 7 columnas (`Dl` a `Dg`) con bordes `1px solid var(--border-subtle)` y altura mínima de celda `112px` en desktop.
- **Estados de celda:**
  - *Día actual:* Fondo `--cp-accent-soft`, línea superior de `2px` en `--cp-accent` y número de día dentro de círculo sólido `--cp-accent`.
  - *Fin de semana:* Sombreado muy sutil (`rgba(148, 163, 184, 0.04)`).
  - *Fuera de mes:* `opacity: 0.55` y fondo `--bg-canvas`.
- **Contenido de celda:** Arriba número de día + total horas; debajo píldoras de evento (`border-radius: 5px`, `font-size: 11px`, borde izquierdo de `2.5px` en color semántico).

---

## 7. Reglas para Versión Móvil (`< 768px`)

1. **Navegación Híbrida:**
   - El menú lateral desktop desaparece y se convierte en un **Off-Canvas Drawer** (`280px`) activado por botón hamburguesa con fondo difuminado (`backdrop-filter: blur(4px)`).
   - **Top App Bar fija (`56px`):** Botón menú (`44x44px`) + Emblema CargoPrat + Título de vista + Toggle tema + Avatar.
   - **Strip de búsqueda móvil:** Inmediatamente debajo de la Top Bar, a ancho completo (`height: 44px`).
   - **Bottom Navigation Bar fija (`64px` + `safe-area-inset-bottom`):** 5 accesos directos prioritarios (`Avui`, `Sense sortida` o `Alumnes`, `Calendari`, `Informes`, `Més` para abrir el Drawer completo). El ítem activo lleva una píldora `--cp-accent-soft` rodeando el icono.
2. **Adaptación de componentes:**
   - **Touch targets:** Todos los botones, filas clicables e inputs pasan a `44px–48px` de altura mínima.
   - **Tablas a Tarjetas (*Table-to-Card*):** Se oculta la `<table>` tradicional y cada registro se muestra como tarjeta apilada con fecha + badge arriba, y 3 columnas compactas debajo.
   - **Calendario en móvil:** La cuadrícula de 7 columnas se mantiene compacta (`min-height: 62px`), oculta el texto de las píldoras y las transforma en **barras/puntos indicadores de color (`16x4px`)** centrados bajo el número del día para evitar desbordamiento horizontal.

---

## 8. Checklist de Verificación para la IA

Antes de generar cualquier pantalla para CargoPrat, comprueba:
- [ ] ¿Los textos visibles de la interfaz están en **catalán** y respetan los nombres del menú (`Avui`, `Alumnes`, `Sense sortida`, `Avisos`, `Informes`, `Calendari`, `Cursos`, `Formadors`, `Configuració`, `Auditoria`, `El meu compte`)?
- [ ] ¿El ítem activo del sidebar replica el fondo azul hielo suave + borde sutil (`--cp-accent-soft` + `--cp-accent-border`)?
- [ ] ¿Se respeta el tratamiento seguro del logotipo `CARGO Prat` en Modo Oscuro?
- [ ] ¿Todos los iconos usan trazo lineal uniforme de `1.5px`?
- [ ] ¿Todas las cifras y tablas aplican `font-variant-numeric: tabular-nums`?
- [ ] ¿Los gráficos y calendarios usan exclusivamente la paleta corporativa sin gradientes ni sombras pesadas?
- [ ] ¿En `< 768px` funciona el patrón Topbar + Búsqueda + Drawer + Bottom Bar + Table-to-Card + Calendario compacto?

---

## Implementació a l'app (resum tècnic)

- **Tokens**: `src/index.css`. Els tokens de la guia viuen a `.tema-clar` (mode clar per defecte) i, en mode fosc, a `html[data-mode="fosc"] .tema-clar` i `.tema-fosc` (pantalles d'alumne, sempre fosques). Les utilitats Tailwind (`bg-targeta`, `text-text2`, `border-vora`, `bg-ok-bg`…) s'apliquen sobre aquests tokens. Mode clar/fosc: `src/mode.ts` (interruptor sol/lluna).
- **Tipografia**: Inter variable allotjada a `public/fonts` (cap petició a tercers); xifres tabulars a tota l'app.
- **Estructura**: `src/formador/ShellGuia.tsx` (barra lateral, capçalera, calaix i barra inferior mòbil), `CercaGuia.tsx` (cerca global, Ctrl+F), `comptadors.ts` (números del menú).
- **Gràfics i targetes**: `src/ui/Grafics.tsx` (KPI amb sparkline, barres, quesito, donut, anells, franja de resum, activitat), SVG pur amb la paleta de la guia.
- **Taules**: `src/ui/DataTable.tsx`; totes les taules tenen cerca pròpia i, per columna, ordre i filtre per valors (com a Excel). Cada columna declara `valor` (text mostrat) i, si cal, `ordre`.
- **Dates**: `CampData` és un sol camp `dd/mm/aaaa` (es pot escriure sense barres) amb botó de calendari (`BotoCalendari`).
- **Calendari**: paleta tancada de 16 colors (8 lectius · 4 festius · 4 excepcions), a `src/formador/paleta.ts`; la base de dades només n'accepta els colors de cada categoria (`supabase/21.PaletaCalendari.sql`).
- **Curs actiu**: es recorda per formador (`cpm.curs.<id>`) i el fan servir la capçalera, la cerca («Curs actiu» / «Global») i els filtres de curs de les pantalles (`useFiltreCurs`).
