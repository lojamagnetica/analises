-- Adendo do Envio 2 (23/12/2026): relatório de estoque lido acende a fonte da loja sozinho (sem etapa manual).
-- Antes, a fonte ficava "sem fonte" mesmo com o relatório lido, e a área dizia que faltava o relatório.
set lock_timeout = '8s';

create or replace function public.estoque_foto_acende_fonte() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.valor_custo is null and new.valor_venda is null then return new; end if;
  update loja_fontes set estado = 'automatico', alternativa = null,
    atualizado_por = 'Hub (relatório de estoque lido em ' || to_char(now() at time zone 'America/Recife', 'DD/MM') || ')', atualizado_em = now()
  where portal_id = new.portal_id and frente = 'estoque' and estado in ('sem_fonte', 'manual');
  if not found then
    insert into loja_fontes (portal_id, frente, estado, atualizado_por, atualizado_em)
    values (new.portal_id, 'estoque', 'automatico', 'Hub (relatório de estoque lido)', now())
    on conflict do nothing;
  end if;
  return new;
end $$;

drop trigger if exists estoque_foto_acende_fonte on public.loja_estoque_foto;
create trigger estoque_foto_acende_fonte after insert or update of valor_custo, valor_venda on public.loja_estoque_foto
  for each row execute function public.estoque_foto_acende_fonte();

-- As lojas que já têm relatório lido e ficaram "sem fonte" ou "manual".
update public.loja_fontes f set estado = 'automatico', alternativa = null,
  atualizado_por = 'Hub (relatório de estoque já lido, 23/12)', atualizado_em = now()
where f.frente = 'estoque' and f.estado in ('sem_fonte', 'manual')
  and exists (select 1 from public.loja_estoque_foto e where e.portal_id = f.portal_id and (e.valor_custo is not null or e.valor_venda is not null));
