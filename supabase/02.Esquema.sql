-- =====================================================================
-- CargoPratMarcatge · 02.Esquema.sql
-- Supabase (Postgres 15+). Executar sencer a Supabase > SQL Editor.
-- Es pot tornar a executar (create or replace / if not exists / on conflict).
-- Cap secret en aquest fitxer: tokens i claus es generen dins la BD.
-- Regles: vegeu 01.Regles.md · Permisos: 03.Permisos.md
-- Convencions: noms de taules/columnes en català sense accents; funcions
--   públiques alumne_* (rol anon) i f_* (formadors, rol authenticated);
--   ajudes internes a l'esquema "interna" (no exposat per l'API).
-- RPC alumne_*: retornen jsonb {ok, codi, missatge, ...} i NO llancen
--   excepcions per errors de negoci (així es persisteixen els intents de PIN).
-- RPC f_*: llancen excepció P0001 amb missatge en català.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0. Extensions i esquemes
-- ---------------------------------------------------------------------
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists unaccent with schema extensions;
create schema if not exists interna;

-- ---------------------------------------------------------------------
-- 1. Funcions bàsiques (necessàries abans de les taules)
-- ---------------------------------------------------------------------
-- Hora del servidor. Única font de "ara" (les proves la redefineixen dins d'una transacció).
create or replace function interna.ara() returns timestamptz
language sql stable as $$ select now() $$;

-- Dia natural a Europe/Madrid (el dia del centre; mai UTC).
create or replace function interna.dia_madrid(p_t timestamptz) returns date
language sql immutable as $$ select (timezone('Europe/Madrid', p_t))::date $$;

create or replace function interna.minuts_entre(p_a time, p_b time) returns int
language sql immutable as $$ select floor(extract(epoch from (p_b - p_a)) / 60)::int $$;

create or replace function interna.normalitza(p_t text) returns text
language sql stable set search_path = extensions, pg_temp
as $$ select lower(unaccent(regexp_replace(btrim(coalesce(p_t, '')), '\s+', ' ', 'g'))) $$;

-- Enter aleatori criptogràfic 0..n-1
create or replace function interna.aleatori(p_n int) returns int
language sql volatile set search_path = extensions, pg_temp as $$
  select (((get_byte(b,0)::bigint << 24) | (get_byte(b,1)::bigint << 16)
         | (get_byte(b,2)::bigint << 8) | get_byte(b,3)::bigint) % p_n)::int
  from (select gen_random_bytes(4) as b) t
$$;

create or replace function interna.nou_pin() returns text
language plpgsql volatile set search_path = public, interna, extensions, pg_temp as $$
declare v text;
begin
  loop
    v := lpad(interna.aleatori(10000)::text, 4, '0');
    exit when v !~ '^(\d)\1{3}$' and v not in ('1234','4321','0123','3210','2345','5432','0000');
  end loop;
  return v;
end $$;

create or replace function interna.err(p_codi text, p_msg text) returns jsonb
language sql immutable as $$ select jsonb_build_object('ok', false, 'codi', p_codi, 'missatge', p_msg) $$;

-- ---------------------------------------------------------------------
-- 2. Taules
-- ---------------------------------------------------------------------
-- 2.1 Configuració (una sola fila)
create table if not exists public.config (
  id smallint primary key default 1 check (id = 1),
  nom_centre text not null default 'Cargo Prat SAS',
  any_academic text not null default '2026/2027',
  token_porta text not null default encode(extensions.gen_random_bytes(18), 'hex'),
  token_pc text not null default encode(extensions.gen_random_bytes(18), 'hex'),
  codi_dia_actiu boolean not null default false,
  mode_xarxa text not null default 'marcar' check (mode_xarxa in ('marcar','bloquejar')),
  xarxes_centre cidr[] not null default '{}',
  antirebot_segons int not null default 30 check (antirebot_segons between 0 and 600),
  dispositius_max int not null default 2 check (dispositius_max between 1 and 5),
  formador_pot_desvincular boolean not null default false,
  pin_intents_max int not null default 5 check (pin_intents_max between 3 and 20),
  pin_bloqueig_minuts int not null default 15 check (pin_bloqueig_minuts between 1 and 1440),
  avis_max_caracters int not null default 120 check (avis_max_caracters between 20 and 120),
  nota_max_caracters int not null default 200 check (nota_max_caracters between 20 and 300),
  avis_dies_enrere int not null default 7 check (avis_dies_enrere between 0 and 60),
  avis_dies_endavant int not null default 30 check (avis_dies_endavant between 0 and 120),
  avis_max_dia int not null default 5 check (avis_max_dia between 1 and 20),
  hores_dia_per_defecte numeric(4,2) not null default 6 check (hores_dia_per_defecte between 1 and 12),
  domini_formadors text[] not null default '{elprat.cat}',
  retencio_mesos int not null default 48 check (retencio_mesos between 6 and 120),
  purga_activa boolean not null default false,
  actualitzat_el timestamptz not null default now()
);
insert into public.config (id) values (1) on conflict (id) do nothing;

-- 2.2 Formadors (accés per Supabase Auth; llista tancada)
create table if not exists public.formadors (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete set null,
  email text not null unique check (email = lower(email) and email like '%@%'),
  nom text not null,
  rol text not null default 'formador' check (rol in ('admin','formador')),
  actiu boolean not null default true,
  creat_el timestamptz not null default now(),
  darrer_acces timestamptz
);
-- Primer admin: NO es sembra aquí perquè el repositori és públic i no ha de dur cap correu real.
-- Afegeix-lo amb _privado/00.AltaAdmin.sql (fitxer local, fora del repositori) abans del primer accés.

-- 2.3 Cursos i calendari
create table if not exists public.cursos (
  id uuid primary key default gen_random_uuid(),
  nom text not null unique,
  any_academic text not null,
  hora_inici time not null default '08:00',
  hora_fi time not null default '14:00',
  actiu boolean not null default true,
  creat_el timestamptz not null default now(),
  check (hora_fi > hora_inici)
);

create table if not exists public.periodes (
  id uuid primary key default gen_random_uuid(),
  curs_id uuid not null references public.cursos(id) on delete cascade,
  nom text not null,
  data_inici date not null,
  data_fi date not null,
  dies_setmana smallint[] not null default '{1,2,3,4,5}',
  hora_inici time,
  hora_fi time,
  check (data_fi >= data_inici),
  check (cardinality(dies_setmana) > 0 and dies_setmana <@ array[1,2,3,4,5,6,7]::smallint[]),
  check ((hora_inici is null) = (hora_fi is null) and (hora_fi is null or hora_fi > hora_inici))
);
create index if not exists periodes_curs on public.periodes (curs_id, data_inici);

create table if not exists public.festius (
  curs_id uuid not null references public.cursos(id) on delete cascade,
  data date not null,
  nom text not null,
  tipus text not null default 'festiu' check (tipus in ('festiu','no_lectiu')),
  primary key (curs_id, data)
);

create table if not exists public.excepcions (
  curs_id uuid not null references public.cursos(id) on delete cascade,
  data date not null,
  tipus text not null check (tipus in ('horari_especial','lectiu_extra')),
  hora_inici time,
  hora_fi time,
  motiu text,
  primary key (curs_id, data),
  check (
    (tipus = 'horari_especial' and hora_inici is not null and hora_fi is not null and hora_fi > hora_inici)
    or (tipus = 'lectiu_extra' and hora_inici is null and hora_fi is null)
  )
);
alter table public.periodes   add column if not exists color text check (color in ('ok','av','er','pe','in','ne'));
alter table public.periodes   add column if not exists mostra_nom boolean not null default false;
alter table public.festius    add column if not exists color text check (color in ('ok','av','er','pe','in','ne'));
alter table public.festius    add column if not exists mostra_nom boolean not null default true;
alter table public.excepcions add column if not exists color text check (color in ('ok','av','er','pe','in','ne'));
alter table public.excepcions add column if not exists mostra_nom boolean not null default true;

-- 2.4 Alumnes, PIN (separat: cap rol de l'API el pot llegir) i dispositius
create table if not exists public.alumnes (
  id uuid primary key default gen_random_uuid(),
  curs_id uuid references public.cursos(id),   -- opcional: l'alumne viu independentment del curs
  num integer generated always as identity,
  nom text not null check (char_length(btrim(nom)) between 2 and 120),
  alias_login text not null,
  estat text not null default 'actiu' check (estat in ('actiu','baixa')),
  data_inici date,
  data_baixa date,
  creat_el timestamptz not null default now(),
  check (data_baixa is null or data_inici is null or data_baixa >= data_inici)
);
-- Bases de dades anteriors: curs opcional, número únic i nom no únic (16.AlumnesIndependents.sql)
alter table public.alumnes alter column curs_id drop not null;
alter table public.alumnes add column if not exists num integer generated always as identity;
create unique index if not exists alumnes_num on public.alumnes (num);
drop index if exists public.alumnes_alias_actiu;
create index if not exists alumnes_alias on public.alumnes (alias_login, estat);
-- Alumnes de baixa: «sense accés» (17.BaixaIEsborrar.sql)
alter table public.alumnes add column if not exists sense_acces boolean not null default false;
create index if not exists alumnes_curs on public.alumnes (curs_id);

create table if not exists public.alumne_pin (
  alumne_id uuid primary key references public.alumnes(id) on delete cascade,
  pin_hash text not null,
  fallits int not null default 0,
  bloquejos int not null default 0,
  bloquejat_fins timestamptz,
  canviat_el timestamptz not null default now()
);
alter table public.alumne_pin add column if not exists pin_xifrat bytea;

create table if not exists interna.clau_pin (
  id int primary key default 1 check (id = 1),
  clau text not null
);
alter table interna.clau_pin enable row level security;
insert into interna.clau_pin (id, clau) values (1, encode(extensions.gen_random_bytes(32), 'hex')) on conflict (id) do nothing;
revoke all on interna.clau_pin from public, anon, authenticated;


create table if not exists public.dispositius (
  id uuid primary key default gen_random_uuid(),
  alumne_id uuid not null references public.alumnes(id) on delete cascade,
  token_hash text not null,
  info text,
  estat text not null default 'actiu' check (estat in ('actiu','desvinculat')),
  vinculat_el timestamptz not null default now(),
  ultim_us timestamptz not null default now(),
  desvinculat_el timestamptz,
  desvinculat_motiu text,
  desvinculat_per uuid references public.formadors(id)
);
create unique index if not exists dispositius_token_actiu on public.dispositius (token_hash) where estat = 'actiu';
create index if not exists dispositius_alumne on public.dispositius (alumne_id);

create table if not exists public.dispositiu_events (
  id bigint generated always as identity primary key,
  alumne_id uuid not null references public.alumnes(id) on delete cascade,
  dispositiu_id uuid references public.dispositius(id) on delete set null,
  event text not null check (event in ('vinculat','substituit','desvinculat')),
  quan timestamptz not null default now(),
  per_formador uuid references public.formadors(id),
  detall text
);
create index if not exists dispositiu_events_alumne on public.dispositiu_events (alumne_id, quan desc);

-- 2.5 Avisos
create table if not exists public.avisos (
  id uuid primary key default gen_random_uuid(),
  alumne_id uuid not null references public.alumnes(id) on delete cascade,
  data date not null,
  categoria text not null check (categoria in
    ('oblit_marcatge','absencia_justificada','retard','sortida_anticipada','gestio_oficial','altres')),
  comentari text check (comentari is null or char_length(comentari) <= 120),
  marca_indicada text check (marca_indicada in ('ENTRADA','SORTIDA')),
  hora_indicada time,
  estat text not null default 'nou' check (estat in ('nou','revisat')),
  nota_formador text check (nota_formador is null or char_length(nota_formador) <= 300),
  revisat_per uuid references public.formadors(id),
  revisat_el timestamptz,
  creat_el timestamptz not null default now()
);
create index if not exists avisos_alumne_data on public.avisos (alumne_id, data);
create index if not exists avisos_estat on public.avisos (estat, creat_el desc);

-- 2.6 Marcatges
create table if not exists public.fitxatges (
  id bigint generated always as identity primary key,
  alumne_id uuid not null references public.alumnes(id),
  tipus text not null check (tipus in ('ENTRADA','SORTIDA')),
  moment timestamptz not null,
  dia date generated always as (interna.dia_madrid(moment)) stored,
  origen text not null check (origen in ('mobil','pc_aula','formador')),
  a_la_xarxa boolean,                       -- null = desconegut / no aplicable. Mai s'hi guarda la IP.
  dispositiu_id uuid references public.dispositius(id) on delete set null,
  creat_per uuid references public.formadors(id),
  motiu text,
  avis_id uuid references public.avisos(id) on delete set null,
  anulat boolean not null default false,
  anulat_el timestamptz,
  anulat_per uuid references public.formadors(id),
  anulat_motiu text,
  modificat_el timestamptz,
  modificat_per uuid references public.formadors(id),
  creat_el timestamptz not null default now(),
  check ((origen = 'formador') = (creat_per is not null)),
  check (origen <> 'formador' or motiu is not null)
);
create index if not exists fitxatges_alumne_dia on public.fitxatges (alumne_id, dia, moment);
-- Nom de l'equip des d'on es marca (PC de l'aula; el mòbil es coneix pel dispositiu). Només informatiu (20.AvuiEquipIDia.sql)
alter table public.fitxatges add column if not exists equip text check (equip is null or char_length(equip) <= 40);
create index if not exists fitxatges_dia on public.fitxatges (dia);

-- 2.7 Codi del dia i auditoria
create table if not exists public.codi_dia (
  data date primary key,
  codi text not null
);

create table if not exists public.auditoria (
  id bigint generated always as identity primary key,
  quan timestamptz not null default now(),
  usuari_id uuid,
  usuari_email text,
  accio text not null,
  taula text not null,
  fila_id text,
  abans jsonb,
  despres jsonb
);
create index if not exists auditoria_quan on public.auditoria (quan desc);
create index if not exists auditoria_taula on public.auditoria (taula, quan desc);

-- ---------------------------------------------------------------------
-- 3. Ajudes internes (esquema "interna")
-- ---------------------------------------------------------------------
create or replace function interna.es_formador() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.formadors f where f.user_id = auth.uid() and f.actiu)
$$;

create or replace function interna.es_admin() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.formadors f where f.user_id = auth.uid() and f.actiu and f.rol = 'admin')
$$;

create or replace function interna.exigeix_formador() returns uuid
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v uuid;
begin
  select f.id into v from public.formadors f where f.user_id = auth.uid() and f.actiu;
  if v is null then raise exception 'No autoritzat.' using errcode = '42501'; end if;
  return v;
end $$;

create or replace function interna.exigeix_admin() returns uuid
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v uuid;
begin
  select f.id into v from public.formadors f where f.user_id = auth.uid() and f.actiu and f.rol = 'admin';
  if v is null then raise exception 'Cal ser administrador.' using errcode = '42501'; end if;
  return v;
end $$;

-- IP del client segons les capçaleres de PostgREST. NO es guarda enlloc.
create or replace function interna.ip_client() returns inet
language plpgsql stable set search_path = public, pg_temp as $$
declare h jsonb; v text;
begin
  begin
    h := nullif(current_setting('request.headers', true), '')::jsonb;
  exception when others then
    return null;
  end;
  if h is null then return null; end if;
  v := coalesce(nullif(h->>'cf-connecting-ip', ''),
                nullif(btrim(split_part(coalesce(h->>'x-forwarded-for', ''), ',', 1)), ''));
  if v is null then return null; end if;
  begin
    return v::inet;
  exception when others then
    return null;
  end;
end $$;

-- true / false / null (desconegut o sense xarxes configurades)
create or replace function interna.a_xarxa() returns boolean
language plpgsql stable security definer set search_path = public, interna, pg_temp as $$
declare v_ip inet; v_x cidr[];
begin
  v_ip := interna.ip_client();
  select c.xarxes_centre into v_x from public.config c where c.id = 1;
  if v_ip is null or coalesce(cardinality(v_x), 0) = 0 then return null; end if;
  return exists (select 1 from unnest(v_x) n where v_ip <<= n);
end $$;

create or replace function interna.codi_dia_avui() returns text
language plpgsql volatile security definer set search_path = public, interna, extensions, pg_temp as $$
declare v date := interna.dia_madrid(interna.ara()); c text;
begin
  insert into public.codi_dia (data, codi) values (v, lpad(interna.aleatori(10000)::text, 4, '0'))
  on conflict (data) do nothing;
  select cd.codi into c from public.codi_dia cd where cd.data = v;
  return c;
end $$;

-- 3.1 Auditoria genèrica: registra només accions fetes per un usuari autenticat (formador)
create or replace function interna.audita() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_old jsonb; v_new jsonb; v_j jsonb; v_id text; v_email text;
begin
  if v_uid is null then return null; end if;
  if tg_op <> 'INSERT' then v_old := to_jsonb(old) - 'token_porta' - 'token_pc'; end if;
  if tg_op <> 'DELETE' then v_new := to_jsonb(new) - 'token_porta' - 'token_pc'; end if;
  v_j := coalesce(v_new, v_old);
  v_id := coalesce(v_j->>'id', (v_j->>'curs_id') || ':' || (v_j->>'data'), v_j->>'alumne_id');
  select f.email into v_email from public.formadors f where f.user_id = v_uid;
  insert into public.auditoria (usuari_id, usuari_email, accio, taula, fila_id, abans, despres)
  values (v_uid, v_email, tg_op, tg_table_name, v_id, v_old, v_new);
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['cursos','periodes','festius','excepcions','alumnes','formadors','config','fitxatges','avisos']
  loop
    execute format('drop trigger if exists audita_%1$s on public.%1$s', t);
    execute format('create trigger audita_%1$s after insert or update or delete on public.%1$s
                    for each row execute function interna.audita()', t);
  end loop;
end $$;

-- 3.2 Validacions de calendari
create or replace function interna.periodes_valida() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if exists (
    select 1 from public.periodes p
    where p.curs_id = new.curs_id and p.id <> new.id
      and daterange(p.data_inici, p.data_fi, '[]') && daterange(new.data_inici, new.data_fi, '[]')
      and p.dies_setmana && new.dies_setmana
  ) then
    raise exception 'El període se solapa amb un altre període del mateix curs.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists periodes_valida on public.periodes;
create trigger periodes_valida before insert or update on public.periodes
for each row execute function interna.periodes_valida();

create or replace function interna.festius_valida() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if exists (select 1 from public.excepcions e where e.curs_id = new.curs_id and e.data = new.data) then
    raise exception 'El % ja és una excepció d''horari: elimina-la abans de marcar-lo com a festiu.', new.data
      using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists festius_valida on public.festius;
create trigger festius_valida before insert or update on public.festius
for each row execute function interna.festius_valida();

create or replace function interna.excepcions_valida() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if exists (select 1 from public.festius f where f.curs_id = new.curs_id and f.data = new.data) then
    raise exception 'El % ja és un festiu/no lectiu: elimina''l abans de crear-hi una excepció.', new.data
      using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists excepcions_valida on public.excepcions;
create trigger excepcions_valida before insert or update on public.excepcions
for each row execute function interna.excepcions_valida();

-- 3.3 Auth: llista tancada de formadors
create or replace function interna.auth_bloqueja_alta() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from public.formadors f where f.email = lower(new.email) and f.actiu) then
    raise exception 'Correu no autoritzat.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists auth_bloqueja_alta on auth.users;
create trigger auth_bloqueja_alta before insert on auth.users
for each row execute function interna.auth_bloqueja_alta();

create or replace function interna.auth_enllaca() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.formadors set user_id = new.id where email = lower(new.email) and user_id is null;
  return new;
end $$;
drop trigger if exists auth_enllaca on auth.users;
create trigger auth_enllaca after insert on auth.users
for each row execute function interna.auth_enllaca();

-- Enllaç retroactiu: usuaris d'Auth creats ABANS dels disparadors (p. ex. l'admin ja existent).
-- Idempotent; només enllaça formadors encara sense user_id.
update public.formadors f
   set user_id = u.id
  from auth.users u
 where lower(u.email) = f.email and f.user_id is null;

-- ---------------------------------------------------------------------
-- 4. Calendari i càlcul d'hores (nucli; vegeu 01.Regles.md blocs B i C)
-- ---------------------------------------------------------------------
-- Prioritat: festiu/no lectiu > excepció > període > fora de període.
create or replace function interna.calendari_dia(p_curs uuid, p_data date)
returns table (lectiu boolean, tipus text, motiu text, hora_inici time, hora_fi time, minuts_esperats int)
language plpgsql stable security definer set search_path = public, interna, pg_temp as $$
#variable_conflict use_column
declare c record; f record; e record; p record; v_dow int := extract(isodow from p_data)::int;
begin
  select * into c from public.cursos cu where cu.id = p_curs;
  if not found then
    return query select false, 'sense_calendari'::text, 'Curs inexistent'::text, null::time, null::time, 0;
    return;
  end if;
  select * into f from public.festius fe where fe.curs_id = p_curs and fe.data = p_data;
  if found then
    return query select false, f.tipus::text, f.nom::text, null::time, null::time, 0;
    return;
  end if;
  select * into e from public.excepcions ex where ex.curs_id = p_curs and ex.data = p_data;
  if found then
    if e.tipus = 'horari_especial' then
      return query select true, 'horari_especial'::text, coalesce(e.motiu, 'Horari especial')::text,
        e.hora_inici, e.hora_fi, interna.minuts_entre(e.hora_inici, e.hora_fi);
    else
      return query select true, 'lectiu_extra'::text, 'Dia lectiu extra'::text,
        c.hora_inici, c.hora_fi, interna.minuts_entre(c.hora_inici, c.hora_fi);
    end if;
    return;
  end if;
  select * into p from public.periodes pe
   where pe.curs_id = p_curs and p_data between pe.data_inici and pe.data_fi and v_dow = any (pe.dies_setmana)
   order by pe.data_inici limit 1;
  if found then
    return query select true, 'lectiu'::text, p.nom::text,
      coalesce(p.hora_inici, c.hora_inici), coalesce(p.hora_fi, c.hora_fi),
      interna.minuts_entre(coalesce(p.hora_inici, c.hora_inici), coalesce(p.hora_fi, c.hora_fi));
    return;
  end if;
  if not exists (select 1 from public.periodes pe where pe.curs_id = p_curs) then
    return query select false, 'sense_calendari'::text, 'Curs sense calendari'::text, null::time, null::time, 0;
  elsif v_dow >= 6 then
    return query select false, 'cap_de_setmana'::text, 'Cap de setmana'::text, null::time, null::time, 0;
  else
    return query select false, 'fora_periode'::text, 'Fora de període lectiu'::text, null::time, null::time, 0;
  end if;
end $$;

-- Resum dia a dia d'un alumne. Dia "tancat" = passat, o avui amb la jornada acabada.
-- Ordinàries = solapament amb l'horari del dia (tope = durada de l'horari). Ampliades = la resta (no compensen).
-- Entrada sense sortida en dia passat = "sense_sortida": 0 minuts, comptada com a assistència.
create or replace function interna.resum_dies(p_alumne uuid, p_des date default null, p_fins date default null)
returns table (dia date, lectiu boolean, tipus text, motiu text, hora_inici time, hora_fi time,
               minuts_esperats int, tancat boolean, assistit boolean, sense_sortida boolean, en_curs boolean,
               minuts_ordinaris int, minuts_ampliats int, saldo_minuts int, marques int, avisos int)
language plpgsql stable security definer set search_path = public, interna, extensions, pg_temp as $$
#variable_conflict use_column
declare
  v_curs uuid; v_data_inici date; v_data_baixa date; v_inici_curs date; v_ini date; v_fi date;
  v_ara timestamptz := interna.ara();
  v_avui date := interna.dia_madrid(interna.ara());
  v_ara_min int := floor(extract(epoch from (interna.ara() at time zone 'Europe/Madrid')::time) / 60)::int;
begin
  select a.curs_id, a.data_inici, a.data_baixa into v_curs, v_data_inici, v_data_baixa
    from public.alumnes a where a.id = p_alumne;
  if v_curs is null then return; end if;
  select min(pe.data_inici) into v_inici_curs from public.periodes pe where pe.curs_id = v_curs;
  if v_inici_curs is null then return; end if;
  v_ini := greatest(coalesce(p_des, v_inici_curs), coalesce(v_data_inici, v_inici_curs), v_inici_curs);
  v_fi := least(coalesce(p_fins, v_avui), v_avui, coalesce(v_data_baixa, v_avui));
  if v_ini > v_fi then return; end if;

  return query
  with dies as (
    select g::date as d from generate_series(v_ini::timestamp, v_fi::timestamp, interval '1 day') g
  ),
  cal as (
    select d.d, c.lectiu as c_lectiu, c.tipus as c_tipus, c.motiu as c_motiu,
           c.hora_inici as c_ini, c.hora_fi as c_fi, c.minuts_esperats as c_min,
           floor(extract(epoch from c.hora_inici) / 60)::int as c_ini_min,
           floor(extract(epoch from c.hora_fi) / 60)::int as c_fi_min,
           (d.d < v_avui or (d.d = v_avui and (not c.lectiu or v_ara_min >= floor(extract(epoch from c.hora_fi) / 60)::int))) as c_tancat
    from dies d cross join lateral interna.calendari_dia(v_curs, d.d) c
  ),
  m as (
    select f.dia as md, f.tipus as mt, f.moment as mm,
           lead(f.tipus) over w as nt, lead(f.moment) over w as nm
    from public.fitxatges f
    where f.alumne_id = p_alumne and not f.anulat and f.dia between v_ini and v_fi
    window w as (partition by f.dia order by f.moment, f.id)
  ),
  pairs as (
    select m.md,
           coalesce(m.nt = 'SORTIDA', false) as paired,
           floor(extract(epoch from (m.mm at time zone 'Europe/Madrid')::time) / 60)::int as e_min,
           case when m.nt = 'SORTIDA'
                then floor(extract(epoch from (m.nm at time zone 'Europe/Madrid')::time) / 60)::int end as s_min
    from m where m.mt = 'ENTRADA'
  ),
  calc as (
    select c.d, c.c_lectiu, c.c_ini_min, c.c_fi_min, p.paired, p.e_min,
           case when p.paired then p.s_min
                when p.e_min is not null and c.d = v_avui and c.c_lectiu then least(v_ara_min, c.c_fi_min)
           end as x_min
    from cal c join pairs p on p.md = c.d
  ),
  pm as (
    select k.d, k.paired, k.e_min,
           case when k.x_min is null then 0 else greatest(0, k.x_min - k.e_min) end as tot,
           case when k.x_min is null or not k.c_lectiu then 0
                else greatest(0, least(k.x_min, k.c_fi_min) - greatest(k.e_min, k.c_ini_min)) end as ord
    from calc k
  ),
  s as (
    select pm.d as sd, sum(pm.ord)::int as s_ord, sum(pm.tot - pm.ord)::int as s_amp,
           bool_or(not pm.paired and pm.d < v_avui) as s_sense,
           bool_or(not pm.paired and pm.d = v_avui) as s_curs
    from pm group by pm.d
  ),
  mk as (
    select f.dia as kd, count(*)::int as kn from public.fitxatges f
    where f.alumne_id = p_alumne and not f.anulat and f.dia between v_ini and v_fi group by f.dia
  ),
  av as (
    select a.data as ad, count(*)::int as an from public.avisos a
    where a.alumne_id = p_alumne and a.data between v_ini and v_fi group by a.data
  )
  select c.d, c.c_lectiu, c.c_tipus, c.c_motiu, c.c_ini, c.c_fi,
         coalesce(c.c_min, 0),
         c.c_tancat,
         (c.c_lectiu and s.sd is not null),
         coalesce(s.s_sense, false),
         coalesce(s.s_curs, false),
         coalesce(s.s_ord, 0),
         coalesce(s.s_amp, 0),
         case when c.c_lectiu and c.c_tancat then coalesce(s.s_ord, 0) - coalesce(c.c_min, 0) end,
         coalesce(mk.kn, 0),
         coalesce(av.an, 0)
  from cal c
  left join s on s.sd = c.d
  left join mk on mk.kd = c.d
  left join av on av.ad = c.d
  order by c.d;
end $$;

create or replace function interna.resum_totals(p_alumne uuid, p_des date default null, p_fins date default null)
returns jsonb
language sql stable security definer set search_path = public, interna, extensions, pg_temp as $$
  with r as (select * from interna.resum_dies(p_alumne, p_des, p_fins) x where x.tancat)
  select jsonb_build_object(
    'dies_lectius',       count(*) filter (where lectiu),
    'dies_assistits',     count(*) filter (where lectiu and assistit),
    'faltes',             count(*) filter (where lectiu and not assistit),
    'faltes_avisades',    count(*) filter (where lectiu and not assistit and avisos > 0),
    'faltes_sense_avis',  count(*) filter (where lectiu and not assistit and avisos = 0),
    'dies_sense_sortida', count(*) filter (where sense_sortida),
    'minuts_esperats',    coalesce(sum(minuts_esperats) filter (where lectiu), 0),
    'minuts_ordinaris',   coalesce(sum(minuts_ordinaris), 0),
    'saldo_minuts',       coalesce(sum(saldo_minuts), 0),
    'minuts_ampliats',    coalesce(sum(minuts_ampliats), 0),
    'pct_assistencia',    case when count(*) filter (where lectiu) = 0 then 100
                               else least(100, round(100.0 * count(*) filter (where lectiu and assistit)
                                                     / count(*) filter (where lectiu)))::int end
  ) from r
$$;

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

-- Dies passats amb entrada sense sortida posterior (alumne -> avís visual; formador -> llista a corregir)
create or replace function interna.sense_sortida_dies(p_alumne uuid, p_dies_enrere int default 60)
returns jsonb
language sql stable security definer set search_path = public, interna, pg_temp as $$
  select coalesce(jsonb_agg(q.d order by q.d desc), '[]'::jsonb)
  from (
    select distinct f.dia as d from public.fitxatges f
    where f.alumne_id = p_alumne and not f.anulat and f.tipus = 'ENTRADA'
      and f.dia < interna.dia_madrid(interna.ara())
      and f.dia >= interna.dia_madrid(interna.ara()) - p_dies_enrere
      and not exists (select 1 from public.fitxatges s
                      where s.alumne_id = f.alumne_id and s.dia = f.dia and not s.anulat
                        and s.tipus = 'SORTIDA' and s.moment > f.moment)
  ) q
$$;

-- ---------------------------------------------------------------------
-- 5. Autenticació de l'alumne (interna) i PIN amb bloqueig
-- ---------------------------------------------------------------------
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

-- p_auth = {"canal":"mobil","token":"<token porta>","dispositiu":"<token navegador>"}
--       o  {"canal":"pc","token":"<token pc>","alias":"<nom>","pin":"<pin>"}
-- Retorna {"ok":true,"alumne":uuid,"dispositiu":uuid|null,"canal":..} o {"ok":false,"codi","missatge"}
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

-- ---------------------------------------------------------------------
-- 6. API de l'alumne (rol anon). Mai llança errors de negoci.
-- ---------------------------------------------------------------------
create or replace function public.config_publica() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('nom_centre', c.nom_centre, 'any_academic', c.any_academic,
                            'codi_dia_actiu', c.codi_dia_actiu,
                            'avis_max_caracters', c.avis_max_caracters,
                            'avis_dies_enrere', c.avis_dies_enrere,
                            'avis_dies_endavant', c.avis_dies_endavant)
  from public.config c where c.id = 1
$$;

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

create or replace function public.alumne_historial(p_auth jsonb, p_des date default null, p_fins date default null)
returns jsonb
language plpgsql volatile security definer set search_path = public, interna, extensions, pg_temp as $$
declare v_a jsonb; v_avui date := interna.dia_madrid(interna.ara()); v_des date; v_fins date;
begin
  v_a := interna.auth_alumne(p_auth);
  if not (v_a->>'ok')::boolean then return v_a; end if;
  v_fins := least(coalesce(p_fins, v_avui), v_avui);
  v_des := coalesce(p_des, date_trunc('month', v_avui)::date);
  if v_fins - v_des > 92 then
    return interna.err('RANG', 'El rang màxim és de 3 mesos.');
  end if;
  return jsonb_build_object('ok', true, 'dies', interna.dies_json((v_a->>'alumne')::uuid, v_des, v_fins));
end $$;

create or replace function public.alumne_resum(p_auth jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public, interna, extensions, pg_temp as $$
declare v_a jsonb; v_avui date := interna.dia_madrid(interna.ara()); v_al uuid;
begin
  v_a := interna.auth_alumne(p_auth);
  if not (v_a->>'ok')::boolean then return v_a; end if;
  v_al := (v_a->>'alumne')::uuid;
  return jsonb_build_object('ok', true,
    'curs', interna.resum_totals(v_al, null, null),
    'mes', interna.resum_totals(v_al, date_trunc('month', v_avui)::date, null));
end $$;

create or replace function public.alumne_avis_crear(
  p_auth jsonb, p_data date, p_categoria text, p_comentari text default null,
  p_marca text default null, p_hora time default null)
returns jsonb
language plpgsql volatile security definer set search_path = public, interna, extensions, pg_temp as $$
declare
  v_a jsonb; v_al uuid; v_cfg public.config%rowtype; v_avui date := interna.dia_madrid(interna.ara());
  v_com text := nullif(btrim(coalesce(p_comentari, '')), ''); v_id uuid;
begin
  v_a := interna.auth_alumne(p_auth);
  if not (v_a->>'ok')::boolean then return v_a; end if;
  v_al := (v_a->>'alumne')::uuid;
  select * into v_cfg from public.config c where c.id = 1;
  if p_categoria is null or p_categoria not in
     ('oblit_marcatge','absencia_justificada','retard','sortida_anticipada','gestio_oficial','altres') then
    return interna.err('CATEGORIA', 'Categoria no vàlida.');
  end if;
  if p_data is null or p_data < v_avui - v_cfg.avis_dies_enrere or p_data > v_avui + v_cfg.avis_dies_endavant then
    return interna.err('DATA', 'La data de l''avís és fora del rang permès.');
  end if;
  if v_com is not null and char_length(v_com) > v_cfg.avis_max_caracters then
    return interna.err('COMENTARI', 'El comentari pot tenir com a màxim ' || v_cfg.avis_max_caracters || ' caràcters.');
  end if;
  if p_marca is not null and p_marca not in ('ENTRADA','SORTIDA') then
    return interna.err('MARCA', 'Marca indicada no vàlida.');
  end if;
  if (select count(*) from public.avisos a where a.alumne_id = v_al and a.creat_el >= interna.ara() - interval '1 day')
       >= v_cfg.avis_max_dia then
    return interna.err('LIMIT', 'Has arribat al màxim d''avisos per avui.');
  end if;
  insert into public.avisos (alumne_id, data, categoria, comentari, marca_indicada, hora_indicada, creat_el)
  values (v_al, p_data, p_categoria, v_com, p_marca, p_hora, interna.ara())
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

create or replace function public.alumne_avisos(p_auth jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public, interna, extensions, pg_temp as $$
declare v_a jsonb;
begin
  v_a := interna.auth_alumne(p_auth);
  if not (v_a->>'ok')::boolean then return v_a; end if;
  return jsonb_build_object('ok', true, 'avisos', coalesce((
    select jsonb_agg(jsonb_build_object('id', x.id, 'data', x.data, 'categoria', x.categoria,
             'comentari', x.comentari, 'marca_indicada', x.marca_indicada,
             'hora_indicada', to_char(x.hora_indicada, 'HH24:MI'), 'estat', x.estat,
             'nota_formador', x.nota_formador, 'creat_el', x.creat_el) order by x.creat_el desc)
    from (select * from public.avisos a where a.alumne_id = (v_a->>'alumne')::uuid
          order by a.creat_el desc limit 50) x), '[]'::jsonb));
end $$;

create or replace function public.alumne_avis_cancelar(p_auth jsonb, p_avis uuid) returns jsonb
language plpgsql volatile security definer set search_path = public, interna, extensions, pg_temp as $$
declare v_a jsonb; v_n int;
begin
  v_a := interna.auth_alumne(p_auth);
  if not (v_a->>'ok')::boolean then return v_a; end if;
  delete from public.avisos a where a.id = p_avis and a.alumne_id = (v_a->>'alumne')::uuid and a.estat = 'nou';
  get diagnostics v_n = row_count;
  if v_n = 0 then return interna.err('NO_TROBAT', 'No es pot cancel·lar aquest avís (ja revisat o inexistent).'); end if;
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------------
-- 7. API dels formadors (rol authenticated)
-- ---------------------------------------------------------------------
create or replace function public.f_sessio() returns jsonb
language plpgsql volatile security definer set search_path = public, interna, pg_temp as $$
declare v_f public.formadors%rowtype;
begin
  perform interna.exigeix_formador();
  update public.formadors set darrer_acces = interna.ara() where user_id = auth.uid() returning * into v_f;
  return jsonb_build_object('id', v_f.id, 'nom', v_f.nom, 'email', v_f.email, 'rol', v_f.rol);
end $$;

-- 7.1 Formadors i configuració (admin)
create or replace function public.f_formador_alta(p_email text, p_nom text, p_rol text default 'formador')
returns uuid
language plpgsql volatile security definer set search_path = public, interna, pg_temp as $$
declare v_cfg public.config%rowtype; v_email text := lower(btrim(coalesce(p_email, ''))); v_id uuid;
begin
  perform interna.exigeix_admin();
  select * into v_cfg from public.config c where c.id = 1;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Correu no vàlid: %', v_email using errcode = 'P0001';
  end if;
  if not (split_part(v_email, '@', 2) = any (v_cfg.domini_formadors)) then
    raise exception 'El correu ha de ser d''un domini autoritzat (%).', array_to_string(v_cfg.domini_formadors, ', ')
      using errcode = 'P0001';
  end if;
  if p_rol not in ('admin','formador') then raise exception 'Rol no vàlid.' using errcode = 'P0001'; end if;
  insert into public.formadors (email, nom, rol)
  values (v_email, coalesce(nullif(btrim(p_nom), ''), split_part(v_email, '@', 1)), p_rol)
  on conflict (email) do update set nom = excluded.nom, rol = excluded.rol, actiu = true
  returning id into v_id;
  return v_id;
end $$;

-- Línies "correu" o "correu;nom"
create or replace function public.f_formadors_importar(p_text text, p_rol text default 'formador') returns jsonb
language plpgsql volatile security definer set search_path = public, interna, pg_temp as $$
declare v_l text; v_ok jsonb := '[]'::jsonb; v_ko jsonb := '[]'::jsonb; v_email text; v_nom text;
begin
  perform interna.exigeix_admin();
  for v_l in select regexp_split_to_table(coalesce(p_text, ''), E'\r?\n') loop
    v_l := btrim(v_l);
    continue when v_l = '';
    v_email := btrim(split_part(v_l, ';', 1));
    v_nom := nullif(btrim(split_part(v_l, ';', 2)), '');
    begin
      perform public.f_formador_alta(v_email, v_nom, p_rol);
      v_ok := v_ok || to_jsonb(lower(v_email));
    exception when others then
      v_ko := v_ko || jsonb_build_object('linia', v_l, 'motiu', sqlerrm);
    end;
  end loop;
  return jsonb_build_object('afegits', v_ok, 'rebutjats', v_ko);
end $$;

create or replace function public.f_formador_editar(p_id uuid, p_nom text, p_rol text, p_actiu boolean)
returns void
language plpgsql volatile security definer set search_path = public, interna, pg_temp as $$
begin
  perform interna.exigeix_admin();
  if p_rol not in ('admin','formador') then raise exception 'Rol no vàlid.' using errcode = 'P0001'; end if;
  update public.formadors set nom = coalesce(nullif(btrim(p_nom), ''), nom), rol = p_rol, actiu = p_actiu where id = p_id;
  if not exists (select 1 from public.formadors where rol = 'admin' and actiu) then
    raise exception 'Ha de quedar com a mínim un administrador actiu.' using errcode = 'P0001';
  end if;
end $$;

create or replace function public.f_config_desar(p_valors jsonb) returns void
language plpgsql volatile security definer set search_path = public, interna, pg_temp as $$
declare v public.config%rowtype;
begin
  perform interna.exigeix_admin();
  update public.config c set
    nom_centre = coalesce(nullif(btrim(p_valors->>'nom_centre'), ''), c.nom_centre),
    any_academic = coalesce(nullif(btrim(p_valors->>'any_academic'), ''), c.any_academic),
    codi_dia_actiu = coalesce((p_valors->>'codi_dia_actiu')::boolean, c.codi_dia_actiu),
    mode_xarxa = coalesce(p_valors->>'mode_xarxa', c.mode_xarxa),
    xarxes_centre = case when p_valors ? 'xarxes_centre'
        then coalesce((select array_agg(x::cidr) from jsonb_array_elements_text(p_valors->'xarxes_centre') x), '{}'::cidr[])
        else c.xarxes_centre end,
    antirebot_segons = coalesce((p_valors->>'antirebot_segons')::int, c.antirebot_segons),
    dispositius_max = coalesce((p_valors->>'dispositius_max')::int, c.dispositius_max),
    formador_pot_desvincular = coalesce((p_valors->>'formador_pot_desvincular')::boolean, c.formador_pot_desvincular),
    pin_intents_max = coalesce((p_valors->>'pin_intents_max')::int, c.pin_intents_max),
    pin_bloqueig_minuts = coalesce((p_valors->>'pin_bloqueig_minuts')::int, c.pin_bloqueig_minuts),
    avis_max_caracters = coalesce((p_valors->>'avis_max_caracters')::int, c.avis_max_caracters),
    nota_max_caracters = coalesce((p_valors->>'nota_max_caracters')::int, c.nota_max_caracters),
    avis_dies_enrere = coalesce((p_valors->>'avis_dies_enrere')::int, c.avis_dies_enrere),
    avis_dies_endavant = coalesce((p_valors->>'avis_dies_endavant')::int, c.avis_dies_endavant),
    avis_max_dia = coalesce((p_valors->>'avis_max_dia')::int, c.avis_max_dia),
    hores_dia_per_defecte = coalesce((p_valors->>'hores_dia_per_defecte')::numeric, c.hores_dia_per_defecte),
    domini_formadors = case when p_valors ? 'domini_formadors'
        then coalesce((select array_agg(lower(btrim(x))) from jsonb_array_elements_text(p_valors->'domini_formadors') x), c.domini_formadors)
        else c.domini_formadors end,
    retencio_mesos = coalesce((p_valors->>'retencio_mesos')::int, c.retencio_mesos),
    purga_activa = coalesce((p_valors->>'purga_activa')::boolean, c.purga_activa),
    actualitzat_el = interna.ara()
  where c.id = 1
  returning * into v;
  if v.mode_xarxa = 'bloquejar' and cardinality(v.xarxes_centre) = 0 then
    raise exception 'Per bloquejar fora de la xarxa cal configurar almenys una xarxa del centre.' using errcode = 'P0001';
  end if;
end $$;

create or replace function public.f_token_regenerar(p_tipus text) returns text
language plpgsql volatile security definer set search_path = public, interna, extensions, pg_temp as $$
declare v text := encode(gen_random_bytes(18), 'hex');
begin
  perform interna.exigeix_admin();
  if p_tipus = 'porta' then update public.config set token_porta = v, actualitzat_el = interna.ara() where id = 1;
  elsif p_tipus = 'pc' then update public.config set token_pc = v, actualitzat_el = interna.ara() where id = 1;
  else raise exception 'Tipus de token no vàlid (porta o pc).' using errcode = 'P0001';
  end if;
  return v;
end $$;

-- Mostra la IP pública del formador (no es desa) i si cau dins la xarxa del centre
create or replace function public.f_xarxa_estat() returns jsonb
language plpgsql volatile security definer set search_path = public, interna, pg_temp as $$
begin
  perform interna.exigeix_formador();
  return jsonb_build_object('ip', host(interna.ip_client()), 'dins_xarxa_centre', interna.a_xarxa());
end $$;

create or replace function public.f_xarxa_afegir_actual() returns text
language plpgsql volatile security definer set search_path = public, interna, pg_temp as $$
declare v_ip inet := interna.ip_client(); v_c cidr;
begin
  perform interna.exigeix_admin();
  if v_ip is null then raise exception 'No s''ha pogut detectar la IP actual.' using errcode = 'P0001'; end if;
  v_c := set_masklen(v_ip, case when family(v_ip) = 4 then 32 else 128 end)::cidr;
  update public.config set xarxes_centre = (select array(select distinct x from unnest(xarxes_centre || v_c) x)),
         actualitzat_el = interna.ara() where id = 1;
  return v_c::text;
end $$;

-- 7.2 Cursos i calendari
create or replace function public.f_curs_desar(p_id uuid, p_nom text, p_any text, p_hora_inici time,
                                               p_hora_fi time, p_actiu boolean default true)
returns uuid
language plpgsql volatile security definer set search_path = public, interna, pg_temp as $$
declare v_id uuid := coalesce(p_id, gen_random_uuid());
begin
  perform interna.exigeix_admin();
  insert into public.cursos (id, nom, any_academic, hora_inici, hora_fi, actiu)
  values (v_id, btrim(p_nom), btrim(p_any), p_hora_inici, p_hora_fi, p_actiu)
  on conflict (id) do update set nom = excluded.nom, any_academic = excluded.any_academic,
        hora_inici = excluded.hora_inici, hora_fi = excluded.hora_fi, actiu = excluded.actiu;
  return v_id;
end $$;

drop function if exists public.f_periode_desar(uuid, uuid, text, date, date, smallint[], time, time);
create or replace function public.f_periode_desar(p_id uuid, p_curs uuid, p_nom text, p_inici date, p_fi date,
                                                  p_dies smallint[] default '{1,2,3,4,5}',
                                                  p_hora_inici time default null, p_hora_fi time default null,
                                                  p_color text default null, p_mostra_nom boolean default false)
returns uuid
language plpgsql volatile security definer set search_path = public, interna, pg_temp as $$
declare v_id uuid := coalesce(p_id, gen_random_uuid());
begin
  perform interna.exigeix_formador();
  insert into public.periodes (id, curs_id, nom, data_inici, data_fi, dies_setmana, hora_inici, hora_fi, color, mostra_nom)
  values (v_id, p_curs, btrim(p_nom), p_inici, p_fi, p_dies, p_hora_inici, p_hora_fi, nullif(btrim(p_color), ''), coalesce(p_mostra_nom, false))
  on conflict (id) do update set nom = excluded.nom, data_inici = excluded.data_inici, data_fi = excluded.data_fi,
        dies_setmana = excluded.dies_setmana, hora_inici = excluded.hora_inici, hora_fi = excluded.hora_fi,
        color = excluded.color, mostra_nom = excluded.mostra_nom;
  return v_id;
end $$;

create or replace function public.f_periode_esborrar(p_id uuid) returns void
language plpgsql volatile security definer set search_path = public, interna, pg_temp as $$
begin
  perform interna.exigeix_formador();
  delete from public.periodes where id = p_id;
end $$;

drop function if exists public.f_festiu_desar(uuid[], date, text, text);
create or replace function public.f_festiu_desar(p_cursos uuid[], p_data date, p_nom text, p_tipus text default 'festiu',
                                                 p_color text default null, p_mostra_nom boolean default true)
returns void
language plpgsql volatile security definer set search_path = public, interna, pg_temp as $$
declare v uuid;
begin
  perform interna.exigeix_formador();
  if p_tipus not in ('festiu','no_lectiu') then raise exception 'Tipus no vàlid.' using errcode = 'P0001'; end if;
  if p_data is null then raise exception 'Cal indicar la data.' using errcode = 'P0001'; end if;
  if char_length(btrim(coalesce(p_nom, ''))) < 1 then raise exception 'Cal indicar un nom.' using errcode = 'P0001'; end if;
  foreach v in array p_cursos loop
    delete from public.excepcions where curs_id = v and data = p_data;
    insert into public.festius (curs_id, data, nom, tipus, color, mostra_nom)
    values (v, p_data, btrim(p_nom), p_tipus, nullif(btrim(p_color), ''), coalesce(p_mostra_nom, true))
    on conflict (curs_id, data) do update set nom = excluded.nom, tipus = excluded.tipus,
          color = excluded.color, mostra_nom = excluded.mostra_nom;
  end loop;
end $$;

drop function if exists public.f_festiu_interval(uuid[], date, date, text, text, boolean);
create or replace function public.f_festiu_interval(p_cursos uuid[], p_des date, p_fins date, p_nom text,
                                                    p_tipus text default 'festiu', p_salta_caps boolean default true,
                                                    p_color text default null, p_mostra_nom boolean default true)
returns int
language plpgsql volatile security definer set search_path = public, interna, pg_temp as $$
declare d date; n int := 0;
begin
  perform interna.exigeix_formador();
  if p_des is null or p_fins is null or p_fins < p_des then
    raise exception 'La data final no pot ser anterior a la inicial.' using errcode = 'P0001';
  end if;
  if p_fins - p_des > 120 then
    raise exception 'L''interval és massa llarg (màxim 120 dies).' using errcode = 'P0001';
  end if;
  for d in select g::date from generate_series(p_des, p_fins, interval '1 day') g loop
    continue when p_salta_caps and extract(isodow from d) >= 6;
    perform public.f_festiu_desar(p_cursos, d, p_nom, p_tipus, p_color, p_mostra_nom);
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function public.f_festiu_esborrar(p_curs uuid, p_data date) returns void
language plpgsql volatile security definer set search_path = public, interna, pg_temp as $$
begin
  perform interna.exigeix_formador();
  delete from public.festius where curs_id = p_curs and data = p_data;
end $$;

drop function if exists public.f_excepcio_desar(uuid, date, text, time, time, text);
create or replace function public.f_excepcio_desar(p_curs uuid, p_data date, p_tipus text,
                                                   p_hora_inici time default null, p_hora_fi time default null,
                                                   p_motiu text default null,
                                                   p_color text default null, p_mostra_nom boolean default true)
returns void
language plpgsql volatile security definer set search_path = public, interna, pg_temp as $$
begin
  perform interna.exigeix_formador();
  if p_tipus not in ('horari_especial','lectiu_extra') then raise exception 'Tipus no vàlid.' using errcode = 'P0001'; end if;
  if p_tipus = 'horari_especial' and (p_hora_inici is null or p_hora_fi is null or p_hora_fi <= p_hora_inici) then
    raise exception 'Un horari especial necessita hora d''inici i de fi (fi posterior a l''inici).' using errcode = 'P0001';
  end if;
  delete from public.festius where curs_id = p_curs and data = p_data;
  insert into public.excepcions (curs_id, data, tipus, hora_inici, hora_fi, motiu, color, mostra_nom)
  values (p_curs, p_data, p_tipus,
          case when p_tipus = 'horari_especial' then p_hora_inici end,
          case when p_tipus = 'horari_especial' then p_hora_fi end, nullif(btrim(p_motiu), ''),
          nullif(btrim(p_color), ''), coalesce(p_mostra_nom, true))
  on conflict (curs_id, data) do update set tipus = excluded.tipus, hora_inici = excluded.hora_inici,
        hora_fi = excluded.hora_fi, motiu = excluded.motiu, color = excluded.color, mostra_nom = excluded.mostra_nom;
end $$;

create or replace function public.f_excepcio_esborrar(p_curs uuid, p_data date) returns void
language plpgsql volatile security definer set search_path = public, interna, pg_temp as $$
begin
  perform interna.exigeix_formador();
  delete from public.excepcions where curs_id = p_curs and data = p_data;
end $$;

-- Substitueix el calendari del curs destí pel del curs origen
create or replace function public.f_calendari_copiar(p_origen uuid, p_desti uuid) returns jsonb
language plpgsql volatile security definer set search_path = public, interna, pg_temp as $$
declare n_p int; n_f int; n_e int;
begin
  perform interna.exigeix_formador();
  if p_origen = p_desti then raise exception 'Origen i destí són el mateix curs.' using errcode = 'P0001'; end if;
  delete from public.periodes where curs_id = p_desti;
  delete from public.festius where curs_id = p_desti;
  delete from public.excepcions where curs_id = p_desti;
  insert into public.periodes (curs_id, nom, data_inici, data_fi, dies_setmana, hora_inici, hora_fi, color, mostra_nom)
    select p_desti, nom, data_inici, data_fi, dies_setmana, hora_inici, hora_fi, color, mostra_nom from public.periodes where curs_id = p_origen;
  get diagnostics n_p = row_count;
  insert into public.festius (curs_id, data, nom, tipus, color, mostra_nom)
    select p_desti, data, nom, tipus, color, mostra_nom from public.festius where curs_id = p_origen;
  get diagnostics n_f = row_count;
  insert into public.excepcions (curs_id, data, tipus, hora_inici, hora_fi, motiu, color, mostra_nom)
    select p_desti, data, tipus, hora_inici, hora_fi, motiu, color, mostra_nom from public.excepcions where curs_id = p_origen;
  get diagnostics n_e = row_count;
  return jsonb_build_object('periodes', n_p, 'festius', n_f, 'excepcions', n_e);
end $$;

create or replace function public.f_calendari_mes(p_curs uuid, p_any int, p_mes int)
returns table (dia date, lectiu boolean, tipus text, motiu text, hora_inici time, hora_fi time, minuts_esperats int)
language plpgsql stable security definer set search_path = public, interna, pg_temp as $$
#variable_conflict use_column
declare v_ini date := make_date(p_any, p_mes, 1);
begin
  perform interna.exigeix_formador();
  return query
  select g::date, c.lectiu, c.tipus, c.motiu, c.hora_inici, c.hora_fi, c.minuts_esperats
  from generate_series(v_ini::timestamp, (v_ini + interval '1 month - 1 day'), interval '1 day') g
  cross join lateral interna.calendari_dia(p_curs, g::date) c
  order by 1;
end $$;

-- 7.3 Alumnes
drop function if exists public.f_alumnes_importar(uuid, text);
-- Importar alumnes (DEC-131): cada línia és «Nom» o «Nom - número XXXXXXX». Del número es descarten les lletres i
-- els PIN són les 4 últimes xifres (38798779R → 8779). El número complet no es desa mai.
create or replace function interna.separa_linia(p_linia text)
returns table (nom text, pin text, pin_invalid boolean)
language sql immutable set search_path = pg_temp as $$
  with n as (select btrim(regexp_replace(coalesce(p_linia, ''), '\s+', ' ', 'g')) as l),
  m as (select l, regexp_match(l, '^(.*?)(?:\s+[-–—]\s*|\s*[-–—]\s+)(.*)$') as r from n),
  p as (
    select case when r is not null and r[2] ~ '\d' then btrim(r[1]) else l end as nom,
           case when r is not null and r[2] ~ '\d' then regexp_replace(r[2], '\D', '', 'g') end as xifres
      from m)
  select p.nom,
         case when char_length(p.xifres) >= 4 then right(p.xifres, 4) end,
         p.xifres is not null and char_length(p.xifres) < 4
    from p
$$;

create or replace function public.f_alumnes_importar(p_curs uuid, p_text text, p_data_inici date) returns jsonb
language plpgsql volatile security definer set search_path = public, interna, extensions, pg_temp as $$
declare
  v_l text; v_nom text; v_alias text; v_pin text; v_pin_num text; v_bad boolean; v_origen text;
  v_id uuid; v_num int; v_n int := 0; k int;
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
    continue when btrim(v_l) = '';
    select s.nom, s.pin, s.pin_invalid into v_nom, v_pin_num, v_bad from interna.separa_linia(v_l) s;
    if v_bad then
      v_ko := v_ko || jsonb_build_object('linia', v_n, 'nom', btrim(regexp_replace(v_l, '\s+', ' ', 'g')), 'motiu', 'El número ha de tenir almenys 4 xifres.');
      continue;
    end if;
    if char_length(v_nom) < 2 or char_length(v_nom) > 120 then
      v_ko := v_ko || jsonb_build_object('linia', v_n, 'nom', v_nom, 'motiu', 'Nom massa curt o massa llarg.');
      continue;
    end if;
    v_alias := interna.normalitza(v_nom);
    insert into public.alumnes (curs_id, nom, alias_login, data_inici)
    values (p_curs, v_nom, v_alias, case when p_curs is null then null else p_data_inici end)
    returning id, num into v_id, v_num;
    -- PIN: les 4 últimes xifres del número si n'hi ha i no xoca amb un homònim; si no, aleatori
    v_pin := null; v_origen := 'aleatori';
    if v_pin_num is not null then
      if interna.pin_lliure(v_id, v_pin_num) then v_pin := v_pin_num; v_origen := 'numero';
      else v_origen := 'aleatori_conflicte'; end if;
    end if;
    if v_pin is null then
      k := 0;
      loop
        v_pin := interna.nou_pin();
        k := k + 1;
        exit when interna.pin_lliure(v_id, v_pin) or k > 200;
      end loop;
    end if;
    perform interna.pin_desa(v_id, v_pin);
    v_ok := v_ok || jsonb_build_object('id', v_id, 'num', v_num, 'nom', v_nom, 'pin', v_pin, 'pin_origen', v_origen);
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
    select s.nom
      from regexp_split_to_table(coalesce(p_text, ''), E'\r?\n') t, lateral interna.separa_linia(t) s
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

create or replace function public.f_dispositiu_desvincular(p_id uuid, p_motiu text default null) returns void
language plpgsql volatile security definer set search_path = public, interna, pg_temp as $$
declare v_f uuid := interna.exigeix_formador(); v_cfg public.config%rowtype; v_d public.dispositius%rowtype;
begin
  select * into v_cfg from public.config c where c.id = 1;
  if not interna.es_admin() and not v_cfg.formador_pot_desvincular then
    raise exception 'Només un administrador pot desvincular dispositius.' using errcode = '42501';
  end if;
  update public.dispositius set estat = 'desvinculat', desvinculat_el = interna.ara(),
         desvinculat_motiu = nullif(btrim(p_motiu), ''), desvinculat_per = v_f
   where id = p_id and estat = 'actiu' returning * into v_d;
  if not found then raise exception 'Dispositiu inexistent o ja desvinculat.' using errcode = 'P0001'; end if;
  insert into public.dispositiu_events (alumne_id, dispositiu_id, event, quan, per_formador, detall)
  values (v_d.alumne_id, v_d.id, 'desvinculat', interna.ara(), v_f, nullif(btrim(p_motiu), ''));
end $$;

-- 7.4 Correccions de marcatges (sempre amb motiu; auditades; seqüència E/S alternada per dia)
create or replace function interna.valida_dia(p_alumne uuid, p_dia date) returns void
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r record; v_prev text := null;
begin
  for r in select f.tipus from public.fitxatges f
            where f.alumne_id = p_alumne and f.dia = p_dia and not f.anulat order by f.moment, f.id loop
    if v_prev is null and r.tipus <> 'ENTRADA' then
      raise exception 'El primer marcatge del dia % ha de ser una entrada.', p_dia using errcode = 'P0001';
    end if;
    if v_prev = r.tipus then
      raise exception 'Els marcatges del dia % han d''alternar entrada i sortida.', p_dia using errcode = 'P0001';
    end if;
    v_prev := r.tipus;
  end loop;
end $$;

create or replace function public.f_fitxatge_crear(p_alumne uuid, p_tipus text, p_moment timestamptz,
                                                   p_motiu text, p_avis uuid default null)
returns bigint
language plpgsql volatile security definer set search_path = public, interna, pg_temp as $$
declare v_f uuid := interna.exigeix_formador(); v_id bigint;
begin
  if p_tipus not in ('ENTRADA','SORTIDA') then raise exception 'Tipus no vàlid.' using errcode = 'P0001'; end if;
  if char_length(btrim(coalesce(p_motiu, ''))) < 3 then raise exception 'Cal indicar el motiu de la correcció.' using errcode = 'P0001'; end if;
  if p_moment > interna.ara() + interval '1 minute' then raise exception 'No es pot registrar un marcatge futur.' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.alumnes where id = p_alumne) then raise exception 'Alumne inexistent.' using errcode = 'P0001'; end if;
  insert into public.fitxatges (alumne_id, tipus, moment, origen, creat_per, motiu, avis_id)
  values (p_alumne, p_tipus, p_moment, 'formador', v_f, btrim(p_motiu), p_avis)
  returning id into v_id;
  perform interna.valida_dia(p_alumne, interna.dia_madrid(p_moment));
  return v_id;
end $$;

create or replace function public.f_fitxatge_editar(p_id bigint, p_moment timestamptz, p_tipus text, p_motiu text)
returns void
language plpgsql volatile security definer set search_path = public, interna, pg_temp as $$
declare v_f uuid := interna.exigeix_formador(); v_old public.fitxatges%rowtype;
begin
  if p_tipus not in ('ENTRADA','SORTIDA') then raise exception 'Tipus no vàlid.' using errcode = 'P0001'; end if;
  if char_length(btrim(coalesce(p_motiu, ''))) < 3 then raise exception 'Cal indicar el motiu de la correcció.' using errcode = 'P0001'; end if;
  if p_moment > interna.ara() + interval '1 minute' then raise exception 'No es pot registrar un marcatge futur.' using errcode = 'P0001'; end if;
  select * into v_old from public.fitxatges where id = p_id and not anulat;
  if not found then raise exception 'Marcatge inexistent o anul·lat.' using errcode = 'P0001'; end if;
  update public.fitxatges set moment = p_moment, tipus = p_tipus, motiu = btrim(p_motiu),
         modificat_el = interna.ara(), modificat_per = v_f where id = p_id;
  perform interna.valida_dia(v_old.alumne_id, v_old.dia);
  perform interna.valida_dia(v_old.alumne_id, interna.dia_madrid(p_moment));
end $$;

create or replace function public.f_fitxatge_anular(p_id bigint, p_motiu text) returns void
language plpgsql volatile security definer set search_path = public, interna, pg_temp as $$
declare v_f uuid := interna.exigeix_formador(); v_old public.fitxatges%rowtype;
begin
  if char_length(btrim(coalesce(p_motiu, ''))) < 3 then raise exception 'Cal indicar el motiu de l''anul·lació.' using errcode = 'P0001'; end if;
  select * into v_old from public.fitxatges where id = p_id and not anulat;
  if not found then raise exception 'Marcatge inexistent o ja anul·lat.' using errcode = 'P0001'; end if;
  update public.fitxatges set anulat = true, anulat_el = interna.ara(), anulat_per = v_f, anulat_motiu = btrim(p_motiu)
   where id = p_id;
  perform interna.valida_dia(v_old.alumne_id, v_old.dia);
end $$;

-- 7.5 Avisos
create or replace function public.f_avis_revisar(p_id uuid, p_nota text default null) returns void
language plpgsql volatile security definer set search_path = public, interna, pg_temp as $$
declare v_f uuid := interna.exigeix_formador(); v_cfg public.config%rowtype; v_nota text := nullif(btrim(coalesce(p_nota, '')), '');
begin
  select * into v_cfg from public.config c where c.id = 1;
  if v_nota is not null and char_length(v_nota) > v_cfg.nota_max_caracters then
    raise exception 'La nota pot tenir com a màxim % caràcters.', v_cfg.nota_max_caracters using errcode = 'P0001';
  end if;
  update public.avisos set nota_formador = v_nota, estat = 'revisat', revisat_per = v_f, revisat_el = interna.ara()
   where id = p_id;
  if not found then raise exception 'Avís inexistent.' using errcode = 'P0001'; end if;
end $$;

-- 7.6 Consultes i informes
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

-- Com és un dia del calendari del curs (lectiu, festiu, horari especial…): per avisar a la pantalla Avui en dies no lectius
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

create or replace function public.f_sense_sortida(p_curs uuid default null)
returns table (alumne_id uuid, nom text, curs_id uuid, dia date, hora_entrada text, fitxatge_id bigint)
language plpgsql stable security definer set search_path = public, interna, pg_temp as $$
#variable_conflict use_column
begin
  perform interna.exigeix_formador();
  return query
  select a.id, a.nom, a.curs_id, f.dia, to_char(f.moment at time zone 'Europe/Madrid', 'HH24:MI'), f.id
  from public.fitxatges f join public.alumnes a on a.id = f.alumne_id
  where f.tipus = 'ENTRADA' and not f.anulat and f.dia < interna.dia_madrid(interna.ara())
    and (p_curs is null or a.curs_id = p_curs)
    and not exists (select 1 from public.fitxatges s
                    where s.alumne_id = f.alumne_id and s.dia = f.dia and not s.anulat
                      and s.tipus = 'SORTIDA' and s.moment > f.moment)
  order by f.dia desc, a.nom;
end $$;

-- Incidències de marcatge (DEC-130): sense sortida + avís d'oblit sense cap marca
create or replace function public.f_incidencies(p_curs uuid default null)
returns table (tipus text, alumne_id uuid, nom text, curs_id uuid, dia date, hora_entrada text,
               fitxatge_id bigint, avis_id uuid, avis_categoria text, avis_marca text, avis_hora text)
language plpgsql stable security definer set search_path = public, interna, pg_temp as $$
#variable_conflict use_column
declare v_avui date := interna.dia_madrid(interna.ara());
begin
  perform interna.exigeix_formador();
  return query
  select * from (
    select 'sense_sortida'::text as tipus, a.id as alumne_id, a.nom, a.curs_id, f.dia,
           to_char(f.moment at time zone 'Europe/Madrid', 'HH24:MI') as hora_entrada,
           f.id as fitxatge_id, null::uuid as avis_id, null::text as avis_categoria,
           null::text as avis_marca, null::text as avis_hora
    from public.fitxatges f join public.alumnes a on a.id = f.alumne_id
    where f.tipus = 'ENTRADA' and not f.anulat and f.dia < v_avui
      and (p_curs is null or a.curs_id = p_curs)
      and not exists (select 1 from public.fitxatges s
                      where s.alumne_id = f.alumne_id and s.dia = f.dia and not s.anulat
                        and s.tipus = 'SORTIDA' and s.moment > f.moment)
    union all
    select 'sense_marcatge', a.id, a.nom, a.curs_id, v.data, null::text, null::bigint,
           v.id, v.categoria, v.marca_indicada, to_char(v.hora_indicada, 'HH24:MI')
    from public.avisos v join public.alumnes a on a.id = v.alumne_id
    where v.estat = 'nou' and v.categoria = 'oblit_marcatge' and v.data < v_avui
      and (p_curs is null or a.curs_id = p_curs)
      and not exists (select 1 from public.fitxatges m
                      where m.alumne_id = v.alumne_id and m.dia = v.data and not m.anulat)
  ) x
  order by x.dia desc, x.nom, x.tipus;
end $$;

create or replace function public.f_resum_alumne(p_alumne uuid, p_des date default null, p_fins date default null)
returns jsonb
language plpgsql stable security definer set search_path = public, interna, pg_temp as $$
begin
  perform interna.exigeix_formador();
  return jsonb_build_object(
    'totals', interna.resum_totals(p_alumne, p_des, p_fins),
    'dies', interna.dies_json(p_alumne, p_des, p_fins));
end $$;

create or replace function public.f_resum_curs(p_curs uuid, p_des date default null, p_fins date default null)
returns table (alumne_id uuid, nom text, estat text, totals jsonb)
language plpgsql stable security definer set search_path = public, interna, pg_temp as $$
#variable_conflict use_column
begin
  perform interna.exigeix_formador();
  return query
  select a.id, a.nom, a.estat, interna.resum_totals(a.id, p_des, p_fins)
  from public.alumnes a where a.curs_id = p_curs order by a.nom;
end $$;

create or replace function public.f_codi_dia() returns text
language plpgsql volatile security definer set search_path = public, interna, extensions, pg_temp as $$
declare v_act boolean;
begin
  perform interna.exigeix_formador();
  select codi_dia_actiu into v_act from public.config where id = 1;
  if not v_act then return null; end if;
  return interna.codi_dia_avui();
end $$;

-- ---------------------------------------------------------------------
-- 8. Manteniment (pg_cron) · retenció desactivada per defecte
-- ---------------------------------------------------------------------
create or replace function interna.manteniment_diari() returns void
language plpgsql volatile security definer set search_path = public, interna, pg_temp as $$
declare v_cfg public.config%rowtype; v_lim date;
begin
  select * into v_cfg from public.config c where c.id = 1;
  delete from public.codi_dia where data < interna.dia_madrid(interna.ara()) - 30;
  if v_cfg.purga_activa then
    v_lim := (interna.dia_madrid(interna.ara()) - (v_cfg.retencio_mesos * interval '1 month'))::date;
    delete from public.fitxatges where dia < v_lim;
    delete from public.avisos where data < v_lim;
    delete from public.dispositiu_events where quan < v_lim;
    delete from public.auditoria where quan < v_lim;
    delete from public.alumnes a where a.estat = 'baixa' and coalesce(a.data_baixa, v_lim) < v_lim
      and not exists (select 1 from public.fitxatges f where f.alumne_id = a.id);
  end if;
end $$;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.unschedule(jobid) from cron.job where jobname = 'manteniment_diari';
    perform cron.schedule('manteniment_diari', '30 3 * * *', 'select interna.manteniment_diari()');
  else
    raise notice 'pg_cron no disponible: activa''l a Database > Extensions i torna a executar aquest bloc.';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 8a. El meu compte (13.Compte.sql) i paleta tancada del calendari (21.PaletaCalendari.sql)
-- ---------------------------------------------------------------------
create or replace function public.f_compte_desar(p_nom text) returns jsonb
language plpgsql volatile security definer set search_path = public, interna, pg_temp as $$
declare v_nom text := btrim(coalesce(p_nom, '')); v_f public.formadors%rowtype;
begin
  perform interna.exigeix_formador();
  if char_length(v_nom) < 2 or char_length(v_nom) > 80 then
    raise exception 'El nom ha de tenir entre 2 i 80 caràcters.' using errcode = 'P0001';
  end if;
  update public.formadors set nom = v_nom where user_id = auth.uid() returning * into v_f;
  return jsonb_build_object('id', v_f.id, 'nom', v_f.nom, 'email', v_f.email, 'rol', v_f.rol);
end $$;

revoke execute on function public.f_compte_desar(text) from public, anon;
grant execute on function public.f_compte_desar(text) to authenticated;

do $$
declare r record;
begin
  -- Es treuen les restriccions antigues de la columna color (el nom que els va posar Postgres pot variar)
  for r in
    select c.conrelid::regclass as t, c.conname
      from pg_constraint c
     where c.contype = 'c'
       and c.conrelid in ('public.periodes'::regclass, 'public.festius'::regclass, 'public.excepcions'::regclass)
       and pg_get_constraintdef(c.oid) ilike '%color%'
  loop
    execute format('alter table %s drop constraint %I', r.t, r.conname);
  end loop;
end $$;

update public.periodes set color = case color
    when 'ok' then 'menta' when 'av' then 'cian' when 'er' then 'indigo' when 'pe' then 'indigo' when 'in' then 'cel' when 'ne' then 'pissarra'
    else color end
 where color in ('ok','av','er','pe','in','ne');
update public.festius set color = case color
    when 'ok' then 'lavanda' when 'av' then 'roig' when 'er' then 'roig' when 'pe' then 'pruna' when 'in' then 'lavanda' when 'ne' then 'pruna'
    else color end
 where color in ('ok','av','er','pe','in','ne');
update public.excepcions set color = case color
    when 'ok' then 'groc' when 'av' then 'ambre' when 'er' then 'teula' when 'pe' then 'teula' when 'in' then 'groc' when 'ne' then 'ambre'
    else color end
 where color in ('ok','av','er','pe','in','ne');

-- Qualsevol altre valor que no sigui de la paleta de la categoria torna al color per defecte
update public.periodes   set color = null where color is not null and color not in ('menta','bosc','turquesa','cian','cel','mari','indigo','pissarra');
update public.festius    set color = null where color is not null and color not in ('roig','carmesi','lavanda','pruna');
update public.excepcions set color = null where color is not null and color not in ('groc','ambre','taronja','teula');

alter table public.periodes   add constraint periodes_color_paleta   check (color is null or color in ('menta','bosc','turquesa','cian','cel','mari','indigo','pissarra'));
alter table public.festius    add constraint festius_color_paleta    check (color is null or color in ('roig','carmesi','lavanda','pruna'));
alter table public.excepcions add constraint excepcions_color_paleta check (color is null or color in ('groc','ambre','taronja','teula'));

-- ---------------------------------------------------------------------
-- 8b. Generador d'informes (24.Informes.sql + 26.InformesC.sql, DEC-136 a DEC-153)
-- ---------------------------------------------------------------------
-- Retalla un array jsonb als primers n elements
create or replace function interna.talla_json(p_arr jsonb, p_n int) returns jsonb
language sql immutable as $$
  select case when jsonb_array_length(p_arr) <= p_n then p_arr
    else (select coalesce(jsonb_agg(t.e order by t.o), '[]'::jsonb)
          from jsonb_array_elements(p_arr) with ordinality t(e, o) where t.o <= p_n) end
$$;

-- ---------------------------------------------------------------------
-- Plantilles d'informe
-- ---------------------------------------------------------------------
create table if not exists public.informe_plantilles (
  id uuid primary key default gen_random_uuid(),
  formador_id uuid not null references public.formadors(id) on delete cascade,
  nom text not null check (char_length(btrim(nom)) between 2 and 60),
  entitat text not null check (entitat in ('alumnes','marcatges','incidencies','avisos','dispositius','cursos','formadors')),
  config jsonb not null check (octet_length(config::text) <= 4000),
  compartida boolean not null default false,
  creat_el timestamptz not null default now(),
  actualitzat_el timestamptz not null default now(),
  unique (formador_id, nom)
);
alter table public.informe_plantilles enable row level security;
drop policy if exists sel_plantilles on public.informe_plantilles;
create policy sel_plantilles on public.informe_plantilles for select to authenticated
  using (interna.es_formador()
         and (compartida or formador_id = (select f.id from public.formadors f where f.user_id = auth.uid())));
revoke all on public.informe_plantilles from anon, authenticated;
grant select on public.informe_plantilles to authenticated;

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

create or replace function public.f_informe_plantilla_esborrar(p_id uuid) returns void
language plpgsql volatile security definer set search_path = public, interna, pg_temp as $$
declare v_f uuid;
begin
  v_f := interna.exigeix_formador();
  delete from public.informe_plantilles p
   where p.id = p_id and (p.formador_id = v_f or interna.es_admin());
  if not found then
    raise exception 'Plantilla inexistent o que no és teva.' using errcode = 'P0001';
  end if;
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



-- ---------------------------------------------------------------------
-- Generador
-- Filtres (jsonb, tots opcionals):
--   cursos [uuid], sense_curs bool, alumnes [uuid], estat 'actiu'|'baixa',
--   des / fins 'YYYY-MM-DD', origen, tipus, incloure_anulats bool, actiu 'si'|'no', estat_disp, estat_avis, categoria
-- Entitats: alumnes, marcatges, incidencies, avisos, dispositius, cursos, formadors (només admin)
-- Resposta: {entitat, columnes[], files[{col: valor}], total, truncat, confidencial, des, fins, generat}
-- Màxim 5.000 files (truncat = true si n'hi havia més).
-- ---------------------------------------------------------------------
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
revoke execute on function public.f_informe_plantilla_esborrar(uuid) from public, anon;
revoke execute on function public.f_informe_plantilla_compartir(uuid, boolean) from public, anon;
revoke execute on function interna.talla_json(jsonb, int) from public, anon, authenticated;
grant execute on function public.f_informe(text, text[], jsonb) to authenticated;
grant execute on function public.f_informe_plantilla_desar(text, text, jsonb) to authenticated;
grant execute on function public.f_informe_plantilla_esborrar(uuid) to authenticated;
grant execute on function public.f_informe_plantilla_compartir(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------
-- 8c. Diagnòstic del sistema (25.Diagnostic.sql, DEC-143 a DEC-146)
-- ---------------------------------------------------------------------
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

-- ---------------------------------------------------------------------
-- 9. Seguretat: RLS + privilegis (deny by default)
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['config','formadors','cursos','periodes','festius','excepcions','alumnes','alumne_pin',
                           'dispositius','dispositiu_events','avisos','fitxatges','codi_dia','auditoria']
  loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- Lectura per a formadors actius. Cap política d'escriptura: tot s'escriu via RPC.
do $$
declare t text;
begin
  foreach t in array array['config','cursos','periodes','festius','excepcions','alumnes','dispositius',
                           'dispositiu_events','avisos','fitxatges','codi_dia']
  loop
    execute format('drop policy if exists sel_formador on public.%I', t);
    execute format('create policy sel_formador on public.%I for select to authenticated using (interna.es_formador())', t);
  end loop;
end $$;
drop policy if exists sel_formadors on public.formadors;
create policy sel_formadors on public.formadors for select to authenticated
  using (user_id = auth.uid() or interna.es_admin());
drop policy if exists sel_auditoria on public.auditoria;
create policy sel_auditoria on public.auditoria for select to authenticated using (interna.es_admin());
-- alumne_pin: sense cap política = inaccessible per a anon/authenticated

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
revoke all on schema interna from public, anon, authenticated;
revoke execute on all functions in schema interna from public, anon, authenticated;

alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

grant select on public.config, public.formadors, public.cursos, public.periodes, public.festius,
      public.excepcions, public.dispositiu_events, public.avisos, public.fitxatges, public.codi_dia,
      public.auditoria, public.informe_plantilles to authenticated;
-- Columnes explícites: el front ha de fer select amb llista de columnes (no "*")
grant select (id, curs_id, num, nom, alias_login, estat, sense_acces, data_inici, data_baixa, creat_el) on public.alumnes to authenticated;
grant select (id, alumne_id, info, estat, vinculat_el, ultim_us, desvinculat_el, desvinculat_motiu, desvinculat_per)
      on public.dispositius to authenticated;

grant usage on schema interna to authenticated;
grant execute on function interna.es_formador(), interna.es_admin() to authenticated;

do $$
declare r record;
begin
  for r in select p.oid::regprocedure as sig, p.proname
             from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'
  loop
    if r.proname = 'config_publica' or r.proname like 'alumne\_%' then
      execute format('grant execute on function %s to anon, authenticated', r.sig);
    elsif r.proname like 'f\_%' then
      execute format('grant execute on function %s to authenticated', r.sig);
    end if;
  end loop;
end $$;

-- Aquest fitxer ja inclou totes les migracions: queden anotades com a aplicades
select interna.anota_versio(m.clau, m.descripcio) from interna.migracions_esperades() m;

-- Fi de 02.Esquema.sql
