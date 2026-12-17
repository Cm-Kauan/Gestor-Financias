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
