// Teste de tela: o vídeo de boas-vindas é só do primeiro acesso (portal_entrada.video_visto_em é a fonte única).
// (a) loja que já assistiu não vê o vídeo em nenhuma tela; (b) loja nova vê uma vez e, depois de assistir, não vê mais;
// (c) o "assistido" da ficha da equipe bate com o que a loja vê. Rode com o site servido: node testes/video-uma-vez.mjs [porta]
import { createRequire } from "node:module";
import { lojaBase, simular } from "./simulado.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");

const BASE = `http://localhost:${process.argv[2] ?? 3100}/analises/portal`;
const ok = (c, msg) => { if (!c) throw new Error("FALHOU: " + msg); console.log("✓", msg); };
const browser = await chromium.launch({ channel: process.env.PW_CANAL });
const VISTO = "2026-12-19T10:03:47Z";

// Loja ainda na entrada (sem Diagnóstico, Dados da loja pela metade): é quem ainda tem o "Comece aqui" no menu.
function loja(visto) {
  const l = lojaBase({ diagnostico: false, video: true });
  l.tabelas.portal_entrada[0].video_visto_em = visto;
  l.tabelas.portal_entrada[0].dados_enviados_em = null;
  l.tabelas.personalizacao = l.tabelas.personalizacao.slice(0, 3);
  return l;
}
const rpcVideo = { marcar_video_visto: (_a, banco) => { const e = banco.tabelas.portal_entrada[0]; e.video_visto_em ??= new Date().toISOString(); return null; } };

async function abrir(l, extra = {}, usuario) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("erro na página:", e.message));
  const banco = await simular(page, { ...(usuario ? { usuario } : {}), tabelas: { ...l.tabelas, hub_config: [], ...extra }, rpc: rpcVideo });
  return { ctx, page, banco };
}
const semVideo = async (page) => (await page.locator("video, #video-boas-vindas").count()) === 0;

// (a) Loja que assistiu em 19/12: Início, Comece aqui e outra página sem o vídeo, e sem ser mandada ao Comece aqui.
{
  const { ctx, page } = await abrir(loja(VISTO));
  for (const rota of ["/inicio/", "/guia/", "/personalizacao/"]) {
    await page.goto(`${BASE}${rota}`);
    await page.waitForTimeout(1500);
    ok(!page.url().includes("/comece"), `(a) já assistiu: ${rota} não manda para o vídeo`);
    ok(await semVideo(page), `(a) já assistiu: ${rota} sem vídeo`);
  }
  ok(!(await page.getByText("Rever o vídeo").count()), "(a) nenhum link para rever o vídeo");
  await page.goto(`${BASE}/comece/`);
  await page.getByText("Você já assistiu ao vídeo de boas-vindas em 19/12/2026").waitFor();
  ok(await semVideo(page), "(a) Comece aqui (passo 4, a marca) abre sem o vídeo e diz quando assistiu");
  await ctx.close();
}

// (b) Loja nova: vê o vídeo uma vez; depois de assistir, não vê mais.
{
  const { ctx, page, banco } = await abrir(loja(null));
  await page.goto(`${BASE}/inicio/`);
  await page.waitForURL(/\/comece/);
  await page.locator("video").waitFor();
  ok(true, "(b) loja nova vai para o Comece aqui e vê o vídeo");
  await page.locator("video").evaluate((v) => v.dispatchEvent(new Event("ended")));
  await page.getByRole("button", { name: "Assisti, quero começar" }).click();
  await page.waitForURL(/\/personalizacao/);
  ok(!!banco.tabelas.portal_entrada[0].video_visto_em, "(b) assistir grava o registro na entrada da loja");
  await page.goto(`${BASE}/comece/`);
  await page.getByText("Você já assistiu ao vídeo de boas-vindas").waitFor();
  ok(await semVideo(page), "(b) depois de assistir, o Comece aqui não mostra mais o vídeo");
  await page.goto(`${BASE}/inicio/`);
  await page.waitForTimeout(1500);
  ok(!page.url().includes("/comece") && await semVideo(page), "(b) depois de assistir, o Início abre sem o vídeo");
  await ctx.close();
}

// (c) A ficha da equipe lê o mesmo registro: "assistido 19/12" para a loja que a loja vê como assistida.
{
  const l = loja(VISTO);
  const { ctx, page } = await abrir(l, {
    perfis: [{ id: "u-eq", nome: "Equipe Teste", email: "e@e.com", papel: "equipe", portal_id: null, aprova: true, monta: true, foto: null }],
  }, { id: "u-eq", email: "e@e.com" });
  await page.goto(`${BASE}/equipe/portal/?id=${l.portal}`);
  const linha = page.getByText(/assistido .*19\/12/);
  await linha.waitFor({ timeout: 15000 });
  ok(true, "(c) ficha da equipe: vídeo assistido em 19/12, o mesmo registro que esconde o vídeo da loja");
  await ctx.close();
}

// Falha ao ler a entrada não vira "não assistiu": mostra o erro, nunca o vídeo.
{
  const { ctx, page } = await abrir(loja(VISTO));
  await page.route("**/rest/v1/portal_entrada*", (r) => r.fulfill({ status: 500, contentType: "application/json", body: '{"message":"falhou"}' }));
  await page.goto(`${BASE}/inicio/`);
  await page.getByText("Não deu para abrir o Hub agora").waitFor({ timeout: 60000 });
  ok(await semVideo(page) && !page.url().includes("/comece"), "falha na leitura mostra o erro, nunca o vídeo");
  await ctx.close();
}
await browser.close();
