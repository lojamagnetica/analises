"use client";

import { Termometro } from "@/components/Termometro";
import Link from "next/link";
import { useState } from "react";
import { Titulo } from "@/components/Titulo";
import { Carregando, useDados, useEquipe } from "@/lib/hub";
import { dataCurta, dataHora, moeda } from "@/lib/formato";
import { ETAPAS, buscarJornada, receberPassagem, situacao, type ClienteJornada } from "@/lib/jornada";
import { supabaseBrowser } from "@/lib/supabase/client";
import { prazoDiagnostico } from "@/lib/entrada";
import { buscarEnvios, etapasFeitas, faltasDoEnvio, type EnvioDados } from "@/lib/envio-dados";
import { exibirLoja } from "@/lib/nome-loja";

const NOME_PLANO: Record<string, string> = { premium: "Premium", gold: "Gold", start: "Start", "consultoria-3m": "Consultoria", "consultoria-6m": "Consultoria" };

function Card({ c, envio }: { c: ClienteJornada; envio?: EnvioDados }) {
  const s = situacao(c);
  return (
    <Link href={`/equipe/central/cliente?id=${c.id}`} className={`card jornada-card ${s.alerta ? "atrasada" : ""}`}>
      <div className="linha entre" style={{ gap: 6 }}>
        <b style={{ minWidth: 0, overflowWrap: "anywhere" }}>{exibirLoja(c.loja)}</b>
        {c.termometro && <Termometro valor={c.termometro} />}
      </div>
      <small className="mudo">{c.plano ? NOME_PLANO[c.plano] ?? c.plano : c.tipo}{c.dia != null ? ` · dia ${c.dia}` : ""}</small>
      {envio && !envio.diagnostico && (envio.enviadoEm
        ? <small style={{ display: "block", marginTop: 6, color: "var(--green)", fontWeight: 600 }}>✓ Mandou tudo · Diagnóstico {dataCurta(envio.prazo!)}</small>
        : <small style={{ display: "block", marginTop: 6, color: "var(--orange)" }}>Envio: {etapasFeitas(envio)}{faltasDoEnvio(envio).length ? ` · falta ${faltasDoEnvio(envio).length}` : ""}</small>)}
      {s.proximo && <small style={{ display: "block", marginTop: 6 }}>Próximo: {s.proximo.texto}</small>}
      {s.atrasos.length > 0 && <small style={{ display: "block", marginTop: 4, color: "var(--red)", fontWeight: 600 }}>{s.atrasos.length} {s.atrasos.length === 1 ? "item atrasado" : "itens atrasados"}</small>}
      {!s.atrasos.length && s.foraDaJanela && <small style={{ display: "block", marginTop: 4, color: "var(--orange)", fontWeight: 600 }}>Passou do prazo da etapa</small>}
    </Link>
  );
}

// O quadro da CS: uma coluna por etapa da jornada, um card por cliente com o dia de mentoria e o alerta de prazo.
export default function Central() {
  const { nome } = useEquipe();
  const [soAlerta, setSoAlerta] = useState(false);
  const [erro, setErro] = useState("");
  const { dados: tudo, recarregar } = useDados(async () => {
    const sb = supabaseBrowser();
    const [jornada, { data: enviados }, { data: liberados }, { count: planos }, envios] = await Promise.all([
      buscarJornada(),
      sb.from("portal_entrada").select("portal_id, dados_enviados_em").not("dados_enviados_em", "is", null),
      sb.from("loja_diagnostico").select("portal_id").eq("status", "liberada"),
      sb.from("loja_plano_mes").select("portal_id", { count: "exact", head: true }).eq("status", "enviado"),
      buscarEnvios(),
    ]);
    // Lojas que mandaram tudo e ainda esperam o Diagnóstico (prazo de 5 dias úteis).
    const prontos = new Set((liberados ?? []).map((d) => d.portal_id as string));
    const esperando = (enviados ?? []).filter((e) => e.dados_enviados_em && !prontos.has(e.portal_id as string))
      .map((e) => ({ id: e.portal_id as string, prazo: prazoDiagnostico(e.dados_enviados_em as string) }))
      .sort((a, b) => a.prazo.localeCompare(b.prazo));
    return { jornada, esperando, planos: planos ?? 0, envios };
  }, []);
  if (!tudo) return <Carregando />;
  const dados = tudo.jornada;
  const hojeIso = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Recife" });

  const novas = dados.filter((c) => c.passagem && !c.passagem.recebida_em);
  const lista = dados.filter((c) => !soAlerta || situacao(c).alerta);
  const semEtapa = lista.filter((c) => c.etapa < 0);
  const colunas = ETAPAS.filter((e) => e.n >= 1 && e.n <= 7);
  const alertas = dados.filter((c) => situacao(c).alerta).length;

  return (
    <>
      <Titulo titulo="Central do Cliente" sub="A jornada de cada cliente, da passagem do Comercial ao encerramento. Cada card mostra o dia de mentoria, o próximo passo e o que está atrasado." />
      <div className="grade g3 mb">
        <div className="card card-borda kpi" style={{ ["--c" as string]: novas.length ? "var(--orange)" : "var(--green)" }}><b>{novas.length}</b><small>passagens para receber</small></div>
        <div className="card card-borda kpi" style={{ ["--c" as string]: alertas ? "var(--red)" : "var(--green)" }}><b>{alertas}</b><small>clientes com algo atrasado</small></div>
        <div className="card card-borda kpi" style={{ ["--c" as string]: "var(--purple)" }}><b>{dados.length}</b><small>clientes ativas</small></div>
      </div>
      {erro && <div className="aviso mb">{erro}</div>}

      <Link href="/equipe/aprovar" className="card card-borda mb linha entre" style={{ ["--c" as string]: "var(--purple)", textDecoration: "none", color: "inherit" }}>
        <span><b>Para aprovar:</b> Diagnósticos, Gestão, Análises do Instagram e planos esperando a sua revisão, todos num lugar só.</span>
        <span className="btn s peq">Abrir</span>
      </Link>

      {tudo.planos > 0 && (
        <Link href="/equipe/planos" className="card card-borda mb linha entre" style={{ ["--c" as string]: "var(--orange)", textDecoration: "none", color: "inherit" }}>
          <span><b>{tudo.planos === 1 ? "1 plano do mês" : `${tudo.planos} planos do mês`}</b> esperando o seu retorno.</span>
          <span className="btn s peq">Revisar</span>
        </Link>
      )}

      {tudo.esperando.length > 0 && (
        <div className="card card-borda mb" style={{ ["--c" as string]: "var(--red)" }}>
          <h3 style={{ marginTop: 0 }}>Prontas para o Diagnóstico</h3>
          <p className="ajuda" style={{ marginTop: -4 }}>Mandaram todos os dados. O Diagnóstico é na quarta-feira depois de 5 dias úteis do envio (Diagnóstico só às quartas).</p>
          {tudo.esperando.map((e) => {
            const c = dados.find((x) => x.id === e.id);
            const atrasado = e.prazo < hojeIso;
            return (
              <div key={e.id} className="linha entre" style={{ padding: "4px 0" }}>
                <Link href={`/equipe/central/cliente?id=${e.id}`}>{(c?.loja ? exibirLoja(c?.loja) : "Loja")}</Link>
                <span className={`selo ${atrasado ? "erro" : "andamento"}`}>{atrasado ? "atrasado · " : ""}até {dataCurta(e.prazo)}</span>
              </div>
            );
          })}
        </div>
      )}

      {(() => {
        // Quem ainda está mandando os dados da entrada: o que já fez e o que falta, sem abrir o portal.
        const mandando = dados.filter((c) => c.etapa <= 1).map((c) => ({ c, e: tudo.envios.get(c.id) }))
          .filter((x): x is { c: ClienteJornada; e: EnvioDados } => !!x.e && !x.e.enviadoEm && !x.e.diagnostico);
        if (!mandando.length) return null;
        return (
          <div className="card card-borda mb" style={{ ["--c" as string]: "var(--orange)" }}>
            <h3 style={{ marginTop: 0 }}>Mandando os dados</h3>
            <p className="ajuda" style={{ marginTop: -4 }}>O que cada cliente já mandou e o que falta para o Diagnóstico. Quando terminar, ela vai para &quot;Prontas para o Diagnóstico&quot; com a data da quarta-feira.</p>
            {mandando.map(({ c, e }) => (
              <div key={c.id} style={{ padding: "6px 0", borderTop: "1px solid var(--linha, #eee)" }}>
                <div className="linha entre" style={{ gap: 8 }}>
                  <Link href={`/equipe/central/cliente?id=${c.id}`}><b>{exibirLoja(c.loja)}</b></Link>
                  <span className="selo andamento">{etapasFeitas(e)}</span>
                </div>
                <small style={{ display: "block" }}>
                  <span style={{ color: e.video ? "var(--green)" : "var(--red)" }}>{e.video ? "✓" : "✗"} vídeo</span>
                  {e.equipe !== null && <span style={{ marginLeft: 10, color: e.equipe ? "var(--green)" : "var(--red)" }}>{e.equipe ? "✓" : "✗"} equipe</span>}
                </small>
                {faltasDoEnvio(e).length > 0 && <small className="mudo" style={{ display: "block" }}>Falta: {faltasDoEnvio(e).join(" · ")}</small>}
              </div>
            ))}
          </div>
        );
      })()}

      {novas.length > 0 && (
        <>
          <div className="secao">Passagens do Comercial para receber</div>
          {novas.map((c) => {
            const p = c.passagem!;
            return (
              <div key={c.id} className="card card-borda mb" style={{ ["--c" as string]: "var(--orange)" }}>
                <div className="linha entre">
                  <div><b>{exibirLoja(c.loja)}</b> <small className="mudo">· {c.plano ? NOME_PLANO[c.plano] ?? c.plano : ""}{p.valor ? ` · ${moeda(Number(p.valor))}` : ""} · vendido por {p.vendido_por ?? "—"} · {dataHora(p.created_at)}</small></div>
                  <div className="linha" style={{ gap: 8 }}>
                    <Link className="btn s peq" href={`/equipe/central/cliente?id=${c.id}`}>Ver a passagem</Link>
                    <button type="button" className="btn p peq" onClick={async () => { setErro(""); try { await receberPassagem(c.id, nome); recarregar(); } catch (e) { setErro((e as Error).message); } }}>Receber</button>
                  </div>
                </div>
                {p.resultado_90 && <p style={{ margin: "8px 0 0" }}><small className="mudo">Em 90 dias, resolver: </small>{p.resultado_90}</p>}
              </div>
            );
          })}
        </>
      )}

      <div className="linha entre mb" style={{ marginTop: 20 }}>
        <div className="secao" style={{ margin: 0 }}>Jornada das clientes</div>
        <label className="marcar" style={{ margin: 0 }}><input type="checkbox" checked={soAlerta} onChange={(e) => setSoAlerta(e.target.checked)} /> Só quem tem algo atrasado</label>
      </div>
      <div className="quadro">
        {semEtapa.length > 0 && (
          <div className="coluna">
            <div className="coluna-topo"><b>Sem etapa marcada</b><small className="mudo">{semEtapa.length}</small></div>
            <p className="ajuda" style={{ margin: "0 0 8px" }}>Clientes que já estavam na casa. Abra e marque a etapa.</p>
            {semEtapa.map((c) => <Card key={c.id} c={c} envio={tudo.envios.get(c.id)} />)}
          </div>
        )}
        {colunas.map((e) => {
          const cs = lista.filter((c) => c.etapa === e.n);
          return (
            <div key={e.n} className="coluna">
              <div className="coluna-topo"><b>{e.n} · {e.nome}</b><small className="mudo">{cs.length}</small></div>
              <p className="ajuda" style={{ margin: "0 0 8px" }}>{e.quem} · dia {e.janela[0]} a {e.janela[1]}</p>
              {cs.map((c) => <Card key={c.id} c={c} envio={tudo.envios.get(c.id)} />)}
            </div>
          );
        })}
      </div>
    </>
  );
}
