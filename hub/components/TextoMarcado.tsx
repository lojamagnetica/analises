// Texto do agente com marcação simples de markdown (**negrito**, # títulos, - listas): mostra a formatação, nunca os símbolos.
import { Fragment } from "react";

function negrito(linha: string) {
  return linha.split(/(\*\*[^*]+\*\*)/g).map((p, i) => (/^\*\*[^*]+\*\*$/.test(p) ? <b key={i}>{p.slice(2, -2)}</b> : <Fragment key={i}>{p.replace(/\*\*/g, "")}</Fragment>));
}

export function TextoMarcado({ texto }: { texto: string }) {
  const linhas = (texto ?? "").split("\n");
  return (
    <>
      {linhas.map((l, i) => {
        const t = l.match(/^\s{0,3}#{1,6}\s+(.*)$/);
        const item = l.match(/^\s*[-*•]\s+(.*)$/);
        const conteudo = t ? <b>{negrito(t[1])}</b> : item ? <>• {negrito(item[1])}</> : negrito(l);
        return <Fragment key={i}>{conteudo}{i < linhas.length - 1 && "\n"}</Fragment>;
      })}
    </>
  );
}
