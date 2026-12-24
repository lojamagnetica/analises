-- Kit de marca = uma coisa só (aprovado pela Camilla em 22/12/2026): a paleta oficial do kit (loja_marca_kit.cores,
-- lista de {nome, hex, papel}) é a ÚNICA cor editável. Os papéis das peças (fundo, apoio, destaque, texto) apontam
-- para cores da paleta; identidade.cores passa a ser só o resultado disso (mesma regra de lib/marca-paleta.ts):
-- fundo = a mais clara, texto = a mais escura, apoio = a segunda mais clara, destaque = a de tom mais forte entre as do meio.
-- Migração sem perder nada: paleta guardada no formato antigo (objeto) vira lista; loja sem paleta e com as 4 cores
-- antigas ganha a paleta com elas, cada uma no seu papel; loja com as duas fica com a paleta oficial.
set lock_timeout = '8s';

create or replace function public.marca_cor_luz(hex text) returns numeric language sql immutable as $$
  select (0.299 * ('x' || substr(h, 1, 2))::bit(8)::int + 0.587 * ('x' || substr(h, 3, 2))::bit(8)::int + 0.114 * ('x' || substr(h, 5, 2))::bit(8)::int) / 255.0
  from (select lower(replace(hex, '#', '')) h) x
$$;
create or replace function public.marca_cor_forca(hex text) returns numeric language sql immutable as $$
  select (greatest(r, g, b) - least(r, g, b)) / 255.0 from (
    select ('x' || substr(h, 1, 2))::bit(8)::int r, ('x' || substr(h, 3, 2))::bit(8)::int g, ('x' || substr(h, 5, 2))::bit(8)::int b
    from (select lower(replace(hex, '#', '')) h) x) y
$$;

-- A paleta como lista, com os papéis completos pela regra (os já escolhidos ficam).
create or replace function public.marca_paleta_com_papeis(p_cores jsonb, p_antigas jsonb) returns jsonb
language plpgsql immutable as $$
declare lista jsonb := '[]'::jsonb; k text; v text; papel text; i int; n int; melhor int; ml numeric; x numeric;
begin
  if jsonb_typeof(p_cores) = 'object' then
    for k, v in select key, value #>> '{}' from jsonb_each(p_cores) loop
      if v ~* '^#[0-9a-f]{6}$' then
        lista := lista || jsonb_build_array(jsonb_build_object('nome', initcap(k), 'hex', upper(v), 'papel', case when k in ('fundo', 'apoio', 'destaque', 'texto') then k end));
      end if;
    end loop;
  elsif jsonb_typeof(p_cores) = 'array' and jsonb_array_length(p_cores) > 0 then
    select coalesce(jsonb_agg(jsonb_build_object('nome', coalesce(e->>'nome', ''), 'hex', upper(e->>'hex'), 'papel', e->>'papel')), '[]'::jsonb) into lista
    from jsonb_array_elements(p_cores) e where (e->>'hex') ~* '^#[0-9a-f]{6}$';
  elsif jsonb_typeof(p_antigas) = 'object' then
    foreach k in array array['fundo', 'apoio', 'destaque', 'texto'] loop
      v := p_antigas->>k;
      if v ~* '^#[0-9a-f]{6}$' then lista := lista || jsonb_build_array(jsonb_build_object('nome', initcap(k), 'hex', upper(v), 'papel', k)); end if;
    end loop;
  end if;
  n := jsonb_array_length(lista);
  foreach papel in array array['fundo', 'texto', 'apoio', 'destaque'] loop
    if exists (select 1 from jsonb_array_elements(lista) e where e->>'papel' = papel) then continue; end if;
    melhor := null; ml := null;
    for i in 0 .. n - 1 loop
      continue when lista->i->>'papel' is not null;
      if papel = 'destaque' then
        x := marca_cor_forca(lista->i->>'hex');
        -- "do meio": nem quase branca nem quase preta (as outras só entram se não houver nenhuma do meio)
        if marca_cor_luz(lista->i->>'hex') <= 0.2 or marca_cor_luz(lista->i->>'hex') >= 0.8 then x := x - 10; end if;
      elsif papel = 'texto' then x := -marca_cor_luz(lista->i->>'hex');
      else x := marca_cor_luz(lista->i->>'hex');
      end if;
      if ml is null or x > ml then ml := x; melhor := i; end if;
    end loop;
    if melhor is not null then lista := jsonb_set(lista, array[melhor::text, 'papel'], to_jsonb(papel)); end if;
  end loop;
  return lista;
end $$;

-- As cores dos papéis, lidas da paleta (o resultado que o Montador e as peças leem em identidade.cores).
create or replace function public.marca_cores_dos_papeis(p_lista jsonb) returns jsonb language sql immutable as $$
  with p as (select e->>'papel' papel, e->>'hex' hex from jsonb_array_elements(coalesce(p_lista, '[]'::jsonb)) e where e->>'papel' is not null),
  f as (select (select hex from p where papel = 'fundo') fundo, (select hex from p where papel = 'apoio') apoio,
               (select hex from p where papel = 'destaque') destaque, (select hex from p where papel = 'texto') texto)
  select case when fundo is null or texto is null then null else
    jsonb_build_object('fundo', fundo, 'apoio', coalesce(apoio, fundo), 'destaque', coalesce(destaque, apoio, fundo), 'texto', texto) end from f
$$;

update public.loja_marca_kit k set
  cores = public.marca_paleta_com_papeis(k.cores, k.identidade->'cores'),
  identidade = case when public.marca_cores_dos_papeis(public.marca_paleta_com_papeis(k.cores, k.identidade->'cores')) is null then k.identidade
    else jsonb_set(coalesce(k.identidade, '{}'::jsonb), '{cores}', public.marca_cores_dos_papeis(public.marca_paleta_com_papeis(k.cores, k.identidade->'cores'))) end,
  updated_at = now()
where jsonb_typeof(k.cores) = 'object' or (jsonb_typeof(k.cores) = 'array' and jsonb_array_length(k.cores) > 0) or k.identidade->'cores' is not null;
