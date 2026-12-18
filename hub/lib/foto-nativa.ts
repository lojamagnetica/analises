"use client";

// Foto do card feita pelo próprio navegador (SVG foreignObject): o PNG sai igual à prévia da tela,
// com as mesmas letras, espaços entre palavras, entrelinhas e espaçamento entre letras.
// O html2canvas redesenha o texto palavra por palavra e, em alguns celulares (iPhone), juntava
// as palavras e perdia o espaçamento. Ele fica só de reserva, se o navegador recusar a foto.

const dataUrls = new Map<string, Promise<string>>();
const paraDataUrl = (b: Blob) => new Promise<string>((ok, erro) => { const f = new FileReader(); f.onload = () => ok(String(f.result)); f.onerror = () => erro(f.error); f.readAsDataURL(b); });

/** Baixa um endereço e devolve como data URL (fotos, fundos e letras precisam estar dentro do SVG). */
function embutir(url: string): Promise<string> {
  if (/^(data|blob):/i.test(url) || !url.trim()) return Promise.resolve(url);
  let p = dataUrls.get(url);
  if (!p) {
    p = fetch(url).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.blob(); }).then(paraDataUrl);
    p.catch(() => dataUrls.delete(url));
    dataUrls.set(url, p);
  }
  return p;
}

const URL_CSS = /url\(\s*(["']?)([^"')]+)\1\s*\)/g;
/** Troca todo url(...) de um texto CSS pela versão embutida. Endereço que não abre fica de fora. */
async function embutirCss(css: string, base: string): Promise<string> {
  const achados = new Map<string, string>();
  for (const m of css.matchAll(URL_CSS)) {
    const bruto = m[2];
    if (/^(data|blob):/i.test(bruto) || bruto.startsWith("#") || achados.has(bruto)) continue;
    let abs = bruto;
    try { abs = new URL(bruto, base).href; } catch { /* fica como está */ }
    achados.set(bruto, await embutir(abs).catch(() => ""));
  }
  return css.replace(URL_CSS, (todo, _q, bruto: string) => (achados.has(bruto) ? (achados.get(bruto) ? `url("${achados.get(bruto)}")` : "none") : todo));
}

/** Fotografa o documento já montado (iframe) no tamanho do card e devolve o PNG. */
export async function fotografarDocumento(doc: Document, largura: number, altura: number): Promise<Blob> {
  const base = doc.baseURI || location.href;
  // CSS de todas as folhas (inclusive as que o editor mudou), com fotos e letras embutidas.
  const partes: string[] = [];
  for (const folha of Array.from(doc.styleSheets)) {
    try { partes.push(Array.from(folha.cssRules).map((r) => r.cssText).join("\n")); } catch { /* folha de outro site */ }
  }
  // :root dentro do SVG seria o próprio SVG; o card usa o <html> que vai junto.
  const css = (await embutirCss(partes.join("\n"), base)).replace(/:root\b/g, "html");

  const raiz = doc.documentElement.cloneNode(true) as HTMLElement;
  raiz.querySelectorAll("script,style,link,meta,title,iframe,object,embed,noscript").forEach((n) => n.remove());
  // Fotos em <img> e em style="background-image:url(...)".
  await Promise.all(Array.from(raiz.querySelectorAll<HTMLImageElement>("img")).map(async (img) => {
    const src = img.getAttribute("src"); if (!src) return;
    try { img.setAttribute("src", await embutir(new URL(src, base).href)); } catch { img.removeAttribute("src"); }
    img.removeAttribute("srcset"); img.removeAttribute("loading");
  }));
  await Promise.all(Array.from(raiz.querySelectorAll<HTMLElement>("[style*='url(']")).map(async (el) => {
    el.setAttribute("style", await embutirCss(el.getAttribute("style") ?? "", base));
  }));
  const head = raiz.querySelector("head") ?? raiz.insertBefore(doc.createElement("head"), raiz.firstChild);
  const st = doc.createElement("style"); st.textContent = css; head.appendChild(st);
  raiz.setAttribute("xmlns", "http://www.w3.org/1999/xhtml");
  raiz.style.width = `${largura}px`; raiz.style.height = `${altura}px`; raiz.style.overflow = "hidden";

  const xml = new XMLSerializer().serializeToString(raiz);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${largura}" height="${altura}"><foreignObject x="0" y="0" width="${largura}" height="${altura}">${xml}</foreignObject></svg>`;
  const img = new Image();
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  await img.decode();
  const cv = document.createElement("canvas"); cv.width = largura; cv.height = altura;
  const c = cv.getContext("2d")!;
  const pintar = () => { c.clearRect(0, 0, largura, altura); c.drawImage(img, 0, 0, largura, altura); };
  pintar(); await new Promise((r) => setTimeout(r, 250)); pintar(); // Safari só pinta as fotos na 2ª vez
  return await new Promise<Blob>((ok, erro) => { try { cv.toBlob((b) => (b ? ok(b) : erro(new Error("png"))), "image/png"); } catch (e) { erro(e as Error); } });
}
