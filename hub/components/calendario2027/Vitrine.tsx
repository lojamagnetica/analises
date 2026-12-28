"use client";

// Vitrine em fileiras (aprovada pela Camilla em 28/12/2026): capas verticais por área. A mesma peça monta o início de quem comprou,
// o Calendário dentro do Club das mentoradas e o 04.2. Dois sinais diferentes: relógio = ainda vai abrir; cadeado = só com o Club.
import Link from "next/link";
import { useRef, useState } from "react";
import { Icone } from "@/components/Icone";
import { Simbolo } from "@/components/Simbolo";
import { ROTA, abertoNaVisao, mesAtual, quandoAbre, totalDeEtapas, type Acesso, type DadosDoInicio, type Modulo } from "@/lib/calendario2027";
import { BASE } from "@/lib/config";
import { hoje } from "@/lib/formato";
import type { useHub } from "@/lib/hub";
import "./vitrine.css";

export type FotoDoClub = "abajur" | "arara" | "atendimento" | "blazer" | "cafe" | "escritorio" | "livros" | "museu";

export function CapaVertical({ titulo, topo, foto, cor = "vinho", giro = 0, selo, apagada, progresso = 0 }: {
  titulo: string; topo: string; foto?: FotoDoClub; cor?: string; giro?: number; selo?: "lock" | "relogio" | null; apagada?: boolean; progresso?: number;
}) {
  return (
    <span className={`cv-capa cv-${foto ? "foto" : cor}${apagada ? " apagada" : ""}`}>
      {foto
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={`${BASE}/curso/club-${foto}.jpg`} alt="" className={`cv-img cv-img-${foto}`} loading="lazy" />
        : <span className="cv-ima" style={{ transform: `rotate(${giro}deg)` }}><Simbolo /></span>}
      <span className="cv-topo">{topo}</span>
      {selo && <span className={`cv-selo ${selo}`}><Icone nome={selo} tamanho={17} /></span>}
      <span className="cv-tit">{titulo}</span>
      {progresso > 0 && <i className="cv-prog" style={{ width: `${Math.min(progresso, 1) * 100}%` }} />}
    </span>
  );
}

/** Uma fileira de capas, com setas e "Ver tudo". */
export function Fileira({ olho, titulo, texto, children, abaixo }: { olho?: string; titulo: string; texto?: string | null; children: React.ReactNode; abaixo?: React.ReactNode }) {
  const trilho = useRef<HTMLDivElement>(null);
  const [tudo, setTudo] = useState(false);
  const mover = (d: number) => {
    const t = trilho.current;
    t?.scrollBy({ left: d * t.clientWidth * 0.8, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  return (
    <section className="cv-fileira">
      <div className="cv-cab">
        <div>{olho && <small>{olho}</small>}<h2>{titulo}</h2>{texto && <p>{texto}</p>}</div>
        <div className="cv-acoes">
          <button type="button" className="cv-tudo" aria-expanded={tudo} onClick={() => setTudo(!tudo)}>{tudo ? "Ver em fileira" : "Ver tudo"}</button>
          {!tudo && <>
            <button type="button" className="cv-seta" aria-label={`Voltar em ${titulo}`} onClick={() => mover(-1)}><Icone nome="back" tamanho={18} /></button>
            <button type="button" className="cv-seta vai" aria-label={`Avançar em ${titulo}`} onClick={() => mover(1)}><Icone nome="back" tamanho={18} /></button>
          </>}
        </div>
      </div>
      <div className={`cv-trilho${tudo ? " tudo" : ""}`} ref={trilho}>{children}</div>
      {abaixo}
    </section>
  );
}

const CORES = ["vinho", "limao", "rosa", "tinta"];
/** A cara de cada parte do programa: a introdução e o kit com foto; os meses na cor do ciclo; o calendário de datas em verde-claro. */
export function CapaDoModulo({ m, fechado, progresso }: { m: Modulo; fechado: boolean; progresso?: number }) {
  const comum = { selo: fechado ? "relogio" as const : null, progresso };
  if (m.id === 0) return <CapaVertical titulo="Comece aqui" topo="Primeiro passo" foto="livros" {...comum} />;
  if (m.id === 14) return <CapaVertical titulo={m.titulo} topo="Para copiar e usar" foto="arara" {...comum} />;
  if (m.id > 12) return <CapaVertical titulo={m.titulo} topo="Para o ano inteiro" cor="claro" giro={90} {...comum} />;
  const ciclo = m.ciclo ?? 1;
  return <CapaVertical titulo={m.titulo} topo={`Ciclo ${ciclo}`} cor={CORES[ciclo - 1]} giro={((m.id - 1) % 3) * 45} {...comum} />;
}

type Hub = ReturnType<typeof useHub>;
/** Quem está vendo e o que está aberto para essa pessoa (no "ver como a loja", a regra do banco repetida na tela). */
export function visaoDoPrograma(d: DadosDoInicio, hub: Hub) {
  const comoLoja = hub.equipe && hub.comoLoja;
  const visto: Acesso = comoLoja ? (hub.comprador ? "comprador" : "mentorado") : d.acesso;
  const abre = (m: Modulo) => d.prontos.includes(m.id) && (comoLoja ? abertoNaVisao(m, hub.comprador, hoje()) : d.abertos.includes(m.id));
  return { visto, abre };
}

export function CartaoDoModulo({ m, d, hub, children }: { m: Modulo; d: DadosDoInicio; hub: Hub; children?: React.ReactNode }) {
  const { visto, abre } = visaoDoPrograma(d, hub), aberto = abre(m);
  const feitas = d.progresso[m.id]?.length ?? 0, total = m.id === 0 ? d.totalIntro : totalDeEtapas(m.id);
  const texto = m.id === 0 ? "As aulas para montar uma campanha do zero" : m.resumo;
  const corpo = (
    <>
      <CapaDoModulo m={m} fechado={!aberto} progresso={total ? feitas / total : 0} />
      {texto && <span className="cv-texto">{texto}</span>}
      <span className={`cv-estado${aberto ? " aberto" : ""}`}>
        {!aberto || (visto === "equipe" && m.situacao === "cadeado") ? quandoAbre(m, visto, hoje()) : !total || !feitas ? "Aberto" : feitas >= total ? "✓ Concluído" : `${feitas} de ${total}`}
      </span>
    </>
  );
  return (
    <div className={`cv-item c27-modulo${aberto ? "" : " fechado"}`}>
      {aberto ? <Link className="cv-cartao" href={`${ROTA}/modulo?n=${m.id}`}>{corpo}</Link> : <div className="cv-cartao" aria-disabled="true">{corpo}</div>}
      {children}
    </div>
  );
}

/** A campanha do mês, com as opções. Só aparece com o mês aberto. */
export function MesParaFazer({ d, hub, escuro }: { d: DadosDoInicio; hub: Hub; escuro?: boolean }) {
  const m = d.modulos.find((x) => x.id === mesAtual(hoje()));
  if (!m || !visaoDoPrograma(d, hub).abre(m)) return null;
  return (
    <div className={`cv-agora${escuro ? " escuro" : ""}`}>
      <small>Para fazer agora</small>
      <b>Campanha de {m.titulo.toLowerCase()}</b>
      {!escuro && <p>Escolha a opção que serve para a sua loja hoje.</p>}
      {!escuro && d.opcoesDoMes.length > 0 && <ul>{d.opcoesDoMes.map((o) => <li key={o.letra}><strong>Opção {o.letra}:</strong> {o.nome}</li>)}</ul>}
      <Link className="cv-btn" href={`${ROTA}/modulo?n=${m.id}`}>Abrir {m.titulo.toLowerCase()}</Link>
    </div>
  );
}

/** O programa como complemento do 04.2, dentro do Club da mentorada: sem oferta de venda. */
export function ProgramaNoClub({ d, hub }: { d: DadosDoInicio; hub: Hub }) {
  return (
    <div className="cv-complemento">
      <Fileira olho="Complemento do 04.2, já incluído no seu Club" titulo="Calendário Estratégico 2027" texto="A campanha de cada mês, para usar junto com o fundamento de Marketing e Conteúdo.">
        {d.modulos.map((m) => <CartaoDoModulo key={m.id} m={m} d={d} hub={hub} />)}
      </Fileira>
    </div>
  );
}
