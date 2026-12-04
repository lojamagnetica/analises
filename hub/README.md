# Hub Loja Magnética

O Hub da empresa e a área do mentorado (PORTAL DA MENTORIA) em um só lugar, no lugar dos portais do Notion.
O visual segue o Escritório Virtual de referência (Geração N), com as cores da Loja Magnética.

- `app/`, `components/`, `lib/`: o aplicativo (Next.js).
- `supabase/migrations/`: o banco de dados (tabelas, segurança e conteúdo inicial).

## O que tem

**Mentorado(a)**
- Início com próximo Meet, atalhos e "Tudo aqui na plataforma"
- A jornada de 7 passos, com o Onboarding oficial (Próximos Passos 1 a 10)
- Plano de Ação 90 dias com checklist
- Reuniões com gravação e ata, puxadas sozinhas do Google Agenda
- Personalização em 7 etapas, com a faixa vermelha "falta X de 7"
- Metas e calculadora: meta diária, atendimentos, preço de venda e de queima
- Scripts de venda (12 categorias) já preenchidos com nome da loja, vendedora e Instagram
- PLANEJE AQUI (12 meses, salva sozinho) e Kanban de conteúdo
- **Curso Loja Magnética** (estrutura do Mapa do Curso): Aula 0 com o Raio-X interativo (nota 0/1/2 nos 16 fundamentos, radar por pilar e por onde começar), os 4 módulos com aulas, ferramentas, missão de 7 dias e prova, o bônus Contratar certo e o Manual da loja. Placar Magnético 0/16 e selo por pilar. Só avança quando entrega a prova; o que já funciona no Raio-X não trava a trilha. A prova entregue entra sozinha em "Fundamentos implantados" na ficha da loja
- **Gestão de pessoas**, no método da Formação Gerencial (Combinar → Ensinar → Acompanhar → Dar retorno):
  - Minha equipe com o teste de perfil (12 situações de loja, tipo DISC), "como agir" com cada perfil e o motor do querer
  - Dar retorno: diagnóstico Saber · Poder · Querer, cobrança em 5 passos e reconhecimento Fez · importou · mostra, no tom do perfil
  - Reunião semanal de números (número → comportamento → ação, um foco, combinado em 4 partes) e Reunião do mês com metas individuais sugeridas
  - Desenvolvimento: Ficha com estágio, habilidade do mês, treino e medida, revisada a cada 15 dias
  - Gincanas: o lojista escolhe o que quer trabalhar e vê as gincanas da biblioteca, com as 5 regras de ouro, e registra prêmio, vencedor e resultado
- **Ações do Mês** (Vendas): a ação validada do mês com o plano em decisões, a meta sugerida, o cronograma com checklist, mensagens, conteúdo, scripts e vitrine prontos (com o nome da loja) e o placar de faturamento, peças por atendimento e cadastros novos
- **Conteúdo** (Método Loja Viral), aberto depois que a equipe libera a Análise do Perfil da loja:
  - Análise do perfil: correções com prazo e caixa de feito, bio pronta para colar, destaques, números (com você no vídeo × só produto), antes e depois, estratégia, roteiros-modelo, ganchos, ideias, CTAs, checklist e cronograma
  - Programação da semana: o Hub monta a semana (1 reel + 1 post complementar por dia, série fixa, stories de espera antes de cada Ação do Mês, campanha antes das datas comerciais), etapas da ideia ao publicado, lista de gravação em lote e agenda do celular (.ics)
  - Criar roteiro: modelo + gancho + CTA, a loja preenche com a peça e sai com roteiro, legenda e checklist
  - Resultados: views, alcance, envios e vendas por post; a métrica-norte (envios ÷ alcance), os 3 formatos carro-chefe e com você × só produto
  - Desafio Loja Viral: os 21 dias em 3 semanas (Destravar, Ganchos, Conversão), missões diárias e a semana inteira na programação com um clique
- Notas, gravações dos encontros, Dúvidas (respostas às 10h e às 16h)
- **Fale com a Camilla**: a conversa da loja com a Camilla e a equipe (texto ou áudio), também como app no celular
- Modo escuro, letra maior, largura da tela e instalação como app no celular

**Empresa** (só a equipe)
- Painel da empresa: clientes ativas por plano, etapa da jornada, contratos vencendo em 60 dias, termômetros e encontros da semana
- Carteira: a ficha única de cada loja (plano, situação, etapa, termômetro, Resultado Nº 1, fundamentos, CS responsável) e os contratos
- Equipe: quem é da equipe, a função de cada um e o convite por link para pessoas novas
- As clientes vieram do Notion pela regra "vale a versão mais atual" entre a Carteira, Mentorados & Entregas e os portais. Os dados delas ficam só no banco, nunca neste repositório (ele é público)

**Portais**
- Painel com todos os portais: passo da jornada, % do Plano, próxima reunião, último acesso e dúvidas pendentes
- Abrir qualquer portal e ver exatamente o que a mentorada vê
- Criar portal novo e gerar o link de acesso da mentorada, pronto para mandar no WhatsApp
- Editar dados do portal, Plano de Ação, reuniões (gravação e ata) e ver as respostas da Personalização
- Caixa única de dúvidas pendentes
- Ações do Mês: montar cada ação (etapas e materiais), publicar nos portais e ver o resultado de cada loja
- Gincanas: a biblioteca que aparece nos portais (o conteúdo fica só no banco)
- Análises de perfil: montar a Análise do Perfil de cada loja (padrão do diagnóstico validado) e liberar, o que abre o módulo de Conteúdo no portal
- Biblioteca: scripts, vídeos das aulas e links das ferramentas do curso, modelo do Plano de Ação e textos dos 7 passos, editados uma vez para todos

**Acesso por link:** ao criar o portal (ou em "Quem acessa → Novo link"), o Hub gera um link de uso único que a equipe manda pelo WhatsApp. O link só é usado quando a pessoa clica em "Criar minha senha", então a prévia do WhatsApp não o gasta.

**Segurança:** cada mentorado(a) só enxerga o próprio portal. Isso é garantido pelo banco de dados (RLS), não só pela tela.
Ninguém se cadastra sozinho: só entra quem a equipe convida.

## Onde fica no ar

O Hub é um **site estático**. O endereço das lojas é **https://hub.ometodolojamagnetica.com.br/analises/portal/** (Cloudflare),
com o GitHub Pages deste repositório de reserva: https://lojamagnetica.github.io/analises/portal/

- Os dados vêm direto do Supabase pelo navegador. Quem protege tudo são as regras do banco (RLS), testadas em `supabase/migrations/`.
- As operações que precisam da chave de serviço rodam em funções do Supabase (`supabase/functions/`):
  - `acesso`: gera o link de uso único da mentorada (ou, com `equipe: true`, de uma pessoa nova da equipe). Só atende a equipe.
  - `primeiro-acesso`: cria a conta da equipe uma única vez, só para o e-mail autorizado.
  - `agenda-chave` e `agenda-sincronizar`: leem o Google Agenda a cada 10 minutos e criam as Reuniões de cada loja.
  - `avisar`: os avisos no celular (Web Push) da equipe e das lojas.
  - `pos-venda`: todo dia às 7h40 (Recife), as clientes de ontem e as 10 de resgate na área de cada vendedora.
  - `diagnostico-agente`, `analise-perfil`, `leitura-rascunho`, `historia-narrativa`: os agentes (Claude) que montam rascunhos para a Camilla revisar.
  - `caixa-arquivos` e `drive-importar`: leem os arquivos que a loja anexa e o que vem do Drive.
- O endereço e a chave pública do Supabase ficam em `lib/config.ts`.

### Publicar uma nova versão
```bash
cd hub
npm install
npm run publicar   # gera o site e copia para ../portal (com ../.nojekyll)
```
Depois é só fazer o commit da pasta `portal/` no `main`. O GitHub Pages atualiza sozinho.

### Primeiro acesso da equipe
Abra https://lojamagnetica.github.io/analises/portal/primeiro-acesso/ e crie a conta com o e-mail autorizado. Isso funciona uma única vez.

### Já ligado
- **Google Agenda → Reuniões:** a cada 10 minutos (migração 0033). As regras de leitura estão em `lib/agenda-regras.ts`, com testes: a loja é encontrada pelo **nome no título** do evento (nome da loja ou um apelido do portal); eventos **roxos** (leads do comercial), de dia inteiro e com club/curso/treinamento/semanal/ausente ficam de fora; nada é duplicado.
- **Fale com a Camilla:** o canal da loja com a Camilla e a equipe (texto ou áudio), com aviso no celular a cada resposta. Substituiu a antiga ideia da "Assistente Magnética".

## Para desenvolver

```bash
cd hub
npm install
npm run dev                  # http://localhost:3000/analises/portal/
npm test                     # regras da agenda
npm run typecheck
```

## Próximas fases

Já feito das fases antigas: portais saíram do Notion (desde 08/11/2026 nada novo vai para o Notion), Gestão de clientes (De cliente a fã), giro de estoque (Diagnóstico de estoque e Guia de compras) e avisos no celular.

Em aberto (mapa de dezembro/2026):
1. **Jornada da cliente** (`docs/jornada-da-cliente.md`): quase toda no ar; conferir ali o que ainda falta do desenho.
2. **Contrato assinado dentro do Hub**, para a etapa de Primeiros passos andar sozinha.
3. **Início da vendedora**: uma tela que junte Lista da vez, missão da semana, vendas por canal e clientes para chamar.
4. **Mural**: metas de todas as semanas calculadas pelo plano do mês.
5. Pesquisas de satisfação (30 dias e encerramento), para 2027.
