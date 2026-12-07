-- =====================================================================
-- CargoPratMarcatge · 23.ImportaPin.sql  (DEC-131)
-- Importar alumnes: «Nom» o «Nom - número XXXXXXX». Les 4 últimes xifres del número són el PIN
-- (se n'ignoren les lletres: 38798779R → 8779). El número complet no es desa.
-- Re-executable; no canvia signatures. Ja inclosa a 02.Esquema.sql.
-- =====================================================================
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

revoke execute on function interna.separa_linia(text) from public, anon, authenticated;
