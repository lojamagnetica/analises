"use client";

import { useRef, useState } from "react";
import { CampoEtapa } from "@/components/CampoEtapa";
import type { Etapa, Respostas } from "@/lib/conteudo";
import { guardarRascunho, lerRascunho } from "@/lib/rascunho-etapa";

/** As perguntas de uma etapa dos Dados da loja: uma por vez (com resposta por voz) ou todas juntas, no mesmo formulário. */
export function PerguntasDaEtapa({ etapa, respostas, padraoLoja, salvando, erro, chaveRascunho, umaPorVez, salvar }: {
  etapa: Etapa; respostas: Respostas; padraoLoja: string; salvando: boolean; erro: string; chaveRascunho: string | null; umaPorVez: boolean;
  salvar: (form: FormData) => Promise<void>;
}) {
  const form = useRef<HTMLFormElement>(null);
  const [rascunho] = useState(() => lerRascunho(chaveRascunho));
  const [uma, setUma] = useState(umaPorVez);
  const [i, setI] = useState(0);
  const r = { ...respostas, ...rascunho };
  const total = etapa.campos.length;
  const ultima = i === total - 1;
  const temRascunho = Object.keys(rascunho).length > 0;
  // Espera a tela mudar, para pegar também o "tenho / estimativa / ainda não tenho".
  const guardar = () => setTimeout(() => { if (form.current) guardarRascunho(chaveRascunho, etapa, form.current); }, 0);
  const ir = (n: number) => {
    setI(n);
    form.current?.scrollIntoView({ block: "nearest" });
  };

  return (
    <form ref={form} className={`card${uma ? " pergunta-unica" : ""}`} style={{ maxWidth: 720 }} onInput={guardar} onClick={(e) => { if ((e.target as HTMLElement).closest(".chip")) guardar(); }}
      onSubmit={(e) => { e.preventDefault(); if (uma && !ultima) { ir(i + 1); return; } salvar(new FormData(e.currentTarget)); }}>
      <div className="linha entre mb" style={{ gap: 8 }}>
        <small className="mudo">{uma ? `Pergunta ${i + 1} de ${total}` : `${total} perguntas`}</small>
        <button type="button" className="link-loja" onClick={() => setUma(!uma)}>{uma ? "Ver todas as perguntas" : "Responder uma por vez"}</button>
      </div>
      {uma && <div className="barra mb" role="progressbar" aria-label="Perguntas" aria-valuemin={1} aria-valuemax={total} aria-valuenow={i + 1}><i style={{ width: `${((i + 1) / total) * 100}%` }} /></div>}
      {temRascunho && <p className="ajuda" style={{ marginTop: 0 }}>As respostas que você já tinha começado voltaram. Elas só vão para a equipe quando você salvar a etapa.</p>}
      {!uma && etapa.campos.some((c) => c.dado) && (
        <p className="ajuda" style={{ marginTop: 0 }}>Nos números, marque se é um dado que você tem, uma estimativa ou se ainda não tem. Nada trava: o que faltar vira tarefa no seu Plano.</p>
      )}
      {/* As outras perguntas continuam no formulário, só escondidas: salvar manda todas. */}
      {etapa.campos.map((c, n) => (
        <div key={c.id} hidden={uma && n !== i}>
          <CampoEtapa c={c} r={r} padrao={c.id === "loja" ? padraoLoja : ""} voz visivel={!uma || n === i} />
        </div>
      ))}
      {erro && <div className="aviso mt">{erro}</div>}
      <div className="linha mt" style={{ gap: 8 }}>
        {uma && i > 0 && <button className="btn s" type="button" onClick={() => ir(i - 1)}>Voltar</button>}
        <button className="btn p" type="submit" disabled={salvando}>{salvando ? "Salvando…" : uma && !ultima ? "Próxima" : "Salvar etapa"}</button>
      </div>
    </form>
  );
}
