-- 20.AvuiEquipIDia · Pantalla Avui amb selector de dia, nom de l'equip a les marques i informació del dia del calendari.
-- Executa-ho UNA vegada al SQL Editor (és re-executable). Cal per a la versió de la consola amb selector de dia a Avui.
-- Canvis: (1) columna fitxatges.equip; (2) alumne_fitxar desa el nom de l'equip enviat pel PC de l'aula;
-- (3) interna.dies_json inclou «equip» a cada marca (nom del PC o descripció del dispositiu mòbil);
-- (4) f_avui(p_curs, p_data) amb dia triat, equip i avisos nous; (5) f_dia_info(p_curs, p_data).

alter table public.fitxatges add column if not exists equip text check (equip is null or char_length(equip) <= 40);

create or replace function interna.dies_json(p_alumne uuid, p_des date, p_fins date)
returns jsonb
language sql stable security definer set search_path = public, interna, extensions, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'dia', r.dia, 'lectiu', r.lectiu, 'tipus', r.tipus, 'motiu', r.motiu,
    'hora_inici', to_char(r.hora_inici, 'HH24:MI'), 'hora_fi', to_char(r.hora_fi, 'HH24:MI'),
    'minuts_esperats', r.minuts_esperats, 'tancat', r.tancat, 'assistit', r.assistit,
    'sense_sortida', r.sense_sortida, 'en_curs', r.en_curs,
    'minuts_ordinaris', r.minuts_ordinaris, 'minuts_ampliats', r.minuts_ampliats,
    'saldo_minuts', r.saldo_minuts, 'avisos', r.avisos,
    'marques', (select coalesce(jsonb_agg(jsonb_build_object(
                   'id', f.id, 'tipus', f.tipus,
                   'hora', to_char(f.moment at time zone 'Europe/Madrid', 'HH24:MI'),
                   'origen', f.origen,
                   'equip', coalesce(f.equip, (select d.info from public.dispositius d where d.id = f.dispositiu_id))) order by f.moment, f.id), '[]'::jsonb)
                from public.fitxatges f
                where f.alumne_id = p_alumne and f.dia = r.dia and not f.anulat)
  ) order by r.dia desc), '[]'::jsonb)
  from interna.resum_dies(p_alumne, p_des, p_fins) r
$$;

create or replace function public.alumne_fitxar(p_auth jsonb, p_tipus text, p_codi_dia text default null)
returns jsonb
language plpgsql volatile security definer set search_path = public, interna, extensions, pg_temp as $$
declare
  v_a jsonb; v_al uuid; v_curs uuid; v_cfg public.config%rowtype;
  v_ara timestamptz := interna.ara(); v_dia date := interna.dia_madrid(interna.ara());
  v_hora time := (interna.ara() at time zone 'Europe/Madrid')::time;
  v_cal record; v_ult record; v_xarxa boolean; v_disp uuid; v_id bigint; v_origen text; v_equip text;
begin
  if p_tipus is null or p_tipus not in ('ENTRADA','SORTIDA') then
    return interna.err('TIPUS', 'Tipus de marcatge no vàlid.');
  end if;
  v_a := interna.auth_alumne(p_auth);
  if not (v_a->>'ok')::boolean then return v_a; end if;
  v_al := (v_a->>'alumne')::uuid;
  v_disp := nullif(v_a->>'dispositiu', '')::uuid;
  v_origen := case v_a->>'canal' when 'pc' then 'pc_aula' else 'mobil' end;
  v_equip := case when v_origen = 'pc_aula' then nullif(left(btrim(coalesce(p_auth->>'equip', '')), 40), '') end;
  perform pg_advisory_xact_lock(hashtextextended(v_al::text, 0));
  select * into v_cfg from public.config c where c.id = 1;
  select a.curs_id into v_curs from public.alumnes a where a.id = v_al;
  if exists (select 1 from public.alumnes a where a.id = v_al and a.estat = 'baixa') then
    return interna.err('BAIXA', 'Estàs de baixa: no pots marcar. Pots consultar l''historial i enviar avisos.');
  end if;
  if v_curs is null then
    return interna.err('SENSE_CURS', 'Encara no tens cap curs assignat. Consulta-ho amb el formador.');
  end if;

  -- A2 antirebot
  select f.tipus, f.moment into v_ult from public.fitxatges f
   where f.alumne_id = v_al and not f.anulat order by f.moment desc, f.id desc limit 1;
  if found and v_ara - v_ult.moment < make_interval(secs => v_cfg.antirebot_segons) then
    return interna.err('ANTIREBOT', 'Acabes de marcar. Espera uns segons abans de tornar-ho a fer.');
  end if;

  -- A3 dia lectiu
  select * into v_cal from interna.calendari_dia(v_curs, v_dia);
  if not v_cal.lectiu then
    return interna.err('NO_LECTIU', 'Avui no és dia lectiu (' || v_cal.motiu || ').');
  end if;

  -- Presència a la xarxa del centre
  v_xarxa := interna.a_xarxa();
  if v_cfg.mode_xarxa = 'bloquejar' and coalesce(v_xarxa, false) = false then
    return interna.err('FORA_XARXA', 'Només es pot marcar des de la xarxa del centre.');
  end if;

  -- Codi del dia (opcional)
  if v_cfg.codi_dia_actiu and coalesce(btrim(p_codi_dia), '') <> interna.codi_dia_avui() then
    return interna.err('CODI_DIA', 'El codi del dia no és correcte.');
  end if;

  -- A4 entrada després de la jornada
  if p_tipus = 'ENTRADA' and v_hora > v_cal.hora_fi then
    return interna.err('ENTRADA_TARD', 'La jornada d''avui ja ha acabat. Si hi vas assistir, envia un avís indicant l''hora real.');
  end if;

  -- A5/A6 seqüència dins del dia
  select f.tipus into v_ult from public.fitxatges f
   where f.alumne_id = v_al and f.dia = v_dia and not f.anulat order by f.moment desc, f.id desc limit 1;
  if p_tipus = 'SORTIDA' and (not found or v_ult.tipus <> 'ENTRADA') then
    return interna.err('SENSE_ENTRADA', 'No consta cap entrada activa avui. Marca primer l''entrada.');
  end if;
  if p_tipus = 'ENTRADA' and found and v_ult.tipus = 'ENTRADA' then
    return interna.err('JA_DINS', 'Ja has marcat l''entrada. Marca la sortida abans de tornar a entrar.');
  end if;

  insert into public.fitxatges (alumne_id, tipus, moment, origen, a_la_xarxa, dispositiu_id, equip)
  values (v_al, p_tipus, v_ara, v_origen, v_xarxa, v_disp, v_equip)
  returning id into v_id;

  return jsonb_build_object('ok', true, 'tipus', p_tipus,
    'hora', to_char(v_ara at time zone 'Europe/Madrid', 'HH24:MI'),
    'dins', p_tipus = 'ENTRADA', 'a_la_xarxa', v_xarxa);
end $$;

-- Marques d'un dia (per defecte avui) de tots els alumnes del curs. Per a dies passats, «dins» vol dir «sense sortida».
drop function if exists public.f_avui(uuid);
create or replace function public.f_avui(p_curs uuid, p_data date default null)
returns table (alumne_id uuid, nom text, estat text, primera_entrada text, darrera_marca text,
               a_la_xarxa boolean, origen text, avisos_avui int, sense_sortida_pendents int, equip text, avisos_nous int)
language plpgsql stable security definer set search_path = public, interna, pg_temp as $$
#variable_conflict use_column
declare v_dia date := coalesce(p_data, interna.dia_madrid(interna.ara()));
begin
  perform interna.exigeix_formador();
  return query
  select a.id, a.nom,
         case u.tipus when 'ENTRADA' then 'dins' when 'SORTIDA' then 'sortit' else 'sense_marca' end,
         to_char(pe.moment at time zone 'Europe/Madrid', 'HH24:MI'),
         to_char(u.moment at time zone 'Europe/Madrid', 'HH24:MI'),
         u.a_la_xarxa, u.origen,
         (select count(*)::int from public.avisos v where v.alumne_id = a.id and v.data = v_dia),
         jsonb_array_length(interna.sense_sortida_dies(a.id, 60)),
         coalesce(u.equip, (select d.info from public.dispositius d where d.id = u.dispositiu_id)),
         (select count(*)::int from public.avisos v where v.alumne_id = a.id and v.data = v_dia and v.estat = 'nou')
  from public.alumnes a
  left join lateral (select f.tipus, f.moment, f.a_la_xarxa, f.origen, f.equip, f.dispositiu_id from public.fitxatges f
                     where f.alumne_id = a.id and f.dia = v_dia and not f.anulat
                     order by f.moment desc, f.id desc limit 1) u on true
  left join lateral (select f.moment from public.fitxatges f
                     where f.alumne_id = a.id and f.dia = v_dia and not f.anulat and f.tipus = 'ENTRADA'
                     order by f.moment limit 1) pe on true
  where a.curs_id = p_curs
    and (a.data_inici is null or a.data_inici <= v_dia)
    and (a.estat = 'actiu' or a.data_baixa >= v_dia)
  order by a.nom;
end $$;

create or replace function public.f_dia_info(p_curs uuid, p_data date)
returns jsonb
language plpgsql stable security definer set search_path = public, interna, pg_temp as $$
declare c record;
begin
  perform interna.exigeix_formador();
  select * into c from interna.calendari_dia(p_curs, p_data);
  return jsonb_build_object('lectiu', c.lectiu, 'tipus', c.tipus, 'motiu', c.motiu,
                            'hora_inici', to_char(c.hora_inici, 'HH24:MI'), 'hora_fi', to_char(c.hora_fi, 'HH24:MI'));
end $$;

-- Supabase dona EXECUTE a anon a tota funció nova de public: es treu (DEC-142) i es deixa només per a formadors
revoke execute on function public.f_avui(uuid, date), public.f_dia_info(uuid, date) from public, anon;
grant execute on function public.f_avui(uuid, date), public.f_dia_info(uuid, date) to authenticated;
-- alumne_fitxar manté la seva signatura i els seus permisos (anon + authenticated, com abans)
