"use client";

// Reconquista: a dona confere, uma a uma, as clientes que a análise separou (ex.: as que mais compraram no
// ano passado). Para cada uma: o que ela sabe, quem fala com ela e o que fazer.
import { useMemo, useState } from "react";
import { Titulo } from "@/components/Titulo";
import { Carregando, useDados, usePortal } from "@/lib/hub";
import { dia, moeda } from "@/lib/formato";
import { buscarPessoas, quemVende } from "@/lib/pessoas";
import { EU, NINGUEM, andamentoChamadas, buscarReconquista, salvarReconquista, type ClienteReconquista } from "@/lib/reconquista";

type Filtro = "falta" | "decididas" | "todas";
const PASSO = 30;

export default function Reconquista() {
  const { portal } = usePortal();
  const { dados } = useDados(async () => {
    const [cs, p, ch] = await Promise.all([buscarReconquista(portal.id), buscarPessoas(portal.id), andamentoChamadas(portal.id).catch(() => ({} as Awaited<ReturnType<typeof andamentoChamadas>>))]);
    // Quem já está chamando as clientes pelo link pessoal: quantas chamou de quantas.
    const chamadas = p.pessoas.filter((x) => ch[x.id]).map((x) => ({ nome: x.nome.split(" ")[0], ...ch[x.id] }));
    return { cs, chamadas, time: quemVende(p.pessoas.filter((x) => x.ativo)).map((x) => ({ nome: x.nome, loja: x.loja ?? null })) };
  }, [portal.id]);
  // O que a dona muda aqui entra na hora, sem buscar a lista de novo.
  const [ajustes, setAjustes] = useState<Record<string, Partial<ClienteReconquista>>>({});
  const [filtro, setFiltro] = useState<Filtro>("falta");
  const [situacao, setSituacao] = useState("");
  const [busca, setBusca] = useState("");
  const [mostrar, setMostrar] = useState(PASSO);
  const cs = useMemo(() => (dados?.cs ?? []).map((c) => (ajustes[c.id] ? { ...c, ...ajustes[c.id] } : c)), [dados, ajustes]);
  if (!dados) return <Carregando />;

  const voltar = { href: "/inicio#mes", rotulo: "Início" };
  if (!cs.length) {
    return (
      <>
        <Titulo titulo="Reconquista" voltar={voltar} />
        <div className="card"><p className="mudo" style={{ margin: 0 }}>Nenhuma lista de clientes para conferir agora. Quando a Camilla separar as clientes de uma análise, elas aparecem aqui.</p></div>
      </>
    );
  }
  const situacoes = [...new Set(cs.map((c) => c.situacao).filter(Boolean))];
  const feitas = cs.filter((c) => c.conferido).length;
  const termo = busca.trim().toLowerCase();
  const lista = cs.filter((c) =>
    (filtro === "todas" || (filtro === "decididas") === c.conferido) &&
    (!situacao || c.situacao === situacao) &&
    (!termo || c.nome.toLowerCase().includes(termo)));
  const contagem = cs.reduce<Record<string, number>>((a, c) => (c.quem ? { ...a, [c.quem]: (a[c.quem] ?? 0) + 1 } : a), {});
  const resumoQuem = Object.entries(contagem).map(([q, n]) => `${q}: ${n}`);
  const ajustar = (id: string, p: Partial<ClienteReconquista>) => setAjustes((a) => ({ ...a, [id]: { ...a[id], ...p } }));

  return (
    <>
      <Titulo titulo={cs[0].lista || "Reconquista"} voltar={voltar}
        sub="As clientes desta lista, da que mais comprou para a que menos. Para cada uma, conte o que você sabe dela e escolha quem fala com ela (uma vendedora, você mesma ou ninguém). A mensagem de cada cliente vai para o link pessoal de quem fala com ela." />

      {dados.chamadas.length > 0 && (
        <div className="card card-borda mb" style={{ ["--c" as string]: "var(--red)" }}>
          <b>Quem já chamou as clientes</b>
          <p className="ajuda" style={{ margin: "2px 0 8px" }}>Cada uma chama pelo próprio link e marca "Chamei". O número muda sozinho.</p>
          {dados.chamadas.map((x) => (
            <div key={x.nome} style={{ marginBottom: 8 }}>
              <div className="linha entre"><span>{x.nome}</span><small className="mudo">{x.feitas} de {x.total}{x.ate ? ` · até ${dia(x.ate)}` : ""}</small></div>
              <div className="barra" style={{ marginTop: 4 }}><i style={{ width: `${x.total ? (x.feitas / x.total) * 100 : 0}%` }} /></div>
            </div>
          ))}
        </div>
      )}

      <div className="card mb">
        <div className="linha entre" style={{ alignItems: "center" }}>
          <b>{feitas} de {cs.length} clientes decididas</b>
          <span className={`selo ${feitas === cs.length ? "feito" : "andamento"}`}>{Math.round((feitas / cs.length) * 100)}%</span>
        </div>
        <div className="barra" style={{ margin: "10px 0 6px" }}><i style={{ width: `${(feitas / cs.length) * 100}%` }} /></div>
        {resumoQuem.length > 0 && <p className="ajuda" style={{ margin: 0 }}>Quem fala com elas: {resumoQuem.join(" · ")}</p>}
      </div>

      <div className="chips mb" role="group" aria-label="Mostrar">
        {([["falta", "Falta decidir"], ["decididas", "Decididas"], ["todas", "Todas"]] as [Filtro, string][]).map(([f, r]) => (
          <button key={f} type="button" className={`chip${filtro === f ? " escolhido" : ""}`} onClick={() => { setFiltro(f); setMostrar(PASSO); }}>{r}</button>
        ))}
      </div>
      <div className="chips mb" role="group" aria-label="Situação">
        {["", ...situacoes].map((s) => (
          <button key={s || "todas"} type="button" className={`chip${situacao === s ? " escolhido" : ""}`} onClick={() => { setSituacao(s); setMostrar(PASSO); }}>
            {s || "Todas as situações"} <small className="mudo">{s ? cs.filter((c) => c.situacao === s).length : cs.length}</small>
          </button>
        ))}
      </div>
      <input type="text" className="mb" placeholder="Buscar pelo nome" value={busca} onChange={(e) => { setBusca(e.target.value); setMostrar(PASSO); }} />

      {!lista.length && <div className="card"><p className="mudo" style={{ margin: 0 }}>{filtro === "falta" ? "Todas decididas por aqui." : "Nenhuma cliente com esse filtro."}</p></div>}
      {lista.slice(0, mostrar).map((c) => <Cliente key={c.id} c={c} time={dados.time} ajustar={ajustar} />)}
      {lista.length > mostrar && <button className="btn s" onClick={() => setMostrar(mostrar + PASSO)}>Mostrar mais ({lista.length - mostrar})</button>}
    </>
  );
}

function Cliente({ c, time, ajustar }: { c: ClienteReconquista; time: { nome: string; loja: string | null }[]; ajustar: (id: string, p: Partial<ClienteReconquista>) => void }) {
  const [sabe, setSabe] = useState(c.sabe);
  const [decisao, setDecisao] = useState(c.decisao);
  const [estado, setEstado] = useState("");
  // As vendedoras da loja da cliente, a dona e "não falar".
  const opcoes = [...new Set([...time.filter((p) => !p.loja || !c.loja || p.loja === c.loja).map((p) => p.nome), EU, NINGUEM])];
  const salvar = async (p: Partial<ClienteReconquista>) => {
    const antes = { conferido: c.conferido, sabe: c.sabe, quem: c.quem, decisao: c.decisao };
    ajustar(c.id, p); setEstado("Salvando…");
    try { await salvarReconquista(c.id, p); setEstado("Salvo"); setTimeout(() => setEstado(""), 1500); }
    catch (e) { ajustar(c.id, antes); setEstado(`Não salvou: ${(e as Error).message}`); }
  };
  const sit = c.situacao === "Esfriando" ? "andamento" : c.situacao === "Sumida" ? "alerta" : "espera";
  return (
    <div className="card card-borda mb" style={{ ["--c" as string]: c.conferido ? "var(--feito)" : "var(--line)" }}>
      <div className="linha entre" style={{ alignItems: "flex-start", gap: 10 }}>
        <div style={{ minWidth: 0 }}>
          <b style={{ fontSize: "var(--fs-texto)" }}>{c.nome}</b> <span className={`selo ${sit}`}>{c.situacao}</span>
          <div className="mudo" style={{ fontSize: "var(--fs-apoio)", marginTop: 4 }}>
            {c.valor != null && <>Comprou {moeda(c.valor)} · </>}última compra {dia(c.ultima)}{c.vendedora && <> · atendida por {c.vendedora}</>}{c.tamanho && <> · tamanho {c.tamanho}</>}
          </div>
          {c.gosta && <div style={{ fontSize: "var(--fs-apoio)", marginTop: 4 }}>Gosta de: <b>{c.gosta}</b></div>}
          {c.levou && <div className="mudo" style={{ fontSize: "var(--fs-apoio)", marginTop: 2 }}>Levou: {c.levou}</div>}
        </div>
        <button className={`num-c${c.conferido ? " ok" : ""}`} onClick={() => salvar({ conferido: !c.conferido })}
          aria-label={c.conferido ? `Desmarcar: ${c.nome}` : `Marcar como decidida: ${c.nome}`} title={c.conferido ? "Decidida" : "Marcar como decidida"}>
          {c.conferido ? "✓" : ""}
        </button>
      </div>

      <label className="secao" style={{ display: "block", margin: "12px 0 4px" }}>Você lembra dela? Sabe o motivo de ela ter sumido?</label>
      <textarea value={sabe} onChange={(e) => setSabe(e.target.value)} onBlur={() => sabe !== c.sabe && salvar({ sabe })}
        placeholder="Ex.: mudou de cidade, teve problema com uma troca, compra só no fim de ano…" style={{ minHeight: 60 }} />

      <div className="secao" style={{ margin: "10px 0 4px" }}>Quem fala com ela?</div>
      <div className="chips">
        {opcoes.map((o) => (
          <button key={o} type="button" className={`chip${c.quem === o ? " escolhido" : ""}`} onClick={() => salvar({ quem: c.quem === o ? "" : o })}>{o}</button>
        ))}
      </div>

      <label className="secao" style={{ display: "block", margin: "10px 0 4px" }}>O que você acha melhor fazer?</label>
      <textarea value={decisao} onChange={(e) => setDecisao(e.target.value)} onBlur={() => decisao !== c.decisao && salvar({ decisao })}
        placeholder="Ex.: convidar para ver a coleção de praia, mandar um áudio meu, esperar janeiro…" style={{ minHeight: 60 }} />
      {estado && <div className="ajuda" style={{ margin: "4px 0 0" }}>{estado}</div>}
    </div>
  );
}
