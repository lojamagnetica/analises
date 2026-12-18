-- Biblioteca do Montador: a equipe guarda os prints enviados (originais dos modelos) no balde público "conteudo",
-- pasta biblioteca/. A regra do balde só aceitava as pastas do Conteúdo da casa e barrava o envio
-- ("new row violates row-level security policy"). Só a equipe sobe e vê; nada se apaga por aqui.
set lock_timeout = '8s';
create policy biblioteca_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'conteudo' and (storage.foldername(name))[1] = 'biblioteca' and public.is_equipe());
create policy biblioteca_ver on storage.objects for select to authenticated
  using (bucket_id = 'conteudo' and (storage.foldername(name))[1] = 'biblioteca' and public.is_equipe());
