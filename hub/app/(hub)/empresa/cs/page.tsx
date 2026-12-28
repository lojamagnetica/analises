"use client";

import { avisar } from "@/components/Confirmar";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Titulo } from "@/components/Titulo";
import { AtalhosEquipe } from "@/components/AtalhosEquipe";
import { Carregando, useDados, useEquipe } from "@/lib/hub";
import { dataCurta, dataHora, haQuanto } from "@/lib/formato";
import { linkZap, painelCs, type AlertaCs, type LojaCs, type Nivel } from "@/lib/cs";
import { supabaseBrowser } from "@/lib/supabase/client";
import { PendenciasPorCliente } from "@/components/PendenciasPorCliente";
import { OQueAconteceu } from "@/components/OQueAconteceu";
import { CaixaDoDiaResumo, NovidadesDoDia } from "@/components/MeuDiaExtras";
import { ContatosDoDia } from "@/components/ContatosDoDia";
import { MeuMapa } from "@/components/MeuMapa";
import { DiagnosticoForaDoPrazo } from "@/components/DiagnosticoForaDoPrazo";
import { PlannerDoDia } from "@/components/PlannerDoDia";
import { AcoesPendencia } from "@/components/AcoesPendencia";
import { Recolhivel } from "@/components/Recolhivel";
import { contatosDoDia } from "@/lib/contatos";
import { liberarDirecao, painelDia, registrarEmLote, type GrupoAlerta } from "@/lib/painel-cs";
import { SolicitacoesDaCs } from "@/components/SolicitacoesDaCs";
import { lembretesNasSolicitacoes } from "@/lib/demandas";
import { buscarLembretes, marcarLembrete, lembreteDepois } from "@/lib/conversas";
import { agruparLembretes, tituloDoGrupo } from "@/lib/lembretes-grupo";
import { AniversariosClientes } from "@/components/PainelBlocos";
import { buscarLeadsNovos, marcarVisto, primeiroContato, type LeadNovo } from "@/lib/leads-novos";
import { linkWhats } from "@/lib/clientes";
import { hoje } from "@/lib/formato";
import { exibirLoja } from "@/lib/nome-loja";
import { REGRA_ATENCAO, buscarSituacao } from "@/lib/situacao-lojas";

const COR: Record<Nivel, string> = { vermelho: "var(--red)", amarelo: "var(--orange)", verde: "var(--feito)" };
const ROTULO: Record<Nivel, string> = { vermelho: "Precisa de você hoje", amarelo: "Atenção", verde: "Em dia" };

function Ponto({ nivel }: { nivel: Nivel }) {
  return <span aria-hidden style={{ display: "inline-block", width: 11, height: 11, borderRadius: "50%", background: COR[nivel], marginRight: 7, flex: "none" }} />;
}

/** Um cartão por loja: tudo o que ela precisa hoje, cada item com a mensagem pronta e o registro da conversa. */
function CartaoLoja({ l, nome, abrir, recarregar, aprov }: { l: LojaCs; nome: string; abrir: (id: string, destino?: string) => void; recarregar: () => void; aprov?: (alerta: string) => Aprov }) {
  const [copiada, setCopiada] = useState("");
  const alertas = [...l.alertas].sort((a, b) => Number(b.grave) - Number(a.grave));
  const copiar = async (id: string, msg: string) => { try { await navigator.clipboard.writeText(msg); setCopiada(id); setTimeout(() => setCopiada(""), 2000); } catch { /* sem permissão */ } };
  const item = (a: AlertaCs) => (
    <div key={a.chave} style={{ padding: "8px 0", borderTop: "1px solid var(--line)" }}>
      <div style={{ color: a.grave ? "var(--red)" : "inherit" }}>{a.txt}</div>
      <div className="linha mt" style={{ gap: 8, flexWrap: "wrap" }}>
        {a.msg && <a className="btn p peq" href={linkZap(l.whatsapp, a.msg)} target="_blank" rel="noopener">Mandar no WhatsApp</a>}
        {a.msg && <button type="button" className="btn s peq" onClick={() => copiar(`${l.id}-${a.chave}`, a.msg as string)}>{copiada === `${l.id}-${a.chave}` ? "Copiada ✓" : "Copiar a mensagem"}</button>}
        {a.chave === "pendencias" && <a className="btn s peq" href="#pendencias">Ver as pendências</a>}
        {a.destino && !a.msg && a.chave !== "pendencias" && <button type="button" className="btn s peq" onClick={() => abrir(l.id, a.destino)}>Abrir</button>}
        <BotaoAprovar a={aprov?.(a.chave)} />
      </div>
      {a.registro && <OQueAconteceu registro={{ portalId: l.id, tipo: a.registro.tipo, ref: a.registro.ref, loja: l.loja }} feito={() => recarregar()} />}
    </div>
  );
  return (
    <div className="card card-borda mb" style={{ ["--c" as string]: COR[l.nivel] }}>
      <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
        <span className="linha" style={{ alignItems: "center" }}><Ponto nivel={l.nivel} /><Link href={`/equipe/loja?id=${l.id}`} style={{ fontSize: "var(--fs-texto)", fontWeight: 700, color: "inherit" }}>{exibirLoja(l.loja)}</Link></span>
        <small className="mudo">{l.ultimo ? `acesso ${haQuanto(l.ultimo)}` : "nunca entrou"}{l.contato ? ` · conversamos ${haQuanto(l.contato.feito_em)}` : ""}{l.contato?.precisa_ajuda ? " · pediu ajuda" : ""}</small>
      </div>
      {l.contato?.resumo && <small className="mudo" style={{ display: "block", marginTop: 2 }}>Última conversa: {l.contato.resumo}</small>}
      {l.combinados.length > 0 && (
        <small className="mudo" style={{ display: "block", marginTop: 4 }}>Combinados: {l.combinados.map((c) => `${c.status === "feito" ? "✓ " : ""}${c.texto}`).join(" · ")}</small>
      )}
      {alertas.map(item)}
      <div className="linha mt"><button type="button" className="btn s peq" onClick={() => abrir(l.id, "/inicio")}>Abrir a loja</button></div>
    </div>
  );
}

/** Para a Camilla: aprova (ou desfaz) uma demanda de hoje para a Claudia. */
type Aprov = { ok: boolean; trocar: () => void };
function BotaoAprovar({ a }: { a?: Aprov }) {
  if (!a) return null;
  return a.ok
    ? <button type="button" className="btn s peq" onClick={a.trocar} title="Tirar da lista da Claudia">✓ Aprovado para a Claudia</button>
    : <button type="button" className="btn p peq" onClick={a.trocar}>Aprovar para a Claudia</button>;
}

const COR_GRUPO = { laranja: "var(--orange)", vermelho: "var(--red)", verde: "var(--feito)" } as const;

/** Um assunto, várias lojas: a CS fala com todas de uma vez, com a mesma mensagem, e marca "falei com todas". */
function CartaoAssunto({ g, nome, recarregar, aprov }: { g: GrupoAlerta; nome: string; recarregar: () => void; aprov?: Aprov }) {
  const [copiada, setCopiada] = useState("");
  const [salvando, setSalvando] = useState(false);
  const verde = g.cor === "verde";
  const copiar = async (id: string, msg: string) => { try { await navigator.clipboard.writeText(msg); setCopiada(id); setTimeout(() => setCopiada(""), 2000); } catch { /* sem permissão */ } };
  if (!g.lojas.length) return verde ? null : <div className="card mb mudo">✓ {g.titulo}: nenhuma loja agora ({g.ok} em dia).</div>;
  return (
    <div className="card card-borda mb" style={{ ["--c" as string]: COR_GRUPO[g.cor] }}>
      <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
        <b style={{ fontSize: "var(--fs-texto)" }}>{g.lojas.length} {g.lojas.length === 1 ? "loja" : "lojas"} · {g.titulo}</b>
        <BotaoAprovar a={aprov} />
        <span className={`selo ${verde ? "feito" : g.cor === "vermelho" ? "erro" : "alerta"}`}>{verde ? `${g.ok} de ${g.total} fizeram` : `${g.ok} de ${g.total} em dia`}</span>
      </div>
      <p className="mudo" style={{ margin: "4px 0 8px" }}>{g.detalhe}</p>
      {g.lojas.map((l) => (
        <div key={l.id} className="linha entre" style={{ gap: 8, flexWrap: "wrap", padding: "6px 0", borderTop: "1px solid var(--line)" }}>
          <Link href={`/equipe/loja?id=${l.id}`} style={{ fontWeight: 700, color: "inherit" }}>{exibirLoja(l.loja)}</Link>
          <span className="linha" style={{ gap: 6 }}>
            <a className="btn p peq" href={linkZap(l.whatsapp, l.msg)} target="_blank" rel="noopener">Mandar no WhatsApp</a>
            <button type="button" className="btn s peq" onClick={() => copiar(`${g.chave}-${l.id}`, l.msg)}>{copiada === `${g.chave}-${l.id}` ? "Copiada ✓" : "Copiar"}</button>
          </span>
          {/* Uma loja por vez: a mesma escolha do cartão por loja (fica no histórico dela). */}
          <OQueAconteceu registro={{ portalId: l.id, tipo: g.registro.tipo, ref: g.registro.ref, loja: l.loja }} feito={() => recarregar()} />
        </div>
      ))}
      <div className="linha mt" style={{ gap: 8, flexWrap: "wrap" }}>
        {g.grupo && <button type="button" className="btn s peq" onClick={() => copiar(`${g.chave}-grupo`, g.grupo as string)}>{copiada === `${g.chave}-grupo` ? "Copiado ✓" : "Copiar o parabéns para o grupo"}</button>}
        <button type="button" className="btn p peq" disabled={salvando} onClick={async () => { setSalvando(true); try { await registrarEmLote(g, nome); recarregar(); } catch (e) { avisar((e as Error).message); } setSalvando(false); }}>{verde ? "Parabenizei todas" : "Falei com todas"}</button>
      </div>
    </div>
  );
}

/** Leads novos (Respondi) em destaque: ficam aqui, com contador, até o primeiro contato. */
function LeadsNovos({ responsavel }: { responsavel: string | null }) {
  const { dados, recarregar } = useDados(() => buscarLeadsNovos(responsavel), [responsavel]);
  const [erro, setErro] = useState("");
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === "visible") recarregar(); }, 60000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!dados || dados.length === 0) return null;
  const feito = async (l: LeadNovo) => { setErro(""); try { await primeiroContato(l); recarregar(); } catch (e) { setErro((e as Error).message); } };
  const visto = async (l: LeadNovo) => { setErro(""); try { await marcarVisto(l); recarregar(); } catch (e) { setErro((e as Error).message); } };
  return (
    <div className="card mb card-borda" style={{ "--c": "var(--acento)", boxShadow: "0 0 18px color-mix(in srgb, var(--acento) 28%, transparent)" } as React.CSSProperties}>
      <div className="linha entre">
        <h2 style={{ margin: 0 }}>Lead novo <span className="contador-nav" style={{ marginLeft: 6, verticalAlign: "middle" }}>{dados.length}</span></h2>
        <small className="mudo">{dados.length === 1 ? "esperando" : "esperando"} o primeiro contato</small>
      </div>
      {erro && <div className="aviso mt">{erro}</div>}
      {agruparLembretes(dados).map((x) => {
        // Mesmo assunto, data e responsável: um item com a contagem, que abre a lista.
        if ("grupo" in x) return (
          <details key={x.grupo.chave} data-lembrete-grupo style={{ padding: "10px 0", borderTop: "1px solid var(--line)" }}>
            <summary><b>{tituloDoGrupo(x.grupo)}</b>{x.grupo.quando ? <span className="mudo"> · {dataCurta(x.grupo.quando)}</span> : null} <span className="mudo">· ver a lista</span></summary>
            {x.grupo.itens.map((l) => (
              <div key={l.id} className="linha entre" style={{ gap: 8, flexWrap: "wrap", padding: "4px 0 4px 12px" }}>
                <span>{l.texto}</span>
                <span className="linha" style={{ gap: 6 }}>
                  {l.link && <Link className="btn s peq" href={l.link}>Abrir o lead</Link>}
                  <button type="button" className="btn p peq" onClick={() => visto(l)}>Feito</button>
                </span>
              </div>
            ))}
          </details>
        );
        const l = x.um;
        const zap = linkWhats(l.lead?.whatsapp, "");
        return (
          <div key={l.id} className="linha entre" style={{ gap: 8, flexWrap: "wrap", padding: "10px 0", borderTop: "1px solid var(--line)" }}>
            <span style={{ flex: "1 1 260px" }}>
              {l.link ? <Link href={l.link} style={{ fontWeight: 700, color: "inherit" }}>{l.lead?.nome ?? "Lead"}</Link> : <b>{l.lead?.nome ?? "Lead"}</b>}{l.lead?.loja ? <span className="mudo"> · {l.lead.loja}</span> : null}
              {l.lead?.crivo === "A validar" && <span className="selo alerta" style={{ marginLeft: 6 }}>crivo: a validar</span>}
              {l.lead?.temperatura === "quente" && <span className="selo erro" style={{ marginLeft: 6 }}>quente</span>}
              <div className="mudo" style={{ fontSize: "var(--fs-apoio)" }}>{l.texto} · chegou {dataHora(l.created_at)}</div>
            </span>
            <span className="linha" style={{ gap: 6 }}>
              {zap && <a className="btn s peq" href={zap.replace(/\?text=$/, "")} target="_blank" rel="noreferrer">WhatsApp</a>}
              {l.link && <Link className="btn s peq" href={l.link}>Abrir o lead</Link>}
              {l.lead?.crivo && l.lead.crivo !== "Aprovada"
                ? <button type="button" className="btn p peq" onClick={() => visto(l)}>Visto</button>
                : <button type="button" className="btn p peq" onClick={() => feito(l)}>Primeiro contato feito</button>}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** Faça agora da CS: uma loja, um cartão, os mais urgentes primeiro. Cada alerta some sozinho quando o dado entra ou a conversa é registrada. */
export default function InicioCs() {
  const { nome, abrirPortal, idDaVisao, conversas, aprova, podeVerComoCs, comoCs, verComoCs } = useEquipe();
  const { dados, recarregar } = useDados(() => painelCs(), []);
  const [ver, setVer] = useState<"painel" | "agora" | "depois" | "todas" | "contatos">("painel");
  const { dados: pd, recarregar: recarregarPd } = useDados(() => painelDia(), []);
  const { dados: ct, recarregar: recarregarCt } = useDados(() => contatosDoDia(), []);
  // A conta única de "precisa de atenção" (lojas_situacao), a mesma de Minhas lojas, do Painel e da Gestão.
  const { dados: situacoes } = useDados(() => buscarSituacao().catch(() => null), []);
  // As demandas do dia vão direto para a Claudia (sem esperar a aprovação da Camilla): acesso, suporte, informação e
  // conteúdo são operação. Os lembretes que viraram solicitação aparecem só nas solicitações (nada em dois lugares).
  const { dados: lembretes, recarregar: recarregarLembretes } = useDados(async () => {
    if (!conversas) return [];
    const [lista, migrados] = await Promise.all([buscarLembretes(null), lembretesNasSolicitacoes()]);
    // Os lembretes moram no Meu dia (fusão de 23/12/2026: saíram de Conversas da equipe): os de hoje e, recolhidos, os próximos.
    const meus = lista.filter((l) => l.tipo !== "lead_novo" && !migrados.has(l.id) && (!l.responsavel || l.responsavel === idDaVisao));
    setProximos(meus.filter((l) => !!l.quando && l.quando > hoje()));
    return meus.filter((l) => !l.quando || l.quando <= hoje());
  }, [conversas, idDaVisao]);
  const [proximos, setProximos] = useState<Awaited<ReturnType<typeof buscarLembretes>>>([]);
  // A tela abre inteira na hora, e cada bloco busca o seu ao mesmo tempo (antes, todos esperavam esta lista chegar).
  const lojas: LojaCs[] = dados?.lojas ?? [];
  const grupos = pd?.grupos ?? [];
  const reunioes = dados?.reunioes ?? [];
  const vermelhas = lojas.filter((l) => l.nivel === "vermelho");
  const amarelas = lojas.filter((l) => l.nivel === "amarelo");
  const comCaixa = lojas.filter((l) => l.caixaCompleto !== null);
  const caixaOk = comCaixa.filter((l) => l.caixaCompleto).length;
  const depois = lojas.filter((l) => l.nivel !== "vermelho" && l.alertas.length);
  const nomeCs = nome?.split(" ")[0] ?? "";

  return (
    <>
      <Titulo titulo={`Meu dia${nome ? ` · ${nome.split(" ")[0]}` : ""}`} sub="Tudo o que pede você hoje, de cima para baixo: lembretes, o que as lojas fizeram, os alertas com a mensagem pronta e as pendências. Em cada item, conte o que aconteceu: fica no histórico da loja." />

      <LeadsNovos responsavel={idDaVisao ?? null} />

      <DiagnosticoForaDoPrazo />

      {/* Aniversários das clientes (vinham do Painel da empresa). */}
      <AniversariosClientes />

      {/* Atalhos do uso diário, fixos no topo: tudo o que cada perfil usa todo dia, a um toque. */}
      <AtalhosEquipe camilla={aprova && !comoCs} cobrancas={pd ? grupos.filter((g) => g.cor !== "verde").reduce((n, g) => n + g.lojas.length, 0) : null} />

      {aprova && !comoCs && <PlannerDoDia />}
      {aprova && !comoCs && <MeuMapa />}
      {((podeVerComoCs && !comoCs) || (aprova && !comoCs)) && (
        <p className="mb linha" style={{ marginTop: 0, gap: 8, flexWrap: "wrap" }}>
          {/* A Minha central saiu do menu: abre por aqui. */}
          {aprova && !comoCs && <Link className="btn s peq" href="/empresa/minha-central">Minha central</Link>}
          {podeVerComoCs && !comoCs && <button type="button" className="btn s peq" onClick={() => verComoCs(true)}>Ver como a Claudia</button>}
        </p>
      )}
      <div className="grade g4 mb">
        <div className="kpi"><small>Com urgente hoje</small><b style={{ fontSize: "var(--fs-numero)", color: !dados ? undefined : vermelhas.length ? "var(--red)" : "var(--feito)" }}>{dados ? vermelhas.length : "…"}</b><small className="mudo">{dados ? `de ${lojas.length} lojas acompanhadas` : "carregando"}</small></div>
        <div className="kpi" data-kpi-atencao title={REGRA_ATENCAO}><small>Precisam de atenção</small><b style={{ fontSize: "var(--fs-numero)" }}>{dados && situacoes ? lojas.filter((l) => situacoes.get(l.id)?.precisa_atencao).length : "…"}</b><small className="mudo">mesma conta de Minhas lojas</small></div>
        <div className="kpi"><small>Caixa da semana completo</small><b style={{ fontSize: "var(--fs-numero)" }}>{dados ? <>{caixaOk}<span className="mudo" style={{ fontSize: "var(--fs-texto)" }}> de {comCaixa.length}</span></> : "…"}</b></div>
        <div className="kpi"><small>Reuniões nos próximos 7 dias</small><b style={{ fontSize: "var(--fs-numero)" }}>{dados ? reunioes.length : "…"}</b></div>
      </div>

      <SolicitacoesDaCs lojas={dados ? lojas : null} />

      {lembretes && lembretes.length > 0 && (
        <Recolhivel id="lembretes" cor="var(--purple)" titulo={`Lembretes de hoje · ${agruparLembretes(lembretes).length}`}>
          {/* Mesmo assunto, data e responsável: um item com a contagem, que abre a lista. */}
          {agruparLembretes(lembretes).flatMap((x) => ("grupo" in x ? [x.grupo] : [])).map((g) => (
            <details key={g.chave} data-lembrete-grupo style={{ padding: "6px 0", borderTop: "1px solid var(--line)" }}>
              <summary><b>{tituloDoGrupo(g)}</b>{g.quando ? <span className="mudo"> · {dataCurta(g.quando)}</span> : null} <span className="mudo">· ver a lista</span></summary>
              {g.itens.map((l) => (
                <div key={l.id} className="linha entre" style={{ gap: 8, flexWrap: "wrap", padding: "4px 0 4px 12px" }}>
                  <span>{l.texto}</span>
                  <button type="button" className="btn s peq" onClick={async () => { await marcarLembrete(l.id, true); recarregarLembretes(); }}>Feito</button>
                </div>
              ))}
            </details>
          ))}
          {agruparLembretes(lembretes).flatMap((x) => ("um" in x ? [x.um] : [])).map((l) => (
            <div key={l.id} className="linha entre" style={{ gap: 8, flexWrap: "wrap", padding: "6px 0", borderTop: "1px solid var(--line)" }}>
              <span>{l.loja && <b>{exibirLoja(l.loja)} · </b>}{l.texto}{l.quando && l.quando < hoje() ? <span className="selo alerta" style={{ marginLeft: 6 }}>atrasado</span> : null}</span>
              <span className="linha" style={{ gap: 6 }}>
                <button type="button" className="btn s peq" onClick={async () => { await marcarLembrete(l.id, true); recarregarLembretes(); }}>Feito</button>
                {l.portal_id && <OQueAconteceu registro={{ portalId: l.portal_id, tipo: "lembrete", ref: l.id, loja: l.loja ?? undefined }} feito={async (_r, retomar) => { await lembreteDepois(l.id, retomar); recarregarLembretes(); }} />}
              </span>
              <div style={{ flex: "1 1 100%" }}><AcoesPendencia semFeito mudou={() => recarregarLembretes()} p={{ id: l.id, origem: "lembrete", texto: l.texto, link: l.link, portalId: l.portal_id }} /></div>
            </div>
          ))}
        </Recolhivel>
      )}
      {proximos.length > 0 && (
        <details className="card mb" data-proximos-lembretes>
          <summary><b>Próximos lembretes · {agruparLembretes(proximos).length}</b> <small className="mudo">os que têm data mais para frente, agrupados</small></summary>
          {agruparLembretes(proximos).map((x) => "grupo" in x ? (
            <div key={x.grupo.chave} style={{ padding: "4px 0", borderTop: "1px solid var(--line)" }}><b>{tituloDoGrupo(x.grupo)}</b>{x.grupo.quando ? <span className="mudo"> · {dataCurta(x.grupo.quando)}</span> : null}</div>
          ) : (
            <div key={x.um.id} className="linha entre" style={{ gap: 8, padding: "4px 0", borderTop: "1px solid var(--line)" }}>
              <span>{x.um.loja && <b>{exibirLoja(x.um.loja)} · </b>}{x.um.texto}{x.um.quando ? <span className="mudo"> · {dataCurta(x.um.quando)}</span> : null}</span>
              <button type="button" className="btn s peq" onClick={async () => { await marcarLembrete(x.um.id, true); recarregarLembretes(); }}>Feito</button>
            </div>
          ))}
        </details>
      )}

      <NovidadesDoDia />
      <CaixaDoDiaResumo soDaCs={!aprova} />

      <p className="mb" style={{ marginTop: 0 }}><Link className="btn p peq" href="/equipe/contatos#novo">+ Registrar contato</Link></p>

      <div id="demandas" style={{ scrollMarginTop: 70 }} />
      <Recolhivel id="demandas" solto titulo={aprova ? "Demandas do dia da Claudia (alertas das lojas)" : "Demandas do dia (alertas das lojas)"}>
      <div className="chips mb">
        <button type="button" className={`chip${ver === "painel" ? " escolhido" : ""}`} onClick={() => setVer("painel")}>Painel do dia</button>
        <button type="button" className={`chip${ver === "agora" ? " escolhido" : ""}`} onClick={() => setVer("agora")}>Por loja · {dados ? vermelhas.length : "…"}</button>
        <button type="button" className={`chip${ver === "depois" ? " escolhido" : ""}`} onClick={() => setVer("depois")}>Depois · {dados ? depois.length : "…"}</button>
        <button type="button" className={`chip${ver === "todas" ? " escolhido" : ""}`} onClick={() => setVer("todas")}>Todas as lojas · {dados ? lojas.length : "…"}</button>
        <button type="button" className={`chip${ver === "contatos" ? " escolhido" : ""}`} onClick={() => setVer("contatos")}>Contatos registrados hoje · {ct?.hoje.length ?? 0}{ct?.proximos.length ? ` · ${ct.proximos.length} próximos passos` : ""}</button>
        <button type="button" className="chip" onClick={() => { recarregar(); recarregarCt(); }}>Atualizar</button>
      </div>

      {ver === "painel" && (
        !pd ? <Carregando /> : (
          <>
            {pd.acompanhadas === 0 && <div className="card mudo">Nenhuma loja no acompanhamento ainda.</div>}
            <p className="ajuda" style={{ marginTop: 0 }}>{pd.acompanhadas} {pd.acompanhadas === 1 ? "loja acompanhada" : "lojas acompanhadas"}. Cada alerta junta as lojas com o mesmo assunto: fale com todas de uma vez.</p>
            {grupos.filter((g) => g.cor !== "verde").map((g) => <CartaoAssunto key={g.chave} g={g} nome={nomeCs} recarregar={recarregarPd} />)}
            {grupos.some((g) => g.cor === "verde" && g.lojas.length) && <div className="secao">Parabéns da semana passada</div>}
            {grupos.filter((g) => g.cor === "verde").map((g) => <CartaoAssunto key={g.chave} g={g} nome={nomeCs} recarregar={recarregarPd} />)}
            {aprova && pd.direcao.length > 0 && (
              <details className="card mt">
                <summary style={{ cursor: "pointer", fontWeight: 600 }}>Mensagem de direção do dia: liberar a cobrança da CS · {pd.direcao.filter((d) => d.ligada).length} de {pd.direcao.length}</summary>
                <p className="ajuda">Só você vê. Libere a loja quando o time dela já estiver usando o Hub: a partir daí a Claudia passa a acompanhar se a mensagem foi marcada.</p>
                {pd.direcao.map((d) => (
                  <div key={d.id} className="linha entre" style={{ gap: 8, padding: "6px 0", borderTop: "1px solid var(--line)" }}>
                    <span>{exibirLoja(d.loja)} {d.ligada ? <span className="selo feito">liberada</span> : <span className="selo espera">desligada</span>}</span>
                    <button type="button" className={`btn ${d.ligada ? "s" : "p"} peq`} onClick={async () => { try { await liberarDirecao(d.id, !d.ligada); recarregarPd(); } catch (e) { avisar((e as Error).message); } }}>{d.ligada ? "Desligar" : "Liberar"}</button>
                  </div>
                ))}
              </details>
            )}
          </>
        )
      )}
      {!dados && (ver === "agora" || ver === "depois" || ver === "todas") && <Carregando />}
      {dados && ver === "agora" && (
        <>
          {!vermelhas.length && <div className="card mudo">Nenhum alerta grave das lojas agora. As solicitações em aberto estão no bloco Solicitações, acima.</div>}
          {vermelhas.map((l) => <CartaoLoja key={l.id} l={l} nome={nomeCs} abrir={abrirPortal} recarregar={recarregar} />)}
        </>
      )}
      {dados && ver === "depois" && (
        <>
          {!depois.length && <div className="card mudo">Nada para depois.</div>}
          {depois.map((l) => <CartaoLoja key={l.id} l={l} nome={nomeCs} abrir={abrirPortal} recarregar={recarregar} />)}
        </>
      )}
      {dados && ver === "todas" && <Lojas lojas={lojas} abrir={abrirPortal} />}
      {ver === "contatos" && (ct ? <ContatosDoDia dados={ct} recarregar={recarregarCt} /> : <Carregando />)}
      </Recolhivel>

      {reunioes.length > 0 && (
        <>
          <Recolhivel id="reunioes-semana" titulo={`Reuniões desta semana · ${reunioes.length}`}>
            {reunioes.map((r, i) => (
              <div key={i} className="linha entre" style={{ gap: 8, padding: "6px 0", borderTop: i ? "1px solid var(--line)" : 0 }}>
                <span><b>{exibirLoja(r.loja)}</b> <span className="mudo">· {r.titulo || "Reunião"}</span></span>
                <span style={{ textTransform: "capitalize" }}>{dataHora(r.data)}</span>
              </div>
            ))}
          </Recolhivel>
        </>
      )}

      <div id="pendencias" />
      <Recolhivel id="pendencias" solto titulo="Pendências por cliente">
        <p className="ajuda" style={{ marginTop: 0 }}>O que falta pedir a cada loja e o que falta a equipe fazer. Os itens automáticos somem sozinhos quando o dado entra no Hub.</p>
        <PendenciasPorCliente />
      </Recolhivel>

    </>
  );
}

function Lojas({ lojas, abrir }: { lojas: LojaCs[]; abrir: (id: string, destino?: string) => void }) {
  return (
    <div className="grade" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 12 }}>
      {lojas.map((l) => (
        <div key={l.id} className="card card-borda" style={{ ["--c" as string]: COR[l.nivel] }}>
          <div className="linha" style={{ alignItems: "center" }}><Ponto nivel={l.nivel} /><b style={{ fontSize: "var(--fs-texto)" }}>{exibirLoja(l.loja)}</b></div>
          <small className="mudo">{ROTULO[l.nivel]} · {l.ultimo ? `acesso ${haQuanto(l.ultimo)}` : "nunca entrou"}{l.proxReuniao ? ` · reunião ${dataHora(l.proxReuniao)}` : ""}</small>
          <ul style={{ margin: "8px 0", paddingLeft: 18, fontSize: "var(--fs-texto-p)" }}>
            {l.alertas.map((a) => <li key={a.chave} style={{ color: a.grave ? "var(--red)" : "var(--muted)" }}>{a.txt}</li>)}
            {!l.alertas.length && <li className="mudo">Sem alerta da loja agora</li>}
          </ul>
          <button type="button" className="btn s peq" onClick={() => abrir(l.id, "/inicio")}>Abrir a loja</button>
        </div>
      ))}
    </div>
  );
}
