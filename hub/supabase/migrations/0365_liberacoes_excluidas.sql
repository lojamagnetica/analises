-- Revisar e liberar: "Excluir" tira o item das pendências sem apagar o trabalho. Fica guardado aqui quem tirou e quando,
-- e "Trazer de volta" preenche desfeito_em. A loja nunca lê esta tabela.
create table if not exists liberacoes_excluidas (
  chave text primary key,
  portal_id uuid references portais(id) on delete cascade,
  tipo text not null,
  titulo text not null,
  por text,
  em timestamptz not null default now(),
  desfeito_em timestamptz
);
alter table liberacoes_excluidas enable row level security;
drop policy if exists lib_excluidas_ler on liberacoes_excluidas;
create policy lib_excluidas_ler on liberacoes_excluidas for select using (is_equipe());
drop policy if exists lib_excluidas_criar on liberacoes_excluidas;
create policy lib_excluidas_criar on liberacoes_excluidas for insert with check (pode_aprovar());
drop policy if exists lib_excluidas_mudar on liberacoes_excluidas;
create policy lib_excluidas_mudar on liberacoes_excluidas for update using (pode_aprovar()) with check (pode_aprovar());
