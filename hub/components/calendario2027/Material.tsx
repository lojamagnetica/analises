"use client";

import Link from "next/link";
import type { PropsModulo } from "@/app/(hub)/cursos/calendario/modulo/page";
import { ROTA, type Bloco } from "@/lib/calendario2027";
import { Anexos, UmAnexo } from "./Anexos";
import { BlocoDaAula } from "./Introducao";
import { BotaoPdf, Capa } from "./Partes";

const TIPOS = ["comemorativa", "feriado", "moda", "coleção", "grande evento"];
const tipoDe = (t: string) => TIPOS.findIndex((x) => t.includes(x));
export function ListaDeDatas({ datas }: { datas: [string, string, string][] }) {
  return <ul className="c27-datas">{datas.map(([dia, nome, tipo]) => <li key={dia + nome} className={`tipo-${tipoDe(tipo)}`}><strong>{dia}</strong><div><b>{nome}</b><small>{tipo}</small></div></li>)}</ul>;
}

function Beneficios({ titulo, itens }: { titulo: string; itens: [string, string, string][] }) {
  if (!itens.length) return null;
  return <><h4>{titulo}</h4><ul className="c27-banco">{itens.map(([n, t, c]) => <li key={n}><b>{n}</b><p>{t}</p><small><b>Cuidado:</b> {c}</small></li>)}</ul></>;
}

function BlocoDoMaterial({ b, p }: { b: Bloco; p: PropsModulo }) {
  switch (b.tipo) {
    case "ano": return <>
      <ul className="c27-legenda">{TIPOS.map((t, i) => <li key={t} className={`tipo-${i}`}><i />{t}</li>)}</ul>
      <div className="c27-doze">{b.itens.map(([mes, datas]) => <section key={mes}><h3>{mes}</h3><ListaDeDatas datas={datas} /></section>)}</div>
    </>;
    case "kit": return <ol className="c27-kit">{b.itens.map((k) => <li key={k.nome}>
      <b>{k.nome}</b><p>{k.texto}</p>
      <Link href={`${ROTA}/modulo?n=0#aula-${k.aula.slice(2)}`}>Usado na aula {k.aula}</Link>
      {p.d.anexos[k.anexo] && <UmAnexo a={p.d.anexos[k.anexo]} equipe={p.equipe} recarregar={p.recarregar} />}
    </li>)}</ol>;
    case "banco": return <>{b.itens.map((o) => <section key={o.titulo} className="c27-objetivo"><h3>{o.titulo}</h3><Beneficios titulo="Sem desconto" itens={o.sem} /><Beneficios titulo="Com desconto" itens={o.com} /></section>)}</>;
    default: return <BlocoDaAula b={b} />;
  }
}

/** Calendário de datas e Kit de materiais: abertos o ano inteiro, para baixar em branco ou com o exemplo preenchido. */
export function Material(p: PropsModulo) {
  const { d, equipe, recarregar } = p;
  const c = d.conteudo!, m = d.modulo!;
  const nome = m.id === 13 ? "calendario-de-datas-2027" : "kit-de-materiais";
  return (
    <>
      <Capa url={d.capa} titulo={m.titulo} />
      <section className="c27-cartao">
        <h1>{m.titulo}</h1>
        {(c.dados.blocos ?? []).map((b, i) => <BlocoDoMaterial key={i} b={b} p={p} />)}
        <Anexos ids={c.dados.anexos} d={d} equipe={equipe} recarregar={recarregar} />
        <div className="c27-linha">
          {c.pdf_branco && <BotaoPdf caminho={c.pdf_branco} nome={`${nome}.pdf`}>Baixar para preencher</BotaoPdf>}
          {c.pdf_exemplo && <BotaoPdf fino caminho={c.pdf_exemplo} nome={`${nome}-com-exemplo.pdf`}>Baixar com exemplo</BotaoPdf>}
        </div>
      </section>
    </>
  );
}
