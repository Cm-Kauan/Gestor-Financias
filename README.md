# Controle Financeiro Pessoal

Aplicativo pessoal para acompanhar gastos, cartões de crédito, investimentos e alertas, com análise automatizada assistida por Claude.

É um **web app instalável** (PWA): roda no navegador do computador e no iPhone (Safari → Compartilhar → *Adicionar à Tela de Início*). Os dados ficam **somente no aparelho**; nada é enviado a servidores.

## Como rodar

Requisitos: [Node.js](https://nodejs.org) 20 ou mais novo.

```bash
npm install        # uma vez
npm run dev        # abre em http://localhost:5173
```

Outros comandos:

| Comando | O que faz |
|---|---|
| `npm test` | Roda os testes do domínio (dinheiro, datas, totais do mês) |
| `npm run typecheck` | Verifica os tipos TypeScript |
| `npm run build` | Gera a versão de produção em `dist/` |
| `npm run preview` | Serve a versão de produção localmente |

Na primeira abertura o app carrega **dados fictícios** de exemplo. Remova em *Configurações → Remover dados de exemplo*.

## Estrutura

```text
src/
  domain/      Regras puras, sem React: dinheiro (centavos), datas, totais, validação. Com testes.
  data/        Persistência (localStorage com versão de esquema), dados de exemplo, estado do app.
  ui/
    components/  Peças reutilizáveis (formulário, barras por categoria, seletor de mês, avisos).
    pages/       Uma tela por área do menu.
  styles.css   Tokens de cor/espaçamento (azul + cinza queimado) e estilos.
public/        Manifesto do PWA, ícone e service worker (abre offline).
docs/          Planejamento, requisitos, decisões e progresso.
```

## Estado atual

Fases 2 e 3 do plano: app navegável com todas as áreas e **Entradas e saídas** funcionando (lançamentos, categorias, transferências, despesas do mês por categoria, saldo por conta, exportação). Cartões, investimentos, imagens, relatórios e gráficos aparecem no menu como "em breve". Detalhes em [docs/PROGRESSO.md](docs/PROGRESSO.md).

## Documentos do projeto

- [Prompt mestre para Claude](docs/PROMPT_CLAUDE.md): contexto e instruções para planejar e implementar o produto.
- [Plano de desenvolvimento](docs/PLANO_DESENVOLVIMENTO.md): fases, responsabilidades e rotina de acompanhamento.
- [Engenharia de software](docs/ENGENHARIA_SOFTWARE.md): requisitos, arquitetura, dados, segurança, UX e critérios práticos.
- [Decisões](docs/DECISOES.md): o que foi decidido, quando e por quê.
- [Registro de progresso](docs/PROGRESSO.md): estado do projeto a cada sessão.

Não registrar credenciais, tokens ou dados financeiros reais neste repositório.

## Princípio de automação

O sistema pode importar, categorizar, detectar padrões e sugerir ajustes. Alterações em regras, movimentações, investimentos, pagamentos e notificações externas devem exigir confirmação explícita até que exista uma política de autorização segura, auditável e configurável.
