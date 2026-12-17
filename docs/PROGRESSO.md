# Progresso do projeto

Última atualização: 2026-12-16  
Fase atual: 4 — Cartões (concluída nesta sessão)  
Estado: app web instalável com lançamentos, contas, recorrências, cartões e faturas, sobre dados fictícios.

## ▶ Para retomar (parada em 2026-12-16)

1. Abrir a pasta `Documents\projects\controle_financia` e rodar `npm install` (só se mudou de computador) e `npm run dev`.
2. Responder às duas perguntas que travam a **Fase 5 — Investimentos**:
   - Ações, FIIs e CDI serão cadastrados **manualmente** ou com **cotação automática**?
   - Se automático: aceita que o app consulte um serviço de cotações na internet? (Hoje nenhum dado sai do aparelho.)
3. Pendências suas fora do código: deixar o repositório **privado** no GitHub (Settings → Danger Zone → Change visibility) e, se quiser, testar no Mac pelo Simulador (passo a passo no README).
4. Opcional para a Fase 4: decidir se estorno/crédito na fatura, anuidade e compras internacionais entram agora.

Último commit desta etapa: fase 4 (cartões). Testes: 91 passando; build sem erros.

## Concluído

### Sessão 3 (2026-12-16) — Fase 4: Cartões

- **Cadastro de cartão:** nome, dia de fechamento, dia de vencimento, limite (opcional) e conta para pagar; editar e arquivar. O formulário mostra um exemplo do ciclo ("compras de 03/02 a 02/03, vence 10/03").
- **Compra no cartão** (pela área Cartões ou em Entradas e saídas, escolhendo o cartão em "Pago com"): à vista ou em até 48×, com prévia de em qual fatura cai a 1ª parcela e quando termina.
- **Fatura** com navegação por mês: período de compras, fechamento, vencimento, total, pago, falta pagar, status (aberta, fechada, paga em parte, paga, vencida), compras com "Parcela 2/10" e pagamentos.
- **Pagar fatura:** total ou parcial, escolhendo a conta; aviso destacado de fatura a pagar/vencida; excluir pagamento com desfazer.
- **Limite:** usado (inclui parcelas futuras) e disponível, com barra.
- **Próximas faturas:** quanto já está comprometido em parcelas nos próximos meses.
- **Visão geral:** bloco "Cartões" com a fatura atual e o que falta pagar; pagamentos de fatura explicados à parte (não contam como saída).
- **Recorrências no cartão** (ex.: assinatura de streaming): confirmadas entram na fatura certa.
- Esquema v3 com migração automática; cópia de segurança valida cartões e faturas.
- Regras registradas em D-007.

### Sessão 2 — Fase 3

Contas com saldo inicial e arquivamento; recorrências (confirmar/ajustar/pular); restaurar cópia; esquema v2; `npm run dev:celular`.

### Sessão 1 — Fases 2 e 3 (início)

Plataforma (D-001), domínio em centavos, Visão geral, Entradas e saídas, Configurações, PWA.

## Verificações executadas e resultado (sessão 3)

- `npm test`: 91 testes passando (antes 62). Novos: ciclo da fatura (vencimento no mesmo mês/no seguinte, fechamento dia 31 em fevereiro), em qual fatura cai a compra (véspera, dia do fechamento, virada do ano), divisão das parcelas com soma exata, parcelas a partir do dia 31, status da fatura (aberta, fechada, parcial, vencida, paga), fatura a pagar, limite, próximas faturas, **compra não conta duas vezes** (despesa na compra, pagamento não é despesa, conta só muda no pagamento), validação de cartão e de compra parcelada, migração e coerência dos dados de exemplo.
- `npm run typecheck` e `npm run build`: sem erros.
- Teste manual no navegador (Chrome, 1280px e 390px): compra de R$ 1.000 em 3× gerou 333,34 + 333,33 + 333,33 em jan/fev/mar com prévia correta; edição para R$ 900 em 2× refez as parcelas; excluir removeu as 2 parcelas e desfazer devolveu; compra em 25/11 caiu na fatura de dez (vencida) sem mexer no saldo da conta; pagamento acima do devido foi recusado; R$ 50 + R$ 150 quitaram a fatura e tiraram exatamente R$ 200 da conta; remover exemplos manteve o cartão que tinha compras reais. Sem rolagem horizontal no celular; console sem erros.
- Bug encontrado e corrigido no teste: em "Últimos do mês", pagamento de fatura aparecia como "Conta corrente → undefined".
- **Não verificado:** Simulador de iPhone/iPhone real e instalação na tela de início.

## Decisões pendentes do usuário

- Publicação do app (o repositório deve ficar privado; para publicar: Netlify, Vercel ou Cloudflare Pages).
- Estornos e créditos na fatura, anuidade e compras internacionais: entram agora ou depois?
- Pendências anteriores: significado de "Claude Duet", retenção de imagens, fontes de câmbio/cotações, investimentos manuais ou por corretora, notificações externas.

## Pendências técnicas

- Estorno/crédito na fatura (hoje só compras e pagamentos).
- Arquivar categorias sem perder histórico.
- Testes de interface automatizados (hoje: domínio e dados; interface testada manualmente).
- Avaliar IndexedDB antes da Fase 7 (imagens).
- Lembrete periódico para exportar a cópia.

## Riscos conhecidos

- Dados ficam só no navegador; cada endereço (localhost, IP da rede, site publicado, Simulador) tem seus próprios dados. Use exportar/restaurar.
- Valores de fatura dependem do que foi lançado aqui; o app não lê a fatura do banco. Divergências precisam ser conferidas manualmente.
- Integração externa continua desativada até definir dados, consentimento e retenção.

## Próximo incremento

Fase 5 — Investimentos e moedas: posições em ações, FIIs e CDI, aportes, avaliações com data e fonte, e câmbio. Antes de começar, decidir: cadastro manual ou automático, e qual fonte de cotações (ver pendências).
