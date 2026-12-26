-- Posts e conferências do modelo só nascem na campanha CRIADA do modelo (tem data de abertura). Campanha que já existia e só
-- recebeu o registro do cenário (registrarCenario, sem abertura) continua com o conteúdo dela: liberar não gera nada por cima.
create or replace function trg_campanha_liberada_gera() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'liberada' and coalesce(old.status, '') <> 'liberada' and new.acao_id is not null and new.abertura is not null then
    perform campanha_gera_do_modelo(new.id);
  end if;
  return new;
end $$;
