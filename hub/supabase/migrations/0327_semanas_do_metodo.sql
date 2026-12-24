-- Etapa C: a semana do método (rascunho preparado pelo sistema, liberado pela Camilla) vira item do Plano Mensal
-- com origem "semana". Só um valor a mais na regra existente (sem campo novo).
set lock_timeout = '8s';
alter table public.plano_mensal_itens drop constraint if exists plano_mensal_itens_origem_check;
alter table public.plano_mensal_itens add constraint plano_mensal_itens_origem_check check (origem = any (array['manual','diagnostico','plano_2026','decisao','semana']));
