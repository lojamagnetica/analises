-- Aviso das 7h para lojas da área Campanhas (portais.area_campanhas, piloto da Luciana):
-- o texto sai do passo a passo da campanha (Método 15D), não dos posts do Conteúdo, e fala do Grupo VIP
-- (essas lojas não usam lista de transmissão). Os carrosséis extras do Montador não entram (são "só se der tempo").
-- Dia sem nada na campanha: não manda aviso (sem o texto de meta e rotina, que essas lojas não usam).
set lock_timeout = '8s';

create or replace function public.texto_campanha_hoje_15d(p_portal uuid, p_dia date)
returns text language plpgsql stable security definer set search_path to 'public' as $$
declare c record; itens text[]; t text;
begin
  select id, nome, dias into c from loja_campanhas
   where portal_id = p_portal and status = 'liberada' and p_dia between inicio and fim
   order by inicio desc limit 1;
  if c.id is null or jsonb_typeof(c.dias) <> 'object' then return null; end if;
  select array_agg(x order by o) into itens from (
    select distinct on (x) x, o from (
      select case
               when i->>'titulo' ilike 'Aviso % do Grupo VIP%' then lower(split_part(i->>'titulo', ' do Grupo VIP', 1)) || ' do Grupo VIP'
               when i->>'titulo' ilike 'Post %' then lower(split_part(i->>'titulo', ' ·', 1))
               when i->>'titulo' ilike 'Story%' then 'o story do dia'
               else null end as x,
             case when i->>'titulo' ilike 'Story%' then 1 when i->>'titulo' ilike 'Post %' then 2 else 3 end as o
      from jsonb_array_elements(coalesce(c.dias -> to_char(p_dia, 'YYYY-MM-DD') -> 'itens', '[]')) i
    ) y where x is not null order by x, o
  ) z;
  if coalesce(array_length(itens, 1), 0) = 0 then return null; end if;
  t := 'Hoje na ' || c.nome || ': ' || case when array_length(itens, 1) = 1 then itens[1]
         else array_to_string(itens[1:array_length(itens, 1) - 1], ', ') || ' e ' || itens[array_length(itens, 1)] end;
  return t || '. Está tudo pronto em Campanhas, é só copiar.';
end;
$$;
revoke all on function public.texto_campanha_hoje_15d(uuid, date) from public, anon, authenticated;

-- lembretes_lojas('manha'): quem tem a área Campanhas usa o texto acima e não recebe o aviso de meta e rotina.
create or replace function public.lembretes_lojas(tipo text, dry boolean default false)
returns integer language plpgsql security definer set search_path to 'public' as $$
declare
  hoje date := (now() at time zone 'America/Recife')::date;
  domingo boolean := extract(dow from hoje) = 0;
  r record; pessoas uuid[]; enviados int := 0; faltam text[]; l text; txt text;
begin
  if tipo = 'manha' then
    for r in select p.id, coalesce(p.area_campanhas, false) as area_campanhas from portais p where p.ativo and p.tipo <> 'Curso' loop
      select array_agg(distinct f.id) into pessoas from perfis f
       where f.portal_id = r.id and f.papel <> 'equipe' and exists (select 1 from push_assinaturas a where a.user_id = f.id);
      continue when pessoas is null;
      if r.area_campanhas then
        txt := texto_campanha_hoje_15d(r.id, hoje);
        continue when txt is null;
      else
        txt := texto_campanha_hoje(r.id, hoje);
        if txt is null then
          continue when domingo;
          txt := 'Bom dia! Abra o portal: a sua meta de hoje e a sua rotina já estão no Início.';
        end if;
      end if;
      if not dry then perform avisar_lojas(txt, case when r.area_campanhas then '/campanhas' else '/inicio' end, pessoas); end if;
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
