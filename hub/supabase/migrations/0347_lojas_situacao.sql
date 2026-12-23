-- Fonte única da situação de cada loja ativa para as telas da equipe (plano aprovado pela Camilla em 23/12/2026).
-- Termômetro exibido = o da REGRA (loja_termometro_regra; sem combinado vencido = Verde). O ajuste à mão da equipe
-- (fichas.termometro) só vale com motivo e por 7 dias a partir de quando foi marcado; depois volta a valer a regra.
-- Precisa de atenção = termômetro exibido Vermelho ou Amarelo, OU mais de 7 dias sem conversa (contato registrado ou reunião feita; ou nunca),
-- OU 14 dias ou mais sem entrar no portal (ou nunca entrou). Minhas lojas, Painel, Gestão de Clientes e Meu dia leem daqui.
-- Só leitura: não recalcula a regra nem manda aviso (isso fica com o gatilho dos combinados e a rotina de 15 min).
set lock_timeout = '8s';
alter table public.fichas add column if not exists termometro_motivo text;

create or replace function public.lojas_situacao()
returns table (
  portal_id uuid, loja text, cs_acompanha boolean,
  termometro text, termometro_origem text, termometro_desde timestamptz, ajuste_motivo text, ajuste_ate date,
  regra_cor text, regra_desde timestamptz, regra_motivos jsonb, manual text,
  ultima_conversa timestamptz, dias_sem_conversa int, ultimo_acesso timestamptz, dias_sem_acesso int,
  precisa_atencao boolean, motivos_atencao text[]
) language sql stable security definer set search_path = public as $$
  with base as (
    select p.id, p.loja, coalesce(p.cs_acompanha, false) cs,
      r.cor regra_cor, r.desde regra_desde, coalesce(r.motivos, '[]'::jsonb) regra_motivos,
      f.termometro manual, f.termometro_em, nullif(trim(coalesce(f.termometro_motivo, '')), '') motivo,
      greatest(
        (select max(c.feito_em) from cs_contatos c where c.portal_id = p.id and (c.resultado is null or c.resultado = 'conversei')),
        (select max(r.data) from reunioes r where r.portal_id = p.id and r.data <= now()
           and (r.status = 'Concluído' or r.ata is not null or r.gravacao_url is not null))
      ) conversa,
      (select max(pf.ultimo_acesso) from perfis pf where pf.portal_id = p.id) acesso
    from portais p
    left join loja_termometro_regra r on r.portal_id = p.id
    left join fichas f on f.portal_id = p.id
    where p.ativo and public.is_equipe()
  ), t as (
    select b.*,
      (b.manual is not null and b.motivo is not null and b.termometro_em >= now() - interval '7 days') ajuste_valido
    from base b
  ), s as (
    select t.*,
      case when t.ajuste_valido then t.manual else coalesce(t.regra_cor, 'Verde') end exibido,
      case when t.conversa is null then null else (current_date - (t.conversa at time zone 'America/Recife')::date) end d_conv,
      case when t.acesso is null then null else (current_date - (t.acesso at time zone 'America/Recife')::date) end d_ace
    from t
  )
  select s.id, s.loja, s.cs,
    s.exibido, case when s.ajuste_valido then 'ajuste' else 'regra' end,
    case when s.ajuste_valido then s.termometro_em else s.regra_desde end,
    case when s.ajuste_valido then s.motivo end,
    case when s.ajuste_valido then ((s.termometro_em at time zone 'America/Recife')::date + 7) end,
    coalesce(s.regra_cor, 'Verde'), s.regra_desde, s.regra_motivos, s.manual,
    s.conversa, s.d_conv, s.acesso, s.d_ace,
    (s.exibido in ('Vermelho', 'Amarelo') or s.d_conv is null or s.d_conv > 7 or s.d_ace is null or s.d_ace >= 14),
    array_remove(array[
      case when s.exibido in ('Vermelho', 'Amarelo') then 'Termômetro ' || s.exibido end,
      case when s.d_conv is null then 'Nunca teve conversa registrada' when s.d_conv > 7 then s.d_conv || ' dias sem conversa' end,
      case when s.d_ace is null then 'Nunca entrou no portal' when s.d_ace >= 14 then s.d_ace || ' dias sem entrar' end
    ], null)
  from s
  order by s.loja
$$;
revoke all on function public.lojas_situacao() from public, anon;
grant execute on function public.lojas_situacao() to authenticated;
