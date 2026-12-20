"use client";

import { EmAtualizacao } from "@/components/EmAtualizacao";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Icone } from "@/components/Icone";
import { ACESSO_GERENTE, Carregando, primeiroNome, useDados, useLojaFoco, usePortal, useHub } from "@/lib/hub";
import { buscarContratoFoco } from "@/lib/foco";
import { estiloCapa, fotoDoSegmento, lerFotosSegmento, segmentoDaLoja, type FotosSegmento } from "@/lib/capa";
import { supabaseBrowser } from "@/lib/supabase/client";
import { dataCurta, dataHora, dia, hoje, mesAtual, MESES_ABREV } from "@/lib/formato";
import { buscarPlanos, mesDoPlano, mesesDoInicio, semanaDoDia } from "@/lib/plano-mes";
import { MESES } from "@/lib/conteudo";
import { buscarConsultoria, mesDaConsultoria } from "@/lib/consultoria";
import type { Passo } from "@/components/SetePassos";
import { SempreComVoce } from "@/components/SempreComVoce";
import { dadosCompletos, liberado, prazoDiagnostico, requisito, emOnboarding } from "@/lib/entrada";
import { buscarMeuContrato, pertoDoFim, tempoDoContrato } from "@/lib/contrato";
import { Renovacao } from "@/components/Renovacao";
import { MeuDia } from "@/components/MeuDia";
import { DirecaoDoDia } from "@/components/DirecaoDoDia";
import { AvisosDaLoja } from "@/components/AvisosDaLoja";
import { CaixaDaSemana } from "@/components/LeituraDaSemana";
import { SeusCombinados } from "@/components/SeusCombinados";
import { chaveDoAtalho, lerVisto, maisRecente, marcarVisto, podeMarcarVisto, temNovidade } from "@/lib/atalho-novo";
import { buscarAtalhosVistos, gravarAtalhoVisto, subirVistosDoAparelho } from "@/lib/atalho-visto";
import { buscarNovidades, juntarMarcados } from "@/lib/novidades-atalhos";
import { RankingDoMes } from "@/components/RankingVendedoras";
import { areaFechada } from "@/lib/bussola";
import { buscarCampanhaAtiva, buscarPostsDoDia } from "@/lib/campanha";
import { QuadroDoMes } from "@/components/QuadroDoMes";
import { gamificacaoLigada } from "@/lib/vez";
import { analisePendente } from "@/lib/instagram";
import { exibirLoja } from "@/lib/nome-loja";

const ATALHOS = [
  // O Planner de gestão saiu dos atalhos: fica só no menu lateral (MILA, 11/12/2026).
  { href: "/leitura", rotulo: "Leitura da semana", icone: "chart", cor: "var(--purple)" },
  { href: "/gestao/vez", rotulo: "Lista da vez", icone: "users", cor: "var(--orange)" },
  { href: "/gestao/pontos", rotulo: "Gamificação", icone: "target", cor: "var(--orange)" },
  // O Placar dos 90 dias volta aos atalhos de todas as lojas (MILA, 12/12/2026).
  { href: "/ciclo", rotulo: "Placar dos 90 dias", icone: "target", cor: "var(--purple)" },
  // Caixa é um atalho só: fechar e conferir ficam em abas dentro dele (MILA, 11/12/2026).
  { href: "/gestao/caixa", rotulo: "Caixa", icone: "calc", cor: "var(--green)" },
  // O Planeje do próximo mês: o nome do mês e o endereço são montados na tela.
  { href: "/planeje/mes", rotulo: "Planeje o próximo mês", icone: "cal", cor: "var(--green)" },
  // O ano de campanhas da loja, um tipo por mês (MILA, 12/12/2026).
  { href: "/campanha/calendario", rotulo: "Calendário magnético", icone: "cal", cor: "var(--orange)" },
  // Conteúdo: abre direto a programação da semana (o Montador de carrossel vem logo depois, em todas as lojas).
  { href: "/conteudo/semana", rotulo: "Conteúdo da semana", icone: "insta", cor: "var(--blue)" },
  // O mural é atualizado toda semana (metas, dia do conhecimento, escala do mês e calendário).
  { href: "/mural", rotulo: "Mural da loja", icone: "target", cor: "var(--orange)" },
];

const PASSOS_ENTRADA = [
  { chave: "video" as const, titulo: "Assistir ao vídeo de boas-vindas", href: "/comece" },
  { chave: "loja" as const, titulo: "Preencher os Dados da loja", href: "/personalizacao" },
  { chave: "equipe" as const, titulo: "Cadastrar a sua equipe e fazer o teste de perfil", href: "/personalizacao/etapa?n=5" },
];

export default function Inicio() {
  const { portal, nome, pers, comoLoja, equipe, entrada, persFaltam, gerente } = usePortal();
  // Quem está de fato logado: a equipe "vendo como a loja" continua sendo equipe e nunca tira o laranja.
  const daEquipe = useHub().equipe;
  const consultoria = portal.tipo === "Consultoria";
  const mes = mesAtual();
  useEffect(() => { document.title = "Início · magnética.hub"; }, []);
  const [fotosSeg, setFotosSeg] = useState<FotosSegmento | null>(null);
  useEffect(() => { lerFotosSegmento().then(setFotosSeg).catch(() => setFotosSeg({})); }, []);
  // Atalhos que ficam laranja quando tem novidade que a LOJA ainda não abriu. Só a lojista tira o laranja:
  // a Camilla e o time (inclusive "ver como loja") veem o mesmo laranja que a loja e não marcam nada (MILA, 12/12/2026).
  const visaoEquipe = equipe && !comoLoja;
  // Mais os atalhos que a equipe marcou como novidade para esta loja (portais.atalhos_novos).
  const { dados: novidades } = useDados(async () => juntarMarcados(await buscarNovidades(portal.id, visaoEquipe).catch(() => ({} as Record<string, string>)), portal.atalhos_novos), [portal.id, visaoEquipe, portal.atalhos_novos]);
  const { dados: vistosBanco } = useDados(() => buscarAtalhosVistos(portal.id).catch(() => ({} as Record<string, string>)), [portal.id]);
  const [vistos, setVistos] = useState<Record<string, string>>({});
  // O que a lojista já tinha aberto só no aparelho dela sobe para o banco (a equipe passa a ver igual).
  useEffect(() => {
    if (!podeMarcarVisto(daEquipe) || !vistosBanco || !novidades) return;
    subirVistosDoAparelho(portal.id, Object.keys(novidades), vistosBanco);
  }, [portal.id, daEquipe, vistosBanco, novidades]);
  // Análise do Instagram liberada e ainda não vista: entra nos atalhos até a loja marcar "Já vi" (MILA, 11/12/2026).
  const { dados: analiseNova } = useDados(() => analisePendente(portal.id).catch(() => false), [portal.id]);
  // O Kit da marca fica em "Nossa marca": com a área fechada e sem nenhum montador pronto, o Montador mostra o cadeado.
  const { dados: temMontador } = useDados(async () => ((await supabaseBrowser().from("loja_montadores").select("id", { count: "exact", head: true }).eq("portal_id", portal.id).eq("ativo", true).eq("liberado", true)).count ?? 0) > 0, [portal.id]);
  const { dados } = useDados(async () => {
    const sb = supabaseBrowser();
    const [{ data: plano }, { data: datas }, { data: passos }, consult, { count: respondidas }, contrato, planosMes] = await Promise.all([
      sb.from("plano_itens").select("feito").eq("portal_id", portal.id),
      sb.from("datas_comerciais").select("mes, dia, titulo").in("mes", [mes, (mes + 1) % 12]).order("dia", { nullsFirst: true }),
      sb.from("jornada_passos").select("numero, titulo, descricao").order("numero"),
      consultoria ? buscarConsultoria(portal.id) : Promise.resolve(null),
      sb.from("solicitacoes").select("id", { count: "exact", head: true }).eq("portal_id", portal.id).eq("status", "Respondida"),
      buscarMeuContrato(portal.id).catch(() => null),
      buscarPlanos(portal.id).catch(() => []),
    ]);
    return { plano, datas, passos: (passos ?? []) as Passo[], consult, respondidas: respondidas ?? 0, contrato, planosMes };
  }, [portal.id]);
  // Contrato de Foco vigente: fica no topo para lembrar o resultado nº 1 sempre que entrar (o da loja em foco, quando há várias).
  const [lojaFoco] = useLojaFoco();
  const { dados: focoD } = useDados(() => buscarContratoFoco(portal.id, lojaFoco), [portal.id, lojaFoco]);
  const foco = focoD ?? null;
  // Modo campanha: com uma campanha valendo (do preparo ao fim), ela fica no atalho e o time fica recolhido no Meu dia.
  const { dados: camp } = useDados(async () => {
    const c = await buscarCampanhaAtiva(portal.id, undefined, lojaFoco || portal.lojas?.[0] || "").catch(() => null);
    return c ? { c, posts: await buscarPostsDoDia(portal.id, undefined, c.loja).catch(() => []) } : null;
  }, [portal.id, lojaFoco]);
  const campanha = camp?.c ?? null;
  if (!dados) return <Carregando />;
  const { plano, datas, consult, respondidas, contrato, planosMes } = dados;
  // 45 dias antes do fim do contrato: aviso de renovação.
  const fimContrato = contrato?.atual && pertoDoFim(contrato.atual) ? tempoDoContrato(contrato.atual) : null;

  const total = plano?.length ?? 0;
  const feitos = plano?.filter((p) => p.feito).length ?? 0;
  const pct = total ? Math.round((feitos / total) * 100) : 0;
  const passosEntrada = PASSOS_ENTRADA.filter((p) => !(portal.sem_equipe && p.chave === "equipe"));
  const etapa2 = pers.get(2)?.respostas;
  // Loja com mais de uma responsável ("Fulana e Ciclana"): a boas-vindas fala com todas, no plural sem gênero (há sócios homens).
  // Saudação só com os donos (acesso "Portal inteiro"), em qualquer filtro de loja: o mesmo nome do "Comece aqui" (Seu nome), senão o responsável do portal.
  const seuNome = typeof etapa2?.seu_nome === "string" ? etapa2.seu_nome.trim() : "";
  const socias = /\s+e\s+/.test(seuNome) ? seuNome : /\s+e\s+/.test(portal.responsavel ?? "") ? (portal.responsavel as string) : "";
  // Link gerencial: o Início fala com o próprio gerente, não com o dono.
  const quem = gerente ? primeiroNome(nome) : socias || (typeof etapa2?.seu_nome === "string" && etapa2.seu_nome) || (comoLoja && portal.responsavel) || primeiroNome(nome);
  const c = consult?.dados;
  const nMes = c ? mesDaConsultoria(c.inicio) : 0;
  const mesC = c ? c.meses[Math.min(Math.max(nMes, 1), c.meses.length) - 1] : null;
  const abertas = consult ? consult.acoes.filter((a) => a.tipo === "Ação da loja" && a.status !== "Feito").length : 0;
  // Áreas que a equipe tirou do menu desta loja (consultorias personalizadas) somem também dos atalhos.
  const ocultos = portal.menu_oculto ?? [];
  const escondido = (href: string) => ocultos.includes(href.split("?")[0]) || (ocultos.includes("gestao") && /^\/(gestao|metas)/.test(href)) || (ocultos.includes("clientes") && href.startsWith("/clientes"));
  const mesProx = mesesDoInicio().proximo;
  // Consultoria: sem o atalho da própria Consultoria (a gestão usa o Planner, a Lista da vez e as Reuniões).
  // Quadro do mês (consultoria): só no mês dele; ganha também o primeiro atalho.
  const quadro = c?.quadro_mes && c.quadro_mes.mes === hoje().slice(0, 7) ? c.quadro_mes : null;
  const nomeQuadro = MESES[mesAtual()].toLowerCase();
  const atalhos = (quadro ? [{ href: "/inicio#mes", rotulo: `Tudo de ${nomeQuadro}`, icone: "target", cor: "var(--red)" }] : [])
    .concat(analiseNova ? [{ href: "/conteudo", rotulo: "Sua análise do Instagram", icone: "insta", cor: "var(--orange)" }] : [])
    // Área Campanhas (piloto): um atalho só para todas as campanhas e os materiais delas, no lugar do bloco no topo.
    // Área Campanhas (piloto): a Análise do Instagram fica sempre ao lado das campanhas (MILA, 16/12/2026).
    .concat(portal.area_campanhas && !analiseNova ? [{ href: "/conteudo", rotulo: "Análise do Instagram", icone: "insta", cor: "var(--orange)" }] : [])
    .concat(portal.area_campanhas ? [{ href: "/campanhas", rotulo: "Campanhas", icone: "gift", cor: "var(--red)" }]
      : campanha ? [{ href: "/campanha", rotulo: `Campanha ${campanha.nome}`, icone: "gift", cor: "var(--red)" }] : [])
    // Área da equipe (acessos, pendências, números do time e mensagens): atalho principal de quem tem time (MILA, 18/12/2026).
    .concat(!portal.sem_equipe ? [{ href: "/time", rotulo: "Área da equipe", icone: "team", cor: "var(--purple)" }] : [])
    .concat(ATALHOS)
    // A análise da semana e do mês fica à mão da gestão (consultoria).
    .concat(consultoria ? [{ href: "/consultoria/reunioes", rotulo: "Reuniões de gestão", icone: "users", cor: "var(--blue)" }] : [])
    // Montador de carrossel em todas as lojas: sem campanha, ele abre pelo Kit da marca (MILA, 12/12/2026).
    .concat([{ href: "/conteudo/montador", rotulo: "Montador de carrossel", icone: "pencil", cor: "var(--blue)" }])
    // Loja na mão: o atalho do caixa vira Registrar venda.
    .map((a) => (portal.venda_diaria && a.href === "/gestao/caixa" ? { ...a, href: "/gestao/vendas", rotulo: "Registrar venda" } : a))
    .map((a) => (a.href === "/planeje/mes" ? { ...a, href: `/planeje/mes?m=${mesProx}`, rotulo: `Planeje ${mesDoPlano(mesProx).toLowerCase()}` } : a))
    // Loja sem equipe não tem fila de atendimento.
    .filter((a) => !((a.href === "/gestao/vez" || a.href === "/gestao/pontos" || a.href === "/gestao/conferencia") && portal.sem_equipe))
    // Gamificação oculta no Início até a data de liberação (lib/vez.ts).
    .filter((a) => a.href !== "/gestao/pontos" || gamificacaoLigada(hoje()))
    // PLANEJE escondido nesta loja: some também o atalho do planejamento do próximo mês.
    .filter((a) => !escondido(a.href) && !(a.href.startsWith("/planeje") && escondido("/planeje")))
    // Link gerencial: só os atalhos das páginas que ele abre, mais o Resultado e meta e o Fale com a Camilla (MILA, 16/12/2026).
    .concat(gerente ? [{ href: "/gestao/resultado", rotulo: "Resultado e meta", icone: "chart", cor: "var(--purple)" }, { href: "/assistente", rotulo: "Fale com a Camilla", icone: "users", cor: "var(--blue)" }] : [])
    .filter((a) => !gerente || ACESSO_GERENTE.some((p) => { const h = a.href.split(/[?#]/)[0]; return h === p || h.startsWith(p + "/"); }));
  const comNovidade = (href: string) => {
    const k = chaveDoAtalho(href);
    // A equipe ignora o que ficou guardado no aparelho dela: vale só quando a loja abriu.
    const visto = maisRecente(vistos[k] ?? vistosBanco?.[k], daEquipe ? null : lerVisto(portal.id, href));
    return !!novidades?.[k] && !trancado(href) && temNovidade(novidades[k], visto);
  };
  // A loja vê o cadeado nas áreas que ainda não abriram; a equipe vê tudo aberto.
  const ent = equipe ? null : entrada;
  const trancado = (href: string) => { if (!equipe && areaFechada(href)) return true;
    // Área Conteúdo com cadeado nesta loja (Equipe › portal): o atalho da Análise do Instagram mostra o cadeado.
    if (!equipe && href.startsWith("/conteudo") && (portal.menu_trancado ?? []).includes("conteudo")) return true;
    if (!equipe && (portal.menu_trancado ?? []).includes(href.split(/[?#]/)[0])) return true;
    if (!equipe && href === "/conteudo/montador" && temMontador === false && (portal.menu_trancado ?? []).includes("marca")) return true; const r = requisito(href.split("?")[0]); return !!ent && !!r && !liberado(r, ent); };
  const entradaAberta = !!ent && !ent.livre && !dadosCompletos(ent);
  // Onboarding: o Início mostra só a boas-vindas e o passo a passo de envio.
  const onboarding = emOnboarding(ent);
  // Mandou tudo e o Diagnóstico ainda não foi liberado: mostra o prazo.
  const esperandoDiag = !!ent && !ent.livre && dadosCompletos(ent) && !ent.diagnostico;
  // Diagnóstico liberado nos últimos 15 dias: avisa no Início.
  // PLANEJE AQUI: o foco da semana do plano deste mês e o lembrete do próximo (até o dia 20).
  const meses = mesesDoInicio();
  const planoAtual = planosMes.find((p) => p.mes === meses.atual);
  const planoProx = planosMes.find((p) => p.mes === meses.proximo);
  const focoSemana = planoAtual?.dados?.semanas?.[semanaDoDia(Number(hoje().slice(8)))]?.foco?.trim();
  const ajustar = [planoAtual, planoProx].find((p) => p?.status === "ajustar");
  // Cartão das datas: com o plano do mês atual já feito, ele já mostra o próximo mês para planejar.
  const mesCard = planoAtual ? (mes + 1) % 12 : mes;
  const mesCardIso = planoAtual ? meses.proximo : meses.atual;
  const datasCard = (datas ?? []).filter((d) => d.mes === mesCard);
  // Direção do dia: para a gestora (não o link gerencial), fora do onboarding e com a Gestão aberta nesta loja.
  const direcao = !onboarding && !gerente && !trancado("/gestao/caixa") && !escondido("/gestao/caixa");
  const diagnosticoNovo = !!ent?.diagnosticoEm && Date.now() - new Date(ent.diagnosticoEm).getTime() < 15 * 86_400_000;

  // Seus atalhos: em algumas lojas (portais.menu_ordem com "inicio-atalhos-topo") vão logo depois do "Hoje na campanha".
  const atalhosNoTopo = !!campanha && !!camp && (portal.menu_ordem ?? []).includes("inicio-atalhos-topo");
  const blocoAtalhos = (<>
      <div className="secao">Seus atalhos</div>
      <div className="atalhos">
        {/* Atalhos com cadeado (liberados em outra etapa) ficam no fim. */}
        {[...atalhos.filter((a) => !trancado(a.href)), ...atalhos.filter((a) => trancado(a.href))].map((a) => (
          <Link key={a.href} href={a.href} className={`atalho${comNovidade(a.href) || (analiseNova && a.href === "/conteudo") ? " novo" : ""}`} style={{ ["--c" as string]: a.cor }}
            onClick={() => {
              if (!podeMarcarVisto(daEquipe)) return;
              const k = chaveDoAtalho(a.href); const em = marcarVisto(portal.id, a.href);
              setVistos((v) => ({ ...v, [k]: em }));
              gravarAtalhoVisto(portal.id, a.href, em).catch(() => undefined);
            }}>
            <span className="quadrado"><Icone nome={a.icone} /></span>
            {a.rotulo}{trancado(a.href) ? <> <Icone nome="lock" className="tranca" /></> : null}
            {(comNovidade(a.href) || (analiseNova && a.href === "/conteudo")) && <small className="novidade">tem novidade</small>}
            {/* Lista da vez: os atendimentos de cada vendedora, hoje e no mês. */}
            {/* PLANEJE do mês seguinte: o prazo de envio para a Camilla (dia 20) à vista, ou o enviado ✓. */}
            {a.href.startsWith("/planeje/mes") && !trancado(a.href) && (
              planoProx && planoProx.status !== "rascunho"
                ? <small style={{ color: "var(--feito)", fontWeight: 700, fontSize: "var(--fs-legenda)" }}>Enviado ✓</small>
                : <small style={{ color: "var(--red)", fontWeight: 700, fontSize: "var(--fs-legenda)", lineHeight: 1.25 }}>
                    {Number(hoje().slice(8)) > 20 ? "Prazo passou: envie hoje" : `Planeje e envie para a Camilla até 20/${hoje().slice(5, 7)}`}
                  </small>
            )}
          </Link>
        ))}
      </div>
  </>);

  return (
    <>
      {portal.venda_diaria && (
        <div className="linha mt" style={{ gap: 10, flexWrap: "wrap" }}>
          <Link className="btn p" href="/gestao/vendas">+ Registrar venda</Link>
          <Link className="btn s" href="/gestao/crediario">Crediário</Link>
          <Link className="btn s" href="/gestao/minhas-compras">Compras</Link>
          <Link className="btn s" href="/gestao/estoque-loja">Estoque</Link>
          <Link className="btn s" href="/clientes">Minhas clientes</Link>
        </div>
      )}
      {/* Topo compacto (Caso 6, ajuste fino): saudação numa linha, foto pequena ao lado e o Contrato de Foco em cartão fino,
          para o Meu dia e a rotina aparecerem na primeira tela. */}
      {/* A foto é a oficial do segmento da loja (Empresa › Marca), nunca subida pela loja; sem foto, a seda bordô. */}
      <div className="heroi compacto mt" style={estiloCapa(fotoDoSegmento(fotosSeg, segmentoDaLoja(portal)))}>
        <div className="heroi-saudacao">
          <h1 title={portal.lojas?.length > 1 ? `Hub da ${portal.lojas.map(exibirLoja).join(" e ")}` : `Hub da ${exibirLoja(portal.loja)}`}>
            {socias ? `Que bom ter vocês aqui, ${socias}!` : `Que bom ter você aqui, ${quem}!`}
          </h1>
          <EmAtualizacao portalId={portal.id} superficie="saudacao" style={{ marginTop: 4 }} />
          {/* Loja marcada no seletor: a página inteira é dela, e o topo diz qual é. */}
          {(portal.lojas?.length ?? 0) > 1 && <p className="heroi-loja" style={{ margin: "2px 0 0", opacity: 0.9 }}>{lojaFoco ? `Você está vendo a ${exibirLoja(lojaFoco)}` : `Você está vendo as ${portal.lojas.length} lojas juntas`}</p>}
        </div>
        {/* O quadro "Próximo encontro no Meet" saiu do Início (pedido da Camilla, 22/11/2026). */}
        {/* A campanha não aparece no topo: no Início ela fica só no atalho (regra: nada se repete em dois blocos). */}
        {/* Contrato de Foco: faixa larga e baixa logo abaixo do nome (o resultado à esquerda, a meta e o de acordo à direita). */}
        {!onboarding && foco?.resultado && !gerente && (
          <Link href="/painel" className="meet foco" style={{ color: "inherit", textDecoration: "none" }}>
            <div className="foco-texto">
              <small className="rotulo-pequeno" style={{ color: "rgba(251,245,236,.78)" }}>Contrato de Foco · o resultado nº 1</small>
              {/* No Início vai a versão curta; o contrato completo fica no Diagnóstico. */}
              <b style={{ display: "block", marginTop: 2, lineHeight: 1.2, fontFamily: "var(--font-marca)", fontSize: "var(--fs-cartao)", fontWeight: 600 }}>{foco.curto?.trim() || foco.resultado}</b>
            </div>
            <div className="foco-linha">
              <span>{foco.de_acordo_em ? `✓ De acordo em ${dataCurta(foco.de_acordo_em.slice(0, 10))} · ver o contrato` : equipe ? "Esperando o de acordo da loja" : "Falta o seu de acordo · toque para ver"}</span>
            </div>
          </Link>
        )}
      </div>

      {/* Direção do dia (MILA, 18/12/2026): Hoje com a ação nº 1, Sua semana, Suas 4 frentes e Seu mês, logo abaixo do topo.
          Atalhos, rotina completa, Seu time no mês e atitudes ficam abaixo: são ferramenta e detalhe, não direção. */}
      {direcao && (
        <DirecaoDoDia portalId={portal.id} loja={lojaFoco} lojas={portal.lojas ?? []} estoque={pers.get(8)?.respostas} ocultos={ocultos}
          modo={{ solo: !!portal.sem_equipe, vendaDiaria: !!portal.venda_diaria, apoio: portal.apoio_conteudo }}
          mentoria={portal.tipo === "Mentoria"} campanha={campanha?.nome ?? null} equipe={daEquipe} />
      )}

      {!onboarding && <>
      {/* Meu dia logo abaixo do topo (pedido da Camilla, 18/12/2026: aparecer na primeira tela). Primeiro o que fazer hoje (Meu dia), depois os atalhos. Os 7 passos saíram do Hub (MILA, 12/12/2026): o caminho da loja é o Placar dos 90 dias. */}
      {!trancado("/gestao/caixa") && !escondido("/gestao/caixa") ? (
        <div className="mt" id="meu-dia"><MeuDia semPlacar={direcao} portalId={portal.id} estoque={pers.get(8)?.respostas} modo={{ solo: !!portal.sem_equipe, vendaDiaria: !!portal.venda_diaria, apoio: portal.apoio_conteudo }} lojas={portal.lojas ?? []} canais={portal.canais ?? []} lateral={<RankingDoMes compacto />} campanha={!!campanha}
          acaoUm={campanha && campanha.inicio === hoje() ? { texto: `Hoje começa a campanha ${campanha.nome}`, href: portal.area_campanhas ? "/campanhas" : "/campanha", botao: "Abrir a campanha" } : undefined} atalhos={!atalhosNoTopo ? blocoAtalhos : undefined} /></div>
      ) : <>
        {!consultoria && <SempreComVoce />}
        {!atalhosNoTopo && blocoAtalhos}
      </>}
      </>}

      {!onboarding && quadro && <QuadroDoMes q={quadro} nomeMes={nomeQuadro} portalId={portal.id} />}
      {!onboarding && atalhosNoTopo && blocoAtalhos}
      {!equipe && <AvisosDaLoja />}
      {!onboarding && <div id="caixa-semana"><CaixaDaSemana /></div>}

      {entradaAberta && ent && (
        <div className="card card-borda mt" style={{ ["--c" as string]: "var(--red)" }}>
          <h3 style={{ marginTop: 0 }}>Para montar o seu Diagnóstico · {passosEntrada.filter((p) => ent[p.chave]).length} de {passosEntrada.length}</h3>
          <p className="mudo" style={{ marginTop: -4 }}>Com esses dados a equipe monta o Diagnóstico da sua loja: ele fica pronto na quarta-feira depois de 5 dias úteis do envio completo. É dele que saem o seu Plano de Ação e o resto do Hub.</p>
          <div className="grade g3" style={{ gap: 10 }}>
            {passosEntrada.map((p, i) => (
              <Link key={p.chave} href={p.href} className="marcar" style={{ gap: 10 }}>
                <span className={`selo ${ent[p.chave] ? "feito" : "espera"}`}>{ent[p.chave] ? "✓" : i + 1}</span>
                <span>{p.titulo}{p.chave === "loja" && !ent.loja ? ` · falta${persFaltam > 1 ? "m" : ""} ${persFaltam}` : ""}</span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {esperandoDiag && ent && (
        <div className="card card-borda mt" style={{ ["--c" as string]: "var(--green)" }}>
          <h3 style={{ marginTop: 0 }}>Recebemos tudo!</h3>
          <p className="mudo" style={{ margin: 0 }}>
            Seu Diagnóstico fica pronto na quarta-feira depois de 5 dias úteis do envio{ent.dadosEm ? <>: <b>{dataCurta(prazoDiagnostico(ent.dadosEm))}</b></> : ""}.
            Assim que ele sair, o Plano de Ação e as outras áreas abrem para você.
          </p>
          <p style={{ margin: "10px 0 0" }}>Lembrou de algo ou tem mais algum arquivo? Relatório do sistema sobe nos <Link className="link-loja" href="/envios#relatorios">Envios da loja</Link>; o resto, no Fale com a Camilla.</p>
        </div>
      )}

      {diagnosticoNovo && (
        <div className="card card-borda mt" style={{ ["--c" as string]: "var(--green)" }}>
          <h3 style={{ marginTop: 0 }}>Seu Diagnóstico está pronto!</h3>
          <p className="mudo" style={{ margin: 0 }}>Veja como a sua loja está hoje: estoque, compras, linhas, fornecedores e a análise do seu Instagram. O seu Plano de Ação e as ferramentas da mentoria também já abriram.</p>
          <Link className="btn p peq mt" href="/painel">Ver o meu Diagnóstico →</Link>
        </div>
      )}

      {!trancado("/planeje") && focoSemana && (
        <Link href={escondido("/planeje") ? "/plano" : `/planeje/mes?m=${meses.atual}`} className="card card-borda mt" style={{ ["--c" as string]: "var(--purple)", display: "block", textDecoration: "none", color: "inherit" }}>
          <small className="mudo">Foco desta semana · do seu plano de {mesDoPlano(meses.atual).toLowerCase()}</small>
          <div style={{ whiteSpace: "pre-wrap", fontWeight: 600, marginTop: 4 }}>{focoSemana}</div>
        </Link>
      )}

      {ajustar && (
        <Link href={`/planeje/mes?m=${ajustar.mes}`} className="card card-borda mt linha entre" style={{ ["--c" as string]: "var(--orange)", textDecoration: "none", color: "inherit" }}>
          <span><b>A Camilla pediu ajustes</b> no seu plano de {mesDoPlano(ajustar.mes).toLowerCase()}.</span>
          <span className="btn s peq">Ver</span>
        </Link>
      )}

      {respondidas > 0 && (
        <Link href="/assistente" className="card card-borda mt linha entre" style={{ ["--c" as string]: "var(--purple)", textDecoration: "none", color: "inherit" }}>
          <span><b>Você tem {respondidas === 1 ? "1 resposta nova" : `${respondidas} respostas novas`}</b> em Fale com a Camilla.</span>
          <span className="btn s peq">Ver resposta{respondidas === 1 ? "" : "s"}</span>
        </Link>
      )}

      {fimContrato && contrato && <Renovacao portalId={portal.id} faltam={fimContrato.faltam} consultoria={consultoria} pedida={contrato.pedida} />}

      {/* Com o quadro do mês, os combinados ficam dentro dele ("O que acelerar"). */}
      {/* Com a direção do dia, os combinados estão em "Sua semana" (com o prazo e o Feito): não se repetem aqui. */}
      {!onboarding && !quadro && !direcao && <SeusCombinados portalId={portal.id} />}

      {ent && (ent.livre || (ent.video && ent.loja && ent.equipe)) && (
        <p className="ajuda"><Link className="link-loja" href="/comece">▶ Rever o vídeo de boas-vindas e o passo a passo</Link></p>
      )}

      {/* No onboarding, o Início fica só com a boas-vindas e o passo a passo de envio. */}
      {!onboarding && !gerente && <>
      <div className="grade g3 mt">
        {consultoria ? (
          <>
            <div className="card card-borda" style={{ ["--c" as string]: "var(--purple)" }}>
              <h3>Sua consultoria</h3>
              {c && mesC ? (
                <>
                  <p className="mudo">{nMes > c.duracao ? "Encerramento" : `Mês ${nMes} de ${c.duracao} · ${mesC.nome}`}{mesC.foco ? ` · ${mesC.foco}` : ""}</p>
                  <div className="barra"><i style={{ width: `${(Math.min(nMes, c.duracao) / c.duracao) * 100}%` }} /></div>
                </>
              ) : <p className="mudo">A estrutura da sua consultoria está sendo montada.</p>}
              <Link className="btn s peq mt" href="/consultoria">Abrir a consultoria</Link>
            </div>
            <div className="card card-borda" style={{ ["--c" as string]: "var(--red)" }}>
              <h3>Ações da quinzena</h3>
              <p className="mudo">{abertas ? `${abertas} ${abertas === 1 ? "ação aberta" : "ações abertas"} até o próximo encontro` : "Tudo em dia por aqui"}</p>
              <Link className="btn s peq mt" href="/consultoria">Ver as ações</Link>
            </div>
          </>
        ) : (
          <>
            <div className="card card-borda" style={{ ["--c" as string]: "var(--red)" }}>
              <h3>Plano de ação{trancado("/plano") ? <> <Icone nome="lock" className="tranca" /></> : null}</h3>
              {trancado("/plano") ? (
                <p className="mudo">Seu plano é montado a partir do seu Diagnóstico. Ele abre quando o Diagnóstico ficar pronto.</p>
              ) : (
                <>
                  <p className="mudo">{total ? `${feitos} de ${total} tarefas feitas` : "Seu plano está sendo montado"}</p>
                  <div className="barra"><i style={{ width: `${pct}%` }} /></div>
                  <Link className="btn s peq mt" href="/plano">Abrir plano</Link>
                </>
              )}
            </div>
          </>
        )}
        <div className="card card-borda" style={{ ["--c" as string]: "var(--green)" }}>
          <h3>Datas de {MESES[mesCard].toLowerCase()}</h3>
          <p className="mudo">
            {datasCard.map((d) => (d.dia ? `${d.titulo} (${d.dia}/${MESES_ABREV[mesCard]})` : d.titulo)).join(" · ") || "Sem datas cadastradas"}
          </p>
          {!escondido("/planeje") && <Link className="btn s peq" href={`/planeje/mes?m=${mesCardIso}`}>Planejar {MESES[mesCard].toLowerCase()}</Link>}
        </div>
      </div>
      </>}
    </>
  );
}
