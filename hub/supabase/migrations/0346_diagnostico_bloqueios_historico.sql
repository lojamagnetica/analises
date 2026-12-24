-- Histórico dos bloqueios da conferência do Diagnóstico (23/12/2026): cada bloqueio fica guardado com o rascunho
-- bloqueado e o que foi encontrado, em vez de ser sobrescrito pela versão refeita. Nada se apaga.
set lock_timeout = '8s';
alter table public.diagnostico_preparo add column if not exists bloqueios_historico jsonb not null default '[]';
