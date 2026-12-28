"use client";

import { confirmar } from "@/components/Confirmar";
import Link from "next/link";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Copiar } from "@/components/Copiar";
import { CarrosselUnidade } from "@/components/CarrosselUnidade";
import { CARROSSEL_DE_LOOKS, CarrosselDeLooks } from "@/components/CarrosselDeLooks";
import { LegendaDoPost } from "@/components/LegendaDoPost";
import { ModeloEditor } from "@/components/ModeloEditor";
import { MarcaDagua, SEM_MARCA } from "@/components/MarcaDagua";
import { BarraDaArte, BarraDaCampanha, BarraDoCarrossel } from "@/components/BarraDaEquipe";
import { MinhasPecas, useTratarFoto } from "@/components/FotoDaPeca";
import { CartoesDosMeses } from "@/components/CapaDoMes";
import { CamadasCanvas } from "@/components/CamadasCanvas";
import type { Edicao, ElementoCanvas } from "@/lib/camadas-canvas";
import { MinhaMarca } from "@/components/MinhaMarca";
import { MontadorIA } from "@/components/MontadorIA";
import { MARCA_EXEMPLO, PreviaModelo } from "@/components/PreviaModelo";
import { Icone } from "@/components/Icone";
import { baixarImagens, TelaDoCarrossel, type SlideDaTela } from "@/components/TelaDoCarrossel";
import type { LugarDeFoto } from "@/lib/carrossel-lote";
import { apagarRascunho, lerRascunho, useRascunho } from "@/lib/rascunho-carrossel";
import { vestirHtml } from "@/lib/avisos";
import { buscarKit } from "@/lib/kit";
import { segmentosDaLoja } from "@/lib/capa";
import { nomeObjetivo, nomePasta, OBJETIVOS, pastaDe, pastasDaLoja, pastasDe, PASTAS, recebeCampanhaDeModa, TODOS } from "@/lib/biblioteca";
import { mesFechado, type MesesComCadeado } from "@/lib/meses-cadeado";
import { buscarMesesComCadeado, mudarCadeadoDoMes, campanhaDaColecao, mesDaData, mesDoModelo, MESES_DO_ANO, TIPOS_DA_CAMPANHA, tipoNaCampanha, dataDaColecao, listarCarrosseis, pecasEmCarrossel, salvarLegendaDoCarrossel, telasDoCarrossel, type Carrossel } from "@/lib/carrosseis";
import { apagarModelo, guardarHtml, htmlDoModelo, lerFoto, listarModelos, subirModelo, type Modelo, type Valores } from "@/lib/modelos";
import { formatoDaPeca, legendaInicial, legendaSugerida } from "@/lib/legenda-modelo";
import { comoModelo, listarDesigns, salvarLegendaDoModelo, type Design } from "@/lib/modelos-design";
import { Titulo } from "@/components/Titulo";
import { ehPack, PACK } from "@/lib/montador-pack";
import { Carregando, useDados, useHub, useLojaFoco, usePortal, type Portal } from "@/lib/hub";
import { agendarPeca, postDoMontador } from "@/lib/montador-post";
import { MODELOS_DO_POST, diaCurto, modeloServeAoPost, postDoModelo } from "@/lib/montador-post-calculo";
import { OBJETIVOS as OBJETIVOS_POST, type Objetivo as ObjetivoPost } from "@/lib/instagram";
import { dia, hoje } from "@/lib/formato";
import {
  baixarCanvas, buscarDatas, buscarModelos, buscarModelosDosMeses, coresDaMarca, fotoDeExemplo, ordenarDatas, type ModeloData, papelNoPonto, PAPEIS, type Cores, type Papel, buscarMontador, listarNichos, carregarFontes, compartilharCanvas, desenhar, lerImagem,
  type Dados, type Montador, type Formato, type Foto, type Identidade, type ModeloMes, type SlideModelo,
} from "@/lib/montador";

const FORMATOS: { id: Formato; rotulo: string }[] = [
  { id: "dupla", rotulo: "Separei pra você" },
  { id: "look", rotulo: "Look do encontro" },
  { id: "capa", rotulo: "Capa de carrossel" },
  { id: "story", rotulo: "Stories" },
  { id: "tweet", rotulo: "Frase da semana" },
  // O fundo de frase da Oliva para todas: logo no alto, frase grande em serifa e a logo bem clara ao fundo.
  { id: "citacao", rotulo: "Frase com a marca" },
  { id: "live", rotulo: "Live · convite" },
  { id: "celular", rotulo: "Moldura de celular" },
  { id: "ficha", rotulo: "Ficha do look" },
];
const fotoVazia = (altura = 10): Foto => ({ img: null, zoom: 100, altura });
// ex / ex2: a foto que está no slide ainda é a de exemplo do modelo (a loja precisa trocar pela dela).
type Slide = SlideModelo & { foto: Foto; foto2: Foto; n?: number; cores?: Cores; ex?: boolean; ex2?: boolean; letra?: number; edicao?: Edicao; /** Os textos que o modelo usa neste slide (os outros ficam só no editor). */ usa?: CampoDoSlide[] };
type CampoDoSlide = "kic" | "tit" | "pre";
/** Põe as fotos de exemplo do modelo nos slides que ainda estão sem foto. */
async function comExemplos<T extends Slide>(lista: T[]): Promise<T[]> {
  const fotos = await Promise.all(lista.map((s) => Promise.all([fotoDeExemplo(s.exemplo), fotoDeExemplo(s.exemplo2)])));
  return lista.map((s, i) => {
    const [a, b] = fotos[i];
    return { ...s, ...(a && !s.foto.img ? { foto: { ...s.foto, img: a }, ex: true } : {}), ...(b && !s.foto2.img ? { foto2: { ...s.foto2, img: b }, ex2: true } : {}) };
  });
}
// Formatos em que o campo de baixo guarda itens separados por "|".
const COM_ITENS: Formato[] = ["quiz", "manchete", "comparar", "roteiro", "passos", "motivo"];
const DUAS_FOTOS: Formato[] = ["comparar", "tendencia", "ficha"];
const SEM_FOTO: Formato[] = ["frase", "etiqueta", "tweet", "citacao", "passos", "motivo", "live", "enquete"];
const COM_PRECO: Formato[] = ["dupla", "look", "foto", "preco", "story"];

/** O nome de cada campo de texto, conforme o formato do slide (vazio = o desenho não usa). */
function rotuloDoTexto(t: Formato, k: CampoDoSlide, id: Identidade): string {
  if (ehPack(t)) return PACK[t][k] ?? "";
  if (k === "tit") return t === "ficha" ? "Nomes dos detalhes (até 2, separe com | )" : t === "enquete" ? "Pergunta grande" : t === "tweet" || t === "citacao" ? (id.frase_estilo === "citacao" || t === "citacao" ? "Frase (o que estiver entre *asteriscos* sai em itálico; | quebra a linha)" : "Frase (o que estiver entre *asteriscos* sai em negrito)") : t === "celular" ? "Etiqueta na tela do celular" : "Título";
  if (k === "kic") return t === "tweet" ? "Nome · @perfil (em branco usa o da loja)" : t === "celular" ? "Frase em cima do celular" : t === "live" || t === "motivo" ? "Linha ao vivo (dia e horário)" : "Linha de cima";
  return t === "ficha" ? "Texto da peça (2 parágrafos, separe com | )" : t === "abertura" ? "Frase embaixo" : t === "enquete" ? "Pergunta de apoio (o que estiver entre *asteriscos* sai em negrito)" : t === "capa" ? "Rodapé" : t === "motivo" ? "Itens (separe com | ; a chamada final começa com →)" : COM_ITENS.includes(t) ? "Itens (separe com | )" : t === "celular" ? "Recado embaixo do celular" : t === "live" ? "Texto de apoio" : COM_PRECO.includes(t) ? "Peças e preços" : "Texto de baixo";
}
/** Os lugares de foto do slide, para a tela do carrossel. */
function fotosDoSlide(s: Slide): LugarDeFoto[] {
  const n = ehPack(s.tipo) ? PACK[s.tipo].fotos : SEM_FOTO.includes(s.tipo) ? 0 : DUAS_FOTOS.includes(s.tipo) ? 2 : 1;
  const estado = (f: Foto, ex?: boolean) => (!f.img ? "vazia" as const : ex ? "exemplo" as const : "sua" as const);
  const nomes = s.tipo === "ficha" ? ["Foto do look no corpo", "Foto da peça sozinha"] : !ehPack(s.tipo) && n === 2 ? ["Foto da esquerda", "Foto da direita"] : n === 2 ? ["Foto 1", "Foto 2"] : ["Foto do slide"];
  return [{ chave: "foto", rotulo: nomes[0], estado: estado(s.foto, s.ex) }, { chave: "foto2", rotulo: nomes[1] ?? "", estado: estado(s.foto2, s.ex2) }].slice(0, n);
}
// Rascunho do carrossel do mês: os textos, os ajustes e só as fotos da loja (as de exemplo voltam sozinhas).
type SlideGuardado = Omit<Slide, "foto" | "foto2" | "ex" | "ex2"> & { a: { src: string; zoom: number; altura: number }; b: { src: string; zoom: number; altura: number } };
type CarrosselGuardado = { slides: SlideGuardado[]; cta: string };
const guardavel = ({ foto, foto2, ex, ex2, ...s }: Slide): SlideGuardado => ({ ...s, a: { src: foto.img && !ex ? foto.img.src : "", zoom: foto.zoom, altura: foto.altura }, b: { src: foto2.img && !ex2 ? foto2.img.src : "", zoom: foto2.zoom, altura: foto2.altura } });
const imagemDe = (src: string) => new Promise<HTMLImageElement | null>((ok) => { if (!src) return ok(null); const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; });
const semSrc = (l: SlideGuardado[]) => JSON.stringify(l.map((s) => ({ ...s, a: { ...s.a, src: !!s.a.src }, b: { ...s.b, src: !!s.b.src } })));

function Ajuste({ foto, mudar }: { foto: Foto; mudar: (f: Foto) => void }) {
  return (
    <div style={{ display: "grid", gap: 4, margin: "6px 0 2px" }}>
      <label className="linha" style={{ gap: 8, fontSize: "var(--fs-apoio)", flexWrap: "nowrap" }}><span className="mudo" style={{ width: 46 }}>Zoom</span>
        <input type="range" min={100} max={220} value={foto.zoom} onChange={(e) => mudar({ ...foto, zoom: Number(e.target.value) })} style={{ flex: 1 }} /></label>
      <label className="linha" style={{ gap: 8, fontSize: "var(--fs-apoio)", flexWrap: "nowrap" }}><span className="mudo" style={{ width: 46 }}>Altura</span>
        <input type="range" min={0} max={100} value={foto.altura} onChange={(e) => mudar({ ...foto, altura: Number(e.target.value) })} style={{ flex: 1 }} /></label>
    </div>
  );
}

function Subir({ rotulo, foto, mudar, exemplo, dica }: { rotulo: string; foto: Foto; mudar: (f: Foto) => void; exemplo?: boolean; dica?: string }) {
  const tratar = useTratarFoto();
  return (
    <>
      {dica && <p style={{ margin: "0 0 6px", fontSize: "var(--fs-apoio)" }}><b>Foto que combina:</b> {dica}</p>}
      <label className="card" style={{ display: "block", cursor: "pointer", textAlign: "center", padding: 12, borderStyle: foto.img ? "solid" : "dashed", background: foto.img ? "var(--accent-soft)" : "var(--soft)" }}>
        <input type="file" accept="image/*" style={{ display: "none" }} onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; const pronta = f && (await tratar(f, rotulo)); if (pronta) mudar({ ...foto, img: await lerImagem(pronta) }); }} />
        {foto.img && exemplo ? `${rotulo} · está com a foto de exemplo, toque para subir a sua` : foto.img ? `✓ ${rotulo} · trocar` : `${rotulo} · toque para subir`}
      </label>
      <MinhasPecas rotulo={rotulo} aoEscolher={async (f) => mudar({ ...foto, img: await lerImagem(f) })} />
      {foto.img && <Ajuste foto={foto} mudar={mudar} />}
    </>
  );
}

// Miniatura de um slide do modelo, para ver o carrossel inteiro de uma vez.
function Miniatura({ slide, id, cta, fontes, tick, largura = 84 }: { slide: Slide; id: Identidade; cta: string; fontes: boolean; tick: number; largura?: number | string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (ref.current) desenhar(ref.current, slide.tipo, { kic: slide.kic, tit: slide.tit, pre: slide.pre, cta, f1: slide.foto, f2: slide.foto2, n: slide.n, cores: slide.cores, letra: slide.letra, edicao: slide.edicao }, id);
  }, [slide, id, cta, fontes, tick]);
  return <canvas ref={ref} style={{ width: largura, height: "auto", display: "block", borderRadius: 4, boxShadow: "0 2px 6px rgba(20,18,16,.15)" }} />;
}

/** Miniatura de uma sugestão de frase, já desenhada com a marca da loja. */
function FraseSugerida({ id, frase, fontes }: { id: Identidade; frase: string; fontes: boolean }) {
  const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => { if (cv.current) desenhar(cv.current, "tweet", { kic: "", tit: frase, pre: id.perfil?.assinatura ?? "", cta: "", f1: fotoVazia(10), f2: fotoVazia(10) }, id); }, [id, frase, fontes]);
  return <canvas ref={cv} aria-label={`Sugestão: ${frase.replace(/[*|]/g, "")}`} style={{ width: "100%", height: "auto", borderRadius: 8, border: "1px solid var(--borda, #e5e0d8)" }} />;
}

/** O carrossel de uma data em miniatura, já com as fotos de exemplo e a marca da loja. */
function PreviaData({ m, id, fontes, tick }: { m: ModeloData; id: Identidade; fontes: boolean; tick: number }) {
  const [lista, setLista] = useState<Slide[]>(() => (m.slides ?? []).map((s) => ({ ...s, foto: fotoVazia(10), foto2: fotoVazia(10) })));
  useEffect(() => { let vivo = true; comExemplos(lista).then((l) => { if (vivo) setLista(l); }); return () => { vivo = false; }; }, [m.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div style={{ display: "flex", gap: 6, overflowX: "auto", padding: "2px 2px 6px" }}>
      {lista.map((s, i) => <Miniatura key={i} slide={s} id={id} cta={id.chamada ?? ""} fontes={fontes} tick={tick} largura={lista.length === 1 ? "100%" : 84} />)}
    </div>
  );
}

/** Datas comemorativas: modelos prontos por data (pelo menos 5 por data), com fotos de exemplo para a loja ver como fica. */
function DatasComemorativas({ datas, id, fontes, tick, usar, escolhido }: { datas: ModeloData[]; id: Identidade; fontes: boolean; tick: number; usar: (m: ModeloData) => void; escolhido?: string }) {
  const nomes = ordenarDatas([...new Set(datas.map((m) => m.data_comemorativa))]);
  const [data, setData] = useState(nomes[0] ?? "");
  if (!nomes.length) return null;
  const atual = nomes.includes(data) ? data : nomes[0];
  const lista = datas.filter((m) => m.data_comemorativa === atual);
  return (
    <div className="card mb">
      <div className="linha entre"><b>Datas comemorativas</b>{lista.some((m) => !m.liberado) && <span className="selo espera">Rascunho: só a equipe vê</span>}</div>
      <p className="mudo" style={{ margin: "4px 0 12px" }}>Escolha a data e o modelo que combina com a sua loja. As fotos são só de exemplo, para você ver como fica: no montador, troque cada uma pela foto da sua loja.</p>
      {nomes.length > 1 && <div className="chips mb">{nomes.map((n) => <button key={n} type="button" className={`chip${n === atual ? " escolhido" : ""}`} onClick={() => setData(n)}>{n}</button>)}</div>}
      <div className="grade g3">
        {lista.map((m) => (
          <div key={m.id} className="card" style={{ display: "flex", flexDirection: "column", gap: 6, borderColor: escolhido === m.id ? "var(--accent)" : undefined }}>
            <small style={{ color: "var(--accent)", fontWeight: 700, letterSpacing: ".06em" }}>MODELO {m.ordem}{m.liberado ? "" : " · RASCUNHO"}</small>
            <b>{m.nome}</b>
            <PreviaData m={m} id={id} fontes={fontes} tick={tick} />
            {m.descricao && <p style={{ margin: 0, fontSize: "var(--fs-texto-p)" }}>{m.descricao}</p>}
            {m.referencia_url && (
              <small className="mudo">Referência: <a href={m.referencia_url} target="_blank" rel="noopener noreferrer">{m.referencia_perfil ?? "post"}</a>
                {m.curtidas ? ` · ${m.curtidas.toLocaleString("pt-BR")} curtidas` : ""}{m.comentarios ? ` · ${m.comentarios.toLocaleString("pt-BR")} comentários` : ""}</small>
            )}
            <button type="button" className="btn p peq" style={{ marginTop: "auto" }} onClick={() => usar(m)}>Usar no montador</button>
          </div>
        ))}
      </div>
    </div>
  );
}

function Montar({ id: idDaLoja, portalId, equipe, modelos, datas, abrir, semListas }: { id: Identidade; portalId: string; equipe: boolean; modelos: ModeloMes[]; datas: ModeloData[]; abrir?: { tipo: "mes" | "data"; m: ModeloMes | ModeloData; vez: number } | null; semListas?: boolean }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const [fontes, setFontes] = useState(false);
  const [marca, setMarca] = useState(SEM_MARCA);
  // Marca d'água: a mesma em todos os slides da peça aberta.
  const id = useMemo(() => ({ ...idDaLoja, marca_dagua: marca }), [idDaLoja, marca]);
  // a imagem do canto (símbolo da campanha) chega depois: desenha de novo quando carregar
  const [tick, setTick] = useState(0);
  useEffect(() => { const f = () => setTick((t) => t + 1); window.addEventListener("montador-imagem", f); return () => window.removeEventListener("montador-imagem", f); }, []);
  const [formato, setFormato] = useState<Formato>("dupla");
  const [modelo, setModelo] = useState<ModeloMes | null>(null);
  const [slides, setSlides] = useState<Slide[]>([]);
  const [atual, setAtual] = useState(0);
  // A tela do carrossel: o editor completo abre só no slide escolhido.
  const [editando, setEditando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [msg, setMsg] = useState("");
  const [vez, setVez] = useState(0);
  const [lido, setLido] = useState(false);
  const [retomado, setRetomado] = useState<number | null>(null);
  const inicio = useRef("");
  const [f1, setF1] = useState<Foto>(fotoVazia(10));
  const [f2, setF2] = useState<Foto>(fotoVazia(50));
  const semanas = id.semanas ?? [];
  const [tit, setTit] = useState(semanas[0]?.titulo ?? id.frase ?? "");
  const [kic, setKic] = useState(id.linha_de_cima?.dupla ?? "");
  const [pre, setPre] = useState(id.precos_exemplo ?? "");
  const [cta, setCta] = useState(id.chamada ?? "");
  // Cor trocada pela loja numa área do slide (toque na imagem): fundo, quadros, detalhes ou texto, só com as cores da marca.
  const [coresLivre, setCoresLivre] = useState<Cores>({});
  const [letraLivre, setLetraLivre] = useState(1);
  // Elementos mexidos pela loja (mover, tamanho, camada, fora do card): só neste slide.
  const [edicaoLivre, setEdicaoLivre] = useState<Edicao>({});
  const elementos = useRef<ElementoCanvas[]>([]);
  const [papel, setPapel] = useState<Papel | null>(null);
  const paleta = coresDaMarca(id);

  useEffect(() => { carregarFontes().then(() => setFontes(true)); }, []);

  const slide = modelo ? slides[atual] : null;
  const formatoAtual: Formato = slide ? slide.tipo : formato;
  const dados: Dados = slide
    ? { kic: slide.kic, tit: slide.tit, pre: slide.pre, cta, f1: slide.foto, f2: slide.foto2, n: slide.n, cores: slide.cores, letra: slide.letra, edicao: slide.edicao }
    : { kic, tit, pre, cta, f1, f2, cores: coresLivre, letra: letraLivre, edicao: edicaoLivre };
  // Letra maior ou menor no slide aberto (texto longo cabe sem travar).
  const letra = dados.letra ?? 1;
  const mudarLetra = (n: number) => { const l = Math.min(1.8, Math.max(0.5, +n.toFixed(2))); if (slide) setSlides(slides.map((s, i) => (i === atual ? { ...s, letra: l } : s))); else setLetraLivre(l); };
  const tocar = (x: number, y: number) => { if (cv.current) setPapel(papelNoPonto(cv.current, x, y, id, dados.cores)); };
  const mudarEdicao = (e: Edicao) => { if (slide) setSlides((l) => l.map((s, i) => (i === atual ? { ...s, edicao: e } : s))); else setEdicaoLivre(e); };
  const mudarCor = (cor: string | null, todos = false) => {
    if (!papel) return;
    const troca = (c?: Cores) => { const n = { ...(c ?? {}) }; if (cor) n[papel] = cor; else delete n[papel]; return n; };
    if (modelo) setSlides(slides.map((s, i) => (todos || i === atual ? { ...s, cores: troca(todos ? slide?.cores : s.cores) } : s)));
    else setCoresLivre(troca(coresLivre));
  };

  useEffect(() => { if (cv.current) elementos.current = desenhar(cv.current, formatoAtual, dados, id); });

  // o modelo aberto por último: as fotos de exemplo que chegam depois só entram se ele ainda estiver aberto
  const aberto = useRef("");
  const completar = (m: ModeloMes, lista: Slide[]) => { if (lista.some((s) => s.exemplo || s.exemplo2)) comExemplos(lista).then((l) => {
    if (aberto.current !== m.id) return;
    // mantém o que a loja já mudou; só põe o exemplo onde ainda não tem foto
    setSlides((agora) => agora.map((s, i) => {
      const e = l[i];
      if (!e || e.exemplo !== s.exemplo) return s;
      return { ...s, ...(e.ex && !s.foto.img ? { foto: { ...s.foto, img: e.foto.img }, ex: true } : {}), ...(e.ex2 && !s.foto2.img ? { foto2: { ...s.foto2, img: e.foto2.img }, ex2: true } : {}) };
    }));
  }); };
  const usarModelo = (m: ModeloMes) => {
    // fichas do look numeradas na ordem; a enquete mostra um número para cada ficha
    const fichas = (m.slides ?? []).filter((s) => s.tipo === "ficha").length;
    let k = 0;
    const lista: Slide[] = (m.slides ?? []).map((s) => ({ ...s, foto: fotoVazia(10), foto2: fotoVazia(10), n: s.tipo === "ficha" ? ++k : s.tipo === "enquete" ? fichas || 3 : undefined, usa: (["kic", "tit", "pre"] as const).filter((c) => !!s[c]?.trim()) }));
    setModelo(m); setSlides(lista); aberto.current = m.id; inicio.current = semSrc(lista.map(guardavel));
    setAtual(0); setEditando(false); setPapel(null); setMsg(""); setCta(id.chamada ?? ""); setRetomado(null); setLido(false); setVez((x) => x + 1);
    document.getElementById("montar")?.scrollIntoView({ behavior: "smooth" });
  };
  // Rascunho deste aparelho: abre de onde a loja parou. Só depois entram as fotos de exemplo, onde não há foto dela.
  const chaveRascunho = modelo && modelo.id !== "livre" ? `${portalId || "equipe"}:mes:${modelo.id}` : null;
  useEffect(() => {
    if (!modelo || modelo.id === "livre") return;
    const m = modelo; let vivo = true;
    (async () => {
      const g = await lerRascunho<CarrosselGuardado>(chaveRascunho!).catch(() => null);
      const lista = g && await Promise.all(g.dados.slides.map(async ({ a, b, ...s }): Promise<Slide> => ({ ...s, foto: { img: await imagemDe(a.src), zoom: a.zoom, altura: a.altura }, foto2: { img: await imagemDe(b.src), zoom: b.zoom, altura: b.altura } })));
      if (!vivo) return;
      if (g && lista?.length) { setSlides(lista); setCta(g.dados.cta); setRetomado(g.em); completar(m, lista); } else completar(m, slides);
      setLido(true);
    })();
    return () => { vivo = false; };
  }, [vez]); // eslint-disable-line react-hooks/exhaustive-deps
  const rascunho = useMemo<CarrosselGuardado | null>(() => {
    if (!chaveRascunho) return null;
    const l = slides.map(guardavel);
    return semSrc(l) === inicio.current && cta === (id.chamada ?? "") ? null : { slides: l, cta };
  }, [slides, cta, chaveRascunho]); // eslint-disable-line react-hooks/exhaustive-deps
  const estado = useRascunho<CarrosselGuardado>(chaveRascunho, rascunho, lido);
  const recomecar = async () => { const m = modelo!; await apagarRascunho(chaveRascunho!).catch(() => null); usarModelo(m); };
  const fecharCarrossel = async () => {
    if ((estado === "falhou" || modelo?.id === "livre") && !(await confirmar("Fechar o carrossel? O que você montou e não baixou se perde."))) return;
    setModelo(null); setSlides([]); aberto.current = ""; setEditando(false); setMsg("");
  };
  const usarData = (d: ModeloData) => usarModelo({
    id: d.id, mes: "", segmento: d.data_comemorativa, ordem: d.ordem, nome: `${d.data_comemorativa} · ${d.nome}`, descricao: d.descricao,
    referencia_url: d.referencia_url, referencia_perfil: d.referencia_perfil, referencia_data: null, curtidas: d.curtidas, comentarios: d.comentarios, slides: d.slides, liberado: d.liberado,
  });
  // Aberto pelo índice da biblioteca (carrossel do mês ou data comemorativa): abre o carrossel inteiro aqui.
  useEffect(() => { if (abrir) { if (abrir.tipo === "mes") usarModelo(abrir.m as ModeloMes); else usarData(abrir.m as ModeloData); } }, [abrir?.vez]); // eslint-disable-line react-hooks/exhaustive-deps
  // Carrossel montado pela loja: a partir de qualquer formato, "Próximo slide" acrescenta uma página
  // (mesmo formato, textos copiados, fotos em branco). As fichas do look seguem numeradas 1, 2, 3…
  const numerar = (l: Slide[]) => { let k = 0; return l.map((s) => ({ ...s, n: s.tipo === "ficha" ? ++k : s.n })); };
  const irAoEditor = (i: number | null) => {
    setPapel(null);
    if (i === null) { setEditando(false); return; }
    setAtual(i); setEditando(true);
    setTimeout(() => document.querySelector(`[data-editor-do-slide="${i + 1}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  };
  const proximoSlide = () => {
    const base: Slide = slide ?? { tipo: formato, kic, tit, pre, foto: f1, foto2: f2, cores: coresLivre, edicao: edicaoLivre };
    const novo: Slide = { ...base, foto: fotoVazia(10), foto2: fotoVazia(10), ex: false, ex2: false, edicao: undefined };
    const lista = numerar(modelo ? [...slides.slice(0, atual + 1), novo, ...slides.slice(atual + 1)] : [base, novo]);
    if (!modelo) setModelo({ id: "livre", mes: "", segmento: "", ordem: 0, nome: "Seu carrossel", descricao: null, referencia_url: null, referencia_perfil: null, referencia_data: null, curtidas: null, comentarios: null, slides: [], liberado: true });
    setSlides(lista); irAoEditor(modelo ? atual + 1 : 1);
  };
  const tirarSlide = async () => {
    if (slides.length < 2 || !(await confirmar(`Tirar o slide ${atual + 1} do carrossel?`))) return;
    setSlides(numerar(slides.filter((_, i) => i !== atual))); irAoEditor(Math.max(0, atual - 1));
  };
  const mudarSlide = (n: Partial<Slide>) => setSlides(slides.map((s, i) => (i === atual ? { ...s, ...n } : s)));
  const escolherFormato = (f: Formato) => {
    setModelo(null); setFormato(f); setEdicaoLivre({});
    setKic(f === "dupla" ? id.linha_de_cima?.dupla ?? "" : f === "capa" ? id.linha_de_cima?.capa ?? id.linha_de_cima?.outros ?? "" : id.linha_de_cima?.outros ?? "");
    if (f === "citacao") { setKic(""); setTit(id.frases_sugeridas?.[0] ?? "Que a fé seja | *sempre maior* | que o medo."); setPre(""); return; }
    if (f === "tweet") { setKic(""); setTit(id.frase_estilo === "citacao" ? "Que a fé seja | *sempre maior* | que o medo." : "*Comece com a parte forte.* E termine a frase aqui."); setPre(id.perfil?.assinatura ?? ""); return; }
    if (f === "live") { setKic("Live · quarta · à noite"); setTit("O tema da live de hoje"); setPre("O que você vai mostrar, ao vivo."); return; }
    if (f === "ficha") { setKic("Nome da loja · marca da peça"); setTit("Detalhe 1 | Detalhe 2"); setPre("Conte o que a peça tem de especial. | Diga como ela valoriza quem veste."); return; }
    if (f === "celular") { setKic("Uma das peças da live"); setTit("Preço só na live"); setPre("Peça única. Quem pedir primeiro na live, leva."); return; }
    if (f === "capa") { setTit(id.frase ?? tit); setPre(id.rodape ?? ""); } else if (pre === id.rodape) setPre(id.precos_exemplo ?? "");
  };
  const nome = () => `montador-${modelo ? `slide-${atual + 1}` : formato}.png`;
  const baixarSlides = async (quais: number[]) => {
    setOcupado(true); setMsg("");
    try {
      const arquivos: File[] = [], tela = document.createElement("canvas");
      for (const [k, i] of quais.entries()) {
        setMsg(`Gerando a imagem ${k + 1} de ${quais.length}…`);
        const s = slides[i];
        desenhar(tela, s.tipo, { kic: s.kic, tit: s.tit, pre: s.pre, cta, f1: s.foto, f2: s.foto2, n: s.n, cores: s.cores, letra: s.letra, edicao: s.edicao }, id);
        const b = await new Promise<Blob | null>((ok) => tela.toBlob(ok, "image/png"));
        if (!b) throw new Error("Não consegui gerar a imagem.");
        arquivos.push(new File([b], `montador-slide-${i + 1}.png`, { type: "image/png" }));
      }
      await baixarImagens(arquivos);
      setMsg(arquivos.length > 1 ? `${arquivos.length} imagens prontas, na ordem do carrossel.` : `Slide ${quais[0] + 1} pronto.`);
    } catch (e) { setMsg((e as Error).message); }
    setOcupado(false);
  };
  const porFoto = async (i: number, chave: string, f: File) => {
    const img = await imagemDe(await lerFoto(f));
    if (!img) return "não consegui abrir a foto.";
    setSlides((l) => l.map((s, k) => (k !== i ? s : chave === "foto2" ? { ...s, foto2: { ...fotoVazia(10), img }, ex2: false } : { ...s, foto: { ...fotoVazia(10), img }, ex: false })));
    return null;
  };
  const daTela: SlideDaTela[] = slides.map((s, i) => ({
    id: String(i), nome: s.dica ?? s.tit, previa: <Miniatura slide={s} id={id} cta={cta} fontes={fontes} tick={tick} largura="100%" />, fotos: fotosDoSlide(s),
    textos: [...(["kic", "tit", "pre"] as const).filter((k) => rotuloDoTexto(s.tipo, k, id) && (!s.usa || s.usa.includes(k))).map((k) => ({ chave: k as string, rotulo: rotuloDoTexto(s.tipo, k, id), valor: s[k] })),
      ...(s.tipo === "story" ? [{ chave: "cta", rotulo: "Chamada", valor: cta }] : [])],
  }));

  const usarFrase = (f: string) => {
    setModelo(null); setFormato("tweet"); setEdicaoLivre({}); setKic(""); setTit(f); setPre(id.perfil?.assinatura ?? "");
    document.getElementById("montar")?.scrollIntoView({ behavior: "smooth" });
  };

  // O editor completo de um slide: sozinho (imagem única) ou dentro da tela do carrossel.
  const grade = (
        <div className="grade g2 mt montar-grade" style={{ alignItems: "start" }}>
          <div>
            {!modelo && <><small className="mudo">Formato</small>
            <div className="chips" style={{ margin: "6px 0 12px" }}>
              {FORMATOS.map((f) => (
                <button key={f.id} type="button" className={`chip ${formato === f.id ? "escolhido" : ""}`} onClick={() => escolherFormato(f.id)}>{f.rotulo}</button>
              ))}
            </div></>}

            <small className="mudo">Fotos</small>
            <div style={{ margin: "6px 0 12px" }}>
              {slide && ehPack(slide.tipo) ? (
                PACK[slide.tipo].fotos === 0 ? <small className="mudo">Este slide não usa foto.</small> : <>
                  <Subir rotulo={PACK[slide.tipo].fotos === 2 ? "Foto 1" : `Foto do slide ${atual + 1}`} foto={slide.foto} exemplo={slide.ex} mudar={(f) => mudarSlide({ foto: f, ex: f.img === slide.foto.img ? slide.ex : false })} />
                  {PACK[slide.tipo].fotos === 2 && <div style={{ marginTop: 8 }}><Subir rotulo="Foto 2" foto={slide.foto2} exemplo={slide.ex2} mudar={(f) => mudarSlide({ foto2: f, ex2: f.img === slide.foto2.img ? slide.ex2 : false })} /></div>}
                </>
              ) : slide ? (
                <>
                  <Subir rotulo={slide.tipo === "ficha" ? `Foto do look no corpo · slide ${atual + 1} (os 3 detalhes saem dela)` : DUAS_FOTOS.includes(slide.tipo) ? "Foto da esquerda" : slide.tipo === "celular" ? `Foto da peça · slide ${atual + 1} (vai na tela do celular)` : slide.tipo === "live" || slide.tipo === "motivo" ? `Slide ${atual + 1} não usa foto` : `Foto do slide ${atual + 1}`} dica={slide.dica} foto={slide.foto} exemplo={slide.ex} mudar={(f) => mudarSlide({ foto: f, ex: f.img === slide.foto.img ? slide.ex : false })} />
                  {DUAS_FOTOS.includes(slide.tipo) && <div style={{ marginTop: 8 }}><Subir rotulo={slide.tipo === "ficha" ? "Foto da peça sozinha (de preferência em fundo branco)" : "Foto da direita"} foto={slide.foto2} exemplo={slide.ex2} mudar={(f) => mudarSlide({ foto2: f, ex2: f.img === slide.foto2.img ? slide.ex2 : false })} /></div>}
                </>
              ) : (
                <>
                  <Subir rotulo={formato === "capa" ? "Foto da capa" : formato === "celular" ? "Foto da peça (vai na tela do celular)" : formato === "live" ? "Este formato não usa foto" : "Foto 1 · o look no corpo"} foto={f1} mudar={setF1} />
                  {(formato === "dupla" || formato === "ficha") && <div style={{ marginTop: 8 }}><Subir rotulo={formato === "ficha" ? "Foto 2 · a peça sozinha (de preferência em fundo branco)" : "Foto 2 · a peça"} foto={f2} mudar={setF2} /></div>}
                </>
              )}
            </div>

            <small className="mudo">Textos</small>
            {semanas.length > 0 && (
              <select className="mt" style={{ width: "100%" }} defaultValue="" onChange={(e) => { if (!e.target.value) return; if (slide) mudarSlide({ tit: e.target.value }); else setTit(e.target.value); }}>
                <option value="">Escolher a semana…</option>
                {semanas.map((s) => <option key={s.rotulo} value={s.titulo}>{s.rotulo}</option>)}
                {id.frase && <option value={id.frase}>Frase da campanha</option>}
              </select>
            )}
            {slide && ehPack(slide.tipo) ? (
              <>
                <label className="rotulo">{PACK[slide.tipo].tit}</label><input type="text" value={slide.tit} onChange={(e) => mudarSlide({ tit: e.target.value })} />
                {PACK[slide.tipo].kic && <><label className="rotulo">{PACK[slide.tipo].kic}</label><input type="text" value={slide.kic} onChange={(e) => mudarSlide({ kic: e.target.value })} /></>}
                {PACK[slide.tipo].pre && <><label className="rotulo">{PACK[slide.tipo].pre}</label><input type="text" value={slide.pre} onChange={(e) => mudarSlide({ pre: e.target.value })} /></>}
              </>
            ) : (<>
            <label className="rotulo">{rotuloDoTexto(formatoAtual, "tit", id)}</label><input type="text" value={slide ? slide.tit : tit} onChange={(e) => (slide ? mudarSlide({ tit: e.target.value }) : setTit(e.target.value))} />
            <label className="rotulo">{rotuloDoTexto(formatoAtual, "kic", id)}</label><input type="text" value={slide ? slide.kic : kic} onChange={(e) => (slide ? mudarSlide({ kic: e.target.value }) : setKic(e.target.value))} />
            <label className="rotulo">{rotuloDoTexto(formatoAtual, "pre", id)}</label><input type="text" value={slide ? slide.pre : pre} onChange={(e) => (slide ? mudarSlide({ pre: e.target.value }) : setPre(e.target.value))} />
            </>)}
            {formatoAtual === "story" && <><label className="rotulo">Chamada</label><input type="text" value={cta} onChange={(e) => setCta(e.target.value)} /></>}
            <div className="mt"><MarcaDagua valor={marca} mudar={setMarca} temLogo={!!(id.logo_img || id.logo_svg_path)} /></div>
            {id.aviso && <div className="ajuda mt">{id.aviso}</div>}
          </div>

          <div style={{ background: "var(--soft)", borderRadius: 14, padding: 16, display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
            {!fontes && <small className="mudo">Carregando as letras…</small>}
            <CamadasCanvas canvas={cv} els={elementos} edicao={dados.edicao} mudar={mudarEdicao} aoTocar={paleta.length ? tocar : undefined}>
              <canvas ref={cv} aria-label="Imagem montada" width={1080} height={1350} style={{ width: "100%", height: "auto", display: "block", boxShadow: "0 10px 28px rgba(20,18,16,.16)", borderRadius: 2 }} />
            </CamadasCanvas>
            {paleta.length > 0 && (papel ? (
              <div className="card" style={{ width: "100%", maxWidth: 420, padding: 12 }}>
                <div className="linha entre"><b style={{ fontSize: "var(--fs-texto-p)" }}>Cor {PAPEIS[papel]}</b><button type="button" className="link-loja" onClick={() => setPapel(null)}>fechar</button></div>
                <div className="linha" style={{ gap: 8, flexWrap: "wrap", margin: "8px 0" }}>
                  {paleta.map((cor) => (
                    <button key={cor} type="button" aria-label={`Usar a cor ${cor}`} onClick={() => mudarCor(cor)}
                      style={{ width: 34, height: 34, borderRadius: "50%", background: cor, cursor: "pointer", border: (dados.cores?.[papel] ?? id.cores?.[papel])?.toUpperCase() === cor ? "3px solid var(--accent)" : "1px solid #d9d2c7" }} />
                  ))}
                </div>
                <div className="linha" style={{ gap: 12, flexWrap: "wrap" }}>
                  {dados.cores?.[papel] && <button type="button" className="link-loja" onClick={() => mudarCor(null)}>Voltar à cor do kit</button>}
                  {modelo && dados.cores?.[papel] && <button type="button" className="link-loja" onClick={() => mudarCor(dados.cores?.[papel] ?? null, true)}>Usar esta cor em todos os slides</button>}
                </div>
              </div>
            ) : <small className="mudo">Toque numa área da imagem (fundo, texto ou detalhe) para trocar por outra cor da sua marca.</small>)}
            <div className="livres" style={{ justifyContent: "center" }}>
              <span className="livre-par"><small>Letra do slide</small>
                <button type="button" aria-label="Letra menor" onClick={() => mudarLetra(letra - 0.06)}>A−</button>
                <button type="button" aria-label="Letra maior" onClick={() => mudarLetra(letra + 0.06)}>A+</button></span>
              {letra !== 1 && <button type="button" className="livre-volta" onClick={() => mudarLetra(1)}>Letra do modelo</button>}
            </div>
            <div className="linha" style={{ gap: 8, justifyContent: "center", flexWrap: "wrap" }}>
              <button type="button" className="btn p" onClick={() => cv.current && baixarCanvas(cv.current, nome())}>Baixar imagem</button>
              <button type="button" className="btn s" onClick={proximoSlide}>+ Próximo slide</button>
              {modelo && slides.length > 1 && <button type="button" className="link-loja" onClick={tirarSlide}>Tirar este slide</button>}
              <button type="button" className="btn s" onClick={() => cv.current && compartilharCanvas(cv.current, nome())}>Compartilhar</button>
            </div>
          </div>
        </div>
  );

  return (
    <>
      {(id.frases_sugeridas ?? []).length > 0 && (
        <div className="card mb">
          <b>Sugestões de frase</b>
          <p className="mudo" style={{ margin: "4px 0 12px" }}>Frases prontas com a sua marca. Toque em &quot;Usar esta frase&quot; para abrir no montador, trocar o que quiser e baixar.</p>
          <div className="grade g3">
            {(id.frases_sugeridas ?? []).map((f) => (
              <div key={f} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <FraseSugerida id={id} frase={f} fontes={fontes} />
                <button type="button" className="btn s peq" onClick={() => usarFrase(f)}>Usar esta frase</button>
              </div>
            ))}
          </div>
        </div>
      )}
      {!semListas && modelos.length > 0 && (
        <div className="card mb">
          <div className="linha entre"><b>Modelos do mês · {[...new Set(modelos.map((m) => m.segmento))].join(" · ")}</b>{modelos.some((m) => !m.liberado) && <span className="selo espera">Rascunho: só a equipe vê</span>}</div>
          <p className="mudo" style={{ margin: "4px 0 12px" }}>Os formatos de carrossel que mais performaram nos últimos 30 dias. Toque em &quot;Usar no montador&quot; para abrir já no formato.</p>
          <div className="grade g3">
            {modelos.map((m) => (
              <div key={m.id} className="card" style={{ display: "flex", flexDirection: "column", gap: 6, borderColor: modelo?.id === m.id ? "var(--accent)" : undefined }}>
                <small style={{ color: "var(--accent)", fontWeight: 700, letterSpacing: ".06em" }}>MODELO {m.ordem}</small>
                <b>{m.nome}</b>
                {m.descricao && <p style={{ margin: 0, fontSize: "var(--fs-texto-p)" }}>{m.descricao}</p>}
                {m.referencia_url && (
                  <small className="mudo">Referência: <a href={m.referencia_url} target="_blank" rel="noopener noreferrer">{m.referencia_perfil ?? "post"}{m.referencia_data ? ` · ${dia(m.referencia_data)}` : ""}</a>
                    {m.curtidas ? ` · ${m.curtidas.toLocaleString("pt-BR")} curtidas` : ""}{m.comentarios ? ` · ${m.comentarios} comentários` : ""}</small>
                )}
                <ol style={{ margin: "2px 0 6px", paddingLeft: 18, fontSize: "var(--fs-apoio)" }}>{(m.slides ?? []).map((s, i) => <li key={i}>{s.dica ?? s.tit}</li>)}</ol>
                <button type="button" className="btn p peq" style={{ marginTop: "auto" }} onClick={() => usarModelo(m)}>Usar no montador</button>
              </div>
            ))}
          </div>
        </div>
      )}

      {!semListas && <DatasComemorativas datas={datas} id={id} fontes={fontes} tick={tick} usar={usarData} escolhido={modelo?.id} />}

      <div id="montar" className="card mb">
        <div className="linha entre" style={{ gap: 8 }}><b>{modelo ? `${modelo.nome} · carrossel de ${slides.length} telas` : "Montar"}</b>{modelo ? <button type="button" className="btn s peq" onClick={fecharCarrossel}>Fechar o carrossel</button> : <span className="selo andamento">{FORMATOS.find((f) => f.id === formato)?.rotulo}</span>}</div>
        {modelo ? (
          <div className="mt">
            <TelaDoCarrossel slides={daTela} porFoto={porFoto} mudarTexto={(i, k, t) => (k === "cta" ? setCta(t) : setSlides((l) => l.map((s, x) => (x === i ? { ...s, [k]: t } : s))))}
              rascunho={{ estado, retomado, recomecar }} editando={editando ? atual : null} editar={irAoEditor} editor={grade} baixarUm={(i) => baixarSlides([i])} ocupado={ocupado} avisarExemplo={!equipe}>
              <div className="linha mt" style={{ gap: 8, flexWrap: "wrap" }}><button type="button" className="btn p" disabled={ocupado} onClick={() => baixarSlides(slides.map((_, i) => i))}>Baixar o carrossel ({slides.length} imagens)</button></div>
              {msg && <div className="aviso mt" role="status">{msg}</div>}
            </TelaDoCarrossel>
          </div>
        ) : grade}
      </div>

      {(id.fotos?.length || id.prompts?.length) ? (
        <div className="card mb">
          <b>Como fazer</b>
          {id.fotos && id.fotos.length > 0 && (
            <details className="mt" open><summary>As fotos que você tira</summary><ol style={{ paddingLeft: 18 }}>{id.fotos.map((f) => <li key={f}>{f}</li>)}</ol></details>
          )}
          {(id.prompts ?? []).map((p) => (
            <details key={p.nome} className="mt"><summary>{p.nome}</summary>
              <div className="linha entre mt"><small className="mudo">Cole no Gemini junto com as fotos</small><Copiar texto={p.texto} rotulo="Copiar prompt" /></div>
              <pre style={{ whiteSpace: "pre-wrap", fontFamily: "inherit", fontSize: "var(--fs-texto-p)", background: "var(--soft)", padding: 12, borderRadius: 12 }}>{p.texto}</pre>
            </details>
          ))}
          {id.cenarios && <p className="mudo mt" style={{ fontSize: "var(--fs-apoio)" }}><b>Cenários da semana:</b> {id.cenarios}</p>}
        </div>
      ) : null}
    </>
  );
}

/** Modelos da campanha: os cards de série (lives, convites) prontos para trocar o texto e baixar. */
function ModelosDaCampanha({ portalId, equipe }: { portalId: string; equipe: boolean }) {
  const [lista, setLista] = useState<Modelo[] | null>(null);
  const [aberto, setAberto] = useState<Modelo | null>(null);
  const [msg, setMsg] = useState("");
  const carregar = () => listarModelos(portalId).then(setLista).catch((e) => setMsg((e as Error).message));
  useEffect(() => { carregar(); }, [portalId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!lista || (!lista.length && !equipe)) return null;
  const grupos = Array.from(new Set(lista.map((m) => m.grupo || "Modelos")));
  const subir = async (f?: File) => {
    if (!f) return; setMsg("Subindo o modelo…");
    try { await subirModelo(portalId, f); setMsg(""); carregar(); } catch (e) { setMsg((e as Error).message); }
  };
  const apagar = async (m: Modelo) => {
    if (!(await confirmar(`Excluir o modelo "${m.nome}"? Os cards que já estão nos posts continuam lá, mas não dá mais para editar.`))) return;
    try { await apagarModelo(m); if (aberto?.id === m.id) setAberto(null); carregar(); } catch (e) { setMsg((e as Error).message); }
  };
  return (
    <div className="card mb">
      <h2 style={{ margin: 0 }}>Modelos da campanha</h2>
      <p className="mudo" style={{ fontSize: "var(--fs-texto-p)", margin: "4px 0 10px" }}>Os cards da sua série, prontos: escolha um, troque o texto (e a foto, quando tiver) e baixe. As cores, a logo e as letras ficam as da campanha.</p>
      {msg && <div className="aviso">{msg}</div>}
      {grupos.map((g) => (
        <div key={g} className="mt">
          <small className="mudo" style={{ letterSpacing: ".08em", textTransform: "uppercase" }}>{g}</small>
          <div className="chips mt">
            {lista.filter((m) => (m.grupo || "Modelos") === g).map((m) => (
              <span key={m.id} className="linha" style={{ gap: 4 }}>
                <button type="button" className={`chip${aberto?.id === m.id ? " escolhido" : ""}`} onClick={() => setAberto(aberto?.id === m.id ? null : m)}>{m.nome}</button>
                {equipe && <button type="button" className="link-loja" style={{ fontSize: "var(--fs-legenda)" }} onClick={() => apagar(m)} aria-label={`Excluir ${m.nome}`}>excluir</button>}
              </span>
            ))}
          </div>
        </div>
      ))}
      {aberto && <div className="mt"><ModeloEditor key={aberto.id} modelo={aberto} aoFechar={() => setAberto(null)} /></div>}
      {equipe && (
        <label className="btn s peq mt" style={{ display: "inline-block", cursor: "pointer" }}>
          Subir modelo (.html)
          <input type="file" accept=".html,text/html" hidden onChange={(e) => { subir(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
      )}
    </div>
  );
}


/** Mostra o filho só quando entra na tela (as capas montadas pesam). */
function QuandoVisivel({ children, altura }: { children: React.ReactNode; altura: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [ver, setVer] = useState(false);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const ob = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { setVer(true); ob.disconnect(); } }, { rootMargin: "200px" });
    ob.observe(el); return () => ob.disconnect();
  }, []);
  return <div ref={ref} style={{ minHeight: ver ? undefined : altura }}>{ver ? children : null}</div>;
}

/** Biblioteca de modelos: pastas por segmento, escolha pelo objetivo e pela capa (o design original montado, já vestido
 *  com a marca da loja). O modelo abre no editor com a logo, as cores e a letra da Marca. */
type PostAberto = NonNullable<Awaited<ReturnType<typeof postDoMontador>>>;

// Índice do Montador (pedido da Camilla, 27/12/2026): o primeiro filtro é o SEGMENTO (os da loja; a equipe vê todos) e, por
// último, "Para todos os segmentos". Dentro dele, só as pastas dele: Campanhas por mês, Carrosséis (por coleção) e Imagem única.
// Campanhas por mês tem os 12 meses e, em cada um, as campanhas e os carrosséis do segmento, mais o que vale para todos.
// Looks com várias peças, Outras datas e Avisos ficam em "Para todos". Peça de carrossel aprovado sai da Imagem única.
// A loja não vê a referência ao post original.
/** A subpasta do mês com o conjunto de carrosséis de cada segmento. */
const LOTE = "Carrosséis do mês";
const nomeDoMes = (m: string) => m[0].toUpperCase() + m.slice(1);
type AbrirNoMontar = (tipo: "mes" | "data", m: ModeloMes | ModeloData) => void;
function Biblioteca({ gestao, pastasLoja, equipe, kit, idMontador, portalId, loja, post, datas, abrirNoMontar }: {
  gestao: boolean; pastasLoja: string[]; equipe: boolean; kit: Identidade | null; idMontador: Identidade; portalId: string; loja: string; post: PostAberto | null;
  datas: ModeloData[]; abrirNoMontar: AbrirNoMontar;
}) {
  const [lista, setLista] = useState<Design[] | null>(null);
  const [carrosseis, setCarrosseis] = useState<Carrossel[]>([]);
  const { aprova } = useHub();
  // Primeiro nível: o segmento. Loja de um segmento só já abre nele; um post abre no segmento principal da loja.
  const [aba, setAba] = useState<string | null>(post || (!equipe && pastasLoja.length === 1) ? pastasLoja[0] ?? "feminino" : null);
  // Segundo nível: as pastas de dentro do segmento, só com o que é dele (pedido da Camilla, 27/12/2026).
  const [secao, setSecao] = useState<null | "carrosseis" | "looks" | "unica" | "outras-datas" | "campanhas" | `campanha:${string}`>(post ? "unica" : null);
  const [dataAberta, setDataAberta] = useState<string | null>(null);
  const [campanha, setCampanha] = useState<string | null>(null);
  // Os lotes de carrosséis de todos os meses.
  const [dosMeses, setDosMeses] = useState<ModeloMes[]>([]);
  // Os meses com cadeado para as lojas; null = ainda carregando (a loja não vê os meses antes disso).
  const [cadeados, setCadeados] = useState<MesesComCadeado | null>(null);
  const [mudandoMes, setMudandoMes] = useState(false);
  useEffect(() => { buscarMesesComCadeado().then(setCadeados).catch((e) => setErro((e as Error).message)); }, []);
  const [unidadeId, setUnidadeId] = useState<string | null>(null);
  const unidade = carrosseis.find((c) => c.id === unidadeId) ?? null;
  const setUnidade = (c: Carrossel | null) => setUnidadeId(c?.id ?? null);
  const [objetivo, setObjetivo] = useState("");
  const [abertoId, setAbertoId] = useState<string | null>(null);
  const aberto = lista?.find((d) => d.id === abertoId) ?? null;
  const setAberto = (d: Design | null) => { setAbertoId(d?.id ?? null); setEditado(null); };
  // Só a equipe: o que está no editor e ainda não foi salvo no modelo, e a versão (sobe a cada gravação e remonta as telas).
  const [editado, setEditado] = useState<Valores | null>(null);
  const [versao, setVersao] = useState(0);
  const [erro, setErro] = useState("");
  const [fontes, setFontes] = useState(false);
  useEffect(() => { carregarFontes().then(() => setFontes(true)); }, []);
  // Aberto de um post do Conteúdo da semana: a biblioteca já vem filtrada pelo objetivo do post.
  const [doPost, setDoPost] = useState(!!post);
  // Data = agendamento: com a data, a peça entra no Conteúdo da semana como Programado.
  const [agenda, setAgenda] = useState({ data: post?.data ?? "", hora: post?.hora ?? "", objetivo: (post?.objetivo ?? "") as ObjetivoPost | "" });
  const [feito, setFeito] = useState<{ id: string; data: string } | null>(null);
  // A legenda da imagem única aberta (o carrossel guarda a dele).
  const [legenda, setLegenda] = useState("");
  useEffect(() => {
    Promise.all([listarDesigns(!equipe), listarCarrosseis(equipe)])
      // Modelo exclusivo de outra loja não aparece (nem para a equipe vendo esta loja).
      .then(([l, c]) => { setLista(l.filter((d) => ((d.situacao ?? "aprovado") === "aprovado" || (equipe && !!campanhaDaColecao(d.colecao) && ["revisar", "devolvido"].includes(d.situacao!))) && (!d.portal_id || d.portal_id === portalId))); setCarrosseis(c.filter((x) => x.situacao === "aprovado" || (equipe && (x.situacao === "revisar" || (x.situacao === "devolvido" && !!campanhaDaColecao(x.colecao)))))); })
      .catch((e) => { setErro((e as Error).message); setLista([]); });
  }, [equipe, portalId]);
  useEffect(() => { buscarModelosDosMeses(equipe).then(setDosMeses).catch((e) => setErro((e as Error).message)); }, [equipe]);
  const chave = kit ? "kit" : "hub";
  // O modelo já com a marca da loja, pronto para o editor.
  const preparar = async (d: Design, carrossel = ""): Promise<Modelo> => {
    const m = comoModelo(d, carrossel), arquivo = `bib:${d.id}:${chave}${carrossel ? `:${carrossel}` : ""}`;
    guardarHtml(arquivo, vestirHtml(await htmlDoModelo(m), kit));
    return { ...m, arquivo };
  };
  const abrir = async (d: Design) => {
    setErro(""); setUnidade(null);
    try {
      await preparar(d);
      setAberto(d); setLegenda(legendaInicial(post?.legenda, legendaSugerida(d))); setFeito(null);
      setTimeout(() => document.getElementById("biblioteca-editor")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    } catch (e) { setErro((e as Error).message); }
  };
  const abrirUnidade = async (c: Carrossel) => {
    setErro(""); setAberto(null);
    try {
      await Promise.all(telasDoCarrossel(c, lista ?? []).map((d) => preparar(d, c.id)));
      setUnidade(c);
      setTimeout(() => document.getElementById("carrossel-editor")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    } catch (e) { setErro((e as Error).message); }
  };
  const modeloAberto = useMemo(() => (aberto ? { ...comoModelo(aberto), arquivo: `bib:${aberto.id}:${chave}` } : null), [aberto, chave]);
  if (!lista) return <div className="card mb mudo">Carregando a biblioteca de modelos…</div>;
  const usados = pecasEmCarrossel(carrosseis);
  // Campanha do mês: a equipe vê o rascunho no mesmo lugar em que a loja vai ver; o excluído fica guardado à parte.
  const daBiblioteca = lista.filter((d) => !d.categoria && d.situacao !== "devolvido");
  const deData = (d: Design) => !!dataDaColecao(d) || !!campanhaDaColecao(d.colecao);
  // Looks com várias peças: abrem direto como carrossel, então têm atalho próprio e ficam fora da Imagem única.
  const ehLook = (d: Design) => d.grupo === CARROSSEL_DE_LOOKS;
  // O que é do segmento aberto. "Para todos os segmentos" é uma pasta à parte, com o que serve para qualquer loja.
  const geral = (d: Design) => pastasDe(d)[0] === TODOS;
  const doSegmento = (d: Design) => (aba === TODOS ? geral(d) : !!aba && pastasDe(d).includes(aba));
  const looks = daBiblioteca.filter((d) => ehLook(d) && (doSegmento(d) || aba === TODOS));
  const carDesign = carrosseis.filter((c) => c.fonte === "design" && c.situacao !== "devolvido");
  const capaDe = (c: Carrossel) => telasDoCarrossel(c, lista)[0];
  // A loja vê os segmentos dela; a equipe vê todos. Por último, o que serve para qualquer segmento.
  const segmentos = equipe ? PASTAS.map((p) => p.id) : pastasLoja;
  const naPasta = (d: Design) => doSegmento(d) && !deData(d);
  const carDaPasta = carDesign.filter((c) => { const k = capaDe(c); return !!k && naPasta(k); });
  // Campanhas por mês: uma pasta só, com os 12 meses em subpastas ("Janeiro") e, dentro, uma por campanha. A de um segmento só
  // (moda masculina) aparece para quem tem esse segmento, por último; loja só de utilidades e livraria não recebe as de moda.
  const servem = daBiblioteca.filter((d) => campanhaDaColecao(d.colecao) && (equipe || (pastasDe(d)[0] === TODOS && recebeCampanhaDeModa(pastasLoja)) || pastasDe(d).some((p) => segmentos.includes(p))))
    // Dentro do segmento: as campanhas dele e as que valem para todos.
    .filter((d) => doSegmento(d) || geral(d));
  const mesAberto = secao?.startsWith("campanha:") ? secao.slice(9) : null;
  const fechado = (mes: string | null) => mesFechado(cadeados ?? {}, mes, hoje());
  const trocarCadeado = async (mes: string) => {
    const fechar = !fechado(mes);
    if (!(await confirmar(fechar ? `Pôr cadeado em ${nomeDoMes(mes)}? As lojas deixam de abrir este mês. Nada é apagado.` : `Abrir ${nomeDoMes(mes)} para as lojas? Elas passam a ver tudo o que já está liberado neste mês.`))) return;
    setErro(""); setMudandoMes(true);
    try { setCadeados(await mudarCadeadoDoMes(mes, fechar, hoje())); } catch (e) { setErro((e as Error).message); }
    setMudandoMes(false);
  };
  const doMesAberto = servem.filter((d) => campanhaDaColecao(d.colecao)!.mes === mesAberto);
  const todosNichos = (n: string) => doMesAberto.some((d) => campanhaDaColecao(d.colecao)!.pasta === n && pastasDe(d)[0] === TODOS);
  const pastasCampanha = [...new Set(doMesAberto.map((d) => campanhaDaColecao(d.colecao)!.pasta))].sort((a, b) => Number(todosNichos(a)) - Number(todosNichos(b)) || a.localeCompare(b));
  const naCampanha = (n: string) => {
    const car = carDesign.filter((c) => { const x = campanhaDaColecao(c.colecao); return x?.mes === mesAberto && x.pasta === n && !!capaDe(c); });
    // As telas feitas só para o carrossel ("Carrossel · …") não aparecem soltas.
    const artes = doMesAberto.filter((d) => campanhaDaColecao(d.colecao)!.pasta === n && tipoNaCampanha(d.nome) !== "Carrossel");
    return { car, artes };
  };
  const barra = { designs: lista, carrosseis, mudouDesigns: (ids: string[], n: Partial<Design>) => setLista((l) => (l ?? []).map((d) => (ids.includes(d.id) ? { ...d, ...n } : d))), mudouCarrossel: (c: Carrossel) => setCarrosseis((l) => l.map((x) => (x.id === c.id ? c : x))) };
  const regravou = async (d: Design) => { await preparar(d); setEditado(null); setVersao((x) => x + 1); };
  // A legenda sugerida segue a regra das barras: no que já está no ar, só quem aprova mexe.
  const podeSugerir = (situacao?: string) => equipe && (aprova || (situacao ?? "aprovado") !== "aprovado");
  const sugerirDaArte = async (x: string) => { await salvarLegendaDoModelo(aberto!.id, x); barra.mudouDesigns([aberto!.id], { legenda: x }); };
  // Escolhendo para um post, entram também as que valem para todos.
  const unicas = daBiblioteca.filter((d) => (naPasta(d) || (!!post && doPost && geral(d) && !deData(d))) && !ehLook(d) && !usados.has(d.id));
  const filtrada = unicas.filter((d) => (doPost && post ? modeloServeAoPost(post.objetivo, d.objetivo) : !objetivo || d.objetivo === objetivo));
  // Datas comemorativas: uma pasta por data (a de Natal junta Natal e Ano Novo), dentro do mês dela.
  const pastaDaData = new Map<string, { designs: Design[]; car: Carrossel[]; modelos: ModeloData[] }>();
  const pd = (n: string) => { if (!pastaDaData.has(n)) pastaDaData.set(n, { designs: [], car: [], modelos: [] }); return pastaDaData.get(n)!; };
  const daqui = (d: Design) => geral(d) || doSegmento(d);
  for (const d of lista) { const n = dataDaColecao(d); if (n && daqui(d)) pd(n).designs.push(d); }
  for (const c of carDesign) { const k = capaDe(c); const n = k && daqui(k) ? dataDaColecao(k) : null; if (n) pd(n).car.push(c); }
  for (const c of carrosseis.filter((x) => x.fonte === "data")) pd(c.colecao).car.push(c);
  for (const m of datas) pd(m.data_comemorativa).modelos.push(m);
  const nomesDatas = ordenarDatas([...pastaDaData.keys()].map((n) => (n === "Natal e Ano Novo" ? "Natal" : n))).map((n) => (n === "Natal" && pastaDaData.has("Natal e Ano Novo") ? "Natal e Ano Novo" : n));
  const unidadeData = (c: Carrossel): ModeloData | null => {
    const telas = telasDoCarrossel(c, datas);
    if (!telas.length) return null;
    return { ...telas[0], id: `car:${c.id}`, nome: c.nome, descricao: `${telas.length} telas`, referencia_url: null, slides: telas.flatMap((t) => t.slides ?? []) };
  };
  const salvarComData = async (png: Blob, valores: Record<string, string>) => {
    if (!aberto) return;
    setFeito(null);
    const objetivoDaPeca = (agenda.objetivo || postDoModelo(aberto.objetivo)) as ObjetivoPost;
    const id = await agendarPeca({
      portalId, loja, postId: post?.id ?? null, data: agenda.data, hora: agenda.hora, objetivo: post?.objetivo ?? objetivoDaPeca,
      nomeModelo: aberto.nome, modeloId: aberto.id, formato: formatoDaPeca(aberto), png, valores,
      // Story não leva legenda: a do post, se houver, fica como está.
      ...(formatoDaPeca(aberto) === "Stories" ? {} : { legenda }),
    });
    setFeito({ id, data: agenda.data });
  };
  const objetivoDaPeca = (agenda.objetivo || postDoModelo(aberto?.objetivo)) as ObjetivoPost;
  const limpar = () => { setDataAberta(null); setCampanha(null); setUnidade(null); setAberto(null); };
  // O mês junta as campanhas dele, as datas comemorativas que caem nele e o conjunto de carrosséis do mês, por segmento.
  const lotesDoMes = (mes: string) => dosMeses.filter((m) => mesDoModelo(m) === mes && pastaDe(m.segmento) === aba);
  const datasDoMes = (mes: string) => nomesDatas.filter((n) => mesDaData(n) === mes);
  // Data que não é de um mês só (ex.: "Estamos contratando") não some: ganha o atalho "Outras datas", só quando existe.
  const outrasDatas = nomesDatas.filter((n) => !mesDaData(n));
  const totalDaData = (n: string) => { const x = pastaDaData.get(n)!; return x.car.length + x.modelos.filter((m) => !x.car.some((c) => c.fonte === "data" && c.pecas.includes(m.id) && c.situacao === "aprovado")).length + x.designs.filter((d) => !usados.has(d.id)).length; };
  const pastasDoMes = (mes: string) => new Set(servem.filter((d) => campanhaDaColecao(d.colecao)!.mes === mes).map((d) => campanhaDaColecao(d.colecao)!.pasta)).size + datasDoMes(mes).length + (lotesDoMes(mes).length ? 1 : 0);
  const emCampanhas = secao === "campanhas" || !!mesAberto;
  const irPara = (n: string) => { setAba(aba === n ? null : n); setSecao(null); limpar(); };
  const abrirSecao = (x: typeof secao) => { setSecao(secao === x ? null : x); limpar(); };
  const rascunho = (c: Carrossel) => c.situacao !== "aprovado" ? <span className="selo espera">Para revisar · só a equipe vê</span> : null;
  const CapaCarrossel = ({ c }: { c: Carrossel }) => {
    const k = capaDe(c);
    return (
      <button type="button" className={`capa-modelo${unidade?.id === c.id ? " aberta" : ""}`} onClick={() => abrirUnidade(c)} aria-label={`Abrir o carrossel ${c.nome}`} data-carrossel-capa={c.id}>
        {k && <QuandoVisivel altura={Math.round((180 * k.altura) / k.largura)}><PreviaModelo modelo={comoModelo(k, c.id)} marca={kit} largura={180} valores={c.textos?.[k.id]} /></QuandoVisivel>}
        <span className="capa-nome">{c.nome}</span>
        <span className="capa-obj">Carrossel · {c.pecas.length} telas</span>
        {rascunho(c)}
      </button>
    );
  };
  // A pasta de uma data (capa) e o que tem dentro dela.
  const CapaData = ({ n, abrirData }: { n: string; abrirData: () => void }) => {
    const x = pastaDaData.get(n)!, c = x.car.find((y) => y.fonte === "design"), k = c ? capaDe(c) : x.designs[0], total = totalDaData(n);
    return (
      <button type="button" className="capa-modelo" onClick={abrirData} aria-label={`Abrir a pasta ${n}`}>
        {k ? <QuandoVisivel altura={Math.round((180 * k.altura) / k.largura)}><PreviaModelo modelo={comoModelo(k, c?.id)} marca={kit} largura={180} valores={c?.textos?.[k.id]} /></QuandoVisivel>
          : x.modelos[0] ? <span style={{ display: "block", width: 180 }}><PreviaData m={{ ...x.modelos[0], slides: (x.modelos[0].slides ?? []).slice(0, 1) }} id={idMontador} fontes={fontes} tick={0} /></span>
          : <span className="quadrado-vazio" style={{ width: 180, height: 225 }}><Icone nome="folder" /></span>}
        <span className="capa-nome">{n}</span><span className="capa-obj">{total} {total === 1 ? "modelo" : "modelos"}</span>
      </button>
    );
  };
  const dentroDaData = (nome: string) => {
    const x = pastaDaData.get(nome) ?? { designs: [], car: [], modelos: [] };
    const naData = new Set(x.car.filter((c) => c.fonte === "data" && c.situacao === "aprovado").flatMap((c) => c.pecas));
    return (
      <>
        {x.car.length > 0 && <><div className="secao">Carrosséis</div><div className="capas">
          {x.car.map((c) => c.fonte === "design" ? <CapaCarrossel key={c.id} c={c} /> : (() => { const u = unidadeData(c); return u ? (
            <div key={c.id} className="card" style={{ maxWidth: 260 }} data-carrossel-capa={c.id}>
              <b>{c.nome}</b> <small className="mudo">· {c.pecas.length} telas</small> {rascunho(c)}
              <PreviaData m={u} id={idMontador} fontes={fontes} tick={0} />
              <button type="button" className="btn p peq" onClick={() => abrirNoMontar("data", u)}>Abrir o carrossel</button>
            </div>
          ) : null; })())}
        </div></>}
        {(x.modelos.some((m) => !naData.has(m.id)) || x.designs.some((d) => !usados.has(d.id))) && <><div className="secao">Imagem única</div><div className="capas">
          {x.modelos.filter((m) => !naData.has(m.id)).map((m) => (
            <div key={m.id} className="card" style={{ maxWidth: 200 }}>
              <b style={{ fontSize: "var(--fs-apoio)" }}>{m.nome}</b>
              <PreviaData m={m} id={idMontador} fontes={fontes} tick={0} />
              <button type="button" className="btn s peq" onClick={() => abrirNoMontar("data", m)}>Abrir</button>
            </div>
          ))}
          {x.designs.filter((d) => !usados.has(d.id)).map((d) => (
            <button key={d.id} type="button" className={`capa-modelo${aberto?.id === d.id ? " aberta" : ""}`} onClick={() => abrir(d)} aria-label={`Abrir o modelo ${d.nome}`}>
              <QuandoVisivel altura={Math.round((180 * d.altura) / d.largura)}><PreviaModelo modelo={comoModelo(d)} marca={kit} largura={180} /></QuandoVisivel>
              <span className="capa-nome">{d.nome}</span>
            </button>
          ))}
        </div></>}
      </>
    );
  };
  const CartaoDoMes = ({ m }: { m: ModeloMes }) => (
    <div className="card" style={{ maxWidth: 260 }}>
      <small style={{ color: "var(--accent)", fontWeight: 700, letterSpacing: ".06em" }}>{(m.slides ?? []).length} TELAS</small>
      <b style={{ display: "block" }}>{m.nome}</b>
      {mesAberto && !m.liberado && <span className="selo espera">Rascunho · só a equipe vê</span>}
      <PreviaData m={m as unknown as ModeloData} id={idMontador} fontes={fontes} tick={0} />
      <button type="button" className="btn p peq" onClick={() => abrirNoMontar("mes", m)}>Abrir o carrossel</button>
    </div>
  );
  // Funções, e não componentes: assim as miniaturas não recarregam a cada toque na tela.
  const capaUnica = (d: Design, linha: string) => (
    <button key={d.id} type="button" className={`capa-modelo${aberto?.id === d.id ? " aberta" : ""}`} onClick={() => abrir(d)} aria-label={`Abrir o modelo ${d.nome}`}>
      <QuandoVisivel altura={Math.round((180 * d.altura) / d.largura)}><PreviaModelo modelo={comoModelo(d)} marca={kit} largura={180} /></QuandoVisivel>
      <span className="capa-nome">{d.nome}</span><span className="capa-obj">{linha}{!d.liberado ? " · rascunho" : ""}</span>
    </button>
  );
  const pastasDentro: { id: NonNullable<typeof secao>; nome: string; tem: number | null }[] = !aba ? [] : [
    { id: "campanhas" as const, nome: "Campanhas por mês", tem: null },
    { id: "carrosseis" as const, nome: "Carrosséis", tem: carDaPasta.length },
    { id: "unica" as const, nome: "Imagem única", tem: unicas.length },
    { id: "looks" as const, nome: "Looks com várias peças", tem: looks.length },
    { id: "outras-datas" as const, nome: "Outras datas", tem: aba === TODOS ? outrasDatas.length : 0 },
  ].filter((x) => x.tem !== 0);
  const ativaDentro = (id: string) => (id === "campanhas" ? emCampanhas : secao === id);
  return (
    <section className="card mb biblioteca" data-indice-montador>
      <div><h2 style={{ margin: 0 }}>Biblioteca de modelos</h2>
        <p className="mudo" style={{ margin: "4px 0 0" }}>Escolha o segmento. Dentro dele estão só as pastas dele, com a sua marca.</p></div>
      <div className="pastas mt" role="tablist" aria-label="Segmentos">
        {[...segmentos, TODOS].map((p) => <button key={p} type="button" role="tab" aria-selected={aba === p} className={`pasta${aba === p ? " ativa" : ""}`} onClick={() => irPara(p)} data-segmento-aba={p}><Icone nome="folder" /> {nomePasta(p)}</button>)}
      </div>
      {aba && <div data-dentro={aba}>
        <div className="secao">Dentro de {nomePasta(aba)}</div>
        <div className="pastas" role="tablist" aria-label={`Pastas de ${nomePasta(aba)}`}>
          {pastasDentro.map((x) => <button key={x.id} type="button" role="tab" aria-selected={ativaDentro(x.id)} className={`pasta${ativaDentro(x.id) ? " ativa" : ""}`} onClick={() => abrirSecao(x.id)} data-secao={x.id}><Icone nome="folder" /> {x.nome}{x.tem ? ` · ${x.tem}` : ""}</button>)}
          {aba === TODOS && <Link className="pasta" href="/conteudo/avisos"><Icone nome="folder" /> Avisos da loja</Link>}
        </div>
      </div>}
      {erro && <div className="aviso mt">{erro}</div>}

      {!aba || !secao ? (
        <p className="mudo mt" data-indice-fechado>{aba ? "Escolha uma pasta acima." : "Escolha o segmento acima para ver as pastas dele."}</p>
      ) : secao === "campanhas" ? (
        <div className="mt" data-meses>
          {!cadeados ? <p className="mudo">Carregando os meses…</p> : <CartoesDosMeses equipe={equipe} atual={MESES_DO_ANO[Number(hoje().slice(5, 7)) - 1]} meses={MESES_DO_ANO.map((m) => ({ mes: m, nome: nomeDoMes(m), pastas: pastasDoMes(m), fechado: fechado(m) }))} abrir={(m) => abrirSecao(`campanha:${m}`)} />}
        </div>
      ) : mesAberto ? (
        <div className="mt" data-campanhas={mesAberto}>
          {!campanha ? (<>
            <div className="linha entre mb" style={{ gap: 8 }}><b>{nomeDoMes(mesAberto)}</b><button type="button" className="btn s peq" onClick={() => abrirSecao("campanhas")}>← Todos os meses</button></div>
            {equipe && cadeados && (
              <div className="aviso mb linha entre" style={{ gap: 8 }} data-cadeado-do-mes>
                <span>{fechado(mesAberto) ? `${nomeDoMes(mesAberto)} está com cadeado para as lojas. Só a equipe entra.` : `${nomeDoMes(mesAberto)} está aberto para as lojas.`}</span>
                {aprova && <button type="button" className="btn s peq" disabled={mudandoMes} onClick={() => trocarCadeado(mesAberto)}>{fechado(mesAberto) ? "Abrir para as lojas" : "Pôr cadeado"}</button>}
              </div>
            )}
            {pastasDoMes(mesAberto) === 0 && <p className="mudo" data-mes-vazio>Os modelos de {mesAberto} entram aqui assim que ficarem prontos.</p>}
            <div className="capas">
              {pastasCampanha.map((n) => { const x = naCampanha(n); const k = x.car[0] ? capaDe(x.car[0]) : x.artes[0]; const total = x.car.length + x.artes.length; return (
                <button key={n} type="button" className="capa-modelo" onClick={() => setCampanha(n)} aria-label={`Abrir a pasta ${n}`}>
                  {k && <QuandoVisivel altura={Math.round((180 * k.altura) / k.largura)}><PreviaModelo modelo={comoModelo(k, x.car[0]?.id)} marca={kit} largura={180} valores={x.car[0]?.textos?.[k.id]} /></QuandoVisivel>}
                  <span className="capa-nome">{n}</span><span className="capa-obj">{total} {total === 1 ? "modelo" : "modelos"}{aba !== TODOS && todosNichos(n) ? " · para todos os segmentos" : ""}</span>
                </button>
              ); })}
              {datasDoMes(mesAberto).map((n) => <CapaData key={n} n={n} abrirData={() => setCampanha(n)} />)}
              {lotesDoMes(mesAberto).length > 0 && (
                <button type="button" className="capa-modelo" onClick={() => setCampanha(LOTE)} aria-label={`Abrir a pasta ${LOTE}`}>
                  <span className="quadrado-vazio" style={{ width: 180, height: 225 }}><Icone nome="folder" /></span>
                  <span className="capa-nome">{LOTE}</span><span className="capa-obj">{lotesDoMes(mesAberto).length} {lotesDoMes(mesAberto).length === 1 ? "modelo" : "modelos"}</span>
                </button>
              )}
            </div>
          </>) : campanha === LOTE || datasDoMes(mesAberto).includes(campanha) ? (<>
            <div className="linha entre" style={{ gap: 8 }}><b>{campanha}</b><button type="button" className="btn s peq" onClick={limpar}>← {nomeDoMes(mesAberto)}</button></div>
            {campanha !== LOTE ? dentroDaData(campanha) : [...new Set(lotesDoMes(mesAberto).map((m) => m.segmento))].map((seg) => (
              <div key={seg}><div className="secao">{seg[0].toUpperCase() + seg.slice(1)}</div>
                <div className="capas">{lotesDoMes(mesAberto).filter((m) => m.segmento === seg).map((m) => <CartaoDoMes key={m.id} m={m} />)}</div></div>
            ))}
          </>) : (() => {
            const x = naCampanha(campanha);
            return (
              <>
                <div className="linha entre" style={{ gap: 8 }}><b>{campanha}</b><button type="button" className="btn s peq" onClick={limpar}>← {nomeDoMes(mesAberto)}</button></div>
                {equipe && <BarraDaCampanha key={campanha} {...barra} nome={campanha} colecao={doMesAberto.find((d) => campanhaDaColecao(d.colecao)!.pasta === campanha)?.colecao ?? ""} />}
                {x.car.length > 0 && <><div className="secao">Carrosséis</div><div className="capas">{x.car.map((c) => <CapaCarrossel key={c.id} c={c} />)}</div></>}
                {TIPOS_DA_CAMPANHA.map((t) => { const l = x.artes.filter((d) => tipoNaCampanha(d.nome) === t.inicio); return l.length > 0 && (
                  <div key={t.inicio} data-tipo={t.nome}>
                    <div className="secao">{t.nome}</div>
                    <div className="capas">
                      {l.map((d) => (
                        <button key={d.id} type="button" className={`capa-modelo${aberto?.id === d.id ? " aberta" : ""}`} onClick={() => abrir(d)} aria-label={`Abrir o modelo ${d.nome}`}>
                          <QuandoVisivel altura={Math.round((180 * d.altura) / d.largura)}><PreviaModelo modelo={comoModelo(d)} marca={kit} largura={180} /></QuandoVisivel>
                          <span className="capa-nome">{d.nome.split(" · ").slice(1).join(" · ") || d.nome}</span>
                          {equipe && !d.liberado && <span className="selo espera">Rascunho · só a equipe vê</span>}
                        </button>
                      ))}
                    </div>
                  </div>
                ); })}
              </>
            );
          })()}
        </div>
      ) : secao === "outras-datas" ? (
        <div className="mt" data-datas>
          {!dataAberta ? (
            <div className="capas">{outrasDatas.map((n) => <CapaData key={n} n={n} abrirData={() => setDataAberta(n)} />)}</div>
          ) : (() => {
            return <>
                <div className="linha entre" style={{ gap: 8 }}><b>{dataAberta}</b><button type="button" className="btn s peq" onClick={() => setDataAberta(null)}>← Todas as datas</button></div>
                {dentroDaData(dataAberta)}
              </>;
          })()}
        </div>
      ) : (
        <div className="mt" data-segmento={aba}>
          {secao === "carrosseis" && [...new Set(carDaPasta.map((c) => c.colecao))].map((n) => (
            <div key={n} data-colecao={n}><div className="secao">{n}</div>
              <div className="capas">{carDaPasta.filter((c) => c.colecao === n).map((c) => <Fragment key={c.id}>{CapaCarrossel({ c })}</Fragment>)}</div></div>
          ))}
          {secao === "looks" && <>
            <p className="mudo" style={{ margin: "0 0 10px" }}>Várias peças na mesma imagem, sempre em carrossel. Escolha o modelo do primeiro slide.</p>
            <div className="capas">{looks.map((d) => capaUnica(d, "Carrossel"))}</div>
          </>}
          {secao === "unica" && <>
            {post && <div className="chips">
              <button type="button" className={`chip${doPost ? " escolhido" : ""}`} onClick={() => setDoPost(!doPost)}>
                Do post: {post.objetivo} ({MODELOS_DO_POST[post.objetivo].map(nomeObjetivo).join(" e ")})
              </button>
            </div>}
            {!(doPost && post) && <div className="chips mt">
              <button type="button" className={`chip${!objetivo ? " escolhido" : ""}`} onClick={() => setObjetivo("")}>Todos os objetivos · {unicas.length}</button>
              {OBJETIVOS.map((o) => { const n = unicas.filter((d) => d.objetivo === o.id).length; return n ? <button key={o.id} type="button" title={o.ajuda} className={`chip${objetivo === o.id ? " escolhido" : ""}`} onClick={() => setObjetivo(o.id)}>{o.nome} · {n}</button> : null; })}
            </div>}
            {!filtrada.length ? <p className="mudo mt">Ainda não há modelos de imagem única {objetivo ? `para "${nomeObjetivo(objetivo)}" ` : ""}em {nomePasta(aba)}. A equipe sobe modelos novos todo mês.</p>
              : <div className="capas mt">{filtrada.map((d) => capaUnica(d, nomeObjetivo(d.objetivo)))}</div>}
          </>}
        </div>
      )}
      {unidade && (
        <CarrosselUnidade salvarLegenda={podeSugerir(unidade.situacao) ? async (x) => barra.mudouCarrossel(await salvarLegendaDoCarrossel(unidade.id, x)) : undefined} semData={gestao} key={`${unidade.id}:${chave}`} versao={versao} barra={equipe ? (d, i, mudadas, mostrar, limpar) => <BarraDoCarrossel {...barra} c={unidade} tela={d} indice={i} mudadas={mudadas} html={(x) => preparar(x, unidade.id).then(htmlDoModelo)} regravou={async (l) => { for (const x of l) await preparar(x, unidade.id); limpar(l.map((x) => x.id)); setVersao((x) => x + 1); }} mostrar={mostrar} saiu={() => setUnidade(null)} /> : undefined} c={unidade} telas={telasDoCarrossel(unidade, lista)} chave={chave} portalId={portalId} loja={loja} post={post} fechar={() => setUnidade(null)} />
      )}
      {aberto && (
        <div id="biblioteca-editor" className="mt">
          <div className="secao">{aberto.nome}</div>
          {aberto.grupo === CARROSSEL_DE_LOOKS ? (
            <CarrosselDeLooks salvarLegenda={podeSugerir(aberto.situacao) ? sugerirDaArte : undefined} semData={gestao} key={`${aberto.id}:${chave}`} inicial={aberto} opcoes={looks} preparar={preparar} portalId={portalId} loja={loja} post={post} aoFechar={() => setAberto(null)} />
          ) : <>
          {!gestao && <div className="card mb agenda-peca" style={{ padding: 12 }}>
            <b>Quando vai postar?</b>
            <p className="mudo" style={{ fontSize: "var(--fs-apoio)", margin: "2px 0 8px" }}>Com a data, a peça entra no Conteúdo da semana já como <b>Programado</b>. Sem data, ela fica pronta para baixar e não entra na semana.</p>
            <div className="linha" style={{ gap: 8, flexWrap: "wrap", alignItems: "end" }}>
              <label className="campo-mini">Data da postagem<input type="date" value={agenda.data} onChange={(e) => setAgenda({ ...agenda, data: e.target.value })} /></label>
              <label className="campo-mini">Horário (se quiser)<input type="time" value={agenda.hora} onChange={(e) => setAgenda({ ...agenda, hora: e.target.value })} /></label>
              {!post && (
                <label className="campo-mini">Objetivo do post
                  <select value={objetivoDaPeca} onChange={(e) => setAgenda({ ...agenda, objetivo: e.target.value as ObjetivoPost })}>
                    {OBJETIVOS_POST.map((o) => <option key={o} value={o}>{o}</option>)}
                  </select>
                </label>
              )}
            </div>
            {feito && (
              <div className="aviso ok mt linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
                <span>Programado para {diaCurto(feito.data)}: a peça já está no Conteúdo da semana.</span>
                <span className="linha" style={{ gap: 6 }}>
                  <Link className="btn p peq" href={`/conteudo/post?id=${feito.id}`}>Pronto para postar</Link>
                  <Link className="btn s peq" href="/conteudo/semana">Ver a semana</Link>
                </span>
              </div>
            )}
          </div>}
          {formatoDaPeca(aberto) !== "Stories" && <div className="card mb" style={{ padding: 12 }}><LegendaDoPost valor={legenda} mudar={setLegenda} sugestao={legendaSugerida(aberto)} semData={gestao} salvarSugestao={podeSugerir(aberto.situacao) ? sugerirDaArte : undefined} noAr={aberto.situacao === "aprovado"} /></div>}
          {equipe && <BarraDaArte key={aberto.id} {...barra} d={aberto} valores={editado} html={() => preparar(aberto).then(htmlDoModelo)} regravou={regravou} saiu={() => setAberto(null)} />}
          <ModeloEditor key={`${aberto.id}:${chave}:${versao}`} equipe={equipe} aoMudar={equipe ? setEditado : undefined} modelo={modeloAberto!} aoSalvar={gestao ? undefined : salvarComData} rotuloSalvar="Salvar com data" baixarTambem aoFechar={() => setAberto(null)} />
          </>}
        </div>
      )}
    </section>
  );
}

/** Painel lateral "Minha marca": a Marca da loja (fonte única) sem sair do Montador. Salvar vale para o Hub inteiro. */
function PainelMarca({ portalId, loja, fechar, salvou }: { portalId: string; loja: string; fechar: () => void; salvou: () => void }) {
  return (
    <div className="painel-marca-fundo" onClick={fechar}>
      <aside className="painel-marca" role="dialog" aria-label="Minha marca" onClick={(e) => e.stopPropagation()}>
        <div className="linha entre mb" style={{ gap: 8 }}>
          <h2 style={{ margin: 0 }}>Minha marca</h2>
          <button type="button" className="btn s peq" onClick={fechar}>Fechar</button>
        </div>
        <p className="mudo" style={{ marginTop: 0 }}>O kit completo da sua marca: logos e símbolos, paleta, fontes, manual, fotos e outros arquivos. É o único lugar da marca no Hub: o que você muda aqui vale para a entrada, o Montador, as campanhas e as peças.</p>
        <MinhaMarca portalId={portalId} loja={loja} compacto aoSalvar={salvou} />
      </aside>
    </div>
  );
}

/** Cabeçalho do Montador de conteúdo: a Marca da loja (fonte única, loja_marca_kit) à vista e a porta de edição. */
function CabecalhoMarca({ kit, abrir, lado }: { lado?: React.ReactNode; kit: Identidade | null; abrir?: () => void }) {
  const cores = Object.values(kit?.cores ?? {}).filter((c): c is string => !!c);
  return (
    <div className="card mb linha entre cabecalho-marca" style={{ gap: 10, flexWrap: "wrap", padding: "10px 14px" }}>
      <div className="linha" style={{ gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        {kit?.logo_img
          ? <img src={kit.logo_img} alt="Logo da loja" style={{ height: 34, maxWidth: 110, objectFit: "contain" }} />
          : <span className="mudo" style={{ fontSize: "var(--fs-apoio)" }}>Sem logo</span>}
        <span className="linha" style={{ gap: 4 }} aria-label="Cores da marca">
          {cores.length ? cores.map((c) => <span key={c} title={c} style={{ width: 18, height: 18, borderRadius: 99, background: c, border: "1px solid var(--borda)" }} />) : <span className="mudo" style={{ fontSize: "var(--fs-apoio)" }}>Sem cores</span>}
        </span>
        <span className="mudo" style={{ fontSize: "var(--fs-apoio)" }}>Minha marca: os modelos abrem com a logo, as cores e a letra dela.</span>
      </div>
      {lado}
      {abrir && <button type="button" className="btn s peq" onClick={abrir}><Icone nome="spark" /> Editar minha marca</button>}
    </div>
  );
}

/** De quem é a marca da tela. */
type PortalDaTela = Pick<Portal, "id" | "loja" | "segmento" | "segmentos" | "segmento_capa">;

/** A loja no Conteúdo (e a equipe dentro do portal dela). */
export function MontadorDaLoja() {
  const { portal, pers, equipe } = usePortal();
  const [loja] = useLojaFoco();
  const doCadastro = (pers.get(1)?.respostas?.segmento as string | undefined) ?? null;
  return <TelaDoMontador portal={portal} loja={loja} equipe={equipe} doCadastro={doCadastro} postId={useSearchParams().get("post")} />;
}

/** A tela do Montador, uma só para a loja e para a equipe. Em "gestao" (menu da equipe) não há loja dona: sem data nem
 *  edição da marca; sem loja escolhida (id vazio), as peças abrem com a marca de exemplo. */
export function TelaDoMontador({ portal, loja, equipe, doCadastro, postId, gestao = false, escolherMarca }: { escolherMarca?: React.ReactNode; portal: PortalDaTela; loja: string; equipe: boolean; doCadastro: string | null; postId: string | null; gestao?: boolean }) {
  const [nicho, setNicho] = useState<string | null>(null);
  // Nicho escolhido na tela vale; sem escolha, os segmentos da loja (multimarca: todos eles, o principal primeiro).
  const pastasLoja = pastasDaLoja(segmentosDaLoja(portal as Portal), [doCadastro, portal.segmento], !!portal.segmento_capa);
  const segmento = nicho;
  const [painel, setPainel] = useState(false);
  const [abrirMontar, setAbrirMontar] = useState<{ tipo: "mes" | "data"; m: ModeloMes | ModeloData; vez: number } | null>(null);
  const abrirNoMontar = (tipo: "mes" | "data", m: ModeloMes | ModeloData) => setAbrirMontar((x) => ({ tipo, m, vez: (x?.vez ?? 0) + 1 }));
  const { dados, recarregar } = useDados(async () => {
    const [mont, modelos, nichos, datas, kit] = await Promise.all([portal.id ? buscarMontador(portal.id, equipe) : null, buscarModelos(segmento, equipe, pastasLoja), listarNichos(equipe), buscarDatas(segmento, equipe, pastasLoja), portal.id ? buscarKit(portal.id) : null]);
    const post = postId ? await postDoMontador(postId) : null;
    if (gestao && !kit?.identidade) return { mont: { id: "", portal_id: "", colecao: "Kit da marca", liberado: true, identidade: MARCA_EXEMPLO } as Montador, modelos, nichos, datas, kit: { identidade: MARCA_EXEMPLO }, post };
    return { mont, modelos, nichos, datas, kit, post };
  }, [portal.id, equipe, segmento, postId, loja, pastasLoja.join(",")]);
  if (!dados) return <Carregando />;
  const { mont, modelos, nichos, datas, kit, post } = dados;
  const ehKit = !mont || mont.colecao === "Kit da marca";
  const escolherNicho = ehKit && nichos.length > 1 && (
    <div className="card mb">
      <b>Escolha o seu nicho</b>
      <p className="mudo" style={{ margin: "4px 0 10px" }}>Os carrosséis prontos mudam conforme o nicho. Escolha o que tem mais a ver com a sua loja.</p>
      <div className="chips">{nichos.map((n) => <button key={n} type="button" className={`chip${(segmento ?? modelos[0]?.segmento ?? "") === n ? " escolhido" : ""}`} onClick={() => setNicho(n)}>{n}</button>)}</div>
    </div>
  );

  return (
    <>
      <Titulo titulo={mont && mont.colecao !== "Kit da marca" ? `Montador de conteúdo · ${mont.colecao}` : "Montador de conteúdo"}
        sub={mont && mont.colecao !== "Kit da marca" ? "Suba a foto que você fez com IA e baixe a imagem pronta, com as letras e as cores da sua campanha." : "Escolha um carrossel pronto, suba as suas fotos e baixe as imagens com as cores e a logo da sua loja."} />
      <CabecalhoMarca kit={kit?.identidade ?? null} abrir={gestao ? undefined : () => setPainel(true)} lado={escolherMarca} />
      {gestao && <MontadorIA portalId={portal.id} />}
      {postId && !post && <div className="aviso mb">Não encontrei o post que abriu o Montador. Monte a peça e coloque a data: ela entra no Conteúdo da semana.</div>}
      {post && (
        <div className="aviso ok mb linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
          <span>Montando o post de <b>{diaCurto(post.data)}</b> · {post.objetivo}{post.gancho || post.tema ? ` · ${post.gancho || post.tema}` : ""}</span>
          <Link className="btn s peq" href={`/conteudo/post?id=${post.id}`}>Voltar ao post</Link>
        </div>
      )}
      {!gestao && <ModelosDaCampanha portalId={portal.id} equipe={equipe} />}
      {painel && <PainelMarca portalId={portal.id} loja={portal.loja} fechar={() => setPainel(false)} salvou={() => { recarregar(); }} />}
      {ehKit && !mont ? (
        <div className="card card-borda mb" style={{ ["--c" as string]: "var(--red)" }}>
          <h2 style={{ marginTop: 0 }}>Primeiro passo: a sua marca</h2>
          <p className="mudo" style={{ marginTop: 0 }}>Suba a logo e escolha as cores e a letra. Todo modelo do Montador já abre vestido com a sua marca. Leva poucos minutos e fica salvo na página Marca.</p>
          <MinhaMarca portalId={portal.id} loja={portal.loja} compacto aoSalvar={() => recarregar()} />
        </div>      ) : ehKit ? (
        <>
          <Biblioteca gestao={gestao} pastasLoja={pastasLoja} equipe={equipe} kit={kit?.identidade ?? null} idMontador={mont!.identidade} portalId={portal.id} loja={loja} post={post} datas={datas} abrirNoMontar={abrirNoMontar} />
          <Montar key={segmento ?? ""} portalId={portal.id} equipe={equipe || gestao} id={mont!.identidade} modelos={modelos} datas={datas} abrir={abrirMontar} semListas />
        </>
      ) : (
        <>
          {equipe && !mont.liberado && <div className="aviso mb">Rascunho: a loja ainda não vê o montador. Libere quando revisar.</div>}
          <Biblioteca gestao={gestao} pastasLoja={pastasLoja} equipe={equipe} kit={kit?.identidade ?? null} idMontador={mont.identidade} portalId={portal.id} loja={loja} post={post} datas={datas} abrirNoMontar={abrirNoMontar} />
          <Montar portalId={portal.id} equipe={equipe || gestao} id={mont.identidade} modelos={modelos} datas={datas} abrir={abrirMontar} semListas />
        </>
      )}
    </>
  );
}
