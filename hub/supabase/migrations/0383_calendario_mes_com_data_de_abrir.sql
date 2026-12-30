-- Calendário Estratégico 2027: o mês pode ter uma data de abrir igual para todo mundo (decisão da Camilla, 28/12/2026).
-- Fevereiro abre em 10/01/2027 para mentoradas e compradoras. Sem abre_dia vale a regra de antes: mentorada segue o cadeado da Camilla; compradora, o prepara_em.
alter table public.cal_modulos add column if not exists abre_dia date;
update public.cal_modulos set abre_dia = '2027-01-10', abre_em = 'Abre em 10/01' where id = 2;
-- "Abre em janeiro" prometia o ano inteiro para janeiro: sem data marcada, a tela diz "Em breve".
update public.cal_modulos set abre_em = null where id between 3 and 14 and abre_em = 'Abre em janeiro';

create or replace function public.cal_modulo_aberto(p integer) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select coalesce((select case a.acesso
      when 'equipe' then true
      when 'mentorado' then m.situacao = 'liberado' or coalesce(m.abre_dia <= d.hoje, false)
      when 'comprador' then m.situacao = 'liberado' or m.id in (0, 13, 14) or coalesce(m.abre_dia, m.prepara_em) <= d.hoje
      else false end
    from cal_modulos m, (select cal_acesso() acesso) a, (select (now() at time zone 'America/Recife')::date hoje) d where m.id = p), false)
$$;
