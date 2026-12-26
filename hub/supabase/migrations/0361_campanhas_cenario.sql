-- Campanhas-modelo com cenário (janeiro/2027 e as próximas): o modelo (Ações do Mês) ganha o cenário e o calendário
-- dia a dia; a campanha da loja guarda de qual modelo e cenário veio. Os posts e as conferências só nascem quando a
-- campanha é liberada (rascunho não aparece para a loja).

alter table acoes add column if not exists cenario text;

-- Regra de linguagem da Camilla: peça de verão em campanha nunca "sobrou" (é última peça, última chance, seleção final).
create or replace function texto_sem_sobra(t text) returns boolean language sql immutable as $$
  select coalesce(t, '') !~* '\msobr(ou|aram|as)\M|o que sobra'
$$;

create table if not exists acao_dias (
  id uuid primary key default gen_random_uuid(),
  acao_id uuid not null references acoes(id) on delete cascade,
  ordem int not null default 0,
  dia int not null,                       -- dias em relação ao dia principal (abertura) do modelo
  tipo text not null check (tipo in ('post', 'destaque', 'semana', 'marco')),
  semana int,                             -- tipo semana: semana N da campanha
  hora text, formato text, objetivo text, tema text, fazer text, roteiro text, legenda text,
  modelo text,                            -- nome do modelo do Montador que o post usa
  meta_pct int,                           -- tipo marco: % da meta da campanha esperado nesse dia
  created_at timestamptz not null default now(),
  constraint acao_dias_linguagem check (texto_sem_sobra(concat_ws(' ', tema, fazer, roteiro, legenda)))
);
alter table acao_dias enable row level security;
drop policy if exists acao_dias_equipe on acao_dias;
create policy acao_dias_equipe on acao_dias for all using (is_equipe()) with check (is_equipe());
drop policy if exists acao_dias_ler on acao_dias;
create policy acao_dias_ler on acao_dias for select using (exists (select 1 from acoes a where a.id = acao_dias.acao_id and (a.publicada or is_equipe())));

alter table loja_campanhas add column if not exists acao_id uuid references acoes(id);
alter table loja_campanhas add column if not exists cenario text;
alter table loja_campanhas add column if not exists abertura date;
create unique index if not exists loja_campanhas_um_por_modelo on loja_campanhas (portal_id, acao_id, coalesce(loja, '')) where acao_id is not null;

-- Troca os campos da loja ({loja}, {instagram}…) gravados na campanha (plano.trocas) no texto do modelo.
create or replace function campanha_trocar(t text, trocas jsonb) returns text language plpgsql immutable as $$
declare k text; v text;
begin
  if t is null then return null; end if;
  for k, v in select * from jsonb_each_text(coalesce(trocas, '{}'::jsonb)) loop t := replace(t, k, v); end loop;
  return t;
end $$;

-- Ao liberar uma campanha que veio de um modelo: os posts do calendário e as conferências de segunda (combinados)
-- nascem na loja, com as datas da abertura dela. Nunca duplica (liberar de novo não repete nada).
create or replace function campanha_gera_do_modelo(p_campanha uuid) returns int language plpgsql security definer set search_path = public as $$
declare c loja_campanhas; a acoes; d acao_dias; delta int; dt date; n int := 0; tr jsonb;
begin
  select * into c from loja_campanhas where id = p_campanha;
  if not found or c.acao_id is null then return 0; end if;
  select * into a from acoes where id = c.acao_id;
  delta := coalesce(c.abertura, a.data_acao) - a.data_acao;
  tr := coalesce(c.plano -> 'trocas', '{}'::jsonb);
  for d in select * from acao_dias where acao_id = a.id and tipo in ('post', 'marco') order by dia, ordem loop
    dt := a.data_acao + d.dia + delta;
    if d.tipo = 'post' then
      if not exists (select 1 from loja_posts p where p.campanha_id = c.id and p.data = dt and p.tema = campanha_trocar(d.tema, tr)) then
        insert into loja_posts (portal_id, data, hora, formato, objetivo, tema, roteiro, legenda, fazer, modelo, origem, status, loja, campanha_id)
        values (c.portal_id, dt, d.hora, coalesce(d.formato, 'Reels'), coalesce(d.objetivo, 'Atrair'), coalesce(campanha_trocar(d.tema, tr), ''),
                coalesce(campanha_trocar(d.roteiro, tr), ''), coalesce(campanha_trocar(d.legenda, tr), ''),
                coalesce(campanha_trocar(d.fazer, tr), ''), d.modelo, 'campanha', 'Roteiro', nullif(c.loja, ''), c.id);
        n := n + 1;
      end if;
    else
      if not exists (select 1 from loja_combinados k where k.vinculo_origem = 'campanha' and k.vinculo_id = c.id || ':' || d.id) then
        insert into loja_combinados (portal_id, texto, prazo, status, origem, criado_por, link, impacta, vinculo_origem, vinculo_id)
        values (c.portal_id, campanha_trocar(coalesce(d.tema, 'Conferência da campanha'), tr) || coalesce(': ' || campanha_trocar(d.fazer, tr), ''), dt, 'aberto',
                'campanha', 'Hub (campanha do cenário)', '/campanha?id=' || c.id, true, 'campanha', c.id || ':' || d.id);
        n := n + 1;
      end if;
    end if;
  end loop;
  return n;
end $$;

create or replace function trg_campanha_liberada_gera() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'liberada' and coalesce(old.status, '') <> 'liberada' and new.acao_id is not null then
    perform campanha_gera_do_modelo(new.id);
  end if;
  return new;
end $$;
drop trigger if exists campanha_liberada_gera on loja_campanhas;
create trigger campanha_liberada_gera after update of status on loja_campanhas for each row execute function trg_campanha_liberada_gera();
