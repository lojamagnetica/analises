-- Aviso da manhã às 7h (America/Recife), todos os dias.
-- Loja com campanha no ar recebe o que é do dia: os posts (formato e hora) e, quando tem,
-- a mensagem da lista de transmissão (no post ou no primeiro dia da semana da campanha).
-- Sem campanha, segue o aviso de sempre (só de segunda a sábado).
set lock_timeout = '8s';

create or replace function public.texto_campanha_hoje(p_portal uuid, p_dia date)
returns text language plpgsql stable security definer set search_path to 'public' as $$
declare
  c record; itens text[]; tem_msg boolean; semana_nova boolean; t text;
begin
  select id, nome, inicio, fim into c from loja_campanhas
   where portal_id = p_portal and status = 'liberada' and p_dia between inicio and fim
   order by inicio desc limit 1;
  if c.id is null then return null; end if;
  select array_agg(lower(coalesce(formato, 'post')) ||
           case when hora is not null then ' às ' || regexp_replace(regexp_replace(to_char(hora::time, 'FMHH24"h"MI'), 'h00$', 'h'), '^0', '') else '' end
           order by hora nulls last),
         bool_or(coalesce(roteiro, '') ilike '%MENSAGEM DA LISTA DE TRANSMISS%')
    into itens, tem_msg
    from loja_posts where portal_id = p_portal and data = p_dia;
  semana_nova := ((p_dia - c.inicio) % 7) = 0;
  if coalesce(array_length(itens, 1), 0) = 0 and not semana_nova then return null; end if;
  t := 'Hoje na ' || c.nome || ': ';
  if coalesce(array_length(itens, 1), 0) > 0 then
    t := t || case when array_length(itens, 1) = 1 then itens[1]
                   else array_to_string(itens[1:array_length(itens, 1) - 1], ', ') || ' e ' || itens[array_length(itens, 1)] end;
  end if;
  if coalesce(tem_msg, false) or semana_nova then
    t := t || case when coalesce(array_length(itens, 1), 0) > 0 then ' + ' else '' end ||
         case when semana_nova then 'a mensagem da semana para a lista de transmissão' else 'a mensagem da lista de transmissão' end;
  end if;
  return t || '. Está tudo pronto no Início.';
end;
$$;
revoke all on function public.texto_campanha_hoje(uuid, date) from public, anon, authenticated;

create or replace function public.lembretes_lojas(tipo text, dry boolean default false)
returns integer language plpgsql security definer set search_path to 'public' as $$
declare
  hoje date := (now() at time zone 'America/Recife')::date;
  domingo boolean := extract(dow from hoje) = 0;
  r record; pessoas uuid[]; enviados int := 0; faltam text[]; l text; txt text;
begin
  if tipo = 'manha' then
    for r in select p.id from portais p where p.ativo and p.tipo <> 'Curso' loop
      select array_agg(distinct f.id) into pessoas from perfis f
       where f.portal_id = r.id and f.papel <> 'equipe' and exists (select 1 from push_assinaturas a where a.user_id = f.id);
      continue when pessoas is null;
      txt := texto_campanha_hoje(r.id, hoje);
      if txt is null then
        continue when domingo;
        txt := 'Bom dia! Abra o portal: a sua meta de hoje e a sua rotina já estão no Início.';
      end if;
      if not dry then perform avisar_lojas(txt, '/inicio', pessoas); end if;
      enviados := enviados + array_length(pessoas, 1);
    end loop;
    return enviados;
  end if;
  if domingo then return 0; end if;
  if tipo = 'caixa' then
    for r in select p.id, p.lojas from portais p where p.ativo and p.tipo <> 'Curso' and not (coalesce(p.menu_oculto, '{}') @> array['gestao']) loop
      if coalesce(array_length(r.lojas, 1), 0) > 1 then
        faltam := array(select x from unnest(r.lojas) x where not exists (select 1 from loja_caixa c where c.portal_id = r.id and c.dia = hoje and c.loja = x));
      else
        faltam := case when exists (select 1 from loja_caixa c where c.portal_id = r.id and c.dia = hoje) then '{}'::text[] else array['']::text[] end;
      end if;
      continue when coalesce(array_length(faltam, 1), 0) = 0;
      select array_agg(distinct f.id) into pessoas from perfis f
       where f.portal_id = r.id and f.papel <> 'equipe' and exists (select 1 from push_assinaturas a where a.user_id = f.id)
         and (f.loja_acesso is null or f.loja_acesso = any (faltam));
      continue when pessoas is null;
      l := case when faltam[1] = '' then '' when array_length(faltam, 1) = 1 then ' da ' || faltam[1] else 's: ' || array_to_string(faltam, ' e ') end;
      if not dry then
        perform avisar_lojas('O caixa' || l || ' de hoje ainda não foi lançado. Lance agora, leva 2 minutos.', '/gestao/caixa', pessoas);
      end if;
      enviados := enviados + array_length(pessoas, 1);
    end loop;
    return enviados;
  end if;
  return 0;
end;
$$;
revoke all on function public.lembretes_lojas(text, boolean) from public, anon, authenticated;

-- 7h em Recife = 10h UTC, todos os dias (o domingo só manda quando há campanha).
select cron.unschedule('lembrete-manha') where exists (select 1 from cron.job where jobname = 'lembrete-manha');
select cron.schedule('lembrete-manha', '0 10 * * *', $c$select public.lembretes_lojas('manha')$c$);
