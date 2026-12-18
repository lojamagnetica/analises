-- Interligação dos dados (Etapa 1): os relatórios que a loja sobe viram dado estruturado (a subida continua igual).
-- O agente relatorio-ler lê cada arquivo na hora em que chega (gatilho relatorio_recebido e o porteiro do caixa)
-- e grava aqui. Arquivo que não dá para ler vira pendência da equipe ("relatório não legível"), nunca zero.
set lock_timeout = '8s';

-- Itens vendidos (relatório de vendas por produto do Fechamento): produto, quantidade, valor e dia.
create table if not exists public.loja_itens_vendidos (
  id uuid primary key default gen_random_uuid(),
  portal_id uuid not null references public.portais(id),
  loja text,
  dia date not null,
  produto text not null,
  codigo text,
  quantidade numeric not null default 0,
  valor numeric not null default 0,
  arquivo text not null,
  criado_em timestamptz not null default now()
);
create index if not exists loja_itens_vendidos_portal on public.loja_itens_vendidos (portal_id, dia);
create index if not exists loja_itens_vendidos_produto on public.loja_itens_vendidos (portal_id, coalesce(codigo, produto));
alter table public.loja_itens_vendidos enable row level security;
create policy loja_itens_vendidos_ver on public.loja_itens_vendidos for select to authenticated using (public.pode_ver(portal_id));

-- Foto do estoque (relatório de estoque): valor a custo e a venda, peças e a posição por produto.
create table if not exists public.loja_estoque_foto (
  id uuid primary key default gen_random_uuid(),
  portal_id uuid not null references public.portais(id),
  loja text,
  data date not null,
  valor_custo numeric,
  valor_venda numeric,
  pecas numeric,
  produtos int,
  arquivo text not null unique,
  criado_em timestamptz not null default now()
);
create index if not exists loja_estoque_foto_portal on public.loja_estoque_foto (portal_id, data desc);
alter table public.loja_estoque_foto enable row level security;
create policy loja_estoque_foto_ver on public.loja_estoque_foto for select to authenticated using (public.pode_ver(portal_id));

create table if not exists public.loja_estoque_posicao (
  foto_id uuid not null references public.loja_estoque_foto(id) on delete cascade,
  portal_id uuid not null references public.portais(id),
  produto text not null,
  codigo text,
  quantidade numeric,
  custo numeric,
  venda numeric,
  ultima_entrada date
);
create index if not exists loja_estoque_posicao_foto on public.loja_estoque_posicao (foto_id);
alter table public.loja_estoque_posicao enable row level security;
create policy loja_estoque_posicao_ver on public.loja_estoque_posicao for select to authenticated using (public.pode_ver(portal_id));

-- Foto do crediário (contas a receber): total, vencido por faixa, recebido na semana e quem está em atraso.
create table if not exists public.loja_crediario_foto (
  id uuid primary key default gen_random_uuid(),
  portal_id uuid not null references public.portais(id),
  loja text,
  data date not null,
  a_receber numeric,
  vencido_1_30 numeric,
  vencido_31_60 numeric,
  vencido_60 numeric,
  recebido_semana numeric,
  atrasados jsonb not null default '[]'::jsonb,   -- [{nome, whatsapp, valor, dias}]
  arquivo text not null unique,
  criado_em timestamptz not null default now()
);
create index if not exists loja_crediario_foto_portal on public.loja_crediario_foto (portal_id, data desc);
alter table public.loja_crediario_foto enable row level security;
create policy loja_crediario_foto_ver on public.loja_crediario_foto for select to authenticated using (public.pode_ver(portal_id));

-- Cada arquivo lido (ou não): o que era, se deu para ler e o que virou. Evita ler duas vezes e mostra o "não legível".
create table if not exists public.loja_relatorios_lidos (
  arquivo text primary key,
  portal_id uuid not null references public.portais(id),
  tipo text,            -- vendas_produtos | pagamentos | estoque | crediario | clientes | outro
  legivel boolean not null,
  motivo text,
  linhas int,
  lido_em timestamptz not null default now()
);
alter table public.loja_relatorios_lidos enable row level security;
create policy loja_relatorios_lidos_ver on public.loja_relatorios_lidos for select to authenticated using (public.pode_ver(portal_id));

-- O gatilho: relatório de estoque, crediário ou vendas por produto que chega na pasta da gestão (semana, mês) ou do
-- Diagnóstico. O caixa (caixa_*) é lido pelo porteiro (arquivo-recebido), depois de conferir a loja.
create or replace function public.relatorio_recebido()
returns trigger language plpgsql security definer set search_path = public, extensions as $$
begin
  if new.bucket_id = 'relatorios' and new.name !~* '\.txt$' and (
       new.name ~ '^[0-9a-f-]{36}/gestao/[^/]+/[^/]+/(estoque_linha|crediario_semana|estoque_marca|contas_receber|mais_vendidos|lista_vendas|vendas_cliente)__'
    or new.name ~ '^[0-9a-f-]{36}/\d{13}-(estoque|receber|clientes)__') then
    perform net.http_post(
      url := 'https://gnbjberxugnqzbxvzinh.supabase.co/functions/v1/relatorio-ler',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-aviso', (select decrypted_secret from vault.decrypted_secrets where name = 'aviso_chave')),
      body := jsonb_build_object('caminho', new.name), timeout_milliseconds := 30000);
  end if;
  return new;
exception when others then
  raise warning 'relatorio_recebido: %', sqlerrm;
  return new;
end $$;
drop trigger if exists relatorio_recebido on storage.objects;
create trigger relatorio_recebido after insert on storage.objects for each row execute function public.relatorio_recebido();
