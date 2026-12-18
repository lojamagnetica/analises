-- Reconverter um design (pedido da Camilla em 18/12/2026): o nome só é único entre os modelos ativos
-- (em revisão ou aprovados). Devolvido, não reproduzível e substituído não ocupam o nome, então o mesmo arquivo
-- pode ser reenviado. "Reconverter" cria a conversão nova e marca a antiga como substituida (nada é apagado).
set lock_timeout = '8s';
alter table public.modelos_design drop constraint if exists modelos_design_situacao_check;
alter table public.modelos_design add constraint modelos_design_situacao_check
  check (situacao in ('revisar', 'aprovado', 'devolvido', 'nao_reproduzivel', 'substituido'));
alter table public.modelos_design add column if not exists substituido_por uuid references public.modelos_design(id);
drop index if exists public.modelos_design_nome;
create unique index modelos_design_nome on public.modelos_design (colecao, nome) where situacao in ('revisar', 'aprovado');
