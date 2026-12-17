# Plano de desenvolvimento

## Forma de trabalho

O produto alvo é um aplicativo iOS chamado provisoriamente “Claude Duet”. Todos os módulos da lista de requisitos entram no escopo da primeira versão. O trabalho será dividido em incrementos pequenos, mas o primeiro lançamento utilizável deve conter entradas/saídas, cartões, investimentos, câmbio/valores, despesas mensais, relatórios, agente de imagens, sugestões e gráficos. Você define prioridades, fornece contexto e aprova decisões de produto/dados; Claude propõe e implementa mudanças revisáveis. Usar dados fictícios até as fontes e políticas estarem definidas.

### Responsabilidades

| Você | Claude |
|---|---|
| Definir plataforma alvo, prioridades, categorias, limites e preferências de alertas. | Inspecionar o repositório, explicitar suposições e manter documentação atualizada. |
| Decidir quais dados podem ser importados e se podem sair do dispositivo. | Propor arquitetura e fluxo de dados com riscos e alternativas antes de integrações. |
| Validar fluxos, linguagem, protótipos e regras de negócio com exemplos fictícios. | Implementar incrementos, tratar erros e apresentar arquivos alterados e critérios de aceite. |
| Confirmar mudanças que afetem dados financeiros, integrações, notificações externas e publicação. | Registrar limitações; nunca afirmar que executou algo que não verificou. |
| Revisar e aprovar alterações propostas pelo aprendizado do sistema. | Sugerir ajustes de categorização e alertas com motivo, evidência, revisão e opção de desfazer. |

## Fases

| Fase | Resultado | Tarefas do usuário | Tarefas do Claude | Saída/critério de conclusão |
|---|---|---|---|---|
| 0. Descoberta iOS | Decisões de stack, dados e integrações | Confirmar se aceita SwiftUI, armazenamento local, fontes de dados e significado de Claude Duet. | Propor arquitetura iOS e mapa de dados; listar opções de Claude, OCR/visão, cotações, backup e notificações. | Decisões registradas e todos os módulos mantidos no escopo da v1. |
| 1. UX e domínio | Protótipo de todas as áreas | Validar abas, linguagem, gráficos e fluxo da imagem para lançamento. | Desenhar jornadas, acessibilidade, estados vazios/erro e regras de domínio. | Protótipo cobre cada requisito da v1 e critérios de aceite definidos. |
| 2. Base iOS | App navegável com dados fictícios | Validar experiência em iPhone e preferências de privacidade. | Criar app iOS, tema azul/cinza queimado, navegação modular, armazenamento escolhido e conteúdo de demonstração. | Estrutura de todas as abas disponível; sem dados reais ou segredos no cliente. |
| 3. Entradas, saídas e despesas mensais | Registro financeiro e visão mensal | Definir categorias e regras para transferências/recorrências. | Implementar lançamentos, categorias, recorrências e agregações mensais. | Totais e filtros coerentes, sem duplicar transferências. |
| 4. Cartões | Área própria de cartões/faturas | Definir fechamento, vencimento, limite e parcelamento. | Implementar ciclos, faturas, compras e parcelas. | Fatura reconcilia com compras e pagamento não duplica despesa. |
| 5. Investimentos e moedas | Ações, FIIs, CDI e cotações | Definir nível de automação, ativos e fonte de valores/câmbio. | Implementar posições, aportes, avaliações datadas, cache e estado de atualização. | Fonte e horário visíveis; valores estimados não são tratados como saldo garantido. |
| 6. Relatórios e gráficos | Visões mensal, trimestral, semestral e anual | Revisar indicadores e gráficos úteis. | Construir relatórios, filtros e visualizações acessíveis com resumo textual. | Quatro períodos disponíveis e totais rastreáveis aos registros. |
| 7. Agente de imagens | Captura e revisão de comprovantes/prints | Escolher retenção de imagens e autorizar serviço de OCR/visão. | Extrair campos candidatos, sinalizar confiança, validar imagem, detectar duplicatas e criar rascunho editável. | Nenhuma imagem vira lançamento sem confirmação; cancelamento e exclusão funcionam. |
| 8. Sugestões, alertas e automação | Agente contextual e notificações | Definir dados permitidos, limites e tipos de alerta. | Gerar insights explicáveis, alertas, aprendizado via correções e histórico reversível. | Sugestões mostram evidência; regras não mudam sem aprovação. |
| 9. Preparação da v1 | Proteção e operação | Revisar backup, exportação, exclusão e política de privacidade. | Documentar segurança, erros, recuperação, limites de fontes e funcionamento offline. | Todos os módulos da v1 revisados antes de usar dados reais. |

## Rotina de atualização recorrente

- Ao final de cada sessão de trabalho, Claude atualiza `docs/PROGRESSO.md` com fatos, tarefas pendentes e próximo passo.
- Ao fim de cada fase, revisar escopo, riscos, decisões e critérios de aceite antes de iniciar a próxima.
- A cada incremento, manter uma lista curta de alterações e um resumo do que você precisa validar.
- A cada mudança de arquitetura, integração, política de dados ou automação, registrar decisão e motivo em `docs/DECISOES.md` (criar quando a primeira decisão for tomada).
- A cada marco, revisar o plano e reordenar fases com base no uso real; não ampliar escopo sem registrar impacto.

## Primeiras decisões a responder

1. Podemos tratar iOS como plataforma inicial e SwiftUI como opção recomendada?
2. O que você quis dizer por “Claude Duet”: nome do projeto, Claude via API ou ambas as coisas?
3. O app deve guardar imagens depois de extrair os dados? Por quanto tempo?
4. Para cotações e câmbio, você prefere atualização automática ou atualização manual sob demanda? Ainda precisamos selecionar fontes.
5. Os investimentos serão cadastrados manualmente no início ou você espera integração com corretora desde a v1?
6. Quais notificações precisam aparecer fora do app?

## Modelo de atualização por sessão

Use o arquivo `docs/PROGRESSO.md`. Uma atualização boa distingue “implementado”, “proposto” e “aguardando decisão”; não declara teste/verificação que não foi executado.
