# Modelos de janeiro, padrão premium (referência da Camilla no Canva, páginas 1 a 5): a foto manda, letra pequena,
# um toque de letra de mão, linha fina e nada de preço nem de tamanho na arte.
import base64,json,re,glob,os
H='../../'
TEX='tex/'
b=lambda p:base64.b64encode(open(p,'rb').read()).decode()
MAO="@font-face{font-family:Mao;src:url(data:font/woff2;base64,"+b(H+'public/fontes/homemade-apple-400.woff2')+") format('woff2')}"
SILS={}
for f in glob.glob(H+'supabase/modelos-looks/*.html'):
    for n,u in re.findall(r'^\.(\w+)\{background-image:(url\("data:image/svg.*?"\))\}',open(f).read(),re.M): SILS[n]=u
SIL="url(\"data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 500'%3E%3Cg fill='none' stroke='%23000' stroke-opacity='.13' stroke-width='3' stroke-linejoin='round' stroke-linecap='round'%3E%3Cpath d='M200 92v-14a17 17 0 1 0-17-17'/%3E%3Cpath d='M200 92L108 140h184Z'/%3E%3Cpath d='M150 142q50 44 100 0l18 30q-20 46-14 84l46 164q-100 26-200 0l46-164q6-38-14-84Z'/%3E%3C/g%3E%3C/svg%3E\")"
PESSOA="url(\"data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 760'%3E%3Cpath fill='%23CDBFB2' stroke='%23B7A696' stroke-width='3' d='M150 20q42 0 42 52t-28 66l4 18q70 14 82 60l26 190-30 6-34-150-8 90 22 400H46l22-400-8-90-34 150-30-6 26-190q12-46 82-60l4-18q-28-14-28-66t42-52Z'/%3E%3C/svg%3E\")"
CSS="""*{box-sizing:border-box;margin:0;padding:0}body{width:%(w)dpx;height:%(h)dpx;overflow:hidden}
.card{position:relative;width:%(w)dpx;height:%(h)dpx;overflow:hidden;background:var(--fundo-arte,var(--fundo));color:var(--texto);font-family:var(--fonte-apoio,Arial);font-weight:400}
.card>*{position:absolute}i{font-family:MontCG,Georgia,serif;font-style:italic;font-weight:500;font-size:1.14em;line-height:0}
.foto{background-color:var(--apoio);background-image:@SIL@;background-size:cover;background-position:center;background-repeat:no-repeat}
.vn{inset:0;background:rgba(20,13,9,.32);pointer-events:none}.vb{left:0;right:0;bottom:0;background:linear-gradient(to top,rgba(20,13,9,.55),rgba(20,13,9,0));pointer-events:none}
.br{color:#fffdfa;text-shadow:0 0 26px rgba(20,13,9,.5),0 1px 4px rgba(20,13,9,.4)}.c{text-align:center}.r{text-align:right}.dq{color:var(--destaque)}
.m{font-family:Mao,cursive;line-height:1.5}.t{line-height:1.22}.p{line-height:1.5}.f{font-weight:600}
.li{height:2px;background:currentColor;opacity:.75}.bf{background:var(--fundo-arte,var(--fundo))}.ba{background:var(--apoio)}
.peca{background-repeat:no-repeat;background-size:contain;background-position:center}[data-logo]{object-fit:contain}.fl{display:flex;flex-direction:column}
""".replace('@SIL@',SIL.replace('%','%%'))
GIF='data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=='
def st(s):
    k=['left','top','width','height'];o=[];x=s.split('|')
    for n,v in zip(k,x[0].split()):
        if v!='-':o.append(f'{n}:{v}px')
    return ';'.join(o+x[1:])
class M:
    def __init__(s,op,cod,nome,h,obj): s.op,s.cod,s.nome,s.w,s.h,s.obj=op,cod,nome,1080,h,obj;s.c=[];s.b=[];s.ex={};s.sil=set();s.tex=None
    def e(s,cls,pos): s.b.append(f'<div class="{cls}" style="{st(pos)}"></div>');return s
    def foto(s,ch,rot,pos,ex=None): s.c.append(dict(chave=ch,rotulo=rot,tipo='foto',valor=''));s.b.append(f'<div class="foto" data-campo="{ch}" style="{st(pos)}"></div>');s.ex[ch]=ex and 'f:'+ex;return s
    def fundo(s,tex): s.tex=tex;s.c.append(dict(chave='fundo',rotulo='Foto de fundo (se quiser trocar)',tipo='foto',valor=''));s.b.append('<div class="foto fd" data-campo="fundo" style="inset:0"></div>');return s.e('vb','- - - 340|opacity:.9') if tex=='palmeira' else s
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
# ───────── KIT DE POSTS (segunda referência da Camilla no Canva): cartões sobre textura, moldura, mural e mood.
# Os fundos são desenhados por fundos.py (nenhuma foto de terceiros) e a loja pode trocar pela foto dela.
TX=lambda n:'background-image:url(data:image/jpeg;base64,'+b(TEX+n+'.jpg')+')'
# As claras são só o relevo, em cinza: a cor vem da paleta da loja (--tinta) ou da que ela escolher (--fundo-arte).
ESCURAS=('linhoesc','palmeira')
TINTA=';background-color:var(--fundo-arte,var(--tinta,#EFE9E0));background-blend-mode:multiply'
def base(op,n,nome,obj,tex): return a(op,f'{op}{n}','Feed · '+nome,'f',obj).fundo(tex)
def ico(p,vb='0 0 48 48',cor='%232A1D16'): return f"background:url(&quot;data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='{vb}' fill='none' stroke='{cor}' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'%3E{p}%3C/svg%3E&quot;) center/contain no-repeat"
LUPA="%3Ccircle cx='20' cy='20' r='12'/%3E%3Cpath d='M29 29l12 12'/%3E"
CORACAO="%3Cpath d='M24 41S6 30 6 17a9 9 0 0 1 18-3 9 9 0 0 1 18 3c0 13-18 24-18 24Z'/%3E"
ENVIA="%3Cpath d='M42 6L20 28M42 6L28 42l-8-14L6 20Z'/%3E"
SETA="%3Cpath d='M6 24h36M30 12l12 12-12 12'/%3E"
CX='background:var(--fundo)|box-shadow:0 18px 50px rgba(20,13,9,.16)'
UP='text-transform:uppercase|letter-spacing:.16em'
def rodape(m,cls='br',esq='nome da loja'): return m.t('rod','Rodapé, à esquerda',esq,'p '+cls,f'76 1330 440 -|font-size:24px').t('arroba','O @ da sua loja','@nomedaloja','p r '+cls,'564 1330 440 -|font-size:24px')
# — Summer Sale —
m=a('A','A16','Feed · Sale em três','f','vender').e('bf','0 0 1080 1440').t('esq','Canto esquerdo','edição de verão','p','228 236 330 -|font-size:24px|'+UP).t('dir','Canto direito','2027','p r','590 236 262 -|font-size:24px|'+UP).e('li','228 288 624 -|opacity:.3')
for i in range(3): m.t(f's{i+1}',f'Palavra {i+1}','sale','f c dq',f'180 {330+i*236} 720 -|font-size:236px|line-height:1|letter-spacing:-.02em|text-transform:uppercase|opacity:{(.22,.4,.62)[i]}')
m.t('sub','Linha de baixo','Summer Sale abre 01/01','p c','140 1110 800 -|font-size:36px').arroba('')
m=base('A',17,'Celular, abriu','vender','sombra').e('','326 262 428 850|border:3px solid #2A1D16|border-radius:64px|background:var(--fundo)').foto('foto','Foto do look','342 278 396 818|border-radius:50px','rec/pref1.jpg').e('','470 296 140 26|background:#2A1D16|border-radius:20px')
m.e('ba','406 992 268 64').t('bt','Botão','me chama','p c','406 1003 268 -|font-size:27px|'+UP).t('tit','Nome da campanha','Summer Sale | 27','t c','140 1158 800 -|font-size:46px').t('sub','Linha de baixo','abriu hoje, no WhatsApp e na loja','p c','140 1226 800 -|font-size:30px').arroba('')
m=base('A',18,'Etiqueta da semana','vender','linho').e('','452 250 176 300|border:3px solid #8A7A68|border-radius:88px 88px 60px 60px').e('','374 496 332 480|'+CX+'|border-radius:120px 120px 14px 14px').e('','522 530 36 36|border-radius:50%|background:#B9AA98')
m.t('sem','Semana','semana 1','p c','384 610 312 -|font-size:27px|'+UP).t('cat','Categoria da semana','Vestidos','t c','384 680 312 -|font-size:50px').e('li','490 764 100 -|opacity:.35').t('of','Condição (sem preço)','condição\nespecial','p c','384 786 312 -|font-size:30px').t('dt','Datas','de 01 a 10/01','p c','140 1040 800 -|font-size:34px');rodape(m,'')
m=base('A',19,'Celular e aviso','vender','sombra').e('','226 370 316 600|border:12px solid #2A1D16|border-radius:48px|background:var(--fundo)').e('','326 376 116 24|background:#2A1D16|border-radius:0 0 16px 16px').t('c1','Celular, em cima','Summer','t c','244 448 280 -|font-size:44px').foto('foto','Foto do look','262 540 244 270','rec/pref2.jpg').t('c2','Celular, embaixo','Sale','t c','244 842 280 -|font-size:44px')
m.e('','570 370 290 600|background:#2A1D16|border-radius:14px').t('x','Fechar','×','p br r','760 378 76 -|font-size:44px').t('t1','Aviso, linha 1','semana 1','p br c','580 530 270 -|font-size:27px|'+UP).t('t2','Aviso, em destaque','condição especial','t br c','590 594 250 -|font-size:44px').t('t3','Aviso, linha 3','em peças\nselecionadas','p br c','580 730 270 -|font-size:29px');rodape(m,'')
m=base('A',20,'Lembrete','vender','areia').e('vn','- - - -|opacity:.35').e('','236 470 608 260|border:3px solid #fffdfa|border-radius:70px').e('','402 440 276 62|background:#CDB9A2|border-radius:40px').t('lb','Etiqueta','lembrete','p c','402 450 276 -|font-size:27px|color:#2A1D16|'+UP).t('tit','A frase','a semana 1 da Summer Sale\nvai só até 10/01','p br c','256 548 568 -|font-size:36px').t('sub','Linha de baixo','me chama que eu separo a sua','p br c','240 770 600 -|font-size:30px').arroba()
m=base('A',21,'Últimas peças','vender','palmeira').e('','318 450 444 522|background:rgba(20,13,9,.8)').e('li br','366 498 348 -|opacity:.4').t('t1','Linha de cima','últimas','p br c','338 590 404 -|font-size:34px').t('t2','Em destaque','peças','t br c','338 636 404 -|font-size:84px|'+UP).t('t3','Linha de baixo','da seleção final','p br c','338 768 404 -|font-size:32px').e('','500 950 80 44|border-radius:30px|background:var(--fundo)').e('','518 958 44 28|'+ico(SETA)).arroba()
def conta(op,n,l2): base(op,n,'Contagem','novidade','agua').e('vn','- - - -').t('l1','Linha de cima','faltam só','p br c','140 500 800 -|font-size:32px|'+UP).e('','304 580 228 228|border-radius:46px|'+CX).e('','548 580 228 228|border-radius:46px|'+CX).t('n1','Primeiro número','0','t c','304 626 228 -|font-size:110px').t('n2','Segundo número','5','t c','548 626 228 -|font-size:110px').t('l2','O que vai abrir',l2,'p br c','140 846 800 -|font-size:32px').e('','376 976 328 74|background:#2A1D16|border-radius:8px').t('bt','Botão','ativa o lembrete','p br c','376 991 328 -|font-size:28px').arroba()
conta('A',22,'dias para a Summer Sale\nabrir no WhatsApp e na loja')
def cartao(op,n,nome,ex,bt): base(op,n,nome,'desejo','linho').e('','280 330 520 742|border-radius:30px|'+CX).e('','318 358 46 46|'+ico(CORACAO)).e('','716 358 46 46|'+ico(ENVIA)).foto('foto','Foto do look','318 426 444 500',ex).e('ba','318 952 444 84|border-radius:10px').t('bt','Botão',bt,'p c','318 972 444 -|font-size:31px').t('sub','Linha de baixo','manda pra amiga que vai querer também','p c','140 1120 800 -|font-size:30px').arroba('')
cartao('A',23,'Eu quero','26','comenta EU QUERO')
# — Summer Collection —
m=base('B',16,'Vem coleção aí','novidade','linho')
m.foto('f1','Foto do cenário','144 440 276 616','rec/cena.jpg').e('','422 260 424 454|background:#fffdfa|box-shadow:0 8px 26px rgba(20,13,9,.14)').foto('f2','Foto do look','448 284 372 404','26').foto('f3','Foto do tecido de perto','466 946 470 262','rec/h_tecido.jpg').e('','308 676 470 294|'+CX).e('','528 656 38 38|border-radius:50%|background:radial-gradient(circle at 35% 30%,#fff,#A9A39B)').t('tit','A frase','prepara a mala:\na Summer Collection\nabre 01/01','p c','326 744 434 -|font-size:36px').arroba('',1300)
m=base('B',17,'Mood do verão','desejo','linho').foto('f1','Foto do cenário','232 0 300 510','rec/mar.jpg').foto('f2','Foto do look','572 240 242 392','33').t('tit','Palavra','mood de verão','m','222 520 340 -|font-size:44px').e('','212 684 324 416|background:#fffdfa|box-shadow:0 8px 26px rgba(20,13,9,.14)').foto('f3','Foto do detalhe','230 702 288 318','rec/chapeu.jpg').foto('f4','Foto de outro look','558 800 302 556','26')
for x,y in((676,222),(692,782)): m.e('',f'{x} {y} 38 38|border-radius:50%|background:radial-gradient(circle at 35% 30%,#fff,#A9A39B)')
m.t('arroba','O @ da sua loja','@nomedaloja','p','212 1130 330 -|font-size:27px')
m=a('B','B18','Feed · Peças da coleção','f','desejo').e('bf','0 0 1080 1440')
for i,(ch,rot,sil,pos,ex) in enumerate([('peca1','Peça 1','blusa','130 180 420 720','maio1'),('item1','Óculos','oculos','560 330 260 110','oculos3'),('item2','Bolsa','bolsa','700 120 280 240','bolsa3'),('peca2','Peça 2','saia','570 560 430 830','saia1'),('item3','Calçado','calcado','90 1090 410 230','sand1')]): m.peca(ch,rot,sil,pos,3,'rec/'+ex+'.png')
def busca(m,x,y,w,ch,rot,v,fs=27): m.e('',f'{x} {y} {w} 78|background:#EFEBE5|border-radius:40px|z-index:8|box-shadow:0 6px 20px rgba(20,13,9,.1)').t(ch,rot,v,'p c',f'{x+20} {y+20} {w-90} -|font-size:{fs}px|color:#2A1D16|'+UP).e('',f'{x+w-66} {y+21} 36 36|z-index:9|'+ico(LUPA))
busca(m,620,470,350,'b1','Busca 1','verão 27',25);busca(m,110,960,560,'b2','Busca 2','Summer Collection',25);m.arroba('')
m=base('B',19,'Quatro combinações','desejo','linho').t('tit','Título','4 jeitos de usar neste verão','t c','140 190 800 -|font-size:42px')
for i,(x,y,ex) in enumerate([(216,300,'pref1'),(552,300,'pref2'),(216,694,'pref3'),(552,694,'cena')]): m.e('',f'{x} {y} 312 370|background:#fffdfa|border:2px solid rgba(42,29,22,.4)').foto(f'f{i+1}',f'Foto da combinação {i+1}',f'{x+8} {y+8} 296 354','rec/'+ex+'.jpg')
m.e('ba','216 1088 312 26').e('','552 1088 312 26|background:var(--destaque)').t('sub','Linha de baixo','qual é a sua cara?\ncomenta 1, 2, 3 ou 4','p c','140 1150 800 -|font-size:32px').arroba('')
def pergunta(op,n,nome,t): base(op,n,nome,'desejo','palmeira').e('','328 560 424 268|border-radius:26px|'+CX).foto('foto','Foto redonda (loja ou look)','500 516 80 80|border-radius:50%|border:5px solid #fffdfa','26').t('tit','A pergunta',t,'t c','352 618 376 -|font-size:36px').e('','372 734 336 62|background:var(--destaque)|border-radius:26px').t('bt','Convite','comenta aqui','p c br','372 744 336 -|font-size:26px').arroba()
pergunta('B',20,'Pergunta','praia, piscina\nou cidade?')
m=base('B',21,'Leveza','desejo','linho').t('tit','Letra de mão','leveza','m','178 180 700 -|font-size:72px').foto('f1','Foto do detalhe','162 390 356 666','rec/mao.jpg').foto('f2','Foto do look','546 390 356 666','33').t('sub','Linha de baixo','é o que a gente quer vestir em janeiro','p c','140 1100 800 -|font-size:32px').arroba('')
m=base('B',22,'Foto na areia','desejo','areia').e('','258 420 534 640|background:#fffdfa|box-shadow:0 24px 60px rgba(20,13,9,.4)').foto('foto','Foto do look','288 450 474 484','rec/mar.jpg').t('l1','Legenda, à esquerda','da areia\npro almoço','p','290 952 236 -|font-size:27px|line-height:1.3|color:#2A1D16').t('l2','Legenda, à direita','Summer\nCollection | 27','p r','526 952 236 -|font-size:27px|line-height:1.3|color:#2A1D16').arroba()
m=base('B',23,'Arco','desejo','linhoesc').foto('foto','Foto do look','304 270 472 730|border-radius:236px 236px 0 0','26').t('tit','Letra de mão','um look, o dia inteiro','m br c','90 1050 900 -|font-size:52px');rodape(m)
m=a('B','B24','Feed · Mural da coleção','f','desejo').e('','0 0 1080 1440|background:var(--fundo-arte,var(--apoio))')
for i,(x,y,w,h,ex) in enumerate([(-40,-60,360,330,'pref1'),(352,-120,360,560,'mar'),(744,-60,380,330,'cena'),(-40,300,360,560,'pref2'),(352,470,360,560,'33'),(744,300,380,560,'pref3'),(-40,890,360,560,'chapeu'),(352,1060,360,440,'mao'),(744,890,380,560,'26')]): m.foto(f'f{i+1}',f'Foto {i+1}',f'{x} {y} {w} {h}|rotate:-4deg|border:14px solid #fffdfa|box-shadow:0 6px 18px rgba(20,13,9,.12)',ex if ex.isdigit() else f'rec/{ex}.jpg')
m=base('B',25,'Recado na água','vender','agua').e('','242 556 596 340|border-radius:44px|'+CX).e('','474 486 132 132|border-radius:50%|background:var(--fundo)|border:3px solid #CDBFB2').logo('488 522 104 60').t('tit','O recado','me conta pra onde você vai\nque eu monto os seus looks\ne te mando no WhatsApp','p c','272 648 536 -|font-size:34px').t('arroba','O @ da sua loja','@nomedaloja','f c','272 826 536 -|font-size:26px')
m=base('B',26,'Instantânea na palmeira','prova','palmeira').e('','326 376 428 676|background:#F4F1EB|box-shadow:0 24px 60px rgba(20,13,9,.4)').foto('foto','Foto do look ou da cliente (com autorização)','354 432 372 496','33').t('leg','Legenda','verão 27','m c','346 942 388 -|font-size:36px|color:#2A1D16').arroba()
def lupa(op,n,nome,t): m=base(op,n,nome,'desejo','sombra');m.c[0]['rotulo']='Foto de fundo (peças de perto)';m.ex['fundo']='f:rec/h_tecido.jpg';m.e('','130 670 820 100|background:#2A1D16|border-radius:60px').e('','176 698 44 44|'+ico(LUPA,cor='%23fffdfa')).t('tit','A busca',t,'p br','250 692 670 -|font-size:34px').arroba()
lupa('B',27,'Busca','onde achar look leve pro verão?')
conta('B',28,'dias para a Summer Collection\nabrir no WhatsApp e na loja')
m=a('B','B29','Feed · Peça marcada','f','desejo').e('bf','0 0 1080 1440').e('','224 420 632 1020|border:2px solid #2A1D16|opacity:.6').peca('foto','Foto de pessoa com o look (fundo liso)','pessoa','260 170 560 1270|background-position:center bottom',3,'rec/m1.png').e('','90 800 400 80|background:#fffdfa|border-radius:40px|z-index:7|box-shadow:0 8px 24px rgba(20,13,9,.16)').e('','90 800 158 80|background:#2A1D16|border-radius:40px|z-index:8').t('tag','Etiqueta','look','p br c','90 820 158 -|font-size:25px|'+UP).t('nome','Nome da peça','Vestido midi','p','270 818 212 -|font-size:28px|color:#2A1D16')
m.t('tit','Título','leve do começo ao fim do dia','t c','140 110 800 -|font-size:38px')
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
# — mais modelos do masculino (27/12): três carrosséis, feed, stories e capas, sempre letra de forma pequena
CAIXA='text-transform:uppercase|letter-spacing:.08em'
def look(cod,nome,mom,pecas,ex): return a('H',cod,'Carrossel · '+nome,'f','desejo').foto('foto','Foto do look, do jeito que ela é','0 0 1080 1440',ex).e('vb','- - - 520').t('mom','Momento',mom,'f br','90 1150 860 -|font-size:38px|'+CAIXA).e('li br','90 1218 90 -').t('pecas','Peças do look',pecas,'p br','90 1236 860 -|font-size:31px').arroba()
m=a('H','H7','Carrossel · Capa 3 looks','f','desejo').e('bf','0 0 1080 1440')
for i,ex in enumerate(['g_rua','h_corpo','g_noite']): m.foto(f'f{i+1}',f'Foto do look {i+1}',f'{i*364} 0 352 1080','rec/'+ex+'.jpg')
m.t('tit','Título','3 looks para o verão','f','90 1146 900 -|font-size:44px|'+CAIXA).t('sub','Linha de baixo','do dia na rua ao jantar','p','90 1216 860 -|font-size:32px').t('arroba','O @ da sua loja','@nomedaloja','p','90 1340 600 -|font-size:27px')
look('H8','Look do dia a dia','Para o dia','Camisa de linho e calça de sarja','rec/g_rua.jpg')
look('H9','Look do fim de semana','Para o fim de semana','Bata leve e bermuda estampada','rec/h_manga.jpg')
look('H10','Look da noite','Para a noite','Polo de tricô e calça clara','rec/g_noite.jpg')
m=a('H','H11','Carrossel · Capa como escolher','f','desejo').foto('foto','Foto do detalhe da camisa','0 0 1080 1440','rec/g_punho.jpg').e('vn','- - - -|opacity:.55').e('vb','- - - 620').t('tit','Título','Como reconhecer\numa boa camisa','f br','90 1080 900 -|font-size:46px|line-height:1.3|'+CAIXA).t('sub','Linha de baixo','3 detalhes para olhar antes de levar','p br','90 1222 860 -|font-size:32px').arroba()
def det(cod,n,nome,tit,ben,ex):
    a('H',cod,'Carrossel · '+nome,'f','desejo').e('bf','0 0 1080 1440').foto('foto','Foto do detalhe bem de perto','90 90 900 940',ex).t('num','Número',n,'f dq','90 1080 100 -|font-size:40px').t('tit','O detalhe',tit,'f','190 1080 800 -|font-size:40px|'+CAIXA).t('ben','Por que importa',ben,'p','190 1150 780 -|font-size:32px').t('arroba','O @ da sua loja','@nomedaloja','p','190 1340 600 -|font-size:27px')
det('H12','1','Detalhe 1, gola','A gola','fica no lugar,\nmesmo sem gravata','rec/h_gola.jpg')
det('H13','2','Detalhe 2, punho','O punho','termina no osso do pulso\ne deixa o relógio aparecer','rec/g_punho.jpg')
det('H14','3','Detalhe 3, tecido','O tecido','respira no calor\ne fica melhor a cada uso','rec/h_tecido.jpg')
m=a('H','H15','Feed · Look montado','f','desejo').foto('foto','Foto do look montado, visto de cima','0 0 1080 1440','rec/g_flat.jpg')
for i,(x,y,w,v) in enumerate([(760,250,270,'camisa'),(790,850,240,'calça'),(720,1200,270,'mocassim')]): m.e('',f'{x} {y} {w} 66|background:#fffdfa|box-shadow:0 8px 24px rgba(20,13,9,.16)').t(f'p{i+1}',f'Nome da peça {i+1}',v,'p c',f'{x} {y+13} {w} -|font-size:27px|color:#2A1D16|'+CAIXA)
m.t('tit','Título','look\npronto','f','60 90 230 -|font-size:32px|line-height:1.4|color:#2A1D16|'+CAIXA)
m=a('H','H16','Feed · Dia ou noite?','f','desejo').foto('f1','Foto do look 1','0 0 1080 716','rec/h_manga.jpg').foto('f2','Foto do look 2','0 724 1080 716','rec/g_noite.jpg').e('vn','- - - -|opacity:.4').t('n1','Opção 1','1 · dia','f br','70 610 500 -|font-size:34px|'+CAIXA).t('n2','Opção 2','2 · noite','f br','70 1330 500 -|font-size:34px|'+CAIXA).e('','330 672 420 96|background:#fffdfa').t('tit','Pergunta','qual é o seu?','f c','330 697 420 -|font-size:32px|color:#2A1D16|'+CAIXA).t('arroba','O @ da sua loja','@nomedaloja','p r br','610 1338 400 -|font-size:27px')
m=a('H','H17','Feed · Vai comprar para ele?','f','vender').foto('foto','Foto das peças dobradas ou da loja','0 0 1080 1440','rec/g_pilha.jpg').e('vb','- - - 480|opacity:.8').t('tit','Título','Vai comprar para ele?','f c','90 170 900 -|font-size:44px|color:#2A1D16|'+CAIXA).t('sub','Linha de baixo','me conta como ele se veste\nque eu separo as opções','p c','140 246 800 -|font-size:34px|color:#2A1D16').arroba()
def capa(cod,camp,sub,ex,obj): mold(a('H',cod,f'Feed · Capa {camp}','f',obj).foto('foto','Foto do look no corpo','0 0 1080 1440',ex).e('vn','- - - -|opacity:.5').e('vb','- - - 700'),90,830,360,'det','Foto do tecido ou do detalhe','rec/h_tecido.jpg','tit','Nome da campanha',camp.replace(' ','\n',1),30).t('sub','Linha de baixo',sub,'p br','500 1180 520 -|font-size:32px').arroba(y=1345)
capa('H18','Summer Sale','3 semanas,\nabre 01/01','rec/g_rua.jpg','vender')
capa('H19','Summer Collection','a coleção de verão\nabre 01/01','rec/h_corpo.jpg','novidade')
m=a('H','H20','Story · Enquete de dois looks','s','desejo').e('bf','0 0 1080 1920').t('tit','Pergunta','Qual combina mais com você?','f c','90 400 900 -|font-size:38px|'+CAIXA)
for i,ex in enumerate(['h_corpo','g_rua']): mold(m,70+i*480,540,460,f'foto{i+1}',f'Foto do look {i+1}','rec/'+ex+'.jpg',f'n{i+1}',f'Nome do look {i+1}',['estampada','lisa'][i],32)
m.t('sub','Linha de baixo','vota aqui embaixo','p c','140 1250 800 -|font-size:32px|opacity:.75').arroba('')
def sc(cod,nome,obj,rot,ex,tit,sub,y=1470): return a('H',cod,'Story · '+nome,'s',obj).foto('foto',rot,'0 0 1080 1920',ex).e('vb','- - - 900').t('tit','Título',tit,'f br',f'90 {y} 860 -|font-size:44px|'+CAIXA).e('li br',f'90 {y+74} 90 -').t('sub','Linha de baixo',sub,'p br',f'90 {y+96} 860 -|font-size:34px').arroba()
sc('H21','Look do dia','desejo','Foto do look','rec/g_rua.jpg','Look do dia','camisa de linho e calça de sarja')
sc('H22','Chegou na loja','novidade','Foto da arara','rec/camisas.jpg','Chegou na loja','três cores, para usar o verão inteiro')
sc('H23','Últimas peças','vender','Foto das peças','rec/g_pilha.jpg','Últimas peças','me chama que eu separo a sua',400).e('vn','- - - -|opacity:.8')
m=a('H','H24','Reels · Capa do dia ao jantar','s','desejo').foto('f1','Foto do look 1','0 0 1080 956','rec/g_rua.jpg').foto('f2','Foto do look 2','0 964 1080 956','rec/g_noite.jpg').e('','240 880 600 160|background:#fffdfa').t('tit','Título do vídeo','do dia\nao jantar','f c','240 906 600 -|font-size:40px|line-height:1.35|color:#2A1D16|'+CAIXA)
def fundo_marca(m):
    # Fundo que a loja pode trocar pela paleta: as artes sem foto na tela toda e sem textura escura.
    cheia=any('data-campo="foto"' in x and f'width:1080px;height:{m.h}px' in x for x in m.b) or 'class="vn"' in ''.join(m.b[:2]) and not m.tex
    return '' if cheia or m.tex in ESCURAS else ' data-fundo-marca="#EFE9E0"'
def html(m):
    col='Janeiro · '+{'A':'Summer Sale','B':'Summer Collection','C':'Summer Collection','H':'Moda masculina'}[m.op]
    d=dict(nome=m.nome,segmento='Masculino' if m.op=='H' else 'Todos os nichos',colecao=col,grupo=col,ordem=int(m.cod[1:])+(100 if m.op=='C' else 0),largura=m.w,altura=m.h,campos=m.c)
    body=''.join(m.b);sil=''.join(f'.{n}{{background-image:{PESSOA if n=="pessoa" else SILS[n]}}}' for n in sorted(m.sil))
    if m.tex: sil+='.fd{'+TX(m.tex)+('' if m.tex in ESCURAS else TINTA)+'}'
    return d,f'<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>{m.nome}</title><style>{MAO if re.search('"m[ "]',body) else ""}{CSS%dict(w=m.w,h=m.h)}{sil}</style><script type="application/json" id="modelo">{json.dumps(d,ensure_ascii=False)}</script></head><body><div class="card"{fundo_marca(m)}>{body}</div></body></html>'
if __name__=='__main__':
    out=[]
    for f in glob.glob('modelos/*.html'): os.remove(f)
    for m in T:
        d,h=html(m);open(f'modelos/{m.cod}.html','w').write(h);out.append(dict(cod=m.cod,objetivo=m.obj,ex=m.ex,**d))
    json.dump(out,open('modelos.json','w'),ensure_ascii=False,indent=1);print(len(out))
