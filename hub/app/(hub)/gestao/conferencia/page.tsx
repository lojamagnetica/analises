"use client";

// Conferência do caixa: a dona vê, dia a dia, o que foi lançado, quem lançou e quem corrigiu depois.
// Nos dias que vieram do link de vendas por canal, cada venda aparece com o nome de quem lançou.
import { confirmar, avisar } from "@/components/Confirmar";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Titulo } from "@/components/Titulo";
import { CaixaAbas } from "@/components/CaixaAbas";
import { Carregando, useDados, usePortal } from "@/lib/hub";
import { dataHora, dia, hoje, moeda } from "@/lib/formato";
import { textoFormas, diaDaSemana, fimDoMes, mesDeHoje, nomeMes, problemasDoCaixa, somarMes, type Caixa } from "@/lib/caixa";
import { supabaseBrowser } from "@/lib/supabase/client";
import { diaDeLoja, feriadoNacional } from "@/lib/feriados";
import { exibirLoja } from "@/lib/nome-loja";

type Lancado = Caixa & { lancado_por: string | null; corrigido_por: string | null; created_at: string; atualizado_em: string | null };
type VendaLink = { id: string; dia: string; canal: string; valor: number; pecas: number | null; quem: string | null; created_at: string };
const NUM = { fontVariantNumeric: "tabular-nums" } as const;
const somarDias = (d: string, n: number) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
type Pessoa = { id: string; nome: string };
type LinhaVend = { pessoa_id: string | null; nome: string; faturamento: number; vendas: number; pecas: number };
const primeiro = (n: string) => n.trim().split(/\s+/)[0].toLowerCase();
/** O nome escrito no link é de alguém da equipe? (mesma regra do banco: começo do primeiro nome, ou as 2 primeiras letras de uma só pessoa) */
const daEquipe = (quem: string | null, time: Pessoa[]) => {
  const q = (quem ?? "").trim().toLowerCase();
  if (q.length < 2) return false;
  return time.some((p) => primeiro(p.nome).startsWith(q)) || time.filter((p) => primeiro(p.nome).slice(0, 2) === q.slice(0, 2)).length === 1;
};

/** A parte do dia sem vendedora: de onde vem e para quem passar. */
function SemVendedora({ c, time, link, recarregar }: { c: Caixa & { obs: string | null }; time: Pessoa[]; link: VendaLink[]; recarregar: () => void }) {
  const [salvando, setSalvando] = useState(false);
  const linhas = (c.vendedoras ?? []) as LinhaVend[];
  const sem = linhas.find((v) => !v.pessoa_id);
  if (!sem || !(Number(sem.faturamento) > 0) || !time.length) return null;
  const doLinkSemNome = link.filter((v) => !daEquipe(v.quem, time));
  const doSistema = /relat[óo]rio (de vendas )?(com repasse )?do sistema|Ajuste pelo relat/i.test(c.obs ?? "");
  const passar = async (para: Pessoa[]) => {
    if (!(await confirmar(para.length === 1 ? `Passar ${moeda(sem.faturamento)} para ${para[0].nome}?` : `Dividir ${moeda(sem.faturamento)} por igual entre ${para.map((p) => p.nome).join(", ")}?`))) return;
    setSalvando(true);
    // Divide valor, vendas e peças; o centavo e a sobra de vendas/peças ficam com a primeira.
    const n = para.length, fat = Math.round(Number(sem.faturamento) * 100);
    const parte = (total: number, i: number) => Math.floor(total / n) + (i === 0 ? total % n : 0);
    let nova = linhas.filter((v) => v !== sem).map((v) => ({ ...v }));
    para.forEach((p, i) => {
      const add = { faturamento: parte(fat, i) / 100, vendas: parte(Number(sem.vendas) || 0, i), pecas: parte(Number(sem.pecas) || 0, i) };
      const ja = nova.find((v) => v.pessoa_id === p.id);
      if (ja) { ja.faturamento = Math.round((Number(ja.faturamento) + add.faturamento) * 100) / 100; ja.vendas = Number(ja.vendas) + add.vendas; ja.pecas = Number(ja.pecas) + add.pecas; }
      else nova = [...nova, { pessoa_id: p.id, nome: p.nome.split(" ")[0], ...add }];
    });
    const { error } = await supabaseBrowser().from("loja_caixa").update({ vendedoras: nova }).eq("id", c.id);
    setSalvando(false);
    if (error) { avisar(error.message); return; }
    recarregar();
  };
  return (
    <div className="aviso mt" style={{ marginBottom: 0 }}>
      <b>Sem vendedora: {moeda(sem.faturamento)} · {sem.vendas} {Number(sem.vendas) === 1 ? "venda" : "vendas"} · {sem.pecas} {Number(sem.pecas) === 1 ? "peça" : "peças"}</b>
      <div style={{ marginTop: 4 }}>
        De onde vem:{" "}
        {doSistema && "vendas que estão no relatório do sistema mas não foram lançadas no link, por isso entraram sem o nome de quem vendeu. "}
        {doLinkSemNome.length > 0 && <>no link, {doLinkSemNome.map((v) => `${hora(v.created_at)} ${v.quem?.trim() ? `"${v.quem.trim()}"` : "sem nome"} · ${v.canal} · ${moeda(v.valor)}`).join("; ")} (o nome não é de ninguém da equipe). </>}
        {!doSistema && !doLinkSemNome.length && "venda lançada sem escolher a vendedora. "}
        Se você sabe quem vendeu, passe para ela:
      </div>
      <div className="linha mt" style={{ gap: 6, flexWrap: "wrap" }}>
        {time.map((p) => <button key={p.id} type="button" className="btn s peq" disabled={salvando} onClick={() => passar([p])}>Tudo para {p.nome.split(" ")[0]}</button>)}
        {time.length > 1 && <button type="button" className="btn s peq" disabled={salvando} onClick={() => passar(time)}>Dividir por igual entre todas</button>}
      </div>
    </div>
  );
}

const hora = (iso: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Recife", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

export default function ConferenciaDoCaixa() {
  const { portal } = usePortal();
  const [mes, setMes] = useState(mesDeHoje());
  useEffect(() => { document.title = "Conferência do caixa · magnética.hub"; }, []);
  const { dados, recarregar } = useDados(async () => {
    const sb = supabaseBrowser();
    const [{ data: caixa }, { data: link }, { data: time }] = await Promise.all([
      sb.from("loja_caixa").select("id, loja, dia, faturamento, vendas, pecas, obs, pagamentos, vendedoras, malinha, cadastros, origem, justificativa, forcado_motivo, forcado_por, forcado_em, lancado_por, corrigido_por, created_at, atualizado_em")
        .eq("portal_id", portal.id).gte("dia", `${mes}-01`).lte("dia", fimDoMes(mes)).order("dia", { ascending: false }),
      sb.from("loja_canais_registro").select("id, dia, canal, valor, pecas, quem, created_at")
        .eq("portal_id", portal.id).eq("tipo", "venda").gte("dia", `${mes}-01`).lte("dia", fimDoMes(mes)).order("created_at"),
      sb.from("loja_equipe").select("id, nome").eq("portal_id", portal.id).eq("ativo", true).order("nome"),
    ]);
    const lancados = (caixa ?? []).map((c) => ({ ...c, faturamento: Number(c.faturamento), vendas: Number(c.vendas), pecas: Number(c.pecas) })) as Lancado[];
    return { lancados, link: (link ?? []).map((v) => ({ ...v, valor: Number(v.valor) })) as VendaLink[], comTime: (time ?? []).length > 0, time: (time ?? []) as Pessoa[] };
  }, [portal.id, mes]);
  if (!dados) return <Carregando />;

  // Os dias do mês até hoje, do mais novo para o mais antigo (domingo só aparece se teve lançamento).
  const ate = mes === mesDeHoje() ? hoje() : fimDoMes(mes);
  const dias: string[] = [];
  for (let d = ate; d >= `${mes}-01`; d = somarDias(d, -1)) dias.push(d);
  const total = dados.lancados.reduce((s, c) => s + c.faturamento, 0);
  const faltando = dias.filter((d) => diaDeLoja(d) && d < hoje() && !dados.lancados.some((c) => c.dia === d)).length;

  return (
    <>
      <Titulo titulo="Conferência do caixa" sub="Dia a dia: o que foi lançado, quem lançou e quem corrigiu. Para conferir com o sistema da loja." />
      <CaixaAbas atual="conferir" />
      <div className="linha entre mb" style={{ gap: 8, flexWrap: "wrap" }}>
        <span className="linha" style={{ gap: 8, alignItems: "center" }}>
          <button type="button" className="btn s peq" aria-label="Mês anterior" onClick={() => setMes(somarMes(mes, -1))}>‹</button>
          <b style={{ textTransform: "capitalize" }}>{nomeMes(mes)}</b>
          <button type="button" className="btn s peq" aria-label="Próximo mês" disabled={mes >= mesDeHoje()} onClick={() => setMes(somarMes(mes, 1))}>›</button>
        </span>
        <Link className="btn p peq" href="/gestao/caixa">Lançar ou corrigir no Fechamento de caixa</Link>
      </div>
      <div className="grade g3 mb">
        <div className="kpi"><small>Lançado no mês</small><b style={NUM}>{moeda(total)}</b></div>
        <div className="kpi"><small>Dias lançados</small><b>{new Set(dados.lancados.map((c) => c.dia)).size}</b></div>
        <div className="kpi"><small>Dias sem lançamento</small><b style={{ color: faltando ? "var(--red)" : undefined }}>{faltando}</b></div>
      </div>
      {portal.regras_caixa
        ? <p className="ajuda">O que conta como venda do dia e o que entra no recebido segue as <Link href="/gestao/caixa?regras=1">Regras do caixa da sua loja</Link> (vale-presente, consórcio, crédito da cliente, troca…). Confira se estão certas.</p>
        : <p className="ajuda">Vale-troca soma no faturamento (não é dinheiro em caixa). Para conferir com o sistema, use o total da Lista de Vendas; o Fechamento de Caixa do sistema tira o vale e a devolução do total.</p>}

      {dias.map((d) => {
        const doDia = dados.lancados.filter((c) => c.dia === d);
        const vendasLink = dados.link.filter((v) => v.dia === d);
        // Domingo e feriado nacional sem lançamento: a loja fechou, não falta nada.
        if (!doDia.length && (!diaDeLoja(d) || d === hoje())) return null;
        if (!doDia.length) return (
          <div key={d} className="card card-borda mb" style={{ ["--c" as string]: "var(--red)" }}>
            <div className="linha entre"><b style={{ textTransform: "capitalize" }}>{diaDaSemana(d)} · {dia(d)}</b><span className="selo erro">sem lançamento</span></div>
            <div className="linha mt"><Link className="btn p peq" href={`/gestao/caixa?mes=${d.slice(0, 7)}&dia=${d}`}>Lançar este dia</Link></div>
          </div>
        );
        return doDia.map((c) => {
          const problemas = problemasDoCaixa(c, dados.comTime, !!portal.regras_caixa);
          const formas = textoFormas(c.pagamentos);
          return (
            <div key={c.id} className="card card-borda mb" style={{ ["--c" as string]: problemas.length ? "var(--orange)" : "var(--feito)" }}>
              <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
                <b style={{ textTransform: "capitalize" }}>{diaDaSemana(d)} · {dia(d)}{c.loja ? ` · ${exibirLoja(c.loja)}` : ""}{feriadoNacional(d) ? ` · ${feriadoNacional(d)}` : ""}</b>
                <b style={NUM}>{moeda(c.faturamento)}</b>
              </div>
              <div className="mudo" style={NUM}>{c.vendas} {c.vendas === 1 ? "venda" : "vendas"} · {c.pecas} {c.pecas === 1 ? "peça" : "peças"}</div>
              {formas && <div style={{ marginTop: 4 }}>{formas}</div>}
              {(c.vendedoras ?? []).length > 0 && <div style={{ marginTop: 4 }}>{(c.vendedoras ?? []).map((v) => `${v.nome} ${moeda(v.faturamento)}`).join(" · ")}</div>}
              <div className="ajuda" style={{ marginTop: 6 }}>
                Lançado por <b>{c.lancado_por ?? "não registrado"}</b> em {dataHora(c.created_at)}
                {c.corrigido_por && c.atualizado_em ? <> · corrigido por <b>{c.corrigido_por}</b> em {dataHora(c.atualizado_em)}</> : null}
              </div>
              {c.obs && <div className="ajuda">Observação: {c.obs}</div>}
              {c.justificativa && <div className="ajuda">Motivo escrito: {c.justificativa}</div>}
              {c.forcado_por && c.forcado_em && <div className="ajuda" data-forcado>Salvo com diferença nas formas por <b>{c.forcado_por}</b> em {dataHora(c.forcado_em)}</div>}
              {problemas.length > 0 && <div className="aviso mt" style={{ marginBottom: 0 }}>Para conferir: {problemas.join("; ")}</div>}
              <SemVendedora c={c} time={dados.time} link={vendasLink} recarregar={recarregar} />
              <div className="linha mt" style={{ gap: 8 }}>
                <Link className={`btn ${problemas.length ? "p" : "s"} peq`} href={`/gestao/caixa?mes=${d.slice(0, 7)}&corrigir=${c.id}`}>{problemas.length ? "Corrigir este dia" : "Abrir para alterar"}</Link>
              </div>
              {vendasLink.length > 0 && (
                <details className="mt">
                  <summary style={{ cursor: "pointer", fontWeight: 600 }}>{vendasLink.length} {vendasLink.length === 1 ? "venda lançada" : "vendas lançadas"} no link, uma por uma</summary>
                  {vendasLink.map((v) => (
                    <div key={v.id} className="linha entre" style={{ gap: 8, padding: "4px 0", borderTop: "1px solid var(--line)", ...NUM }}>
                      <span>{hora(v.created_at)} · <b>{v.quem?.trim() || "sem nome"}</b> · {v.canal}{v.pecas ? ` · ${v.pecas} ${v.pecas === 1 ? "peça" : "peças"}` : ""}</span>
                      <span>{moeda(v.valor)}</span>
                    </div>
                  ))}
                </details>
              )}
            </div>
          );
        });
      })}
    </>
  );
}
