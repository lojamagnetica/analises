-- Datas escritas nos textos do modelo de cenário andam com a abertura da loja (Plano B = outra abertura, tudo anda junto).
-- {d+N} vira "DD/MM" e {s+N} vira "SEXTA, DD/MM" (dia da semana em maiúsculas), contando N dias a partir da abertura.
create or replace function campanha_datas(t text, base date) returns text language plpgsql immutable as $$
declare m text[]; dt date; nomes text[] := array['DOMINGO','SEGUNDA','TERÇA','QUARTA','QUINTA','SEXTA','SÁBADO'];
begin
  if t is null or base is null then return t; end if;
  for m in select regexp_matches(t, '\{([ds])([+-]?[0-9]+)\}', 'g') loop
    dt := base + m[2]::int;
    t := replace(t, '{' || m[1] || m[2] || '}',
      case when m[1] = 's' then nomes[extract(dow from dt)::int + 1] || ', ' else '' end || to_char(dt, 'DD/MM'));
  end loop;
  return t;
end $$;

create or replace function campanha_gera_do_modelo(p_campanha uuid) returns int language plpgsql security definer set search_path = public as $$
declare c loja_campanhas; a acoes; d acao_dias; delta int; dt date; n int := 0; tr jsonb; ab date;
begin
  select * into c from loja_campanhas where id = p_campanha;
  if not found or c.acao_id is null then return 0; end if;
  select * into a from acoes where id = c.acao_id;
  ab := coalesce(c.abertura, a.data_acao);
  delta := ab - a.data_acao;
  tr := coalesce(c.plano -> 'trocas', '{}'::jsonb);
  for d in select * from acao_dias where acao_id = a.id and tipo in ('post', 'marco') order by dia, ordem loop
    dt := a.data_acao + d.dia + delta;
    if d.tipo = 'post' then
      if not exists (select 1 from loja_posts p where p.campanha_id = c.id and p.data = dt and p.tema = campanha_datas(campanha_trocar(d.tema, tr), ab)) then
        insert into loja_posts (portal_id, data, hora, formato, objetivo, tema, roteiro, legenda, fazer, modelo, origem, status, loja, campanha_id)
        values (c.portal_id, dt, d.hora, coalesce(d.formato, 'Reels'), coalesce(d.objetivo, 'Atrair'), coalesce(campanha_datas(campanha_trocar(d.tema, tr), ab), ''),
                coalesce(campanha_datas(campanha_trocar(d.roteiro, tr), ab), ''), coalesce(campanha_datas(campanha_trocar(d.legenda, tr), ab), ''),
                coalesce(campanha_datas(campanha_trocar(d.fazer, tr), ab), ''), d.modelo, 'campanha', 'Roteiro', nullif(c.loja, ''), c.id);
        n := n + 1;
      end if;
    else
      if not exists (select 1 from loja_combinados k where k.vinculo_origem = 'campanha' and k.vinculo_id = c.id || ':' || d.id) then
        insert into loja_combinados (portal_id, texto, prazo, status, origem, criado_por, link, impacta, vinculo_origem, vinculo_id)
        values (c.portal_id, campanha_datas(campanha_trocar(coalesce(d.tema, 'Conferência da campanha'), tr) || coalesce(': ' || campanha_trocar(d.fazer, tr), ''), ab), dt, 'aberto',
                'campanha', 'Hub (campanha do cenário)', '/campanha?id=' || c.id, true, 'campanha', c.id || ':' || d.id);
        n := n + 1;
      end if;
    end if;
  end loop;
  return n;
end $$;
