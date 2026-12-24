#!/usr/bin/env python3
"""Gera render.html (um slide 1080x1350 por marca) para o carrossel
"As marcas que venceram o Natal sem dizer Feliz Natal" — @camillaribeiromentora.
Identidade pessoal (16/12/2026): off-white #ECEBE0, bordô #3A060A, Mystic Navy #13273F,
taupe #5A4941, preto #090706; Outfit (títulos) + Lato (textos)."""
import base64, pathlib, json, html

SP = pathlib.Path(__file__).parent
IMG = SP / "img"

def uri(p, mime=None):
    p = pathlib.Path(p)
    mime = mime or {"jpg": "image/jpeg", "jpeg": "image/jpeg", "png": "image/png", "woff": "font/woff"}[p.suffix[1:]]
    return f"data:{mime};base64," + base64.b64encode(p.read_bytes()).decode()

FONTS = "".join(
    f"@font-face{{font-family:'{fam}';font-weight:{w};src:url({uri(SP/'fonts'/f)}) format('woff')}}"
    for fam, w, f in [("Lato", 400, "lato-latin-400-normal.woff"), ("Lato", 700, "lato-latin-700-normal.woff"),
                      ("Outfit", 300, "outfit-latin-300-normal.woff"), ("Outfit", 600, "outfit-latin-600-normal.woff")])

# ---- conteúdo -------------------------------------------------------------
TESE_1 = "Elas não postaram “Feliz Natal”."
TESE_2 = "Elas venderam o Natal inteiro."

MARCAS = [
    # (arquivo da imagem, marca, frase, nota curta do que é a imagem)
    ("gucci.jpg",   "Gucci",         "Trouxe a Rainha do Natal pra dentro da marca.",            "Mariah Carey no hotel do filme de Harmony Korine"),
    ("burberry.jpg","Burberry",      "Embrulhou 170 anos num cachecol com as suas iniciais.",    "Fiona Shaw e Pierce Brosnan em Longleat House"),
    ("farm.jpg",    "FARM Rio",      "Pôs caju no Natal e Zeca Pagodinho na estampa.",           "coleção com Zeca Pagodinho ou kit Dengo de caju"),
    ("loewe.jpg",   "Loewe",         "Fez do Natal um filme do Tim Burton.",                     "árvore gigante em Shibuya ou campanha Nightmare Before Christmas"),
    ("tiffany.jpg", "Tiffany & Co.", "Ligou dois Natais com um único enfeite de árvore.",        "Amanda Seyfried com a Blue Box “December ’92”"),
    ("lv.jpg",      "Louis Vuitton", "Vendeu os cinco minutos antes de o trem partir.",          "estação de trem na neve, campanha Holiday 2026"),
    ("natura.jpg",  "Natura",        "Entregou papel de carta junto com o presente.",            "cena do filme “Ésse” ou papelaria nas lojas"),
    ("renner.jpg",  "Renner",        "Fez do dilema do presente uma novela com Taís Araujo.",    "Taís Araujo na campanha de Natal"),
    ("cea.jpg",     "C&A",           "Fez da escolha do look a própria festa.",                  "campanha “Se vestir é a festa”"),
]

LICAO = [
    ("", "A loja que só posta “Feliz Natal” some no feed."),
    ("b", "A que transforma o Natal em história, experiência e identidade, vende."),
]
LICAO_PE = "Posicionamento e experiência. Os dois pilares que o Método Loja Magnética trabalha o ano inteiro."

CTA = "[CTA a definir]"
HANDLE = "@camillaribeiromentora"
TOTAL = 2 + len(MARCAS) + 1

# ---- CSS ------------------------------------------------------------------
CSS = FONTS + """
*{margin:0;padding:0;box-sizing:border-box}
body{background:#777;font-family:'Lato',Arial,sans-serif}
.r{width:1080px;height:1350px;margin:0 0 20px}
.slide{position:relative;width:1080px;height:1350px;overflow:hidden;background:#ECEBE0;color:#090706;-webkit-font-smoothing:antialiased}
.handle{position:absolute;left:60px;bottom:52px;font:400 22px/1 'Lato';letter-spacing:5px;text-transform:uppercase;color:#5A4941}
.num{position:absolute;right:60px;bottom:52px;font:400 22px/1 'Lato';letter-spacing:5px;color:#5A4941;font-variant-numeric:tabular-nums}
/* foto dela: capa e CTA */
.foto-full{position:absolute;inset:0}
.foto-full img{width:100%;height:100%;object-fit:cover;object-position:50% 20%;display:block;filter:grayscale(1) contrast(1.05)}
.veu{position:absolute;left:0;right:0;bottom:0;height:62%;background:linear-gradient(180deg,rgba(58,6,10,0) 0%,rgba(58,6,10,.78) 42%,rgba(58,6,10,.96) 100%)}
.bloco{position:absolute;left:72px;right:72px;bottom:150px;color:#ECEBE0}
.olho{font:400 26px/1 'Lato';letter-spacing:10px;text-transform:uppercase;opacity:.9}
.traco{width:80px;height:2px;background:#ECEBE0;margin:26px 0 34px;opacity:.9}
.tese1{font:300 44px/1.22 'Outfit';letter-spacing:3px;text-transform:uppercase;max-width:900px}
.tese2{font:600 74px/1.1 'Outfit';letter-spacing:4px;text-transform:uppercase;margin-top:18px;max-width:940px}
.claro .handle,.claro .num{color:#ECEBE0;opacity:.85}
/* marca */
.quadro{position:absolute;left:60px;top:60px;width:960px;height:790px;background:#E2DFD2;overflow:hidden}
.quadro img{width:100%;height:100%;object-fit:cover;display:block}
.quadro.vazio{border:3px dashed #3A060A;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:60px;gap:14px}
.quadro.vazio b{font:700 26px/1.3 'Lato';letter-spacing:6px;text-transform:uppercase;color:#3A060A}
.quadro.vazio span{font:400 26px/1.4 'Lato';color:#5A4941;max-width:700px}
.txt{position:absolute;left:60px;right:60px;top:910px}
.marca{font:700 26px/1 'Lato';letter-spacing:8px;text-transform:uppercase;color:#3A060A;display:flex;align-items:center;gap:22px}
.marca i{display:block;width:56px;height:2px;background:#3A060A}
.frase{font:300 58px/1.16 'Outfit';color:#090706;margin-top:30px;max-width:940px;text-wrap:balance}
/* lição: tela de virada em bordô */
.licao{background:#3A060A;color:#ECEBE0}
.licao .caixa{position:absolute;left:72px;right:72px;top:150px}
.licao .olho{opacity:.8}
.licao .traco{margin:26px 0 54px}
.licao p{font:300 56px/1.22 'Outfit';max-width:920px}
.licao p.b{font-weight:600;margin-top:42px}
.licao .pe{position:absolute;left:72px;right:72px;bottom:140px;font:400 26px/1.5 'Lato';color:#ECEBE0;opacity:.78;max-width:860px}
.licao .handle,.licao .num{color:#ECEBE0;opacity:.75}
/* CTA */
.cta .bloco{bottom:170px}
.cta .tese2{font-size:66px}
.cta .aviso{display:inline-block;margin-top:34px;padding:14px 22px;border:2px dashed #ECEBE0;font:400 24px/1 'Lato';letter-spacing:4px;text-transform:uppercase;opacity:.9}
"""

POS = {"cea.jpg": "60% 50%;transform:scale(1.07)", "tiffany.jpg": "50% 22%", "lv.jpg": "50% 40%", "renner.jpg": "50% 30%", "loewe.jpg": "50% 45%", "burberry.jpg": "50% 40%"}
def quadro(img, marca, nota):
    p = IMG / img
    if p.exists():
        return f'<div class="quadro"><img src="{uri(p)}" alt="" style="object-position:{POS.get(img, "50% 50%")}"></div>'
    return f'<div class="quadro vazio"><b>Print da campanha</b><span>{html.escape(marca)} · {html.escape(nota)}</span></div>'

slides = []
# 1 capa
slides.append(f'''<section class="slide claro"><div class="foto-full"><img src="{uri(IMG/'capa-pb.jpg')}" alt=""></div><div class="veu"></div>
<div class="bloco"><div class="olho">Natal 2026 · {len(MARCAS)} marcas</div><div class="traco"></div>
<div class="tese1">{TESE_1}</div><div class="tese2">{TESE_2}</div></div>
<div class="handle">{HANDLE}</div><div class="num">01 / {TOTAL}</div></section>''')
# marcas
for i, (img, marca, frase, nota) in enumerate(MARCAS, start=2):
    slides.append(f'''<section class="slide"><!-- {marca} -->{quadro(img, marca, nota)}
<div class="txt"><div class="marca"><i></i>{html.escape(marca)}</div><div class="frase">{frase}</div></div>
<div class="handle">{HANDLE}</div><div class="num">{i:02d} / {TOTAL}</div></section>''')
# lição
n = len(MARCAS) + 2
slides.append(f'''<section class="slide licao"><div class="caixa"><div class="olho">A lição pra tua loja</div><div class="traco"></div>
{"".join(f'<p class="{c}">{t}</p>' for c, t in LICAO)}</div>
<div class="pe">{LICAO_PE}</div>
<div class="handle">{HANDLE}</div><div class="num">{n:02d} / {TOTAL}</div></section>''')
# CTA
slides.append(f'''<section class="slide claro cta"><div class="foto-full"><img src="{uri(IMG/'cta-pb.jpg')}" alt="" style="object-position:50% 30%"></div><div class="veu"></div>
<div class="bloco"><div class="olho">Natal 2026</div><div class="traco"></div>
<div class="tese2">{CTA}</div><div class="aviso">Camilla define: oferta, data e palavra</div></div>
<div class="handle">{HANDLE}</div><div class="num">{n+1:02d} / {TOTAL}</div></section>''')

page = f'<!doctype html><meta charset="utf-8"><style>{CSS}</style>' + "".join(f'<div class="r" id="s{i+1}">{s}</div>' for i, s in enumerate(slides))
(SP / "render.html").write_text(page, encoding="utf-8")
faltam = [m for img, m, *_ in MARCAS if not (IMG / img).exists()]
print(f"{len(slides)} slides · sem imagem: {faltam}")
