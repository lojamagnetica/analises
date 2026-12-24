"use client";

// Lojas (fusão de 23/12/2026: Minhas lojas + Gestão de Clientes): todas as clientes numa lista só, em tabela ou em quadro
// por etapa, com CS, plano, Placar (marcos), Fundamentos, termômetro da regra e contrato; os números do período ficam recolhidos.
import Link from "next/link";
import { useEffect, useState } from "react";
import { Titulo } from "@/components/Titulo";
import { Termometro } from "@/components/Termometro";
import { Carregando, useDados, useEquipe } from "@/lib/hub";
import { dataHora, dia, diasAte, haQuanto, moeda } from "@/lib/formato";
import { contratoAtual } from "@/lib/carteira";
import { PERIODOS, buscarGestao, numeros, type Periodo } from "@/lib/gestao-clientes";
import { ETAPAS } from "@/lib/jornada";
import { buscarMinhasLojas, type LinhaLoja } from "@/lib/minhas-lojas";
import { exibirLoja } from "@/lib/nome-loja";
import { REGRA_ATENCAO } from "@/lib/situacao-lojas";
import { supabaseBrowser } from "@/lib/supabase/client";

const FILTROS = [
  { id: "todas", rotulo: "Todas", f: () => true },
  { id: "atencao", rotulo: "Precisam de atenção", f: (l: LinhaLoja) => l.atencao },
  { id: "urgentes", rotulo: "Com urgente ou jornada atrasada", f: (l: LinhaLoja) => l.graves > 0 || l.atrasoJornada },
  { id: "acompanhadas", rotulo: "Acompanhadas pela CS", f: (l: LinhaLoja) => l.acompanhada },
  { id: "caminho", rotulo: "A caminho da Claudia", f: (l: LinhaLoja) => !l.acompanhada },
  { id: "incompletas", rotulo: "Com a Claudia, mas incompletas", f: (l: LinhaLoja) => l.acompanhada && !!l.pronta && l.pronta.feitos < l.pronta.total },
  { id: "semacesso", rotulo: "Sem acesso ao Hub", f: (l: LinhaLoja) => !l.temAcesso },
  { id: "semconversa", rotulo: "Sem conversa há 7 dias", f: (l: LinhaLoja) => l.acompanhada && (l.diasSemConversa == null || l.diasSemConversa > 7) },
  { id: "vermelho", rotulo: "Termômetro vermelho", f: (l: LinhaLoja) => l.termometro === "Vermelho" },
  { id: "amarelo", rotulo: "Termômetro amarelo", f: (l: LinhaLoja) => l.termometro === "Amarelo" },
  { id: "verde", rotulo: "Termômetro verde", f: (l: LinhaLoja) => l.termometro === "Verde" },
] as const;
const nomeEtapa = (n: number) => (n < 0 ? "Sem etapa" : `${n} · ${ETAPAS.find((e) => e.n === n)?.nome ?? ""}`);

function Situacao({ l }: { l: LinhaLoja }) {
  // O motivo de cada urgente aparece embaixo do selo, para não ficar só o número.
  // Só o primeiro motivo, numa linha; os outros abrem ao tocar, para a linha não esticar.
  if (l.graves) return (
    <details style={{ maxWidth: 240 }}>
      <summary style={{ cursor: "pointer", listStyle: "none" }}>
        <span className="selo erro">{l.graves} {l.graves === 1 ? "urgente" : "urgentes"}</span>
        <small className="mudo" style={{ display: "block", marginTop: 4, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{l.motivos[0]}{l.motivos.length > 1 ? ` · e mais ${l.motivos.length - 1}` : ""}</small>
      </summary>
      <ul style={{ margin: "6px 0 0", paddingLeft: 16, fontSize: "var(--fs-legenda)", maxHeight: 220, overflowY: "auto" }}>{l.motivos.map((m, i) => <li key={i} className="mudo">{m}</li>)}</ul>
    </details>
  );
  if (l.atrasoJornada) return <span className="selo alerta">jornada atrasada</span>;
  if (l.alertas) return <span className="selo andamento">{l.alertas} em atenção</span>;
  return <span className="selo feito">em dia</span>;
}

export default function MinhasLojas() {
  const { dados } = useDados(() => buscarMinhasLojas(), []);
  // Estado da entrada de cada loja: quem ainda está presa na tela de entrada ("Comece aqui").
  const { dados: entradas } = useDados(async () => {
    const { data } = await supabaseBrowser().from("portal_entrada").select("portal_id, video_visto_em, dados_enviados_em, concluida_em");
    return new Map(((data ?? []) as { portal_id: string; video_visto_em: string | null; dados_enviados_em: string | null; concluida_em: string | null }[]).map((e) => [e.portal_id, e]));
  }, []);
  const estadoEntrada = (id: string) => {
    const e = entradas?.get(id);
    if (e?.concluida_em) return { texto: "entrada concluída (equipe)", classe: "feito" };
    if (e?.video_visto_em && e?.dados_enviados_em) return { texto: "entrada concluída", classe: "feito" };
    return { texto: "em entrada", classe: "alerta" };
  };
  // Da Gestão de Clientes: contrato, plano, CS e fundamentos de cada loja; os números do período.
  const { dados: gestao } = useDados(() => buscarGestao().catch(() => null), []);
  const { dados: placares } = useDados(async () => {
    const { data } = await supabaseBrowser().from("loja_ciclo").select("portal_id, marcos");
    return new Map(((data ?? []) as { portal_id: string; marcos: { feito_em?: string | null }[] | null }[]).map((c) => [c.portal_id, { feitos: (c.marcos ?? []).filter((m) => m.feito_em).length, total: (c.marcos ?? []).length }]));
  }, []);
  const [periodo, setPeriodo] = useState<Periodo>("mes");
  const [renovar, setRenovar] = useState(false);
  const hub = useEquipe();
  const [filtro, setFiltro] = useState<(typeof FILTROS)[number]["id"]>("todas");
  // Filtro pelo endereço (ex.: ?filtro=semconversa vindo do Registrar contato; ?renovar=1 vindo das renovações).
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const f = q.get("filtro");
    if (f && FILTROS.some((x) => x.id === f)) setFiltro(f as (typeof FILTROS)[number]["id"]);
    if (q.get("renovar")) setRenovar(true);
  }, []);
  const [modo, setModo] = useState<"tabela" | "quadro">("tabela");
  const [busca, setBusca] = useState("");
  const [verEx, setVerEx] = useState(false);
  if (!dados) return <Carregando />;
  const f = FILTROS.find((x) => x.id === filtro)!.f;
  const ficha = (id: string) => gestao?.lojas.find((x) => x.id === id) ?? null;
  const contrato = (id: string) => { const g = ficha(id); return g ? contratoAtual(g) : null; };
  const nomePlano = (id: string) => { const g = ficha(id); const pid = g?.fichas?.plano_id ?? contrato(id)?.plano_id; return gestao?.planos.find((p) => p.id === pid)?.nome ?? null; };
  const cs = (id: string) => gestao?.equipe.find((p) => p.id === ficha(id)?.fichas?.responsavel_cs)?.nome?.split(" ")[0] ?? null;
  // Renovações: o contrato acaba nos próximos 60 dias (ou já venceu e segue ativo).
  const renova = (id: string) => { const c = contrato(id); const d = diasAte(c?.fim); return !!c?.fim && (d <= 60 && (d >= 0 || c.status === "Ativo")); };
  const n = gestao ? numeros(gestao, periodo) : null;
  const lista = dados.lojas.filter((l) => f(l) && (!renovar || renova(l.id)) && (l.loja + " " + (l.responsavel ?? "")).toLowerCase().includes(busca.toLowerCase()))
    .sort((a, b) => b.graves - a.graves || Number(b.atrasoJornada) - Number(a.atrasoJornada) || a.loja.localeCompare(b.loja));
  const etapas = [...new Set(lista.map((l) => l.etapa))].sort((a, b) => a - b);

  return (
    <>
      <Titulo titulo="Lojas" sub="Todas as clientes numa lista só, com CS, plano, Placar, fundamentos, termômetro e contrato. Toque no nome para abrir a ficha da loja." />
      <div className="linha entre mb" style={{ gap: 8, flexWrap: "wrap" }}>
        <Link className="btn p" href="/equipe/portais/novo">+ Nova cliente</Link>
        <span className="linha" style={{ gap: 8 }}><Link className="btn s peq" href="/empresa/historias">Histórias das lojas</Link></span>
      </div>
      {n && (
        <details className="card mb" data-numeros-periodo>
          <summary><b>Números do período</b> <small className="mudo">clientes novas, valor contratado, ticket, reuniões e contratos vencendo</small></summary>
          <div className="chips mt">{PERIODOS.map((p) => <button key={p.id} type="button" className={`chip${periodo === p.id ? " escolhido" : ""}`} onClick={() => setPeriodo(p.id)}>{p.rotulo}</button>)}</div>
          <div className="grade g4 mt">
            {([[String(n.clientesNovas), "clientes novas no período"], [moeda(n.valor), "valor contratado no período"], [n.ticket === null ? "—" : moeda(n.ticket), "ticket médio"], [String(n.reunioes), "reuniões no período"],
              [String(n.proximas7), "reuniões nos próximos 7 dias"], [String(n.ativas), "clientes ativas agora"], [String(n.vencendo), "contratos vencendo em 60 dias"]] as [string, string][]).map(([v, r]) => (
              <div key={r} className="kpi"><b>{v}</b><small>{r}</small></div>
            ))}
          </div>
          <p className="ajuda">O valor vem dos contratos, não do dinheiro que entrou.</p>
        </details>
      )}
      <p className="ajuda mb" data-regra-atencao>Precisa de atenção: {REGRA_ATENCAO.toLowerCase()}. O termômetro é o da regra (combinados vencidos); o ajuste à mão vale 7 dias, com motivo.</p>
      <div className="linha mb" style={{ gap: 8, flexWrap: "wrap" }}>
        <input type="search" placeholder="Buscar loja ou responsável" value={busca} onChange={(e) => setBusca(e.target.value)} style={{ maxWidth: 300 }} />
        <div className="chips">
          <button type="button" className={`chip${modo === "tabela" ? " escolhido" : ""}`} onClick={() => setModo("tabela")}>Tabela</button>
          <button type="button" className={`chip${modo === "quadro" ? " escolhido" : ""}`} onClick={() => setModo("quadro")}>Quadro por etapa</button>
        </div>
      </div>
      <div className="chips mb">
        {FILTROS.map((x) => <button key={x.id} type="button" className={`chip${filtro === x.id ? " escolhido" : ""}`} onClick={() => setFiltro(x.id)}>{x.rotulo} · {dados.lojas.filter(x.f).length}</button>)}
        {gestao && <button type="button" data-filtro-renovar className={`chip${renovar ? " escolhido" : ""}`} onClick={() => setRenovar(!renovar)}>Contrato acaba em 60 dias · {dados.lojas.filter((l) => renova(l.id)).length}</button>}
      </div>

      {modo === "tabela" ? (
        <div className="card" style={{ overflowX: "auto", padding: 0 }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "var(--fs-texto-p)" }}>
            <thead><tr style={{ textAlign: "left" }}>
              {["Loja", "CS", "Plano", "Entrada", "Situação", "Etapa", "Termômetro", "Placar (marcos)", "Fundamentos", "Fim do contrato", "Última conversa", "Entrou no Hub", "Pronta para a Claudia", "Caixa da semana", "Próxima reunião", ""].map((h) => <th key={h} style={{ padding: "10px 12px", borderBottom: "1px solid var(--line)", whiteSpace: "nowrap" }}>{h}</th>)}
            </tr></thead>
            <tbody>
              {lista.map((l) => (
                <tr key={l.id} style={{ borderBottom: "1px solid var(--line)" }}>
                  <td style={{ padding: "8px 12px" }}><Link href={`/equipe/loja?id=${l.id}`} style={{ fontWeight: 700, color: "inherit" }}>{exibirLoja(l.loja)}</Link>{l.responsavel && <div><small className="mudo">{l.responsavel}</small></div>}</td>
                  <td style={{ padding: "8px 12px", whiteSpace: "nowrap" }} data-cs>{cs(l.id) ?? <span className="mudo">—</span>}</td>
                  <td style={{ padding: "8px 12px", whiteSpace: "nowrap" }}>{nomePlano(l.id) ?? <span className="mudo">—</span>}</td>
                  <td style={{ padding: "8px 12px", whiteSpace: "nowrap" }} data-entrada-da-loja>{(() => { const e = estadoEntrada(l.id); return <span className={`selo ${e.classe}`}>{e.texto}</span>; })()}</td>
                  <td style={{ padding: "8px 12px" }}><Situacao l={l} />{l.atencao && <div data-atencao-motivos><small className="mudo">{l.motivosAtencao.join(" · ")}</small></div>}</td>
                  <td style={{ padding: "8px 12px", whiteSpace: "nowrap" }}>{nomeEtapa(l.etapa)}{l.dia != null && <div><small className="mudo">dia {l.dia}</small></div>}</td>
                  <td style={{ padding: "8px 12px" }} data-termometro-loja><Termometro valor={l.termometro} />{l.termoOrigem && <div><small className="mudo">{l.termoOrigem}</small></div>}</td>
                  {/* Placar = a mesma contagem do Placar dos 90 dias (marcos); os 16 fundamentos são outra coisa. */}
                  <td style={{ padding: "8px 12px", whiteSpace: "nowrap" }} data-placar-marcos>{(() => { const c = placares?.get(l.id); return c ? `${c.feitos} de ${c.total}` : <span className="mudo">sem Placar</span>; })()}</td>
                  <td style={{ padding: "8px 12px", whiteSpace: "nowrap" }}>{(() => { const fx = ficha(l.id)?.fichas; return fx ? <>{fx.fundamentos.length} de 16{fx.fundamentos_trabalhando?.length ? <small className="mudo"> · {fx.fundamentos_trabalhando.length} trabalhando</small> : null}</> : <span className="mudo">—</span>; })()}</td>
                  <td style={{ padding: "8px 12px", whiteSpace: "nowrap" }} data-fim-contrato>{(() => { const c = contrato(l.id); const d = diasAte(c?.fim); return c?.fim ? <>{dia(c.fim)}{d >= 0 && d <= 60 && <div><span className="selo alerta">em {d} dias</span></div>}{d < 0 && c.status === "Ativo" && <div><span className="selo erro">venceu</span></div>}</> : <span className="mudo">—</span>; })()}</td>
                  <td style={{ padding: "8px 12px", whiteSpace: "nowrap" }}>{l.ultimaConversa ? haQuanto(l.ultimaConversa) : <span className="mudo">nunca</span>}</td>
                  <td style={{ padding: "8px 12px", whiteSpace: "nowrap" }}>{!l.temAcesso ? <span className="mudo">sem acesso</span> : l.ultimoAcesso ? haQuanto(l.ultimoAcesso) : <span className="mudo">nunca entrou</span>}</td>
                  <td style={{ padding: "8px 12px", minWidth: 170 }}>{l.pronta && <><span className={`selo ${l.pronta.feitos === l.pronta.total ? "feito" : l.acompanhada ? "alerta" : "espera"}`}>{l.pronta.feitos} de {l.pronta.total}</span>{l.pronta.falta.length > 0 && <div><small className="mudo">Falta: {l.pronta.falta.join(" · ")}</small></div>}</>}</td>
                  <td style={{ padding: "8px 12px" }}>{l.caixaSemana ? `${l.caixaSemana} ${l.caixaSemana === 1 ? "dia" : "dias"}` : <span className="mudo">—</span>}</td>
                  <td style={{ padding: "8px 12px", whiteSpace: "nowrap" }}>{l.proxima ? dataHora(l.proxima) : <span className="mudo">—</span>}</td>
                  <td style={{ padding: "8px 12px", whiteSpace: "nowrap" }}><span className="linha" style={{ gap: 6, flexWrap: "nowrap" }}><Link className="btn s peq" href={`/equipe/contatos?loja=${l.id}#novo`} data-registrar-contato>Registrar contato</Link><Link className="btn s peq" href={`/equipe/portal?id=${l.id}#ficha`}>Editar</Link><button className="btn s peq" type="button" onClick={() => hub.abrirPortal(l.id)}>Portal</button></span></td>
                </tr>
              ))}
            </tbody>
          </table>
          {!lista.length && <p className="mudo" style={{ padding: 12 }}>Nenhuma loja neste filtro.</p>}
        </div>
      ) : (
        <div style={{ display: "grid", gridAutoFlow: "column", gridAutoColumns: "minmax(240px, 1fr)", gap: 12, overflowX: "auto", paddingBottom: 8 }}>
          {etapas.map((e) => (
            <div key={e} style={{ background: "var(--soft)", borderRadius: 14, padding: 10 }}>
              <b style={{ display: "block", marginBottom: 8 }}>{nomeEtapa(e)} · {lista.filter((l) => l.etapa === e).length}</b>
              <div style={{ display: "grid", gap: 8 }}>
                {lista.filter((l) => l.etapa === e).map((l) => (
                  <Link key={l.id} href={`/equipe/loja?id=${l.id}`} className="card" style={{ padding: 10, textDecoration: "none", color: "inherit" }}>
                    <div className="linha entre" style={{ gap: 6 }}><b>{exibirLoja(l.loja)}</b><Termometro valor={l.termometro} /></div>
                    <div className="mt"><Situacao l={l} /></div>
                    {l.proximoPasso && <small className="mudo" style={{ display: "block", marginTop: 4 }}>Próximo: {l.proximoPasso}</small>}
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <p className="mt"><button type="button" className="link-loja" onClick={() => setVerEx(!verEx)}>{verEx ? "Esconder" : "Ver"} as ex-mentoradas · {dados.ex.length}</button></p>
      {verEx && <div className="card">{dados.ex.map((l) => <div key={l.id} style={{ padding: "4px 0" }}><Link href={`/equipe/loja?id=${l.id}`}>{exibirLoja(l.loja)}</Link></div>)}</div>}
      <p className="ajuda mt">Para mudar a fase, o status ou a etapa de várias lojas de uma vez: <Link href="/equipe">Painel dos portais</Link> · <Link href="/equipe/central">Jornada (checklist das etapas)</Link>.</p>
    </>
  );
}
