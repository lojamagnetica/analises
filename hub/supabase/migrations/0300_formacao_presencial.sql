-- Área interna "Formação Gerencial Presencial" (Hub da empresa): visão geral do evento, planejamento com dono e prazo,
-- inscritas (vindas do Respondi, funil "presencial") e a prova da edição anterior. Só a equipe enxerga (is_equipe).
set lock_timeout = '8s';

-- 1) O evento (uma linha por edição; "evento" é o mesmo texto usado em formacao_inscritos.evento)
create table if not exists public.formacao_eventos (
  evento          text primary key,
  data            date,
  cidade          text not null default 'Recife, PE',
  local           text not null default 'a definir',
  vagas           int not null default 20,
  lote1_nome      text not null default 'Lote de lançamento',
  lote1_preco     numeric,
  lote2_nome      text not null default 'Segundo lote',
  lote2_preco     numeric,
  estado          text not null default 'Planejamento' check (estado in ('Planejamento', 'Inscrições abertas', 'Encerrado', 'Realizado')),
  prova_feedbacks text,   -- link do destaque de feedbacks no Instagram
  prova_videos    text,   -- link da pasta de vídeos da edição anterior no Drive
  prova_obs       text,
  updated_at      timestamptz not null default now()
);
alter table public.formacao_eventos enable row level security;
drop policy if exists formacao_eventos_equipe on public.formacao_eventos;
create policy formacao_eventos_equipe on public.formacao_eventos for all using (public.is_equipe()) with check (public.is_equipe());
grant select, insert, update, delete on public.formacao_eventos to authenticated;

-- 2) Planejamento: todo item tem dono (Camilla ou Claudia) e prazo.
create table if not exists public.formacao_tarefas (
  id         uuid primary key default gen_random_uuid(),
  evento     text not null references public.formacao_eventos (evento) on update cascade on delete cascade,
  frente     text not null check (frente in ('Programa do dia', 'Produção', 'Divulgação', 'Comercial', 'Pós-evento')),
  texto      text not null check (length(trim(texto)) > 0),
  dono       text not null check (dono in ('Camilla', 'Claudia')),
  prazo      date not null,
  feito      boolean not null default false,
  ordem      int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists formacao_tarefas_evento on public.formacao_tarefas (evento, frente, ordem);
alter table public.formacao_tarefas enable row level security;
drop policy if exists formacao_tarefas_equipe on public.formacao_tarefas;
create policy formacao_tarefas_equipe on public.formacao_tarefas for all using (public.is_equipe()) with check (public.is_equipe());
grant select, insert, update, delete on public.formacao_tarefas to authenticated;

-- 3) Inscritas: loja, cidade e nº de pessoas; situação do pagamento no fluxo da Claudia (link do InfinitePay no WhatsApp).
alter table public.formacao_inscritos add column if not exists loja text;
alter table public.formacao_inscritos add column if not exists cidade text;
alter table public.formacao_inscritos add column if not exists pessoas int;
alter table public.formacao_inscritos drop constraint if exists formacao_inscritos_status_check;
update public.formacao_inscritos set status = 'Aguardando contato' where status = 'Aguardando confirmação';
alter table public.formacao_inscritos alter column status set default 'Aguardando contato';
alter table public.formacao_inscritos add constraint formacao_inscritos_status_check
  check (status in ('Aguardando contato', 'Link enviado', 'Pago', 'Vaga confirmada', 'Cancelada'));

-- Ao entrar uma inscrita pelo Respondi, completa loja, cidade e nº de pessoas com a resposta do formulário.
create or replace function public.formacao_inscrito_completar() returns trigger language plpgsql security definer set search_path = public as $$
declare r record; q text; a text;
begin
  select bruto, extras into r from public.iscas_respostas
   where funil = 'presencial' and (lead_id = new.lead_id or (new.whatsapp is not null and public.zap_chave(whatsapp) = public.zap_chave(new.whatsapp)))
   order by coalesce(respondido_em, importado_em) desc limit 1;
  if r is null then return new; end if;
  new.loja := coalesce(new.loja, r.extras->>'Loja');
  for q, a in select key, value #>> '{}' from jsonb_each(coalesce(r.bruto, '{}'::jsonb)) loop
    if new.cidade is null and public.txt_simples(q) ~ 'cidade|onde (fica|voce mora)|de onde' then new.cidade := a;
    elsif new.pessoas is null and public.txt_simples(q) ~ 'quantas pessoas|quantos participantes|quantas vagas|quantos ingressos|quantas inscri|quantos vao|quem vai' then
      new.pessoas := nullif(substring(a from '\d+'), '')::int;
    elsif new.loja is null and public.txt_simples(q) ~ 'nome da (sua )?(loja|marca|empresa)|qual (e )?(a )?(sua )?(loja|marca)' then new.loja := a;
    end if;
  end loop;
  return new;
end $$;
drop trigger if exists formacao_inscrito_completar on public.formacao_inscritos;
create trigger formacao_inscrito_completar before insert on public.formacao_inscritos
  for each row execute function public.formacao_inscrito_completar();

-- 4) Nova edição: terça, 26/01/2027, Recife.
insert into public.formacao_eventos (evento, data) values ('Formação Gerencial Presencial · Recife', '2027-01-26')
on conflict (evento) do update set data = excluded.data;

insert into public.formacao_tarefas (evento, frente, texto, dono, prazo, ordem)
select 'Formação Gerencial Presencial · Recife', f, t, d, p::date, o from (values
  ('Programa do dia', 'Fechar o programa do dia (blocos: números, equipe, clientes e conteúdo)', 'Camilla', '2027-01-05', 1),
  ('Programa do dia', 'Montar os horários (abertura, blocos, coffee, almoço, encerramento)', 'Camilla', '2027-01-08', 2),
  ('Programa do dia', 'Preparar os slides e o material de apoio da turma', 'Camilla', '2027-01-19', 3),
  ('Produção', 'Fechar o local e confirmar capacidade para as vagas', 'Claudia', '2026-12-30', 1),
  ('Produção', 'Contratar coffee break e almoço', 'Claudia', '2027-01-12', 2),
  ('Produção', 'Contratar foto e vídeo do dia', 'Claudia', '2027-01-12', 3),
  ('Produção', 'Imprimir material, crachás e kit da turma', 'Claudia', '2027-01-22', 4),
  ('Divulgação', 'Separar os feedbacks e vídeos da edição anterior', 'Claudia', '2027-01-02', 1),
  ('Divulgação', 'Roteiro de stories da turma com os feedbacks da edição anterior', 'Camilla', '2027-01-05', 2),
  ('Divulgação', 'Post de abertura das inscrições', 'Camilla', '2027-01-06', 3),
  ('Divulgação', 'Stories de contagem regressiva (últimas vagas)', 'Camilla', '2027-01-20', 4),
  ('Comercial', 'Ligar o formulário de inscrição do Respondi ao Hub e testar', 'Claudia', '2027-01-05', 1),
  ('Comercial', 'Chamar cada inscrita no WhatsApp e enviar o link do InfinitePay', 'Claudia', '2027-01-23', 2),
  ('Comercial', 'Confirmar pagamentos e vagas na lista de inscritas', 'Claudia', '2027-01-23', 3),
  ('Comercial', 'Mensagem de véspera com endereço e horário', 'Claudia', '2027-01-25', 4),
  ('Pós-evento', 'Coletar feedbacks da turma no dia', 'Claudia', '2027-01-26', 1),
  ('Pós-evento', 'Receber e organizar fotos e vídeos do dia', 'Claudia', '2027-01-30', 2),
  ('Pós-evento', 'Gravar depoimentos e subir no destaque', 'Camilla', '2027-02-02', 3)
) as x(f, t, d, p, o)
where not exists (select 1 from public.formacao_tarefas where evento = 'Formação Gerencial Presencial · Recife');
