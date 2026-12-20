-- LEITURA TOTAL DO ESTOQUE (regra geral, todas as lojas). Parados, estoque por marca e qualquer análise de produto do
-- estoque só existem com a lista inteira lida: a soma das peças da lista (loja_estoque_posicao) cobre pelo menos 98%
-- das peças do relatório (loja_estoque_foto.pecas). Abaixo disso a tela diz "aguardando a leitura completa" e não
-- mostra número de amostra.
-- Quando a leitura do arquivo inteiro não traz todas as linhas (relatório grande), o Hub lê a LISTA em partes de 5
-- páginas (arquivo virtual "<original>__lista.<ext>" na fila de corte): as partes só acrescentam linhas à foto do
-- arquivo original; o valor e as peças totais continuam os do relatório (número já conferido não muda).

alter table public.loja_estoque_foto
  add column if not exists pecas_listadas numeric not null default 0,
  add column if not exists lista_completa boolean not null default false;

-- A foto recalcula se a lista está completa sempre que muda (junto com a conta das partes do 0310).
create or replace function public.estoque_foto_conta_partes() returns trigger language plpgsql security definer set search_path = public as $$
declare t int; l int; f int;
begin
  select count(*),
         count(*) filter (where coalesce(r.motivo, '') !~ '^(fila|corte):' and coalesce(r.motivo, '') !~ '^(Parte não lida|O arquivo não abriu|Não foi possível cortar)'),
         count(*) filter (where coalesce(r.motivo, '') ~ '^(Parte não lida|O arquivo não abriu|Não foi possível cortar)')
    into t, l, f
  from loja_relatorios_lidos r
  where left(r.arquivo, length(new.arquivo)) = new.arquivo and substr(r.arquivo, length(new.arquivo) + 1) ~ '^_parte\d{2}\.[A-Za-z]+$';
  new.partes_total := t; new.partes_lidas := l; new.partes_falhas := f;
  new.completa := t = 0 or l = t;
  new.lista_completa := coalesce(new.pecas, 0) > 0 and coalesce(new.pecas_listadas, 0) >= 0.98 * new.pecas;
  return new;
end $$;

-- Linhas da lista entraram ou saíram: a foto soma de novo as peças listadas.
create or replace function public.estoque_posicao_soma() returns trigger language plpgsql security definer set search_path = public as $$
begin
  update loja_estoque_foto f set pecas_listadas = coalesce((select sum(greatest(coalesce(p.quantidade, 0), 0)) from loja_estoque_posicao p where p.foto_id = f.id), 0)
  where f.id in (select distinct foto_id from novas);
  return null;
end $$;
create or replace function public.estoque_posicao_soma_del() returns trigger language plpgsql security definer set search_path = public as $$
begin
  update loja_estoque_foto f set pecas_listadas = coalesce((select sum(greatest(coalesce(p.quantidade, 0), 0)) from loja_estoque_posicao p where p.foto_id = f.id), 0)
  where f.id in (select distinct foto_id from velhas);
  return null;
end $$;
do $$ begin
  create trigger loja_estoque_posicao_soma after insert on public.loja_estoque_posicao
    referencing new table as novas for each statement execute function public.estoque_posicao_soma();
exception when duplicate_object then null; end $$;
do $$ begin
  create trigger loja_estoque_posicao_soma_del after delete on public.loja_estoque_posicao
    referencing old table as velhas for each statement execute function public.estoque_posicao_soma_del();
exception when duplicate_object then null; end $$;

-- Corte da LISTA: o arquivo virtual "<original>__lista.<ext>" baixa o original e corta em partes; o original não muda.
create or replace function public.relatorios_fila_cortar() returns integer
language plpgsql security definer set search_path = public, extensions as $$
declare r record; tent int; dt text; destino text; origem text; lista boolean;
begin
  if exists (select 1 from public.loja_relatorios_lidos where motivo like 'corte: tentativa%' and lido_em > now() - interval '3 minutes') then return 0; end if;
  select arquivo, motivo into r from public.loja_relatorios_lidos
  where motivo like 'corte:%' and (motivo not like 'corte: tentativa%' or lido_em <= now() - interval '3 minutes')
  order by lido_em, arquivo limit 1;
  if r.arquivo is null then return 0; end if;
  tent := coalesce(substring(r.motivo from 'tentativa (\d+)')::int, 0);
  dt := substring(r.motivo from 'data (\d{4}-\d{2}-\d{2})');
  lista := r.arquivo ~ '__lista\.[A-Za-z]+$';
  if tent >= 3 then
    update public.loja_relatorios_lidos set legivel = false, motivo = 'Não foi possível cortar o arquivo em partes (3 tentativas).', lido_em = now() where arquivo = r.arquivo;
    return 0;
  end if;
  update public.loja_relatorios_lidos set motivo = 'corte: tentativa ' || (tent + 1) || coalesce(' · data ' || dt, ''), lido_em = now() where arquivo = r.arquivo;
  if lista then
    origem := regexp_replace(r.arquivo, '__lista(\.[A-Za-z]+)$', '\1');
    destino := r.arquivo;
  else
    origem := r.arquivo;
    destino := regexp_replace(r.arquivo, '__(\d{13})-', '__' || ((substring(r.arquivo from '__(\d{13})-'))::bigint + 10000000 + tent)::text || '-');
  end if;
  perform net.http_post(
    url := 'https://gnbjberxugnqzbxvzinh.supabase.co/functions/v1/drive-importar',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || (select valor from public.chaves_internas where nome = 'anon'), 'x-hub-interno', (select valor from public.chaves_internas where nome = 'diagnostico')),
    body := jsonb_build_object('dividir', jsonb_build_object('de', origem, 'destino', destino, 'paginas', 5, 'linhas', 300, 'lista', lista) || case when dt is not null then jsonb_build_object('data', dt) else '{}'::jsonb end),
    timeout_milliseconds := 180000);
  return 1;
end $$;
revoke all on function public.relatorios_fila_cortar() from public, anon, authenticated;

-- Pede a leitura total da lista de uma foto (a lista atual sai; as partes trazem todas as linhas).
create or replace function public.estoque_pedir_lista_completa(p_foto uuid) returns text
language plpgsql security definer set search_path = public as $$
declare f loja_estoque_foto%rowtype; virtual text;
begin
  select * into f from loja_estoque_foto where id = p_foto;
  if not found or f.arquivo !~ '\.[A-Za-z]+$' or f.lista_completa then return null; end if;
  virtual := regexp_replace(f.arquivo, '(\.[A-Za-z]+)$', '__lista\1');
  delete from loja_estoque_posicao where foto_id = p_foto;
  insert into loja_relatorios_lidos (arquivo, portal_id, tipo, legivel, motivo, linhas, lido_em)
  values (virtual, f.portal_id, 'estoque', true, 'corte: lista completa · data ' || f.data, 0, now() - interval '1 hour')
  on conflict (arquivo) do update set motivo = excluded.motivo, legivel = true, lido_em = excluded.lido_em;
  return virtual;
end $$;
revoke all on function public.estoque_pedir_lista_completa(uuid) from public, anon, authenticated;
grant execute on function public.estoque_pedir_lista_completa(uuid) to service_role;

-- Fotos que já existem: somar a lista agora.
update public.loja_estoque_foto f set pecas_listadas = coalesce((select sum(greatest(coalesce(p.quantidade, 0), 0)) from public.loja_estoque_posicao p where p.foto_id = f.id), 0);
