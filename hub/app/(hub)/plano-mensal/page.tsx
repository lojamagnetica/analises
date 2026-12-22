"use client";

// Plano Mensal: uma página por mês. Foco (Contrato de Foco), meta (plano do mês), marcos e tarefas pelas 4 frentes,
// decisões pendentes e o fechamento. Meses passados ficam somente leitura. O plano 2026 fica no histórico.
import Link from "next/link";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Titulo } from "@/components/Titulo";
import { avisar, confirmar } from "@/components/Confirmar";
import { Carregando, useDados, useHub, useLojaFoco, usePortal } from "@/lib/hub";
import { dia, moeda } from "@/lib/formato";
import { mesValido, nomeMes, somarMes } from "@/lib/caixa";
import { metaDoPlano, vendaDoMes } from "@/lib/plano-mes";
import { buscarContratoFoco } from "@/lib/foco";
import { buscarBaseDoMes } from "@/lib/plano-base";
import { BlocosDoMes } from "@/components/BlocosDoMes";
import { SemanasDoMes } from "@/components/SemanasDoMes";
import {
  FRENTES_PLANO, TEXTO_CHECKLIST, apagarItem, buscarDecisoes, buscarItens, buscarMesDoPlano, checklistDoMes, decidir, fecharMes,
  execucaoDasAcoes, gruposDeDecisao, incluirItem, type Execucao, liberarMes, marcarFeito, mesAberto, mesPassado, planoMontado, porFrente, resumoFechamento, usePlanoMensal, type Decisao, type Frente, type ItemMes,
} from "@/lib/plano-mensal";

const NUM = { fontVariantNumeric: "tabular-nums" } as const;

export default function PlanoMensalPagina() {
  return <Suspense fallback={<Carregando />}><PlanoMensal /></Suspense>;
}

function PlanoMensal() {
  const { portal } = usePortal();
  const hub = useHub();
  const equipe = hub.equipe && !hub.comoLoja;
  const ativo = usePlanoMensal(portal.id);
  const q = useSearchParams().get("m");
  const mes = mesValido(q) ? q : mesAberto();
  const passado = mesPassado(mes);
  // Trava de loja: com uma loja marcada no topo, foco, meta, vendido e itens são só dela; "as lojas juntas" é a empresa.
  const [loja] = useLojaFoco();
  const { dados, recarregar } = useDados(async () => {
    const [itens, decisoes, linha, foco, caixa, checklist, montado, base] = await Promise.all([
      buscarItens(portal.id, mes, loja),
      buscarDecisoes(portal.id, mes, loja),
      buscarMesDoPlano(portal.id, mes),
      buscarContratoFoco(portal.id, loja).catch(() => null),
      // Venda do mês: fonte única (venda_do_mes: caixa → relatório de vendas → declarado), da loja marcada.
      vendaDoMes(portal.id, mes, loja).catch(() => null),
      equipe ? checklistDoMes(portal.id, mes).catch(() => []) : Promise.resolve([]),
      equipe ? Promise.resolve(true) : planoMontado(portal.id).catch(() => false),
      buscarBaseDoMes(portal.id, mes, loja),
    ]);
    // Execução das ações da semana: o que a Programação da semana gravou, programou e publicou (volta como feito × não feito).
    const exec = await execucaoDasAcoes(itens.filter((i) => i.origem === "semana").map((i) => i.id)).catch(() => ({} as Record<string, Execucao>));
    return { itens, decisoes, linha, foco, caixa, checklist, montado, base, exec };
  }, [portal.id, mes, equipe, loja]);
  if (!dados) return <Carregando />;
  const meta = dados.linha?.dados ? metaDoPlano(dados.linha.dados, loja) : null;
  const vendido = dados.caixa?.valor ?? null;
  const { frentes, semFrente } = porFrente(dados.itens);
  const fechado = !!dados.linha?.fechado_em;
  const soLeitura = passado || fechado;
  const quem = hub.nome || "loja";
  const agir = (f: () => Promise<unknown>) => async () => { try { await f(); recarregar(); } catch (e) { avisar((e as Error).message); } };

  // A loja só vê o plano depois que a Claudia monta e libera pelo checklist (área no mapa de estados).
  if (!dados.montado) return (
    <>
      <Titulo titulo={`Plano do mês — ${nomeMes(mes)}`} aba="Plano do mês" sub="O plano do mês da sua loja: o foco, a meta, e os marcos e tarefas de cada frente." />
      <div className="card">
        <p style={{ marginTop: 0 }}><b>O seu Plano Mensal está sendo montado pela equipe.</b> Assim que ele estiver pronto, aparece aqui e na sua lista da semana no Início.</p>
        <Link className="btn s peq" href="/plano-mensal/historico">Ver o Plano 2026 (histórico)</Link>
      </div>
    </>
  );

  return (
    <>
      <Titulo titulo={`Plano do mês — ${nomeMes(mes)}${loja ? ` · ${loja}` : ""}`} aba="Plano do mês"
        sub="O plano do mês da sua loja: o foco, a meta, e os marcos e tarefas de cada frente. É daqui que sai a sua lista da semana no Início." />
      <div className="linha entre mb" style={{ gap: 8, flexWrap: "wrap" }}>
        <div className="linha" style={{ gap: 6 }}>
          <Link className="btn s peq" href={`/plano-mensal?m=${somarMes(mes, -1)}`}>‹ {nomeMes(somarMes(mes, -1)).split(" ")[0]}</Link>
          {mes !== mesAberto() && <Link className="btn s peq" href="/plano-mensal">Este mês</Link>}
          <Link className="btn s peq" href={`/plano-mensal?m=${somarMes(mes, 1)}`}>{nomeMes(somarMes(mes, 1)).split(" ")[0]} ›</Link>
        </div>
        <div className="linha" style={{ gap: 6 }}>
          {soLeitura && <span className="selo espera">somente leitura</span>}
          {dados.linha?.plano_liberado_em && <span className="selo feito">plano montado ✓</span>}
          <Link className="btn s peq" href="/plano-mensal/historico">Plano 2026 (histórico)</Link>
        </div>
      </div>
      {!ativo && equipe && <div className="aviso mb">Esta loja ainda não vê o Plano Mensal: ele só aparece para ela depois da aprovação da migração.</div>}

      {/* Método da Camilla: o plano abre com o ano passado, a meta (com a conta) e o estoque de hoje. */}
      <BlocosDoMes base={dados.base} mes={mes} vendido={vendido} portalId={portal.id} podeMarcar={!soLeitura && (equipe || dados.linha?.status !== "ok")} aoMudar={recarregar} />
      <SemanasDoMes base={dados.base} mes={mes} loja={loja} portalId={portal.id} equipe={equipe} soLeitura={soLeitura} quem={quem} aoMudar={recarregar} />
      <div className="grade g2 mb">
        <div className="card card-borda" style={{ ["--c" as string]: "var(--ink)" }}>
          <small className="mudo">FOCO DO MÊS · Contrato de Foco</small>
          {dados.foco?.curto || dados.foco?.resultado ? <p style={{ margin: "6px 0 0" }}><b>{dados.foco.curto || dados.foco.resultado}</b></p>
            : <p className="mudo" style={{ margin: "6px 0 0" }}>O foco aparece aqui quando o Contrato de Foco estiver pronto.</p>}
          {dados.foco?.indicador && <small className="mudo">{dados.foco.indicador}</small>}
          <div className="mt"><Link className="btn s peq" href="/foco">Ver o contrato</Link></div>
        </div>
        <Fechamento itens={dados.itens} meta={meta} vendido={vendido} fechado={fechado} passado={passado} equipe={equipe}
          aoFechar={agir(async () => { if (await confirmar(`Fechar ${nomeMes(mes)}? O que não foi feito vira decisão pendente.`)) await fecharMes(portal.id, mes); })} />
      </div>

      {dados.decisoes.length > 0 && !passado && (
        <div className="card card-borda mb" style={{ ["--c" as string]: "var(--orange, var(--red))" }}>
          <b>Decisões pendentes ({dados.decisoes.length})</b>
          <p className="mudo" style={{ margin: "4px 0 10px", fontSize: "var(--fs-apoio)" }}>O que não foi feito não passa sozinho para este mês: decida se reagenda, muda ou encerra.</p>
          {gruposDeDecisao(dados.decisoes, nomeMes).map((g) => (
            <div key={g.chave} className="mt">
              <div className="linha entre" style={{ gap: 6 }}>
                <small className="mudo"><b>{g.titulo}</b> · {g.itens.length}</small>
                {equipe && g.itens.length > 1 && (
                  <button className="btn s peq" type="button" onClick={agir(async () => {
                    if (!(await confirmar(`Encerrar as ${g.itens.length} decisões de "${g.titulo}"? Elas saem do plano e ficam registradas no histórico.`))) return;
                    for (const i of g.itens) await decidir(i.id, "encerrar", { quem, obs: "Encerrada em lote" });
                  })}>Encerrar as {g.itens.length}</button>
                )}
              </div>
              {g.itens.map((i) => <LinhaDecisao key={i.id} item={i} quem={quem} aoDecidir={recarregar} />)}
            </div>
          ))}
        </div>
      )}

      <div className="grade g4">
        {frentes.map((f) => (
          <div key={f.id} className="card card-borda" style={{ ["--c" as string]: f.cor }}>
            <b>{f.nome}</b>
            {f.itens.length === 0 && <p className="mudo" style={{ fontSize: "var(--fs-apoio)" }}>Nada nesta frente ainda.</p>}
            {f.itens.map((i) => <LinhaItem key={i.id} item={i} soLeitura={soLeitura} equipe={equipe} quem={quem} aoMudar={recarregar} lojaFoco={loja} exec={dados.exec[i.id]} />)}
            {!soLeitura && <NovoItem portalId={portal.id} mes={mes} frente={f.id} quem={quem} loja={loja} aoIncluir={recarregar} />}
          </div>
        ))}
      </div>
      {semFrente.length > 0 && (
        <div className="card mt">
          <b>Sem frente ({semFrente.length})</b>
          <p className="mudo" style={{ fontSize: "var(--fs-apoio)" }}>Vieram do plano anterior sem uma frente clara. A equipe escolhe a frente de cada um.</p>
          {semFrente.map((i) => <LinhaItem key={i.id} item={i} soLeitura={soLeitura} equipe={equipe} quem={quem} aoMudar={recarregar} />)}
        </div>
      )}

      {equipe && !soLeitura && (
        <div className="card mt">
          <b>Checklist do plano montado</b>
          <p className="mudo" style={{ fontSize: "var(--fs-apoio)" }}>A Claudia libera o plano do mês quando tudo estiver certo. O foco continua com a assinatura da Camilla, pelo Contrato de Foco.</p>
          {dados.checklist.map((c) => <div key={c.chave}>{c.ok ? "✓" : "○"} {TEXTO_CHECKLIST[c.chave] ?? c.chave}</div>)}
          <button className="btn p peq mt" type="button" disabled={!dados.checklist.length || dados.checklist.some((c) => !c.ok)}
            onClick={agir(() => liberarMes(portal.id, mes, quem))}>{dados.linha?.plano_liberado_em ? "Liberar de novo" : "Liberar o plano do mês"}</button>
        </div>
      )}
    </>
  );
}

function Fechamento(p: { itens: ItemMes[]; meta: number | null; vendido: number | null; fechado: boolean; passado: boolean; equipe: boolean; aoFechar: () => void }) {
  // Mês ainda aberto: as decisões pendentes que chegaram nele (do plano 2026) não contam como "não feito" do mês.
  const r = resumoFechamento(p.fechado ? p.itens : p.itens.filter((i) => i.status !== "decidir"), p.meta, p.vendido);
  return (
    <div className="card card-borda" style={{ ["--c" as string]: "var(--green)" }}>
      <small className="mudo">{p.fechado ? "FECHAMENTO DO MÊS" : "ANDAMENTO DO MÊS"}</small>
      <div style={NUM}><b>{r.feitos}</b> {r.feitos === 1 ? "feito" : "feitos"} · <b>{r.naoFeitos}</b> {r.naoFeitos === 1 ? "não feito" : "não feitos"}{r.encerrados ? ` · ${r.encerrados} ${r.encerrados === 1 ? "encerrado" : "encerrados"}` : ""}</div>
      {r.pct != null && <small className="mudo" style={NUM}>Resultado: {r.pct}% da meta</small>}
      {p.passado && !p.fechado && p.equipe && <div className="mt"><button className="btn s peq" type="button" onClick={p.aoFechar}>Fechar o mês</button></div>}
    </div>
  );
}

function LinhaItem({ item: i, soLeitura, equipe, quem, aoMudar, lojaFoco = "", exec }: { item: ItemMes; soLeitura: boolean; equipe: boolean; quem: string; aoMudar: () => void; lojaFoco?: string; exec?: Execucao }) {
  const feito = i.status === "feito";
  const tira = async () => { if (!(await confirmar("Tirar este item do plano do mês?"))) return; try { await apagarItem(i.id); aoMudar(); } catch (e) { avisar((e as Error).message); } };
  return (
    <div className="linha" style={{ gap: 8, alignItems: "flex-start", marginTop: 8, flexWrap: "nowrap" }}>
      {/* Item com posts ligados: o feito vem da execução (todos publicados), nunca do clique. */}
      <input type="checkbox" checked={feito} disabled={soLeitura || (i.status !== "aberto" && !feito) || !!exec?.total} aria-label="Marcar como feito"
        title={exec?.total ? "Fica feito sozinho quando todos os posts ligados estiverem publicados" : undefined}
        onChange={async (e) => { try { await marcarFeito(i.id, e.target.checked, quem); aoMudar(); } catch (er) { avisar((er as Error).message); } }} />
      <div style={{ flex: 1 }}>
        <div style={{ textDecoration: feito ? "line-through" : undefined }}>{i.tipo === "marco" && <span className="selo andamento">marco</span>} {i.texto}</div>
        <small className="mudo">{[i.responsavel, i.prazo && `até ${dia(i.prazo).slice(0, 5)}`].filter(Boolean).join(" · ")}</small>
        {/* De qual loja é o item: na visão das lojas juntas, o nome da loja; na de uma loja, o que vale para as duas. */}
        {!lojaFoco && i.loja && <div><span className="selo andamento">{i.loja}</span></div>}
        {lojaFoco && !i.loja && <div><span className="selo espera">das lojas juntas</span></div>}
        {i.vindo_do_plano_anterior && <div><span className="selo espera">vindo do plano anterior</span></div>}
        {i.origem === "semana" && (() => {
          // Execução na Programação da semana: publicado = feito; gravado, programado e por fazer = ainda não feito.
          if (!exec?.total) return <div><small className="mudo">Nenhum post ligado a esta ação ainda (Programação da semana).</small></div>;
          const naoFeito = exec.total - exec.publicados;
          const passou = !!i.prazo && i.prazo < new Date().toLocaleDateString("sv-SE", { timeZone: "America/Recife" });
          return (
            <div style={{ fontSize: "var(--fs-apoio)" }}>
              <span className="selo feito">feito: {exec.publicados} publicado{exec.publicados === 1 ? "" : "s"}</span>{" "}
              {naoFeito > 0 && <span className={`selo ${passou ? "alerta" : "andamento"}`}>não feito: {naoFeito} ({[exec.programados && `${exec.programados} programado`, exec.gravados && `${exec.gravados} gravado`, exec.porFazer && `${exec.porFazer} por fazer`].filter(Boolean).join(", ")})</span>}
              {naoFeito > 0 && <div className="mudo" data-faltam-posts>Faltam {naoFeito} {naoFeito === 1 ? "post" : "posts"} para publicar: fica feito sozinho quando {naoFeito === 1 ? "ele for publicado" : "todos forem publicados"}.</div>}
            </div>
          );
        })()}
        {["reagendado", "mudado", "encerrado"].includes(i.status) && <div><span className="selo espera">{i.status}</span></div>}
      </div>
      {!soLeitura && (equipe || i.origem === "manual") && <button className="btn s peq" type="button" aria-label="Tirar item" onClick={tira}>✕</button>}
    </div>
  );
}

function NovoItem({ portalId, mes, frente, quem, loja, aoIncluir }: { portalId: string; mes: string; frente: Frente; quem: string; loja: string; aoIncluir: () => void }) {
  const [aberto, setAberto] = useState(false);
  const [f, setF] = useState({ texto: "", responsavel: "", prazo: "", tipo: "tarefa" as "tarefa" | "marco" });
  if (!aberto) return <button className="btn s peq mt" type="button" onClick={() => setAberto(true)}>+ Incluir</button>;
  return (
    <form className="mt" onSubmit={async (e) => {
      e.preventDefault();
      if (!f.texto.trim()) return;
      try { await incluirItem({ portal_id: portalId, mes, frente, tipo: f.tipo, texto: f.texto, responsavel: f.responsavel, prazo: f.prazo || null, criado_por: quem, loja: loja || null }); setF({ texto: "", responsavel: "", prazo: "", tipo: "tarefa" }); setAberto(false); aoIncluir(); }
      catch (er) { avisar((er as Error).message); }
    }}>
      <input placeholder="O que fazer" value={f.texto} onChange={(e) => setF({ ...f, texto: e.target.value })} />
      <input placeholder="Responsável" value={f.responsavel} onChange={(e) => setF({ ...f, responsavel: e.target.value })} className="mt" />
      <input type="date" value={f.prazo} onChange={(e) => setF({ ...f, prazo: e.target.value })} className="mt" aria-label="Prazo" />
      <select value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value as "tarefa" | "marco" })} className="mt" aria-label="Tipo">
        <option value="tarefa">Tarefa</option><option value="marco">Marco do mês</option>
      </select>
      <div className="linha mt" style={{ gap: 6 }}>
        <button className="btn p peq" type="submit">{loja ? `Incluir na ${loja}` : "Incluir"}</button>
        <button className="btn s peq" type="button" onClick={() => setAberto(false)}>Cancelar</button>
      </div>
    </form>
  );
}

function LinhaDecisao({ item: i, quem, aoDecidir }: { item: ItemMes; quem: string; aoDecidir: () => void }) {
  const [modo, setModo] = useState<Decisao | null>(null);
  const [texto, setTexto] = useState(i.texto);
  const [prazo, setPrazo] = useState("");
  const [responsavel, setResponsavel] = useState(i.responsavel ?? "");
  const enviar = async (d: Decisao) => {
    try { await decidir(i.id, d, { texto: d === "mudar" ? texto : undefined, prazo, responsavel, quem }); setModo(null); aoDecidir(); }
    catch (e) { avisar((e as Error).message); }
  };
  return (
    <div style={{ borderTop: "1px solid var(--line)", padding: "8px 0" }}>
      <div>{i.texto}</div>
      {i.responsavel && <small className="mudo">{i.responsavel}</small>}
      {i.decisao_obs && <div><span className="selo alerta">{i.decisao_obs}</span></div>}
      {!modo ? (
        <div className="linha mt" style={{ gap: 6 }}>
          <button className="btn s peq" type="button" onClick={() => setModo("reagendar")}>Reagendar</button>
          <button className="btn s peq" type="button" onClick={() => setModo("mudar")}>Mudar</button>
          <button className="btn s peq" type="button" onClick={async () => { if (await confirmar("Encerrar este item? Ele sai do plano e fica registrado.")) enviar("encerrar"); }}>Encerrar</button>
        </div>
      ) : (
        <div className="mt">
          {modo === "mudar" && <input value={texto} onChange={(e) => setTexto(e.target.value)} aria-label="Como fica a tarefa" />}
          <input placeholder="Responsável" value={responsavel} onChange={(e) => setResponsavel(e.target.value)} className="mt" />
          <input type="date" value={prazo} onChange={(e) => setPrazo(e.target.value)} className="mt" aria-label="Novo prazo" />
          <div className="linha mt" style={{ gap: 6 }}>
            <button className="btn p peq" type="button" onClick={() => enviar(modo)}>{modo === "mudar" ? "Salvar a mudança" : "Reagendar para este mês"}</button>
            <button className="btn s peq" type="button" onClick={() => setModo(null)}>Cancelar</button>
          </div>
        </div>
      )}
    </div>
  );
}
