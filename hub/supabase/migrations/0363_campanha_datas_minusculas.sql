-- {w+N} vira "sexta, DD/MM" (dia da semana em minúsculas, para legenda e mensagem); {s+N} continua em maiúsculas
-- (primeira linha do roteiro: "SEXTA, 08/01, ÀS 9H") e {d+N} vira "DD/MM".
create or replace function campanha_datas(t text, base date) returns text language plpgsql immutable as $$
declare m text[]; dt date; nomes text[] := array['DOMINGO','SEGUNDA','TERÇA','QUARTA','QUINTA','SEXTA','SÁBADO'];
begin
  if t is null or base is null then return t; end if;
  for m in select regexp_matches(t, '\{([dsw])([+-]?[0-9]+)\}', 'g') loop
    dt := base + m[2]::int;
    t := replace(t, '{' || m[1] || m[2] || '}',
      case m[1] when 's' then nomes[extract(dow from dt)::int + 1] || ', '
                when 'w' then lower(nomes[extract(dow from dt)::int + 1]) || ', ' else '' end || to_char(dt, 'DD/MM'));
  end loop;
  return t;
end $$;
