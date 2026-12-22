-- Mapa final (G1, 22/12/2026): a Campanha do mês fica ligada em todas as lojas de mentoria e consultoria, com status único.
set lock_timeout='8s';
update portais set area_campanhas = true where ativo and tipo in ('Mentoria','Consultoria') and not coalesce(area_campanhas,false);
