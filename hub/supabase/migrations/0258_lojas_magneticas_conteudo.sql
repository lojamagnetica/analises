-- Perfil da empresa vira @lojasmagneticas (14/12/2026).
-- Os posts antigos do @magnetica.hub vão para 'magnetica_arquivo' (fora do Hub, sem apagar nada) e entram os 9 primeiros conteúdos do @lojasmagneticas.
set lock_timeout='8s';
alter table public.conteudo_casa drop constraint if exists conteudo_casa_perfil_check;
alter table public.conteudo_casa add constraint conteudo_casa_perfil_check
  check (perfil in ('magnetica', 'camilla', 'claudia', 'claudiamergulhao', 'magnetica_arquivo'));
update public.conteudo_casa set perfil = 'magnetica_arquivo' where perfil = 'magnetica' and created_at < '2026-12-14';
insert into public.conteudo_casa (perfil, formato, funcao, editoria, titulo, gancho, angulo, palavra_chave, conteudo, legenda, comentario_fixado, status) values
('magnetica',$q$Reel 35s$q$,$q$Conectar$q$,$q$Fundadoras$q$,$q$1/9 · Manifesto: o que é uma loja magnética$q$,$q$Loja magnética não corre atrás de cliente.$q$,$q$Apresentar a empresa e a promessa em 35 segundos, com as duas fundadoras em cena.$q$,NULL,$q$CENA: as duas lado a lado numa loja bonita, luz natural. Camilla fala o início, Claudia completa. Legenda na tela em Outfit, off-white.

CAMILLA
> Loja magnética não corre atrás de cliente.
> Ela atrai.
CLAUDIA
> A cliente entra, se sente em casa
> e volta.
> Sem precisar de liquidação toda semana.
CAMILLA
> Isso não é sorte.
> É estratégia, calendário e um time que sabe vender.
CLAUDIA
> Eu sou a Claudia, fui lojista.
CAMILLA
> Eu sou a Camilla, mentora de lojas de moda.
AS DUAS
> E aqui é a Lojas Magnéticas.
CAMILLA
> Segue a gente para transformar a sua multimarca
> numa loja lucrativa e magnética.

CAPA: as duas na loja, título "O que é uma loja magnética?".$q$,$q$Loja magnética não depende de sorte nem de liquidação toda semana. Ela atrai a cliente certa, cria uma experiência de compra que faz voltar e vende com margem.

É isso que a gente vai construir aqui, com você: estratégia, calendário e conteúdo para multimarcas que vendem grandes marcas.

Somos a Camilla (@camillaribeiromentora) e a Claudia (@aclaudiamergulhao). Bem-vinda à Lojas Magnéticas.

Comenta MAGNÉTICA que a gente te manda por onde começar.$q$,$q$Comenta MAGNÉTICA e receba o nosso guia de por onde começar.$q$,'Roteiro pronto'),
('magnetica',$q$Carrossel foto$q$,$q$Conectar$q$,$q$Fundadoras$q$,$q$2/9 · Fundadoras: quem somos e por que nos juntamos$q$,$q$Uma veio da gestão. A outra veio do salão da loja.$q$,$q$Mostrar as duas fundadoras e o que cada uma traz. Fotos reais, carrossel de 7 slides.$q$,NULL,$q$SLIDE 1 (foto das duas): Uma veio da gestão. A outra veio do dia a dia da loja. Juntas, viraram a Lojas Magnéticas.
SLIDE 2 (foto Camilla): Camilla Ribeiro. Mentora de lojas de moda. Estratégia, números, estoque e o Método Loja Magnética.
SLIDE 3 (foto Claudia): Claudia Mergulhão. Ex-lojista. Conteúdo, live, Instagram e o que faz a cliente comprar de verdade.
SLIDE 4: Por que juntas? Porque loja que cresce precisa das duas coisas: estratégia que fecha a conta e conteúdo que faz a cliente entrar.
SLIDE 5: Para quem é: a multimarca que trabalha com grandes marcas. Não precisa ser grande. Precisa querer vender melhor, não só mais.
SLIDE 6: O que você encontra aqui: o que postar na semana, dados do varejo, estratégia de loja e casos reais.
SLIDE 7 (foto das duas): Segue a @lojasmagneticas e ativa as notificações. Toda segunda tem conteúdo pronto para a sua loja.$q$,$q$Prazer, somos a Lojas Magnéticas.

A Camilla traz a estratégia: números, estoque, metas e o Método Loja Magnética.
A Claudia traz a vivência de lojista: conteúdo, live e o que faz a cliente comprar.

Juntas, a gente ajuda multimarcas que vendem grandes marcas a virar lojas lucrativas e magnéticas.

Conta pra gente nos comentários: qual é a sua loja e de onde você é?$q$,$q$Conta aqui: qual é a sua loja e de onde você é?$q$,'Roteiro pronto'),
('magnetica',$q$Carrossel tweet$q$,$q$Atrair$q$,$q$O que postar esta semana$q$,$q$3/9 · O que postar esta semana (1ª edição)$q$,$q$5 posts para a sua loja publicar esta semana.$q$,$q$Primeira edição da série fixa de segunda. Salvável, prático, com o porquê de cada post.$q$,$q$POSTAR$q$,$q$SLIDE 1: 5 posts para a sua loja publicar esta semana (salva para não esquecer).
SLIDE 2: SEGUNDA · Bastidor da chegada. Abre as caixas da coleção nova em vídeo. Cliente ama ver primeiro.
SLIDE 3: TERÇA · Como usar. Uma peça, três jeitos de usar. É o post que mais gera "separa pra mim".
SLIDE 4: QUARTA · Prova social. Print de mensagem de cliente feliz (com autorização) ou cliente usando a peça.
SLIDE 5: QUINTA · A marca que você vende. Conta a história de uma marca do seu mix. Quem vende grandes marcas vende confiança.
SLIDE 6: SEXTA · Convite para a loja. "Separei 5 looks para o seu fim de semana." Com horário e endereço.
SLIDE 7: Quer o calendário completo do mês, com datas e ideias prontas? Comenta POSTAR que a gente te manda.$q$,$q$Toda segunda, a gente entrega o que postar na semana. Essa é a primeira edição.

Salva este post, separa as fotos hoje e deixa a semana inteira pronta.

Comenta POSTAR que a gente te manda o calendário completo do mês.$q$,$q$Comenta POSTAR e receba o calendário completo do mês.$q$,'Roteiro pronto'),
('magnetica',$q$Carrossel tweet$q$,$q$Educar mentalidade$q$,$q$Dado do varejo$q$,$q$4/9 · Dado do varejo: manter cliente vale mais que conquistar$q$,$q$Conquistar uma cliente nova custa de 5 a 25 vezes mais do que manter uma que já compra.$q$,$q$Série de terça. Um número com fonte e o que fazer com ele na loja. Tom de inteligência, sem achismo.$q$,$q$CARTEIRA$q$,$q$SLIDE 1: Conquistar uma cliente nova custa de 5 a 25 vezes mais do que manter uma que já compra. (Harvard Business Review)
SLIDE 2: E mesmo assim, a maioria das lojas gasta quase toda a energia atrás de seguidor novo.
SLIDE 3: O jogo de 2027 não é quantidade de cliente. É qualidade do ticket e cliente que volta.
SLIDE 4: O que fazer esta semana: 1. Separe as 30 clientes que mais compraram no ano.
SLIDE 5: 2. Mande uma mensagem pessoal para cada uma, com 2 peças escolhidas para ela. Sem "promoção", com cuidado.
SLIDE 6: 3. Anote quem respondeu e quem comprou. Essa é a sua carteira ativa.
SLIDE 7: Quer o passo a passo da carteira de clientes? Comenta CARTEIRA.$q$,$q$Fonte: Harvard Business Review (artigo "The Value of Keeping the Right Customers", 2014).

Seguidor novo é importante. Mas é a cliente que volta que paga as contas da loja.

Comenta CARTEIRA que a gente te manda o passo a passo para montar a sua carteira ativa.$q$,$q$Comenta CARTEIRA e receba o passo a passo da carteira de clientes.$q$,'Roteiro pronto'),
('magnetica',$q$Carrossel$q$,$q$Gerar lead$q$,$q$Calendário do mês$q$,$q$5/9 · Calendário de janeiro$q$,$q$Janeiro não é mês parado. É o mês que paga o Carnaval.$q$,$q$Carrossel com as datas e ações de janeiro. Puxa para o Calendário 2027.$q$,$q$CALENDÁRIO$q$,$q$SLIDE 1: Janeiro não é mês parado. Veja o calendário de ações da sua loja.
SLIDE 2: SEMANA 1 · Trocas de Natal. Quem vem trocar é cliente quente: tenha uma peça pronta para sugerir junto.
SLIDE 3: SEMANAS 2 E 3 · Queima de verão com estratégia. Liquidação com data para acabar e lista do que precisa sair.
SLIDE 4: Avise primeiro a sua carteira. Cliente fiel compra antes de abrir para todo mundo.
SLIDE 5: SEMANA 4 · Carnaval vem aí (9 de fevereiro). Vitrine e conteúdo de looks de Carnaval já no fim de janeiro.
SLIDE 6: O ano inteiro, com datas, campanhas e ideias de post, está no Calendário 2027.
SLIDE 7: Comenta CALENDÁRIO que a gente te manda o link.$q$,$q$Janeiro é o mês de girar estoque, reativar a carteira e preparar o Carnaval, que em 2027 é dia 9 de fevereiro.

Salva este calendário e coloca na parede do estoque.

Comenta CALENDÁRIO e receba o Calendário 2027 completo.$q$,$q$Comenta CALENDÁRIO e receba o Calendário 2027.$q$,'Roteiro pronto'),
('magnetica',$q$Reel 35s$q$,$q$Gerar lead$q$,$q$Na prática$q$,$q$6/9 · Na prática: live que vende em 20 minutos$q$,$q$Uma live boa dura 20 minutos. Não duas horas.$q$,$q$Série de quarta, com a Claudia. Mostra o roteiro da live curta. Abre a Loja ao Vivo (março).$q$,$q$LIVE$q$,$q$CENA: Claudia na loja, celular no tripé, araras ao fundo. Cortes secos a cada bloco.

CLAUDIA
> Uma live que vende dura 20 minutos.
> Não duas horas.
> Anota o roteiro.
> Primeiros 3 minutos:
> fala o que vai mostrar e o presente de quem ficar até o fim.
> Do minuto 3 ao 15:
> no máximo 8 peças.
> Cada uma com preço, tamanho e um jeito de usar.
> Do 15 ao 20:
> repete as mais pedidas
> e manda o link do WhatsApp da loja.
> Pronto.
> Curta, com começo, meio e fim.
> Em março abre a Loja ao Vivo, o nosso curso de lives.
> Comenta LIVE para entrar na lista.

CAPA: Claudia com o celular no tripé, título "Live que vende em 20 minutos".$q$,$q$Live longa cansa a cliente e cansa você. Live curta, com roteiro, vende.

3 minutos de abertura, 12 de peças, 5 de fechamento.

Em março abre a Loja ao Vivo, o curso de lives da Claudia. Comenta LIVE para entrar na lista de espera.$q$,$q$Comenta LIVE e entre na lista da Loja ao Vivo.$q$,'Roteiro pronto'),
('magnetica',$q$Reel 35s$q$,$q$Educar mentalidade$q$,$q$Estratégia de loja$q$,$q$7/9 · Estratégia de loja: o erro de estoque que trava o caixa em janeiro$q$,$q$O caixa de janeiro trava por causa de uma decisão de outubro.$q$,$q$Série de quinta, com a Camilla. Gestão de estoque e compra, com ação clara.$q$,$q$ESTOQUE$q$,$q$CENA: Camilla no estoque ou diante de uma arara cheia. Fala direto para a câmera.

CAMILLA
> O caixa de janeiro
> trava por causa de uma decisão de outubro.
> A compra do fim de ano
> foi feita pelo que você queria vender,
> não pelo que a sua cliente compra.
> Resultado:
> janeiro com estoque parado
> e boleto vencendo.
> O que fazer agora:
> separa as peças sem venda há 60 dias.
> Elas viram a sua ação de janeiro, com data para acabar.
> E a próxima compra
> nasce do relatório de vendas,
> não do showroom.
> Comenta ESTOQUE que eu te mando a planilha de giro.

CAPA: Camilla no estoque, título "O erro que trava o caixa em janeiro".$q$,$q$Estoque parado é dinheiro parado. E em janeiro ele aparece no caixa.

Separe hoje as peças sem venda há 60 dias e transforme em ação com data para acabar.

Comenta ESTOQUE e receba a planilha de giro de estoque.$q$,$q$Comenta ESTOQUE e receba a planilha de giro.$q$,'Roteiro pronto'),
('magnetica',$q$Carrossel foto$q$,$q$Gerar desejo$q$,$q$Caso de loja$q$,$q$8/9 · Caso de loja: antes e depois$q$,$q$O que mudou nesta loja em 90 dias.$q$,$q$Série de sexta. Antes e depois de uma loja da base atual. Só publicar com a autorização escrita da loja. Trocar os [colchetes] pelos dados reais.$q$,$q$CASO$q$,$q$ANTES DE POSTAR: pedir a autorização da loja por escrito e usar só números que ela confirmou.

SLIDE 1 (foto da loja): O que mudou na [nome da loja] em 90 dias.
SLIDE 2: Antes: [o problema nas palavras da lojista, ex.: "o Instagram não trazia ninguém para a loja"].
SLIDE 3: O que fizemos juntas: 1. [ação 1]. 2. [ação 2]. 3. [ação 3].
SLIDE 4 (foto antes x depois do feed ou da vitrine).
SLIDE 5: Depois: [resultado confirmado pela loja, ex.: faturamento, ticket médio ou clientes reativadas].
SLIDE 6: Nas palavras dela: "[depoimento curto]".
SLIDE 7: Quer ver o que dá para mudar na sua loja? Comenta CASO.$q$,$q$Cada loja tem um ponto que trava. Na [nome da loja] era [problema]. Em 90 dias, [resultado].

Obrigada, [@ da loja], por abrir os bastidores com a gente.

Comenta CASO que a gente te conta por onde começar na sua loja.$q$,$q$Comenta CASO e saiba por onde começar na sua loja.$q$,'Roteiro pronto'),
('magnetica',$q$Reel 35s$q$,$q$Gerar lead$q$,$q$Convite$q$,$q$9/9 · Convite: o Clube Lojas Magnéticas$q$,$q$Todo mês, a sua loja com o calendário pronto e alguém olhando os números com você.$q$,$q$Convite para o carro-chefe, que entra em janeiro. As duas em cena. Fala dos dois planos sem prometer atendimento individual no Essencial.$q$,$q$CLUBE$q$,$q$CENA: as duas numa mesa com o planner Lojas Magnéticas, notebook e caneca. Luz suave.

CAMILLA
> Imagina começar todo mês
> com o calendário da loja pronto.
CLAUDIA
> Com modelo de campanha para adaptar
> e uma aula ao vivo mostrando como aplicar.
CAMILLA
> Esse é o Clube Lojas Magnéticas.
> No Essencial, você recebe o material do mês
> e a comunidade.
CLAUDIA
> No Pro, a gente olha os números da sua loja todo mês
> e te devolve um plano de ação.
CAMILLA
> As vagas do Pro são poucas.
AS DUAS
> Comenta CLUBE
> que a gente te manda tudo.

CAPA: as duas com o planner, título "Clube Lojas Magnéticas".$q$,$q$O Clube Lojas Magnéticas abre em janeiro.

Essencial: calendário do mês seguinte, modelo de campanha para adaptar, aula ao vivo de como aplicar e comunidade.
Pro: tudo do Essencial mais análise dos números da sua loja todo mês, com plano de ação. Vagas limitadas.

Comenta CLUBE que a gente te manda os detalhes e os valores.$q$,$q$Comenta CLUBE e receba os detalhes do Clube.$q$,'Roteiro pronto');