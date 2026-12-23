"use client";

// Mural da loja: as folhas da parede (missão/visão/valores, versículo, cartaz de valores, metas da semana e calendário).
// Cada folha tem Imprimir; cada texto tem Copiar. O texto de cada loja fica no banco.
import { EmAtualizacao } from "@/components/EmAtualizacao";
import { NumerosDoMural } from "@/components/NumerosDoMural";
import { CombinadosDoMural } from "@/components/CombinadosDoMural";
import { Icone as IconeLinha } from "@/components/Icone";
import { confirmar } from "@/components/Confirmar";
import { useEffect, useMemo, useRef, useState } from "react";
import { Titulo } from "@/components/Titulo";
import { Carregando, useDados, usePortal, useLojaFoco } from "@/lib/hub";
import { ESCALA, avisoDoMes, ehDona, codigoDoDia, comAlmocoDaLoja, conferirEscala, horasDasSemanas, horasDoDia, somarHora, lojaFechada, pessoaVazia, pessoasDaEscala, trocarCodigo, type EscalaMes, type PessoaEscala } from "@/lib/escala";
import { feriadoNacional } from "@/lib/feriados";
import { MesDaCliente } from "@/components/MesDaCliente";
import { datasDoMes, seloDaData } from "@/lib/calendario-varejo";
import { supabaseBrowser } from "@/lib/supabase/client";
import { hoje } from "@/lib/formato";
import { semanaDe } from "@/lib/leitura";
import { buscarCaixa, fimDoMes, nomeMes, somarMes, type Caixa } from "@/lib/caixa";
import { buscarPlano, metaDoPlano, metasDasPessoas, metasDoTime, vendaDoMes } from "@/lib/plano-mes";
import { quemVende, type Pessoa } from "@/lib/pessoas";
import { buscarKit } from "@/lib/kit";
import { CORES_EVENTO, bolinha, muralComMarca, buscarMural, completarMural, gradeDoMes, salvarMural, semanasDoMes, sortear, sugerirMensagem, type DadosMural } from "@/lib/mural";
import { metasDasVendedoras } from "@/lib/metas-vendedoras";

const somaDias = (d: string, n: number) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const fmt1 = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const COR_BOLA = { verde: "#2E9D57", amarela: "#F2C230", vermelha: "#D9332B" };

function Copiar({ texto }: { texto: string }) {
  const [ok, setOk] = useState(false);
  return <button type="button" className="btn s peq" onClick={async () => { try { await navigator.clipboard.writeText(texto); setOk(true); setTimeout(() => setOk(false), 1500); } catch { /* sem permissão */ } }}>{ok ? "Copiado ✓" : "Copiar"}</button>;
}
function imprimir(id: string, retrato: boolean) {
  const st = document.createElement("style");
  st.textContent = `@page{size:A4 ${retrato ? "portrait" : "landscape"};margin:0}`;
  document.head.appendChild(st);
  document.body.dataset.imprimir = id;
  const fim = () => { delete document.body.dataset.imprimir; st.remove(); window.removeEventListener("afterprint", fim); };
  window.addEventListener("afterprint", fim);
  setTimeout(() => window.print(), 50);
}

export default function Mural() {
  const { portal, vendedora } = usePortal();
  const lojas = portal.lojas?.length ? portal.lojas : [""];
  const [loja, setLoja] = useLojaFoco(true);
  // Loja marcada no seletor do topo: o mural é só dela; com as lojas juntas, um mural único para o time inteiro.
  const [lojaMarcada] = useLojaFoco();
  // Portal com mais de uma loja: um mural só para todas (folhas, metas e calendário iguais para o time inteiro).
  const unico = lojas.length > 1;
  const chave = unico ? "" : loja;
  const { dados: base, recarregar } = useDados(() => buscarMural(portal.id, chave), [portal.id, chave]);
  // A marca da loja (kit): as cores e o símbolo das folhas saem dela.
  const { dados: kit } = useDados(async () => {
    const k = await buscarKit(portal.id).catch(() => null);
    return { cores: (k?.identidade?.cores ?? null) as Partial<Record<"fundo" | "apoio" | "destaque" | "texto", string>> | null, logo: k?.identidade?.logo_img ?? null };
  }, [portal.id]);
  const [cru, setD] = useState<DadosMural | null>(null);
  const d = cru && kit ? muralComMarca(cru, kit) : cru;
  const [editando, setEditando] = useState(false);
  const [msg, setMsg] = useState("");
  useEffect(() => { if (base) setD(base); }, [base]);

  // O último estado gravado: cada gravação manda só o que mudou desde ele, sem apagar o que mudou por fora.
  const gravado = useRef<DadosMural | null>(null);
  useEffect(() => { if (base) gravado.current = base; }, [base]);
  async function guardar(novo: DadosMural) {
    // Login de vendedora: o mural é só para ver e imprimir.
    if (vendedora) return;
    // As cores e o símbolo da tela vêm do kit: os campos próprios do mural ficam como estavam (nada se apaga).
    if (cru) novo = { ...novo, cores: cru.cores, simbolo: cru.simbolo, simbolo2: cru.simbolo2 };
    setD(novo);
    try { await salvarMural(portal.id, chave, novo, gravado.current ?? undefined); gravado.current = novo; setMsg("Salvo ✓"); } catch (e) { setMsg(`Não salvou: ${(e as Error).message}`); }
    setTimeout(() => setMsg(""), 2000);
  }
  if (!d || !kit) return <Carregando />;
  const c = d.cores;
  const vazio = !d.missao && !d.visao && !d.valores.length;

  return (
    <>
      <style>{CSS}</style>
      <Titulo titulo="Mural" sub={vendedora ? "As folhas da parede da loja: metas da semana, escala e calendário." : "As folhas para imprimir e colocar na parede. Edite o texto, copie ou imprima cada folha."} />
      <EmAtualizacao portalId={portal.id} superficie="mural" style={{ marginBottom: 10 }} />
      {unico && !lojaMarcada && <p className="mudo mb" style={{ marginTop: 0 }}>Um mural só para as {lojas.length} lojas: as metas trazem as vendedoras de todas.</p>}
      <NumerosDoMural portalId={portal.id} loja={unico && !lojaMarcada ? "" : loja} />
      <CombinadosDoMural portalId={portal.id} pode={!vendedora} />
      <div className="secao">Recados e folhas da loja <small className="mudo" style={{ textTransform: "none", letterSpacing: 0 }}>· escritos por vocês</small></div>
      <div className={vendedora ? "mu-so-ler" : ""}>
      <div className="linha entre mb mu-edita">
        <span className="mudo">{msg}</span>
        <button type="button" className="btn s peq" onClick={() => setEditando(!editando)}>{editando ? "Fechar edição" : "Editar textos"}</button>
      </div>
      {vazio && !editando && <div className="aviso mb">O mural ainda não tem texto. Clique em "Editar textos" para escrever a missão, a visão e os valores.</div>}

      {editando && (
        <div className="card mb">
          {([["missao", "Missão"], ["visao", "Visão"], ["versiculo", "Versículo (opcional)"], ["versiculo_ref", "Onde fica o versículo (ex.: Salmos 125:1)"]] as const).map(([k, r]) => (
            <label key={k} style={{ display: "block", marginBottom: 10 }}><b>{r}</b>
              <textarea rows={k === "versiculo_ref" ? 1 : 3} value={d[k]} onChange={(e) => setD({ ...d, [k]: e.target.value })} onBlur={() => guardar(d)} style={{ width: "100%" }} /></label>
          ))}
          <label style={{ display: "block" }}><b>Valores (uma frase por linha)</b>
            <textarea rows={5} value={d.valores.join("\n")} onChange={(e) => setD({ ...d, valores: e.target.value.split("\n") })} onBlur={() => guardar({ ...d, valores: d.valores.filter((v) => v.trim()) })} style={{ width: "100%" }} /></label>
        </div>
      )}

      <MensagemSemana d={d} guardar={guardar} />

      {/* Folha 1: missão, visão e valores */}
      {!editando && (d.missao || d.visao || d.valores.length > 0) && (
        <Folha id="mvv" titulo="Missão, visão e valores" paisagem>
          <div className="mu-pag mu-mvv" style={{ fontFamily: "Poppins, Arial, sans-serif" }}>
            {([["MISSÃO", d.missao, c.f1, c.f1 === c.f1 ? c.texto : c.texto, "alvo"], ["VISÃO", d.visao, c.f2, c.claro, "olho"], ["VALORES", d.valores.join("\n"), c.f3, c.texto, "coracao"]] as const).map(([r, t, fundo, cor, ic]) => (
              <div key={r} className="mu-faixa" style={{ background: fundo, color: cor }}>
                <div className="mu-ic"><Icone ic={ic} cor={r === "MISSÃO" ? c.claro : cor} /><b style={{ color: r === "MISSÃO" ? "#EFE6DD" : cor }}>{r}</b></div>
                <p style={{ whiteSpace: "pre-line" }}>{t}</p>
              </div>
            ))}
            {d.simbolo && <img className="mu-simb" src={d.simbolo} alt="" />}
          </div>
        </Folha>
      )}

      {/* Folha 2: versículo */}
      {!editando && d.versiculo && (
        <Folha id="verso" titulo="Versículo" paisagem>
          <div className="mu-pag mu-verso" style={{ background: c.f3, fontFamily: "Poppins, Arial, sans-serif" }}>
            <p>{d.versiculo}</p><b>{d.versiculo_ref}</b>
            {d.simbolo && <img className="mu-simb" src={d.simbolo} alt="" />}
          </div>
        </Folha>
      )}

      {/* Folha 3: cartaz Nossos valores */}
      {d.cartaz.itens.length > 0 && (
        <Folha id="cartaz" titulo="Cartaz: nossos valores" onCopiar={d.cartaz.itens.map((i) => [i.nome, `${i.nome}\n${i.frase}\n${i.pontos.map((p) => `• ${p}`).join("\n")}`])}>
          <div className="mu-pag mu-cartaz" style={{ background: c.fundo, color: c.tinta }}>
            <header style={{ background: c.destaque, color: c.claro }}>
              {d.cartaz.simbolos[0] && <img src={d.cartaz.simbolos[0]} alt="" />}<h1>{d.cartaz.titulo}</h1>{d.cartaz.simbolos[1] && <img src={d.cartaz.simbolos[1]} alt="" />}
            </header>
            <div className="mu-grade">
              {d.cartaz.itens.map((i) => (
                <section key={i.nome} style={{ borderColor: c.suave }}>
                  <p className="mu-pre" style={{ color: c.destaque }}>{i.pre}</p>
                  <h2 style={{ background: c.suave, color: c.destaque }}>{i.nome}</h2>
                  <p className="mu-d">{i.frase}</p>
                  <ul>{i.pontos.map((p) => <li key={p} style={{ color: c.destaque }}><span style={{ color: c.tinta }}>{p}</span></li>)}</ul>
                </section>
              ))}
            </div>
            <footer style={{ color: c.destaque }}>{d.cartaz.rodape}</footer>
          </div>
        </Folha>
      )}

      <Metas portalId={portal.id} loja={loja} varias={lojas.length > 1} soDaLoja={!!lojaMarcada} d={d} guardar={guardar} />
      <EscalaDoMes portalId={portal.id} loja={loja} varias={lojas.length > 1} soDaLoja={lojaMarcada} d={d} guardar={guardar} />
      <Calendario portalId={portal.id} d={d} guardar={guardar} />
      <DiaDoConhecimento portalId={portal.id} loja={loja} varias={false} d={d} guardar={guardar} />
      {!!recarregar && null}
      </div>
    </>
  );
}

/** Mensagem da semana: frase ou versículo para imprimir e colocar na parede. Já vem uma sugestão; a loja troca, pede outra ou escreve a sua. */
function MensagemSemana({ d, guardar }: { d: DadosMural; guardar: (n: DadosMural) => void }) {
  const semana = semanaDe(hoje());
  const [desloc, setDesloc] = useState(0);
  const sug = sugerirMensagem(semana, desloc);
  const salva = d.mensagens?.[semana];
  const atual = salva ?? { texto: sug.texto, ref: sug.ref };
  const [editando, setEditando] = useState(false);
  const [rascunho, setRascunho] = useState(atual);
  const c = d.cores;
  const salvar = (m: { texto: string; ref: string }) => { guardar({ ...d, mensagens: { ...(d.mensagens ?? {}), [semana]: m } }); setEditando(false); };
  return (
    <>
      <Folha id="msg" titulo="Mensagem da semana" paisagem onCopiar={[["Texto", `${atual.texto} ${atual.ref}`.trim()]]}>
        <div className="mu-pag mu-verso" style={{ background: c.f3, fontFamily: "Poppins, Arial, sans-serif" }}>
          <p>{atual.texto}</p><b>{atual.ref}</b>
          {d.simbolo && <img className="mu-simb" src={d.simbolo} alt="" />}
        </div>
      </Folha>
      <div className="linha mb mu-edita" style={{ gap: 6, flexWrap: "wrap" }}>
        {!salva && !editando && <span className="ajuda" style={{ margin: 0 }}>Sugestão pronta ({sug.tema.toLowerCase()}). Troque se quiser.</span>}
        {!editando && <button type="button" className="btn s peq" onClick={() => { const n = sugerirMensagem(semana, desloc + 1); setDesloc(desloc + 1); guardar({ ...d, mensagens: { ...(d.mensagens ?? {}), [semana]: { texto: n.texto, ref: n.ref } } }); }}>Outra sugestão</button>}
        {!editando && <button type="button" className="btn s peq" onClick={() => { setRascunho(atual); setEditando(true); }}>Escrever a minha</button>}
        {!editando && salva && <button type="button" className="btn s peq" onClick={() => { const m = { ...(d.mensagens ?? {}) }; delete m[semana]; guardar({ ...d, mensagens: m }); }}>Voltar para a sugestão</button>}
      </div>
      {editando && (
        <div className="card mb">
          <label style={{ display: "block", marginBottom: 8 }}><b>Frase</b>
            <textarea rows={3} value={rascunho.texto} onChange={(e) => setRascunho({ ...rascunho, texto: e.target.value })} style={{ width: "100%" }} /></label>
          <label style={{ display: "block" }}><b>De onde vem (opcional, ex.: Salmos 37:5)</b>
            <input value={rascunho.ref} onChange={(e) => setRascunho({ ...rascunho, ref: e.target.value })} style={{ width: "100%" }} /></label>
          <div className="linha mt" style={{ gap: 6 }}>
            <button type="button" className="btn p peq" onClick={() => salvar(rascunho)}>Salvar</button>
            <button type="button" className="btn s peq" onClick={() => setEditando(false)}>Cancelar</button>
          </div>
        </div>
      )}
    </>
  );
}

function Icone({ ic, cor }: { ic: "alvo" | "olho" | "coracao"; cor: string }) {
  const p = { width: 90, height: 90, viewBox: "0 0 24 24", fill: "none", stroke: cor, strokeWidth: 1.4, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  if (ic === "alvo") return <svg {...p}><circle cx="11" cy="13" r="8" /><circle cx="11" cy="13" r="3.5" fill={cor} /><path d="M12 12l8-8M16 4h4v4" /></svg>;
  if (ic === "olho") return <svg {...p}><path d="M1.5 12S5.5 5 12 5s10.5 7 10.5 7-4 7-10.5 7S1.5 12 1.5 12z" /><circle cx="12" cy="12" r="3.6" /></svg>;
  return <svg {...p}><path d="M12 20.5S3 14.5 3 8.8A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 9 1.8c0 5.7-9 11.7-9 11.7z" strokeWidth="1.8" /></svg>;
}

function Folha({ id, titulo, paisagem, onCopiar, children }: { id: string; titulo: string; paisagem?: boolean; onCopiar?: [string, string][]; children: React.ReactNode }) {
  return (
    <div className="card mb mu-folha" data-folha={id}>
      <div className="linha entre mb" style={{ flexWrap: "wrap", gap: 8 }}>
        <b>{titulo}</b>
        <span className="linha" style={{ gap: 6, flexWrap: "wrap" }}>
          {onCopiar?.filter(([, t]) => t).map(([r, t]) => <span key={r} className="linha" style={{ gap: 4 }}><span className="mudo">{r}</span><Copiar texto={t} /></span>)}
          <button type="button" className="btn p peq" onClick={() => imprimir(id, !paisagem)}>Imprimir esta folha</button>
        </span>
      </div>
      <div className="mu-moldura">{children}</div>
    </div>
  );
}

/** Folha A4 paisagem em tamanho real (297 × 210 mm): na tela encolhe para caber, na impressão sai em medida exata. */
const A4_LARG = 297 * 96 / 25.4, A4_ALT = 210 * 96 / 25.4;
function EscalaA4({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [esc, setEsc] = useState(0.8);
  useEffect(() => {
    const medir = () => { const w = ref.current?.clientWidth ?? 0; if (w) setEsc(Math.min(1, w / A4_LARG)); };
    medir();
    const ro = new ResizeObserver(medir);
    if (ref.current) ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={ref} className="mu-esc" style={{ width: "100%", height: A4_ALT * esc }}>
      <div className="mu-a4" style={{ width: "297mm", height: "210mm", transform: `scale(${esc})`, transformOrigin: "0 0" }}>{children}</div>
    </div>
  );
}

function Metas({ portalId, loja, varias, soDaLoja = false, d, guardar }: { portalId: string; loja: string; varias: boolean; soDaLoja?: boolean; d: DadosMural; guardar: (n: DadosMural) => void }) {
  const [semana, setSemana] = useState(semanaDe(hoje()));
  const mes = semana.slice(0, 7);
  // Qual semana do mês é (1 = a primeira segunda-feira do mês).
  const nSemana = Math.max(1, semanasDoMes(mes).indexOf(semana) + 1);
  const { dados } = useDados(async () => {
    const meses = [...new Set([mes, somaDias(semana, 6).slice(0, 7)])];
    const [plano, caixas, time, venda] = await Promise.all([
      buscarPlano(portalId, mes),
      Promise.all(meses.map((m) => buscarCaixa(portalId, m))).then((r) => r.flat()),
      supabaseBrowser().from("loja_equipe").select("id, portal_id, nome, funcao, entrada, ativo, loja, respostas, perfil, respondido_por, perfil_em, motor").eq("portal_id", portalId).eq("ativo", true).then((r) => (r.data ?? []) as unknown as Pessoa[]),
      // Venda do mês da fonte única (venda_do_mes): sem caixa no mês, o relatório de vendas ou o declarado.
      vendaDoMes(portalId, mes, varias && soDaLoja ? loja : "").catch(() => null),
    ]);
    return { plano, caixas, time, venda };
  }, [portalId, semana, loja, varias, soDaLoja]);
  const linhas = useMemo(() => {
    if (!dados) return [];
    const todas = varias && !soDaLoja; // lojas juntas: mural único (as vendedoras de todas na mesma folha); loja marcada: só a dela
    const time = quemVende(dados.time.filter((p) => !varias || todas || !p.loja || p.loja === loja));
    const dp = dados.plano?.dados ?? {};
    // A meta de cada pessoa vem da meta da loja dela (com todas as lojas na folha, cada uma na sua).
    const lojaDe = (p: Pessoa) => (varias ? (p.loja || loja) : "");
    // A meta de cada pessoa é a do Plano do mês (metasDasPessoas, a mesma regra do Caixa e da Reunião mensal).
    const metas: Record<string, number> = metasDasVendedoras(dp, dados.time);
    const dias = Number(fimDoMes(mes).slice(8));
    const fim = somaDias(semana, 6);
    const doDia = dados.caixas.filter((x: Caixa) => (!varias || todas || x.loja === loja) && x.dia >= semana && x.dia <= fim);
    // Regra: a meta da semana é o que falta da meta do mês dividido pelas semanas que restam, olhando o que já foi vendido antes desta semana.
    // O Hub recalcula sozinho toda semana, para todas as lojas; o que a equipe escrever na mão vale mais.
    const semanasMes = semanasDoMes(mes);
    const restantes = Math.max(1, semanasMes.length - Math.max(0, semanasMes.indexOf(semana)));
    const antes = dados.caixas.filter((x: Caixa) => (!varias || todas || x.loja === loja) && x.dia.startsWith(mes) && x.dia < semana);
    const auto = (mensal: number | null, vendido: number) => (mensal ? Math.max(0, Math.round(((mensal - vendido) / restantes) / 10) * 10) : null);
    const calcular = (p: Pessoa) => {
      let fat = 0, vendas = 0, pecas = 0, antesFat = 0;
      for (const x of doDia) for (const v of x.vendedoras ?? []) if (v.pessoa_id === p.id) { fat += Number(v.faturamento); vendas += Number(v.vendas); pecas += Number(v.pecas); }
      for (const x of antes) for (const v of x.vendedoras ?? []) if (v.pessoa_id === p.id) antesFat += Number(v.faturamento);
      const pa = vendas ? pecas / vendas : null, tkm = vendas ? fat / vendas : null;
      const calculada = auto(metas[p.id] ?? null, antesFat);
      // A calculada é o padrão; o valor que a gestora escreveu vale mais e aparece como "ajustada pela gestora".
      const ajuste = d.metas_semana?.[semana]?.[p.id];
      const semanal = ajuste ?? calculada;
      return { id: p.id, nome: p.nome.split(" ")[0], loja: todas ? lojaDe(p) : "", pa, tkm, fat, semanal, calculada, ajustada: ajuste != null, mensal: metas[p.id] ?? null, b: bolinha(pa, tkm, d.pa, d.tkm) };
    };
    // Quem tem meta pessoal 0 no plano (ex.: a dona que também vende) não aparece sozinha: as vendas dela entram na linha "Loja".
    const semMeta = new Set(time.filter((p) => dp.metas?.[p.id] === 0).map((p) => p.id));
    if (!semMeta.size || varias) return time.map(calcular);
    const visiveis = time.filter((p) => !semMeta.has(p.id)).map(calcular);
    // A linha "Loja" é o que sobra da loja sem as vendedoras que têm meta pessoal: meta da loja menos a delas, e as vendas das demais (dona, apoio e vendas sem nome).
    const metaLojaMes = metaDoPlano(dp, varias && !todas ? loja : undefined);
    const comMeta = new Set(visiveis.map((v) => v.id));
    const metaL = metaLojaMes ? Math.max(0, metaLojaMes - visiveis.reduce((t, v) => t + (v.mensal ?? 0), 0)) : null;
    let fatL = 0, vendasL = 0, pecasL = 0, antesL = 0;
    for (const x of doDia) for (const v of x.vendedoras ?? []) if (!v.pessoa_id || !comMeta.has(v.pessoa_id)) { fatL += Number(v.faturamento); vendasL += Number(v.vendas); pecasL += Number(v.pecas); }
    for (const x of antes) for (const v of x.vendedoras ?? []) if (!v.pessoa_id || !comMeta.has(v.pessoa_id)) antesL += Number(v.faturamento);
    const paL = vendasL ? pecasL / vendasL : null, tkmL = vendasL ? fatL / vendasL : null;
    const calcL = auto(metaL, antesL);
    const linhaLoja = { id: "loja", nome: "Loja", loja: "", pa: paL, tkm: tkmL, fat: fatL, semanal: d.metas_semana?.[semana]?.loja ?? calcL, calculada: calcL, ajustada: d.metas_semana?.[semana]?.loja != null, mensal: metaL, b: bolinha(paL, tkmL, d.pa, d.tkm) };
    return [linhaLoja, ...visiveis];
  }, [dados, loja, varias, soDaLoja, semana, mes, nSemana, d.pa, d.tkm, d.metas_todas, d.metas_semana]);
  if (!dados) return <Carregando />;
  // Meta geral da loja no mês (do Planeje) e o que já vendeu no mês, pelo caixa.
  // Trava de loja: com uma loja marcada, a meta e o vendido do cabeçalho são só dela.
  const soUma = varias && soDaLoja && !!loja;
  const metaLoja = metaDoPlano(dados.plano?.dados ?? {}, soUma ? loja : undefined);
  const doCaixaMes = dados.caixas.filter((x: Caixa) => x.dia.startsWith(mes) && (!soUma || x.loja === loja)).reduce((t: number, x: Caixa) => t + (Number(x.faturamento) || 0), 0);
  const vendidoMes = doCaixaMes > 0 ? doCaixaMes : dados.venda && dados.venda.origem !== "caixa" ? dados.venda.valor : 0;
  const vazias = Math.max(0, 6 - linhas.length);
  // Altura de cada linha em mm: 14 até 7 linhas; mais que isso, o mínimo que ainda comporta a bolinha de 12 mm.
  const totalLinhas = linhas.length + vazias;
  const altLinha = totalLinhas <= 7 ? 14 : 12.6;
  const topoLegenda = 44 + 11 + totalLinhas * altLinha + 8;
  return (
    <div className="card mb mu-folha" data-folha="metas">
      <div className="linha entre mb" style={{ flexWrap: "wrap", gap: 8 }}>
        <b>Metas da semana</b>
        <span className="linha" style={{ gap: 6, flexWrap: "wrap" }}>
          <button type="button" className="btn s peq" onClick={() => setSemana(somaDias(semana, -7))}>‹</button>
          <span>{semana.slice(8)}/{semana.slice(5, 7)} a {somaDias(semana, 6).slice(8)}/{somaDias(semana, 6).slice(5, 7)}</span>
          <button type="button" className="btn s peq" onClick={() => setSemana(somaDias(semana, 7))}>›</button>
          <button type="button" className="btn p peq" onClick={() => imprimir("metas", false)}>Imprimir esta folha</button>
        </span>
      </div>
      <div className="linha mb mu-edita" style={{ gap: 14, flexWrap: "wrap" }}>
        <label>P.A. meta <input type="number" step="0.1" value={d.pa} onChange={(e) => guardar({ ...d, pa: Number(e.target.value) })} style={{ width: 70 }} /></label>
        <label>TKM meta (R$) <input type="number" step="10" value={d.tkm} onChange={(e) => guardar({ ...d, tkm: Number(e.target.value) })} style={{ width: 90 }} /></label>
      </div>
      {linhas.length > 0 && (
        <div className="card mb mu-edita">
          <b style={{ fontSize: 14 }}>Meta desta semana (semana {nSemana}), por vendedora</b> <EmAtualizacao portalId={portalId} superficie="metas_vendedoras" />
          <p className="ajuda" style={{ margin: "4px 0 8px" }}>A meta de cada semana é a calculada pelo Hub: o que falta da meta do mês dividido pelas semanas que restam, olhando o que a loja já vendeu. Se precisar de outro valor, escreva aqui: ele vale para esta semana e aparece marcado "ajustada pela gestora". Apague o número para voltar à calculada.</p>
          <div className="linha" style={{ gap: 12, flexWrap: "wrap" }}>
            {linhas.map((l) => (
              <label key={`${semana}-${l.id}`} className="ajuda" style={{ display: "block" }}>{l.nome}{l.loja ? ` · ${l.loja}` : ""}
                <input type="number" step="10" min="0" style={{ width: 110, display: "block" }} placeholder={l.calculada ? String(l.calculada) : "R$"} defaultValue={d.metas_semana?.[semana]?.[l.id] ?? ""}
                  onBlur={(e) => {
                    const v = e.target.value.trim() === "" ? null : Math.max(0, Number(e.target.value));
                    const atual = { ...(d.metas_semana ?? {}) };
                    const dessa = { ...(atual[semana] ?? {}) };
                    if (v == null || Number.isNaN(v)) delete dessa[l.id]; else dessa[l.id] = v;
                    if (Object.keys(dessa).length) atual[semana] = dessa; else delete atual[semana];
                    if (JSON.stringify(atual) !== JSON.stringify(d.metas_semana ?? {})) guardar({ ...d, metas_semana: atual });
                  }} />
                {l.ajustada && <small style={{ display: "block", color: "var(--acento)" }}>ajustada pela gestora{l.calculada ? ` · calculada ${brl(l.calculada)}` : ""}</small>}
              </label>
            ))}
          </div>
        </div>
      )}
      <div className="mu-moldura">
        <EscalaA4>
          <div className="mu-pag mu-m2" style={{ fontFamily: "Poppins, Arial, sans-serif" }}>
            <div className="mu-m2-topo" style={{ background: d.cores.f2 }}><h1>METAS DA SEMANA {nomeMes(mes).split(" ")[0].toUpperCase()}</h1></div>
            <h2>INDICADORES E ACOMPANHAMENTO · META DA LOJA EM {nomeMes(mes).split(" ")[0].toUpperCase()}: {metaLoja ? brl(metaLoja) : "R$ ______"} · VENDIDO NO MÊS: {vendidoMes > 0 ? brl(vendidoMes) : "R$ ______"}</h2>
            <table style={{ ["--lh" as string]: `${altLinha}mm` }}>
              <colgroup><col style={{ width: "44mm" }} /><col style={{ width: "33mm" }} /><col style={{ width: "37mm" }} /><col style={{ width: "40mm" }} /><col style={{ width: "41mm" }} /><col style={{ width: "41mm" }} /><col style={{ width: "14mm" }} /></colgroup>
              <thead><tr><th>VENDEDORA</th><th>P.A. <i>(Meta: {fmt1(d.pa)})</i></th><th>TKM <i>(Meta: {brl(d.tkm)})</i></th><th>META DO MÊS</th><th>META DA SEMANA {nSemana}</th><th>REALIZADO NA SEMANA</th><th style={{ fontSize: "2.2mm" }}>BOLINHA</th></tr></thead>
              <tbody>
                {linhas.map((l) => (
                  <tr key={l.id}><td>{l.nome}{l.loja && <small style={{ display: "block", fontWeight: 400, opacity: .7, fontSize: "2.6mm" }}>{l.loja}</small>}</td><td>{l.pa != null ? fmt1(l.pa) : ""}</td><td>{l.tkm != null ? brl(l.tkm) : ""}</td><td>{l.mensal ? brl(l.mensal) : ""}</td><td>{l.semanal ? brl(l.semanal) : ""}{l.ajustada && l.semanal ? <small style={{ display: "block", fontWeight: 400, opacity: .7, fontSize: "2.4mm" }}>ajustada pela gestora</small> : null}</td><td>{l.fat > 0 ? brl(l.fat) : ""}</td>
                    <td><span className="mu-b12" style={l.b ? { background: COR_BOLA[l.b], borderColor: COR_BOLA[l.b] } : undefined} /></td></tr>
                ))}
                {Array.from({ length: vazias }, (_, i) => <tr key={`v${i}`}><td /><td /><td /><td /><td /><td /><td><span className="mu-b12" /></td></tr>)}
              </tbody>
            </table>
            <h3 style={{ top: `${topoLegenda}mm` }}>LEGENDA DA BOLINHA</h3>
            <p className="mu-m2-leg" style={{ top: `${topoLegenda + 10}mm` }}><span><i style={{ background: COR_BOLA.verde }} />Verde: Superou PA e TKM</span><span><i style={{ background: COR_BOLA.amarela }} />Amarela: Bateu apenas um</span><span><i style={{ background: COR_BOLA.vermelha }} />Vermelha: Abaixo de ambos</span></p>
            {d.simbolo && <img className="mu-simb" src={d.simbolo} alt="" />}
          </div>
        </EscalaA4>
      </div>
      <p className="ajuda" style={{ marginBottom: 0 }}>P.A., TKM, o realizado e a bolinha vêm do fechamento de caixa de cada vendedora. A meta da semana é calculada pelo Hub: o que falta da meta do mês dividido pelas semanas que restam, atualizada a cada semana com o caixa. Quem tem meta pessoal 0 no plano entra na linha "Loja". Folha A4 em medida exata: na impressão, deixe em tamanho real (100%).</p>
    </div>
  );
}

/** Dia do conhecimento: toda semana uma pessoa do time apresenta um tema por 30 minutos, no primeiro horário do dia.
 *  A gestão define os temas do mês; o sorteio é na 1ª reunião do mês. A folha tem espaço para escrever o tema à mão. */
function DiaDoConhecimento({ portalId, loja, varias, d, guardar }: { portalId: string; loja: string; varias: boolean; d: DadosMural; guardar: (n: DadosMural) => void }) {
  const [mes, setMes] = useState(hoje().slice(0, 7));
  const [editar, setEditar] = useState(false);
  const { dados: time } = useDados(async () => {
    const { data } = await supabaseBrowser().from("loja_equipe").select("nome, loja").eq("portal_id", portalId).eq("ativo", true).order("nome");
    return ((data ?? []) as { nome: string; loja: string | null }[]).filter((p) => !varias || !p.loja || p.loja === loja).map((p) => p.nome.split(" ")[0]);
  }, [portalId, loja, varias]);
  const semanas = semanasDoMes(mes);
  const atual = d.conhecimento[mes] ?? { temas: [], semanas: {} };
  const [temas, setTemas] = useState(atual.temas.join("\n"));
  useEffect(() => { setTemas((d.conhecimento[mes]?.temas ?? []).join("\n")); }, [mes]); // eslint-disable-line react-hooks/exhaustive-deps
  const mudar = (c: typeof atual) => guardar({ ...d, conhecimento: { ...d.conhecimento, [mes]: c } });
  const listaTemas = temas.split("\n").map((x) => x.trim()).filter(Boolean);
  const ate = (s: string) => somaDias(s, 6);
  const dm = (x: string) => `${x.slice(8)}/${x.slice(5, 7)}`;
  return (
    <div className="card mb mu-folha" data-folha="conhec">
      <div className="linha entre mb" style={{ flexWrap: "wrap", gap: 8 }}>
        <b>Dia do conhecimento</b>
        <span className="linha" style={{ gap: 6, flexWrap: "wrap" }}>
          <button type="button" className="btn s peq" onClick={() => setMes(somarMes(mes, -1))}>‹</button><span>{nomeMes(mes)}</span>
          <button type="button" className="btn s peq" onClick={() => setMes(somarMes(mes, 1))}>›</button>
          <button type="button" className="btn s peq mu-edita" onClick={() => setEditar(!editar)}>{editar ? "Fechar" : "Temas e sorteio"}</button>
          <button type="button" className="btn p peq" onClick={() => imprimir("conhec", false)}>Imprimir esta folha</button>
        </span>
      </div>
      {editar && (
        <div className="card mb" style={{ background: "var(--superficie-suave)" }}>
          <label style={{ display: "block" }}><b>Temas do mês, definidos pela gestão (um por linha)</b>
            <textarea rows={5} value={temas} onChange={(e) => setTemas(e.target.value)} onBlur={() => mudar({ ...atual, temas: listaTemas })} placeholder={"Ex.: Como apresentar o crediário\nOs tecidos da coleção nova\nComo fazer o pós-venda"} style={{ width: "100%" }} /></label>
          <div className="linha mt" style={{ gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="btn p peq" disabled={!listaTemas.length || !time?.length} onClick={async () => {
              if (Object.values(atual.semanas).some((x) => x.tema || x.pessoa) && !(await confirmar("Sortear de novo? O tema e o responsável de cada semana serão trocados."))) return;
              mudar({ temas: listaTemas, semanas: sortear(semanas, listaTemas, time ?? []) });
            }}>Sortear (1ª reunião do mês)</button>
            <small className="mudo">{time?.length ? `${time.length} pessoas no sorteio · ${semanas.length} semanas no mês` : "Cadastre o time em Minha equipe para sortear."}</small>
          </div>
          <div className="mt">
            {semanas.map((s) => {
              const x = atual.semanas[s] ?? { tema: "", pessoa: "" };
              const muda = (y: Partial<typeof x>) => mudar({ ...atual, semanas: { ...atual.semanas, [s]: { ...x, ...y } } });
              return (
                <div key={s} className="linha" style={{ gap: 6, flexWrap: "wrap", marginBottom: 6 }}>
                  <small style={{ width: 90 }}><b>{dm(s)} a {dm(ate(s))}</b></small>
                  <input value={x.tema} onChange={(e) => muda({ tema: e.target.value })} placeholder="Tema" style={{ flex: 2, minWidth: 160 }} list="mu-temas" />
                  <select value={x.pessoa} onChange={(e) => muda({ pessoa: e.target.value })} style={{ flex: 1, minWidth: 120 }}>
                    <option value="">Responsável</option>{(time ?? []).map((p) => <option key={p}>{p}</option>)}
                  </select>
                  <button type="button" className="btn s peq" aria-label="Limpar a semana" onClick={async () => { if ((await confirmar("Limpar o tema e o responsável desta semana?"))) muda({ tema: "", pessoa: "" }); }}>✕</button>
                </div>
              );
            })}
            <datalist id="mu-temas">{listaTemas.map((t) => <option key={t} value={t} />)}</datalist>
          </div>
        </div>
      )}
      <div className="mu-moldura">
        <div className="mu-pag mu-metas mu-conhec" style={{ fontFamily: "Poppins, Arial, sans-serif" }}>
          <div className="mu-topo" style={{ background: d.cores.f2 }}><h1>DIA DO CONHECIMENTO {nomeMes(mes).split(" ")[0].toUpperCase()}</h1></div>
          <h2>30 MINUTOS NO PRIMEIRO HORÁRIO DO DIA · UMA PESSOA DO TIME POR SEMANA</h2>
          <table>
            <thead><tr><th style={{ width: "18%" }}>SEMANA</th><th>TEMA</th><th style={{ width: "24%" }}>RESPONSÁVEL</th></tr></thead>
            <tbody>
              {semanas.map((s) => { const x = atual.semanas[s]; return (
                <tr key={s}><td>{dm(s)} a {dm(ate(s))}</td><td className="mu-tema">{x?.tema ?? ""}</td><td>{x?.pessoa ?? ""}</td></tr>
              ); })}
            </tbody>
          </table>
          <p className="mu-leg" style={{ marginTop: "2%" }}>Tema sorteado na 1ª reunião do mês, entre os temas definidos pela gestão.</p>
          {d.simbolo && <img className="mu-simb" src={d.simbolo} alt="" />}
        </div>
      </div>
      <p className="ajuda" style={{ marginBottom: 0 }}>A gestão escreve os temas do mês e sorteia na 1ª reunião. Dá para trocar o tema e o responsável de cada semana à mão. A folha impressa tem espaço para escrever o tema.</p>
    </div>
  );
}

/** Escala do mês: uma linha por pessoa do time, uma coluna por dia. Tocar no dia troca: folga, só manhã, só tarde, férias.
 *  Embaixo, a conferência das regras da jornada (fim da escala 6x1 a partir de 16/12/2026), como na ferramenta Escala sem susto. */
function EscalaDoMes({ portalId, varias, soDaLoja = "", d, guardar }: { portalId: string; loja: string; varias: boolean; soDaLoja?: string; d: DadosMural; guardar: (n: DadosMural) => void }) {
  const [mes, setMes] = useState(hoje().slice(0, 7));
  const lojaDaPessoa = useRef<Record<string, string>>({});
  const [editar, setEditar] = useState(false);
  const { dados: time } = useDados(async () => {
    const { data } = await supabaseBrowser().from("loja_equipe").select("nome, loja, funcao").eq("portal_id", portalId).eq("ativo", true).order("nome");
    // Todas as pessoas de todas as lojas do portal na mesma folha (com o nome da loja quando há mais de uma). Dona não entra.
    // Loja marcada no seletor: só o time dela (quem está sem loja trabalha nas duas).
    const lista = ((data ?? []) as { nome: string; loja: string | null; funcao: string | null }[]).filter((p) => !ehDona(p.funcao) && (!soDaLoja || !p.loja || p.loja === soDaLoja));
    lojaDaPessoa.current = Object.fromEntries(lista.map((p) => [p.nome, varias ? p.loja ?? "" : ""]));
    return lista.sort((x, y) => (x.loja ?? "").localeCompare(y.loja ?? "") || x.nome.localeCompare(y.nome)).map((p) => p.nome);
  }, [portalId, varias, soDaLoja]);
  const [a, m] = mes.split("-").map(Number);
  const nDias = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const dias = Array.from({ length: nDias }, (_, i) => String(i + 1).padStart(2, "0"));
  const semana = (dd: string) => new Date(Date.UTC(a, m - 1, Number(dd))).getUTCDay();
  const LETRA = ["D", "S", "T", "Q", "Q", "S", "S"];
  const anterior = d.escala?.[somarMes(mes, -1)];
  const doMes: EscalaMes = d.escala?.[mes] ?? { abreDomingo: anterior?.abreDomingo ?? false, fecha: anterior?.fecha ?? [], pessoas: {}, fora: anterior?.fora ?? [], extras: anterior?.extras ?? [], almocoLoja: anterior?.almocoLoja ?? null };
  const nomes = pessoasDaEscala(time ?? [], doMes);
  const [nova, setNova] = useState("");
  const incluir = () => { const n = nova.trim(); if (!n) return; salvarMes({ ...doMes, extras: [...new Set([...(doMes.extras ?? []), n])], fora: (doMes.fora ?? []).filter((x) => x !== n) }); setNova(""); };
  const tirar = async (n: string) => { if (!(await confirmar(`Tirar ${n.split(" ")[0]} da escala de ${nomeMes(mes).toLowerCase()}?`))) return; salvarMes({ ...doMes, extras: (doMes.extras ?? []).filter((x) => x !== n), fora: (time ?? []).includes(n) ? [...new Set([...(doMes.fora ?? []), n])] : doMes.fora ?? [] }); };
  const pessoa = (n: string): PessoaEscala => doMes.pessoas[n] ?? { ...pessoaVazia(), ...(anterior?.pessoas[n] ? { entrada: anterior.pessoas[n].entrada, saida: anterior.pessoas[n].saida, almoco: anterior.pessoas[n].almoco, almocoDe: anterior.pessoas[n].almocoDe, sabado: anterior.pessoas[n].sabado } : {}) };
  const salvarMes = (x: EscalaMes) => guardar({ ...d, escala: { ...(d.escala ?? {}), [mes]: x } });
  const mudar = (n: string, x: PessoaEscala) => salvarMes({ ...doMes, pessoas: { ...doMes.pessoas, [n]: x } });
  const estilo = (c: string) => { const x = ESCALA.find((y) => y.c === c); return x ? { background: x.cor, color: x.letra } : undefined; };
  // A conferência considera todo o time, mesmo quem ainda não tem nada marcado (dia normal em todos os dias).
  const alertas = nomes.length ? conferirEscala(mes, { ...doMes, pessoas: Object.fromEntries(nomes.map((n) => [n, pessoa(n)])) }) : [];
  const erros = alertas.filter((x) => x.erro).length;
  const fechado = (dd: string) => lojaFechada(doMes, semana(dd));
  const DIAS_FECHA = [["Domingo", 0], ["Segunda", 1], ["Terça", 2], ["Quarta", 3], ["Quinta", 4], ["Sexta", 5], ["Sábado", 6]] as const;
  const marcarFecha = (wd: number, sim: boolean) => {
    if (wd === 0) return salvarMes({ ...doMes, abreDomingo: !sim });
    const f = new Set(doMes.fecha ?? []); if (sim) f.add(wd); else f.delete(wd);
    salvarMes({ ...doMes, fecha: [...f].sort() });
  };
  const hora = (h: string) => { const [hh, mm] = h.split(":"); return `${Number(hh)}h${mm && mm !== "00" ? mm : ""}`; };
  const horas = (h: number) => { const t = Math.round(h * 60); return `${Math.floor(t / 60)}h${t % 60 ? String(t % 60).padStart(2, "0") : ""}`; };
  return (
    <div className="card mb mu-folha" data-folha="escala" id="escala">
      <div className="linha entre mb" style={{ flexWrap: "wrap", gap: 8 }}>
        <b>Escala do mês</b>
        <span className="linha" style={{ gap: 6, flexWrap: "wrap" }}>
          <button type="button" className="btn s peq" onClick={() => setMes(somarMes(mes, -1))}>‹</button><span>{nomeMes(mes)}</span>
          <button type="button" className="btn s peq" onClick={() => setMes(somarMes(mes, 1))}>›</button>
          <button type="button" className="btn s peq mu-edita" onClick={() => setEditar(!editar)}>{editar ? "Fechar" : "Time e horários"}</button>
          <button type="button" className="btn p peq" onClick={() => imprimir("escala", false)}>Imprimir esta folha</button>
        </span>
      </div>
      <div className="aviso mb">{avisoDoMes(mes)}</div>
      {editar && (
        <div className="card mb" style={{ background: "var(--superficie-suave)" }}>
          <b>Dias em que a loja fica fechada</b>
          <div className="linha" style={{ gap: 10, flexWrap: "wrap", margin: "4px 0 10px" }}>
            {DIAS_FECHA.map(([r, wd]) => <label key={wd} className="marcar"><input type="checkbox" checked={lojaFechada(doMes, wd)} onChange={(e) => marcarFecha(wd, e.target.checked)} /><span>{r}</span></label>)}
          </div>
          <b>Almoço</b>
          <div className="linha" style={{ gap: 10, flexWrap: "wrap", margin: "4px 0 10px", alignItems: "center" }}>
            <label className="marcar"><input type="checkbox" checked={!!doMes.almocoLoja} onChange={(e) => salvarMes({ ...doMes, almocoLoja: e.target.checked ? { de: "12:00", minutos: 120 } : null })} /><span>A loja fecha no almoço</span></label>
            {doMes.almocoLoja && <>
              <label className="ajuda">Fecha às<input type="time" value={doMes.almocoLoja.de} onChange={(e) => salvarMes({ ...doMes, almocoLoja: { ...doMes.almocoLoja!, de: e.target.value } })} /></label>
              <Intervalo min={doMes.almocoLoja.minutos} mudar={(m) => salvarMes({ ...doMes, almocoLoja: { ...doMes.almocoLoja!, minutos: m } })} />
              <small className="mudo">reabre às {hora(somarHora(doMes.almocoLoja.de, doMes.almocoLoja.minutos))} · vale para todo o time</small>
            </>}
            {!doMes.almocoLoja && <small className="mudo">A loja não fecha: cada pessoa tem o seu horário de almoço (abaixo).</small>}
          </div>
          {nomes.map((n) => { const x0 = pessoa(n); const x = comAlmocoDaLoja(doMes, x0); const sem = horasDasSemanas(mes, doMes, x0); const ult = sem[sem.length - 1]; return (
            <div key={n} className="linha" style={{ gap: 6, flexWrap: "wrap", marginBottom: 6, alignItems: "center" }}>
              <b style={{ width: 140 }}>{n.split(" ").slice(0, 2).join(" ")} <button type="button" className="link-loja" style={{ color: "var(--red)", fontWeight: 400, fontSize: 12 }} onClick={() => tirar(n)}>tirar</button></b>
              <label className="ajuda">Entra<input type="time" value={x.entrada} onChange={(e) => mudar(n, { ...x0, entrada: e.target.value })} /></label>
              <label className="ajuda">Sai<input type="time" value={x.saida} onChange={(e) => mudar(n, { ...x0, saida: e.target.value })} /></label>
              {doMes.almocoLoja ? <small className="mudo">almoço da loja ({hora(x.almocoDe ?? "12:00")} às {hora(somarHora(x.almocoDe ?? "12:00", x.almoco))})</small> : <>
                <label className="ajuda">Almoço às<input type="time" value={x0.almocoDe ?? "12:00"} onChange={(e) => mudar(n, { ...x0, almocoDe: e.target.value })} /></label>
                <Intervalo min={x0.almoco} mudar={(m) => mudar(n, { ...x0, almoco: m })} />
              </>}
              <small className="mudo">{horas(horasDoDia(x))} por dia{ult ? ` · semana de ${ult.seg.slice(8)}/${ult.seg.slice(5, 7)}: ${horas(ult.horas)} de ${ult.teto}h` : ""}</small>
              {ult && ult.horas < ult.teto - 0.01 && ult.dias > 0 && (
                <button type="button" className="link-loja" title="Estica a saída dos dias de semana para fechar o teto da regra" onClick={() => {
                  const uteis = x.sabado ? ult.dias - ult.sabados : ult.dias;
                  if (uteis <= 0) return;
                  const mais = Math.round(((ult.teto - ult.horas) / uteis) * 60);
                  mudar(n, { ...x0, saida: somarHora(x0.saida, mais) });
                }}>usar as {ult.teto}h</button>
              )}
              {!lojaFechada(doMes, 6) && (x.sabado ? <>
                <span className="mudo">· Sábado:</span>
                <label className="ajuda">Entra<input type="time" value={x.sabado.entrada} onChange={(e) => mudar(n, { ...x0, sabado: { ...x0.sabado!, entrada: e.target.value } })} /></label>
                <label className="ajuda">Sai<input type="time" value={x.sabado.saida} onChange={(e) => mudar(n, { ...x0, sabado: { ...x0.sabado!, saida: e.target.value } })} /></label>
                {!doMes.almocoLoja && <Intervalo min={x.sabado.almoco} mudar={(m) => mudar(n, { ...x0, sabado: { ...x0.sabado!, almoco: m } })} />}
                <button type="button" className="link-loja" onClick={() => { const y = { ...x0 }; delete y.sabado; mudar(n, y); }}>igual aos outros dias</button>
              </> : <button type="button" className="link-loja" onClick={() => mudar(n, { ...x0, sabado: { entrada: x0.entrada, saida: x0.saida, almoco: x0.almoco, almocoDe: x0.almocoDe } })}>Sábado com outro horário</button>)}
            </div>
          ); })}
          <div className="linha" style={{ gap: 6, flexWrap: "wrap", margin: "10px 0 6px", alignItems: "center" }}>
            <input value={nova} onChange={(e) => setNova(e.target.value)} onKeyDown={(e) => e.key === "Enter" && incluir()} placeholder="Nome de quem entra na escala" style={{ maxWidth: 260 }} />
            <button type="button" className="btn s peq" disabled={!nova.trim()} onClick={incluir}>+ Incluir na escala</button>
          </div>
          {(doMes.fora ?? []).length > 0 && <p className="ajuda" style={{ margin: "0 0 6px" }}>Fora da escala deste mês: {(doMes.fora ?? []).map((n) => <button key={n} type="button" className="link-loja" style={{ marginRight: 8 }} onClick={() => salvarMes({ ...doMes, fora: (doMes.fora ?? []).filter((x) => x !== n) })}>{n.split(" ")[0]} (voltar)</button>)}</p>}
          <p className="ajuda" style={{ marginBottom: 0 }}>O almoço é de 1h a 2h (CLT); mais de 2h só com acordo escrito ou convenção. As horas da semana já descontam o almoço e contam folgas, loja fechada e feriados. O horário vale para o mês todo. Na escala, toque no dia para marcar folga, feriado ou férias.</p>
        </div>
      )}
      <div className="mu-moldura"><EscalaA4>
        <div className="mu-pag mu-e2" style={{ fontFamily: "Poppins, Arial, sans-serif", ["--lh" as string]: `${Math.min(14, Math.max(6.5, 132 / Math.max(1, nomes.length + Math.max(2, 8 - nomes.length))))}mm` }}>
          <div className="mu-topo" style={{ background: d.cores.f2 }}><h1>ESCALA DE {nomeMes(mes).split(" ")[0].toUpperCase()}</h1></div>
          <table>
            <thead>
              <tr><th className="mu-nome">QUEM</th><th className="mu-hor">HORÁRIO</th>{dias.map((dd) => <th key={dd} className={fechado(dd) || feriadoNacional(`${mes}-${dd}`) ? "mu-dom" : ""}>{LETRA[semana(dd)]}<br />{Number(dd)}</th>)}</tr>
            </thead>
            <tbody>
              {nomes.map((n) => { const x = pessoa(n); return (
                <tr key={n}>
                  <td className="mu-nome">{n.split(" ").slice(0, 2).join(" ")}{lojaDaPessoa.current[n] ? <small><br />{lojaDaPessoa.current[n]}</small> : null}</td>
                  <td className="mu-hor">{hora(x.entrada)} às {hora(x.saida)}{x.almocoDe || doMes.almocoLoja ? <small><br />alm. {hora(comAlmocoDaLoja(doMes, x).almocoDe ?? "12:00")} às {hora(somarHora(comAlmocoDaLoja(doMes, x).almocoDe ?? "12:00", comAlmocoDaLoja(doMes, x).almoco))}</small> : null}{x.sabado && !lojaFechada(doMes, 6) ? <small><br />sáb. {hora(x.sabado.entrada)} às {hora(x.sabado.saida)}</small> : null}</td>
                  {dias.map((dd) => { const dia = `${mes}-${dd}`; const c = codigoDoDia(doMes, x, dia); return (
                    <td key={dd} style={estilo(c)} onClick={() => mudar(n, { ...x, dias: trocarCodigo(doMes, x, dia) })}
                      title={fechado(dd) && c === "F" ? "Loja fechada: conta como folga" : feriadoNacional(dia) ? `${feriadoNacional(dia)} · toque para trocar` : "Toque para trocar"}>{c}</td>
                  ); })}
                </tr>
              ); })}
              {/* Linhas em branco para quem entrar no mês (escreve à mão na folha impressa). */}
              {Array.from({ length: Math.max(2, 8 - nomes.length) }, (_, i) => <tr key={`v${i}`} className="mu-vazia"><td className="mu-nome" /><td className="mu-hor" />{dias.map((dd) => <td key={dd} />)}</tr>)}
            </tbody>
          </table>
          <p className="mu-leg" style={{ marginTop: "2%" }}>
            {ESCALA.map((x) => <span key={x.c}><i style={{ background: x.cor }} /><b>{x.c}</b> {x.nome}</span>)}
            <span>· loja fechada conta como folga</span>
          </p>
          {d.simbolo && <img className="mu-simb" src={d.simbolo} alt="" />}
        </div>
      </EscalaA4></div>
      {!nomes.length && <p className="aviso mt">Cadastre o time em Minha equipe para montar a escala.</p>}
      {nomes.length > 0 && (
        <div className="mt mu-edita">
          <b>{alertas.length ? `Conferência das regras · ${erros ? `${erros} para corrigir` : "só avisos"}` : "✓ A escala segue todas as regras"}</b>
          {alertas.map((x, i) => <p key={i} style={{ margin: "4px 0", color: x.erro ? "var(--red)" : undefined }}><span style={{ verticalAlign: "-2px" }}><IconeLinha nome={x.erro ? "alerta" : "help"} tamanho={14} /></span> <b>{x.regra}:</b> {x.texto}</p>)}
        </div>
      )}
      <p className="ajuda mu-edita" style={{ marginBottom: 0 }}>Toque no dia para trocar: T (trabalha), F (folga), FE (feriado) e FS (férias). Loja fechada já sai como folga e feriado nacional como FE. Salva sozinho. A conferência segue a transição do fim da escala 6x1 (PEC 221/2019); a convenção coletiva da sua categoria pode ter regras próprias para domingo, feriado e banco de horas: confirme com o seu contador.</p>
    </div>
  );
}

/** Duração do almoço: 1h, 1h30 ou 2h (ou outro valor em minutos). */
function Intervalo({ min, mudar }: { min: number; mudar: (m: number) => void }) {
  return (
    <span className="chips" style={{ gap: 4 }}>
      {[[60, "1h"], [90, "1h30"], [120, "2h"]].map(([m, r]) => <button key={m} type="button" className="chip" aria-pressed={min === m} onClick={() => mudar(Number(m))}
        style={min === m ? { background: "var(--ink)", color: "var(--card)", borderColor: "var(--ink)" } : undefined}>{r}</button>)}
      {![60, 90, 120].includes(min) && <span className="mudo" style={{ fontSize: 12 }}>{min} min</span>}
    </span>
  );
}

function Calendario({ portalId, d, guardar }: { portalId: string; d: DadosMural; guardar: (n: DadosMural) => void }) {
  const [mes, setMes] = useState(hoje().slice(0, 7));
  // O que entrou no Planeje do mês aparece sozinho no calendário: as ações no dia de início e as datas especiais que a loja vai trabalhar.
  // Também as datas comemorativas do mês (as mesmas do Planeje, para todas as lojas) e os feriados nacionais.
  const { dados: plano } = useDados(async () => {
    const [p, datas] = await Promise.all([
      buscarPlano(portalId, mes).catch(() => null),
      supabaseBrowser().from("datas_comerciais").select("dia, titulo").eq("mes", Number(mes.slice(5, 7)) - 1).then((r) => (r.data ?? []) as { dia: number | null; titulo: string }[]),
    ]);
    return { dados: p?.dados, comemorativas: datas };
  }, [portalId, mes]);
  const doPlano: Record<string, { t: string; c: number }[]> = {};
  const por = (dia: string, t: string, c: number) => { if (!dia.startsWith(mes) || !t.trim()) return; if ((d.eventos[dia] ?? []).some((e) => e.t.trim().toLowerCase() === t.trim().toLowerCase())) return; (doPlano[dia] ??= []).push({ t: t.trim(), c }); };
  for (const a of plano?.dados?.acoes ?? []) if (a.inicio) por(a.inicio.slice(0, 10), a.titulo, 0);
  for (const x of plano?.dados?.datas ?? []) if (x.trabalhar && x.dia) por(`${mes}-${String(x.dia).padStart(2, "0")}`, x.titulo, 1);
  const ja = (dia: string, t: string) => [...(doPlano[dia] ?? []), ...(d.eventos[dia] ?? [])].some((e) => { const x = e.t.toLowerCase(), y = t.toLowerCase(); return x.includes(y) || y.includes(x); });
  // As que mudam de dia todo ano (Mães, Páscoa, Black Friday...) entram no dia certo; as mais fortes ganham a estrela.
  for (const x of datasDoMes(plano?.comemorativas ?? [], mes)) { if (x.dia == null) continue; const dia = `${mes}-${String(x.dia).padStart(2, "0")}`; if (!ja(dia, x.titulo)) por(dia, `${seloDaData(x.titulo) === "forte" ? "★ " : ""}${x.titulo.replace(/\s*\(.*\)$/, "")}`, 1); }
  for (const dia of gradeDoMes(mes).flat()) { const f = dia && feriadoNacional(dia); if (dia && f && !ja(dia, f)) por(dia, `${f} (feriado)`, 2); }
  const [dia, setDia] = useState<string | null>(null);
  const [txt, setTxt] = useState(""); const [cor, setCor] = useState(0);
  const grade = gradeDoMes(mes);
  const add = () => {
    if (!dia || !txt.trim()) return;
    guardar({ ...d, eventos: { ...d.eventos, [dia]: [...(d.eventos[dia] ?? []), { t: txt.trim(), c: cor }] } });
    setTxt("");
  };
  const tirar = async (di: string, i: number) => {
    if (!(await confirmar("Tirar este evento?"))) return;
    const l = (d.eventos[di] ?? []).filter((_, k) => k !== i);
    const ev = { ...d.eventos }; if (l.length) ev[di] = l; else delete ev[di];
    guardar({ ...d, eventos: ev });
  };
  return (
    <div className="card mb mu-folha" data-folha="cal">
      <div className="linha entre mb" style={{ flexWrap: "wrap", gap: 8 }}>
        <b>Calendário de eventos</b>
        <span className="linha" style={{ gap: 6 }}>
          <button type="button" className="btn s peq" onClick={() => setMes(somarMes(mes, -1))}>‹</button><span>{nomeMes(mes)}</span>
          <button type="button" className="btn s peq" onClick={() => setMes(somarMes(mes, 1))}>›</button>
          <button type="button" className="btn p peq" onClick={() => imprimir("cal", false)}>Imprimir esta folha</button>
        </span>
      </div>
      <div className="mu-moldura">
        <div className="mu-pag mu-cal" style={{ fontFamily: "Poppins, Arial, sans-serif", background: d.cores.f3 }}>
          <h1>CALENDÁRIO DE EVENTOS</h1>
          <div className="mu-quadro">
            <div className="mu-sem">{["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"].map((s) => <b key={s}>{s}</b>)}</div>
            <div className="mu-dias">
              {grade.flat().map((di, i) => (
                <div key={i} className={`mu-dia ${di && di === dia ? "sel" : ""}`} onClick={() => di && setDia(di)}>
                  {di && <span className="mu-n">{Number(di.slice(8))}</span>}
                  {di && (doPlano[di] ?? []).map((e, k) => <em key={`p${k}`} title="Vem do Planeje do mês (mude por lá)"><i style={{ background: CORES_EVENTO[e.c] }} />{e.t}</em>)}
                  {di && (d.eventos[di] ?? []).map((e, k) => <em key={k} onClick={(ev) => { ev.stopPropagation(); tirar(di, k); }} title="Clique para tirar"><i style={{ background: CORES_EVENTO[e.c] }} />{e.t}</em>)}
                </div>
              ))}
            </div>
          </div>
          <div className="mu-legs">{d.legenda.map((l, i) => <span key={i}><i style={{ background: l.cor }} /><input value={l.nome} onChange={(e) => guardar({ ...d, legenda: d.legenda.map((x, k) => (k === i ? { ...x, nome: e.target.value } : x)) })} /></span>)}</div>
          {d.simbolo && <img className="mu-simb" src={d.simbolo} alt="" />}
        </div>
      </div>
      <div className="linha mt mu-edita" style={{ gap: 8, flexWrap: "wrap" }}>
        <span className="mudo">{dia ? `Dia ${dia.slice(8)}:` : "Clique em um dia para marcar um evento."}</span>
        {dia && <>
          <input placeholder="O que acontece" value={txt} onChange={(e) => setTxt(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} style={{ flex: 1, minWidth: 160 }} />
          {CORES_EVENTO.map((cc, i) => <button key={cc} type="button" aria-label={`cor ${i + 1}`} onClick={() => setCor(i)} style={{ width: 22, height: 22, borderRadius: 11, background: cc, border: cor === i ? "3px solid var(--texto-forte)" : "1px solid var(--borda)" }} />)}
          <button type="button" className="btn p peq" onClick={add}>Marcar</button>
        </>}
      </div>
      <MesDaCliente mes={mes} />
      <p className="ajuda mu-edita">As ações e as datas do Planeje do mês, as datas comemorativas e os feriados nacionais entram sozinhos no calendário (para mudar as ações, mude no Planeje). Os eventos que você marcar aqui você tira clicando neles. O nome de cada cor da legenda você pode trocar.</p>
    </div>
  );
}

const CSS = `
.mu-so-ler .mu-edita{display:none!important}
.mu-so-ler input,.mu-so-ler textarea,.mu-so-ler td,.mu-so-ler .mu-dia,.mu-so-ler .mu-dia em{pointer-events:none}
@import url('https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;500;600;700&display=swap');
.mu-moldura{overflow-x:auto}
.mu-pag{position:relative;width:100%;min-width:640px;aspect-ratio:1.414/1;overflow:hidden;background:#fff}
.mu-simb{position:absolute;left:2.5%;bottom:3%;height:11%;width:auto;filter:none}
.mu-mvv{display:flex;flex-direction:column}
.mu-faixa{flex:1;display:flex;align-items:center;gap:4%;padding:0 6% 0 9%}
.mu-ic{flex:0 0 22%;display:flex;flex-direction:column;align-items:center;gap:6px}
.mu-ic svg{width:62%;height:auto}.mu-ic b{font-size:clamp(12px,2.4vw,26px);letter-spacing:.02em}
.mu-faixa p{flex:1;font-weight:700;font-size:clamp(13px,2.7vw,32px);line-height:1.35;margin:0}
.mu-mvv .mu-simb{display:none}
.mu-verso{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:0 8%;gap:5%;color:#000}
.mu-verso p{font-weight:700;text-transform:uppercase;font-size:clamp(14px,3.6vw,44px);line-height:1.25;margin:0}
.mu-verso b{font-weight:700;text-transform:uppercase;font-size:clamp(12px,2.4vw,30px)}
.mu-cartaz{aspect-ratio:1/1.414;min-width:0;max-width:520px;margin:0 auto;display:flex;flex-direction:column;font-family:Poppins,Arial,sans-serif}
.mu-cartaz header{display:flex;align-items:center;justify-content:center;gap:5%;padding:6% 4%}
.mu-cartaz header img{height:9vw;max-height:70px;width:auto;object-fit:contain}
.mu-cartaz h1{font-family:Poppins,Arial,sans-serif;font-weight:700;font-size:clamp(20px,5vw,40px);letter-spacing:.06em;text-transform:uppercase;margin:0}
.mu-grade{flex:1;display:grid;grid-template-columns:1fr 1fr}
.mu-grade section{padding:5% 6%;display:flex;flex-direction:column;gap:6px;justify-content:center;border:0 solid;border-bottom-width:1px}
.mu-grade section:nth-child(odd){border-right-width:1px}
.mu-pre{margin:0;font-size:clamp(9px,1.6vw,14px)}
.mu-grade h2{align-self:flex-start;margin:0;padding:1px 8px;font-family:Poppins,Arial,sans-serif;font-weight:700;font-size:clamp(14px,3vw,24px);letter-spacing:.04em}
.mu-d{margin:0;font-weight:700;font-size:clamp(9px,1.7vw,13px);line-height:1.35}
.mu-grade ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:3px;font-size:clamp(8px,1.5vw,12px);line-height:1.3}
.mu-grade li{position:relative;padding-left:14px}
.mu-grade li::before{content:"";position:absolute;left:2px;top:.3em;width:4px;height:7px;border:solid currentColor;border-width:0 1.5px 1.5px 0;transform:rotate(40deg)}
.mu-cartaz footer{text-align:center;padding:4%;font-family:Poppins,Arial,sans-serif;letter-spacing:.2em;text-transform:uppercase;font-size:clamp(12px,2.6vw,20px)}
.mu-metas{padding:0 0 5%;color:#111}
.mu-topo{padding:2.5% 0;text-align:center;color:#fff;margin:2% 4% 0}
.mu-topo h1{margin:0;color:#fff!important;font-weight:700;font-size:clamp(14px,3.4vw,38px)}
.mu-metas h2{text-align:center;font-weight:700;font-size:clamp(11px,2.2vw,26px);margin:2% 0}
.mu-metas h3{text-align:center;font-weight:700;font-size:clamp(11px,2.4vw,28px);margin:2% 0 1%}
.mu-metas table{border-collapse:collapse;margin:0 6%;width:88%;table-layout:fixed}
.mu-metas th{background:#111;color:#fff;font-size:clamp(7px,1.4vw,17px);padding:1.2% 1%;border:1px solid #111}
.mu-metas th i{font-weight:400}
.mu-metas td{border:1px solid #111;height:clamp(18px,3.6vw,42px);text-align:center;font-size:clamp(9px,1.6vw,19px);font-weight:600}
.mu-bola{display:inline-block;width:clamp(12px,2.4vw,28px);height:clamp(12px,2.4vw,28px);border-radius:50%;border:1.5px dashed #555;vertical-align:middle}
.mu-leg{display:flex;justify-content:center;gap:4%;font-size:clamp(8px,1.5vw,18px);margin:0}
.mu-leg span{display:flex;align-items:center;gap:6px}.mu-leg i,.mu-legs i{display:inline-block;width:clamp(12px,2.4vw,28px);height:clamp(12px,2.4vw,28px);border-radius:50%}
.mu-m2{padding:0;color:#111;position:relative;width:297mm;height:210mm;min-width:0;aspect-ratio:auto}
.mu-m2-topo{height:26mm;display:flex;align-items:center;justify-content:center;color:#fff}
.mu-m2-topo h1{margin:0;color:#fff!important;font-weight:700;font-size:8.5mm}
.mu-m2 h2{position:absolute;left:0;top:32mm;width:297mm;text-align:center;font-weight:700;font-size:4mm;margin:0}
.mu-m2 h3{position:absolute;left:0;width:297mm;text-align:center;font-weight:700;font-size:5mm;margin:0}
.mu-m2 table{position:absolute;left:23.5mm;top:44mm;width:250mm;border-collapse:collapse;table-layout:fixed}
.mu-m2 th,.mu-m2 td{border:.3mm solid #111;padding:0;text-align:center;vertical-align:middle}
.mu-m2 th{background:#111;color:#fff;font-size:3mm;font-weight:700;height:11mm}
.mu-m2 th i{font-weight:400}
.mu-m2 td{height:var(--lh,14mm);font-size:4mm;font-weight:600}
.mu-b12{display:inline-block;width:12mm;height:12mm;border-radius:50%;border:.3mm dashed #555;vertical-align:middle}
.mu-m2-leg{position:absolute;left:0;width:297mm;display:flex;justify-content:center;gap:10mm;font-size:3.4mm;font-weight:600;margin:0}
.mu-m2-leg span{display:flex;align-items:center;gap:2mm}
.mu-m2-leg i{display:inline-block;width:5mm;height:5mm;border-radius:50%}
.mu-m2 .mu-simb{left:6mm;bottom:5mm;height:16mm}
.mu-conhec td{height:clamp(22px,4.2vw,52px);white-space:nowrap}
.mu-conhec .mu-topo h1{font-size:clamp(12px,2.8vw,32px)}
.mu-conhec h2{font-size:clamp(8px,1.5vw,18px)}
.mu-conhec td.mu-tema{text-align:left;padding:0 2%;font-size:clamp(9px,1.8vw,21px);white-space:normal}
.mu-e2{width:297mm;height:210mm;min-width:0;aspect-ratio:auto;padding:0;color:#111;display:flex;flex-direction:column}
.mu-e2 .mu-topo{margin:8mm 10mm 0;padding:3mm 0}
.mu-e2 .mu-topo h1{font-size:9mm}
.mu-e2 table{border-collapse:collapse;margin:5mm 10mm 0;width:277mm;table-layout:fixed}
.mu-e2 th,.mu-e2 td{border:.3mm solid #111;text-align:center;padding:0;font-size:3mm;font-weight:600}
.mu-e2 th{background:#111;color:#fff;line-height:1.15;height:9mm;font-size:2.8mm}
.mu-e2 th.mu-dom{background:#555}.mu-e2 td.mu-dom{background:#eee}
.mu-e2 td{height:var(--lh,12mm);cursor:pointer;font-size:3.4mm;font-weight:700}
.mu-e2 .mu-nome{width:34mm;text-align:left;padding-left:1.5mm}.mu-e2 .mu-hor{width:24mm;font-size:2.8mm}
.mu-e2 td.mu-nome{font-size:3.4mm}.mu-e2 td.mu-hor small{font-size:2.4mm;font-weight:500}
.mu-e2 td.mu-nome,.mu-e2 td.mu-hor{cursor:default}
.mu-e2 td.mu-fech{cursor:default;background:#d6d6d6}
.mu-e2 tr.mu-vazia td{cursor:default}
.mu-e2 td.mu-nome small{font-size:2.4mm;font-weight:500;opacity:.7}
.mu-e2 .mu-leg{display:flex;flex-wrap:wrap;justify-content:center;gap:6mm;font-size:3.2mm;margin:4mm 10mm 0}
.mu-e2 .mu-leg i{width:4.5mm;height:4.5mm}
.mu-e2 .mu-simb{left:8mm;bottom:5mm;height:14mm}
.mu-cal{padding:2% 3% 4%;display:flex;flex-direction:column;color:#000}
.mu-cal h1{text-align:center;font-weight:700;font-size:clamp(16px,4vw,46px);margin:0 0 1.5%}
.mu-quadro{background:#fff;border-radius:22px;padding:1.5% 2%;flex:1;display:flex;flex-direction:column}
.mu-sem,.mu-dias{display:grid;grid-template-columns:repeat(7,1fr)}
.mu-sem b{text-align:center;font-size:clamp(9px,2vw,24px);font-weight:700}
.mu-dias{flex:1;border-top:1.5px solid #000;border-left:1.5px solid #000;grid-auto-rows:1fr}
.mu-dia{border-right:1.5px solid #000;border-bottom:1.5px solid #000;padding:2px 3px;cursor:pointer;overflow:hidden;min-height:34px}
.mu-dia.sel{background:#FFF3C4}
.mu-n{font-weight:700;font-size:clamp(8px,1.6vw,19px);background:#F3ECE4;border-radius:5px;padding:0 4px}
.mu-dia em{display:flex;align-items:center;gap:3px;font-style:normal;font-size:clamp(6px,1.1vw,13px);line-height:1.15;margin-top:2px}
.mu-dia em i{flex:0 0 auto;width:7px;height:7px;border-radius:50%}
.mu-legs{display:flex;justify-content:space-between;gap:2%;margin-top:1.5%;padding-left:8%;padding-right:2%}
.mu-legs span{display:flex;align-items:center;gap:6px;flex:1}
.mu-legs input{flex:1;min-width:0;border:0;border-bottom:1px solid #000;background:transparent;font-size:clamp(8px,1.4vw,16px);padding:0}
.mu-cal .mu-simb{left:1.5%;bottom:1%;height:6%}
@media print{
  body[data-imprimir] *{visibility:hidden!important}
  body[data-imprimir] .mu-folha[data-folha="__x"]{display:none}
  body[data-imprimir="mvv"] [data-folha="mvv"] .mu-moldura,body[data-imprimir="mvv"] [data-folha="mvv"] .mu-moldura *,
  body[data-imprimir="verso"] [data-folha="verso"] .mu-moldura,body[data-imprimir="verso"] [data-folha="verso"] .mu-moldura *,
  body[data-imprimir="cartaz"] [data-folha="cartaz"] .mu-moldura,body[data-imprimir="cartaz"] [data-folha="cartaz"] .mu-moldura *,
  body[data-imprimir="metas"] [data-folha="metas"] .mu-moldura,body[data-imprimir="metas"] [data-folha="metas"] .mu-moldura *,
  body[data-imprimir="conhec"] [data-folha="conhec"] .mu-moldura,body[data-imprimir="conhec"] [data-folha="conhec"] .mu-moldura *,
  body[data-imprimir="escala"] [data-folha="escala"] .mu-moldura,body[data-imprimir="escala"] [data-folha="escala"] .mu-moldura *,
  body[data-imprimir="cal"] [data-folha="cal"] .mu-moldura,body[data-imprimir="cal"] [data-folha="cal"] .mu-moldura *{visibility:visible!important}
  body[data-imprimir] [data-folha] .mu-moldura{position:fixed;left:0;top:0;width:100vw;height:100vh;overflow:visible}
  body[data-imprimir] .mu-pag{min-width:0;width:100vw;height:100vh;aspect-ratio:auto;max-width:none}
  body[data-imprimir] .mu-cartaz{max-width:none;margin:0}
  body[data-imprimir="metas"] [data-folha="metas"] .mu-moldura,body[data-imprimir="escala"] [data-folha="escala"] .mu-moldura{width:297mm;height:210mm;overflow:hidden}
  body[data-imprimir="escala"] .mu-esc{height:210mm!important;width:297mm!important}
  body[data-imprimir="escala"] .mu-a4{transform:none!important}
  body[data-imprimir] .mu-pag.mu-e2{width:297mm;height:210mm;min-width:0;max-width:none}
  html:has(body[data-imprimir="escala"]),body[data-imprimir="escala"]{height:210mm!important;max-height:210mm;overflow:hidden!important}
  body[data-imprimir] .mu-pag.mu-m2{width:297mm;height:210mm;min-width:0;max-width:none}
  body[data-imprimir="metas"] .mu-esc{height:210mm!important;width:297mm!important}
  body[data-imprimir="metas"] .mu-a4{transform:none!important}
  html:has(body[data-imprimir="metas"]),body[data-imprimir="metas"]{height:210mm!important;max-height:210mm;overflow:hidden!important}
  *{-webkit-print-color-adjust:exact;print-color-adjust:exact}
}
`;
