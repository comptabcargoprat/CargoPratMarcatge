-- =====================================================================
-- CargoPratMarcatge · 17.BaixaIEsborrar.sql  ·  re-executable
-- Executar després de 14, 15 i 16.
--  · Alumnes de baixa: «sense accés» (missatge «Usuari de baixa, sense accés a l'aplicació.»).
--    Sense la marca, l'alumne de baixa pot entrar, consultar l'historial i enviar avisos, però no marcar.
--  · Eliminar definitivament un alumne de baixa (només administradors).
-- =====================================================================

alter table public.alumnes add column if not exists sense_acces boolean not null default false;
grant select (sense_acces) on public.alumnes to authenticated;

create or replace function interna.pin_lliure(p_alumne uuid, p_pin text) returns boolean
language sql stable security definer set search_path = public, interna, extensions, pg_temp as $$
  select not exists (
    select 1
      from public.alumnes a
      join public.alumnes o on o.alias_login = a.alias_login and o.id <> a.id and (o.estat = 'actiu' or not o.sense_acces)
      join public.alumne_pin op on op.alumne_id = o.id
     where a.id = p_alumne and op.pin_hash = crypt(p_pin, op.pin_hash))
$$;

create or replace function interna.audita_pin(p_accio text, p_alumne uuid) returns void
language plpgsql volatile security definer set search_path = public, interna, pg_temp as $$
declare v_uid uuid := auth.uid(); v_email text;
begin
  select f.email into v_email from public.formadors f where f.user_id = v_uid;
  insert into public.auditoria (usuari_id, usuari_email, accio, taula, fila_id)
  values (v_uid, v_email, p_accio, 'alumne_pin', p_alumne::text);
end $$;

create or replace function interna.verifica_pin(p_alias text, p_pin text) returns jsonb
language plpgsql volatile security definer set search_path = public, interna, extensions, pg_temp as $$
declare
  c record; v_cfg public.config%rowtype; v_ara timestamptz := interna.ara();
  v_generic jsonb := interna.err('CREDENCIALS', 'Nom o PIN incorrectes.');
  v_alias text := interna.normalitza(p_alias);
  v_num int := case when interna.normalitza(p_alias) ~ '^[0-9]{1,9}$' then interna.normalitza(p_alias)::int end;
  v_n int := 0; v_bloq int := 0; v_enc int := 0; v_tancat int := 0; v_id uuid; v_fet boolean := false;
begin
  select * into v_cfg from public.config cf where cf.id = 1;
  for c in
    select al.id as id, ap.pin_hash, ap.fallits, ap.bloquejos, ap.bloquejat_fins, al.estat, al.sense_acces
      from public.alumnes al join public.alumne_pin ap on ap.alumne_id = al.id
     where (al.num = v_num or al.alias_login = v_alias)
  loop
    -- Baixa «sense accés»: no entra mai; només s'informa si el PIN és correcte
    if c.estat = 'baixa' and c.sense_acces then
      if p_pin is not null and c.pin_hash = crypt(p_pin, c.pin_hash) then v_tancat := v_tancat + 1; end if;
      continue;
    end if;
    v_n := v_n + 1;
    if c.bloquejat_fins is not null and c.bloquejat_fins > v_ara then
      v_bloq := v_bloq + 1;
      continue;
    end if;
    if p_pin is not null and c.pin_hash = crypt(p_pin, c.pin_hash) then
      v_enc := v_enc + 1;
      v_id := c.id;
      v_fet := c.fallits > 0 or c.bloquejos > 0 or c.bloquejat_fins is not null;
    end if;
  end loop;

  if v_n = 0 and v_tancat = 0 then
    perform crypt(coalesce(p_pin, ''), gen_salt('bf', 8));   -- igualar temps de resposta
    return v_generic;
  end if;
  if v_enc = 1 then
    if v_fet then
      update public.alumne_pin set fallits = 0, bloquejos = 0, bloquejat_fins = null where alumne_id = v_id;
    end if;
    return jsonb_build_object('ok', true, 'alumne', v_id);
  end if;
  if v_enc > 1 then
    return interna.err('AMBIGU', 'Hi ha més d''un alumne amb aquest nom i aquest PIN. Entra amb el teu número d''alumne.');
  end if;
  if v_enc = 0 and v_tancat > 0 then
    return interna.err('BAIXA_SENSE_ACCES', 'Usuari de baixa, sense accés a l''aplicació.');
  end if;
  if v_n = 0 then
    perform crypt(coalesce(p_pin, ''), gen_salt('bf', 8));
    return v_generic;
  end if;
  if v_bloq = v_n then
    return interna.err('BLOQUEJAT', 'Massa intents fallits. Torna-ho a provar d''aquí a uns minuts o demana ajuda al formador.');
  end if;
  -- PIN erroni: es compta per a cada candidat no bloquejat
  update public.alumne_pin ap set
     fallits = case when ap.fallits + 1 >= v_cfg.pin_intents_max then 0 else ap.fallits + 1 end,
     bloquejos = case when ap.fallits + 1 >= v_cfg.pin_intents_max then ap.bloquejos + 1 else ap.bloquejos end,
     bloquejat_fins = case when ap.fallits + 1 >= v_cfg.pin_intents_max
                           then v_ara + (least(1440, v_cfg.pin_bloqueig_minuts * power(2, least(ap.bloquejos, 10))) * interval '1 minute')
                           else ap.bloquejat_fins end
    from public.alumnes al
   where al.id = ap.alumne_id and (al.estat = 'actiu' or not al.sense_acces) and (al.num = v_num or al.alias_login = v_alias)
     and (ap.bloquejat_fins is null or ap.bloquejat_fins <= v_ara);
  return v_generic;
end $$;

create or replace function interna.auth_alumne(p_auth jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public, interna, extensions, pg_temp as $$
declare
  v_cfg public.config%rowtype; v_canal text := coalesce(p_auth->>'canal', ''); v_hash text;
  v_d record; v_r jsonb; v_ara timestamptz := interna.ara();
begin
  select * into v_cfg from public.config c where c.id = 1;
  if v_canal = 'mobil' then
    if coalesce(p_auth->>'token', '') <> v_cfg.token_porta then
      return interna.err('QR_CADUCAT', 'El QR ja no és vàlid. Escaneja el QR actual de l''aula.');
    end if;
    if char_length(coalesce(p_auth->>'dispositiu', '')) < 32 then
      return interna.err('NO_VINCULAT', 'Aquest dispositiu no està vinculat. Cal vincular-lo amb el PIN.');
    end if;
    v_hash := encode(digest(p_auth->>'dispositiu', 'sha256'), 'hex');
    select d.id as id, d.alumne_id as alumne_id, a.estat as estat, a.sense_acces as sense_acces into v_d
      from public.dispositius d join public.alumnes a on a.id = d.alumne_id
     where d.token_hash = v_hash and d.estat = 'actiu';
    if not found then
      return interna.err('NO_VINCULAT', 'Aquest dispositiu no està vinculat. Cal vincular-lo amb el PIN.');
    end if;
    if v_d.estat = 'baixa' and v_d.sense_acces then
      return interna.err('BAIXA_SENSE_ACCES', 'Usuari de baixa, sense accés a l''aplicació.');
    end if;
    update public.dispositius set ultim_us = v_ara where id = v_d.id and ultim_us < v_ara - interval '10 minutes';
    return jsonb_build_object('ok', true, 'alumne', v_d.alumne_id, 'dispositiu', v_d.id, 'canal', 'mobil');
  elsif v_canal = 'pc' then
    if coalesce(p_auth->>'token', '') <> v_cfg.token_pc then
      return interna.err('QR_CADUCAT', 'L''enllaç del PC ja no és vàlid. Demana l''enllaç actual al formador.');
    end if;
    v_r := interna.verifica_pin(p_auth->>'alias', p_auth->>'pin');
    if not (v_r->>'ok')::boolean then return v_r; end if;
    return jsonb_build_object('ok', true, 'alumne', v_r->>'alumne', 'dispositiu', null, 'canal', 'pc');
  end if;
  return interna.err('AUTH', 'Sessió no vàlida.');
end $$;

create or replace function public.alumne_estat(p_auth jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public, interna, extensions, pg_temp as $$
declare
  v_a jsonb; v_al public.alumnes%rowtype; v_cfg public.config%rowtype;
  v_ara timestamptz := interna.ara(); v_dia date := interna.dia_madrid(interna.ara());
  v_cal record; v_marques jsonb; v_ult text; v_curs text;
begin
  v_a := interna.auth_alumne(p_auth);
  if not (v_a->>'ok')::boolean then return v_a; end if;
  select * into v_al from public.alumnes a where a.id = (v_a->>'alumne')::uuid;
  select * into v_cfg from public.config c where c.id = 1;
  select cu.nom into v_curs from public.cursos cu where cu.id = v_al.curs_id;
  select * into v_cal from interna.calendari_dia(v_al.curs_id, v_dia);
  select coalesce(jsonb_agg(jsonb_build_object('tipus', f.tipus,
                   'hora', to_char(f.moment at time zone 'Europe/Madrid', 'HH24:MI')) order by f.moment, f.id), '[]'::jsonb),
         (array_agg(f.tipus order by f.moment desc, f.id desc))[1]
    into v_marques, v_ult
    from public.fitxatges f where f.alumne_id = v_al.id and f.dia = v_dia and not f.anulat;
  return jsonb_build_object(
    'ok', true, 'canal', v_a->>'canal',
    'alumne', jsonb_build_object('nom', v_al.nom, 'curs', v_curs, 'baixa', v_al.estat = 'baixa'),
    'avui', jsonb_build_object('dia', v_dia, 'lectiu', coalesce(v_cal.lectiu, false) and v_al.curs_id is not null and v_al.estat = 'actiu',
                               'tipus', case when v_al.estat = 'baixa' then 'baixa' else v_cal.tipus end,
                               'motiu', case when v_al.estat = 'baixa' then 'Estàs de baixa: pots consultar l''historial i enviar avisos, però no marcar.'
                                             when v_al.curs_id is null then 'Encara no tens cap curs assignat' else v_cal.motiu end,
                               'hora_inici', to_char(v_cal.hora_inici, 'HH24:MI'), 'hora_fi', to_char(v_cal.hora_fi, 'HH24:MI')),
    'marques_avui', v_marques,
    'dins', coalesce(v_ult = 'ENTRADA', false),
    'accio_seguent', case when coalesce(v_ult = 'ENTRADA', false) then 'SORTIDA' else 'ENTRADA' end,
    'sense_sortida_dies', interna.sense_sortida_dies(v_al.id, 60),
    'codi_dia_requerit', v_cfg.codi_dia_actiu,
    'mode_xarxa', v_cfg.mode_xarxa,
    'a_la_xarxa', interna.a_xarxa(),
    'hora_servidor', to_char(v_ara at time zone 'Europe/Madrid', 'HH24:MI:SS')
  );
end $$;

create or replace function public.alumne_fitxar(p_auth jsonb, p_tipus text, p_codi_dia text default null)
returns jsonb
language plpgsql volatile security definer set search_path = public, interna, extensions, pg_temp as $$
declare
  v_a jsonb; v_al uuid; v_curs uuid; v_cfg public.config%rowtype;
  v_ara timestamptz := interna.ara(); v_dia date := interna.dia_madrid(interna.ara());
  v_hora time := (interna.ara() at time zone 'Europe/Madrid')::time;
  v_cal record; v_ult record; v_xarxa boolean; v_disp uuid; v_id bigint; v_origen text;
begin
  if p_tipus is null or p_tipus not in ('ENTRADA','SORTIDA') then
    return interna.err('TIPUS', 'Tipus de marcatge no vàlid.');
  end if;
  v_a := interna.auth_alumne(p_auth);
  if not (v_a->>'ok')::boolean then return v_a; end if;
  v_al := (v_a->>'alumne')::uuid;
  v_disp := nullif(v_a->>'dispositiu', '')::uuid;
  v_origen := case v_a->>'canal' when 'pc' then 'pc_aula' else 'mobil' end;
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

  insert into public.fitxatges (alumne_id, tipus, moment, origen, a_la_xarxa, dispositiu_id)
  values (v_al, p_tipus, v_ara, v_origen, v_xarxa, v_disp)
  returning id into v_id;

  return jsonb_build_object('ok', true, 'tipus', p_tipus,
    'hora', to_char(v_ara at time zone 'Europe/Madrid', 'HH24:MI'),
    'dins', p_tipus = 'ENTRADA', 'a_la_xarxa', v_xarxa);
end $$;

drop function if exists public.f_alumne_desar(uuid, text, uuid, date, date, text);
create or replace function public.f_alumne_desar(p_id uuid, p_nom text, p_curs uuid, p_data_inici date,
                                                 p_data_baixa date, p_estat text default 'actiu',
                                                 p_sense_acces boolean default false)
returns void
language plpgsql volatile security definer set search_path = public, interna, extensions, pg_temp as $$
begin
  perform interna.exigeix_formador();
  if p_estat not in ('actiu','baixa') then raise exception 'Estat no vàlid.' using errcode = 'P0001'; end if;
  if p_curs is not null and p_data_inici is null then
    raise exception 'Cal indicar la data d''inici quan l''alumne té curs.' using errcode = 'P0001';
  end if;
  update public.alumnes set nom = btrim(p_nom), alias_login = interna.normalitza(p_nom), curs_id = p_curs,
         data_inici = p_data_inici, data_baixa = p_data_baixa, estat = p_estat,
         sense_acces = (p_estat = 'baixa' and coalesce(p_sense_acces, false))
   where id = p_id;
  if not found then raise exception 'Alumne inexistent.' using errcode = 'P0001'; end if;
end $$;

-- Eliminar definitivament un alumne de baixa (només administradors): esborra també marques, avisos, PIN i dispositius
create or replace function public.f_alumne_esborrar(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = public, interna, extensions, pg_temp as $$
declare a public.alumnes%rowtype; n int;
begin
  perform interna.exigeix_admin();
  select * into a from public.alumnes where id = p_id;
  if not found then raise exception 'Alumne inexistent.' using errcode = 'P0001'; end if;
  if a.estat <> 'baixa' then
    raise exception 'Només es poden eliminar alumnes de baixa. Dona''l de baixa primer.' using errcode = 'P0001';
  end if;
  delete from public.fitxatges where alumne_id = p_id;
  get diagnostics n = row_count;
  delete from public.alumnes where id = p_id;   -- PIN, dispositius i avisos s'esborren en cascada
  return jsonb_build_object('num', a.num, 'nom', a.nom, 'fitxatges', n);
end $$;

revoke execute on function public.f_alumne_desar(uuid, text, uuid, date, date, text, boolean) from public, anon;
grant  execute on function public.f_alumne_desar(uuid, text, uuid, date, date, text, boolean) to authenticated;
revoke execute on function public.f_alumne_esborrar(uuid) from public, anon;
grant  execute on function public.f_alumne_esborrar(uuid) to authenticated;
