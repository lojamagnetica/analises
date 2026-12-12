-- Decisão da Camilla (12/12): a ata e os combinados da reunião vão sozinhos para a loja 48h depois de prontos,
-- se ela não mexer. Ela pode revisar antes; o que ela editar ou excluir vale. O que já estava na fila conta 48h a partir de 12/12.
set lock_timeout = '8s';

-- A trava "só a Camilla aprova" aceita também a liberação automática (marcada só dentro da função abaixo).
create or replace function public.gravada_so_quem_aprova() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status in ('aprovada', 'descartada') and new.status is distinct from old.status
     and coalesce(current_setting('app.liberacao_automatica', true), '') <> 'sim'
     and not exists (select 1 from public.perfis where id = auth.uid() and aprova) then
    raise exception 'Só a Camilla aprova ou descarta a reunião, pela tela Reuniões para revisar.';
  end if;
  return new;
end $$;

create or replace function public.liberar_em_48h() returns int
language plpgsql security definer set search_path = public as $$
declare
  g record; reuniao uuid; cs uuid; n int := 0;
  desde constant timestamptz := '2026-12-12 06:00:00+00';
begin
  perform set_config('app.liberacao_automatica', 'sim', true);
  select id into cs from public.perfis where conversas_equipe and not aprova order by id limit 1;

  -- 1. Reuniões gravadas com loja: o mesmo que o "Aprovar" da tela, com o resumo liberado.
  for g in
    select * from public.reunioes_gravadas r
    where r.status = 'rascunho' and r.portal_id is not null
      and greatest(r.criado_em, desde) < now() - interval '48 hours'
      and exists (select 1 from public.portais p where p.id = r.portal_id and p.ativo)
  loop
    update public.reunioes_gravadas set status = 'aprovada', decidido_em = now(), decidido_por = 'Liberada sozinha em 48h',
      para_claudia = coalesce((select jsonb_agg(x) from jsonb_array_elements(coalesce(g.para_claudia, '[]')) x where coalesce(trim(x->>'texto'), '') <> ''), '[]')
      where id = g.id;
    insert into public.loja_combinados (portal_id, texto, quem, prazo, impacta, origem, criado_por)
      select g.portal_id, trim(x->>'texto'), x->>'quem', nullif(x->>'prazo', '')::date,
             case when x->>'quem' = 'loja' then (x->>'impacta')::boolean end, 'reuniao', 'Liberada sozinha em 48h'
      from jsonb_array_elements(coalesce(g.combinados, '[]')) x where coalesce(trim(x->>'texto'), '') <> '';
    insert into public.equipe_lembretes (portal_id, texto, quando, responsavel, criado_por)
      select g.portal_id, trim(x->>'texto'), coalesce(nullif(x->>'prazo', '')::date, (now() at time zone 'America/Recife')::date + 1), cs, 'Liberada sozinha em 48h'
      from jsonb_array_elements(coalesce(g.para_claudia, '[]')) x where coalesce(trim(x->>'texto'), '') <> '';
    if coalesce(trim(g.resumo_loja), '') <> '' then
      reuniao := null;
      select id into reuniao from public.reunioes
        where portal_id = g.portal_id
          and data >= (coalesce(g.data, (now() at time zone 'America/Recife')::date) - 2)::timestamp at time zone 'America/Recife'
          and data < (coalesce(g.data, (now() at time zone 'America/Recife')::date) + 3)::timestamp at time zone 'America/Recife'
        order by data limit 1;
      if reuniao is not null then
        insert into public.reunioes_rascunho (reuniao_id, portal_id, resumo, interno, fonte, updated_at)
          values (reuniao, g.portal_id, left(g.resumo_loja, 20000), left(coalesce(g.interno, ''), 20000), 'Tactiq', now())
          on conflict (reuniao_id) do update set resumo = excluded.resumo, interno = excluded.interno, fonte = excluded.fonte, updated_at = now();
        update public.reunioes set ata = left(trim(g.resumo_loja), 20000) where id = reuniao;
      end if;
    end if;
    n := n + 1;
  end loop;

  -- 2. Combinados da loja que saíram de reunião e ficaram em rascunho na ficha.
  update public.loja_combinados set status = 'aberto'
    where status = 'rascunho' and origem = 'reuniao' and quem = 'loja'
      and greatest(created_at, desde) < now() - interval '48 hours';
  return n;
end $$;
revoke all on function public.liberar_em_48h() from public, anon, authenticated;

select cron.schedule('liberar-em-48h', '15 * * * *', 'select public.liberar_em_48h()');
