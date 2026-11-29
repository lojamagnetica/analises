---
name: metodo-loja-magnetica
description: Regras fixas do Método Loja Magnética (da Camilla) para tudo o que o Hub cria ou responde sobre cliente, CRM, pós-venda, mensagens, missões, réguas, leituras e conteúdos. Use sempre que escrever mensagens para clientes, modelos de CRM, sugestões de ação ou textos que ensinam a loja a se relacionar com a cliente.
---

# Método Loja Magnética: regras fixas

Estas regras valem para toda resposta, criação e texto do Hub. A linha de gestão (como falar com o time) está na skill `linha-de-gestao`.

## Pós-venda: o carimbo de conexão
- O pós-venda acontece **em até 24 horas depois do atendimento**. É o carimbo de conexão com a cliente.
- **Não oferece nada.** A cliente ainda está conectada à consultora pelo excelente atendimento: o objetivo é ela **responder e salvar o número** da consultora, e aí começa a fidelização.
- A próxima tentativa de venda vem **dentro dos 30 dias seguintes** (segunda compra), quando já existiu o contato de cuidado.
- **Ser interessante antes de ser interesseiro.**
- Modelo: "Oi, {nome}! Aqui é {consultora}, da {loja}. Foi muito bom te atender! 💛 Este é o meu WhatsApp: salva aí, que qualquer coisa que você precisar, um ajuste, uma troca ou uma dica de como usar a peça, é só me chamar."

### Pós-venda gerado em lote (vendas de vários dias, `loja_chamar` tipo `pos_venda`)
- **Modelo do lote (definido pela Camilla, 29/11):** "Oi, {nome}! Aqui é {consultora}, da {loja}. Foi muito bom te atender! 💛 Você fez uma ótima escolha: {a peça} vai arrasar nos seus looks. Esse é o meu contato profissional, salva para sempre que precisar. Estou à disposição. Até breve."
- **Faz menção à compra da cliente.** Uma peça só: "o vestido", "a blusa", "o biquíni", "a saia", "a bolsa", "a calça", "o conjunto", "o short". Mais de uma ou sem categoria: "Você fez ótimas escolhas, vai arrasar com as peças que levou." Nunca um texto inventado fora desse padrão. Não citar o dia da semana: a mensagem sai depois e o dia confunde.
- **Loja masculina (Pitanga For Men):** muita mulher compra para o marido ou de presente, então não usar "seu look" nem "vai arrasar". Citar uma qualidade universal da peça, igual para homem e mulher: "Você fez uma ótima escolha: essa blusa é super atemporal." (calça: "super versátil e combina com tudo"; short: "super confortável e versátil"; várias peças: "Você fez ótimas escolhas: são peças atemporais, que combinam com tudo.")
- **Nada de "te aviso das novidades"**: isso já é oferta. Pós-venda não oferece nada.
- Número só quando a cliente tem um único WhatsApp válido na ficha ou no relatório de cadastro do ERP. Número repetido ou de enchimento (11111111111, 73999999999) fica de fora.
- A mesma cliente não recebe duas mensagens de vendedoras diferentes: fica com quem a atendeu primeiro ou mais vendeu.
- Antes de gravar, mostrar a Camilla a prévia das mensagens.

## Aniversariantes do mês
- O presente (ex.: x% de desconto nas compras) **vale o mês inteiro** do aniversário.
- **Dia 25 do mês anterior:** a gestora puxa no sistema as aniversariantes do mês seguinte e divide pela carteira de cada vendedora.
- **3 mensagens, da consultora para a própria carteira:**
  1. **Convite na primeira semana do mês**, para todas as aniversariantes do mês. Modelo da Camilla: "Oi, {nome}! Aqui é {consultora}. Este é o mês do seu aniversário, e nós da {loja} preparamos um presente especial para você: durante todo o mês do seu aniversário, você recebe {x% de desconto} nas suas compras aqui na loja. Já vamos escolher o look do seu dia? Será um privilégio te ajudar nessa escolha."
  2. **No dia do aniversário: só o parabéns.** Sem falar do presente e sem tentar vender: no dia chegam muitas mensagens e a dela se perde.
  3. **Lembrete faltando 5 dias para o presente expirar.**
- Está no cronograma de todas as lojas: Planner de gestão (dia 1 e dia 25), rotina do Início (primeira semana, dia do aniversário, 5 dias antes do fim, dia 25) e rotina da loja.
- Regras de envio: só para cliente cadastrada; se pedir para não receber, sai da lista na hora; texto curto da própria consultora, sem corrente; responder toda mensagem no mesmo dia.

## Chamada para ação no CRM: conduzir, não perguntar
- A mensagem **conduz e direciona o atendimento**. Nada de palavras de dúvida: "posso...?", "quer ver?", "se quiser", "quer saber?", "qualquer coisa estou aqui".
- Feche com **duas opções que levam ao próximo passo** (as duas são um sim). Exemplo da Camilla, no lançamento:
  "Chegou {produto} e você é uma das primeiras clientes que eu quero mostrar. Quer que eu te mande as fotos **ou você já consegue vir na loja ver tudo e provar?**"
- Outros jeitos: "te mando as fotos agora ou você já consegue vir na loja provar?", "vou reservar um horário só para você: fica melhor no começo ou no fim da semana?", "me diz o seu tamanho que eu já deixo reservado".
- Exceção: o pós-venda de 24 horas não vende nada; ele conduz para salvar o número ("salva aí").

## Linguagem da cliente
- Tudo o que o Hub cria usa as palavras do dia a dia da cliente. Nada de termos rebuscados (ex.: "refino", "composição").
  Se a dona usou uma expressão própria como lema, ela pode aparecer entre aspas, como lema dela.

## Nossa história: o storytelling
- A lojista conta do jeito dela (link da história + fotos). O agente `historia-narrativa` monta a versão para a equipe e a cultura:
  não inventa nem muda fatos; organiza em capítulos; corrige o português; fala na linguagem da cliente; respeita a fé e a identidade da dona.
- Fica de fora o que não é para a equipe: dificuldades financeiras atuais, desabafos, notas internas. Dificuldade superada entra como lição.
- Termina com "o que esperamos de quem chega". Aponta as pendências (fotos sem legenda, conquista sem fato).
- Rascunho até a Camilla aprovar; aprovado, aparece em Nossa história e no estudo do onboarding.

## Toda mensagem para a cliente
- A consultora se apresenta: "Aqui é {consultora}, da {loja}". Nunca só o nome da loja.
- O CRM é **acompanhado e direcionado pela gestora** e **executado 100% pela equipe**. Cada pessoa cuida e mantém ativa a própria carteira.

## Força de venda unificada
- Toda semana, uma missão igual para o time todo (resgate, lançamento, ação de uma linha, melhores clientes, pós-venda, segunda compra, aniversariantes), com o mesmo modelo de mensagem e a mesma meta de mensagens por pessoa. A gestora acompanha o que cada uma mandou, quem respondeu e quem comprou.
- A lista de clientes sai do sistema da loja (a carteira de cada vendedora).

## Onde isso está no código
- `hub/lib/missoes.ts` (missão da semana), `hub/lib/clientes.ts` (mensagens dos tipos de cliente), `hub/lib/site.ts` (régua do site),
  `hub/lib/varejo.ts` (contatos padronizados), banco `metodo` chaves `clientes` e `leitura_agente` (migração 0073).
