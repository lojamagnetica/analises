-- Segmento da loja com várias opções (aprovado pela Camilla em 23/12/2026).
-- portais.segmentos: os segmentos da loja (feminino, moda_intima, masculino, infantil, calcados, acessorios).
-- O principal continua em portais.segmento_capa (é ele que define a foto do topo do Início e do aplicativo).
-- Começa igual ao segmento da foto de hoje, para nenhuma loja mudar no dia.
set lock_timeout = '8s';
alter table public.portais add column if not exists segmentos text[] not null default '{}';
update public.portais set segmentos = array[public.segmento_capa_de(segmento_capa, segmento, loja)]
where coalesce(array_length(segmentos, 1), 0) = 0;
