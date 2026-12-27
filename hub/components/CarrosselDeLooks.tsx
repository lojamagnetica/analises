"use client";

// Carrossel de looks: cada slide é um modelo com várias peças na mesma imagem. A loja escolhe o modelo de cada slide,
// preenche no mesmo editor dos outros cards e baixa o carrossel inteiro, na ordem.
import Link from "next/link";
import { useEffect, useState } from "react";
import { confirmar } from "@/components/Confirmar";
import { LegendaDoPost } from "@/components/LegendaDoPost";
import { ModeloEditor } from "@/components/ModeloEditor";
import { legendaInicial, legendaSugerida } from "@/lib/legenda-modelo";
import { gerarImagem, lugaresDePeca, htmlDoModelo, SEM, type Modelo, type Valores } from "@/lib/modelos";
import type { Design } from "@/lib/modelos-design";
import { agendarPeca } from "@/lib/montador-post";
import { diaCurto, postDoModelo } from "@/lib/montador-post-calculo";
import type { Objetivo } from "@/lib/instagram";

/** O grupo dos modelos que abrem direto como carrossel. */
export const CARROSSEL_DE_LOOKS = "Carrossel de looks";
const MAXIMO = 20; // limite do Instagram
type Slide = { id: number; modelo: Modelo; v: Valores };

export function CarrosselDeLooks({ inicial, opcoes, preparar, portalId, loja, post, aoFechar, semData, salvarLegenda }: {
  /** Montador da equipe: sem loja, só baixar. */
  semData?: boolean;
  /** Só a equipe: guarda a legenda sugerida do modelo. */
  salvarLegenda?: (t: string) => Promise<void>;
  inicial: Design; opcoes: Design[]; preparar: (d: Design) => Promise<Modelo>; portalId: string; loja: string;
  /** Aberto de um post do Conteúdo da semana: o carrossel entra nele. */
  post: { id: string; data: string; hora: string | null; objetivo: Objetivo; legenda?: string | null } | null; aoFechar: () => void;
}) {
  const [slides, setSlides] = useState<Slide[]>([]);
  const [atual, setAtual] = useState(0);
  const [escolhe, setEscolhe] = useState(false);
  const sugestao = legendaSugerida(inicial);
  const [legenda, setLegenda] = useState(legendaInicial(post?.legenda, sugestao));
  const [msg, setMsg] = useState("");
  const [baixando, setBaixando] = useState(false);
  const [agenda, setAgenda] = useState({ data: post?.data ?? "", hora: post?.hora ?? "" });
  const [feito, setFeito] = useState<{ id: string; data: string } | null>(null);
  useEffect(() => { preparar(inicial).then((modelo) => setSlides((s) => (s.length ? s : [{ id: 1, modelo, v: {} }]))).catch((e) => setMsg((e as Error).message)); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const incluir = async (d: Design) => {
    try {
      const modelo = await preparar(d);
      setSlides((s) => [...s.slice(0, atual + 1), { id: Math.max(...s.map((x) => x.id)) + 1, modelo, v: {} }, ...s.slice(atual + 1)]);
      setAtual(atual + 1); setEscolhe(false);
    } catch (e) { setMsg((e as Error).message); }
  };
  const tirar = async () => {
    if (!(await confirmar(`Tirar o slide ${atual + 1} do carrossel?`))) return;
    setSlides(slides.filter((_, i) => i !== atual)); setAtual(Math.max(0, atual - 1));
  };
  const mover = (passo: -1 | 1) => {
    const l = [...slides], j = atual + passo;
    [l[atual], l[j]] = [l[j], l[atual]]; setSlides(l); setAtual(j);
  };
  /** As imagens na ordem; null (com o aviso na tela) quando há slide sem peças. */
  const gerarTodas = async (): Promise<File[] | null> => {
      // Slide sem nenhuma peça não entra: a silhueta é só um guia.
      const vazios: number[] = [];
      for (const [i, s] of slides.entries()) {
        const lugares = lugaresDePeca(await htmlDoModelo(s.modelo));
        if (!lugares.some((c) => s.v[c] && s.v[c] !== SEM)) vazios.push(i + 1);
      }
      if (vazios.length) { setMsg(vazios.length === 1 ? `O slide ${vazios[0]} ainda está sem peças. Coloque as peças ou tire o slide.` : `Os slides ${vazios.join(", ")} ainda estão sem peças. Coloque as peças ou tire os slides.`); return null; }
      const arquivos: File[] = [];
      for (const [i, s] of slides.entries()) {
        setMsg(`Gerando o slide ${i + 1} de ${slides.length}…`);
        arquivos.push(new File([await gerarImagem(s.modelo, s.v)], `carrossel-${String(i + 1).padStart(2, "0")}.png`, { type: "image/png" }));
      }
      return arquivos;
  };
  const salvar = async () => {
    setBaixando(true); setMsg(""); setFeito(null);
    try {
      const arquivos = await gerarTodas();
      if (!arquivos) return;
      const objetivo = (post?.objetivo ?? postDoModelo(inicial.objetivo)) as Objetivo;
      let postId = post?.id ?? null;
      for (const [i, png] of arquivos.entries()) {
        setMsg(`Salvando o slide ${i + 1} de ${arquivos.length}…`);
        // Sem modelo_id nem valores: as peças soltas são imagens pesadas demais para guardar na linha do post.
        postId = await agendarPeca({ portalId, loja, postId, data: agenda.data, hora: agenda.hora, objetivo, nomeModelo: `Looks ${i + 1}`, formato: "Carrossel", png, legenda });
      }
      setFeito({ id: postId!, data: agenda.data }); setMsg("");
    } catch (e) { setMsg((e as Error).message); }
    finally { setBaixando(false); }
  };
  const baixar = async () => {
    setBaixando(true); setMsg("");
    try {
      const arquivos = await gerarTodas();
      if (!arquivos) return;
      const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
      // No celular, todas de uma vez para a galeria; se ele recusar, baixa uma por uma.
      if (matchMedia("(pointer: coarse)").matches && nav.canShare?.({ files: arquivos })) {
        try { await nav.share({ files: arquivos }); setMsg(""); return; } catch (e) { if ((e as Error).name === "AbortError") { setMsg(""); return; } }
      }
      for (const f of arquivos) {
        const a = document.createElement("a"); a.href = URL.createObjectURL(f); a.download = f.name; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 10000);
        await new Promise((r) => setTimeout(r, 400));
      }
      setMsg("");
    } catch (e) { setMsg((e as Error).message); }
    finally { setBaixando(false); }
  };

  const s = slides[atual];
  if (!s) return <p className="mudo">{msg || "Abrindo o modelo…"}</p>;
  return (
    <div>
      <p className="mudo" style={{ marginTop: 0 }}>Cada slide pode ter várias peças. Suba a foto de cada uma no lugar dela, arraste e mude o tamanho na prévia. O lugar que você não usar sai da imagem.</p>
      <div className="chips mb" role="tablist" aria-label="Slides do carrossel">
        {slides.map((x, i) => <button key={x.id} type="button" role="tab" aria-selected={i === atual} className={`chip${i === atual ? " escolhido" : ""}`} onClick={() => setAtual(i)}>{i + 1} · {x.modelo.nome}</button>)}
        {slides.length < MAXIMO && <button type="button" className="chip" aria-expanded={escolhe} onClick={() => setEscolhe(!escolhe)}>+ Próximo slide</button>}
      </div>
      {escolhe && (
        <div className="card mb" style={{ padding: 12 }}>
          <b>Qual modelo no próximo slide?</b>
          <div className="chips mt">{opcoes.map((d) => <button key={d.id} type="button" className="chip" onClick={() => incluir(d)}>{d.nome}</button>)}</div>
        </div>
      )}
      <ModeloEditor key={s.id} modelo={s.modelo} rascunho={s.v} aoMudar={(v) => setSlides((l) => l.map((x) => (x.id === s.id ? { ...x, v } : x)))} semBaixar />
      {msg && <div className="aviso mt" role="status">{msg}</div>}
      <div className="card mt" style={{ padding: 12 }}><LegendaDoPost valor={legenda} mudar={setLegenda} sugestao={sugestao} semData={semData} salvarSugestao={salvarLegenda} noAr={inicial.situacao === "aprovado"} /></div>
      {!semData && <div className="card mt agenda-peca" style={{ padding: 12 }}>
        <b>Quando vai postar?</b>
        <p className="mudo" style={{ fontSize: "var(--fs-apoio)", margin: "2px 0 8px" }}>Com a data, os slides entram juntos no Conteúdo da semana como <b>Programado</b>. Sem data, baixe as imagens na ordem.</p>
        <div className="linha" style={{ gap: 8, flexWrap: "wrap", alignItems: "end" }}>
          <label className="campo-mini">Data da postagem<input type="date" value={agenda.data} onChange={(e) => setAgenda({ ...agenda, data: e.target.value })} /></label>
          <label className="campo-mini">Horário (se quiser)<input type="time" value={agenda.hora} onChange={(e) => setAgenda({ ...agenda, hora: e.target.value })} /></label>
          <button type="button" className="btn p" disabled={baixando || !agenda.data} onClick={salvar}>Salvar o carrossel com data</button>
        </div>
        {feito && (
          <div className="aviso ok mt linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
            <span>Programado para {diaCurto(feito.data)}: o carrossel já está no Conteúdo da semana.</span>
            <Link className="btn p peq" href={`/conteudo/post?id=${feito.id}`}>Pronto para postar</Link>
          </div>
        )}
      </div>}
      <div className="linha mt" style={{ gap: 8, flexWrap: "wrap" }}>
        <button type="button" className="btn s" disabled={baixando} onClick={baixar}>{baixando ? "Gerando…" : slides.length > 1 ? `Baixar os ${slides.length} slides` : "Baixar o slide"}</button>
        {atual > 0 && <button type="button" className="btn s" disabled={baixando} onClick={() => mover(-1)}>Mover para antes</button>}
        {atual < slides.length - 1 && <button type="button" className="btn s" disabled={baixando} onClick={() => mover(1)}>Mover para depois</button>}
        {slides.length > 1 && <button type="button" className="btn s" disabled={baixando} onClick={tirar}>Tirar este slide</button>}
        <button type="button" className="btn s" disabled={baixando} onClick={async () => { if (!(slides.some((x) => Object.keys(x.v).length) || legenda !== legendaInicial(post?.legenda, sugestao)) || (await confirmar("Fechar o carrossel? O que você montou e não baixou se perde."))) aoFechar(); }}>Fechar</button>
      </div>
    </div>
  );
}
