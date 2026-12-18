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
import { NOME_DIA, buscarFontes, diaDoRelatorio, esperaRelatorio, frentesManuais } from "@/lib/fontes";
import { NumeroManual } from "@/components/NumeroManual";

const mb = (n: number) => `${(n / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
type PorLoja = Record<string, { sem: Envio[]; mes: Envio[] }>;

/** Os relatórios que alimentam a análise: da semana (sábado) e do mês que fechou. Sobem direto aqui, por loja. */
/** soEnviar: login de vendedora, só sobe o que falta (sem trocar nem excluir). */
export function RelatoriosGestao({ portalId, lojas, soEnviar = false }: { portalId: string; lojas: string[]; soEnviar?: boolean }) {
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
    const [pares, fontes] = await Promise.all([Promise.all(nomes.map(async (l) => [l, { sem: await listarEnvios(portalId, l, semana), mes: await listarEnvios(portalId, l, mesFechado) }] as const)), buscarFontes(portalId).catch(() => null)]);
    return { porLoja: Object.fromEntries(pares) as PorLoja, fontes };
  }, [portalId, semana, mesFechado, nomes.join("|")]);
  if (!dados) return null;
  // Só os relatórios que o mapa de fontes diz que a loja tem; as frentes "manual" pedem um número por semana.
  const semSlots = RELATORIOS_SEMANA.filter((s) => esperaRelatorio(dados.fontes, s.chave));
  const mesSlots = RELATORIOS_MES.filter((s) => esperaRelatorio(dados.fontes, s.chave));
  const manuais = frentesManuais(dados.fontes);
  const diasSem = [...new Set(semSlots.map((s) => diaDoRelatorio(dados.fontes, s.chave)))];
  const venceSemana = diasSem.length === 1 ? `${diasSem[0] >= 6 ? "no" : "na"} ${NOME_DIA[diasSem[0]]}` : "no dia marcado em cada um";

  const faltam = (l: string) => {
    const d = dados.porLoja[l] ?? { sem: [], mes: [] };
    return semSlots.filter((s) => !d.sem.some((e) => e.slot === s.chave)).length + mesSlots.filter((s) => !d.mes.some((e) => e.slot === s.chave)).length;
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
        <h3 style={{ margin: 0 }}>Relatórios para a análise</h3>
        <span className={`selo ${total ? "alerta" : "feito"}`}>{total ? `${total} para enviar` : "tudo enviado"}</span>
      </div>
      <p className="ajuda">Suba aqui os relatórios do sistema da loja, em PDF ou Excel. Com eles a análise da semana e do mês já tem o que olhar. Sem o arquivo, responda à mão (pode ser estimativa) ou marque "Ainda não tenho".</p>
      {nomes.length > 1 && (
        <div className="chips mt">
          {nomes.map((l) => <button key={l} type="button" className={`chip ${l === lojaSel ? "escolhido" : ""}`} onClick={() => setLojaSel(l)}>{l}{faltam(l) ? ` · ${faltam(l)}` : ""}</button>)}
        </div>
      )}
      {Grupo({ titulo: "Da semana", sub: `Vence ${venceSemana}. Sem eles, a análise da semana só vem na semana seguinte`, slots: semSlots, envios: atual.sem, periodo: semana })}
      {!soEnviar && manuais.map((f) => <NumeroManual key={f.id} portalId={portalId} frente={f.id} rotulo={f.manual} />)}
      {Grupo({ titulo: `Do mês que fechou · ${nomeMes(mesFechado)}`, sub: "Vence no dia 5", slots: mesSlots, envios: atual.mes, periodo: mesFechado })}
      {erro && <div className="aviso mt">{erro}</div>}
    </div>
  );
}
