-- 21.PaletaCalendari · Paleta tancada de colors del calendari (8 lectius · 4 festius · 4 excepcions horàries).
-- Canvis: (1) els colors desats passen de les 6 tonalitats antigues (ok/av/er/pe/in/ne) a la paleta nova de la guia d'estil;
-- (2) les restriccions de períodes, festius i excepcions només accepten els colors de la seva categoria.
-- Es pot executar més d'una vegada. Els colors que no es poden traduir (valors desconeguts) tornen al color per defecte (null).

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
