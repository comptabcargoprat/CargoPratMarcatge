-- 19.DadesDemo · Curs fictici amb els últims 30 dies d'activitat per provar la consola (F1-F11) amb dades.
-- REQUEREIX haver executat 20.AvuiEquipIDia.sql (nom de l'equip a les marques). Re-executable: cada vegada esborra el que va crear abans («Curs Demo (30 dies)» i alumnes «Demo …») i ho torna a crear
-- amb dates relatives a AVUI. No toca res més. Per esborrar-ho tot, executa només el bloc ESBORRAR del final.
-- Alumnes (PIN a la taula de resultat final): cada un té un perfil per provar un cas diferent:
--   1 Anna Puig      assistència perfecta (+ 2 dispositius, marca d'avui)      5 Elena Roca    hores ampliades
--   2 Biel Sala      retards freqüents, dispositiu desvinculat, marca anul·lada 6 Fèlix Vidal  de baixa fa 10 dies
--   3 Carla Mas      faltes sense avís i faltes avisades (avisos revisats)     7 Gina Font     va començar fa 12 dies (avís + marca del formador)
--   4 David Ros      3 dies «sense sortida» + avís pendent d'oblit             8 Hugo Pons     encara no ha començat (assistència «—»)

do $$
declare
  v_avui date := (now() at time zone 'Europe/Madrid')::date;
  v_curs uuid; v_form uuid; v_al uuid;
  v_noms text[] := array['Anna Puig','Biel Sala','Carla Mas','David Ros','Elena Roca','Fèlix Vidal','Gina Font','Hugo Pons'];
  v_ids uuid[] := '{}';
  v_inici date; v_baixa date;
  i int; d date; n int; r int; k int;
  v_fest date; v_esp date; v_sab date;
  v_ent timestamptz; v_sor timestamptz; v_av uuid; v_disp uuid; v_disp2 uuid;
  v_gina_linked uuid;
  cal record; v_orig text; v_xarxa boolean;
begin
  -- 0. Esborrar la demo anterior
  delete from public.fitxatges where alumne_id in (select id from public.alumnes where nom like 'Demo %');
  delete from public.alumnes where nom like 'Demo %';
  delete from public.cursos where nom = 'Curs Demo (30 dies)';

  select id into v_form from public.formadors where actiu order by (rol = 'admin') desc, creat_el limit 1;

  -- 1. Curs i calendari: període de -45 a +30 dies (dilluns a divendres), un festiu, un horari especial i un dissabte lectiu
  insert into public.cursos (nom, any_academic, hora_inici, hora_fi)
  values ('Curs Demo (30 dies)', '2026/2027', '08:00', '14:00') returning id into v_curs;
  insert into public.periodes (curs_id, nom, data_inici, data_fi, dies_setmana, color, mostra_nom)
  values (v_curs, 'Període demo', v_avui - 45, v_avui + 30, '{1,2,3,4,5}', 'in', true);

  v_fest := v_avui - 20; while extract(isodow from v_fest) > 5 loop v_fest := v_fest - 1; end loop;
  v_esp  := v_avui - 9;  while extract(isodow from v_esp) > 5 or v_esp = v_fest loop v_esp := v_esp - 1; end loop;
  v_sab  := v_avui - 4;  while extract(isodow from v_sab) <> 6 loop v_sab := v_sab - 1; end loop;
  insert into public.festius (curs_id, data, nom, tipus, color, mostra_nom) values (v_curs, v_fest, 'Festiu de prova', 'festiu', 'er', true);
  insert into public.excepcions (curs_id, data, tipus, hora_inici, hora_fi, motiu) values (v_curs, v_esp, 'horari_especial', '09:00', '12:00', 'Jornada de portes obertes');
  insert into public.excepcions (curs_id, data, tipus, motiu) values (v_curs, v_sab, 'lectiu_extra', 'Recuperació de sessió');

  -- 2. Alumnes (PIN 5001..5008)
  for i in 1..8 loop
    v_inici := case i when 6 then v_avui - 40 when 7 then v_avui - 12 when 8 then v_avui + 5 else v_avui - 40 end;
    v_baixa := case i when 6 then v_avui - 10 else null end;
    insert into public.alumnes (curs_id, nom, alias_login, estat, data_inici, data_baixa)
    values (v_curs, 'Demo ' || v_noms[i], interna.normalitza('Demo ' || v_noms[i]), case when i = 6 then 'baixa' else 'actiu' end, v_inici, v_baixa)
    returning id into v_al;
    v_ids := v_ids || v_al;
    perform interna.pin_desa(v_al, '500' || i);
  end loop;

  -- 3. Dispositius i esdeveniments
  insert into public.dispositius (alumne_id, token_hash, info, vinculat_el, ultim_us)
  values (v_ids[1], md5('demo-a1'), 'iPhone · Chrome', now() - interval '28 days', now() - interval '1 hour') returning id into v_disp;
  insert into public.dispositiu_events (alumne_id, dispositiu_id, event, quan, detall) values (v_ids[1], v_disp, 'vinculat', now() - interval '28 days', 'iPhone · Chrome');
  insert into public.dispositius (alumne_id, token_hash, info, vinculat_el, ultim_us)
  values (v_ids[1], md5('demo-a2'), 'Android · Chrome', now() - interval '10 days', now() - interval '2 days');
  insert into public.dispositiu_events (alumne_id, event, quan, detall) values (v_ids[1], 'vinculat', now() - interval '10 days', 'Android · Chrome');
  insert into public.dispositius (alumne_id, token_hash, info, estat, vinculat_el, ultim_us, desvinculat_el, desvinculat_motiu, desvinculat_per)
  values (v_ids[2], md5('demo-b1'), 'Android · Samsung Internet', 'desvinculat', now() - interval '29 days', now() - interval '15 days', now() - interval '14 days', 'Canvi de mòbil', v_form);
  insert into public.dispositiu_events (alumne_id, event, quan, detall) values (v_ids[2], 'vinculat', now() - interval '29 days', 'Android · Samsung Internet');
  insert into public.dispositiu_events (alumne_id, event, quan, per_formador, detall) values (v_ids[2], 'desvinculat', now() - interval '14 days', v_form, 'Canvi de mòbil');
  insert into public.dispositius (alumne_id, token_hash, info, vinculat_el, ultim_us)
  values (v_ids[2], md5('demo-b2'), 'iPhone · Safari', now() - interval '14 days', now() - interval '1 day') returning id into v_disp2;
  insert into public.dispositiu_events (alumne_id, dispositiu_id, event, quan, detall) values (v_ids[2], v_disp2, 'vinculat', now() - interval '14 days', 'iPhone · Safari');
  insert into public.dispositiu_events (alumne_id, event, quan, detall) values (v_ids[3], 'vinculat', now() - interval '20 days', 'Android · Chrome');
  insert into public.dispositiu_events (alumne_id, event, quan, detall) values (v_ids[3], 'substituit', now() - interval '3 days', 'Tercer dispositiu: substitueix el menys utilitzat');

  -- 4. Avís de la Gina (retard) que el formador convertirà en marca: es crea abans per poder enllaçar-lo
  insert into public.avisos (alumne_id, data, categoria, comentari, marca_indicada, hora_indicada, estat, nota_formador, revisat_per, revisat_el, creat_el)
  select v_ids[7], x.dia, 'retard', 'Tren aturat, arribo a les 8:40', 'ENTRADA', '08:40', 'revisat', 'Entrada registrada a les 8:40.', v_form, now() - interval '2 days', (x.dia + 1)::timestamptz
  from (select (select min(c) from generate_series(v_avui - 11, v_avui - 1, interval '1 day') c where extract(isodow from c) <= 5 and c::date <> v_fest and c::date <> v_esp)::date as dia) x
  returning id into v_gina_linked;

  -- 5. Marques dels últims 30 dies
  for i in 1..8 loop
    continue when i = 8;
    n := 0;
    for d in select g::date from generate_series(v_avui - 30, v_avui - 1, interval '1 day') g order by 1 loop
      select * into cal from interna.calendari_dia(v_curs, d);
      continue when not cal.lectiu;
      continue when d < (select data_inici from public.alumnes where id = v_ids[i]);
      continue when i = 6 and d > v_baixa;
      n := n + 1;
      r := abs(hashtext(i::text || d::text)) % 100;
      v_orig := case when r < 30 then 'pc_aula' else 'mobil' end;
      v_xarxa := case when v_orig = 'pc_aula' then true when r % 5 = 0 then false else true end;
      v_disp := case when v_orig = 'mobil' then (select id from public.dispositius where alumne_id = v_ids[i] and estat = 'actiu' order by vinculat_el limit 1) end;

      -- Hora d'entrada i sortida segons el perfil (cal.hora_inici / hora_fi respecten l'horari especial)
      v_ent := ((d + cal.hora_inici)::timestamp - make_interval(mins => r % 6)) at time zone 'Europe/Madrid';
      v_sor := ((d + cal.hora_fi)::timestamp + make_interval(mins => r % 5)) at time zone 'Europe/Madrid';
      if i = 2 and r < 45 then v_ent := ((d + cal.hora_inici)::timestamp + make_interval(mins => 15 + r % 30)) at time zone 'Europe/Madrid'; end if;
      if i = 5 and r < 40 then v_sor := ((d + cal.hora_fi)::timestamp + make_interval(mins => 90 + r % 25)) at time zone 'Europe/Madrid'; end if;

      if i = 3 and r < 15 then continue; end if;                       -- falta sense avís
      if i = 3 and r < 25 then                                           -- falta avisada
        insert into public.avisos (alumne_id, data, categoria, comentari, estat, nota_formador, revisat_per, revisat_el, creat_el)
        values (v_ids[3], d, 'absencia_justificada', 'Cita mèdica', 'revisat', 'Justificant rebut.', v_form, (d + 1)::timestamptz, d::timestamptz);
        continue;
      end if;

      if i = 7 and n = 3 and v_form is not null then                     -- entrada creada pel formador a partir de l'avís
        insert into public.fitxatges (alumne_id, tipus, moment, origen, a_la_xarxa, creat_per, motiu, avis_id)
        values (v_ids[7], 'ENTRADA', ((d + time '08:40')::timestamp) at time zone 'Europe/Madrid', 'formador', null, v_form, 'Avís de l''alumne: Retard', v_gina_linked);
      else
        insert into public.fitxatges (alumne_id, tipus, moment, origen, a_la_xarxa, dispositiu_id, equip) values (v_ids[i], 'ENTRADA', v_ent, v_orig, v_xarxa, v_disp, case when v_orig = 'pc_aula' then 'PC aula ' || (1 + r % 3) end);
      end if;
      if i = 4 and n in (3, 11, 19) then continue; end if;               -- sense sortida (3 dies)
      insert into public.fitxatges (alumne_id, tipus, moment, origen, a_la_xarxa, dispositiu_id, equip) values (v_ids[i], 'SORTIDA', v_sor, v_orig, v_xarxa, v_disp, case when v_orig = 'pc_aula' then 'PC aula ' || (1 + r % 3) end);
    end loop;
  end loop;

  -- 6. Marca anul·lada (Biel) i correcció del formador (David, una sortida que faltava)
  if v_form is not null then
    insert into public.fitxatges (alumne_id, tipus, moment, origen, a_la_xarxa, anulat, anulat_el, anulat_per, anulat_motiu)
    select v_ids[2], 'ENTRADA', ((x.d + time '07:30')::timestamp) at time zone 'Europe/Madrid', 'mobil', true, true, now() - interval '5 days', v_form, 'Marca duplicada per error'
    from (select max(dia) as d from public.fitxatges where alumne_id = v_ids[2] and tipus = 'ENTRADA') x;
    insert into public.fitxatges (alumne_id, tipus, moment, origen, creat_per, motiu)
    select v_ids[4], 'SORTIDA', ((x.dia + time '14:00')::timestamp) at time zone 'Europe/Madrid', 'formador', v_form, 'Sortida afegida pel formador'
    from (select min(e.dia) as dia from public.fitxatges e where e.alumne_id = v_ids[4] and e.tipus = 'ENTRADA'
          and not exists (select 1 from public.fitxatges s where s.alumne_id = e.alumne_id and s.dia = e.dia and s.tipus = 'SORTIDA')) x
    where x.dia is not null;
  end if;

  -- 7. Marca d'avui (Anna ja és dins; Biel encara no) si avui és lectiu i ja ha passat l'hora
  select * into cal from interna.calendari_dia(v_curs, v_avui);
  if cal.lectiu and now() >= ((v_avui + cal.hora_inici)::timestamp at time zone 'Europe/Madrid') then
    insert into public.fitxatges (alumne_id, tipus, moment, origen, a_la_xarxa)
    values (v_ids[1], 'ENTRADA', ((v_avui + cal.hora_inici)::timestamp) at time zone 'Europe/Madrid', 'pc_aula', true);
    update public.fitxatges set equip = 'PC aula 1' where alumne_id = v_ids[1] and dia = v_avui;
  end if;

  -- 8. Avisos pendents (nous) per provar la safata, la revisió i «Crea la marca»
  insert into public.avisos (alumne_id, data, categoria, comentari, marca_indicada, hora_indicada, creat_el)
  select v_ids[4], max(e.dia), 'oblit_marcatge', 'M''he oblidat de marcar la sortida', 'SORTIDA', '14:00', now() - interval '1 day'
  from public.fitxatges e where e.alumne_id = v_ids[4] and e.tipus = 'ENTRADA' and e.anulat = false
    and not exists (select 1 from public.fitxatges s where s.alumne_id = e.alumne_id and s.dia = e.dia and s.tipus = 'SORTIDA' and s.anulat = false);
  insert into public.avisos (alumne_id, data, categoria, comentari, marca_indicada, hora_indicada, creat_el)
  select v_ids[2], max(e.dia), 'retard', 'Autobús amb retard', null, null, now() - interval '20 hours'
  from public.fitxatges e where e.alumne_id = v_ids[2] and e.tipus = 'ENTRADA' and not e.anulat
    and (e.moment at time zone 'Europe/Madrid')::time > '08:10';
  insert into public.avisos (alumne_id, data, categoria, comentari, marca_indicada, hora_indicada, creat_el)
  values (v_ids[3], v_avui, 'gestio_oficial', 'Cita al SOC a primera hora', null, null, now() - interval '2 hours'),
         (v_ids[5], v_avui - 2, 'altres', 'Em quedo una estona més a l''aula', null, null, now() - interval '2 days'),
         (v_ids[1], v_avui, 'sortida_anticipada', 'Surto a les 12:00', 'SORTIDA', '12:00', now() - interval '3 hours');
end $$;

-- Resultat: alumnes de la demo amb PIN, recomptes de marques i avisos
select a.num, a.nom, a.estat, '500' || (row_number() over (order by a.num)) as pin,
       (select count(*) from public.fitxatges f where f.alumne_id = a.id and not f.anulat) as marques,
       (select count(*) from public.avisos v where v.alumne_id = a.id) as avisos,
       (select count(*) from public.avisos v where v.alumne_id = a.id and v.estat = 'nou') as avisos_nous
from public.alumnes a where a.nom like 'Demo %' order by a.num;

/* ESBORRAR LA DEMO (treu els comentaris i executa només això):
delete from public.fitxatges where alumne_id in (select id from public.alumnes where nom like 'Demo %');
delete from public.alumnes where nom like 'Demo %';
delete from public.cursos where nom = 'Curs Demo (30 dies)';
*/
