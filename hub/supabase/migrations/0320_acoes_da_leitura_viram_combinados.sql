-- REGRA: as ações da Leitura da semana viram combinados da loja quando a Leitura é liberada (uma fonte só, nos dois sentidos).
-- - Liberou: cada ação vira um combinado (quem = loja, origem 'leitura', vínculo '<leitura>:<n>', link /leitura). Prazo = a data
--   escrita na ação ("Até 22/12", "HOJE" = o dia da liberação); sem data, o sábado da semana da Leitura.
-- - Marcar a ação na Leitura marca o combinado; marcar/editar o combinado (Sua semana, Ajustes da sua semana) muda a ação.
-- - Ajuste da equipe (cancelar, alterar a data, excluir) vale: republicar ou editar a Leitura nunca desfaz esse ajuste.
-- - Recolheu a Leitura: os combinados abertos dela saem (substituído), sem apagar o texto; republicou, voltam.
-- - Contam no termômetro como qualquer combinado da loja (impacta = true: a Claudia acompanha); 2 vencidos = vermelho.

create or replace function public.acao_leitura_prazo(t text, semana date) returns date
language plpgsql stable as $$
declare m text[]; d date;
begin
  if t ~* '^\s*hoje' then return (now() at time zone 'America/Recife')::date; end if;
  m := regexp_match(t, '(?i)at[eé]\s+(?:[a-zç]+\s+)?\(?(\d{1,2})/(\d{1,2})');
  if m is null then m := regexp_match(t, '\((\d{1,2})/(\d{1,2})\)'); end if;
  if m is not null then
    begin
      d := make_date(extract(year from semana)::int, m[2]::int, m[1]::int);
      if d < semana - 60 then d := d + interval '1 year'; end if;
      return d;
    exception when others then null; end;
  end if;
  return semana + 5;
end $$;

-- Sincroniza os combinados de uma Leitura com as ações dela.
create or replace function public.leitura_sincronizar_combinados(p_leitura uuid) returns int
language plpgsql security definer set search_path = public as $$
declare l loja_leituras%rowtype; a jsonb; i int := 0; n int := 0; vid text; c loja_combinados%rowtype; txt text;
begin
  select * into l from loja_leituras where id = p_leitura;
  if not found or coalesce(l.tipo, 'leitura') = 'aviso' then return 0; end if;
  if not l.publicada then
    update loja_combinados set status = 'substituido'
    where vinculo_origem = 'leitura' and vinculo_id like p_leitura || ':%' and status = 'aberto';
    return 0;
  end if;
  -- Só a Leitura da semana que ainda não acabou (até o sábado dela) vira combinado; a de semana passada fica como estava.
  if l.semana + 5 < (now() at time zone 'America/Recife')::date then return 0; end if;
  for a in select * from jsonb_array_elements(coalesce(l.acoes, '[]'::jsonb)) loop
    txt := trim(coalesce(a->>'t', ''));
    vid := p_leitura || ':' || i;
    if txt <> '' then
      select * into c from loja_combinados where vinculo_origem = 'leitura' and vinculo_id = vid;
      if not found then
        insert into loja_combinados (portal_id, texto, quem, prazo, status, origem, criado_por, link, impacta, vinculo_origem, vinculo_id, feito_em, historico)
        values (l.portal_id, txt, 'loja', acao_leitura_prazo(txt, l.semana), case when (a->>'feita')::boolean then 'feito' else 'aberto' end,
          'leitura', coalesce(l.autor_nome, 'Leitura da semana'), '/leitura', true, 'leitura', vid,
          case when (a->>'feita')::boolean then now() end, '[]'::jsonb);
        n := n + 1;
      else
        update loja_combinados set
          texto = txt,
          -- Republicou: o que estava fora por recolher volta; o ajuste da equipe (cancelado/excluído) fica.
          status = case when c.status = 'substituido' then case when (a->>'feita')::boolean then 'feito' else 'aberto' end
                        when c.status = 'aberto' and (a->>'feita')::boolean then 'feito'
                        when c.status = 'feito' and not coalesce((a->>'feita')::boolean, false) then 'aberto'
                        else c.status end,
          feito_em = case when c.status = 'aberto' and (a->>'feita')::boolean then now() else c.feito_em end
        where id = c.id and (texto is distinct from txt or c.status = 'substituido'
          or (c.status = 'aberto' and (a->>'feita')::boolean) or (c.status = 'feito' and not coalesce((a->>'feita')::boolean, false)));
      end if;
    end if;
    i := i + 1;
  end loop;
  -- Ação que saiu da Leitura: o combinado dela sai também (substituído, nada se apaga).
  update loja_combinados set status = 'substituido'
  where vinculo_origem = 'leitura' and vinculo_id like p_leitura || ':%' and status = 'aberto'
    and split_part(vinculo_id, ':', 2)::int >= i;
  return n;
end $$;
revoke all on function public.leitura_sincronizar_combinados(uuid) from public, anon, authenticated;

create or replace function public.leitura_combinados_gatilho() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if pg_trigger_depth() > 1 then return new; end if;
  perform leitura_sincronizar_combinados(new.id);
  return new;
end $$;
do $$ begin
  create trigger leitura_vira_combinados after insert or update of publicada, acoes on public.loja_leituras
    for each row execute function public.leitura_combinados_gatilho();
exception when duplicate_object then null; end $$;

-- O caminho de volta: o combinado da Leitura mudou (feito, reaberto, texto editado) → a ação na Leitura muda junto.
create or replace function public.combinado_volta_para_leitura() returns trigger
language plpgsql security definer set search_path = public as $$
declare lid uuid; idx int; l loja_leituras%rowtype; a jsonb;
begin
  if pg_trigger_depth() > 1 or new.vinculo_origem is distinct from 'leitura' or new.vinculo_id is null then return new; end if;
  lid := split_part(new.vinculo_id, ':', 1)::uuid; idx := split_part(new.vinculo_id, ':', 2)::int;
  select * into l from loja_leituras where id = lid;
  if not found or idx >= jsonb_array_length(coalesce(l.acoes, '[]')) then return new; end if;
  a := l.acoes -> idx;
  if new.status in ('feito', 'aberto') and ((a->>'feita')::boolean is distinct from (new.status = 'feito') or a->>'t' is distinct from new.texto) then
    update loja_leituras set acoes = jsonb_set(jsonb_set(acoes, array[idx::text, 'feita'], to_jsonb(new.status = 'feito')), array[idx::text, 't'], to_jsonb(new.texto))
    where id = lid;
  end if;
  return new;
end $$;
do $$ begin
  create trigger combinado_muda_leitura after update of status, texto on public.loja_combinados
    for each row execute function public.combinado_volta_para_leitura();
exception when duplicate_object then null; end $$;

-- A volta automática (combinado → ação da Leitura) não é edição da Leitura por quem não aprova: passa sempre.
create or replace function public.leitura_so_quem_aprova() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if pg_trigger_depth() > 1 then return new; end if;
  if auth.uid() is null or not public.is_equipe() or public.pode_aprovar() then return new; end if;
  if new.publicada and (tg_op = 'INSERT' or not old.publicada) then
    raise exception 'Só a Camilla publica a leitura. Use "Encaminhar para a Camilla publicar".';
  end if;
  if tg_op = 'UPDATE' and old.publicada and new.publicada and (new.texto is distinct from old.texto or new.acoes is distinct from old.acoes) then
    raise exception 'A leitura já está publicada. Para mudar, peça à Camilla.';
  end if;
  return new;
end $$;

-- Já vale para as Leituras liberadas desta semana (as de semana encerrada ficam de fora pela própria função).
select public.leitura_sincronizar_combinados(id) from public.loja_leituras
where publicada and semana >= (now() at time zone 'America/Recife')::date - 7;
-- Correção aplicada em 20/12/2026: a primeira carga pegou as Leituras de 14/12 (semana já encerrada) antes da trava acima;
-- os combinados delas saíram (substituído, com o motivo no histórico) e o termômetro foi recalculado sem aviso.
