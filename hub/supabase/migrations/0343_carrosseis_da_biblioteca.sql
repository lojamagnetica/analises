-- Carrosséis de verdade no Montador (plano aprovado pela Camilla em 23/12/2026).
-- Um carrossel é uma unidade: as telas, em ordem (capa → desenvolvimento → fechamento), apontando para peças que já
-- existem na biblioteca (fonte 'design' = modelos_design) ou nas datas comemorativas (fonte 'data' = modelos_datas).
-- Nasce em 'revisar' (fila "Prontos para revisar" da equipe); a loja só vê o 'aprovado'. Peça de carrossel aprovado
-- sai da lista de imagem única da loja. Nada se apaga: 'devolvido' e 'desfeito' ficam guardados.
set lock_timeout = '8s';

create table if not exists public.modelos_carrossel (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  colecao text not null,
  fonte text not null default 'design' check (fonte in ('design', 'data')),
  pecas uuid[] not null default '{}',
  situacao text not null default 'revisar' check (situacao in ('revisar', 'aprovado', 'devolvido', 'desfeito')),
  motivo text,
  ordem int not null default 0,
  origem text not null default 'recomposto',
  criado_em timestamptz not null default now(),
  revisado_por text,
  revisado_em timestamptz
);
alter table public.modelos_carrossel enable row level security;
drop policy if exists modelos_carrossel_ler on public.modelos_carrossel;
create policy modelos_carrossel_ler on public.modelos_carrossel for select to authenticated using (situacao = 'aprovado' or public.is_equipe());
drop policy if exists modelos_carrossel_equipe on public.modelos_carrossel;
create policy modelos_carrossel_equipe on public.modelos_carrossel for all to authenticated using (public.is_equipe()) with check (public.is_equipe());

-- As telas de um carrossel da biblioteca, pela ordem das peças dentro da coleção.
create or replace function pg_temp.telas(p_colecao text, p_ordens int[]) returns uuid[] language sql as $$
  select coalesce(array_agg(d.id order by o.i), '{}') from unnest(p_ordens) with ordinality o(ordem, i)
  join public.modelos_design d on d.colecao = p_colecao and d.ordem = o.ordem and d.situacao = 'aprovado'
$$;
create or replace function pg_temp.telas_data(p_data text, p_nomes text[]) returns uuid[] language sql as $$
  select coalesce(array_agg(d.id order by o.i), '{}') from unnest(p_nomes) with ordinality o(nome, i)
  join public.modelos_datas d on d.data_comemorativa = p_data and d.nome = o.nome
$$;

insert into public.modelos_carrossel (nome, colecao, fonte, pecas, ordem)
select v.nome, v.colecao, 'design', pg_temp.telas(v.colecao, v.ordens), v.ordem
from (values
  ('Apresentação da coleção', 'Coleção Classy', array[1,6,5,14], 1),
  ('Dica de estilo', 'Coleção Classy', array[8,12,4,11], 2),
  ('Look em destaque', 'Coleção Classy', array[2,3,13,19], 3),
  ('Frase e conexão', 'Coleção Classy', array[10,16,7], 4),
  ('Lançamento', 'Coleção Loja', array[1,2,3,8], 1),
  ('Peças numeradas', 'Coleção Loja', array[6,4,9,20], 2),
  ('Estilo', 'Coleção Loja', array[17,5,11,19], 3),
  ('Oferta', 'Coleção Loja', array[14,15,16,13], 4),
  ('Coleção', 'Coleção Fitness', array[1,2,14,10], 1),
  ('Lançamento', 'Coleção Fitness', array[9,3,5], 2),
  ('Conexão', 'Coleção Fitness', array[6,4,13,7], 3),
  ('Novidade', 'Coleção Infantil', array[1,3,13,11], 1),
  ('Dica', 'Coleção Infantil', array[4,12,14,21], 2),
  ('A loja', 'Coleção Infantil', array[20,8,15,19], 3),
  ('Lançamento', 'Coleção Semijoias', array[13,21,26,8], 1),
  ('Coleção', 'Coleção Semijoias', array[1,19,18,27], 2),
  ('Dicas', 'Coleção Semijoias', array[12,7,2,31], 3),
  ('Perguntas', 'Coleção Semijoias', array[6,17,33], 4),
  ('Prova', 'Coleção Semijoias', array[25,37,11], 5),
  ('Promoção', 'Coleção Semijoias', array[34,30,10], 6),
  ('Passo a passo', 'Trend Edit', array[1,14,13,11], 1),
  ('Guia de presentes', 'Fim de ano', array[5,11,7,15], 1),
  ('Retrospectiva', 'Fim de ano', array[3,2,17], 2)
) v(nome, colecao, ordens, ordem)
where not exists (select 1 from public.modelos_carrossel c where c.colecao = v.colecao and c.nome = v.nome);

insert into public.modelos_carrossel (nome, colecao, fonte, pecas, ordem)
select v.nome, 'Dia das Mães', 'data', pg_temp.telas_data('Dia das Mães', v.nomes), v.ordem
from (values
  ('Homenagem', array['Capa lisa', 'Notas do celular', 'Cartão do Notas', 'Texto ao lado com seta'], 1),
  ('Oferta', array['Feliz dia, título grande', 'Oferta com botão', 'Preço em destaque'], 2)
) v(nome, nomes, ordem)
where not exists (select 1 from public.modelos_carrossel c where c.colecao = 'Dia das Mães' and c.nome = v.nome);

-- Horários da loja vão para a gaveta de Avisos (imagem única por formato).
update public.modelos_design set categoria = 'horarios' where colecao = 'Horários da loja' and categoria is null;
