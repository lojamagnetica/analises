"use client";

// Foto da peça no card: a original e a tratada (manequim invisível) ficam guardadas em loja_fotos_peca,
// com os arquivos no balde privado "relatorios", em <portal_id>/pecas/<id>/.
import { supabaseBrowser } from "@/lib/supabase/client";
import { acertarFundo, borda, cortada, corDoFundo, encaixar, fundoLiso, recortar } from "@/lib/foto-peca-calculo";

export type FotoPeca = { id: string; portal_id: string; nome: string; original: string; tratada: string | null; escolha: "pendente" | "tratada" | "original"; created_at: string };
export type Tratada = { imagem: Blob; diferencas: string[]; conferida: boolean; restam?: number };
export type Resposta = Tratada | { recusa: string } | { semCota: true };
export type Situacao = { ligado: boolean; restam: number };

/** Fundo de produto quando a loja ainda não escolheu o dela na marca. */
export const FUNDO_PRODUTO = "#FEFAF1";
const BALDE = "relatorios";
const LIMITE = 25 * 1024 * 1024;
const sb = () => supabaseBrowser();

/** O tratamento está ligado e quantas fotos automáticas a loja ainda tem no mês?
 *  Sem a chave do serviço de imagem, a foto entra no card como sempre entrou. */
export async function situacaoDoTratamento(portalId: string): Promise<Situacao> {
  try {
    const { data, error } = await sb().functions.invoke("foto-manequim", { body: { consulta: true, portal_id: portalId } });
    return { ligado: !error && data?.ligado === true, restam: Number(data?.restam ?? 0) };
  } catch { return { ligado: false, restam: 0 }; }
}

/** O pedido pronto para a lojista fazer no ChatGPT dela, depois da cota do mês. */
export const pedidoChatGPT = (fundo: string) => `Transforme a foto que estou mandando numa foto de produto com efeito manequim invisível (ghost mannequin).
A peça deve parecer vestida num manequim invisível: com volume nos ombros, no busto, na cintura e no caimento, e com a parte de dentro do decote aparecendo.
Tire a pessoa, o cabide, o manequim e tudo o que estiver em volta.
NÃO MUDE NADA NA PEÇA: mesma cor, mesma estampa no mesmo lugar, mesmo decote, mesmas mangas, mesmo comprimento, mesmos botões, costuras, detalhes e tecido. Não invente etiqueta, logo ou texto.
Peça inteira, de frente, no centro, com espaço em volta e luz suave.
Fundo liso de uma cor só, ${fundo}, sem sombra e sem degradê.
Imagem em pé, na proporção 4:5.`;

export async function fundoDaLoja(portalId: string) {
  const { data } = await sb().from("loja_marca_kit").select("identidade").eq("portal_id", portalId).maybeSingle();
  const cor = (data?.identidade as { fundo_produto?: string } | null)?.fundo_produto ?? "";
  return /^#[0-9a-f]{6}$/i.test(cor) ? cor : FUNDO_PRODUTO;
}

/** A foto que a lojista fez no ChatGPT: mesmo acabamento da automática (fundo da marca, centro e margem). */
export async function acabarFeitaFora(f: File, fundo: string): Promise<Tratada> {
  const r = await acabar(f, fundo);
  return { imagem: r.imagem, diferencas: r.problema ? [r.problema] : [], conferida: false };
}

const abrir = (b: Blob) => new Promise<HTMLImageElement>((ok, falha) => {
  const im = new Image(), u = URL.createObjectURL(b);
  im.onload = () => { URL.revokeObjectURL(u); ok(im); };
  im.onerror = () => { URL.revokeObjectURL(u); falha(new Error("Não consegui abrir a foto.")); };
  im.src = u;
});
const emJpeg = (c: HTMLCanvasElement, q: number) => new Promise<Blob>((ok, falha) => c.toBlob((b) => (b ? ok(b) : falha(new Error("Não consegui gerar a foto."))), "image/jpeg", q));

const pixels = async (f: Blob, max: number) => {
  const im = await abrir(f), k = Math.min(1, max / Math.max(im.width, im.height));
  const c = document.createElement("canvas"); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
  const x = c.getContext("2d", { willReadFrequently: true })!; x.drawImage(im, 0, 0, c.width, c.height);
  return { c, x, px: x.getImageData(0, 0, c.width, c.height) };
};
/** A foto já tem fundo liso e claro (fornecedor): dá para só tirar o fundo, de graça. */
export const jaTemFundoLiso = async (f: Blob) => fundoLiso((await pixels(f, 600)).px);

/** A peça solta, sem fundo (PNG em data URL), para os modelos com várias peças. null: a foto não tem fundo liso. */
export async function soltarPeca(f: Blob): Promise<string | null> {
  const { c, x, px } = await pixels(f, 1300);
  // PNG que já vem sem fundo (feito fora): fica como está.
  let vazios = 0;
  for (const p of [0, c.width - 1, (c.height - 1) * c.width, c.height * c.width - 1]) if (px.data[p * 4 + 3] < 10) vazios++;
  if (vazios === 4) return c.toDataURL("image/png");
  // Fundo levado a uma cor só (a dele mesmo) antes de tirar: vale para a tratada, com o fundo da marca, e para a do fornecedor.
  // Acerta primeiro: um degradê leve de estúdio vira fundo liso; coisa no fundo continua aparecendo na borda.
  if (!acertarFundo(px, borda(px).cor)) return null;
  const fundo = corDoFundo(px);
  if (!fundo) return null;
  const caixa = recortar(px, fundo);
  if (!caixa) return null;
  x.putImageData(px, 0, 0);
  const o = document.createElement("canvas"); o.width = caixa.w; o.height = caixa.h;
  o.getContext("2d")!.drawImage(c, caixa.x, caixa.y, caixa.w, caixa.h, 0, 0, caixa.w, caixa.h);
  return o.toDataURL("image/png");
}

/** Cópia menor (até 2048 px) só para mandar tratar. A original guardada não muda. */
async function paraTratar(f: File) {
  const im = await abrir(f), k = Math.min(1, 2048 / Math.max(im.width, im.height));
  const c = document.createElement("canvas"); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
  c.getContext("2d")!.drawImage(im, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.92).split(",")[1];
}

/** Fundo na cor exata da marca, peça no centro e margem padrão, em 1080 x 1350 (dobro quando a imagem tem tamanho). */
async function acabar(b: Blob, fundo: string): Promise<{ imagem: Blob; problema: string }> {
  const im = await abrir(b);
  const c = document.createElement("canvas"); c.width = im.width; c.height = im.height;
  const x = c.getContext("2d", { willReadFrequently: true })!; x.drawImage(im, 0, 0);
  const px = x.getImageData(0, 0, c.width, c.height);
  const caixa = acertarFundo(px, fundo);
  // Sombra ou vinheta no fundo: fica como veio, com aviso. Limpar à força comeria a beirada da peça.
  if (!caixa || borda(px).lisa < 0.9) return { imagem: await emJpeg(c, 0.93), problema: "O fundo não saiu liso" };
  x.putImageData(px, 0, 0);
  const s = im.width >= 1500 ? 1.5 : 1;
  const o = document.createElement("canvas"); o.width = 1080 * s; o.height = 1350 * s;
  const y = o.getContext("2d")!; y.fillStyle = fundo; y.fillRect(0, 0, o.width, o.height); y.imageSmoothingQuality = "high";
  const p = encaixar(caixa, o.width, o.height);
  y.drawImage(c, caixa.x, caixa.y, caixa.w, caixa.h, p.x, p.y, p.w, p.h);
  return { imagem: await emJpeg(o, 0.93), problema: cortada(caixa, c.width, c.height) ? "A peça ficou cortada na borda da foto" : "" };
}

/** Guarda a original e cria o cadastro da foto. */
export async function guardarOriginal(portalId: string, f: File): Promise<FotoPeca> {
  if (f.size > LIMITE) throw new Error("A foto passa de 25 MB.");
  const id = crypto.randomUUID();
  const ext = (f.name.match(/\.(\w{2,5})$/)?.[1] ?? "jpg").toLowerCase();
  const caminho = `${portalId}/pecas/${id}/original.${ext}`;
  const up = await sb().storage.from(BALDE).upload(caminho, f, { upsert: false, contentType: f.type || undefined });
  if (up.error) throw new Error("Não deu para guardar a foto original. Confira a internet e tente de novo.");
  const nome = f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim() || "Peça";
  const { data, error } = await sb().from("loja_fotos_peca").insert({ id, portal_id: portalId, nome, original: caminho, escolha: "pendente" }).select("*").single();
  if (error || !data) { await sb().storage.from(BALDE).remove([caminho]); throw new Error("Não deu para guardar a foto original."); }
  return data as FotoPeca;
}

export async function tratarFoto(foto: FotoPeca, f: File, corrigir: string[] = []): Promise<Resposta> {
  const { data, error } = await sb().functions.invoke("foto-manequim", { body: { foto_id: foto.id, imagem: await paraTratar(f), corrigir } });
  if (error) {
    const corpo = await (error as { context?: Response }).context?.json?.().catch(() => null);
    if (corpo?.sem_cota) return { semCota: true };
    throw new Error(corpo?.erro ?? "Não consegui tratar a foto agora. Tente de novo ou use a original.");
  }
  if (data?.recusa) return { recusa: String(data.recusa) };
  if (!data?.imagem) throw new Error(data?.erro ?? "A imagem não saiu desta vez.");
  const bruto = Uint8Array.from(atob(data.imagem), (c) => c.charCodeAt(0));
  const r = await acabar(new Blob([bruto], { type: data.tipo ?? "image/png" }), data.fundo ?? FUNDO_PRODUTO);
  return { imagem: r.imagem, diferencas: [...(data.diferencas ?? []), ...(r.problema ? [r.problema] : [])], conferida: data.conferida !== false, restam: Number(data.restam ?? 0) };
}

/** A escolha da loja. A tratada só é guardada aqui, depois do ok dela. */
export async function escolherFoto(foto: FotoPeca, tratada: Blob | null) {
  let caminho: string | null = null;
  if (tratada) {
    caminho = `${foto.portal_id}/pecas/${foto.id}/tratada-${Date.now()}.jpg`;
    const up = await sb().storage.from(BALDE).upload(caminho, tratada, { upsert: false, contentType: "image/jpeg" });
    if (up.error) throw new Error("Não deu para guardar a foto tratada. Tente de novo.");
  }
  const { data, error } = await sb().from("loja_fotos_peca")
    .update({ escolha: tratada ? "tratada" : "original", ...(caminho ? { tratada: caminho } : {}), updated_at: new Date().toISOString() }).eq("id", foto.id).select("id");
  if (error || !data?.length) { if (caminho) await sb().storage.from(BALDE).remove([caminho]); throw new Error("Não salvou a sua escolha. Tente de novo."); }
}

/** As peças com foto aprovada, para usar de novo em outro card sem tratar outra vez. */
export async function listarPecas(portalId: string) {
  const { data, error } = await sb().from("loja_fotos_peca").select("*").eq("portal_id", portalId).eq("escolha", "tratada").order("created_at", { ascending: false }).limit(60);
  if (error) throw new Error("Não consegui abrir as suas peças.");
  const fotos = (data ?? []) as FotoPeca[], links: Record<string, string> = {};
  const caminhos = fotos.flatMap((f) => (f.tratada ? [f.tratada] : []));
  if (caminhos.length) {
    const r = await sb().storage.from(BALDE).createSignedUrls(caminhos, 3600);
    (Array.isArray(r.data) ? r.data : []).forEach((d) => { if (d.path && d.signedUrl) links[d.path] = d.signedUrl; });
  }
  return { fotos, links };
}
export async function baixarFoto(caminho: string, nome: string): Promise<File> {
  const { data, error } = await sb().storage.from(BALDE).download(caminho);
  if (error || !data) throw new Error("Não consegui abrir a foto.");
  return new File([data], `${nome}.jpg`, { type: data.type || "image/jpeg" });
}
export async function renomearPeca(id: string, nome: string) {
  const { data, error } = await sb().from("loja_fotos_peca").update({ nome, updated_at: new Date().toISOString() }).eq("id", id).select("id");
  if (error || !data?.length) throw new Error("Não salvou o nome.");
}
export async function excluirPeca(f: FotoPeca) {
  const { data, error } = await sb().from("loja_fotos_peca").delete().eq("id", f.id).select("id");
  if (error || !data?.length) throw new Error("Não consegui excluir a peça.");
  await sb().storage.from(BALDE).remove([f.original, ...(f.tratada ? [f.tratada] : [])]);
}
