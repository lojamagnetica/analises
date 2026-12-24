"use client";

// Kit de marca completo: as logos (todas as versões), a paleta, as fontes, o manual em PDF, as fotos e outros arquivos da loja.
// Arquivos no balde privado "relatorios", em <portal_id>/marca/. Tudo tem editar e excluir (com confirmação).
import { supabaseBrowser } from "@/lib/supabase/client";

export type TipoArquivo = "logo" | "fonte" | "manual" | "foto" | "outro";
export type ArquivoMarca = { id: string; portal_id: string; tipo: TipoArquivo; nome: string; arquivo: string; tamanho: number | null; ordem: number; created_at: string };
/** Cor da paleta oficial do kit (a ÚNICA cor editável); papel = qual papel ela faz nas peças (lib/marca-paleta). */
export type CorMarca = { nome: string; hex: string; papel?: "fundo" | "apoio" | "destaque" | "texto" | null };
export type FonteMarca = { nome: string; uso: string };
export type KitMarca = { portal_id: string; cores: CorMarca[]; fontes: FonteMarca[]; observacoes: string | null };

/** As caixas do kit, na ordem da página. */
export const TIPOS: { tipo: TipoArquivo; titulo: string; ajuda: string; aceita: string; imagem: boolean }[] = [
  { tipo: "logo", titulo: "Outras versões da logo", ajuda: "Todas as versões: principal, só o símbolo, horizontal, vertical, clara e escura. De preferência em PNG com fundo transparente.", aceita: "image/*,.svg,.pdf,.ai,.eps", imagem: true },
  { tipo: "manual", titulo: "Manual da marca", ajuda: "O PDF que a designer entregou, com as regras de uso da marca.", aceita: ".pdf,image/*", imagem: false },
  { tipo: "fonte", titulo: "Arquivos das fontes", ajuda: "Os arquivos das letras (.ttf, .otf), se você tiver.", aceita: ".ttf,.otf,.woff,.woff2,.zip", imagem: false },
  { tipo: "foto", titulo: "Fotos da marca", ajuda: "Fotos da loja, da fachada, da equipe e dos produtos que mostram a cara da marca.", aceita: "image/*", imagem: true },
  { tipo: "outro", titulo: "Outros arquivos", ajuda: "Padronagem, ícones, papelaria, etiqueta, sacola, cartão… o que fizer parte do kit.", aceita: "*", imagem: true },
];

const sb = () => supabaseBrowser();
const BALDE = "relatorios";
const LIMITE = 25 * 1024 * 1024;

export async function buscarKitMarca(portalId: string) {
  const [a, k] = await Promise.all([
    sb().from("loja_marca_arquivos").select("*").eq("portal_id", portalId).order("ordem").order("created_at"),
    sb().from("loja_marca_kit").select("*").eq("portal_id", portalId).limit(1),
  ]);
  const arquivos = (a.data ?? []) as ArquivoMarca[];
  const kit = ((k.data?.[0] as KitMarca | undefined) ?? { portal_id: portalId, cores: [], fontes: [], observacoes: null });
  // Miniaturas: um link temporário para cada imagem.
  const caminhos = arquivos.filter((x) => ehImagem(x.arquivo)).map((x) => x.arquivo);
  const links: Record<string, string> = {};
  if (caminhos.length) {
    // Sem miniatura a lista continua aparecendo (só com o tipo do arquivo).
    try {
      const { data } = await sb().storage.from(BALDE).createSignedUrls(caminhos, 3600);
      (Array.isArray(data) ? data : []).forEach((d) => { if (d.path && d.signedUrl) links[d.path] = d.signedUrl; });
    } catch { /* segue sem miniatura */ }
  }
  return { arquivos, kit, links };
}

export const ehImagem = (caminho: string) => /\.(png|jpe?g|webp|gif|svg)$/i.test(caminho);
export const extensao = (caminho: string) => (caminho.split(".").pop() ?? "").toUpperCase();

/** Sobe um arquivo do kit e já cria a linha com o nome do arquivo (a loja pode renomear depois). */
export async function subirArquivoMarca(portalId: string, tipo: TipoArquivo, arquivo: File, ordem: number) {
  if (arquivo.size > LIMITE) throw new Error(`"${arquivo.name}" passa de 25 MB.`);
  const limpo = arquivo.name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.-]+/g, "_").slice(-80);
  const caminho = `${portalId}/marca/${tipo}/${Date.now()}__${limpo}`;
  const up = await sb().storage.from(BALDE).upload(caminho, arquivo, { upsert: false });
  if (up.error) throw new Error("Não deu para subir o arquivo. Confira a internet e tente de novo.");
  const nome = arquivo.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim() || arquivo.name;
  const { data, error } = await sb().from("loja_marca_arquivos").insert({ portal_id: portalId, tipo, nome, arquivo: caminho, tamanho: arquivo.size, ordem }).select("*").single();
  if (error || !data) { await sb().storage.from(BALDE).remove([caminho]); throw new Error(error?.message ?? "O arquivo não entrou no kit."); }
  return data as ArquivoMarca;
}

export async function renomearArquivoMarca(id: string, nome: string) {
  const { error } = await sb().from("loja_marca_arquivos").update({ nome }).eq("id", id);
  if (error) throw new Error(error.message);
}

export async function excluirArquivoMarca(a: ArquivoMarca) {
  await sb().storage.from(BALDE).remove([a.arquivo]);
  const { error } = await sb().from("loja_marca_arquivos").delete().eq("id", a.id);
  if (error) throw new Error(error.message);
}

/** Baixa o arquivo com o nome que a loja deu. */
export async function baixarArquivoMarca(a: ArquivoMarca) {
  const ext = a.arquivo.split(".").pop() ?? "";
  const { data } = await sb().storage.from(BALDE).createSignedUrl(a.arquivo, 300, { download: `${a.nome}.${ext}` });
  if (data?.signedUrl) window.open(data.signedUrl, "_blank", "noopener");
}

/** Abre o arquivo para ver (o manual em PDF, por exemplo). */
export async function abrirArquivoMarca(a: ArquivoMarca) {
  const { data } = await sb().storage.from(BALDE).createSignedUrl(a.arquivo, 300);
  if (data?.signedUrl) window.open(data.signedUrl, "_blank", "noopener");
}

/** Salva a marca inteira de uma vez (editor único): a identidade do Montador (logo, perfil, letra e as cores dos papéis,
 *  que saem da paleta) e o kit (paleta, fontes, observações). Confere a gravação: sem linha, é erro. */
export async function salvarMarca(portalId: string, identidade: object, kit: Pick<KitMarca, "cores" | "fontes" | "observacoes">) {
  const { data, error } = await sb().from("loja_marca_kit")
    .upsert({ portal_id: portalId, identidade, cores: kit.cores, fontes: kit.fontes, observacoes: kit.observacoes, updated_at: new Date().toISOString() }, { onConflict: "portal_id" }).select("portal_id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Não salvou: nada mudou no banco.");
}

export async function salvarKitMarca(kit: KitMarca) {
  const { error } = await sb().from("loja_marca_kit").upsert({ ...kit, updated_at: new Date().toISOString() }, { onConflict: "portal_id" });
  if (error) throw new Error(error.message);
}

/** Baixa a imagem do kit como arquivo, para mandar a logo para o Montador. */
export async function arquivoDaLogo(a: ArquivoMarca): Promise<File> {
  const { data, error } = await sb().storage.from(BALDE).download(a.arquivo);
  if (error || !data) throw new Error("Não deu para abrir a logo.");
  return new File([data], a.arquivo.split("/").pop() ?? "logo.png", { type: data.type || "image/png" });
}

export const tamanhoLegivel = (b: number | null) => b == null ? "" : b > 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round(b / 1024))} KB`;
