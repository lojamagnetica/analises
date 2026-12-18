"use client";

// Acesso da loja, para a CS resolver sozinha: criar e liberar, nova senha (reenviar), login de vendedora, tipo e remover.
// Cada ação fica no registro com quem fez. Confirmação sempre na própria tela.
import { useState } from "react";
import { Copiar } from "@/components/Copiar";
import { Icone } from "@/components/Icone";
import { Carregando, useDados, useEquipe } from "@/lib/hub";
import { dataHora, haQuanto } from "@/lib/formato";
import { linkZap } from "@/lib/cs";
import {
  buscarAcessos, criarAcesso, liberarPortal, mensagemAcesso, mudarTipo, novaSenha, remover, rotuloAcesso, tipoDe,
  TIPOS_ACESSO, type Criado, type Pessoa, type TipoAcesso,
} from "@/lib/acessos-loja";

export function AcessosDaLoja({ portalId, aoFazer }: { portalId: string; aoFazer?: (oque: string) => void }) {
  const { nome } = useEquipe();
  const quem = (nome ?? "").split(" ")[0] || "equipe";
  const { dados, recarregar } = useDados(() => buscarAcessos(portalId), [portalId]);
  const [pronto, setPronto] = useState<Criado | null>(null);
  const [erro, setErro] = useState("");
  const [fazendo, setFazendo] = useState(false);
  const [tirar, setTirar] = useState<string | null>(null);
  const [novo, setNovo] = useState<{ nome: string; email: string; tipo: TipoAcesso }>({ nome: "", email: "", tipo: "loja" });
  if (!dados) return <Carregando />;
  const { pessoas, registro, portal } = dados;

  const fazer = async (fn: () => Promise<Criado | void>, oque: string) => {
    setErro(""); setFazendo(true);
    try { const r = await fn(); if (r) setPronto(r); recarregar(); aoFazer?.(oque); } catch (e) { setErro((e as Error).message); }
    setFazendo(false);
  };
  const msg = pronto ? mensagemAcesso(pronto, quem) : "";

  return (
    <div>
      {portal && !portal.ativo && (
        <div className="aviso mb linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
          <span>O portal desta loja está desligado: ninguém consegue entrar.</span>
          <button type="button" className="btn p peq" disabled={fazendo} onClick={() => fazer(() => liberarPortal(portalId, quem), "liberou o portal")}>Liberar o portal</button>
        </div>
      )}
      {erro && <div className="aviso mb">{erro}</div>}
      {pronto && (
        <div className="card card-borda mb" style={{ ["--c" as string]: "var(--feito)" }}>
          <b>Acesso de {pronto.nome || pronto.email} pronto.</b>
          <p className="ajuda" style={{ margin: "4px 0 8px" }}>Mande a mensagem no WhatsApp. A senha não vence e não depende de e-mail.</p>
          <pre style={{ whiteSpace: "pre-wrap", fontFamily: "inherit", fontSize: 13.5, background: "var(--soft)", padding: 10, borderRadius: 10, margin: 0 }}>{msg}</pre>
          <div className="linha mt" style={{ gap: 8, flexWrap: "wrap" }}>
            <a className="btn p peq" href={linkZap(portal?.whatsapp ?? null, msg)} target="_blank" rel="noopener"><Icone nome="wpp" /> Enviar no WhatsApp</a>
            <Copiar texto={msg} rotulo="Copiar a mensagem" />
            <button type="button" className="btn s peq" onClick={() => setPronto(null)}>Fechar</button>
          </div>
        </div>
      )}

      <div className="card mb">
        <b>Quem acessa</b>
        {!pessoas.length && <p className="mudo">Ninguém com acesso ainda. Crie abaixo.</p>}
        {pessoas.map((p: Pessoa) => (
          <div key={p.id} style={{ padding: "8px 0", borderTop: "1px solid var(--line)" }}>
            <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
              <span>
                <b>{p.nome ?? "—"}</b> <span className={`selo ${p.so_caixa ? "andamento" : "feito"}`}>{rotuloAcesso(p)}</span>
                <br /><small className="mudo">{p.email} · {p.ultimo_acesso ? `entrou ${haQuanto(p.ultimo_acesso)}` : "nunca entrou"}</small>
              </span>
              <span className="linha" style={{ gap: 6, flexWrap: "wrap" }}>
                <button type="button" className="btn s peq" disabled={fazendo} onClick={() => fazer(() => novaSenha(portalId, p, quem), "nova senha")}>Nova senha e reenviar</button>
                <select aria-label="Tipo de acesso" value={tipoDe(p)} disabled={fazendo} onChange={(e) => fazer(() => mudarTipo(portalId, p, e.target.value as TipoAcesso, quem), "mudou o tipo")} style={{ width: "auto" }}>
                  {TIPOS_ACESSO.map((t) => <option key={t.id} value={t.id}>{t.rotulo}</option>)}
                </select>
                <button type="button" className="link-loja" style={{ color: "var(--red)" }} onClick={() => setTirar(p.id)}>Tirar acesso</button>
              </span>
            </div>
            {tirar === p.id && (
              <div className="aviso mt linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
                <span>Tirar o acesso de {p.nome ?? p.email} desta loja? Ela deixa de entrar no portal.</span>
                <span className="linha" style={{ gap: 6 }}>
                  <button type="button" className="btn p peq" onClick={() => { setTirar(null); fazer(() => remover(portalId, p, quem), "tirou o acesso"); }}>Sim, tirar</button>
                  <button type="button" className="btn s peq" onClick={() => setTirar(null)}>Cancelar</button>
                </span>
              </div>
            )}
          </div>
        ))}
      </div>

      <form className="card mb" onSubmit={(e) => { e.preventDefault(); fazer(async () => { const r = await criarAcesso(portalId, novo.nome, novo.email, novo.tipo, quem); setNovo({ nome: "", email: "", tipo: "loja" }); return r; }, "criou acesso"); }}>
        <b>Criar acesso</b>
        <div className="grade g2 mt" style={{ gap: "0 10px" }}>
          <label className="ajuda">Nome<input type="text" value={novo.nome} onChange={(e) => setNovo({ ...novo, nome: e.target.value })} /></label>
          <label className="ajuda">E-mail<input type="email" required value={novo.email} onChange={(e) => setNovo({ ...novo, email: e.target.value })} /></label>
        </div>
        <div className="chips mt" role="radiogroup" aria-label="Tipo de acesso">
          {TIPOS_ACESSO.map((t) => (
            <label key={t.id} className={`chip${novo.tipo === t.id ? " escolhido" : ""}`} style={{ cursor: "pointer" }} title={t.ajuda}>
              <input type="radio" name="tipo" checked={novo.tipo === t.id} onChange={() => setNovo({ ...novo, tipo: t.id })} style={{ marginRight: 6 }} />{t.rotulo}
            </label>
          ))}
        </div>
        <p className="ajuda">{TIPOS_ACESSO.find((t) => t.id === novo.tipo)?.ajuda}</p>
        <button type="submit" className="btn p peq" disabled={fazendo}>{fazendo ? "Criando…" : "Criar acesso"}</button>
      </form>

      <details className="card">
        <summary style={{ cursor: "pointer", fontWeight: 600 }}>Registro de acessos · {registro.length}</summary>
        {!registro.length && <p className="mudo">Nada registrado ainda.</p>}
        {registro.map((r) => (
          <div key={r.id} style={{ padding: "6px 0", borderTop: "1px solid var(--line)", fontSize: 14 }}>
            <b>{r.por_nome ?? "equipe"}</b> · {r.acao}{r.pessoa_nome || r.pessoa_email ? ` · ${r.pessoa_nome ?? ""} ${r.pessoa_email ? `(${r.pessoa_email})` : ""}` : ""}
            <span className="mudo"> · {dataHora(r.em)}</span>
          </div>
        ))}
      </details>
    </div>
  );
}
