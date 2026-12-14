-- Financeiro: a divisão do lucro passa a ter histórico por período.
-- Nova sociedade (14/12/2026): de dezembro de 2026 em diante, Camilla 70% e Claudia 30%.
-- Setembro a novembro de 2026 guardam a divisão anterior (Camilla 50%, Claudia 10%, Yan 40%).
set lock_timeout = '8s';
alter table fin_config add column if not exists historico jsonb not null default '[]'::jsonb;
update fin_config
   set historico = '[{"ate":"2026-11","socios":[{"nome":"Camilla","pct":50},{"nome":"Claudia","pct":10},{"nome":"Yan","pct":40}]}]'::jsonb,
       socios = '[{"nome":"Camilla","pct":70},{"nome":"Claudia","pct":30}]'::jsonb
 where id = 1;
