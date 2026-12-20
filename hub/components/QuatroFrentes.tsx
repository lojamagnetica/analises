"use client";

// As 4 frentes da loja com número, frase e estado da fonte (visão por loja da equipe e Mural).
// Nunca zero falso: sem fonte, a frente mostra o caminho de ativação.
import Link from "next/link";
import { Icone } from "@/components/Icone";
import { Carregando, useDados, useLojaFocoDe } from "@/lib/hub";
import { buscarFrentes, type Card } from "@/lib/frentes";
import { AJUDA_ESTADO, NOME_ESTADO, type EstadoFonte } from "@/lib/fontes";

const ICONE: Record<Card["frente"], string> = { vendas: "chart", produtos: "tag", estoque: "box", crediario: "calc", clientes: "users", conteudo: "insta" };

export function SeloFonte({ estado }: { estado: EstadoFonte }) {
  return <span className={`selo-fonte ${estado}`} title={AJUDA_ESTADO[estado]}>{NOME_ESTADO[estado]}</span>;
}

export function QuatroFrentes({ portalId, comoLoja = false }: { portalId: string; comoLoja?: boolean }) {
  // A loja marcada no seletor manda na frente inteira (na visão da equipe, sem seletor, vale a empresa).
  const loja = useLojaFocoDe(portalId);
  const { dados: r } = useDados(() => buscarFrentes(portalId, loja).catch((e: Error) => e.message), [portalId, loja]);
  if (r == null) return <Carregando />;
  if (typeof r === "string") return <div className="aviso">Não deu para montar os números agora. Atualize a página.</div>;
  return (
    <div className="frentes">
      {r.map((c) => (
        <div key={c.frente} className={`frente${c.numero == null ? " vazia" : ""}`}>
          <div className="linha entre" style={{ gap: 8, alignItems: "center" }}>
            <span className="frente-titulo"><Icone nome={ICONE[c.frente]} />{c.titulo}</span>
            <SeloFonte estado={c.estado} />
          </div>
          <div className="frente-numero">{c.numero ?? "—"}</div>
          <p className="frente-frase">{c.frase}</p>
          {c.detalhe && <small className="mudo">{c.detalhe}</small>}
          {!comoLoja && <Link className="link-loja frente-link" href={c.link}>{c.numero == null ? "Ver como ativar" : "Abrir"}</Link>}
        </div>
      ))}
    </div>
  );
}
