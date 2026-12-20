"use client";

import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { moeda } from "@/lib/formato";
import { Excluir } from "@/components/Excluir";
import { useDados } from "@/lib/hub";
import { dataCurta, dia as dataBr } from "@/lib/formato";
import { abrirEnvio, excluirEnvio, listarEnvios, subirEnvio, type Envio } from "@/lib/rotina";
import { semanaDoDia } from "@/lib/envios";
import { somarDias } from "@/lib/acoes-mes";
import { exibirLoja } from "@/lib/nome-loja";

const mb = (n: number) => `${(n / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
/** Até três arquivos por dia: o que o sistema da loja entrega no fechamento (ex.: o resumo do caixa e o relatório de vendas do dia). */
const SLOTS = [{ chave: "caixa_1", titulo: "Arquivo 1" }, { chave: "caixa_2", titulo: "Arquivo 2" }, { chave: "caixa_3", titulo: "Arquivo 3" }];

/** Quem tem sistema sobe os arquivos do caixa do dia (até 2). Quem não tem digita os números no formulário acima. */
/** soEnviar: login de vendedora, só sobe o que falta (sem trocar nem excluir). */
export function ArquivosDoCaixa({ portalId, dia, loja, soEnviar = false }: { portalId: string; dia: string; loja: string; soEnviar?: boolean }) {
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState("");
  // Retorno do envio: o Hub lê o arquivo na hora (porteiro arquivo-recebido) e lança o caixa e o pós-venda.
  const [retorno, setRetorno] = useState<{ ok: boolean; texto: string } | null>(null);
  const [esperando, setEsperando] = useState<{ antes: string; desde: number } | null>(null);
  useEffect(() => { setRetorno(null); setEsperando(null); }, [portalId, loja, dia]);
  useEffect(() => {
    if (!esperando) return;
    const t = setInterval(async () => {
      const { data } = await supabaseBrowser().from("loja_caixa").select("loja, faturamento, vendas, obs").eq("portal_id", portalId).eq("dia", dia);
      const agora = JSON.stringify(data ?? []);
      if (agora !== esperando.antes && (data ?? []).length) {
        const c = (data ?? []).find((x) => (x.loja ?? "") === loja) ?? (data ?? [])[0];
        const outra = loja && c.loja && c.loja !== loja;
        setRetorno({ ok: true, texto: `Recebido e lido: caixa de ${dataBr(dia)} lançado${c.loja ? ` na ${exibirLoja(c.loja)}` : ""}, ${moeda(Number(c.faturamento))} em ${c.vendas} ${c.vendas === 1 ? "venda" : "vendas"}.${outra ? " O arquivo era dessa loja e o Hub passou para ela." : ""} A meta do Início e do app das vendedoras já conta este dia, e o pós-venda das clientes com nome vai para o Meu dia de cada vendedora.` });
        setEsperando(null);
      } else if (Date.now() - esperando.desde > 4 * 60 * 1000) {
        setRetorno({ ok: false, texto: "Arquivo guardado. O Hub ainda está lendo: em alguns minutos o caixa e o pós-venda aparecem. Se não aparecer, confira se é a lista de vendas do dia com o nome das clientes." });
        setEsperando(null);
      }
    }, 10000);
    return () => clearInterval(t);
  }, [esperando, portalId, dia, loja]);
  const { dados, recarregar } = useDados(() => listarEnvios(portalId, loja, dia), [portalId, loja, dia]);
  if (!dados) return null;

  async function enviar(slot: string, arquivo: File, antigo?: Envio) {
    setOcupado(slot); setErro(""); setRetorno(null);
    try {
      const { data: antes } = await supabaseBrowser().from("loja_caixa").select("loja, faturamento, vendas, obs").eq("portal_id", portalId).eq("dia", dia);
      await subirEnvio(portalId, loja, dia, slot, arquivo);
      // Dia já lançado: o Hub não troca os números (só relê o pós-venda); refazer é pelo botão "Ler os arquivos de novo".
      if ((antes ?? []).some((x) => (x.loja ?? "") === loja)) setRetorno({ ok: true, texto: `Arquivo guardado. O caixa de ${dataBr(dia)} já estava lançado, então os números ficaram como estavam; o pós-venda das clientes com nome vai para o Meu dia das vendedoras. Para refazer o dia pelo arquivo, use o botão "Refazer pelos arquivos anexados", logo abaixo.` });
      else setEsperando({ antes: JSON.stringify(antes ?? []), desde: Date.now() });
      if (antigo) await excluirEnvio(antigo.caminho);
      recarregar();
    } catch (e) { setErro((e as Error).message); } finally { setOcupado(""); }
  }

  return (
    <div className="card mb">
      <div className="linha entre" style={{ flexWrap: "wrap", gap: 8 }}>
        <h3 style={{ margin: 0 }}>Arquivos do caixa de {dataBr(dia)}</h3>
        <span className={`selo ${dados.length ? "feito" : "espera"}`}>{dados.length ? `${dados.length} de 3 enviados` : "nenhum enviado"}</span>
      </div>
      {/* Loja com mais de uma marca: deixa claro para qual loja o arquivo vai (MILA, 15/12/2026). */}
      {loja && <div className="aviso mt" style={{ fontSize: "var(--fs-texto)" }}>Você está enviando o caixa da <b>{loja.toUpperCase()}</b>. É outra loja? Troque a loja no formulário acima antes de subir.</div>}
      <p className="ajuda" style={{ margin: "4px 0 0" }}>Já fecha o caixa no sistema? Então é só subir até 3 arquivos do fechamento do dia (PDF, Excel ou foto) com todas as informações: o Hub lê e lança o dia sozinho. O dia só conta como feito quando os números entram no Hub (com a data, a hora e quem lançou); enquanto isso, aparece como &quot;arquivo enviado, aguardando lançar&quot;. Suba sempre a lista de vendas com o nome das clientes: é dela que sai o pós-venda das vendedoras. Não tem sistema? Digite os números no formulário acima.</p>
      {SLOTS.map((s) => {
        const e = dados.find((x) => x.slot === s.chave);
        return (
          <div key={s.chave} className="linha entre" style={{ gap: 12, flexWrap: "wrap", padding: "10px 0", borderTop: "1px solid var(--line)" }}>
            <div style={{ flex: "1 1 240px", minWidth: 0 }}>
              <div>{s.titulo}</div>
              <div className="ajuda" style={{ margin: 0 }}>{e ? `${e.nome} · ${mb(e.tamanho)} · enviado em ${dataCurta(e.em)}` : "Ainda não enviado."}</div>
            </div>
            <div className="linha" style={{ gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              {e && <button type="button" className="btn s peq" onClick={() => abrirEnvio(e.caminho)}>Abrir</button>}
              {!(soEnviar && e) && <label className="btn s peq" style={{ cursor: ocupado ? "wait" : "pointer", margin: 0 }}>
                {ocupado === s.chave ? "Enviando…" : e ? "Trocar" : "Subir arquivo"}
                <input type="file" hidden disabled={!!ocupado} accept=".pdf,.xlsx,.xls,.csv,application/pdf,image/*"
                  onChange={(ev) => { const f = ev.target.files?.[0]; ev.target.value = ""; if (f) enviar(s.chave, f, e); }} />
              </label>}
              {e && !soEnviar && <Excluir pergunta={`Excluir o arquivo "${e.nome}"?`} fazer={() => excluirEnvio(e.caminho)} aoFim={recarregar} />}
            </div>
          </div>
        );
      })}
      {esperando && <div className="aviso mt" role="status">Arquivo recebido. O Hub está lendo agora e lança o caixa e o pós-venda em 1 ou 2 minutos.</div>}
      {retorno && <div className={`aviso mt${retorno.ok ? " ok" : ""}`} role="status">{retorno.texto}</div>}
      {erro && <div className="aviso mt" role="alert">{erro}</div>}
    </div>
  );
}

/** Na página de Envios: em quais dias da semana a loja já mandou os arquivos do caixa. */
export function ArquivosDaSemana({ portalId, loja, hoje }: { portalId: string; loja: string; hoje: string }) {
  const { de } = semanaDoDia(hoje);
  const dias = [0, 1, 2, 3, 4, 5].map((i) => somarDias(de, i));
  const { dados } = useDados(async () => Promise.all(dias.map(async (d) => ({ d, n: (await listarEnvios(portalId, loja, d)).length }))), [portalId, loja, de]);
  if (!dados) return null;
  const ROT = ["seg", "ter", "qua", "qui", "sex", "sáb"];
  return (
    <p className="ajuda" style={{ margin: "8px 0 0" }}>
      Arquivos do caixa: {dados.map((x, i) => <span key={x.d} style={{ marginRight: 10 }}>{ROT[i]} {x.n ? `✓${x.n}` : x.d <= hoje ? "–" : ""}</span>)}
    </p>
  );
}
