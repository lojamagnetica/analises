"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Simbolo } from "@/components/Simbolo";
import { supabaseBrowser } from "@/lib/supabase/client";
import { exibirLoja } from "@/lib/nome-loja";

// Ação de clientes com LINK ÚNICO (ex.: Drop de Verão): abre sem login e sem prazo, e mostra SÓ esta ação:
// a lista de clientes, a missão, as duas mensagens (com o nome da cliente) e o andamento de cada contato.
type Item = { id: string; nome: string; whatsapp: string; contatada_em: string | null; contatada_por: string | null; opcao: number | null; respondeu_em: string | null };
type Acao = { nome: string; loja: string; missao: string | null; mensagens: string[]; criterio: string | null; inicio: string | null; fim: string | null; clientes: Item[] };

const primeiroNome = (n: string) => (n.trim().split(/\s+/)[0] ?? "").toLowerCase().replace(/^\p{L}/u, (l) => l.toUpperCase());
const numeroWhats = (w: string) => { const d = w.replace(/\D/g, ""); return d.length <= 11 ? `55${d}` : d; };
const dm = (d: string | null) => (d ? d.slice(0, 10).split("-").reverse().slice(0, 2).join("/") : "");

function Tela() {
  const q = useSearchParams();
  const token = q.get("t") ?? "";
  const [a, setA] = useState<Acao | null | undefined>(undefined);
  const [opcao, setOpcao] = useState(0);
  const [quem, setQuem] = useState("");
  useEffect(() => { try { setQuem(localStorage.getItem("acao-quem") ?? ""); } catch {} }, []);
  useEffect(() => {
    if (token.length < 40) { setA(null); return; }
    supabaseBrowser().rpc("acao_link_abrir", { p_token: token }).then(({ data, error }) => {
      const r = error ? null : (data as Acao | null);
      setA(r ?? null);
      if (r) document.title = `${r.nome} · ${exibirLoja(r.loja)}`;
    });
  }, [token]);
  if (a === undefined) return <div className="carregando">Carregando…</div>;
  if (!a) return <div className="card">Este link não abre. Confira se ele foi copiado inteiro ou peça o link da ação para a loja.</div>;

  const texto = (i: Item, n = opcao) => (a.mensagens[n] ?? "").replace(/\{nome\}/g, primeiroNome(i.nome));
  const marcar = async (i: Item, campo: "contatada" | "respondeu", sim: boolean) => {
    const { data } = await supabaseBrowser().rpc("acao_link_marcar", { p_token: token, p_item: i.id, p_campo: campo, p_sim: sim, p_opcao: campo === "contatada" ? opcao + 1 : null, p_quem: quem || null });
    if (data) setA((x) => (x ? { ...x, clientes: x.clientes.map((c) => (c.id === i.id ? { ...c, ...(data as Partial<Item>) } : c)) } : x));
  };
  const enviadas = a.clientes.filter((c) => c.contatada_em).length;
  const responderam = a.clientes.filter((c) => c.respondeu_em).length;

  return (
    <>
      <div className="card mb">
        <small className="mudo">{exibirLoja(a.loja)}{a.inicio ? ` · de ${dm(a.inicio)}${a.fim ? ` a ${dm(a.fim)}` : ""}` : ""}</small>
        <h2 style={{ margin: "2px 0 6px" }}>{a.nome}</h2>
        {a.missao && <p style={{ margin: 0 }}><b>O que fazer em cada contato:</b> {a.missao}</p>}
        {a.criterio && <p className="ajuda" style={{ margin: "6px 0 0" }}>Quem está na lista: {a.criterio}</p>}
        <div className="linha mt" style={{ gap: 16 }}>
          <span><b>{a.clientes.length}</b> clientes</span><span><b>{enviadas}</b> contatadas</span><span><b>{responderam}</b> responderam</span>
        </div>
      </div>

      <div className="card mb">
        <b>Mensagem deste envio</b>
        <div className="chips mt" role="radiogroup" aria-label="Escolha a mensagem">
          {a.mensagens.map((_, n) => (
            <button key={n} type="button" role="radio" aria-checked={opcao === n} className={`chip ${opcao === n ? "escolhido" : ""}`} onClick={() => setOpcao(n)}>Opção {n + 1}</button>
          ))}
        </div>
        <p style={{ whiteSpace: "pre-wrap", margin: "8px 0 0" }}>{(a.mensagens[opcao] ?? "").replace(/\{nome\}/g, "[nome da cliente]")}</p>
        <label className="rotulo mt">Quem está enviando</label>
        <input value={quem} placeholder="Seu nome" onChange={(e) => { setQuem(e.target.value); try { localStorage.setItem("acao-quem", e.target.value); } catch {} }} />
      </div>

      {a.clientes.length === 0 ? (
        <div className="card">A lista desta ação ainda está sendo montada. As clientes aparecem aqui assim que entrarem.</div>
      ) : a.clientes.map((i, n) => (
        <div key={i.id} className="card mb" style={{ opacity: i.contatada_em ? 0.75 : 1 }}>
          <div className="linha entre" style={{ gap: 8 }}>
            <b>{n + 1}. {i.nome}</b>
            {i.respondeu_em ? <span className="selo feito">respondeu</span> : i.contatada_em ? <span className="selo andamento">contatada {dm(i.contatada_em)}{i.opcao ? ` · opção ${i.opcao}` : ""}{i.contatada_por ? ` · ${i.contatada_por}` : ""}</span> : <span className="selo espera">a contatar</span>}
          </div>
          <small className="mudo">{i.whatsapp}</small>
          <div className="linha mt" style={{ gap: 6, flexWrap: "wrap" }}>
            <a className="btn p peq" href={`https://wa.me/${numeroWhats(i.whatsapp)}?text=${encodeURIComponent(texto(i))}`} target="_blank" rel="noreferrer">Abrir no WhatsApp (opção {opcao + 1})</a>
            <label className="chip" style={{ cursor: "pointer" }}><input type="checkbox" checked={!!i.contatada_em} onChange={(e) => marcar(i, "contatada", e.target.checked)} style={{ marginRight: 6 }} />Enviei</label>
            <label className="chip" style={{ cursor: "pointer" }}><input type="checkbox" checked={!!i.respondeu_em} onChange={(e) => marcar(i, "respondeu", e.target.checked)} style={{ marginRight: 6 }} />Respondeu</label>
          </div>
        </div>
      ))}
    </>
  );
}

export default function PaginaAcao() {
  return (
    <main style={{ maxWidth: 620, margin: "0 auto", padding: "24px 16px" }}>
      <div className="linha" style={{ gap: 10, marginBottom: 16 }}><Simbolo tamanho={28} /><b>magnética.hub</b></div>
      <Suspense fallback={<div className="carregando">Carregando…</div>}><Tela /></Suspense>
    </main>
  );
}
