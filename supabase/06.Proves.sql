-- =====================================================================
-- CargoPratMarcatge · 06.Proves.sql  (opcional, per al fil 2)
-- Executa els casos de prova de 01.Regles.md contra 02.Esquema.sql.
-- Tot dins d'una transacció que acaba en ROLLBACK: no deixa dades.
-- Ús: psql -v ON_ERROR_STOP=1 -f 06.Proves.sql   (o enganxar al SQL Editor)
-- Cada prova imprimeix "OK <id>"; si una falla, l'script s'atura amb l'ID.
-- Només les proves de rol (SEC*) necessiten els rols anon/authenticated de Supabase.
-- =====================================================================
begin;

create function pg_temp.ara(p text) returns void language plpgsql as $$
begin
  execute format('create or replace function interna.ara() returns timestamptz language sql stable as $f$ select %L::timestamptz $f$', p);
end $$;

create function pg_temp.alumne(p_nom text, p_curs uuid, p_pin text default '4321') returns uuid language plpgsql as $$
declare v uuid;
begin
  insert into public.alumnes (curs_id, nom, alias_login) values (p_curs, p_nom, interna.normalitza(p_nom)) returning id into v;
  insert into public.alumne_pin (alumne_id, pin_hash) values (v, extensions.crypt(p_pin, extensions.gen_salt('bf', 6)));
  return v;
end $$;

create function pg_temp.marca(p_al uuid, p_tipus text, p_moment text) returns void language sql as $$
  insert into public.fitxatges (alumne_id, tipus, moment, origen, creat_per, motiu)
  select p_al, p_tipus, p_moment::timestamptz, 'formador', f.id, 'prova' from public.formadors f where f.rol = 'admin' limit 1
$$;

-- Dispositiu de prova: token de 64 caràcters
create function pg_temp.dev(p_n int) returns text language sql as $$ select repeat(p_n::text, 64) $$;
create function pg_temp.auth_m(p_n int) returns jsonb language sql as $$
  select jsonb_build_object('canal','mobil','token',(select token_porta from public.config where id=1),'dispositiu',pg_temp.dev(p_n))
$$;

-- ---------------------------------------------------------------------
-- Fixture: admin autenticat, curs, calendari
-- ---------------------------------------------------------------------
do $$
declare v_uid uuid; v_email text;
begin
  -- Correu de l'administrador: el del primer admin actiu de la base; si no n'hi ha (base nova), un de prova
  -- que només existeix dins la transacció (es reverteix al final). Així el repositori no porta cap correu real.
  v_email := (select email from public.formadors where rol = 'admin' and actiu order by creat_el, email limit 1);
  if v_email is null then
    v_email := 'admin.prova@exemple.invalid';
    insert into public.formadors (email, nom, rol) values (v_email, 'Admin de prova', 'admin');
  end if;
  perform set_config('cpm.admin_email', v_email, true);
  -- A Supabase real l'usuari pot existir ja: s'esborra DINS la transacció (es reverteix al final)
  delete from auth.users where email in (v_email, 'intrus@exemple.com');
  insert into auth.users (id, email) values (gen_random_uuid(), v_email) returning id into v_uid;
  perform set_config('request.jwt.claim.sub', v_uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
  assert (select user_id from public.formadors where email = v_email) = v_uid, 'enllaç auth->formador';
  begin
    insert into auth.users (id, email) values (gen_random_uuid(), 'intrus@exemple.com');
    raise exception 'FALLA: s''ha deixat registrar un correu no autoritzat';
  exception when raise_exception then
    assert sqlerrm like 'Correu no autoritzat%', sqlerrm;
  end;
  raise notice 'OK AUTH1 (llista tancada de formadors)';
end $$;

create temp table fx as select gen_random_uuid() as curs, gen_random_uuid() as buit, gen_random_uuid() as c2, gen_random_uuid() as c3;
grant all on fx to public;

do $$
declare c uuid := (select curs from fx);
begin
  perform public.f_curs_desar(c, 'SEFED 26-27', '2026/2027', '08:00', '14:00');
  perform public.f_curs_desar((select buit from fx), 'Curs buit', '2026/2027', '08:00', '14:00');
  perform public.f_curs_desar((select c2 from fx), 'Curs 18 dies', '2026/2027', '08:00', '14:00');
  perform public.f_curs_desar((select c3 from fx), 'Curs futur', '2026/2027', '08:00', '14:00');
  perform public.f_periode_desar(null, c, 'Curs regular', '2026-09-08', '2027-06-22');
end $$;

do $$
declare c uuid := (select curs from fx);
begin
  perform public.f_festiu_desar(array[c], '2026-09-11', 'Diada', 'festiu');
  perform public.f_festiu_desar(array[c], '2026-10-12', 'Festa de la Hispanitat', 'festiu');
  perform public.f_festiu_desar(array[c], '2026-12-07', 'Pont', 'no_lectiu');
  perform public.f_excepcio_desar(c, '2026-11-27', 'horari_especial', '09:00', '13:30', 'Visita tècnica');
  perform public.f_excepcio_desar(c, '2026-11-28', 'lectiu_extra');
  perform public.f_periode_desar(null, (select c2 from fx), 'Novembre', '2026-11-02', '2026-11-25');
  perform public.f_periode_desar(null, (select c3 from fx), 'Futur', '2027-01-01', '2027-03-01');
end $$;

-- ---------------------------------------------------------------------
-- C. Calendari
-- ---------------------------------------------------------------------
do $$
declare c uuid := (select curs from fx); r record;
begin
  select * into r from interna.calendari_dia(c, '2026-11-23');
  assert r.lectiu and r.tipus = 'lectiu' and r.hora_inici = '08:00' and r.hora_fi = '14:00' and r.minuts_esperats = 360, 'TC1';
  raise notice 'OK TC1';
  select * into r from interna.calendari_dia(c, '2026-11-21');
  assert not r.lectiu and r.tipus = 'cap_de_setmana', 'TC2'; raise notice 'OK TC2';
  select * into r from interna.calendari_dia(c, '2026-09-11');
  assert not r.lectiu and r.tipus = 'festiu' and r.minuts_esperats = 0, 'TC3'; raise notice 'OK TC3';
  select * into r from interna.calendari_dia(c, '2026-12-07');
  assert not r.lectiu and r.tipus = 'no_lectiu', 'TC4'; raise notice 'OK TC4';
  select * into r from interna.calendari_dia(c, '2026-11-27');
  assert r.lectiu and r.tipus = 'horari_especial' and r.hora_inici = '09:00' and r.minuts_esperats = 270, 'TC5'; raise notice 'OK TC5';
  select * into r from interna.calendari_dia(c, '2026-11-28');
  assert r.lectiu and r.tipus = 'lectiu_extra' and r.minuts_esperats = 360, 'TC6'; raise notice 'OK TC6';
  select * into r from interna.calendari_dia(c, '2026-09-07');
  assert not r.lectiu and r.tipus = 'fora_periode', 'TC7'; raise notice 'OK TC7';
  select * into r from interna.calendari_dia(c, '2027-06-23');
  assert not r.lectiu and r.tipus = 'fora_periode', 'TC8'; raise notice 'OK TC8';
end $$;

do $$
declare v_c uuid := gen_random_uuid(); r record;
begin
  perform public.f_curs_desar(v_c, 'Curs dl-dc', '2026/2027', '16:00', '20:00');
  perform public.f_periode_desar(null, v_c, 'Dl i Dc', '2026-09-08', '2027-06-22', array[1,3]::smallint[]);
  select * into r from interna.calendari_dia(v_c, '2026-11-24');   -- dimarts
  assert not r.lectiu, 'TC9 dimarts no lectiu';
  select * into r from interna.calendari_dia(v_c, '2026-11-25');   -- dimecres
  assert r.lectiu and r.hora_inici = '16:00', 'TC9 dimecres lectiu';
  raise notice 'OK TC9';
  begin
    perform public.f_periode_desar(null, v_c, 'Solapat', '2026-10-01', '2026-10-31', array[3]::smallint[]);
    raise exception 'FALLA TC10';
  exception when raise_exception then assert sqlerrm like 'El període se solapa%', 'TC10: ' || sqlerrm; end;
  perform public.f_periode_desar(null, v_c, 'No solapat (dies distints)', '2026-10-01', '2026-10-31', array[2]::smallint[]);
  raise notice 'OK TC10';
  -- Des de 14.CalendariAlumnes.sql: una excepció substitueix el festiu del mateix dia (tot o res)
  perform public.f_excepcio_desar((select curs from fx), '2026-10-12', 'lectiu_extra');
  assert not exists (select 1 from public.festius where curs_id = (select curs from fx) and data = '2026-10-12')
     and exists (select 1 from public.excepcions where curs_id = (select curs from fx) and data = '2026-10-12'), 'TC11 substitució';
  perform public.f_festiu_desar(array[(select curs from fx)], '2026-10-12', 'Festa de la Hispanitat', 'festiu');
  assert not exists (select 1 from public.excepcions where curs_id = (select curs from fx) and data = '2026-10-12'), 'TC11 substitució inversa';
  raise notice 'OK TC11';
  begin
    perform public.f_excepcio_desar((select curs from fx), '2026-11-30', 'horari_especial', '10:00', '10:00');
    raise exception 'FALLA TC12';
  exception when raise_exception then assert sqlerrm like 'Un horari especial%', 'TC12: ' || sqlerrm; end;
  raise notice 'OK TC12';
  select * into r from interna.calendari_dia((select buit from fx), '2026-11-23');
  assert not r.lectiu and r.tipus = 'sense_calendari', 'TC13'; raise notice 'OK TC13';
end $$;

-- ---------------------------------------------------------------------
-- A. Seqüència de marcatges
-- ---------------------------------------------------------------------
do $$
declare
  c uuid := (select curs from fx); a1 uuid; a2 uuid; a3 uuid; a4 uuid; a5 uuid; r jsonb; v_porta text;
begin
  select token_porta into v_porta from public.config where id = 1;
  a1 := pg_temp.alumne('Anna Puig', c);
  a2 := pg_temp.alumne('Bernat Roca', c);
  a3 := pg_temp.alumne('Carla Soler', c);
  a4 := pg_temp.alumne('Dídac Vila', c);
  a5 := pg_temp.alumne('Elna Baixa', c);

  perform pg_temp.ara('2026-11-23 08:00:00+01');
  r := public.alumne_vincular(v_porta, 'ANNA  puig', '9999', pg_temp.dev(1));
  assert r->>'codi' = 'CREDENCIALS', 'PIN incorrecte -> credencials: ' || r::text;
  r := public.alumne_vincular(v_porta, 'anna puig', '4321', pg_temp.dev(1), 'Pixel 8');
  assert (r->>'ok')::boolean and r->>'nom' = 'Anna Puig', 'vincular Anna: ' || r::text;
  r := public.alumne_vincular(v_porta, 'Bernat Roca', '4321', pg_temp.dev(2));  assert (r->>'ok')::boolean;
  r := public.alumne_vincular(v_porta, 'Carla Soler', '4321', pg_temp.dev(3));  assert (r->>'ok')::boolean;
  r := public.alumne_vincular(v_porta, 'Dídac Vila', '4321', pg_temp.dev(4));   assert (r->>'ok')::boolean;
  raise notice 'OK VINC1 (vinculació amb PIN, nom sense accents/majúscules)';
  r := public.alumne_vincular(v_porta, 'Anna Puig', '4321', pg_temp.dev(2));
  assert r->>'codi' = 'DISPOSITIU_EN_US', 'navegador ja vinculat a un altre alumne: ' || r::text;
  raise notice 'OK VINC2';

  -- TS1
  perform pg_temp.ara('2026-11-23 08:05:00+01');
  r := public.alumne_fitxar(pg_temp.auth_m(1) || '{"timestamp":"2020-01-01T00:00:00Z"}', 'ENTRADA');
  assert (r->>'ok')::boolean and r->>'hora' = '08:05', 'TS1 ' || r::text;
  assert (select moment from public.fitxatges where alumne_id = a1) = '2026-11-23 08:05:00+01'::timestamptz, 'TS13 el servidor fixa l''hora';
  raise notice 'OK TS1, TS13';
  -- TS5 antirebot
  perform pg_temp.ara('2026-11-23 08:05:20+01');
  r := public.alumne_fitxar(pg_temp.auth_m(1), 'SORTIDA');
  assert r->>'codi' = 'ANTIREBOT', 'TS5 ' || r::text; raise notice 'OK TS5';
  -- TS3
  perform pg_temp.ara('2026-11-23 09:00:00+01');
  r := public.alumne_fitxar(pg_temp.auth_m(1), 'ENTRADA');
  assert r->>'codi' = 'JA_DINS', 'TS3 ' || r::text; raise notice 'OK TS3';
  -- TS4
  perform pg_temp.ara('2026-11-23 11:00:00+01'); r := public.alumne_fitxar(pg_temp.auth_m(1), 'SORTIDA'); assert (r->>'ok')::boolean, 'TS4a';
  perform pg_temp.ara('2026-11-23 11:30:00+01'); r := public.alumne_fitxar(pg_temp.auth_m(1), 'ENTRADA'); assert (r->>'ok')::boolean, 'TS4b';
  perform pg_temp.ara('2026-11-23 14:00:00+01'); r := public.alumne_fitxar(pg_temp.auth_m(1), 'SORTIDA'); assert (r->>'ok')::boolean, 'TS4c';
  assert (select count(*) from public.fitxatges where alumne_id = a1) = 4, 'TS4 4 marques'; raise notice 'OK TS4';
  -- TS2
  perform pg_temp.ara('2026-11-23 09:00:00+01');
  r := public.alumne_fitxar(pg_temp.auth_m(2), 'SORTIDA');
  assert r->>'codi' = 'SENSE_ENTRADA', 'TS2 ' || r::text; raise notice 'OK TS2';
  -- TS9
  perform pg_temp.ara('2026-11-23 14:10:00+01');
  r := public.alumne_fitxar(pg_temp.auth_m(2), 'ENTRADA');
  assert r->>'codi' = 'ENTRADA_TARD', 'TS9 ' || r::text; raise notice 'OK TS9';
  -- TS14 (sense recorts: hora real)
  perform pg_temp.ara('2026-11-23 06:10:00+01');
  r := public.alumne_fitxar(pg_temp.auth_m(2), 'ENTRADA');
  assert (r->>'ok')::boolean and (select moment from public.fitxatges where alumne_id = a2) = '2026-11-23 06:10:00+01'::timestamptz, 'TS14 ' || r::text;
  raise notice 'OK TS14';
  -- TS6, TS7
  perform pg_temp.ara('2026-11-21 09:00:00+01');
  r := public.alumne_fitxar(pg_temp.auth_m(3), 'ENTRADA'); assert r->>'codi' = 'NO_LECTIU', 'TS6 ' || r::text; raise notice 'OK TS6';
  perform pg_temp.ara('2026-09-11 09:00:00+02');
  r := public.alumne_fitxar(pg_temp.auth_m(3), 'ENTRADA'); assert r->>'codi' = 'NO_LECTIU', 'TS7 ' || r::text; raise notice 'OK TS7';
  -- TS10: entrada sense sortida dimarts; dimecres es pot tornar a entrar
  perform pg_temp.ara('2026-11-24 08:00:00+01'); r := public.alumne_fitxar(pg_temp.auth_m(3), 'ENTRADA'); assert (r->>'ok')::boolean, 'TS10a';
  perform pg_temp.ara('2026-11-25 08:00:00+01'); r := public.alumne_fitxar(pg_temp.auth_m(3), 'ENTRADA'); assert (r->>'ok')::boolean, 'TS10b ' || r::text;
  r := public.alumne_estat(pg_temp.auth_m(3));
  assert r->'sense_sortida_dies' = '["2026-11-24"]'::jsonb, 'TS10 dia sense sortida: ' || r::text; raise notice 'OK TS10';
  -- TS11
  perform pg_temp.marca(a4, 'ENTRADA', '2026-11-24 08:00:00+01');
  perform pg_temp.ara('2026-11-25 09:00:00+01');
  r := public.alumne_fitxar(pg_temp.auth_m(4), 'SORTIDA'); assert r->>'codi' = 'SENSE_ENTRADA', 'TS11 ' || r::text; raise notice 'OK TS11';
  -- TS8 baixa
  update public.alumnes set estat = 'baixa', sense_acces = true where id = a5;
  r := public.alumne_vincular(v_porta, 'Elna Baixa', '4321', pg_temp.dev(5));
  assert r->>'codi' = 'BAIXA_SENSE_ACCES', 'TS8 ' || r::text;
  r := public.alumne_vincular(v_porta, 'Elna Baixa', '0001', pg_temp.dev(5));
  assert r->>'codi' = 'CREDENCIALS', 'TS8 PIN erroni no revela la baixa ' || r::text;
  update public.alumnes set estat = 'baixa', sense_acces = true where id = a4;
  r := public.alumne_fitxar(pg_temp.auth_m(4), 'ENTRADA'); assert r->>'codi' = 'BAIXA_SENSE_ACCES', 'TS8b ' || r::text; raise notice 'OK TS8';
  update public.alumnes set estat = 'actiu', sense_acces = false where id = a4;
  -- QR regenerat
  r := public.alumne_fitxar(jsonb_build_object('canal','mobil','token','caducat','dispositiu',pg_temp.dev(1)), 'ENTRADA');
  assert r->>'codi' = 'QR_CADUCAT', 'QR'; raise notice 'OK QR1';
end $$;

-- IMP1-7 (DEC-131): «Nom - número XXXXXXX» → PIN = 4 últimes xifres
do $$
declare r jsonb; c uuid := (select curs from fx);
begin
  r := public.f_alumnes_importar(c, E'Ona Prova Pin - número 38798779R\nLluc Prova-Pin - num: 12.345.678-Z\nMarta Només Nom\nJan Curt - número 12A\nAna Maria Prova - 00001234', date '2026-09-01');
  assert jsonb_array_length(r->'creats') = 4 and jsonb_array_length(r->'rebutjats') = 1, 'IMP1 ' || r::text;
  assert r->'creats'->0->>'pin' = '8779' and r->'creats'->0->>'pin_origen' = 'numero' and r->'creats'->0->>'nom' = 'Ona Prova Pin', 'IMP2 ' || r::text;
  assert r->'creats'->1->>'pin' = '5678' and r->'creats'->1->>'nom' = 'Lluc Prova-Pin', 'IMP3 guió dins del nom i lletres ignorades ' || r::text;
  assert r->'creats'->2->>'pin_origen' = 'aleatori' and (r->'creats'->2->>'pin') ~ '^\d{4}$' and r->'creats'->2->>'nom' = 'Marta Només Nom', 'IMP4 només nom ' || r::text;
  assert r->'rebutjats'->0->>'nom' = 'Jan Curt - número 12A', 'IMP5 menys de 4 xifres ' || r::text;
  assert r->'creats'->3->>'pin' = '1234', 'IMP6 zeros inicials ' || r::text;
  -- l'alumne entra amb el PIN derivat (hash) i el número no es desa enlloc
  assert exists (select 1 from public.alumne_pin p where p.alumne_id = (r->'creats'->0->>'id')::uuid and p.pin_hash = extensions.crypt('8779', p.pin_hash)), 'IMP7 hash';
  assert not exists (select 1 from public.alumnes where nom ~ '\d'), 'IMP7 cap nom amb números';
  -- duplicats: ignora la part del número
  assert jsonb_array_length(public.f_alumnes_duplicats(E'Ona Prova Pin - número 11112222')) = 1, 'IMP7 duplicats per nom';
  raise notice 'OK IMP1-7';
end $$;

-- TS12: la importació NO rebutja homònims (16.AlumnesIndependents.sql)
do $$
declare r jsonb;
begin
  r := public.f_alumnes_importar((select curs from fx), E'Eva Martí\nEva  MARTI\n\nPau Gil', date '2026-09-01');
  assert jsonb_array_length(r->'creats') = 3 and jsonb_array_length(r->'rebutjats') = 0, 'TS12 ' || r::text;
  assert (r->'creats'->0->>'pin') ~ '^\d{4}$', 'PIN de 4 xifres';
  assert not exists (select 1 from public.alumne_pin where pin_hash ~ '^\d{4}$'), 'PIN no es guarda en clar';
  assert not exists (select 1 from public.alumne_pin where pin_xifrat is not null and encode(pin_xifrat, 'escape') ~ '^\d{4}$'), 'PIN xifrat';
  raise notice 'OK TS12';
end $$;

-- TS13-TS18: homònims, PIN consultable, alumne sense curs, primer dia lectiu
do $$
declare
  c uuid := (select curs from fx); r jsonb; a1 uuid; a2 uuid; p jsonb; n1 int; n2 int; t text; v_pin text;
begin
  r := public.f_alumnes_importar(c, E'Nom Repetit\nNom Repetit', date '2026-09-08');
  assert jsonb_array_length(r->'creats') = 2 and jsonb_array_length(r->'rebutjats') = 0, 'TS13 ' || r::text;
  a1 := (r->'creats'->0->>'id')::uuid; a2 := (r->'creats'->1->>'id')::uuid;
  n1 := (r->'creats'->0->>'num')::int; n2 := (r->'creats'->1->>'num')::int;
  assert n1 <> n2, 'TS13 números distints';
  assert (r->'creats'->0->>'pin') <> (r->'creats'->1->>'pin'), 'TS13 PIN distints entre homònims';

  assert (public.f_alumne_pin_veure(a1)->>'pin') = r->'creats'->0->>'pin', 'TS14 veure';
  assert exists (select 1 from public.auditoria where accio = 'PIN_VEURE' and fila_id = a1::text), 'TS14 auditoria';

  p := interna.verifica_pin('nom repetit', r->'creats'->1->>'pin');
  assert (p->>'ok')::boolean and (p->>'alumne')::uuid = a2, 'TS15 per nom ' || p::text;
  p := interna.verifica_pin(n1::text, r->'creats'->0->>'pin');
  assert (p->>'ok')::boolean and (p->>'alumne')::uuid = a1, 'TS15 per número ' || p::text;

  begin perform public.f_alumne_pin_assignar(a1, r->'creats'->1->>'pin'); raise exception 'FALLA TS16';
  exception when raise_exception then assert sqlerrm like 'Un altre alumne actiu%', 'TS16 ' || sqlerrm; end;
  begin perform public.f_alumne_pin_assignar(a1, '12'); raise exception 'FALLA TS16b';
  exception when raise_exception then assert sqlerrm like 'El PIN ha de tenir%', 'TS16b ' || sqlerrm; end;
  perform public.f_alumne_pin_assignar(a1, '7391');
  assert (public.f_alumne_pin_veure(a1)->>'pin') = '7391', 'TS16 assignat';
  assert (interna.verifica_pin('Nom Repetit', '7391')->>'alumne')::uuid = a1, 'TS16 entra amb el PIN nou';

  t := public.f_alumne_pin_reset(a2);
  assert t ~ '^\d{4}$' and (public.f_alumne_pin_veure(a2)->>'pin') = t, 'TS16 reset aleatori';

  -- PIN erroni: compta per als dos homònims
  p := interna.verifica_pin('Nom Repetit', '0000');
  assert p->>'codi' = 'CREDENCIALS' and (select count(*) from public.alumne_pin where alumne_id in (a1, a2) and fallits = 1) = 2, 'TS16 intents';

  -- Mateix PIN a dos homònims (forçat): ambigu per nom, correcte per número
  perform interna.pin_desa(a1, '5555'); perform interna.pin_desa(a2, '5555');
  p := interna.verifica_pin('Nom Repetit', '5555');
  assert p->>'codi' = 'AMBIGU', 'TS17 ambigu ' || p::text;
  p := interna.verifica_pin(n2::text, '5555');
  assert (p->>'ok')::boolean and (p->>'alumne')::uuid = a2, 'TS17 per número ' || p::text;

  -- Avís de duplicats (no bloqueja)
  r := public.f_alumnes_duplicats(E'Nom Repetit\nAlgú Nou\nPau Nou\npau  nou');
  assert jsonb_array_length(r) = 2, 'TS18 duplicats ' || r::text;
  assert jsonb_array_length(r->0->'existents') = 2 and (r->1->>'repetit_llista')::boolean, 'TS18 detall ' || r::text;
  assert exists (select 1 from jsonb_array_elements(r->0->'existents') e where e->>'estat' = 'actiu' and e->>'curs' = 'SEFED 26-27'), 'TS18 curs i estat';

  -- Alumne sense curs: es crea, no es pot marcar
  r := public.f_alumnes_importar(null, 'Sense Curs Prova', null);
  assert jsonb_array_length(r->'creats') = 1, 'TS19 ' || r::text;
  v_pin := r->'creats'->0->>'pin';
  assert (select curs_id from public.alumnes where id = (r->'creats'->0->>'id')::uuid) is null, 'TS19 sense curs';
  begin perform public.f_alumnes_importar(c, 'Sense Data', null); raise exception 'FALLA TS19b';
  exception when raise_exception then assert sqlerrm like 'Cal indicar la data d''inici%', 'TS19b ' || sqlerrm; end;
  perform pg_temp.ara('2026-11-23 10:00:00+01');
  p := public.alumne_fitxar(jsonb_build_object('canal', 'pc', 'token', (select token_pc from public.config where id = 1),
                                               'alias', 'Sense Curs Prova', 'pin', v_pin), 'ENTRADA');
  assert p->>'codi' = 'SENSE_CURS', 'TS19 marcar sense curs ' || p::text;

  -- Primer dia lectiu proposat
  perform pg_temp.ara('2026-07-01 10:00:00+02');
  assert public.f_primer_dia_lectiu(c) = date '2026-09-08', 'TS20 curs futur';
  perform pg_temp.ara('2026-11-29 10:00:00+01');   -- diumenge (el 28 és lectiu extra a la fixture)
  assert public.f_primer_dia_lectiu(c) = date '2026-11-30', 'TS20 des d''un diumenge';
  perform pg_temp.ara('2026-11-28 10:00:00+01');
  assert public.f_primer_dia_lectiu(c) = date '2026-11-28', 'TS20 dia lectiu extra';
  perform pg_temp.ara('2026-11-23 10:00:00+01');
  assert public.f_primer_dia_lectiu(c) = date '2026-11-23', 'TS20 avui inclòs';
  assert public.f_primer_dia_lectiu((select buit from fx)) is null, 'TS20 curs sense períodes';
  raise notice 'OK TS13-TS20';
end $$;

-- TS21-TS24: baixa amb accés (consulta i avisos, no marca), baixa sense accés i eliminació
do $$
declare
  c uuid := (select curs from fx); v_porta text; r jsonb; a uuid; b uuid; p jsonb; v_pin text; n int;
begin
  select token_porta into v_porta from public.config where id = 1;
  perform pg_temp.ara('2026-11-23 10:00:00+01');
  a := pg_temp.alumne('Berta Baixa Oberta', c);
  update public.alumnes set data_inici = '2026-09-08' where id = a;
  perform public.f_alumne_desar(a, 'Berta Baixa Oberta', c, date '2026-09-08', date '2026-11-20', 'baixa', false);
  -- Amb accés: vincula, veu l'estat, no pot marcar, sí pot consultar historial i enviar avís
  r := public.alumne_vincular(v_porta, 'Berta Baixa Oberta', '4321', pg_temp.dev(7));
  assert (r->>'ok')::boolean, 'TS21 vincular ' || r::text;
  r := public.alumne_estat(pg_temp.auth_m(7));
  assert (r->>'ok')::boolean and (r->'alumne'->>'baixa')::boolean and not (r->'avui'->>'lectiu')::boolean, 'TS21 estat ' || r::text;
  r := public.alumne_fitxar(pg_temp.auth_m(7), 'ENTRADA');
  assert r->>'codi' = 'BAIXA', 'TS21 no marca ' || r::text;
  r := public.alumne_historial(pg_temp.auth_m(7), '2026-11-01', '2026-11-20');
  assert (r->>'ok')::boolean, 'TS21 historial ' || r::text;
  r := public.alumne_avis_crear(pg_temp.auth_m(7), '2026-11-20', 'altres', 'Incidència de prova');
  assert (r->>'ok')::boolean, 'TS21 avís ' || r::text;
  -- Marcada «sense accés»: missatge clar, per mòbil i per PC
  perform public.f_alumne_desar(a, 'Berta Baixa Oberta', c, date '2026-09-08', date '2026-11-20', 'baixa', true);
  r := public.alumne_estat(pg_temp.auth_m(7));
  assert r->>'codi' = 'BAIXA_SENSE_ACCES' and r->>'missatge' like 'Usuari de baixa%', 'TS22 mòbil ' || r::text;
  r := public.alumne_estat(jsonb_build_object('canal', 'pc', 'token', (select token_pc from public.config where id = 1), 'alias', 'Berta Baixa Oberta', 'pin', '4321'));
  assert r->>'codi' = 'BAIXA_SENSE_ACCES', 'TS22 PC ' || r::text;
  -- Reactivar l'alumne esborra la marca «sense accés»
  perform public.f_alumne_desar(a, 'Berta Baixa Oberta', c, date '2026-09-08', null, 'actiu', true);
  assert (select sense_acces from public.alumnes where id = a) = false, 'TS22 reactivar neteja sense_acces';
  -- Eliminar: només de baixa i només admin
  begin perform public.f_alumne_esborrar(a); raise exception 'FALLA TS23';
  exception when raise_exception then assert sqlerrm like 'Només es poden eliminar alumnes de baixa%', 'TS23 ' || sqlerrm; end;
  perform public.f_alumne_desar(a, 'Berta Baixa Oberta', c, date '2026-09-08', date '2026-11-20', 'baixa', false);
  perform pg_temp.marca(a, 'ENTRADA', '2026-11-18 08:00:00+01');
  perform pg_temp.marca(a, 'SORTIDA', '2026-11-18 14:00:00+01');
  r := public.f_alumne_esborrar(a);
  assert (r->>'fitxatges')::int = 2 and r->>'nom' = 'Berta Baixa Oberta', 'TS23 ' || r::text;
  assert not exists (select 1 from public.alumnes where id = a)
     and not exists (select 1 from public.fitxatges where alumne_id = a)
     and not exists (select 1 from public.alumne_pin where alumne_id = a)
     and not exists (select 1 from public.dispositius where alumne_id = a)
     and not exists (select 1 from public.avisos where alumne_id = a), 'TS23 tot esborrat';
  begin perform public.f_alumne_esborrar(a); raise exception 'FALLA TS23b';
  exception when raise_exception then assert sqlerrm = 'Alumne inexistent.', 'TS23b ' || sqlerrm; end;
  raise notice 'OK TS21-TS23';
end $$;

-- ---------------------------------------------------------------------
-- Bloqueig de PIN, dispositius i canal PC
-- ---------------------------------------------------------------------
do $$
declare c uuid := (select curs from fx); v_porta text; r jsonb; i int; v_pc text; a uuid;
begin
  select token_porta, token_pc into v_porta, v_pc from public.config where id = 1;
  a := pg_temp.alumne('Fina Bloc', c);
  perform pg_temp.ara('2026-11-23 10:00:00+01');
  for i in 1..5 loop
    r := public.alumne_vincular(v_porta, 'Fina Bloc', '0000', pg_temp.dev(6));
    assert r->>'codi' = 'CREDENCIALS', 'intent ' || i;
  end loop;
  r := public.alumne_vincular(v_porta, 'Fina Bloc', '4321', pg_temp.dev(6));
  assert r->>'codi' = 'BLOQUEJAT', 'PIN1 bloqueig persistit: ' || r::text;
  perform pg_temp.ara('2026-11-23 10:16:00+01');
  r := public.alumne_vincular(v_porta, 'Fina Bloc', '4321', pg_temp.dev(6));
  assert (r->>'ok')::boolean, 'PIN1 desbloqueig als 15 min: ' || r::text;
  raise notice 'OK PIN1';

  -- 3r dispositiu substitueix el menys usat; hi ha esdeveniments
  perform pg_temp.ara('2026-11-23 10:20:00+01');
  r := public.alumne_vincular(v_porta, 'Fina Bloc', '4321', pg_temp.dev(7)); assert (r->>'ok')::boolean;
  perform pg_temp.ara('2026-11-23 10:25:00+01');
  r := public.alumne_vincular(v_porta, 'Fina Bloc', '4321', pg_temp.dev(8)); assert (r->>'ok')::boolean;
  assert (select count(*) from public.dispositius where alumne_id = a and estat = 'actiu') = 2, 'DISP1 màxim 2';
  assert exists (select 1 from public.dispositiu_events where alumne_id = a and event = 'substituit'), 'DISP1 esdeveniment';
  r := public.alumne_estat(pg_temp.auth_m(6));
  assert r->>'codi' = 'NO_VINCULAT', 'DISP1 el primer ja no val'; raise notice 'OK DISP1';

  -- Desvincular (només admin per defecte)
  perform public.f_dispositiu_desvincular((select id from public.dispositius where alumne_id = a and estat = 'actiu' limit 1), 'prova');
  assert (select count(*) from public.dispositius where alumne_id = a and estat = 'actiu') = 1, 'DISP2'; raise notice 'OK DISP2';

  -- Canal PC
  perform pg_temp.ara('2026-11-23 10:30:00+01');
  r := public.alumne_estat(jsonb_build_object('canal','pc','token',v_pc,'alias','fina bloc','pin','4321'));
  assert (r->>'ok')::boolean and r->'alumne'->>'nom' = 'Fina Bloc', 'PC1 ' || r::text;
  r := public.alumne_fitxar(jsonb_build_object('canal','pc','token',v_pc,'alias','fina bloc','pin','4321'), 'ENTRADA');
  assert (r->>'ok')::boolean and (select origen from public.fitxatges where alumne_id = a) = 'pc_aula', 'PC2 ' || r::text;
  r := public.alumne_estat(jsonb_build_object('canal','pc','token',v_porta,'alias','fina bloc','pin','4321'));
  assert r->>'codi' = 'QR_CADUCAT', 'PC3 el token de mòbil no val al PC'; raise notice 'OK PC1-3';
end $$;

-- ---------------------------------------------------------------------
-- Codi del dia i mode xarxa
-- ---------------------------------------------------------------------
do $$
declare c uuid := (select curs from fx); v_porta text; r jsonb; a uuid; v_codi text;
begin
  select token_porta into v_porta from public.config where id = 1;
  a := pg_temp.alumne('Gina Codi', c);
  perform pg_temp.ara('2026-11-26 08:00:00+01');
  r := public.alumne_vincular(v_porta, 'Gina Codi', '4321', pg_temp.dev(9)); assert (r->>'ok')::boolean;
  perform public.f_config_desar('{"codi_dia_actiu": true}'::jsonb);
  r := public.alumne_fitxar(pg_temp.auth_m(9), 'ENTRADA', '0000x');
  assert r->>'codi' = 'CODI_DIA', 'CODI1 ' || r::text;
  v_codi := public.f_codi_dia();
  r := public.alumne_fitxar(pg_temp.auth_m(9), 'ENTRADA', v_codi);
  assert (r->>'ok')::boolean, 'CODI2 ' || r::text; raise notice 'OK CODI1-2';
  perform public.f_config_desar('{"codi_dia_actiu": false}'::jsonb);

  -- A la base real la configuració ja pot tenir xarxes del centre: es neteja (dins la transacció) perquè la prova no en depengui
  perform public.f_config_desar('{"mode_xarxa": "marcar", "xarxes_centre": []}'::jsonb);
  begin
    perform public.f_config_desar('{"mode_xarxa": "bloquejar"}'::jsonb);
    raise exception 'FALLA XARXA1';
  exception when raise_exception then assert sqlerrm like 'Per bloquejar%', 'XARXA1 ' || sqlerrm; end;
  perform public.f_config_desar('{"mode_xarxa": "bloquejar", "xarxes_centre": ["203.0.113.0/24"]}'::jsonb);
  perform pg_temp.ara('2026-11-26 08:01:00+01');
  r := public.alumne_fitxar(pg_temp.auth_m(9), 'SORTIDA');
  assert r->>'codi' = 'FORA_XARXA', 'XARXA2 sense IP coneguda -> bloquejat: ' || r::text;
  perform set_config('request.headers', '{"x-forwarded-for":"203.0.113.9, 10.0.0.1"}', true);
  r := public.alumne_fitxar(pg_temp.auth_m(9), 'SORTIDA');
  assert (r->>'ok')::boolean and (r->>'a_la_xarxa')::boolean, 'XARXA3 ' || r::text;
  perform set_config('request.headers', '{"cf-connecting-ip":"198.51.100.7"}', true);
  perform public.f_config_desar('{"mode_xarxa": "marcar"}'::jsonb);
  perform pg_temp.ara('2026-11-26 08:02:00+01');
  r := public.alumne_fitxar(pg_temp.auth_m(9), 'ENTRADA');
  assert (r->>'ok')::boolean and (r->>'a_la_xarxa')::boolean = false, 'XARXA4 mode marcar registra fals: ' || r::text;
  assert not exists (select 1 from information_schema.columns where table_name = 'fitxatges' and column_name ~ '(^|_)(ip|inet|adreca)(_|$)'), 'XARXA5 cap columna IP';
  perform set_config('request.headers', '', true);
  raise notice 'OK XARXA1-5';
end $$;

-- ---------------------------------------------------------------------
-- B. Cómput d'hores (dies passats; "ara" = 30/11 12:00)
-- ---------------------------------------------------------------------
do $$
declare
  c uuid := (select curs from fx); a uuid := pg_temp.alumne('Hora Prova', c); r record; t jsonb;
begin
  perform pg_temp.ara('2026-11-30 12:00:00+01');
  perform pg_temp.marca(a,'ENTRADA','2026-11-02 08:00+01'); perform pg_temp.marca(a,'SORTIDA','2026-11-02 14:00+01');
  perform pg_temp.marca(a,'ENTRADA','2026-11-03 08:30+01'); perform pg_temp.marca(a,'SORTIDA','2026-11-03 13:30+01');
  perform pg_temp.marca(a,'ENTRADA','2026-11-04 07:30+01'); perform pg_temp.marca(a,'SORTIDA','2026-11-04 14:30+01');
  perform pg_temp.marca(a,'ENTRADA','2026-11-05 08:00+01'); perform pg_temp.marca(a,'SORTIDA','2026-11-05 12:00+01');
  perform pg_temp.marca(a,'ENTRADA','2026-11-05 13:00+01'); perform pg_temp.marca(a,'SORTIDA','2026-11-05 14:00+01');
  perform pg_temp.marca(a,'ENTRADA','2026-11-09 08:00+01');
  perform pg_temp.marca(a,'ENTRADA','2026-11-10 13:00+01'); perform pg_temp.marca(a,'SORTIDA','2026-11-10 15:00+01');
  perform pg_temp.marca(a,'ENTRADA','2026-11-27 09:00+01'); perform pg_temp.marca(a,'SORTIDA','2026-11-27 13:30+01');
  perform pg_temp.marca(a,'ENTRADA','2026-10-12 09:00+02'); perform pg_temp.marca(a,'SORTIDA','2026-10-12 11:00+02');

  select * into r from interna.resum_dies(a,'2026-11-02','2026-11-02');
  assert r.minuts_ordinaris = 360 and r.minuts_ampliats = 0 and r.saldo_minuts = 0, 'TH1'; raise notice 'OK TH1';
  select * into r from interna.resum_dies(a,'2026-11-03','2026-11-03');
  assert r.minuts_ordinaris = 300 and r.saldo_minuts = -60, 'TH2'; raise notice 'OK TH2';
  select * into r from interna.resum_dies(a,'2026-11-04','2026-11-04');
  assert r.minuts_ordinaris = 360 and r.minuts_ampliats = 60 and r.saldo_minuts = 0, 'TH3'; raise notice 'OK TH3 (ampliades no compensen)';
  select * into r from interna.resum_dies(a,'2026-11-05','2026-11-05');
  assert r.minuts_ordinaris = 300 and r.saldo_minuts = -60, 'TH4'; raise notice 'OK TH4';
  select * into r from interna.resum_dies(a,'2026-11-06','2026-11-06');
  assert r.minuts_ordinaris = 0 and r.saldo_minuts = -360 and not r.assistit, 'TH5'; raise notice 'OK TH5';
  select * into r from interna.resum_dies(a,'2026-11-09','2026-11-09');
  assert r.minuts_ordinaris = 0 and r.saldo_minuts = -360 and r.assistit and r.sense_sortida, 'TH6'; raise notice 'OK TH6';
  select * into r from interna.resum_dies(a,'2026-11-10','2026-11-10');
  assert r.minuts_ordinaris = 60 and r.minuts_ampliats = 60 and r.saldo_minuts = -300, 'TH8'; raise notice 'OK TH8';
  select * into r from interna.resum_dies(a,'2026-11-27','2026-11-27');
  assert r.minuts_ordinaris = 270 and r.minuts_esperats = 270 and r.saldo_minuts = 0, 'TH9'; raise notice 'OK TH9';
  select * into r from interna.resum_dies(a,'2026-10-12','2026-10-12');
  assert not r.lectiu and r.minuts_ordinaris = 0 and r.minuts_ampliats = 120 and not r.assistit and r.saldo_minuts is null, 'TH10';
  raise notice 'OK TH10';
  t := interna.resum_totals(a, '2026-11-02', '2026-11-10');
  assert (t->>'dies_sense_sortida')::int = 1 and (t->>'minuts_ampliats')::int = 120, 'totals: ' || t::text;
end $$;

do $$
declare c uuid := (select curs from fx); a uuid := pg_temp.alumne('Marca Mitjanit', c); r record;
begin
  perform pg_temp.ara('2026-11-30 12:00:00+01');
  -- 2026-11-24T23:30Z = 00:30 del dimecres 25/11 a Madrid
  perform pg_temp.marca(a, 'ENTRADA', '2026-11-24T23:30:00Z');
  assert (select dia from public.fitxatges where alumne_id = a) = '2026-11-25', 'TH11';
  raise notice 'OK TH11 (dia = dia natural de Madrid, no UTC)';
end $$;

do $$
declare a uuid := pg_temp.alumne('Hora Avui', (select curs from fx)); r record; t jsonb;
begin
  perform pg_temp.ara('2026-11-30 11:00:00+01');
  perform pg_temp.marca(a, 'ENTRADA', '2026-11-30 09:00+01');
  select * into r from interna.resum_dies(a, '2026-11-30', '2026-11-30');
  assert r.en_curs and not r.tancat and r.minuts_ordinaris = 120 and r.saldo_minuts is null and not r.sense_sortida, 'TH7';
  t := interna.resum_totals(a, '2026-11-30', '2026-11-30');
  assert (t->>'dies_lectius')::int = 0, 'TH7 avui obert no suma esperat';
  perform pg_temp.ara('2026-11-30 14:30:00+01');
  select * into r from interna.resum_dies(a, '2026-11-30', '2026-11-30');
  assert r.tancat and r.minuts_ordinaris = 300 and r.en_curs, 'TH7b jornada acabada, encara en curs';
  perform pg_temp.ara('2026-12-01 09:00:00+01');
  select * into r from interna.resum_dies(a, '2026-11-30', '2026-11-30');
  assert r.sense_sortida and r.minuts_ordinaris = 0 and r.assistit, 'TH7c endemà: sense sortida, 0 minuts';
  raise notice 'OK TH7';
end $$;

do $$
declare c2 uuid := (select c2 from fx); a uuid := pg_temp.alumne('Assist Prova', c2); d date; t jsonb; i int := 0; r jsonb;
begin
  perform pg_temp.ara('2026-11-26 12:00:00+01');
  for d in select g::date from generate_series('2026-11-02'::date, '2026-11-25'::date, '1 day') g where extract(isodow from g) < 6 loop
    i := i + 1;
    if i <= 15 then
      perform pg_temp.marca(a,'ENTRADA',(d::text || ' 08:00+01')); perform pg_temp.marca(a,'SORTIDA',(d::text || ' 14:00+01'));
    end if;
  end loop;
end $$;

do $$
declare c2 uuid := (select c2 from fx); a uuid := (select id from public.alumnes where nom = 'Assist Prova'); t jsonb;
begin
  perform pg_temp.ara('2026-11-26 12:00:00+01');
  t := interna.resum_totals(a);
  assert (t->>'dies_lectius')::int = 18 and (t->>'dies_assistits')::int = 15 and (t->>'faltes')::int = 3
     and (t->>'pct_assistencia')::int = 83, 'TH12 ' || t::text;
  -- Aviso en un dels dies de falta: es mostra a part, no canvia res més
  insert into public.avisos (alumne_id, data, categoria) values (a, '2026-11-23', 'absencia_justificada');
  t := interna.resum_totals(a);
  assert (t->>'faltes')::int = 3 and (t->>'faltes_avisades')::int = 1 and (t->>'faltes_sense_avis')::int = 2
     and (t->>'minuts_esperats')::int = 18*360, 'D3 avís només s''anota: ' || t::text;
  raise notice 'OK TH12, D3';
  t := interna.resum_totals(pg_temp.alumne('Futur Prova', (select c3 from fx)));
  assert (t->>'pct_assistencia')::int = 100 and (t->>'dies_lectius')::int = 0, 'TH13 ' || t::text; raise notice 'OK TH13';
end $$;

-- ---------------------------------------------------------------------
-- Correccions del formador (D-1..D-4) i avisos
-- ---------------------------------------------------------------------
do $$
declare a uuid := (select id from public.alumnes where nom = 'Hora Prova'); v_id bigint; r record; v_av uuid;
begin
  perform pg_temp.ara('2026-11-30 12:00:00+01');
  begin
    perform public.f_fitxatge_crear(a, 'SORTIDA', '2026-11-06 12:00+01', 'prova');
    raise exception 'FALLA TH14';
  exception when raise_exception then assert sqlerrm like '%ha de ser una entrada%', 'TH14 ' || sqlerrm; end;
  raise notice 'OK TH14';
  -- Tancar el "sense sortida" del 09/11
  v_id := public.f_fitxatge_crear(a, 'SORTIDA', '2026-11-09 14:00+01', 'Oblit de sortida confirmat');
  select * into r from interna.resum_dies(a, '2026-11-09', '2026-11-09');
  assert r.minuts_ordinaris = 360 and not r.sense_sortida and r.saldo_minuts = 0, 'D-4 correcció';
  assert (select count(*) from public.fitxatges where id = v_id and origen = 'formador' and creat_per is not null) = 1, 'origen formador';
  assert exists (select 1 from public.auditoria where taula = 'fitxatges' and accio = 'INSERT' and usuari_email = current_setting('cpm.admin_email')), 'auditoria';
  begin
    perform public.f_fitxatge_crear(a, 'SORTIDA', '2026-11-09 15:00+01', 'x');
    raise exception 'FALLA alternança';
  exception when raise_exception then assert sqlerrm like '%alternar%' or sqlerrm like 'Cal indicar%', 'alternança ' || sqlerrm; end;
  perform public.f_fitxatge_anular(v_id, 'Error de càrrega');
  select * into r from interna.resum_dies(a, '2026-11-09', '2026-11-09');
  assert r.sense_sortida, 'anul·lar torna a deixar sense sortida';
  assert (select anulat from public.fitxatges where id = v_id), 'anulació lògica (no s''esborra)';
  raise notice 'OK D-4, auditoria';

  -- Avisos
  declare v_porta text; rr jsonb; b uuid;
  begin
    select token_porta into v_porta from public.config where id = 1;
    b := (select id from public.alumnes where nom = 'Carla Soler');
    perform pg_temp.ara('2026-11-26 09:00:00+01');
    rr := public.alumne_avis_crear(pg_temp.auth_m(3), '2026-11-24', 'oblit_marcatge', 'Vaig oblidar marcar la sortida', 'SORTIDA', '14:00');
    assert (rr->>'ok')::boolean, 'AV1 ' || rr::text; v_av := (rr->>'id')::uuid;
    rr := public.alumne_avis_crear(pg_temp.auth_m(3), '2026-11-24', 'altres', repeat('x', 121));
    assert rr->>'codi' = 'COMENTARI', 'AV2 ' || rr::text;
    rr := public.alumne_avis_crear(pg_temp.auth_m(3), '2026-11-24', 'malaltia', 'x');
    assert rr->>'codi' = 'CATEGORIA', 'AV3 categories tancades ' || rr::text;
    rr := public.alumne_avis_crear(pg_temp.auth_m(3), '2026-10-01', 'altres', 'x');
    assert rr->>'codi' = 'DATA', 'AV4 data fora de rang ' || rr::text;
    perform public.f_avis_revisar(v_av, 'Corregit. Gràcies.');
    rr := public.alumne_avisos(pg_temp.auth_m(3));
    assert rr->'avisos'->0->>'nota_formador' = 'Corregit. Gràcies.' and rr->'avisos'->0->>'estat' = 'revisat', 'AV5 ' || rr::text;
    rr := public.alumne_avis_cancelar(pg_temp.auth_m(3), v_av);
    assert rr->>'codi' = 'NO_TROBAT', 'AV6 no es cancel·la un avís revisat';
    -- La marca s'hi enllaça
    v_id := public.f_fitxatge_crear(b, 'SORTIDA', '2026-11-24 14:00+01', 'Segons avís de l''alumna', v_av);
    assert (select avis_id from public.fitxatges where id = v_id) = v_av, 'AV7';
    assert not (interna.sense_sortida_dies(b) ? '2026-11-24'), 'AV7 el dia 24 queda resolt (el 25 continua pendent)';
    raise notice 'OK AV1-7';
  end;
end $$;

do $$
declare t jsonb; r record;
begin
  -- Llistes del formador
  assert (select count(*) from public.f_sense_sortida((select curs from fx))) >= 1, 'LLISTA sense sortida';
  -- Incidències de marcatge (DEC-130)
  assert (select count(*) from public.f_incidencies((select curs from fx)) where tipus = 'sense_sortida') =
         (select count(*) from public.f_sense_sortida((select curs from fx))), 'INC1 sense_sortida coincideix amb f_sense_sortida';
  declare b uuid := (select id from public.alumnes where nom = 'Carla Soler'); v_av2 uuid; v_n int;
  begin
    insert into public.avisos (alumne_id, data, categoria) values (b, '2026-11-19', 'oblit_marcatge') returning id into v_av2;
    assert (select count(*) from public.f_incidencies((select curs from fx)) where tipus = 'sense_marcatge' and avis_id = v_av2) = 1, 'INC2 avís d''oblit sense marques';
    perform public.f_fitxatge_crear(b, 'ENTRADA', '2026-11-19 08:00+01', 'Oblit de marcatge de l''alumne', v_av2);
    assert (select count(*) from public.f_incidencies((select curs from fx)) where tipus = 'sense_marcatge' and avis_id = v_av2) = 0, 'INC3 amb marca ja no és sense_marcatge';
    assert (select count(*) from public.f_incidencies((select curs from fx)) where tipus = 'sense_sortida' and alumne_id = b and dia = '2026-11-19') = 1, 'INC4 la marca nova queda sense sortida';
    perform public.f_fitxatge_crear(b, 'SORTIDA', '2026-11-19 14:00+01', 'Oblit de marcatge de l''alumne', v_av2);
    assert (select count(*) from public.f_incidencies((select curs from fx)) where alumne_id = b and dia = '2026-11-19') = 0, 'INC5 resolt del tot';
    update public.avisos set estat = 'revisat' where id = v_av2;
    insert into public.avisos (alumne_id, data, categoria) values (b, '2026-11-18', 'oblit_marcatge') returning id into v_av2;
    update public.avisos set estat = 'revisat' where id = v_av2;
    assert (select count(*) from public.f_incidencies((select curs from fx)) where avis_id = v_av2) = 0, 'INC6 un avís revisat no és incidència';
    raise notice 'OK INC1-6';
  end;
  assert (select count(*) from public.f_avui((select curs from fx))) >= 5, 'LLISTA avui';
  t := public.f_resum_alumne((select id from public.alumnes where nom = 'Hora Prova'), '2026-11-01', '2026-11-30');
  assert jsonb_typeof(t->'dies') = 'array' and (t->'totals'->>'dies_lectius')::int > 0, 'f_resum_alumne';
  assert (select count(*) from public.f_calendari_mes((select curs from fx), 2026, 11)) = 30, 'f_calendari_mes';
  assert (select count(*) from public.f_resum_curs((select curs from fx))) >= 5, 'f_resum_curs';
  raise notice 'OK LLISTES';
end $$;

-- ---------------------------------------------------------------------
-- INF. Generador d'informes (DEC-136 a DEC-139)
-- ---------------------------------------------------------------------
do $$
declare r jsonb; v_al uuid := (select id from public.alumnes where nom = 'Carla Soler'); v_n int; v_pl uuid; v_c uuid := (select curs from fx);
begin
  r := public.f_informe('alumnes', array['nom','curs','esperades'], jsonb_build_object('cursos', jsonb_build_array(v_c)));
  assert (r->>'total')::int = (select count(*) from public.alumnes where curs_id = v_c), 'INF1 files = alumnes del curs ' || r::text;
  assert (select count(*) from jsonb_object_keys(r->'files'->0)) = 3, 'INF1 només les columnes demanades';
  assert not (r->>'confidencial')::boolean, 'INF1 sense PIN no és confidencial';
  begin perform public.f_informe('alumnes', array['nom','pin_hash'], '{}'); raise exception 'FALLA INF2';
  exception when sqlstate 'P0001' then assert sqlerrm like 'Columna no permesa%', 'INF2 ' || sqlerrm; end;
  begin perform public.f_informe('usuaris', array['nom'], '{}'); raise exception 'FALLA INF2b';
  exception when sqlstate 'P0001' then assert sqlerrm like 'Entitat%', 'INF2b'; end;
  begin perform public.f_informe('alumnes', array[]::text[], '{}'); raise exception 'FALLA INF2c';
  exception when sqlstate 'P0001' then null; end;
  begin perform public.f_informe('marcatges', array['dia'], '{"des":"2026-11-30","fins":"2026-11-01"}'); raise exception 'FALLA INF8';
  exception when sqlstate 'P0001' then assert sqlerrm like 'La data d''inici%', 'INF8'; end;
  raise notice 'OK INF1-2, INF8';

  select count(*) into v_n from public.auditoria where accio = 'INFORME_PIN';
  perform public.f_informe('alumnes', array['nom','estat'], jsonb_build_object('alumnes', jsonb_build_array(v_al)));
  assert (select count(*) from public.auditoria where accio = 'INFORME_PIN') = v_n, 'INF4 sense PIN no s''audita';
  perform public.f_alumne_pin_assignar(v_al, '4826');
  r := public.f_informe('alumnes', array['nom','pin'], jsonb_build_object('alumnes', jsonb_build_array(v_al)));
  assert r->'files'->0->>'pin' = '4826' and (r->>'confidencial')::boolean, 'INF3 PIN en lot ' || r::text;
  assert (select count(*) from public.auditoria where accio = 'INFORME_PIN') = v_n + 1, 'INF3 queda a l''auditoria';
  assert (select count(*) from public.auditoria where accio = 'INFORME_PIN' and despres::text like '%4826%') = 0, 'INF3 l''auditoria no porta cap PIN';
  raise notice 'OK INF3-4';

  r := public.f_informe('marcatges', array['dia','hora','tipus','alumne','origen','xarxa'],
                        jsonb_build_object('cursos', jsonb_build_array(v_c), 'des', '2026-11-01', 'fins', '2026-11-30'));
  assert (r->>'total')::int = (select count(*) from public.fitxatges f join public.alumnes a on a.id = f.alumne_id
                                where a.curs_id = v_c and f.dia between '2026-11-01' and '2026-11-30' and not f.anulat), 'INF5 marcatges ' || r::text;
  r := public.f_informe('marcatges', array['dia','anulat'], jsonb_build_object('cursos', jsonb_build_array(v_c), 'des', '2026-11-01', 'fins', '2026-11-30', 'incloure_anulats', true));
  assert (r->>'total')::int >= 1, 'INF5 amb anul·lats';
  r := public.f_informe('marcatges', array['dia'], '{}');
  assert (r->>'des') is not null and (r->>'fins') is not null, 'INF5 període per defecte';
  raise notice 'OK INF5';

  r := public.f_informe('incidencies', array['tipus','dia','alumne'], jsonb_build_object('cursos', jsonb_build_array(v_c)));
  assert (r->>'total')::int = (select count(*) from public.f_incidencies(v_c)), 'INF6 incidències coincideixen amb f_incidencies';
  raise notice 'OK INF6';

  v_pl := public.f_informe_plantilla_desar('Llista amb PIN', 'alumnes', '{"columnes":["nom","pin"]}');
  assert public.f_informe_plantilla_desar('Llista amb PIN', 'alumnes', '{"columnes":["nom"]}') = v_pl, 'INF7 el mateix nom actualitza';
  assert (select count(*) from public.informe_plantilles) = 1, 'INF7 sense duplicats';
  begin perform public.f_informe_plantilla_desar('x', 'alumnes', '{}'); raise exception 'FALLA INF7b';
  exception when sqlstate 'P0001' then null; end;
  perform public.f_informe_plantilla_esborrar(v_pl);
  assert (select count(*) from public.informe_plantilles) = 0, 'INF7 esborrada';
  raise notice 'OK INF7';
end $$;

-- ---------------------------------------------------------------------
-- INFC. Generador d'informes, fase C (DEC-147 a DEC-153)
-- ---------------------------------------------------------------------
do $$
declare r jsonb; v_c uuid := (select curs from fx); v_pl uuid; v_n int;
begin
  r := public.f_informe('cursos', array['nom','alumnes_total','alumnes_actius','alumnes_baixa','horari','assist_mitjana','incidencies','data_inici'],
                        jsonb_build_object('cursos', jsonb_build_array(v_c)));
  assert (r->>'total')::int = 1, 'INFC1 un curs ' || r::text;
  assert (r->'files'->0->>'alumnes_total')::int = (select count(*) from public.alumnes where curs_id = v_c), 'INFC1 total d''alumnes';
  assert (r->'files'->0->>'alumnes_actius')::int + (r->'files'->0->>'alumnes_baixa')::int = (r->'files'->0->>'alumnes_total')::int, 'INFC1 actius + baixes';
  assert (r->'files'->0->>'incidencies')::int = (select count(*) from public.f_incidencies(v_c)), 'INFC1 incidències del curs';
  assert (r->'files'->0->>'horari') like '__:__–__:__', 'INFC1 horari';
  r := public.f_informe('cursos', array['nom'], '{"actiu":"no"}');
  assert (r->>'total')::int = (select count(*) from public.cursos where not actiu), 'INFC1 filtre actiu';
  begin perform public.f_informe('cursos', array['nom','token_porta'], '{}'); raise exception 'FALLA INFC1b';
  exception when sqlstate 'P0001' then assert sqlerrm like 'Columna no permesa%', 'INFC1b'; end;
  raise notice 'OK INFC1';

  r := public.f_informe('avisos', array['dia','categoria','alumne','estat','marca_creada','revisat_per'], '{}');
  assert (r->>'total')::int = (select count(*) from public.avisos), 'INFC2 avisos ' || r::text;
  begin perform public.f_informe('avisos', array['dia','comentari'], '{}'); raise exception 'FALLA INFC2b';
  exception when sqlstate 'P0001' then assert sqlerrm like 'Columna no permesa%', 'INFC2b el text lliure no és al catàleg'; end;
  begin perform public.f_informe('avisos', array['dia','nota_formador'], '{}'); raise exception 'FALLA INFC2c';
  exception when sqlstate 'P0001' then null; end;
  r := public.f_informe('avisos', array['dia'], '{"estat_avis":"nou"}');
  assert (r->>'total')::int = (select count(*) from public.avisos where estat = 'nou'), 'INFC2 filtre estat_avis';
  raise notice 'OK INFC2';

  r := public.f_informe('dispositius', array['alumne','curs','estat','dies_sense_us','desvinculat_per'], '{}');
  assert (r->>'total')::int = (select count(*) from public.dispositius), 'INFC3 dispositius ' || r::text;
  r := public.f_informe('dispositius', array['alumne'], '{"estat_disp":"actiu"}');
  assert (r->>'total')::int = (select count(*) from public.dispositius where estat = 'actiu'), 'INFC3 filtre estat_disp';
  begin perform public.f_informe('dispositius', array['alumne','token_hash'], '{}'); raise exception 'FALLA INFC3b';
  exception when sqlstate 'P0001' then null; end;
  raise notice 'OK INFC3';

  r := public.f_informe('formadors', array['nom','email','rol','actiu','marques_creades','avisos_revisats','ha_entrat'], '{}');
  assert (r->>'total')::int = (select count(*) from public.formadors), 'INFC4 formadors ' || r::text;
  -- un formador (no admin) no pot llistar formadors
  update public.formadors set rol = 'formador' where email = current_setting('cpm.admin_email');
  begin perform public.f_informe('formadors', array['nom'], '{}'); raise exception 'FALLA INFC4b';
  exception when sqlstate '42501' then null; end;
  r := public.f_informe('cursos', array['nom'], '{}');           -- la resta d'entitats sí
  begin perform public.f_diagnostic(); raise exception 'FALLA DIA2';
  exception when sqlstate '42501' then null; end;
  v_pl := public.f_informe_plantilla_desar('Plantilla de curs', 'cursos', '{"columnes":["nom"]}');
  begin perform public.f_informe_plantilla_compartir(v_pl, true); raise exception 'FALLA INFC5b';
  exception when sqlstate '42501' then null; end;
  update public.formadors set rol = 'admin' where email = current_setting('cpm.admin_email');
  raise notice 'OK INFC4, DIA2';

  assert (select not compartida from public.informe_plantilles where id = v_pl), 'INFC5 per defecte no és compartida';
  perform public.f_informe_plantilla_compartir(v_pl, true);
  assert (select compartida from public.informe_plantilles where id = v_pl), 'INFC5 compartida';
  assert (select count(*) from public.auditoria where accio = 'INFORME_PLANTILLA_COMPARTIR' and fila_id = v_pl::text) = 1, 'INFC5 auditoria';
  begin perform public.f_informe_plantilla_compartir(gen_random_uuid(), true); raise exception 'FALLA INFC5c';
  exception when sqlstate 'P0001' then null; end;
  perform public.f_informe_plantilla_compartir(v_pl, false);
  assert (select not compartida from public.informe_plantilles where id = v_pl), 'INFC5 deixa de compartir';
  perform public.f_informe_plantilla_esborrar(v_pl);
  raise notice 'OK INFC5';
end $$;

-- ---------------------------------------------------------------------
-- DIA. Diagnòstic del sistema (DEC-143 a DEC-146)
-- ---------------------------------------------------------------------
do $$
declare r jsonb; v_n int;
begin
  r := public.f_diagnostic();
  assert jsonb_typeof(r->'proves') = 'array' and jsonb_array_length(r->'proves') >= 25, 'DIA1 forma ' || left(r::text, 200);
  assert (r->>'versio_esquema') = '26.InformesC', 'DIA1 versió de l''esquema ' || coalesce(r->>'versio_esquema', 'null');
  assert not exists (select 1 from jsonb_array_elements(r->'proves') p where p->>'grup' = 'seguretat' and p->>'estat' <> 'ok'), 'DIA1 seguretat tot OK ' || r::text;
  assert (select p->>'estat' from jsonb_array_elements(r->'proves') p where p->>'id' = 'ES01') = 'ok', 'DIA1 migracions';
  assert (select p->>'estat' from jsonb_array_elements(r->'proves') p where p->>'id' = 'DA05') = 'ok', 'DIA1 seqüència';
  -- una taula sense RLS, una funció oberta a anon i un dispositiu de més es detecten
  create table public.diag_prova (id int);
  grant select on public.diag_prova to anon;
  create function public.diag_f_prova() returns int language sql as 'select 1';
  grant execute on function public.diag_f_prova() to anon;
  r := public.f_diagnostic();
  assert (select p->>'estat' from jsonb_array_elements(r->'proves') p where p->>'id' = 'SE01') = 'er', 'DIA3 taula sense RLS';
  assert (select p->>'estat' from jsonb_array_elements(r->'proves') p where p->>'id' = 'SE02') = 'er', 'DIA3 privilegi anon';
  assert (select p->>'estat' from jsonb_array_elements(r->'proves') p where p->>'id' = 'SE05') = 'er', 'DIA3 funció oberta';
  drop table public.diag_prova;
  drop function public.diag_f_prova();
  -- cap xarxa configurada: avís
  update public.config set xarxes_centre = '{}';
  assert (select p->>'estat' from jsonb_array_elements(public.f_diagnostic()->'proves') p where p->>'id' = 'CF02') = 'av', 'DIA4 sense xarxa';
  update public.config set mode_xarxa = 'bloquejar';
  assert (select p->>'estat' from jsonb_array_elements(public.f_diagnostic()->'proves') p where p->>'id' = 'CF02') = 'er', 'DIA4 bloquejar sense xarxa';
  update public.config set mode_xarxa = 'marcar';
  -- anotació de versions
  assert (select count(*) from public.esquema_versions) >= 12, 'DIA5 versions anotades';
  perform interna.anota_versio('99.Prova', 'prova');
  assert (select origen from public.esquema_versions where clau = '99.Prova') = 'script', 'DIA5 anota_versio';
  assert (select (r2->>'versio_esquema') from (select public.f_diagnostic() r2) q) = '99.Prova', 'DIA5 última versió per número';
  delete from public.esquema_versions where clau = '99.Prova';
  raise notice 'OK DIA1, DIA3-5';
end $$;

-- ---------------------------------------------------------------------
-- SEC. Seguretat per rol (requereix els rols anon/authenticated)
-- ---------------------------------------------------------------------
do $$
declare r jsonb;
begin
  execute 'set local role anon';
  begin perform count(*) from public.fitxatges; raise exception 'FALLA SEC1';
  exception when insufficient_privilege then null; end;
  begin perform count(*) from public.alumne_pin; raise exception 'FALLA SEC2';
  exception when insufficient_privilege then null; end;
  begin perform count(*) from public.config; raise exception 'FALLA SEC3';
  exception when insufficient_privilege then null; end;
  begin perform public.f_avui(gen_random_uuid()); raise exception 'FALLA SEC4';
  exception when insufficient_privilege then null; end;
  begin perform public.f_informe('alumnes', array['nom'], '{}'); raise exception 'FALLA SEC4b';
  exception when insufficient_privilege then null; end;
  begin perform public.f_diagnostic(); raise exception 'FALLA SEC4c';
  exception when insufficient_privilege then null; end;
  begin perform count(*) from public.esquema_versions; raise exception 'FALLA SEC4d';
  exception when insufficient_privilege then null; end;
  begin perform interna.resum_dies(gen_random_uuid()); raise exception 'FALLA SEC5';
  exception when insufficient_privilege then null; end;
  r := public.config_publica();
  assert r ? 'nom_centre' and not (r ? 'token_porta'), 'SEC6 config pública sense secrets';
  r := public.alumne_estat('{"canal":"mobil","token":"x"}'::jsonb);
  assert r->>'codi' = 'QR_CADUCAT', 'SEC7 anon pot cridar la RPC d''alumne';
  execute 'reset role';
  raise notice 'OK SEC1-7 (anon)';
end $$;

do $$
begin
  execute 'set local role authenticated';
  -- formador autenticat: lectura per RLS sí, pin no, auditoria sí (és admin)
  perform count(*) from public.fitxatges;
  begin perform count(*) from public.alumne_pin; raise exception 'FALLA SEC8';
  exception when insufficient_privilege then null; end;
  begin perform pin_hash from public.alumnes; raise exception 'FALLA SEC9';
  exception when undefined_column or insufficient_privilege then null; end;
  begin insert into public.fitxatges (alumne_id, tipus, moment, origen) values (gen_random_uuid(),'ENTRADA',now(),'mobil'); raise exception 'FALLA SEC10';
  exception when insufficient_privilege then null; end;
  perform public.f_sessio();
  begin perform pin_xifrat from public.alumne_pin; raise exception 'FALLA SEC8b';
  exception when insufficient_privilege then null; end;
  perform count(*) from public.informe_plantilles;
  execute 'reset role';
  -- sense sessió (cap uid) un authenticated no veu res ni pot escriure
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '', true);
  execute 'set local role authenticated';
  assert (select count(*) from public.fitxatges) = 0, 'SEC11 RLS sense formador';
  begin perform public.f_avui(gen_random_uuid()); raise exception 'FALLA SEC12';
  exception when sqlstate '42501' then null; end;
  begin perform public.f_informe('alumnes', array['nom'], '{}'); raise exception 'FALLA SEC13';
  exception when sqlstate '42501' then null; end;
  begin perform public.f_diagnostic(); raise exception 'FALLA SEC13b';
  exception when sqlstate '42501' then null; end;
  execute 'reset role';
  raise notice 'OK SEC8-12 (authenticated)';
end $$;

do $$ begin raise exception 'TOTES LES PROVES HAN PASSAT (tot revertit)'; end $$;
