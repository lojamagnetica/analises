"use client";

import { confirmar } from "@/components/Confirmar";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { MapaDoClub } from "@/components/MapaDoClub";
import { Titulo } from "@/components/Titulo";
import { SemAcesso } from "@/components/calendario2027/Pagina";
import { entrar } from "@/lib/calendario2027";
import { buscarMapa } from "@/lib/club";
import { Carregando, useDados, usePortal } from "@/lib/hub";
import { buscarCursoAberto, salvarCursoAberto } from "@/lib/curso";

import { Icone } from "@/components/Icone";
/** Quem ainda não abre os outros fundamentos vê o mapa do Club, com o 04.2 aberto. Sem acesso ao programa: a loja vê o aviso
 *  de sempre e quem não tem compra ativa vê a página do programa. */
function Vitrine({ compradora }: { compradora: boolean }) {
  const { dados } = useDados(async () => {
    const mapa = await buscarMapa();
    return { mapa, entrada: mapa || !compradora ? null : await entrar(null) };
  }, [compradora]);
  if (!dados) return <Carregando />;
  if (dados.mapa) return <MapaDoClub mapa={dados.mapa} compradora={compradora} />;
  if (dados.entrada) return <SemAcesso e={dados.entrada} />;
  return (
    <>
      <Titulo titulo="Club Lojas Magnéticas" />
      <div className="card" style={{ textAlign: "center", padding: 40 }}>
        <div><Icone nome="lock" className="tranca-grande" /></div>
        <h2 style={{ margin: "8px 0" }}>O curso abre em breve</h2>
        <p className="mudo" style={{ margin: 0 }}>A Camilla libera as aulas na próxima semana.</p>
      </div>
    </>
  );
}

/** O curso com cadeado: a loja vê o mapa até a Camilla liberar; a equipe vê o curso e o botão de liberar. */
export default function LayoutCurso({ children }: { children: React.ReactNode }) {
  const caminho = usePathname() ?? "";
  // O 04.2 (programa Calendário Estratégico) não segue o cadeado do curso: quem abre é o banco (cal_acesso).
  // O Club é sempre escuro (identidade de 29/12/2026): a classe liga os tokens escuros do globals.css.
  return <div className="club-escuro">{/^\/cursos\/calendario(\/|$)/.test(caminho) ? children : <Curso>{children}</Curso>}</div>;
}

function Curso({ children }: { children: React.ReactNode }) {
  const { portal, equipe, comprador } = usePortal();
  const [aberto, setAberto] = useState<boolean | null>(null);
  useEffect(() => { if (!comprador) buscarCursoAberto().then(setAberto); }, [comprador]);
  if (comprador) return <Vitrine compradora />;
  if (aberto === null) return <Carregando />;
  const trancado = !aberto && !equipe && portal?.tipo !== "Curso";
  if (trancado) return <Vitrine compradora={false} />;
  return (
    <>
      {equipe && !aberto && (
        <div className="aviso mb">
          O curso está fechado para as lojas de mentoria e consultoria (quem comprou só o curso continua com acesso).{" "}
          <button type="button" className="btn p peq" style={{ marginLeft: 8 }} onClick={async () => {
            if ((await confirmar("Liberar o curso para todas as lojas?"))) { await salvarCursoAberto(true); setAberto(true); }
          }}>Liberar o curso</button>
        </div>
      )}
      {equipe && aberto && (
        <p className="ajuda" style={{ textAlign: "right", margin: "0 0 8px" }}>
          Curso aberto para as lojas. <button type="button" className="link-loja" onClick={async () => {
            if ((await confirmar("Fechar o curso com cadeado para as lojas de mentoria e consultoria?"))) { await salvarCursoAberto(false); setAberto(false); }
          }}>Fechar com cadeado</button>
        </p>
      )}
      {children}
    </>
  );
}
