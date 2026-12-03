-- Link da vendedora sem senha, por loja: com portais.vez_sem_senha ligado, o link pessoal (/vez?t=) abre direto,
-- e quem já criou senha continua entrando com ela. A loja piloto da Lista da vez começa ligada.
alter table public.portais add column if not exists vez_sem_senha boolean not null default false;

create or replace function public.vez_quem(p_token uuid)
 returns table(id uuid, portal_id uuid, nome text, loja text)
 language sql stable security definer set search_path to 'public'
as $function$
  select e.id, e.portal_id, e.nome, coalesce(e.loja, '')
  from public.loja_vez_sessoes s join public.loja_equipe e on e.id = s.pessoa_id
  where p_token is not null and s.chave = p_token and not s.revogada and coalesce(e.ativo, true)
  union all
  -- o próprio link vale como chave quando a loja usa o link sem senha
  select e.id, e.portal_id, e.nome, coalesce(e.loja, '')
  from public.loja_equipe e join public.portais p on p.id = e.portal_id
  where p_token is not null and e.vez_token = p_token and p.vez_sem_senha and coalesce(e.ativo, true)
  limit 1
$function$;

create or replace function public.vez_acesso(p_link uuid)
 returns jsonb
 language sql stable security definer set search_path to 'public'
as $function$
  select jsonb_build_object('nome', split_part(e.nome, ' ', 1), 'loja', coalesce(e.loja, ''),
    'tem_senha', exists (select 1 from public.loja_vez_senha v where v.pessoa_id = e.id and v.senha_hash is not null),
    'sem_senha', coalesce(p.vez_sem_senha, false))
  from public.loja_equipe e join public.portais p on p.id = e.portal_id
  where p_link is not null and e.vez_token = p_link and coalesce(e.ativo, true)
$function$;

update public.portais set vez_sem_senha = true where id = '50b4ea2c-8aeb-4bf3-8146-38d0e49e5670';
