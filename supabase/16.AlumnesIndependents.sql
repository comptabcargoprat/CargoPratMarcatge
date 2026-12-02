-- =====================================================================
-- CargoPratMarcatge · 16.AlumnesIndependents.sql  ·  re-executable
-- Executar després de 14 i 15.
--  · Els alumnes viuen independentment del curs (curs_id pot ser NULL).
--  · Número d'alumne únic i automàtic (num).
--  · Duplicats de nom NO excloents: es poden tenir alumnes amb el mateix nom.
--    L'entrada per nom + PIN els distingeix pel PIN; si cal, s'entra amb el número d'alumne.
--  · El PIN es pot consultar, generar a l'atzar o assignar a mà (formador i admin), amb auditoria.
--  · Primer dia lectiu d'un curs (per proposar la data d'inici).
-- =====================================================================

-- ---------- 1. Alumnes: curs opcional, número únic, nom no únic
alter table public.alumnes alter column curs_id drop not null;
alter table public.alumnes add column if not exists num integer generated always as identity;
create unique index if not exists alumnes_num on public.alumnes (num);
drop index if exists public.alumnes_alias_actiu;
create index if not exists alumnes_alias on public.alumnes (alias_login, estat);
grant select (num) on public.alumnes to authenticated;

-- ---------- 2. PIN consultable (xifrat; la clau viu en una taula interna sense accés d'API)
alter table public.alumne_pin add column if not exists pin_xifrat bytea;

create table if not exists interna.clau_pin (
  id int primary key default 1 check (id = 1),
  clau text not null
);
alter table interna.clau_pin enable row level security;
insert into interna.clau_pin (id, clau) values (1, encode(extensions.gen_random_bytes(32), 'hex')) on conflict (id) do nothing;
revoke all on interna.clau_pin from public, anon, authenticated;

create or replace function interna.pin_desa(p_alumne uuid, p_pin text) returns void
language plpgsql volatile security definer set search_path = public, interna, extensions, pg_temp as $$
declare v_clau text;
begin
  select c.clau into v_clau from interna.clau_pin c where c.id = 1;
  insert into public.alumne_pin (alumne_id, pin_hash, pin_xifrat, canviat_el)
  values (p_alumne, crypt(p_pin, gen_salt('bf', 8)), pgp_sym_encrypt(p_pin, v_clau), interna.ara())
  on conflict (alumne_id) do update
     set pin_hash = excluded.pin_hash, pin_xifrat = excluded.pin_xifrat, canviat_el = excluded.canviat_el,
         fallits = 0, bloquejos = 0, bloquejat_fins = null;
end $$;

-- Cert si cap altre alumne actiu amb el mateix nom té ja aquest PIN
create or replace function interna.pin_lliure(p_alumne uuid, p_pin text) returns boolean
language sql stable security definer set search_path = public, interna, extensions, pg_temp as $$
  select not exists (
    select 1
      from public.alumnes a
      join public.alumnes o on o.alias_login = a.alias_login and o.id <> a.id and o.estat = 'actiu'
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

create or replace function public.f_alumne_pin_veure(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = public, interna, extensions, pg_temp as $$
declare v_clau text; r record;
begin
  perform interna.exigeix_formador();
  select ap.pin_xifrat, ap.canviat_el into r from public.alumne_pin ap where ap.alumne_id = p_id;
  if not found then raise exception 'Alumne inexistent.' using errcode = 'P0001'; end if;
  perform interna.audita_pin('PIN_VEURE', p_id);
  if r.pin_xifrat is null then
    return jsonb_build_object('pin', null, 'canviat_el', r.canviat_el);
  end if;
  select c.clau into v_clau from interna.clau_pin c where c.id = 1;
  return jsonb_build_object('pin', pgp_sym_decrypt(r.pin_xifrat, v_clau), 'canviat_el', r.canviat_el);
end $$;

create or replace function public.f_alumne_pin_reset(p_id uuid) returns text
language plpgsql volatile security definer set search_path = public, interna, extensions, pg_temp as $$
declare v_pin text; n int := 0;
begin
  perform interna.exigeix_formador();
  if not exists (select 1 from public.alumnes a where a.id = p_id) then
    raise exception 'Alumne inexistent.' using errcode = 'P0001';
  end if;
  loop
    v_pin := interna.nou_pin();
    n := n + 1;
    exit when interna.pin_lliure(p_id, v_pin) or n > 200;
  end loop;
  perform interna.pin_desa(p_id, v_pin);
  perform interna.audita_pin('PIN_CANVI', p_id);
  return v_pin;
end $$;

create or replace function public.f_alumne_pin_assignar(p_id uuid, p_pin text) returns void
language plpgsql volatile security definer set search_path = public, interna, extensions, pg_temp as $$
begin
  perform interna.exigeix_formador();
  if not exists (select 1 from public.alumnes a where a.id = p_id) then
    raise exception 'Alumne inexistent.' using errcode = 'P0001';
  end if;
  if p_pin is null or p_pin !~ '^[0-9]{4}$' then
    raise exception 'El PIN ha de tenir exactament 4 xifres.' using errcode = 'P0001';
  end if;
  if not interna.pin_lliure(p_id, p_pin) then
    raise exception 'Un altre alumne actiu amb el mateix nom ja té aquest PIN. Tria''n un altre.' using errcode = 'P0001';
  end if;
  perform interna.pin_desa(p_id, p_pin);
  perform interna.audita_pin('PIN_CANVI', p_id);
end $$;

-- ---------- 3. Entrada per nom (o número d'alumne) + PIN, amb homònims
create or replace function interna.verifica_pin(p_alias text, p_pin text) returns jsonb
language plpgsql volatile security definer set search_path = public, interna, extensions, pg_temp as $$
declare
  c record; v_cfg public.config%rowtype; v_ara timestamptz := interna.ara();
  v_generic jsonb := interna.err('CREDENCIALS', 'Nom o PIN incorrectes.');
  v_alias text := interna.normalitza(p_alias);
  v_num int := case when interna.normalitza(p_alias) ~ '^[0-9]{1,9}$' then interna.normalitza(p_alias)::int end;
  v_n int := 0; v_bloq int := 0; v_enc int := 0; v_id uuid; v_fet boolean := false;
begin
  select * into v_cfg from public.config cf where cf.id = 1;
  for c in
    select al.id as id, ap.pin_hash, ap.fallits, ap.bloquejos, ap.bloquejat_fins
      from public.alumnes al join public.alumne_pin ap on ap.alumne_id = al.id
     where al.estat = 'actiu' and (al.num = v_num or al.alias_login = v_alias)
  loop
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

  if v_n = 0 then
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
   where al.id = ap.alumne_id and al.estat = 'actiu' and (al.num = v_num or al.alias_login = v_alias)
     and (ap.bloquejat_fins is null or ap.bloquejat_fins <= v_ara);
  return v_generic;
end $$;

-- ---------- 4. Alumne sense curs: pot vincular-se, però no marcar

create or replace function public.alumne_vincular(p_porta text, p_alias text, p_pin text, p_dispositiu text, p_info text default null)
returns jsonb
language plpgsql volatile security definer set search_path = public, interna, extensions, pg_temp as $$
declare
  v_cfg public.config%rowtype; v_r jsonb; v_al uuid; v_hash text; v_ara timestamptz := interna.ara();
  v_existent record; v_n int; v_antic record; v_id uuid; v_nom text; v_curs text;
begin
  select * into v_cfg from public.config c where c.id = 1;
  if coalesce(p_porta, '') <> v_cfg.token_porta then
    return interna.err('QR_CADUCAT', 'El QR ja no és vàlid. Escaneja el QR actual de l''aula.');
  end if;
  if char_length(coalesce(p_dispositiu, '')) < 32 then
    return interna.err('DISPOSITIU', 'No s''ha pogut identificar el navegador.');
  end if;
  v_r := interna.verifica_pin(p_alias, p_pin);
  if not (v_r->>'ok')::boolean then return v_r; end if;
  v_al := (v_r->>'alumne')::uuid;
  perform pg_advisory_xact_lock(hashtextextended(v_al::text, 0));
  v_hash := encode(digest(p_dispositiu, 'sha256'), 'hex');

  select d.id as id, d.alumne_id as alumne_id into v_existent
    from public.dispositius d where d.token_hash = v_hash and d.estat = 'actiu';
  if found then
    if v_existent.alumne_id <> v_al then
      return interna.err('DISPOSITIU_EN_US', 'Aquest navegador ja està vinculat a un altre alumne. Demana al formador que el desvinculi.');
    end if;
    update public.dispositius set ultim_us = v_ara, info = left(coalesce(p_info, info), 120) where id = v_existent.id;
    v_id := v_existent.id;
  else
    select count(*) into v_n from public.dispositius d where d.alumne_id = v_al and d.estat = 'actiu';
    while v_n >= v_cfg.dispositius_max loop
      select d.id as id into v_antic from public.dispositius d
       where d.alumne_id = v_al and d.estat = 'actiu' order by d.ultim_us asc, d.vinculat_el asc limit 1;
      update public.dispositius set estat = 'desvinculat', desvinculat_el = v_ara,
             desvinculat_motiu = 'Substituït en vincular un dispositiu nou'
       where id = v_antic.id;
      insert into public.dispositiu_events (alumne_id, dispositiu_id, event, quan, detall)
      values (v_al, v_antic.id, 'substituit', v_ara, 'Substituït automàticament pel dispositiu més recent');
      v_n := v_n - 1;
    end loop;
    insert into public.dispositius (alumne_id, token_hash, info, vinculat_el, ultim_us)
    values (v_al, v_hash, left(p_info, 120), v_ara, v_ara) returning id into v_id;
    insert into public.dispositiu_events (alumne_id, dispositiu_id, event, quan, detall)
    values (v_al, v_id, 'vinculat', v_ara, left(p_info, 120));
  end if;
  select a.nom, c.nom into v_nom, v_curs from public.alumnes a left join public.cursos c on c.id = a.curs_id where a.id = v_al;
  return jsonb_build_object('ok', true, 'nom', v_nom, 'curs', v_curs);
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
    'alumne', jsonb_build_object('nom', v_al.nom, 'curs', v_curs),
    'avui', jsonb_build_object('dia', v_dia, 'lectiu', v_cal.lectiu, 'tipus', v_cal.tipus, 'motiu', case when v_al.curs_id is null then 'Encara no tens cap curs assignat' else v_cal.motiu end,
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

-- ---------- 5. Importació / alta: curs opcional, sense rebutjar duplicats
create or replace function public.f_alumnes_importar(p_curs uuid, p_text text, p_data_inici date) returns jsonb
language plpgsql volatile security definer set search_path = public, interna, extensions, pg_temp as $$
declare
  v_l text; v_nom text; v_alias text; v_pin text; v_id uuid; v_num int; v_n int := 0; k int;
  v_ok jsonb := '[]'::jsonb; v_ko jsonb := '[]'::jsonb;
begin
  perform interna.exigeix_formador();
  if p_curs is not null then
    if not exists (select 1 from public.cursos where id = p_curs) then
      raise exception 'Curs inexistent.' using errcode = 'P0001';
    end if;
    if p_data_inici is null then
      raise exception 'Cal indicar la data d''inici quan l''alumne s''assigna a un curs.' using errcode = 'P0001';
    end if;
  end if;
  for v_l in select regexp_split_to_table(coalesce(p_text, ''), E'\r?\n') loop
    v_n := v_n + 1;
    v_nom := btrim(regexp_replace(v_l, '\s+', ' ', 'g'));
    continue when v_nom = '';
    if char_length(v_nom) < 2 or char_length(v_nom) > 120 then
      v_ko := v_ko || jsonb_build_object('linia', v_n, 'nom', v_nom, 'motiu', 'Nom massa curt o massa llarg.');
      continue;
    end if;
    v_alias := interna.normalitza(v_nom);
    insert into public.alumnes (curs_id, nom, alias_login, data_inici)
    values (p_curs, v_nom, v_alias, case when p_curs is null then null else p_data_inici end)
    returning id, num into v_id, v_num;
    k := 0;
    loop
      v_pin := interna.nou_pin();
      k := k + 1;
      exit when interna.pin_lliure(v_id, v_pin) or k > 200;
    end loop;
    perform interna.pin_desa(v_id, v_pin);
    v_ok := v_ok || jsonb_build_object('id', v_id, 'num', v_num, 'nom', v_nom, 'pin', v_pin);
  end loop;
  return jsonb_build_object('creats', v_ok, 'rebutjats', v_ko);
end $$;

-- Avís (no bloqueig) de possibles duplicats: noms que ja existeixen o que es repeteixen a la llista
create or replace function public.f_alumnes_duplicats(p_text text, p_excloure uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public, interna, pg_temp as $$
declare r jsonb;
begin
  perform interna.exigeix_formador();
  with l as (
    select btrim(regexp_replace(t, '\s+', ' ', 'g')) as nom
      from regexp_split_to_table(coalesce(p_text, ''), E'\r?\n') t
  ), n as (
    select nom, interna.normalitza(nom) as alias,
           count(*) over (partition by interna.normalitza(nom)) as rep,
           row_number() over (partition by interna.normalitza(nom)) as rn
      from l where nom <> ''
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'nom', n.nom, 'repetit_llista', n.rep > 1,
           'existents', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'num', a.num, 'nom', a.nom,
                                    'curs', cu.nom, 'estat', a.estat) order by a.num), '[]'::jsonb)
                           from public.alumnes a left join public.cursos cu on cu.id = a.curs_id
                          where a.alias_login = n.alias and (p_excloure is null or a.id <> p_excloure))
         )), '[]'::jsonb)
    into r
    from n
   where n.rn = 1
     and (n.rep > 1 or exists (select 1 from public.alumnes a where a.alias_login = n.alias and (p_excloure is null or a.id <> p_excloure)));
  return r;
end $$;

-- ---------- 6. Edició: curs opcional; la data d'inici només és obligatòria si hi ha curs
create or replace function public.f_alumne_desar(p_id uuid, p_nom text, p_curs uuid, p_data_inici date,
                                                 p_data_baixa date, p_estat text default 'actiu')
returns void
language plpgsql volatile security definer set search_path = public, interna, extensions, pg_temp as $$
begin
  perform interna.exigeix_formador();
  if p_estat not in ('actiu','baixa') then raise exception 'Estat no vàlid.' using errcode = 'P0001'; end if;
  if p_curs is not null and p_data_inici is null then
    raise exception 'Cal indicar la data d''inici quan l''alumne té curs.' using errcode = 'P0001';
  end if;
  update public.alumnes set nom = btrim(p_nom), alias_login = interna.normalitza(p_nom), curs_id = p_curs,
         data_inici = p_data_inici, data_baixa = p_data_baixa, estat = p_estat
   where id = p_id;
  if not found then raise exception 'Alumne inexistent.' using errcode = 'P0001'; end if;
end $$;

-- ---------- 7. Primer dia lectiu proposat per a la data d'inici
-- Si el curs encara no ha començat: el seu primer dia lectiu. Si ja ha començat: el primer dia lectiu des d'avui (inclòs).
create or replace function public.f_primer_dia_lectiu(p_curs uuid, p_des date default null) returns date
language plpgsql stable security definer set search_path = public, interna, pg_temp as $$
declare v_ini date; d date; i int; v_lectiu boolean;
begin
  perform interna.exigeix_formador();
  select min(pe.data_inici) into v_ini from public.periodes pe where pe.curs_id = p_curs;
  if v_ini is null then return null; end if;
  d := greatest(coalesce(p_des, interna.dia_madrid(interna.ara())), v_ini);
  for i in 0..730 loop
    select c.lectiu into v_lectiu from interna.calendari_dia(p_curs, d) c;
    if v_lectiu then return d; end if;
    d := d + 1;
  end loop;
  return null;
end $$;

-- ---------- 8. Permisos
revoke execute on function public.f_alumne_pin_veure(uuid) from public, anon;
grant  execute on function public.f_alumne_pin_veure(uuid) to authenticated;
revoke execute on function public.f_alumne_pin_assignar(uuid, text) from public, anon;
grant  execute on function public.f_alumne_pin_assignar(uuid, text) to authenticated;
revoke execute on function public.f_alumnes_duplicats(text, uuid) from public, anon;
grant  execute on function public.f_alumnes_duplicats(text, uuid) to authenticated;
revoke execute on function public.f_primer_dia_lectiu(uuid, date) from public, anon;
grant  execute on function public.f_primer_dia_lectiu(uuid, date) to authenticated;
