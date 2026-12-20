-- Regra geral do Hub: dono (função com dono, dona, sócio(a) ou proprietário(a), sem "vendedora") pode vender a qualquer momento,
-- em qualquer loja da empresa, e a venda vai no nome dele no caixa. Mas dono não é vendedor: a linha dele no caixa
-- ganha "dono": true e fica fora do ranking, da meta por pessoa, do placar do time e da lista da vez.
-- O valor continua no total da loja.

create or replace function public.eh_dono(f text) returns boolean language sql immutable as $$
  -- cadastrado só como dono: "Dona e vendedora" continua no time (igual a soDono em lib/pessoas.ts)
  select coalesce(f, '') ~* '(dono|dona|propriet|s[óo]ci)' and coalesce(f, '') !~* '(vend|consult|atend)'
$$;

-- Ao salvar o caixa (tela, arquivo, relatório ou agente), marca quem é dono pela função cadastrada.
create or replace function public.caixa_marca_dono() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.vendedoras is null or jsonb_typeof(new.vendedoras) <> 'array' then return new; end if;
  new.vendedoras := (
    select coalesce(jsonb_agg(
      case when exists (select 1 from loja_equipe e where e.portal_id = new.portal_id and e.id::text = v->>'pessoa_id' and eh_dono(e.funcao))
        then v || '{"dono": true}'::jsonb else v - 'dono' end order by o), '[]'::jsonb)
    from jsonb_array_elements(new.vendedoras) with ordinality t(v, o));
  return new;
end $$;

create or replace trigger loja_caixa_marca_dono before insert or update of vendedoras on public.loja_caixa
  for each row execute function public.caixa_marca_dono();

-- Mudou a função da pessoa (virou dona, ou deixou de ser): remarca os caixas em que ela aparece.
create or replace function public.equipe_remarca_dono() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if eh_dono(new.funcao) is distinct from eh_dono(old.funcao) then
    update loja_caixa c set vendedoras = c.vendedoras
    where c.portal_id = new.portal_id and c.vendedoras @> jsonb_build_array(jsonb_build_object('pessoa_id', new.id::text));
  end if;
  return new;
end $$;

create or replace trigger loja_equipe_remarca_dono after update of funcao on public.loja_equipe
  for each row execute function public.equipe_remarca_dono();
