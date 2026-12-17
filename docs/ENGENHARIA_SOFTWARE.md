# Engenharia de software: fundamentos e aplicação

## 1. Princípios do produto

Este sistema apoia organização e compreensão financeira pessoal. A fonte de verdade é o dado registrado/importado com origem e data; cálculos são reproduzíveis; inferências do modelo são sugestões identificadas. O sistema não executa pagamentos ou ordens de investimento.

### Requisitos funcionais iniciais

- **RF-01 Entradas e saídas:** registrar receitas, despesas e transferências com valor, data, descrição, conta, categoria, origem e estado de revisão; apresentar despesas mensais.
- **RF-02 Categorias:** criar e editar categorias; sugerir classificação, mantendo a possibilidade de correção.
- **RF-03 Cartões:** manter cartões, datas de fechamento/vencimento, limite informado, compras, parcelas e faturas em aba dedicada.
- **RF-04 Investimentos:** registrar ações, fundos imobiliários (FIIs) e aplicações/rendimentos associados ao CDI; guardar ativo, quantidade ou valor, data e origem da avaliação, aportes e eventos relevantes.
- **RF-05 Moedas e valores:** atualizar cotações de câmbio e valores de ativos via fonte configurável, identificando moeda, fonte, horário e estado de atualização.
- **RF-06 Relatórios e gráficos:** oferecer relatórios mensal, trimestral, semestral e anual, além de gráficos de fluxo de caixa, despesas, categorias, cartões, patrimônio e investimentos.
- **RF-07 Visão geral:** apresentar fluxo de caixa, gastos por categoria, faturas próximas e visão patrimonial com período e atualização explícitos.
- **RF-08 Agente de imagens:** aceitar imagem, extrair campos candidatos, mostrar origem e incerteza, permitir correção, detectar duplicatas e criar lançamento somente após confirmação.
- **RF-09 Orçamentos e metas:** definir período e limite, acompanhar progresso e alertar de modo configurável.
- **RF-10 Notificações:** configurar evento, canal, horário e frequência; ver histórico e dispensar alerta.
- **RF-11 Assistente e sugestões:** responder perguntas e sugerir ações informativas com base em dados autorizados, citar período/evidências, reconhecer ausência de dados e manter sugestões revisáveis.
- **RF-12 Dados pessoais:** permitir exportar e excluir dados; documentar backup e restauração.

### Requisitos não funcionais iniciais

- **RNF-01 Privacidade:** coleta mínima; compartilhamento externo desativado até consentimento e configuração explícitos.
- **RNF-02 Segurança:** segredos fora do repositório; criptografia em trânsito e proteção adequada em repouso para a plataforma escolhida; princípio do menor privilégio.
- **RNF-03 Integridade:** valores monetários exatos em unidades menores (centavos) ou decimal apropriado; evitar ponto flutuante binário para dinheiro.
- **RNF-04 Auditabilidade:** registrar origem, alterações relevantes e versão das regras; sem armazenar conteúdo financeiro sensível em logs desnecessários.
- **RNF-05 Acessibilidade:** contraste legível, foco visível, navegação por teclado, rótulos semânticos e informação que não dependa só de cor.
- **RNF-06 Confiabilidade:** operações de importação idempotentes quando possível; erros compreensíveis; backup e recuperação definidos antes de uso real.
- **RNF-07 Manutenibilidade:** módulos coesos, interfaces substituíveis, migrações versionadas e documentação atualizada.

## 2. Fundamentos teóricos aplicados

### Engenharia de requisitos

Requisitos descrevem necessidades observáveis, restrições e critérios de aceite. Histórias de usuário devem ser acompanhadas por exemplos e casos de erro. Decisões ainda abertas são registradas como pendências, não convertidas em premissas silenciosas.

Exemplo: “Como usuário, quero ver a fatura atual e a próxima, para preparar o pagamento.” Critérios: período de cada fatura explícito; compras parceladas aparecem na parcela correta; soma detalhada corresponde ao total; fatura sem dados mostra estado vazio.

### Separação de responsabilidades

Interface apresenta dados e coleta ações. Regras de domínio calculam faturas, parcelas, orçamento e agregações. Persistência guarda registros e migrações. Adaptadores fazem importações, notificações e chamadas a modelos. Esta separação permite trocar plataforma ou fornecedor sem reescrever as regras essenciais.

### Modelagem de domínio

Entidades conceituais: Conta, Transação, Categoria, Cartão, Fatura, Parcela, Posição de Investimento, Avaliação, Orçamento, Meta, Regra de Notificação e Sugestão do Assistente. Cada entidade deve ter identificador estável, datas pertinentes e origem. Transferências entre contas não devem inflar receitas/despesas; pagamento de fatura não deve contar novamente compras já lançadas.

### Consistência e rastreabilidade

Registros importados, registros manuais e cálculos derivados são distintos. A edição deve preservar origem e histórico suficiente para explicar totais. Valores de investimento precisam carregar data de referência; soma de avaliações de datas diferentes deve ser marcada como aproximação.

### UX e IHC

Aplicar visibilidade do estado, correspondência com linguagem familiar, prevenção e recuperação de erros, consistência, controle do usuário e reconhecimento em vez de memorização. Interface deve sinalizar carregamento, erro, ausência de dados e sucesso. A navegação deve agrupar tarefas por modelo mental: cartões em uma área própria; investimentos separados de despesas cotidianas.

## 3. Arquitetura lógica proposta

Começar com um monólito modular adequado ao uso individual. Escolher plataforma, framework e armazenamento após a fase de descoberta. Não introduzir microserviços sem necessidade comprovada.

```text
Interface iOS (painel, transações, cartões, investimentos, relatórios, agente de imagens)
                     |
Serviços de aplicação (casos de uso, validação, autorização)
                     |
Domínio (dinheiro, faturas, parcelas, orçamento, posições)
                     |
Portas de saída (persistência, importação, notificações, Claude)
                     |
Adaptadores configuráveis para plataforma e fornecedores escolhidos
```

### Limites de módulo

- **Ledger:** lançamentos e transferências, sem duplicação de pagamentos de fatura.
- **Cards:** cartões, ciclos, faturas e parcelas; calcula valores a partir dos lançamentos associados.
- **Investments:** posições e avaliações datadas; sem execução de negociação.
- **Insights:** agregações determinísticas e sugestões do modelo claramente separadas.
- **Notifications:** regras configuráveis, deduplicação, entrega e histórico.
- **Import:** validação, normalização, idempotência e fila de revisão.
- **Settings/Security:** preferências, consentimentos, exportação e exclusão.

## 4. Modelo de dados inicial

Os campos abaixo são conceituais; tipos e estrutura física dependem da stack escolhida.

| Registro | Campos essenciais | Observação |
|---|---|---|
| Transaction | id, amount_minor, currency, occurred_at, description, type, account_id, category_id, source, status | Guardar centavos como inteiro para BRL; transferências identificam origem e destino. |
| Account | id, name, kind, currency, archived_at | Sem credenciais bancárias no registro. |
| CreditCard | id, name, limit_minor?, closing_day, due_day, account_id | Limite é opcional e informado pelo usuário. |
| Statement | id, card_id, period_start, period_end, due_at, status | Estado de fechamento/pagamento deve ser explícito. |
| Installment | id, transaction_id, statement_id, index, count, amount_minor | Soma das parcelas deve reconciliar com o valor da compra, respeitando arredondamento. |
| InvestmentPosition | id, asset_name, asset_type (ação/FII/CDI/outro), quantity?, currency, source | Não presumir cotação em tempo real. CDI pode ser referência de rendimento ou produto, conforme cadastro explícito. |
| Valuation | id, position_id, value_minor, valued_at, source, status | Avaliações precisam de data e origem. |
| ExchangeRate | id, base_currency, quote_currency, rate, fetched_at, source, status | Guardar cotação e instante; marcar falha ou dado vencido. |
| ImageImport | id, local_uri?, captured_at, status, retention_policy | Armazenar no dispositivo por padrão quando tecnicamente possível; permitir exclusão. Não guardar imagem em logs. |
| ExtractionDraft | id, image_import_id, candidate_fields, confidence_by_field, duplicate_match?, review_status | Rascunho editável; exige confirmação para virar lançamento. |
| Budget | id, category_id, period, limit_minor, enabled | Período e moeda explícitos. |
| Insight | id, type, period, evidence_refs, generated_at, confidence?, status | Guardar referência aos dados e estado de revisão; evitar texto sensível em log. |
| Notification | id, rule_id, event_key, scheduled_at, delivered_at, status | event_key suporta deduplicação. |

## 5. Claude e automações

Criar portas de saída separadas para `FinancialAssistant`, `ImageExtractor` e `MarketDataProvider`, com operações limitadas, como resumir um período, extrair campos candidatos de uma imagem ou consultar uma cotação. O domínio não depende de SDK de fornecedor. Antes de habilitar serviços externos, definir: dados enviados, finalidade, retenção, consentimento, mascaramento, tratamento de erro, fonte e chave de configuração. Um cliente iOS não deve conter uma chave secreta de API; se a integração exigir segredo, usar serviço intermediário protegido ou outra forma aprovada de autenticação.

Fluxo sugerido para texto: selecionar apenas campos necessários → remover identificadores desnecessários → enviar solicitação autorizada → validar resposta estruturada → mostrar evidências e incertezas → pedir confirmação para aplicar correção. Fluxo de imagem: escolher/recortar imagem → informar o que será processado e por qual serviço → extrair texto/campos → mostrar imagem junto do rascunho com confiança por campo → verificar duplicatas → editar/confirmar ou descartar → gravar lançamento e trilha de origem. Uma resposta do modelo nunca grava diretamente transações nem dispara pagamento. Uma resposta de preço/câmbio sempre carrega fonte e horário.

Aprendizado de preferências pode registrar correções confirmadas (ex.: descrição mascarada e categoria escolhida) e gerar uma regra candidata. Mudanças de regra têm versão, explicação, prévia do impacto, aceite e opção de reverter. O sistema não treina ou compartilha dados por padrão.

## 6. Segurança, privacidade e ameaças

- **Ameaças:** perda/roubo do dispositivo, exposição acidental em logs ou notificações, credencial comprometida, importação duplicada/malformada, resposta incorreta do modelo e acesso indevido por integração.
- **Controles:** dados fictícios no desenvolvimento; validação de entrada; gestão segura de segredos; criptografia apropriada à plataforma; controle de acesso; logs minimizados; backups protegidos; exportação/exclusão; confirmação de ações; auditoria de mudanças.
- **Integrações financeiras:** iniciar por entrada manual ou arquivo fornecido pelo usuário. Avaliar sincronização bancária somente depois, com escopo, consentimento, revogação e fornecedor definidos.
- **Notificações:** por padrão, evitar expor valores, nomes de instituições ou ativos na tela bloqueada. Permitir prévia privada.
- **Operação:** segredos não entram em prompts compartilhados nem em commits. Redação de dados e acesso mínimo para qualquer adaptador externo.

## 7. Estratégia de qualidade

Definir os testes conforme a stack após a descoberta. Priorizar exemplos de domínio para valores monetários, fechamento/vencimento, ano bissexto, fusos, parcelas e reconciliação. Verificar que transferências não alteram despesas e pagamento de fatura não duplica gastos. Validar importação repetida, exclusão, permissões e preferências de notificação.

Critérios de aceite devem cobrir resultado correto, estados vazios/erro, acessibilidade básica e comportamento sem rede quando offline for requisito. Revisão manual deve confirmar se valores exibidos têm data, moeda e origem adequadas. Nunca afirmar que um fluxo foi verificado sem executá-lo.

## 8. Interface e design system

Definir tokens semânticos: `background`, `surface`, `text`, `muted`, `primary` (azul), `accent` (cinza queimado), `success`, `warning`, `danger`, `focus`. Aplicar padrões de navegação iOS e componentes nativos quando isso melhorar previsibilidade. Verificar combinações de contraste para texto normal, texto grande, controles e estados. Incluir modo claro/escuro somente se necessário, sem reduzir contraste.

Navegação persistente e rótulos diretos. Ações destrutivas ficam separadas de ações comuns e têm confirmação/possibilidade de desfazer. Valores mostram moeda e período; gráficos oferecem alternativa textual/tabelada. Evitar excesso de gráficos no painel inicial.

## 9. Implantação e manutenção

Escolher hospedagem e estratégia de backup apenas depois de saber plataforma e local de armazenamento. Antes de dados reais: documentar instalação, atualização/migração, backup, restauração, exportação, exclusão e resposta a falha. Manter `docs/PROGRESSO.md` e decisões arquiteturais atualizados a cada fase.
