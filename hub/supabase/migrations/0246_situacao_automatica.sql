-- A situação da loja (fichas.situacao) também anda sozinha, junto com a etapa:
-- "Não iniciada" vira "Em andamento" quando a loja manda os dados ou recebe a primeira entrega. Nunca volta.
-- "Acompanhamento" e "Finalizada" continuam sendo escolhidas pela equipe.
create or replace function etapa_avancar(p_portal uuid) returns void language plpgsql security definer set search_path = public as $$
declare s int := etapa_sugerida(p_portal);
begin
  -- Vale também para consultoria (que não tem etapa da jornada).
  if coalesce(s, 0) >= 2 or exists (select 1 from portal_entrada where portal_id = p_portal and dados_enviados_em is not null) or exists (select 1 from loja_entregas where portal_id = p_portal) then
    update fichas set situacao = 'Em andamento' where portal_id = p_portal and situacao = 'Não iniciada';
  end if;
  if s is null then return; end if;
  update fichas set etapa = s where portal_id = p_portal and coalesce(etapa, 0) < s;
end $$;

-- Acerta quem já está nessa situação hoje.
update fichas f set situacao = 'Em andamento'
where situacao = 'Não iniciada'
  and (coalesce(etapa, 0) >= 2 or exists (select 1 from loja_entregas e where e.portal_id = f.portal_id));

-- Data do diagnóstico na ficha: entra sozinha quando o diagnóstico é liberado (se ainda estiver vazia).
create or replace function diagnostico_data_gatilho() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'liberada' then
    update fichas set data_diagnostico = (coalesce(new.liberada_em::timestamptz, now()) at time zone 'America/Recife')::date
    where portal_id = new.portal_id and data_diagnostico is null;
  end if;
  return new;
exception when others then return new;
end $$;
drop trigger if exists trg_diagnostico_data on loja_diagnostico;
create trigger trg_diagnostico_data after insert or update of status, liberada_em on loja_diagnostico for each row execute function diagnostico_data_gatilho();

-- Acerta as liberadas depois da importação de outubro que ficaram sem data.
update fichas f set data_diagnostico = (d.liberada_em at time zone 'America/Recife')::date
from loja_diagnostico d
where d.portal_id = f.portal_id and d.status = 'liberada' and f.data_diagnostico is null and d.liberada_em >= '2026-11-01';
