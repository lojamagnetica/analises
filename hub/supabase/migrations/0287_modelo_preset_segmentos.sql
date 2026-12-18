-- Montador: o que a equipe define na aprovação/liberação do modelo (pedido da Camilla em 18/12/2026).
-- logo_preset: o estado INICIAL da logo quando a loja abre o modelo ('' = como no modelo; 'sem' = sem logo; ou um canto).
--   A loja continua podendo mudar no editor. Padrão '' (nada muda nos modelos já liberados).
-- segmentos_extra: outros segmentos (pastas) em que o modelo também aparece, sem sair do segmento dele.
set lock_timeout = '8s';
alter table public.modelos_design add column if not exists logo_preset text not null default ''
  check (logo_preset in ('', 'sup-esq', 'sup-dir', 'inf-esq', 'inf-dir', 'sem'));
alter table public.modelos_design add column if not exists segmentos_extra text[] not null default '{}';

-- Caso concreto: a página 3 do pack feminino, liberada para a Cantinho (infantil), sem logo e também na pasta Infantil.
update public.modelos_design set logo_preset = 'sem', segmentos_extra = array['Infantil']
where nome = 'pack-feminino-pagina3-ficha-conjunto' and situacao = 'aprovado';
