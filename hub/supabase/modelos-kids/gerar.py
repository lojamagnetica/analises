# Modelos do Infantil "peça por peça": 3 carrosséis (capa, peças com os detalhes apontados e fechamento) e 4 imagens únicas.
# Usa a mesma base dos modelos de janeiro. Letra pequena, sem preço e sem tamanho. As fotos de exemplo não ficam no repositório.
import sys,json,glob,os
sys.path.insert(0,'../modelos-janeiro')
from gerar import M,st,SIL,SILS,L
COL='Infantil, peça por peça'
CSS="""*{box-sizing:border-box;margin:0;padding:0}body{width:1080px;height:1440px;overflow:hidden}
.card{position:relative;width:1080px;height:1440px;overflow:hidden;background:var(--fundo-arte,var(--fundo));color:var(--texto);font-family:var(--fonte-apoio,Arial);font-weight:400}
.card>*{position:absolute}.c{text-align:center}.r{text-align:right}
.s{font-family:MontCGR,Georgia,serif;font-weight:300;line-height:1.15}.p{line-height:1.45}.ca{letter-spacing:.16em;text-transform:uppercase}.f{font-weight:600}
.peca{background-repeat:no-repeat;background-size:contain;background-position:center bottom;background-image:@SIL@}
.so{border-radius:50%;background:radial-gradient(closest-side,rgba(60,48,36,.30),rgba(60,48,36,.14) 55%,rgba(60,48,36,0))}
.g{height:2px;background:currentColor;opacity:.7}.g::after{content:"";position:absolute;top:-5px;width:12px;height:12px;border-radius:50%;background:currentColor}.ge::after{right:-6px}.gd::after{left:-6px}
[data-logo]{object-fit:contain}.en{background-repeat:no-repeat;background-size:contain;background-position:center}
""".replace('@SIL@',SIL)
V=lambda corpo,cor='--destaque':f'<svg viewBox="0 0 100 100" style="width:100%;height:100%;display:block;color:var({cor})">{corpo}</svg>'
ESTRELA='<path fill="currentColor" d="M50 6l13 29 31 4-23 21 6 32-27-16-27 16 6-32L6 39l31-4z"/>'
ESPIRAL='<path fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" d="M50 52c2-6 11-3 11 4s-10 13-19 8-12-19-4-28 26-11 36 2 8 35-6 46"/>'
ONDA='<path fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" d="M4 58l18-14 18 14 18-14 18 14 20-14"/>'
T=[]
class K(M):
    def __init__(s,cod,nome,obj): super().__init__('K',cod,nome,1440,obj);T.append(s)
    def x(s,h,pos): s.b.append(f'<div style="{st(pos)}">{h}</div>');return s
    def assina(s): return s.t('arroba','O @ da sua loja','@nomedaloja','p c ca',"240 1340 600 -|font-size:24px|text-transform:none|opacity:.7")
def ficha(cod,nome,tit,sub,frase,box,det,obj='desejo',rot='Foto da peça (fundo liso)'):
    m=K(cod,nome,obj).t('tit','Nome da peça',tit,'s c','90 96 900 -|font-size:60px').t('sub','Linha de baixo',sub,'p c ca','90 178 900 -|font-size:25px')
    m.e('so','300 1055 480 70');m.s=None;m.peca('peca',rot,'vaz','262 285 556 800',3)
    x0,y0,w,h=box;k=min(556/w,800/h)
    for i,(lado,x,y,v) in enumerate(det,1):
        X=round(540+(x-x0-w/2)*k);Y=round(1085-(y0+h-y)*k);n=v.count('\n')+1
        a,b=(246,X) if lado=='e' else (X,834)
        m.b.append(f'<div class="g g{lado}" data-se="d{i}" style="{st(f"{a} {Y} {b-a} 2")};z-index:6"></div>')
        m.t(f'd{i}',f'Detalhe {i} (apague se não usar)',v,'p'+(' r' if lado=='e' else ''),f'{40 if lado=="e" else 846} {Y-round(n*18.5)} {194} -|font-size:26px|line-height:1.4')
    return m.t('frase','Frase curta',frase,'s c','110 1190 860 -|font-size:40px').assina()
def capa(cod,nome,tit,sub,pecas):
    m=K(cod,nome,'novidade').logo('80 96 220 84').t('arr','Convite para arrastar','arrasta','p r f','640 118 300 -|font-size:27px')
    m.x('<svg viewBox="0 0 48 24" style="width:100%;height:100%;display:block"><path fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" d="M3 12h40M33 3l10 9-10 9"/></svg>','956 126 44 22')
    m.t('tit','Título',tit,'s','80 236 900 -|font-size:72px').t('sub','Linha de baixo',sub,'p','80 420 800 -|font-size:31px')
    for i,(x,y,w,h,z) in enumerate(pecas,1): m.e('so',f'{x+w*.12:.0f} {y+h-28} {w*.76:.0f} 56').peca(f'peca{i}',f'Foto da peça {i} (fundo liso)','vaz',f'{x} {y} {w} {h}',z)
    return m.assina()
def fim(cod,nome,tit,sub,obj='vender',y=560):
    m=K(cod,nome,obj).x(V(ESTRELA,'--texto'),'76 76 84 84').x(V(ESPIRAL),'910 80 96 96').x(V(ONDA,'--texto'),'76 1270 130 90|opacity:.55').x(V(ESTRELA),'938 1286 58 58')
    m.t('tit','Título',tit,'s c',f'120 {y} 840 -|font-size:72px').t('sub','Convite',sub,'p c','160 700 760 -|font-size:33px').logo('420 1130 240 90')
    return m.assina()
BOX=dict(listrado=(351,234,376,796),babados=(273,234,537,796),macaquinho=(264,233,557,710),picoles=(347,234,386,797),pink=(261,231,557,736),vermelho=(275,233,530,799),verde=(261,233,558,708),manga=(262,231,557,797),alcinha=(273,234,533,797),dino=(287,234,505,797),rosa=(266,234,547,796))
F={}
def fi(cod,nome,p,*a,**k): F[cod]={'peca':p};return ficha(cod,nome,*a[:3],BOX[p],a[3],**k)
# ───── A coleção chegou (6 telas)
capa('P1','Coleção chegou · 1 Capa','A coleção praia\nchegou','Maiôs e macaquinho pra ela aproveitar o verão.',[(60,560,330,690,2),(262,600,350,560,3),(440,570,400,590,4),(690,560,330,690,2)]);F['P1']=dict(peca1='listrado',peca2='babados',peca3='macaquinho',peca4='picoles')
fi('P2','Coleção chegou · 2 Peça','listrado','Maiô Listrado','azul · amarelo · rosa','Três cores num maiô só.',[('e',404,256,'Um ombro só'),('d',684,312,'Alcinha fina'),('d',712,568,'Blocos de cor')])
fi('P3','Coleção chegou · 3 Peça','babados','Maiô Babados','arco-íris em camadas','Um arco-íris pra vestir.',[('e',325,288,'Alça com\nlacinho'),('d',733,472,'Babados em\ncamadas'),('e',348,648,'Seis camadas\nde cor')])
fi('P4','Coleção chegou · 4 Peça','macaquinho','Macaquinho de Praia','peça única · manga longa','Proteção e diversão no mesmo look.',[('e',543,360,'Zíper frontal'),('d',761,480,'Manga longa\nestampada'),('e',465,632,'Estampa\nde mar'),('d',692,858,'Peça única')])
fi('P5','Coleção chegou · 5 Peça','picoles','Maiô Picolés','estampa de picolés','Pra refrescar o verão dela.',[('e',386,256,'Alça larga'),('d',640,320,'Decote\nredondo'),('d',656,568,'Estampa de\npicolés')])
fim('P6','Coleção chegou · 6 Convite','Bora pra praia?','Chama no direct e garante o dela,\na coleção chegou agora.')
# ───── Uma peça, três cores (5 telas)
capa('T1','Três cores · 1 Capa','Um vestido,\ntrês cores','O vestido de corações para ela escolher a cor do dia.',[(40,600,430,620,2),(325,560,430,680,4),(610,600,430,620,3)]);F['T1']=dict(peca1='pink',peca2='vermelho',peca3='verde')
D=lambda y1,y2,y3,y4,m,c,s:[('e',497,y1,'Gola redonda'),('e',m,y2,'Manga com\nbabado'),('d',c,y3,'Cintura\nfranzida'),('d',s,y4,'Saia rodada')]
fi('T2','Três cores · 2 Primeira cor','pink','Vestido Corações','pink','O pink que ilumina qualquer dia.',D(254,350,496,760,306,683,714))
fi('T3','Três cores · 3 Segunda cor','vermelho','Vestido Corações','vermelho','Vermelho de festa, sem precisar de ocasião.',D(256,360,520,808,317,677,710))
fi('T4','Três cores · 4 Terceira cor','verde','Vestido Corações','verde','O verde que foge do óbvio.',D(254,346,488,744,306,684,720))
fim('T5','Três cores · 5 Convite','Um de cada cor,\npor favor?','Comenta a cor preferida dela\ne chama no direct pra garantir.',y=480)
# ───── A mesma cor, de dois jeitos (4 telas)
capa('J1','Dois jeitos · 1 Capa','Vermelho,\nde dois jeitos','Manga curta ou alcinha: o mesmo charme, duas propostas.',[(70,560,470,690,3),(540,560,470,690,3)]);F['J1']=dict(peca1='manga',peca2='alcinha')
fi('J2','Dois jeitos · 2 Primeiro jeito','manga','Vestido Vermelho','manga curta','O clássico pra festa e pro dia a dia.',[('e',484,256,'Gola redonda'),('d',748,374,'Manguinha\ncurta'),('e',395,598,'Cintura\nmarcada'),('d',717,804,'Saia rodada')])
fi('J3','Dois jeitos · 3 Segundo jeito','alcinha','Vestido Vermelho','alcinha','Fresquinho pros dias de calor.',[('e',419,264,'Alcinha fina'),('d',626,312,'Decote reto'),('e',400,616,'Cintura\nmarcada'),('d',712,808,'Saia rodada')])
fim('J4','Dois jeitos · 4 Convite','Qual é o seu?','Comenta aqui: MANGA CURTA ou ALCINHA?\nE chama no direct pra garantir.')
# ───── Imagem única
fi('U1','Conjunto com detalhes, menina','rosa','Conjunto Rosa e Marinho','blusa + short','O look resolvido em 1 minuto.',[('e',474,408,'Corações com\nlacinhos'),('d',768,376,'Manga com\nbabado'),('d',659,712,'Short de\nelástico')],rot='Foto do conjunto (fundo liso)')
fi('U2','Conjunto com detalhes, menino','dino','Conjunto Dino','camiseta + bermuda','O favorito de quem ama dinossauro.',[('e',502,456,'Dino de\nbloquinhos'),('d',670,808,'Bermuda\nbege'),('d',770,992,'Etiquetinha\nlateral')],rot='Foto do conjunto (fundo liso)')
m=K('U3','Dica da semana','prova').x(V(ESPIRAL),'900 84 100 100').t('cab','Chamada','Dica da semana','p ca f','80 118 700 -|font-size:26px|color:var(--destaque)')
m.t('tit','Título','Seu filho precisa\nmais de presença\ndo que de presentes','s','80 440 900 -|font-size:80px').t('txt','Texto da dica','Na hora de escolher o look, deixe ele participar:\nofereça 2 opções e deixe a decisão com ele.\nAutonomia também se veste.','p','80 750 900 -|font-size:34px')
m.x(V(ONDA,'--texto'),'76 1210 130 90|opacity:.55').logo('780 1290 220 84').t('arroba','O @ da sua loja','@nomedaloja','p','80 1320 500 -|font-size:26px|opacity:.7')
def html(m):
    d=dict(nome=m.nome,segmento='Infantil',colecao=COL,grupo=COL,ordem=ORD[m.cod],largura=1080,altura=1440,campos=m.c)
    neutro='#EDE5DC' if m.cod in ('P6','T5','J4','U3') else '#FEFAF1'
    return d,f'<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>{m.nome}</title><style>{CSS}</style><script type="application/json" id="modelo">{json.dumps(d,ensure_ascii=False)}</script></head><body><div class="card" data-fundo-marca="{neutro}">{"".join(m.b)}</div></body></html>'
if __name__=='__main__':
    ORD={m.cod:i for i,m in enumerate(T,1)};out=[]
    for f in glob.glob('modelos/*.html'): os.remove(f)
    for m in T:
        d,h=html(m);open(f'modelos/{m.cod}.html','w').write(h);out.append(dict(cod=m.cod,objetivo=m.obj,ex=F.get(m.cod,{}),**d))
    json.dump(out,open('modelos.json','w'),ensure_ascii=False,indent=1);print(len(out))
