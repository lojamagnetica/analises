"use client";

// Combinados de todas as lojas numa lista só (antes só dava para ver dentro de cada ficha): de quem é (loja, Claudia,
// Camilla), o prazo e os vencidos primeiro. Marcar como feito confirma na tela.
import Link from "next/link";
import { useEffect, useState } from "react";
import { Titulo } from "@/components/Titulo";
import { confirmar as confirmarNaTela } from "@/components/Confirmar";
import { Carregando, useDados, useEquipe } from "@/lib/hub";
import { dataCurta, hoje } from "@/lib/formato";
import { supabaseBrowser } from "@/lib/supabase/client";
import { exibirLoja } from "@/lib/nome-loja";

type Comb = { id: string; portal_id: string; texto: string; quem: string; prazo: string | null; status: string; link: string | null; impacta: boolean | null; excecao_camilla?: boolean | null; loja?: string };
const QUEM = [{ id: "camilla", nome: "Camilla" }, { id: "claudia", nome: "Claudia" }, { id: "sistema", nome: "Hub" }, { id: "loja", nome: "Loja" }, { id: "", nome: "Todos" }, { id: "sem_resposta", nome: "Sem resposta do impacta" }, { id: "rascunho", nome: "Rascunhos para revisar" }];

export default function Combinados() {
  const { aprova, userId } = useEquipe();
  const [quem, setQuem] = useState(aprova ? "camilla" : "claudia");
  const [confirmar, setConfirmar] = useState<string | null>(null);
  const [erro, setErro] = useState("");
  useEffect(() => {
    document.title = "Combinados · magnética.hub";
    const q = new URLSearchParams(window.location.search).get("quem") ?? (new URLSearchParams(window.location.search).get("ver") === "rascunho" ? "rascunho" : null);
    if (q !== null && QUEM.some((x) => x.id === q)) setQuem(q);
  }, []);
  const { dados, recarregar } = useDados(async () => {
    const sb = supabaseBrowser();
    const [{ data: c }, { data: p }] = await Promise.all([
      sb.from("loja_combinados").select("id, portal_id, texto, quem, prazo, status, link, impacta, excecao_camilla").in("status", ["aberto", "rascunho"]).order("prazo", { ascending: true, nullsFirst: false }).limit(3000),
      sb.from("portais").select("id, loja").eq("ativo", true),
    ]);
    const nome = new Map(((p ?? []) as { id: string; loja: string }[]).map((x) => [x.id, x.loja]));
    return ((c ?? []) as Comb[]).filter((x) => nome.has(x.portal_id)).map((x) => ({ ...x, loja: nome.get(x.portal_id) }));
  }, []);
  if (!dados) return <Carregando />;
  // "Sem resposta do impacta": os da loja que ainda não responderam (triagem manual, um a um; nada muda sozinho).
  const semResposta = (c: Comb) => c.quem === "loja" && c.impacta == null;
  // Rascunho é um estado do combinado (fusão de 23/12/2026: saiu de "Revisar e liberar"): fica aqui, com o Liberar.
  const filtrar = (id: string) => dados.filter((c) => id === "sem_resposta" ? semResposta(c) : id === "rascunho" ? c.status === "rascunho" : c.status === "aberto" && (!id || c.quem === id));
  // Só libera o que já tem dono executável e o "impacta" respondido (a mesma regra de antes).
  const pronto = (c: Comb) => !(c.quem === "loja" && c.impacta == null) && !(c.quem === "camilla" && !c.excecao_camilla);
  const liberar = async (c: Comb) => {
    setErro("");
    const { data, error } = await supabaseBrowser().from("loja_combinados").update({ status: "aberto" }).eq("id", c.id).eq("status", "rascunho").select("id");
    if (error || !data?.length) { setErro(error?.message ?? "Não liberou: nada mudou no banco."); return; }
    recarregar();
  };
  const lista = filtrar(quem);
  const responder = async (c: Comb, v: boolean) => {
    setErro("");
    const { data, error } = await supabaseBrowser().from("loja_combinados").update({ impacta: v }).eq("id", c.id).select("id");
    if (error || !data?.length) { setErro(error?.message ?? "Não salvou: nada mudou no banco."); return; }
    recarregar();
  };
  const venc = (c: Comb) => !!c.prazo && c.prazo < hoje();
  const ordenada = [...lista.filter(venc), ...lista.filter((c) => !venc(c))];
  const feito = async (c: Comb) => {
    setErro("");
    const { data, error } = await supabaseBrowser().from("loja_combinados").update({ status: "feito", feito_em: new Date().toISOString(), feito_por: userId }).eq("id", c.id).select("id");
    if (error || !data?.length) { setErro(error?.message ?? "Não salvou: nada mudou no banco."); return; }
    setConfirmar(null); recarregar();
  };
  return (
    <>
      <Titulo titulo="Combinados" sub="Os combinados de todas as lojas: de quem é, o prazo e os vencidos primeiro. A loja é avisada dos dela; os da equipe são da Claudia ou da Camilla." />
      <div className="chips mb">{QUEM.map((q) => {
        const n = filtrar(q.id);
        const v = n.filter(venc).length;
        return <button key={q.id} type="button" className={`chip${quem === q.id ? " escolhido" : ""}`} onClick={() => setQuem(q.id)}>{q.nome} · {n.length}{v ? ` · ${v} vencido${v > 1 ? "s" : ""}` : ""}</button>;
      })}</div>
      {erro && <div className="aviso mb" style={{ color: "var(--red)" }}>{erro}</div>}
      {quem === "sem_resposta" && ordenada.length > 0 && <p className="ajuda mb">Combinados da loja sem a resposta "esse passo vira o resultado?". Até você marcar, a Claudia continua acompanhando como hoje. Os que estão em rascunho só aparecem para a loja depois de respondidos e liberados na ficha.</p>}
      {!ordenada.length && <div className="card mudo">{quem === "sem_resposta" ? "Todos os combinados da loja já têm a resposta do impacta." : quem === "rascunho" ? "Nenhum combinado em rascunho." : "Nenhum combinado em aberto aqui."}</div>}
      {ordenada.map((c) => (
        <div key={c.id} className={`card mb demanda${venc(c) ? " vencida" : ""}`} style={{ padding: "12px 16px" }}>
          <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
            <span style={{ minWidth: 0, flex: 1 }}>
              <span className="rotulo-pequeno">{exibirLoja(c.loja)} · {QUEM.find((q) => q.id === c.quem)?.nome ?? c.quem}{c.status === "rascunho" ? " · rascunho (a loja não vê)" : ""}</span>
              <b style={{ display: "block", fontWeight: 600 }}>{c.texto}</b>
            </span>
            <span className={`selo ${venc(c) ? "erro" : "espera"}`}>{c.prazo ? (venc(c) ? `venceu ${dataCurta(c.prazo)}` : `até ${dataCurta(c.prazo)}`) : "sem prazo"}</span>
          </div>
          <div className="linha mt" style={{ gap: 8, flexWrap: "wrap" }}>
            <Link className="btn s peq" href={`/equipe/loja?id=${c.portal_id}`}>Ficha da loja</Link>
            {semResposta(c) && <><button type="button" className="chip" onClick={() => responder(c, true)}>Sim · Claudia acompanha</button><button type="button" className="chip" onClick={() => responder(c, false)}>Rotina · o Hub lembra</button></>}
            {c.status === "rascunho" && aprova && (pronto(c)
              ? <button type="button" className="btn p peq" data-liberar-combinado onClick={async () => { if (await confirmarNaTela(`Liberar para a loja: "${c.texto}"?`)) liberar(c); }}>Liberar</button>
              : <small className="mudo">Para liberar: {c.quem === "loja" ? "responda se esse passo vira o resultado" : "a Camilla só fica com o combinado por exceção (marque na ficha)"}.</small>)}
            {c.status === "rascunho" ? null : confirmar === c.id ? (
              <><small>Marcar como feito?</small><button type="button" className="btn p peq" onClick={() => feito(c)}>Sim, feito</button><button type="button" className="btn s peq" onClick={() => setConfirmar(null)}>Cancelar</button></>
            ) : <button type="button" className="btn p peq" onClick={() => setConfirmar(c.id)}>Feito</button>}
          </div>
        </div>
      ))}
    </>
  );
}
