"use client";

import Link from "next/link";
import { useState } from "react";
import { Icone } from "@/components/Icone";
import { CapaVertical, CartaoDoModulo, Fileira, MesParaFazer, ProgramaNoClub, type FotoDoClub } from "@/components/calendario2027/Vitrine";
import { ROTA, buscarInicio } from "@/lib/calendario2027";
import { FUNDAMENTO_DO_CALENDARIO, PAGINA_DO_CLUB, type ModuloDoMapa } from "@/lib/club";
import { BASE } from "@/lib/config";
import { Carregando, useDados, useHub } from "@/lib/hub";

type Cartao = { chave: string; nome: string; titulo: string; topo: string; texto: string | null; foto: FotoDoClub };
type Pilar = { id: string; olho: string; nome: string; texto: string | null; cartoes: Cartao[] };

const FOTOS: FotoDoClub[][] = [
  ["abajur", "escritorio", "arara", "museu", "livros"],
  ["blazer", "cafe", "atendimento", "escritorio", "abajur"],
  ["livros", "atendimento", "cafe", "arara"],
  ["blazer", "museu", "museu", "escritorio", "livros"],
];

/** Os pilares do Club em fileiras: as boas-vindas abrem o primeiro e o Manual fecha o último. */
function pilares(mapa: ModuloDoMapa[]): Pilar[] {
  const inicio = mapa.find((m) => m.id === "aula-0"), fim = mapa.find((m) => m.id === "encerramento");
  const meio = mapa.filter((m) => m !== inicio && m !== fim);
  return meio.map((m, i) => {
    const [rotulo, nome] = m.titulo.includes(" · ") ? m.titulo.split(" · ") : ["", m.titulo];
    const lista: Omit<Cartao, "foto">[] = [
      ...(i === 0 && inicio ? [{ chave: inicio.id, nome: "Boas-vindas e mentalidade", titulo: "Boas-vindas e mentalidade", topo: "Boas-vindas", texto: inicio.promessa }] : []),
      ...m.fundamentos.map((f) => ({ chave: f.codigo, nome: `${f.codigo} · ${f.titulo}`, titulo: f.titulo, topo: f.codigo, texto: f.promessa ?? m.promessa })),
      ...m.bonus.map((b) => ({ chave: b, nome: b.replace("Bônus · ", ""), titulo: b.replace("Bônus · ", ""), topo: "Bônus", texto: `Bônus de ${nome}` })),
      ...(i === meio.length - 1 && fim ? [{ chave: fim.id, nome: "Manual da sua Loja Magnética", titulo: "Manual da loja", topo: "Encerramento", texto: "O jeito de a sua loja funcionar, por escrito" }] : []),
    ];
    const fotos = FOTOS[i % FOTOS.length];
    return { id: m.id, olho: rotulo.replace("Módulo", "Pilar"), nome, texto: m.promessa, cartoes: lista.map((c, n) => ({ ...c, foto: fotos[n % fotos.length] })) };
  });
}

const ConhecerClub = () => (PAGINA_DO_CLUB ? <a className="cv-btn" href={PAGINA_DO_CLUB}>Conhecer o Club</a> : null);

/** Uma fileira do Club: só o 04.2 é link. Tocar numa capa fechada conta o que é aquela área; aula e arquivo nunca saem por aqui. */
function PilarDoClub({ p, compradora }: { p: Pilar; compradora: boolean }) {
  const [sel, setSel] = useState<string | null>(null);
  const c = p.cartoes.find((x) => x.chave === sel);
  return (
    <Fileira olho={p.olho} titulo={p.nome} texto={p.texto} abaixo={c && (
      <div className="cv-detalhe" role="status">
        <div><b>{c.nome}</b>{c.texto && <p>{c.texto}</p>}<small>{compradora ? "Parte do Club Lojas Magnéticas" : "Abre em breve no seu Club."}</small></div>
        {compradora && <ConhecerClub />}
      </div>
    )}>
      {p.cartoes.map((x) => x.chave === FUNDAMENTO_DO_CALENDARIO ? (
        <div key={x.chave} className="cv-item">
          <Link className="cv-cartao" href={ROTA} data-aberto>
            <CapaVertical titulo={x.titulo} topo={x.topo} />
            <span className="cv-texto">O programa Lojas de Moda 2027</span>
            <span className="cv-estado aberto">{compradora ? "Você já tem" : "Já aberto"}</span>
          </Link>
        </div>
      ) : (
        <div key={x.chave} className="cv-item">
          <button type="button" className={`cv-cartao${sel === x.chave ? " marcado" : ""}`} data-vitrine aria-expanded={sel === x.chave} onClick={() => setSel(sel === x.chave ? null : x.chave)}>
            <CapaVertical titulo={x.titulo} topo={x.topo} foto={x.foto} selo={compradora ? "lock" : "relogio"} apagada={compradora} />
            {x.texto && <span className="cv-texto">{x.texto}</span>}
            <span className="cv-estado">{compradora ? "Abre com o Club" : "Abre em breve"}</span>
          </button>
        </div>
      ))}
    </Fileira>
  );
}

/** Quem comprou o programa: ele é o produto principal, aberto, e o Club vem embaixo com cadeado.
 *  Mentorada com o Club ainda fechado: o Club é dela e o programa entra como complemento do 04.2. */
export function MapaDoClub({ mapa, compradora }: { mapa: ModuloDoMapa[]; compradora: boolean }) {
  const hub = useHub();
  const { dados: d } = useDados(() => buscarInicio(hub.portal?.id ?? null, false), [hub.portal?.id]);
  if (!d) return <Carregando />;
  const lista = pilares(mapa);
  const total = mapa.reduce((s, m) => s + m.fundamentos.length, 0);
  const meses = d.modulos.filter((m) => m.id >= 1 && m.id <= 12), fixos = d.modulos.filter((m) => m.id < 1 || m.id > 12);
  return (
    <div className="mapa-club">
      <section className="cv-heroi">
        <div className="cv-heroi-txt">
          <small>{compradora ? "Seu programa" : "Seu Club"}</small>
          {compradora ? <h1>Calendário Estratégico Lojas de Moda 2027</h1> : <h1>Club Lojas Magnéticas</h1>}
          <p>{compradora
            ? "O ano da sua loja planejado: uma campanha por mês, com opções para você escolher a que serve para a sua loja hoje."
            : `${total} fundamentos para a sua loja sair do improviso e funcionar com processo, com ou sem você na loja.`}</p>
          {compradora ? <Link className="cv-btn neon" href={`${ROTA}/modulo?n=0`}>Começar agora</Link> : <MesParaFazer d={d} hub={hub} escuro />}
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`${BASE}/curso/camilla-banner.jpg`} alt="Camilla Ribeiro" />
      </section>

      {compradora ? (
        <>
          <section className="cv-fileira">
            <div className="cv-cab"><div><h2>Comece por aqui</h2></div></div>
            <div className="cv-inicio">
              <div className="cv-trilho">{fixos.map((m) => <CartaoDoModulo key={m.id} m={m} d={d} hub={hub} />)}</div>
              <MesParaFazer d={d} hub={hub} />
            </div>
          </section>
          <Fileira olho="12 campanhas em 4 ciclos" titulo="O seu ano, mês a mês" texto="Cada mês abre antes da campanha, com tempo para preparar.">
            {meses.map((m) => <CartaoDoModulo key={m.id} m={m} d={d} hub={hub} />)}
          </Fileira>
          <section className="cv-faixa">
            <div>
              <h2>O Calendário é uma parte do Club Lojas Magnéticas</h2>
              <p>Você já planeja a campanha do mês. No Club, ela trabalha junto com os números, a equipe, o pós-venda e o perfil da sua loja: {total} fundamentos em {lista.length} pilares.</p>
            </div>
            <div className="cv-faixa-lado"><ConhecerClub /><span><Icone nome="lock" tamanho={18} /> Tudo com este cadeado abre com o Club</span></div>
          </section>
        </>
      ) : (
        <>
          <ProgramaNoClub d={d} hub={hub} />
          <div className="cv-titulao"><h2>Os {lista.length} pilares do seu Club</h2><p>Os outros fundamentos abrem em breve.</p></div>
        </>
      )}
      {lista.map((p) => <PilarDoClub key={p.id} p={p} compradora={compradora} />)}
    </div>
  );
}
