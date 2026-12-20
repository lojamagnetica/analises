"use client";

// Ajustes da sua semana (só a equipe; a loja nunca vê). Fica em Leituras da semana, abaixo da análise de cada loja. Status tem que ser verdade: "Feito" só com a entrega real.
// Todo item (em aberto ou já marcado) tem as saídas reais: feito, editar, alterar a data, cancelar com motivo e excluir.
// Num item já feito, alterar a data, cancelar ou excluir registra que o feito foi desfeito. Toda mudança vira registro novo.
// Sem cópia: cada saída grava na linha do próprio combinado (combinado_corrigir), a mesma que a Sua semana, o portal
// da loja, a ficha, o termômetro e a CS leem. Ajustou aqui, mudou em todos esses lugares.
import { useState } from "react";
import Link from "next/link";
import { confirmar } from "@/components/Confirmar";
import { Carregando, useDados } from "@/lib/hub";
import { dataCurta, hoje } from "@/lib/formato";
import { exibirLoja } from "@/lib/nome-loja";
import { nomeQuem } from "@/lib/combinados";
import { CLASSE_STATUS, NOME_STATUS, buscarItens, corrigir, linhaDoTempo, proximoPasso, type Acao, type Item } from "@/lib/ajustar";

type Aberta = { id: string; acao: Acao } | null;

/** As saídas de um item, em qualquer status (em aberto ou já marcado): Feito, Editar, Alterar a data, Cancelar e Excluir. */
function Saidas({ i, aberta, setAberta, feito }: { i: Item; aberta: Aberta; setAberta: (a: Aberta) => void; feito: () => void }) {
  const [motivo, setMotivo] = useState("");
  const [prazo, setPrazo] = useState("");
  const [texto, setTexto] = useState(i.texto);
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const minha = aberta?.id === i.id ? aberta : null;
  const eraFeito = i.status === "feito";
  const ir = async (acao: Acao) => {
    setErro("");
    if (acao === "cancelar" && !motivo.trim()) { setErro("Escreva o motivo do cancelamento."); return; }
    if (acao === "reagendar" && !prazo) { setErro("Escolha a nova data."); return; }
    if (acao === "editar" && (!texto.trim() || texto.trim() === i.texto)) { setErro(texto.trim() ? "O texto não mudou." : "O texto não pode ficar vazio."); return; }
    if (acao === "feito" && !(await confirmar("Marcar como feito? Use só quando a entrega foi feita de verdade.", "Sim, foi entregue"))) return;
    if (acao === "excluir" && !(await confirmar(`Excluir "${i.texto.slice(0, 80)}"? Some de todas as telas; a exclusão fica registrada no histórico.`, "Sim, excluir"))) return;
    setOcupado(true);
    try { await corrigir(i.id, acao, motivo, prazo, texto); setAberta(null); setMotivo(""); setPrazo(""); feito(); } catch (e) { setErro((e as Error).message); }
    setOcupado(false);
  };
  const botao = (acao: Acao, rotulo: string, cls = "s") => (
    <button type="button" className={`btn ${cls} peq`} disabled={ocupado} aria-pressed={minha?.acao === acao}
      onClick={() => (acao === "feito" || acao === "excluir" ? (setAberta({ id: i.id, acao }), ir(acao)) : setAberta(minha?.acao === acao ? null : { id: i.id, acao }))}>{rotulo}</button>
  );
  return (
    <div className="ajustar-saidas">
      <div className="linha" style={{ gap: 6, flexWrap: "wrap" }}>
        {!eraFeito && botao("feito", "✓ Feito", "p")}
        {botao("editar", "Editar")}
        {botao("reagendar", "Alterar a data")}
        {i.status !== "cancelado" && botao("cancelar", "Cancelar")}
        {botao("excluir", "Excluir")}
      </div>
      {eraFeito && <p className="ajuda" style={{ margin: "6px 0 0" }}>Este item está como feito. Se ele não foi entregue de verdade, alterar a data, cancelar ou excluir registra que o feito foi desfeito, sem apagar o feito original.</p>}
      {minha?.acao === "editar" && (
        <div className="mt" style={{ display: "grid", gap: 6 }}>
          <textarea autoFocus rows={Math.max(2, Math.ceil(texto.length / 95))} value={texto} onChange={(e) => setTexto(e.target.value)} aria-label="Texto do item" />
          <div className="linha" style={{ gap: 6 }}>
            <button type="button" className="btn p peq" disabled={ocupado} onClick={() => ir("editar")}>Salvar o texto</button>
            <button type="button" className="btn s peq" onClick={() => { setTexto(i.texto); setAberta(null); }}>Desistir</button>
          </div>
        </div>
      )}
      {minha?.acao === "cancelar" && (
        <div className="linha mt" style={{ gap: 6, flexWrap: "wrap" }}>
          <input type="text" autoFocus value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Motivo do cancelamento (obrigatório)" style={{ flex: 1, minWidth: 220 }} />
          <button type="button" className="btn p peq" disabled={ocupado} onClick={() => ir("cancelar")}>Confirmar o cancelamento</button>
        </div>
      )}
      {minha?.acao === "reagendar" && (
        <div className="linha mt" style={{ gap: 6, flexWrap: "wrap", alignItems: "center" }}>
          <label className="mudo">Nova data</label>
          <input type="date" value={prazo} min={hoje()} onChange={(e) => setPrazo(e.target.value)} />
          <input type="text" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Por quê (opcional)" style={{ flex: 1, minWidth: 180 }} />
          <button type="button" className="btn p peq" disabled={ocupado} onClick={() => ir("reagendar")}>Confirmar a nova data</button>
        </div>
      )}
      {erro && <p className="aviso" style={{ color: "var(--red)", margin: "6px 0 0" }}>{erro}</p>}
    </div>
  );
}

/** portalId: só os itens daquela loja (dentro da Leitura dela); sem portalId, o consolidado de todas. */
export function AjustesDaSemana({ portalId }: { portalId?: string }) {
  const [lojaEscolhida, setLoja] = useState("");
  const loja = portalId ?? lojaEscolhida;
  const [quem, setQuem] = useState("");
  const [aba, setAba] = useState<"abertos" | "historico">("abertos");
  const [aberta, setAberta] = useState<Aberta>(null);
  const { dados, recarregar } = useDados(() => buscarItens(portalId), [portalId ?? ""]);
  if (!dados) return <Carregando />;
  const filtro = (i: Item) => (!loja || i.portal_id === loja) && (!quem || i.quem === quem);
  const abertos = dados.abertos.filter(filtro);
  const historico = dados.historico.filter(filtro);
  const vencidos = abertos.filter((i) => i.prazo && i.prazo < hoje()).length;
  const porLoja = new Map<string, number>();
  dados.abertos.filter((i) => !quem || i.quem === quem).forEach((i) => porLoja.set(i.portal_id, (porLoja.get(i.portal_id) ?? 0) + 1));

  return (
    <div className="ajustar" id="ajustes-da-semana">
      <div className="card mb">
        <h3 style={{ margin: "0 0 4px" }}>Ajustes da sua semana</h3>
        <p className="ajuda" style={{ margin: "0 0 10px" }}>Só a equipe vê. Status tem que ser verdade: Feito só com a entrega real. Para tirar um item sem ele ter sido feito, use Cancelar (com o motivo), Reagendar ou Excluir. O que mudar aqui muda na hora em todas as telas do item, inclusive no portal da loja.</p>
        <div className="linha" style={{ gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          {!portalId && <select value={loja} onChange={(e) => setLoja(e.target.value)} aria-label="Loja">
            <option value="">Todas as lojas (consolidado) · {dados.abertos.length} em aberto</option>
            {dados.lojas.filter((l) => porLoja.has(l.id) || l.id === loja).map((l) => <option key={l.id} value={l.id}>{exibirLoja(l.loja)} · {porLoja.get(l.id) ?? 0}</option>)}
          </select>}
          <div className="chips">
            {[["", "Todos"], ["loja", "Loja"], ["claudia", "Claudia"], ["camilla", "Camilla"], ["sistema", "Hub"]].map(([v, r]) => (
              <button key={v} type="button" className={`chip${quem === v ? " escolhido" : ""}`} aria-pressed={quem === v} onClick={() => setQuem(v)}>{r}</button>
            ))}
          </div>
        </div>
        <div className="linha mt" style={{ gap: 8 }}>
          <button type="button" className={`btn ${aba === "abertos" ? "p" : "s"} peq`} onClick={() => setAba("abertos")}>Itens para ajustar · {abertos.length}</button>
          <button type="button" className={`btn ${aba === "historico" ? "p" : "s"} peq`} onClick={() => setAba("historico")}>Histórico e correções · {historico.length}</button>
          {aba === "abertos" && vencidos > 0 && <span className="selo erro">{vencidos} vencido{vencidos === 1 ? "" : "s"}</span>}
        </div>
      </div>

      {aba === "abertos" ? (
        !abertos.length ? <div className="card mudo">Nenhum item em aberto com esse filtro.</div> : (
          <div style={{ display: "grid", gap: 10 }} id="itens-abertos">
            {abertos.map((i) => {
              const venc = !!i.prazo && i.prazo < hoje();
              return (
                <div key={i.id} className="card card-borda ajustar-item" data-item={i.id} style={{ ["--c" as string]: venc ? "var(--red)" : "var(--acento)" }}>
                  <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
                    <small className="mudo">{exibirLoja(i.loja)}</small>
                    <span className={`selo ${venc ? "erro" : CLASSE_STATUS[i.status]}`}>{venc ? "Vencido" : NOME_STATUS[i.status]}</span>
                  </div>
                  <b style={{ display: "block", margin: "4px 0" }}>{i.texto}</b>
                  <div className="ajustar-campos">
                    <span><small className="mudo">De quem</small> {nomeQuem(i.quem)}</span>
                    <span><small className="mudo">Prazo</small> {i.prazo ? dataCurta(i.prazo) : "sem prazo"}</span>
                    <span><small className="mudo">Próximo passo</small> {proximoPasso(i)}{i.link ? <> · <Link className="link-loja" href={i.link}>abrir</Link></> : null}</span>
                  </div>
                  <Saidas i={i} aberta={aberta} setAberta={setAberta} feito={recarregar} />
                </div>
              );
            })}
          </div>
        )
      ) : (
        !historico.length ? <div className="card mudo">Nada no histórico com esse filtro.</div> : (
          <div style={{ display: "grid", gap: 10 }} id="itens-historico">
            {historico.map((i) => {
              const tempo = linhaDoTempo(i);
              const corrigido = tempo.some((t) => t.correcao);
              return (
                <div key={i.id} className="card card-borda ajustar-item" data-item={i.id} style={{ ["--c" as string]: corrigido ? "var(--acento)" : "var(--line)" }}>
                  <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
                    <small className="mudo">{exibirLoja(i.loja)} · {nomeQuem(i.quem)}{i.prazo ? ` · prazo ${dataCurta(i.prazo)}` : ""}</small>
                    <span className="linha" style={{ gap: 6 }}>
                      {corrigido && <span className="selo alerta">Corrigido</span>}
                      <span className={`selo ${CLASSE_STATUS[i.status] ?? "espera"}`}>{NOME_STATUS[i.status] ?? i.status}</span>
                    </span>
                  </div>
                  <b style={{ display: "block", margin: "4px 0" }}>{i.texto}</b>
                  <ol className="ajustar-tempo">
                    {tempo.map((t, k) => <li key={k} className={t.correcao ? "correcao" : undefined}><small className="mudo">{dataCurta(t.em.slice(0, 10))}</small> {t.texto}</li>)}
                  </ol>
                  {i.status !== "excluido" && <div className="mt"><Saidas i={i} aberta={aberta} setAberta={setAberta} feito={recarregar} /></div>}
                </div>
              );
            })}
          </div>
        )
      )}
    </div>
  );
}
