-- Datas comemorativas no Montador de carrossel: modelos por data (Dia das Mães, Dia dos Pais, Estamos contratando…),
-- pelo menos 5 por data, com foto de exemplo em cada slide para a loja ver como fica antes de trocar pela dela.
-- segmento "Todos" vale para todas as lojas. Rascunho (liberado = false) até a Camilla liberar.
set lock_timeout = '8s';
create table if not exists public.modelos_datas (
  id uuid primary key default gen_random_uuid(),
  data_comemorativa text not null,
  segmento text not null default 'Todos',
  ordem int not null default 1,
  nome text not null,
  descricao text,
  referencia_url text,
  referencia_perfil text,
  curtidas int,
  comentarios int,
  slides jsonb not null default '[]'::jsonb,
  liberado boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists modelos_datas_data on public.modelos_datas (data_comemorativa, ordem);
alter table public.modelos_datas enable row level security;
drop policy if exists modelos_datas_ver on public.modelos_datas;
create policy modelos_datas_ver on public.modelos_datas for select using (public.is_equipe() or liberado);
drop policy if exists modelos_datas_equipe on public.modelos_datas;
create policy modelos_datas_equipe on public.modelos_datas for all
  using (public.is_equipe()) with check (public.is_equipe());

-- Dia das Mães: um modelo para cada post do pack do Canva, com o mesmo desenho (formatos pk_* em hub/lib/montador-pack.ts).
-- Rascunho. Fotos de exemplo (as do próprio pack do Canva) em hub/public/modelos/datas/dia-das-maes/ (a equipe troca em Equipe › Modelos de carrossel › Datas).
insert into public.modelos_datas (data_comemorativa, segmento, ordem, nome, descricao, slides, liberado)
select 'Dia das Mães', 'Todos', 1, 'Capa lisa', 'Post só de texto, no marrom do pack. Bom para abrir a semana do Dia das Mães.', '[{"tipo": "pk_capa", "kic": "", "tit": "Feliz dia|das mães.", "pre": "", "dica": "Sem foto"}]'::jsonb, false
where not exists (select 1 from public.modelos_datas where data_comemorativa = 'Dia das Mães' and nome = 'Capa lisa');
insert into public.modelos_datas (data_comemorativa, segmento, ordem, nome, descricao, slides, liberado)
select 'Dia das Mães', 'Todos', 2, 'Palavra ao fundo', 'Memória de filha com a palavra mãe ao fundo e o nome da loja, como um post pessoal. Gera compartilhamento.', '[{"tipo": "pk_palavra", "kic": "", "tit": "A lição que aprendi vendo *minha mãe cuidar* de todo mundo (menos dela mesma).", "pre": "mãe", "dica": "Troque pela foto da sua loja", "exemplo": "modelos/datas/dia-das-maes/canva-p02.jpg"}]'::jsonb, false
where not exists (select 1 from public.modelos_datas where data_comemorativa = 'Dia das Mães' and nome = 'Palavra ao fundo');
insert into public.modelos_datas (data_comemorativa, segmento, ordem, nome, descricao, slides, liberado)
select 'Dia das Mães', 'Todos', 3, 'Pergunta em preto e branco', 'Pergunta em amarelo sobre foto em preto e branco: convida a cliente a responder nos comentários.', '[{"tipo": "pk_pergunta", "kic": "", "tit": "Por que ser mãe foi a melhor coisa que me aconteceu?", "pre": "", "dica": "Troque pela foto da sua loja", "exemplo": "modelos/datas/dia-das-maes/canva-p04.jpg"}]'::jsonb, false
where not exists (select 1 from public.modelos_datas where data_comemorativa = 'Dia das Mães' and nome = 'Pergunta em preto e branco');
insert into public.modelos_datas (data_comemorativa, segmento, ordem, nome, descricao, slides, liberado)
select 'Dia das Mães', 'Todos', 4, 'Notas do celular', 'Parece uma nota do celular: texto curto e íntimo que a cliente se identifica e manda para a mãe.', '[{"tipo": "pk_notas", "kic": "", "tit": "O *hábito* da minha mãe que me irritava… e hoje repito igualzinho.", "pre": "", "dica": "Troque pela foto da sua loja", "exemplo": "modelos/datas/dia-das-maes/canva-p05.jpg"}]'::jsonb, false
where not exists (select 1 from public.modelos_datas where data_comemorativa = 'Dia das Mães' and nome = 'Notas do celular');
insert into public.modelos_datas (data_comemorativa, segmento, ordem, nome, descricao, slides, liberado)
select 'Dia das Mães', 'Todos', 5, 'Cartão do Notas', 'Cartão do Notas sobre a foto: abre um carrossel ou um vídeo com os conselhos.', '[{"tipo": "pk_notas_cartao", "kic": "", "tit": "Vou te falar *4 conselhos* que minha mãe deu e que só fizeram sentido anos depois.", "pre": "", "dica": "Troque pela foto da sua loja", "exemplo": "modelos/datas/dia-das-maes/canva-p06.jpg"}]'::jsonb, false
where not exists (select 1 from public.modelos_datas where data_comemorativa = 'Dia das Mães' and nome = 'Cartão do Notas');
insert into public.modelos_datas (data_comemorativa, segmento, ordem, nome, descricao, slides, liberado)
select 'Dia das Mães', 'Todos', 6, 'Frase com @', 'Frase de homenagem com o @ da loja no alto, em preto e branco.', '[{"tipo": "pk_arroba", "kic": "", "tit": "A minha mãe não sabia que era a minha *maior mentora*.", "pre": "", "dica": "Troque pela foto da sua loja", "exemplo": "modelos/datas/dia-das-maes/canva-p07.jpg"}]'::jsonb, false
where not exists (select 1 from public.modelos_datas where data_comemorativa = 'Dia das Mães' and nome = 'Frase com @');
insert into public.modelos_datas (data_comemorativa, segmento, ordem, nome, descricao, slides, liberado)
select 'Dia das Mães', 'Todos', 7, 'Texto ao lado com seta', 'Recado carinhoso ao lado da foto, com a seta chamando para arrastar.', '[{"tipo": "pk_lado", "kic": "", "tit": "Eu sei que você se cobra muito, mas eu quero te dizer algo muito importante hoje…", "pre": "", "dica": "Troque pela foto da sua loja", "exemplo": "modelos/datas/dia-das-maes/canva-p08.jpg"}]'::jsonb, false
where not exists (select 1 from public.modelos_datas where data_comemorativa = 'Dia das Mães' and nome = 'Texto ao lado com seta');
insert into public.modelos_datas (data_comemorativa, segmento, ordem, nome, descricao, slides, liberado)
select 'Dia das Mães', 'Todos', 8, 'Texto com traço', 'Frase da dona da loja sobre a mãe, com o nome e o @ da loja embaixo.', '[{"tipo": "pk_linha", "kic": "", "tit": "Se hoje eu tenho a minha loja, é por causa da minha mãe.", "pre": "", "dica": "Troque pela foto da sua loja", "exemplo": "modelos/datas/dia-das-maes/canva-p09.jpg"}]'::jsonb, false
where not exists (select 1 from public.modelos_datas where data_comemorativa = 'Dia das Mães' and nome = 'Texto com traço');
insert into public.modelos_datas (data_comemorativa, segmento, ordem, nome, descricao, slides, liberado)
select 'Dia das Mães', 'Todos', 9, 'Escrito à mão', 'Frase escrita à mão sobre foto em preto e branco, com um coração.', '[{"tipo": "pk_manuscrito", "kic": "", "tit": "esse é o dia das mães mais especial da minha vida.", "pre": "", "dica": "Troque pela foto da sua loja", "exemplo": "modelos/datas/dia-das-maes/canva-p10.jpg"}]'::jsonb, false
where not exists (select 1 from public.modelos_datas where data_comemorativa = 'Dia das Mães' and nome = 'Escrito à mão');
insert into public.modelos_datas (data_comemorativa, segmento, ordem, nome, descricao, slides, liberado)
select 'Dia das Mães', 'Todos', 10, 'Leia a legenda', 'Cartão com botão "Leia a legenda": a história vai na legenda e aumenta o tempo no post.', '[{"tipo": "pk_legenda", "kic": "", "tit": "Como uma frase da minha mãe virou *meu mantra* até hoje.", "pre": "Leia a legenda", "dica": "Troque pela foto da sua loja", "exemplo": "modelos/datas/dia-das-maes/canva-p11.jpg"}]'::jsonb, false
where not exists (select 1 from public.modelos_datas where data_comemorativa = 'Dia das Mães' and nome = 'Leia a legenda');
insert into public.modelos_datas (data_comemorativa, segmento, ordem, nome, descricao, slides, liberado)
select 'Dia das Mães', 'Todos', 11, 'Polaroids', 'Duas fotos de polaroid e uma carta escrita à mão para a mãe.', '[{"tipo": "pk_polaroid", "kic": "Dia das mães · com amor ·", "tit": "Uma carta aberta à minha mãe", "pre": "", "dica": "Troque pela foto da sua loja", "exemplo": "modelos/datas/dia-das-maes/canva-p12a.jpg", "exemplo2": "modelos/datas/dia-das-maes/canva-p12b.jpg"}]'::jsonb, false
where not exists (select 1 from public.modelos_datas where data_comemorativa = 'Dia das Mães' and nome = 'Polaroids');
insert into public.modelos_datas (data_comemorativa, segmento, ordem, nome, descricao, slides, liberado)
select 'Dia das Mães', 'Todos', 12, 'Texto no centro', 'Frase curta no centro da foto, com destaque em negrito.', '[{"tipo": "pk_centro", "kic": "", "tit": "Sentimentos de uma *mãe de primeira viagem* nesse dia tão especial.", "pre": "", "dica": "Troque pela foto da sua loja", "exemplo": "modelos/datas/dia-das-maes/canva-p13.jpg"}]'::jsonb, false
where not exists (select 1 from public.modelos_datas where data_comemorativa = 'Dia das Mães' and nome = 'Texto no centro');
insert into public.modelos_datas (data_comemorativa, segmento, ordem, nome, descricao, slides, liberado)
select 'Dia das Mães', 'Todos', 13, 'Data e palavra embaixo', 'Data no alto, mensagem com uma palavra em destaque e a palavra mãe grande embaixo.', '[{"tipo": "pk_data_palavra", "kic": "9 de maio|Dia das mães", "tit": "Que neste Dia das Mães possamos *honrar* aquela que nos ensinou o que é amar e cuidar.", "pre": "mãe", "dica": "Troque pela foto da sua loja", "exemplo": "modelos/datas/dia-das-maes/canva-p14.jpg"}]'::jsonb, false
where not exists (select 1 from public.modelos_datas where data_comemorativa = 'Dia das Mães' and nome = 'Data e palavra embaixo');
insert into public.modelos_datas (data_comemorativa, segmento, ordem, nome, descricao, slides, liberado)
select 'Dia das Mães', 'Todos', 14, 'Palavra escrita e data', '"mãe," escrito à mão e a homenagem embaixo, com a data.', '[{"tipo": "pk_virgula", "kic": "9 de maio|Dia das mães", "tit": "mãe,", "pre": "a nossa primeira professora, conselheira, enfermeira, heroína. *Parabéns pelo seu dia*", "dica": "Troque pela foto da sua loja", "exemplo": "modelos/datas/dia-das-maes/canva-p15.jpg"}]'::jsonb, false
where not exists (select 1 from public.modelos_datas where data_comemorativa = 'Dia das Mães' and nome = 'Palavra escrita e data');
insert into public.modelos_datas (data_comemorativa, segmento, ordem, nome, descricao, slides, liberado)
select 'Dia das Mães', 'Todos', 15, 'Texto em faixas', 'Mensagem em faixas sobre a foto e a palavra Mãe grande embaixo.', '[{"tipo": "pk_faixas", "kic": "9 de maio | *Dia das mães*", "tit": "Hoje o mundo faz|uma pausa para dizer:|*obrigado, mãe.*", "pre": "Mãe", "dica": "Troque pela foto da sua loja", "exemplo": "modelos/datas/dia-das-maes/canva-p16.jpg"}]'::jsonb, false
where not exists (select 1 from public.modelos_datas where data_comemorativa = 'Dia das Mães' and nome = 'Texto em faixas');
insert into public.modelos_datas (data_comemorativa, segmento, ordem, nome, descricao, slides, liberado)
select 'Dia das Mães', 'Todos', 16, 'Feliz dia, título grande', 'Feliz dia das Mães com o título grande e a mensagem embaixo.', '[{"tipo": "pk_feliz", "kic": "Feliz|dia das", "tit": "Mães", "pre": "O exemplo de amor, dedicação e bondade em nossas vidas!", "dica": "Troque pela foto da sua loja", "exemplo": "modelos/datas/dia-das-maes/canva-p17.jpg"}]'::jsonb, false
where not exists (select 1 from public.modelos_datas where data_comemorativa = 'Dia das Mães' and nome = 'Feliz dia, título grande');
insert into public.modelos_datas (data_comemorativa, segmento, ordem, nome, descricao, slides, liberado)
select 'Dia das Mães', 'Todos', 17, 'Título fino', 'Título fino em maiúsculas e uma mensagem para todas as mães.', '[{"tipo": "pk_titulo_fino", "kic": "9 de maio", "tit": "Dia das|mães", "pre": "Há *mães* em toda parte: nas tias, avós, madrinhas, amigas. Hoje, celebramos todas.", "dica": "Troque pela foto da sua loja", "exemplo": "modelos/datas/dia-das-maes/canva-p18.jpg"}]'::jsonb, false
where not exists (select 1 from public.modelos_datas where data_comemorativa = 'Dia das Mães' and nome = 'Título fino');
insert into public.modelos_datas (data_comemorativa, segmento, ordem, nome, descricao, slides, liberado)
select 'Dia das Mães', 'Todos', 18, 'Frase em serifa', 'Mensagem em letra serifada, com o fim em cor.', '[{"tipo": "pk_serifa", "kic": "9 de maio|Dia das mães", "tit": "Para todas as mães presentes, distantes, eternas. *Obrigado por tanto.*", "pre": "", "dica": "Troque pela foto da sua loja", "exemplo": "modelos/datas/dia-das-maes/canva-p19.jpg"}]'::jsonb, false
where not exists (select 1 from public.modelos_datas where data_comemorativa = 'Dia das Mães' and nome = 'Frase em serifa');
insert into public.modelos_datas (data_comemorativa, segmento, ordem, nome, descricao, slides, liberado)
select 'Dia das Mães', 'Todos', 19, 'Data na pílula', 'Data numa pílula e "Feliz dia das mães" grande, com o @ da loja.', '[{"tipo": "pk_pilula", "kic": "9 de maio", "tit": "mães", "pre": "Feliz|dia das", "dica": "Troque pela foto da sua loja", "exemplo": "modelos/datas/dia-das-maes/canva-p20.jpg"}]'::jsonb, false
where not exists (select 1 from public.modelos_datas where data_comemorativa = 'Dia das Mães' and nome = 'Data na pílula');
insert into public.modelos_datas (data_comemorativa, segmento, ordem, nome, descricao, slides, liberado)
select 'Dia das Mães', 'Todos', 20, 'Pílula em preto e branco', 'Frase em serifa sobre foto em preto e branco, com a data numa pílula.', '[{"tipo": "pk_pilula_pb", "kic": "9 de maio", "tit": "A força de uma *mãe* move|o mundo.", "pre": "", "dica": "Troque pela foto da sua loja", "exemplo": "modelos/datas/dia-das-maes/canva-p21.jpg"}]'::jsonb, false
where not exists (select 1 from public.modelos_datas where data_comemorativa = 'Dia das Mães' and nome = 'Pílula em preto e branco');
insert into public.modelos_datas (data_comemorativa, segmento, ordem, nome, descricao, slides, liberado)
select 'Dia das Mães', 'Todos', 21, 'Feliz dia escrito', '"feliz dia" escrito à mão, DAS MÃES em maiúsculas e a frase embaixo.', '[{"tipo": "pk_feliz_script", "kic": "9 de maio|Dia das mães", "tit": "Das mães", "pre": "Não há cargo mais nobre do que ser chamada de mãe.", "dica": "Troque pela foto da sua loja", "exemplo": "modelos/datas/dia-das-maes/canva-p22.jpg"}]'::jsonb, false
where not exists (select 1 from public.modelos_datas where data_comemorativa = 'Dia das Mães' and nome = 'Feliz dia escrito');
insert into public.modelos_datas (data_comemorativa, segmento, ordem, nome, descricao, slides, liberado)
select 'Dia das Mães', 'Todos', 22, 'Foto no quadro', 'Foto num quadro à esquerda e a homenagem ao lado, em fundo claro.', '[{"tipo": "pk_recorte", "kic": "9 de maio", "tit": "mães", "pre": "Hoje é dia de homenagear quem sempre nos ensinou o que é amor na prática.", "dica": "Troque pela foto da sua loja", "exemplo": "modelos/datas/dia-das-maes/canva-p23.jpg"}]'::jsonb, false
where not exists (select 1 from public.modelos_datas where data_comemorativa = 'Dia das Mães' and nome = 'Foto no quadro');
insert into public.modelos_datas (data_comemorativa, segmento, ordem, nome, descricao, slides, liberado)
select 'Dia das Mães', 'Todos', 23, 'Oferta com botão', 'Oferta do mês das mães com botão de chamada. Troque pelo que a loja oferece.', '[{"tipo": "pk_oferta", "kic": "Mês das mães", "tit": "Condições especiais em *todas* as peças.", "pre": "Chama no direct.", "dica": "Troque pela foto da sua loja", "exemplo": "modelos/datas/dia-das-maes/canva-p24.jpg"}]'::jsonb, false
where not exists (select 1 from public.modelos_datas where data_comemorativa = 'Dia das Mães' and nome = 'Oferta com botão');
insert into public.modelos_datas (data_comemorativa, segmento, ordem, nome, descricao, slides, liberado)
select 'Dia das Mães', 'Todos', 24, 'Preço em destaque', 'Preço em destaque num cartão: para combo ou presente com valor fechado.', '[{"tipo": "pk_combo", "kic": "Presentes especiais|de Dia das Mães", "tit": "R$ 249,90", "pre": "*Válido de 03 a 09/05", "dica": "Troque pela foto da sua loja", "exemplo": "modelos/datas/dia-das-maes/canva-p25.jpg"}]'::jsonb, false
where not exists (select 1 from public.modelos_datas where data_comemorativa = 'Dia das Mães' and nome = 'Preço em destaque');
