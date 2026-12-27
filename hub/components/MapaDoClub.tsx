"use client";

import Link from "next/link";
import { CapaCurso } from "@/components/CapaCurso";
import { Icone } from "@/components/Icone";
import { ROTA } from "@/lib/calendario2027";
import { FUNDAMENTO_DO_CALENDARIO, type ModuloDoMapa } from "@/lib/club";
import { BASE } from "@/lib/config";
import { pilarDe } from "@/lib/curso";

type Cartao = { chave: string; codigo: string; titulo: string; topo: string; texto?: string | null; pilar?: string };

/** O mapa inteiro do Club com um lugar só aberto, o 04.2. O resto é vitrine: não é link, não tem aula nem arquivo. */
export function MapaDoClub({ mapa, compradora }: { mapa: ModuloDoMapa[]; compradora: boolean }) {
  const selo = compradora ? "Parte do Club Lojas Magnéticas" : "Abre em breve";
  const cartoes = (m: ModuloDoMapa): Cartao[] => [
    ...(m.id === "aula-0" ? [{ chave: m.id, codigo: "00", titulo: "Boas-vindas e mentalidade", topo: "Módulo 00" }] : []),
    ...m.fundamentos.map((f) => ({ chave: f.codigo, codigo: f.codigo, titulo: f.titulo, topo: `Pilar ${pilarDe(f.codigo)}`, texto: f.promessa, pilar: pilarDe(f.codigo) })),
    ...m.bonus.map((b) => ({ chave: b, codigo: "+", titulo: b.replace("Bônus · ", ""), topo: "Bônus" })),
    ...(m.id === "encerramento" ? [{ chave: m.id, codigo: "16", titulo: "Manual da loja", topo: "Encerramento" }] : []),
  ];
  return (
    <div className="mapa-club">
      <section className="mb-hero mb-vitrine">
        <div className="mb-hero-txt">
          <span className="mb-olho">Método Lojas Magnéticas</span>
          <h1>Club<br /><b>Lojas Magnéticas</b></h1>
          <p>16 fundamentos para a sua loja sair do improviso e funcionar com processo, com ou sem você na loja.</p>
          <Link href={ROTA} className="mb-segue">
            <span className="mb-segue-play"><Icone nome="play" /></span>
            <span className="mb-segue-txt">
              <small>{compradora ? "Seu acesso" : "Já aberto"}</small>
              <b>{FUNDAMENTO_DO_CALENDARIO} · Calendário estratégico</b>
              <em>O programa Lojas de Moda 2027: uma campanha por mês, o ano inteiro</em>
            </span>
            <span className="mb-segue-botao">Abrir →</span>
          </Link>
        </div>
        <div className="mb-hero-foto">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`${BASE}/curso/camilla-banner.jpg`} alt="Camilla Ribeiro" />
          <span className="mb-hero-assina"><b>Camilla Ribeiro</b>Club Lojas Magnéticas</span>
        </div>
      </section>
      {mapa.map((m) => {
        const [rotulo, nome] = m.titulo.includes(" · ") ? m.titulo.split(" · ") : ["", m.titulo];
        return (
          <section key={m.id}>
            <div className="mb-secao"><div><h2>{rotulo && <small>{rotulo}</small>}{nome}</h2>{m.promessa && <p>{m.promessa}</p>}</div></div>
            <div className="mb-linha">
              {cartoes(m).map((c) => {
                const aberto = c.chave === FUNDAMENTO_DO_CALENDARIO;
                const corpo = (
                  <>
                    <CapaCurso codigo={c.codigo} titulo={c.titulo} topo={c.topo} pilar={c.pilar} bloqueado={!aberto} />
                    <div className="mb-card-corpo">
                      <b>{c.titulo}</b>
                      {c.texto && <small>{c.texto}</small>}
                      <span className={`mb-estado${aberto ? " atual" : ""}`}>{aberto ? "Aberto: entrar no programa" : selo}</span>
                    </div>
                  </>
                );
                return aberto ? <Link key={c.chave} href={ROTA} className="mb-card atual">{corpo}</Link> : <div key={c.chave} className="mb-card" data-vitrine>{corpo}</div>;
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
