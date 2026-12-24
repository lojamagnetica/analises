import pathlib, html, json, re
SP=pathlib.Path(__file__).parent
src=open(SP/'build.py',encoding='utf-8').read()
ns={}; exec(src.split("# ---- CSS")[0].replace('FONTS = "".join(','FONTS = "".join(') if False else "", ns)
# reimportar só os dados
import importlib.util
spec=importlib.util.spec_from_file_location('b', SP/'build.py'); 
MARCAS=[("gucci.jpg","Gucci"),("burberry.jpg","Burberry"),("farm.jpg","FARM Rio"),("loewe.jpg","Loewe"),("tiffany.jpg","Tiffany & Co."),("lv.jpg","Louis Vuitton"),("natura.jpg","Natura"),("renner.jpg","Renner"),("cea.jpg","C&A")]
FONTES=[
 ("Gucci","Campanha “Gucci Gift” com Mariah Carey, dirigida por Harmony Korine, num hotel preparado às pressas ao som de “All I Want for Christmas Is You” (nov/2026).",
  [("WWD","https://wwd.com/pop-culture/culture-news/mariah-carey-gucci-holiday-campaign-video-1239395541/"),("Variety","https://variety.com/2026/shopping/news/mariah-carey-gucci-campaign-all-i-want-for-christmas-is-you-1236937517/")]),
 ("Burberry","“Wrapped in Burberry: Celebrating 170 Years” (3/11/2026): filme de Harmony Korine em Longleat House com Pierce Brosnan e Fiona Shaw; cachecóis e tricôs personalizados com até 5 iniciais; vitrines viram casa de campo.",
  [("Burberry (oficial)","https://www.burberryplc.com/news/brand/2026/burberry-celebrates-the-festive-season"),("WWD","https://wwd.com/fashion-news/fashion-scoops/burberry-festive-campaign-pierce-brosnan-fiona-shaw-wu-lei-1239395256/")]),
 ("FARM Rio","Fim de ano 2026: coleção “Sou feliz e agradeço!” com Zeca Pagodinho (8 estampas + vinil, à venda em 4/12) e kit de Natal Dengo × FARM inspirado no caju. Atenção: a coleção com o Zeca é de fim de ano, não é chamada de “campanha de Natal”; o caju é.",
  [("Revista Business (Zeca)","https://revistabusiness.com.br/2026/12/03/farm-rio-lanca-colecao-em-parceria-com-zeca-pagodinho-e-disco-de-vinil-em-edicao-limitada/"),("Money Report (Dengo, caju)","https://www.moneyreport.com.br/negocios/dengo-e-farm-rio-lancam-colecao-de-natal-inspirada-no-caju/"),("GPS Brasília","https://gpsbrasilia.com.br/farm-rio-e-zeca-pagodinho-brasilidade/")]),
 ("Loewe","Coleção e campanha Disney Tim Burton’s “The Nightmare Before Christmas” (lançada em 12/11/2026), com filme e árvore gigante em Shibuya engolindo bolsas da marca.",
  [("FashionUnited","https://fashionunited.com/news/fashion/loewe-partners-with-tim-burton-on-capsule-inspired-by-the-nightmare-before-christmas/2026110975638"),("PurseBlog","https://www.purseblog.com/loewe/loewe-holiday-reimagines-the-nightmare-before-christmas/")]),
 ("Tiffany & Co.","“Love Is a Gift”, filme “You & Me” com Amanda Seyfried (28/10/2026): uma Blue Box marcada “December ’92” liga o Natal de hoje ao de 1992 por um enfeite Bird on a Rock.",
  [("Tiffany (oficial)","https://press.tiffany.com/tiffany-co-unveils-new-house-ambassador-amanda-seyfried-in-2026-holiday-film-you-me/"),("WWD","https://wwd.com/accessories-news/jewelry/amanda-seyfried-makes-tiffany-debut-holiday-film-about-love-1239387542/")]),
 ("Louis Vuitton","Holiday 2026 (5/11/2026), fotos de Oliver Hadlee Pearch: uma estação de trem na neve, nos cinco minutos antes da partida; guirlandas de trem nas árvores das lojas.",
  [("Luxury Daily","https://www.luxurydaily.com/louis-vuitton-presents-2026-holiday-campaign"),("The Impression","https://theimpression.com/louis-vuitton-holiday-2026-ad-campaign-review/")]),
 ("Natura","“Natal Natura, presente pra sempre”, filme “Ésse” (Umana/WPP): criança escreve a primeira carta à mão para a avó; papelaria nas lojas para o cliente escrever a carta junto com o presente.",
  [("Natura (blog oficial)","https://www.natura.com.br/blog/noticias/neste-natal-natura-resgata-o-afeto-das-cartas-escritas-a-mao"),("Grandes Nomes da Propaganda","https://grandesnomesdapropaganda.com.br/anunciantes/natura-lanca-filme-de-natal-esse-sobre-afeto-entre-neta-e-avo/")]),
 ("Renner","Campanha de Natal 2026 com Taís Araujo (Paim), sobre os dilemas de presentear, com humor e emoção; lojas, e-commerce, OOH e creators.",
  [("Meio & Mensagem","https://www.meioemensagem.com.br/comunicacao/tais-araujo-da-vida-aos-dilemas-de-presentear-na-renner"),("FFW","https://ffw.com.br/noticias/moda/tais-araujo-estrela-campanha-de-natal-2026-da-renner-que-une-humor-e-emocao/")]),
 ("C&A","“Se vestir é a festa” (LePub, 9/12/2026): a celebração começa na escolha do look, do provador à ceia; pílulas e creators no Instagram e TikTok.",
  [("Propmark","https://propmark.com.br/anunciantes/ca-lanca-campanha-de-natal-criada-pela-lepub/"),("Grandes Nomes da Propaganda","https://grandesnomesdapropaganda.com.br/mercado-digital/ca-destaca-moda-em-campanha-de-natal/")]),
]
LEGENDA="""Nenhuma delas precisou escrever “Feliz Natal”.

Contaram uma história. Criaram uma experiência. Marcaram a própria identidade.
A tua loja pode fazer o mesmo, no tamanho dela.

Salva esse post pra planejar o Natal de 2027 em outubro, não em dezembro.
Encaminha pro teu time: quem cuida do Instagram da loja 🚀

#varejodemoda #lojistas #posicionamento #lojamagnetica"""
FIXADO="""[CTA a definir pela Camilla]
Modelo: Comenta [PALAVRA] que eu te mando [entrega] no direct. Vale até [data]."""
pend=[m for f,m in MARCAS if not (SP/'img'/f).exists()]
pngs=sorted((SP/'png').glob('slide-*.png'))
cards="".join(f'<figure><img src="{p.name}" alt="Slide {i+1}" loading="lazy"><figcaption>{i+1:02d}</figcaption></figure>' for i,p in enumerate(pngs))
fontes="".join(f'<li><b>{html.escape(m)}</b><p>{html.escape(f)}</p><div class="links">{"".join(f"<a href=\"{u}\" target=\"_blank\" rel=\"noopener\">{html.escape(n)}</a>" for n,u in ls)}</div></li>' for m,f,ls in FONTES)
aviso=f'<div class="aviso"><b>{len(pend)} slides esperam o print da campanha.</b> Mande as imagens aqui na conversa, com o nome da marca; eu encaixo e republico neste mesmo link. Links para pegar cada imagem estão na lista de fontes.</div>' if pend else ''
page=f'''<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Natal sem Feliz Natal</title>
<meta name="claude:search" content="Página de entrega de um carrossel de Instagram sobre as marcas de moda, beleza e varejo que fizeram campanhas de Natal em 2026 sem o post genérico de Feliz Natal. Mostra os 12 slides em 4:5, a legenda, o comentário fixado e a lista de fontes de cada marca para conferência antes de postar.">
<style>
:root{{--bg:#ECEBE0;--fg:#090706;--muted:#5A4941;--bordo:#3A060A;--card:#F4F3EA;--line:#D8D4C6;--navy:#13273F}}
@media (prefers-color-scheme:dark){{:root:not([data-theme="light"]){{--bg:#14110f;--fg:#ECEBE0;--muted:#B8ADA2;--card:#1f1a17;--line:#3a322c;--bordo:#8f3a40;color-scheme:dark}}}}
:root[data-theme="dark"]{{--bg:#14110f;--fg:#ECEBE0;--muted:#B8ADA2;--card:#1f1a17;--line:#3a322c;--bordo:#8f3a40;color-scheme:dark}}
*{{box-sizing:border-box}}body{{margin:0;background:var(--bg);color:var(--fg);font:16px/1.5 Lato,"Helvetica Neue",Arial,sans-serif}}
.wrap{{max-width:1180px;margin:0 auto;padding-left:max(16px,env(safe-area-inset-left,0px));padding-right:max(16px,env(safe-area-inset-right,0px));padding-block:28px 56px;display:flex;flex-direction:column;gap:28px}}
h1{{font:600 clamp(24px,4vw,34px)/1.15 Outfit,Lato,sans-serif;letter-spacing:.01em;margin:0 0 6px;text-wrap:balance}}
.olho{{font-size:12px;letter-spacing:.2em;text-transform:uppercase;color:var(--bordo);font-weight:700;margin-bottom:10px}}
header p{{margin:0;color:var(--muted);max-width:68ch}}
.aviso{{background:var(--bordo);color:#ECEBE0;border-radius:10px;padding:12px 16px;max-width:80ch}}
.grade{{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,250px),1fr));gap:18px}}
figure{{margin:0;display:flex;flex-direction:column;gap:6px}}figure img{{width:100%;height:auto;display:block;box-shadow:0 6px 22px rgba(0,0,0,.18)}}
figcaption{{font-size:12px;letter-spacing:.15em;color:var(--muted)}}
.duas{{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:18px;align-items:start}}
.card{{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:18px;min-width:0;display:flex;flex-direction:column;gap:12px}}
.card h2{{margin:0;font:700 13px/1 Lato,sans-serif;letter-spacing:.18em;text-transform:uppercase;color:var(--bordo)}}
pre{{margin:0;white-space:pre-wrap;font:15px/1.55 Lato,sans-serif}}
button{{align-self:flex-start;font:700 13px Lato,sans-serif;letter-spacing:.06em;border:0;border-radius:999px;padding:9px 16px;background:var(--bordo);color:#ECEBE0;cursor:pointer}}
button:focus-visible{{outline:3px solid var(--navy);outline-offset:2px}}
ol{{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:14px;counter-reset:n}}
ol li{{counter-increment:n;padding:14px 16px;background:var(--card);border:1px solid var(--line);border-radius:12px}}
ol li b{{display:block;font:600 18px Outfit,Lato,sans-serif}}ol li b::before{{content:counter(n,decimal-leading-zero) "  ";color:var(--bordo);font-weight:700;font-size:13px;letter-spacing:.1em}}
ol li p{{margin:6px 0 8px;color:var(--fg)}}
.links{{display:flex;flex-wrap:wrap;gap:8px}}.links a{{font-size:13px;color:var(--bordo);border:1px solid var(--line);border-radius:999px;padding:4px 10px;text-decoration:none}}
</style></head><body><div class="wrap">
<header><div class="olho">Carrossel · Natal 2026 · @camillaribeiromentora</div><h1>As marcas que venceram o Natal sem dizer “Feliz Natal”</h1>
<p>Modelado da mecânica da ABSM: capa com a tese, um slide por marca com a imagem da campanha e uma frase, a lição para quem tem loja e o CTA. Formato 4:5, 1080×1350.</p></header>
{aviso}
<section class="grade">{cards}</section>
<section class="duas">
<div class="card"><h2>Legenda</h2><pre id="leg">{html.escape(LEGENDA)}</pre><button type="button" data-copy="leg">Copiar legenda</button></div>
<div class="card"><h2>Comentário fixado</h2><pre id="fix">{html.escape(FIXADO)}</pre><button type="button" data-copy="fix">Copiar comentário</button></div>
</section>
<section><div class="olho">Fontes para conferir antes de postar</div><ol>{fontes}</ol></section>
</div>
<script>
document.querySelectorAll('[data-copy]').forEach(b=>b.addEventListener('click',()=>{{const el=document.getElementById(b.dataset.copy),t=el.textContent,ok=()=>{{b.textContent='Copiado'}};
const sel=()=>{{const r=document.createRange();r.selectNodeContents(el);const s=getSelection();s.removeAllRanges();s.addRange(r);b.textContent='Selecionado: copie com Ctrl+C'}};
navigator.clipboard?navigator.clipboard.writeText(t).then(ok,sel):sel()}}));
</script></body></html>'''
(SP/'index.html').write_text(page,encoding='utf-8')
(SP/'legenda.txt').write_text(LEGENDA+'\n',encoding='utf-8')
(SP/'comentario-fixado.txt').write_text(FIXADO+'\n',encoding='utf-8')
md="# Fontes — carrossel Natal 2026 (marcas)\n\n"+"".join(f"## {m}\n{f}\n"+"".join(f"- [{n}]({u})\n" for n,u in ls)+"\n" for m,f,ls in FONTES)
(SP/'fontes.md').write_text(md,encoding='utf-8')
print('page ok, pendentes:',pend)
