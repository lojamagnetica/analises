"use client";

import { Renovacao } from "@/components/Renovacao";
import { Titulo } from "@/components/Titulo";
import { Carregando, useDados, useHub, usePortal } from "@/lib/hub";
import { dia } from "@/lib/formato";
import { useState } from "react";
import { abrirContratoAssinado, aceitarContrato, buscarMeuContrato, buscarParaAceite, pertoDoFim, registroDoAceite, tempoDoContrato, type ContratoAceite, type MeuContrato } from "@/lib/contrato";
import { baixarPdf } from "@/lib/contratos";
import { dataHora } from "@/lib/formato";

const SELO: Record<string, string> = { Ativo: "andamento", Renovado: "feito", Encerrado: "espera" };

function Situacao({ c }: { c: MeuContrato }) {
  const t = tempoDoContrato(c);
  if (c.status !== "Ativo") return <span className={`selo ${SELO[c.status] ?? "espera"}`}>{c.status}</span>;
  if (t && !t.comecou) return <span className="selo espera">Começa em {dia(c.inicio)}</span>;
  if (t?.acabou) return <span className="selo alerta">Terminou em {dia(c.fim)}</span>;
  return <span className="selo andamento">Ativo</span>;
}

/** Aceite no Hub: a cliente lê o contrato inteiro, marca que leu e concorda, escreve o nome completo e aceita. */
function AceiteDoContrato({ c, equipe, aoAceitar }: { c: ContratoAceite; equipe: boolean; aoAceitar: () => void }) {
  const [leu, setLeu] = useState(false);
  const [nome, setNome] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const aceitar = async () => {
    setErro("");
    if (!leu) return setErro("Marque que você leu e concorda com o contrato.");
    if (nome.trim().split(/\s+/).length < 2) return setErro("Escreva o seu nome completo.");
    setEnviando(true);
    try { await aceitarContrato(c.id, nome.trim()); aoAceitar(); } catch (e) { setErro((e as Error).message); } finally { setEnviando(false); }
  };
  return (
    <div className="card card-borda mb" style={{ ["--c" as string]: "var(--orange)", maxWidth: 760 }}>
      <h2 style={{ marginTop: 0 }}>Seu contrato para aceitar</h2>
      <p className="mudo" style={{ marginTop: 0 }}>Leia com calma. Ao aceitar aqui, o seu contrato fica assinado: não precisa imprimir nem assinar em outro lugar.</p>
      <div style={{ whiteSpace: "pre-wrap", maxHeight: 420, overflowY: "auto", border: "1px solid var(--line)", borderRadius: 10, padding: 14, fontSize: "var(--fs-texto-p)", lineHeight: 1.55 }}>{c.texto}</div>
      <div className="linha mt" style={{ gap: 8 }}>
        <button type="button" className="btn s peq" onClick={() => baixarPdf("Contrato Loja Magnética", c.texto).catch(() => {})}>Baixar em PDF para ler</button>
      </div>
      {equipe ? (
        <p className="aviso mt" style={{ marginBottom: 0 }}>Só a própria cliente consegue aceitar, com o acesso dela.</p>
      ) : (
        <>
          <label className="linha mt" style={{ gap: 8, alignItems: "flex-start", cursor: "pointer" }}>
            <input type="checkbox" checked={leu} onChange={(e) => setLeu(e.target.checked)} style={{ marginTop: 4 }} />
            <span>Li o contrato inteiro e concordo com todas as cláusulas.</span>
          </label>
          <label className="rotulo">Seu nome completo</label>
          <input type="text" value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="name" style={{ width: "100%", maxWidth: 420 }} />
          {erro && <div className="aviso mt">{erro}</div>}
          <button type="button" className="btn p mt" disabled={enviando} onClick={aceitar}>{enviando ? "Registrando…" : "Aceitar o contrato"}</button>
          <p className="ajuda" style={{ marginBottom: 0 }}>O Hub guarda o seu nome, a sua conta, a data, a hora e o código do texto aceito. É um aceite eletrônico com validade jurídica.</p>
        </>
      )}
    </div>
  );
}

export default function Contrato() {
  const { portal } = usePortal();
  const consultoria = portal.tipo === "Consultoria";
  const { equipe } = useHub();
  const { dados, recarregar } = useDados(async () => {
    const [m, aceite] = await Promise.all([buscarMeuContrato(portal.id).catch(() => ({ atual: null, anteriores: [], pedida: false })), buscarParaAceite(portal.id)]);
    return { ...m, aceite };
  }, [portal.id]);
  if (!dados) return <Carregando />;
  const { atual, anteriores, pedida, aceite } = dados;
  const esperando = aceite.find((x) => x.status === "Enviado" && !x.aceite_em);
  const aceitos = aceite.filter((x) => x.aceite_em);
  const t = atual ? tempoDoContrato(atual) : null;

  return (
    <>
      <Titulo titulo="Contrato e renovação" sub={`O tempo da sua ${consultoria ? "consultoria" : "mentoria"} com a Loja Magnética.`} />

      {esperando && <AceiteDoContrato c={esperando} equipe={equipe} aoAceitar={recarregar} />}
      {aceitos.length > 0 && (
        <div className="card mb" style={{ maxWidth: 760 }}>
          <h3 style={{ marginTop: 0 }}>Contrato aceito no Hub</h3>
          {aceitos.map((x) => (
            <div key={x.id} className="linha entre" style={{ gap: 8, padding: "8px 0", borderTop: "1px solid var(--line)", flexWrap: "wrap" }}>
              <span><span className="selo feito">Aceito</span> em {dataHora(x.aceite_em!)} por {x.aceite_nome}</span>
              <button type="button" className="btn s peq" onClick={() => baixarPdf("Contrato Loja Magnética (aceito)", x.texto, registroDoAceite(x)).catch(() => {})}>Baixar o contrato aceito</button>
            </div>
          ))}
        </div>
      )}

      {!atual ? (
        <div className="card" style={{ maxWidth: 640 }}>
          <h3 style={{ marginTop: 0 }}>Ainda não há um contrato ativo aqui</h3>
          <p className="mudo" style={{ margin: 0 }}>Assim que a equipe cadastrar o seu contrato, você vê aqui o plano, o início, o fim e quanto falta. Alguma dúvida? Fale com a Camilla.</p>
        </div>
      ) : (
        <div className="card card-borda" style={{ ["--c" as string]: "var(--red)", maxWidth: 760 }}>
          <div className="linha entre">
            <div><small className="mudo">Seu plano</small><h2 style={{ margin: "2px 0 0" }}>{atual.plano}</h2></div>
            <Situacao c={atual} />
          </div>
          <div className="grade g3 mt">
            <div className="kpi"><small>Começou em</small><b style={{ fontSize: "var(--fs-numero-p)" }}>{dia(atual.inicio)}</b></div>
            <div className="kpi"><small>Termina em</small><b style={{ fontSize: "var(--fs-numero-p)" }}>{dia(atual.fim)}</b></div>
            <div className="kpi"><small>Faltam</small><b style={{ fontSize: "var(--fs-numero-p)" }}>{t ? `${t.faltam} dia${t.faltam === 1 ? "" : "s"}` : "—"}</b></div>
          </div>
          {atual.arquivo && <div className="mt"><button className="btn p peq" type="button" onClick={() => abrirContratoAssinado(atual.arquivo!)}>Abrir meu contrato assinado</button></div>}
          {t && (
            <div className="mt">
              <div className="linha entre" style={{ fontSize: "var(--fs-texto-p)", marginBottom: 6 }}>
                <b>Mês {t.mes} de {t.total}</b>
                <span className="mudo">{t.acabou ? "terminou" : `faltam ${t.faltam} dia${t.faltam === 1 ? "" : "s"}`}</span>
              </div>
              <div className="barra" role="progressbar" aria-valuenow={t.pct} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${t.pct}%` }} /></div>
            </div>
          )}
        </div>
      )}

      {atual && t && pertoDoFim(atual) && <div style={{ maxWidth: 760 }}><Renovacao portalId={portal.id} faltam={t.faltam} consultoria={consultoria} pedida={pedida} /></div>}

      {anteriores.length > 0 && (
        <>
          <div className="secao">Contratos anteriores</div>
          <div className="card tabela-wrap" style={{ maxWidth: 760 }}>
            <table className="tabela">
              <thead><tr><th>Plano</th><th>Início</th><th>Fim</th><th>Situação</th><th>Contrato</th></tr></thead>
              <tbody>
                {anteriores.map((c) => (
                  <tr key={c.id}><td><b>{c.plano}</b></td><td>{dia(c.inicio)}</td><td>{dia(c.fim)}</td><td><Situacao c={c} /></td><td>{c.arquivo ? <button className="btn s peq" type="button" onClick={() => abrirContratoAssinado(c.arquivo!)}>Abrir</button> : "—"}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
