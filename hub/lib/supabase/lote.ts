// Meu dia e Lojas leem dezenas de tabelas ao abrir. Cada leitura ia sozinha até o servidor (e com uma pergunta de
// permissão do navegador antes). Aqui as leituras que saem juntas viram UM pedido à função "leituras", que faz todas
// lá perto do banco, com o acesso da própria pessoa, e devolve cada uma assim que fica pronta.
// Se a função falhar ou demorar, cada leitura segue direto, como sempre foi.
import { rpcDeLeitura } from "./pedidos.ts";

type Busca = (entrada: RequestInfo | URL, opcoes?: RequestInit) => Promise<Response>;
type Item = { url: string; opcoes?: RequestInit; ok: (r: Response) => void; falhou: (e: unknown) => void; feito?: boolean };

/** As telas que usam o pedido único. */
const TELAS = ["/empresa/cs", "/equipe/lojas"];
const ESPERA_MS = 8;
const MAXIMO = 90;
/** Sem nenhuma resposta neste tempo, as leituras seguem direto. */
export const PRAZO_MS = 6000;
const PAUSA_MS = 10 * 60_000;

const telaAtual = () => (typeof window === "undefined" ? "" : window.location.pathname);

export function buscaJunta(buscar: Busca, { tela = telaAtual, prazo = PRAZO_MS, agora = Date.now }: { tela?: () => string; prazo?: number; agora?: () => number } = {}): Busca {
  let fila: Item[] = [];
  let relogio: ReturnType<typeof setTimeout> | null = null;
  let pausadaAte = 0;

  const direto = (i: Item) => { if (i.feito) return; i.feito = true; buscar(i.url, i.opcoes).then(i.ok, i.falhou); };

  const enviar = async (itens: Item[]) => {
    if (itens.length < 3) { itens.forEach(direto); return; }
    const cab = new Headers(itens[0].opcoes?.headers);
    const base = itens[0].url.slice(0, itens[0].url.indexOf("/rest/v1/"));
    const parar = new AbortController();
    let espera = setTimeout(() => parar.abort(), prazo);
    try {
      const r = await buscar(`${base}/functions/v1/leituras`, {
        method: "POST", signal: parar.signal,
        headers: { "Content-Type": "application/json", Authorization: cab.get("authorization") ?? "", apikey: cab.get("apikey") ?? "" },
        body: JSON.stringify({ pedidos: itens.map((i) => {
          const h = new Headers(i.opcoes?.headers);
          return { u: i.url.slice(i.url.indexOf("/rest/v1/") + 9), m: (i.opcoes?.method ?? "GET").toUpperCase(), a: h.get("accept"), p: h.get("prefer"), r: h.get("range"), c: typeof i.opcoes?.body === "string" ? i.opcoes.body : null };
        }) }),
      });
      if (!r.ok || !r.body) throw new Error(`leituras: ${r.status}`);
      const leitor = r.body.pipeThrough(new TextDecoderStream()).getReader();
      let resto = "";
      for (;;) {
        const { done, value } = await leitor.read();
        clearTimeout(espera);
        if (done) break;
        espera = setTimeout(() => parar.abort(), prazo);
        const linhas = (resto + value).split("\n");
        resto = linhas.pop() ?? "";
        for (const l of linhas) {
          if (!l) continue;
          const x = JSON.parse(l) as { i: number; s: number; t: string | null; n: string | null; b: string };
          const item = itens[x.i];
          if (!item || item.feito) continue;
          if (!x.s) { direto(item); continue; } // esta não chegou ao banco: vai direto
          item.feito = true;
          const h = new Headers();
          if (x.t) h.set("content-type", x.t);
          if (x.n) h.set("content-range", x.n);
          const semCorpo = x.s === 204 || x.s === 304 || (item.opcoes?.method ?? "GET").toUpperCase() === "HEAD";
          item.ok(new Response(semCorpo ? null : x.b, { status: x.s, headers: h }));
        }
      }
      if (itens.some((i) => !i.feito)) throw new Error("leituras: resposta incompleta");
    } catch {
      pausadaAte = agora() + PAUSA_MS;
      itens.forEach(direto);
    } finally { clearTimeout(espera); }
  };

  const soltar = () => {
    if (relogio) clearTimeout(relogio);
    relogio = null;
    const agoraVai = fila; fila = [];
    for (let k = 0; k < agoraVai.length; k += MAXIMO) enviar(agoraVai.slice(k, k + MAXIMO));
  };

  return (entrada, opcoes) => {
    const metodo = (opcoes?.method ?? "GET").toUpperCase();
    const url = typeof entrada === "string" ? entrada : entrada instanceof URL ? entrada.href : null;
    const leitura = !!url && url.includes("/rest/v1/") && !opcoes?.signal
      && (((metodo === "GET" || metodo === "HEAD") && !url.includes("/rest/v1/rpc/")) || (metodo === "POST" && rpcDeLeitura(url)));
    if (!leitura || agora() < pausadaAte || !TELAS.some((t) => tela().includes(t))) return buscar(entrada, opcoes);
    return new Promise<Response>((ok, falhou) => {
      fila.push({ url: url!, opcoes, ok, falhou });
      relogio ??= setTimeout(soltar, ESPERA_MS);
    });
  };
}
