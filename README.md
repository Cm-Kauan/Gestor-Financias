# Controle Financeiro Pessoal

Aplicativo pessoal para acompanhar gastos, cartões de crédito, investimentos e alertas, com análise automatizada assistida por Claude.

É um **web app instalável** (PWA): roda no navegador do computador e no iPhone (Safari → Compartilhar → *Adicionar à Tela de Início*). Os dados ficam **somente no aparelho**. A única consulta à internet é a de cotações, que envia só o código do ativo, a moeda ou o período, nunca seus valores.

## Como rodar

Requisitos: [Node.js](https://nodejs.org) 20 ou mais novo.

```bash
npm install        # uma vez
npm run dev        # abre em http://localhost:5173
```

Outros comandos:

| Comando | O que faz |
|---|---|
| `npm run dev:celular` | Igual ao `dev`, mas acessível pelo celular na mesma rede (veja abaixo) |
| `npm test` | Roda os testes do domínio (dinheiro, datas, totais do mês) |
| `npm run typecheck` | Verifica os tipos TypeScript |
| `npm run build` | Gera a versão de produção em `dist/` |
| `npm run preview` | Serve a versão de produção localmente |

### Testar no celular (iPhone ou Android)

O computador e o celular precisam estar **na mesma rede Wi-Fi**.

1. No computador: `npm run dev:celular`
2. O terminal mostra uma linha `Network: http://192.168.x.x:5173/`. Abra esse endereço no Safari do celular.
3. Se o Windows perguntar sobre o firewall para o Node.js, permita **somente em redes privadas**.

Assim você vê no aparelho de verdade cada mudança na hora. Limitações: pelo Wi-Fi o endereço é `http`, então "Adicionar à Tela de Início" como app e o modo offline só funcionam quando o app for publicado com `https`. Os dados do celular ficam separados dos do computador (use exportar/restaurar cópia para levar de um para o outro).

### Testar no Mac (Simulador de iPhone)

No Mac dá para usar o **Simulador de iPhone** que vem com o Xcode: ele simula um iPhone na tela, com o Safari do iOS. É muito próximo do aparelho, mas não idêntico (toque, desempenho); confira no iPhone real antes de dar como certo.

1. Instale o **Xcode** pela App Store (é grande, vários GB) e abra uma vez para concluir a instalação.
2. Abra o Simulador: Xcode → menu *Xcode* → *Open Developer Tool* → *Simulator*. Em *File → Open Simulator*, escolha um iPhone.
3. Escolha **uma** forma de abrir o app:
   - **Rodando no Windows:** `npm run dev:celular` no PC; no Safari do Simulador, abra o endereço `Network` (ex.: `http://192.168.15.63:5173`). Mac e PC precisam estar na mesma rede.
   - **Rodando no próprio Mac:** instale o Node.js 20+ ([nodejs.org](https://nodejs.org)), clone o repositório (se ele estiver privado, o Mac vai pedir login no GitHub), rode `npm install` e `npm run dev`; no Safari do Simulador, abra `http://localhost:5173`.
4. Para testar **instalar na tela de início e o modo offline**, rode no Mac `npm run build` e `npm run preview`, abra `http://localhost:4173` no Safari do Simulador e use *Compartilhar → Adicionar à Tela de Início*. Funciona porque `localhost` conta como endereço seguro.

No Safari do próprio Mac também dá para ver em tamanho de iPhone: *Safari → Ajustes → Avançado → Mostrar recursos para desenvolvedores*, depois *Desenvolvedor → Entrar no Modo de Design Responsivo*.

Para simular só o tamanho da tela no computador: no Chrome, `F12` → ícone de celular (`Ctrl+Shift+M`) → escolha um iPhone.

Na primeira abertura o app carrega **dados fictícios** de exemplo. Remova em *Configurações → Remover dados de exemplo*.

## Cotações

CDI e câmbio vêm do Banco Central, sem cadastro. Para ações e FIIs, crie uma chave gratuita em [brapi.dev](https://brapi.dev/dashboard) e cole em *Configurações → Cotações*. Ela fica só no navegador e não vai na cópia exportada: **nunca** coloque a chave neste repositório. Em outro aparelho, é preciso colar de novo.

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

Fases 2 a 7 concluídas: **Entradas e saídas** com lançamentos, categorias, transferências e **recorrências** (sempre com confirmação); **contas** com saldo inicial; **cartões de crédito** com faturas, parcelas, limite e pagamento (a compra é a despesa; o pagamento não conta de novo); **estornos, anuidade e compras internacionais**; **investimentos** (ações, FIIs, CDI e moedas) com cotação automática, fonte e data; despesas do mês por categoria; **relatórios** por mês, trimestre, semestre e ano, com filtros e planilha; **gráficos** com tabela equivalente; **leitura de imagens** pelo Claude, com a sua chave e revisão obrigatória; **exportar e restaurar** cópia dos dados. Detalhes em [docs/PROGRESSO.md](docs/PROGRESSO.md).

## Documentos do projeto

- [Prompt mestre para Claude](docs/PROMPT_CLAUDE.md): contexto e instruções para planejar e implementar o produto.
- [Plano de desenvolvimento](docs/PLANO_DESENVOLVIMENTO.md): fases, responsabilidades e rotina de acompanhamento.
- [Engenharia de software](docs/ENGENHARIA_SOFTWARE.md): requisitos, arquitetura, dados, segurança, UX e critérios práticos.
- [Decisões](docs/DECISOES.md): o que foi decidido, quando e por quê.
- [Registro de progresso](docs/PROGRESSO.md): estado do projeto a cada sessão.

Não registrar credenciais, tokens ou dados financeiros reais neste repositório.

## Princípio de automação

O sistema pode importar, categorizar, detectar padrões e sugerir ajustes. Alterações em regras, movimentações, investimentos, pagamentos e notificações externas devem exigir confirmação explícita até que exista uma política de autorização segura, auditável e configurável.
