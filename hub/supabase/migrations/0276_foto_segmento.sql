-- Foto do topo do Início (e do cabeçalho da vendedora): foto oficial por segmento, escolhida pela equipe.
-- As fotos ficam no bucket público "marcas", na pasta "segmentos"; o caminho de cada uma fica em hub_config "fotos_segmento".
set lock_timeout = '8s';

-- O segmento da foto de cada loja (vazio = o Hub deduz pelo segmento e pelo nome da loja; sem pista = feminino).
alter table public.portais add column if not exists segmento_capa text
  check (segmento_capa in ('feminino', 'moda_intima', 'masculino', 'infantil', 'calcados'));

create or replace function public.segmento_capa_de(p_segmento_capa text, p_segmento text, p_loja text)
returns text language sql immutable as $$
  select coalesce(p_segmento_capa, case
    when coalesce(p_segmento, '') || ' ' || coalesce(p_loja, '') ~* '(lingerie|[ií]ntima)' then 'moda_intima'
    when coalesce(p_segmento, '') || ' ' || coalesce(p_loja, '') ~* '(kids|baby|infantil|crian)' then 'infantil'
    when coalesce(p_segmento, '') || ' ' || coalesce(p_loja, '') ~* '(cal[cç]ad|sapat)' then 'calcados'
    when coalesce(p_segmento, '') ~* 'mascul' then 'masculino'
    else 'feminino' end)
$$;

-- Só a equipe sobe e apaga na pasta "segmentos"; as pastas das lojas seguem pelo pode_ver.
create or replace function public.marcas_pasta_ok(p_pasta text)
returns boolean language plpgsql stable security definer set search_path to 'public' as $$
begin
  if p_pasta = 'segmentos' then return public.is_equipe(); end if;
  return public.pode_ver(p_pasta::uuid);
exception when others then
  return false;
end $$;

-- Cabeçalho da vendedora: a foto do segmento da loja (o link não tem login).
create or replace function public.vez_capa(p_token uuid)
returns text language sql stable security definer set search_path to 'public' as $$
  -- Sem foto subida pela equipe, "padrao:<segmento>" (a foto que vem com o Hub, quando o segmento tem).
  select coalesce((select valor from public.hub_config where chave = 'fotos_segmento')
         ->> public.segmento_capa_de(p.segmento_capa, p.segmento, p.loja),
         'padrao:' || public.segmento_capa_de(p.segmento_capa, p.segmento, p.loja))
  from public.vez_quem(p_token) q join public.portais p on p.id = q.portal_id
$$;
