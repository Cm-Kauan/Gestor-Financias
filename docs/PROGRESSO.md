# Progresso do projeto

Última atualização: 2026-12-16  
Fase atual: 3 — Entradas, saídas e despesas mensais (concluída nesta sessão)  
Estado: app web instalável com lançamentos, contas, recorrências e cópia de segurança, sobre dados fictícios.

## Concluído

### Sessão 2 (2026-12-16) — Fase 3

- **Contas editáveis** em Configurações: criar, renomear, mudar tipo, **saldo inicial** (aceita negativo) e arquivar/reativar. Conta arquivada some dos formulários, mas o histórico e o saldo continuam; é preciso manter ao menos uma ativa.
- **Recorrências** (D-005): "Repetir todo mês" no novo lançamento; bloco **A confirmar** por mês com Confirmar / Ajustar / Pular; aviso na Visão geral para pendências de meses anteriores; gestão em "Recorrentes" (valor, dia, pausar, encerrar, excluir).
- **Restaurar cópia** (RF-12): lê o JSON exportado, valida tudo (formato, valores, datas, contas e categorias referenciadas, ids repetidos), mostra prévia e substitui só após confirmação em dois cliques (D-006).
- **Esquema v2** com migração automática da v1 (dados já salvos continuam funcionando).
- **Testar no celular:** comando `npm run dev:celular` (README).

### Sessão 1 (2026-12-16) — Fases 2 e 3 (início)

- Plataforma decidida: web app instalável (D-001). Domínio em centavos, totais do mês, saldo por conta.
- Visão geral, Entradas e saídas (criar/editar/excluir com desfazer, filtros), Configurações (categorias, exportar, remover exemplos, apagar tudo).
- Navegação com todas as áreas; tokens de cor azul/cinza queimado com contraste medido; PWA.

## Verificações executadas e resultado (sessão 2)

- `npm test`: 62 testes passando (antes 35). Novos: valores com sinal, saldo inicial, datas de recorrência em meses curtos/bissexto, pendências (início, fim, pausa, pulo, confirmação, limite de meses), migração v1→v2, restauração (ida e volta sem perda, cópia v1, arquivos inválidos e inconsistentes).
- `npm run typecheck` e `npm run build`: sem erros.
- Teste manual no navegador (Chrome, 1280px e 390px): recorrência criada em outubro gerou 2 pendências (nov e dez) e o aviso na Visão geral; "Revisar" levou ao mês certo; Confirmar somou nas saídas; Ajustar gravou R$ 109,90 em dezembro sem mudar a recorrência (R$ 99,90); janeiro mostrou "Previsto"; Pular removeu o aluguel de janeiro. Saldo inicial inválido mostrou erro e o válido (−1.250,50) foi salvo em centavos; conta criada e arquivada; arquivo de outro app recusado; cópia válida mostrou prévia e, após dois cliques, restaurou (desfez uma renomeação feita depois). Sem rolagem horizontal no celular; console sem erros.
- **Não verificado:** abrir pelo iPhone de verdade (`npm run dev:celular`), instalação na tela de início e uso offline.

## Decisões pendentes do usuário

- Repositório: tornar privado (instruções passadas na conversa). Com repositório privado, GitHub Pages só funciona em plano pago; alternativas gratuitas para publicar: Netlify, Vercel ou Cloudflare Pages (precisam de conta).
- Lista final de categorias e contas (hoje são sugestões editáveis).
- Pendências anteriores continuam: significado de "Claude Duet", retenção de imagens, fontes de câmbio/cotações, investimentos manuais ou por corretora, notificações externas.

## Pendências técnicas

- Arquivar categorias sem perder histórico.
- Testes de interface automatizados (hoje: domínio e dados; interface testada manualmente).
- Avaliar IndexedDB antes da Fase 7 (imagens não cabem bem no `localStorage`).
- Lembrete periódico para exportar a cópia (dados só existem no aparelho).

## Riscos conhecidos

- Dados ficam só no navegador: limpar dados do navegador ou trocar de aparelho apaga tudo. Mitigação: exportar e restaurar cópia.
- No celular via Wi-Fi (`http://`), o navegador não trata a página como "segura": o app funciona, mas instalar na tela de início e o modo offline só funcionam quando publicado com `https`.
- Cada endereço (localhost, IP da rede, site publicado) tem seus próprios dados no navegador: o que foi lançado num não aparece no outro. Use exportar/restaurar para levar os dados.
- Integração externa continua desativada até definir dados, consentimento e retenção.

## Próximo incremento

Fase 4 — Cartões: cadastro de cartão (fechamento, vencimento, limite), compras e parcelas na fatura correta, fatura atual e próxima, e pagamento da fatura sem contar a compra duas vezes.
