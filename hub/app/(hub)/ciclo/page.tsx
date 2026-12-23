"use client";

import Link from "next/link";
import { useState } from "react";
import { Titulo } from "@/components/Titulo";
import { Carregando, useDados, useLojaFoco, usePortal } from "@/lib/hub";
import { dataCurta, hoje, moeda } from "@/lib/formato";
import { buscarPlano, metaDoPlano, metasDasPessoas, vendaDoMes } from "@/lib/plano-mes";
import { quemVende } from "@/lib/pessoas";
import { supabaseBrowser } from "@/lib/supabase/client";
import { somarDias } from "@/lib/acoes-mes";
import {
  atrasados, buscarCiclo, feitos, marcarMarco, marcosEmTexto, missaoDaSemana, missoesEmTexto,
  salvarCiclo, semanaDoCiclo, semanasPassadas, textoEmMarcos, textoEmMissoes, type Ciclo,
} from "@/lib/ciclo";
import { checklist, liberarOperacional } from "@/lib/liberacoes";
import { metasDasVendedoras } from "@/lib/metas-vendedoras";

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
        : <><MetaDoMes portalId={portal.id} /><Placar c={c} portalId={portal.id} equipe={equipe} setErro={setErro} recarregar={recarregar} /></>}
      {equipe && <Editor portalId={portal.id} c={c} recarregar={recarregar} />}
    </>
  );
}

/** Meta do mês e metas por vendedora, lidas ao vivo do Plano Mensal (a mesma meta do Início, do Mural e do Caixa). */
function MetaDoMes({ portalId }: { portalId: string }) {
  const [loja] = useLojaFoco();
  const { dados } = useDados(async () => {
    const mes = hoje().slice(0, 7);
    const [plano, { data: equipe }, vendido] = await Promise.all([
      buscarPlano(portalId, mes).catch(() => null),
      supabaseBrowser().from("loja_equipe").select("id, nome, funcao, loja").eq("portal_id", portalId).eq("ativo", true).order("nome"),
      // O vendido do mês é o mesmo de todas as telas (venda_do_mes), da loja marcada.
      vendaDoMes(portalId, mes, loja ?? "").catch(() => null),
    ]);
    const time = quemVende((equipe ?? []) as { id: string; nome: string; funcao: string | null; loja?: string | null }[]).filter((p) => !loja || !p.loja || p.loja === loja);
    const meta = plano?.dados ? metaDoPlano(plano.dados, loja) : null;
    const por = plano?.dados ? metasDasVendedoras(plano.dados, (equipe ?? []) as { id: string; nome: string; funcao: string | null; loja?: string | null }[]) : {};
    return { meta, vendido, pessoas: time.filter((p) => por[p.id] !== 0).map((p) => ({ nome: p.nome, meta: por[p.id] ?? null })) };
  }, [portalId, loja]);
  if (!dados) return null;
  return (
    <div className="card mb">
      <div className="linha entre" style={{ gap: 8 }}><b>Meta do mês{loja ? ` · ${loja}` : ""}</b><span style={{ fontWeight: 700 }}>{dados.meta ? moeda(dados.meta) : "ainda sem meta no Plano Mensal"}</span></div>
      <div className="linha entre" style={{ gap: 8, marginTop: 4 }} data-placar-vendido>
        <span>Vendido até hoje</span>
        <span><b>{dados.vendido ? moeda(dados.vendido.valor) : "—"}</b>{dados.vendido && dados.meta ? <span className="mudo"> · {Math.round((dados.vendido.valor / dados.meta) * 100)}% da meta</span> : null}</span>
      </div>
      {dados.vendido && <small className="mudo">Fonte: {dados.vendido.fonte}</small>}
      {dados.pessoas.length > 0 && <p className="mudo" style={{ margin: "4px 0 0" }}>{dados.pessoas.map((p) => `${p.nome}: ${p.meta != null ? moeda(p.meta) : "sem meta no plano"}`).join(" · ")}</p>}
    </div>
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

/** Só a equipe: monta o ciclo da loja (início, marcos, missões, número da semana, metas e responsável).
 *  Liberar é pelo checklist que o Hub confere (trilha de montagem): completo, aparece o botão; senão, o que falta. */
function Editor({ portalId, c, recarregar }: { portalId: string; c: Ciclo | null; recarregar: () => void }) {
  const [inicio, setInicio] = useState(c?.inicio ?? hoje());
  const [marcos, setMarcos] = useState(marcosEmTexto(c?.marcos ?? []));
  const [missoes, setMissoes] = useState(missoesEmTexto(c?.missoes ?? []));
  const [numNome, setNumNome] = useState(c?.numero_semana?.nome ?? "");
  const [numMeta, setNumMeta] = useState(c?.numero_semana?.meta ?? "");
  const [valores, setValores] = useState<Record<string, string>>(c?.numero_semana?.valores ?? {});
  const [responsavel, setResponsavel] = useState(c?.responsavel ?? "");
  const [msg, setMsg] = useState("");
  const { dados: falta, recarregar: reconferir } = useDados(() => (c ? checklist("placar", portalId) : Promise.resolve(["Salve o ciclo primeiro."])), [portalId, c?.inicio, c?.liberado]);
  const semanas = semanasPassadas({ inicio, semanas: c?.semanas ?? 12 });
  const salvar = async () => {
    setMsg("");
    try {
      await salvarCiclo({
        portal_id: portalId, inicio, semanas: c?.semanas ?? 12, marcos: textoEmMarcos(marcos, c?.marcos ?? []), missoes: textoEmMissoes(missoes),
        numero_semana: { ...(c?.numero_semana ?? {}), nome: numNome.trim(), meta: numMeta.trim(), valores }, metas_vendedora: [], responsavel: responsavel.trim() || null,
      });
      setMsg("Salvo."); recarregar(); reconferir();
    } catch (e) { setMsg((e as Error).message); }
  };
  return (
    <div className="card mb">
      <h3 style={{ margin: 0 }}>Montar o ciclo (só a equipe vê)</h3>
      <p className="ajuda">Marcos: uma linha por marco, no formato <b>semana limite | marco | área que abre</b> (a área é opcional: conteudo, marca, clientes…). Missões: <b>semana | missão | o que fazer | link</b> (o link é opcional, ex.: /gestao/caixa).</p>
      <label>Início do ciclo <input type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} /></label>
      <label className="mt" style={{ display: "block" }}>Marcos<textarea rows={10} style={{ width: "100%" }} value={marcos} onChange={(e) => setMarcos(e.target.value)} /></label>
      <label className="mt" style={{ display: "block" }}>Missões<textarea rows={8} style={{ width: "100%" }} value={missoes} onChange={(e) => setMissoes(e.target.value)} /></label>
      <div className="grade g3 mt" style={{ gap: 10 }}>
        <label>Número da semana (o que se acompanha)<input type="text" placeholder="Ex.: % do vendido a prazo recebido" value={numNome} onChange={(e) => setNumNome(e.target.value)} /></label>
        <label>Meta<input type="text" placeholder="Ex.: 100%" value={numMeta} onChange={(e) => setNumMeta(e.target.value)} /></label>
        <label>Responsável na loja<input type="text" placeholder="Quem responde pelo Placar" value={responsavel} onChange={(e) => setResponsavel(e.target.value)} /></label>
      </div>
      {semanas.length > 0 && (
        <div className="mt">
          <small className="mudo">Número de cada semana que já passou</small>
          <div className="grade g4 mt" style={{ gap: 8 }}>
            {semanas.map((s, k) => (
              <label key={s}>Semana {k + 1} ({dataCurta(s)})<input type="text" value={valores[s] ?? ""} onChange={(e) => setValores((v) => ({ ...v, [s]: e.target.value }))} /></label>
            ))}
          </div>
        </div>
      )}
      <p className="ajuda mt">A meta do mês e as metas por vendedora vêm do Plano Mensal (fonte única): mudou lá, muda aqui. <Link href="/plano-mensal">Abrir o Plano Mensal</Link></p>
      <div className="linha mt" style={{ gap: 8, alignItems: "center" }}><button type="button" className="btn s peq" onClick={salvar}>Salvar o ciclo</button>{msg && <span className="mudo">{msg}</span>}</div>
      <div className="card-borda card mt" style={{ ["--c" as string]: c?.liberado ? "var(--status-ok)" : "var(--acento)" }}>
        {c?.liberado
          ? <span>A loja já vê este Placar. Para recolher, a Camilla usa o resumo &quot;Liberado pela Claudia&quot;.</span>
          : !falta ? <span className="mudo">Conferindo o checklist…</span>
          : falta.length ? (
            <>
              <b>Falta para liberar</b>
              <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>{falta.map((f) => <li key={f}>{f}</li>)}</ul>
            </>
          ) : (
            <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
              <span>Checklist completo. A loja ainda não vê este Placar.</span>
              <button type="button" className="btn p peq" onClick={async () => {
                setMsg("");
                try { await liberarOperacional("placar", portalId); setMsg("Liberado: a loja já vê o Placar."); recarregar(); } catch (e) { setMsg((e as Error).message); }
              }}>Liberar o Placar</button>
            </div>
          )}
      </div>
    </div>
  );
}
