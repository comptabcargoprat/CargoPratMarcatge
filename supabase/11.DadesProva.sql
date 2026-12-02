-- 11.DadesProva · Dades de prova per al fil 4 (vista de l'alumne). Re-executable.
-- Crea: curs «Curs de prova», un període lectiu (dilluns a divendres), l'alumne «Alumne Prova»
-- amb PIN 4826 i un dia lectiu extra per a AVUI (perquè es pugui provar encara que sigui cap de setmana).
-- ESBORRAR abans d'obrir l'app als alumnes reals (vegeu el final del fitxer).

do $$
declare v_curs uuid; v_al uuid; v_avui date := (now() at time zone 'Europe/Madrid')::date;
begin
  select id into v_curs from public.cursos where nom = 'Curs de prova';
  if v_curs is null then
    insert into public.cursos (nom, any_academic, hora_inici, hora_fi)
    values ('Curs de prova', '2026/2027', '08:00', '14:00') returning id into v_curs;
  end if;

  if not exists (select 1 from public.periodes where curs_id = v_curs) then
    insert into public.periodes (curs_id, nom, data_inici, data_fi, dies_setmana)
    values (v_curs, 'Curs 2026/2027', '2026-09-01', '2027-06-30', '{1,2,3,4,5}');
  end if;

  -- Dia lectiu extra per a avui (només si avui no és ja lectiu)
  if not exists (select 1 from interna.calendari_dia(v_curs, v_avui) where lectiu) then
    insert into public.excepcions (curs_id, data, tipus, motiu)
    values (v_curs, v_avui, 'lectiu_extra', 'Prova del fil 4')
    on conflict (curs_id, data) do nothing;
  end if;

  select id into v_al from public.alumnes
   where alias_login = interna.normalitza('Alumne Prova') and estat = 'actiu';
  if v_al is null then
    insert into public.alumnes (curs_id, nom, alias_login)
    values (v_curs, 'Alumne Prova', interna.normalitza('Alumne Prova')) returning id into v_al;
    insert into public.alumne_pin (alumne_id, pin_hash)
    values (v_al, extensions.crypt('4826', extensions.gen_salt('bf', 8)));
  end if;
end $$;

-- Resultat: enllaços per provar (el PIN de l'alumne de prova és 4826; nom: «Alumne Prova»)
select 'https://comptabcargoprat.github.io/CargoPratMarcatge/#/q/' || token_porta as enllac_mobil,
       'https://comptabcargoprat.github.io/CargoPratMarcatge/#/pc/' || token_pc   as enllac_pc
from public.config where id = 1;


-- OPCIONAL · Marques d'exemple per provar l'historial (dies passats de «Alumne Prova»). Re-executable.
do $$
declare v_al uuid;
begin
  select id into v_al from public.alumnes where nom = 'Alumne Prova' and estat = 'actiu';
  delete from public.fitxatges
   where alumne_id = v_al and dia in ('2026-11-23','2026-11-24','2026-11-25','2026-11-27');
  insert into public.fitxatges (alumne_id, tipus, moment, origen)
  select v_al, x.t, (x.d::timestamp + x.h::time) at time zone 'Europe/Madrid', 'mobil'
  from (values
    ('2026-11-23','08:00','ENTRADA'), ('2026-11-23','14:00','SORTIDA'),  -- dia complet
    ('2026-11-24','08:30','ENTRADA'), ('2026-11-24','13:00','SORTIDA'),  -- 1h30 de menys
    ('2026-11-25','07:30','ENTRADA'), ('2026-11-25','15:00','SORTIDA'),  -- 1h30 ampliades
    ('2026-11-27','08:05','ENTRADA')                                     -- sense sortida
  ) as x(d, h, t);
end $$;

/* NETEJA (quan acabin les proves) — executar a part:
delete from public.fitxatges  where alumne_id in (select id from public.alumnes where nom = 'Alumne Prova');
delete from public.avisos     where alumne_id in (select id from public.alumnes where nom = 'Alumne Prova');
delete from public.dispositiu_events where alumne_id in (select id from public.alumnes where nom = 'Alumne Prova');
delete from public.dispositius where alumne_id in (select id from public.alumnes where nom = 'Alumne Prova');
delete from public.alumnes    where nom = 'Alumne Prova';
delete from public.cursos     where nom = 'Curs de prova';   -- esborra també períodes i excepcions
*/
