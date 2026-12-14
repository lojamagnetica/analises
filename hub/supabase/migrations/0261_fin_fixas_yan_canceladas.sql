-- Já aplicado em 14/12/2026 (MILA: "cancelados"): as 3 ferramentas do Comercial pagas pelo Yan saem das despesas fixas.
set lock_timeout = '8s';
update fin_fixas set ativo = false, obs = trim(coalesce(obs,'') || ' Cancelada em 12/2026 (saída do Yan).')
 where ativo and pagador = 'Yan' and nome in ('Mindmeister (Comercial)','ChatGPT (Comercial)','Google Meet (Comercial)');
