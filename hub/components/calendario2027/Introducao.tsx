"use client";

import Link from "next/link";
import type { PropsModulo } from "@/app/(hub)/cursos/calendario/modulo/page";
import { CICLOS, ROTA, mesAtual, salvarVideo, totalDeEtapas, type Bloco } from "@/lib/calendario2027";
import { hoje } from "@/lib/formato";
import { Barra, BotaoPdf, Campo, Capa, Rico, Tarefa, Video } from "./Partes";

const MESES = ["", "janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

export function BlocoDaAula({ b }: { b: Bloco }) {
  switch (b.tipo) {
    case "titulo": return <h3 className="c27-h"><Rico t={b.texto} /></h3>;
    case "frase": return <blockquote className="c27-frase"><Rico t={b.texto} /></blockquote>;
    case "aviso": return <p className="c27-aviso"><Rico t={b.texto} /></p>;
    case "texto": return <>{b.texto.split("\n\n").map((t) => <p key={t}><Rico t={t} /></p>)}</>;
    case "numeros": return <div className="c27-numeros">{b.itens.map(([n, sub, t, x]) => <div key={t}><strong>{n}</strong><small>{sub}</small><b>{t}</b><p>{x}</p></div>)}</div>;
    case "lista": return <div className="c27-seq"><p>{b.titulo}</p><ol>{b.itens.map((i) => <li key={i}>{i}</li>)}</ol></div>;
    case "passos": return <ol className="c27-quinze">{b.itens.map(([q, t, f]) => <li key={q} className={`fase-${f}`}><b>{q}</b><span>{t}</span></li>)}</ol>;
    case "ciclos": return <div className="c27-ciclos">{b.itens.map(([t, x, meses], i) => (
      <div key={t}><h4><strong>{i + 1}</strong>{CICLOS[i + 1] ?? t}</h4><p>{x}</p>
        {meses.map(([m, ops]) => <dl key={m}><dt>{m}</dt>{ops.map((o, k) => <dd key={o}><b>{"ABC"[k]}</b> {o}</dd>)}</dl>)}
      </div>))}</div>;
    case "oito": return <ol className="c27-oito">{b.itens.map(([t, x], i) => <li key={t}><strong>{i + 1}</strong><b>{t}</b><p>{x}</p></li>)}</ol>;
  }
}

export function Introducao({ d, respostas, feitas, equipe, salvar, marcar, recarregar }: PropsModulo) {
  const c = d.conteudo!;
  const mes = mesAtual(hoje());
  return (
    <>
      <Capa url={d.capa} titulo="Calendário Estratégico Lojas de Moda 2027" />
      <Barra feitas={feitas.length} total={totalDeEtapas(0)} />
      <div className="c27-linha">
        {c.pdf_branco && <BotaoPdf caminho={c.pdf_branco} nome="introducao.pdf">Baixar a Introdução</BotaoPdf>}
        {(c.dados.materiais ?? []).map(([nome, caminho]) => <BotaoPdf key={caminho} fino caminho={caminho} nome={caminho.split("/").pop()!}>{`Baixar: ${nome}`}</BotaoPdf>)}
      </div>
      {d.aulas.map((a) => (
        <section key={a.id} className="c27-cartao" id={`aula-${a.ordem}`}>
          <header className="c27-aula-topo"><small>Aula {a.ordem}</small><h2>{a.titulo}</h2></header>
          <Video url={a.video_url} titulo={a.titulo} editar={equipe ? async (url) => { await salvarVideo({ aula: a.id }, url); recarregar(); } : undefined} />
          {(a.dados.blocos ?? []).map((b, i) => <BlocoDaAula key={i} b={b} />)}
          {a.dados.pilar && <p className="c27-pilar">Pilar do método: <b>{a.dados.pilar}</b></p>}
          {marcar && <button type="button" className={`c27-btn${feitas.includes(a.id) ? " feita" : ""}`} aria-pressed={feitas.includes(a.id)} onClick={() => marcar(a.id, !feitas.includes(a.id))}>{feitas.includes(a.id) ? "✓ Aula concluída" : "Concluir aula"}</button>}
        </section>
      ))}
      <section className="c27-cartao">
        <Tarefa rotulo="Sua tarefa" texto="Abra o mês atual e marque a data de começar a preparar." feita={feitas.includes("tarefa")} marcar={marcar ? (s) => marcar("tarefa", s) : undefined} />
        <div className="c27-campos">
          <Campo rotulo="Começo a preparar em" tipo="date" valor={respostas.comecar_preparar ?? ""} salvar={salvar && ((v) => salvar("comecar_preparar", v))} />
        </div>
        <Link className="c27-btn" href={`${ROTA}/modulo?n=${mes}`}>Abrir {MESES[mes]}</Link>
      </section>
    </>
  );
}
