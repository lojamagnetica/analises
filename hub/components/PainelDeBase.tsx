"use client";

// Painel de base do Diagnóstico (padrão novo, Parte A): a tela de trabalho da Claudia. Cada insumo com o estado
// (recebido, parcial, não enviado, não tem, a verificar), o que falta nomeado (mês, detalhe, relatório), o pedido
// exato para a loja e a classificação dela. Arquivo duplicado aparece marcado e não conta.
import { useState } from "react";
import { Copiar } from "@/components/Copiar";
import { Carregando, useDados, useEquipe } from "@/lib/hub";
import { ROTULO_ACAO, ROTULO_ESTADO, mesCurto, type Acao, type Estado, type Linha } from "@/lib/diagnostico-base";
import { arquivosConferidos, buscarPainelBase, classificarInsumo, conferirArquivosBase } from "@/lib/diagnostico-preparo";
import { dataHora } from "@/lib/formato";

const SELO: Record<Estado, string> = { recebido: "feito", parcial: "alerta", nao_enviado: "erro", nao_tem: "espera", verificar: "andamento" };
const semPrefixo = (n: string) => n.split("/").pop()!.replace(/^\d{13}-/, "").replace(/^drive-[A-Za-z0-9_-]{20,}?-/, "");

function Item({ l, portalId, aoMudar }: { l: Linha; portalId: string; aoMudar: () => void }) {
  const { nome } = useEquipe();
  const [ed, setEd] = useState(false);
  const [acao, setAcao] = useState<Acao | "">(l.acao ?? "");
  const [alt, setAlt] = useState(l.alternativa);
  const [pedido, setPedido] = useState(l.pedido);
  const [msg, setMsg] = useState("");
  const falta = l.estado !== "recebido";
  return (
    <div className="card mb" style={{ margin: "0 0 8px", padding: 12 }}>
      <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
        <b>{l.nome}</b>
        <span className="linha" style={{ gap: 6 }}>
          {l.duplicados > 0 && <span className="selo espera" title="Arquivo igual a outro já enviado: não entra em soma nenhuma">{l.duplicados} duplicado{l.duplicados > 1 ? "s" : ""}</span>}
          {l.acao && falta && <span className="selo andamento">{ROTULO_ACAO[l.acao]}</span>}
          <span className={`selo ${SELO[l.estado]}`}>{ROTULO_ESTADO[l.estado]}</span>
        </span>
      </div>
      {l.cobertura && (
        <div className="linha" style={{ gap: 3, flexWrap: "wrap", margin: "6px 0 2px" }} aria-label="Meses de vendas: cheio veio, vazio faltou">
          {l.cobertura.map((c) => (
            <span key={c.mes} style={{ fontSize: "var(--fs-legenda)", padding: "1px 6px", borderRadius: 99, border: "1px solid var(--line)", background: c.ok ? "var(--soft)" : "transparent", color: c.ok ? "var(--ink)" : "var(--red)", textDecoration: c.ok ? undefined : "line-through" }}>{mesCurto(c.mes)}</span>
          ))}
        </div>
      )}
      {l.falta && <p style={{ margin: "4px 0 0" }}><small><b>Falta:</b> {l.falta}</small></p>}
      {l.estado === "nao_tem" && l.alternativa && <p style={{ margin: "4px 0 0" }}><small><b>Alternativa combinada:</b> {l.alternativa}</small></p>}
      {l.base && <p className="mudo" style={{ margin: "4px 0 0" }}><small><b>Base que o diagnóstico usa:</b> {l.base}</small></p>}
      {falta && l.pedido && !ed && (
        <div className="linha" style={{ gap: 8, marginTop: 6, flexWrap: "wrap" }}>
          <small>Pedir à loja: <b>{l.pedido}</b></small>
          <Copiar texto={`Oi! Para fechar o seu diagnóstico, me manda ${l.pedido}?`} rotulo="Copiar o pedido" />
        </div>
      )}
      {falta && !ed && <button type="button" className="link-loja" style={{ marginTop: 6 }} onClick={() => setEd(true)}>{l.acao ? "Mudar a classificação" : "Classificar o que falta"}</button>}
      {ed && (
        <div className="mt">
          <div className="chips" role="group" aria-label="O que fazer com o que falta">
            {(["pedir", "nao_tem", "verificar"] as Acao[]).map((a) => (
              <button key={a} type="button" className={`chip ${acao === a ? "escolhido" : ""}`} onClick={() => setAcao(a)}>{ROTULO_ACAO[a]}</button>
            ))}
          </div>
          <p className="ajuda" style={{ margin: "4px 0" }}>
            {acao === "pedir" ? "Existe no sistema da loja: peça a coisa exata." : acao === "nao_tem" ? "A loja não tem: escreva a alternativa combinada (vale como recebido)." : acao === "verificar" ? "Ainda não sabe se existe: escreva o que precisa entender." : "Escolha uma das três."}
          </p>
          {acao === "pedir" && <label className="ajuda" style={{ display: "block" }}>O pedido exato<input type="text" value={pedido} onChange={(e) => setPedido(e.target.value)} placeholder="Ex.: o relatório de vendas de janeiro" /></label>}
          {(acao === "nao_tem" || acao === "verificar") && <label className="ajuda" style={{ display: "block" }}>{acao === "nao_tem" ? "Alternativa combinada" : "O que verificar"}<input type="text" value={alt} onChange={(e) => setAlt(e.target.value)} placeholder={acao === "nao_tem" ? "Ex.: ela escreve o total a receber no formulário" : "Ex.: entender se o relatório do ano existe ou pode ser enviado"} /></label>}
          <div className="linha" style={{ gap: 8 }}>
            <button type="button" className="btn p peq" disabled={!acao || (acao === "nao_tem" && !alt.trim())} onClick={async () => {
              setMsg("");
              try { await classificarInsumo(portalId, l.insumo, { acao: acao || null, alternativa: alt, pedido: acao === "pedir" ? pedido : undefined }, nome); setEd(false); aoMudar(); } catch (e) { setMsg((e as Error).message); }
            }}>Salvar</button>
            <button type="button" className="btn s peq" onClick={() => setEd(false)}>Cancelar</button>
          </div>
          {msg && <div className="aviso mt">{msg}</div>}
        </div>
      )}
    </div>
  );
}

export function PainelDeBase({ portalId }: { portalId: string }) {
  const { dados, recarregar } = useDados(async () => {
    const [painel, arquivos] = await Promise.all([buscarPainelBase(portalId).catch((e: Error) => ({ erro: e.message })), arquivosConferidos(portalId)]);
    return { painel, arquivos };
  }, [portalId]);
  const [lendo, setLendo] = useState("");
  if (!dados) return <Carregando />;
  if ("erro" in dados.painel) return <div className="aviso">{dados.painel.erro}</div>;
  const p = dados.painel;
  const conferidos = dados.arquivos.filter((a) => a.estado === "lido").length;
  const problemas = dados.arquivos.filter((a) => a.duplicado_de || a.legivel === false || a.cortado || a.estado === "erro");
  return (
    <div className="card card-borda mb" style={{ ["--c" as string]: p.completa ? "var(--green)" : "var(--orange)" }}>
      <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
        <h2 style={{ margin: 0 }}>Painel de base</h2>
        <span className={`selo ${p.completa ? "feito" : "alerta"}`}>{p.completa ? `Base completa${p.completa_em ? ` desde ${dataHora(p.completa_em)}` : ""}` : `${p.faltam} ${p.faltam === 1 ? "insumo falta" : "insumos faltam"}`}</span>
      </div>
      <p className="ajuda" style={{ marginTop: 4 }}>Conferido pelo conteúdo de cada arquivo (período, produto, campos), não só pela chegada. {conferidos} de {dados.arquivos.length} arquivos conferidos.{" "}
        <button type="button" className="link-loja" disabled={!!lendo} onClick={async () => {
          setLendo("Conferindo…");
          try { const r = await conferirArquivosBase(portalId); setLendo(r.faltam ? `Conferindo ${r.faltam} arquivos em segundo plano. Atualize em alguns minutos.` : "Todos os arquivos já estavam conferidos."); } catch (e) { setLendo((e as Error).message); }
          recarregar();
        }}>Conferir os arquivos agora</button>
        {lendo && <> · <small>{lendo}</small></>}
      </p>
      {p.linhas.map((l) => <Item key={l.insumo} l={l} portalId={portalId} aoMudar={recarregar} />)}
      {problemas.length > 0 && (
        <details className="mt"><summary className="ajuda" style={{ cursor: "pointer" }}>Arquivos duplicados, ilegíveis ou cortados ({problemas.length})</summary>
          <ul className="ajuda" style={{ paddingLeft: 18 }}>
            {problemas.map((a) => <li key={a.arquivo}><b>{semPrefixo(a.arquivo)}</b>: {a.duplicado_de ? `duplicado de ${semPrefixo(a.duplicado_de)} (não conta)` : a.motivo || (a.cortado ? "veio cortado" : "não dá para ler")}</li>)}
          </ul>
        </details>
      )}
    </div>
  );
}
