-- O Calendário Estratégico mora no fundamento 04.2 do Club Lojas Magnéticas (decisão da Camilla, 27/12/2026).
-- Perfil "Compradora do Calendário" = perfis.papel 'comprador' com compra ativa em cal_compras. Reembolso ou contestação corta (cal_acesso).
set lock_timeout = '8s';

-- 1) Cadência de quem comprou: cada mês abre no dia de começar a preparar (a data mais cedo entre as opções, do Calendário de datas).
--    Introdução, Calendário de datas e Kit abrem sempre. Para mentorados continua valendo o cadeado da Camilla (situacao).
alter table public.cal_modulos add column if not exists prepara_em date;
update public.cal_modulos m set prepara_em = v.d::date from (values
  (1, '2026-11-20'), (2, '2026-12-19'), (3, '2027-01-21'), (4, '2027-02-25'), (5, '2027-03-21'), (6, '2027-04-24'),
  (7, '2027-05-20'), (8, '2027-07-05'), (9, '2027-08-04'), (10, '2027-09-10'), (11, '2027-10-07'), (12, '2027-11-01')) v(id, d) where m.id = v.id;
update public.cal_modulos set titulo = 'Comece aqui: como montar uma campanha' where id = 0;
update public.cal_modulos set titulo = 'Calendário de datas 2027' where id = 13;

create or replace function public.cal_modulo_aberto(p int) returns boolean language sql stable security definer set search_path to 'public' as $$
  select coalesce((select case a.acesso
      when 'equipe' then true
      when 'mentorado' then m.situacao = 'liberado'
      when 'comprador' then m.situacao = 'liberado' or m.id in (0, 13, 14) or m.prepara_em <= (now() at time zone 'America/Recife')::date
      else false end
    from cal_modulos m, (select cal_acesso() acesso) a where m.id = p), false)
$$;

-- 2) O que está aberto para quem entrou (a tela não refaz a regra).
create or replace function public.cal_abertos() returns int[] language sql stable security definer set search_path to 'public' as $$
  select coalesce(array_agg(id order by id) filter (where cal_modulo_aberto(id)), '{}') from cal_modulos
$$;

-- 3) O mapa do Club: só nomes e descrições de módulos e fundamentos. Aula, vídeo, missão, prova e ferramenta nunca saem por aqui.
create or replace function public.club_mapa() returns jsonb language sql stable security definer set search_path to 'public' as $$
  select case when cal_pode_ver() then (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'titulo', m.titulo, 'promessa', m.promessa,
      'fundamentos', (select coalesce(jsonb_agg(jsonb_build_object('codigo', f.codigo, 'titulo', f.titulo, 'promessa', f.promessa) order by f.ordem), '[]') from curso_fundamentos f where f.modulo_id = m.id),
      'bonus', (select coalesce(jsonb_agg(a.titulo order by a.ordem), '[]') from curso_aulas a where a.modulo_id = m.id and a.fundamento is null and m.id not in ('aula-0', 'encerramento'))
    ) order by m.ordem), '[]') from curso_modulos m) end
$$;
revoke all on function public.cal_abertos(), public.club_mapa() from public, anon;
grant execute on function public.cal_abertos(), public.club_mapa() to authenticated;
