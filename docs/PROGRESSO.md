# Progresso do projeto

Última atualização: 2026-12-16  
Fase atual: 2 e 3 — Base do app + Entradas e saídas (primeiro incremento entregue)  
Estado: app web instalável navegável, com lançamentos funcionando sobre dados fictícios.

## Concluído nesta sessão

- **Decidida a plataforma:** web app instalável (PWA) em React + TypeScript + Vite, em vez de SwiftUI (ver D-001 em `docs/DECISOES.md`).
- **Domínio** (`src/domain`): dinheiro em centavos inteiros com leitura do formato brasileiro (`1.234,56`), datas locais com ano bissexto, totais do mês por categoria, saldo por conta e validação de lançamentos.
- **Persistência** (`src/data`): `localStorage` com `schemaVersion` e estrutura de migrações; se a leitura falhar, o app abre vazio **sem sobrescrever** o que estava salvo.
- **Navegação** com todas as áreas do plano: Visão geral, Entradas e saídas, Cartões, Investimentos, Imagens, Relatórios, Gráficos e Configurações. As áreas ainda não feitas mostram o que está planejado.
- **Visão geral:** entradas, saídas, resultado do mês, saldo nas contas, saídas por categoria (barras com valor e %), saldo por conta e últimos lançamentos.
- **Entradas e saídas:** criar, editar e excluir (com "Desfazer"); tipos saída/entrada/transferência; filtros por tipo, categoria e busca; navegação por mês; totais que respeitam os filtros.
- **Configurações:** criar e renomear categorias; exportar cópia em JSON (RF-12); remover dados de exemplo; apagar tudo (confirmação em dois cliques).
- **Design:** tokens de cor azul e cinza queimado; foco visível, rótulos e sinais em texto (+/−), sem depender só da cor; layout para celular e computador.
- **PWA:** manifesto, ícone e service worker (abre offline após a primeira visita, só na versão de produção).

## Verificações executadas e resultado

- `npm test`: 35 testes passando (dinheiro, datas, totais, transferências, reconciliação por categoria).
- `npm run typecheck` e `npm run build`: sem erros.
- Contraste medido (WCAG): todos os textos ≥ 5,4:1; borda dos campos ajustada de 2,1:1 para 3,5:1.
- Teste manual no navegador (Chrome, 1280px e 390px): validação do formulário e foco no primeiro erro; lançamento de R$ 1.234,56 salvo como 123456 centavos e somado corretamente; excluir + desfazer; dados mantidos após recarregar; criar categoria; remover exemplos mantendo o lançamento manual; sem rolagem horizontal no celular; console sem erros.
- **Não verificado:** instalação real no iPhone/Safari e funcionamento offline do service worker.

## Em andamento

- Nada pela metade. Próximo incremento ainda não iniciado.

## Decisões pendentes do usuário

- Onde publicar o app para abrir no iPhone (ex.: GitHub Pages, que é gratuito e serve este repositório). Até lá, roda localmente com `npm run dev`.
- Lista final de categorias e contas (hoje são sugestões editáveis; contas ainda não são editáveis pela interface).
- Regras de recorrência (ex.: aluguel e assinaturas mensais automáticos como rascunho).
- Pendências anteriores continuam: significado de "Claude Duet", retenção de imagens, fontes de câmbio/cotações, investimentos manuais ou por corretora, notificações externas.

## Pendências técnicas

- Gerenciar contas pela interface (criar, renomear, arquivar) e saldo inicial por conta.
- Recorrências (Fase 3).
- Importar o JSON exportado (restauração do backup).
- Arquivar categorias sem perder histórico.
- Avaliar IndexedDB antes da Fase 7 (imagens não cabem bem no `localStorage`).
- Testes de interface (hoje só o domínio tem testes automatizados).

## Riscos conhecidos

- Dados ficam só no navegador: limpar dados do navegador ou trocar de aparelho apaga tudo. Mitigação atual: exportar JSON. Falta importar.
- Integração externa pode expor informação financeira; continua desativada até definir dados, consentimento e retenção.
- Importações futuras podem duplicar movimentos; projetar idempotência e revisão.
- Aprendizado automático pode categorizar incorretamente; mudanças devem ser sugeridas e reversíveis.

## Próximo incremento

Completar a Fase 3: contas editáveis com saldo inicial, importação do backup JSON e recorrências. Depois, Fase 4 (Cartões: fechamento, vencimento, faturas e parcelas).
