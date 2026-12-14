-- Nova sociedade (14/12/2026): o Comercial passa a ser da Claudia. Tira Yan e Aline da triagem do WhatsApp no método (texto que os agentes leem).
set lock_timeout = '8s';
update metodo
   set dados = jsonb_set(dados, '{texto}', to_jsonb(replace(dados->>'texto', 'Venda, renovação, upgrade, lead: Yan e Aline (Comercial).', 'Venda, renovação, upgrade, lead: Claudia (Comercial).')))
 where dados->>'texto' like '%Venda, renovação, upgrade, lead: Yan e Aline (Comercial).%';
