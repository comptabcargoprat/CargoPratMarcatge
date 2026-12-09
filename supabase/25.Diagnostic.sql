-- =====================================================================
-- CargoPratMarcatge · 25.Diagnostic.sql  (DEC-143 a DEC-146)
-- Diagnòstic del sistema (Bloc 3):
--   · esquema_versions: cada .sql anota la seva versió (interna.anota_versio). Cap accés d'API:
--     només es llegeix des de f_diagnostic().
--   · interna.migracions_esperades(): llista de migracions amb una sonda (objecte que ha de existir)
--     per saber si estan aplicades encara que mai s'hagin anotat.
--   · f_diagnostic(): NOMÉS ADMIN, NOMÉS LECTURA. Torna un semàfor (ok / av / er / info) amb comprovacions
--     d'esquema, seguretat, cron, configuració i dades. No modifica res.
-- Re-executable. No toca dades. Ja inclosa a 02.Esquema.sql.
-- Executa'l ABANS de 26.InformesC.sql.
-- =====================================================================

create table if not exists public.esquema_versions (
  clau text primary key,
  descripcio text not null,
  origen text not null default 'script' check (origen in ('script','detectada')),
  aplicat_el timestamptz not null default now()
);
alter table public.esquema_versions enable row level security;
revoke all on public.esquema_versions from anon, authenticated;   -- cap política: només f_diagnostic()

create or replace function interna.anota_versio(p_clau text, p_descripcio text) returns void
language sql volatile security definer set search_path = public, pg_temp as $$
  insert into public.esquema_versions (clau, descripcio, origen, aplicat_el)
  values (p_clau, p_descripcio, 'script', now())
  on conflict (clau) do update set descripcio = excluded.descripcio, origen = 'script', aplicat_el = now()
$$;

-- Sondes: existeix una funció de public / una columna / una restricció?
create or replace function interna.te_funcio(p_nom text) returns boolean
language sql stable set search_path = pg_catalog, pg_temp as $$
  select exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = p_nom)
$$;
create or replace function interna.te_columna(p_taula text, p_columna text) returns boolean
language sql stable set search_path = pg_catalog, pg_temp as $$
  select exists (select 1 from pg_attribute a
                  where a.attrelid = to_regclass('public.' || p_taula) and a.attname = p_columna and not a.attisdropped)
$$;

-- Migracions que fan canvis d'esquema (els scripts de dades —06, 08, 11, 18, 19— no hi surten)
create or replace function interna.migracions_esperades()
returns table (clau text, descripcio text, detectada boolean)
language sql stable security definer set search_path = public, interna, pg_temp as $$
  select * from (values
    ('02.Esquema',            'Esquema base',                         interna.te_funcio('f_sessio')),
    ('13.Compte',             'El meu compte',                        interna.te_funcio('f_compte_desar')),
    ('14.CalendariAlumnes',   'Calendari i alumnes',                  interna.te_funcio('f_festiu_interval')),
    ('15.ColorsCalendari',    'Colors del calendari',                 interna.te_columna('periodes', 'mostra_nom')),
    ('16.AlumnesIndependents','Alumnes independents i PIN consultable', interna.te_columna('alumne_pin', 'pin_xifrat') and interna.te_funcio('f_alumne_pin_veure')),
    ('17.BaixaIEsborrar',     'Baixa sense accés i eliminació',       interna.te_columna('alumnes', 'sense_acces')),
    ('20.AvuiEquipIDia',      'Registre diari, equip i dia',          interna.te_funcio('f_dia_info') and interna.te_columna('fitxatges', 'equip')),
    ('21.PaletaCalendari',    'Paleta tancada del calendari',         exists (select 1 from pg_constraint where conname = 'periodes_color_paleta')),
    ('22.Incidencies',        'Incidències de Marcatge',              interna.te_funcio('f_incidencies')),
    ('23.ImportaPin',         'Importació amb PIN derivat',           to_regprocedure('interna.separa_linia(text)') is not null),
    ('24.Informes',           'Generador d''informes (A i B)',        interna.te_funcio('f_informe') and to_regclass('public.informe_plantilles') is not null),
    ('25.Diagnostic',         'Diagnòstic del sistema',               interna.te_funcio('f_diagnostic')),
    ('26.InformesC',          'Generador d''informes (C)',            interna.te_funcio('f_informe_plantilla_compartir'))
  ) v(clau, descripcio, detectada)
$$;

-- Les migracions anteriors que ja s'havien aplicat sense anotar-se queden com a «detectades»
insert into public.esquema_versions (clau, descripcio, origen, aplicat_el)
select m.clau, m.descripcio, 'detectada', now()
from interna.migracions_esperades() m
where m.detectada and m.clau < '25' and not exists (select 1 from public.esquema_versions v where v.clau = m.clau);

-- Una fila de resultat
create or replace function interna.diag_fila(p_id text, p_grup text, p_titol text, p_estat text,
                                             p_detall text default null, p_accio text default null)
returns jsonb language sql stable as $$
  select jsonb_strip_nulls(jsonb_build_object('id', p_id, 'grup', p_grup, 'titol', p_titol, 'estat', p_estat,
                                               'detall', p_detall, 'accio', p_accio))
$$;

-- Plural català senzill per als detalls
create or replace function interna.diag_n(p_n bigint, p_singular text, p_plural text) returns text
language sql stable as $$ select p_n || ' ' || case when p_n = 1 then p_singular else p_plural end $$;

-- ---------------------------------------------------------------------
-- f_diagnostic() · només administradors · només lectura
-- Torna {generat, versio_esquema, proves: [{id, grup, titol, estat, detall?, accio?}]}
-- ---------------------------------------------------------------------
create or replace function public.f_diagnostic() returns jsonb
language plpgsql volatile security definer set search_path = public, interna, extensions, pg_temp as $$
declare
  v jsonb := '[]'::jsonb;
  v_cfg public.config%rowtype;
  v_avui date := interna.dia_madrid(interna.ara());
  v_n bigint; v_m bigint; v_txt text; v_ver text;
  v_actiu boolean; v_sched text; v_estat text; v_quan timestamptz;
  v_mida bigint; v_lim constant bigint := 500 * 1024 * 1024;
  v_pct int;
begin
  perform interna.exigeix_admin();
  select * into v_cfg from public.config c where c.id = 1;

  -- ===== ESQUEMA =====
  select string_agg(m.clau, ', ' order by m.clau) into v_txt from interna.migracions_esperades() m where not m.detectada;
  if v_txt is null then
    v := v || interna.diag_fila('ES01', 'esquema', 'Totes les migracions són aplicades', 'ok',
      (select count(*) || ' migracions comprovades pels objectes que creen.' from interna.migracions_esperades()));
  else
    v := v || interna.diag_fila('ES01', 'esquema', 'Falten migracions per executar', 'er', 'Falten: ' || v_txt || '.',
      'Executa al SQL Editor, per ordre numèric, els fitxers que falten (o 02.Esquema.sql sencer).');
  end if;

  select e.clau into v_ver from public.esquema_versions e
   order by split_part(e.clau, '.', 1)::int desc limit 1;
  v := v || case when v_ver is null
    then interna.diag_fila('ES02', 'esquema', 'Versió de l''esquema', 'av', 'Cap versió anotada.', 'Executa 25.Diagnostic.sql.')
    else interna.diag_fila('ES02', 'esquema', 'Versió de l''esquema', 'info',
           'Última anotada: ' || v_ver || ' (' || to_char((select e.aplicat_el from public.esquema_versions e where e.clau = v_ver) at time zone 'Europe/Madrid', 'DD/MM/YYYY HH24:MI') || ').') end;

  -- ===== SEGURETAT (equivalent a 08.Verificacio.sql, sobre TOTES les taules de public) =====
  select string_agg(c.relname, ', ' order by c.relname) into v_txt
    from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','p') and not c.relrowsecurity;
  v := v || case when v_txt is null
    then interna.diag_fila('SE01', 'seguretat', 'RLS activada a totes les taules', 'ok')
    else interna.diag_fila('SE01', 'seguretat', 'Taules sense RLS', 'er', v_txt, 'Executa 02.Esquema.sql: l''esquema activa RLS a cada taula.') end;

  select string_agg(c.relname, ', ' order by c.relname) into v_txt
    from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','p')
     and has_table_privilege('anon', c.oid, 'select,insert,update,delete,truncate');
  v := v || case when v_txt is null
    then interna.diag_fila('SE02', 'seguretat', 'El rol anònim no té cap privilegi de taula', 'ok')
    else interna.diag_fila('SE02', 'seguretat', 'El rol anònim té privilegis de taula', 'er', v_txt, 'Executa 02.Esquema.sql (secció 9, seguretat).') end;

  select string_agg(c.relname, ', ' order by c.relname) into v_txt
    from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','p')
     and has_table_privilege('authenticated', c.oid, 'insert,update,delete,truncate');
  v := v || case when v_txt is null
    then interna.diag_fila('SE03', 'seguretat', 'Cap taula és escrivible directament per l''API', 'ok', 'Tot s''escriu per RPC.')
    else interna.diag_fila('SE03', 'seguretat', 'Taules escrivibles directament', 'er', v_txt, 'Executa 02.Esquema.sql (secció 9, seguretat).') end;

  v := v || case
    when has_table_privilege('authenticated', 'public.alumne_pin', 'select')
      or has_column_privilege('authenticated', 'public.alumne_pin', 'pin_hash', 'select')
      or has_column_privilege('anon', 'public.alumne_pin', 'pin_hash', 'select')
      or has_column_privilege('authenticated', 'public.dispositius', 'token_hash', 'select')
      or has_table_privilege('authenticated', 'public.alumnes', 'select')
    then interna.diag_fila('SE04', 'seguretat', 'Dades secretes llegibles des de l''API', 'er',
           'PIN, token de dispositiu o lectura d''alumnes per taula.', 'Executa 02.Esquema.sql (secció 9, seguretat).')
    else interna.diag_fila('SE04', 'seguretat', 'PIN i tokens de dispositiu inaccessibles', 'ok', 'alumne_pin, token_hash i alumnes (per columnes) correctes.') end;

  select string_agg(p.proname, ', ' order by p.proname) into v_txt
    from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')
     and not (p.proname = 'config_publica' or p.proname like 'alumne\_%');
  v := v || case when v_txt is null
    then interna.diag_fila('SE05', 'seguretat', 'Només config_publica i alumne_* són executables per anònims', 'ok')
    else interna.diag_fila('SE05', 'seguretat', 'Funcions obertes al rol anònim', 'er', v_txt,
           'Executa: revoke execute on function public.<nom>(…) from public, anon;  (o 02.Esquema.sql sencer).') end;

  select string_agg(p.proname, ', ' order by p.proname) into v_txt
    from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'f\_%'
     and not has_function_privilege('authenticated', p.oid, 'execute');
  v := v || case when v_txt is null
    then interna.diag_fila('SE06', 'seguretat', 'Totes les f_* són executables pels formadors', 'ok')
    else interna.diag_fila('SE06', 'seguretat', 'f_* que els formadors no poden executar', 'er', v_txt,
           'Executa: grant execute on function public.<nom>(…) to authenticated;  (o 02.Esquema.sql sencer).') end;

  v := v || case
    when has_schema_privilege('anon', 'interna', 'usage')
      or exists (select 1 from pg_proc p where p.pronamespace = 'interna'::regnamespace and has_function_privilege('anon', p.oid, 'execute'))
    then interna.diag_fila('SE07', 'seguretat', 'L''esquema interna és accessible per anònims', 'er', null, 'Executa 02.Esquema.sql (secció 9, seguretat).')
    else interna.diag_fila('SE07', 'seguretat', 'L''esquema interna està tancat als anònims', 'ok') end;

  select count(*) into v_n from pg_policies where schemaname = 'public' and cmd <> 'SELECT';
  select count(*) into v_m from pg_policies where schemaname = 'public' and tablename in ('alumne_pin', 'esquema_versions');
  v := v || case when v_n = 0 and v_m = 0
    then interna.diag_fila('SE08', 'seguretat', 'Només hi ha polítiques de lectura (RLS)', 'ok', 'alumne_pin i esquema_versions sense cap política.')
    else interna.diag_fila('SE08', 'seguretat', 'Polítiques inesperades', 'er',
           interna.diag_n(v_n, 'política d''escriptura', 'polítiques d''escriptura') || ' i ' || interna.diag_n(v_m, 'política en taules tancades', 'polítiques en taules tancades') || '.',
           'Revisa les polítiques a Database > Policies.') end;

  select count(*) into v_n from pg_trigger where tgrelid = 'auth.users'::regclass and not tgisinternal and tgname in ('auth_bloqueja_alta', 'auth_enllaca');
  select count(*) into v_m from pg_extension e join pg_namespace n on n.oid = e.extnamespace
   where e.extname in ('pgcrypto', 'unaccent') and n.nspname = 'extensions';
  v := v || case when v_n = 2 and v_m = 2 and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public')
    then interna.diag_fila('SE09', 'seguretat', 'Disparadors d''Auth, extensions i Realtime', 'ok', 'Llista tancada de formadors activa; cap taula a Realtime.')
    else interna.diag_fila('SE09', 'seguretat', 'Disparadors d''Auth, extensions o Realtime incorrectes', 'er',
           'Disparadors d''Auth: ' || v_n || '/2 · extensions: ' || v_m || '/2.', 'Executa 02.Esquema.sql sencer i torna a mirar.') end;

  v := v || case when to_regprocedure('public.diag_capcaleres()') is null
    then interna.diag_fila('SE10', 'seguretat', 'Funció temporal diag_capcaleres esborrada', 'ok')
    else interna.diag_fila('SE10', 'seguretat', 'Encara existeix public.diag_capcaleres()', 'av',
           'Era una funció temporal de la prova de xarxa del centre.', 'Al SQL Editor: drop function public.diag_capcaleres();') end;

  -- ===== CRON =====
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    v := v || interna.diag_fila('CR01', 'cron', 'pg_cron no està instal·lat', 'er', 'No hi ha manteniment diari.', 'Activa pg_cron a Database > Extensions i torna a executar el bloc de la secció 8 de 02.Esquema.sql.');
  else
    begin
      execute 'select active, schedule from cron.job where jobname = $1' into v_actiu, v_sched using 'manteniment_diari';
      v := v || case
        when v_actiu is null then interna.diag_fila('CR01', 'cron', 'Falta el job manteniment_diari', 'er', null, 'Torna a executar el bloc de la secció 8 de 02.Esquema.sql.')
        when not v_actiu then interna.diag_fila('CR01', 'cron', 'El job manteniment_diari és inactiu', 'er', 'Horari: ' || v_sched, 'Torna a executar el bloc de la secció 8 de 02.Esquema.sql.')
        else interna.diag_fila('CR01', 'cron', 'Job manteniment_diari actiu', 'ok', 'Horari (UTC): ' || v_sched) end;
      if v_actiu then
        execute 'select d.status, d.start_time from cron.job_run_details d join cron.job j on j.jobid = d.jobid
                  where j.jobname = $1 order by d.start_time desc limit 1' into v_estat, v_quan using 'manteniment_diari';
        v := v || case
          when v_estat is null then interna.diag_fila('CR02', 'cron', 'El manteniment encara no s''ha executat', 'info', 'Surt cada dia a les 03:30 UTC.')
          when v_estat <> 'succeeded' then interna.diag_fila('CR02', 'cron', 'L''última execució del manteniment ha fallat', 'er',
                 'Estat: ' || v_estat || ' · ' || to_char(v_quan at time zone 'Europe/Madrid', 'DD/MM/YYYY HH24:MI'), 'Mira Database > Cron > manteniment_diari > Run history.')
          when v_quan < interna.ara() - interval '36 hours' then interna.diag_fila('CR02', 'cron', 'L''últim manteniment és de fa més de 36 hores', 'av',
                 to_char(v_quan at time zone 'Europe/Madrid', 'DD/MM/YYYY HH24:MI'), 'Si el projecte ha estat pausat, restaura''l; sinó revisa el job.')
          else interna.diag_fila('CR02', 'cron', 'Última execució correcta del manteniment', 'ok', to_char(v_quan at time zone 'Europe/Madrid', 'DD/MM/YYYY HH24:MI')) end;
      end if;
    exception when others then
      v := v || interna.diag_fila('CR01', 'cron', 'No s''ha pogut llegir pg_cron', 'av', left(sqlerrm, 120));
    end;
  end if;

  -- ===== CONFIGURACIÓ =====
  v := v || case when length(v_cfg.token_porta) = 36 and length(v_cfg.token_pc) = 36 and v_cfg.token_porta <> v_cfg.token_pc
    then interna.diag_fila('CF01', 'config', 'Tokens del QR i del PC vàlids i diferents', 'ok')
    else interna.diag_fila('CF01', 'config', 'Tokens del QR o del PC incorrectes', 'er', null, 'A Configuració, regenera els dos tokens.') end;

  v_n := coalesce(cardinality(v_cfg.xarxes_centre), 0);
  v := v || case
    when v_cfg.mode_xarxa = 'bloquejar' and v_n = 0 then interna.diag_fila('CF02', 'config', 'Mode «bloquejar» sense cap xarxa del centre', 'er',
           'Ningú no podria marcar.', 'A Configuració, afegeix la xarxa del centre o torna a «marcar».')
    when v_n = 0 then interna.diag_fila('CF02', 'config', 'Cap xarxa del centre configurada', 'av',
           'El camp «Lloc» dels marcatges sortirà sempre «desconegut».', 'Des d''un PC del centre: Configuració > «Afegeix la meva IP actual».')
    else interna.diag_fila('CF02', 'config', 'Xarxa del centre configurada', 'ok', 'Mode «' || v_cfg.mode_xarxa || '» · ' || interna.diag_n(v_n, 'xarxa', 'xarxes') || '.') end;

  select count(*) into v_n from public.formadors f where f.actiu and f.rol = 'admin' and f.user_id is not null;
  v := v || case
    when v_n = 0 then interna.diag_fila('CF03', 'config', 'Cap administrador actiu amb accés', 'er', null, 'Reactiva un administrador des del SQL Editor (formadors.actiu).')
    when v_n = 1 then interna.diag_fila('CF03', 'config', 'Només hi ha un administrador amb accés', 'av', 'Si perd l''accés no hi ha qui el recuperi.', 'A Formadors, dona el rol d''administrador a una segona persona.')
    else interna.diag_fila('CF03', 'config', 'Administradors amb accés', 'ok', v_n || ' administradors actius.') end;

  select count(*) into v_n from public.formadors f
   where f.actiu and not exists (select 1 from unnest(v_cfg.domini_formadors) d where f.email like '%@' || d);
  v := v || case when v_n = 0
    then interna.diag_fila('CF04', 'config', 'Tots els formadors actius són del domini permès', 'ok', 'Domini: ' || array_to_string(v_cfg.domini_formadors, ', ') || '.')
    else interna.diag_fila('CF04', 'config', 'Formadors actius amb correu fora del domini', 'av', interna.diag_n(v_n, 'formador', 'formadors') || '.', 'Revisa-ho a Formadors.') end;

  v := v || interna.diag_fila('CF05', 'config', 'Retenció i purga', 'info',
    'Retenció ' || v_cfg.retencio_mesos || ' mesos · purga automàtica ' || case when v_cfg.purga_activa then 'activada' else 'desactivada (les dades no caduquen)' end || '.');

  -- ===== DADES =====
  select (select count(*) from public.cursos where nom in ('Curs de prova', 'Curs Demo (30 dies)'))
       + (select count(*) from public.alumnes where nom = 'Alumne Prova' or nom like 'Demo %') into v_n;
  v := v || case when v_n = 0
    then interna.diag_fila('DA01', 'dades', 'Cap dada de prova', 'ok')
    else interna.diag_fila('DA01', 'dades', 'Hi ha dades de prova', 'av', interna.diag_n(v_n, 'curs o alumne', 'cursos o alumnes') || ' de prova (Curs de prova, Curs Demo, Alumne Prova, Demo …).',
           'Abans d''obrir l''app als alumnes: 18.NetejaProves.sql.') end;

  select string_agg(c.nom, ', ' order by c.nom) into v_txt from public.cursos c
   where c.actiu and not exists (select 1 from public.periodes p where p.curs_id = c.id);
  v := v || case when v_txt is null
    then interna.diag_fila('DA02', 'dades', 'Tots els cursos actius tenen calendari', 'ok')
    else interna.diag_fila('DA02', 'dades', 'Cursos actius sense cap període', 'er', v_txt || '. Sense períodes no es pot marcar.', 'Calendari > Períodes del curs.') end;

  select count(*) into v_n from public.alumnes a
   where a.estat = 'actiu' and not exists (select 1 from public.alumne_pin p where p.alumne_id = a.id);
  v := v || case when v_n = 0
    then interna.diag_fila('DA03', 'dades', 'Tots els alumnes actius tenen PIN', 'ok')
    else interna.diag_fila('DA03', 'dades', 'Alumnes actius sense PIN', 'av', interna.diag_n(v_n, 'alumne', 'alumnes') || ' no podran vincular-se.', 'A la fitxa de l''alumne, genera un PIN.') end;

  select count(*) filter (where a.curs_id is null), count(*) filter (where a.data_inici is null) into v_n, v_m
    from public.alumnes a where a.estat = 'actiu';
  v := v || case when v_n = 0 and v_m = 0
    then interna.diag_fila('DA04', 'dades', 'Tots els alumnes actius tenen curs i data d''inici', 'ok')
    else interna.diag_fila('DA04', 'dades', 'Alumnes actius incomplets', 'av',
           interna.diag_n(v_n, 'alumne sense curs', 'alumnes sense curs') || ' · ' || interna.diag_n(v_m, 'sense data d''inici', 'sense data d''inici') || '.', 'Completa-ho a la fitxa de l''alumne.') end;

  select count(*) into v_n from (
    select f.tipus, lag(f.tipus) over (partition by f.alumne_id, f.dia order by f.moment, f.id) as ant
      from public.fitxatges f where not f.anulat) x
   where (x.ant is null and x.tipus <> 'ENTRADA') or x.ant = x.tipus;
  v := v || case when v_n = 0
    then interna.diag_fila('DA05', 'dades', 'Marcatges amb la seqüència E, S, E, S correcta', 'ok')
    else interna.diag_fila('DA05', 'dades', 'Marcatges fora de seqüència', 'er', interna.diag_n(v_n, 'marca trenca', 'marques trenquen') || ' l''alternança entrada/sortida d''un dia.', 'Corregeix-ho a l''Historial de Marcatges (anul·la o crea la marca que falta).') end;

  select count(*) into v_n from public.fitxatges f where f.moment > interna.ara() + interval '5 minutes';
  v := v || case when v_n = 0
    then interna.diag_fila('DA06', 'dades', 'Cap marcatge amb data futura', 'ok')
    else interna.diag_fila('DA06', 'dades', 'Marcatges amb data futura', 'er', interna.diag_n(v_n, 'marca', 'marques') || '.', 'Anul·la-les a l''Historial de Marcatges.') end;

  select count(*) into v_n from (
    select d.alumne_id from public.dispositius d where d.estat = 'actiu' group by d.alumne_id having count(*) > v_cfg.dispositius_max) x;
  v := v || case when v_n = 0
    then interna.diag_fila('DA07', 'dades', 'Dispositius per alumne dins del límit', 'ok', 'Màxim ' || v_cfg.dispositius_max || '.')
    else interna.diag_fila('DA07', 'dades', 'Alumnes amb massa dispositius', 'er', interna.diag_n(v_n, 'alumne supera', 'alumnes superen') || ' el màxim de ' || v_cfg.dispositius_max || '.', 'Desvincula els sobrants a la fitxa de l''alumne.') end;

  select count(*) into v_n from public.avisos a where a.estat = 'nou' and a.creat_el < interna.ara() - interval '7 days';
  v := v || case when v_n = 0
    then interna.diag_fila('DA08', 'dades', 'Cap avís pendent de fa més de 7 dies', 'ok')
    else interna.diag_fila('DA08', 'dades', 'Avisos pendents de fa més de 7 dies', 'av', interna.diag_n(v_n, 'avís', 'avisos') || ' sense revisar.', 'Avisos > Pendents.') end;

  select count(*) into v_n from public.f_incidencies(null);
  v := v || interna.diag_fila('DA09', 'dades', 'Incidències de Marcatge pendents', 'info', v_n::text || '.');

  select count(*) into v_n from public.formadors f where f.actiu and f.user_id is null;
  v := v || interna.diag_fila('DA10', 'dades', 'Formadors que encara no han entrat mai', 'info', v_n::text || '.');

  v_mida := pg_database_size(current_database());
  v_pct := round(100.0 * v_mida / v_lim);
  v := v || interna.diag_fila('DA11', 'dades', 'Espai de la base de dades', case when v_pct >= 85 then 'er' when v_pct >= 60 then 'av' else 'ok' end,
    round(v_mida / 1048576.0, 1) || ' MB (' || v_pct || ' % de 500 MB, referència del pla gratuït) · '
      || (select count(*) from public.fitxatges) || ' marcatges · ' || (select count(*) from public.auditoria) || ' registres d''auditoria.',
    case when v_pct >= 60 then 'Activa la purga a Configuració (retenció) o retalla l''auditoria.' end);

  return jsonb_build_object('generat', interna.ara(), 'versio_esquema', v_ver, 'proves', v);
end $$;

revoke execute on function public.f_diagnostic() from public, anon;
grant execute on function public.f_diagnostic() to authenticated;
revoke execute on function interna.anota_versio(text, text), interna.te_funcio(text), interna.te_columna(text, text),
  interna.migracions_esperades(), interna.diag_fila(text, text, text, text, text, text), interna.diag_n(bigint, text, text)
  from public, anon, authenticated;

select interna.anota_versio('25.Diagnostic', 'Diagnòstic del sistema');
