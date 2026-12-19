# Registro de decisões

Cada decisão de arquitetura, dados, integração ou automação fica registrada aqui com data e motivo.

## D-001 — Plataforma: web app instalável (PWA) em vez de SwiftUI nativo

- **Data:** 2026-12-16
- **Decisão:** construir a v1 como web app instalável (React + TypeScript + Vite), que no iPhone abre pelo Safari e pode ser adicionado à tela de início.
- **Motivo:** o desenvolvimento acontece em Windows; SwiftUI exige Xcode, que só roda em macOS, então não seria possível compilar nem verificar o app nativo. O PWA roda no iPhone e no computador e pode ser testado a cada incremento.
- **Consequências:** sem acesso a APIs exclusivas do iOS (widgets, Face ID nativo). Notificações push em PWA no iOS exigem o app instalado na tela de início (iOS 16.4+); avaliar na Fase 8. O domínio (`src/domain`) é TypeScript puro, sem dependência de React, e pode ser reaproveitado se houver migração para nativo (ex.: React Native) no futuro.
- **Substitui:** a recomendação de SwiftUI em `docs/PROMPT_CLAUDE.md` e `docs/PLANO_DESENVOLVIMENTO.md` (Fase 0).

## D-002 — Armazenamento local no navegador

- **Data:** 2026-12-16
- **Decisão:** dados ficam no `localStorage` do navegador, num envelope com `schemaVersion` e migrações sequenciais (`src/data/storage.ts`). Nenhum dado sai do aparelho.
- **Motivo:** privacidade por padrão (RNF-01), funciona offline, zero infraestrutura. A interface `FinanceStore` permite trocar por IndexedDB ou um servidor sem mexer no domínio.
- **Limites conhecidos:** ~5 MB por site; limpar dados do navegador apaga tudo — por isso a exportação JSON (RF-12) já existe. Rever (provavelmente IndexedDB) antes das imagens da Fase 7.

## D-003 — Dinheiro em centavos inteiros

- **Data:** 2026-12-16
- **Decisão:** todo valor é guardado como inteiro em centavos (`amountMinor`), sempre positivo; o sinal vem do tipo (receita/despesa/transferência). A conversão do texto digitado é feita por manipulação de string, sem ponto flutuante (`src/domain/money.ts`).
- **Motivo:** RNF-03 (integridade); evita erros como 0,1 + 0,2 ≠ 0,3.

## D-004 — Transferências não são receita nem despesa

- **Data:** 2026-12-16
- **Decisão:** transferências entre contas próprias movem saldo entre contas, mas não entram em entradas/saídas nem nos gráficos de categoria. Lançamentos `em_revisao` ficam fora dos totais.
- **Motivo:** regra de domínio em `docs/ENGENHARIA_SOFTWARE.md` §2 ("transferências entre contas não devem inflar receitas/despesas"). Coberto por testes em `src/domain/ledger.test.ts`.

## D-005 — Recorrências sugerem, você confirma

- **Data:** 2026-12-16
- **Decisão:** lançamentos marcados como "Repetir todo mês" viram uma recorrência. A cada mês ela aparece em **A confirmar**, com três ações: Confirmar (como está), Ajustar (muda só este mês) ou Pular. Nada é lançado automaticamente e itens a confirmar não entram nos totais.
- **Motivo:** princípio de automação do projeto — o sistema sugere, a pessoa confirma. Valores de contas fixas variam (luz, água), e lançamento automático errado distorce os totais em silêncio.
- **Detalhes:** dia 29–31 vira o último dia em meses mais curtos; o vínculo é `recurrenceId` + `recurrenceMonth` no lançamento; meses pulados ficam em `skippedMonths`. Pendências atrasadas aparecem na Visão geral (até 12 meses para trás). Excluir uma recorrência mantém os lançamentos já confirmados.

## D-006 — Esquema v2 e restauração que substitui tudo

- **Data:** 2026-12-16
- **Decisão:** esquema de dados v2 (saldo inicial por conta e lista de recorrências), com migração automática da v1. Restaurar uma cópia **substitui** todos os dados, depois de validar o arquivo inteiro e mostrar uma prévia com contagens; não existe mesclagem.
- **Motivo:** mesclar cópias exige resolver conflitos e duplicatas (assunto da Fase 7, importação). Substituir é previsível. Um arquivo inconsistente é recusado por inteiro, para nunca importar pela metade.

## D-007 — Regras do cartão de crédito

- **Data:** 2026-12-16
- **Fatura:** identificada pelo mês em que **fecha**. Compra **antes** do dia de fechamento entra na fatura do mês; **no dia do fechamento ou depois**, na seguinte ("melhor dia de compra"). Dia 29–31 vira o último dia em meses curtos. Vencimento depois do fechamento = mesmo mês; antes ou igual = mês seguinte.
- **Despesa:** a **compra** é a despesa, contada na data da compra. Em compra parcelada, cada parcela conta no mês da compra + N meses (competência por parcela) e cai na fatura seguinte à anterior. Divisão em centavos; a sobra fica na 1ª parcela, e a soma é sempre o valor total.
- **Pagamento da fatura:** transferência da conta para o cartão (`toCardId` + `statementMonth`). Tira o dinheiro da conta, mas **não é despesa** — nunca conta a compra duas vezes. Pagamento parcial é permitido; pagar mais do que falta é recusado.
- **Conta bancária:** compra no cartão não mexe em saldo de conta; só o pagamento mexe.
- **Limite:** informado pelo usuário. Usado = todas as compras (inclusive parcelas futuras) − todos os pagamentos.
- **Edição:** uma compra parcelada é editada e excluída como um todo (todas as parcelas, com desfazer). Mudar o dia de fechamento de um cartão não move compras antigas: cada parcela guarda a fatura em que caiu.
- **Esquema:** v3 (lista `cards`); migração automática da v2.
- **Fora do escopo por enquanto:** estorno/crédito na fatura, anuidade e juros/rotativo, compras em outra moeda (IOF), cartões adicionais.

## D-008 — Estorno, anuidade e compra internacional

- **Data:** 2026-12-19
- **Pedido:** completar os três itens que a D-007 deixou fora do escopo.
- **Estorno/crédito:** é uma despesa negativa (`refund`), não uma receita. Diminui a fatura em que cai, o limite usado e o gasto da categoria no mês do estorno. Em compra parcelada, o app sugere estornar o valor inteiro; se o banco estornar por parcela, ajuste o valor.
- **Crédito que sobra:** passa para as próximas faturas até acabar. Dívida nunca é transportada: cada fatura continua devendo o que é dela.
- **Anuidade:** valor, mês e parcelas ficam no cartão. No mês aparece um aviso para conferir e lançar ou pular (mesmo princípio da D-005); some depois de 3 meses. Nada é lançado sozinho.
- **Compra internacional:** guarda moeda, valor original, cotação e IOF, e calcula o valor em reais. O valor final continua editável, porque o banco usa cotação própria. A cotação sugerida é a PTAX de venda; o IOF começa em 3,5% (Decreto 12.499/2025) e pode ser mudado.
- **Fora do escopo:** juros/rotativo, cartões adicionais, moedas sem PTAX ou sem centavos (iene).

## D-009 — Cotações automáticas e o que sai do aparelho

- **Data:** 2026-12-19
- **Decisão do usuário:** atualização automática para tudo. Substitui, só para cotações, o "nenhum dado sai do aparelho" da D-002.
- **Fontes:** Banco Central para CDI (série SGS 12) e câmbio (PTAX), sem cadastro; brapi.dev (API v2) para ações, ETFs, BDRs e FIIs, com chave gratuita do próprio usuário.
- **O que é enviado:** código do ativo, moeda ou período. Nunca quantidades, valores, contas ou nomes. A brapi fica sabendo quais ativos são consultados e, como todo site, o endereço IP.
- **Chave:** fica no armazenamento do navegador, fora dos dados do app; não entra na cópia exportada nem no repositório, vai no cabeçalho (não na URL) e some em "Apagar todos os dados".
- **Quando:** ao abrir Investimentos ou mudar a carteira, no máximo uma vez a cada 30 minutos por cotação (intervalo do plano gratuito), ou no botão Atualizar. Pode ser desligado em Configurações.
- **Falha:** mantém o último valor com a data dele e diz o que falhou. Cotação com mais de 5 dias aparece como desatualizada.

## D-010 — Regras de investimentos

- **Data:** 2026-12-19
- **Movimentações são a fonte:** posição, custo e resultado são sempre calculados a partir delas. Quantidades, preços e taxas são inteiros com 6 casas.
- **Ações, FIIs e moeda:** custo médio, com taxas no custo. Venda acima do que havia na data é recusada. Desdobramento, grupamento e bonificação informam a nova quantidade total e não mudam o custo.
- **CDI:** cada taxa diária publicada multiplica o saldo por (1 + taxa × % do CDI). É estimativa bruta, sem IR/IOF. Informar o saldo do banco substitui a estimativa a partir daquela data.
- **Contas:** aporte e resgate são transferências (não são gasto nem receita); provento é receita. Esses lançamentos são derivados das movimentações e não são salvos, então não podem divergir. "Nenhuma conta" serve para o que já existia antes do app.
- **Total:** sem cotação, conta pelo valor aplicado, com aviso; soma de datas diferentes aparece como aproximada.
- **Esquema:** v4 (`investments`, `investmentMoves`, `market`); migração automática da v3.
- **Fora do escopo:** imposto de renda, ativos no exterior, Tesouro IPCA+/prefixado calculado (use "Outro" e informe o saldo), importação da corretora.

## D-011 — Relatórios e gráficos

- **Data:** 2026-12-19
- **Períodos:** do calendário (1º trimestre = janeiro a março), não "últimos 90 dias". Os gráficos usam os últimos 6, 12 ou 24 meses, terminando no atual.
- **Totais:** usam a mesma conta da Visão geral e só lançamentos confirmados. Cada relatório lista exatamente os lançamentos que somou. Parcelas com data futura entram no mês delas, com aviso.
- **Filtro por conta ou cartão:** compra no cartão pertence ao cartão, não à conta que paga a fatura.
- **Patrimônio:** saldo das contas + valor **aplicado** em investimentos − tudo que se deve no cartão, com parcelas futuras desde o dia da compra. Assim, investir ou pagar fatura não muda o patrimônio.
- **Por que valor aplicado:** o app guarda só a última cotação. Usar o preço de hoje em meses passados mostraria uma história falsa. O valor atual aparece à parte, em texto.
- **Forma:** um eixo por gráfico; categorias em painéis pequenos na mesma escala (no máximo 6; o resto vira "Demais", com todas na tabela). Azul = entradas, laranja = saídas; verde e vermelho ficam reservados para estados.
- **Planilha CSV:** separador ";" e vírgula decimal, para abrir direto no Excel em português. Textos que pareceriam fórmula são neutralizados. O arquivo contém dados financeiros e só é criado quando você baixa.
- **Fora do escopo:** histórico de preços, metas e orçamento, PDF.

## D-012 — Leitura de imagens

- **Data:** 2026-12-19
- **Decisão do usuário:** leitura pelo Claude, com chave de API própria; imagens guardadas por 30 dias.
- **O que sai do aparelho:** a imagem inteira, a data de hoje e os nomes das categorias, só ao tocar em "Ler com o Claude". Nunca saldos, contas, cartões ou lançamentos. Antes do envio a imagem é refeita em JPEG, o que remove dados escondidos como o local da foto.
- **Chave:** no armazenamento do navegador, fora dos dados do app, da cópia exportada e do repositório. O app não tem servidor, então a chave é usada direto do navegador: serve para uso pessoal, **não** para publicar o app com uma chave embutida. Use uma chave exclusiva com limite de gasto.
- **Modelo:** `claude-opus-5-5`, com resposta em formato fixo. Se o filtro de segurança recusar, a API tenta outro modelo. O custo mostrado é estimativa, com os preços de dez/2026.
- **O modelo só sugere:** a resposta é conferida campo a campo. Valor ou data fora do formato ficam vazios. Texto da imagem é dado, não instrução. Nada é lançado sem você confirmar no mesmo formulário e com as mesmas validações de um lançamento manual.
- **Duplicatas:** mesmo tipo e valor com até 3 dias de diferença (compra parcelada também pelo total). É aviso, não bloqueio. O mesmo arquivo não entra duas vezes.
- **Guarda:** IndexedDB deste navegador, fora da cópia exportada. O prazo começa no envio e recomeça no fim da revisão; a limpeza acontece quando o app é aberto. "Apagar todos os dados" também apaga imagens e chave.
- **Fora do escopo:** PDF, recorte dentro do app, registrar pagamento de fatura ou investimento a partir da imagem, aprender com correções (Fase 8).
