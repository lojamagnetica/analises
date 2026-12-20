"use client";

// Selos "⟳ Em atualização": a equipe liga e desliga por superfície do portal de qualquer loja, sem deploy.
// No topo, num lugar só, tudo o que está marcado agora (todas as lojas); abaixo, o painel da loja escolhida.
import { useState } from "react";
import Link from "next/link";
import { Titulo } from "@/components/Titulo";
import { confirmar } from "@/components/Confirmar";
import { Carregando, useDados } from "@/lib/hub";
import { dataCurta } from "@/lib/formato";
import { exibirLoja } from "@/lib/nome-loja";
import { supabaseBrowser } from "@/lib/supabase/client";
import { SUPERFICIES, marcar, type Marca } from "@/lib/em-atualizacao";

type PortalLinha = { id: string; loja: string; lojas: string[] | null };
const nomeSup = (id: string) => SUPERFICIES.find((s) => s.id === id)?.nome ?? id;

export default function SelosDeAtualizacao() {
  const [escolhido, setEscolhido] = useState("");
  const [erro, setErro] = useState("");
  const [nota, setNota] = useState<Record<string, string>>({});
  const [lojaDe, setLojaDe] = useState<Record<string, string>>({});
  const { dados, recarregar } = useDados(async () => {
    const db = supabaseBrowser();
    const [p, m] = await Promise.all([
      db.from("portais").select("id, loja, lojas").eq("ativo", true).order("loja"),
      db.from("portal_em_atualizacao").select("portal_id, superficie, loja, ligado, nota, ligado_em").eq("ligado", true).order("ligado_em", { ascending: false }),
    ]);
    if (p.error) throw new Error(p.error.message);
    if (m.error) throw new Error(m.error.message);
    return { portais: (p.data ?? []) as PortalLinha[], marcas: (m.data ?? []) as Marca[] };
  }, []);
  if (!dados) return <Carregando />;
  const nomePortal = (id: string) => exibirLoja(dados.portais.find((p) => p.id === id)?.loja ?? "Loja");
  const portal = dados.portais.find((p) => p.id === escolhido) ?? null;
  const lojas = portal?.lojas ?? [];

  async function mudar(portalId: string, sup: string, loja: string, ligar: boolean) {
    setErro("");
    if (!ligar && !(await confirmar(`Desligar o selo "${nomeSup(sup)}"${loja ? ` (${loja})` : ""} de ${nomePortal(portalId)}? Ele some da tela da loja na hora.`))) return;
    const e = await marcar(portalId, sup, loja, ligar, nota[sup] ?? "");
    if (e) { setErro(e); return; }
    recarregar();
  }

  return (
    <>
      <Titulo titulo="Selos de atualização" sub="Ligue o selo ⟳ Em atualização num bloco do portal quando o número dele estiver sendo corrigido. O dado continua aparecendo; o selo só avisa. Desligado, some na hora, sem deploy." />
      {erro && <p className="aviso" style={{ color: "var(--red)" }}>{erro}</p>}

      <div className="card mb">
        <h3 style={{ marginTop: 0 }}>Marcados agora · {dados.marcas.length}</h3>
        {dados.marcas.length === 0 ? <p className="mudo" style={{ margin: 0 }}>Nenhum selo ligado.</p> : (
          <div className="tabela-wrap">
            <table className="tabela" id="selos-ligados">
              <thead><tr><th>Loja</th><th>Superfície</th><th>Visão</th><th>Onde aparece</th><th>Desde</th><th /></tr></thead>
              <tbody>
                {dados.marcas.map((m) => (
                  <tr key={`${m.portal_id}-${m.superficie}-${m.loja}`}>
                    <td>{nomePortal(m.portal_id)}</td>
                    <td><b>{nomeSup(m.superficie)}</b>{m.nota ? <small className="mudo" style={{ display: "block" }}>{m.nota}</small> : null}</td>
                    <td>{m.loja || "Todas as visões"}</td>
                    <td><small>{SUPERFICIES.find((s) => s.id === m.superficie)?.onde.join(" · ")}</small></td>
                    <td>{dataCurta(m.ligado_em.slice(0, 10))}</td>
                    <td><button className="btn s peq" onClick={() => mudar(m.portal_id, m.superficie, m.loja, false)}>Desligar</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Ligar ou desligar numa loja</h3>
        <select value={escolhido} onChange={(e) => setEscolhido(e.target.value)} aria-label="Loja">
          <option value="">Escolha a loja…</option>
          {dados.portais.map((p) => <option key={p.id} value={p.id}>{exibirLoja(p.loja)}</option>)}
        </select>
        {portal && (
          <div className="mt" style={{ display: "grid", gap: 10 }}>
            {SUPERFICIES.map((s) => {
              const ligados = dados.marcas.filter((m) => m.portal_id === portal.id && m.superficie === s.id);
              const lojaSel = lojaDe[s.id] ?? "";
              return (
                <div key={s.id} className="card card-borda" style={{ ["--c" as string]: ligados.length ? "var(--acento)" : "var(--line)" }} data-superficie={s.id}>
                  <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
                    <b>{s.nome}</b>
                    {ligados.length ? <span className="selo-atualizacao"><span aria-hidden>⟳</span> Ligado{ligados.some((m) => m.loja) ? ` · ${ligados.map((m) => m.loja || "todas").join(", ")}` : ""}</span> : <span className="selo espera">Desligado</span>}
                  </div>
                  <small className="mudo">{s.onde.join(" · ")}</small>
                  <div className="linha mt" style={{ gap: 8, flexWrap: "wrap" }}>
                    {lojas.length > 1 && (
                      <select value={lojaSel} onChange={(e) => setLojaDe({ ...lojaDe, [s.id]: e.target.value })} aria-label="Visão">
                        <option value="">Todas as visões</option>
                        {lojas.map((l) => <option key={l} value={l}>Só {l} (e as lojas juntas)</option>)}
                      </select>
                    )}
                    <input type="text" placeholder="Nota para a equipe (opcional)" value={nota[s.id] ?? ""} onChange={(e) => setNota({ ...nota, [s.id]: e.target.value })} style={{ flex: 1, minWidth: 180 }} />
                    {ligados.some((m) => m.loja === lojaSel)
                      ? <button className="btn s peq" onClick={() => mudar(portal.id, s.id, lojaSel, false)}>Desligar</button>
                      : <button className="btn p peq" onClick={() => mudar(portal.id, s.id, lojaSel, true)}>Ligar o selo</button>}
                  </div>
                </div>
              );
            })}
            <p className="ajuda" style={{ margin: 0 }}>Para ver como a loja vê: <Link className="link-loja" href={`/equipe/loja?id=${portal.id}`}>abrir a ficha da loja</Link> e entrar no portal.</p>
          </div>
        )}
      </div>
    </>
  );
}
