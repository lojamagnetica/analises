"use client";

import type { PropsModulo } from "@/app/(hub)/cursos/calendario/modulo/page";
import { BlocoDaAula } from "./Introducao";
import { BotaoPdf, Capa } from "./Partes";

/** Calendário de datas e Kit de materiais: abertos o ano inteiro, para baixar em branco ou com o exemplo preenchido. */
export function Material({ d }: PropsModulo) {
  const c = d.conteudo!, m = d.modulo!;
  const nome = m.id === 13 ? "calendario-de-datas-2027" : "kit-de-materiais";
  return (
    <>
      <Capa url={d.capa} titulo={m.titulo} />
      <section className="c27-cartao">
        <h1>{m.titulo}</h1>
        {(c.dados.blocos ?? []).map((b, i) => <BlocoDaAula key={i} b={b} />)}
        <div className="c27-linha">
          {c.pdf_branco && <BotaoPdf caminho={c.pdf_branco} nome={`${nome}.pdf`}>Baixar para preencher</BotaoPdf>}
          {c.pdf_exemplo && <BotaoPdf fino caminho={c.pdf_exemplo} nome={`${nome}-com-exemplo.pdf`}>Baixar com exemplo</BotaoPdf>}
        </div>
      </section>
    </>
  );
}
