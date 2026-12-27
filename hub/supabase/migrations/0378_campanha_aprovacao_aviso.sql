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
      '/campanha/aprovar?id=' || new.campanha_id);
  exception when others then null; -- aviso que falha nunca impede a resposta da loja
  end;
  return new;
end $$;
revoke all on function public.campanha_aprovacao_primeira_resposta() from public, anon, authenticated;
create or replace trigger campanha_aprovacao_primeira_resposta after update of respostas on public.campanha_aprovacao
  for each row when (old.respostas = '{}'::jsonb and new.respostas <> '{}'::jsonb)
  execute function public.campanha_aprovacao_primeira_resposta();
