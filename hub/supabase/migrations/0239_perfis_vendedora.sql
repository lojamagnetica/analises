-- Login de vendedora: acesso de envios de uma pessoa do time, travado na loja dela (loja_acesso).
-- Sem boletos, sem corrigir/excluir caixa e relatórios, sem editar o Mural; no Fale com a Camilla
-- vê só as conversas que ela mesma abriu. Marcado na Equipe > portal > Quem acessa.
set lock_timeout = '8s';
alter table perfis add column if not exists vendedora boolean not null default false;
comment on column perfis.vendedora is 'Login de vendedora (com so_caixa): só a loja dela (loja_acesso), sem boletos, sem corrigir/excluir caixa e relatórios, sem editar o Mural; no Fale com a Camilla vê só as conversas dela.';
