-- Início da loja (direção do dia): a loja vê na "Sua semana" as pendências dela que a equipe acompanha (portal_pendencias),
-- com o mesmo andamento que a equipe marcou. Só o necessário: sem as observações internas da equipe.
create or replace function public.pendencias_da_loja(p uuid)
returns table (chave text, texto text, status text, manual boolean)
language sql stable security definer set search_path = public as $$
  select x.chave, x.texto, x.status, x.manual
    from portal_pendencias x
   where x.portal_id = p and x.quem = 'Loja' and public.pode_ver(p)
$$;
grant execute on function public.pendencias_da_loja(uuid) to authenticated;
