-- Contrato aceito no próprio Hub (aceite eletrônico), no lugar de assinar por fora e anexar o PDF.
-- A equipe gera o contrato e manda para a cliente aceitar (contratos_gerados.status = 'Enviado').
-- A cliente lê em "Contrato e renovação", marca que leu e concorda, escreve o nome completo e aceita.
-- O Hub guarda quem aceitou (conta logada, e-mail, nome escrito), quando, de onde (IP e navegador)
-- e o código do texto aceito (SHA-256), para provar que o texto não mudou depois.
-- Só a própria cliente aceita: a equipe (mesmo no "ver como loja") não consegue.
set lock_timeout = '8s';

alter table public.contratos_gerados add column if not exists enviado_em timestamptz;
alter table public.contratos_gerados add column if not exists aceite_em timestamptz;
alter table public.contratos_gerados add column if not exists aceite_por uuid;
alter table public.contratos_gerados add column if not exists aceite_nome text;
alter table public.contratos_gerados add column if not exists aceite_email text;
alter table public.contratos_gerados add column if not exists aceite_ip text;
alter table public.contratos_gerados add column if not exists aceite_navegador text;
alter table public.contratos_gerados add column if not exists aceite_codigo text;

-- O que a cliente vê: o contrato que espera o aceite e os que ela já aceitou (a equipe passa o portal aberto).
create or replace function public.contratos_para_aceite(p_portal uuid default null)
returns table (id uuid, texto text, status text, enviado_em timestamptz, aceite_em timestamptz, aceite_nome text,
               aceite_email text, aceite_ip text, aceite_codigo text)
language sql stable security definer set search_path = public as $$
  select g.id, g.texto, g.status, g.enviado_em, g.aceite_em, g.aceite_nome, g.aceite_email, g.aceite_ip, g.aceite_codigo
  from public.contratos_gerados g
  where g.portal_id = public.portal_alvo(p_portal)
    and (g.status = 'Enviado' or g.aceite_em is not null)
  order by g.created_at desc
$$;
revoke execute on function public.contratos_para_aceite(uuid) from public, anon;
grant execute on function public.contratos_para_aceite(uuid) to authenticated;

create or replace function public.aceitar_contrato(p_id uuid, p_nome text, p_navegador text default null)
returns timestamptz
language plpgsql security definer set search_path = public, extensions as $$
declare g record; quando timestamptz := now(); cab json; ip text;
begin
  if public.is_equipe() then raise exception 'Só a própria cliente pode aceitar o contrato.'; end if;
  select * into g from public.contratos_gerados where id = p_id for update;
  if g.id is null or g.portal_id is distinct from public.meu_portal() then raise exception 'Contrato não encontrado.'; end if;
  if g.aceite_em is not null then return g.aceite_em; end if;
  if g.status <> 'Enviado' then raise exception 'Este contrato não está esperando o aceite.'; end if;
  if length(btrim(coalesce(p_nome, ''))) < 5 or btrim(p_nome) !~ '\s' then raise exception 'Escreva o seu nome completo.'; end if;
  begin cab := current_setting('request.headers', true)::json; exception when others then cab := null; end;
  ip := btrim(split_part(coalesce(cab->>'x-forwarded-for', cab->>'x-real-ip', ''), ',', 1));
  update public.contratos_gerados set
    status = 'Assinado', aceite_em = quando, aceite_por = auth.uid(), aceite_nome = btrim(p_nome),
    aceite_email = auth.jwt()->>'email', aceite_ip = nullif(ip, ''), aceite_navegador = left(p_navegador, 300),
    aceite_codigo = encode(sha256(convert_to(g.texto, 'UTF8')), 'hex')
  where id = p_id;
  perform public.novidade(g.portal_id, 'contrato',
    '📝 ' || coalesce((select loja from public.portais where id = g.portal_id), 'Uma loja') || ' aceitou o contrato no Hub',
    '/equipe/central/cliente?id=' || g.portal_id);
  return quando;
end $$;
revoke execute on function public.aceitar_contrato(uuid, text, text) from public, anon;
grant execute on function public.aceitar_contrato(uuid, text, text) to authenticated;
