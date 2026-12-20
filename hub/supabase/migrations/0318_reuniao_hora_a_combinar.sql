-- Reunião só com a data: "horário a combinar" é um estado válido (não é erro nem pendência da loja).
-- A data fica guardada ao meio-dia de Recife até a hora ser definida; as telas mostram "horário a combinar".
alter table public.reunioes add column if not exists hora_a_combinar boolean not null default false;
