-- Reunião marcada na Agenda aparece na hora para a loja (regra da plataforma, todas as lojas; MILA, 17/12/2026).
-- 1) reunioes.meet_url: o link do Google Meet do evento vai junto, para a loja entrar pelo Hub.
-- 2) A loja é achada no título de mais jeitos: "RIVA - Reunião" (como antes), "Aline - Riva", "SCHIÊ", "Reunião Pitanga".
--    Vale o nome da loja, um apelido, uma das lojas do grupo ou o primeiro nome da loja ("Riva" de "RIVA TECIDOS"),
--    sempre como palavra inteira e só quando o título aponta UMA loja.
-- 3) Remarcou no Google: o horário novo substitui o antigo. Apagou no Google: a reunião futura fica "Adiado"
--    (a loja vê "Desmarcada"), menos quando o evento continua em outra agenda ou quando a agenda inteira saiu do Hub
--    (troca de agenda não desmarca reunião de ninguém).
-- 4) Reunião que a equipe criou à mão no mesmo horário (até 2 horas de diferença) é ligada ao evento, sem duplicar.
set lock_timeout = '8s';

alter table public.reunioes add column if not exists meet_url text;

-- Título ou nome em minúsculas, sem acento e só com letras/números separados por um espaço.
create or replace function public.palavras_de(t text) returns text language sql immutable as $$
  select trim(regexp_replace(lower(public.sem_acento_mai(t)), '[^a-z0-9]+', ' ', 'g'))
$$;

-- Primeiro nome da loja que serve para achar no título: pula artigo ("A Rouparia" → "rouparia") e palavra genérica.
create or replace function public.primeiro_nome_loja(loja text) returns text language sql immutable as $$
  select case when w is not null and length(w) >= 3
               and w not in ('loja', 'lojas', 'moda', 'modas', 'casa', 'boutique', 'store', 'studio', 'estudio', 'espaco',
                             'atelie', 'grupo', 'use', 'kids', 'baby', 'shop', 'magazine', 'mundo', 'empresa')
              then w end
  from (select (regexp_match(public.palavras_de(loja), '^(?:(?:a|o|as|os|da|do|de) )?([a-z0-9]+)'))[1] as w) x
$$;

create or replace function public.portal_do_evento(titulo text) returns uuid language sql stable security definer set search_path = public as $$
  with t as (
    -- Lembretes da CS ("faltam X dias", "lembrete") não viram reunião (0130).
    select ' ' || public.palavras_de(titulo) || ' ' as txt where coalesce(titulo, '') !~* '(faltam \d+ dias|lembrete)'
  ),
  -- Regra de antes (0130): nome antes de " - ", " | " ou " – " igual ao nome (ou ao começo do nome) da loja ou a um apelido.
  p as (
    select public.sem_acento_mai(trim((regexp_split_to_array(titulo, '\s+[-|–]\s+'))[1])) as nome
    from t where coalesce(titulo, '') ~ '\s[-|–]\s'
  ),
  antiga as (
    select distinct x.id from portais x, p
    where x.ativo and length(p.nome) >= 3 and (
      public.sem_acento_mai(x.loja) = p.nome
      or public.sem_acento_mai(x.loja) like p.nome || ' %'
      or exists (select 1 from unnest(coalesce(x.apelidos, '{}')) a where public.sem_acento_mai(a) = p.nome))
  ),
  -- Regra nova: o nome da loja (ou apelido) em qualquer lugar do título, como palavra inteira; o primeiro nome
  -- sozinho ("Riva", "Schiê") só no começo ou no fim ("Aline - Riva", "Reunião Pitanga"), para um lembrete como
  -- "Última semana para Schiê migrar…" não virar reunião.
  nomes as (
    select x.id, public.palavras_de(n) as n, true as completo
    from portais x, unnest(array[x.loja] || coalesce(x.apelidos, '{}') || coalesce(x.lojas, '{}')) n
    where x.ativo and n is not null
    union all
    select x.id, public.primeiro_nome_loja(x.loja), false from portais x where x.ativo and public.primeiro_nome_loja(x.loja) is not null
  ),
  nova as (
    select distinct nomes.id from nomes, t
    where length(nomes.n) >= 2 and t.txt like '% ' || nomes.n || ' %'
      and (nomes.completo or t.txt like ' ' || nomes.n || ' %' or t.txt like '% ' || nomes.n || ' ')
  ),
  achados as (select id from antiga union select id from nova where not exists (select 1 from antiga))
  select case when (select count(*) from achados) = 1 then (select id from achados) end
$$;

-- Um pedaço do título é o nome da loja? (nome, apelido, loja do grupo, primeiro nome ou começo do nome: "A&C" de "A&C Tendência")
create or replace function public.parte_e_loja(parte text, pid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from portais x, unnest(array[x.loja, public.primeiro_nome_loja(x.loja)] || coalesce(x.apelidos, '{}') || coalesce(x.lojas, '{}')) n
    where x.id = pid and n is not null and length(public.palavras_de(parte)) >= 2
      and (public.palavras_de(n) = public.palavras_de(parte) or public.palavras_de(n) like public.palavras_de(parte) || ' %'))
$$;

-- Tema da reunião a partir do título: tira a parte com o nome da loja. "Riva - Reunião" → "Reunião individual".
create or replace function public.tema_do_evento(titulo text, pid uuid) returns text language plpgsql stable security definer set search_path = public as $$
declare partes text[]; resto text; n int;
begin
  partes := regexp_split_to_array(trim(coalesce(titulo, '')), '\s*[-–—|]\s+|\s+[-–—|]\s*');
  n := coalesce(array_length(partes, 1), 0);
  if n >= 2 and public.parte_e_loja(partes[1], pid) then resto := array_to_string(partes[2:], ' - ');
  elsif n >= 2 and public.parte_e_loja(partes[n], pid) then resto := array_to_string(partes[1:n - 1], ' - ');
  elsif public.parte_e_loja(titulo, pid) then resto := '';
  else resto := titulo;
  end if;
  resto := trim(resto);
  return case when lower(resto) in ('reunião', 'reuniao', '') then 'Reunião individual' else left(resto, 300) end;
end $$;

create or replace function public.agenda_para_reuniao() returns trigger language plpgsql security definer set search_path = public as $$
declare pid uuid; manual uuid;
begin
  if tg_op = 'DELETE' then
    -- O mesmo evento ainda está em outra agenda, ou a agenda inteira saiu do Hub: não desmarca.
    if exists (select 1 from agenda_eventos a where a.gcal_id = old.gcal_id)
       or not exists (select 1 from agenda_calendarios c where c.id = old.calendario_id and c.ativo) then
      return old;
    end if;
    update reunioes set selecionar = 'Adiado' where gcal_event_id = old.gcal_id and data > now() and selecionar = 'Pendente';
    return old;
  end if;
  if new.dia_inteiro then return new; end if;
  pid := portal_do_evento(new.titulo);
  if pid is null then return new; end if;

  if not exists (select 1 from reunioes where gcal_event_id = new.gcal_id) then
    -- Reunião da mesma loja criada à mão (ou presa a um evento que não existe mais) perto do mesmo horário: liga a ela.
    select r.id into manual from reunioes r
     where r.portal_id = pid and abs(extract(epoch from r.data - new.inicio)) <= 7200
       and (r.gcal_event_id is null or not exists (select 1 from agenda_eventos a where a.gcal_id = r.gcal_event_id))
     order by abs(extract(epoch from r.data - new.inicio)) limit 1;
    if manual is not null then update reunioes set gcal_event_id = new.gcal_id where id = manual; end if;
  end if;

  insert into reunioes (portal_id, titulo, data, gcal_event_id, meet_url)
  values (pid, tema_do_evento(new.titulo, pid), new.inicio, new.gcal_id, new.meet_url)
  on conflict (gcal_event_id) do update set
    data = excluded.data,
    titulo = case when reunioes.titulo is null or reunioes.titulo = '' then excluded.titulo else reunioes.titulo end,
    portal_id = excluded.portal_id,
    meet_url = coalesce(excluded.meet_url, reunioes.meet_url),
    selecionar = case when reunioes.selecionar = 'Adiado' then 'Pendente' else reunioes.selecionar end;
  return new;
exception when others then
  raise warning 'agenda_para_reuniao: %', sqlerrm;  -- a agenda nunca pode falhar por causa disso
  return coalesce(new, old);
end $$;

-- Liga os eventos que já estão na agenda (de hoje em diante) e traz o link do Meet.
update public.agenda_eventos set titulo = titulo where inicio >= now() and not dia_inteiro;
