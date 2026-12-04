-- 18.NetejaProves · Neteja de les dades de prova abans d'obrir l'app als alumnes (R10). Només dades; no toca l'esquema.
-- S'executa al SQL Editor de Supabase (com a postgres: el que s'esborra aquí no queda a l'auditoria).
-- Fes-ho PER PASSOS: primer el PAS 0 (només mira), després el PAS 1; el PAS 2 i el PAS 3 són opcionals i estan comentats.
-- Cap pas toca `config` (tokens, xarxes, límits), `formadors`, `festius` ni cursos que no siguin «Curs de prova».

-- PAS 0 · Què hi ha ara (només lectura)
select 'cursos' as taula, count(*) as files from public.cursos
union all select 'alumnes', count(*) from public.alumnes
union all select 'fitxatges', count(*) from public.fitxatges
union all select 'avisos', count(*) from public.avisos
union all select 'dispositius', count(*) from public.dispositius
union all select 'auditoria', count(*) from public.auditoria;

select a.num, a.nom, a.estat, c.nom as curs
from public.alumnes a left join public.cursos c on c.id = a.curs_id
order by a.num;

-- PAS 1 · Dades sembrades per 11.DadesProva.sql («Alumne Prova» i «Curs de prova»). Re-executable.
do $$
declare v_al uuid[]; v_cursos uuid[];
begin
  select coalesce(array_agg(id), '{}') into v_al from public.alumnes where nom = 'Alumne Prova';
  select coalesce(array_agg(id), '{}') into v_cursos from public.cursos where nom = 'Curs de prova';
  delete from public.fitxatges where alumne_id = any (v_al);
  delete from public.alumnes where id = any (v_al);          -- PIN, avisos, dispositius i esdeveniments s'esborren en cascada
  -- Alumnes que s'hagin creat durant les proves dins del curs de prova: surten aquí per no deixar el curs penjat
  if exists (select 1 from public.alumnes where curs_id = any (v_cursos)) then
    raise exception 'El «Curs de prova» encara té alumnes (vegeu el PAS 2). No s''ha esborrat res.';
  end if;
  delete from public.cursos where id = any (v_cursos);       -- períodes i excepcions, en cascada
end $$;

/* PAS 2 · OPCIONAL · Alumnes creats només per provar (bateria B3/B4).
   Posa els números d'alumne (columna «num» del PAS 0) a la llista i treu els comentaris. Esborra també les seves marques,
   avisos, PIN i dispositius. NO es pot desfer.

do $$
declare v_num int[] := array[ /* p. ex. 2, 3, 4 */ ]::int[];
        v_al uuid[];
begin
  select coalesce(array_agg(id), '{}') into v_al from public.alumnes where num = any (v_num);
  delete from public.fitxatges where alumne_id = any (v_al);
  delete from public.alumnes where id = any (v_al);
end $$;
*/

/* PAS 3 · OPCIONAL · Buidar l'auditoria i els codis del dia de les proves (deixa el registre net per a l'operació real).
   Només si no vols conservar el que s'ha fet durant les proves. NO es pot desfer.

delete from public.auditoria;
delete from public.codi_dia;
*/

-- PAS 4 · Comprovació final (només lectura): tornen els mateixos recomptes que al PAS 0, ja sense les dades de prova.
select 'cursos' as taula, count(*) as files from public.cursos
union all select 'alumnes', count(*) from public.alumnes
union all select 'fitxatges', count(*) from public.fitxatges
union all select 'avisos', count(*) from public.avisos
union all select 'dispositius', count(*) from public.dispositius
union all select 'auditoria', count(*) from public.auditoria;

-- Després: regenera els dos tokens (F10 Configuració) i imprimeix el QR definitiu.
