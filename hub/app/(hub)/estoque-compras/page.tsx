"use client";

import Link from "next/link";
import { useState } from "react";
import { Icone } from "@/components/Icone";
import { Titulo } from "@/components/Titulo";
import { usePortal } from "@/lib/hub";
import { liberarArea } from "@/lib/liberacoes";

// Estoque e compras: a entrada da área. Segue o cadeado da PRÓPRIA loja (portais.menu_trancado): liberou a área para
// a loja, a entrada abre para ela, com o caminho para cada parte. Nada de cadeado global por cima de área liberada.
export default function EstoqueCompras() {
  const { portal, equipe, recarregar } = usePortal();
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const trancada = (portal.menu_trancado ?? []).includes("estoque");

  if (trancada) return (
    <>
      <Titulo titulo="Estoque e compras" sub="O estoque da loja, o diagnóstico e o guia de compras." />
      <div className="card" style={{ textAlign: "center", padding: 40 }}>
        <div><Icone nome="lock" className="tranca-grande" /></div>
        <h2 style={{ margin: "8px 0" }}>Área ainda com cadeado nesta loja</h2>
        <p className="mudo" style={{ margin: 0 }}>A Camilla libera esta área quando ela estiver pronta para a sua loja.</p>
        {equipe && (
          <button type="button" className="btn p peq mt" disabled={ocupado} onClick={async () => {
            setErro(""); setOcupado(true);
            try { await liberarArea(portal.id, "estoque"); recarregar(); } catch (e) { setErro((e as Error).message); }
            setOcupado(false);
          }}>Liberar a área para esta loja</button>
        )}
        {erro && <div className="aviso mt">{erro}</div>}
      </div>
    </>
  );

  const partes = [
    { href: "/estoque", icone: "chart", titulo: "Diagnóstico do estoque", texto: "Quanto você tem, quantos meses de venda isso dá, o que está parado e o que mais vende." },
    { href: "/estoque#otb", icone: "calc", titulo: "Guia de compras (OTB)", texto: "Quanto comprar em cada mês sem encher o estoque." },
    { href: "/estoque-compras/relatorios", icone: "folder", titulo: "Mandar o estoque atualizado", texto: "O relatório de estoque sobe só aqui, em Relatórios de estoque, e alimenta tudo de uma vez." },
    { href: "/personalizacao/etapa?n=8", icone: "folder", titulo: "O que o Hub já recebeu", texto: "Cada relatório que entrou, quando e o que a análise fez com ele." },
  ];
  return (
    <>
      <Titulo titulo="Estoque e compras" sub="O estoque da loja, o diagnóstico e o guia de compras." />
      <div className="grade g2">
        {partes.map((p) => (
          <Link key={p.href} href={p.href} className="card card-borda" style={{ ["--c" as string]: "var(--orange)", textDecoration: "none", color: "inherit" }}>
            <b className="linha" style={{ gap: 8 }}><Icone nome={p.icone} /> {p.titulo}</b>
            <p className="mudo" style={{ margin: "6px 0 0" }}>{p.texto}</p>
          </Link>
        ))}
      </div>
    </>
  );
}
