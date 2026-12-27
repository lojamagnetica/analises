"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Simbolo } from "@/components/Simbolo";
import { ROTA, type Entrada } from "@/lib/calendario2027";
import "./calendario2027.css";

/** A moldura do programa: a paleta e as letras valem só aqui dentro. */
export function Pagina({ children, voltar }: { children: React.ReactNode; voltar?: boolean }) {
  useEffect(() => { document.title = "Calendário Estratégico 2027"; }, []);
  return (
    <div className="c27">
      <div className="c27-topo">
        <Link href={ROTA} className="c27-marca"><Simbolo tamanho={26} /><span>Calendário <em>Estratégico</em> 2027</span></Link>
        {voltar && <Link href={ROTA} className="c27-voltar">Todos os módulos</Link>}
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
