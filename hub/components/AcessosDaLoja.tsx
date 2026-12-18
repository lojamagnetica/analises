"use client";

// Acessos da loja para a CS (e a Camilla): quem entra, com que tipo de acesso, nova senha, link fixo da vendedora,
// criar acesso novo e o registro de quem fez cada coisa. Confirmações na própria tela, nunca na janela do navegador.
import { useState } from "react";
import { Copiar } from "@/components/Copiar";
import { Icone } from "@/components/Icone";
import { useDados, useEquipe } from "@/lib/hub";
import { haQuanto, dataHora } from "@/lib/formato";
import {
  criarAcesso, linkDaVendedora, mudarTipo, novaSenha, pessoasDaLoja, registrosDaLoja, semEmail, tipoDe, TIPOS_ACESSO,
  type PessoaAcesso, type Resultado, type TipoAcesso,
} from "@/lib/acessos-cs";

export function AcessosDaLoja({ portalId, loja, aoMudar }: { portalId: string; loja: string; aoMudar?: (texto: string) => void }) {
  const { nome } = useEquipe();
  const por = (nome ?? "").split(" ")[0] || "Equipe";
  const { dados, recarregar } = useDados(async () => {
    const [pessoas, registros] = await Promise.all([pessoasDaLoja(portalId), registrosDaLoja(portalId)]);
    return { pessoas, registros };
  }, [portalId]);
  const [res, setRes] = useState<Resultado | null>(null);
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState("");
  const [trocar, setTrocar] = useState<string | null>(null);
  const [novo, setNovo] = useState<{ nome: string; email: string; tipo: TipoAcesso }>({ nome: "", email: "", tipo: "vendedora" });

  const fazer = async (chave: string, fn: () => Promise<Resultado | void>, nota: string) => {
    setErro(""); setOcupado(chave);
    try {
      const r = await fn();
      if (r) setRes(r);
      aoMudar?.(nota);
      recarregar();
    } catch (e) { setErro((e as Error).message); }
    finally { setOcupado(""); }
  };

  if (!dados) return <p className="mudo">Carregando os acessos…</p>;
  return (
    <div className="acessos-loja">
      <div className="linha entre" style={{ gap: 8 }}>
        <b className="titulo-serif" style={{ fontSize: "var(--fs-secao)" }}>Acessos da loja</b>
        <small className="mudo">{dados.pessoas.length} {dados.pessoas.length === 1 ? "pessoa" : "pessoas"}</small>
      </div>
      {erro && <div className="aviso mt" style={{ color: "var(--red)" }}>{erro}</div>}
      {res && (
        <div className="aviso ok mt">
          <b>{res.linkFixo ? `Link fixo de ${res.pessoa.nome}` : `Acesso de ${res.pessoa.nome}`}</b>
          <div style={{ whiteSpace: "pre-wrap", fontSize: "var(--fs-texto-p)", margin: "6px 0" }}>{res.mensagem}</div>
          <div className="linha" style={{ gap: 8 }}><Copiar texto={res.mensagem} rotulo="Copiar a mensagem" /><button type="button" className="btn s peq" onClick={() => setRes(null)}>Fechar</button></div>
        </div>
      )}

      {!dados.pessoas.length && <p className="mudo">Ninguém da loja tem acesso ainda. Crie abaixo.</p>}
      {dados.pessoas.map((p: PessoaAcesso) => {
        const tipo = tipoDe(p);
        return (
          <div key={p.id} className="acesso-pessoa">
            <div style={{ minWidth: 0 }}>
              <b>{p.nome || "Sem nome"}</b> <span className="selo andamento">{TIPOS_ACESSO.find((t) => t.id === tipo)?.nome}</span>
              <div className="mudo" style={{ fontSize: "var(--fs-apoio)" }}>{semEmail(p.email) ? "entra pelo link fixo" : p.email} · {p.ultimo_acesso ? `último acesso ${haQuanto(p.ultimo_acesso)}` : "nunca entrou"}</div>
            </div>
            <div className="linha" style={{ gap: 6, flexWrap: "wrap", justifyContent: "flex-end" }}>
              <select aria-label={`Tipo de acesso de ${p.nome ?? "pessoa"}`} value={tipo} disabled={!!ocupado}
                onChange={(e) => fazer(`tipo-${p.id}`, () => mudarTipo(portalId, p, e.target.value as TipoAcesso, por), `Tipo de acesso de ${p.nome} mudado para ${TIPOS_ACESSO.find((t) => t.id === e.target.value)?.nome}.`)}>
                {TIPOS_ACESSO.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
              </select>
              {!semEmail(p.email) && <button type="button" className="btn s peq" disabled={!!ocupado} onClick={() => fazer(`senha-${p.id}`, () => novaSenha(portalId, loja, p, por), `Nova senha gerada para ${p.nome}.`)}>{ocupado === `senha-${p.id}` ? "Gerando…" : "Nova senha"}</button>}
              {(tipo === "vendedora" || tipo === "gerente") && (trocar === p.id ? (
                <span className="linha" style={{ gap: 6 }}>
                  <small>O link antigo deixa de valer.</small>
                  <button type="button" className="btn p peq" onClick={() => { setTrocar(null); fazer(`fixo-${p.id}`, () => linkDaVendedora(portalId, loja, p, true, por), `Link fixo de ${p.nome} trocado.`); }}>Sim, trocar</button>
                  <button type="button" className="btn s peq" onClick={() => setTrocar(null)}>Cancelar</button>
                </span>
              ) : <>
                <button type="button" className="btn s peq" disabled={!!ocupado} onClick={() => fazer(`fixo-${p.id}`, () => linkDaVendedora(portalId, loja, p, false, por), `Link fixo de ${p.nome} copiado.`)}>Link fixo</button>
                <button type="button" className="btn s peq" disabled={!!ocupado} onClick={() => setTrocar(p.id)}>Trocar link</button>
              </>)}
            </div>
          </div>
        );
      })}

      <form className="acesso-novo" onSubmit={(e) => { e.preventDefault(); fazer("novo", async () => { const r = await criarAcesso(portalId, loja, novo, por); setNovo({ nome: "", email: "", tipo: novo.tipo }); return r; }, `Acesso criado para ${novo.nome} (${TIPOS_ACESSO.find((t) => t.id === novo.tipo)?.nome}).`); }}>
        <b style={{ display: "block", marginBottom: 6 }}>Criar acesso</b>
        <div className="grade g3" style={{ gap: 8 }}>
          <label className="campo-mini">Nome<input type="text" value={novo.nome} onChange={(e) => setNovo({ ...novo, nome: e.target.value })} required /></label>
          <label className="campo-mini">Tipo
            <select value={novo.tipo} onChange={(e) => setNovo({ ...novo, tipo: e.target.value as TipoAcesso })}>
              {TIPOS_ACESSO.map((t) => <option key={t.id} value={t.id}>{t.nome} · {t.ajuda}</option>)}
            </select>
          </label>
          <label className="campo-mini">E-mail{novo.tipo === "vendedora" ? " (não precisa)" : ""}<input type="email" value={novo.email} onChange={(e) => setNovo({ ...novo, email: e.target.value })} required={novo.tipo !== "vendedora"} /></label>
        </div>
        <button type="submit" className="btn p peq mt" disabled={ocupado === "novo"}><Icone nome="key" /> {ocupado === "novo" ? "Criando…" : novo.tipo === "vendedora" ? "Criar login da vendedora" : "Criar acesso"}</button>
      </form>

      {dados.registros.length > 0 && (
        <details className="mt">
          <summary className="mudo" style={{ cursor: "pointer", fontSize: "var(--fs-apoio)" }}>Quem mexeu nos acessos ({dados.registros.length})</summary>
          <ul style={{ margin: "6px 0 0", paddingLeft: 18, fontSize: "var(--fs-apoio)" }}>
            {dados.registros.map((r) => <li key={r.id}>{dataHora(r.em)} · <b>{r.por_nome ?? "Equipe"}</b> {r.acao}{r.alvo_nome ? ` · ${r.alvo_nome}` : ""}{r.detalhe ? ` · ${r.detalhe}` : ""}</li>)}
          </ul>
        </details>
      )}
    </div>
  );
}
