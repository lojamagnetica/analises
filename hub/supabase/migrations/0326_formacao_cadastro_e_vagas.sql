-- Formação presencial: cadastro de quem vai (feito pelo comprador depois do pagamento) e contador de vagas da página.
-- A página pública chama só duas funções (formacao_vagas e formacao_cadastro); as tabelas continuam só da equipe.
-- Vagas restantes = vagas do evento - vendidas fora do Hub (vendidas_fora) - pessoas pagas, confirmadas ou com cadastro feito.
set lock_timeout = '8s';

alter table public.formacao_eventos add column if not exists vendidas_fora int not null default 0;
update public.formacao_eventos set vendidas_fora = 8 where evento = 'Formação Gerencial Presencial · Recife';

alter table public.formacao_inscritos add column if not exists funcao text;
alter table public.formacao_inscritos add column if not exists autoriza_stories boolean;
alter table public.formacao_inscritos add column if not exists compra_id uuid;

alter table public.formacao_inscritos drop constraint if exists formacao_inscritos_status_check;
alter table public.formacao_inscritos add constraint formacao_inscritos_status_check
  check (status in ('Aguardando contato', 'Link enviado', 'Cadastro feito', 'Pago', 'Vaga confirmada', 'Cancelada'));

create or replace function public.formacao_vagas() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'vagas', e.vagas,
    'restam', greatest(0, e.vagas - e.vendidas_fora - coalesce((
      select sum(coalesce(i.pessoas, 1)) from public.formacao_inscritos i
       where i.evento = e.evento and i.status in ('Cadastro feito', 'Pago', 'Vaga confirmada')), 0)::int))
  from public.formacao_eventos e
 where e.evento = 'Formação Gerencial Presencial · Recife';
$$;
grant execute on function public.formacao_vagas() to anon, authenticated;

-- p = { "loja": "...", "autoriza": true|false, "pessoas": [ { "nome": "...", "whatsapp": "...", "funcao": "Gerente"|"Dono" } ] }
create or replace function public.formacao_cadastro(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  ev constant text := 'Formação Gerencial Presencial · Recife';
  loja_t text := left(trim(coalesce(p->>'loja', '')), 80);
  aut boolean;
  compra uuid := gen_random_uuid();
  it jsonb; nome_t text; zap_t text; func_t text; n int := 0; total int;
begin
  if jsonb_typeof(p->'pessoas') <> 'array' then raise exception 'Informe quem vai.'; end if;
  total := jsonb_array_length(p->'pessoas');
  if total < 1 or total > 5 then raise exception 'Informe de 1 a 5 pessoas.'; end if;
  if length(loja_t) < 2 then raise exception 'Informe o nome da loja.'; end if;
  if jsonb_typeof(p->'autoriza') <> 'boolean' then raise exception 'Responda se autoriza a divulgação.'; end if;
  aut := (p->>'autoriza')::boolean;

  for it in select * from jsonb_array_elements(p->'pessoas') loop
    nome_t := left(trim(coalesce(it->>'nome', '')), 80);
    zap_t := regexp_replace(coalesce(it->>'whatsapp', ''), '\D', '', 'g');
    func_t := it->>'funcao';
    if length(nome_t) < 2 then raise exception 'Informe o nome de cada pessoa.'; end if;
    if length(zap_t) < 10 or length(zap_t) > 13 then raise exception 'Confira o telefone de %.', nome_t; end if;
    if func_t not in ('Gerente', 'Dono') then raise exception 'Informe se % é gerente ou dono.', nome_t; end if;

    -- mesma pessoa mandando de novo: atualiza em vez de duplicar
    update public.formacao_inscritos
       set nome = nome_t, loja = loja_t, funcao = func_t, autoriza_stories = aut, pessoas = 1, updated_at = now(),
           status = case when status in ('Aguardando contato', 'Link enviado', 'Cancelada') then 'Cadastro feito' else status end
     where evento = ev and public.zap_chave(whatsapp) = public.zap_chave(zap_t);
    if not found then
      insert into public.formacao_inscritos (evento, nome, whatsapp, loja, funcao, autoriza_stories, compra_id, pessoas, status, obs)
      values (ev, nome_t, zap_t, loja_t, func_t, aut, compra, 1, 'Cadastro feito', 'Cadastro feito pelo comprador depois do pagamento. Conferir o pagamento no InfinitePay.');
    end if;
    n := n + 1;
  end loop;
  return jsonb_build_object('ok', true, 'pessoas', n);
end $$;
grant execute on function public.formacao_cadastro(jsonb) to anon, authenticated;
