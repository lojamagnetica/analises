# Jornada da cliente (desenho aprovado pela Camilla em novembro/2026)

Status (dezembro/2026): **em grande parte construído.** As etapas e os checks estão em `lib/jornada.ts`; a etapa anda
sozinha pelas entregas (migrações 0199, 0212 e 0213); o Hoje da CS é o Meu dia (`/empresa/cs`), as Clientes pelas etapas são
Minhas lojas (`/equipe/lojas`, em tabela ou quadro por etapa) e a Ficha da loja é `/equipe/loja`. Ainda manual: o contrato
assinado (a equipe anexa o PDF). Antes de mexer, confira no código o que já existe. O desenho substitui os seis marcadores manuais de hoje
(`fichas.etapa`, `fichas.situacao`, `portais.passo_atual`, `portais.acesso_liberado`, `portais.entrega`,
`portais.cs_acompanha`) por uma jornada única, da qual todo o resto é consequência.

## Regras que valem para tudo

1. **A etapa só anda por um fato real.** Ninguém marca à mão o que o Hub já sabe (login, envio, liberação, publicação, reunião, aceite).
2. **Cada pessoa só vê o que é ação dela.** A Claudia (CS) não vê as ações da Camilla nem avisos de ciência. A Camilla recebe "ação" (vira item no Hoje dela) ou "ciência" (só o aviso, sem item).
3. **Todo item da Claudia vem com o texto pronto** e o botão do WhatsApp quando for mensagem para a cliente.
4. **Todo aviso sai pelas Conversas e pelo celular**, já na conversa da loja.
5. Pesquisas de satisfação (30 dias e encerramento) ficam para 2027.

## Tempo e entrega (decidido em 13/11)
A etapa olha duas réguas: **pela entrega** (o que a loja de fato já recebeu) e **pelo tempo** (o dia do contrato).
- Tempo de cada etapa: Primeiros passos, dias 0 a 7 · Diagnóstico, até o dia 15 · Rota, até o dia 21 · Implementação, até o dia 79 · Revisão, dias 80 a 90 · Ciclos, depois do dia 90 · Encerramento, nos últimos 45 dias do contrato.
- A loja fica na etapa da entrega. Quando o tempo passa da entrega, o Hub avisa com o que **correr** (a entrega que falta para ela ir para a próxima). Para a Camilla, quando a entrega é dela (Diagnóstico, Rota, Revisão); para a Claudia, quando depende da loja ou de agenda.
- Loja adiantada (entrega antes do tempo) segue normal.

## Etapa 1 · Venda e passagem
- Comercial (Aline ou Yan) registra a venda. Obrigatórios: e-mail, WhatsApp, responsável, plano, valor, data do pagamento, Instagram. Sem eles a venda não fecha.
- Na hora: **Claudia (ação)** "Cliente nova: receber a passagem" + item no Hoje com o botão Receber; a conversa da loja nasce nas Conversas. **Camilla (ciência)** "Chegou cliente nova".
- Sem receber em 1 dia útil: aviso de novo para a Claudia, cópia para a Camilla (ciência).
- Recebida: quem vendeu recebe "Claudia recebeu ✓" (Aline e Yan precisam ativar os avisos no celular). Vai para a etapa 2.

## Etapa 2 · Primeiros passos (CS, dias 0–7)
- **Automático:** contrato gerado, contrato assinado (PDF enviado), acesso criado, primeiro acesso da cliente, vídeo, Dados da loja, time cadastrado, documentos completos.
- **Manual (Claudia):** grupo do WhatsApp, Clube, Carteira Ativa na Hubla.
- **Claudia (ação), com texto pronto:** lembrete do dia 3 (só o que falta); dia 5: ligar se ainda faltar; cliente sem entrar 2 dias depois do link.
- Cliente concluiu todos os envios: **Claudia (ação)** e **Camilla (ciência)** "concluiu todos os envios, Diagnóstico até dd/mm". Vai para a etapa 3.

## Etapa 3 · Diagnóstico (Camilla; prazo 5 dias úteis depois dos envios)
O agente roda nos servidores (não depende de computador ligado) e só para nas três decisões da Camilla.
1. Envios concluídos → o agente faz sozinho Raio-X e mercado → **Camilla (ação)** escolher o gargalo.
2. Gargalo escolhido → o agente faz as perguntas → **Camilla (ação)** conferir e liberar.
3. Perguntas liberadas → **Claudia (ação)** manda o link com texto pronto. A cliente **responde no Hub** (texto ou áudio, pergunta por pergunta; fica registrado sozinho). Sem resposta em 1 dia útil → **Claudia (ação)** lembrete.
4. Respostas chegam → o agente volta sozinho: Solução, PDF, Diagnóstico no Hub, Plano de Ação e **rascunho do Contrato de Foco** → **Camilla (ação)** revisar.
5. Faltando 2 dias úteis do prazo: aviso. Erro do agente: aviso.
6. **Reunião de diagnóstico e entrega do Hub é uma só (1h30).** A Camilla libera o Diagnóstico ao vivo, mostra o Hub no celular da cliente, fecha os combinados e apresenta o Contrato de Foco; a cliente dá o "de acordo" ao vivo.
7. Depois: gravação → resumo e combinados em Reuniões para revisar (Camilla aprova). Combinados salvos = loja entra no acompanhamento da CS (Painel passa a "entregue" e "com acesso" sozinho). Sem "de acordo" em 2 dias → **Claudia (ação)** lembrete.
- A etapa termina com Diagnóstico liberado + combinados salvos + Contrato de Foco aceito.

### Contrato de Foco (formato)
Sempre ligado à profissionalização da loja e ao resultado que ela traz:
1. **Processos que vamos implantar** (os marcos da Rota), cada um com a prova no Hub (ex.: caixa lançado em 90% dos dias).
2. **Gestão analítica**: o que a dona passa a acompanhar e decidir com números.
3. **Resultado** que isso traz, com o indicador "início · hoje · meta".
O foco curto do Início junta processo e resultado.

## Etapa 4 · Rota de 90 dias (prazo 5 dias úteis depois da reunião)
- O Plano de Ação do agente vira o rascunho da Rota, com os combinados → **Camilla (ação)** no dia seguinte: revisar e gravar o vídeo.
- A Camilla sobe o vídeo no Hub e publica. A cliente recebe o aviso e o card com o vídeo; o primeiro marco entra no Meu dia dela.
- Faltando 2 dias úteis: aviso. Publicou → Implementação.

## Etapa 5 · Implementação (ciclo de 90 dias)
- **Claudia (ação):** 7 dias sem contato; 2 dias sem caixa; leitura da semana não lida até quarta; dia 15 sem plano do mês seguinte começado; Premium: agendar o encontro de ajuste do mês 2.
- **Camilla (ação):** aprovar a leitura da semana; liberar uma área nova a cada 15 dias (com sugestão de qual); aprovar o plano do mês; Gold e Start: analisar o planejamento do mês 2; aprovar as missões do mês 3; Start: checkpoint do dia 60.

## Etapa 6 · Revisão dos 90 dias
- Dia 80: **Claudia (ação)** agendar a revisão.
- 3 dias antes: o agente monta o antes e depois → **Camilla (ação)** revisar. Conteúdo: cada processo do contrato (antes, hoje, prova do Hub), gestão analítica, resultado (faturamento, P.A., ticket, indicador do foco) e a ligação processo → resultado.
- Reunião: confirmação 2 h antes; gravação → resumo e combinados.
- Novo Contrato de Foco do ciclo seguinte (mesmo formato), "de acordo" ao vivo.
- Processos implantados + resultado batido → alerta para a **Camilla** ("pode render um bom depoimento"); só vira ação da Claudia se a Camilla decidir.

## Etapa 7 · Ciclos até o fim do contrato
- Ciclos de 90 dias (2 na mentoria de 6 meses, 4 na anual), cada um com a rotina da etapa 5 e a Revisão da etapa 6.
- **Manual da Sua Loja** (criar no Hub): cada processo implantado vira uma página; o agente faz o rascunho, a Camilla aprova, a cliente vê o Manual crescer.
- Gold, mês 5: **Camilla (ação)** analisar o planejamento.
- Faltando 45 dias para o fim do contrato → Encerramento.

## Etapa 8 · Encerramento
- 45 dias antes: o agente lista os processos ainda não implantados → **Camilla (ação)** prioridades finais → **Claudia (ação)** comunicar à cliente.
- 30 dias antes: **Claudia (ação)** agendar a reunião de encerramento (encontro no Premium, hotseat nos outros).
- 3 dias antes: o agente monta o antes e depois do contrato inteiro e fecha o Manual → **Camilla (ação)** revisar.
- Na reunião: a cliente apresenta o próximo trimestre sozinha (só no último ciclo); a Camilla entrega o antes e depois e o Manual.
- Logo depois: **Aline e Yan (ação)** "continuidade: falar em até 48h"; **Camilla (ciência)**. Sem contato registrado em 48h: aviso de novo, cópia para a Camilla.
- Renovou → novo ciclo. Não renovou → Concluída, e **perde o acesso ao portal no último dia do contrato**.

## Telas da Central do Cliente (decidido em 13/11)
Simulação: artifact "O dia da Claudia no Hub".
- **Entrada (opção B):** a página de quadradinhos continua, mas enxuta, com o **Hoje** em destaque e o número de coisas para fazer.
  - Claudia: Hoje · Clientes · Agenda · Conversas · Programa Brasil · Mais (Guias, Biblioteca, Novo portal).
  - Camilla: Hoje (só decisões dela + "Para você saber") · Reuniões para revisar · Novidades das lojas · Clientes · Agenda · Conversas · Programa Brasil · Mais.
- **Hoje:** uma lista única, atrasadas primeiro, um cartão por ação (loja, o que fazer, por quê, botão com texto pronto). Substitui Faça agora, Lojas que precisam de atenção e o "precisa de atenção" da Gestão de Clientes.
- **Clientes:** as lojas pelas 8 etapas, com busca. Substitui Jornada das clientes, Painel dos portais e Gestão de Clientes.
- **Ficha da loja:** etapa (barra das 8), "o seu próximo passo nesta loja", Equipe no app (abriu, marcou, último erro; gerar link novo, ver como ela vê, mensagem de apoio), combinados, linha do tempo (Contatos das lojas vem para cá), abas de contrato, acesso, reuniões e conversa.
- **Ficam como estão hoje, como telas próprias:** Reuniões para revisar, Novidades das lojas e Programa Brasil. A Camilla recebe os alertas delas.
- **Nome da fase sempre explicado:** onde aparecer o nome de uma etapa (Clientes, Ficha, Hoje, avisos de mudança de fase), ele é clicável e abre uma descrição curta da fase (o que acontece, quem faz, quando termina). Vale para a Camilla e para a Claudia.
- Pedido de ajuste técnico da Claudia: pelas Conversas, para a Camilla (sem canal novo).

## Rotina da CS (decidido em 13/11)
- **Anotar:** no Hoje da Claudia, um campo para escrever do jeito dela (ex.: "12-11 falei com a Luciana, pedi o estoque, ela envia segunda (lembre para segunda)" ou "Pitanga enviou o crediário"). O Hub mostra o que entendeu (loja, dia, o que foi, combinado, quando lembrar), ela confere e salva na linha do tempo da ficha. O lembrete volta no Hoje no dia certo; "enviou X" fecha a pendência de X.
- **Contato ativo:** 2 vezes por semana com as lojas das etapas 1 a 3; 1 vez por semana a partir da etapa 4. Loja sem contato anotado no prazo entra no Hoje da Claudia.
- **Placar de sexta (17h):** contatos anotados, pendências fechadas, o que passou do prazo, quantas lojas já fecharam caixa e relatórios da semana, o que ficou para segunda e o que a Camilla precisa saber. Aparece no Hoje da Claudia e no da Camilla e vai também como aviso no celular das duas. Nada para preencher.
- **Fechamento da semana das lojas:** caixa de todo dia + estoque e crediário até sábado; aviso no celular sábado às 10h e 16h para quem ainda tem algo faltando (já no ar, migração 0174). Na segunda o agente monta a análise, a Camilla revisa e libera.

## Ainda a fazer
- Reclassificar as lojas atuais pela jornada nova antes de publicar (mostrar para a Camilla antes).
