-- LOJA VERMELHA AVISA A CAMILLA (regra geral, todas as lojas).
-- O termômetro pela regra (2 ou mais combinados DA LOJA vencidos = Vermelho; 1 = Amarelo) passa a ser calculado no
-- banco, numa fonte só (a ficha lê daqui). Quando a loja VIRA vermelha, a Camilla recebe o alerta na hora (visão da
-- equipe e celular, o mesmo canal dos leads) com a loja, desde quando e os motivos, e o alerta abre a ficha nos motivos.
-- A marcação à mão não esconde o vermelho: se a ficha diz outra cor, o alerta sai e avisa a divergência. Amarelo não alerta.

create table if not exists public.loja_termometro_regra (
  portal_id uuid primary key references public.portais(id),
  cor text,
  desde timestamptz,
  motivos jsonb not null default '[]',
  avisado_em timestamptz,
  atualizado_em timestamptz not null default now()
);
alter table public.loja_termometro_regra enable row level security;
do $$ begin
  create policy loja_termometro_regra_ver on public.loja_termometro_regra for select to authenticated using (public.is_equipe());
exception when duplicate_object then null; end $$;

create or replace function public.termometro_regra_atualizar(p uuid, p_avisar boolean default true) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  hoje date := (now() at time zone 'America/Recife')::date;
  comb jsonb; n int; v_cor text; mot jsonb; dias_sem int; ant record; v_desde timestamptz; manual text; v_loja text;
  camilla uuid; texto text; lista text;
begin
  select coalesce(jsonb_agg(jsonb_build_object('tipo', 'combinado', 'texto', c.texto, 'desde', c.prazo) order by c.prazo), '[]'), count(*)
    into comb, n
  from loja_combinados c where c.portal_id = p and c.status = 'aberto' and c.quem = 'loja' and c.prazo < hoje;
  v_cor := case when n >= 2 then 'Vermelho' when n = 1 then 'Amarelo' end;
  mot := comb;
  -- Contexto: caixa sem lançar na última semana (só para quem lança o caixa no Hub).
  if exists (select 1 from loja_caixa k where k.portal_id = p and k.dia >= hoje - 30) then
    select count(*) into dias_sem from generate_series(hoje - 7, hoje - 1, interval '1 day') d
    where dia_de_loja(d::date) and not exists (select 1 from loja_caixa k where k.portal_id = p and k.dia = d::date);
    if dias_sem > 0 then
      mot := mot || jsonb_build_object('tipo', 'caixa', 'texto', 'Caixa sem lançar em ' || dias_sem || case when dias_sem = 1 then ' dia' else ' dias' end || ' de loja da última semana');
    end if;
  end if;
  select * into ant from loja_termometro_regra where portal_id = p;
  -- Desde: o dia em que o segundo combinado venceu (quando a regra passou a dar vermelho).
  v_desde := case when v_cor = 'Vermelho' and coalesce(ant.cor, '') = 'Vermelho' and ant.desde is not null then ant.desde
    when v_cor = 'Vermelho' then (((comb->1->>'desde')::date + 1)::timestamp at time zone 'America/Recife') end;
  insert into loja_termometro_regra (portal_id, cor, desde, motivos, avisado_em, atualizado_em)
  values (p, v_cor, v_desde, mot, case when v_cor = 'Vermelho' then ant.avisado_em end, now())
  on conflict (portal_id) do update set cor = excluded.cor, desde = excluded.desde, motivos = excluded.motivos, avisado_em = excluded.avisado_em, atualizado_em = now();
  select termometro into manual from fichas where portal_id = p;
  -- Virou vermelha agora: alerta para a Camilla.
  if p_avisar and v_cor = 'Vermelho' and coalesce(ant.cor, '') <> 'Vermelho' then
    select loja into v_loja from portais where id = p;
    select id into camilla from perfis where papel = 'equipe' and nome ilike 'Camilla%' limit 1;
    select string_agg(x->>'texto', '; ') into lista from (select x from jsonb_array_elements(mot) x limit 4) t;
    texto := '🔴 Loja vermelha: ' || coalesce(v_loja, 'loja') || ' · ' || n || ' combinados da loja vencidos · vermelha desde ' || to_char(v_desde at time zone 'America/Recife', 'DD/MM')
      || case when manual is not null and manual <> 'Vermelho' then ' · ATENÇÃO: a ficha está marcada à mão como ' || manual || ' (diverge da regra)' else '' end
      || '. Motivos: ' || coalesce(lista, '—');
    if camilla is not null then
      perform avisar_equipe(array[camilla], left(texto, 480), '/equipe/loja/?id=' || p || '&aba=resumo#termometro-motivos');
      update loja_termometro_regra set avisado_em = now() where portal_id = p;
    end if;
  end if;
  return jsonb_build_object('cor', v_cor, 'desde', v_desde, 'motivos', mot, 'manual', manual,
    'divergente', v_cor = 'Vermelho' and manual is not null and manual <> 'Vermelho');
end $$;
revoke all on function public.termometro_regra_atualizar(uuid, boolean) from public, anon, authenticated;

-- A ficha da equipe lê a regra daqui (fonte única): recalcula na hora e devolve cor, desde, motivos e divergência.
create or replace function public.termometro_regra(p uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_equipe() then return null; end if;
  return termometro_regra_atualizar(p, true);
end $$;
revoke all on function public.termometro_regra(uuid) from public, anon;
grant execute on function public.termometro_regra(uuid) to authenticated;

-- Todas as lojas ativas (agendamento): quem virou vermelha avisa.
create or replace function public.termometro_regra_rodar(p_avisar boolean default true) returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in select id from portais where ativo and tipo <> 'Curso' loop
    perform termometro_regra_atualizar(r.id, p_avisar);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.termometro_regra_rodar(boolean) from public, anon, authenticated;

-- Combinado mudou (criado, venceu, foi feito): a regra da loja recalcula na hora.
create or replace function public.combinado_recalcula_termometro() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform termometro_regra_atualizar(coalesce(new.portal_id, old.portal_id), true);
  return null;
exception when others then
  raise warning 'combinado_recalcula_termometro: %', sqlerrm;
  return null;
end $$;
create or replace trigger loja_combinados_termometro after insert or update or delete on public.loja_combinados
  for each row execute function public.combinado_recalcula_termometro();

-- O prazo vence com o tempo: a cada 15 minutos o Hub confere todas as lojas.
select cron.schedule('termometro-regra', '*/15 * * * *', 'select public.termometro_regra_rodar(true)');

-- Primeira foto do estado de hoje, sem alerta (só quem VIRAR vermelha daqui para frente alerta).
select public.termometro_regra_rodar(false);
