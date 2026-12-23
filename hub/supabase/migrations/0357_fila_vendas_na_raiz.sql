-- Fila de leitura (decisão da Camilla, 23/12/2026): relatório de vendas subido na preparação do Diagnóstico (raiz da
-- loja, "<13 dígitos>-vendas_12m__…" e parecidos) também entra na fila. Antes só estoque, receber e clientes entravam,
-- e o relatório de produtos vendidos nunca era lido ("vieram sem o produto"). Leitura pelo relatorio-ler, como os outros.
set lock_timeout = '8s';

create or replace function public.relatorio_recebido() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  if new.bucket_id = 'relatorios' and new.name !~* '\.txt$' and (
       new.name ~ '^[0-9a-f-]{36}/gestao/[^/]+/[^/]+/(estoque_linha|crediario_semana|estoque_marca|contas_receber|mais_vendidos|lista_vendas|vendas_cliente)__'
    or new.name ~ '^[0-9a-f-]{36}/\d{13}-(estoque|receber|clientes|vendas_12m|vendas_24m|vendas_produto|vendas_cliente|mais_vendidos|lista_vendas)__') then
    perform net.http_post(
      url := 'https://gnbjberxugnqzbxvzinh.supabase.co/functions/v1/relatorio-ler',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-aviso', (select decrypted_secret from vault.decrypted_secrets where name = 'aviso_chave')),
      body := jsonb_build_object('caminho', new.name), timeout_milliseconds := 30000);
  elsif new.bucket_id = 'relatorios' and new.name !~* '\.txt$' and new.name ~ '^[0-9a-f-]{36}/gestao/[^/]+/\d{4}-\d{2}-\d{2}/caixa_\d+__' then
    insert into loja_relatorios_lidos (arquivo, portal_id, legivel, motivo, lido_em)
    values (new.name, split_part(new.name, '/', 1)::uuid, true, 'fila: aguardando leitura dos produtos do caixa', now())
    on conflict (arquivo) do nothing;
  end if;
  return new;
exception when others then
  raise warning 'relatorio_recebido: %', sqlerrm;
  return new;
end $$;
