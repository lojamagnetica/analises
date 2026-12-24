-- G2b (22/12/2026), L4: a campanha com um status só e o post ligado à campanha.
set lock_timeout = '8s';

-- 1) Aviso das 7h com a mesma regra das telas (campanhaNoFoco em lib/acoes-mes.ts): campanha ativada (liberada por
--    quem tem a liberação dela) aparece do preparo até o fim; "semana nova" só conta depois do início da venda.
do $$ declare d text; novo text; begin
  select pg_get_functiondef('public.texto_campanha_hoje(uuid,date)'::regprocedure) into d;
  novo := replace(d, $a$status = 'liberada' and p_dia between inicio and fim$a$, $b$status = 'liberada' and p_dia between least(preparo_desde, inicio) and fim$b$);
  novo := replace(novo, $a$semana_nova := ((p_dia - c.inicio) % 7) = 0;$a$, $b$semana_nova := p_dia >= c.inicio and ((p_dia - c.inicio) % 7) = 0;$b$);
  novo := replace(novo, $a$select id, nome, inicio, fim into c$a$, $b$select id, nome, preparo_desde, inicio, fim into c$b$);
  if novo <> d then execute novo; end if;
end $$;

-- 2) O post sabe de qual campanha é (antes era achado pela data).
alter table public.loja_posts add column if not exists campanha_id uuid references public.loja_campanhas(id) on delete set null;
create index if not exists loja_posts_campanha on public.loja_posts (campanha_id) where campanha_id is not null;

-- 3) Ligação dos posts que já existem, uma vez só: pela data (do preparo ao fim) e pela loja (post da loja, ou das
--    lojas juntas). Duas campanhas no mesmo dia: vale a de início mais próximo da data do post (lista para conferir:
--    campanha_posts_em_duas()).
create or replace function public.campanha_posts_em_duas()
returns table (post_id uuid, portal_id uuid, data date, campanhas text[], ligada text)
language sql stable security definer set search_path = public as $$
  select p.id, p.portal_id, p.data,
         array_agg(c.nome order by abs(p.data - c.inicio), c.inicio),
         (array_agg(c.nome order by abs(p.data - c.inicio), c.inicio))[1]
    from loja_posts p join loja_campanhas c on c.portal_id = p.portal_id and p.data between least(c.preparo_desde, c.inicio) and c.fim
     and (c.loja is null or c.loja = '' or p.loja is null or p.loja = c.loja)
   where public.is_equipe() or auth.role() = 'service_role'
   group by p.id, p.portal_id, p.data having count(*) > 1;
$$;
revoke all on function public.campanha_posts_em_duas() from public, anon;
grant execute on function public.campanha_posts_em_duas() to authenticated, service_role;

update public.loja_posts p set campanha_id = x.cid
  from (select distinct on (p2.id) p2.id pid, c.id cid
          from loja_posts p2 join loja_campanhas c on c.portal_id = p2.portal_id and p2.data between least(c.preparo_desde, c.inicio) and c.fim
           and (c.loja is null or c.loja = '' or p2.loja is null or p2.loja = c.loja)
         where p2.campanha_id is null
         order by p2.id, abs(p2.data - c.inicio), c.inicio) x
 where p.id = x.pid and p.campanha_id is null;

-- 4) Post novo (por qualquer caminho: campanha, Montador, "Montar a minha semana") já nasce ligado à campanha do dia,
--    pela mesma regra; quem escolheu a campanha à mão manda.
create or replace function public.post_liga_campanha() returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- Mudou a data para fora da campanha ligada: religa pela regra.
  if tg_op = 'UPDATE' and new.campanha_id is not null and new.data is not null and not exists (
       select 1 from loja_campanhas c where c.id = new.campanha_id and new.data between least(c.preparo_desde, c.inicio) and c.fim) then
    new.campanha_id := null;
  end if;
  if new.campanha_id is null and new.data is not null then
    select c.id into new.campanha_id from loja_campanhas c
     where c.portal_id = new.portal_id and new.data between least(c.preparo_desde, c.inicio) and c.fim
       and (c.loja is null or c.loja = '' or new.loja is null or new.loja = c.loja)
     order by abs(new.data - c.inicio), c.inicio limit 1;
  end if;
  return new;
end $$;
create or replace trigger loja_posts_liga_campanha before insert or update of data on public.loja_posts
  for each row execute function public.post_liga_campanha();

-- 5) Preparo marcado depois do início (ex.: campanha que começou antes de o Hub ter o "Antes"): a janela começa no que
--    vier primeiro. Aviso, ligação e telas usam least(preparo_desde, inicio).
