"use client";

import { useState } from "react";
import { Excluir } from "@/components/Excluir";
import { emDemonstracao, useDados } from "@/lib/hub";
import { abrirArquivoMarca, buscarKitMarca, excluirArquivoMarca, subirArquivoMarca, tamanhoLegivel, TIPOS, type TipoArquivo } from "@/lib/marca-kit";
import { supabaseBrowser } from "@/lib/supabase/client";

// Nos Dados da loja (etapa Canais e conteúdo), a loja já manda o kit da marca quando entra.
// Os arquivos vão para o mesmo lugar do Kit da marca (Nossa marca), onde continuam guardados.
const PEDIDOS: { tipo: TipoArquivo; titulo: string; oque: string }[] = [
  { tipo: "logo", titulo: "Logos", oque: "Todas as versões que você tiver: principal, só o símbolo, clara, escura. De preferência em PNG com fundo transparente." },
  { tipo: "manual", titulo: "Manual da marca", oque: "O PDF que a designer entregou, se tiver." },
  { tipo: "fonte", titulo: "Arquivos das fontes (letras)", oque: "Os arquivos .ttf ou .otf, se tiver." },
  { tipo: "outro", titulo: "Outros arquivos da marca", oque: "Padronagem, ícones, etiqueta, sacola, cartão… o que fizer parte do kit." },
];

export function KitNosDados({ portalId }: { portalId: string }) {
  const { dados, recarregar } = useDados(() => buscarKitMarca(portalId), [portalId]);
  const [enviando, setEnviando] = useState<TipoArquivo | null>(null);
  const [erro, setErro] = useState("");
  const subir = async (tipo: TipoArquivo, titulo: string, arquivos: FileList | null) => {
    if (emDemonstracao()) { setErro("Aqui é só uma demonstração: no seu Hub, o arquivo sobe e fica guardado no Kit da marca."); return; }
    const lista = [...(arquivos ?? [])];
    if (!lista.length) return;
    setErro(""); setEnviando(tipo);
    try {
      let ordem = (dados?.arquivos ?? []).filter((a) => a.tipo === tipo).length;
      for (const f of lista) await subirArquivoMarca(portalId, tipo, f, ordem++);
      await supabaseBrowser().rpc("avisar_envio", { p_qtd: lista.length, p_tipo: `Kit da marca · ${titulo}` });
    } catch (x) { setErro((x as Error).message); }
    setEnviando(null); recarregar();
  };
  return (
    <div className="card mb card-borda" style={{ ["--c" as string]: "var(--red)", maxWidth: 720 }}>
      <h2 style={{ marginTop: 0 }}>O kit da sua marca</h2>
      <p className="mudo" style={{ marginTop: -4 }}>Se a sua marca tem logo, manual ou fontes, mande aqui. Tudo fica guardado em <b>Nossa marca › Kit da marca</b>, para você, a equipe e quem cria para a loja acharem na hora.</p>
      {PEDIDOS.map((p) => {
        const meus = (dados?.arquivos ?? []).filter((a) => a.tipo === p.tipo);
        const aceita = TIPOS.find((t) => t.tipo === p.tipo)?.aceita ?? "*";
        return (
          <div key={p.tipo} style={{ padding: "12px 0", borderTop: "1px solid var(--line)" }}>
            <span className={`selo ${meus.length ? "feito" : "espera"}`} style={{ float: "right" }}>{meus.length ? "recebido" : "falta"}</span>
            <b>{p.titulo}</b>
            <div className="ajuda" style={{ margin: "2px 0 8px" }}>{p.oque}</div>
            {meus.map((a) => (
              <div key={a.id} className="linha entre" style={{ padding: "4px 0" }}>
                <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>📎 {a.nome} <small className="mudo">· {tamanhoLegivel(a.tamanho)}</small></span>
                <span className="linha" style={{ gap: 10 }}>
                  <button type="button" className="link-loja" onClick={() => abrirArquivoMarca(a)}>Abrir</button>
                  <Excluir pergunta={`Excluir o arquivo ${a.nome}?`} fazer={() => excluirArquivoMarca(a)} aoFim={recarregar} />
                </span>
              </div>
            ))}
            <label className="btn s peq" style={{ cursor: enviando ? "wait" : "pointer", marginTop: 6 }}>
              📎 {meus.length ? "Subir outro arquivo" : "Subir arquivo"}
              <input type="file" hidden accept={aceita} multiple disabled={!!enviando} aria-label={`Subir ${p.titulo.toLowerCase()}`} onChange={(e) => { subir(p.tipo, p.titulo, e.target.files); e.target.value = ""; }} />
            </label>
            {enviando === p.tipo && <p className="ajuda">Enviando…</p>}
          </div>
        );
      })}
      <p className="ajuda" style={{ marginBottom: 0 }}>Não tem kit de marca ou algum desses arquivos? Sem problema: escreva no formulário abaixo as cores e as letras que você usa, ou marque &quot;Ainda não tenho&quot;.</p>
      {erro && <div className="aviso mt">{erro}</div>}
    </div>
  );
}
