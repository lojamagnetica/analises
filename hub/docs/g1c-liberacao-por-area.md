# G1c · Liberação por área (plano aprovado em 22/12/2026, construção por último na fila)

A fila "Para revisar" vira liberação por área do mapa final.

## Decisões
1. Tela: grade loja × área, com o filtro "só o que espera" ligado de início.
2. A loja vê "Em montagem pela equipe" (sem dizer quem segura). "Falta um passo da loja" aparece quando o passo é da loja.

## Estados por área (calculados, sem cópia)
Não montada · Em montagem · Esperando a Camilla · Falta um passo da loja · Liberada · Não se aplica.
Áreas: as do mapa final (`lib/mapa-final.ts`), mais "Hub, todas as lojas" e "Sem área" (com aviso).

## Quem libera (tabela final)
| Item | Área | Quem libera |
|---|---|---|
| Diagnóstico | Placar dos 90 dias | Assinatura da Camilla. Preparação da base (subir relatórios) sem trava |
| Gestão estratégica / Guia de Compras | Estoque e Compras | Números e OTB: Claudia por checklist. Chamada estratégica: assinatura da Camilla |
| Análise do Instagram | Conteúdo da semana | Claudia por checklist; Camilla confere por amostragem depois de publicado |
| Plano do mês e Semanas do mês | Plano do mês | Assinatura da Camilla |
| Leitura da semana | Leitura da semana | Neste ciclo, a Camilla pela tela de resumo; publicação automática só depois de um ciclo limpo verificado por ela. A grade reflete essa regra |
| Nossa história | Área da equipe | Claudia por checklist |
| Campanha planejada pela loja | Campanha do mês | Claudia por checklist |
| Campanhas-modelo / Ação do Mês | Hub, todas as lojas | Criar o modelo: assinatura da Camilla. Ativar numa loja: Claudia por checklist (Campanha do mês da loja) |
| Pauta quente | Hub, todas as lojas | Claudia por checklist |
| Modelos novos do Montador | Hub, todas as lojas | Assinatura da Camilla |
| Reunião de gestão | Reuniões e combinados | Claudia por checklist |
| Reunião gravada | — | Rotina, fora da fila |
| Combinados em rascunho e compromissos da Camilla | — | Com a Camilla, no Meu dia |
| Pedido da CS | — | Meu dia |

Critério para item novo: só fica na assinatura da Camilla o que é autoria ou estratégia dela. O que nasce de regra fixa, é reversível, não promete nada em nome dela e tem checklist ou conferência anda sem ela. Item sem área cai em "Sem área" com aviso.

## Partes
- C1 estados por área do mapa final (calculados).
- C2 cada tipo da fila ganha área e quem libera (tabela acima; `NATUREZA` em `lib/liberacoes.ts` muda junto).
- C3 tela "Liberar por área" no lugar de "Revisar e liberar": grade, filtros (Esperando a Camilla, Operacional da Claudia, loja), visão da Camilla × da Claudia (Claudia não vê botões de assinatura), prazos de 3 e 5 dias úteis.
- C4 uma fonte só: contador do menu, Meu dia (Camilla e Claudia), ficha da loja e cartão da loja leem o mesmo estado. "Liberado pela Claudia" ganha a área.
- C5 transição: fila atual funciona até a troca; endereços antigos levam à grade com o filtro certo; migração traduz os ids antigos de área para os do mapa final sem perder estado.
- C6 testes: cada tipo cai na área certa; liberar muda ficha, portal e contador juntos; Claudia sem botão de assinatura; operacional só com checklist completo; tipo sem área vai para "Sem área" com aviso.
