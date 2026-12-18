"use client";

import { useState } from "react";
import type { ClienteChamar, CotaChamar, MensagemDoDia } from "@/lib/vez";

/** No link pessoal, todo dia: o pós-venda das clientes que compraram (fica até 5 dias, até ela marcar) e as 10 clientes de resgate da semana, cada lista num card. */
export function ClientesParaChamar({ lista, marcar, cota, transmissao }: { lista: ClienteChamar[]; marcar: (id: string, feito: boolean) => void; cota?: CotaChamar | null; transmissao?: MensagemDoDia[] }) {
  const pos = lista.filter((c) => c.tipo === "pos_venda");
  const aniversario = lista.filter((c) => c.tipo === "aniversario");
  const resgate = lista.filter((c) => c.tipo !== "pos_venda" && c.tipo !== "aniversario");
  // A cota se refaz a cada "Chamei": o que ela já chamou hoje sai do que falta.
  const feitasHoje = resgate.filter((c) => c.feito).length;
  const faltamAgora = resgate.filter((c) => !c.feito).length;
  const metaHoje = cota ? Math.max(cota.hoje, 0) : 0;
  return (
    <>
      {(transmissao ?? []).map((m, i) => <MensagemDaCampanha key={i} m={m} />)}
      <ListaChamar titulo="Pós-venda" ajuda="Clientes que compraram com você. Mande hoje, sem oferecer nada: é para ela responder e salvar o seu número. Fica aqui até você marcar." lista={pos} marcar={marcar} />
      <ListaChamar titulo="Aniversário" ajuda="Clientes suas que fazem aniversário. Mande os parabéns hoje, com a mensagem da loja." lista={aniversario} marcar={marcar} />
      <ListaChamar titulo="Clientes para chamar"
        ajuda={cota
          ? `Hoje: chame ${metaHoje} (${Math.min(feitasHoje, metaHoje)} de ${metaHoje} feitas). Faltam ${faltamAgora} até ${cota.ate.slice(8, 10)}/${cota.ate.slice(5, 7)}. A mensagem já está pronta.`
          : "Clientes suas que não voltam há mais de 60 dias, da estratégia da semana. A mensagem já está pronta."}
        lista={resgate} marcar={marcar} hoje={cota ? metaHoje : 0} />
    </>
  );
}

/** A mensagem da lista de transmissão do post de hoje (campanha), pronta para copiar. */
function MensagemDaCampanha({ m }: { m: MensagemDoDia }) {
  const [copiada, setCopiada] = useState(false);
  const [texto, setTexto] = useState(m.mensagem);
  const [editando, setEditando] = useState(false);
  const copiar = async () => { try { await navigator.clipboard.writeText(texto); setCopiada(true); setTimeout(() => setCopiada(false), 1500); } catch { /* ela seleciona o texto */ } };
  return (
    <div className="card mb">
      <b className="titulo-serif" style={{ fontSize: "var(--fs-secao)" }}>Mensagem de hoje para a sua lista de transmissão</b>
      {m.tema && <div className="mudo" style={{ fontSize: "var(--fs-apoio)" }}>{m.tema}{m.hora ? ` · depois do post das ${m.hora}` : ""}</div>}
      {editando
        ? <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={6} style={{ width: "100%", marginTop: 8, fontSize: "var(--fs-campo)", fontFamily: "inherit" }} />
        : <div style={{ background: "var(--soft)", borderRadius: 12, padding: "10px 12px", fontSize: "var(--fs-texto-p)", marginTop: 8, whiteSpace: "pre-wrap" }}>{texto}</div>}
      <div className="linha mt" style={{ gap: 8, flexWrap: "wrap" }}>
        <button type="button" className="btn p peq" onClick={copiar}>{copiada ? "Copiada ✓" : "Copiar a mensagem"}</button>
        <button type="button" className="btn s peq" onClick={() => setEditando(!editando)}>{editando ? "Pronto" : "Personalizar"}</button>
      </div>
    </div>
  );
}

function ListaChamar({ titulo, ajuda, lista, marcar, hoje = 0 }: { titulo: string; ajuda: string; lista: ClienteChamar[]; marcar: (id: string, feito: boolean) => void; hoje?: number }) {
  const [copiada, setCopiada] = useState("");
  const [todas, setTodas] = useState(false);
  // A vendedora pode personalizar a mensagem de cada cliente antes de mandar (guardada só neste celular).
  const [editadas, setEditadas] = useState<Record<string, string>>(() => {
    try { return JSON.parse(localStorage.getItem("vez-msg-editadas") ?? "{}") as Record<string, string>; } catch { return {}; }
  });
  const [editando, setEditando] = useState("");
  const msg = (c: ClienteChamar) => editadas[c.id] ?? c.mensagem;
  const editar = (id: string, t: string) => {
    const n = { ...editadas, [id]: t };
    setEditadas(n);
    try { localStorage.setItem("vez-msg-editadas", JSON.stringify(n)); } catch { /* sem armazenamento */ }
  };
  if (lista.length === 0) return null;
  const feitas = lista.filter((c) => c.feito).length;
  const copiar = async (c: ClienteChamar) => {
    try { await navigator.clipboard.writeText(msg(c)); setCopiada(c.id); setTimeout(() => setCopiada(""), 1500); } catch { /* sem permissão: ela seleciona o texto */ }
  };
  return (
    <div className="card mb">
      <div className="linha entre" style={{ alignItems: "baseline" }}>
        <b className="titulo-serif">{titulo}</b>
        <small className="mudo">{feitas} de {lista.length} chamadas</small>
      </div>
      <div style={{ height: 8, borderRadius: 6, background: "var(--line)", margin: "8px 0 4px", overflow: "hidden" }}>
        <div style={{ width: `${(feitas / lista.length) * 100}%`, height: "100%", background: "var(--red)", transition: "width .4s" }} />
      </div>
      <p className="ajuda" style={{ margin: "0 0 4px" }}>{ajuda}</p>
      {/* Com cota do dia: só as de hoje (as já chamadas hoje e as próximas até a cota); o resto em "ver todas". */}
      {(hoje > 0 && !todas ? [...lista.filter((c) => c.feito), ...lista.filter((c) => !c.feito).slice(0, Math.max(0, hoje - lista.filter((c) => c.feito).length))] : lista).map((c) => {
        // wa.me pede o código do país: número do Brasil sem o 55 ganha o 55 na frente.
        const dig = (c.whatsapp ?? "").replace(/\D/g, "").replace(/^0+/, "");
        const num = dig.length === 10 || dig.length === 11 ? `55${dig}` : dig;
        const zap = num.length >= 12 ? `https://wa.me/${num}?text=${encodeURIComponent(msg(c))}` : "";
        return (
          <div key={c.id} style={{ borderTop: "1px solid var(--line)", marginTop: 12, paddingTop: 12, opacity: c.feito ? 0.55 : 1 }}>
            <b style={{ fontSize: "var(--fs-cartao)" }}>{c.nome}</b>
            {c.resumo && <div className="mudo" style={{ fontSize: "var(--fs-apoio)" }}>{c.resumo}</div>}
            {c.comprou && <p style={{ margin: "6px 0", fontSize: "var(--fs-texto-p)" }}><b>Levou:</b> {c.comprou}</p>}
            {!c.feito && (
              <>
                {editando === c.id
                  ? <textarea value={msg(c)} onChange={(e) => editar(c.id, e.target.value)} rows={5} style={{ width: "100%", marginTop: 6, fontSize: "var(--fs-campo)", fontFamily: "inherit" }} />
                  : <div style={{ background: "var(--soft)", borderRadius: 12, padding: "10px 12px", fontSize: "var(--fs-texto-p)", marginTop: 6, whiteSpace: "pre-wrap" }}>{msg(c)}</div>}
                <button type="button" className="link-loja" style={{ fontSize: "var(--fs-apoio)", marginTop: 4 }} onClick={() => setEditando(editando === c.id ? "" : c.id)}>{editando === c.id ? "Pronto" : "Personalizar a mensagem"}</button>
                {!c.whatsapp && <p className="ajuda" style={{ margin: "6px 0 0" }}>Sem número na ficha. Procure o nome no seu WhatsApp e salve o contato.</p>}
              </>
            )}
            <div className="linha" style={{ gap: 8, flexWrap: "wrap", marginTop: 10 }}>
              {!c.feito && zap && <a className="btn p peq" style={{ flex: "1 1 120px", textAlign: "center" }} href={zap} target="_blank" rel="noreferrer">Abrir o WhatsApp</a>}
              {!c.feito && <button type="button" className="btn s peq" style={{ flex: "1 1 120px" }} onClick={() => copiar(c)}>{copiada === c.id ? "Copiada ✓" : "Copiar mensagem"}</button>}
              <button type="button" className={`btn ${c.feito ? "s" : "p"} peq`} style={{ flex: "1 1 120px" }} onClick={() => marcar(c.id, !c.feito)}>{c.feito ? "Chamada ✓ (desfazer)" : "Chamei"}</button>
            </div>
          </div>
        );
      })}
      {hoje > 0 && lista.length > hoje && (
        <button type="button" className="btn s peq mt" onClick={() => setTodas(!todas)}>{todas ? "Mostrar só as de hoje" : `Ver todas (${lista.filter((c) => !c.feito).length} para chamar)`}</button>
      )}
    </div>
  );
}
