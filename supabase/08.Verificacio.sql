-- =====================================================================
-- CargoPratMarcatge · 08.Verificacio.sql
-- Comprovacions de NOMÉS LECTURA després d'executar 02.Esquema.sql a Supabase.
-- No modifica res. Retorna una taula prova / resultat: totes han de ser OK.
-- Executa'l sencer al SQL Editor.
-- =====================================================================
with t as (
  select unnest(array['config','formadors','cursos','periodes','festius','excepcions','alumnes',
                      'alumne_pin','dispositius','dispositiu_events','avisos','fitxatges',
                      'codi_dia','auditoria']) as n
),
c(prova, ok) as (
  values
  ('V01 RLS activada a les 14 taules',
    (select count(*) from t join pg_class k
       on k.relname = t.n and k.relnamespace = 'public'::regnamespace and k.relrowsecurity) = 14),

  ('V02 anon sense cap privilegi de taula',
    not exists (select 1 from t where has_table_privilege('anon', 'public.' || t.n, 'select,insert,update,delete'))),

  ('V03 authenticated sense escriptura directa',
    not exists (select 1 from t where has_table_privilege('authenticated', 'public.' || t.n, 'insert,update,delete,truncate'))),

  ('V04 alumne_pin inaccessible (taula i columna)',
    not has_table_privilege('authenticated', 'public.alumne_pin', 'select')
    and not has_column_privilege('authenticated', 'public.alumne_pin', 'pin_hash', 'select')
    and not has_column_privilege('anon', 'public.alumne_pin', 'pin_hash', 'select')),

  ('V05 dispositius: token_hash no llegible, resta sí',
    not has_column_privilege('authenticated', 'public.dispositius', 'token_hash', 'select')
    and has_column_privilege('authenticated', 'public.dispositius', 'info', 'select')),

  ('V06 alumnes: lectura per columnes (no per taula)',
    has_column_privilege('authenticated', 'public.alumnes', 'nom', 'select')
    and not has_table_privilege('authenticated', 'public.alumnes', 'select')),

  ('V07 anon no executa cap f_*',
    not exists (select 1 from pg_proc p
                where p.pronamespace = 'public'::regnamespace and p.proname like 'f\_%'
                  and has_function_privilege('anon', p.oid, 'execute'))),

  ('V08 anon executa config_publica i alumne_*',
    exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'config_publica')
    and not exists (select 1 from pg_proc p
                    where p.pronamespace = 'public'::regnamespace
                      and (p.proname = 'config_publica' or p.proname like 'alumne\_%')
                      and not has_function_privilege('anon', p.oid, 'execute'))),

  ('V09 authenticated executa tots els f_*',
    not exists (select 1 from pg_proc p
                where p.pronamespace = 'public'::regnamespace and p.proname like 'f\_%'
                  and not has_function_privilege('authenticated', p.oid, 'execute'))),

  ('V10 esquema interna no accessible per anon',
    not has_schema_privilege('anon', 'interna', 'usage')
    and not exists (select 1 from pg_proc p
                    where p.pronamespace = 'interna'::regnamespace
                      and has_function_privilege('anon', p.oid, 'execute'))),

  ('V11 cap altra funció de public executable per anon',
    not exists (select 1 from pg_proc p
                where p.pronamespace = 'public'::regnamespace
                  and has_function_privilege('anon', p.oid, 'execute')
                  and not (p.proname = 'config_publica' or p.proname like 'alumne\_%'))),

  ('V12 disparadors sobre auth.users (2)',
    (select count(*) from pg_trigger
      where tgrelid = 'auth.users'::regclass and not tgisinternal
        and tgname in ('auth_bloqueja_alta', 'auth_enllaca')) = 2),

  ('V13 pgcrypto i unaccent a l''esquema extensions',
    (select count(*) from pg_extension e join pg_namespace n on n.oid = e.extnamespace
      where e.extname in ('pgcrypto', 'unaccent') and n.nspname = 'extensions') = 2),

  ('V14 config: 1 fila amb tokens de 36 caràcters i diferents',
    (select count(*) from public.config
      where length(token_porta) = 36 and length(token_pc) = 36 and token_porta <> token_pc) = 1),

  ('V15 primer administrador sembrat i actiu',
    exists (select 1 from public.formadors
             where email = 'o.vega.gonzalez@elprat.cat' and rol = 'admin' and actiu)),

  ('V16 dia Europe/Madrid (23:30 UTC del 31/12 = 1/1)',
    interna.dia_madrid('2026-12-31 23:30:00+00'::timestamptz) = date '2027-01-01'),

  ('V17 cap taula de public a Realtime',
    not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public')),

  ('V18 cap política d''escriptura a public',
    not exists (select 1 from pg_policies where schemaname = 'public' and cmd <> 'SELECT')),

  ('V19 alumne_pin sense cap política',
    not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'alumne_pin'))
)
select prova, case when ok then 'OK' else 'FALLA' end as resultat
from c
order by prova;

-- ---------------------------------------------------------------------
-- Job de manteniment (pg_cron). Executa'l APART: ha de tornar 1 fila amb active = true.
-- Si dóna error «schema cron does not exist»: activa pg_cron a Database > Extensions
-- i torna a executar el bloc del §8 de 02.Esquema.sql.
-- ---------------------------------------------------------------------
-- select jobname, schedule, active from cron.job where jobname = 'manteniment_diari';
