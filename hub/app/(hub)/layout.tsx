"use client";

import { Icone } from "@/components/Icone";
import { ConversaAberta } from "@/components/ConversaAberta";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Bloqueado } from "@/components/Bloqueado";
import { Menu, areaDaPagina, grupos, listaDoMenu, type PropsMenu } from "@/components/Menu";
import { AbasDaArea } from "@/components/AbasDaArea";
import { Ferramentas } from "@/components/Ferramentas";
import { GuiaDaTela } from "@/components/GuiaDaTela";
import { NovaVersao } from "@/components/NovaVersao";
import { Carregando, HubProvider, desvio, emDemonstracao, useHub } from "@/lib/hub";
import { ETAPAS } from "@/lib/conteudo";
import { emOnboarding, podeAbrir, requisito } from "@/lib/entrada";
import { buscarCursoAberto } from "@/lib/curso";
import { areaFechada } from "@/lib/bussola";
import { supabaseBrowser } from "@/lib/supabase/client";
import { AREAS_COM_NOVIDADE } from "@/lib/novidades-atalhos";
import { marcarVisto } from "@/lib/atalho-novo";
import { gravarAtalhoVisto } from "@/lib/atalho-visto";
import { exibirLoja } from "@/lib/nome-loja";
import { programaVisivel } from "@/lib/calendario2027";
import { Simbolo } from "@/components/Simbolo";
import { usePlanoMensal } from "@/lib/plano-mensal";
import { desafioAtivo } from "@/lib/mapa-final";
import { hoje as hojeRecife } from "@/lib/formato";
import { useCaminhoDoMenu } from "@/lib/minha-area";
import { buscarEstadosDaLoja, fechadaPorEstado, paginaDoPasso, PASSO_DA_AREA, type AreaEstado } from "@/lib/liberacoes";

/** Páginas que abrem mesmo antes do vídeo de boas-vindas. */
const ANTES_DO_VIDEO = ["/comece", "/guia", "/conta", "/sem-portal"];

function Casca({ children }: { children: React.ReactNode }) {
  const hub = useHub();
  // Plano Mensal: só nas lojas em que a chave está ligada (antes da aprovação da migração, só a loja de teste).
  const planoMensal = usePlanoMensal(hub.portal?.id);
  // Desafio Loja Viral no menu e no atalho só enquanto estiver ativo (ligado pela equipe ou nos 21 dias dele).
  const [desafio, setDesafio] = useState(false);
  useEffect(() => {
    const p = hub.portal;
    if (!p?.id) { setDesafio(false); return; }
    let vivo = true;
    supabaseBrowser().from("loja_conteudo").select("desafio").eq("portal_id", p.id).maybeSingle()
      .then(({ data }) => { if (vivo) setDesafio(desafioAtivo({ ligado: (p.menu_extra ?? []).includes("desafio"), inicio: (data?.desafio as { inicio?: string } | null)?.inicio ?? null, hoje: hojeRecife() })); });
    return () => { vivo = false; };
  }, [hub.portal?.id, hub.portal?.menu_extra?.join("|")]); // eslint-disable-line react-hooks/exhaustive-deps
  // Programa Calendário Estratégico 2027 no menu: quem decide é o banco (rascunho, portal pausado e vendedora ficam de fora).
  const [programa, setPrograma] = useState(false);
  useEffect(() => {
    if (!hub.portal?.id) { setPrograma(false); return; }
    let vivo = true;
    programaVisivel().then((v) => { if (vivo) setPrograma(v); }).catch(() => undefined);
    return () => { vivo = false; };
  }, [hub.portal?.id]);
  const router = useRouter();
  const caminho = usePathname().replace(/(.)\/$/, "$1");
  const caminhoDasAbas = useCaminhoDoMenu(caminho);
  // Equipe que abre uma página da empresa sai sozinha do "Ver como a loja" e do modo apresentação.
  const areaEquipe = caminho.startsWith("/empresa") || caminho.startsWith("/equipe");
  const equipe = hub.equipe && (!hub.comoLoja || areaEquipe);
  const comprador = hub.comprador && !(hub.equipe && areaEquipe);
  const destino = desvio(caminho, { ...hub, equipe, comprador });
  // A loja (ou a equipe vendo como a loja) passa pela entrada; a equipe vê tudo.
  const entReal = !equipe && hub.portal && !hub.soCaixa ? hub.entrada : null;
  // Demonstração do onboarding: o vídeo de boas-vindas não trava as telas (a Claudia mostra cada etapa).
  const demo = emDemonstracao();
  // Estado por área (liberações, dez/2026): a loja que tem os estados gravados deixa de usar o "Liberar tudo" e a trava
  // do Diagnóstico; cada área abre pelo seu estado. Sem estados gravados, tudo segue como antes.
  const [estados, setEstados] = useState<AreaEstado[] | null>(null);
  // Só desvia para o vídeo depois de saber os estados das áreas (antes, a loja liberada por estado caía no vídeo).
  const [estadosDe, setEstadosDe] = useState<string | undefined>(undefined);
  const idLoja = !equipe && !hub.soCaixa ? hub.portal?.id : undefined;
  useEffect(() => {
    if (!idLoja) { setEstados(null); setEstadosDe(undefined); return; }
    buscarEstadosDaLoja(idLoja).then(setEstados).catch(() => setEstados(null)).finally(() => setEstadosDe(idLoja));
  }, [idLoja]);
  const porEstado = estados?.length ? new Map(estados.map((e) => [e.area, e])) : null;
  const entBase = entReal && demo ? { ...entReal, video: true } : entReal;
  const ent = entBase && porEstado ? { ...entBase, livre: true } : entBase;
  // Fora do onboarding a página fechada mostra o caminho até o Diagnóstico.
  const req = requisito(caminho) ?? (ent && !podeAbrir(caminho, ent) ? "diagnostico" : null);
  const semVideo = !!ent && !ent.video && !ent.livre && !ent.concluida && !ANTES_DO_VIDEO.some((b) => caminho.startsWith(b));
  const travado = !!ent && !podeAbrir(caminho, ent);
  const onboarding = emOnboarding(ent);
  // Entrada concluída pela equipe: o "Comece aqui" sai da frente e a faixa de próximo passo some.
  const completa = !ent || ent.livre || ent.concluida || (ent.video && ent.loja && ent.equipe);

  useEffect(() => { if (destino) router.replace(destino); }, [destino, router]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (hub.equipe && hub.comoLoja && areaEquipe) hub.sairComoLoja(); }, [areaEquipe, hub.comoLoja]);
  // Esc sai do modo apresentação.
  useEffect(() => {
    if (!hub.apresentacao) return;
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") hub.modoApresentacao(false); };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [hub.apresentacao]); // eslint-disable-line react-hooks/exhaustive-deps
  const estadosProntos = !idLoja || estadosDe === idLoja;
  useEffect(() => { if (!destino && semVideo && estadosProntos) router.replace("/comece"); }, [destino, semVideo, estadosProntos, router]);
  // Enquanto a entrada não termina, confere de novo a cada página (ex.: acabou de cadastrar a equipe).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (!completa) hub.recarregar(); }, [caminho]);

  // A lojista abriu a área (pelo atalho, pelo menu ou por um link): o laranja do atalho dela sai.
  // Só o acesso da própria loja marca; a equipe, mesmo vendo como a loja, nunca (MILA, 16/12/2026).
  const portalId = hub.portal?.id;
  useEffect(() => {
    if (hub.equipe || !portalId || !AREAS_COM_NOVIDADE.includes(caminho)) return;
    gravarAtalhoVisto(portalId, caminho, marcarVisto(portalId, caminho)).catch(() => undefined);
  }, [caminho, portalId, hub.equipe]);

  const [cursoFechado, setCursoFechado] = useState(false);
  useEffect(() => { if (!hub.comprador) buscarCursoAberto().then((a) => setCursoFechado(!a)); }, [caminho, hub.comprador]);

  // Área com cadeado nesta loja (Equipe › portal › Áreas que esta loja vê).
  const area = !equipe && hub.portal?.menu_trancado?.length
    ? areaDaPagina(grupos(false, true, hub.persFaltam, hub.portal.tipo === "Consultoria", hub.estudio, hub.portal.tipo === "Curso", hub.portal.canais ?? [], false, false, false, false,
        { extras: hub.portal.menu_extra ?? [], areaCampanhas: !!hub.portal.area_campanhas, vendaDiaria: !!hub.portal.venda_diaria, desafio: true, programa }), caminho)
    : undefined;
  const areaTrancada = !equipe && hub.portal && areaFechada(caminho) ? { rotulo: areaFechada(caminho)! }
    : area && hub.portal?.menu_trancado?.includes(area.id) ? area
    // Cadeado de um item só (a área aberta, menos este item): menu_trancado guarda o caminho da página.
    : !equipe && hub.portal?.menu_trancado?.includes(caminho.replace(/\/$/, "")) ? { rotulo: "Esta página" } : null;

  // A área desta página pelo estado: falta da loja = cartão com o passo; falta da equipe ou "não se aplica" = a loja não vê.
  const areaAqui = porEstado && hub.portal && requisito(caminho) !== null && !paginaDoPasso(caminho)
    ? areaDaPagina(grupos(false, true, hub.persFaltam, hub.portal.tipo === "Consultoria", hub.estudio, hub.portal.tipo === "Curso", hub.portal.canais ?? [], false, false, false, false,
        { extras: hub.portal.menu_extra ?? [], areaCampanhas: !!hub.portal.area_campanhas, vendaDiaria: !!hub.portal.venda_diaria, desafio: true, programa }), caminho)
    : undefined;
  const estadoAqui = areaAqui ? porEstado?.get(areaAqui.id) : undefined;
  const fechadaAqui = fechadaPorEstado(estadoAqui);
  useEffect(() => { if (fechadaAqui === "some") router.replace("/inicio"); }, [fechadaAqui, router]);
  const ocultosPorEstado = porEstado ? [...porEstado.values()].filter((e) => fechadaPorEstado(e) === "some").map((e) => e.area) : [];

  const trava = (href: string) => {
    if (!equipe && hub.portal && areaFechada(href)) return true;
    if (!ent) return false;
    return !podeAbrir(href.split("?")[0], ent);
  };

  // Compradora do Calendário: sem menu da mentoria; o mapa do Club (só o 04.2 abre), os próprios dados e Sair.
  if (comprador) {
    return (
      <div className="main" style={{ maxWidth: 1140, margin: "0 auto", padding: "12px 14px 60px" }}>
        <div className="linha entre mb" style={{ flexWrap: "wrap", gap: 8 }}>
          <Link href="/cursos" className="linha" style={{ gap: 8, textDecoration: "none", color: "inherit" }}><Simbolo tamanho={22} /><b>Calendário Estratégico 2027</b></Link>
          <span className="linha" style={{ gap: 8 }}>
            {caminho.startsWith("/conta") ? <Link className="btn s peq" href="/cursos">Voltar ao início</Link> : <Link className="btn s peq" href="/conta">Meus dados</Link>}
            {!hub.equipe && <button type="button" className="btn s peq" onClick={() => supabaseBrowser().auth.signOut().then(() => router.replace("/login"))}>Sair</button>}
          </span>
        </div>
        {hub.equipe && !hub.apresentacao && (
          <div className="faixa equipe">
            Você está vendo exatamente o que uma Compradora do Calendário vê: o programa aberto e o Club com cadeado.
            <button type="button" onClick={() => hub.verComoLoja(false)}>Voltar para a visão da equipe</button>
          </div>
        )}
        <main>{destino ? <Carregando /> : children}</main>
      </div>
    );
  }

  // Acesso só do caixa: sem menu, só o Fechamento de caixa da loja.
  if (hub.soCaixa) {
    return (
      <div className="main" style={{ maxWidth: 1100, margin: "0 auto" }}>
        <div className="linha entre mb" style={{ paddingTop: 12 }}>
          <span><b>magnética.hub</b> <span className="mudo">· {(hub.portal?.loja ? exibirLoja(hub.portal?.loja) : "")} · {hub.nome}</span></span>
          <button type="button" className="btn s peq" onClick={() => supabaseBrowser().auth.signOut().then(() => router.replace("/login"))}>Sair</button>
        </div>
        {hub.equipe && (
          <div className="faixa equipe">
            {hub.gerente ? <>Você está vendo o link gerencial de {exibirLoja(hub.portal?.loja)}: Início, Lista da vez, Resultado e meta, Fechamento de caixa, Planejamento do mês, Conteúdo, Montador e Fale com a Camilla.</>
              : hub.vendedora ? <>Você está vendo o login pessoal de uma vendedora da {hub.lojaTravada}: Meu dia (meta, objetivo, lista da vez e clientes para chamar) e Fale com a Camilla.</>
              : <>Você está vendo como o acesso de envios{hub.veConteudo ? " com Conteúdo" : ""} de {exibirLoja(hub.portal?.loja)}. É o que a pessoa vê, sem o resto do portal.</>}
            {!hub.vendedora && !hub.gerente && <button type="button" onClick={() => hub.verComoEnvios(hub.veConteudo ? "1" : "c")}>{hub.veConteudo ? "Ver sem o Conteúdo" : "Ver com o Conteúdo"}</button>}
            {(hub.portal?.lojas?.length ? hub.portal.lojas : [hub.portal?.loja ?? ""]).filter((l) => l && l !== hub.lojaTravada).map((l) => (
              <button key={l} type="button" onClick={() => { hub.verComoEnvios(`v:${l}`); router.push("/meu-dia"); }}>Ver como vendedora{(hub.portal?.lojas?.length ?? 0) > 1 ? ` da ${l}` : ""}</button>
            ))}
            {hub.vendedora && <button type="button" onClick={() => { hub.verComoEnvios("1"); router.push("/envios"); }}>Ver como acesso de envios</button>}
            {!hub.gerente && <button type="button" onClick={() => hub.verComoEnvios("g")}>Ver como link gerencial</button>}
            <button type="button" onClick={() => hub.verComoEnvios("")}>Sair deste modo</button>
          </div>
        )}
        <nav className="linha mb" style={{ gap: 8, flexWrap: "wrap" }} aria-label="Menu dos envios">
          {(hub.gerente ? [["/inicio", "Início"], ["/gestao/vez", "Lista da vez"], ["/gestao/resultado", "Resultado e meta"], ["/gestao/caixa", "Fechamento de caixa"], ["/planeje", "Planejamento do mês"], ...(programa ? [["/cursos/calendario", "Calendário estratégico"]] : []), ["/conteudo", "Conteúdo"], ["/conteudo/montador", "Montador de conteúdo"], ["/assistente", "Fale com a Camilla"]]
            : hub.vendedora ? [["/meu-dia", "Meu dia"], ["/assistente", "Fale com a Camilla"]] : [["/envios", "Envios"], ["/gestao/caixa", "Fechamento de caixa"], ["/mural", "Mural"], ...(hub.veConteudo ? [["/conteudo", "Conteúdo"]] : []), ["/assistente", "Fale com a Camilla"]]).map(([href, rotulo]) => (
            <Link key={href} href={href} className="chip" aria-pressed={caminho === href || caminho.startsWith(href + "/")}
              style={caminho === href || caminho.startsWith(href + "/") ? { background: "var(--ink)", color: "var(--card)", borderColor: "var(--ink)" } : undefined}>{rotulo}</Link>
          ))}
        </nav>
        {destino ? <Carregando /> : children}
      </div>
    );
  }

  const menuProps: PropsMenu = { canais: hub.portal?.canais ?? [], trancados: equipe ? [] : hub.portal?.menu_trancado ?? [], cursoFechado: cursoFechado && hub.portal?.tipo !== "Curso", ocultos: [...(hub.portal?.menu_oculto ?? []), ...(hub.portal?.medicao_canais ? [] : ["/gestao/canais"]), ...ocultosPorEstado], equipe: equipe, temPortal: !!hub.portal, consultoria: hub.portal?.tipo === "Consultoria", estudio: hub.estudio, aprova: hub.aprova, monta: hub.monta, conversas: hub.conversas, calendario: !!hub.perfilConteudo, soCurso: hub.portal?.tipo === "Curso", persFaltam: hub.persFaltam, trava: trava, semComece: completa && !!ent, soEnvio: onboarding, semEquipe: !!hub.portal?.sem_equipe, apoioConteudo: hub.portal?.apoio_conteudo, vendaDiaria: !!hub.portal?.venda_diaria, extras: hub.portal?.menu_extra ?? [], areaCampanhas: !!hub.portal?.area_campanhas, planoMensal: planoMensal, desafio: desafio, programa: programa, nome: hub.apresentacao ? (hub.portal?.responsavel || exibirLoja(hub.portal?.loja) || "") : hub.nome, email: hub.apresentacao ? "" : hub.email, foto: hub.apresentacao ? null : hub.foto };
  const listaMenu = hub.portal && !areaEquipe ? listaDoMenu(menuProps) : [];
  // Área da equipe: cada grupo do menu é uma área, com as suas telas como abas no topo (fusões de 23/12/2026).
  const abasEquipe = equipe && areaEquipe ? listaDoMenu({ ...menuProps, temPortal: false }).map((g) => ({ ...g, area: true })) : [];
  return (
    <div className="app">
      <Menu {...menuProps} />
      <div className="main">
        {hub.comoCs && (
          <div className="faixa equipe">
            Você está vendo o Hub como a Claudia: só as demandas que você aprovou, sem a fila de aprovação.
            <button type="button" onClick={() => hub.verComoCs(false)}>Voltar para a minha visão</button>
          </div>
        )}
        {demo ? null : hub.apresentacao ? (
          <button type="button" className="sair-apresentacao" onClick={() => hub.modoApresentacao(false)} title="Sair do modo apresentação (Esc)">✕</button>
        ) : hub.comoLoja && hub.portal ? (
          <div className="faixa equipe">
            Você está vendo exatamente o que {exibirLoja(hub.portal.loja)} vê. O que você marcar aqui fica na conta da loja.
            <button type="button" onClick={() => hub.modoApresentacao(true)}>Modo apresentação</button>
            <button type="button" onClick={() => hub.verComoEnvios("1")}>Ver como acesso de envios</button>
            <button type="button" onClick={() => hub.verComoLoja(false)}>Voltar para a visão da equipe</button>
          </div>
        ) : hub.equipe && hub.portal ? (
          <div className="faixa equipe">
            Você está no portal de {exibirLoja(hub.portal.loja)} como equipe
            <button type="button" onClick={() => hub.verComoLoja(true)}>Ver 100% como a loja</button>
            <Link href="/equipe/lojas">Trocar portal</Link>
            <button type="button" onClick={() => hub.abrirPortal(null)}>Voltar para a empresa</button>
          </div>
        ) : ent && !completa && ent.video ? (
          <div className="faixa">
            {!ent.loja
              ? <>Próximo passo: Dados da loja · falta{hub.persFaltam > 1 ? "m" : ""} {hub.persFaltam} de {ETAPAS.length}<Link href="/personalizacao">Continuar →</Link></>
              : <>Próximo passo: cadastrar a sua equipe<Link href="/personalizacao/etapa?n=5">Cadastrar →</Link></>}
          </div>
        ) : null}
        <Ferramentas temPortal={!!hub.portal} equipe={equipe} conversas={hub.conversas && !hub.comoLoja}
          guia={hub.portal && !equipe && caminho !== "/guia" ? <GuiaDaTela caminho={caminho} entrada={ent} persFaltam={hub.persFaltam} /> : null} />
        {hub.conversas && !hub.apresentacao && !hub.comoLoja && !caminho.startsWith("/equipe/conversas") && <ConversaAberta />}
        <main className="conteudo">
          {/* Portal com mais de uma loja: a loja escolhida aqui vale para o portal inteiro (planner, foco, caixa, clientes…). */}
          {(hub.portal?.lojas ?? []).length > 1 && (
            <div className="loja-foco" role="group" aria-label="Ver o portal de qual loja">
              <small className="mudo">Vendo:</small>
              {["", ...(hub.portal?.lojas ?? [])].map((l) => (
                <button key={l || "todas"} type="button" className={`chip ${hub.lojaFoco === l ? "escolhido" : ""}`} aria-pressed={hub.lojaFoco === l} onClick={() => hub.escolherLoja(l)}>
                  {l || ((hub.portal?.lojas ?? []).length === 2 ? "As duas lojas" : "Todas as lojas")}
                </button>
              ))}
            </div>
          )}
          {/* Abas da área (mapa final): as páginas da mesma área, lidas da mesma lista do menu. */}
          {abasEquipe.length > 0 && <AbasDaArea lista={abasEquipe} caminho={caminhoDasAbas} trancado={() => false} />}
          {listaMenu.length > 0 && <AbasDaArea lista={listaMenu} caminho={caminho}
            trancado={(h, a) => !!hub.portal?.menu_trancado?.includes(a ?? "") || !!hub.portal?.menu_trancado?.includes(h) || !!trava?.(h)} />}
          {destino || semVideo || fechadaAqui === "some" ? <Carregando /> : fechadaAqui === "loja" && estadoAqui ? (
            <div className="card card-borda" style={{ ["--c" as string]: "var(--acento)", marginTop: 24 }}>
              <h2 style={{ marginTop: 0 }}>Para esta parte funcionar, falta um passo seu</h2>
              <p style={{ margin: "0 0 12px" }}>{estadoAqui.passo_loja || estadoAqui.falta}</p>
              {PASSO_DA_AREA[estadoAqui.area] && <Link className="btn p" href={PASSO_DA_AREA[estadoAqui.area].href}>{PASSO_DA_AREA[estadoAqui.area].botao}</Link>}
            </div>
          ) : travado && ent && req ? <Bloqueado req={req} entrada={ent} faltamEtapas={hub.persFaltam} /> : areaTrancada ? (
            <div className="card" style={{ textAlign: "center", padding: 40, marginTop: 24 }}>
              <div style={{ display: "grid", placeItems: "center", color: "var(--red)" }}><Icone nome="lock" tamanho={40} /></div>
              <h2 style={{ margin: "8px 0" }}>{areaTrancada.rotulo} abre em breve</h2>
              <p className="mudo" style={{ margin: 0 }}>A Camilla libera esta parte no momento certo da sua jornada.</p>
            </div>
          ) : children}
        </main>
      </div>
    </div>
  );
}

export default function HubLayout({ children }: { children: React.ReactNode }) {
  return (
    <HubProvider>
      <Casca>{children}</Casca>
      <NovaVersao />
    </HubProvider>
  );
}
