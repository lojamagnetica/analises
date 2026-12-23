-- Regra 1 + Estoque (23/12/2026): relatório cortado em mais de 99 partes ("_parte100" em diante) não era reconhecido
-- como parte: cada parte virava uma foto de estoque separada (caso de um PDF de 977 páginas). Agora parte = 2 ou mais
-- dígitos. A foto guarda o total do rodapé do relatório (para conferir a soma) e quem leu (código ou modelo).
set lock_timeout = '8s';

alter table public.loja_estoque_foto add column if not exists total_relatorio_custo numeric;
alter table public.loja_estoque_foto add column if not exists total_relatorio_venda numeric;
alter table public.loja_estoque_foto add column if not exists lido_por text;

create or replace function public.estoque_foto_conta_partes() returns trigger language plpgsql security definer set search_path to 'public' as $function$
declare t int; l int; f int;
begin
  select count(*),
         count(*) filter (where coalesce(r.motivo, '') !~ '^(fila|corte):' and coalesce(r.motivo, '') !~ '^(Parte não lida|O arquivo não abriu|Não foi possível cortar|Parada:)'),
         count(*) filter (where coalesce(r.motivo, '') ~ '^(Parte não lida|O arquivo não abriu|Não foi possível cortar|Parada:)')
    into t, l, f
  from loja_relatorios_lidos r
  where left(r.arquivo, length(new.arquivo)) = new.arquivo and substr(r.arquivo, length(new.arquivo) + 1) ~ '^_parte\d{2,}\.[A-Za-z]+$';
  new.partes_total := t; new.partes_lidas := l; new.partes_falhas := f;
  new.completa := t = 0 or l = t;
  new.lista_completa := coalesce(new.pecas, 0) > 0 and coalesce(new.pecas_listadas, 0) >= 0.98 * new.pecas;
  return new;
end $function$;

create or replace function public.relatorio_parte_reconta_estoque() returns trigger language plpgsql security definer set search_path to 'public' as $function$
begin
  if new.arquivo ~ '_parte\d{2,}\.[A-Za-z]+$' then
    update loja_estoque_foto set partes_total = partes_total
    where arquivo = regexp_replace(new.arquivo, '_parte\d{2,}\.[A-Za-z]+$', '');
  end if;
  return new;
end $function$;
