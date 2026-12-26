"use client";

// Calendário anual de Ações estratégicas (Vendas): um tipo de campanha por mês, a data, a ideia, a data forte (âncora) e o filtro da marca.
// O resumo do ano mostra a mistura dos tipos e os pontos de atenção. De cada mês, "Planejar esta campanha" abre o Planejador.
import { confirmar } from "@/components/Confirmar";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Titulo } from "@/components/Titulo";
import { Carregando, useDados, usePortal } from "@/lib/hub";
import { supabaseBrowser } from "@/lib/supabase/client";
import { hoje } from "@/lib/formato";
import { buscarPlanejadas } from "@/lib/planejador";
import { FOCO_DO_MES, cicloDe, modelosDoMes } from "@/lib/campanhas-modelo";
import {
  DATAS_DO_MES, FILTRO, MESES_ANO, TIPOS_CAMPANHA, avisosDoAno, buscarCalendario, calendarioVazio, salvarCalendario,
  type Calendario, type Mes,
} from "@/lib/calendario";

export default function CalendarioMagnetico() {
  const { portal } = usePortal();
  const agora = hoje();
  const anoAtual = Number(agora.slice(0, 4));
  // De outubro em diante, abre já no ano que vem (é quando a loja planeja o ano seguinte).
  const [ano, setAno] = useState(Number(agora.slice(5, 7)) >= 10 ? anoAtual + 1 : anoAtual);
  const { dados } = useDados(() => buscarCalendario(portal.id, ano), [portal.id, ano]);
  const { dados: planejadas } = useDados(() => buscarPlanejadas(portal.id).catch(() => []), [portal.id]);
  // A campanha do cenário (a lista da Claudia, ex.: janeiro A/B/C): quando a loja tem, ela vale no lugar do modelo genérico.
  const { dados: doCenario } = useDados(async () => {
    const { data } = await supabaseBrowser().from("loja_campanhas").select("id, nome, inicio, fim, cenario, status")
      .eq("portal_id", portal.id).not("cenario", "is", null).gte("fim", `${ano}-01-01`).lte("inicio", `${ano}-12-31`);
    return (data ?? []) as { id: string; nome: string; inicio: string; fim: string; cenario: string; status: string }[];
  }, [portal.id, ano]);
  const [c, setC] = useState<Calendario | null>(null);
  const [status, setStatus] = useState("");
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => { if (dados) setC(dados); }, [dados]);
  if (!c || c.ano !== ano) return <Carregando />;

  // Salva sozinho, um instante depois da última mudança.
  const mudar = (n: Calendario) => {
    setC(n); setStatus("Salvando…");
    if (espera.current) clearTimeout(espera.current);
    espera.current = setTimeout(() => { salvarCalendario(portal.id, n).then(() => setStatus("Salvo")).catch((e) => setStatus(`Não salvou: ${(e as Error).message}`)); }, 700);
  };
  const mudarMes = (i: number, m: Partial<Mes>) => mudar({ ...c, meses: c.meses.map((x, k) => (k === i ? { ...x, ...m } : x)) });
  const feitos = c.meses.filter((m) => m.tipo);
  const minhas = c.datas.map((d) => d.trim()).filter(Boolean);
  const mesDe = (i: number) => `${ano}-${String(i + 1).padStart(2, "0")}`;

  return (
    <>
      <Titulo titulo="Calendário anual de Ações estratégicas" sub="Escolha um tipo de campanha para cada mês, passe a ideia pelo filtro da sua marca e confira se o ano ficou equilibrado. Tudo fica salvo aqui no Hub." />

      <div className="linha entre mb" style={{ gap: 10, flexWrap: "wrap" }}>
        <div className="chips">
          {[anoAtual, anoAtual + 1].map((a) => <button key={a} type="button" className={`chip ${a === ano ? "escolhido" : ""}`} aria-pressed={a === ano} onClick={() => setAno(a)}>{a}</button>)}
        </div>
        <span className="linha" style={{ gap: 10 }}>
          <small className="mudo" role="status">{status}</small>
          {/* As datas comemorativas moram aqui (mapa final, G1): as artes prontas delas abrem no Montador de datas. */}
          <Link className="btn s peq" href="/conteudo/avisos">Artes das datas comemorativas</Link>
          <Link className="btn s peq" href="/campanha/planejar">Construir uma campanha</Link>
          <button type="button" className="btn s peq" onClick={async () => { if ((await confirmar(`Apagar tudo o que está no calendário de ${ano} e começar do zero?`))) mudar(calendarioVazio(ano)); }}>Recomeçar</button>
        </span>
      </div>

      <div className="grade mb" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))", gap: 16, alignItems: "start" }}>
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Minhas datas diferentes</h3>
          <p className="mudo" style={{ marginTop: 0 }}>Até 5 datas do universo da sua marca (ex.: aniversário da loja). Elas aparecem como sugestão na ideia de cada mês.</p>
          {c.datas.map((d, k) => (
            <input key={k} type="text" className="mb" value={d} aria-label={`Data diferente ${k + 1}`} placeholder={k === 0 ? "Ex.: Aniversário da loja" : `Data ${k + 1}`}
              onChange={(e) => mudar({ ...c, datas: c.datas.map((x, j) => (j === k ? e.target.value : x)) })} />
          ))}
        </div>
        <div className="card">
          <div className="linha entre"><h3 style={{ margin: 0 }}>Resumo do ano</h3><b className="mudo">{feitos.length} de 12 meses</b></div>
          <div role="img" aria-label="Mistura de tipos de campanha no ano" style={{ display: "flex", height: 12, borderRadius: 3, overflow: "hidden", background: "var(--soft)", margin: "12px 0 8px" }}>
            {TIPOS_CAMPANHA.map((t) => { const n = feitos.filter((m) => m.tipo === t.id).length; return n ? <span key={t.id} style={{ width: `${(n / 12) * 100}%`, background: t.cor }} /> : null; })}
          </div>
          <div className="linha" style={{ gap: "4px 14px", flexWrap: "wrap", fontSize: "var(--fs-apoio)" }}>
            {TIPOS_CAMPANHA.map((t) => <span key={t.id} className="linha" style={{ gap: 6 }}><i style={{ width: 10, height: 10, background: t.cor, display: "inline-block", borderRadius: 2 }} />{t.nome} {feitos.filter((m) => m.tipo === t.id).length}</span>)}
          </div>
          {avisosDoAno(c).map((a) => <div key={a.texto} className={a.bom ? "aviso ok mt" : "ajuda mt"}>{a.texto}</div>)}
        </div>
      </div>

      <div className="grade" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 300px), 1fr))", gap: 14 }}>
        {c.meses.map((m, i) => {
          const tipo = TIPOS_CAMPANHA.find((t) => t.id === m.tipo);
          const sim = m.filtro.filter(Boolean).length;
          const plano = (planejadas ?? []).find((x) => x.inicio.startsWith(mesDe(i)));
          return (
            <article key={i} className="card" style={{ padding: 0, overflow: "hidden" }}>
              <div className="linha entre" style={{ padding: "10px 14px", background: tipo ? `color-mix(in srgb, ${tipo.cor} 18%, var(--superficie))` : "var(--soft)" }}>
                <h3 style={{ margin: 0 }}>{MESES_ANO[i]}</h3>
                <label className="linha" style={{ gap: 6, fontSize: "var(--fs-apoio)" }}><input type="checkbox" checked={m.ancora} onChange={(e) => mudarMes(i, { ancora: e.target.checked })} />Data forte</label>
              </div>
              <div style={{ padding: 14, display: "grid", gap: 10 }}>
                <div className="grade" role="group" aria-label={`Tipo de campanha de ${MESES_ANO[i]}`} style={{ gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                  {TIPOS_CAMPANHA.map((t) => (
                    <button key={t.id} type="button" title={t.ajuda} aria-pressed={m.tipo === t.id} onClick={() => mudarMes(i, { tipo: m.tipo === t.id ? "" : t.id })}
                      style={{ border: `1px solid ${m.tipo === t.id ? t.cor : "var(--line)"}`, background: m.tipo === t.id ? t.cor : "transparent", color: m.tipo === t.id ? "var(--fundo)" : "inherit", borderRadius: 6, padding: "7px 8px", fontSize: "var(--fs-apoio)", fontWeight: 600, cursor: "pointer", textAlign: "left" }}>
                      {t.nome}
                    </button>
                  ))}
                </div>
                <div className="grade" style={{ gridTemplateColumns: "96px 1fr", gap: 8 }}>
                  <input type="text" value={m.data} placeholder="Data" aria-label={`Data em ${MESES_ANO[i]}`} onChange={(e) => mudarMes(i, { data: e.target.value })} />
                  <input type="text" value={m.ideia} list={`ideias-${i}`} placeholder="Ideia da campanha" aria-label={`Ideia da campanha em ${MESES_ANO[i]}`} onChange={(e) => mudarMes(i, { ideia: e.target.value })} />
                  <datalist id={`ideias-${i}`}>{[...DATAS_DO_MES[i], ...minhas].map((d) => <option key={d} value={d} />)}</datalist>
                </div>
                <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
                  <legend className="linha entre" style={{ width: "100%", fontSize: "var(--fs-legenda)", fontWeight: 600, color: "var(--muted)" }}>
                    <span>FILTRO DA MARCA</span><span className={`selo ${sim === 4 ? "feito" : "espera"}`} style={{ fontSize: "var(--fs-legenda)" }}>{sim === 4 ? "Passou" : `${sim}/4`}</span>
                  </legend>
                  <div className="grade" style={{ gridTemplateColumns: "1fr 1fr", gap: "4px 10px", marginTop: 6 }}>
                    {FILTRO.map((f, k) => (
                      <label key={f} className="linha" style={{ gap: 6, fontSize: "var(--fs-apoio)", alignItems: "flex-start" }}>
                        <input type="checkbox" checked={m.filtro[k]} onChange={(e) => mudarMes(i, { filtro: m.filtro.map((v, j) => (j === k ? e.target.checked : v)) })} />{f}
                      </label>
                    ))}
                  </div>
                </fieldset>
                {(doCenario ?? []).filter((x) => x.inicio.startsWith(mesDe(i))).map((x) => (
                  <div key={x.id} className="aviso ok" style={{ margin: 0 }}>
                    <b>Sua campanha do mês: {x.nome}</b> · cenário {x.cenario} · {x.inicio.slice(8)}/{x.inicio.slice(5, 7)} a {x.fim.slice(8)}/{x.fim.slice(5, 7)}{x.status !== "liberada" ? " · esperando liberar" : ""}
                    <div><Link href={`/campanha?id=${x.id}`}>Abrir a campanha</Link></div>
                  </div>
                ))}
                {/* Campanhas-modelo do varejo com o ciclo de 15 dias; mês sem data forte: foco de coleção/giro. Com campanha do cenário no mês, ela vale no lugar. */}
                {(doCenario ?? []).some((x) => x.inicio.startsWith(mesDe(i))) ? null : modelosDoMes(ano, i + 1).length ? modelosDoMes(ano, i + 1).map((mo) => {
                  const c = cicloDe(mo, ano);
                  const dd = (x: string) => `${x.slice(8)}/${x.slice(5, 7)}`;
                  const jaPlanejada = (planejadas ?? []).some((x) => x.nome.toLowerCase() === mo.nome.toLowerCase() && x.inicio.slice(0, 4) === String(ano));
                  return (
                    <div key={mo.id} className="ajuda" style={{ margin: 0 }}>
                      <b>{mo.nome}</b> · Despertar {dd(c.despertar.de)} → Aquecer {dd(c.aquecer.de)} → Contagem {dd(c.contagem.de)} → Dia D {dd(c.diaD)} → Pós-venda {dd(c.posVenda.de)}
                      {!jaPlanejada && <div><Link href={`/campanha/planejar?modelo=${mo.id}&ano=${ano}`}>Montar no Planejador (ciclo de 15 dias)</Link></div>}
                    </div>
                  );
                }) : FOCO_DO_MES[i + 1] ? <p className="ajuda" style={{ margin: 0 }}><b>Sem data forte:</b> {FOCO_DO_MES[i + 1]}</p> : null}
                {plano
                  ? <Link className="btn s peq" href={`/campanha/planejar?id=${plano.id}`}>Ver o plano: {plano.nome}</Link>
                  : m.tipo && <Link className="btn s peq" href={`/campanha/planejar?nome=${encodeURIComponent(m.ideia)}&mes=${mesDe(i)}`}>Planejar esta campanha</Link>}
              </div>
            </article>
          );
        })}
      </div>
      <p className="mudo mt" style={{ fontSize: "var(--fs-apoio)" }}>Lançamento: coleção ou novidade. Posicionamento: mostra quem a loja é, sem falar de preço. Mini ativação: data diferente e curta, só se passar nas 4 perguntas do filtro. Desconto: giro do estoque parado; evite em meses seguidos.</p>
    </>
  );
}
