"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Icone } from "@/components/Icone";
import { Simbolo } from "@/components/Simbolo";
import { ROTA, type Entrada } from "@/lib/calendario2027";
import { useHub } from "@/lib/hub";
import "./calendario2027.css";

/** A moldura do 04.2: a mesma das páginas de fundamento do Club. */
export function Pagina({ children, voltar }: { children: React.ReactNode; voltar?: boolean }) {
  const hub = useHub();
  // O gerente abre o 04.2 direto pelo acesso dele; o mapa do Club é da dona, da equipe e de quem comprou.
  const mapa = hub.comprador || hub.equipe || (!!hub.portal && !hub.gerente);
  useEffect(() => { document.title = "04.2 · Calendário estratégico"; }, []);
  return (
    <div className="c27">
      <div className="c27-topo">
        {voltar ? <Link href={ROTA} className="voltar"><Icone nome="back" tamanho={16} /> 04.2 · Calendário estratégico</Link>
          : mapa && <Link href="/cursos" className="voltar"><Icone nome="back" tamanho={16} /> {hub.comprador ? "Voltar para o início" : "Club · Pilar 04 · Marketing e Conteúdo"}</Link>}
      </div>
      {children}
    </div>
  );
}

/** Quem está logado e não tem acesso: a página do programa, sem nenhum conteúdo. */
export function SemAcesso({ e }: { e: Entrada }) {
  const p = e.programa;
  const preco = p.preco_centavos ? (p.preco_centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: p.preco_centavos % 100 ? 2 : 0 }) : null;
  return (
    <Pagina>
      <section className="c27-heroi">
        <Simbolo tamanho={54} />
        <h1>Calendário <em>Estratégico</em> Lojas de Moda 2027</h1>
        <p>Guia para planejar e colocar na rua a campanha de cada mês da sua multimarca.</p>
      </section>
      <section className="c27-cartao">
        <h2>Sua loja não precisa de mais uma promoção. Precisa de <em>campanha.</em></h2>
        <p>Campanha tem objetivo, número e data pra começar e pra acabar.</p>
        <p>Aqui você tem o ano inteiro: uma campanha por mês, com duas opções pra você escolher a que serve pra sua loja hoje.</p>
        {p.publicado_venda && p.link_compra
          ? <a className="c27-btn grande" href={p.link_compra}>Quero o programa{preco ? ` por ${preco}` : ""}</a>
          : <p className="c27-breve">As vendas abrem em breve.</p>}
      </section>
    </Pagina>
  );
}
