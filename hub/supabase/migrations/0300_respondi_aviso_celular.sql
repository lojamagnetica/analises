-- Aviso no celular da Camilla quando um lead chega pelo Respondi (pedido da Mila, 19/12/2026).
-- Dispara quando o recebimento liga a resposta a um lead (lead novo ou lead que respondeu de novo). O histórico importado não avisa.
-- Usa avisar_equipe (Web Push dos celulares em que a Camilla ligou os avisos do Hub).
set lock_timeout = '8s';
create or replace function public.respondi_lead_avisar() returns trigger
language plpgsql security definer set search_path = public as $$
declare rot text; camilla uuid;
begin
  if new.via = 'webhook' and new.lead_id is not null and old.lead_id is null and coalesce(new.funil, '') <> 'historico' then
    select rotulo into rot from public.respondi_funis where funil = new.funil;
    select id into camilla from public.perfis where papel = 'equipe' and nome ilike 'Camilla%' limit 1;
    if camilla is not null then
      perform public.avisar_equipe(array[camilla],
        case when new.resultado = 'Lead novo' then '🧲 Lead novo' else '🧲 Lead respondeu de novo' end
          || ' · ' || coalesce(rot, new.isca) || ': ' || coalesce(new.nome, 'sem nome')
          || coalesce(' (' || new.faturamento || ')', ''),
        '/equipe/comercial/leads/?lead=' || new.lead_id);
    end if;
  end if;
  return new;
end $$;
revoke all on function public.respondi_lead_avisar() from public, anon, authenticated;
create or replace trigger respondi_lead_avisar after update of lead_id on public.iscas_respostas for each row execute function public.respondi_lead_avisar();
