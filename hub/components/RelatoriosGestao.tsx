"use client";

import { useState } from "react";
import { Excluir } from "@/components/Excluir";
import { useDados } from "@/lib/hub";
import { dataCurta } from "@/lib/formato";
import { mesDeHoje, nomeMes, somarMes } from "@/lib/caixa";
import {
  RELATORIOS_MES, RELATORIOS_SEMANA, abrirEnvio, excluirEnvio, lerResposta, listarEnvios, responderEnvio, semanaAtual, subirEnvio,
  type Envio, type SlotRelatorio,
} from "@/lib/rotina";
import { NOME_DIA, REPETE, buscarFontes, diaDoRelatorio, esperaRelatorio, fonteParcialDeProduto, frentesManuais } from "@/lib/fontes";
import { NOME_DERIVADO, buscarDerivados, type Derivado, type Derivados, type SlotDerivado } from "@/lib/derivados";
import { NumeroManual } from "@/components/NumeroManual";

const mb = (n: number) => `${(n / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
type PorLoja = Record<string, { sem: Envio[]; mes: Envio[]; derivados?: Derivados | null }>;

/** Os relatórios que alimentam a análise: da semana (sábado) e do mês que fechou. Sobem direto aqui, por loja. */
/** soEnviar: login de vendedora, só sobe o que falta (sem trocar nem excluir). */
/** Porta única por área (mapa final, G1): `chaves` limita aos relatórios da área dona do dado (Caixa, Estoque e Compras,
 *  Clientes) e `frentes` aos números à mão dela. Sem `chaves`, todos (onboarding e acesso Envios e caixa). */
export function RelatoriosGestao({ portalId, lojas, soEnviar = false, chaves, frentes, titulo = "Relatórios para a análise" }: { portalId: string; lojas: string[]; soEnviar?: boolean; chaves?: readonly string[]; frentes?: string[]; titulo?: string }) {
  const daArea = (c: string) => !chaves || chaves.includes(c);
  const nomes = lojas.length ? lojas : [""];
  const [escolhida, setLojaSel] = useState(nomes[0]);
  // Se a lista de lojas mudar (ex.: acesso travado numa loja), a escolhida volta para uma loja da lista.
  const lojaSel = nomes.includes(escolhida) ? escolhida : nomes[0];
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState("");
  // Resposta à mão aberta (periodo|slot) e o texto dela.
  const [escrevendo, setEscrevendo] = useState("");
  const [texto, setTexto] = useState("");
  const semana = semanaAtual();
  const mesFechado = somarMes(mesDeHoje(), -1);
  const { dados, recarregar } = useDados(async () => {
    const [pares, fontes] = await Promise.all([Promise.all(nomes.map(async (l) => [l, { sem: await listarEnvios(portalId, l, semana), mes: await listarEnvios(portalId, l, mesFechado), derivados: await buscarDerivados(portalId, mesFechado, l).catch(() => null) }] as const)), buscarFontes(portalId).catch(() => null)]);
    return { porLoja: Object.fromEntries(pares) as PorLoja, fontes };
  }, [portalId, semana, mesFechado, nomes.join("|")]);
  if (!dados) return null;
  // Só os relatórios que o mapa de fontes diz que a loja tem; as frentes "manual" pedem um número por semana.
  const semSlots = RELATORIOS_SEMANA.filter((s) => daArea(s.chave) && esperaRelatorio(dados.fontes, s.chave));
  // Do mês: os que o caixa já trouxe (regra geral) saem da lista e aparecem como atendidos pelo caixa.
  const mesSlotsDe = (l: string) => RELATORIOS_MES.filter((s) => daArea(s.chave) && esperaRelatorio(dados.fontes, s.chave, dados.porLoja[l]?.derivados));
  const manuais = frentesManuais(dados.fontes).filter((f) => !frentes || frentes.includes(f.id));
  const diasSem = [...new Set(semSlots.map((s) => diaDoRelatorio(dados.fontes, s.chave)))];
  const venceSemana = diasSem.length === 1 ? `${diasSem[0] >= 6 ? "no" : "na"} ${NOME_DIA[diasSem[0]]}` : "no dia marcado em cada um";

  const faltam = (l: string) => {
    const d = dados.porLoja[l] ?? { sem: [], mes: [] };
    return semSlots.filter((s) => !d.sem.some((e) => e.slot === s.chave)).length + mesSlotsDe(l).filter((s) => !d.mes.some((e) => e.slot === s.chave)).length;
  };
  const total = nomes.reduce((n, l) => n + faltam(l), 0);
  const atual = dados.porLoja[lojaSel] ?? { sem: [], mes: [] };

  async function enviar(periodo: string, slot: string, arquivo: File, antigo?: Envio) {
    const chave = `${periodo}|${slot}`;
    setOcupado(chave); setErro("");
    try {
      await subirEnvio(portalId, lojaSel, periodo, slot, arquivo);
      if (antigo) await excluirEnvio(antigo.caminho);
      recarregar();
    } catch (e) { setErro((e as Error).message); } finally { setOcupado(""); }
  }

  async function responder(periodo: string, slot: string, t: string | null, antigo?: Envio) {
    const chave = `${periodo}|${slot}`;
    if (t != null && !t.trim()) { setErro("Escreva a resposta ou marque \"Ainda não tenho\"."); return; }
    setOcupado(chave); setErro("");
    try {
      await responderEnvio(portalId, lojaSel, periodo, slot, t == null ? null : t.trim());
      if (antigo) await excluirEnvio(antigo.caminho);
      setEscrevendo(""); setTexto("");
      recarregar();
    } catch (e) { setErro((e as Error).message); } finally { setOcupado(""); }
  }
  async function abrirEscrita(chave: string, e?: Envio) {
    setTexto(e?.resposta === "mao" ? await lerResposta(e.caminho) : "");
    setEscrevendo(chave);
  }

  // Chamado como função (não como <Grupo/>) para o campo de texto não perder o foco a cada letra.
  const Grupo = ({ titulo, sub, slots, envios, periodo }: { titulo: string; sub: string; slots: SlotRelatorio[]; envios: Envio[]; periodo: string }) => (
    <div className="mt">
      <div className="linha entre" style={{ flexWrap: "wrap", gap: 6 }}><b>{titulo}</b><span className="ajuda" style={{ margin: 0 }}>{sub}</span></div>
      {slots.map((s) => {
        const e = envios.find((x) => x.slot === s.chave);
        const chave = `${periodo}|${s.chave}`;
        return (
          <div key={s.chave} className="linha entre" style={{ gap: 12, flexWrap: "wrap", padding: "10px 0", borderTop: "1px solid var(--line)" }}>
            <div style={{ flex: "1 1 240px", minWidth: 0 }}>
              <div>{s.titulo}</div>
              <div className="ajuda" style={{ margin: 0 }}>{e ? (e.resposta ? `${e.nome} · em ${dataCurta(e.em)}` : `${e.nome} · ${mb(e.tamanho)} · enviado em ${dataCurta(e.em)}`) : s.oque}</div>
            </div>
            <div className="linha" style={{ gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <span className={`selo ${e ? (e.resposta === "nao_tenho" ? "andamento" : "feito") : "espera"}`}>{e ? (e.resposta === "mao" ? "respondido à mão" : e.resposta === "nao_tenho" ? "ainda não tem" : "recebido") : "pendente"}</span>
              {e && !e.resposta && <button type="button" className="btn s peq" onClick={() => abrirEnvio(e.caminho)}>Abrir</button>}
              {(!e || (e.resposta && !soEnviar)) && <button type="button" className="btn s peq" disabled={!!ocupado} onClick={() => abrirEscrita(chave, e)}>{e?.resposta === "mao" ? "Ver e editar" : "Responder à mão"}</button>}
              {!e && <button type="button" className="btn s peq" disabled={!!ocupado} onClick={() => responder(periodo, s.chave, null)}>Ainda não tenho</button>}
              {!(soEnviar && e) && <label className="btn s peq" style={{ cursor: ocupado ? "wait" : "pointer", margin: 0 }}>
                {ocupado === chave ? "Enviando…" : e ? "Trocar" : "Subir arquivo"}
                <input type="file" hidden disabled={!!ocupado} accept=".pdf,.xlsx,.xls,.csv,application/pdf"
                  onChange={(ev) => { const f = ev.target.files?.[0]; ev.target.value = ""; if (f) enviar(periodo, s.chave, f, e); }} />
              </label>}
              {e && !soEnviar && <Excluir pergunta={e.resposta ? `Excluir "${e.nome}" deste relatório?` : `Excluir o arquivo "${e.nome}"?`} fazer={() => excluirEnvio(e.caminho)} aoFim={recarregar} />}
            </div>
            {escrevendo === chave && (
              <div style={{ flexBasis: "100%" }}>
                <textarea rows={3} style={{ width: "100%" }} value={texto} onChange={(ev) => setTexto(ev.target.value)}
                  placeholder="Escreva aqui o que você sabe, mesmo que seja uma estimativa. Ex.: estoque de hoje, cerca de 6.500 peças; chegaram 300 vestidos nesta semana." />
                <div className="linha" style={{ gap: 8, marginTop: 6 }}>
                  <button type="button" className="btn p peq" disabled={!!ocupado} onClick={() => responder(periodo, s.chave, texto, e)}>{ocupado === chave ? "Salvando…" : "Salvar resposta"}</button>
                  <button type="button" className="btn s peq" onClick={() => { setEscrevendo(""); setTexto(""); }}>Cancelar</button>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="card mb">
      <div className="linha entre" style={{ flexWrap: "wrap", gap: 8 }}>
        <h3 style={{ margin: 0 }}>{titulo}</h3>
        <span className={`selo ${total ? "alerta" : "feito"}`}>{total ? `${total} para enviar` : "tudo enviado"}</span>
      </div>
      <p className="ajuda">Suba aqui os relatórios do sistema da loja, em PDF ou Excel. Com eles a análise da semana e do mês já tem o que olhar. Sem o arquivo, responda à mão (pode ser estimativa) ou marque "Ainda não tenho".</p>
      {nomes.length > 1 && (
        <div className="chips mt">
          {nomes.map((l) => <button key={l} type="button" className={`chip ${l === lojaSel ? "escolhido" : ""}`} onClick={() => setLojaSel(l)}>{l}{faltam(l) ? ` · ${faltam(l)}` : ""}</button>)}
        </div>
      )}
      {semSlots.length > 0 && Grupo({ titulo: "Da semana", sub: `Vence ${venceSemana}. Sem eles, a análise da semana só vem na semana seguinte`, slots: semSlots, envios: atual.sem, periodo: semana })}
      {!soEnviar && manuais.map((f) => <NumeroManual key={f.id} portalId={portalId} frente={f.id} rotulo={f.manual} />)}
      {mesSlotsDe(lojaSel).length > 0 && Grupo({ titulo: `Do mês que fechou · ${nomeMes(mesFechado)}`, sub: "Vence no dia 5", slots: mesSlotsDe(lojaSel), envios: atual.mes, periodo: mesFechado })}
      {atual.derivados && Object.keys(atual.derivados.itens ?? {}).some(daArea) && (
        <div className="mt">
          <b>Atendidos pelo caixa · {nomeMes(mesFechado)}</b>
          <p className="ajuda" style={{ margin: "2px 0 6px" }}>O Hub tirou estes do caixa lançado com os produtos. Não precisa mandar.</p>
          {(Object.entries(atual.derivados.itens) as [SlotDerivado, Derivado][]).filter(([slot]) => daArea(slot)).map(([slot, d]) => (
            <div key={slot} className="linha entre" style={{ gap: 8, padding: "6px 0", borderTop: "1px solid var(--borda)" }}>
              <span><b>{NOME_DERIVADO[slot]}</b><br /><small className="mudo">{d.texto}</small></span>
              <span className={`selo ${d.estado === "derivado" ? "feito" : "andamento"}`}>{d.estado === "derivado" ? "Pronto pelo caixa" : "Derivado parcial"}</span>
            </div>
          ))}
        </div>
      )}
      {(() => {
        // Loja sem o detalhe de produto no sistema (mapa de fontes): fonte parcial, sem cobrança.
        const parciais = RELATORIOS_MES.filter((s) => daArea(s.chave) && fonteParcialDeProduto(dados.fontes, s.chave) && !atual.derivados?.itens?.[s.chave as SlotDerivado]);
        const repetidos = RELATORIOS_MES.filter((s) => daArea(s.chave) && REPETE[s.chave]);
        return (parciais.length > 0 || repetidos.length > 0) && (
          <div className="mt">
            {repetidos.map((s) => (
              <div key={s.chave} className="linha entre" style={{ gap: 8, padding: "6px 0", borderTop: "1px solid var(--borda)" }}>
                <span>{s.titulo}<br /><small className="mudo">Já vem no {REPETE[s.chave]}: não precisa mandar de novo.</small></span><span className="selo feito">Atendido</span>
              </div>
            ))}
            {parciais.length > 0 && <>
            <b>Fonte parcial · não precisa mandar</b>
            <p className="ajuda" style={{ margin: "2px 0 6px" }}>O sistema da loja não traz o detalhe de cada produto. O Hub lê o que o caixa traz (valores, quantidades, formas de pagamento e vendedoras) e monta a análise com isso.</p>
            {parciais.map((s) => (
              <div key={s.chave} className="linha entre" style={{ gap: 8, padding: "6px 0", borderTop: "1px solid var(--borda)" }}>
                <span>{s.titulo}</span><span className="selo andamento">Fonte parcial</span>
              </div>
            ))}
            </>}
          </div>
        );
      })()}
      {erro && <div className="aviso mt">{erro}</div>}
    </div>
  );
}
