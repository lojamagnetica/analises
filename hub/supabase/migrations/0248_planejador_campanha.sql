-- Planejador de campanha (Vendas): a loja escolhe o Dia D, a antecipação e a janela da oferta,
-- o Hub monta a régua e o quadro dos dias e salva como campanha em RASCUNHO.
-- A loja só lê e mexe nas campanhas que ela planejou e que ainda estão em rascunho (pelas funções abaixo);
-- a Camilla revisa em "Para revisar" e libera, e aí ela vira a "Sua campanha" de sempre.
set lock_timeout = '8s';

alter table loja_campanhas add column if not exists planejada boolean not null default false;
alter table loja_campanhas add column if not exists plano jsonb not null default '{}'::jsonb;

-- Salvar (criar ou atualizar) a campanha planejada. Depois de liberada, só a equipe muda.
create or replace function public.campanha_planejar(
  p_portal uuid, p_id uuid, p_nome text, p_chamada text, p_preparo date, p_inicio date, p_fim date,
  p_antes jsonb, p_dias jsonb, p_plano jsonb
) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare v uuid;
begin
  if not pode_ver(p_portal) then raise exception 'Sem acesso a esta loja'; end if;
  if coalesce(trim(p_nome), '') = '' then raise exception 'Dê um nome à campanha'; end if;
  if p_inicio is null or p_fim is null or p_fim < p_inicio then raise exception 'Confira as datas da campanha'; end if;
  if p_id is null then
    insert into loja_campanhas (portal_id, nome, chamada, preparo_desde, inicio, fim, antes, dias, abas, status, planejada, plano)
    values (p_portal, trim(p_nome), coalesce(p_chamada, ''), coalesce(p_preparo, p_inicio), p_inicio, p_fim,
            coalesce(p_antes, '[]'), coalesce(p_dias, '{}'), '{antes,semanas}', 'rascunho', true, coalesce(p_plano, '{}'))
    returning id into v;
  else
    update loja_campanhas set nome = trim(p_nome), chamada = coalesce(p_chamada, ''), preparo_desde = coalesce(p_preparo, p_inicio),
           inicio = p_inicio, fim = p_fim, antes = coalesce(p_antes, '[]'), dias = coalesce(p_dias, '{}'),
           plano = coalesce(p_plano, '{}'), updated_at = now()
     where id = p_id and portal_id = p_portal and planejada and (status = 'rascunho' or is_equipe())
    returning id into v;
    if v is null then raise exception 'Esta campanha já foi liberada: peça a mudança à Camilla'; end if;
  end if;
  return v;
end $$;

-- As campanhas que a loja planejou (rascunho ou liberada), para listar e abrir no planejador.
create or replace function public.campanhas_planejadas(p_portal uuid)
returns setof loja_campanhas
language sql stable security definer set search_path to 'public' as $$
  select * from loja_campanhas where portal_id = p_portal and planejada and pode_ver(p_portal) order by inicio desc
$$;

-- Excluir uma campanha planejada que ainda está em rascunho (a loja pode errar).
create or replace function public.campanha_planejada_excluir(p_id uuid)
returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  delete from loja_campanhas where id = p_id and planejada and status = 'rascunho' and pode_ver(portal_id);
  if not found then raise exception 'Não deu para excluir: a campanha já foi liberada'; end if;
end $$;

grant execute on function public.campanha_planejar(uuid, uuid, text, text, date, date, date, jsonb, jsonb, jsonb) to authenticated;
grant execute on function public.campanhas_planejadas(uuid) to authenticated;
grant execute on function public.campanha_planejada_excluir(uuid) to authenticated;
