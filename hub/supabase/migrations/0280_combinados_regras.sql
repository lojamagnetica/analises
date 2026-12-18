-- Caso 5: sistema de combinados.
-- 1) Dono executável: combinado no nome da Camilla só com marcação explícita (excecao_camilla); sem ela nasce em rascunho.
-- 2) "Impacta" obrigatório nos combinados da loja: sem resposta nasce e fica em rascunho (a loja não vê),
--    inclusive depois das 48h da reunião gravada (decisão 1a de 18/12/2026). Os antigos não mudam.
-- 3) Baixa pela entrega: combinado ligado a uma entrega (origem do "O que você recebeu") fecha sozinho quando ela é
--    liberada, com a evidência registrada.
-- 4) Vencido renegocia: histórico de refazer (novo prazo) e cancelar (com motivo); nada é cancelado sozinho.
-- Nenhum dado existente é apagado nem reclassificado.
set lock_timeout = '8s';

alter table public.loja_combinados add column if not exists excecao_camilla boolean not null default false;
alter table public.loja_combinados add column if not exists vinculo_origem text;  -- origem em loja_entregas (material, leitura, plano, diagnostico…)
alter table public.loja_combinados add column if not exists vinculo_id text;      -- origem_id em loja_entregas; vazio = a próxima entrega dessa origem
alter table public.loja_combinados add column if not exists evidencia text;       -- o que foi liberado e quando (baixa automática)
alter table public.loja_combinados add column if not exists historico jsonb not null default '[]'::jsonb;
comment on column public.loja_combinados.excecao_camilla is 'A Camilla marcou de propósito que ela mesma faz. Sem isso, combinado no nome dela fica em rascunho.';

-- Regra de origem (vale para qualquer caminho: telas, reunião gravada, 48h). Os automáticos de domingo já nascem com impacta.
create or replace function public.combinado_regra_origem() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if coalesce(new.status, 'aberto') = 'aberto'
       and ((new.quem = 'camilla' and not coalesce(new.excecao_camilla, false)) or (new.quem = 'loja' and new.impacta is null)) then
      new.status := 'rascunho';
    end if;
    return new;
  end if;
  -- Liberar (rascunho → aberto) só com dono executável e impacta respondido. Senão continua em rascunho.
  if old.status = 'rascunho' and new.status = 'aberto'
     and ((new.quem = 'camilla' and not coalesce(new.excecao_camilla, false)) or (new.quem = 'loja' and new.impacta is null)) then
    new.status := 'rascunho';
  end if;
  return new;
end $$;
drop trigger if exists combinado_regra_origem on public.loja_combinados;
create trigger combinado_regra_origem before insert or update of status on public.loja_combinados
  for each row execute function public.combinado_regra_origem();

-- Baixa pela entrega: a entrega liberada fecha os combinados abertos ligados a ela, com a evidência.
create or replace function public.combinado_baixa_entrega() returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.loja_combinados c
     set status = 'feito', feito_em = now(), feito_por = 'Hub (entrega liberada)',
         evidencia = 'Liberado no Hub: ' || new.titulo || ' em ' || to_char(new.entregue_em at time zone 'America/Recife', 'DD/MM/YYYY "às" HH24:MI'),
         historico = c.historico || jsonb_build_array(jsonb_build_object('em', now(), 'por', 'Hub', 'acao', 'feito_por_evidencia', 'entrega', new.titulo, 'origem', new.origem, 'origem_id', new.origem_id))
   where c.portal_id = new.portal_id and c.status = 'aberto' and c.vinculo_origem = new.origem
     and (c.vinculo_id = new.origem_id or (coalesce(c.vinculo_id, '') = '' and c.created_at <= new.entregue_em + interval '1 day'));
  return new;
end $$;
drop trigger if exists combinado_baixa_entrega on public.loja_entregas;
create trigger combinado_baixa_entrega after insert on public.loja_entregas
  for each row execute function public.combinado_baixa_entrega();
