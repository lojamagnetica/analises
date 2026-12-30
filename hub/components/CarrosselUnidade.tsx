"use client";

// Um carrossel da biblioteca aberto como unidade: a tela única (TelaDoCarrossel) com as artes de modelos_design.
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { confirmar } from "@/components/Confirmar";
import { LegendaDoPost } from "@/components/LegendaDoPost";
import { ModeloEditor } from "@/components/ModeloEditor";
import { baixarImagens, TelaDoCarrossel, type SlideDaTela } from "@/components/TelaDoCarrossel";
import type { Carrossel } from "@/lib/carrosseis";
import { comDiferenca, diferenca, repeteACapa, type EstadoDaFoto, type LugarDeFoto } from "@/lib/carrossel-lote";
import { soltarPeca } from "@/lib/foto-peca";
import type { Objetivo } from "@/lib/instagram";
import { legendaInicial, legendaSugerida } from "@/lib/legenda-modelo";
import { useMarcaParaPecas } from "@/lib/marca-pecas";
import { aplicar, chaveAjuste, coresTrocadas, fotosDoHtml, gerarImagem, htmlDoModelo, lerFoto, lugaresDePeca, montarNoFrame, SEM, trocarCores, valoresPadrao, VAZIA, type Modelo, type Valores } from "@/lib/modelos";
import { comoModelo, type Design } from "@/lib/modelos-design";
import { agendarPeca } from "@/lib/montador-post";
import { diaCurto, postDoModelo } from "@/lib/montador-post-calculo";
import { apagarRascunho, lerRascunho, useRascunho } from "@/lib/rascunho-carrossel";

/** Um slide ao vivo: a cada letra ou foto, só aplica os valores, sem remontar. */
export function SlideVivo({ modelo, html, v, marca }: { modelo: Modelo; html: string; v: Valores; marca: unknown }) {
  const caixa = useRef<HTMLDivElement>(null), frame = useRef<HTMLIFrameElement>(null);
  const [escala, setEscala] = useState(0.2);
  const montado = useRef(false), agora = useRef(v); agora.current = v;
  useEffect(() => {
    const el = caixa.current; if (!el) return;
    const ro = new ResizeObserver(() => setEscala(el.clientWidth / modelo.largura));
    ro.observe(el); return () => ro.disconnect();
  }, [modelo.largura]);
  useEffect(() => {
    if (!html || !frame.current) return;
    let vivo = true; montado.current = false;
    montarNoFrame(frame.current, trocarCores(html, coresTrocadas(html, agora.current)), modelo, agora.current).then((d) => { if (vivo) { montado.current = true; aplicar(d, modelo, agora.current); } });
    return () => { vivo = false; };
  }, [html, modelo, v.__cores]);
  useEffect(() => { const d = frame.current?.contentDocument; if (montado.current && d) aplicar(d, modelo, v); }, [v, modelo, marca]);
  return (
    <div ref={caixa} style={{ width: "100%", aspectRatio: `${modelo.largura} / ${modelo.altura}`, overflow: "hidden", background: "var(--soft)" }}>
      <iframe ref={frame} tabIndex={-1} title={`Prévia: ${modelo.nome}`} style={{ width: modelo.largura, height: modelo.altura, border: 0, transform: `scale(${escala})`, transformOrigin: "0 0", pointerEvents: "none" }} />
    </div>
  );
}

export type TelaMudada = { tela: Design; indice: number; valores: Valores };
type Dif = Record<string, Record<string, string | null>>;
/** No rascunho, a legenda mora ao lado das telas. */
const LEGENDA = "__legenda";

export function CarrosselUnidade({ c, telas, chave, portalId, loja, post, fechar, versao, barra, semData, salvarLegenda }: {
  semData: boolean; versao: number; c: Carrossel; telas: Design[]; chave: string; portalId: string; loja: string;
  /** Só a equipe: a barra de salvar e aprovar recebe as telas mudadas; `limpar` tira as que já foram gravadas. */
  barra?: (tela: Design, indice: number, mudadas: TelaMudada[], mostrar: (i: number) => void, limpar: (ids: string[]) => void) => React.ReactNode;
  /** Só a equipe: guarda a legenda sugerida do carrossel. */
  salvarLegenda?: (t: string) => Promise<void>;
  post: { id: string; data: string; hora: string | null; objetivo: Objetivo; legenda?: string | null } | null; fechar: () => void;
}) {
  const marca = useMarcaParaPecas();
  const [atual, setAtual] = useState(0);
  const [aberto, setAberto] = useState(false);
  const [valores, setValores] = useState<Record<string, Valores>>({});
  // Sobe quando o texto ou a foto muda fora do editor aberto: ele lê de novo.
  const [sinc, setSinc] = useState(0);
  const [htmls, setHtmls] = useState<Record<string, string>>({});
  const [agenda, setAgenda] = useState({ data: post?.data ?? "", hora: post?.hora ?? "" });
  const sugestao = legendaSugerida({ legenda: c.legenda, objetivo: telas[0]?.objetivo }), inicial = legendaInicial(post?.legenda, sugestao);
  // null = a loja não mexeu: vale a legenda com que o carrossel abriu.
  const [escrita, setEscrita] = useState<string | null>(null);
  const legenda = escrita ?? inicial;
  const [msg, setMsg] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [feito, setFeito] = useState<{ id: string; data: string } | null>(null);
  const [lido, setLido] = useState(false);
  const [retomado, setRetomado] = useState<number | null>(null);

  const ids = telas.map((t) => t.id).join();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const modelos = useMemo(() => Object.fromEntries(telas.map((d) => [d.id, { ...comoModelo(d, c.id), arquivo: `bib:${d.id}:${chave}:${c.id}` }])) as Record<string, Modelo>, [ids, c.id, chave, versao]);
  const bases = useMemo(() => Object.fromEntries(telas.map((d) => [d.id, { ...valoresPadrao(modelos[d.id]), ...(c.textos?.[d.id] ?? {}) }])) as Record<string, Valores>, [modelos, c.textos]); // eslint-disable-line react-hooks/exhaustive-deps
  const de = useCallback((id: string) => valores[id] ?? bases[id], [valores, bases]);
  const mudar = (id: string, fn: (v: Valores) => Valores) => { setValores((x) => ({ ...x, [id]: fn(x[id] ?? bases[id]) })); setSinc((n) => n + 1); };
  useEffect(() => {
    let vivo = true;
    Promise.all(telas.map(async (d) => [d.id, await htmlDoModelo(modelos[d.id])] as const)).then((l) => { if (vivo) setHtmls(Object.fromEntries(l)); }).catch((e) => { if (vivo) setMsg((e as Error).message); });
    return () => { vivo = false; };
  }, [modelos]); // eslint-disable-line react-hooks/exhaustive-deps

  // Rascunho deste aparelho: só o que mudou em cima do modelo.
  const chaveRascunho = `${portalId || "equipe"}:${c.id}`;
  const difs = useMemo(() => {
    const d: Dif = {};
    for (const [id, v] of Object.entries(valores)) { if (!bases[id]) continue; const x = diferenca(bases[id], v); if (Object.keys(x).length) d[id] = x; }
    if (escrita !== null && escrita !== inicial) d[LEGENDA] = { texto: escrita };
    return Object.keys(d).length ? d : null;
  }, [valores, bases, escrita, inicial]);
  useEffect(() => {
    lerRascunho<Dif>(chaveRascunho).then((g) => {
      if (!g) return;
      const l = Object.entries(g.dados).filter(([id]) => bases[id]);
      // Post que já tem legenda própria manda na do rascunho (que pode ser de outro dia).
      const texto = post?.legenda?.trim() ? null : g.dados[LEGENDA]?.texto;
      if (typeof texto === "string") setEscrita(texto);
      if (l.length || typeof texto === "string") { setValores(Object.fromEntries(l.map(([id, d]) => [id, comDiferenca(bases[id], d)]))); setRetomado(g.em); setSinc((n) => n + 1); }
    }).catch(() => null).finally(() => setLido(true));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Já está no Conteúdo da semana e nada mudou depois: o rascunho cumpriu o papel dele.
  const [programado, setProgramado] = useState<Dif | null>(null);
  const estado = useRascunho<Dif>(chaveRascunho, difs === programado ? null : difs, lido);
  const recomecar = () => { setValores({}); setEscrita(null); setRetomado(null); setSinc((n) => n + 1); apagarRascunho(chaveRascunho).catch(() => null); };

  const slides: SlideDaTela[] = telas.map((d) => {
    const v = de(d.id), m = modelos[d.id], html = htmls[d.id] ?? "", exemplos = fotosDoHtml(html), pecas = lugaresDePeca(html);
    const estadoDa = (k: string): EstadoDaFoto => (v[k] === SEM ? "fora" : v[k] && v[k] !== VAZIA ? "sua" : exemplos[k] && v[k] !== VAZIA ? "exemplo" : "vazia");
    return {
      id: d.id, nome: d.nome,
      previa: <SlideVivo modelo={m} html={html} v={v} marca={marca} />,
      fotos: m.campos.filter((x) => x.tipo === "foto").map((x): LugarDeFoto => ({ chave: x.chave, rotulo: x.rotulo, estado: estadoDa(x.chave), peca: pecas.includes(x.chave) })),
      textos: m.campos.filter((x) => x.tipo !== "foto").map((x) => ({ chave: x.chave, rotulo: x.rotulo, valor: v[x.chave] ?? "", linhas: x.tipo === "linhas" })),
    };
  });

  const porFoto = async (i: number, k: string, f: File) => {
    const d = telas[i];
    let img: string;
    if (slides[i].fotos.find((x) => x.chave === k)?.peca) {
      const solta = await soltarPeca(f).catch(() => null);
      if (!solta) return "Esta foto tem coisas no fundo e não dá para soltar a peça. Use uma foto com fundo liso.";
      img = solta;
    } else img = await lerFoto(f);
    // Foto nova entra sem o zoom e a posição da anterior.
    const por = (id: string, chaveDaFoto: string) => mudar(id, (v) => { const y = { ...v, [chaveDaFoto]: img }; delete y[chaveAjuste(chaveDaFoto)]; return y; });
    por(d.id, k);
    // O cenário "a mesma da capa" acompanha a foto da capa.
    if (i === 0 && slides[0].fotos.find((x) => x.chave === k) === slides[0].fotos.find((x) => !x.peca && x.chave !== "fundo"))
      slides.slice(1).forEach((s) => s.fotos.filter((x) => repeteACapa(x) && x.estado !== "fora").forEach((x) => por(s.id, x.chave)));
    return null;
  };

  const arquivo = (i: number, b: Blob) => new File([b], `carrossel-${c.nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${String(i + 1).padStart(2, "0")}.png`, { type: "image/png" });
  const imagens = async (quais: number[]) => {
    const out: File[] = [];
    for (const [n, i] of quais.entries()) { setMsg(`Gerando a imagem ${n + 1} de ${quais.length}…`); out.push(arquivo(i, await gerarImagem(modelos[telas[i].id], de(telas[i].id)))); }
    return out;
  };
  const fazer = async (fn: () => Promise<string>) => {
    setOcupado(true); setMsg("");
    try { setMsg(await fn()); } catch (e) { setMsg((e as Error).message); }
    setOcupado(false);
  };
  const baixar = (quais: number[]) => fazer(async () => { const l = await imagens(quais); await baixarImagens(l); return l.length > 1 ? `${l.length} imagens prontas, na ordem do carrossel.` : `Slide ${quais[0] + 1} pronto.`; });
  const salvar = () => { setFeito(null); return fazer(async () => {
    const l = await imagens(telas.map((_, i) => i));
    const objetivo = (post?.objetivo ?? postDoModelo(telas[0]?.objetivo)) as Objetivo;
    let postId = post?.id ?? null;
    for (let i = 0; i < l.length; i++) {
      setMsg(`Salvando a imagem ${i + 1} de ${l.length}…`);
      postId = await agendarPeca({ portalId, loja, postId, data: agenda.data, hora: agenda.hora, objetivo, nomeModelo: `${c.nome} ${i + 1}`, modeloId: telas[i].id, formato: "Carrossel", png: l[i], legenda, valores: valores[telas[i].id] ?? {} });
    }
    setFeito({ id: postId!, data: agenda.data }); setProgramado(difs); setRetomado(null);
    return "";
  }); };
  const sair = async () => { if (estado !== "falhou" || (await confirmar("Fechar o carrossel? Este aparelho não guardou o rascunho: o que você montou se perde."))) fechar(); };
  const editar = (i: number | null) => {
    if (i === null) { setAberto(false); return; }
    setAtual(i); setAberto(true);
    setTimeout(() => document.querySelector(`[data-editor-do-slide="${i + 1}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  };

  const indice = Math.min(atual, telas.length - 1), d = telas[indice];
  if (!d) return null;
  const mudadas = telas.flatMap((tela, i): TelaMudada[] => (difs?.[tela.id] ? [{ tela, indice: i, valores: valores[tela.id] }] : []));
  return (
    <div id="carrossel-editor" className="mt" data-carrossel-unidade={c.id}>
      <div className="linha entre mb" style={{ gap: 8 }}><div className="secao" style={{ margin: 0 }}>{c.nome} · carrossel de {telas.length} telas</div><button type="button" className="btn s peq" onClick={sair}>Fechar</button></div>
      {barra?.(d, indice, mudadas, setAtual, (l) => setValores((x) => Object.fromEntries(Object.entries(x).filter(([id]) => !l.includes(id)))))}
      <TelaDoCarrossel slides={slides} porFoto={porFoto} mudarTexto={(i, k, t) => mudar(telas[i].id, (v) => ({ ...v, [k]: t }))}
        rascunho={{ estado, retomado, recomecar }} editando={aberto ? indice : null} editar={editar} baixarUm={(i) => baixar([i])} ocupado={ocupado} avisarExemplo={!barra && !semData}
        editor={<ModeloEditor key={`${d.id}:${chave}:${versao}`} equipe={!!barra} modelo={modelos[d.id]} inicial={c.textos?.[d.id]} rascunho={valores[d.id]} sinc={sinc} aoMudar={(v) => setValores((x) => ({ ...x, [d.id]: v }))} semBaixar />}>
        {!semData && <p className="mudo" style={{ margin: "2px 0 8px" }}>Com a data, as {telas.length} telas entram juntas no Conteúdo da semana como <b>Programado</b>, com a legenda. Sem data, baixe as imagens na ordem.</p>}
        <LegendaDoPost valor={legenda} mudar={setEscrita} sugestao={sugestao} semData={semData} salvarSugestao={salvarLegenda} noAr={c.situacao === "aprovado"} />
        <div className="linha agenda-peca" style={{ gap: 8, flexWrap: "wrap", alignItems: "end", marginBottom: 8 }}>
          {!semData && <>
            <label className="campo-mini">Data da postagem<input type="date" value={agenda.data} onChange={(e) => setAgenda({ ...agenda, data: e.target.value })} /></label>
            <label className="campo-mini">Horário (se quiser)<input type="time" value={agenda.hora} onChange={(e) => setAgenda({ ...agenda, hora: e.target.value })} /></label>
            <button type="button" className="btn p" disabled={ocupado || !agenda.data} onClick={salvar}>Salvar o carrossel com data</button>
          </>}
          <button type="button" className="btn s" disabled={ocupado} onClick={() => baixar(telas.map((_, i) => i))}>Baixar o carrossel ({telas.length} imagens)</button>
        </div>
        {msg && <div className="aviso mt" role="status">{msg}</div>}
        {feito && (
          <div className="aviso ok mt linha entre" style={{ gap: 8, flexWrap: "wrap" }}>
            <span>Programado para {diaCurto(feito.data)}: o carrossel já está no Conteúdo da semana.</span>
            <span className="linha" style={{ gap: 6 }}>
              <Link className="btn p peq" href={`/conteudo/post?id=${feito.id}`}>Pronto para postar</Link>
              <Link className="btn s peq" href="/conteudo/semana">Ver a semana</Link>
            </span>
          </div>
        )}
      </TelaDoCarrossel>
    </div>
  );
}
