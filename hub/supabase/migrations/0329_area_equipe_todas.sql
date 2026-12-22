-- Área da equipe em todas as lojas (janeiro/2027): a Lista da vez e a Gamificação do time ficam visíveis
-- como na loja piloto (atalho no Início, item em Pessoas no menu e link no rodapé da Área da equipe).
-- Tira as duas do menu_oculto de todo portal de mentoria e consultoria que tem time (sem_equipe = false).
set lock_timeout='8s';
update portais set menu_oculto = array(select x from unnest(menu_oculto) x where x not in ('/gestao/vez','/gestao/pontos'))
where ativo and tipo in ('Mentoria','Consultoria') and not coalesce(sem_equipe,false)
  and menu_oculto && array['/gestao/vez','/gestao/pontos'];
