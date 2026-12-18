"use client";

import Link from "next/link";
import { useState } from "react";
import { Titulo } from "@/components/Titulo";
import { Carregando, useDados, usePortal } from "@/lib/hub";
import { dataCurta, hoje } from "@/lib/formato";
import { somarDias } from "@/lib/acoes-mes";
import {
  atrasados, buscarCiclo, feitos, marcarMarco, marcosEmTexto, missaoDaSemana, missoesEmTexto,
  salvarCiclo, semanaDoCiclo, textoEmMarcos, textoEmMissoes, type Ciclo,
} from "@/lib/ciclo";

/** Placar dos 90 dias: os marcos do ciclo e a missão da semana (o ritual de segunda fica no Meu dia). A Camilla monta e libera. */
export default function CicloPage() {
  const { portal, equipe } = usePortal();
  const { dados, recarregar } = useDados(() => buscarCiclo(portal.id), [portal.id]);
  const [erro, setErro] = useState("");
  if (dados === undefined) return <Carregando />;
  const c = dados;

  return (
    <>
      <Titulo titulo="Placar dos 90 dias" sub="Os marcos do seu ciclo e a missão de cada semana. Marque aqui o que já está feito." />
      {erro && <div className="aviso mb">{erro}</div>}
      {!c || (!c.liberado && !equipe)
        ? <div className="card">O seu placar dos 90 dias ainda está sendo montado pela Camilla. Assim que ficar pronto, ele aparece aqui e no Início.</div>
        : <Placar c={c} portalId={portal.id} equipe={equipe} setErro={setErro} recarregar={recarregar} />}
      {equipe && <Editor portalId={portal.id} c={c} recarregar={recarregar} />}
    </>
  );
}

function Placar({ c, portalId, equipe, setErro, recarregar }: { c: Ciclo; portalId: string; equipe: boolean; setErro: (s: string) => void; recarregar: () => void }) {
  const semana = semanaDoCiclo(c);
  const missao = missaoDaSemana(c, semana);
  const proximas = c.missoes.filter((m) => m.semana > semana).sort((a, b) => a.semana - b.semana).slice(0, 3);
  const atras = atrasados(c, semana);
  const grupos = [...new Set(c.marcos.map((m) => m.ate))].sort((a, b) => a - b);

  // Marcado na hora na tela; o banco confirma em seguida.
  const [marcados, setMarcados] = useState<Record<string, boolean>>({});
  const marcar = async (id: string, feito: boolean) => {
    setErro(""); setMarcados((m) => ({ ...m, [id]: feito }));
    try { await marcarMarco(portalId, id, feito); recarregar(); } catch (e) { setErro((e as Error).message); setMarcados((m) => ({ ...m, [id]: !feito })); }
  };

  return (
    <>
      <div className="card mb">
        <div className="linha entre" style={{ flexWrap: "wrap", gap: 8 }}>
          <h3 style={{ margin: 0 }}>Semana {Math.max(1, semana)} de {c.semanas}</h3>
          <span className={`selo ${atras.length ? "alerta" : "feito"}`}>{feitos(c)} de {c.marcos.length} marcos{atras.length ? ` · ${atras.length} atrasado${atras.length > 1 ? "s" : ""}` : ""}</span>
        </div>
        <p className="ajuda">Ciclo começou em {dataCurta(c.inicio)} e vai até {dataCurta(somarDias(c.inicio, c.semanas * 7 - 1))}.{!c.liberado ? " A loja ainda não vê este placar." : ""}</p>
        {missao ? (
          <div className="card-borda card mt" style={{ ["--c" as string]: "var(--purple)" }}>
            <small className="mudo">Missão desta semana</small>
            <div><b>{missao.titulo}</b></div>
            {missao.oque && <p style={{ margin: "6px 0 0" }}>{missao.oque}</p>}
            {missao.link && <Link className="btn p peq mt" href={missao.link}>Fazer agora</Link>}
          </div>
        ) : <p className="mudo">Sem missão cadastrada para esta semana.</p>}
        {proximas.length > 0 && (
          <div className="mt">
            <small className="mudo">Próximas missões</small>
            {proximas.map((m) => <div key={m.semana}>Semana {m.semana} · {m.titulo}</div>)}
          </div>
        )}
      </div>

      <div className="card mb">
        <h3 style={{ margin: 0 }}>Placar de marcos</h3>
        <p className="ajuda">Cada marco tem a semana limite. Marque quando estiver feito de verdade na loja.</p>
        {grupos.map((g) => (
          <div key={g} className="mt">
            <b>Até a semana {g}</b>
            {c.marcos.filter((m) => m.ate === g).map((m) => {
              const atrasado = !m.feito_em && m.ate < semana;
              return (
                <label key={m.id} className="linha" style={{ gap: 10, padding: "8px 0", borderTop: "1px solid var(--line)", alignItems: "center", cursor: "pointer" }}>
                  <input type="checkbox" checked={marcados[m.id] ?? !!m.feito_em} onChange={(e) => marcar(m.id, e.target.checked)} />
                  <span style={{ flex: 1 }}>{m.titulo}{m.abre ? <span className="mudo"> · abre uma nova área do Hub</span> : null}</span>
                  {m.feito_em ? <span className="selo feito">feito em {dataCurta(m.feito_em.slice(0, 10))}</span> : atrasado ? <span className="selo alerta">atrasado</span> : null}
                </label>
              );
            })}
          </div>
        ))}
      </div>

      <p className="ajuda">Toda segunda, o ritual da semana (6 passos, 30 minutos) aparece no Meu dia, no Início.</p>
    </>
  );
}

/** Só a equipe: monta o ciclo da loja (início, marcos, missões) e libera para a loja ver. */
function Editor({ portalId, c, recarregar }: { portalId: string; c: Ciclo | null; recarregar: () => void }) {
  const [inicio, setInicio] = useState(c?.inicio ?? hoje());
  const [marcos, setMarcos] = useState(marcosEmTexto(c?.marcos ?? []));
  const [missoes, setMissoes] = useState(missoesEmTexto(c?.missoes ?? []));
  const [liberado, setLiberado] = useState(!!c?.liberado);
  const [msg, setMsg] = useState("");
  const salvar = async () => {
    setMsg("");
    try {
      await salvarCiclo({ portal_id: portalId, inicio, semanas: c?.semanas ?? 12, marcos: textoEmMarcos(marcos, c?.marcos ?? []), missoes: textoEmMissoes(missoes), liberado });
      setMsg("Salvo ✓"); recarregar();
    } catch (e) { setMsg((e as Error).message); }
  };
  return (
    <div className="card mb">
      <h3 style={{ margin: 0 }}>Montar o ciclo (só a equipe vê)</h3>
      <p className="ajuda">Marcos: uma linha por marco, no formato <b>semana limite | marco | área que abre</b> (a área é opcional: conteudo, marca, clientes…). Missões: <b>semana | missão | o que fazer | link</b> (o link é opcional, ex.: /gestao/caixa).</p>
      <label>Início do ciclo <input type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} /></label>
      <label className="mt" style={{ display: "block" }}>Marcos<textarea rows={10} style={{ width: "100%" }} value={marcos} onChange={(e) => setMarcos(e.target.value)} /></label>
      <label className="mt" style={{ display: "block" }}>Missões<textarea rows={8} style={{ width: "100%" }} value={missoes} onChange={(e) => setMissoes(e.target.value)} /></label>
      <label className="linha mt" style={{ gap: 8, alignItems: "center" }}><input type="checkbox" checked={liberado} onChange={(e) => setLiberado(e.target.checked)} /> A loja já vê o placar</label>
      <div className="linha mt" style={{ gap: 8, alignItems: "center" }}><button type="button" className="btn p peq" onClick={salvar}>Salvar o ciclo</button>{msg && <span className="mudo">{msg}</span>}</div>
    </div>
  );
}
