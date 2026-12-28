// Uma tela tem vários blocos, e cada um busca o que precisa: a mesma leitura saía até 7 vezes ao abrir o Meu dia.
// Aqui a leitura idêntica (mesmo endereço, mesma pessoa) feita junto ou logo em seguida usa a resposta que já está vindo.
// Qualquer gravação limpa tudo, antes e depois: o que foi salvo aparece na hora.

export const JANELA_MS = 2000;
/** Funções do banco que só leem (stable): valem como leitura. As outras contam como gravação. */
export const RPC_DE_LEITURA = ["lojas_situacao", "relatorios_por_loja"];
export const rpcDeLeitura = (url: string) => RPC_DE_LEITURA.some((n) => url.endsWith(`/rest/v1/rpc/${n}`));
type Busca = (entrada: RequestInfo | URL, opcoes?: RequestInit) => Promise<Response>;

export function buscaSemRepetir(buscar: Busca, agora: () => number = Date.now): Busca {
  const guardadas = new Map<string, { em: number; resposta: Promise<Response> }>();
  return async (entrada, opcoes) => {
    const metodo = (opcoes?.method ?? "GET").toUpperCase();
    const url = typeof entrada === "string" ? entrada : entrada instanceof URL ? entrada.href : null;
    const leitura = metodo === "GET" || metodo === "HEAD" || (metodo === "POST" && !!url && rpcDeLeitura(url));
    if (!leitura) {
      guardadas.clear();
      try { return await buscar(entrada, opcoes); } finally { guardadas.clear(); }
    }
    // Só as leituras das tabelas; login, arquivos e pedidos que podem ser cancelados seguem direto.
    if (!url || !url.includes("/rest/v1/") || opcoes?.signal) return buscar(entrada, opcoes);
    for (const [c, g] of guardadas) if (agora() - g.em > JANELA_MS) guardadas.delete(c);
    const chave = JSON.stringify([metodo, url, opcoes?.body ?? null, [...new Headers(opcoes?.headers)].sort()]);
    const achada = guardadas.get(chave);
    if (achada) return (await achada.resposta).clone();
    const resposta = buscar(entrada, opcoes);
    const esta = { em: agora(), resposta };
    guardadas.set(chave, esta);
    const soltar = () => { if (guardadas.get(chave) === esta) guardadas.delete(chave); };
    try {
      const r = await resposta;
      if (!r.ok) soltar(); // erro não se repete: a próxima tentativa vai ao banco
      return r.clone();
    } catch (e) { soltar(); throw e; }
  };
}
