"use client";

import { useState } from "react";
import { Copiar } from "@/components/Copiar";
import { Excluir } from "@/components/Excluir";
import { emDemonstracao, useDados } from "@/lib/hub";
import { dataCurta } from "@/lib/formato";
import { relatoriosNoDrive } from "@/lib/gestao";
import { RELATORIOS_BASE, abrirRelatorio, excluirRelatorio, listarRelatorios, mensagemSuporte, subirRelatorio, tamanhoLegivel, type TipoRelatorio } from "@/lib/relatorios";
import { supabaseBrowser } from "@/lib/supabase/client";

/** PORTA ÚNICA: os relatórios da base (uma vez), nos Envios da loja. Estoque e crediário são os da semana (logo acima nos Envios).
 *  Mesmo caminho no armazenamento de antes: o Diagnóstico e a leitura dos relatórios continuam lendo daqui. */
export function RelatoriosDaBase({ portalId, nome, loja, aoMudar, chaves, outros = true }: { portalId: string; nome: string; loja: string; aoMudar: (n: number) => void;
  /** Porta única por área (G1): só os relatórios da base desta área. Sem isso, todos (onboarding). */ chaves?: readonly string[]; outros?: boolean }) {
  const BASE = RELATORIOS_BASE.filter((r) => !chaves || chaves.includes(r.chave));
  const { dados, recarregar } = useDados(async () => {
    const l = await listarRelatorios(portalId);
    const drive = await relatoriosNoDrive(portalId);
    aoMudar(l.length + drive.length);
    return Object.assign(l, { drive });
  }, [portalId]);
  const [enviando, setEnviando] = useState<string | null>(null);
  const [erro, setErro] = useState("");
  const msg = mensagemSuporte(nome, loja);
  const subir = async (tipo: TipoRelatorio, arquivos: FileList | null) => {
    if (emDemonstracao()) { setErro("Aqui é só uma demonstração: no seu Hub, o arquivo sobe e a equipe recebe na hora."); return; }
    setErro(""); setEnviando(tipo);
    try {
      const lista = [...(arquivos ?? [])];
      for (const f of lista) await subirRelatorio(portalId, f, tipo);
      // Camilla e Claudia recebem o alerta do envio (a equipe subindo não avisa).
      if (lista.length) await supabaseBrowser().rpc("avisar_envio", { p_qtd: lista.length, p_tipo: RELATORIOS_BASE.find((x) => x.chave === tipo)?.titulo ?? "Outros relatórios" });
      recarregar();
    } catch (x) { setErro((x as Error).message); }
    setEnviando(null);
  };
  const Lista = ({ tipo }: { tipo: string }) => (
    <>
      {(dados ?? []).filter((a) => a.tipo === tipo).map((a) => (
        <div key={a.caminho} className="linha entre" style={{ padding: "4px 0" }}>
          <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{a.nome} <small className="mudo">· {tamanhoLegivel(a.tamanho)} · {dataCurta(a.em)}</small></span>
          <span className="linha" style={{ gap: 10 }}>
            <button type="button" className="link-loja" onClick={() => abrirRelatorio(a.caminho)}>Abrir</button>
            <Excluir pergunta={`Excluir o arquivo ${a.nome}?`} fazer={() => excluirRelatorio(a.caminho)} aoFim={recarregar} />
          </span>
        </div>
      ))}
    </>
  );
  const recebidos = BASE.filter((r) => dados?.some((a) => a.tipo === r.chave)).length;
  return (
    <div className="card mb card-borda" style={{ ["--c" as string]: "var(--red)", maxWidth: 720 }}>
      <h2 style={{ marginTop: 0 }} id="base">Relatórios da base da loja (uma vez) · {recebidos} de {BASE.length}</h2>
      <p className="mudo" style={{ marginTop: -4 }}>São eles que mostram de verdade como a loja está: o que vende, o que está parado e quem são as suas clientes. Pode ser planilha do Excel, CSV, PDF ou até foto da tela. Os arquivos ficam guardados só para a sua loja e a equipe.</p>
      <div className="aviso mb" style={{ fontSize: "var(--fs-texto-p)" }}>{chaves ? "" : "O estoque e o contas a receber sobem logo acima, nos relatórios da semana: é o mesmo arquivo que alimenta a análise. "}Não tem sistema ou algum relatório? Responda em Dados da loja com o que souber (pode ser estimativa) ou marque &quot;Ainda não tenho&quot;. Nada trava.</div>
      {BASE.map((r, i) => {
        const tem = dados?.some((a) => a.tipo === r.chave);
        return (
          <div key={r.chave} style={{ padding: "12px 0", borderTop: "1px solid var(--line)" }}>
            <div className="linha" style={{ gap: 10, alignItems: "flex-start" }}>
              <span className={`selo ${tem ? "feito" : "espera"}`}>{tem ? "✓" : i + 1}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <b>{r.titulo}</b>
                <div className="ajuda" style={{ margin: "2px 0 8px" }}>Precisa ter: {r.oque}</div>
                <Lista tipo={r.chave} />
                <label className="btn s peq" style={{ cursor: enviando ? "wait" : "pointer", marginTop: 6 }}>
                  {tem ? "Subir outro arquivo" : "Subir arquivo"}
                  <input type="file" hidden accept=".xlsx,.xls,.csv,.ods,.pdf,image/*" multiple disabled={!!enviando} onChange={(e) => { subir(r.chave, e.target.files); e.target.value = ""; }} />
                </label>
                {enviando === r.chave && <p className="ajuda">Enviando…</p>}
              </div>
            </div>
          </div>
        );
      })}
      {outros && <div style={{ padding: "12px 0", borderTop: "1px solid var(--line)" }}>
        <b>Outros relatórios (opcional)</b>
        <div className="ajuda" style={{ margin: "2px 0 8px" }}>Vendas por vendedora, ticket médio ou o que mais achar útil.</div>
        <Lista tipo="outros" />
        <label className="btn s peq" style={{ cursor: enviando ? "wait" : "pointer", marginTop: 6 }}>
          Subir arquivo
          <input type="file" hidden accept=".xlsx,.xls,.csv,.ods,.pdf,image/*" multiple disabled={!!enviando} onChange={(e) => { subir("outros", e.target.files); e.target.value = ""; }} />
        </label>
      </div>}
      {erro && <div className="aviso mt">{erro}</div>}

      {!!dados?.drive.length && (
        <div className="mt">
          <b>Relatórios que você já mandou para a equipe</b>
          <p className="ajuda" style={{ margin: "2px 0 6px" }}>Estão com a equipe e já entram nas análises. Não precisa subir de novo.</p>
          {dados.drive.map((r) => (
            <div key={r.id} className="linha entre marcar" style={{ cursor: "default" }}>
              <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{r.nome} <small className="mudo">· {r.tipo}{r.periodo ? ` · ${r.periodo}` : ""}</small></span>
              <a className="btn s peq" href={r.url} target="_blank" rel="noopener">Abrir</a>
            </div>
          ))}
        </div>
      )}

      <details className="mt">
        <summary style={{ cursor: "pointer" }}><b>Não sabe como tirar os relatórios? Peça ao suporte do seu sistema</b></summary>
        <p className="mudo">Copie a mensagem e mande no WhatsApp ou no e-mail do suporte. Ela diz exatamente o que pedir.</p>
        <pre style={{ whiteSpace: "pre-wrap", background: "var(--soft)", borderRadius: 12, padding: 14, fontFamily: "inherit", fontSize: "var(--fs-texto-p)" }}>{msg}</pre>
        <div className="linha" style={{ gap: 8 }}>
          <Copiar texto={msg} rotulo="Copiar mensagem" />
          <a className="btn s peq" href={`https://wa.me/?text=${encodeURIComponent(msg)}`} target="_blank" rel="noopener">Abrir no WhatsApp</a>
        </div>
        <ul className="ajuda" style={{ paddingLeft: 18 }}>
          <li>Recebeu? Suba cada um no lugar certo, do jeito que veio.</li>
          <li>Não tem sistema ou ainda não conseguiu? Responda as perguntas abaixo estimando e siga a jornada.</li>
        </ul>
      </details>
    </div>
  );
}

