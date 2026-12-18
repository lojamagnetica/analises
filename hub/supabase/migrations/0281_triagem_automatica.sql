-- Triagem automática das solicitações (aprovada pela Camilla em 18/12/2026).
-- Toda solicitação nasce classificada: o tipo define o dono e o prazo (acesso 1 dia útil; suporte, informação e
-- conteúdo 2; decisão 3, com a Camilla). "A definir" passa a ser exceção contada no Meu dia da Claudia, sempre com a
-- sugestão preenchida (coluna sugestao), para ela confirmar com um toque.
-- Duplicadas: o item fica feito com agrupada_em apontando o item que ficou; o histórico vai junto para o item mestre.
-- Nada é apagado.
set lock_timeout = '8s';

alter table public.demandas add column if not exists sugestao jsonb;   -- {tipo, dono, prazo, motivo, encerrar}
alter table public.demandas add column if not exists agrupada_em uuid references public.demandas(id);
comment on column public.demandas.sugestao is 'Sugestão da triagem automática: tipo, dono, prazo e motivo. encerrar=true: sugerido encerrar (a Claudia confirma).';

-- Soma dias úteis (segunda a sexta) a uma data.
create or replace function public.somar_dias_uteis(p_de date, p_n int) returns date language plpgsql immutable as $$
declare d date := p_de; n int := 0;
begin
  while n < p_n loop
    d := d + 1;
    if extract(isodow from d) < 6 then n := n + 1; end if;
  end loop;
  return d;
end $$;

-- Regra permanente: o que chega sem dono (conversa, lembrete, solicitação, arquivo) já nasce com dono e prazo pelo tipo.
create or replace function public.demanda_classificar() returns trigger language plpgsql as $$
declare hoje date := (now() at time zone 'America/Recife')::date;
begin
  if new.dono = 'a_definir' and new.sugestao is null then
    new.dono := case when new.tipo = 'decisao' then 'camilla' else 'claudia' end;
    new.prazo := coalesce(new.prazo, public.somar_dias_uteis(hoje,
      case new.tipo when 'acesso' then 1 when 'decisao' then 3 else 2 end));
    new.historico := coalesce(new.historico, '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
      'em', now(), 'por', 'Hub', 'texto', 'Classificada sozinha pelo tipo: dono e prazo pela regra da triagem.'));
  end if;
  return new;
end $$;
create trigger demanda_classificar before insert on public.demandas
  for each row execute function public.demanda_classificar();
