-- Estoque vigente: relatório grande entra em partes (…_parteNN.ext) e a foto soma as partes conforme são lidas.
-- Até a última parte ser lida, a foto é PARCIAL: não vira o número de cabeça (vale a última foto completa) e as telas
-- mostram "relatório de dd/mm em leitura: X de Y partes". Parte que não abriu ou não foi lida depois de 3 tentativas
-- vira falha visível (pendência da equipe), nunca zero silencioso. Página em branco conta como lida.

alter table public.loja_estoque_foto
  add column if not exists partes_total int not null default 0,
  add column if not exists partes_lidas int not null default 0,
  add column if not exists partes_falhas int not null default 0,
  add column if not exists completa boolean not null default true;

-- Conta as partes do arquivo inteiro na tabela de leituras e marca a foto como completa ou parcial.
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
  return new;
end $$;

create or replace trigger loja_estoque_foto_partes before insert or update on public.loja_estoque_foto
  for each row execute function public.estoque_foto_conta_partes();

-- Mudou a leitura de uma parte: recontar a foto do arquivo inteiro.
create or replace function public.relatorio_parte_reconta_estoque() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.arquivo ~ '_parte\d{2}\.[A-Za-z]+$' then
    update loja_estoque_foto set partes_total = partes_total
    where arquivo = regexp_replace(new.arquivo, '_parte\d{2}\.[A-Za-z]+$', '');
  end if;
  return new;
end $$;

create or replace trigger loja_relatorios_lidos_reconta_estoque after insert or update of motivo, legivel on public.loja_relatorios_lidos
  for each row execute function public.relatorio_parte_reconta_estoque();

-- Fotos que já existem: contar agora.
update public.loja_estoque_foto set partes_total = partes_total;
