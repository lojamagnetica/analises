-- Regra 1 (extração é código, 23/12/2026): planilha de estoque somada por script no relatorio-ler.
-- Liga loja a loja (piloto + controle) pela chave hub_config "extracao_codigo"; "todas": true libera a frota
-- só com OK da Camilla. Os ids dos portais são gravados direto no banco (dado de cliente fica fora do repositório).
-- insert into hub_config (chave, valor) values ('extracao_codigo', jsonb_build_object('todas', false, 'portais', jsonb_build_array('<piloto>', '<controle>')))
-- on conflict (chave) do update set valor = excluded.valor;
select 1;
