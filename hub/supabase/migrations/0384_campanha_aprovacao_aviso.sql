-- Aprovação da campanha: a Camilla recebe o aviso no celular já na primeira resposta da loja (o aviso de quando a loja
-- envia tudo já existe em campanha_aprovacao_enviar). Assim, resposta sem o "Enviar" não passa despercebida.
set lock_timeout = '8s';
create or replace function public.campanha_aprovacao_primeira_resposta()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if is_equipe() then return new; end if;
  begin
    perform avisar_equipe((select array_agg(id) from perfis where papel = 'equipe' and aprova),
      coalesce((select nome from perfis where id = auth.uid()), 'A loja') || ' começou a responder a aprovação da campanha '
        || coalesce((select nome from loja_campanhas where id = new.campanha_id), '') || '.',
      '/campanha/aprovar?portal=' || new.portal_id || '&id=' || new.campanha_id);
  exception when others then null; -- aviso que falha nunca impede a resposta da loja
  end;
  return new;
end $$;
revoke all on function public.campanha_aprovacao_primeira_resposta() from public, anon, authenticated;
create or replace trigger campanha_aprovacao_primeira_resposta after update of respostas on public.campanha_aprovacao
  for each row when (old.respostas = '{}'::jsonb and new.respostas <> '{}'::jsonb)
  execute function public.campanha_aprovacao_primeira_resposta();

-- O aviso de envio também leva a loja no link: a equipe abre a campanha certa, com qualquer portal aberto antes.
create or replace function public.campanha_aprovacao_enviar(p_id uuid)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare a campanha_aprovacao; faltam int; quem text; nome_c text; para uuid[];
begin
  select x.* into a from campanha_aprovacao x join loja_campanhas c on c.id = x.campanha_id
   where x.campanha_id = p_id and c.status = 'rascunho'
     and (is_equipe() or (x.aberta and pode_ver(x.portal_id) and not so_caixa())) for update of x;
  if a.campanha_id is null then raise exception 'Campanha não encontrada'; end if;
  select count(*) into faltam from jsonb_array_elements(a.pontos) p where coalesce(a.respostas->(p->>'n')->>'r', '') = '';
  if faltam > 0 then raise exception 'Ainda falta responder % ponto(s)', faltam; end if;
  select coalesce(nome, '') into quem from perfis where id = auth.uid();
  update campanha_aprovacao set enviada_em = now(), enviada_por = quem, updated_at = now() where campanha_id = p_id;
  if not is_equipe() then
    select nome into nome_c from loja_campanhas where id = p_id;
    select array_agg(id) into para from perfis where papel = 'equipe' and aprova;
    perform avisar_equipe(para, quem || ' respondeu a aprovação da campanha ' || nome_c || '.', '/campanha/aprovar?portal=' || a.portal_id || '&id=' || p_id);
  end if;
  return now();
end $$;
