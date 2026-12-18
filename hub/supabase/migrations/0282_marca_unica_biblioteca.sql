-- Conteúdo (18/12/2026): marca numa fonte só e biblioteca de modelos por segmento e objetivo.
-- 1) Kit único: loja_marca_kit passa a guardar também a identidade do Montador (logo, cores por papel, letra, perfil).
--    Os kits que estavam em loja_montadores (coleção "Kit da marca") vêm para cá; as linhas antigas ficam (nada é apagado),
--    mas o Hub deixa de ler e de gravar nelas.
-- 2) Biblioteca: cada design declara o objetivo, a capa (imagem do design original), a origem (canva ou print),
--    a situação (revisar, aprovado, devolvido, nao_reproduzivel), o motivo e o mapa das áreas trocáveis.
--    Os designs que já existem ficam "aprovado": nenhum muda para a loja.
set lock_timeout = '8s';

alter table public.loja_marca_kit add column if not exists identidade jsonb;
comment on column public.loja_marca_kit.identidade is 'Fonte única da marca no Hub: logo (logo_img), cores por papel, letra, perfil. Lida pelo Montador, pelas campanhas e pelas peças.';

insert into public.loja_marca_kit (portal_id, identidade, updated_at)
select distinct on (m.portal_id) m.portal_id, m.identidade, now()
  from public.loja_montadores m
 where m.colecao = 'Kit da marca' and m.ativo
 order by m.portal_id, m.updated_at desc nulls last
on conflict (portal_id) do update set identidade = coalesce(public.loja_marca_kit.identidade, excluded.identidade);

alter table public.modelos_design add column if not exists objetivo text check (objetivo in ('vender', 'desejo', 'prova', 'novidade'));
alter table public.modelos_design add column if not exists capa text;
alter table public.modelos_design add column if not exists origem text not null default 'canva' check (origem in ('canva', 'print'));
alter table public.modelos_design add column if not exists situacao text not null default 'aprovado' check (situacao in ('revisar', 'aprovado', 'devolvido', 'nao_reproduzivel'));
alter table public.modelos_design add column if not exists motivo text;
alter table public.modelos_design add column if not exists zonas jsonb;
alter table public.modelos_design add column if not exists original text;
alter table public.modelos_design add column if not exists revisado_por text;
alter table public.modelos_design add column if not exists revisado_em timestamptz;
alter table public.modelos_mes add column if not exists objetivo text check (objetivo in ('vender', 'desejo', 'prova', 'novidade'));

-- Objetivo sugerido pelo nome dos modelos que já existem (a equipe confere e troca na tela dos designs).
update public.modelos_design set objetivo = case
  when nome ~* '(pre[çc]o|promo|oferta|desconto|liquida|compre|r\$|leve|kit|look|produto|cole[çc][ãa]o|vitrine)' then 'vender'
  when nome ~* '(depoimento|cliente|avalia|prova|resultado|antes)' then 'prova'
  when nome ~* '(novidade|chegou|lan[çc]amento|bastidor|equipe|time|loja|contratando|aviso|hor[áa]rio)' then 'novidade'
  else 'desejo' end
 where objetivo is null;
update public.modelos_mes set objetivo = case
  when nome ~* '(pre[çc]o|promo|oferta|desconto|liquida|compre|r\$|leve|kit|look|produto|cole[çc][ãa]o|vitrine)' then 'vender'
  when nome ~* '(depoimento|cliente|avalia|prova|resultado|antes)' then 'prova'
  when nome ~* '(novidade|chegou|lan[çc]amento|bastidor|equipe|time|loja|contratando|aviso|hor[áa]rio)' then 'novidade'
  else 'desejo' end
 where objetivo is null;
