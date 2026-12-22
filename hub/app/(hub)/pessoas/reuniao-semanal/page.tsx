"use client";

import Link from "next/link";
import { useState } from "react";
import { CampoNumero, lerNumero } from "@/components/Numero";
import { Copiar } from "@/components/Copiar";
import { Titulo } from "@/components/Titulo";
import { Carregando, useDados, useLojaFoco, usePortal } from "@/lib/hub";
import { hoje, dia } from "@/lib/formato";
import { acaoDaLeitura, buscarMetodo, buscarPessoas, leitura, pautaSemanal, quemVende, reuniaoSalvar, type NumerosPessoa, reuniaoTimeExcluir } from "@/lib/pessoas";
import { buscarCaixa, fimDoMes, type Caixa } from "@/lib/caixa";
import { buscarPlano, diasDeLoja, metasDasPessoas } from "@/lib/plano-mes";
import { semanaDe } from "@/lib/leitura";
import { somarDias } from "@/lib/acoes-mes";
import { Excluir } from "@/components/Excluir";
import { INDICADOR_DA_CHAVE } from "@/lib/gincanas";
import { metasDasVendedoras } from "@/lib/metas-vendedoras";

type Linha = { venda: string; meta: string; ticket: string; pa: string; conversao: string };
const fmt = (n: number, casas = 0) => (n ? n.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas }) : "");

/** Os números da semana de cada vendedora, somados do Fechamento de caixa, e a meta da semana pelo plano do mês. */
function doCaixa(caixa: Caixa[], ini: string, fim: string, metaMes: Record<string, number>, mes: string): Record<string, Linha> {
  const out: Record<string, Linha> = {};
  const t: Record<string, { f: number; v: number; p: number }> = {};
  for (const c of caixa.filter((x) => x.dia >= ini && x.dia <= fim)) for (const v of c.vendedoras ?? []) {
    if (!v.pessoa_id) continue;
    const a = (t[v.pessoa_id] ??= { f: 0, v: 0, p: 0 });
    a.f += Number(v.faturamento) || 0; a.v += Number(v.vendas) || 0; a.p += Number(v.pecas) || 0;
  }
  // Meta da semana: a meta do mês da pessoa proporcional aos dias de loja da semana.
  const fimMes = fimDoMes(mes);
  const diasSemana = diasDeLoja(ini < `${mes}-01` ? `${mes}-01` : ini, fim > fimMes ? fimMes : fim);
  const diasMes = diasDeLoja(`${mes}-01`, fimMes) || 1;
  for (const id of new Set([...Object.keys(t), ...Object.keys(metaMes)])) {
    const a = t[id] ?? { f: 0, v: 0, p: 0 };
    out[id] = {
      venda: fmt(Math.round(a.f)), meta: fmt(Math.round(((metaMes[id] ?? 0) * diasSemana) / diasMes / 100) * 100),
      ticket: a.v ? fmt(Math.round(a.f / a.v)) : "", pa: a.v ? fmt(a.p / a.v, 1) : "", conversao: "",
    };
  }
  return out;
}

const COLUNAS: [keyof Linha, string, string][] = [["venda", "Venda", "R$"], ["meta", "Meta da semana", "R$"], ["ticket", "Ticket", "R$"], ["pa", "PA", "1,6"], ["conversao", "Conversão %", "opcional"]];

export default function ReuniaoSemanal() {
  const { portal } = usePortal();
  const [lojaFoco] = useLojaFoco();
  const [data, setData] = useState(hoje());
  const [linhas, setLinhas] = useState<Record<string, Linha>>({});
  const [t, setT] = useState({ funcionou: "", travou: "", foco: "", destaqueId: "", fez: "", importou: "", oque: "", quanto: "", ate: "", como: "" });
  const [salvo, setSalvo] = useState(false);
  // A reunião é sobre a semana anterior à data: de segunda a sábado.
  const ini = somarDias(semanaDe(data), -7);
  const fim = somarDias(ini, 5);
  const { dados, recarregar } = useDados(async () => {
    const mes = ini.slice(0, 7);
    const [pessoas, m, c1, c2, plano] = await Promise.all([
      buscarPessoas(portal.id, lojaFoco), buscarMetodo(), buscarCaixa(portal.id, mes),
      fim.slice(0, 7) !== mes ? buscarCaixa(portal.id, fim.slice(0, 7)) : Promise.resolve([] as Caixa[]),
      buscarPlano(portal.id, mes).catch(() => null),
    ]);
    const time = quemVende(pessoas.pessoas.filter((p) => p.ativo).map((p) => ({ ...p, funcao: p.funcao ?? null })), Object.keys(plano?.dados.metas ?? {}));
    const metaMes = plano ? metasDasVendedoras(plano.dados, pessoas.pessoas.filter((p) => p.ativo).map((p) => ({ ...p, funcao: p.funcao ?? null }))) : {};
    return { ...pessoas, time, m, auto: doCaixa([...c1, ...c2], ini, fim, metaMes, mes) };
  }, [portal.id, ini, lojaFoco]);
  if (!dados) return <Carregando />;
  const { m } = dados;
  // Só quem vende entra nos números da semana (administrativo e financeiro ficam de fora).
  const ativos = dados.time;
  const vazia: Linha = { venda: "", meta: "", ticket: "", pa: "", conversao: "" };
  const puxou = Object.values(dados.auto).some((l) => l.venda);
  // O que foi digitado vale mais que o que veio do caixa.
  const linhaDe = (id: string): Linha => ({ ...vazia, ...(dados.auto[id] ?? {}), ...(linhas[id] ?? {}) });
  const numeros: NumerosPessoa[] = ativos.map((p) => {
    const l = linhaDe(p.id);
    return { pessoa_id: p.id, nome: p.nome, venda: lerNumero(l.venda), meta: lerNumero(l.meta), ticket: lerNumero(l.ticket), pa: lerNumero(l.pa), conversao: l.conversao ? lerNumero(l.conversao) : null };
  });
  const chaves = [...new Set(leitura(m, numeros).flatMap((x) => x.chaves))];
  const sugestoes = chaves.map((c) => acaoDaLeitura(m.textos[`leitura_${c}`]));
  const indicador = chaves[0] ? INDICADOR_DA_CHAVE[chaves[0]] : null;
  const destaque = ativos.find((p) => p.id === t.destaqueId);
  const pauta = pautaSemanal(m, {
    data, linhas: numeros, funcionou: t.funcionou, travou: t.travou, foco: t.foco,
    destaque: destaque ? { nome: destaque.nome.split(" ")[0], fez: t.fez, importou: t.importou } : null,
    combinado: { oque: t.oque, quanto: t.quanto, ate: t.ate, como: t.como },
  });
  const anteriores = dados.reunioes.filter((r) => r.tipo === "semanal");
  const muda = (k: keyof typeof t) => (e: { target: { value: string } }) => { setT({ ...t, [k]: e.target.value }); setSalvo(false); };

  return (
    <>
      <Titulo voltar={{ href: "/pessoas", rotulo: "Minha equipe" }} titulo="Reunião semanal" sub={m.textos.semanal_sub} />
      {!ativos.length && <div className="card mb">Cadastre a sua equipe primeiro. <Link href="/pessoas">Ir para Minha equipe →</Link></div>}
      <div className="card mb">
        <div className="linha entre"><h2 style={{ margin: 0 }}>Os números da semana, por pessoa</h2><input type="date" value={data} onChange={(e) => setData(e.target.value)} style={{ maxWidth: 170 }} /></div>
        <p className="mudo">{puxou
          ? <>Números da semana de {dia(ini)} a {dia(fim)}, puxados do Fechamento de caixa. Pode corrigir qualquer um; a conversão é opcional.</>
          : <>Sem caixa por vendedora lançado de {dia(ini)} a {dia(fim)}. {m.textos.semanal_nota_numeros}</>}</p>
        <div className="tabela-wrap">
          <table className="tabela">
            <thead><tr><th>Pessoa</th>{COLUNAS.map(([, r]) => <th key={r}>{r}</th>)}</tr></thead>
            <tbody>
              {ativos.map((p) => (
                <tr key={p.id}>
                  <td><b>{p.nome}</b></td>
                  {COLUNAS.map(([k, r, d]) => (
                    <td key={k}><CampoNumero rotulo={`${r} de ${p.nome}`} dica={d} valor={linhaDe(p.id)[k]} aoMudar={(v) => { setLinhas({ ...linhas, [p.id]: { ...linhaDe(p.id), [k]: v } }); setSalvo(false); }} /></td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grade g2">
        <div className="card">
          <label className="rotulo">O que funcionou</label><textarea rows={2} value={t.funcionou} onChange={muda("funcionou")} />
          <label className="rotulo">O que travou</label><textarea rows={2} value={t.travou} onChange={muda("travou")} />
          <label className="rotulo">O foco da semana (um só)</label>
          <input type="text" value={t.foco} onChange={muda("foco")} placeholder={sugestoes[0] ?? "Ex.: oferecer a segunda peça em todo atendimento"} list="sugestoes-foco" />
          <datalist id="sugestoes-foco">{sugestoes.map((s) => <option key={s} value={s} />)}</datalist>
          <label className="rotulo">Destaque da semana</label>
          <select value={t.destaqueId} onChange={muda("destaqueId")}>
            <option value="">Escolha quem reconhecer</option>
            {ativos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </select>
          {t.destaqueId && (
            <div className="grade g2" style={{ gap: 12 }}>
              <div><label className="rotulo">O que fez</label><input type="text" value={t.fez} onChange={muda("fez")} placeholder="ofereceu a peça que combinava e a cliente levou as duas" /></div>
              <div><label className="rotulo">O que importou</label><input type="text" value={t.importou} onChange={muda("importou")} placeholder="O ticket dela subiu" /></div>
            </div>
          )}
          <label className="rotulo">Combinado da semana</label>
          <div className="grade g2" style={{ gap: 12 }}>
            <input type="text" value={t.oque} onChange={muda("oque")} placeholder="O quê (comportamento que dá para ver)" />
            <input type="text" value={t.quanto} onChange={muda("quanto")} placeholder="Quanto (número que dá para contar)" />
            <input type="text" value={t.ate} onChange={muda("ate")} placeholder="Até quando (dia marcado)" />
            <input type="text" value={t.como} onChange={muda("como")} placeholder="Como vou olhar (quando e onde)" />
          </div>
        </div>
        <div className="card card-borda" style={{ ["--c" as string]: "var(--orange)" }}>
          <h2>A pauta</h2>
          <pre style={{ whiteSpace: "pre-wrap", fontFamily: "inherit", fontSize: "var(--fs-texto-p)", lineHeight: 1.55, margin: 0 }}>{pauta}</pre>
          <div className="linha mt">
            <Copiar texto={pauta} rotulo="Copiar pauta" />
            <button className="btn s peq" type="button" disabled={salvo || !ativos.length} onClick={async () => {
              await reuniaoSalvar(portal.id, "semanal", data, { linhas: numeros, ...t }, pauta); setSalvo(true); recarregar();
            }}>{salvo ? "Registrada ✓" : "Registrar reunião"}</button>
          </div>
          {indicador && <p className="ajuda">Para o foco da semana: <Link href={`/pessoas/gincanas?ind=${encodeURIComponent(indicador)}`}>gincanas de {indicador} →</Link></p>}
          <p className="ajuda">Duas reuniões seguidas registradas são a prova do fundamento 02.4 · Reunião semanal no Curso.</p>
        </div>
      </div>

      {anteriores.length > 0 && (
        <>
          <div className="secao">Reuniões registradas</div>
          <div className="card">
            {anteriores.map((r) => (
              <details key={r.id} className="marcar" style={{ display: "block" }}>
                <summary style={{ cursor: "pointer" }}>{dia(r.data)}</summary>
                <pre style={{ whiteSpace: "pre-wrap", fontFamily: "inherit", fontSize: "var(--fs-apoio)" }}>{r.pauta}</pre>
                <Excluir pergunta="Excluir o registro desta reunião?" fazer={() => reuniaoTimeExcluir(r.id)} aoFim={recarregar} />
              </details>
            ))}
          </div>
        </>
      )}
    </>
  );
}
