"use client";

// Acessos da loja: quem entra, com que tipo de acesso, de quem é (pessoa do time), nova senha, link fixo, criar e desativar,
// com o registro de quem fez cada coisa. Serve à lojista (Área da equipe) e à equipe Magnética (Central do cliente, suporte).
// A lojista cria e muda só Vendedora e Envios e caixa; Portal inteiro e Gerente ficam com a equipe.
// Confirmações na própria tela, nunca na janela do navegador.
import { useState } from "react";
import { Copiar } from "@/components/Copiar";
import { Icone } from "@/components/Icone";
import { useDados, useHub, useLojaFocoDe } from "@/lib/hub";
import { haQuanto, dataHora } from "@/lib/formato";
import { soDono } from "@/lib/pessoas";
import {
  criarAcesso, desativar, ligarPessoa, linkDaVendedora, mudarTipo, novaSenha, pessoasDaLoja, registrosDaLoja, semEmail, timeDaLoja, tipoDe, TIPOS_ACESSO,
  type PessoaAcesso, type Resultado, type TipoAcesso,
} from "@/lib/acessos-cs";

export function AcessosDaLoja({ portalId, loja, aoMudar }: { portalId: string; loja: string; aoMudar?: (texto: string) => void }) {
  const { equipe } = useHub();
  // Loja marcada no seletor do topo: só o time dela (quem está sem loja trabalha nas duas) e os acessos dele.
  const lojaMarcada = useLojaFocoDe(portalId);
  const { dados, recarregar } = useDados(async () => {
    const [todas, registros, todoTime] = await Promise.all([pessoasDaLoja(portalId), registrosDaLoja(portalId), timeDaLoja(portalId)]);
    const time = lojaMarcada ? todoTime.filter((p) => !(p as { loja?: string | null }).loja || (p as { loja?: string | null }).loja === lojaMarcada) : todoTime;
    const ids = new Set(time.map((p) => p.id));
    const pessoas = lojaMarcada ? todas.filter((p) => !p.equipe_id || ids.has(p.equipe_id)) : todas;
    return { pessoas, registros, time };
  }, [portalId, lojaMarcada]);
  const [res, setRes] = useState<Resultado | null>(null);
  const [erro, setErro] = useState("");
  const [ok, setOk] = useState("");
  const [ocupado, setOcupado] = useState("");
  const [trocar, setTrocar] = useState<string | null>(null);
  const [tirar, setTirar] = useState<string | null>(null);
  const [novo, setNovo] = useState<{ nome: string; email: string; tipo: TipoAcesso; pessoaId: string }>({ nome: "", email: "", tipo: "vendedora", pessoaId: "" });
  // A lojista só escolhe entre os tipos dela; a equipe vê todos.
  const tipos = TIPOS_ACESSO.filter((t) => equipe || !t.soEquipe);

  const fazer = async (chave: string, fn: () => Promise<Resultado | void>, nota: string) => {
    setErro(""); setOk(""); setOcupado(chave);
    try {
      const r = await fn();
      if (r) setRes(r); else setOk(nota);
      aoMudar?.(nota);
      recarregar();
    } catch (e) { setErro((e as Error).message); }
    finally { setOcupado(""); }
  };

  if (!dados) return <p className="mudo">Carregando os acessos…</p>;
  const ativos = dados.pessoas.filter((p) => p.ativo !== false);
  const saiu = dados.pessoas.filter((p) => p.ativo === false);
  // Pessoas do time sem acesso ainda (para o "de quem é" do acesso novo).
  const ligadas = new Set(ativos.map((p) => p.equipe_id).filter(Boolean));
  const timeAtivo = dados.time.filter((t) => t.ativo !== false);
  const semAcesso = timeAtivo.filter((t) => !ligadas.has(t.id));
  const nomeDoTime = (id: string) => dados.time.find((t) => t.id === id)?.nome ?? "";
  // Caminho simples (janeiro/2027, todas as lojas): um acesso de Vendedora por vendedora e um de Gestora (Gerente).
  const vendedorasSemAcesso = semAcesso.filter((t) => !soDono((t as { funcao?: string | null }).funcao));
  const temGestora = ativos.some((p) => p.gerente);
  const gerarVendedora = (t: { id: string; nome: string }) => fazer(`v-${t.id}`, () => criarAcesso(portalId, loja, { nome: t.nome, email: "", tipo: "vendedora", pessoaId: t.id }), `Acesso de Vendedora criado para ${t.nome}.`);

  return (
    <div className="acessos-loja">
      <div className="linha entre" style={{ gap: 8 }}>
        <b className="titulo-serif" style={{ fontSize: "var(--fs-secao)" }}>Acessos da loja</b>
        <small className="mudo">{ativos.length} {ativos.length === 1 ? "pessoa" : "pessoas"}</small>
      </div>
      {(vendedorasSemAcesso.length > 0 || !temGestora) && (
        <div className="aviso mt falta-acesso">
          <b>Falta gerar</b>
          <p className="mudo" style={{ margin: "2px 0 8px", fontSize: "var(--fs-apoio)" }}>Cada vendedora tem o acesso dela (preenche a vez na Lista da vez pelo celular) e a gestora tem um acesso de Gestora (controla o fluxo do time). Gere e mande a mensagem pronta no WhatsApp.</p>
          {vendedorasSemAcesso.map((t) => (
            <div key={t.id} className="linha entre" style={{ gap: 8, padding: "4px 0", flexWrap: "wrap" }}>
              <span>{t.nome}{t.loja ? <small className="mudo"> · {t.loja}</small> : null} <small className="mudo">· sem acesso</small></span>
              <button type="button" className="btn p peq" disabled={!!ocupado} onClick={() => gerarVendedora(t)}>{ocupado === `v-${t.id}` ? "Gerando…" : "Gerar acesso de Vendedora"}</button>
            </div>
          ))}
          {!temGestora && (
            <div className="linha entre" style={{ gap: 8, padding: "4px 0", flexWrap: "wrap" }}>
              <span><b>Gestora</b> <small className="mudo">· ainda sem acesso de Gestora</small></span>
              {equipe
                ? <button type="button" className="btn s peq" onClick={() => { setNovo({ nome: "", email: "", tipo: "gerente", pessoaId: "" }); setTimeout(() => document.getElementById("acesso-novo")?.scrollIntoView({ behavior: "smooth", block: "center" }), 30); }}>Gerar acesso de Gestora</button>
                : <small className="mudo">A equipe da Camilla gera com você.</small>}
            </div>
          )}
        </div>
      )}
      {erro && <div className="aviso mt" role="alert" style={{ color: "var(--red)" }}>{erro}</div>}
      {ok && <div className="aviso ok mt" role="status">{ok}</div>}
      {res && (
        <div className="aviso ok mt">
          <b>{res.linkFixo ? `Link fixo de ${res.pessoa.nome}` : `Acesso de ${res.pessoa.nome}`}</b>
          <div style={{ whiteSpace: "pre-wrap", fontSize: "var(--fs-texto-p)", margin: "6px 0" }}>{res.mensagem}</div>
          <div className="linha" style={{ gap: 8 }}><Copiar texto={res.mensagem} rotulo="Copiar a mensagem" /><button type="button" className="btn s peq" onClick={() => setRes(null)}>Fechar</button></div>
        </div>
      )}

      {!ativos.length && <p className="mudo">Ninguém da loja tem acesso ainda. Crie abaixo.</p>}
      {ativos.map((p: PessoaAcesso) => {
        const tipo = tipoDe(p);
        const daDona = equipe || TIPOS_ACESSO.find((t) => t.id === tipo)?.soEquipe === false;
        return (
          <div key={p.id} className="acesso-pessoa">
            <div style={{ minWidth: 0 }}>
              <b>{p.nome || "Sem nome"}</b> <span className="selo andamento">{TIPOS_ACESSO.find((t) => t.id === tipo)?.nome}</span>
              {!p.ultimo_acesso && <> <span className="selo alerta">nunca entrou</span></>}
              <div className="mudo" style={{ fontSize: "var(--fs-apoio)" }}>{semEmail(p.email) ? "entra pelo link fixo" : p.email} · {p.ultimo_acesso ? `último acesso ${haQuanto(p.ultimo_acesso)}` : "ainda não entrou"}</div>
              {tipo === "vendedora" && (
                <label className="linha" style={{ gap: 6, fontSize: "var(--fs-apoio)", marginTop: 4, alignItems: "center" }}>
                  É a pessoa do time:
                  <select aria-label={`Pessoa do time de ${p.nome ?? "pessoa"}`} value={p.equipe_id ?? ""} disabled={!!ocupado}
                    onChange={(e) => fazer(`ligar-${p.id}`, () => ligarPessoa(p, e.target.value || null), e.target.value ? `${p.nome} ligada a ${nomeDoTime(e.target.value)}.` : `${p.nome} ficou sem pessoa do time.`)}>
                    <option value="">Escolha…</option>
                    {timeAtivo.filter((t) => t.id === p.equipe_id || !ligadas.has(t.id)).map((t) => <option key={t.id} value={t.id}>{t.nome}{t.loja ? ` · ${t.loja}` : ""}</option>)}
                  </select>
                  {!p.equipe_id && <span style={{ color: "var(--red)" }}>sem isso ela não vê os números dela</span>}
                </label>
              )}
            </div>
            {daDona && (
              <div className="linha" style={{ gap: 6, flexWrap: "wrap", justifyContent: "flex-end" }}>
                <select aria-label={`Tipo de acesso de ${p.nome ?? "pessoa"}`} value={tipo} disabled={!!ocupado}
                  onChange={(e) => fazer(`tipo-${p.id}`, () => mudarTipo(p, e.target.value as TipoAcesso), `Tipo de acesso de ${p.nome} mudado para ${TIPOS_ACESSO.find((t) => t.id === e.target.value)?.nome}.`)}>
                  {tipos.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
                </select>
                {!semEmail(p.email) && <button type="button" className="btn s peq" disabled={!!ocupado} onClick={() => fazer(`senha-${p.id}`, () => novaSenha(portalId, loja, p), `Nova senha gerada para ${p.nome}.`)}>{ocupado === `senha-${p.id}` ? "Gerando…" : "Nova senha"}</button>}
                {(tipo === "vendedora" || tipo === "gerente") && (trocar === p.id ? (
                  <span className="linha" style={{ gap: 6 }}>
                    <small>O link antigo deixa de valer.</small>
                    <button type="button" className="btn p peq" onClick={() => { setTrocar(null); fazer(`fixo-${p.id}`, () => linkDaVendedora(portalId, loja, p, true), `Link fixo de ${p.nome} trocado.`); }}>Sim, trocar</button>
                    <button type="button" className="btn s peq" onClick={() => setTrocar(null)}>Cancelar</button>
                  </span>
                ) : <>
                  <button type="button" className="btn s peq" disabled={!!ocupado} onClick={() => fazer(`fixo-${p.id}`, () => linkDaVendedora(portalId, loja, p, false), `Link fixo de ${p.nome} copiado.`)}>Link fixo</button>
                  <button type="button" className="btn s peq" disabled={!!ocupado} onClick={() => setTrocar(p.id)}>Trocar link</button>
                </>)}
                {tirar === p.id ? (
                  <span className="linha" style={{ gap: 6, flexWrap: "wrap" }}>
                    <small>{p.nome?.split(" ")[0]} deixa de entrar na hora (login, link fixo{p.equipe_id ? " e link da Lista da vez" : ""}). O histórico fica.</small>
                    <button type="button" className="btn p peq" onClick={() => { setTirar(null); fazer(`tirar-${p.id}`, () => desativar(portalId, p), `Acesso de ${p.nome} desativado.`); }}>Sim, desativar</button>
                    <button type="button" className="btn s peq" onClick={() => setTirar(null)}>Cancelar</button>
                  </span>
                ) : <button type="button" className="btn s peq" disabled={!!ocupado} style={{ color: "var(--red)" }} onClick={() => setTirar(p.id)}>{ocupado === `tirar-${p.id}` ? "Desativando…" : "Desativar"}</button>}
              </div>
            )}
          </div>
        );
      })}

      <form id="acesso-novo" className="acesso-novo" onSubmit={(e) => {
        e.preventDefault();
        fazer("novo", async () => {
          const r = await criarAcesso(portalId, loja, { ...novo, pessoaId: novo.pessoaId || null });
          setNovo({ nome: "", email: "", tipo: novo.tipo, pessoaId: "" });
          return r;
        }, `Acesso criado para ${novo.nome} (${TIPOS_ACESSO.find((t) => t.id === novo.tipo)?.nome}).`);
      }}>
        <b style={{ display: "block", marginBottom: 6 }}>Gerar novo acesso</b>
        <div className="grade g3" style={{ gap: 8 }}>
          <label className="campo-mini">Tipo
            <select value={novo.tipo} onChange={(e) => setNovo({ ...novo, tipo: e.target.value as TipoAcesso })}>
              {tipos.map((t) => <option key={t.id} value={t.id}>{t.nome} · {t.ajuda}</option>)}
            </select>
          </label>
          <label className="campo-mini">De quem é (pessoa do time){novo.tipo === "vendedora" ? "" : " (se for do time)"}
            <select value={novo.pessoaId} required={novo.tipo === "vendedora"}
              onChange={(e) => { const t = dados.time.find((x) => x.id === e.target.value); setNovo({ ...novo, pessoaId: e.target.value, nome: t && !novo.nome ? t.nome : novo.nome }); }}>
              <option value="">{novo.tipo === "vendedora" ? "Escolha a vendedora…" : "Não é do time de vendas"}</option>
              {semAcesso.map((t) => <option key={t.id} value={t.id}>{t.nome}{t.loja ? ` · ${t.loja}` : ""}</option>)}
            </select>
          </label>
          <label className="campo-mini">Nome<input type="text" value={novo.nome} onChange={(e) => setNovo({ ...novo, nome: e.target.value })} required /></label>
          <label className="campo-mini">E-mail{novo.tipo === "vendedora" ? " (sem e-mail, entra pelo link fixo)" : ""}<input type="email" value={novo.email} onChange={(e) => setNovo({ ...novo, email: e.target.value })} required={novo.tipo !== "vendedora"} /></label>
        </div>
        {novo.tipo === "vendedora" && !semAcesso.length && <p className="ajuda">Todas as pessoas do time já têm acesso. Para uma vendedora nova, cadastre primeiro em Pessoas.</p>}
        <button type="submit" className="btn p peq mt" disabled={ocupado === "novo"}><Icone nome="key" /> {ocupado === "novo" ? "Criando…" : "Gerar acesso e mensagem para o WhatsApp"}</button>
      </form>

      {saiu.length > 0 && (
        <details className="mt">
          <summary className="mudo" style={{ cursor: "pointer", fontSize: "var(--fs-apoio)" }}>Acessos desativados ({saiu.length})</summary>
          <ul style={{ margin: "6px 0 0", paddingLeft: 18, fontSize: "var(--fs-apoio)" }}>
            {saiu.map((p) => <li key={p.id}><b>{p.nome ?? "Sem nome"}</b>{p.desligado_em ? ` · desativado em ${dataHora(p.desligado_em)}` : ""}{p.desligado_por ? ` por ${p.desligado_por}` : ""}</li>)}
          </ul>
        </details>
      )}
      {dados.registros.length > 0 && (
        <details className="mt">
          <summary className="mudo" style={{ cursor: "pointer", fontSize: "var(--fs-apoio)" }}>Quem mexeu nos acessos e nas mensagens ({dados.registros.length})</summary>
          <ul style={{ margin: "6px 0 0", paddingLeft: 18, fontSize: "var(--fs-apoio)" }}>
            {dados.registros.map((r) => <li key={r.id}>{dataHora(r.em)} · <b>{r.por_nome ?? "Equipe"}</b> {r.acao}{r.alvo_nome ? ` · ${r.alvo_nome}` : ""}{r.detalhe ? ` · ${r.detalhe}` : ""}</li>)}
          </ul>
        </details>
      )}
    </div>
  );
}
