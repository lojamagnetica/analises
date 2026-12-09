-- Login pessoal da vendedora: liga o perfil à pessoa do time (loja_equipe) para o "Meu dia"
-- abrir o mesmo painel do link pessoal (/vez) sem precisar do link.
alter table perfis add column if not exists equipe_id uuid references loja_equipe(id) on delete set null;
comment on column perfis.equipe_id is 'Pessoa do time (loja_equipe) dona deste login de vendedora: o Meu dia abre o painel dela.';

-- O link pessoal de quem está logado (só o dela).
create or replace function meu_vez_token() returns text
language sql stable security definer set search_path = public as $$
  select e.vez_token::text from perfis p join loja_equipe e on e.id = p.equipe_id
  where p.id = auth.uid() and p.vendedora and e.ativo is not false
$$;
revoke all on function meu_vez_token() from public;
grant execute on function meu_vez_token() to authenticated;
