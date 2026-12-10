# CargoPratMarcatge

App de marcatge (fitxatge) d'entrada/sortida d'alumnes · SEFED · Cargo Prat SAS.
Vite + React + TypeScript + Tailwind v4 a GitHub Pages; backend a Supabase (UE).
Documentació a `docs/` (`05.Decisions.md` primer); SQL a `supabase/`.

## Desenvolupament
```
npm ci
npm run dev
npm run build
```
Les variables `VITE_SUPABASE_URL` i `VITE_SUPABASE_ANON_KEY` són públiques per disseny
(`.env.production`). **Mai** hi van la `service_role`, la contrasenya SMTP ni la de la BD.

## Rutes (HashRouter)
`#/` · `#/q/<tokenPorta>` · `#/pc/<tokenPc>` · `#/formador/…` · `#/kit` (kit de components)

## Logo
Cal posar el fitxer a `public/logo.png`; mentre no hi sigui es mostra el nom del centre.
