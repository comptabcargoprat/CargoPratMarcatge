-- =====================================================================
-- CargoPratMarcatge · 10.EnllacAdmin.sql  ·  s'executa UNA vegada
-- Enllaça els formadors de la llista amb els usuaris d'Auth que ja existien
-- abans de crear els disparadors (el disparador només enllaça a l'alta).
-- Retorna les files de formadors amb el seu user_id (no ha de ser null).
-- =====================================================================
update public.formadors f
   set user_id = u.id
  from auth.users u
 where lower(u.email) = f.email and f.user_id is null;

select email, rol, actiu, user_id is not null as enllacat from public.formadors order by email;
