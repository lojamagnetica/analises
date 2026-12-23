-- G2c (23/12/2026), L9, decisão 3: o lembrete da manhã (7h) leva para a dona e a gestora os combinados da loja que
-- vencem no dia (rotina e resultado), com o link para resolver. Vai em aviso próprio, só para quem não é vendedora
-- nem acesso só de caixa (o combinado só da dona nunca chega no celular do time).
set lock_timeout = '8s';

create or replace function public.texto_combinados_hoje(p_portal uuid, p_dia date)
returns table (texto text, link text) language sql stable security definer set search_path = public as $$
  with c as (
    select c.texto, c.link from loja_combinados c
    where c.portal_id = p_portal and c.quem = 'loja' and c.status = 'aberto' and c.prazo = p_dia
    order by c.impacta desc nulls first, c.created_at)
  select case when count(*) = 1 then 'Combinado que vence hoje: ' || left(min(c.texto), 140) || '.'
              else 'Combinados que vencem hoje (' || count(*) || '): ' || left((array_agg(c.texto))[1], 110) || ' e mais ' || (count(*) - 1) || '.' end,
         coalesce((array_agg(c.link) filter (where c.link is not null))[1], '/inicio')
  from c having count(*) > 0;
$$;
revoke all on function public.texto_combinados_hoje(uuid, date) from public, anon, authenticated;

create or replace function public.lembretes_lojas(tipo text, dry boolean DEFAULT false)
 returns integer language plpgsql security definer set search_path to 'public' as $function$
declare
  hoje date := (now() at time zone 'America/Recife')::date;
  domingo boolean := extract(dow from hoje) = 0;
  r record; pessoas uuid[]; donas uuid[]; enviados int := 0; faltam text[]; l text; txt text; comb record;
begin
  if tipo = 'manha' then
    for r in select p.id from portais p where p.ativo and p.tipo <> 'Curso' loop
      select array_agg(distinct f.id) into pessoas from perfis f
       where f.portal_id = r.id and f.papel <> 'equipe' and exists (select 1 from push_assinaturas a where a.user_id = f.id);
      continue when pessoas is null;
      -- Combinados que vencem hoje: só para a dona e a gestora.
      select * into comb from texto_combinados_hoje(r.id, hoje);
      if comb.texto is not null then
        select array_agg(distinct f.id) into donas from perfis f
         where f.id = any(pessoas) and not coalesce(f.vendedora, false) and (not coalesce(f.so_caixa, false) or coalesce(f.gerente, false));
        if donas is not null then
          if not dry then perform avisar_lojas(comb.texto, comb.link, donas); end if;
          enviados := enviados + array_length(donas, 1);
        end if;
      end if;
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
      select array_agg(distinct x) into pessoas from unnest(faltam) l2, unnest(public.quem_envia(r.id, 'vendas', nullif(l2, ''))) x;
      continue when pessoas is null;
      l := case when faltam[1] = '' then '' when array_length(faltam, 1) = 1 then ' da ' || faltam[1] else 's: ' || array_to_string(faltam, ' e ') end;
      if not dry then
        perform avisar_lojas('O caixa' || l || ' de hoje ainda não foi lançado. Lance agora, leva 2 minutos.', '/envios#obrigacoes', pessoas);
      end if;
      enviados := enviados + array_length(pessoas, 1);
    end loop;
    return enviados;
  end if;
  return 0;
end;
$function$;
