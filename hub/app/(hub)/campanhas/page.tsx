"use client";

// Campanhas (piloto): todas as campanhas da loja num lugar só. Cada uma abre a campanha (Antes e Semanas) e os materiais dela.
import Link from "next/link";
import { statusCampanha } from "@/lib/acoes-mes";
import { useEffect } from "react";
import { Titulo } from "@/components/Titulo";
import { Carregando, useDados, useEscondida, useLojaFoco, usePortal } from "@/lib/hub";
import { dataCurta, hoje } from "@/lib/formato";
import { buscarCampanhas, campanhaEmFoco, daLojaMarcada, type Campanha } from "@/lib/campanha";
import { campanhaAtivada, campanhaNoFoco } from "@/lib/acoes-mes";
import { CampanhasMapa } from "@/components/CampanhaVitrine";

export default function Campanhas() {
  const { portal, equipe } = usePortal();
  const escondida = useEscondida();
  useEffect(() => { document.title = "Campanha do mês · magnética.hub"; }, []);
  const [lojaFoco] = useLojaFoco();
  // Trava de loja: só as campanhas da loja marcada e as das lojas juntas.
  const { dados } = useDados(async () => (await buscarCampanhas(portal.id)).filter((c) => daLojaMarcada(c, lojaFoco)), [portal.id, lojaFoco]);
  if (dados === undefined) return <Carregando />;
  const lista = dados ?? [];
  const dia = hoje();
  // Status único: "Agora" é a campanha em foco, escolhida pela MESMA função do Início e do Mural (campanhaEmFoco).
  // A primeira de "Agora" é a do Início e do Mural; as outras no foco (ex.: lojas juntas + a loja) vêm depois.
  const foco = campanhaEmFoco(lista, lojaFoco, equipe, dia);
  const agora = foco ? [foco, ...lista.filter((c) => c !== foco && campanhaNoFoco(c, campanhaAtivada(c, equipe), dia))] : [];
  const proximas = lista.filter((c) => !agora.includes(c) && c.fim >= dia);
  const passadas = lista.filter((c) => c.fim < dia).reverse();
  return (
    <>
      <Titulo titulo="Campanha do mês" voltar={{ href: "/inicio", rotulo: "Início" }}
        sub="Cada campanha com o passo a passo e os materiais dela: o que imprimir, o que postar e o que mandar no grupo." />
      {/* Construir a campanha (o Planejador) abre daqui e do Calendário anual; o Link da Bio, também daqui. */}
      <div className="linha mb" style={{ gap: 8, flexWrap: "wrap" }}>
        {!escondida("/campanha/calendario") && <Link className="btn s peq" href="/campanha/calendario">Calendário anual de Ações estratégicas</Link>}
        {!escondida("/campanha/planejar") && <Link className="btn s peq" href="/campanha/planejar">Construir uma campanha</Link>}
        <Link className="btn s peq" href="/conteudo/bio">Link da Bio</Link>
      </div>
      {lista.length > 0 && portal.area_campanhas && <CampanhasMapa lista={lista} hoje={dia} />}
      {!lista.length && <div className="card"><p className="mudo" style={{ margin: 0 }}>Nenhuma campanha ainda. Quando a Camilla liberar a primeira, ela aparece aqui.</p></div>}
      {agora.length > 0 && <><div className="secao">Agora</div>{agora.map((c) => <Cartao key={c.id} c={c} destaque equipe={equipe} />)}</>}
      {proximas.length > 0 && <><div className="secao mt">Próximas</div>{proximas.map((c) => <Cartao key={c.id} c={c} equipe={equipe} />)}</>}
      {passadas.length > 0 && <><div className="secao mt">Já aconteceram</div>{passadas.map((c) => <Cartao key={c.id} c={c} equipe={equipe} />)}</>}
    </>
  );
}

function Cartao({ c, destaque, equipe }: { c: Campanha; destaque?: boolean; equipe: boolean }) {
  const mats = c.materiais?.length ?? 0;
  return (
    <Link href={`/campanha?id=${c.id}`} className="card card-borda mb" style={{ ["--c" as string]: destaque ? "var(--red)" : "var(--line)", display: "block", color: "inherit", textDecoration: "none" }}>
      <div className="linha entre" style={{ alignItems: "flex-start" }}>
        <div style={{ minWidth: 0 }}>
          <b style={{ fontSize: "var(--fs-cartao)" }}>{c.nome}</b>
          <div className="mudo" style={{ fontSize: "var(--fs-apoio)" }}>{dataCurta(c.inicio).slice(0, 5)} a {dataCurta(c.fim).slice(0, 5)}{mats ? ` · ${mats} ${mats === 1 ? "material" : "materiais"}` : ""}</div>
        </div>
        <span className="linha" style={{ gap: 6 }}>
          {equipe && c.status === "rascunho" && <span className="selo espera">rascunho</span>}
          {(() => { const st = statusCampanha(c, campanhaAtivada(c)); return <span className={`selo ${st.classe}`} data-status-campanha>{st.texto}</span>; })()}
        </span>
      </div>
      {c.chamada && <p style={{ margin: "8px 0 0", fontSize: "var(--fs-texto-p)" }}>{c.chamada}</p>}
      <span className="btn s peq mt">Abrir a campanha e os materiais →</span>
    </Link>
  );
}
