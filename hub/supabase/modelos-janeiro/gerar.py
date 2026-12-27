# Modelos de janeiro, padrão premium (referência da Camilla no Canva, páginas 1 a 5): a foto manda, letra pequena,
# um toque de letra de mão, linha fina e nada de preço nem de tamanho na arte.
import base64,json,re,glob,os
H='../../'
b=lambda p:base64.b64encode(open(p,'rb').read()).decode()
MAO="@font-face{font-family:Mao;src:url(data:font/woff2;base64,"+b(H+'public/fontes/homemade-apple-400.woff2')+") format('woff2')}"
SILS={}
for f in glob.glob(H+'supabase/modelos-looks/*.html'):
    for n,u in re.findall(r'^\.(\w+)\{background-image:(url\("data:image/svg.*?"\))\}',open(f).read(),re.M): SILS[n]=u
SIL="url(\"data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 500'%3E%3Cg fill='none' stroke='%23000' stroke-opacity='.13' stroke-width='3' stroke-linejoin='round' stroke-linecap='round'%3E%3Cpath d='M200 92v-14a17 17 0 1 0-17-17'/%3E%3Cpath d='M200 92L108 140h184Z'/%3E%3Cpath d='M150 142q50 44 100 0l18 30q-20 46-14 84l46 164q-100 26-200 0l46-164q6-38-14-84Z'/%3E%3C/g%3E%3C/svg%3E\")"
PESSOA="url(\"data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 760'%3E%3Cpath fill='%23CDBFB2' stroke='%23B7A696' stroke-width='3' d='M150 20q42 0 42 52t-28 66l4 18q70 14 82 60l26 190-30 6-34-150-8 90 22 400H46l22-400-8-90-34 150-30-6 26-190q12-46 82-60l4-18q-28-14-28-66t42-52Z'/%3E%3C/svg%3E\")"
CSS="""*{box-sizing:border-box;margin:0;padding:0}body{width:%(w)dpx;height:%(h)dpx;overflow:hidden}
.card{position:relative;width:%(w)dpx;height:%(h)dpx;overflow:hidden;background:var(--fundo);color:var(--texto);font-family:var(--fonte-apoio,Arial);font-weight:400}
.card>*{position:absolute}i{font-family:MontCG,Georgia,serif;font-style:italic;font-weight:500;font-size:1.14em;line-height:0}
.foto{background-color:var(--apoio);background-image:@SIL@;background-size:cover;background-position:center;background-repeat:no-repeat}
.vn{inset:0;background:rgba(20,13,9,.32);pointer-events:none}.vb{left:0;right:0;bottom:0;background:linear-gradient(to top,rgba(20,13,9,.55),rgba(20,13,9,0));pointer-events:none}
.br{color:#fffdfa;text-shadow:0 0 26px rgba(20,13,9,.5),0 1px 4px rgba(20,13,9,.4)}.c{text-align:center}.r{text-align:right}.dq{color:var(--destaque)}
.m{font-family:Mao,cursive;line-height:1.5}.t{line-height:1.22}.p{line-height:1.5}.f{font-weight:600}
.li{height:2px;background:currentColor;opacity:.75}.bf{background:var(--fundo)}.ba{background:var(--apoio)}
.peca{background-repeat:no-repeat;background-size:contain;background-position:center}[data-logo]{object-fit:contain}.fl{display:flex;flex-direction:column}
""".replace('@SIL@',SIL.replace('%','%%'))
GIF='data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=='
def st(s):
    k=['left','top','width','height'];o=[];x=s.split('|')
    for n,v in zip(k,x[0].split()):
        if v!='-':o.append(f'{n}:{v}px')
    return ';'.join(o+x[1:])
class M:
    def __init__(s,op,cod,nome,h,obj): s.op,s.cod,s.nome,s.w,s.h,s.obj=op,cod,nome,1080,h,obj;s.c=[];s.b=[];s.ex={};s.sil=set()
    def e(s,cls,pos): s.b.append(f'<div class="{cls}" style="{st(pos)}"></div>');return s
    def foto(s,ch,rot,pos,ex=None): s.c.append(dict(chave=ch,rotulo=rot,tipo='foto',valor=''));s.b.append(f'<div class="foto" data-campo="{ch}" style="{st(pos)}"></div>');s.ex[ch]=ex and 'f:'+ex;return s
    def peca(s,ch,rot,sil,pos,z,ex=None): s.sil.add(sil);s.c.append(dict(chave=ch,rotulo=rot,tipo='foto',valor=''));s.b.append(f'<div class="peca {sil}" data-peca data-campo="{ch}" style="{st(pos)};z-index:{z}"></div>');s.ex[ch]=ex and 'f:'+ex;return s
    def t(s,ch,rot,val,cls,pos,ex=None):
        s.c.append(dict(chave=ch,rotulo=rot,tipo='texto',valor=val));s.b.append(f'<div class="{cls}" data-campo="{ch}" style="{st(pos)};z-index:9"></div>')
        if ex is not None:s.ex[ch]=ex
        return s
    def se(s,ch,cls,pos): s.b.append(f'<div class="{cls}" data-se="{ch}" style="{st(pos)}"></div>');return s
    def logo(s,pos): s.b.append(f'<img data-logo alt="" style="{st(pos)}" src="{GIF}">');return s
    def arroba(s,cls='br',y=None): return s.t('arroba','O @ da sua loja','@nomedaloja','p c '+cls,f'240 {y or (1340 if s.h==1440 else 1650)} 600 -|font-size:27px')
    def cena(s,rot='Foto do cenário ou do look',ex='rec/cena.jpg',veu=1): s.foto('foto',rot,f'0 0 1080 {s.h}',ex);return s.e('vn','- - - -|opacity:.45') if s.op=='C' else s.e('vn','- - - -').e('vb','- - - %d'%(s.h*.55)) if veu else s
T=[]
def a(op,cod,nome,f,obj):
    m=M(op,cod,nome,{'s':1920,'f':1440,'p':1527}[f],obj);T.append(m);return m
L='font-size:%dpx'
# ───────── CARROSSEL DA COLEÇÃO
m=a('C','C1','Carrossel · 1 Capa','f','desejo').cena()
m.t('mao','Letra de mão','hello','m br','100 640 600 -|font-size:62px').t('tit','Nome da campanha','Summer\nCollection | 27','t br','108 770 700 -|font-size:50px').e('li br','108 912 516 -')
def prop(cod,n,tit,x,y,lx,pecas):
    m=a('C',cod,f'Carrossel · {n} Proposta','f','desejo').cena('Foto do cenário (a mesma da capa)')
    m.e('li br',f'{lx} {y-26} {1080-lx if lx else 790} -').t('tit','Nome da proposta',tit,'t br',f'{x} {y} 640 -|font-size:48px')
    for i,(ch,rot,sil,pos,z,ex) in enumerate(pecas): m.peca(ch,rot,sil,pos,z,'rec/'+ex+'.png')
    return m.arroba()
prop('C2',2,'Tons de azul',374,146,374,[('modelo','Foto de pessoa com o look (fundo liso)','pessoa','620 300 460 1140|background-position:center bottom',5,'m1'),('peca2','Peça de baixo','saia','195 354 447 770',2,'saia1'),('peca1','Peça de cima','blusa','142 187 248 525',3,'maio1'),('item1','Bolsa','bolsa','100 730 192 124',4,'bolsa1'),('item2','Calçado','calcado','335 1100 338 170',4,'sand1')])
prop('C3',3,'Preto e branco',374,146,374,[('modelo','Foto de pessoa com o look (fundo liso)','pessoa','0 178 560 1262|background-position:left bottom',5,'m2'),('peca2','Peça de baixo','saia','670 444 285 753',2,'saia2'),('peca1','Peça de cima','blusa','500 201 240 525',3,'maio2'),('item1','Bolsa','bolsa','775 255 180 104',4,'bolsa2'),('item2','Óculos','oculos','558 755 156 74',4,'oculos2'),('item3','Calçado','calcado','660 1176 210 84',4,'sand2')])
prop('C4',4,'Terrosos',92,132,0,[('modelo','Foto de pessoa com o look (fundo liso)','pessoa','556 205 524 1235|background-position:right bottom',5,'m3'),('peca1','Peça de cima','blusa','159 301 335 388',2,'camisa3'),('peca3','Terceira peça','vestido','240 368 215 458',3,'maio3'),('peca2','Peça de baixo','saia','335 660 270 252',4,'short3'),('item1','Bolsa','bolsa','474 246 220 279',2,'bolsa3'),('item2','Óculos','oculos','441 555 159 76',4,'oculos3'),('item3','Joia','brinco','604 620 100 90',4,'brinco3'),('item4','Calçado','calcado','150 805 172 256',4,'sand3'),('item5','Chapéu','chapeu','315 935 357 186',4,'chapeu3')])
m=a('C','C5','Carrossel · 5 Qual é o seu preferido?','f','desejo').cena('Foto do cenário (a mesma da capa)').t('tit','Pergunta','Qual é o seu preferido?','t br','140 208 800 -|font-size:48px').e('li br','140 290 940 -')
for i,x in enumerate([62,391,720]): m.foto(f'foto{i+1}',f'Foto do look {i+1}',f'{x} 432 298 560',f'rec/pref{i+1}.jpg').t(f'n{i+1}',f'Número {i+1}',str(i+1),'p c br',f'{x} 1012 298 -|font-size:36px')
m.t('sub','Convite','comenta o número','p c br','240 1150 600 -|font-size:32px').arroba()
m=a('C','C6','Carrossel · Proposta com foto inteira','f','desejo').foto('foto','Foto do look, do jeito que ela é','0 0 1080 1440','33').e('vb','- - - 520').e('li br','108 1150 972 -').t('tit','Nome da proposta','Branco total','t br','108 1176 800 -|font-size:48px').arroba()
# ───────── SUMMER SALE
m=a('A','A1','Story · Vem coisa aí','s','novidade').cena('Foto do bastidor','05').t('tit','Letra de mão','vem coisa aí','m br c','90 860 900 -|font-size:76px').t('sub','Linha de baixo','fica de olho por aqui','p br c','90 1010 900 -|font-size:34px').arroba()
m=a('A','A2','Story · Enquete de duas peças','s','desejo').cena('Foto de fundo (cenário)').t('tit','Pergunta','Qual você quer ver primeiro?','t br','108 330 860 -|font-size:50px').e('li br','108 420 972 -')
for i,(x,f) in enumerate([(108,'rec/pref1.jpg'),(560,'rec/pref3.jpg')]): m.foto(f'foto{i+1}',f'Foto da peça {i+1}',f'{x} 520 412 700',f).t(f'n{i+1}',f'Nome da peça {i+1}',str(i+1),'p br c',f'{x} 1240 412 -|font-size:36px')
m=a('A','A3','Feed · Capa Summer Sale','f','vender').cena(ex='42').t('mao','Letra de mão','hello','m br','100 930 600 -|font-size:62px').t('tit','Nome da campanha','Summer Sale | 27','t br','108 1055 800 -|font-size:52px').e('li br','108 1142 972 -').t('sub','Linha de baixo','3 semanas, 3 motivos pra voltar\nabre 01/01','p br','108 1166 800 -|font-size:32px').arroba()
m=a('A','A4','Feed · As 3 semanas','f','vender').foto('foto','Foto do look','0 0 460 1440','05').t('tit','Título','3 semanas,\n3 motivos pra voltar','t','540 150 500 -|font-size:44px')
for i,(cat,ex,d) in enumerate([('Categoria 1','Vestidos','01 a 10/01'),('Categoria 2','Saias e shorts','11 a 17/01'),('Seleção final',None,'18 a 24/01')]):
    y=420+i*270; m.e('li dq',f'540 {y} 540 -').t(f's{i+1}',f'Semana {i+1}',f'semana {i+1}','p dq',f'540 {y+26} 480 -|font-size:28px').t(f'cat{i+1}',f'Semana {i+1}: o que entra',cat,'t',f'540 {y+74} 500 -|font-size:44px',ex).t(f'd{i+1}',f'Semana {i+1}: datas',d,'p',f'540 {y+140} 480 -|font-size:32px')
m.logo('540 1290 260 80')
def comprar(op,cod,ex):
    m=a(op,cod,'Feed · Como comprar','f','vender').foto('foto','Foto do detalhe','0 0 1080 600',ex).t('tit','Título','Como comprar','t','108 680 800 -|font-size:46px')
    for i,(x,y) in enumerate([('Escolha o seu look','salva o post pra não perder'),('Chame no WhatsApp','(00) 00000-0000'),('Retire na loja ou receba em casa','endereço e horário da loja')]):
        Y=790+i*160; m.e('li',f'108 {Y} 972 -|opacity:.25').t(f'x{i}',f'Passo {i+1}',x,'t',f'108 {Y+28} 860 -|font-size:36px').t(f'y{i}',f'Detalhe do passo {i+1}',y,'p',f'108 {Y+80} 860 -|font-size:29px|opacity:.75')
    m.logo('108 1310 240 74')
comprar('A','A5','rec/mao.jpg')
def amanha(op,cod,nome,l3,ex3,ft):
    a(op,cod,'Story · É amanhã','s','novidade').cena(ex=ft).t('tit','Letra de mão','é amanhã','m br','96 700 900 -|font-size:84px').t('sobre','Nome da campanha',nome,'t br','108 870 860 -|font-size:50px').e('li br','108 960 972 -').t('l1','Data e horário','01/01, às 00h','p br','108 990 860 -|font-size:36px','01/01, às 10h').t('l2','Como comprar','pelo WhatsApp e pelo Instagram','p br','108 1050 860 -|font-size:32px').t('l3','O que abre',l3,'p br','108 1110 860 -|font-size:32px',ex3).arroba()
amanha('A','A6','Summer Sale','semana 1: categoria 1','semana 1: vestidos','rec/cena.jpg')
a('A','A7','Story · Semana no ar','s','vender').cena('Foto do look da semana','06').t('mao','Letra de mão','já está no ar','m br','98 1080 860 -|font-size:62px').t('sem','Campanha e semana','Summer Sale | semana 1','p br','108 1218 860 -|font-size:32px').t('tit','Categoria da semana','Categoria','t br','108 1268 860 -|font-size:60px','Vestidos').e('li br','108 1364 972 -').t('dt','Datas','de 01 a 10/01','p br','108 1388 860 -|font-size:34px').t('of','Condição (apague se não quiser)','condição especial por tempo certo','p br','108 1442 860 -|font-size:30px').arroba()
a('A','A8','Feed · Peça em destaque','f','desejo').foto('foto','Foto da peça no corpo','0 0 1080 1440','26').e('vb','- - - 560').e('li br','108 1130 972 -').t('nome','Nome da peça','Nome da peça','t br','108 1156 860 -|font-size:46px','Camisa branca').t('ben','O que ela faz por quem usa','leve, pra usar o dia inteiro','p br','108 1222 860 -|font-size:32px').arroba()
a('A','A9','Story · Caixinha: pra onde vai o look','s','desejo').cena('Foto de fundo (cenário)').t('mao','Letra de mão','me conta','m br','98 330 800 -|font-size:66px').t('tit','Pergunta','Pra onde vai o seu próximo look?','t br','108 480 860 -|font-size:50px').e('li br','108 570 972 -').t('sub','Linha de baixo','eu te respondo com uma ideia','p br','108 598 860 -|font-size:32px').arroba()
def ultimas(op,cod,ex,exn): a(op,cod,'Story · Últimas peças','s','vender').cena('Foto da peça',ex).t('mao','Letra de mão','últimas peças','m br','98 1180 860 -|font-size:68px').e('li br','108 1330 972 -').t('nome','Nome da peça','Nome da peça','t br','108 1356 860 -|font-size:46px',exn).t('sub','Linha de baixo','me chama que eu separo a sua','p br','108 1424 860 -|font-size:32px').arroba()
ultimas('A','A10','rec/mao.jpg','Blusa de linho')
def reels(op,cod,ex,mao,tit,sub,nome='Reels · Capa'): a(op,cod,nome,'s','desejo').foto('foto','Foto de capa (uma cena do vídeo)','0 0 1080 1920',ex).e('vn','- - - -').e('vb','- - - 1056').t('mao','Letra de mão',mao,'m br','98 1130 880 -|font-size:72px').t('tit','Título do vídeo',tit,'t br','108 1280 860 -|font-size:52px').e('li br','108 1372 972 -').t('sub','Linha de baixo',sub,'p br','108 1398 860 -|font-size:32px')
reels('A','A11','42','3 looks','prontos pra sair','Summer Sale')
a('A','A12','Story · Cliente usando','s','prova').cena('Foto de fundo (cenário)').foto('foto1','Foto da cliente (com autorização)','170 400 740 960|border:14px solid #fff','33').t('tit','Letra de mão','olha quem já levou','m br c','60 1395 960 -|font-size:58px').arroba(y=1560); T[-1].c[-1]['rotulo']='Marcação da cliente'; T[-1].c[-1]['valor']='@cliente'
a('A','A13','Story · Último dia','s','vender').cena(ex='38').t('tit','Letra de mão','último dia','m br','98 1100 880 -|font-size:84px').t('sobre','Campanha e semana','Summer Sale | semana 1','t br','108 1268 860 -|font-size:48px').e('li br','108 1356 972 -').t('hora','Horário de encerrar','até às 00h','p br','108 1382 860 -|font-size:36px','até às 18h').t('sub','O que muda amanhã','amanhã muda a arara','p br','108 1444 860 -|font-size:32px').arroba()
a('A','A14','Story · Agradecimento','s','prova').cena('Foto da equipe ou da loja','06').t('tit','Letra de mão','com carinho','m br c','90 850 900 -|font-size:84px').t('sub','Linha de baixo','foi muito bom ter você aqui neste verão','p br c','140 1010 800 -|font-size:36px').arroba()
def placa(op,cod,nome,ls):
    m=a(op,cod,'Placa da arara · A4','p','vender').t('mao','Letra de mão','hello','m dq c','90 330 900 -|font-size:84px').t('tit','Nome da campanha',nome,'t c','90 490 900 -|font-size:76px').e('li dq','390 640 300 -')
    y=690
    for ch,rot,v,ex,fs in ls: m.t(ch,rot,v,'p c','90 %d 900 -|font-size:%dpx'%(y,fs),ex); y+=int(fs*1.75)*(v.count('\n')+1)
    m.logo('365 1290 350 110')
placa('A','A15','Summer Sale',[('cat','Categoria da semana','Categoria','Vestidos',52),('of','Condição da semana','condição da semana','até 30% nesta arara',44),('dt','Datas','de 01 a 10/01',None,40)])
# ───────── SUMMER COLLECTION
a('B','B1','Story · Detalhe no sol','s','desejo').cena('Detalhe da peça no sol','rec/mar.jpg').t('tit','Letra de mão','tem verão chegando','m br c','40 860 1000 -|font-size:66px').t('sub','Linha de baixo','adivinha qual peça é essa','p br c','90 1000 900 -|font-size:34px').arroba()
a('B','B2','Feed · Capa Summer Collection','f','novidade').cena(ex='26').t('mao','Letra de mão','hello','m br','100 930 600 -|font-size:62px').t('tit','Nome da campanha','Summer Collection | 27','t br','108 1055 860 -|font-size:52px').e('li br','108 1142 972 -').t('sub','Os 3 momentos e a data','praia, passeio e noite\nabre 01/01','p br','108 1166 800 -|font-size:32px').arroba()
a('B','B3','Feed · Look do momento','f','desejo').foto('foto','Foto do look completo','0 0 1080 1440','33').e('vb','- - - 600').t('mom','Momento (letra de mão)','praia','m br','98 1010 800 -|font-size:66px','passeio').e('li br','108 1150 972 -').t('pecas','Peças do look','Peça 1, peça 2 e peça 3','p br','108 1176 860 -|font-size:34px','Camisa de linho, calça reta e sandália').arroba()
a('B','B4','Feed · Benefício da abertura','f','vender').cena('Foto de fundo (cenário)').t('mao','Letra de mão','só na abertura','m br c','90 440 900 -|font-size:62px').t('tit','O benefício (um só)','Seu benefício','t br c','140 600 800 -|font-size:56px','Frete por nossa conta').e('li br','480 760 120 -').t('pr','Prazo','de 01 a 03/01','p br c','140 790 800 -|font-size:36px').t('como','Como comprar','chame no WhatsApp ou venha até a loja','p br c','140 860 800 -|font-size:32px').arroba()
a('B','B5','Story · Bastidor da arara','s','desejo').cena('Foto da arara sendo montada','06').t('tit','Letra de mão','peça por peça','m br','98 1180 880 -|font-size:72px').e('li br','108 1335 972 -').t('sub','Linha de baixo','poucas peças, escolhidas a dedo','p br','108 1362 860 -|font-size:34px').arroba()
amanha('B','B6','Summer Collection','benefício até 03/01','frete por nossa conta até 03/01','rec/cena.jpg')
m=a('B','B7','Story · Abriu, 3 looks','s','vender').cena('Foto de fundo (cenário)').t('mao','Letra de mão','está aberta','m br','98 330 880 -|font-size:66px').t('tit','Nome da campanha','Summer Collection','t br','108 474 860 -|font-size:50px').e('li br','108 560 972 -')
for i,(n,x) in enumerate([('praia',62),('passeio',391),('noite',720)]): m.foto(f'foto{i}',f'Look {n}',f'{x} 660 298 560',f'rec/pref{i+1}.jpg').t(f'n{i}',f'Momento {i+1}',n,'p br c',f'{x} 1240 298 -|font-size:34px')
m.t('sub','Linha de baixo','me chama que eu separo o seu','p c br','90 1400 900 -|font-size:32px').arroba()
a('B','B8','Story · Último dia do benefício','s','vender').cena(ex='rec/chapeu.jpg').t('sobre','Letra de mão','é hoje','m br','98 1060 880 -|font-size:84px').t('tit','O que acaba hoje','Último dia do benefício','t br','108 1228 860 -|font-size:50px','Último dia do frete por nossa conta').e('li br','108 1372 972 -').t('hora','Horário','até às 00h','p br','108 1398 860 -|font-size:36px','até às 20h').t('sub','Linha de baixo','a coleção continua','p br','108 1460 860 -|font-size:32px').arroba()
a('B','B9','Story · Cliente nas férias','s','prova').cena('Foto de fundo (cenário)').foto('foto1','Foto da cliente (com autorização)','170 400 740 960|border:14px solid #fff','38').t('tit','Letra de mão','a coleção em férias','m br c','60 1395 960 -|font-size:58px').arroba(y=1560); T[-1].c[-1]['rotulo']='Marcação da cliente'; T[-1].c[-1]['valor']='@cliente'
a('B','B10','Story · Eu monto a sua mala','s','vender').cena('Foto da mala ou das peças','rec/cena.jpg').t('mao','Letra de mão','ainda vai viajar?','m br','98 640 900 -|font-size:68px').t('tit','Chamada','Eu monto a sua mala','t br','108 790 860 -|font-size:52px').e('li br','108 880 972 -').t('lista','O que contar','me conta pra onde vai\ne quantos dias você fica','p br','108 908 860 -|font-size:34px').t('fim','Como chamar','te mando os looks no WhatsApp','p br','108 1030 860 -|font-size:32px').arroba()
a('B','B11','Story · Look do dia','s','desejo').cena('Foto do look','rec/chapeu.jpg').t('tit','Letra de mão','look do dia','m br','98 1210 880 -|font-size:68px').e('li br','108 1360 972 -').t('nome','Peças do look','Nome das peças','p br','108 1386 860 -|font-size:36px','Camisa branca e calça de linho').arroba()
ultimas('B','B12','06','Regata de cetim')
reels('B','B13','rec/mar.jpg','um look só','Da praia ao jantar','Summer Collection')
placa('B','B14','Summer Collection',[('sub','Os 3 momentos','praia\npasseio\nnoite',None,48)])
m=a('B','B15','Reels · Capa da mala','s','desejo').cena('Foto do cenário')
m.t('mao','Letra de mão','a mala','m br','98 300 880 -|font-size:72px').t('tit','Título do vídeo','das férias','t br','108 446 860 -|font-size:52px').e('li br','108 532 972 -').t('sub','Linha de baixo','o que não pode faltar','p br','108 556 860 -|font-size:32px')
m.e('','420 672 240 90|border:20px solid #7A4B2E|border-radius:34px 34px 0 0').e('','100 740 880 900|background:#F3EADD|border:22px solid #8A5836|border-radius:56px|box-shadow:0 26px 60px rgba(20,13,9,.45)').e('','142 782 796 816|border:3px dashed #B98F6B|border-radius:30px|opacity:.7')
for i,(ch,rot,sil,pos,z,ex) in enumerate([('peca1','Peça 1','blusa','168 806 230 470',3,'maio1'),('peca2','Peça 2','blusa','392 812 310 350',3,'camisa3'),('peca3','Peça 3','saia','676 806 240 560',3,'saia2'),('peca4','Peça 4','calcado','176 1330 330 200',4,'sand1'),('item1','Bolsa','bolsa','430 1150 230 250',4,'bolsa3'),('item2','Óculos','oculos','530 1420 170 84',4,'oculos2'),('item3','Chapéu','chapeu','664 1380 256 170',4,'chapeu3')]): m.peca(ch,rot,sil,pos,z,'rec/'+ex+'.png')
# ───────── MASCULINO (referência da Camilla: moldura de foto instantânea com o tecido de perto, letra de forma pequena)
MOLD='background:#fff|box-shadow:0 14px 40px rgba(20,13,9,.28)'
def mold(m,x,y,w,ch,rot,ex,ct,rt,val,fs=36,h2=None):
    b=int(w*.055);q=w-2*b;m.e('',f'{x} {y} {w} {q+b+int(fs*4.1)}|{MOLD}').foto(ch,rot,f'{x+b} {y+b} {q} {q}',ex)
    m.t(ct,rt,val,'f c',f'{x+b} {y+b+q+int(fs*.75)} {q} -|font-size:{fs}px|line-height:1.18|text-transform:uppercase|color:#2A1D16');return m
m=a('H','H1','Carrossel · 1 Capa do tecido','f','desejo').foto('foto','Foto do look no corpo','0 0 1080 1440','rec/h_corpo.jpg');mold(m,270,480,540,'det','Foto do tecido de perto','rec/h_tecido.jpg','tit','Título','Texturas do\nverão 27')
m=a('H','H2','Carrossel · 2 Detalhe','f','desejo').foto('foto','Foto do tecido bem de perto','0 0 1080 1440','rec/h_tecido.jpg').e('vb','- - - 480').t('tit','Nome do tecido ou da peça','Nome do tecido','f br','90 1130 860 -|font-size:40px|text-transform:uppercase','Malha canelada').t('ben','O que ele faz por quem usa','leve, não marca e seca rápido','p br','90 1194 860 -|font-size:32px').arroba()
m=a('H','H3','Carrossel · 3 Look com detalhe','f','desejo').foto('foto','Foto do look','0 0 1080 1440','rec/h_manga.jpg');mold(m,650,900,340,'det','Foto do detalhe de perto','rec/h_gola.jpg','tit','Nome do detalhe','Gola\nfirme',28);m.arroba()
m=a('H','H4','Carrossel · 4 Qual é a sua?','f','desejo').foto('foto','Foto de fundo','0 0 1080 1440','rec/h_corpo.jpg').e('vn','- - - -').t('tit','Pergunta','Qual é a sua?','f br c','90 250 900 -|font-size:44px|text-transform:uppercase')
for i,f in enumerate(['h_tecido','h_manga','h_gola']): mold(m,60+i*325,480,310,f'foto{i+1}',f'Foto {i+1}','rec/'+f+'.jpg',f'n{i+1}',f'Nome {i+1}',str(i+1),30)
m.t('sub','Convite','comenta o número','p c br','240 1000 600 -|font-size:32px').arroba()
def hs(cod,nome,obj,tit,extra):
    m=a('H',cod,nome,'s',obj).foto('foto','Foto do look no corpo','0 0 1080 1920','rec/h_corpo.jpg');mold(m,250,680,580,'det','Foto do tecido de perto','rec/h_tecido.jpg','tit','Título',tit,38)
    if extra: m.e('vb','- - - 560').t('sub','Linha de baixo',extra,'p br c','90 1500 900 -|font-size:34px').arroba()
hs('H5','Story · Campanha no ar','vender','Summer Sale\nsemana 1','me chama que eu separo o seu')
hs('H6','Reels · Capa','desejo','3 looks\ndo verão',None)
def html(m):
    col='Janeiro · '+{'A':'Summer Sale','B':'Summer Collection','C':'Carrossel da coleção','H':'Masculino'}[m.op]
    d=dict(nome=m.nome,segmento='Todos os nichos',colecao=col,grupo=col,ordem=int(m.cod[1:]),largura=m.w,altura=m.h,campos=m.c)
    body=''.join(m.b);sil=''.join(f'.{n}{{background-image:{PESSOA if n=="pessoa" else SILS[n]}}}' for n in sorted(m.sil))
    return d,f'<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>{m.nome}</title><style>{MAO if chr(34)+"m " in body else ""}{CSS%dict(w=m.w,h=m.h)}{sil}</style><script type="application/json" id="modelo">{json.dumps(d,ensure_ascii=False)}</script></head><body><div class="card">{body}</div></body></html>'
if __name__=='__main__':
    out=[]
    for f in glob.glob('modelos/*.html'): os.remove(f)
    for m in T:
        d,h=html(m);open(f'modelos/{m.cod}.html','w').write(h);out.append(dict(cod=m.cod,objetivo=m.obj,ex=m.ex,**d))
    json.dump(out,open('modelos.json','w'),ensure_ascii=False,indent=1);print(len(out))
