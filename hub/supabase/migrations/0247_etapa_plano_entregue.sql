-- Etapa da jornada: o plano só conta como entregue (etapa 4, Implementação) quando a loja já tem o acesso liberado.
-- Liberar o acesso no Painel dos portais faz a etapa andar sozinha.
create or replace function etapa_sugerida(p_portal uuid) returns int language plpgsql stable security definer set search_path = public as $$
declare e int := 1; ini date; p record;
begin
  select id, tipo, plano_inicio, plano_titulos, acesso_liberado into p from portais where id = p_portal;
  if p.tipo is distinct from 'Mentoria' then return null; end if;
  if exists (select 1 from portal_entrada where portal_id = p_portal and dados_enviados_em is not null) then e := 2; end if;
  if exists (select 1 from loja_diagnostico where portal_id = p_portal and status = 'liberada') then e := 3; end if;
  -- Implementação só quando o plano chegou à loja: plano montado E acesso liberado (ou entrega do plano registrada).
  if ((p.plano_inicio is not null or coalesce(p.plano_titulos::text, '{}') not in ('{}', 'null')) and coalesce(p.acesso_liberado, false))
     or exists (select 1 from loja_entregas where portal_id = p_portal and (titulo ilike '%plano de a%' or titulo ilike '%rota%')) then e := 4; end if;
  if e >= 4 then
    ini := coalesce(p.plano_inicio, (select min(liberada_em)::date + 7 from loja_diagnostico where portal_id = p_portal and status = 'liberada'));
    if ini is not null and current_date >= ini + 90 then e := 5; end if;
    if exists (select 1 from loja_entregas where portal_id = p_portal and titulo ilike '%revis%') or (ini is not null and current_date >= ini + 105) then e := greatest(e, 6); end if;
  end if;
  if e >= 4 and exists (select 1 from contratos where portal_id = p_portal and status = 'Ativo' and fim is not null and fim <= current_date + 30) then e := 7; end if;
  return e;
end $$;

create or replace function etapa_acesso_gatilho() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform etapa_avancar(new.id);
  return new;
exception when others then return new;
end $$;
drop trigger if exists trg_etapa_acesso on portais;
create trigger trg_etapa_acesso after update of acesso_liberado, plano_titulos, plano_inicio on portais for each row execute function etapa_acesso_gatilho();

-- Rouparia e quem mais estava em Implementação sem acesso: volta para a etapa que o Hub reconhece (Plano de Ação).
update fichas f set etapa = etapa_sugerida(f.portal_id)
from portais p where p.id = f.portal_id and p.tipo = 'Mentoria' and not coalesce(p.acesso_liberado, false)
  and f.etapa = 4 and etapa_sugerida(f.portal_id) = 3;

-- Data do diagnóstico = dia da reunião de diagnóstico com a Camilla (MILA, 12/12/2026), não o dia da liberação.
-- Entra sozinha quando a reunião (título com "diagnóstico", sem ser de estoque) é cadastrada ou muda de data.
drop trigger if exists trg_diagnostico_data on loja_diagnostico;
drop function if exists diagnostico_data_gatilho();
create or replace function reuniao_diagnostico_gatilho() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.portal_id is not null and new.data is not null and coalesce(new.titulo, '') ~* 'diagn' and coalesce(new.titulo, '') !~* 'estoque' then
    update fichas set data_diagnostico = (new.data at time zone 'America/Recife')::date where portal_id = new.portal_id;
  end if;
  return new;
exception when others then return new;
end $$;
drop trigger if exists trg_reuniao_diagnostico on reunioes;
create trigger trg_reuniao_diagnostico after insert or update of data, titulo on reunioes for each row execute function reuniao_diagnostico_gatilho();

-- Quem está sem data (ou com a data da liberação que entrou por engano) recebe a da última reunião de diagnóstico.
update fichas f set data_diagnostico = r.dia
from (select portal_id, max((data at time zone 'America/Recife')::date) dia from reunioes
      where titulo ~* 'diagn' and titulo !~* 'estoque' group by portal_id) r
where r.portal_id = f.portal_id and f.data_diagnostico is null;
