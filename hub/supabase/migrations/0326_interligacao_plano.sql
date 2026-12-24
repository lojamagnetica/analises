-- Etapa A da interligação do Plano Mensal (aprovada pela Camilla em 22/12/2026).
set lock_timeout = '8s';

-- I1. O Placar não guarda cópia das metas por vendedora: a conferência pede a meta do mês no Plano Mensal (fonte única).
do $$ declare d text; novo text; begin
  select pg_get_functiondef('public.checklist_operacional(text,text)'::regprocedure) into d;
  novo := replace(d,
    $a$if not sem_equipe and jsonb_array_length(coalesce(c.metas_vendedora, '[]'::jsonb)) = 0 then falta := array_append(falta, ('Metas por vendedora.')::text); end if;$a$,
    $b$-- Meta do mês e metas por vendedora vêm do Plano Mensal (fonte única): o Placar não guarda cópia.
    if not exists (select 1 from loja_plano_mes pm where pm.portal_id = c.portal_id and pm.mes = to_char(current_date, 'YYYY-MM')
        and (exists (select 1 from jsonb_array_elements(coalesce(pm.dados->'canais', '[]'::jsonb)) ch where coalesce((ch->'faixas'->0->>'valor')::numeric, 0) > 0)
             or coalesce((pm.dados->>'base')::numeric, 0) > 0)) then
      falta := array_append(falta, ('A meta do mês no Plano Mensal (o Placar lê dela).')::text); end if;$b$);
  if novo <> d then execute novo; end if;
end $$;

-- I2. Venda de um mês, fonte única: caixa → relatório de vendas por produto (12/24 meses) → Diagnóstico (declarado).
create or replace function public.venda_do_mes(p_portal uuid, p_mes text, p_loja text default '')
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare de date := (p_mes || '-01')::date; ate date := ((p_mes || '-01')::date + interval '1 month - 1 day')::date; v numeric; d jsonb;
begin
  if coalesce(auth.role(), '') <> 'service_role' and not public.pode_ver(p_portal) then return null; end if;
  select sum(faturamento) into v from loja_caixa where portal_id = p_portal and dia between de and ate and (p_loja = '' or loja = p_loja);
  if coalesce(v, 0) > 0 then return jsonb_build_object('valor', round(v, 2), 'fonte', 'caixa', 'rotulo', 'Fechamento de caixa'); end if;
  select sum(valor) into v from loja_itens_vendidos where portal_id = p_portal and dia between de and ate and (p_loja = '' or loja = p_loja or loja is null);
  if coalesce(v, 0) > 0 then return jsonb_build_object('valor', round(v, 2), 'fonte', 'relatorio', 'rotulo', 'Relatório de vendas por produto'); end if;
  if p_loja = '' or (select count(distinct loja) from loja_caixa where portal_id = p_portal and loja is not null) <= 1 then
    for d in select x from loja_diagnostico g, jsonb_array_elements(coalesce(g.dados->'performance'->'meses', '[]'::jsonb)) x
      where g.portal_id = p_portal and g.status = 'liberada' loop
      if d->>'mes' = p_mes and coalesce((d->>'valor')::numeric, 0) > 0 then
        return jsonb_build_object('valor', round((d->>'valor')::numeric, 2), 'fonte', 'diagnostico', 'rotulo', 'Diagnóstico (declarado pela loja)'); end if;
    end loop;
  end if;
  return null;
end $$;
revoke all on function public.venda_do_mes(uuid, text, text) from public, anon;
grant execute on function public.venda_do_mes(uuid, text, text) to authenticated, service_role;

-- I6. Ligação post ↔ ação do plano (a única mudança de banco aprovada): o post da Programação da semana aponta a ação.
alter table public.loja_posts add column if not exists plano_item_id uuid references public.plano_mensal_itens(id) on delete set null;
create index if not exists loja_posts_plano_item on public.loja_posts (plano_item_id) where plano_item_id is not null;
