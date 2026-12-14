-- Ex-integrantes da equipe (dez/2026): tira o acesso ao Hub sem apagar o histórico.
-- 1) perde o papel de equipe na hora (is_equipe() passa a ser falso, sem portal);
-- 2) a conta fica bloqueada para entrar de novo.
-- Para devolver o acesso: papel = 'equipe' e banned_until = null.
set lock_timeout = '8s';

update public.perfis
   set papel = 'mentorado', portal_id = null, funcao = 'Ex-equipe'
 where id in (
   'ffdc1408-6e41-4605-a919-b04f14f65aa1',
   'd7d90ac1-0f80-408b-bfab-a4713e9799c4',
   '45342bd1-862d-47b4-8feb-697d2df17f15'
 );

update auth.users
   set banned_until = 'infinity'
 where id in (
   'ffdc1408-6e41-4605-a919-b04f14f65aa1',
   'd7d90ac1-0f80-408b-bfab-a4713e9799c4',
   '45342bd1-862d-47b4-8feb-697d2df17f15'
 );
