-- Acesso preso a uma loja (perfis.loja_acesso) vê time, mural e boletos do mês só dela, como já é no caixa.
-- Linha sem loja (trabalha nas duas, mural único do time) continua para todos. Dona e equipe não mudam.
-- Aplicada em 30/12/2026 com o ok da Camilla. Nenhum dado muda.
set lock_timeout = '8s';

create policy equipe_so_da_loja on public.loja_equipe as restrictive for all
  using ((select is_equipe()) or coalesce(loja, '') = '' or loja_do_acesso_ok(loja));
create policy mural_so_da_loja on public.loja_mural as restrictive for all
  using ((select is_equipe()) or coalesce(loja, '') = '' or loja_do_acesso_ok(loja));
create policy boletos_mes_so_da_loja on public.loja_boletos_mes as restrictive for all
  using ((select is_equipe()) or coalesce(loja, '') = '' or loja_do_acesso_ok(loja));
