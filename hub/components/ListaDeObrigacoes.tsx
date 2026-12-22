"use client";

// Lista de obrigações da loja: a mesma lista em dois espelhos.
// modo "fazer" (acesso Envios e caixa): o que mandar e quando, com o link de cada item.
// modo "status" (dona): o que já foi feito (quando e por quem), o que está pendente e o que atrasou; e ela escolhe o dia e quem envia.
import Link from "next/link";
import { useState } from "react";
import { useDados } from "@/lib/hub";
import { dia } from "@/lib/formato";
import { diaDaSemana, nomeMes } from "@/lib/caixa";
import { buscarObrigacoes } from "@/lib/obrigacoes";
import { portaDoRelatorio } from "@/lib/mapa-final";
import { resumo, type Obrigacao } from "@/lib/obrigacoes-calculo";
import { FRENTES, NOME_DIA, salvarAgendaFonte, type Frente } from "@/lib/fontes";

const NOME_ESTADO = { feito: "Feito", pendente: "Pendente", atrasado: "Atrasado", hoje: "Vence hoje" } as const;
const SELO = { feito: "feito", pendente: "espera", atrasado: "erro", hoje: "alerta" } as const;
const hora = (iso: string) => new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Recife", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

function Item({ o, modo }: { o: Obrigacao; modo: "fazer" | "status" }) {
  // Acesso Envios e caixa ("fazer"): o relatório sobe na própria página; loja completa: na área dona do dado (mapa final).
  const link = o.frequencia === "diario" ? `/gestao/caixa?dia=${o.dia}` : modo === "fazer" ? "#relatorios" : portaDoRelatorio(o.slot);
  return (
    <div className="linha entre" style={{ gap: 8, flexWrap: "wrap", padding: "8px 0", borderTop: "1px solid var(--line)" }}>
      <div style={{ minWidth: 0, flex: "1 1 220px" }}>
        <b>{o.frequencia === "diario" ? `Caixa de ${diaDaSemana(o.prazo)}, ${dia(o.prazo)}` : o.titulo}</b>
        <div className="ajuda" style={{ margin: 0 }}>
          {o.frequencia !== "diario" && <>Vence {o.frequencia === "semanal" ? `${diaDaSemana(o.prazo)}, ${dia(o.prazo)}` : `dia 5`} · </>}
          {o.estado === "feito" && o.feitoEm ? `Feito em ${hora(o.feitoEm)}${o.feitoPor ? ` por ${o.feitoPor}` : ""}` : `Quem envia: ${o.quem === "operador" ? "o ADM (Envios e caixa)" : "a dona"}`}
          {o.detalhe && <> · <span style={{ color: "var(--orange)" }}>{o.detalhe}</span></>}
        </div>
      </div>
      <div className="linha" style={{ gap: 8, alignItems: "center" }}>
        <span className={`selo ${o.detalhe ? "alerta" : SELO[o.estado]}`}>{o.detalhe ? "Incompleto" : NOME_ESTADO[o.estado]}</span>
        {modo === "fazer" && (o.estado !== "feito" || o.detalhe) && (
          o.frequencia === "diario" ? <Link className="btn p peq" href={link}>{o.detalhe ? "Completar" : "Lançar"}</Link> : <a className="btn p peq" href={link}>Enviar</a>
        )}
      </div>
    </div>
  );
}

/** A dona escolhe, por frente, o dia da semana em que o relatório vence e quem envia. */
function Agenda({ portalId, fontes, aoMudar }: { portalId: string; fontes: Awaited<ReturnType<typeof buscarObrigacoes>>["fontes"]; aoMudar: () => void }) {
  const [erro, setErro] = useState("");
  const frentes: Frente[] = ["vendas", "produtos", "estoque", "crediario", "clientes"];
  const salvar = async (f: Frente, d: number | null, q: "dono" | "operador" | null) => {
    setErro("");
    try { await salvarAgendaFonte(portalId, f, d, q); aoMudar(); } catch (e) { setErro((e as Error).message); }
  };
  return (
    <details className="mt">
      <summary className="link-loja">Ajustar o dia e quem envia</summary>
      <div className="tabela-wrap mt">
        <table className="tabela">
          <thead><tr><th>Frente</th><th>Dia da semana</th><th>Quem envia</th></tr></thead>
          <tbody>
            {frentes.map((f) => {
              const x = fontes?.[f];
              const d = x?.dia_semana ?? 6;
              const q = x?.quem_envia ?? null;
              return (
                <tr key={f}>
                  <td>{FRENTES.find((y) => y.id === f)?.nome ?? f}</td>
                  <td>
                    <select aria-label={`Dia de ${f}`} value={d} onChange={(e) => salvar(f, Number(e.target.value), q)}>
                      {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{NOME_DIA[n]}</option>)}
                    </select>
                  </td>
                  <td>
                    <select aria-label={`Quem envia ${f}`} value={q ?? ""} onChange={(e) => salvar(f, d, (e.target.value || null) as "dono" | "operador" | null)}>
                      <option value="">Padrão (o ADM, se a loja tiver)</option>
                      <option value="operador">O ADM (Envios e caixa)</option>
                      <option value="dono">A dona</option>
                    </select>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="ajuda">O lembrete vai para quem envia. A dona recebe o status da semana.</p>
      {erro && <div className="aviso mt" role="alert">{erro}</div>}
    </details>
  );
}

export function ListaDeObrigacoes({ portalId, loja, modo }: { portalId: string; loja: string; modo: "fazer" | "status" }) {
  const { dados, recarregar } = useDados(() => buscarObrigacoes(portalId, loja, modo === "fazer"), [portalId, loja, modo]);
  if (!dados) return <div className="card mt" id="obrigacoes"><p className="ajuda" style={{ margin: 0 }}>Carregando a lista de obrigações…</p></div>;
  const r = resumo(dados.lista);
  const grupos: { titulo: string; itens: Obrigacao[] }[] = [
    { titulo: "Todo dia: o caixa", itens: dados.lista.filter((o) => o.frequencia === "diario") },
    { titulo: "Da semana", itens: dados.lista.filter((o) => o.frequencia === "semanal") },
    { titulo: `Do mês que fechou · ${nomeMes(dados.mesFechado)}`, itens: dados.lista.filter((o) => o.frequencia === "mensal") },
  ];
  const tudo = r.atrasados + r.hoje + r.pendentes === 0;
  return (
    <div className="card mt" id="obrigacoes">
      <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
        <h3 style={{ margin: 0 }}>{modo === "fazer" ? "Sua lista da semana" : "O que falta mandar: status"}</h3>
        <span className={`selo ${r.atrasados ? "erro" : tudo ? "feito" : "alerta"}`}>
          {r.atrasados ? `${r.atrasados} atrasado${r.atrasados > 1 ? "s" : ""}` : tudo ? "Tudo em dia" : `${r.hoje + r.pendentes} a fazer`}
        </span>
      </div>
      <p className="ajuda" style={{ margin: "4px 0 0" }}>
        {modo === "fazer" ? "O que a loja manda, com o dia de cada item. Quando você envia, o item fica feito, com a hora e o seu nome."
          : "O que a loja tem de mandar e o que já foi feito, quando e por quem."}
      </p>
      {grupos.filter((g) => g.itens.length).map((g) => (
        <div key={g.titulo} className="mt">
          <div className="secao" style={{ margin: "12px 0 4px" }}>{g.titulo}</div>
          {g.itens.map((o) => <Item key={o.chave} o={o} modo={modo} />)}
        </div>
      ))}
      {modo === "status" && <Agenda portalId={portalId} fontes={dados.fontes} aoMudar={recarregar} />}
    </div>
  );
}

