// Regras puras da leitura de arquivos do agente do Diagnóstico (sem dependências, para testar no Node).

/** Aviso padrão de arquivo que o agente NÃO leu (ou leu só em parte). Sempre começa com "não li o arquivo". */
export const naoLi = (nome: string, motivo: string) => `não li o arquivo ${nome} (${motivo}); pode ter dado que parece faltar`;

export const ehNaoLido = (aviso: string) => aviso.startsWith("não li o arquivo");

const VIDEOS = ["mp4", "mov", "avi", "mkv", "webm", "m4v", "3gp"];
export const ehVideo = (ext: string) => VIDEOS.includes(ext.toLowerCase());

/** O nome do arquivo dentro de um aviso "não li o arquivo X (…)". */
const nomeDoAviso = (aviso: string) => aviso.replace(/^não li o arquivo /, "").replace(/ \(.*$/s, "");

/** Junta ao "faltando" do Raio-X um item por arquivo que ficou sem leitura, no formato
 *  "não li o arquivo X; pode ter este dado". Não repete o que o Claude já escreveu sobre o mesmo arquivo. */
export function completarFaltando<T extends { faltando?: { item: string; para_que: string }[] }>(saida: T, avisos: string[]): T {
  const faltando = [...(saida.faltando ?? [])];
  for (const a of avisos.filter(ehNaoLido)) {
    const nome = nomeDoAviso(a);
    if (faltando.some((f) => f.item.includes(nome))) continue;
    faltando.push({ item: `Não li o arquivo ${nome}; pode ter este dado`, para_que: "Conferir o arquivo antes de pedir de novo à loja" });
  }
  return { ...saida, faltando };
}

/** Divide uma lista em grupos de no máximo `tam` itens (as imagens são lidas em grupos, em paralelo). */
export function grupos<T>(lista: T[], tam: number): T[][] {
  const r: T[][] = [];
  for (let i = 0; i < lista.length; i += tam) r.push(lista.slice(i, i + tam));
  return r;
}
