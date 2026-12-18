-- Porteiro dos arquivos do caixa: assim que a loja sobe um arquivo de caixa (relatorios/{portal}/gestao/{loja}/{dia}/caixa_*),
-- o banco chama a Edge Function arquivo-recebido, que confere a loja, lança o caixa do dia e gera o pós-venda na hora.
set lock_timeout = '8s';

create or replace function public.arquivo_recebido()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if new.bucket_id = 'relatorios' and new.name ~ '^[0-9a-f-]{36}/gestao/[^/]+/\d{4}-\d{2}-\d{2}/caixa_[^/]+$' and new.name !~* '\.txt$' then
    perform net.http_post(
      url := 'https://gnbjberxugnqzbxvzinh.supabase.co/functions/v1/arquivo-recebido',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-aviso', (select decrypted_secret from vault.decrypted_secrets where name = 'aviso_chave')),
      body := jsonb_build_object('caminho', new.name),
      timeout_milliseconds := 30000
    );
  end if;
  return new;
exception when others then
  -- O envio do arquivo nunca falha por causa do porteiro: as rodadas fixas continuam como garantia.
  raise warning 'arquivo_recebido: %', sqlerrm;
  return new;
end;
$$;

drop trigger if exists arquivo_recebido on storage.objects;
create trigger arquivo_recebido after insert on storage.objects
  for each row execute function public.arquivo_recebido();
