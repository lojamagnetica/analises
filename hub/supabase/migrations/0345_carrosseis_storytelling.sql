-- Segunda rodada de carrosséis (pedido da Camilla, 23/12/2026): as imagens soltas que sobraram viram sequência,
-- com storytelling (capa que prende → desenvolvimento → fechamento que conduz) e o texto sugerido reescrito QUANDO
-- preciso. O texto novo fica no carrossel (modelos_carrossel.textos: {id da peça: {campo: texto}}), nunca na peça,
-- que continua com o texto dela onde for usada sozinha. Tudo entra "para revisar": a loja só vê depois de aprovado.
set lock_timeout = '8s';
alter table public.modelos_carrossel add column if not exists textos jsonb not null default '{}';

create or replace function pg_temp.telas(p_colecao text, p_ordens int[]) returns uuid[] language sql as $$
  select coalesce(array_agg(d.id order by o.i), '{}') from unnest(p_ordens) with ordinality o(ordem, i)
  join public.modelos_design d on d.colecao = p_colecao and d.ordem = o.ordem and d.situacao = 'aprovado'
$$;
create or replace function pg_temp.textos(p_colecao text, p jsonb) returns jsonb language sql as $$
  select coalesce(jsonb_object_agg(d.id::text, e.value), '{}') from jsonb_each(p) e
  join public.modelos_design d on d.colecao = p_colecao and d.ordem = e.key::int and d.situacao = 'aprovado'
$$;
create or replace function pg_temp.telas_data(p_data text, p_nomes text[]) returns uuid[] language sql as $$
  select coalesce(array_agg(d.id order by o.i), '{}') from unnest(p_nomes) with ordinality o(nome, i)
  join public.modelos_datas d on d.data_comemorativa = p_data and d.nome = o.nome
$$;

insert into public.modelos_carrossel (nome, colecao, fonte, pecas, textos, ordem)
select v.nome, v.colecao, 'design', pg_temp.telas(v.colecao, v.ordens), pg_temp.textos(v.colecao, v.textos::jsonb), v.ordem
from (values
  ('Do trabalho ao jantar', 'Coleção Classy', array[17,15,9,18], '{
    "17": {"tit": "Uma peça,\nduas ocasiões."},
    "15": {"tit": "De dia,\nno trabalho.", "txt": "Camisa por dentro,\ncalça reta. Leve\ne arrumada."},
    "9":  {"tit": "À noite,\nno jantar.", "txt": "Troque o sapato,\n*solte o cabelo*.\nPronta."},
    "18": {"tit": "O detalhe\n*fecha* o look", "txt": "Brinco e pulseira: te mando\nas fotos ou você vem *provar*?"}}', 5),
  ('Uma camisa, três jeitos', 'Coleção Loja', array[12,10,18,7], '{
    "12": {"txt": "Uma camisa, três jeitos de usar na semana. Arrasta para ver."},
    "10": {"ativo": "LOOK 1"},
    "18": {"ini": "DETALHE"},
    "7":  {"tit": "Como usar:", "txt": "Por dentro da calça, com cinto marcando a cintura. Te mando as fotos ou você vem provar?"}}', 5),
  ('A legging que não desce', 'Coleção Fitness', array[11,8,12], '{
    "11": {"b1": "LEGGING", "b2": "QUE NÃO DESCE"},
    "8":  {"tag": "LEGGINGS", "tit": "leggings", "txt": "Cintura alta que não desce, tecido que não marca e veste do P ao GG."},
    "12": {"kic": "REPOSIÇÃO", "tit": "NA LOJA"}}', 4),
  ('Roupa que aguenta brincar', 'Coleção Infantil', array[7,2,9,18], '{
    "7":  {"kic": "Pular, correr,\nsubir, explorar...", "tit": "Roupa que\naguenta\nbrincar!"},
    "2":  {"tit": "Roupa de criança\nprecisa deixar\n*brincar* à vontade.", "sub": "Tecido macio, costura que\nnão incomoda a pele."},
    "9":  {"tit": "Looks para\ncada fase."},
    "18": {"tit": "Do primeiro\npasso à\nescola", "sub": "Te mando as fotos ou você vem provar na loja?"}}', 4),
  ('Como escolher a roupa certa', 'Coleção Infantil', array[6,17,16,5,10], '{
    "6":  {"tit": "Como escolher\na roupa\ncerta?", "txt": "3 dicas rápidas.\nArrasta para ver."},
    "17": {"kic": "Dica 1:", "tit": "olhe a idade\nna etiqueta.", "txt": "*Tamanho pela idade é só o começo.* Compare com uma peça que já serve bem."},
    "16": {"l1": "Dica 2:", "l2": "tecido macio", "l3": "e que respira."},
    "5":  {"tit": "Dica 3:\ndeixe espaço\npara crescer."},
    "10": {"tit": "Ficou em\ndúvida?", "sub": "Me manda a idade e o tamanho\nque eu separo pra você.", "txt": "Aqui, cada peça\né escolhida com\ncarinho."}}', 5),
  ('Joia, semijoia ou bijuteria?', 'Coleção Semijoias', array[3,16,4,38], '{
    "3":  {"txt": "Joia, semijoia\nou bijuteria?\nQual a\ndiferença."},
    "16": {"tit": "Semijoia", "txt": "banho de ouro\nsobre metal:\ndura e não\nescurece."},
    "4":  {"tit": "Lembrete", "txt": "Guarde separada:\nnão risca e dura muito mais."},
    "38": {"tit": "Classic", "txt": "Compre\nhoje e\nuse\nsempre."}}', 7),
  ('Uma peça, vários looks', 'Coleção Semijoias', array[9,14,5,35], '{
    "9":  {"scr": "Peças\nversáteis", "txt": "Do trabalho ao jantar com as mesmas peças. Arrasta para ver."},
    "14": {"txt": "Com camisa\nbranca:\nfica mais\nsofisticada", "fundo": "Basic"},
    "5":  {"scr": "no dia\na dia", "txt": "Combina com\ntudo"},
    "35": {"txt": "Te mando\nas fotos ou\nvem provar?"}}', 8),
  ('Chegou a coleção', 'Coleção Semijoias', array[36,29,28,20], '{
    "36": {"kic": "Nova coleção", "tit": "Essencial", "sub": "Chegou", "data": "HOJE"},
    "29": {"scr": "Essencial", "txt": "Uma coleção\npara quem\nama peças\ndelicadas"},
    "28": {"marca": "Leve &\nchic", "selo": "Mood."},
    "20": {"txt": "Escolha a sua\ne me chama no direct", "chave": "PEÇAS"}}', 9),
  ('A tendência que voltou', 'Coleção Semijoias', array[23,32,24,15], '{
    "23": {"fundo": "Trend", "scr": "tendências\ndo verão", "txt": "Todo mundo está usando, e chegou na loja. Arrasta para ver."},
    "24": {"kic": "Reposição", "tit": "Na loja", "txt": "Os queridinhos\nestão de volta"},
    "15": {"b1": "Te mando as fotos", "b2": "ou vem provar?"}}', 10),
  ('Achados da semana', 'Trend Edit', array[3,5,4,9], '{
    "3": {"tit": "achados da\nsemana >"},
    "5": {"tit": "o look de\nhoje."},
    "4": {"tit": "não consigo\nescolher só\numa peça\ndessa\ncoleção."},
    "9": {"tit": "Chegou peça nova que combina com tudo. Te mando as fotos ou você vem provar?"}}', 2),
  ('As que mais saíram', 'Trend Edit', array[7,12,10], '{
    "7":  {"tit": "peças que\nmais saíram\nem *dezembro*."},
    "12": {"tit": "A mais pedida: a camisa de linho. Veste bem e não amassa."},
    "10": {"tit": "me chama\nque eu\nseparo a sua."}}', 3),
  ('Bastidores da loja', 'Trend Edit', array[6,8,2], '{
    "6": {"tit": "O que eu estou fazendo\nquando a loja fecha."},
    "8": {"tit": "separando cada\npeça pensando\nem você."},
    "2": {"tit": "pov: você\nvirou minha\ncliente."}}', 4),
  ('Natal Day', 'Fim de ano', array[12,14,6,13], '{
    "14": {"pov": "pov:", "tit": "você achou a\nloja perfeita\npra escolher os presentes."},
    "6":  {"leg": "o presente certo"}}', 3),
  ('Presente para você', 'Fim de ano', array[8,1,9], '{
    "8": {"tit": "O melhor *presente* que você pode dar pra você mesma nesse Natal."},
    "9": {"tit": "2027 começa com\no que você decide *agora*, e não no dia 1."}}', 4),
  ('Mensagem de Natal', 'Fim de ano', array[18,4,10], '{}', 5)
) v(nome, colecao, ordens, textos, ordem)
where not exists (select 1 from public.modelos_carrossel c where c.colecao = v.colecao and c.nome = v.nome);

insert into public.modelos_carrossel (nome, colecao, fonte, pecas, ordem)
select v.nome, 'Dia das Mães', 'data', pg_temp.telas_data('Dia das Mães', v.nomes), v.ordem
from (values
  ('Memória de mãe', array['Palavra escrita e data', 'Palavra ao fundo', 'Polaroids', 'Texto com traço'], 3),
  ('Pergunta para a cliente', array['Pergunta em preto e branco', 'Leia a legenda', 'Frase com @'], 4),
  ('Homenagem do dia', array['Data na pílula', 'Texto em faixas', 'Escrito à mão', 'Feliz dia escrito'], 5),
  ('Para todas as mães', array['Título fino', 'Frase em serifa', 'Foto no quadro'], 6),
  ('Mães em preto e branco', array['Pílula em preto e branco', 'Texto no centro', 'Data e palavra embaixo'], 7)
) v(nome, nomes, ordem)
where not exists (select 1 from public.modelos_carrossel c where c.colecao = 'Dia das Mães' and c.nome = v.nome);
