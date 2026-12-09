"use client";

import { TextoComLinks } from "@/components/TextoComLinks";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Simbolo } from "@/components/Simbolo";
import { metasDoTime } from "@/lib/plano-mes";
import { MOTIVOS, corDaMeta, filaDeEspera, horaDe, horaMin, metaDoDia, ordenarFila, resumoDoDia } from "@/lib/vez-calculo";
import { vezAcesso, vezCriarSenha, vezEntrarSenha, type AcessoVez, vezAbrir, vezAtalhos, type Atalhos, vezRankingLojas, vezAtender, vezChamarMarcar, vezCorrigir, vezEncerrar, vezEntrar, vezExtras, vezMissaoMarcar, vezPassar, vezSair, type Extras, type Painel, type RankingDaLoja } from "@/lib/vez";
import { PontosDaVez } from "@/components/PontosDaVez";
import { ClientesParaChamar } from "@/components/ClientesParaChamar";
import { FaltaFazer } from "@/components/FaltaFazer";
import { DesafioDoDia } from "@/components/DesafioDoDia";
import { vezDesafios, type DesafioDoDia as DesafioHoje } from "@/lib/desafios";
import { LojinhaDaVez } from "@/components/LojinhaDaVez";
import { RankingDasLojas } from "@/components/RankingDasLojas";
import { CrachaDestaque } from "@/components/CrachaDestaque";
import { vezLojinha, type LojinhaDaPessoa } from "@/lib/lojinha";

const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const n1 = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const COR = { verde: "#2E9D57", amarela: "#E0A800", vermelha: "#D9332B" };

/** O anel da meta do mês: enche conforme as vendas lançadas no caixa. */
function Anel({ pct, cor, centro, legenda }: { pct: number; cor: string; centro: string; legenda: string }) {
  const r = 52, c = 2 * Math.PI * r, p = Math.max(0, Math.min(1, pct));
  return (
    <div style={{ position: "relative", width: 132, height: 132, flex: "0 0 132px" }}>
      <svg width="132" height="132" viewBox="0 0 132 132" aria-hidden>
        <circle cx="66" cy="66" r={r} fill="none" stroke="var(--line)" strokeWidth="13" />
        <circle cx="66" cy="66" r={r} fill="none" stroke={cor} strokeWidth="13" strokeLinecap="round" strokeDasharray={`${c * p} ${c}`} transform="rotate(-90 66 66)" style={{ transition: "stroke-dasharray .8s" }} />
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center" }}>
        <b style={{ fontSize: 28, lineHeight: 1 }}>{centro}</b><small className="mudo" style={{ fontSize: 11 }}>{legenda}</small>
      </div>
    </div>
  );
}

/** Uma barra com a marca da meta: mostra onde a pessoa está e onde precisa chegar. */
function Barra({ rotulo, valor, meta, texto, cor }: { rotulo: string; valor: number | null; meta: number | null; texto: string; cor?: string }) {
  const max = Math.max(meta ?? 0, valor ?? 0, 0.0001) * 1.15;
  const bateu = valor !== null && meta !== null && valor >= meta;
  return (
    <div style={{ marginTop: 12 }}>
      <div className="linha entre" style={{ fontSize: 14 }}><b>{rotulo}</b><span>{valor === null ? "—" : texto}{meta !== null && <span className="mudo"> · meta {rotulo === "P.A." ? n1(meta) : brl(meta)}</span>}</span></div>
      <div style={{ position: "relative", height: 12, borderRadius: 6, background: "var(--line)", marginTop: 5 }}>
        <div style={{ width: `${valor === null ? 0 : Math.min(100, (valor / max) * 100)}%`, height: "100%", borderRadius: 6, background: cor ?? (bateu ? COR.verde : COR.amarela), transition: "width .8s" }} />
        {meta !== null && <div title="meta" style={{ position: "absolute", left: `${(meta / max) * 100}%`, top: -4, bottom: -4, width: 3, borderRadius: 2, background: "var(--text)" }} />}
      </div>
    </div>
  );
}

const GAMIFICACAO_DESDE = "2026-12-01";

// O link pessoal: no primeiro acesso a vendedora cria a senha; o aparelho fica conectado (a chave fica guardada e não expira).
function Vez() {
  const link = useSearchParams().get("t") ?? "";
  const linkOk = /^[0-9a-f-]{36}$/.test(link);
  const guardada = `vez-chave:${link}`;
  const [chave, setChave] = useState<string | null | undefined>(undefined);
  const [acesso, setAcesso] = useState<AcessoVez | null | undefined>(undefined);
  const [senha, setSenha] = useState("");
  const [senha2, setSenha2] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  useEffect(() => {
    let c: string | null = null;
    try { c = localStorage.getItem(guardada); } catch { /* sem armazenamento */ }
    setChave(c);
    if (!c && linkOk) vezAcesso(link).then(setAcesso).catch(() => setAcesso(null));
    if (!linkOk) setAcesso(null);
  }, [guardada, link, linkOk]);
  const sair = useCallback(() => { try { localStorage.removeItem(guardada); } catch { /* */ } setChave(null); if (linkOk) vezAcesso(link).then(setAcesso).catch(() => setAcesso(null)); }, [guardada, link, linkOk]);

  if (chave === undefined) return <div className="carregando">Carregando…</div>;
  if (chave) return <VezPainel token={chave} perdeu={sair} />;
  if (acesso === undefined) return <div className="carregando">Carregando…</div>;
  if (!acesso) return <div className="card">Este link não vale mais. Peça o seu link para a gestora.</div>;
  // loja com o link sem senha: o próprio link abre o painel (quem tem senha também pode usar a senha em outro aparelho)
  if (acesso.sem_senha) return <VezPainel token={link} perdeu={sair} />;
  const criar = !acesso.tem_senha;
  const enviar = async () => {
    setErro("");
    if (senha.trim().length < 4) { setErro("A senha precisa ter pelo menos 4 números ou letras."); return; }
    if (criar && senha !== senha2) { setErro("As duas senhas não estão iguais."); return; }
    setEnviando(true);
    try {
      const c = criar ? await vezCriarSenha(link, senha) : await vezEntrarSenha(link, senha);
      try { localStorage.setItem(guardada, c); } catch { /* sem armazenamento: pede a senha de novo na próxima vez */ }
      setChave(c);
    } catch (e) { setErro((e as Error).message); } finally { setEnviando(false); }
  };
  return (
    <div className="card" style={{ maxWidth: 420 }}>
      <h1 style={{ margin: "0 0 6px", fontSize: 24 }}>Oi, {acesso.nome}! 👋</h1>
      {criar
        ? <p style={{ marginTop: 0 }}>Este é o seu acesso ao Hub{acesso.loja ? `, da ${acesso.loja}` : ""}: os seus números, o objetivo do dia e a Lista da vez. <b>Crie a sua senha</b> para entrar. Depois, neste celular, você não precisa digitar de novo.</p>
        : <p style={{ marginTop: 0 }}>Digite a sua senha para entrar neste celular. Depois ele fica conectado.</p>}
      <form onSubmit={(e) => { e.preventDefault(); enviar(); }}>
        <label className="rotulo">{criar ? "Crie a sua senha (pelo menos 4 números ou letras)" : "Sua senha"}</label>
        <input type="password" inputMode="text" autoComplete={criar ? "new-password" : "current-password"} value={senha} onChange={(e) => setSenha(e.target.value)} style={{ width: "100%", fontSize: 18 }} autoFocus />
        {criar && <>
          <label className="rotulo">Repita a senha</label>
          <input type="password" autoComplete="new-password" value={senha2} onChange={(e) => setSenha2(e.target.value)} style={{ width: "100%", fontSize: 18 }} />
        </>}
        {erro && <div className="aviso mt">{erro}</div>}
        <button className="btn p mt" type="submit" disabled={enviando} style={{ width: "100%", fontSize: 17, padding: 14 }}>{enviando ? "Entrando…" : criar ? "Criar senha e entrar" : "Entrar"}</button>
      </form>
      {!criar && <p className="ajuda" style={{ marginBottom: 0 }}>Esqueceu a senha? Peça para a gestora zerar: você cria outra no próximo acesso.</p>}
    </div>
  );
}

function VezPainel({ token, perdeu }: { token: string; perdeu: () => void }) {
  const valido = true;
  const [p, setP] = useState<Painel | null | undefined>(undefined);
  const [ocupado, setOcupado] = useState(false);
  const [fechando, setFechando] = useState<null | "vendeu" | "nao_vendeu">(null);
  const [motivos, setMotivos] = useState<string[]>([]);
  const [obs, setObs] = useState("");
  const [outro, setOutro] = useState("");
  const [cliente, setCliente] = useState("");
  const [corrigir, setCorrigir] = useState<string | null>(null);
  const [extras, setExtras] = useState<Extras | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const saldoAnt = useRef<number | null>(null);
  const [indicou, setIndicou] = useState<string | null>(null);
  const [lojinha, setLojinha] = useState<LojinhaDaPessoa | null>(null);
  const [ranking, setRanking] = useState<RankingDaLoja | null>(null);
  const [desafios, setDesafios] = useState<DesafioHoje[]>([]);
  const [atalhos, setAtalhos] = useState<Atalhos | null>(null);
  const [agora, setAgora] = useState(() => Date.now());

  const carregar = useCallback(async () => { if (valido) { setP(await vezAbrir(token)); vezExtras(token).then(setExtras).catch(() => {}); vezLojinha(token).then(setLojinha).catch(() => {}); vezDesafios(token).then(setDesafios).catch(() => {}); vezRankingLojas(token).then(setRanking).catch(() => {}); vezAtalhos(token).then(setAtalhos).catch(() => {}); } else setP(null); }, [token, valido]);
  useEffect(() => {
    document.title = "Lista da vez · magnética.hub";
    carregar();
    const a = setInterval(carregar, 7000), b = setInterval(() => setAgora(Date.now()), 30000);
    return () => { clearInterval(a); clearInterval(b); };
  }, [carregar]);

  useEffect(() => {
    const s = extras?.pontos.saldo; if (s === undefined) return;
    if (saldoAnt.current !== null && s > saldoAnt.current) { setToast(`+${s - saldoAnt.current} pontos! 🎉`); const t = setTimeout(() => setToast(null), 2800); saldoAnt.current = s; return () => clearTimeout(t); }
    saldoAnt.current = s;
  }, [extras?.pontos.saldo]);

  const agir = async (f: () => PromiseLike<unknown>) => { setOcupado(true); try { await f(); await carregar(); } finally { setOcupado(false); } };

  const d = useMemo(() => {
    if (!p) return null;
    const eu = p.fila.find((f) => f.pessoa_id === p.pessoa.id) ?? null;
    const espera = filaDeEspera(p.fila);
    const meuAberto = p.atend.find((a) => a.pessoa_id === p.pessoa.id && !a.resultado) ?? null;
    const metas = metasDoTime(p.plano.meta_loja, p.plano.vendedoras, p.plano.ajustes);
    const meta = metas[p.pessoa.id] ?? null;
    // Loja com uma vendedora só: a meta mostrada é a da loja, com tudo o que a loja vendeu (caixa), não só o que saiu no nome dela.
    const daLoja = p.plano.vendedoras.length === 1 && !!p.loja_mes;
    const real = daLoja ? p.loja_mes!.faturamento : (p.mes?.faturamento ?? 0);
    const md = meta ? metaDoDia({ meta, realizado: real, hoje: p.hoje }) : null;
    const pa = p.mes && p.mes.vendas ? p.mes.pecas / p.mes.vendas : null;
    const tkm = p.mes && p.mes.vendas ? p.mes.faturamento / p.mes.vendas : null;
    return { eu, espera, minha: eu?.status === "fila" ? espera.findIndex((f) => f.pessoa_id === p.pessoa.id) + 1 : 0, meuAberto, meta, real, daLoja, ate: daLoja ? p.loja_mes!.ate : (p.mes?.ate ?? null), suas: p.mes?.faturamento ?? 0, md, pa, tkm, resumo: resumoDoDia(p.atend), meus: p.atend.filter((a) => a.pessoa_id === p.pessoa.id) };
  }, [p]);

  if (p === undefined) return <div className="carregando">Carregando…</div>;
  if (!p || !d) return <div className="card">Este aparelho foi desconectado. <button type="button" className="btn p peq" onClick={perdeu}>Entrar de novo</button></div>;

  // Gamificação (pontos, estrelas, ranking, lojinha e desafios) liberada a partir de 01/12 em todas as lojas.
  const gamificacao = p.hoje >= GAMIFICACAO_DESDE;
  const hora = horaDe(new Date(agora).toISOString());
  const saudacao = hora < 12 ? "Bom dia" : hora < 18 ? "Boa tarde" : "Boa noite";
  const { eu, espera, minha, meuAberto, md, resumo } = d;
  const cor = md ? COR[corDaMeta(md.ritmo, md.batida) as keyof typeof COR] : COR.amarela;
  const dataTxt = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Recife", weekday: "long", day: "2-digit", month: "long" }).format(new Date(agora));
  const motivoFinal = motivos.map((m) => (m === "Outro" ? (outro.trim() ? `Outro: ${outro.trim().replace(/;/g, ",")}` : "Outro") : m)).join("; ");
  const minutos = meuAberto ? Math.max(0, Math.round((agora - new Date(meuAberto.inicio_em).getTime()) / 60000)) : 0;

  const salvar = async () => {
    if (!fechando) return;
    await agir(() => vezEncerrar(token, fechando, fechando === "nao_vendeu" ? motivoFinal : "", cliente.trim(), fechando === "nao_vendeu" ? obs.trim() : "", fechando === "vendeu" ? indicou : null));
    setIndicou(null); setFechando(null); setMotivos([]); setOutro(""); setCliente(""); setObs("");
  };
  const motivoMsg = md
    ? md.batida ? "Meta do mês batida! 🎉 Agora cada venda é a mais."
      : md.ritmo === null || md.ritmo >= 1 ? (d.daLoja ? "A loja está no ritmo da meta. Falta pouco! 💪" : "Você está no ritmo da meta. Segue assim! 💪")
      : `Faltam ${brl(Math.max(0, md.esperado - d.real))} para voltar ao ritmo. Hoje dá!`
    : "";

  return (
    <>
      <style>{`.vez-btn{display:block;width:100%;border:0;border-radius:14px;padding:16px 12px;font-size:18px;font-weight:800;cursor:pointer;color:#fff;background:var(--red);font-family:inherit}
        .vez-btn:disabled{opacity:.55}.vez-btn.verde{background:${COR.verde}}.vez-btn.cinza{background:var(--line);color:var(--text)}
        .vez-fila{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:12px;background:var(--bg-soft,rgba(127,127,127,.08));margin-top:6px}
        .vez-num{flex:0 0 30px;height:30px;border-radius:50%;background:var(--text);color:var(--bg,#fff);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:14px}
        .vez-chip{border:1.5px solid var(--line);background:transparent;color:var(--text);border-radius:999px;padding:9px 13px;font-size:15px;font-family:inherit;cursor:pointer}
        .vez-chip.on{background:var(--text);color:var(--bg,#fff);border-color:var(--text)}
        @keyframes vez-pisca{0%,100%{box-shadow:0 0 0 0 rgba(188,73,20,.6)}50%{box-shadow:0 0 0 9px rgba(188,73,20,0)}}
        @keyframes vez-vibra{0%,100%{transform:translateX(0)}15%{transform:translateX(-3px) rotate(-1.5deg)}30%{transform:translateX(3px) rotate(1.5deg)}45%{transform:translateX(-2px)}60%{transform:translateX(2px)}75%{transform:translateX(-1px)}}
        @keyframes vez-pop{0%{transform:scale(.7)}60%{transform:scale(1.3)}100%{transform:scale(1)}}
        @keyframes vez-sobe{0%{opacity:0;transform:translate(-50%,14px) scale(.9)}12%{opacity:1;transform:translate(-50%,0) scale(1.05)}85%{opacity:1}100%{opacity:0;transform:translate(-50%,-18px)}}
        @keyframes vez-balanca{0%,100%{transform:rotate(0)}25%{transform:rotate(-12deg)}75%{transform:rotate(12deg)}}
        .vez-pisca{animation:vez-pisca 1.4s ease-out infinite;border-radius:5px}
        .vez-pisca-btn{animation:vez-pisca 1.6s ease-out infinite}
        .vez-vibra{display:inline-block;animation:vez-vibra .6s ease-in-out 3}
        .vez-pop{animation:vez-pop .4s ease-out}
        .vez-pisca-icone{display:inline-block;animation:vez-balanca 1.8s ease-in-out infinite}
        .vez-tag{display:inline-block;margin-left:6px;padding:1px 8px;border-radius:999px;background:var(--orange);color:#fff;font-size:12.5px;font-weight:800;animation:vez-pop 1.6s ease-in-out infinite}
        .vez-toast{position:fixed;top:16px;left:50%;z-index:50;background:#2E9D57;color:#fff;font-weight:800;font-size:20px;padding:12px 22px;border-radius:999px;box-shadow:0 10px 30px rgba(0,0,0,.25);animation:vez-sobe 2.8s ease-out forwards;pointer-events:none}
        @media (prefers-reduced-motion: reduce){.vez-pisca,.vez-pisca-btn,.vez-vibra,.vez-pop,.vez-pisca-icone,.vez-tag{animation:none}}`}</style>

      <div style={{ marginBottom: 14 }}>
        <small className="mudo">{dataTxt.charAt(0).toUpperCase() + dataTxt.slice(1)}{p.pessoa.loja ? ` · ${p.pessoa.loja}` : ""}</small>
        <h1 style={{ margin: "2px 0 0", fontSize: 26 }}>{saudacao}, {p.pessoa.nome}!</h1>
      </div>

      {toast && gamificacao && <div className="vez-toast" role="status">{toast}</div>}
      {/* Meus números: meta, P.A. e ticket médio, atualizados pelo caixa lançado */}
      <div className="card mb">
        <b style={{ fontSize: 18 }}>{d.daLoja ? "A meta da loja no mês" : "Meus números do mês"}</b>
        {d.meta ? (
          <div className="linha" style={{ gap: 16, alignItems: "center", marginTop: 10 }}>
            <Anel pct={md?.pct ?? 0} cor={cor} centro={`${Math.round((md?.pct ?? 0) * 100)}%`} legenda="da meta" />
            <div>
              <div style={{ fontSize: 22, fontWeight: 800 }}>{brl(d.real)}</div>
              <div className="mudo">de {brl(d.meta)}{d.daLoja ? " · vendas da loja" : ""}</div>
              {md && !md.batida && <div style={{ marginTop: 6 }}>Faltam <b>{brl(md.faltam)}</b> em {md.diasRestantes} {md.diasRestantes === 1 ? "dia" : "dias"} de loja.</div>}
            </div>
          </div>
        ) : <p className="mudo">A sua meta do mês aparece aqui quando a gestora definir.</p>}
        {motivoMsg && <p style={{ margin: "10px 0 0", fontWeight: 700 }}>{motivoMsg}</p>}
        {d.daLoja && d.suas > 0 && <p className="mudo" style={{ margin: "6px 0 0", fontSize: 14 }}>Suas vendas no mês: <b>{brl(d.suas)}</b></p>}
        <Barra rotulo="P.A." valor={d.pa} meta={p.mural.pa} texto={d.pa === null ? "" : n1(d.pa)} />
        {p.mural.tkm !== null && <Barra rotulo="Ticket médio" valor={d.tkm} meta={p.mural.tkm} texto={d.tkm === null ? "" : brl(d.tkm)} />}
        <p className="ajuda" style={{ marginBottom: 0 }}>{d.ate ? `Atualizado com o caixa lançado até ${d.ate.slice(8)}/${d.ate.slice(5, 7)}.` : "Aparece quando o caixa do mês for lançado."}</p>
      </div>

      {/* O objetivo do dia: o que fazer hoje para chegar na meta */}
      <div className="card mb" style={{ borderLeft: `6px solid ${cor}` }}>
        <small className="mudo">Objetivo de hoje</small>
        {md && !md.batida ? (
          <>
            <div style={{ fontSize: 30, fontWeight: 800, lineHeight: 1.15 }}>Vender {brl(md.porDia)}</div>
            <p style={{ margin: "4px 0 0" }}>com <b>P.A. {n1(p.mural.pa)}</b>{p.mural.tkm ? <> e <b>ticket médio {brl(p.mural.tkm)}</b></> : null}.</p>
          </>
        ) : md ? (
          <div style={{ fontSize: 24, fontWeight: 800 }}>Meta do mês batida! 🎉</div>
        ) : (
          <p style={{ margin: "4px 0 0" }}>Sua gestora ainda não definiu a sua meta do mês. Enquanto isso, o objetivo é <b>P.A. {n1(p.mural.pa)}</b>{p.mural.tkm ? <> e <b>ticket médio {brl(p.mural.tkm)}</b></> : null}.</p>
        )}
        {p.missoes.length > 0 && (
          <div style={{ marginTop: 12, paddingTop: 10, borderTop: "1px solid var(--line)" }}>
            <small className="mudo">Missão do dia</small>
            {p.missoes.map((m) => (
              <label key={m.id} style={{ display: "flex", flexWrap: "nowrap", gap: 10, alignItems: "flex-start", marginTop: 8, fontSize: 17, cursor: "pointer" }}>
                <input type="checkbox" checked={m.feito} className={m.feito ? "vez-pop" : "vez-pisca"} style={{ width: 24, height: 24, marginTop: 1, flex: "0 0 24px" }}
                  onChange={(e) => { const feito = e.target.checked; setP({ ...p, missoes: p.missoes.map((x) => (x.id === m.id ? { ...x, feito } : x)) }); vezMissaoMarcar(token, m.id, feito).then(carregar); }} />
                <span style={{ flex: 1, textDecoration: m.feito ? "line-through" : undefined, opacity: m.feito ? 0.6 : 1 }}><TextoComLinks texto={m.texto} />{!m.feito && gamificacao && <span className="vez-tag">+10 pontos</span>}</span>
              </label>
            ))}
            {p.missoes.every((m) => m.feito) && <p style={{ margin: "10px 0 0" }}>Missão cumprida! 👏{gamificacao ? " +1 estrela ⭐" : ""}</p>}
          </div>
        )}
      </div>

      {/* A lista da vez (some quando a loja não usa a fila: Lista da vez escondida no menu da loja) */}
      {!p.sem_fila && <div className="card mb">
        <div className="linha entre"><b style={{ fontSize: 18 }}>Lista da vez</b><small className="mudo">{espera.length} na fila{p.fila.some((f) => f.status === "atendendo") ? ` · ${p.fila.filter((f) => f.status === "atendendo").length} atendendo` : ""}</small></div>

        {!eu && <button type="button" className="vez-btn mt" disabled={ocupado} onClick={() => agir(() => vezEntrar(token))}>Cheguei! Entrar na vez</button>}

        {eu?.status === "fila" && (
          <div className="mt">
            {minha === 1
              ? <div style={{ background: `${COR.verde}22`, border: `2px solid ${COR.verde}`, borderRadius: 14, padding: 12, textAlign: "center", fontWeight: 800, fontSize: 20 }}>É a sua vez! 🙌</div>
              : <div style={{ textAlign: "center", fontSize: 17 }}>Você é a <b>{minha}ª</b> da fila. Falta{minha - 1 === 1 ? "" : "m"} {minha - 1} na sua frente.</div>}
            <button type="button" className={`vez-btn mt ${minha === 1 ? "verde" : "cinza"}`} disabled={ocupado}
              onClick={() => { if (minha === 1 || confirm("Ainda não é a sua vez. Atender mesmo assim?")) agir(() => vezAtender(token)); }}>
              {minha === 1 ? "Vou atender agora" : "Atender fora da vez"}
            </button>
            <div className="linha" style={{ gap: 8, marginTop: 8 }}>
              <button type="button" className="btn s" style={{ flex: 1 }} disabled={ocupado} onClick={() => agir(() => vezPassar(token))}>Passar a vez</button>
              <button type="button" className="btn s" style={{ flex: 1 }} disabled={ocupado} onClick={() => { if (confirm("Sair da lista?")) agir(() => vezSair(token)); }}>Sair da lista</button>
            </div>
          </div>
        )}

        {eu?.status === "atendendo" && (
          <div className="mt">
            <div style={{ textAlign: "center", fontSize: 17 }}>Atendendo há <b>{minutos} min</b>. No fim do atendimento, conta como foi:</div>
            {!fechando ? (
              <div className="linha" style={{ gap: 10, marginTop: 10 }}>
                <button type="button" className="vez-btn verde" style={{ flex: 1 }} onClick={() => setFechando("vendeu")}>Vendeu 🛍️</button>
                <button type="button" className="vez-btn cinza" style={{ flex: 1 }} onClick={() => setFechando("nao_vendeu")}>Não vendeu</button>
              </div>
            ) : (
              <div style={{ marginTop: 10 }}>
                {fechando === "nao_vendeu" && (
                  <>
                    <b>Por que não vendeu?</b> <small className="mudo">Marque um ou mais</small>
                    <div className="linha" style={{ gap: 8, flexWrap: "wrap", marginTop: 8 }}>
                      {MOTIVOS.map((m) => <button key={m} type="button" className={`vez-chip ${motivos.includes(m) ? "on" : ""}`} onClick={() => setMotivos(motivos.includes(m) ? motivos.filter((x) => x !== m) : [...motivos, m])}>{m}</button>)}
                    </div>
                    {motivos.includes("Outro") && <input type="text" placeholder="Qual foi o motivo?" value={outro} onChange={(e) => setOutro(e.target.value)} maxLength={120} style={{ width: "100%", marginTop: 8, fontSize: 16 }} />}
                    <textarea placeholder="O que a cliente queria? (se quiser anotar. Ex.: casaco P de lã)" value={obs} onChange={(e) => setObs(e.target.value)} maxLength={300} rows={2} style={{ width: "100%", marginTop: 10, fontSize: 16, fontFamily: "inherit" }} />
                  </>
                )}
                {fechando === "vendeu" && gamificacao && (extras?.colegas.length ?? 0) > 0 && p.hoje >= "2026-11-01" && p.hoje <= "2026-12-31" && (
                  <div style={{ marginTop: 10 }}>
                    <b>Alguém da outra loja indicou essa cliente para você?</b> <small className="mudo">Quem indicou ganha +20 pontos e 5 estrelas</small>
                    <div className="linha" style={{ gap: 8, flexWrap: "wrap", marginTop: 8 }}>
                      <button type="button" className={`vez-chip ${indicou === null ? "on" : ""}`} onClick={() => setIndicou(null)}>Ninguém</button>
                      {extras?.colegas.map((c) => <button key={c.id} type="button" className={`vez-chip ${indicou === c.id ? "on" : ""}`} onClick={() => setIndicou(c.id)}>{c.nome}</button>)}
                    </div>
                  </div>
                )}
                <input type="text" placeholder="Nome da cliente (se quiser anotar)" value={cliente} onChange={(e) => setCliente(e.target.value)} maxLength={60} style={{ width: "100%", marginTop: 10, fontSize: 16 }} />
                <div className="linha" style={{ gap: 8, marginTop: 10 }}>
                  <button type="button" className="btn s" style={{ flex: 1 }} onClick={() => { setFechando(null); setMotivos([]); setObs(""); }}>Voltar</button>
                  <button type="button" className="vez-btn" style={{ flex: 2 }} disabled={ocupado || (fechando === "nao_vendeu" && motivos.length === 0)} onClick={salvar}>Salvar e voltar para o final da fila</button>
                </div>
              </div>
            )}
          </div>
        )}

        {ordenarFila(p.fila).length > 0 && (
          <div style={{ marginTop: 14 }}>
            {ordenarFila(p.fila).map((f) => {
              const pos = f.status === "fila" ? espera.findIndex((x) => x.pessoa_id === f.pessoa_id) + 1 : 0;
              return (
                <div key={f.pessoa_id} className="vez-fila" style={f.pessoa_id === p.pessoa.id ? { outline: "2px solid var(--red)" } : undefined}>
                  <span className="vez-num">{f.status === "atendendo" ? "•" : pos}</span>
                  <b style={{ flex: 1 }}>{f.nome}{f.pessoa_id === p.pessoa.id ? " (você)" : ""}</b>
                  <small className="mudo">{f.status === "atendendo" ? "atendendo" : `chegou ${horaMin(f.chegou_em)}`}</small>
                </div>
              );
            })}
          </div>
        )}
        {ordenarFila(p.fila).length === 0 && <p className="mudo" style={{ margin: "12px 0 0" }}>Ninguém na lista ainda. Quem chega primeiro entra na vez.</p>}
        <p className="ajuda" style={{ marginBottom: 0 }}>Quem chega primeiro entra na vez e é a primeira a atender. Quem atendeu volta para o final da lista.</p>
      </div>}

      {/* Os atendimentos de hoje */}
      {!p.sem_fila && <div className="card mb">
        <b style={{ fontSize: 18 }}>Hoje na loja</b>
        <div className="linha" style={{ gap: 10, marginTop: 10, textAlign: "center" }}>
          {[["Atendimentos", String(resumo.total)], ["Vendas", String(resumo.vendeu)], ["Conversão", resumo.conversao === null ? "—" : `${Math.round(resumo.conversao * 100)}%`]].map(([r, v]) => (
            <div key={r} style={{ flex: 1 }}><div style={{ fontSize: 26, fontWeight: 800 }}>{v}</div><small className="mudo">{r}</small></div>
          ))}
        </div>
        {d.meus.length > 0 && (
          <div style={{ marginTop: 12 }}>
            <small className="mudo">Os seus atendimentos</small>
            {[...d.meus].reverse().map((a) => (
              <div key={a.id} style={{ padding: "8px 0", borderTop: "1px solid var(--line)" }}>
                <div className="linha entre" style={{ gap: 8 }}>
                  <span>{horaMin(a.inicio_em)} · {a.resultado === "vendeu" ? "✅ Vendeu" : a.resultado === "nao_vendeu" ? `❌ Não vendeu${a.motivo ? `: ${a.motivo}` : ""}` : "em atendimento"}{a.cliente ? ` · ${a.cliente}` : ""}{a.obs ? ` · “${a.obs}”` : ""}</span>
                  {a.resultado && <button type="button" className="btn s peq" onClick={() => setCorrigir(corrigir === a.id ? null : a.id)}>Corrigir</button>}
                </div>
                {corrigir === a.id && (
                  <div className="linha" style={{ gap: 8, flexWrap: "wrap", marginTop: 8 }}>
                    <button type="button" className="vez-chip" onClick={() => agir(() => vezCorrigir(token, a.id, "vendeu", "")).then(() => setCorrigir(null))}>Foi venda</button>
                    {MOTIVOS.map((m) => <button key={m} type="button" className="vez-chip" onClick={() => agir(() => vezCorrigir(token, a.id, "nao_vendeu", m)).then(() => setCorrigir(null))}>Não vendeu: {m}</button>)}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>}

      {/* Clientes para chamar: logo depois do resumo de hoje */}
      {extras && <ClientesParaChamar lista={extras.chamar} cota={extras.cota} transmissao={extras.transmissao} marcar={(id, feito) => { setExtras({ ...extras, chamar: extras.chamar.map((c) => (c.id === id ? { ...c, feito } : c)) }); vezChamarMarcar(token, id, feito).then(carregar); }} />}

      {/* Os outros links da vendedora num lugar só: a missão da semana e as Vendas por canal (quando a loja tem). */}
      {(atalhos?.missao || atalhos?.canais) && (
        <div className="card mb">
          <b style={{ fontSize: 17 }}>Também é seu</b>
          <div className="linha mt" style={{ gap: 8, flexWrap: "wrap" }}>
            {atalhos.missao && <Link className="btn p" href={`/missao?t=${atalhos.missao}`}>📣 Missão da semana</Link>}
            {atalhos.canais && <Link className="btn s" href={`/canais?t=${atalhos.canais}`}>🧾 Lançar venda por canal</Link>}
          </div>
        </div>
      )}

      {/* Gamificação: liberada em todas as lojas a partir de 01/12. Antes disso, fica trancada para gerar desejo (o crachá aparece). */}
      {gamificacao ? (
        <>
          {extras && <PontosDaVez p={extras.pontos} vibrar={!!toast} />}
          {ranking && <RankingDasLojas r={ranking} />}
          {lojinha && <LojinhaDaVez token={token} l={lojinha} aoMudar={carregar} />}
          <FaltaFazer missoes={p.missoes.filter((m) => !m.feito).length} desafios={desafios} chamar={extras?.chamar ?? []} semana={extras?.pontos.semana ?? null} />
          <DesafioDoDia token={token} lista={desafios} aoMudar={carregar} />
        </>
      ) : (
        <div className="card mb" style={{ background: "#141210", color: "#F5F0EA", border: "none" }}>
          <div style={{ fontSize: 30 }} aria-hidden>🔒</div>
          <b style={{ fontSize: 19, display: "block", marginTop: 4 }}>A Gamificação será liberada a partir do dia 01/12 em todas as lojas!</b>
          <p style={{ margin: "6px 0 0", fontSize: 16 }}>Prepare-se! Já te garanto que você vai se surpreender.</p>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 14 }}>
            {["⭐ Pontos e estrelas", "🏆 Ranking das lojas", "🎁 Lojinha de prêmios", "🎯 Desafio do dia"].map((t) => (
              <div key={t} style={{ border: "1px solid rgba(245,240,234,.25)", borderRadius: 12, padding: "12px 10px", textAlign: "center", fontSize: 14.5 }}>
                <span style={{ filter: "blur(.6px)", opacity: 0.85 }}>{t}</span>
                <div style={{ fontSize: 12.5, opacity: 0.7, marginTop: 4 }}>🔒 em breve</div>
              </div>
            ))}
          </div>
        </div>
      )}
      {lojinha?.destaque && <CrachaDestaque mes={lojinha.destaque.mes} nome={lojinha.destaque.lider} estrelas={lojinha.destaque.estrelas} foto={lojinha.destaque.foto} loja={lojinha.destaque.loja} anterior={lojinha.destaque.anterior} />}
      <p className="ajuda" style={{ textAlign: "center" }}>Dica: no celular, toque em Compartilhar e em “Adicionar à tela inicial” para abrir {p.sem_fila ? "o seu link" : "a lista"} com um toque.</p>
    </>
  );
}

export default function PaginaVez() {
  return (
    <main style={{ maxWidth: 520, margin: "0 auto", padding: "20px 16px 40px" }}>
      <div className="linha" style={{ gap: 10, marginBottom: 14 }}><Simbolo tamanho={26} /><b>magnética.hub</b></div>
      <Suspense fallback={<div className="carregando">Carregando…</div>}><Vez /></Suspense>
    </main>
  );
}
