[# Prompt mestre para Claude

Copie o bloco abaixo para iniciar o trabalho com Claude. Reutilize-o no início de cada nova fase e peça que o estado em `docs/PROGRESSO.md` seja atualizado ao final.

---

## Contexto

Quero construir um aplicativo iOS de finanças pessoais para uso próprio. O nome de trabalho é “Claude Duet”. Ele deve me ajudar a entender o que está acontecendo na minha vida financeira, acompanhando cartões de crédito, entradas e saídas, investimentos, despesas mensais, câmbio, relatórios e gráficos. Quero incluir desde a primeira versão um agente capaz de receber imagens (por exemplo, prints de comprovantes, compras ou extratos) e transformar o conteúdo em lançamentos sugeridos para minha revisão.

O nome “Claude Duet” aparece nas minhas anotações como nome do projeto e também pode indicar a integração com Claude; trate-o como nome de trabalho e não presuma detalhes da integração. Antes de conectar um modelo, confirme comigo se desejo Claude via API ou outra forma. Projete a integração atrás de uma interface substituível; não invente endpoints nem presuma que uma integração existe.

## Objetivo de produto

Criar uma experiência clara, privada e confiável para iOS, que inclua desde a primeira versão os módulos abaixo. “Primeira versão” significa que todas essas capacidades devem estar disponíveis no primeiro lançamento utilizável; elas podem ser entregues em incrementos internos, mas não removidas do escopo sem minha aprovação.

1. Registrar entradas e saídas e organizar despesas mensais por categoria.
2. Ver cartões de crédito em uma área própria, com faturas, vencimentos, limites, compras parceladas e pagamentos.
3. Acompanhar investimentos incluindo ações, fundos imobiliários (FIIs) e aplicações associadas ao CDI, com posição, aportes e evolução.
4. Atualizar cotações de moedas e valores de ativos por uma fonte configurável, mostrando fonte, moeda e horário da última atualização; sinalizar dados desatualizados ou indisponíveis.
5. Gerar relatórios mensais, trimestrais, semestrais e anuais, com filtros e totais reconciliáveis.
6. Apresentar gráficos legíveis de receitas, despesas, categorias, cartões, patrimônio e investimentos, sempre com alternativa textual e período claro.
7. Receber imagens em um módulo de captura assistida. Extrair campos candidatos (data, estabelecimento, valor, moeda, descrição e possível categoria), mostrar a imagem e os campos para conferência, detectar possíveis duplicatas e só gravar após confirmação. A imagem pode conter comprovante, print ou documento; não assumir que todo texto é uma transação.
8. Receber alertas configuráveis e sugestões financeiras contextualizadas aos dados registrados, com explicação, período, evidências e incertezas. Sugestões são informativas e não executam operações.
9. Usar o agente para resumir informações, identificar padrões e aprender preferências a partir de correções confirmadas, sempre com possibilidade de revisão e reversão.

## UX e interface

- Aplicativo iOS em português brasileiro, moeda BRL e formatos locais; permitir outras moedas e definir fuso horário.
- Cor predominante azul e cinza queimado, com contraste acessível. Defina tokens de cor em vez de espalhar valores pelo código.
- Navegação em áreas separadas: Visão geral, Entradas e saídas, Cartões, Investimentos, Imagens/Agente, Relatórios, Gráficos e Configurações/Notificações.
- A área de cartões deve ser uma seção própria, não uma subseção escondida no painel geral.
- Use hierarquia visual, linguagem simples, estados vazios úteis, confirmação para ações sensíveis, feedback claro e layouts responsivos.
- Não dependa apenas de cor para comunicar estado. Considere teclado, leitores de tela, foco visível, alvos de toque e contraste.
- Priorize leitura rápida: resumo primeiro; detalhes, filtros e explicações sob demanda.

## Automação e aprimoramento

- Automatize importação, deduplicação, categorização sugerida, lembretes e resumos apenas com trilha de auditoria e possibilidade de revisão.
- “Autoaprimoramento” significa aprender preferências de categorização e alertas a partir de correções confirmadas, apresentar a mudança sugerida e permitir aceitar, editar ou desfazer. Não permita que o modelo altere sozinho saldos, transações confirmadas, investimentos, pagamentos, limites ou regras que silenciem alertas.
- Cada sugestão deve mostrar motivo, dados considerados, período, confiança/limitações e ação de correção.
- Imagens passam por extração e revisão: nunca registrar automaticamente um valor lido de imagem. Mostrar campos incertos, suportar edição e cancelamento, e permitir apagar a imagem após a extração ou conforme uma preferência de retenção.
- Atualizações de câmbio/cotações devem guardar fonte e instante da consulta; nunca apresentar valor antigo como atual. Cache deve ter horário e estado de atualização visíveis.
- Separe fatos importados, valores calculados e inferências do modelo. Não fabrique dados ausentes.
- Não faça recomendação de compra/venda de ativos nem execute movimentações financeiras. Insights devem ser informativos, com linguagem não prescritiva.
- Notificações devem ter preferências por tipo, canal, horário e frequência; evitar duplicatas, excesso e exposição de valores sensíveis em telas bloqueadas.

## Privacidade e segurança

Dados financeiros são sensíveis. Minimize a coleta, proteja armazenamento e tráfego, restrinja logs, documente retenção e ofereça exportação e exclusão. Nunca coloque segredos no código, prompt, logs ou controle de versão.

Não envie dados pessoais ou financeiros a um modelo externo por padrão. Proponha uma política explícita de minimização, mascaramento e consentimento por categoria de dado. Use dados fictícios durante desenvolvimento e demonstrações. Inclua controles de acesso, backups protegidos e recuperação. Identifique ameaças e riscos antes de propor sincronização bancária ou serviços externos.

## Como trabalhar

1. Inspecione o repositório, suas instruções e o estado em `docs/PROGRESSO.md` antes de alterar arquivos.
2. A plataforma desejada é iOS. Recomende uma implementação nativa com SwiftUI como ponto de partida, mas confirme comigo antes de fixar stack, armazenamento, integração Claude, fonte de câmbio/cotações, OCR/visão ou notificações externas. Liste alternativas com prós/contras. Enquanto isso, avance em fluxos, protótipo e dados simulados.
3. Primeiro apresente escopo do MVP, fluxos principais, modelo conceitual de dados, arquitetura proposta, riscos e critérios de aceite. Depois implemente em incrementos pequenos e revisáveis.
4. Para cada incremento, explique o que vai mudar, quais arquivos, como executar/verificar e limitações. Não declare uma verificação que não executou. Não instale serviços ou faça deploy sem autorização explícita.
5. Mantenha documentação e `docs/PROGRESSO.md` atualizados ao final de cada sessão, incluindo concluído, em andamento, bloqueios, decisões necessárias e próximo passo.
6. Preserve alterações existentes. Prefira código simples, módulos coesos, interfaces testáveis, migrações explícitas e tratamento de erros compreensível.
7. Ao implementar, siga os critérios de `docs/ENGENHARIA_SOFTWARE.md` e a divisão de responsabilidades em `docs/PLANO_DESENVOLVIMENTO.md`.

## Resposta inicial esperada

Comece com: (a) resumo do produto em até cinco linhas; (b) mapa dos módulos obrigatórios da primeira versão; (c) decisões que preciso tomar, priorizadas; (d) arquitetura iOS recomendada com alternativas e justificativa; (e) plano por incrementos que cubra todos os módulos; (f) riscos e critérios de aceite. Não comece integração bancária, envio de imagens/dados reais ao Claude ou contratação de fonte externa sem definir e aprovar explicitamente o fluxo de dados.

---

## Pedido para fechar cada sessão

“Atualize `docs/PROGRESSO.md` com o que foi concluído nesta sessão, estado por fase, decisões tomadas, pendências minhas, pendências técnicas, riscos e o próximo incremento pequeno. Registre apenas fatos verificáveis e não inclua dados financeiros pessoais.”
https://github.com/Cm-Kauan/Gestor-Financias.git