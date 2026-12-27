-- Trava do Fechamento de caixa (Camilla, 26/12/2026): as formas de pagamento, com o vale-troca, têm que somar o faturamento.
-- A loja não salva divergente (nem com motivo). A equipe pode forçar com motivo escrito: fica quem, quando e por quê.
-- Só confere quem está logado: o link de vendas por canal e o agente dos arquivos seguem gravando (o dia divergente deles
-- continua aparecendo como "precisa de correção"). Loja com Regras do caixa próprias (portais.regras_caixa) fica fora:
-- lá a venda e o recebido são diferentes por regra confirmada, e a tela continua pedindo o motivo.
-- Lançamento antigo não muda: só é conferido quando o faturamento ou as formas mudam.
set lock_timeout = '8s';

alter table public.loja_caixa
  add column if not exists forcado_motivo text,
  add column if not exists forcado_por text,
  add column if not exists forcado_em timestamptz;

create or replace function public.caixa_trava_formas() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  soma numeric; fat numeric; vale numeric; dif numeric; msg text;
  motivo text := nullif(trim(coalesce(new.forcado_motivo, '')), '');
  da_equipe boolean;
begin
  if auth.uid() is null or coalesce(current_setting('lm.caixa_canais', true), '') = '1' then return new; end if;
  da_equipe := is_equipe();

  -- Nada mudou no faturamento nem nas formas (ex.: passar a venda para uma vendedora): o registro fica como estava.
  if tg_op = 'UPDATE' and new.faturamento is not distinct from old.faturamento
     and coalesce(new.pagamentos, '{}'::jsonb) = coalesce(old.pagamentos, '{}'::jsonb)
     and not (da_equipe and motivo is not null and motivo is distinct from old.forcado_motivo) then
    new.forcado_motivo := old.forcado_motivo; new.forcado_por := old.forcado_por; new.forcado_em := old.forcado_em;
    return new;
  end if;

  new.forcado_motivo := null; new.forcado_por := null; new.forcado_em := null;
  if exists (select 1 from portais p where p.id = new.portal_id and p.regras_caixa) then return new; end if;

  fat := round(coalesce(new.faturamento, 0), 2);
  select round(coalesce(sum(x.value::numeric), 0), 2), round(coalesce(sum(x.value::numeric) filter (where x.key = 'vale_troca'), 0), 2)
    into soma, vale
  from jsonb_each_text(case when jsonb_typeof(new.pagamentos) = 'object' then new.pagamentos else '{}'::jsonb end) x;
  dif := fat - soma;
  if dif = 0 then return new; end if;

  if da_equipe and motivo is not null then
    new.forcado_motivo := left(motivo, 500);
    select coalesce(nullif(trim(nome), ''), email) into new.forcado_por from perfis where id = auth.uid();
    new.forcado_em := now();
    return new;
  end if;

  msg := format('As formas somam R$ %s e o faturamento é R$ %s — %s R$ %s. ',
    translate(to_char(soma, 'FM999,999,990.00'), ',.', '.,'), translate(to_char(fat, 'FM999,999,990.00'), ',.', '.,'),
    case when dif > 0 then 'faltam' else 'sobram' end, translate(to_char(abs(dif), 'FM999,999,990.00'), ',.', '.,'))
    || case when dif < 0 and vale > 0 and -dif = vale
         then 'O faturamento está sem o vale-troca: use o total da Lista de Vendas, com o vale dentro.' else 'Confira o vale-troca.' end;
  raise exception '%', msg using errcode = 'P0001';
end $$;
revoke all on function public.caixa_trava_formas() from public, anon, authenticated;

drop trigger if exists caixa_trava_formas on public.loja_caixa;
create trigger caixa_trava_formas before insert or update on public.loja_caixa
  for each row execute function public.caixa_trava_formas();
