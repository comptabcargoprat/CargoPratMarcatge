-- =====================================================================
-- CargoPratMarcatge · 26.InformesC.sql  (DEC-147 a DEC-153)
-- Generador d'informes, fase C:
--   · f_informe amplia el catàleg tancat amb 4 entitats noves: avisos, dispositius, cursos
--     (amb total d'alumnes, assistència mitjana…) i formadors (NOMÉS administradors).
--     El text lliure dels avisos (comentari i nota) NO hi és: pot contenir dades de salut.
--   · Filtres nous: actiu ('si'|'no'), estat_disp, estat_avis, categoria.
--   · informe_plantilles accepta les 7 entitats; f_informe_plantilla_compartir (NOMÉS admin)
--     marca o desmarca una plantilla com a compartida i ho deixa a l'auditoria.
-- Re-executable. No toca dades. Requereix 24.Informes.sql i 25.Diagnostic.sql. Ja inclosa a 02.Esquema.sql.
-- =====================================================================

-- La restricció d'entitat passa de 3 a 7 entitats (es refà amb nom propi; re-executable)
do $$
declare r record;
begin
  for r in select c.conname from pg_constraint c
            where c.conrelid = 'public.informe_plantilles'::regclass and c.contype = 'c'
              and pg_get_constraintdef(c.oid) like '%entitat%'
  loop
    execute format('alter table public.informe_plantilles drop constraint %I', r.conname);
  end loop;
  alter table public.informe_plantilles add constraint informe_plantilles_entitat_check
    check (entitat in ('alumnes','marcatges','incidencies','avisos','dispositius','cursos','formadors'));
end $$;

create or replace function public.f_informe_plantilla_desar(p_nom text, p_entitat text, p_config jsonb) returns uuid
language plpgsql volatile security definer set search_path = public, interna, pg_temp as $$
declare v_f uuid; v_id uuid;
begin
  v_f := interna.exigeix_formador();
  if p_nom is null or char_length(btrim(p_nom)) < 2 or char_length(btrim(p_nom)) > 60 then
    raise exception 'El nom de la plantilla ha de tenir entre 2 i 60 caràcters.' using errcode = 'P0001';
  end if;
  if p_entitat not in ('alumnes','marcatges','incidencies','avisos','dispositius','cursos','formadors') then
    raise exception 'Entitat d''informe desconeguda.' using errcode = 'P0001';
  end if;
  if p_config is null or octet_length(p_config::text) > 4000 then
    raise exception 'La configuració de la plantilla no és vàlida.' using errcode = 'P0001';
  end if;
  insert into public.informe_plantilles (formador_id, nom, entitat, config)
  values (v_f, btrim(p_nom), p_entitat, p_config)
  on conflict (formador_id, nom)
  do update set entitat = excluded.entitat, config = excluded.config, actualitzat_el = now()
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.f_informe_plantilla_compartir(p_id uuid, p_compartida boolean) returns void
language plpgsql volatile security definer set search_path = public, interna, pg_temp as $$
declare v_f uuid; v_email text;
begin
  v_f := interna.exigeix_admin();
  update public.informe_plantilles p
     set compartida = coalesce(p_compartida, false), actualitzat_el = now()
   where p.id = p_id;
  if not found then
    raise exception 'Plantilla inexistent.' using errcode = 'P0001';
  end if;
  select f.email into v_email from public.formadors f where f.id = v_f;
  insert into public.auditoria (usuari_id, usuari_email, accio, taula, fila_id, despres)
  values (auth.uid(), v_email, 'INFORME_PLANTILLA_COMPARTIR', 'informe_plantilles', p_id::text,
          jsonb_build_object('compartida', coalesce(p_compartida, false)));
end $$;

create or replace function public.f_informe(p_entitat text, p_columnes text[], p_filtres jsonb default '{}'::jsonb)
returns jsonb
language plpgsql volatile security definer set search_path = public, interna, extensions, pg_temp as $$
#variable_conflict use_column
declare
  c_alumnes constant text[] := array['num','nom','curs','estat','data_inici','data_baixa','sense_acces','pin',
    'dispositius_n','dispositius_info','ultim_us','avisos_nous','esperades','fetes','saldo','ampliades','assist',
    'dies_assistits','dies_lectius','faltes','faltes_avisades','faltes_sense_avis','sense_sortida'];
  c_totals constant text[] := array['esperades','fetes','saldo','ampliades','assist','dies_assistits','dies_lectius',
    'faltes','faltes_avisades','faltes_sense_avis','sense_sortida'];
  c_marcatges constant text[] := array['dia','hora','tipus','num','alumne','curs','origen','equip','xarxa','motiu',
    'creat_per','avis','anulat','anulat_motiu'];
  c_incid constant text[] := array['tipus','dia','num','alumne','curs','hora_entrada','avis_categoria','avis_marca','avis_hora'];
  c_avisos constant text[] := array['dia','categoria','num','alumne','curs','estat','marca','hora','marca_creada',
    'creat_el','revisat_per','revisat_el'];
  c_disp constant text[] := array['alumne','num','curs','info','estat','vinculat_el','ultim_us','dies_sense_us',
    'desvinculat_el','desvinculat_motiu','desvinculat_per'];
  c_cursos constant text[] := array['nom','any_academic','horari','actiu','alumnes_total','alumnes_actius','alumnes_baixa',
    'data_inici','data_fi','periodes_n','festius_n','avisos_nous','incidencies','dispositius_n','assist_mitjana','creat_el'];
  c_form constant text[] := array['nom','email','rol','actiu','creat_el','darrer_acces','ha_entrat','marques_creades','avisos_revisats'];
  v_max constant int := 5000;
  v_f jsonb := coalesce(p_filtres, '{}'::jsonb);
  v_perm text[]; v_cols text[] := '{}'; v_c text;
  v_cursos uuid[] := '{}'; v_alumnes uuid[] := '{}';
  v_sense boolean := coalesce((v_f->>'sense_curs')::boolean, false);
  v_des date := nullif(v_f->>'des', '')::date;
  v_fins date := nullif(v_f->>'fins', '')::date;
  v_estat text := nullif(v_f->>'estat', '');
  v_origen text := nullif(v_f->>'origen', '');
  v_tipus text := nullif(v_f->>'tipus', '');
  v_anulats boolean := coalesce((v_f->>'incloure_anulats')::boolean, false);
  v_actiu text := nullif(v_f->>'actiu', '');              -- cursos i formadors: 'si' | 'no'
  v_estat_disp text := nullif(v_f->>'estat_disp', '');    -- dispositius: 'actiu' | 'desvinculat'
  v_estat_avis text := nullif(v_f->>'estat_avis', '');    -- avisos: 'nou' | 'revisat'
  v_categoria text := nullif(v_f->>'categoria', '');      -- avisos
  v_avui date := interna.dia_madrid(interna.ara());
  v_pin boolean; v_tot boolean; v_clau text; v_files jsonb; v_n int; v_uid uuid := auth.uid(); v_email text;
begin
  perform interna.exigeix_formador();
  if p_entitat = 'formadors' then perform interna.exigeix_admin(); end if;   -- llista de formadors: només administradors
  v_perm := case p_entitat when 'alumnes' then c_alumnes when 'marcatges' then c_marcatges
                           when 'incidencies' then c_incid when 'avisos' then c_avisos
                           when 'dispositius' then c_disp when 'cursos' then c_cursos when 'formadors' then c_form end;
  if v_perm is null then raise exception 'Entitat d''informe desconeguda.' using errcode = 'P0001'; end if;

  -- Columnes: només les del catàleg, sense repetits, en l'ordre demanat
  if p_columnes is null or cardinality(p_columnes) = 0 then
    raise exception 'Tria almenys una columna.' using errcode = 'P0001';
  end if;
  foreach v_c in array p_columnes loop
    if not (v_c = any(v_perm)) then
      raise exception 'Columna no permesa: %.', left(coalesce(v_c, ''), 30) using errcode = 'P0001';
    end if;
    if not (v_c = any(v_cols)) then v_cols := v_cols || v_c; end if;
  end loop;

  if jsonb_typeof(v_f->'cursos') = 'array' then
    select coalesce(array_agg(x::uuid), '{}') into v_cursos from jsonb_array_elements_text(v_f->'cursos') x;
  end if;
  if jsonb_typeof(v_f->'alumnes') = 'array' then
    select coalesce(array_agg(x::uuid), '{}') into v_alumnes from jsonb_array_elements_text(v_f->'alumnes') x;
  end if;
  if v_estat is not null and v_estat not in ('actiu','baixa') then v_estat := null; end if;
  if v_actiu is not null and v_actiu not in ('si','no') then v_actiu := null; end if;
  if v_estat_disp is not null and v_estat_disp not in ('actiu','desvinculat') then v_estat_disp := null; end if;
  if v_estat_avis is not null and v_estat_avis not in ('nou','revisat') then v_estat_avis := null; end if;
  if v_categoria is not null and v_categoria not in ('oblit_marcatge','absencia_justificada','retard','sortida_anticipada','gestio_oficial','altres') then v_categoria := null; end if;
  if v_des is not null and v_fins is not null and v_des > v_fins then
    raise exception 'La data d''inici no pot ser posterior a la final.' using errcode = 'P0001';
  end if;

  if p_entitat = 'alumnes' then
    v_pin := 'pin' = any(v_cols);
    v_tot := v_cols && c_totals;
    if v_pin then select k.clau into v_clau from interna.clau_pin k where k.id = 1; end if;
    select coalesce(jsonb_agg(s.fila order by s.nom, s.num), '[]'::jsonb) into v_files
    from (
      select a.nom, a.num, pf.fila
      from public.alumnes a
      left join public.cursos c on c.id = a.curs_id
      cross join lateral (select case when v_tot then interna.resum_totals(a.id, v_des, v_fins) end as t) tt
      cross join lateral (select jsonb_build_object(
        'num', a.num, 'nom', a.nom, 'curs', c.nom, 'estat', a.estat,
        'data_inici', a.data_inici, 'data_baixa', a.data_baixa,
        'sense_acces', (a.sense_acces and a.estat = 'baixa'),
        'pin', case when v_pin then (select pgp_sym_decrypt(ap.pin_xifrat, v_clau)
                                     from public.alumne_pin ap where ap.alumne_id = a.id and ap.pin_xifrat is not null) end,
        'dispositius_n', (select count(*) from public.dispositius d where d.alumne_id = a.id and d.estat = 'actiu'),
        'dispositius_info', (select string_agg(coalesce(d.info, '—'), ' · ' order by d.vinculat_el)
                             from public.dispositius d where d.alumne_id = a.id and d.estat = 'actiu'),
        'ultim_us', (select to_char(max(d.ultim_us) at time zone 'Europe/Madrid', 'YYYY-MM-DD HH24:MI')
                     from public.dispositius d where d.alumne_id = a.id and d.estat = 'actiu'),
        'avisos_nous', (select count(*) from public.avisos v where v.alumne_id = a.id and v.estat = 'nou'),
        'esperades', (tt.t->>'minuts_esperats')::int,
        'fetes', (tt.t->>'minuts_ordinaris')::int,
        'saldo', (tt.t->>'saldo_minuts')::int,
        'ampliades', (tt.t->>'minuts_ampliats')::int,
        'assist', case when (tt.t->>'dies_lectius')::int = 0 then null else (tt.t->>'pct_assistencia')::int end,
        'dies_assistits', (tt.t->>'dies_assistits')::int,
        'dies_lectius', (tt.t->>'dies_lectius')::int,
        'faltes', (tt.t->>'faltes')::int,
        'faltes_avisades', (tt.t->>'faltes_avisades')::int,
        'faltes_sense_avis', (tt.t->>'faltes_sense_avis')::int,
        'sense_sortida', (tt.t->>'dies_sense_sortida')::int
      ) as tot) ff
      cross join lateral (select jsonb_object_agg(k.key, k.value) as fila
                          from jsonb_each(ff.tot) k where k.key = any(v_cols)) pf
      where (cardinality(v_cursos) = 0 and not v_sense or a.curs_id = any(v_cursos) or (v_sense and a.curs_id is null))
        and (cardinality(v_alumnes) = 0 or a.id = any(v_alumnes))
        and (v_estat is null or a.estat = v_estat)
      order by a.nom, a.num
      limit v_max + 1
    ) s;

  elsif p_entitat = 'marcatges' then
    v_pin := false;
    if v_des is null and v_fins is null then v_fins := v_avui; v_des := v_avui - 30;
    elsif v_des is null then v_des := v_fins - 30;
    elsif v_fins is null then v_fins := v_avui; end if;
    if v_origen is not null and v_origen not in ('mobil','pc_aula','formador') then v_origen := null; end if;
    if v_tipus is not null and v_tipus not in ('ENTRADA','SORTIDA') then v_tipus := null; end if;
    select coalesce(jsonb_agg(s.fila order by s.moment, s.id), '[]'::jsonb) into v_files
    from (
      select f.moment, f.id, pf.fila
      from public.fitxatges f
      join public.alumnes a on a.id = f.alumne_id
      left join public.cursos c on c.id = a.curs_id
      left join public.formadors fo on fo.id = f.creat_per
      left join public.dispositius d on d.id = f.dispositiu_id
      cross join lateral (select jsonb_build_object(
        'dia', f.dia, 'hora', to_char(f.moment at time zone 'Europe/Madrid', 'HH24:MI'), 'tipus', f.tipus,
        'num', a.num, 'alumne', a.nom, 'curs', c.nom, 'origen', f.origen,
        'equip', coalesce(f.equip, d.info), 'xarxa', f.a_la_xarxa, 'motiu', f.motiu,
        'creat_per', fo.nom, 'avis', (f.avis_id is not null), 'anulat', f.anulat, 'anulat_motiu', f.anulat_motiu
      ) as tot) ff
      cross join lateral (select jsonb_object_agg(k.key, k.value) as fila
                          from jsonb_each(ff.tot) k where k.key = any(v_cols)) pf
      where f.dia between v_des and v_fins
        and (cardinality(v_cursos) = 0 and not v_sense or a.curs_id = any(v_cursos) or (v_sense and a.curs_id is null))
        and (cardinality(v_alumnes) = 0 or a.id = any(v_alumnes))
        and (v_anulats or not f.anulat)
        and (v_origen is null or f.origen = v_origen)
        and (v_tipus is null or f.tipus = v_tipus)
      order by f.moment, f.id
      limit v_max + 1
    ) s;

  elsif p_entitat = 'incidencies' then
    v_pin := false;
    select coalesce(jsonb_agg(s.fila order by s.dia desc, s.nom, s.tipus), '[]'::jsonb) into v_files
    from (
      select i.dia, a.nom, i.tipus, pf.fila
      from public.f_incidencies(null) i
      join public.alumnes a on a.id = i.alumne_id
      left join public.cursos c on c.id = a.curs_id
      cross join lateral (select jsonb_build_object(
        'tipus', i.tipus, 'dia', i.dia, 'num', a.num, 'alumne', a.nom, 'curs', c.nom,
        'hora_entrada', i.hora_entrada, 'avis_categoria', i.avis_categoria,
        'avis_marca', i.avis_marca, 'avis_hora', i.avis_hora
      ) as tot) ff
      cross join lateral (select jsonb_object_agg(k.key, k.value) as fila
                          from jsonb_each(ff.tot) k where k.key = any(v_cols)) pf
      where (cardinality(v_cursos) = 0 and not v_sense or a.curs_id = any(v_cursos) or (v_sense and a.curs_id is null))
        and (cardinality(v_alumnes) = 0 or a.id = any(v_alumnes))
        and (v_tipus is null or i.tipus = v_tipus)
        and (v_des is null or i.dia >= v_des)
        and (v_fins is null or i.dia <= v_fins)
      order by i.dia desc, a.nom, i.tipus
      limit v_max + 1
    ) s;

  elsif p_entitat = 'avisos' then
    v_pin := false;
    select coalesce(jsonb_agg(s.fila order by s.data desc, s.nom, s.creat_el), '[]'::jsonb) into v_files
    from (
      select av.data, a.nom, av.creat_el, pf.fila
      from public.avisos av
      join public.alumnes a on a.id = av.alumne_id
      left join public.cursos c on c.id = a.curs_id
      left join public.formadors fo on fo.id = av.revisat_per
      cross join lateral (select jsonb_build_object(
        'dia', av.data, 'categoria', av.categoria, 'num', a.num, 'alumne', a.nom, 'curs', c.nom, 'estat', av.estat,
        'marca', av.marca_indicada, 'hora', to_char(av.hora_indicada, 'HH24:MI'),
        'marca_creada', exists (select 1 from public.fitxatges f where f.avis_id = av.id and not f.anulat),
        'creat_el', interna.dia_madrid(av.creat_el), 'revisat_per', fo.nom, 'revisat_el', interna.dia_madrid(av.revisat_el)
      ) as tot) ff
      cross join lateral (select jsonb_object_agg(k.key, k.value) as fila
                          from jsonb_each(ff.tot) k where k.key = any(v_cols)) pf
      where (cardinality(v_cursos) = 0 and not v_sense or a.curs_id = any(v_cursos) or (v_sense and a.curs_id is null))
        and (cardinality(v_alumnes) = 0 or a.id = any(v_alumnes))
        and (v_estat is null or a.estat = v_estat)
        and (v_estat_avis is null or av.estat = v_estat_avis)
        and (v_categoria is null or av.categoria = v_categoria)
        and (v_des is null or av.data >= v_des)
        and (v_fins is null or av.data <= v_fins)
      order by av.data desc, a.nom, av.creat_el
      limit v_max + 1
    ) s;

  elsif p_entitat = 'dispositius' then
    v_pin := false;
    select coalesce(jsonb_agg(s.fila order by s.nom, s.vinculat_el), '[]'::jsonb) into v_files
    from (
      select a.nom, d.vinculat_el, pf.fila
      from public.dispositius d
      join public.alumnes a on a.id = d.alumne_id
      left join public.cursos c on c.id = a.curs_id
      left join public.formadors fo on fo.id = d.desvinculat_per
      cross join lateral (select jsonb_build_object(
        'alumne', a.nom, 'num', a.num, 'curs', c.nom, 'info', d.info, 'estat', d.estat,
        'vinculat_el', to_char(d.vinculat_el at time zone 'Europe/Madrid', 'YYYY-MM-DD HH24:MI'),
        'ultim_us', to_char(d.ultim_us at time zone 'Europe/Madrid', 'YYYY-MM-DD HH24:MI'),
        'dies_sense_us', case when d.estat = 'actiu' then v_avui - interna.dia_madrid(d.ultim_us) end,
        'desvinculat_el', to_char(d.desvinculat_el at time zone 'Europe/Madrid', 'YYYY-MM-DD HH24:MI'),
        'desvinculat_motiu', d.desvinculat_motiu, 'desvinculat_per', fo.nom
      ) as tot) ff
      cross join lateral (select jsonb_object_agg(k.key, k.value) as fila
                          from jsonb_each(ff.tot) k where k.key = any(v_cols)) pf
      where (cardinality(v_cursos) = 0 and not v_sense or a.curs_id = any(v_cursos) or (v_sense and a.curs_id is null))
        and (cardinality(v_alumnes) = 0 or a.id = any(v_alumnes))
        and (v_estat is null or a.estat = v_estat)
        and (v_estat_disp is null or d.estat = v_estat_disp)
      order by a.nom, d.vinculat_el
      limit v_max + 1
    ) s;

  elsif p_entitat = 'cursos' then
    v_pin := false;
    select coalesce(jsonb_agg(s.fila order by s.nom), '[]'::jsonb) into v_files
    from (
      select c.nom, pf.fila
      from public.cursos c
      cross join lateral (select jsonb_build_object(
        'nom', c.nom, 'any_academic', c.any_academic,
        'horari', to_char(c.hora_inici, 'HH24:MI') || '–' || to_char(c.hora_fi, 'HH24:MI'),
        'actiu', c.actiu,
        'alumnes_total', (select count(*) from public.alumnes a where a.curs_id = c.id),
        'alumnes_actius', (select count(*) from public.alumnes a where a.curs_id = c.id and a.estat = 'actiu'),
        'alumnes_baixa', (select count(*) from public.alumnes a where a.curs_id = c.id and a.estat = 'baixa'),
        'data_inici', (select min(p.data_inici) from public.periodes p where p.curs_id = c.id),
        'data_fi', (select max(p.data_fi) from public.periodes p where p.curs_id = c.id),
        'periodes_n', (select count(*) from public.periodes p where p.curs_id = c.id),
        'festius_n', (select count(*) from public.festius fe where fe.curs_id = c.id),
        'avisos_nous', (select count(*) from public.avisos av join public.alumnes a on a.id = av.alumne_id
                         where a.curs_id = c.id and av.estat = 'nou'),
        'incidencies', case when 'incidencies' = any(v_cols) then (select count(*) from public.f_incidencies(c.id)) end,
        'dispositius_n', (select count(*) from public.dispositius d join public.alumnes a on a.id = d.alumne_id
                           where a.curs_id = c.id and d.estat = 'actiu'),
        'assist_mitjana', case when 'assist_mitjana' = any(v_cols) then
          (select round(avg((t.x->>'pct_assistencia')::numeric))::int
             from (select interna.resum_totals(a.id, null, null) as x
                     from public.alumnes a where a.curs_id = c.id and a.estat = 'actiu') t
            where (t.x->>'dies_lectius')::int > 0) end,
        'creat_el', interna.dia_madrid(c.creat_el)
      ) as tot) ff
      cross join lateral (select jsonb_object_agg(k.key, k.value) as fila
                          from jsonb_each(ff.tot) k where k.key = any(v_cols)) pf
      where (cardinality(v_cursos) = 0 or c.id = any(v_cursos))
        and (v_actiu is null or c.actiu = (v_actiu = 'si'))
      order by c.nom
      limit v_max + 1
    ) s;

  else -- formadors (només administradors, comprovat dalt)
    v_pin := false;
    select coalesce(jsonb_agg(s.fila order by s.nom), '[]'::jsonb) into v_files
    from (
      select fo.nom, pf.fila
      from public.formadors fo
      cross join lateral (select jsonb_build_object(
        'nom', fo.nom, 'email', fo.email, 'rol', fo.rol, 'actiu', fo.actiu,
        'creat_el', interna.dia_madrid(fo.creat_el),
        'darrer_acces', to_char(fo.darrer_acces at time zone 'Europe/Madrid', 'YYYY-MM-DD HH24:MI'),
        'ha_entrat', (fo.user_id is not null),
        'marques_creades', (select count(*) from public.fitxatges x where x.creat_per = fo.id),
        'avisos_revisats', (select count(*) from public.avisos av where av.revisat_per = fo.id)
      ) as tot) ff
      cross join lateral (select jsonb_object_agg(k.key, k.value) as fila
                          from jsonb_each(ff.tot) k where k.key = any(v_cols)) pf
      where (v_actiu is null or fo.actiu = (v_actiu = 'si'))
      order by fo.nom
      limit v_max + 1
    ) s;
  end if;

  v_n := jsonb_array_length(v_files);

  -- Els PIN en lot deixen rastre (mai el valor): qui, quantes files i amb quins filtres
  if v_pin then
    select f.email into v_email from public.formadors f where f.user_id = v_uid;
    insert into public.auditoria (usuari_id, usuari_email, accio, taula, fila_id, despres)
    values (v_uid, v_email, 'INFORME_PIN', 'informe', p_entitat,
            jsonb_build_object('files', least(v_n, v_max), 'filtres', v_f));
  end if;

  return jsonb_build_object(
    'entitat', p_entitat, 'columnes', to_jsonb(v_cols),
    'files', interna.talla_json(v_files, v_max),
    'total', least(v_n, v_max), 'truncat', v_n > v_max, 'confidencial', coalesce(v_pin, false),
    'des', v_des, 'fins', v_fins, 'generat', interna.ara());
end $$;

revoke execute on function public.f_informe(text, text[], jsonb) from public, anon;
revoke execute on function public.f_informe_plantilla_desar(text, text, jsonb) from public, anon;
revoke execute on function public.f_informe_plantilla_compartir(uuid, boolean) from public, anon;
grant execute on function public.f_informe(text, text[], jsonb) to authenticated;
grant execute on function public.f_informe_plantilla_desar(text, text, jsonb) to authenticated;
grant execute on function public.f_informe_plantilla_compartir(uuid, boolean) to authenticated;

select interna.anota_versio('26.InformesC', 'Generador d''informes (C)');
