-- Montador com IA (pedido da Camilla, 28/12/2026): quem usa, em quais lojas e o teto de montagens do mês.
-- As pessoas e as lojas (grupo de modelos e o jeito da marca) são preenchidas só no banco: este repositório é público.
insert into public.hub_config (chave, valor)
values ('montador_ia', '{"pessoas": [], "teto_mes": 100, "lojas": {}}'::jsonb)
on conflict (chave) do nothing;
