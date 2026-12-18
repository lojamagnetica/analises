"use client";

// Solicitações: a fila da empresa por DONO e por TIPO (não por conversa). Todo pedido tem dono e prazo;
// o que chegou sem dono fica na Triagem da Claudia. Só "Decisão da Camilla" cai na fila da Camilla.
import { useState } from "react";
import { Titulo } from "@/components/Titulo";
import { SolicitacaoCartao } from "@/components/SolicitacaoCartao";
import { Carregando, useDados, useEquipe } from "@/lib/hub";
import { supabaseBrowser } from "@/lib/supabase/client";
import { hoje } from "@/lib/formato";
import {
  anexosSoNaConversa, arquivarAntigos, atrasada, buscarSolicitacoes, criarSolicitacao, DONOS, donoPadrao, prazoPadrao, TIPOS, tipoDoTexto,
  type Dono, type Solicitacao, type TipoSol,
} from "@/lib/fila";
import { roteiroDoTexto } from "@/lib/suporte";

type Vista = "triagem" | "cs" | "camilla" | "sistema" | "atrasadas" | "concluidas";

function Nova({ lojas, criada }: { lojas: { id: string; loja: string }[]; criada: () => void }) {
  const { nome } = useEquipe();
  const [n, setN] = useState<{ portalId: string; titulo: string; tipo: TipoSol | ""; dono: Dono | ""; prazo: string }>({ portalId: "", titulo: "", tipo: "", dono: "", prazo: "" });
  const [erro, setErro] = useState("");
  const tipo = (n.tipo || tipoDoTexto(n.titulo)) as TipoSol;
  const dono = (n.dono || donoPadrao(tipo)) as Dono;
  const prazo = n.prazo || prazoPadrao(tipo);
  return (
    <form className="card mb" onSubmit={async (e) => {
      e.preventDefault(); setErro("");
      try {
        await criarSolicitacao({ portalId: n.portalId || null, titulo: n.titulo, tipo, dono, prazo, roteiro: tipo === "suporte" ? roteiroDoTexto(n.titulo)?.id ?? null : null }, (nome ?? "").split(" ")[0]);
        setN({ portalId: "", titulo: "", tipo: "", dono: "", prazo: "" }); criada();
      } catch (x) { setErro((x as Error).message); }
    }}>
      <b>Nova solicitação</b>
      <div className="grade g2 mt" style={{ gap: "0 10px" }}>
        <label className="ajuda">O que é<input type="text" required value={n.titulo} placeholder="Ex.: criar o login da vendedora da loja X" onChange={(e) => setN({ ...n, titulo: e.target.value })} /></label>
        <label className="ajuda">Loja<select value={n.portalId} onChange={(e) => setN({ ...n, portalId: e.target.value })}><option value="">Sem loja (da empresa)</option>{lojas.map((l) => <option key={l.id} value={l.id}>{l.loja}</option>)}</select></label>
        <label className="ajuda">Tipo<select value={tipo} onChange={(e) => setN({ ...n, tipo: e.target.value as TipoSol })}>{TIPOS.map((t) => <option key={t.id} value={t.id}>{t.rotulo}</option>)}</select></label>
        <label className="ajuda">Dono<select value={dono} onChange={(e) => setN({ ...n, dono: e.target.value as Dono })}>{DONOS.filter((d) => d.id !== "a_definir").map((d) => <option key={d.id} value={d.id}>{d.rotulo}</option>)}</select></label>
        <label className="ajuda">Prazo<input type="date" min={hoje()} value={prazo} onChange={(e) => setN({ ...n, prazo: e.target.value })} /></label>
      </div>
      <p className="ajuda">{TIPOS.find((t) => t.id === tipo)?.ajuda}</p>
      {erro && <div className="aviso mb">{erro}</div>}
      <button type="submit" className="btn p peq">Abrir solicitação</button>
    </form>
  );
}

export default function Solicitacoes() {
  const { aprova, nome } = useEquipe();
  // Anexos de loja que ficaram só no chat antes de 18/12: um toque arquiva todos na loja certa, cada um com a sua pendência.
  const { dados: soNoChat, recarregar: recarregarChat } = useDados(async () => (await anexosSoNaConversa()).length, []);
  const [arquivando, setArquivando] = useState("");
  const [vista, setVista] = useState<Vista | null>(null);
  const [tipo, setTipo] = useState<TipoSol | "todos">("todos");
  const [busca, setBusca] = useState("");
  const [nova, setNova] = useState(false);
  const { dados: abertas, recarregar } = useDados(() => buscarSolicitacoes(), []);
  const { dados: concluidas, recarregar: recarregarC } = useDados(async () => (vista === "concluidas" ? (await buscarSolicitacoes({ abertas: false })).filter((s) => s.status === "concluida").reverse().slice(0, 200) : []), [vista]);
  const { dados: lojas } = useDados(async () => ((await supabaseBrowser().from("portais").select("id, loja").eq("ativo", true).order("loja")).data ?? []) as { id: string; loja: string }[], []);
  if (!abertas || !lojas) return <Carregando />;

  const conta = {
    triagem: abertas.filter((s) => s.dono === "a_definir").length,
    cs: abertas.filter((s) => s.dono === "cs").length,
    camilla: abertas.filter((s) => s.dono === "camilla").length,
    sistema: abertas.filter((s) => s.dono === "sistema").length,
    atrasadas: abertas.filter((s) => atrasada(s)).length,
  };
  // A Camilla abre na fila dela; a Claudia na triagem enquanto houver o que triar.
  const v: Vista = vista ?? (aprova ? "camilla" : conta.triagem ? "triagem" : "cs");
  const base: Solicitacao[] = v === "concluidas" ? concluidas ?? []
    : v === "atrasadas" ? abertas.filter((s) => atrasada(s))
    : abertas.filter((s) => s.dono === (v === "triagem" ? "a_definir" : v));
  const termo = busca.trim().toLowerCase();
  const lista = base.filter((s) => (tipo === "todos" || s.tipo === tipo) && (!termo || `${s.titulo} ${s.loja ?? ""}`.toLowerCase().includes(termo)));
  const mudou = () => { recarregar(); recarregarC(); };

  const VISTAS: [Vista, string, number | null][] = [
    ["triagem", "Triagem (sem dono)", conta.triagem],
    ["cs", "Claudia (CS)", conta.cs],
    ["camilla", "Camilla (decisões)", conta.camilla],
    ["sistema", "Sistema", conta.sistema],
    ["atrasadas", "Atrasadas", conta.atrasadas],
    ["concluidas", "Concluídas", null],
  ];

  return (
    <>
      <Titulo titulo="Solicitações" sub="Todo pedido da empresa num lugar só, por dono e por tipo. Cada um tem loja, dono e prazo. Só as decisões vão para a Camilla; acesso, suporte, dados e conteúdo a CS resolve." />

      <div className="grade g4 mb">
        <div className="kpi"><small>Para triar</small><b style={{ fontSize: 28, color: conta.triagem ? "var(--orange)" : "var(--feito)" }}>{conta.triagem}</b><small className="mudo">sem dono ainda</small></div>
        <div className="kpi"><small>Com a Claudia</small><b style={{ fontSize: 28 }}>{conta.cs}</b></div>
        <div className="kpi"><small>Decisões da Camilla</small><b style={{ fontSize: 28 }}>{conta.camilla}</b></div>
        <div className="kpi"><small>Atrasadas</small><b style={{ fontSize: 28, color: conta.atrasadas ? "var(--red)" : "var(--feito)" }}>{conta.atrasadas}</b></div>
      </div>

      {!!soNoChat && (
        <div className="aviso mb linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
          <span>{soNoChat} {soNoChat === 1 ? "mensagem tem anexo" : "mensagens têm anexos"} de loja que ficaram só na conversa.</span>
          <button type="button" className="btn p peq" disabled={!!arquivando} onClick={async () => {
            setArquivando("Arquivando…");
            try { const n = await arquivarAntigos((nome ?? "").split(" ")[0]); setArquivando(`${n} arquivos foram para as pastas das lojas.`); recarregarChat(); recarregar(); } catch (e) { setArquivando((e as Error).message); }
          }}>Arquivar todos nas lojas</button>
          {arquivando && <small>{arquivando}</small>}
        </div>
      )}

      {v === "triagem" && conta.triagem > 0 && (
        <div className="aviso mb">Estas chegaram sem dono (as mensagens e lembretes que estavam abertos vieram para cá em 18/12, nenhum foi apagado). Para cada uma: escolha o dono e o prazo, ou marque "Não precisa mais".</div>
      )}

      <div className="chips mb" role="tablist" aria-label="Por dono">
        {VISTAS.map(([k, r, n]) => <button key={k} type="button" role="tab" aria-selected={v === k} className={`chip${v === k ? " escolhido" : ""}`} onClick={() => setVista(k)}>{r}{n !== null ? ` · ${n}` : ""}</button>)}
      </div>
      <div className="linha mb" style={{ gap: 8, flexWrap: "wrap" }}>
        <div className="chips" role="group" aria-label="Por tipo">
          <button type="button" className={`chip${tipo === "todos" ? " escolhido" : ""}`} onClick={() => setTipo("todos")}>Todos os tipos</button>
          {TIPOS.map((t) => <button key={t.id} type="button" className={`chip${tipo === t.id ? " escolhido" : ""}`} onClick={() => setTipo(t.id)}>{t.rotulo} · {base.filter((s) => s.tipo === t.id).length}</button>)}
        </div>
        <input type="search" placeholder="Buscar loja ou assunto" value={busca} onChange={(e) => setBusca(e.target.value)} style={{ maxWidth: 260 }} />
        <button type="button" className="btn p peq" onClick={() => setNova(!nova)}>{nova ? "Fechar" : "+ Nova solicitação"}</button>
      </div>
      {nova && <Nova lojas={lojas} criada={() => { setNova(false); mudou(); }} />}

      {v === "concluidas" && !concluidas && <Carregando />}
      {!lista.length && <div className="card mudo">Nada aqui{tipo !== "todos" ? " neste tipo" : ""}.</div>}
      {tipo === "todos" && v !== "concluidas"
        ? TIPOS.map((t) => {
            const doTipo = lista.filter((s) => s.tipo === t.id);
            if (!doTipo.length) return null;
            return (
              <section key={t.id} className="mb">
                <div className="secao">{t.rotulo} · {doTipo.length}</div>
                {doTipo.map((s) => <SolicitacaoCartao key={s.id} s={s} mudou={mudou} />)}
              </section>
            );
          })
        : lista.map((s) => <SolicitacaoCartao key={s.id} s={s} mudou={mudou} />)}
    </>
  );
}
