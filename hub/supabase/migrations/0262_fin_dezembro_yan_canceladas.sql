-- Já aplicado em 14/12/2026 com o ok da MILA: tira de dezembro os 3 lançamentos das ferramentas do Yan que foram canceladas (não pagos).
set lock_timeout = '8s';
delete from fin_lancamentos where mes = '2026-12' and pagador = 'Yan' and pago = false
  and descricao in ('Mindmeister (Comercial)','ChatGPT (Comercial)','Google Meet (Comercial)');
