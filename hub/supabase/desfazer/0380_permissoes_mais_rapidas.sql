-- Desfaz a 0380: devolve cada regra exatamente como estava.
do $$
declare p record;
begin
  perform set_config('search_path', 'public', true);
  perform set_config('lock_timeout', '5s', true);
  for p in select * from manutencao.politicas_0380 loop
    execute format('alter policy %I on %I.%I', p.politica, p.esquema, p.tabela)
      || case when p.usando is not null then ' using (' || p.usando || ')' else '' end
      || case when p.conferindo is not null then ' with check (' || p.conferindo || ')' else '' end;
  end loop;
end $$;
