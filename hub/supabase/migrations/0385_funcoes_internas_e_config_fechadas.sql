-- Rotinas internas só para o banco (cron) e o service_role; configurações internas só para a equipe.
-- Aplicada em 29/12/2026 com o ok da Camilla. Nenhum dado muda.
set lock_timeout = '8s';

-- 1) Chamadas só pelo cron e pela função pos-venda (service_role). Nenhuma tela usa.
revoke execute on function public.chamar_resgate_do_dia(uuid), public.chamar_aniversario_do_dia(uuid),
  public.leitura_alertas(boolean), public.leitura_faltas(uuid, date, date) from public, anon, authenticated;

-- 2) A loja segue lendo as chaves que as telas dela usam; as internas, só a equipe.
alter policy hub_config_ler on public.hub_config
  using ((select (is_equipe() or meu_portal() is not null))
    and ((select is_equipe()) or chave not in ('preparo_atualizar_pedido', 'webinar_roteiro', 'respondi_webhook_chave')));
