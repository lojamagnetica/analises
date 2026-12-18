"use client";

// Arquivos da loja (só a equipe vê): todo anexo enviado numa conversa da loja entra aqui sozinho, no envio,
// com quem mandou, quando e o caminho de volta para a mensagem de origem.
import Link from "next/link";
import { Icone } from "@/components/Icone";
import { Carregando, useDados } from "@/lib/hub";
import { anexosDaLoja, linkDaMensagem, type AnexoArquivado } from "@/lib/anexos-loja";
import { linkAnexo } from "@/lib/conversas";
import { dataHora } from "@/lib/formato";

const tamanho = (b: number | null) => (!b ? "" : b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const iconeDe = (t: string | null) => (t?.startsWith("image/") ? "insta" : t?.startsWith("video/") ? "video" : t?.includes("pdf") || t?.includes("csv") || t?.includes("sheet") ? "note" : "clip");

export function ArquivosDaLoja({ portalId }: { portalId: string }) {
  const { dados: r } = useDados(() => anexosDaLoja(portalId).catch(() => "erro" as const), [portalId]);
  const erro = r === "erro";
  const dados = r === "erro" ? null : r;
  const abrir = async (a: AnexoArquivado) => { const u = await linkAnexo(a.caminho); if (u) window.open(u, "_blank", "noopener"); };
  return (
    <>
      <h2 style={{ margin: "0 0 4px" }}>Arquivos da loja</h2>
      <p className="ajuda" style={{ marginTop: 0 }}>Tudo o que foi anexado na conversa desta loja entra aqui sozinho, no momento do envio.</p>
      {erro ? <div className="aviso">Não deu para abrir os arquivos agora. Atualize a página.</div>
        : !dados ? <Carregando />
        : !dados.length ? (
          <div className="card mudo" style={{ textAlign: "center", padding: 28 }}>
            <Icone nome="folder" />
            <p style={{ margin: "8px 0 0" }}>Nenhum arquivo ainda. Quando alguém anexar um arquivo na conversa desta loja, ele aparece aqui.</p>
          </div>
        ) : (
          <div className="arquivos-loja">
            {dados.map((a) => (
              <div key={a.id} className="arquivo-loja">
                <span className="arq-icone"><Icone nome={iconeDe(a.tipo)} /></span>
                <div style={{ minWidth: 0 }}>
                  <div className="arq-nome">{a.nome}</div>
                  <small className="mudo">Enviado por {a.enviado_por_nome || "equipe"} · {dataHora(a.enviado_em)}{tamanho(a.tamanho) ? ` · ${tamanho(a.tamanho)}` : ""}</small>
                </div>
                <div className="arq-acoes">
                  <button type="button" className="btn s peq" onClick={() => abrir(a)}>Abrir</button>
                  <Link className="btn s peq" href={linkDaMensagem(a)}>Ver a mensagem</Link>
                </div>
              </div>
            ))}
          </div>
        )}
    </>
  );
}
