-- =====================================================================
-- CargoPratMarcatge · 15.ColorsCalendari.sql  ·  re-executable
-- Colors i «mostra el nom» per a períodes, festius i excepcions del calendari.
-- Colors permesos (mateixa paleta que les etiquetes de l'app):
--   ok = verd, av = ambre, er = rosa, pe = porpra, in = cel, ne = gris. NULL = el color del tipus.
-- Executar després de 14.CalendariAlumnes.sql.
-- =====================================================================

alter table public.periodes   add column if not exists color text check (color in ('ok','av','er','pe','in','ne'));
alter table public.periodes   add column if not exists mostra_nom boolean not null default false;
alter table public.festius    add column if not exists color text check (color in ('ok','av','er','pe','in','ne'));
alter table public.festius    add column if not exists mostra_nom boolean not null default true;
alter table public.excepcions add column if not exists color text check (color in ('ok','av','er','pe','in','ne'));
alter table public.excepcions add column if not exists mostra_nom boolean not null default true;

-- Les signatures antigues s'eliminen perquè no quedin dues versions (ambigüitat a l'API)
drop function if exists public.f_periode_desar(uuid, uuid, text, date, date, smallint[], time, time);
drop function if exists public.f_festiu_desar(uuid[], date, text, text);
drop function if exists public.f_excepcio_desar(uuid, date, text, time, time, text);
drop function if exists public.f_festiu_interval(uuid[], date, date, text, text, boolean);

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

-- Copiar calendari: també copia colors i «mostra el nom»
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

-- Permisos: com la resta de f_* (només usuaris autenticats)
revoke execute on function public.f_periode_desar(uuid, uuid, text, date, date, smallint[], time, time, text, boolean) from public, anon;
grant  execute on function public.f_periode_desar(uuid, uuid, text, date, date, smallint[], time, time, text, boolean) to authenticated;
revoke execute on function public.f_festiu_desar(uuid[], date, text, text, text, boolean) from public, anon;
grant  execute on function public.f_festiu_desar(uuid[], date, text, text, text, boolean) to authenticated;
revoke execute on function public.f_festiu_interval(uuid[], date, date, text, text, boolean, text, boolean) from public, anon;
grant  execute on function public.f_festiu_interval(uuid[], date, date, text, text, boolean, text, boolean) to authenticated;
revoke execute on function public.f_excepcio_desar(uuid, date, text, time, time, text, text, boolean) from public, anon;
grant  execute on function public.f_excepcio_desar(uuid, date, text, time, time, text, text, boolean) to authenticated;
revoke execute on function public.f_calendari_copiar(uuid, uuid) from public, anon;
grant  execute on function public.f_calendari_copiar(uuid, uuid) to authenticated;
