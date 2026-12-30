"use client";

// A equipe no Montador da loja (pedido da Camilla, 27/12/2026): a mesma tela que a loja vê, com uma barra a mais.
// Aqui ela salva no modelo o que mudou no editor (fotos, posições, textos, cores), aprova para as lojas, tira das lojas,
// exclui (fica guardado e dá para trazer de volta) e arruma as telas do carrossel. A loja e o "ver como a loja" não veem.
import { useState } from "react";
import { AjustesDoModelo } from "@/components/AjustesDoModelo";
import { confirmar } from "@/components/Confirmar";
import { useHub } from "@/lib/hub";
import type { TelaMudada } from "@/components/CarrosselUnidade";
import type { Valores } from "@/lib/modelos";
import { mudarTelas, revisarCarrossel, salvarTelaNoCarrossel, telasDoCarrossel, type Carrossel } from "@/lib/carrosseis";
import { aprovarDesigns, EXCLUIDO, guardarExcluido, salvarNoModelo, voltarAoOriginal, voltarARascunho, type Design } from "@/lib/modelos-design";

type Comum = {
  designs: Design[]; carrosseis: Carrossel[];
  mudouDesigns: (ids: string[], n: Partial<Design>) => void; mudouCarrossel: (c: Carrossel) => void;
};
const noAr = (d: Design) => (d.situacao ?? "aprovado") === "aprovado" && d.liberado;
const APROVADO: Partial<Design> = { situacao: "aprovado", liberado: true };
const RASCUNHO: Partial<Design> = { situacao: "revisar", liberado: false };

/** Um botão por vez: trava enquanto grava, mostra o erro ou o que foi feito. */
function useAcao() {
  const { nome, aprova } = useHub();
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  const [ok, setOk] = useState("");
  const fazer = async (fn: () => Promise<string | void>) => {
    setOcupado(true); setErro(""); setOk("");
    try { setOk((await fn()) ?? ""); } catch (e) { setErro((e as Error).message); }
    setOcupado(false);
  };
  return { por: nome?.split(" ")[0] ?? "Equipe", aprova, ocupado, fazer, aviso: <>{erro && <div className="aviso mt" style={{ color: "var(--red)" }}>{erro}</div>}{ok && <div className="aviso ok mt">{ok}</div>}</> };
}
const Estado = ({ no }: { no: boolean }) => <span className={`selo ${no ? "feito" : "espera"}`}>{no ? "No ar para as lojas" : "Rascunho · só a equipe vê"}</span>;

export function BarraDaArte({ d, valores, html, regravou, saiu, designs, carrosseis, mudouDesigns, mudouCarrossel }: Comum & {
  d: Design; valores: Valores | null; html: () => Promise<string>; regravou: (d: Design) => Promise<void>; saiu: () => void;
}) {
  const { por, aprova, ocupado, fazer, aviso } = useAcao();
  const no = noAr(d);
  const emCarrossel = carrosseis.filter((c) => c.fonte === "design" && c.pecas.includes(d.id) && (c.situacao === "aprovado" || c.situacao === "revisar"));
  const nomes = (l: Carrossel[]) => l.map((c) => `"${c.nome}"`).join(", ");
  const salvar = async () => {
    const ajustes = await salvarNoModelo(d, valores!, await html());
    mudouDesigns([d.id], { ajustes });
    await regravou({ ...d, ajustes });
  };
  return (
    <div className="card card-borda mb" data-barra-equipe="arte" style={{ ["--c" as string]: "var(--accent)", padding: 12 }}>
      <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}><b>Ajustar e aprovar</b><Estado no={no} /></div>
      <p className="mudo" style={{ fontSize: "var(--fs-apoio)", margin: "2px 0 8px" }}>Mude o que quiser no editor abaixo, igual à loja. Salvar no modelo deixa a arte assim para todas as lojas.</p>
      <div className="linha" style={{ gap: 8, flexWrap: "wrap" }}>
        {(aprova || !no) && <button type="button" className="btn p peq" disabled={ocupado || !valores} onClick={async () => {
          if (no && !(await confirmar("Esta arte já está no ar. Salvar muda o modelo para todas as lojas agora. Continuar?"))) return;
          fazer(async () => { await salvar(); return no ? "Salvo: as lojas já abrem a arte assim." : "Salvo no modelo. As lojas só veem depois que você aprovar."; });
        }}>Salvar no modelo</button>}
        {aprova && !no && <button type="button" className="btn p peq" disabled={ocupado} onClick={async () => {
          if (!(await confirmar(`Aprovar "${d.nome}" e mandar para as lojas?`))) return;
          fazer(async () => { if (valores) await salvar(); await aprovarDesigns([d.id], por); mudouDesigns([d.id], APROVADO); return "Aprovada: as lojas já veem esta arte."; });
        }}>Aprovar para as lojas</button>}
        {aprova && no && <button type="button" className="btn s peq" disabled={ocupado} onClick={async () => {
          const l = emCarrossel.filter((c) => c.situacao === "aprovado");
          if (!(await confirmar(`Tirar esta arte das lojas? Ela volta a rascunho.${l.length ? ` O carrossel ${nomes(l)} usa esta arte e sai junto.` : ""}`))) return;
          fazer(async () => { for (const c of l) mudouCarrossel(await revisarCarrossel(c.id, "revisar", por)); await voltarARascunho([d.id]); mudouDesigns([d.id], RASCUNHO); return "Fora das lojas. Está em rascunho."; });
        }}>Tirar das lojas</button>}
        {(aprova || !no) && <button type="button" className="btn s peq" disabled={ocupado} onClick={async () => {
          if (!(await confirmar("Voltar ao modelo de origem? As fotos e os ajustes salvos nesta arte saem."))) return;
          fazer(async () => { await voltarAoOriginal(d.id); mudouDesigns([d.id], { ajustes: {} }); await regravou({ ...d, ajustes: {} }); return "Voltou ao modelo de origem."; });
        }}>Voltar ao modelo de origem</button>}
        {aprova && <button type="button" className="btn s peq" disabled={ocupado} onClick={async () => {
          const curtos = emCarrossel.filter((c) => telasDoCarrossel(c, designs).length <= 2);
          if (curtos.length) { fazer(async () => { throw new Error(`O carrossel ${nomes(curtos)} ficaria com uma tela só. Exclua o carrossel antes.`); }); return; }
          if (!(await confirmar(`Excluir o modelo "${d.nome}"? Ele some para todas as lojas.${emCarrossel.length ? ` Sai também do carrossel ${nomes(emCarrossel)}.` : ""} Fica guardado e dá para trazer de volta.`))) return;
          fazer(async () => {
            for (const c of emCarrossel) mudouCarrossel(await mudarTelas(c.id, c.pecas.filter((x) => x !== d.id)));
            await guardarExcluido(d.id, por); mudouDesigns([d.id], { situacao: "devolvido", liberado: false, motivo: `${EXCLUIDO} por ${por}` }); saiu();
          });
        }}>Excluir modelo</button>}
      </div>
      {aviso}
      <details className="mt"><summary style={{ cursor: "pointer", fontSize: "var(--fs-apoio)" }}>Em quais segmentos aparece e logo inicial</summary><AjustesDoModelo d={d} mudou={(n) => mudouDesigns([d.id], n)} /></details>
    </div>
  );
}

export function BarraDoCarrossel({ c, tela, indice, mudadas, html, regravou, mostrar, saiu, designs, mudouDesigns, mudouCarrossel }: Comum & {
  c: Carrossel; tela: Design; indice: number; /** As telas mudadas e ainda não salvas. */ mudadas: TelaMudada[]; html: (d: Design) => Promise<string>; regravou: (l: Design[]) => Promise<void>; mostrar: (i: number) => void; saiu: () => void;
}) {
  const { por, aprova, ocupado, fazer, aviso } = useAcao();
  const no = c.situacao === "aprovado";
  const telas = telasDoCarrossel(c, designs);
  // Uma gravação por tela, cada uma em cima da anterior (senão a última apagaria o texto das outras).
  const salvar = async () => {
    let atual = c;
    const salvas: Design[] = [];
    try { for (const m of mudadas) { atual = await salvarTelaNoCarrossel(atual, m.tela, m.valores, await html(m.tela)); salvas.push(m.tela); } }
    finally { if (salvas.length) { mudouCarrossel(atual); await regravou(salvas); } }
  };
  const quais = mudadas.map((m) => m.indice + 1).join(", ").replace(/, (\d+)$/, " e $1");
  const oQue = mudadas.length > 1 ? `as telas ${quais}` : `a tela ${quais || indice + 1}`;
  const mover = (para: number) => fazer(async () => {
    const l = telas.map((t) => t.id); l.splice(indice, 1); l.splice(para, 0, tela.id);
    mudouCarrossel(await mudarTelas(c.id, l)); mostrar(para);
  });
  return (
    <div className="card card-borda mb" data-barra-equipe="carrossel" style={{ ["--c" as string]: "var(--accent)", padding: 12 }}>
      <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}><b>Ajustar e aprovar</b><Estado no={no} /></div>
      <p className="mudo" style={{ fontSize: "var(--fs-apoio)", margin: "2px 0 8px" }}>Mude as telas e salve tudo de uma vez. O ajuste vale só neste carrossel; a arte solta continua como está. Os botões de ordem mexem na tela {indice + 1}: toque em Editar para escolher outra.</p>
      {(aprova || !no) && <div className="linha" style={{ gap: 8, flexWrap: "wrap" }}>
        <button type="button" className="btn p peq" disabled={ocupado || !mudadas.length} onClick={async () => {
          if (no && !(await confirmar("Este carrossel já está no ar. Salvar muda a tela para todas as lojas agora. Continuar?"))) return;
          fazer(async () => { await salvar(); return `${mudadas.length > 1 ? `Telas ${quais} salvas` : `Tela ${quais} salva`}${no ? ": as lojas já abrem assim." : ". As lojas só veem depois que você aprovar."}`; });
        }}>Salvar {oQue}</button>
        <button type="button" className="btn s peq" disabled={ocupado || indice === 0} onClick={() => mover(indice - 1)}>← Tela para antes</button>
        <button type="button" className="btn s peq" disabled={ocupado || indice === telas.length - 1} onClick={() => mover(indice + 1)}>Tela para depois →</button>
        <button type="button" className="btn s peq" disabled={ocupado || telas.length <= 2} onClick={async () => {
          if (!(await confirmar(`Tirar a tela ${indice + 1} deste carrossel?`))) return;
          fazer(async () => { mudouCarrossel(await mudarTelas(c.id, telas.filter((t) => t.id !== tela.id).map((t) => t.id))); mostrar(Math.max(0, indice - 1)); });
        }}>Tirar esta tela</button>
      </div>}
      {aprova && <div className="linha mt" style={{ gap: 8, flexWrap: "wrap" }}>
        {!no && <button type="button" className="btn p peq" disabled={ocupado} onClick={async () => {
          if (!(await confirmar(`Aprovar o carrossel "${c.nome}" e mandar para as lojas? As ${telas.length} telas dele ficam liberadas junto.`))) return;
          fazer(async () => {
            if (mudadas.length) await salvar();
            const ids = telas.filter((t) => !noAr(t)).map((t) => t.id);
            await aprovarDesigns(ids, por); mudouDesigns(ids, APROVADO);
            mudouCarrossel(await revisarCarrossel(c.id, "aprovado", por));
            return "Aprovado: as lojas já veem este carrossel.";
          });
        }}>Aprovar para as lojas</button>}
        {no && <button type="button" className="btn s peq" disabled={ocupado} onClick={async () => {
          if (!(await confirmar("Tirar este carrossel das lojas? Ele volta a rascunho."))) return;
          fazer(async () => { mudouCarrossel(await revisarCarrossel(c.id, "revisar", por)); return "Fora das lojas. Está em rascunho."; });
        }}>Tirar das lojas</button>}
        <button type="button" className="btn s peq" disabled={ocupado} onClick={async () => {
          if (!(await confirmar(`Excluir o carrossel "${c.nome}"? As artes soltas continuam. Ele fica guardado e dá para trazer de volta.`))) return;
          fazer(async () => { mudouCarrossel(await revisarCarrossel(c.id, "devolvido", por, `${EXCLUIDO} por ${por}`)); saiu(); });
        }}>Excluir carrossel</button>
      </div>}
      {aviso}
    </div>
  );
}

/** No alto da pasta da campanha: aprovar tudo de uma vez e trazer de volta o que foi excluído. */
export function BarraDaCampanha({ nome, colecao, designs, carrosseis, mudouDesigns, mudouCarrossel }: Comum & { nome: string; colecao: string }) {
  const { por, aprova, ocupado, fazer, aviso } = useAcao();
  const artes = designs.filter((d) => d.colecao === colecao), cars = carrosseis.filter((c) => c.colecao === colecao);
  // As telas dos carrosséis podem morar na coleção de outra campanha: vão junto, senão o carrossel chega sem tela na loja.
  const carR = cars.filter((c) => c.situacao === "revisar");
  const deCarrossel = carR.flatMap((c) => telasDoCarrossel(c, designs));
  const pecas = [...new Map([...artes, ...deCarrossel].filter((d) => d.situacao === "revisar").map((d) => [d.id, d])).values()];
  const soltas = artes.filter((d) => d.situacao === "revisar" && !d.nome.startsWith("Carrossel")).length;
  const fora = [...artes.filter((d) => d.situacao === "devolvido"), ...cars.filter((c) => c.situacao === "devolvido")];
  const plural = (n: number, um: string, mais: string) => `${n} ${n === 1 ? um : mais}`;
  const total = `${plural(soltas, "arte", "artes")} e ${plural(carR.length, "carrossel", "carrosséis")}`;
  const falta = pecas.length + carR.length > 0;
  return (
    <div className="card card-borda mt" data-barra-equipe="campanha" style={{ ["--c" as string]: falta ? "var(--accent)" : "var(--green)", padding: 12 }}>
      <div className="linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
        <span>{falta ? <><b>{total} em rascunho.</b> <span className="mudo">Você vê como a loja vai ver. Abra cada uma para trocar fotos e ajustar.</span></> : <b>Tudo desta campanha está no ar para as lojas.</b>}</span>
        {falta && aprova && <button type="button" className="btn p peq" disabled={ocupado} onClick={async () => {
          if (!(await confirmar(`Aprovar a campanha ${nome} inteira (${total}) e mandar para as lojas?`))) return;
          fazer(async () => {
            const ids = pecas.map((d) => d.id);
            await aprovarDesigns(ids, por); mudouDesigns(ids, APROVADO);
            for (const c of carR) mudouCarrossel(await revisarCarrossel(c.id, "aprovado", por));
            return `${nome} aprovada: as lojas já veem a campanha.`;
          });
        }}>Aprovar a campanha inteira</button>}
      </div>
      {fora.length > 0 && (
        <details className="mt" data-excluidos><summary style={{ cursor: "pointer", fontSize: "var(--fs-apoio)" }}>Excluídos desta campanha ({fora.length})</summary>
          {fora.map((x) => (
            <div key={x.id} className="linha entre" style={{ gap: 8, padding: "4px 0" }}><span>{x.nome}</span>
              {aprova && <button type="button" className="btn s peq" disabled={ocupado} onClick={() => fazer(async () => {
                if ("pecas" in x) mudouCarrossel(await revisarCarrossel(x.id, "revisar", por));
                else { await voltarARascunho([x.id]); mudouDesigns([x.id], { ...RASCUNHO, motivo: null }); }
                return `"${x.nome}" voltou, em rascunho.`;
              })}>Trazer de volta</button>}
            </div>
          ))}
        </details>
      )}
      {aviso}
    </div>
  );
}
