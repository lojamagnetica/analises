import base64,json,os
F='../../public/fontes/'  # a Anton vem de: npm pack @fontsource/anton (extrair em ./an)
b=lambda p:base64.b64encode(open(p,'rb').read()).decode()
ANTON=b('./an/package/files/anton-latin-400-normal.woff2'); GILDA=b(F+'gilda-400.woff2')
# silhueta que guia o lugar da foto enquanto a loja não põe a dela
SIL="url(\"data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 500'%3E%3Cg fill='none' stroke='%23000' stroke-opacity='.16' stroke-width='5' stroke-linejoin='round' stroke-linecap='round'%3E%3Cpath d='M200 92v-14a17 17 0 1 0-17-17'/%3E%3Cpath d='M200 92L108 140h184Z'/%3E%3Cpath d='M150 142q50 44 100 0l18 30q-20 46-14 84l46 164q-100 26-200 0l46-164q6-38-14-84Z'/%3E%3C/g%3E%3C/svg%3E\")"
CSS="""*{box-sizing:border-box;margin:0;padding:0}body{width:%(w)dpx;height:%(h)dpx;overflow:hidden}
.card{position:relative;width:%(w)dpx;height:%(h)dpx;overflow:hidden;background:var(--fundo);color:var(--texto);font-family:var(--fonte-apoio,Arial)}
.card>*{position:absolute}i{font-family:MontCG,Georgia,serif;font-style:italic;font-weight:500;letter-spacing:0;text-transform:none}
.foto{background-color:var(--apoio);background-image:"""+SIL.replace('%','%%')+""";background-size:cover;background-position:center;background-repeat:no-repeat}
.veu{left:0;right:0;bottom:0;background:linear-gradient(to top,rgba(0,0,0,.74),rgba(0,0,0,.38) 55%%,rgba(0,0,0,0))}
.veut{left:0;right:0;top:0;background:linear-gradient(to bottom,rgba(0,0,0,.5),rgba(0,0,0,0))}
.br{color:#fff}.inv{color:var(--fundo)}.dq{color:var(--destaque)}.c{text-align:center}.r{text-align:right}
.bd{background:var(--destaque)}.bt{background:var(--texto)}.ba{background:var(--apoio)}.bf{background:var(--fundo)}
.p{font-weight:400;font-size:38px;line-height:1.4}.f{font-weight:600}.li{height:3px;background:currentColor}
.selo{display:flex;align-items:center;justify-content:center;text-align:center;border-radius:999px;font-weight:600}
[data-logo]{object-fit:contain}.fl{display:flex;flex-direction:column}
"""
TIT={'A':"@font-face{font-family:SaleT;src:url(data:font/woff2;base64,"+ANTON+") format('woff2')}.t{font-family:SaleT,Impact,sans-serif;font-weight:400;text-transform:uppercase;line-height:1.06;letter-spacing:.005em}.t i{text-transform:lowercase;font-size:1.02em;line-height:0}\n",
     'B':"@font-face{font-family:ColT;src:url(data:font/woff2;base64,"+GILDA+") format('woff2')}.t{font-family:ColT,Georgia,serif;font-weight:400;line-height:1.08}.t i{font-size:1.1em;line-height:0}\n"}
GIF='data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=='
def st(s): 
    k=['left','top','width','height']; o=[];x=s.split('|');
    for n,v in zip(k,x[0].split()):
        if v!='-': o.append(f'{n}:{v}px')
    return ';'.join(o+x[1:])
class M:
    def __init__(s,op,cod,nome,w,h,obj): s.op,s.cod,s.nome,s.w,s.h,s.obj=op,cod,nome,w,h,obj; s.c=[];s.b=[];s.ex={}
    def e(s,cls,pos): s.b.append(f'<div class="{cls}" style="{st(pos)}"></div>');return s
    def foto(s,ch,rot,pos,ex=None): s.c.append(dict(chave=ch,rotulo=rot,tipo='foto',valor=''));s.b.append(f'<div class="foto" data-campo="{ch}" style="{st(pos)}"></div>'); s.ex[ch]=ex;return s
    def t(s,ch,rot,val,cls,pos,ex=None,se=None):
        s.c.append(dict(chave=ch,rotulo=rot,tipo='texto',valor=val));s.b.append(f'<div class="{cls}" data-campo="{ch}" style="{st(pos)}"></div>')
        if ex is not None:s.ex[ch]=ex
        return s
    def ini(s,cls,pos): s.b.append(f'<div class="fl {cls}" style="{st(pos)}">');return s
    def fim(s): s.b.append('</div>');return s
    def logo(s,pos): s.b.append(f'<img data-logo alt="" style="{st(pos)}" src="{GIF}">');return s
    def se(s,ch,cls,pos): s.b.append(f'<div class="{cls}" data-se="{ch}" style="{st(pos)}"></div>');return s
A,B=[],[]
def a(cod,nome,f,obj):
    m=M('A',cod,nome,1080,{'s':1920,'f':1350,'p':1527}[f],obj);A.append(m);return m
def bb(cod,nome,f,obj):
    m=M('B',cod,nome,1080,{'s':1920,'f':1350,'p':1527}[f],obj);B.append(m);return m
# ───────── SUMMER SALE
m=a('A1','Story · Vem coisa aí','s','novidade').foto('foto','Foto do bastidor (araras)','0 0 1080 1920','06').e('veu','- - - 1200')
m.t('tit','Frase grande','Vem\ncoisa\n*aí*','t br','80 740 920 -|font-size:260px').t('sub','Linha de baixo','fica de olho por aqui','p br f','80 1600 900 -|font-size:44px')
m=a('A2','Story · Enquete de duas peças','s','desejo').e('ba','0 0 1080 1920').t('tit','Pergunta','Qual você quer\nver *primeiro?*','t','80 280 920 -|font-size:136px')
m.foto('foto1','Foto da peça 1','80 640 445 700','06').foto('foto2','Foto da peça 2','555 640 445 700','05')
m.t('n1','Nome da peça 1','VESTIDO','selo bd inv','120 1290 365 92|font-size:34px').t('n2','Nome da peça 2','CONJUNTO','selo bt inv','595 1290 365 92|font-size:34px','BLUSA')
m=a('A3','Feed · Capa Summer Sale','f','vender').e('bd','0 0 1080 1350').foto('foto','Foto do look','300 210 700 930|border-radius:350px 350px 0 0','05').e('bt','300 210 700 930|border-radius:350px 350px 0 0|opacity:.34')
m.t('tit','Nome da campanha','Summer\nSale','t inv','64 590 980 -|font-size:290px|line-height:1.02').e('bd','0 1200 1080 150')
m.t('data','Data de abertura','abre\n01/01','t selo bt inv','760 110 236 236|font-size:62px|line-height:1.12|border-radius:50%').t('sub','Linha de baixo','3 semanas, 3 motivos pra voltar','p inv f','68 1232 940 -|font-size:46px').logo('64 70 300 110')
m=a('A4','Feed · As 3 semanas','f','vender').t('tit','Título','3 semanas,\n*3 motivos* pra voltar','t','72 90 940 -|font-size:112px')
for i,(cls,cat,ex,d,o) in enumerate([('bd','Categoria 1','Vestidos','01 a 10/01','Desconto da campanha'),('ba','Categoria 2','Saias e shorts','11 a 17/01','O mesmo desconto'),('bt','Grade quebrada',None,'18 a 24/01','Desconto maior')]):
    y=420+i*280; inv='' if cls=='ba' else ' inv'
    m.e(cls,f'0 {y} 1080 280').t(f's{i+1}',f'Número da semana {i+1}',str(i+1),'t c'+inv,f'50 {y+22} 170 -|font-size:200px|line-height:1.15').t(f'cat{i+1}',f'Semana {i+1}: o que entra',cat,'t'+inv,f'250 {y+48} 780 -|font-size:88px',ex)
    m.t(f'd{i+1}',f'Semana {i+1}: datas e desconto',f'{d} · {o}','p'+inv,f'252 {y+168} 800 -|font-size:36px')
m=a('A5','Feed · Como comprar','f','vender').e('bt','0 0 1080 1350').t('tit','Título','Como\n*comprar*','t inv','72 90 900 -|font-size:170px')
for i,(x,y) in enumerate([('Escolha a peça e o seu tamanho','Salve este post pra não perder.'),('Chame no WhatsApp','(00) 00000-0000'),('Retire na loja ou receba em casa','Endereço e horário da loja')]):
    Y=520+i*225; m.e('li inv',f'72 {Y} 936 -|opacity:.35').t(f'n{i}',f'Número {i+1}',str(i+1),'t dq',f'72 {Y+30} 120 -|font-size:130px').t(f'x{i}',f'Passo {i+1}',x,'p inv f',f'220 {Y+45} 790 -|font-size:44px').t(f'y{i}',f'Detalhe do passo {i+1}',y,'p inv',f'220 {Y+112} 790 -|font-size:36px')
m.logo('72 1210 280 90')
m=a('A6','Story · É amanhã','s','novidade').e('bd','0 0 1080 1920').e('bf','240 1010 600 600|border-radius:50%|opacity:.16').t('sobre','Linha de cima','Summer Sale','p inv f','80 270 920 -|font-size:52px')
m.t('tit','Frase grande','É\namanhã','t inv','76 400 980 -|font-size:280px|line-height:1.25').e('bf','80 1190 920 400|border-radius:36px').t('l1','Data e horário','01/01, às 00h','t','130 1232 820 -|font-size:92px','01/01, às 10h').t('l2','Como comprar','Pelo WhatsApp e pelo Instagram','p','132 1362 820 -|font-size:42px').t('l3','O que abre','Semana 1: categoria 1','p f','132 1470 820 -|font-size:44px','Semana 1: vestidos')
m=a('A7','Story · Semana no ar','s','vender').foto('foto','Foto do look da semana','0 0 1080 1180','06').e('bd','0 1080 1080 840').t('sem','Selo da semana','Semana 1','t selo bt inv','72 1010 420 140|font-size:78px')
m.ini('','74 1190 960 -|gap:14px').t('tit','Categoria da semana','Categoria','t inv','- - - -|font-size:164px','Vestidos').t('of','Desconto da campanha','até XX% off','t inv','- - - -|font-size:100px','até 30% off').t('dt','Datas','de 01 a 10/01','p inv f','- - - -|font-size:46px').fim().logo('760 90 250 100')
m=a('A8','Feed · Peça com preço e tamanho','f','vender').foto('foto','Foto da peça','0 0 1080 1350','42').e('veu','- - - 700').t('nome','Nome da peça','Nome\nda peça','t br','64 880 560 -|font-size:104px','Conjunto\nde linho').t('tam','Tamanhos','P · M · G','p br f','66 1180 560 -|font-size:46px')
m.e('bd','660 880 420 400').t('de','Preço de antes','de R$ 000','p inv','704 920 350 -|font-size:40px|text-decoration:line-through','de R$ 289').t('por','Preço na campanha','R$ 000','t inv','700 985 370 -|font-size:130px','R$ 199').t('obs','Condição','só nesta semana','p inv f','704 1165 350 -|font-size:36px')
m=a('A9','Story · Caixinha do tamanho','s','desejo').e('bt','0 0 1080 1920').e('bd','-260 1180 1600 1600|border-radius:50%').t('tit','Frase grande','Me diz\nseu\n*tamanho*','t inv','80 270 920 -|font-size:230px').t('sub','Linha de baixo','que eu te mostro o que tem pra você','p inv f','82 1040 900 -|font-size:46px')
m=a('A10','Story · Últimos tamanhos','s','vender').e('ba','0 0 1080 1920').foto('foto','Foto da peça','80 250 920 1000','05').t('tit','Título','Últimos *tamanhos*','t','80 1290 940 -|font-size:134px').t('nome','Peça e preço','Nome da peça · R$ 000','p f','82 1460 920 -|font-size:44px','Blusa de linho · R$ 129').t('tam','Só o que ainda tem','P   M','t selo bd inv','80 1545 360 110|font-size:70px|white-space:pre')
m=a('A11','Reels · Capa','s','desejo').foto('foto','Foto de capa (uma cena do vídeo)','0 0 1080 1920','42').e('veu','- - - 1300').t('tit','Título do vídeo','3 looks\n*prontos*','t br','80 1030 920 -|font-size:230px').t('sub','Linha de baixo','Summer Sale','p selo bd inv','82 1545 400 88|font-size:40px')
m=a('A12','Story · Cliente usando','s','prova').e('bd','0 0 1080 1920').foto('foto','Foto da cliente (com autorização)','110 270 860 1080|border:26px solid var(--fundo)|transform:rotate(-2deg)','33').t('tit','Frase','Olha quem\n*já levou*','t inv c','60 1390 960 -|font-size:140px').t('arroba','Marcação','@cliente','p inv f c','60 1700 960 -|font-size:44px')
m=a('A13','Story · Último dia','s','vender').e('bt','0 0 1080 1920').t('sobre','Linha de cima','Semana 1','p inv f','80 280 920 -|font-size:52px').t('tit','Frase grande','Último\ndia','t inv','74 410 980 -|font-size:285px|line-height:1.18').e('bd','0 1190 1080 730').ini('','80 1245 940 -|gap:20px').t('hora','Horário de encerrar','até às 00h','t inv','- - - -|font-size:140px','até às 18h').t('sub','O que muda amanhã','Amanhã muda a arara.','p inv f','- - - -|font-size:46px').fim()
m=a('A14','Story · Agradecimento','s','prova').foto('foto','Foto da equipe ou da loja','0 0 1080 1920','38').e('veu','- - - 1100').t('tit','Frase grande','Valeu por\nesse *verão*','t br','80 1080 940 -|font-size:190px').t('sub','Linha de baixo','Foi muito bom ter você aqui.','p br f','82 1530 900 -|font-size:46px')
m=a('A15','Placa da arara · A4','p','vender').e('bd','0 0 1080 1527').t('sobre','Nome da campanha','Summer Sale','t inv','80 90 900 -|font-size:110px').t('sem','Semana','Semana 1','p inv f','84 235 900 -|font-size:52px').ini('','74 390 960 -|gap:10px').t('tit','Categoria da semana','Categoria','t inv','- - - -|font-size:180px','Vestidos').t('of','Desconto','XX%','t inv','- - - -|font-size:400px|line-height:1.12','30%').fim().e('bt','0 1277 1080 250').t('dt','Datas','de 01 a 10/01','t inv','80 1325 700 -|font-size:110px').logo('760 1340 250 120')
# ───────── SUMMER COLLECTION
m=bb('B1','Story · Detalhe no sol','s','desejo').foto('foto','Detalhe da peça no sol','0 0 1080 1920','05').e('veu','- - - 900').t('tit','Frase','Tem verão\n*chegando*','t br c','60 1230 960 -|font-size:142px').t('sub','Linha de baixo','adivinha qual peça é essa','p br c','60 1580 960 -|font-size:42px')
m=bb('B2','Feed · Capa Summer Collection','f','novidade').e('ba','0 0 1080 1350').foto('foto','Foto do look','290 90 500 760|border-radius:250px 250px 0 0','42').t('tit','Nome da campanha','Summer\n*Collection*','t c','40 800 1000 -|font-size:184px|line-height:.98').t('sub','Os 3 momentos','praia · passeio · noite','p c','60 1185 960 -|font-size:42px').t('data','Data de abertura','abre 01/01','p c f dq','60 1250 960 -|font-size:42px')
m=bb('B3','Feed · Look do momento','f','vender').foto('foto','Foto do look completo','400 0 680 1350','33').t('mom','Momento','Praia','t i','62 110 330 -|font-size:92px','Passeio').e('li dq','64 260 200 -').t('pecas','Peças do look (uma por linha)','Peça 1\nPeça 2\nPeça 3','p','64 760 310 -|font-size:36px','Camisa de linho\nCalça reta\nSandália')
m.t('tam','Tamanhos','P · M · G','p f','64 985 310 -|font-size:38px').t('preco','Preço','R$ 000','t dq','62 1060 330 -|font-size:88px','R$ 459').logo('64 1225 260 70')
m=bb('B4','Feed · Benefício e como comprar','f','vender').e('bd','0 0 1080 1350').e('','60 60 960 1230|border:3px solid var(--fundo)|border-radius:480px 480px 0 0').t('sobre','Linha de cima','só na abertura','p inv c','140 330 800 -|font-size:42px').ini('c','110 420 860 -|gap:44px|align-items:center').t('tit','O benefício (um só)','Seu\n*benefício*','t inv','- - - -|font-size:122px','Frete\n*por nossa conta*').t('pr','Prazo','de 01 a 03/01','p inv f','- - - -|font-size:52px').e('li inv','- - 120 -|flex:none').t('como','Como comprar','Chame no WhatsApp\n(00) 00000-0000\nou venha até a loja','p inv','- - - -|font-size:42px').fim()
m=bb('B5','Story · Bastidor da arara','s','desejo').e('ba','0 0 1080 1920').foto('foto','Foto da arara sendo montada','150 530 780 960|border-radius:390px 390px 0 0','05').t('tit','Frase','Escolhendo\n*peça por peça*','t c','40 265 1000 -|font-size:112px|line-height:.95').t('sub','Linha de baixo','poucas peças, escolhidas a dedo','p c','60 1530 960 -|font-size:42px')
m=bb('B6','Story · É amanhã','s','novidade').e('bd','0 0 1080 1920').e('','90 250 900 1380|border:3px solid var(--fundo)|border-radius:450px 450px 0 0').t('sobre','Nome da campanha','Summer Collection','p inv c','140 480 800 -|font-size:46px').t('tit','Frase grande','É\n*amanhã*','t inv c','110 595 860 -|font-size:215px|line-height:.98').t('l1','Data e horário','01/01, às 00h','p inv c f','140 1080 800 -|font-size:56px','01/01, às 10h').t('l2','Como comprar','pelo WhatsApp e pelo Instagram','p inv c','140 1170 800 -|font-size:40px').e('li inv','480 1270 120 -').t('l3','Benefício e prazo','Benefício até 03/01','p inv c f','160 1320 760 -|font-size:44px','Frete por nossa conta\naté 03/01')
m=bb('B7','Story · Abriu, 3 looks','s','vender').t('tit','Título','Summer Collection\n*está aberta*','t c','40 265 1000 -|font-size:108px')
for i,(n,f,y) in enumerate([('praia','06',650),('passeio','42',590),('noite','05',650)]):
    x=50+i*333; m.foto(f'foto{i}',f'Look {n}',f'{x} {y} 314 720|border-radius:157px 157px 0 0',f).t(f'n{i}',f'Momento {i+1}',f'*{n}*','t c',f'{x} {y+735} 314 -|font-size:66px')
m.t('sub','Linha de baixo','me chama e eu separo o seu tamanho','p c','60 1540 960 -|font-size:42px')
m=bb('B8','Story · Último dia do benefício','s','vender').foto('foto','Foto do look','0 0 1080 960','33').e('bf','0 860 1080 1060|border-radius:540px 540px 0 0').t('sobre','Linha de cima','é hoje','p c dq f','60 1010 960 -|font-size:46px').t('tit','Frase grande','Último dia do\n*benefício*','t c','60 1080 960 -|font-size:128px','Último dia do\n*frete grátis*').t('hora','Horário','até às 00h','p c f','60 1420 960 -|font-size:60px','até às 20h').t('sub','Linha de baixo','a coleção continua, o benefício não','p c','60 1520 960 -|font-size:40px')
m=bb('B9','Story · Cliente nas férias','s','prova').e('ba','0 0 1080 1920').foto('foto','Foto da cliente (com autorização)','140 270 800 1030|border:22px solid #fff','38').t('tit','Frase','A coleção\n*em férias*','t c','40 1350 1000 -|font-size:138px').t('arroba','Marcação','@cliente','p c f dq','60 1665 960 -|font-size:44px')
m=bb('B10','Story · Eu monto a sua mala','s','vender').t('tit','Frase grande','Ainda vai\n*viajar?*','t','80 270 920 -|font-size:190px').foto('foto','Foto da mala ou das peças','480 730 600 860|border-radius:300px 0 0 0','05').t('sub','Chamada','Eu monto\na sua mala.','p f','82 760 380 -|font-size:54px').e('li dq','82 940 160 -').t('lista','O que contar','pra onde vai\nquantos dias\no seu tamanho','p','82 985 390 -|font-size:44px|line-height:1.7').t('fim','Como chamar','Me chama\nno WhatsApp','p f dq','82 1420 390 -|font-size:46px')
m=bb('B11','Story · Look do dia','s','vender').foto('foto','Foto do look','0 0 1080 1920','42').e('veut','- - - 620').e('veu','- - - 1150').t('tit','Título','Look *do dia*','t br','80 260 940 -|font-size:130px').t('nome','Peças do look','Nome das peças','p br f','80 1370 920 -|font-size:48px','Camisa branca + calça de linho').t('tam','Tamanhos','P · M · G','p br','80 1450 920 -|font-size:44px').t('preco','Preço','R$ 000','t br','78 1510 920 -|font-size:104px','R$ 459')
m=bb('B12','Story · Últimos tamanhos','s','vender').e('ba','0 0 1080 1920').foto('foto','Foto da peça','190 260 700 950|border-radius:350px 350px 0 0','06').t('tit','Título','Últimos *tamanhos*','t c','30 1240 1020 -|font-size:118px').t('nome','Peça e preço','Nome da peça · R$ 000','p c','60 1400 960 -|font-size:44px','Regata de cetim · R$ 189').t('tam','Só o que ainda tem','P   M','t c selo bd inv','390 1490 300 110|font-size:64px|white-space:pre')
m=bb('B13','Reels · Capa','s','desejo').foto('foto','Foto de capa (uma cena do vídeo)','0 0 1080 1920','06').e('veu','- - - 1200').t('tit','Título do vídeo','Da praia\n*ao jantar*','t br c','40 1130 1000 -|font-size:190px').t('sub','Linha de baixo','um look só','p br c','60 1570 960 -|font-size:46px')
m=bb('B14','Placa da arara · A4','p','novidade').e('ba','0 0 1080 1527').e('dq','70 70 940 1387|border:4px solid currentColor|border-radius:470px 470px 0 0').t('tit','Nome da campanha','Summer\n*Collection*','t c','80 420 920 -|font-size:186px|line-height:.98').e('li dq','480 850 120 -').t('sub','Os 3 momentos','praia\npasseio\nnoite','p c','140 890 800 -|font-size:58px|line-height:1.45').logo('365 1230 350 140')
def html(m):
    campos=m.c; col='Janeiro · '+('Summer Sale' if m.op=='A' else 'Summer Collection')
    d=dict(nome=m.nome,segmento='Todos os nichos',colecao=col,grupo=col,ordem=int(m.cod[1:]),largura=m.w,altura=m.h,campos=campos)
    body=''.join(m.b)
    return d,f'<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>{m.nome}</title><style>{CSS%dict(w=m.w,h=m.h)}{TIT[m.op]}</style><script type="application/json" id="modelo">{json.dumps(d,ensure_ascii=False)}</script></head><body><div class="card">{body}</div></body></html>'
out=[]
for m in A+B:
    d,h=html(m); assert '--' not in m.nome
    open(f'modelos/{m.cod}.html','w').write(h); out.append(dict(cod=m.cod,objetivo=m.obj,ex=m.ex,**d))
json.dump(out,open('modelos.json','w'),ensure_ascii=False,indent=1); print(len(out),max(len(html(m)[1]) for m in A+B))
