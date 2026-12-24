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

-- Soma de uma parte no inteiro, com o inteiro travado (partes lidas ao mesmo tempo não perdem a soma).
create or replace function public.estoque_parte_somar(p_portal uuid, p_loja text, p_data date, p_inteiro text, p_custo numeric, p_venda numeric,
  p_pecas numeric, p_produtos int, p_lido_por text, p_rodape_custo numeric, p_rodape_venda numeric) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtext(p_inteiro));
  select id into v_id from loja_estoque_foto where arquivo = p_inteiro order by criado_em limit 1;
  if v_id is null then
    insert into loja_estoque_foto (portal_id, loja, data, arquivo, produtos, valor_custo, valor_venda, pecas, lido_por, total_relatorio_custo, total_relatorio_venda)
    values (p_portal, p_loja, p_data, p_inteiro, p_produtos, p_custo, p_venda, p_pecas, p_lido_por, p_rodape_custo, p_rodape_venda)
    returning id into v_id;
  else
    update loja_estoque_foto set
      valor_custo = case when valor_custo is null and p_custo is null then null else coalesce(valor_custo, 0) + coalesce(p_custo, 0) end,
      valor_venda = case when valor_venda is null and p_venda is null then null else coalesce(valor_venda, 0) + coalesce(p_venda, 0) end,
      pecas = case when pecas is null and p_pecas is null then null else coalesce(pecas, 0) + coalesce(p_pecas, 0) end,
      produtos = coalesce(produtos, 0) + coalesce(p_produtos, 0),
      total_relatorio_custo = coalesce(p_rodape_custo, total_relatorio_custo),
      total_relatorio_venda = coalesce(p_rodape_venda, total_relatorio_venda)
    where id = v_id;
  end if;
  return v_id;
end $$;
revoke all on function public.estoque_parte_somar(uuid, text, date, text, numeric, numeric, numeric, int, text, numeric, numeric) from public, anon, authenticated;
grant execute on function public.estoque_parte_somar(uuid, text, date, text, numeric, numeric, numeric, int, text, numeric, numeric) to service_role;
