-- Ajustes da sua semana: a equipe também EDITA o texto do item, e todas as saídas valem em qualquer item
-- (em aberto ou já marcado): editar, alterar a data, excluir e marcar feito. Cada mudança entra como registro novo
-- no histórico do combinado (quem, quando, de/para; na edição, o texto antes e depois). Nada se apaga.
create or replace function public.combinado_corrigir(p_id uuid, p_acao text, p_motivo text default null, p_prazo date default null, p_texto text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  c loja_combinados%rowtype; v_nome text; v_para text; h jsonb;
begin
  if not public.is_equipe() then raise exception 'Só a equipe pode ajustar itens.'; end if;
  select * into c from loja_combinados where id = p_id for update;
  if not found then raise exception 'Item não encontrado.'; end if;
  if c.status = 'excluido' then raise exception 'Este item já foi excluído.'; end if;
  select nome into v_nome from perfis where id = auth.uid();
  if p_acao = 'feito' then
    if c.status = 'feito' then raise exception 'Este item já está como feito.'; end if;
    v_para := 'feito';
  elsif p_acao = 'cancelar' then
    if coalesce(trim(p_motivo), '') = '' then raise exception 'Escreva o motivo do cancelamento.'; end if;
    v_para := 'cancelado';
  elsif p_acao = 'reagendar' then
    if p_prazo is null then raise exception 'Escolha a nova data.'; end if;
    v_para := 'aberto';
  elsif p_acao = 'excluir' then
    v_para := 'excluido';
  elsif p_acao = 'editar' then
    if coalesce(trim(p_texto), '') = '' then raise exception 'O texto não pode ficar vazio.'; end if;
    if trim(p_texto) = c.texto then raise exception 'O texto não mudou.'; end if;
    v_para := c.status;
  else
    raise exception 'Ação desconhecida: %', p_acao;
  end if;
  h := jsonb_strip_nulls(jsonb_build_object(
    'em', now(), 'por', coalesce(v_nome, 'Equipe'), 'por_id', auth.uid(),
    'acao', case when c.status = 'feito' and p_acao not in ('feito', 'editar') then 'feito_desfeito' when p_acao = 'editar' then 'editado' else p_acao end,
    'de', c.status, 'para', v_para, 'motivo', nullif(trim(coalesce(p_motivo, '')), ''),
    'prazo_antes', c.prazo, 'prazo_novo', case when p_acao = 'reagendar' then p_prazo end,
    'texto_antes', case when p_acao = 'editar' then c.texto end, 'texto_novo', case when p_acao = 'editar' then trim(p_texto) end,
    'feito_em_antes', case when c.status = 'feito' and p_acao not in ('feito', 'editar') then c.feito_em end));
  update loja_combinados set
    status = v_para,
    texto = case when p_acao = 'editar' then trim(p_texto) else texto end,
    prazo = case when p_acao = 'reagendar' then p_prazo else prazo end,
    feito_em = case when p_acao = 'feito' then now() else feito_em end,
    feito_por = case when p_acao = 'feito' then coalesce(v_nome, 'Equipe') else feito_por end,
    historico = coalesce(historico, '[]'::jsonb) || jsonb_build_array(h)
  where id = p_id;
  return h;
end $$;
revoke all on function public.combinado_corrigir(uuid, text, text, date, text) from public, anon;
grant execute on function public.combinado_corrigir(uuid, text, text, date, text) to authenticated;
revoke execute on function public.combinado_corrigir(uuid, text, text, date) from authenticated;
