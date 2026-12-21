"use client";

// Ações com link único (ex.: Drop de Verão): a dona acompanha o andamento e monta a lista aqui; o link público
// (sem login, só desta ação) lê a mesma lista. Quem está numa ação em andamento sai das listas de envio das vendedoras.
import { useState } from "react";
import { Titulo } from "@/components/Titulo";
import { Copiar } from "@/components/Copiar";
import { avisar, confirmar } from "@/components/Confirmar";
import { Carregando, useDados, usePortal } from "@/lib/hub";
import { supabaseBrowser } from "@/lib/supabase/client";
import { buscarClientes } from "@/lib/clientes";
import { SITE_HUB } from "@/lib/config";

type Acao = { id: string; nome: string; slug: string; token: string; inicio: string | null; fim: string | null; criterio: string | null; mensagens: string[] };
type Linha = { id: string; cliente_id: string | null; nome: string | null; whatsapp: string | null; ordem: number; contatada_em: string | null; contatada_por: string | null; opcao: number | null; respondeu_em: string | null };

const sb = () => supabaseBrowser();
const dm = (d: string | null) => (d ? d.slice(0, 10).split("-").reverse().slice(0, 2).join("/") : "");
const so = (w: string | null) => (w ?? "").replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "");
const linkDa = (a: Acao) => `${SITE_HUB}/analises/portal/acao/?a=${a.slug}&t=${a.token}`;

export default function AcoesComLink() {
  const { portal } = usePortal();
  const { dados, recarregar } = useDados(async () => {
    const { data: acoes, error } = await sb().from("loja_acao_link").select("id, nome, slug, token, inicio, fim, criterio, mensagens").eq("portal_id", portal.id).eq("ativo", true).order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    const ids = (acoes ?? []).map((a) => a.id as string);
    const { data: linhas } = ids.length ? await sb().from("loja_acao_clientes").select("id, acao_id, cliente_id, nome, whatsapp, ordem, contatada_em, contatada_por, opcao, respondeu_em").in("acao_id", ids).order("ordem").limit(10000) : { data: [] };
    const clientes = await buscarClientes(portal.id);
    return { acoes: (acoes ?? []) as Acao[], linhas: (linhas ?? []) as (Linha & { acao_id: string })[], clientes };
  }, [portal.id]);
  if (!dados) return <Carregando />;
  const porId = new Map(dados.clientes.map((c) => [c.id, c]));
  return (
    <>
      <Titulo titulo="Ações com link" sub="Cada ação tem um link único: abre sem login, só com esta ação (lista, mensagens e andamento). Quem está na lista sai das listas de envio das vendedoras durante a ação." />
      {dados.acoes.length === 0 && <div className="card">Nenhuma ação com link nesta loja.</div>}
      {dados.acoes.map((a) => {
        const linhas = dados.linhas.filter((l) => l.acao_id === a.id);
        return (
          <div key={a.id} className="card mb">
            <div className="linha entre" style={{ gap: 8 }}>
              <b>{a.nome}</b>
              <small className="mudo">{a.inicio ? `de ${dm(a.inicio)}${a.fim ? ` a ${dm(a.fim)}` : ""}` : ""}</small>
            </div>
            {a.criterio && <p className="ajuda" style={{ margin: "4px 0 0" }}>Quem entra: {a.criterio}</p>}
            <div className="mt"><label className="rotulo">Link da ação (mande pelo WhatsApp)</label>
              <div className="linha" style={{ gap: 6, flexWrap: "nowrap" }}><input readOnly value={linkDa(a)} aria-label="Link da ação" /><Copiar texto={linkDa(a)} rotulo="Copiar o link" /></div>
            </div>
            <div className="linha mt" style={{ gap: 16 }}>
              <span><b>{linhas.length}</b> na lista</span>
              <span><b>{linhas.filter((l) => l.contatada_em).length}</b> contatadas</span>
              <span><b>{linhas.filter((l) => l.respondeu_em).length}</b> responderam</span>
            </div>
            <IncluirClientes acao={a} clientes={dados.clientes} jaNaLista={new Set(linhas.map((l) => l.cliente_id).filter((x): x is string => !!x))} ordemFinal={linhas.length} portalId={portal.id} aoMudar={recarregar} />
            {linhas.length > 0 && (
              <div className="tabela-wrap mt">
                <table className="tabela">
                  <thead><tr><th>#</th><th>Cliente</th><th>WhatsApp</th><th>Andamento</th><th></th></tr></thead>
                  <tbody>{linhas.map((l, n) => {
                    const c = l.cliente_id ? porId.get(l.cliente_id) : undefined;
                    const nome = l.nome ?? c?.nome; const whats = l.whatsapp ?? c?.whatsapp;
                    return (
                      <tr key={l.id}>
                        <td>{n + 1}</td><td>{nome ?? "—"}</td><td>{whats || "sem WhatsApp"}</td>
                        <td>{l.respondeu_em ? "respondeu" : l.contatada_em ? `contatada ${dm(l.contatada_em)}${l.opcao ? ` · opção ${l.opcao}` : ""}${l.contatada_por ? ` · ${l.contatada_por}` : ""}` : "a contatar"}</td>
                        <td><button className="btn s peq" type="button" aria-label="Tirar da lista" onClick={async () => {
                          if (!(await confirmar(`Tirar ${nome ?? "esta cliente"} da lista de ${a.nome}?`, "Sim, tirar"))) return;
                          const { data, error } = await sb().from("loja_acao_clientes").delete().eq("id", l.id).select("id");
                          if (error || !data?.length) avisar(error?.message ?? "Não tirou: nada mudou no banco."); else recarregar();
                        }}>✕</button></td>
                      </tr>
                    );
                  })}</tbody>
                </table>
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}

/** Incluir na lista colando nomes ou WhatsApps (um por linha): liga cada linha à cliente do cadastro, nunca duplica. */
function IncluirClientes({ acao, clientes, jaNaLista, ordemFinal, portalId, aoMudar }: { acao: Acao; clientes: { id: string; nome: string; whatsapp: string | null }[]; jaNaLista: Set<string>; ordemFinal: number; portalId: string; aoMudar: () => void }) {
  const [aberto, setAberto] = useState(false);
  const [texto, setTexto] = useState("");
  const [msg, setMsg] = useState("");
  if (!aberto) return <button className="btn s peq mt" type="button" onClick={() => setAberto(true)}>+ Incluir clientes na lista</button>;
  const incluir = async () => {
    const porWhats = new Map(clientes.filter((c) => so(c.whatsapp).length >= 10).map((c) => [so(c.whatsapp), c]));
    const porNome = new Map(clientes.map((c) => [c.nome.trim().toLowerCase(), c]));
    const achadas: string[] = []; const nao: string[] = [];
    for (const l of texto.split("\n").map((x) => x.trim()).filter(Boolean)) {
      const c = porWhats.get(so(l)) ?? porNome.get(l.toLowerCase());
      if (c && !jaNaLista.has(c.id) && !achadas.includes(c.id)) achadas.push(c.id); else if (!c) nao.push(l);
    }
    if (achadas.length) {
      const { data, error } = await sb().from("loja_acao_clientes").insert(achadas.map((id, i) => ({ acao_id: acao.id, portal_id: portalId, cliente_id: id, ordem: ordemFinal + i + 1 }))).select("id");
      if (error || !data?.length) { avisar(error?.message ?? "Não incluiu: nada mudou no banco."); return; }
    }
    setMsg(`${achadas.length} incluída(s).${nao.length ? ` Não achei no cadastro: ${nao.slice(0, 10).join(", ")}${nao.length > 10 ? "…" : ""}` : ""}`);
    setTexto(""); aoMudar();
  };
  return (
    <div className="mt">
      <label className="rotulo">Cole os nomes ou WhatsApps, um por linha</label>
      <textarea rows={5} value={texto} onChange={(e) => setTexto(e.target.value)} />
      <div className="linha mt" style={{ gap: 6 }}>
        <button className="btn p peq" type="button" onClick={incluir}>Incluir</button>
        <button className="btn s peq" type="button" onClick={() => setAberto(false)}>Fechar</button>
      </div>
      {msg && <p className="ajuda">{msg}</p>}
    </div>
  );
}
