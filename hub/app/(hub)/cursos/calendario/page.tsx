"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { avisar, confirmar } from "@/components/Confirmar";
import { Icone } from "@/components/Icone";
import { Pagina, SemAcesso } from "@/components/calendario2027/Pagina";
import { Capa } from "@/components/calendario2027/Partes";
import { BarraDoRascunho, useVerRascunho } from "@/components/calendario2027/Rascunho";
import { CICLOS, ROTA, abertoNaVisao, buscarInicio, mesAtual, mudarCadeado, publicarParaMentorados, quandoAbre, totalDeEtapas, type Modulo } from "@/lib/calendario2027";
import { buscarCursoAberto } from "@/lib/curso";
import { hoje } from "@/lib/formato";
import { Carregando, useDados, useHub } from "@/lib/hub";

export default function Inicio() {
  const hub = useHub();
  const ver = useVerRascunho();
  const { dados: d, recarregar } = useDados(() => buscarInicio(hub.portal?.id ?? null, ver.rascunho), [hub.portal?.id, ver.rascunho]);
  // A missão e a prova do 04.2 continuam na trilha do Club, para quem já tem a trilha aberta.
  const [curso, setCurso] = useState(false);
  useEffect(() => { if (hub.portal && !hub.gerente) buscarCursoAberto().then((a) => setCurso(a || hub.equipe || hub.portal?.tipo === "Curso")); }, [hub.portal, hub.gerente, hub.equipe]);
  const [mexendo, setMexendo] = useState(false);
  if (!d) return <Carregando />;
  if (d.acesso === "nenhum") return <SemAcesso e={d} />;
  // Publicar e tirar o cadeado é só de quem aprova (a Camilla), fora do "ver como a loja".
  const comoLoja = hub.equipe && hub.comoLoja, visto = comoLoja ? (hub.comprador ? "comprador" : "mentorado") : d.acesso;
  const comanda = hub.aprova && !hub.comoLoja;
  const abre = (m: Modulo) => d.prontos.includes(m.id) && (hub.equipe && hub.comoLoja ? abertoNaVisao(m, hub.comprador, hoje()) : d.abertos.includes(m.id));
  const agora = d.modulos.find((m) => m.id === mesAtual(hoje()));
  const meses = d.modulos.filter((m) => m.id >= 1 && m.id <= 12);
  const mesesFeitos = meses.filter((m) => (d.progresso[m.id]?.length ?? 0) >= totalDeEtapas(m.id)).length;

  async function mudar(acao: () => Promise<void>) {
    setMexendo(true);
    try { await acao(); recarregar(); } catch (e) { avisar(e instanceof Error ? e.message : String(e)); }
    setMexendo(false);
  }

  const cartao = (m: Modulo) => {
    const feitas = d.progresso[m.id]?.length ?? 0, total = m.id === 0 ? d.totalIntro : totalDeEtapas(m.id);
    const corpo = (
      <>
        <Capa url={m.capa ? d.capas[m.capa] : ""} titulo={[m.titulo, m.resumo].filter(Boolean).join(": ")} />
        <div className="c27-pe">
          <b>{m.titulo}</b>
          {!abre(m) || (visto === "equipe" && m.situacao === "cadeado") ? <span className="c27-cadeado"><Icone nome="lock" tamanho={15} /> {quandoAbre(m, visto, hoje())}</span>
            : !total ? <span>Abrir</span> : feitas >= total ? <span>✓ Concluído</span> : feitas ? <span>{feitas} de {total}</span> : <span>Abrir</span>}
        </div>
      </>
    );
    return (
      <div key={m.id} className={`c27-modulo${abre(m) ? "" : " fechado"}`}>
        {abre(m) ? <Link href={`${ROTA}/modulo?n=${m.id}`}>{corpo}</Link> : <div aria-disabled="true">{corpo}</div>}
        {comanda && m.id > 0 && (d.prontos.includes(m.id)
          ? <button type="button" className="c27-equipe-link" disabled={mexendo} onClick={async () => {
              const liberar = m.situacao === "cadeado";
              if (await confirmar(liberar ? `Liberar ${m.titulo} para os mentorados?` : `Colocar cadeado em ${m.titulo}?`)) mudar(() => mudarCadeado(m.id, liberar));
            }}>{m.situacao === "cadeado" ? "Tirar o cadeado" : "Colocar cadeado"}</button>
          : <small className="c27-equipe-nota">conteúdo ainda não montado</small>)}
      </div>
    );
  };

  return (
    <Pagina>
      {hub.equipe && !hub.comoLoja && (
        <div className="c27-equipe">
          <p><b>{d.programa.publicado_mentorados ? "Publicado para os mentorados." : "Rascunho: só a equipe e os acessos de teste veem."}</b>{!hub.portal && " Abra o portal de uma loja para ver as respostas dela."}</p>
          {comanda && <button type="button" className="c27-btn fino" disabled={mexendo} onClick={async () => {
            const sim = !d.programa.publicado_mentorados;
            if (await confirmar(sim ? "Publicar o programa para todos os mentorados com portal ativo?" : "Recolher o programa dos mentorados? As respostas ficam guardadas.")) mudar(() => publicarParaMentorados(sim));
          }}>{d.programa.publicado_mentorados ? "Recolher" : "Publicar para os mentorados"}</button>}
        </div>
      )}
      {d.rascunhos.length > 0 && <BarraDoRascunho ver={ver} modulos={d.rascunhos} recarregar={recarregar} />}
      <section className="c27-ano">
        <div>
          <span className="mb-olho" style={{ color: "var(--red)" }}>{d.nome ? "04.2 · Calendário estratégico" : "Módulo 04 · Marketing e Conteúdo"}</span>
          <h1>{d.nome || "04.2 · Calendário estratégico"}</h1>
          <p>O ano da sua loja: uma campanha por mês, com duas opções para você escolher a que serve para a sua loja hoje.</p>
          <div className="c27-meses" role="img" aria-label={`${mesesFeitos} de 12 meses concluídos`}>
            {meses.map((m) => <i key={m.id} title={m.titulo}><b style={{ height: `${Math.round(((d.progresso[m.id]?.length ?? 0) / totalDeEtapas(m.id)) * 100)}%` }} /><small>{m.titulo.slice(0, 3)}</small></i>)}
          </div>
          <small>{mesesFeitos} de 12 meses concluídos</small>
        </div>
        {agora && abre(agora) && (
          <Link className="c27-agora" href={`${ROTA}/modulo?n=${agora.id}`}>
            <small>{agora.id === 1 && hoje() < "2027-01-01" ? "Comece agora" : "Mês atual"}</small><b>{agora.titulo}</b><span>{agora.resumo}</span><u>Abrir o mês</u>
          </Link>
        )}
      </section>
      <section><h2>Comece <em>por aqui</em></h2><div className="c27-grade">{d.modulos.filter((m) => m.id === 0).map(cartao)}</div></section>
      {[1, 2, 3, 4].map((c) => (
        <section key={c}><h2><small>Ciclo {c}</small>{CICLOS[c]}</h2><div className="c27-grade">{meses.filter((m) => m.ciclo === c).map(cartao)}</div></section>
      ))}
      <section><h2>Para usar <em>o ano inteiro</em></h2><div className="c27-grade">{d.modulos.filter((m) => m.id > 12).map(cartao)}</div></section>
      {curso && <p className="mt"><Link href="/cursos/fundamento?c=04.2">Aula, missão e prova deste fundamento</Link></p>}
    </Pagina>
  );
}
