-- Anexo do chat nasce arquivado na loja (pedido da Camilla em 18/12/2026).
-- Todo anexo enviado numa conversa da equipe ligada a uma loja entra sozinho nos arquivos da loja, no momento do
-- envio, sem clique. O arquivo não é copiado nem movido: o registro aponta para o mesmo arquivo da conversa
-- (balde equipe-conversas) e guarda loja, quem enviou, quando e a mensagem de origem.
-- Conversa sem loja (Geral) não arquiva. Mensagens e anexos originais não mudam. Só a equipe vê (como a conversa).
set lock_timeout = '8s';

create table if not exists public.loja_anexos_conversa (
  id uuid primary key default gen_random_uuid(),
  portal_id uuid not null references public.portais(id),
  mensagem_id uuid not null references public.equipe_conversas(id),
  caminho text not null,          -- o mesmo arquivo da conversa (balde equipe-conversas)
  nome text not null,
  tipo text,
  tamanho bigint,
  enviado_por uuid,
  enviado_por_nome text,
  enviado_em timestamptz not null,
  arquivado_em timestamptz not null default now(),
  unique (mensagem_id, caminho)
);
create index if not exists loja_anexos_conversa_portal on public.loja_anexos_conversa (portal_id, enviado_em desc);
alter table public.loja_anexos_conversa enable row level security;
drop policy if exists anexos_conversa_equipe on public.loja_anexos_conversa;
create policy anexos_conversa_equipe on public.loja_anexos_conversa for select to authenticated using (public.is_equipe());

-- Arquiva os anexos de uma mensagem de loja (não repete: um registro por mensagem e arquivo).
create or replace function public.arquivar_anexos_da_conversa() returns trigger language plpgsql security definer set search_path = public as $$
declare a jsonb; novos int := 0;
begin
  if new.portal_id is null or coalesce(jsonb_array_length(new.arquivos), 0) = 0 then return new; end if;
  for a in select * from jsonb_array_elements(new.arquivos) loop
    insert into public.loja_anexos_conversa (portal_id, mensagem_id, caminho, nome, tipo, tamanho, enviado_por, enviado_por_nome, enviado_em)
    values (new.portal_id, new.id, a->>'caminho', coalesce(a->>'nome', 'arquivo'), a->>'tipo', nullif(a->>'tamanho', '')::bigint, new.autor, new.autor_nome, new.created_at)
    on conflict (mensagem_id, caminho) do nothing;
    if found then novos := novos + 1; end if;
  end loop;
  -- A Claudia vê o que é e leva para o lugar certo no Hub (caixa, estoque, marca, análise).
  if novos > 0 then
    insert into public.demandas (portal_id, tipo, titulo, detalhe, dono, prazo, origem, origem_id, link, criado_por)
    values (new.portal_id, 'informacao',
      left('Processar ' || case when novos = 1 then 'o arquivo da loja' else novos || ' arquivos da loja' end || ' que veio na conversa', 200),
      'Arquivado sozinho em Arquivos da loja, na ficha da loja. Ver o que é (relatório, vendas, logo, foto, planilha) e levar para o lugar certo no Hub.',
      'claudia', public.somar_dias_uteis((now() at time zone 'America/Recife')::date, 1), 'arquivo', new.id,
      '/equipe/loja?id=' || new.portal_id || '&aba=arquivos', new.autor);
  end if;
  return new;
end $$;

drop trigger if exists anexo_nasce_arquivado on public.equipe_conversas;
create trigger anexo_nasce_arquivado after insert or update of arquivos on public.equipe_conversas
  for each row execute function public.arquivar_anexos_da_conversa();

-- Retroativo: os anexos que já estavam nas conversas de loja (sem pendência nova: só o registro).
insert into public.loja_anexos_conversa (portal_id, mensagem_id, caminho, nome, tipo, tamanho, enviado_por, enviado_por_nome, enviado_em)
select c.portal_id, c.id, a->>'caminho', coalesce(a->>'nome', 'arquivo'), a->>'tipo', nullif(a->>'tamanho', '')::bigint, c.autor, c.autor_nome, c.created_at
from public.equipe_conversas c cross join jsonb_array_elements(coalesce(c.arquivos, '[]'::jsonb)) a
where c.portal_id is not null
on conflict (mensagem_id, caminho) do nothing;
