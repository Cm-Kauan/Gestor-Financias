# Progresso do projeto

Última atualização: 2026-12-19
Fase atual: 7 — Imagens (concluída nesta sessão; falta testar com uma chave real)
Estado: app web instalável com lançamentos, contas, recorrências, cartões (com estorno, anuidade e compra internacional), investimentos com cotação automática, relatórios, gráficos e leitura de imagens.

## ▶ Para retomar

1. Abrir a pasta `Documents\projects\controle_financia` e rodar `npm install` (só se mudou de computador) e `npm run dev`.
2. Criar a chave gratuita em https://brapi.dev/dashboard e colar em **Configurações → Cotações**. Sem ela, só PETR4, VALE3, ITUB4 e MGLU3 atualizam; as demais aceitam "Informar preço".
3. Para ler imagens: criar uma chave em https://platform.claude.com/settings/keys (só para este app, com limite de gasto baixo) e colar em **Configurações → Leitura de imagens**. Depois, testar com alguns prints e conferir valores e datas.
   Próxima etapa: **Fase 8 — Sugestões, alertas e automação**. Antes de começar, decidir que alertas você quer e se haverá notificação fora do app.
4. Pendência sua fora do código: deixar o repositório **privado** no GitHub (Settings → Danger Zone → Change visibility).

## Concluído

### Sessão 6 (2026-12-19) — Fase 7: Imagens

- **Área Imagens:** adicionar prints, fotos, notas, extratos e faturas (arquivo, câmera ou colar). O Claude sugere os lançamentos; você revisa cada um no formulário, com o trecho lido e os campos duvidosos ao lado, e só então confirma. Também dá para lançar à mão olhando a imagem, sem chave.
- **Proteções:** aviso de possível duplicata, campo não lido fica vazio (nunca é completado), moeda estrangeira não entra como real, pagamento de fatura vai para a área Cartões.
- **Rastro:** o lançamento mostra "De imagem". Se for excluído, a sugestão volta para revisão.
- **Guarda:** 30 dias no aparelho, contados do fim da revisão; excluir a qualquer momento.
- Regras em D-012. O esquema de dados continua v4 (só um campo opcional novo).

### Sessão 5 (2026-12-19) — Fase 6: Relatórios e gráficos

- **Relatórios:** mês, trimestre, semestre e ano do calendário, com filtros por categoria e por conta ou cartão, comparação com o período anterior, tabela mês a mês, categorias e a lista dos lançamentos que formam os totais. Baixa planilha CSV.
- **Gráficos** (6, 12 ou 24 meses): entradas e saídas, patrimônio, saídas por categoria, faturas de cada cartão e investimentos hoje. Leitura por mouse, toque e teclado; os valores também estão em tabela.
- Corrigido: em páginas curtas, o cabeçalho esticava no celular.
- Regras em D-011. O esquema de dados não mudou (v4).

### Sessão 4 (2026-12-19) — Cartões completos e Fase 5: Investimentos

- **Cartões:** estorno/crédito (com sobra passando para a próxima fatura), anuidade a confirmar todo ano, compra em outra moeda com cotação PTAX e IOF. Regras em D-008.
- **Investimentos:** ações/ETFs/BDRs, FIIs, renda fixa no CDI, moeda estrangeira e "outro"; compras, vendas, proventos, desdobramentos e saldo informado; custo médio, resultado, histórico com editar/excluir/desfazer. Regras em D-010.
- **Cotações automáticas:** Banco Central (CDI e câmbio) e brapi.dev (ações e FIIs), sempre com fonte e data. O que sai do aparelho está em D-009.
- **Visão geral:** bloco Investimentos e aportes do mês à parte. Aportes e proventos aparecem em Entradas e saídas.
- Esquema v4 com migração automática; a cópia de segurança valida os investimentos.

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

## Verificações executadas e resultado (sessão 6)

- `npm test`: 175 testes passando (antes 141). `npm run typecheck` e `npm run build`: sem erros.
- Teste manual no Chrome com um extrato fictício e respostas **simuladas** da API: revisar, confirmar, descartar, desfazer, cancelar leitura, duplicata, valor em dólar, campos não lidos, arquivo repetido ou inválido, recarregar a página, prazo vencido, apagar tudo. Nada foi lançado antes da confirmação. Sem rolagem horizontal em 390px.
- A API real respondeu direto ao navegador e recusou uma chave inválida, que não foi salva.
- **Não verificado na leitura de imagens:** nenhuma leitura real foi feita, por falta de chave. A qualidade da leitura e o custo por imagem ainda precisam ser medidos com prints seus.
- **Não verificado:** cotação com uma chave real da brapi (só sem chave, com PETR4, e o erro de chave ausente); Simulador de iPhone/iPhone real e instalação na tela de início.

## Decisões pendentes do usuário

- Publicação do app (para publicar: Netlify, Vercel ou Cloudflare Pages).
- Pendências anteriores: significado de "Claude Duet", notificações externas (Fase 8).

## Pendências técnicas

- Arquivar categorias sem perder histórico.
- Testes de interface automatizados (hoje: domínio e dados; interface testada manualmente).
- Lembrete periódico para exportar a cópia.

## Riscos conhecidos

- Dados ficam só no navegador; cada endereço (localhost, IP da rede, site publicado, Simulador) tem seus próprios dados. Use exportar/restaurar.
- Valores de fatura dependem do que foi lançado aqui; divergências com o banco precisam ser conferidas manualmente.
- A brapi é um serviço de terceiros: preço, limite ou regras do plano gratuito podem mudar. "Informar preço" continua funcionando sem ela.
- O valor da renda fixa é estimativa bruta; confira com o banco e use "Informar saldo atual".

## Próximo incremento

Fase 8 — Sugestões, alertas e automação: avisos explicáveis (com os dados que os justificam) e categorias que aprendem com as suas correções, sempre com sua aprovação.
