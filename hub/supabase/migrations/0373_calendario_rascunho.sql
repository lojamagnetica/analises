-- Rascunho ao lado do publicado no programa de campanhas (04.2): a loja só vê a versão nova depois que a Camilla libera.
-- O conteúdo NUNCA entra aqui (repositório público): mora só em cal_rascunho e nas tabelas cal_*.
set lock_timeout = '8s';

-- Aula que sai do programa não é apagada: fica guardada como inativa.
alter table public.cal_aulas add column if not exists ativa boolean not null default true;

create table if not exists public.cal_rascunho (
  modulo_id int primary key references public.cal_modulos(id),
  dados jsonb not null default '{}',          -- { modulo, conteudo, pdf_branco, pdf_exemplo, aulas, opcoes }
  atualizado_em timestamptz not null default now(),
  liberado_em timestamptz, liberado_por uuid
);
-- O que estava no ar antes de cada liberação.
create table if not exists public.cal_historico (
  id uuid primary key default gen_random_uuid(), modulo_id int not null references public.cal_modulos(id),
  dados jsonb not null, trocado_em timestamptz not null default now(), trocado_por uuid
);
-- Anexos: um arquivo só por material, usado em quantas aulas precisar. Sem arquivo, a tela mostra o espaço com o nome.
create table if not exists public.cal_anexos (
  id text primary key, nome text not null, modulo_id int not null references public.cal_modulos(id),
  arquivo text, atualizado_em timestamptz not null default now()
);
alter table public.cal_rascunho enable row level security;
alter table public.cal_historico enable row level security;
alter table public.cal_anexos enable row level security;
revoke all on public.cal_rascunho, public.cal_historico, public.cal_anexos from anon;

create or replace function public.cal_testador() returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from cal_testadores where user_id = auth.uid())
$$;
revoke all on function public.cal_testador() from public, anon;
grant execute on function public.cal_testador() to authenticated;

create policy cal_rascunho_equipe on public.cal_rascunho for all to authenticated using ((select is_equipe())) with check ((select is_equipe()));
-- Os acessos de teste conferem o rascunho como a loja veria (mês com cadeado continua fechado).
create policy cal_rascunho_teste on public.cal_rascunho for select to authenticated using ((select cal_testador()) and cal_modulo_aberto(modulo_id));
create policy cal_historico_equipe on public.cal_historico for select to authenticated using ((select is_equipe()));
create policy cal_anexos_equipe on public.cal_anexos for all to authenticated using ((select is_equipe())) with check ((select is_equipe()));
create policy cal_anexos_ler on public.cal_anexos for select to authenticated using (cal_modulo_aberto(modulo_id));

-- Liberar: guarda o que estava no ar e põe o rascunho no lugar. Não mexe em cadeado. Só quem aprova.
create or replace function public.cal_rascunho_liberar(p int[]) returns int[] language plpgsql security definer set search_path to 'public' as $$
declare r cal_rascunho; feitos int[] := '{}';
begin
  if not pode_aprovar() then raise exception 'Só a Camilla libera o rascunho.'; end if;
  for r in select * from cal_rascunho where modulo_id = any(p) and liberado_em is null order by modulo_id for update loop
    insert into cal_historico (modulo_id, dados, trocado_por) select r.modulo_id, jsonb_build_object(
      'modulo', (select to_jsonb(m) from cal_modulos m where m.id = r.modulo_id), 'conteudo', (select to_jsonb(c) from cal_conteudo c where c.modulo_id = r.modulo_id),
      'aulas', (select jsonb_agg(to_jsonb(a) order by a.ordem) from cal_aulas a where a.modulo_id = r.modulo_id and a.ativa),
      'opcoes', (select jsonb_agg(to_jsonb(o) order by o.letra) from cal_opcoes o where o.modulo_id = r.modulo_id)), auth.uid();
    update cal_modulos set titulo = coalesce(r.dados #>> '{modulo,titulo}', titulo), resumo = coalesce(r.dados #>> '{modulo,resumo}', resumo) where id = r.modulo_id;
    insert into cal_conteudo (modulo_id, pdf_branco, pdf_exemplo, dados) values (r.modulo_id, r.dados ->> 'pdf_branco', r.dados ->> 'pdf_exemplo', coalesce(r.dados -> 'conteudo', '{}'))
      on conflict (modulo_id) do update set pdf_branco = excluded.pdf_branco, pdf_exemplo = excluded.pdf_exemplo, dados = excluded.dados;
    if r.dados ? 'aulas' then
      update cal_aulas set ativa = false where modulo_id = r.modulo_id;
      insert into cal_aulas (id, modulo_id, ordem, titulo, video_url, dados, ativa)
        select a ->> 'id', r.modulo_id, (a ->> 'ordem')::int, a ->> 'titulo', a ->> 'video_url', a -> 'dados', true from jsonb_array_elements(r.dados -> 'aulas') a
        on conflict (id) do update set ordem = excluded.ordem, titulo = excluded.titulo, video_url = excluded.video_url, dados = excluded.dados, ativa = true;
    end if;
    insert into cal_opcoes (modulo_id, letra, nome, dados)
      select r.modulo_id, o ->> 'letra', o ->> 'nome', o -> 'dados' from jsonb_array_elements(coalesce(r.dados -> 'opcoes', '[]')) o
      on conflict (modulo_id, letra) do update set nome = excluded.nome, dados = excluded.dados;
    update cal_rascunho set liberado_em = now(), liberado_por = auth.uid() where modulo_id = r.modulo_id;
    feitos := feitos || r.modulo_id;
  end loop;
  return feitos;
end $$;
revoke all on function public.cal_rascunho_liberar(int[]) from public, anon;
grant execute on function public.cal_rascunho_liberar(int[]) to authenticated;
