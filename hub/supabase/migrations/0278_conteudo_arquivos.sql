-- Arquivos do Conteúdo da casa (vídeo, capa, imagens) no bucket público "conteudo", na pasta do post.
-- Sobe, vê e tira quem pode mexer no post: a Camilla (pode_aprovar) ou a dona do perfil (conteudo_pasta_ok, em 0236).
-- Já aplicado no banco em 07/12/2026 (com o ok da Camilla); este arquivo só registra.
set lock_timeout = '8s';

drop policy if exists conteudo_arquivos_subir on storage.objects;
create policy conteudo_arquivos_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'conteudo' and public.conteudo_pasta_ok((storage.foldername(name))[1]));
drop policy if exists conteudo_arquivos_apagar on storage.objects;
create policy conteudo_arquivos_apagar on storage.objects for delete to authenticated
  using (bucket_id = 'conteudo' and public.conteudo_pasta_ok((storage.foldername(name))[1]));
drop policy if exists conteudo_arquivos_ver on storage.objects;
create policy conteudo_arquivos_ver on storage.objects for select to authenticated
  using (bucket_id = 'conteudo' and public.conteudo_pasta_ok((storage.foldername(name))[1]));
