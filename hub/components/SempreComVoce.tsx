"use client";

// O que a loja usa durante toda a mentoria (não é passo da jornada): fica sempre à mão.
import Link from "next/link";
import { useHub } from "@/lib/hub";

const ITENS = [
  { href: "/cursos", titulo: "Ferramentas", texto: "O curso da metodologia completo, para consultar quando precisar." },
  { href: "/planeje", titulo: "Planejamento do mês", texto: "O plano de cada mês: metas, ações, datas e conteúdo." },
  { href: "/reunioes", titulo: "Reuniões e encontros", texto: "As reuniões marcadas, as gravações e os resumos." },
  { href: "/recebidos", titulo: "O que você recebeu", texto: "Tudo o que a Loja Magnética já entregou para a sua loja." },
];

export function SempreComVoce() {
  // Áreas que a equipe tirou do menu desta loja somem também daqui.
  const ocultos = useHub().portal?.menu_oculto ?? [];
  const itens = ITENS.filter((i) => !ocultos.includes(i.href));
  return (
    <>
      <div className="secao">Sempre com você, em todos os passos</div>
      <div className="grade g4 mb">
        {itens.map((i) => (
          <Link key={i.href} href={i.href} className="card" style={{ textDecoration: "none", color: "inherit" }}>
            <b>{i.titulo}</b>
            <p className="mudo" style={{ margin: "4px 0 0", fontSize: "var(--fs-texto-p)" }}>{i.texto}</p>
          </Link>
        ))}
      </div>
    </>
  );
}
