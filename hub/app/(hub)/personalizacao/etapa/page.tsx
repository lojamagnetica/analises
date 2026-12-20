"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CampoEtapa } from "@/components/CampoEtapa";
import { EquipeDaEtapa } from "@/components/EquipeDaEtapa";
import { KitNosDados } from "@/components/KitNosDados";
import { Titulo } from "@/components/Titulo";
import { Carregando, emDemonstracao, primeiroNome, useDados, usePortal } from "@/lib/hub";
import { ETAPAS } from "@/lib/conteudo";
import { salvarEtapa } from "@/lib/acoes";
import { dataCurta } from "@/lib/formato";
import { ARQUIVOS_ETAPA, RELATORIOS_BASE, abrirRelatorio, excluirRelatorio, listarRelatorios, subirRelatorio, tamanhoLegivel } from "@/lib/relatorios";
import { RelatoriosRecebidos } from "@/components/RelatoriosRecebidos";
import { Excluir } from "@/components/Excluir";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase/client";
import { emOnboarding } from "@/lib/entrada";

import { Icone } from "@/components/Icone";
import { exibirLoja } from "@/lib/nome-loja";
/** Arquivos das outras etapas (faturamento, prints do Instagram, vídeo e fotos da loja), cada um no seu lugar. */
function ArquivosDaEtapa({ portalId, etapa }: { portalId: string; etapa: number }) {
  // Relatório do sistema (ex.: faturamento) sobe só nos Envios (porta única); aqui ficam prints, vídeo e fotos.
  const lugares = ARQUIVOS_ETAPA.filter((a) => a.etapa === etapa && !RELATORIOS_BASE.some((r) => r.chave === a.chave));
  const { dados, recarregar } = useDados(() => listarRelatorios(portalId), [portalId]);
  const [enviando, setEnviando] = useState<string | null>(null);
  const [erro, setErro] = useState("");
  if (!lugares.length) return null;
  const subir = async (chave: string, titulo: string, arquivos: FileList | null) => {
    if (emDemonstracao()) { setErro("Aqui é só uma demonstração: no seu Hub, o arquivo sobe e a equipe recebe na hora."); return; }
    setErro(""); setEnviando(chave);
    try {
      const lista = [...(arquivos ?? [])];
      for (const f of lista) await subirRelatorio(portalId, f, chave);
      if (lista.length) await supabaseBrowser().rpc("avisar_envio", { p_qtd: lista.length, p_tipo: titulo });
      recarregar();
    } catch (x) { setErro((x as Error).message); }
    setEnviando(null);
  };
  return (
    <div className="card mb card-borda" style={{ ["--c" as string]: "var(--red)", maxWidth: 720 }}>
      <h2 style={{ marginTop: 0 }}>Arquivos desta etapa</h2>
      {lugares.map((l) => {
        const meus = (dados ?? []).filter((a) => a.tipo === l.chave);
        return (
          <div key={l.chave} style={{ padding: "12px 0", borderTop: "1px solid var(--line)" }}>
            <span className={`selo ${meus.length ? "feito" : "espera"}`} style={{ float: "right" }}>{meus.length ? "recebido" : "falta"}</span>
            <b>{l.titulo}</b>
            <div className="ajuda" style={{ margin: "2px 0 8px" }}>{l.oque}</div>
            {meus.map((a) => (
              <div key={a.caminho} className="linha entre" style={{ padding: "4px 0" }}>
                <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{a.nome} <small className="mudo">· {tamanhoLegivel(a.tamanho)} · {dataCurta(a.em)}</small></span>
                <span className="linha" style={{ gap: 10 }}>
                  <button type="button" className="link-loja" onClick={() => abrirRelatorio(a.caminho)}>Abrir</button>
                  <Excluir pergunta={`Excluir o arquivo ${a.nome}?`} fazer={() => excluirRelatorio(a.caminho)} aoFim={recarregar} />
                </span>
              </div>
            ))}
            <label className="btn s peq" style={{ cursor: enviando ? "wait" : "pointer", marginTop: 6 }}>
              {meus.length ? "Subir outro arquivo" : l.video ? "Subir o vídeo" : "Subir arquivo"}
              <input type="file" hidden accept={l.aceita} multiple={!l.video} disabled={!!enviando} onChange={(e) => { subir(l.chave, l.titulo, e.target.files); e.target.value = ""; }} />
            </label>
            {enviando === l.chave && <p className="ajuda">Enviando… {l.video ? "(vídeo pode levar alguns minutos, não feche a página)" : ""}</p>}
          </div>
        );
      })}
      <p className="ajuda" style={{ marginBottom: 0 }}>Não tem algum desses arquivos? Sem problema: escreva no formulário abaixo o que souber ou marque &quot;Ainda não tenho&quot;.</p>
      {erro && <div className="aviso mt">{erro}</div>}
    </div>
  );
}

function Etapa() {
  const router = useRouter();
  const busca = useSearchParams();
  const n = Number(busca.get("n"));
  const feita = busca.get("feita");
  const etapa = ETAPAS.find((e) => e.numero === n);
  const posicao = ETAPAS.findIndex((e) => e.numero === n) + 1;
  const { portal, pers, recarregar, nome, equipe, entrada } = usePortal();
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const [arquivos, setArquivos] = useState(0);
  if (!etapa) return <div className="card">Etapa não encontrada.</div>;
  // Trilha guiada no onboarding: uma etapa abre quando a anterior foi concluída.
  const pendente = ETAPAS.find((e) => !pers.get(e.numero)?.concluida);
  const demo = emDemonstracao();
  const naTrilha = !equipe && emOnboarding(entrada) && !demo;
  if (naTrilha && pendente && !pers.get(etapa.numero)?.concluida && pendente.numero !== etapa.numero) {
    const pos = ETAPAS.indexOf(pendente) + 1;
    return (
      <>
        <Titulo voltar={{ href: "/personalizacao", rotulo: "Dados da loja" }} titulo={`${posicao}. ${etapa.titulo}`} />
        <div className="card card-borda" style={{ ["--c" as string]: "var(--red)", maxWidth: 640 }}>
          <div><Icone nome="lock" className="tranca-grande" /></div>
          <h3 style={{ margin: "6px 0" }}>Esta etapa abre quando você concluir a anterior.</h3>
          <p className="mudo">Os Dados da loja seguem em ordem: o que você conta em uma etapa ajuda na próxima.</p>
          <Link className="btn p" href={`/personalizacao/etapa?n=${pendente.numero}`}>Ir para a etapa {pos}: {pendente.titulo} →</Link>
        </div>
      </>
    );
  }
  const seguinte = ETAPAS.slice(ETAPAS.indexOf(etapa) + 1).find((e) => !pers.get(e.numero)?.concluida) ?? ETAPAS.find((e) => e.numero !== etapa.numero && !pers.get(e.numero)?.concluida);
  const r = pers.get(etapa.numero)?.respostas ?? {};
  const varias = (portal.lojas ?? []).length > 1;

  return (
    <>
      <Titulo voltar={{ href: "/personalizacao", rotulo: "Dados da loja" }} titulo={`${posicao}. ${etapa.titulo}`} sub={etapa.descricao} />
      {feita && <div className="aviso ok mb" style={{ maxWidth: 720 }}>Etapa {feita} enviada ✓ Agora a etapa {posicao} de {ETAPAS.length}.</div>}
      {varias && <div className="aviso mb" style={{ maxWidth: 720 }}>Vocês têm {portal.lojas.map(exibirLoja).join(" e ")}. Quando a resposta for diferente em cada loja, escreva as duas. Ex.: &quot;{portal.lojas[0]}: … · {portal.lojas[1]}: …&quot;.</div>}
      {etapa.numero === 5 && <EquipeDaEtapa portalId={portal.id} demo={demo} />}
      <ArquivosDaEtapa portalId={portal.id} etapa={etapa.numero} />
      {etapa.numero === 7 && <KitNosDados portalId={portal.id} />}
      {/* Porta única: relatório só sobe nos Envios da loja; aqui é a leitura do que já entrou. */}
      {etapa.numero === 8 && <RelatoriosRecebidos portalId={portal.id} lojas={portal.lojas ?? []} aoMudar={setArquivos} />}
      {etapa.numero === 1 && <RelatoriosRecebidos portalId={portal.id} lojas={portal.lojas ?? []} tipos={["faturamento"]} />}
      <form
        className="card"
        style={{ maxWidth: 720 }}
        action={async (form) => {
          if (demo) { setErro("Aqui é só uma demonstração: no seu Hub, este botão salva a etapa e abre a próxima."); return; }
          setErro(""); setSalvando(true);
          try {
            await salvarEtapa(portal.id, etapa.numero, form, { semRelatorio: arquivos === 0 });
            await recarregar();
            // Na trilha, segue direto para a próxima etapa; no fim, volta para o resumo.
            router.push(naTrilha && seguinte ? `/personalizacao/etapa?n=${seguinte.numero}&feita=${posicao}` : `/personalizacao?salvo=${posicao}`);
          } catch (e) { setErro((e as Error).message); setSalvando(false); }
        }}
      >
        {etapa.campos.some((c) => c.dado) && (
          <p className="ajuda" style={{ marginTop: 0 }}>Nos números, marque se é um dado que você tem, uma estimativa ou se ainda não tem. Nada trava: o que faltar vira tarefa no seu Plano.</p>
        )}
        {etapa.campos.map((c) => <CampoEtapa key={c.id} c={c} r={r} padrao={c.id === "loja" ? portal.loja : ""} />)}
        {erro && <div className="aviso mt">{erro}</div>}
        <div className="linha mt"><button className="btn p" type="submit" disabled={salvando}>{salvando ? "Salvando…" : "Salvar etapa"}</button></div>
      </form>
    </>
  );
}

export default function Pagina() {
  return <Suspense fallback={<Carregando />}><Etapa /></Suspense>;
}
