"use client";

import { Titulo } from "@/components/Titulo";
import { EncontroGrupo } from "@/components/EncontroGrupo";
import { RascunhoReuniao } from "@/components/RascunhoReuniao";
import { Carregando, useDados, usePortal } from "@/lib/hub";
import { supabaseBrowser } from "@/lib/supabase/client";
import { quandoReuniao } from "@/lib/formato";
import { chaveDia, hora } from "@/lib/agenda";

// Como a loja vê cada reunião que já passou ("Adiado" no Hub = desmarcada no Google ou pela equipe).
const SELO_HIST: Record<string, [string, string]> = { Adiado: ["espera", "Desmarcada"] };
// Até 1h30 depois do horário a reunião continua em "Próximas" (com o botão de entrar).
const DURACAO = 90 * 60_000;

type Reuniao = { id: string; titulo: string; data: string; hora_a_combinar?: boolean; selecionar: string; gravacao_url: string | null; ata: string | null; meet_url: string | null };

export default function Reunioes() {
  const { portal, equipe } = usePortal();
  const { dados: data, recarregar } = useDados(
    async () => (await supabaseBrowser().from("reunioes").select("*").eq("portal_id", portal.id).order("data", { ascending: false })).data ?? [],
    [portal.id],
  );
  // Os combinados de cada reunião: a mesma linha do combinado (loja_combinados), ligada à reunião de origem.
  const { dados: comb } = useDados(async () => ((await supabaseBrowser().from("loja_combinados").select("id, texto, quem, prazo, status, vinculo_id")
    .eq("portal_id", portal.id).eq("vinculo_origem", "reuniao").in("status", ["aberto", "feito", "cancelado"]).order("prazo", { ascending: true })).data ?? []) as { id: string; texto: string; quem: string; prazo: string | null; status: string; vinculo_id: string }[], [portal.id]);
  if (!data || !comb) return <Carregando />;
  const STATUS_COMB: Record<string, [string, string]> = { aberto: ["em aberto", "andamento"], feito: ["feito", "feito"], cancelado: ["cancelado", "espera"] };
  // A loja vê os combinados dela; a equipe vê também os da equipe.
  const combinadosDa = (id: string) => comb.filter((c) => c.vinculo_id === id && (equipe || c.quem === "loja"));

  // Próximas: as que ainda vão acontecer (ou estão acontecendo), sem as desmarcadas, da mais perto para a mais longe.
  // Histórico: as que já passaram (com o resumo quando a equipe libera) e as desmarcadas.
  const agora = Date.now();
  const lista = (data ?? []) as Reuniao[];
  const proximas = lista.filter((r) => r.selecionar !== "Adiado" && r.selecionar !== "Realizado" && new Date(r.data).getTime() + DURACAO > agora).reverse();
  const historico = lista.filter((r) => !proximas.includes(r));
  const linkDe = (r: Reuniao) => r.meet_url || portal.meet_url || null;

  return (
    <>
      <Titulo titulo="Reuniões e combinados" sub="Aqui ficam as suas reuniões individuais. A reunião marcada aparece aqui na hora, com o link para entrar. Depois de cada encontro, a equipe publica o resumo (o que trouxemos da análise, as correções pendentes e os direcionamentos) e o link da gravação." />
      {portal.tipo === "Mentoria" && <EncontroGrupo />}

      <div className="secao">Próximos encontros</div>
      {proximas.length === 0 && <div className="card mb mudo">Nenhuma reunião marcada no momento.</div>}
      {proximas.map((r) => {
        const ini = new Date(r.data).getTime();
        // Horário a combinar: nunca "acontecendo agora" (a hora guardada é só um marcador).
        const acontecendo = !r.hora_a_combinar && ini <= agora;
        const hojeTambem = chaveDia(r.data) === chaveDia(new Date());
        const link = linkDe(r);
        return (
          <div key={r.id} className="card card-borda mb linha entre" style={{ ["--c" as string]: hojeTambem ? "var(--red)" : "var(--purple)", gap: 10, flexWrap: "wrap" }}>
            <span>
              <b>{r.titulo || "Reunião individual"}</b>
              <div>
                {acontecendo ? <b style={{ color: "var(--red)" }}>Acontecendo agora</b> : hojeTambem ? <b style={{ color: "var(--red)" }}>Hoje · {r.hora_a_combinar ? "horário a combinar" : hora(r.data)}</b> : quandoReuniao(r)}
              </div>
            </span>
            {link
              ? <a className="btn p peq" href={link} target="_blank" rel="noopener noreferrer">Entrar no Google Meet</a>
              : <span className="mudo" style={{ fontSize: "var(--fs-apoio)" }}>O link chega aqui antes da reunião.</span>}
          </div>
        );
      })}

      <div className="secao">Histórico</div>
      <div className="card tabela-wrap">
        <table className="tabela">
          <thead><tr><th>Reunião</th><th>Data</th><th>Situação</th><th>Gravação</th></tr></thead>
          <tbody>
            {historico.length === 0 && <tr><td colSpan={4} className="mudo">Nenhuma reunião ainda.</td></tr>}
            {historico.map((r) => {
              const [selo, rotulo] = SELO_HIST[r.selecionar] ?? ["feito", "Realizada"];
              return (
                <tr key={r.id}>
                  <td>
                    <b>{r.titulo}</b>
                    {r.ata
                      ? <details className="mt"><summary style={{ cursor: "pointer" }}>Ver o resumo</summary><div style={{ whiteSpace: "pre-wrap", fontSize: "var(--fs-texto-p)", marginTop: 6 }}>{r.ata}</div></details>
                      : r.selecionar !== "Adiado" && <div className="mudo" style={{ fontSize: "var(--fs-apoio)" }}>O resumo aparece aqui assim que a equipe publicar.</div>}
                    {combinadosDa(r.id).length > 0 && (
                      <div className="mt" data-combinados-da-reuniao>
                        <small className="mudo">Combinados desta reunião</small>
                        {combinadosDa(r.id).map((c) => (
                          <div key={c.id} style={{ fontSize: "var(--fs-apoio)", marginTop: 4 }}>
                            <span className={`selo ${STATUS_COMB[c.status]?.[1] ?? "espera"}`}>{STATUS_COMB[c.status]?.[0] ?? c.status}</span> {c.texto}
                            <span className="mudo">{c.quem === "loja" ? " · com a loja" : " · com a equipe"}{c.prazo ? ` · até ${c.prazo.slice(8)}/${c.prazo.slice(5, 7)}` : ""}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    {/* A equipe revisa o rascunho e libera aqui mesmo (a loja só vê o resumo liberado). */}
                    {equipe && r.selecionar !== "Adiado" && (
                      <details className="mt" open={!r.ata}>
                        <summary style={{ cursor: "pointer" }}><b>{r.ata ? "Rascunho e combinados (equipe)" : "Resumo em rascunho: revisar e liberar"}</b></summary>
                        <RascunhoReuniao reuniaoId={r.id} portalId={portal.id} ataLiberada={r.ata} aoMudar={recarregar} />
                      </details>
                    )}
                  </td>
                  <td style={{ whiteSpace: "nowrap" }}>{quandoReuniao(r)}</td>
                  <td><span className={`selo ${selo}`}>{rotulo}</span></td>
                  <td>{r.gravacao_url ? <a href={r.gravacao_url} target="_blank" rel="noopener">▶ Assistir</a> : <span className="mudo">—</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
