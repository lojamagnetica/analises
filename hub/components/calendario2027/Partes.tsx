"use client";

import { useEffect, useRef, useState } from "react";
import { avisar } from "@/components/Confirmar";
import { embedVideo } from "@/lib/curso";
import { linkDoPdf } from "@/lib/calendario2027";

/** Texto do programa: *palavra* em destaque (Cormorant itálico) e **trecho** em negrito. */
export function Rico({ t }: { t: string }) {
  return <>{t.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/).map((p, i) =>
    p.startsWith("**") ? <strong key={i}>{p.slice(2, -2)}</strong> : p.startsWith("*") && p.length > 2 ? <em key={i}>{p.slice(1, -1)}</em> : p)}</>;
}

export function Barra({ feitas, total }: { feitas: number; total: number }) {
  const pct = Math.min(100, Math.round((feitas / total) * 100));
  return (
    <div className="c27-prog">
      <div className="c27-barra" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progresso"><i style={{ width: `${pct}%` }} /></div>
      <small>{feitas} de {total} concluídas</small>
    </div>
  );
}

export function Capa({ url, titulo }: { url: string; titulo: string }) {
  // Capa pronta: inteira, sem corte e sem nada por cima.
  // eslint-disable-next-line @next/next/no-img-element
  return url ? <img className="c27-capa" src={url} alt={titulo} width={1600} height={900} /> : <div className="c27-capa c27-capa-vazia" aria-hidden="true" />;
}

/** O vídeo no topo. Sem link: "em breve". A equipe cola o link ali mesmo. */
export function Video({ url, titulo, capa, editar }: { url: string | null; titulo: string; capa?: string; editar?: (url: string) => Promise<void> }) {
  const [aberto, setAberto] = useState(false);
  const [link, setLink] = useState(url ?? "");
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const embed = url ? embedVideo(url) : null;
  async function salvar(v: string) {
    if (v && !embedVideo(v)) return setErro("Esse link não abre aqui. Use um link do YouTube ou do Vimeo.");
    setErro(""); setSalvando(true);
    try { await editar?.(v); setAberto(false); } catch (e) { setErro(e instanceof Error ? e.message : String(e)); }
    setSalvando(false);
  }
  return (
    <div className="c27-video-bloco">
      {embed ? <div className="c27-video"><iframe src={embed} title={titulo} allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowFullScreen loading="lazy" /></div>
        : capa ? <><Capa url={capa} titulo={titulo} /><p className="c27-breve">Vídeo em breve</p></>
        : <p className="c27-breve">Vídeo em breve</p>}
      {editar && (aberto ? (
        <form className="c27-video-form" onSubmit={(e) => { e.preventDefault(); salvar(link.trim()); }}>
          <label>Link do vídeo (YouTube ou Vimeo)<input type="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://" autoFocus /></label>
          {erro && <p className="c27-erro" role="alert">{erro}</p>}
          <div className="c27-linha">
            <button className="c27-btn" disabled={salvando || !link.trim()} type="submit">{salvando ? "Salvando…" : "Salvar o vídeo"}</button>
            {url && <button className="c27-btn fino" disabled={salvando} type="button" onClick={() => { setLink(""); salvar(""); }}>Tirar o vídeo</button>}
            <button className="c27-btn fino" type="button" onClick={() => { setAberto(false); setErro(""); setLink(url ?? ""); }}>Cancelar</button>
          </div>
        </form>
      ) : <button className="c27-equipe-link" type="button" onClick={() => setAberto(true)}>{url ? "Trocar o vídeo" : "Colar o link do vídeo"} <span>(só a equipe vê)</span></button>)}
    </div>
  );
}

export function BotaoPdf({ caminho, nome, children, fino }: { caminho: string; nome: string; children: React.ReactNode; fino?: boolean }) {
  const [abrindo, setAbrindo] = useState(false);
  return (
    <button type="button" className={`c27-btn${fino ? " fino" : ""}`} disabled={abrindo} onClick={async () => {
      setAbrindo(true);
      try { location.assign(await linkDoPdf(caminho, nome)); } catch (e) { avisar(e instanceof Error ? e.message : String(e)); }
      setAbrindo(false);
    }}>{abrindo ? "Abrindo…" : children}</button>
  );
}

/** A faixa "Nesta semana" com o botão de concluir a tarefa. */
export function Tarefa({ texto, feita, marcar, rotulo = "Nesta semana" }: { texto: React.ReactNode; feita: boolean; marcar?: (sim: boolean) => void; rotulo?: string }) {
  return (
    <div className="c27-tarefa">
      <div><small>{rotulo}</small><p>{texto}</p></div>
      {marcar && <button type="button" className={`c27-btn${feita ? " feita" : ""}`} aria-pressed={feita} onClick={() => marcar(!feita)}>{feita ? "✓ Concluída" : "Concluir tarefa"}</button>}
    </div>
  );
}

/**
 * Campo que salva sozinho. O exemplo é só o placeholder em cinza: nunca vira resposta.
 * Salva 0,7 s depois da última letra, ao sair do campo e ao fechar a tela.
 */
export function Campo({ rotulo, valor, exemplo, salvar, linhas, prefixo, numerico, ajuda, tipo = "text" }: {
  rotulo: string; valor: string; exemplo?: string; salvar?: (v: string) => Promise<void>; linhas?: number; prefixo?: string; numerico?: boolean; ajuda?: string | null; tipo?: "text" | "date";
}) {
  const [v, setV] = useState(valor);
  const [estado, setEstado] = useState<"" | "salvando" | "salvo" | "erro">("");
  const ultimo = useRef(valor), atual = useRef(valor), espera = useRef<ReturnType<typeof setTimeout> | null>(null), gravar = useRef(salvar);
  gravar.current = salvar;
  const enviar = async () => {
    if (espera.current) clearTimeout(espera.current);
    const novo = atual.current;
    if (!gravar.current || novo === ultimo.current) return;
    const antes = ultimo.current;
    ultimo.current = novo;
    setEstado("salvando");
    try { await gravar.current(novo); if (atual.current === novo) setEstado("salvo"); } catch { if (ultimo.current === novo) ultimo.current = antes; setEstado("erro"); }
  };
  useEffect(() => {
    const sair = () => { void enviar(); };
    window.addEventListener("pagehide", sair);
    return () => { window.removeEventListener("pagehide", sair); sair(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // A mesma resposta pode mudar em outro lugar da tela.
  useEffect(() => { if (atual.current === ultimo.current && valor !== atual.current) { atual.current = valor; ultimo.current = valor; setV(valor); } }, [valor]);
  const mudar = (x: string) => {
    atual.current = x; setV(x); setEstado("");
    if (espera.current) clearTimeout(espera.current);
    espera.current = setTimeout(() => void enviar(), 700);
  };
  const comum = { value: v, placeholder: exemplo, disabled: !salvar, onBlur: () => void enviar(), onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => mudar(e.target.value) };
  return (
    <label className="c27-campo">
      <span>{rotulo}<i aria-live="polite">{estado === "salvando" ? "Salvando…" : estado === "salvo" ? "✓ Salvo" : ""}</i></span>
      <div className="c27-entrada">{prefixo && <b>{prefixo}</b>}
        {linhas ? <textarea rows={linhas} maxLength={4000} {...comum} /> : <input type={tipo} maxLength={300} inputMode={numerico ? "decimal" : undefined} {...comum} />}
      </div>
      {ajuda && <small>{ajuda}</small>}
      {estado === "erro" && <small className="c27-erro" role="alert">Não salvou. <button type="button" onClick={() => void enviar()}>Tentar de novo</button></small>}
    </label>
  );
}
