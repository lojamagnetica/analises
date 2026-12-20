# magnética.hub · como trabalhar neste repositório

Repositório PÚBLICO. Nunca commitar dados de clientes (nomes de lojas, respostas, análises, telefones),
senhas, chaves ou tokens. Dados de clientes ficam só no Supabase.

## O que é
- `hub/`: o Hub da Loja Magnética (Next.js 16, export estático, React 19, TypeScript). Substitui o Notion.
  - Portal da loja (mentoria e consultoria): `hub/app/(hub)/*` fora de `equipe/` e `empresa/`.
  - Hub da equipe/empresa: `hub/app/(hub)/equipe/**` e `hub/app/(hub)/empresa/**`.
  - Lógica e acesso ao banco em `hub/lib/*.ts`; componentes em `hub/components/`.
- `portal/`: o site publicado (GitHub Pages em `/analises/portal`). É GERADO, nunca editar à mão.
- Lista da vez: gestora em `/gestao/vez`; a equipe abre `/vez?t=<token>` no celular (link pessoal em `loja_equipe.vez_token`, sem login, só por funções `vez_*` do banco). Fila por loja e por dia, resultado de cada atendimento, missão do dia e meta/P.A./TKM vindos do caixa. Contas em `hub/lib/vez-calculo.ts` (com teste).
- Banco: Supabase (RLS com `is_equipe()`, `meu_portal()`, `pode_ver(portal_id)`). Migrações em `hub/supabase/migrations/NNNN_nome.sql`.

## Fluxo
1. Trabalhar no branch da sessão. Antes de começar e antes de publicar: `git fetch origin main && git merge origin/main`.
2. `cd hub && npx tsc --noEmit` precisa passar.
3. Publicar: `cd hub && npm run publicar` (reconstrói `portal/` inteiro), commit de `hub/` + `portal/`, PR para `main`, merge.
4. Conflito dentro de `portal/`: não resolver arquivo por arquivo. Fazer o merge do `main`, rodar `npm run publicar` de novo e commitar o resultado.

## Duas sessões em paralelo
Às vezes uma sessão cuida do portal da loja e outra do Hub da equipe ao mesmo tempo.
- Cada uma mexe na sua área (lista acima). Arquivos comuns (`components/Menu.tsx`, `app/globals.css`, `lib/hub.tsx`,
  `app/(hub)/layout.tsx`): mudanças pequenas e pontuais, sem reformatar nem reorganizar o arquivo.
- Migração nova: olhar o maior número já existente no `main`. Se colidir no merge, renomear a sua para o próximo número livre.
- Sempre publicar a partir de um branch que já tem o `main` mais recente; senão o site volta a uma versão antiga.

## Supabase pelo MCP
- `apply_migration` costuma estourar o tempo: aplicar com `execute_sql` em blocos pequenos, com `set lock_timeout='8s';` no começo.
- SQL com DELETE fica esperando confirmação da Camilla: evitar; pedir antes quando for inevitável.
- Escrever o mesmo SQL aplicado no arquivo de migração do repositório.

## Regras da marca e do negócio
- Nome: Loja Magnética / magnética.hub. Nunca "LDS", "Loja de Sucesso" ou "PORTAL DA MENTORIA". Sem "(a)" genérico, sem 🥂.
- Nunca usar o termo "balcão" (remete a loja popular). Usar "loja", "atendimento", "salão" ou "dia a dia da loja".
- Textos em português do Brasil, simples e diretos (a usuária principal não é técnica).
- Tudo o que a loja cadastra no Hub (pessoas, clientes, lançamentos, notas, arquivos) precisa ter **editar e excluir/remover**:
  a lojista pode errar ou precisar tirar alguém. Excluir sempre com confirmação.
- Todo pedido de arquivo para a loja tem também um espaço para responder à mão (pode ser estimativa) ou marcar "Ainda não tenho". Nada trava por falta de arquivo.
- Antes de apontar que falta um dado ou que algo não bate (caixa, relatórios, envios), o agente procura primeiro nos arquivos que a loja já anexou e preenche dali; só o que não estiver em nenhum arquivo vira aviso. A loja pode fechar com o motivo escrito ("O motivo foi…"), e a Camilla vê o motivo na análise.
- Relatório vigente é a fonte única do número (estoque, crediário, clientes): em todas as telas (Início, Estoque, OTB, Resultado, Painel de base, Leitura, Diagnóstico) vale o relatório mais recente conferido pelo conteúdo, chegue por qualquer via (portal, importação, Drive, equipe). O número digitado nos Dados da loja é o "declarado pela loja": fica guardado, nunca compete com o relatório e, onde só ele existe, aparece com essa etiqueta. Número digitado segue o formato brasileiro (ponto no milhar, vírgula nos centavos; `lib/numero-br.ts`); ambíguo ("416.59494") pede confirmação, nunca é lido sozinho.
- Análises e conteúdos gerados para clientes ficam como rascunho até a Camilla liberar.
- Dono vende sem ser vendedor: quem está cadastrado só como dono (função com dono/dona/sócio/proprietário, sem "vendedora") aparece no Fechamento de caixa de todas as lojas da empresa e pode ter venda no nome dele, mas fica fora da meta por pessoa, do ranking, do placar do time, das missões e da lista da vez; o valor conta no total da loja. O banco marca `"dono": true` na linha do caixa (`caixa_marca_dono`); "Dona e vendedora" continua no time. Regra em `soDono` (`lib/pessoas.ts`).
- Leitura completa do caixa (regra geral, todas as lojas): o caixa diário é a fonte. Todo arquivo de caixa entra na fila de leitura (`relatorio_recebido`) e tudo o que ele traz vira dado: valores, quantidades, formas, vendedoras e, onde o sistema da loja traz, o detalhe de produtos (`loja_itens_vendidos`: produto, quantidade, valor, dia, vendedora, marca; a leitura da tela do Fechamento entra como `tela:` e vale mais). Com o caixa do mês com produtos, Mais vendidos do mês, Produtos vendidos no período (lista de vendas) e Estoque por marca (cruzado com a lista de estoque) saem do caixa (`relatorios_derivados`, `lib/derivados.ts`) e nunca são cobrados; com parte dos dias, "derivado parcial". O que depende de detalhe de produto só se espera onde o mapa de fontes diz "automático" em Produtos vendidos (`fonteParcialDeProduto`); nas outras lojas (a maioria) é fonte parcial: o Hub lê o que o caixa traz e nada vira pendência na semana, no checklist, na Rotina, na visão da equipe ou na Leitura.
- Unificação de todas as superfícies: toda informação tem UMA fonte, e páginas, blocos, lembretes, cobranças da semana, checklist, contadores e visão da equipe leem dela e mudam juntos, sem etapa manual. Nenhuma superfície guarda estado próprio ou cópia do número. "Feito" só existe com o dado processado por trás (arquivo na fila ou ilegível continua aberto, com o motivo). Relatórios: a fonte única do que falta é `buscarObrigacoes` (`lib/obrigacoes.ts`), lida pelo checklist, Rotina, Meu dia e visão da equipe; o lembrete de push usa `leitura_faltas` no banco, que segue o mesmo mapa de fontes.
- Porta única de relatório (regra geral): todo relatório do sistema sobe só nos Envios da loja (`/envios`), um lugar por relatório e por loja; o mesmo arquivo alimenta a análise da frente, a semana, os contadores e a visão da equipe. Estoque e contas a receber são os da semana (`estoque_linha`, `crediario_semana`); os únicos da base (faturamento, clientes, vendas 12 e 24 meses) ficam em `RelatoriosDaBase`, também nos Envios (que abrem no onboarding). "Estoque e relatórios" (etapa 8) e a etapa 1 só mostram o que já entrou e o que a análise fez (`RelatoriosRecebidos`), sem botão de subir. Caixa sobe no Fechamento de caixa. Nenhum relatório em duas portas.
- Trava de loja (regra geral, todo portal com mais de uma loja): loja marcada no seletor do topo, a página INTEIRA e todas as telas são daquela loja (saudação, valores, ranking, metas por vendedora, 4 frentes e estoque, Mural, Caixa, Envios, Área da equipe, índices); "as lojas juntas" é a empresa. A loja vem só de `useLojaFoco()` (nada de seletor próprio na página) e, em bloco que também aparece na visão da equipe, de `useLojaFocoDe(portalId)`. Todo dado buscado leva a loja e ela entra nas dependências do `useDados`, que limpa a tela na troca (a visão anterior nunca aparece no meio). Quem está sem loja no cadastro trabalha nas duas, mas não divide a meta da empresa (só meta combinada no plano). Teste de aceite: `testes/trava-de-loja.mjs` (toda página nova de loja entra na lista dele).
- Loja vermelha avisa a Camilla (regra geral, todas as lojas): a cor do termômetro pela regra vem do banco (`termometro_regra`, tabela `loja_termometro_regra`, recalculada quando um combinado muda e a cada 15 min). Quando ela vira Vermelho, a Camilla recebe na hora o aviso (sino da equipe e celular) com a loja, desde quando e os motivos, e o aviso abre a ficha em `#termometro-motivos`. A marcação à mão nunca esconde o vermelho da regra: se diverge, o aviso vai e diz a divergência. Amarelo não avisa.
- Selo "⟳ Em atualização" (regra geral, todas as lojas): quando um número do portal está sendo corrigido, a equipe liga o selo naquela superfície em Equipe › Selos de atualização (`/equipe/em-atualizacao`, tabela `portal_em_atualizacao`, sem deploy), por loja do portal ou em todas as visões. O selo nunca esconde o dado e some quando a equipe desliga. Bloco novo que pode precisar dele usa `<EmAtualizacao portalId superficie>` e entra em `SUPERFICIES` (`lib/em-atualizacao.ts`). Teste: `testes/selo-atualizacao.mjs`.
- Status tem que ser verdade (regra geral): "Feito" só com a entrega real. Os ajustes da Sua semana ficam em Leituras da semana (visão da equipe), abaixo da análise de cada loja (`AjustesDaSemana`; consolidado em "Ajustes de todas as lojas"): todo item (em aberto ou já marcado) tem Feito, Editar (texto), Alterar a data, Cancelar (motivo obrigatório) e Excluir (status `excluido`, nada se apaga); num item já feito, alterar a data, cancelar ou excluir registra que o feito foi desfeito. Tudo passa por `combinado_corrigir` no banco, que grava na própria linha do combinado um registro novo (quem, quando, de/para, motivo, prazo e texto antes e depois) sem apagar o feito original. Sem cópia: a Sua semana, o portal da loja, a ficha, o termômetro e a CS leem a mesma linha e mudam juntos. A loja nunca vê a área. Teste: `testes/ajustes-da-semana.mjs`.
- Campeões por categoria (regra universal, todas as lojas): toda lista de mais vendidos ou campeões (Início, Envios, Leitura, Diagnóstico e qualquer outra) agrega pela CATEGORIA do cadastro do produto, nunca por item, código ou SKU: ordem por peças, desempate pelo valor, sempre "Categoria — N peças · R$ X", o critério no subtítulo e, embaixo, a linha em itálico "Análise de números de peças por categoria". A categoria vem do relatório do sistema da loja (lida por `relatorio-ler` em `loja_itens_vendidos.categoria` e `loja_estoque_posicao.categoria`); venda sem categoria pega a do mesmo produto na lista de estoque (código ou nome exato); nunca se deduz pelo nome. Sem categoria, nenhum produto vira campeão. Fonte única: `campeoes_por_categoria` no banco (`CampeoesPorCategoria`, `lib/campeoes.ts`). Multimarca não compra profundidade de grade. Teste: `testes/campeoes-categoria.mjs`.
- Carga que falha nunca é silenciosa (regra geral): falha ou demora ao carregar o portal mostra "Não deu para abrir o Hub agora" com "Tentar de novo" e nunca desvia para outra página (portal que não carregou não é "sem portal"); consulta de página que falha ou passa de 45 s vai para a tela de erro da página ("Tentar de novo"), nunca um "Carregando…" sem fim (`useDados` e `comPrazo` em `lib/hub.tsx`). Teste: `testes/leitura-carrega.mjs`.
- Leituras da semana (equipe): a Leitura liberada para a loja sobe para o topo da lista, em verde (`.leitura-liberada`), e mantém Editar e Recolher (recolher volta para rascunho com o texto guardado; Liberar republica). No portal da loja, a Leitura abre pelos próximos passos (ações em aberto, missão e perguntas) em destaque; o que já foi feito e as semanas anteriores ficam recolhidos no Histórico, abaixo. A visão da equipe não muda.
- Reunião pode ser salva só com a data: "horário a combinar" (`reunioes.hora_a_combinar`, data guardada ao meio-dia de Recife; `quandoReuniao` em `lib/formato.ts`) na ficha, nas listas e no portal da loja; não é erro nem pendência da loja.
- Estado da área = o que vale no portal (regra única, `estadoNoPortal` em `lib/liberacoes.ts`): com cadeado (`portais.menu_trancado`) a ficha diz "Com cadeado", nunca "Liberada"; liberar a área tira o cadeado junto (gatilho `loja_area_estado_cadeado`).
- Cadastro único de pessoas: os outros nomes com que a pessoa aparece no sistema da loja ficam em `loja_equipe.apelidos` (campo "Outros nomes" na ficha); caixa, relatório e agente dos arquivos ligam a venda por eles (`acharPessoa` em `lib/caixa.ts`).
- Plano do mês aprovado (`loja_plano_mes.status = ok`) só muda com pedido da Camilla. A meta e a premiação ficam em `canais`/`metas`/`premiacao`, o horário na devolutiva: nunca nas `acoes` (as ações são só ações de venda com data, e alimentam semanas e calendário). Devolutiva, Planeje e Plano de ação (`/plano`) dizem sempre a mesma coisa; mudou um, muda os outros. Toda mudança fica em `loja_plano_historico`.
- Toda mudança ou exclusão no Hub (pedido da Camilla ou não) leva junto as ramificações: antes de terminar, procurar o mesmo assunto em todos os lugares ligados (Placar `loja_ciclo` marcos e missões, Plano de ação `plano_itens`, plano do mês `loja_plano_mes`, combinados, Meu dia, atalhos, menu, guia, materiais, textos das telas) e mudar ou tirar junto, para a loja nunca ver ordens que se contradizem. Na dúvida se é o mesmo assunto, perguntar à Camilla mostrando onde aparece.
- Tudo o que a equipe constrói para uma loja (kit de marca, mensagens, roteiros, análises) aparece em "O que você recebeu" (`loja_entregas`): salvar como material (`consultoria_materiais`) ou numa tabela com o gatilho `entrega_gatilho`; rascunho até a Camilla liberar.
- Todo combinado da loja responde "esse passo vira o resultado?" (`loja_combinados.impacta`): sim, a Claudia acompanha; rotina, só o Hub lembra a loja (alerta laranja no Início); sem resposta, a Claudia acompanha. A loja é alertada de todos. Critério em `.claude/skills/reunioes-tactiq/SKILL.md`.
- Toda pendência nova (combinado em `loja_combinados` ou lembrete em `equipe_lembretes`) nasce com `link`: o caminho de onde ela se resolve (página do Hub, post `/empresa/conteudo/post?id=`, página da campanha, link da reunião). É o botão "Resolver" do Meu dia. Sem link, o Hub deduz pelo texto (`hub/lib/pendencia.ts`).
- Nunca perguntar à loja o que ela já respondeu (formulário, áudios, reuniões, arquivos, Hub). Todo agente procura a resposta no material antes de perguntar; se está em parte, pergunta só o que falta, no formato "Entendi que você já faz X, porém ainda preciso entender melhor Y". Pergunta repetida soa como desorganização.
- Roteiros de gravação da Camilla: sempre em formato de teleprompter (só as falas, frases curtas, um bloco por respiração). No Hub, as falas ficam em linhas com "> " para o Teleprompter do Meu estúdio.
- Notion não é mais usado para nada novo (desde 08/11/2026): nada se grava no Notion e tudo fica no Hub. Os portais e áreas antigas do Notion podem ser consultados (só leitura), para trazer o histórico das lojas para o Hub antes de desativar.
- Marca da loja = fonte única (`loja_marca_kit`, com a `identidade` do Montador: logo, cores por papel, letra), editada na página Marca (Minha loja), no painel "Minha marca" do Montador e no Comece aqui. Nunca tem cadeado. Montador, campanhas e peças leem dali.
- Modelos do Montador: biblioteca por pasta de segmento e objetivo (vender, desejo, prova, novidade), escolhida pela capa. Design validado vira modelo pelo agente `modelo-converter` (mapeia sobre o original, nunca redesenha; o que não é fiel sai "não reproduzível" com o motivo) e só entra na biblioteca depois de aprovado em `/equipe/modelos`.
- Áreas do portal liberadas por etapa: as áreas novas nascem com cadeado (`portais.menu_trancado`; hoje `conteudo` e `marca`) e a Camilla libera uma área coerente com a etapa da loja a cada 15 dias, sempre bem feita antes de abrir.
  - "Nossa marca" (Nossa história + Guia das marcas) abre na semana depois do Diagnóstico.
- Rotina de gestão = Planner de gestão (`/consultoria/planner`, no lugar da antiga Bússola), montado com o formulário da rotina de gestão (`/consultoria/planner/rotina`, etapa 20, fora dos Dados da loja): o que a loja já faz, quando e como, compras e estoque. Cada demanda leva a situação (já faz, sem constância, começar):
  - Todo dia: começar o dia pela meta, ontem e as prioridades; mensagem de direção do dia no grupo (inegociável, mesmo fora da loja; o Meu dia deixa pronta); loja pronta; conteúdos e atração do dia; pagamentos, recebimentos e cobrança. Não há reunião de abertura diária.
  - No mês: estratégia do mês seguinte (até o dia 20) e análise do mês que fechou + reunião do mês com o time; feedback individual no meio do mês.
  - Na semana: dia da análise de resultado (time, marcas e produtos, Instagram, vitrine e revisão do plano), conversa individual, VM geral, conteúdo e gravações, missão da semana, compras; dia do conhecimento só para quem tem equipe e passou dos 3 meses.
  - As demandas do dia aparecem em "Sua rotina de hoje" (Meu dia) quando o planner é liberado.
- Diagnóstico: a Camilla faz só às quartas-feiras. A data é a primeira quarta depois de 5 dias úteis contados do envio completo dos dados (`prazoDiagnostico` em `hub/lib/entrada.ts`). A CS vê o que cada cliente já mandou e o que falta na Central do Cliente (`hub/lib/envio-dados.ts`).
- Reunião de entrega do Hub (individual extra, uma vez só): quando o portal fica "Entregue" no Painel dos portais, o roteiro sai em `/equipe/entrega?id=` com os dados da loja; foco na clareza do uso, tudo no celular dela, e os combinados saem dela.
- Plano de Ação mês a mês (norteia a satisfação da cliente):
  - Os desejos vêm SEMPRE das palavras da própria cliente: loja que subimos do Drive = formulário "Diagnóstico da Sua Loja" (planilha de respostas no Drive); loja que entrou direto pelo portal = as respostas dela no Hub. Nunca do resumo do Comercial, do Raio-X ou de outro agente. Citar a pergunta e a resposta de onde saiu cada desejo.
  - Os desejos que ela listou primeiro (objetivos em ordem de prioridade e o que quer construir) entram nos 2 primeiros meses depois da entrega do portal.
  - Todo mês tem uma correção de gestão e processos e pelo menos um impulsionador de resultado. O título do mês segue "Correção: … · Impulsionador: …".
  - Dezembro é mês de vender: loja que entra em dezembro recebe no mês só o que vira venda (correções do feed, conteúdos e estratégias do mês, carteira, grupo VIP); gestão de pessoas, processos e checklists ficam para janeiro, no Plano de ação, no Placar e no plano do mês juntos. A loja precisa sentir que já chegou recebendo algo prático.
  - Meta do mês pela regra do método (mesmo mês do ano anterior +20%), salvo número que a própria cliente deu.
- Contrato de Foco (padrão da Luciana, vale para toda loja com Diagnóstico liberado), na ficha da loja:
  - `foco_curto`: uma linha (até 90 caracteres) para o Início, logo abaixo do nome. Ex.: "Faturar R$ 30 mil por mês com as vendas registradas no Hub".
  - `resultado_n1`: uma frase completa (até ~175 caracteres) com o resultado e o prazo de 90 dias, tirada do foco do Diagnóstico.
  - `indicador`: "início · hoje · meta", com os números do Diagnóstico.
  - `fundamentos_trabalhando`: os 4 fundamentos ligados ao foco. "Implantado" só o que a loja de fato já faz.
  - O Início mostra só o resumo e o "de acordo"; o Diagnóstico mostra o contrato completo. Mudar o resultado ou o indicador pede o de acordo de novo.
- Retorno do teste de perfil para a equipe: Relatório de Perfil Comportamental (página com a marca, tom profissional, link curto no WhatsApp).
  Os pontos de desenvolvimento falam do jeito do perfil, nunca da pessoa, para ela refletir sem se sentir apontada. Textos em `hub/lib/perfil-pessoa.ts`.
- Fuso: America/Recife.

## Campanhas no Hub (padrão de toda campanha)
Valem para toda campanha nova, de qualquer loja. As ferramentas abaixo já existem no Hub para todas as lojas; a campanha só precisa vir montada para usá-las.
- A campanha começa no dia do lançamento (`loja_campanhas.inicio`). O que vem antes (convite, prévia, teaser) fica só no Conteúdo; antes do início, "Sua campanha" mostra só o Antes. A aba Semanas começa na semana 1.
- Cada semana tem o foco em `dias["semana-N"].destaque`: o tema, o CRM da semana com a mensagem pronta e o que fazer na loja. Os dias importantes têm o resumo em `dias[data].destaque`.
- Cada post diz a mesma coisa em todos os campos: hora do post, "O que você precisa fazer" (com o dia e a hora), roteiro (começa com "DIA, DD/MM, ÀS HH") e legenda pronta para copiar. Mudou um, muda os outros e o resumo do dia e da semana.
- Filme da campanha: a loja só grava (narração e cenas, sem editar) e manda na pasta do Drive da campanha; a equipe da Camilla edita (música, legenda, assinatura) e sobe o filme pronto no post. A capa do filme é uma cena do próprio filme com o nome da campanha por cima (o roteiro traz a "cena da capa"), nunca um card liso: o feed precisa de vida. O roteiro diz isso, com as cenas pensadas para o lugar e as pessoas reais da gravação.
- Horário de lançamento combinado com a Camilla (ex.: 16h, com a loja já fechada, para não atrapalhar as compras).
- Divulgação para clientes pela lista de transmissão, com a mensagem pronta no post ("Aqui é a [seu nome], da {loja}"), no fim do roteiro depois da linha `MENSAGEM DA LISTA DE TRANSMISSÃO:` (vira um quadro com "Copiar a mensagem"). A legenda do story é o texto do story, nunca a mensagem. A mensagem fala do momento do post (ex.: no lançamento, "Hoje chegou…"). Grupo VIP só se a loja já tiver um ativo.
- Arte em dúvida: subir 2 opções no mesmo post para a loja escolher ("Escolha uma das 2 opções…"); feed e stories do mesmo dia com a mesma arte.
- Carrossel e card que a loja monta com as próprias fotos: o roteiro cita o nome exato do modelo da loja (`loja_modelos`), uma linha por slide, no formato `SLIDE 1 · <nome do modelo>: …` ou `SLIDES 2 a 4 · <nome do modelo>: …`. Assim o post mostra "Monte o carrossel aqui" com os slides numerados (1, 2, 3…), cada um abrindo o seu modelo, e os cards prontos entram em "Pronto para postar" na ordem. Card que não é carrossel mostra "Montar aqui no Hub". Card pronto que saiu de modelo leva `modelo_id`, para ter o botão "Editar o card".
- Foto de exemplo nos carrosséis: todo carrossel leva no roteiro a linha "FOTO DE EXEMPLO: <link de um post do Instagram da própria loja>" com uma frase do jeito de foto de cada slide, para a cliente ver como vai ficar (o post mostra o exemplo em "Veja como vai ficar"; o "O que você precisa fazer" manda olhar a foto).
- Vídeo de referência: quando o post se inspira num vídeo, o link vai no roteiro (linha "VÍDEO DE REFERÊNCIA: <link>", com uma frase do que observar) e o "O que você precisa fazer" manda assistir antes de gravar. As referências são buscadas e mandadas para a Camilla aprovar antes de subir.
- Emoji das legendas: ✨. Linguagem da cliente: "look", nunca "composição".
- Destaque de produto (traço com o nome no card, legenda, roteiro) fala do benefício para a cliente ("espaçosa", "confortável", "ajustável"), nunca da cor ou de detalhe sem uso: cor não faz ninguém comprar.

## Gamificação Brasil
Processo e agente em `.claude/skills/gamificacao-brasil/SKILL.md`: depois do diagnóstico e do plano de ação, transforma os principais desafios em processo medido pelo Hub e termina com a loja no ranking Brasil. A Lista da vez fica só nas lojas piloto.

## Linha de gestão (feedback, cobrança, reuniões, roteiros para o time)
Diretriz da Camilla: auto-responsabilidade e maturidade do time. Detalhes em `.claude/skills/linha-de-gestao/SKILL.md`.
- Fala sempre na segunda pessoa, com a responsabilidade com a pessoa: "você está vendendo as peças mais baratas", nunca "as clientes estão levando".
- Ordem do feedback: 1) o problema, com número; 2) o que ela já faz bem e a força do perfil; 3) a solução demonstrada na prática (ex.: uma peça que ela vende muito e a opção de valor maior que poderia ter oferecido, e como argumentar); 4) a dificuldade de execução; 5) o combinado sai dela (o quê, quanto, até quando).
- Vale para tudo o que for construído no Hub que fala com o time ou ensina a dona a falar com ele.

## Regras do método (cliente e CRM)
Detalhes em `.claude/skills/metodo-loja-magnetica/SKILL.md`. Valem para toda resposta e criação do Hub.
- Pós-venda é o carimbo de conexão: em até 24 horas depois do atendimento, sem oferecer nada. O objetivo é a cliente responder e salvar o número da consultora. A próxima tentativa de venda vem dentro de 30 dias. Ser interessante antes de ser interesseiro.
- Aniversariantes do mês: o presente vale o mês inteiro; convite na primeira semana do mês para todas; no dia, só o parabéns (não é hora de vender); lembrete faltando 5 dias para expirar. Lista puxada pela gestora no dia 25 do mês anterior. Está no cronograma de todas as lojas.
- Toda mensagem para a cliente diz quem fala: "Aqui é {consultora}, da {loja}".
- CTA no CRM conduz, não pergunta: nada de "posso?", "quer ver?", "se quiser". Duas opções que levam ao próximo passo: "te mando as fotos ou você já consegue vir na loja ver tudo e provar?".
- CRM direcionado pela gestora e executado pela equipe, cada pessoa com a sua carteira; missão da semana igual para o time todo.

- Linguagem da cliente em tudo o que o Hub cria: palavras do dia a dia, nada rebuscado ("refino", "composição").
- Nossa história: o agente monta o storytelling sem mudar fatos e sem expor o que não é para a equipe (dificuldade financeira atual, desabafos); rascunho até a Camilla aprovar.

## Padrões do código
- Cores do Hub = laranja neon que morre no vinho (escolhido pela Camilla em 19/12/2026), fixas nos tokens de `globals.css`: clara em `:root` (fundo `#FBF8F5`, cartão `#FFFDFB`, texto `#1C100C`/`#2B1B15`, secundário `#6E5A4E`, laranja `#D9481A`, borda `#DCC9B8`, barra lateral `#0A0807`) e escura em `:root[data-theme="dark"]` (botão da lua: fundo `#070707`, cartão `#0F0D0C`, laranja `#FF5A1F`). Degradê `--grad`: `#FF7A2A` → `#F0461C` → `#9A1E14` → `#5A0F0F`, com brilho neon nos botões principais, no item ativo do menu e no símbolo do Hub. Nada de bordô como cor principal, tom rosado, creme/bege como fundo dominante, branco puro ou cinza frio; não aproximar tom por conta própria.
- Cabeçalhos com arte (faixa de saudação, Contrato de Foco, `.heroi` e parecidos), nos temas claro e escuro: o texto fica sempre sobre um véu escuro uniforme; o brilho e o traço da arte ficam só nas bordas do cartão, nunca cruzando a letra nem mudando de tom atrás dela.
- Páginas client (`"use client"`), dados com `useDados` de `lib/hub.tsx`, `usePortal()` no portal e `useEquipe()` na equipe.
- Classes prontas em `globals.css`: `card`, `card-borda` (com `--c`), `selo feito|andamento|espera|alerta|erro`,
  `btn p|s peq`, `chips/chip`, `aviso ok`, `ajuda`, `mudo`, `linha entre`, `secao`, `grade g3|g4`.
- Comentários curtos em português, nomes em português.
- Confirmação sempre na própria tela (aviso com "Sim, …" e "Cancelar"), nunca a janela do navegador (`confirm()`/`alert()`/`prompt()`): ela pode vir bloqueada e o botão parece não fazer nada. Usar `confirmar()`, `avisar()` e `perguntar()` de `components/Confirmar.tsx` (ex.: `if (!(await confirmar("Excluir…?"))) return;`). Nos testes de tela, `aceitarNaTela(page)` de `testes/simulado.mjs`.
- Recolher, despublicar ou tirar da loja nunca apaga texto: guardar antes no rascunho.
- Gravação que precisa mudar uma linha confere o retorno (`.select()`): se nada mudou, mostrar erro, nunca sucesso silencioso.
- Testes de tela: Playwright com Supabase simulado (Chromium já instalado; não rodar `playwright install`).
