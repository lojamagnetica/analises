-- Itens para ajustar (área interna da equipe): status tem que ser verdade. Cada saída de um combinado
-- (feito de verdade, cancelar com motivo, reagendar com novo prazo, excluir) e cada correção de um "feito" antigo
-- entra como um registro novo no histórico (quem, quando, de qual status para qual). Nada do histórico é apagado:
-- excluir é o status 'excluido' (some de todas as telas, a loja nunca vê), e o feito_em original fica guardado.
create or replace function public.combinado_corrigir(p_id uuid, p_acao text, p_motivo text default null, p_prazo date default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  c loja_combinados%rowtype; v_nome text; v_para text; h jsonb;
begin
  if not public.is_equipe() then raise exception 'Só a equipe pode ajustar itens.'; end if;
  select * into c from loja_combinados where id = p_id for update;
  if not found then raise exception 'Item não encontrado.'; end if;
  select nome into v_nome from perfis where id = auth.uid();
  if p_acao = 'feito' then
    if c.status <> 'aberto' then raise exception 'Só um item em aberto pode ser marcado como feito.'; end if;
    v_para := 'feito';
  elsif p_acao = 'cancelar' then
    if coalesce(trim(p_motivo), '') = '' then raise exception 'Escreva o motivo do cancelamento.'; end if;
    v_para := 'cancelado';
  elsif p_acao = 'reagendar' then
    if p_prazo is null then raise exception 'Escolha o novo prazo.'; end if;
    v_para := 'aberto';
  elsif p_acao = 'excluir' then
    v_para := 'excluido';
  else
    raise exception 'Ação desconhecida: %', p_acao;
  end if;
  if c.status = 'excluido' then raise exception 'Este item já foi excluído.'; end if;
  h := jsonb_strip_nulls(jsonb_build_object(
    'em', now(), 'por', coalesce(v_nome, 'Equipe'), 'por_id', auth.uid(),
    'acao', case when c.status = 'feito' and p_acao <> 'feito' then 'feito_desfeito' else p_acao end,
    'de', c.status, 'para', v_para, 'motivo', nullif(trim(coalesce(p_motivo, '')), ''),
    'prazo_antes', c.prazo, 'prazo_novo', case when p_acao = 'reagendar' then p_prazo end,
    'feito_em_antes', case when c.status = 'feito' then c.feito_em end));
  update loja_combinados set
    status = v_para,
    prazo = case when p_acao = 'reagendar' then p_prazo else prazo end,
    feito_em = case when p_acao = 'feito' then now() else feito_em end,
    feito_por = case when p_acao = 'feito' then coalesce(v_nome, 'Equipe') else feito_por end,
    historico = coalesce(historico, '[]'::jsonb) || jsonb_build_array(h)
  where id = p_id;
  return h;
end $$;
revoke all on function public.combinado_corrigir(uuid, text, text, date) from public, anon;
grant execute on function public.combinado_corrigir(uuid, text, text, date) to authenticated;
