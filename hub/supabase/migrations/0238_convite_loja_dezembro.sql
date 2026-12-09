-- Loja de alto fluxo em dezembro (a pedido da Camilla): a mensagem pronta convida a cliente para vir na loja,
-- no lugar de "te mando as fotos". Vale só para o portal abaixo e só em dezembro de 2026.
create or replace function public.chamar_convite_dezembro() returns trigger language plpgsql set search_path = public as $$
begin
  if new.portal_id = '50b4ea2c-8aeb-4bf3-8146-38d0e49e5670' and (now() at time zone 'America/Recife')::date between '2026-12-01' and '2026-12-31'
     and new.mensagem ~* 'te mando as fotos' then
    new.mensagem := regexp_replace(new.mensagem, '[Tt]e mando as fotos[^?]*\?', 'Consegue vir na loja essa semana para eu te apresentar em primeira mão?');
    new.mensagem := regexp_replace(new.mensagem, '\s{2,}', ' ', 'g');
  end if;
  return new;
end $$;
drop trigger if exists chamar_convite_dezembro on public.loja_chamar;
create trigger chamar_convite_dezembro before insert or update of mensagem on public.loja_chamar
  for each row execute function public.chamar_convite_dezembro();
