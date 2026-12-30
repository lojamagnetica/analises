-- Montador › Campanhas por mês (pedido da Camilla, 27/12/2026): meses com cadeado para as lojas, com a data a partir de
-- quando cada um fecha. Dezembro segue aberto até o fim do ano (Natal e Ano Novo ainda em uso). Abre e fecha pela tela da equipe.
insert into public.hub_config (chave, valor) values ('montador_meses_cadeado', '{"fevereiro":"2026-12-27","março":"2026-12-27","abril":"2026-12-27","maio":"2026-12-27","junho":"2026-12-27","julho":"2026-12-27","agosto":"2026-12-27","setembro":"2026-12-27","outubro":"2026-12-27","novembro":"2026-12-27","dezembro":"2027-01-01"}'::jsonb)
on conflict (chave) do nothing;
