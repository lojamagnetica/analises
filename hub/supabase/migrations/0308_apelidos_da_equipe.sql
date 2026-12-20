-- Cadastro único de pessoas: os outros nomes com que a pessoa aparece no sistema da loja e nos arquivos do caixa
-- (ex.: "Maria Clara" no sistema é a Clara do time). O caixa, o leitor de arquivos e o relatório ligam a venda à pessoa por eles.
alter table public.loja_equipe add column if not exists apelidos text[] not null default '{}';
comment on column public.loja_equipe.apelidos is 'Outros nomes da pessoa nos sistemas e arquivos do caixa (cadastro único).';
