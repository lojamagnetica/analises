"use client";

// Meu dia: as solicitações de quem está vendo (a Claudia ou a Camilla), por loja, com os dois lados lado a lado:
// o que a loja fez e não fez (combinados dela e alertas do dia) e o que a equipe fez e não fez (combinados da equipe e
// solicitações), e o próximo passo. Os mesmos dados da ficha da loja: se há item vencido, a tela diz; nunca "tudo em dia" falso.
import Link from "next/link";
import { useState } from "react";
import { SolicitacaoCartao } from "@/components/SolicitacaoCartao";
import { Recolhivel } from "@/components/Recolhivel";
import { hoje } from "@/lib/formato";
import { atrasada, rotuloTipo, type Dono, type Solicitacao } from "@/lib/fila";
import type { LojaCs } from "@/lib/cs";

const vencido = (prazo: string | null) => !!prazo && prazo < hoje();
const curta = (d: string | null) => (d ? d.split("-").reverse().slice(0, 2).join("/") : "");

export type LadoLoja = { fez: string[]; naoFez: { texto: string; vencido: boolean }[] };

/** O lado da loja: combinados dela (feitos e abertos) e os alertas do dia. */
export function ladoDaLoja(l: LojaCs | undefined): LadoLoja {
  if (!l) return { fez: [], naoFez: [] };
  const daLoja = l.combinados.filter((c) => c.quem === "loja");
  return {
    fez: daLoja.filter((c) => c.status === "feito").slice(-3).map((c) => c.texto),
    naoFez: [
      ...daLoja.filter((c) => c.status !== "feito").map((c) => ({ texto: `${c.texto}${c.prazo ? ` (até ${curta(c.prazo)})` : ""}`, vencido: vencido(c.prazo) })),
      ...l.alertas.map((a) => ({ texto: a.txt, vencido: a.grave })),
    ],
  };
}

/** O lado da equipe: combinados da Claudia e da Camilla e as solicitações da loja. */
export function ladoDaEquipe(l: LojaCs | undefined, sols: Solicitacao[], feitas: Solicitacao[]) {
  const daEquipe = (l?.combinados ?? []).filter((c) => c.quem !== "loja");
  return {
    fez: [...daEquipe.filter((c) => c.status === "feito").slice(-3).map((c) => c.texto), ...feitas.slice(0, 3).map((s) => s.titulo)],
    naoFez: [
      ...daEquipe.filter((c) => c.status !== "feito").map((c) => ({ texto: `${c.texto}${c.prazo ? ` (até ${curta(c.prazo)})` : ""}`, vencido: vencido(c.prazo) })),
      ...sols.map((s) => ({ texto: `${rotuloTipo(s.tipo)}: ${s.titulo}${s.prazo ? ` (até ${curta(s.prazo)})` : ""}`, vencido: atrasada(s) })),
    ],
  };
}

function Lista({ titulo, itens, fez }: { titulo: string; itens: { texto: string; vencido: boolean }[]; fez: string[] }) {
  const vencidos = itens.filter((i) => i.vencido).length;
  return (
    <div style={{ flex: "1 1 260px", minWidth: 0 }}>
      <small className="mudo" style={{ textTransform: "uppercase", fontWeight: 700, letterSpacing: ".04em" }}>{titulo}</small>
      {/* Só diz "em dia" quando não há nada aberto. Com vencido, diz quantos. */}
      {!itens.length
        ? <div style={{ color: "var(--feito)", fontSize: 14 }}>Nada pendente.</div>
        : <div style={{ fontSize: 14, color: vencidos ? "var(--red)" : "inherit", fontWeight: 600 }}>{itens.length} {itens.length === 1 ? "pendente" : "pendentes"}{vencidos ? ` · ${vencidos} ${vencidos === 1 ? "vencido" : "vencidos"}` : ""}</div>}
      <ul style={{ margin: "4px 0 0", paddingLeft: 18, fontSize: 13.5 }}>
        {itens.slice(0, 5).map((i, k) => <li key={k} style={{ color: i.vencido ? "var(--red)" : "inherit" }}>{i.texto}</li>)}
        {itens.length > 5 && <li className="mudo">e mais {itens.length - 5}</li>}
        {fez.map((t, k) => <li key={`f${k}`} className="mudo">feito: {t}</li>)}
      </ul>
    </div>
  );
}

export function MeuDiaSolicitacoes({ dono, abertas, feitas, lojas, mudou }: { dono: Dono; abertas: Solicitacao[]; feitas: Solicitacao[]; lojas: LojaCs[]; mudou: () => void }) {
  const [abrir, setAbrir] = useState<string | null>(null);
  const minhas = abertas.filter((s) => s.dono === dono);
  const triagem = dono === "cs" ? abertas.filter((s) => s.dono === "a_definir").length : 0;
  const vencidas = minhas.filter((s) => atrasada(s)).length;
  // Por loja (sem loja no fim), a que tem mais vencida primeiro.
  const grupos = [...new Set(minhas.map((s) => s.portal_id ?? ""))].map((id) => ({
    id, loja: minhas.find((s) => (s.portal_id ?? "") === id)?.loja ?? "Da empresa (sem loja)",
    sols: minhas.filter((s) => (s.portal_id ?? "") === id),
  })).sort((a, b) => (a.id ? 0 : 1) - (b.id ? 0 : 1) || b.sols.filter(atrasada).length - a.sols.filter(atrasada).length || a.loja.localeCompare(b.loja));

  return (
    <Recolhivel id="solicitacoes" cor={vencidas ? "var(--red)" : "var(--purple)"} titulo={`Minhas solicitações · ${minhas.length}${vencidas ? ` · ${vencidas} vencidas` : ""}`}>
      {triagem > 0 && (
        <div className="aviso mb linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
          <span><b>{triagem}</b> {triagem === 1 ? "pedido chegou" : "pedidos chegaram"} sem dono. Defina o dono e o prazo de cada um.</span>
          <Link className="btn p peq" href="/empresa/solicitacoes">Fazer a triagem</Link>
        </div>
      )}
      {!minhas.length && <p className="mudo" style={{ margin: 0 }}>Nenhuma solicitação no seu nome agora.{triagem ? " Comece pela triagem." : ""}</p>}
      {grupos.map((g) => {
        const l = lojas.find((x) => x.id === g.id);
        const loja = ladoDaLoja(l);
        const equipe = ladoDaEquipe(l, abertas.filter((s) => (s.portal_id ?? "") === g.id), feitas.filter((s) => (s.portal_id ?? "") === g.id));
        const proxima = g.sols[0];
        return (
          <div key={g.id || "empresa"} className="card card-borda mb" style={{ ["--c" as string]: g.sols.some(atrasada) ? "var(--red)" : "var(--orange)" }}>
            <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
              {g.id ? <Link href={`/equipe/loja?id=${g.id}`} style={{ fontSize: 16, fontWeight: 700, color: "inherit" }}>{g.loja}</Link> : <b style={{ fontSize: 16 }}>{g.loja}</b>}
              <small className="mudo">{g.sols.length} {g.sols.length === 1 ? "solicitação sua" : "solicitações suas"}</small>
            </div>
            {g.id && (
              <div className="linha mt" style={{ gap: 16, alignItems: "flex-start", flexWrap: "wrap" }}>
                <Lista titulo="A loja" itens={loja.naoFez} fez={loja.fez} />
                <Lista titulo="A equipe" itens={equipe.naoFez} fez={equipe.fez} />
              </div>
            )}
            {proxima && (
              <p style={{ margin: "10px 0 6px" }}><b>Próximo passo:</b> {proxima.titulo} <span className={`selo ${atrasada(proxima) ? "erro" : "espera"}`}>{atrasada(proxima) ? `venceu ${curta(proxima.prazo)}` : `até ${curta(proxima.prazo)}`}</span></p>
            )}
            <button type="button" className="btn s peq" onClick={() => setAbrir(abrir === g.id ? null : g.id)}>{abrir === g.id ? "Fechar" : `Resolver aqui (${g.sols.length})`}</button>
            {abrir === g.id && <div className="mt">{g.sols.map((s) => <SolicitacaoCartao key={s.id} s={s} mudou={mudou} />)}</div>}
          </div>
        );
      })}
    </Recolhivel>
  );
}
