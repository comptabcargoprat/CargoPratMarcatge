-- =====================================================================
-- CargoPratMarcatge · 14.CalendariAlumnes.sql  ·  re-executable
-- Fil 5, blocs 3-4:
--  · Festiu i excepció ja no entren en conflicte: desar un tipus treu l'altre del mateix dia
--    (una sola operació, tot o res).
--  · Interval de festius atòmic (f_festiu_interval).
--  · Importació d'alumnes amb data d'inici obligatòria (DEC-73).
-- =====================================================================

create or replace function public.f_festiu_desar(p_cursos uuid[], p_data date, p_nom text, p_tipus text default 'festiu')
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
    insert into public.festius (curs_id, data, nom, tipus) values (v, p_data, btrim(p_nom), p_tipus)
    on conflict (curs_id, data) do update set nom = excluded.nom, tipus = excluded.tipus;
  end loop;
end $$;

create or replace function public.f_excepcio_desar(p_curs uuid, p_data date, p_tipus text,
                                                   p_hora_inici time default null, p_hora_fi time default null,
                                                   p_motiu text default null)
returns void
language plpgsql volatile security definer set search_path = public, interna, pg_temp as $$
begin
  perform interna.exigeix_formador();
  if p_tipus not in ('horari_especial','lectiu_extra') then raise exception 'Tipus no vàlid.' using errcode = 'P0001'; end if;
  if p_tipus = 'horari_especial' and (p_hora_inici is null or p_hora_fi is null or p_hora_fi <= p_hora_inici) then
    raise exception 'Un horari especial necessita hora d''inici i de fi (fi posterior a l''inici).' using errcode = 'P0001';
  end if;
  delete from public.festius where curs_id = p_curs and data = p_data;
  insert into public.excepcions (curs_id, data, tipus, hora_inici, hora_fi, motiu)
  values (p_curs, p_data, p_tipus,
          case when p_tipus = 'horari_especial' then p_hora_inici end,
          case when p_tipus = 'horari_especial' then p_hora_fi end, nullif(btrim(p_motiu), ''))
  on conflict (curs_id, data) do update set tipus = excluded.tipus, hora_inici = excluded.hora_inici,
        hora_fi = excluded.hora_fi, motiu = excluded.motiu;
end $$;

-- Interval de festius: tot o res. Torna el nombre de dies desats.
create or replace function public.f_festiu_interval(p_cursos uuid[], p_des date, p_fins date, p_nom text,
                                                    p_tipus text default 'festiu', p_salta_caps boolean default true)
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
    perform public.f_festiu_desar(p_cursos, d, p_nom, p_tipus);
    n := n + 1;
  end loop;
  return n;
end $$;

-- Importació d'alumnes: la data d'inici és obligatòria (DEC-73). També serveix per a l'alta individual.
drop function if exists public.f_alumnes_importar(uuid, text);
create or replace function public.f_alumnes_importar(p_curs uuid, p_text text, p_data_inici date) returns jsonb
language plpgsql volatile security definer set search_path = public, interna, extensions, pg_temp as $$
declare
  v_l text; v_nom text; v_alias text; v_pin text; v_id uuid; v_n int := 0;
  v_ok jsonb := '[]'::jsonb; v_ko jsonb := '[]'::jsonb;
begin
  perform interna.exigeix_formador();
  if p_data_inici is null then
    raise exception 'Cal indicar la data d''inici dels alumnes.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.cursos where id = p_curs) then
    raise exception 'Curs inexistent.' using errcode = 'P0001';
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
    if exists (select 1 from public.alumnes where alias_login = v_alias and estat = 'actiu')
       or exists (select 1 from jsonb_array_elements(v_ok) o where interna.normalitza(o->>'nom') = v_alias) then
      v_ko := v_ko || jsonb_build_object('linia', v_n, 'nom', v_nom,
              'motiu', 'Ja existeix un alumne actiu amb aquest nom. Afegeix un element distintiu (p. ex. segon cognom).');
      continue;
    end if;
    insert into public.alumnes (curs_id, nom, alias_login, data_inici) values (p_curs, v_nom, v_alias, p_data_inici) returning id into v_id;
    v_pin := interna.nou_pin();
    insert into public.alumne_pin (alumne_id, pin_hash) values (v_id, crypt(v_pin, gen_salt('bf', 8)));
    v_ok := v_ok || jsonb_build_object('id', v_id, 'nom', v_nom, 'pin', v_pin);
  end loop;
  return jsonb_build_object('creats', v_ok, 'rebutjats', v_ko);
end $$;

revoke execute on function public.f_festiu_interval(uuid[], date, date, text, text, boolean) from public, anon;
grant execute on function public.f_festiu_interval(uuid[], date, date, text, text, boolean) to authenticated;
revoke execute on function public.f_alumnes_importar(uuid, text, date) from public, anon;
grant execute on function public.f_alumnes_importar(uuid, text, date) to authenticated;
