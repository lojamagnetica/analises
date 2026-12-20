-- Leitura total do estoque só com autorização da Camilla, loja a loja (gasta créditos do Claude).
-- Sem autorização, o leitor lê como antes: os totais do relatório e até 600 produtos de maior valor parado.
set lock_timeout = '8s';

alter table public.portais add column if not exists estoque_leitura_total boolean not null default false;

-- Só pede a lista inteira (em partes) para portal autorizado.
create or replace function public.estoque_pedir_lista_completa(p_foto uuid) returns text
language plpgsql security definer set search_path = public as $$
declare f loja_estoque_foto%rowtype; virtual text;
begin
  select * into f from loja_estoque_foto where id = p_foto;
  if not found or f.arquivo !~ '\.[A-Za-z]+$' or f.lista_completa then return null; end if;
  if not coalesce((select estoque_leitura_total from portais where id = f.portal_id), false) then return null; end if;
  virtual := regexp_replace(f.arquivo, '(\.[A-Za-z]+)$', '__lista\1');
  delete from loja_estoque_posicao where foto_id = p_foto;
  insert into loja_relatorios_lidos (arquivo, portal_id, tipo, legivel, motivo, linhas, lido_em)
  values (virtual, f.portal_id, 'estoque', true, 'corte: lista completa · data ' || f.data, 0, now() - interval '1 hour')
  on conflict (arquivo) do update set motivo = excluded.motivo, legivel = true, lido_em = excluded.lido_em;
  return virtual;
end $$;
revoke all on function public.estoque_pedir_lista_completa(uuid) from public, anon, authenticated;
grant execute on function public.estoque_pedir_lista_completa(uuid) to service_role;

-- A equipe liga ou desliga. Ligar retoma a fila pausada daquele portal; desligar pausa o que estiver na fila.
create or replace function public.estoque_leitura_total_autorizar(p_portal uuid, p_sim boolean) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not is_equipe() then raise exception 'Só a equipe autoriza a leitura total do estoque.'; end if;
  update portais set estoque_leitura_total = p_sim where id = p_portal;
  if p_sim then
    update loja_relatorios_lidos set
      motivo = case when arquivo ~ '__lista\.[A-Za-z]+$' then 'corte: lista completa' else 'fila: aguardando leitura' end
               || coalesce(' · data ' || substring(motivo from 'data (\d{4}-\d{2}-\d{2})'), ''),
      lido_em = now() - interval '1 hour'
    where portal_id = p_portal and arquivo like '%\_\_lista%' and motivo like 'pausada:%';
  else
    update loja_relatorios_lidos set motivo = 'pausada: leitura total sem autorização'
      || coalesce(' · data ' || substring(motivo from 'data (\d{4}-\d{2}-\d{2})'), '')
    where portal_id = p_portal and arquivo like '%\_\_lista%' and (motivo like 'fila:%' or motivo like 'corte:%');
  end if;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.estoque_leitura_total_autorizar(uuid, boolean) from public, anon;
grant execute on function public.estoque_leitura_total_autorizar(uuid, boolean) to authenticated;

-- 20/12: fila da leitura total pausada em todas as lojas (nenhuma autorizada ainda).
update public.loja_relatorios_lidos set motivo = 'pausada: leitura total sem autorização'
  || coalesce(' · data ' || substring(motivo from 'data (\d{4}-\d{2}-\d{2})'), '')
where arquivo like '%\_\_lista%' and (motivo like 'fila:%' or motivo like 'corte:%');
