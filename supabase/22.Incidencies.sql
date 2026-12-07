-- =====================================================================
-- CargoPratMarcatge · 22.Incidencies.sql  (DEC-130)
-- Pantalla «Incidències de Marcatge» (abans «Sense sortida»): una sola RPC amb tots els
-- casos que el formador corregeix afegint marques.
--   · sense_sortida : entrada d'un dia passat sense sortida posterior (com f_sense_sortida).
--   · sense_marcatge: avís «oblit de marcatge» pendent d'un dia passat on l'alumne no té cap marca.
-- Re-executable. No toca dades. Ja inclosa a 02.Esquema.sql.
-- =====================================================================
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

revoke execute on function public.f_incidencies(uuid) from public, anon;
grant execute on function public.f_incidencies(uuid) to authenticated;
