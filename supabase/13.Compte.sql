-- =====================================================================
-- CargoPratMarcatge · 13.Compte.sql  ·  re-executable
-- «El meu compte»: el formador/admin canvia el seu propi nom.
-- (El correu només el canvia un admin; la contrasenya la gestiona Supabase Auth.)
-- =====================================================================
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
