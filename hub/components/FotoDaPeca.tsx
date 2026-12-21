"use client";

/*
 * Foto da peça no card: ao subir uma foto comum, o Hub trata sozinho (manequim invisível, fundo da marca, peça no centro)
 * e mostra a tratada ao lado da original. A loja aprova, manda refazer ou mantém a original; sem escolha, o card não muda.
 * Uso: `const tratar = useTratarFoto(); const f = await tratar(arquivo, "Foto da peça"); if (f) …` (null: a loja desistiu).
 * A caixa é montada uma vez no layout principal (<CaixaDaFoto />).
 */
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { avisar, confirmar, perguntar } from "@/components/Confirmar";
import { useHub } from "@/lib/hub";
import { baixarFoto, escolherFoto, excluirPeca, guardarOriginal, listarPecas, renomearPeca, tratamentoLigado, tratarFoto, type FotoPeca, type Tratada } from "@/lib/foto-peca";

type Pedido = { portalId: string; arquivo?: File; fim: (f: File | null) => void };
let ouvinte: ((p: Pedido | null) => void) | null = null;
const abrirCaixa = (portalId: string, arquivo?: File) => new Promise<File | null>((fim) => (ouvinte ? ouvinte({ portalId, arquivo, fim }) : fim(arquivo ?? null)));

/** Lugares do card que pedem gente ou ambiente: a foto entra como veio. */
const SEM_TRATAR = /corpo|modelo|equipe|fachada|cliente|ambiente|cen[áa]rio|vitrine|pessoa|loja/i;

/** O portal da loja aberto. Nas telas da equipe não há loja dona da foto, então não trata. */
function usePortalDaFoto() {
  const hub = useHub();
  const caminho = usePathname() ?? "";
  return /^\/(equipe|empresa)(\/|$)/.test(caminho) ? null : hub.portal?.id ?? null;
}

export function useTratarFoto() {
  const portalId = usePortalDaFoto();
  return async (f: File, rotulo = ""): Promise<File | null> =>
    !portalId || SEM_TRATAR.test(rotulo) || !(await tratamentoLigado()) ? f : abrirCaixa(portalId, f);
}

/** "Usar uma peça já tratada": abre as fotos aprovadas da loja. Só aparece com o tratamento ligado. */
export function MinhasPecas({ rotulo = "", aoEscolher }: { rotulo?: string; aoEscolher: (f: File) => void }) {
  const portalId = usePortalDaFoto();
  const [tem, setTem] = useState(false);
  const pula = !portalId || SEM_TRATAR.test(rotulo);
  useEffect(() => { if (!pula) tratamentoLigado().then(setTem); }, [pula]);
  if (pula || !tem) return null;
  return <button type="button" className="btn s peq" style={{ marginTop: 6 }} onClick={async () => { const f = await abrirCaixa(portalId!); if (f) aoEscolher(f); }}>Usar uma peça já tratada</button>;
}

export function CaixaDaFoto() {
  const [p, setP] = useState<Pedido | null>(null);
  useEffect(() => { ouvinte = setP; return () => { ouvinte = null; }; }, []);
  if (!p) return null;
  const fim = (f: File | null) => { setP(null); p.fim(f); };
  return (
    <div role="dialog" aria-modal="true" aria-label={p.arquivo ? "Foto da peça" : "Suas peças"} className="foto-fundo">
      <div className="foto-caixa card">
        {p.arquivo ? <Tratar portalId={p.portalId} arquivo={p.arquivo} fim={fim} /> : <Pecas portalId={p.portalId} fim={fim} />}
      </div>
    </div>
  );
}

const quadro = { width: "100%", aspectRatio: "4 / 5", objectFit: "contain" as const, borderRadius: 10, border: "1px solid var(--line)", display: "block" };

function Tratar({ portalId, arquivo, fim }: { portalId: string; arquivo: File; fim: (f: File | null) => void }) {
  const [antes] = useState(() => URL.createObjectURL(arquivo));
  const [depois, setDepois] = useState("");
  const [r, setR] = useState<Tratada | null>(null);
  const [recusa, setRecusa] = useState("");
  const [erro, setErro] = useState("");
  const [fazendo, setFazendo] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const cadastro = useRef<Promise<FotoPeca> | null>(null);
  const vivo = useRef(true);
  const comecou = useRef(false);

  // Guarda a original uma vez só; se falhar, a próxima tentativa guarda de novo.
  const guardar = () => (cadastro.current ??= guardarOriginal(portalId, arquivo).catch((e) => { cadastro.current = null; throw e; }));
  const tratar = async (corrigir: string[] = []) => {
    setFazendo(true); setErro(""); setRecusa("");
    try {
      const x = await tratarFoto(await guardar(), arquivo, corrigir);
      if (!vivo.current) return;
      if ("recusa" in x) { setR(null); setDepois(""); setRecusa(x.recusa); }
      else { setR(x); setDepois(URL.createObjectURL(x.imagem)); }
    } catch (e) { if (vivo.current) setErro((e as Error).message); }
    if (vivo.current) setFazendo(false);
  };
  useEffect(() => {
    vivo.current = true;
    if (!comecou.current) { comecou.current = true; tratar(); }
    return () => { vivo.current = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const usar = async (tratada: Blob | null) => {
    setSalvando(true); setErro("");
    try {
      await escolherFoto(await guardar(), tratada);
      fim(tratada ? new File([tratada], arquivo.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" }) : arquivo);
    } catch (e) {
      // Manter a original nunca trava por causa do cadastro: a foto é dela e já está no aparelho.
      if (!tratada) return fim(arquivo);
      setErro((e as Error).message); setSalvando(false);
    }
  };

  return (
    <>
      <h3 style={{ margin: 0 }}>A foto da sua peça</h3>
      <p className="mudo" style={{ margin: "4px 0 12px" }}>O Hub põe a peça num manequim invisível, no fundo da sua marca. A foto só entra no card depois que você escolher.</p>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <figure style={{ margin: 0 }}><img src={antes} alt="Foto original" style={quadro} /><figcaption className="mudo" style={{ marginTop: 4 }}>Original</figcaption></figure>
        <figure style={{ margin: 0 }}>
          {depois && !fazendo ? <img src={depois} alt="Foto tratada" style={quadro} />
            : <div style={{ ...quadro, display: "grid", placeItems: "center", textAlign: "center", padding: 12, background: "var(--soft)" }} role="status">{fazendo ? "Tratando a foto… leva cerca de 1 minuto." : "Sem foto tratada"}</div>}
          <figcaption className="mudo" style={{ marginTop: 4 }}>Tratada</figcaption>
        </figure>
      </div>
      {!fazendo && r && (r.diferencas.length > 0 ? (
        <div className="aviso mt"><b>Confira antes de aprovar. Isto pode ter mudado na peça:</b>
          <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>{r.diferencas.map((d) => <li key={d}>{d}</li>)}</ul></div>
      ) : <p className="mudo mt" style={{ marginBottom: 0 }}>{r.conferida ? "O Hub comparou as duas fotos e não achou diferença na peça. Confira você também a cor, a estampa e os detalhes." : "Compare as duas fotos: a cor, a estampa e os detalhes da peça precisam estar iguais."}</p>)}
      {!fazendo && recusa && <div className="aviso mt"><b>Esta foto não dá para tratar.</b> {recusa}</div>}
      {erro && <div className="aviso mt" role="alert">{erro}</div>}
      <div className="linha mt" style={{ gap: 8, flexWrap: "wrap" }}>
        {r && !fazendo && <button type="button" className="btn p" disabled={salvando} onClick={() => usar(r.imagem)}>{salvando ? "Salvando…" : "Aprovar a tratada"}</button>}
        {!fazendo && !recusa && <button type="button" className="btn s" disabled={salvando} onClick={() => tratar(r?.diferencas ?? [])}>Refazer</button>}
        <button type="button" className="btn s" disabled={salvando} onClick={() => usar(null)}>Manter a original</button>
        <button type="button" className="btn s" disabled={salvando} onClick={() => fim(null)}>{recusa ? "Escolher outra foto" : "Cancelar"}</button>
      </div>
    </>
  );
}

function Pecas({ portalId, fim }: { portalId: string; fim: (f: File | null) => void }) {
  const [d, setD] = useState<Awaited<ReturnType<typeof listarPecas>> | null>(null);
  const [erro, setErro] = useState("");
  const carregar = () => listarPecas(portalId).then(setD).catch((e) => setErro((e as Error).message));
  useEffect(() => { carregar(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const fazer = async (f: () => Promise<void>) => { try { await f(); await carregar(); } catch (e) { avisar((e as Error).message); } };
  return (
    <>
      <div className="linha entre"><h3 style={{ margin: 0 }}>Suas peças</h3><button type="button" className="btn s peq" onClick={() => fim(null)}>Fechar</button></div>
      {erro ? <div className="aviso mt">{erro}</div> : !d ? <p className="mudo">Carregando…</p> : !d.fotos.length ? <p className="mudo">As fotos que você aprovar aparecem aqui, para usar em outros cards.</p> : (
        <div className="mt" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(130px, 1fr))", gap: 12 }}>
          {d.fotos.map((f) => (
            <div key={f.id}>
              <button type="button" aria-label={`Usar ${f.nome}`} style={{ padding: 0, border: 0, background: "none", width: "100%", cursor: "pointer" }}
                onClick={async () => { try { fim(await baixarFoto(f.tratada!, f.nome)); } catch (e) { avisar((e as Error).message); } }}>
                <img src={d.links[f.tratada!]} alt={f.nome} style={quadro} />
              </button>
              <small style={{ display: "block", overflowWrap: "anywhere" }}>{f.nome}</small>
              <span className="linha" style={{ gap: 6 }}>
                <button type="button" className="btn s peq" onClick={async () => { const n = (await perguntar("Nome da peça:", f.nome))?.trim(); if (n) fazer(() => renomearPeca(f.id, n)); }}>Editar</button>
                <button type="button" className="btn s peq" onClick={async () => { if (await confirmar(`Excluir a peça "${f.nome}"? A foto original e a tratada saem do Hub. Os cards prontos não mudam.`)) fazer(() => excluirPeca(f)); }}>Excluir</button>
              </span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
