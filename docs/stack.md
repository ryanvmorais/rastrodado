# A stack, e o porquê

Cada tecnologia que sustenta o Rastrodado: o que faz, por que foi escolhida no lugar da alternativa e os poucos conceitos que valem estudar primeiro.

Este mapa cobre o que existe hoje no repositório: a página, a linha de comando, o motor que as duas usam (a leitura de CSV e de XLSX e o reconhecimento de dados pessoais nas colunas), as ferramentas de desenvolvimento e o que põe a página no ar. O grafo completo de versões está no `pnpm-lock.yaml`, e o raciocínio de cada decisão, nos ADRs das [specs](../specs/).

O projeto é JavaScript sem build, mais ferramentas que rodam só na máquina de quem desenvolve e no CI:

```text
public/index.html + public/js/pagina/  ──►  a tela, no navegador
        │ manda os arquivos a um worker (criado de um `blob:`, para seguir a CSP)
        ▼
public/js/motor/ (módulos ES)  ──►  o navegador e o Node carregam como está
public/js/textos/ (as frases do resultado)  ──►  idem, e a tela e o comando as usam
        ▲
        │ importa os dois
cli/ (só o Node)  ──►  lê do disco, ou dos commits pelo Git, e escreve em texto ou em JSON
        ▲
        │ os mesmos módulos
test/*.test.js (node:test)  ──►  leem também o índice do Git (as guardas de conteúdo)
        ▲
        │ junto com
Prettier · ESLint (com as guardas) · tsc (JSDoc)
        │
        ▼
pre-commit · job `qualidade` do CI · hooks do Claude Code (Prettier, ESLint e tsc)

test/navegadores/ (node:test + Playwright)  ──►  o motor e a página no Chromium, no Firefox e no WebKit
        │
        ▼
job `navegadores` do CI

test/cli/ e test/pacote/ (node:test)  ──►  job `cli` do CI: Linux, Windows e macOS

CI verde na `main`  ──►  `deploy.yml`: publica `public/` na Cloudflare, confere o que está no ar e mede
```

---

## Linguagem e módulos

### JavaScript (ES2022, módulos nativos)

O código do projeto. Os módulos ES (`import`/`export`) de `public/js/` são carregados como estão, sem empacotador. O `"type": "module"` do `package.json` faz o Node ler os mesmos arquivos do mesmo jeito.

**Por que este:** o arquivo do repositório é o que se executa, e qualquer pessoa pode conferir nele que nada sai do computador. E o motor é um só para o navegador e para o Node: dois motores dariam duas respostas para a mesma planilha. Alternativas descartadas: Vite ou outro empacotador, e TypeScript compilado. Trade-off: sem minificação, e cada módulo é uma requisição.

**Estudar:** `import`/`export`, `<script type="module">`, imports relativos com a extensão `.js`.

**Docs:** [MDN: módulos JavaScript](https://developer.mozilla.org/pt-BR/docs/Web/JavaScript/Guide/Modules).

### O que o navegador e o Node já trazem para ler arquivos

O leitor de planilhas usa só recursos da plataforma. O `Blob` entrega o arquivo em pedaços, sem carregá-lo inteiro. O `TextDecoder` transforma os bytes em texto, em UTF-8, UTF-16 ou Windows-1252. O `DecompressionStream` descompacta as partes do XLSX, que é um ZIP com arquivos XML. A divisão do CSV, o diretório do ZIP e a leitura do XML são código do repositório.

**Por que este:** nada de fora chega à página, e as linhas saem em lotes, sem ficarem todas na memória. Na medição do ADR-2 da [spec 002](../specs/002-leitor-de-planilhas/design.md), nenhuma das bibliotecas comparadas leu 1 milhão de linhas dentro de 1 GB. Alternativa descartada: uma biblioteca de CSV ou de XLSX copiada para `public/`, que não receberia correção pelo Dependabot. Trade-off: as variações do formato são nossas para tratar e testar.

**Estudar:** `ReadableStream` e geradores assíncronos (`for await`), `Blob.slice`, `TextDecoder` com `stream: true` e `fatal: true`, o diretório central de um ZIP, CRC-32.

**Docs:** [MDN: DecompressionStream (em inglês)](https://developer.mozilla.org/en-US/docs/Web/API/DecompressionStream), [MDN: TextDecoder (em inglês)](https://developer.mozilla.org/en-US/docs/Web/API/TextDecoder).

### O que o navegador e o Node já trazem para contar valores diferentes

Para dizer de quantas pessoas são os dados, a análise precisa saber se já viu um CPF, um e-mail ou um telefone. Cada valor vira um número, guardado num `Float64Array` que funciona como tabela de dispersão. CPF, telefone e CNPJ só de algarismos cabem exatos; o e-mail e o CNPJ com letras viram um código de 53 bits. O `crypto.getRandomValues` sorteia o que muda de uma análise para a outra.

**Por que este:** no ADR-4 da [spec 003](../specs/003-reconhecimento-de-dados-pessoais/design.md), a tabela gasta menos de um terço da memória de um `Set` com os textos, e não guarda nenhum deles. O sorteio impede que um arquivo montado de propósito deixe a contagem lenta. Alternativa descartada: o `Set`. Trade-off: a tabela é código do repositório, e dois e-mails podem, muito raramente, ter o mesmo código.

**Estudar:** tabela de dispersão com endereçamento aberto, `Float64Array`, por que um número guarda inteiros exatos até 2^53, `Math.imul`.

**Docs:** [MDN: Float64Array (em inglês)](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Float64Array), [MDN: Crypto.getRandomValues (em inglês)](https://developer.mozilla.org/en-US/docs/Web/API/Crypto/getRandomValues).

### JSDoc com `// @ts-check` e TypeScript 7 como verificador

Os tipos vivem em comentários JSDoc (`@param {string}`, `@returns`, `@typedef`) dentro dos próprios `.js`. O `tsc --noEmit` lê os comentários e confere o código em modo `strict`; nada é compilado. O `tsconfig.json` confere contra o ES2022, para recusar os métodos que o Chrome 103, o mais antigo que o motor atende, não tem. Liga também o `noUncheckedIndexedAccess`, que obriga a tratar o `undefined` de um índice fora do limite, e o `types: ["node"]`, sem o qual o `tsc` não conhece o `node:test`.

**Por que este:** dá a verificação de tipos sem o passo de build. Alternativas descartadas: nenhuma verificação, e arquivos `.ts`, que o navegador não executa. Trade-off: JSDoc é mais verboso que a anotação em `.ts`.

**Estudar:** `@typedef` e `@param` com tipos de união, `strict`, `noUncheckedIndexedAccess`.

**Docs:** [TypeScript: referência do JSDoc (em inglês)](https://www.typescriptlang.org/docs/handbook/jsdoc-supported-types.html).

---

## A página

### HTML e CSS sem framework

O começo da página é HTML, que aparece antes dos scripts. A espera, o resultado e as mensagens são montados por funções que criam elementos com `createElement` e `textContent`. O CSS usa variáveis, camadas (`@layer`) e o `light-dark()`, que guarda na mesma linha a cor do tema claro e a do escuro.

**Por que este:** são poucas telas, e cada uma é montada de uma vez, a partir do resultado pronto. Alternativa descartada: um framework, que pediria build ou uma dependência em `public/`. Trade-off: o `light-dark()` leva os navegadores mínimos da página ao Chrome 123, ao Firefox 120 e ao Safari 17.5.

**Estudar:** `light-dark()` e `color-scheme`, `@layer`, `<bdi>`, regiões `role="status"`, `forced-colors`.

**Docs:** [MDN: light-dark() (em inglês)](https://developer.mozilla.org/en-US/docs/Web/CSS/color_value/light-dark), [MDN: regiões ARIA live (em inglês)](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Guides/Live_regions).

### Oat 1.1.0

Uma folha de estilo pequena, que dá aparência a botões, tabelas, listas que abrem e foco a partir das próprias tags do HTML. O `public/css/oat.css` é um recorte dela, sem alteração, com a licença MIT ao lado; o que a página muda fica no `site.css`.

**Por que este:** resolve o básico, com o foco visível e o alto contraste, em cerca de 4 KB compactados e sem JavaScript. Alternativas descartadas: todo o CSS à mão e uma biblioteca com build. Trade-off: é uma cópia, e uma versão nova é trazida à mão.

**Estudar:** estilo por tag em vez de classe, a ordem das camadas do CSS.

**Docs:** [Oat (em inglês)](https://oat.ink/).

### Literata e Source Sans 3

As fontes dos títulos e do texto, em WOFF2, servidas pela própria página, cada uma com a licença SIL OFL 1.1 ao lado.

**Por que estas:** a página não pode pedir nada a outro endereço, e um serviço de fontes saberia quem a abriu. Alternativa descartada: as fontes do sistema, que mudam as medidas de um aparelho para o outro. Trade-off: elas pesam no primeiro carregamento, e por isso são pedidas junto com a página (`preload`).

**Estudar:** fonte variável, `font-display`, `<link rel="preload">` com `crossorigin`.

**Docs:** [MDN: @font-face (em inglês)](https://developer.mozilla.org/en-US/docs/Web/CSS/@font-face).

### Web Worker e Content Security Policy

A planilha é lida num worker, fora da tela, que continua respondendo. A página cria dois ao abrir: um trabalha, e o outro assume se o primeiro falhar ou não parar depois de um cancelamento. A CSP, num `<meta>` da própria página, proíbe conexão, envio de formulário e recurso de outra origem. O cabeçalho HTTP a repete e acrescenta o `frame-ancestors`, que impede outro site de mostrar a página dentro dele e na `<meta>` não vale.

**Por que estes:** um worker carregado pelo endereço segue a CSP da resposta dele, e não a da página, e um envio feito lá dentro sairia. Criado de um `blob:`, ele segue a da página. A medição, nos três navegadores, está no ADR-1 da [spec 004](../specs/004-pagina/design.md). Alternativa descartada: a CSP só num cabeçalho HTTP, que uma cópia da página noutro servidor perderia. Trade-off: os módulos do motor são carregados duas vezes ao abrir.

**Estudar:** `postMessage`, `URL.createObjectURL`, `default-src` e `connect-src`, `frame-ancestors`, o que a CSP não barra (a ida a outro endereço).

**Docs:** [MDN: Web Workers (em inglês)](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers), [MDN: CSP](https://developer.mozilla.org/pt-BR/docs/Web/HTTP/Guides/CSP).

---

## A linha de comando

### Os módulos do Node, sem biblioteca

O comando usa só o que vem com o Node: o `util.parseArgs` separa os argumentos, o `node:fs` percorre as pastas e lê os arquivos, e o `node:path` cuida dos caminhos. Uma classe do repositório entrega cada arquivo ao motor com a parte do `Blob` que ele usa, e só o abre na vez dele. Os padrões do `--ignorar` também são código do repositório.

O `--historico` é a única opção que precisa de outro programa: o Git instalado, do 2.39 em diante, que o `cli/git.js` abre com o `child_process.spawn`. As perguntas usam só os comandos feitos para programas, como o `rev-list` e o `cat-file --batch`, e o ambiente do processo trava a rede e os programas que a configuração do repositório mandaria rodar.

**Por que estes:** sem dependências, quem instala o comando recebe só arquivos que pode ler aqui. O `fs.openAsBlob` do Node foi descartado porque custa alguns milissegundos por arquivo, e o `path.matchesGlob`, porque não casa com o que está em pasta oculta. A medida e o porquê estão nos ADR-3 e 4 da [spec 007](../specs/007-linha-de-comando/design.md). Trade-off: as mensagens, os padrões e a leitura são nossos para manter.

**Por que o Git instalado:** ler o formato interno de um repositório seria manter um segundo leitor inteiro, com o risco de deixar algo passar. Alternativa descartada: o `git log`, que obedece à configuração do repositório e pode esconder commits ou rodar um programa. O porquê está nos ADR-1 e 2 da [spec 008](../specs/008-historico-do-git/design.md). Trade-off: quem usa a opção precisa ter o Git.

**Estudar:** `util.parseArgs` com `tokens`, `process.exitCode` no lugar de `process.exit()`, a saída padrão e a de erro, o código de saída num script; `child_process.spawn` sem `shell`, os objetos do Git (commit, árvore e conteúdo) e o que é um clone raso ou parcial.

**Docs:** [Node.js: util.parseArgs (em inglês)](https://nodejs.org/api/util.html#utilparseargsconfig), [Node.js: process (em inglês)](https://nodejs.org/api/process.html), [Node.js: child_process (em inglês)](https://nodejs.org/api/child_process.html), [Pro Git: objetos do Git](https://git-scm.com/book/pt-br/v2/Git-Internals-Por-Dentro-do-Git-Objetos-do-Git).

### `pre-commit` (o framework)

O `.pre-commit-hooks.yaml` deixa outro repositório barrar o commit de uma planilha com dado pessoal: o [pre-commit](https://pre-commit.com/) instala o comando à parte e lhe entrega os arquivos do commit. O hook deste repositório não o usa.

**Por que este:** serve a projetos de qualquer linguagem, e quem o usa não precisa instalar o Rastrodado. Alternativa descartada: só documentar um hook escrito à mão. Trade-off: a primeira instalação leva alguns segundos e usa a rede.

**Estudar:** `language: node`, `files`, `require_serial`, `language_version`.

**Docs:** [pre-commit: criar hooks (em inglês)](https://pre-commit.com/#new-hooks).

---

## Ferramentas de desenvolvimento

### Node 26 e `node:test`

O Node roda as ferramentas e os testes. O executor nativo (`node --test`) não pede instalação. O `devEngines` do `package.json` avisa quem desenvolve com um Node anterior ao 26, a linha LTS mais recente, e o CI usa a mesma. O `engines` é o da linha de comando, que aceita também o 24: o job `cli` a testa nas duas versões.

**Por que este:** vem com o Node e roda os módulos ES sem configuração. Alternativas descartadas: Vitest e Jest, que trariam uma árvore grande de dependências. Trade-off: menos recursos de relatório e de mock.

**Estudar:** `describe`/`it`, `node:assert/strict`, tabelas de casos percorridas num laço, o `skip` com motivo.

**Docs:** [Node.js: test runner (em inglês)](https://nodejs.org/api/test.html).

### pnpm 12

O gerenciador de pacotes. A versão fica no campo `packageManager` do `package.json`, e o CI a lê de lá. A configuração mora no `pnpm-workspace.yaml`. Todas as dependências são de desenvolvimento.

**Por que este:** o `minimumReleaseAge` faz a instalação recusar versão publicada há menos de 7 dias, que pode estar quebrada ou comprometida, e o lockfile é estrito. Alternativa descartada: o npm, que já vem com o Node. Trade-off: uma ferramenta a mais para instalar.

**Estudar:** `pnpm install --frozen-lockfile` (o que o CI roda), `pnpm audit`, `minimumReleaseAge`, o script `pnpm:devPreinstall`.

**Docs:** [pnpm](https://pnpm.io/pt/).

### ESLint 10 e as guardas de privacidade

Encontra erro de lógica e guarda as promessas do projeto. Em `public/**`, regras do próprio ESLint recusam rede, armazenamento, console, HTML montado a partir de texto, código montado de texto e a ida a outro endereço. O `Worker` só é aceito no arquivo que o cria do jeito que segue a CSP. Em `public/js/motor/**` e em `public/js/textos/**`, recusam também o que só existe na tela ou no Node. Em `cli/**`, recusam a rede, o console, a gravação em disco e os módulos do Node fora de uma lista curta. A única regra própria, `eslint/importar-so-de.mjs`, resolve o caminho de cada `import` e recusa o que sai da pasta. O `test/guardas-lint.test.js` confere cada uma pela API do ESLint.

**Por que este:** as regras do núcleo falham no pre-commit, antes da revisão, sem acrescentar dependência. Alternativas descartadas: plugins de segurança e de imports de terceiros. Trade-off: o lint pega o uso direto, não o disfarçado (um nome montado a partir de texto).

**Estudar:** configuração flat, `no-restricted-globals` com `checkGlobalObject`, `no-restricted-properties`, como um bloco substitui as opções de outro, a escrita de uma regra (`create`, `context.report`).

**Docs:** [ESLint (em inglês)](https://eslint.org/docs/latest/).

### Prettier 3

Formata JavaScript, JSON, YAML e Markdown. O `pnpm format:check` falha se algum arquivo estiver fora do padrão, e o `pnpm format` corrige.

**Por que este:** encerra a discussão de estilo e deixa no diff do PR só a mudança de verdade. Alternativa descartada: regras de formatação no ESLint, que o próprio ESLint abandonou. Trade-off: quase nada é configurável.

**Estudar:** `.prettierrc.json`, `.prettierignore`, a diferença entre `--check` e `--write`.

**Docs:** [Prettier (em inglês)](https://prettier.io/docs/).

### Playwright

Abre o Chromium, o Firefox e o WebKit (o motor do Safari) e roda o motor e a página dentro de cada um. O `test/navegadores/leitor.navegador.js` compara os eventos do leitor com os do Node, com um CSV de cada codificação e um XLSX. O `test/navegadores/analise.navegador.js` compara o resultado da análise, com um CSV e um XLSX dos cinco tipos de dado e com células enormes. Nesses dois, os módulos chegam por interceptação, sem servidor, e qualquer outra requisição é recusada. O `test/navegadores/pagina.navegador.js` confere o começo da página e a página de erro, e o `test/navegadores/pagina-analise.navegador.js`, o caminho da escolha do arquivo ao resultado, com os arquivos vindos do servidor local do projeto. Os arquivos de teste rodam um por vez. É só a biblioteca `playwright`: quem executa os testes continua sendo o `node:test`.

**Por que este:** a descompactação, os decodificadores de texto, as expressões regulares e o `Blob` são de cada navegador, e o Node não mostra a diferença entre eles. Alternativas descartadas: testar só no Node, e o `@playwright/test`, um segundo executor. Trade-off: os navegadores são baixados à parte, e por isso o teste fica fora do pre-commit e roda no CI, onde é exigido na `main`: é o único que prova que nada sai da página. Eles são os atuais, não os mais antigos que a página atende.

**Estudar:** `page.route` com `fulfill` e `abort`, `locator.evaluate` (a função roda na página e não enxerga o arquivo do teste), `setInputFiles`, `playwright install`.

**Docs:** [Playwright: biblioteca (em inglês)](https://playwright.dev/docs/library).

### `axe-core`

Confere a acessibilidade de cada tela da página, nos dois temas e em duas larguras, dentro dos testes do Playwright: contraste, rótulos, papéis e a ordem dos títulos.

**Por que este:** um erro desses aparece no PR que o traz, sem depender de alguém lembrar de olhar. Alternativa descartada: conferir só à mão. Trade-off: ele acha só uma parte dos problemas; o teclado e o leitor de tela continuam a ser conferidos por uma pessoa.

**Estudar:** WCAG 2.2 nível AA, a diferença entre `violations` e `incomplete` no resultado dele.

**Docs:** [axe-core (em inglês)](https://github.com/dequelabs/axe-core).

### `@xlsxflow/core`

Outro leitor de XLSX, usado só nos testes. O `lerPartes`, de `test/ajudas/ler-xlsx.js`, compara as células dos dois em todo arquivo que um teste lê por inteiro. A diferença esperada é declarada no caso, e a declaração que deixa de ser verdade reprova o teste.

**Por que este:** quem escreveu o leitor escreveu também o montador das planilhas de teste, e um erro igual nos dois passaria despercebido. Ele não tem dependências e acertou os oito casos difíceis medidos para o ADR-2. Alternativa descartada: usá-lo no lugar do leitor próprio, que é mais rápido e gasta menos memória. Trade-off: ele também erra, e não abre um arquivo em ZIP64 nem um todo em UTF-16. Nesses casos, o árbitro foi o Excel.

**Estudar:** o que é um oráculo de teste, e por que dois programas independentes raramente erram igual.

**Docs:** [XlsxFlow (em inglês)](https://github.com/xlsxflow/xlsxflow#readme).

### Git: o índice e os hooks

O Git faz parte dos testes. As guardas de conteúdo leem o índice (`git ls-files` e `git cat-file --batch`), que é o que o próximo commit vai levar, e não a pasta. O hook de `.githooks/pre-commit` roda o portão antes de cada commit, e o script `pnpm:devPreinstall` o liga no `pnpm install`, com `core.hooksPath`.

**Por que este:** um dado pessoal que só o CI acusa já está público, e por isso a barreira é local. Alternativas descartadas: ler os arquivos da pasta, que deixaria passar o que foi corrigido no editor mas não no índice, e o Husky, uma dependência a mais. Trade-off: rodado à mão, o teste só vê o que já passou por `git add`.

**Estudar:** a diferença entre pasta de trabalho, índice e commit; `git ls-files --stage`, `git cat-file --batch`, `core.hooksPath`.

**Docs:** [Pro Git: hooks](https://git-scm.com/book/pt-br/v2/Customizando-o-Git-Hooks-do-Git), [git cat-file (em inglês)](https://git-scm.com/docs/git-cat-file).

---

## Automação e segurança

### GitHub Actions

O CI tem o job `qualidade` (o mesmo portão do pre-commit), o job `seguranca` (`pnpm audit`, que reprova a partir de severidade alta), o job `navegadores` (o teste do Playwright) e o job `cli` (os testes do comando e do pacote, em três sistemas). Toda Action é fixada pelo SHA do commit, com a versão em comentário, e o runner tem versão fixa.

**Por que este:** é grátis em repositório público e fica ao lado do código. Alternativa descartada: fixar cada Action pela tag, que pode ser movida e trocar o código que roda no CI sem ninguém ver. Trade-off: o SHA não diz a versão, e por isso ela vai em comentário.

**Estudar:** `on: pull_request`, `permissions`, `persist-credentials: false`, `concurrency`.

**Docs:** [GitHub Actions](https://docs.github.com/pt/actions).

### Cloudflare Workers Static Assets e `wrangler`

A hospedagem: a Cloudflare entrega a pasta `public/` como está, sem código de servidor, em [rastrodado.ryanmorais.com.br](https://rastrodado.ryanmorais.com.br/). O `wrangler.json` diz o endereço, a pasta e a página de erro, e o `public/_headers`, os cabeçalhos. Quando o CI termina verde na `main`, o `deploy.yml` publica com o `wrangler`, a ferramenta de linha de comando da plataforma, e compara o que está no ar com o repositório. Os segredos `CLOUDFLARE_API_TOKEN` e `CLOUDFLARE_ACCOUNT_ID` ficam no ambiente `producao` do GitHub, restrito à `main`, e entram só no passo que publica. A conferência e a medição rodam em outro job, numa máquina que não recebeu os segredos.

A plataforma acrescenta os cabeçalhos `NEL` e `Report-To`: se um pedido à página falha na rede ou volta com erro, o navegador pode avisar a Cloudflare. O aviso não leva nada da planilha, e o porquê de deixá-lo ligado está no ADR-9 da [spec 005](../specs/005-hospedagem/design.md).

**Por que esta:** é gratuita para arquivo estático, e os cabeçalhos e a página de erro ficam em arquivos do repositório. Alternativas descartadas: o GitHub Pages, que não deixa definir cabeçalhos, e a ação oficial do `wrangler`, mais um código de terceiros junto do segredo. Trade-off: o `wrangler` vem por `npx`, com versão fixa e espera de 7 dias, para a árvore dele não entrar nas dependências do projeto; o Dependabot não o vê, e a versão é revisada à mão.

**Estudar:** `on: workflow_run`, ambientes e segredos do GitHub Actions, `concurrency` com `queue`, `npx` com versão fixa.

**Docs:** [Workers Static Assets (em inglês)](https://developers.cloudflare.com/workers/static-assets/), [Wrangler (em inglês)](https://developers.cloudflare.com/workers/wrangler/), [ambientes do GitHub](https://docs.github.com/pt/actions/concepts/workflows-and-actions/deployment-environments).

### npm: a publicação do comando

O registro de pacotes a que o comando é enviado. Uma tag `vX.Y.Z` dispara o `publicar.yml`, que confere o CI, a versão e o `CHANGELOG` e envia o pacote com o `npm stage publish`: a versão fica retida no npm até quem mantém o pacote a aprovar, com o segundo fator. Não há segredo guardado: o npm reconhece o workflow pelo token OIDC do GitHub (_trusted publishing_) e gera a proveniência, que liga o pacote ao commit. À mão, o workflow é um ensaio, que confere tudo e não envia nada. Uma prévia, como a `1.0.0-rc.1`, o workflow recusa: o que ele envia é sempre uma versão estável. Essa prévia, que cria o pacote, é enviada à mão e não tem proveniência.

**Por que este:** quem já tem o Node instala com um comando, e a proveniência deixa conferir que o pacote saiu deste repositório. Alternativa descartada: um token de publicação nos segredos do GitHub, que publicaria sem aprovação se vazasse. Trade-off: cada versão pede uma aprovação à mão, e uma versão publicada nunca pode ser trocada.

**Estudar:** OIDC no GitHub Actions, `id-token: write`, proveniência (SLSA), `npm stage`, `files` e `bin` do `package.json`.

**Docs:** [Trusted publishing (em inglês)](https://docs.npmjs.com/trusted-publishers), [Staged publishing (em inglês)](https://docs.npmjs.com/staged-publishing).

### Lighthouse CI

Depois de cada deploy, mede a página inicial no endereço público, três vezes como celular e três como computador. O run reprova se a acessibilidade ficar abaixo de 100 ou se a abertura passar do limite de peso; desempenho, boas práticas e SEO abaixo de 90 só avisam. Os limites estão em `.github/lighthouse/`, e os relatórios ficam no run por 14 dias.

**Por que este:** mede o que chega a quem abre a página, com a compressão e os cabeçalhos que a plataforma acrescenta, que o servidor local não reproduz. Alternativa descartada: medir em cada PR, num servidor local. Trade-off: um peso a mais só aparece depois do merge, e cada versão traz um Lighthouse diferente, que pede conferir os limites.

**Estudar:** `median-run`, `total-byte-weight`, por que o peso inclui os cabeçalhos de cada resposta.

**Docs:** [Lighthouse CI (em inglês)](https://github.com/GoogleChrome/lighthouse-ci).

### CodeQL e `dependency-review`

O CodeQL procura padrões de vulnerabilidade no JavaScript e nos próprios workflows, em todo PR e uma vez por semana. O `dependency-review` aponta no PR a dependência nova com vulnerabilidade conhecida, alta ou crítica.

**Por que estes:** são do próprio GitHub, grátis em repositório público, e não pedem serviço externo. Não são checks exigidos, porque um alerta novo travaria até o PR que o conserta.

**Estudar:** a aba de segurança do repositório, o que é um alerta de code scanning.

**Docs:** [CodeQL e code scanning](https://docs.github.com/pt/code-security/code-scanning).

### Dependabot

Uma vez por semana, propõe as versões novas das dependências e das Actions, com minor e patch agrupados num PR por ecossistema e cada major em PR separado. Uma versão nova espera 7 dias antes de ser proposta.

**Por que este:** um SHA fixado não se atualiza sozinho e envelhece em silêncio. Alternativa descartada: atualizar à mão.

**Estudar:** `groups`, `cooldown`, a diferença entre atualização de versão e de segurança.

**Docs:** [Dependabot](https://docs.github.com/pt/code-security/dependabot).

---

## Peças menores

| Peça                              | Para quê                                                                                                                                                                                          |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@eslint/js`                      | O conjunto `recommended` de regras do ESLint.                                                                                                                                                     |
| `globals`                         | As listas de nomes que existem no navegador, no Node e nos dois, para o `no-undef`.                                                                                                               |
| `@types/node`                     | Os tipos do Node, para o `tsc` entender `node:test` e `node:assert`.                                                                                                                              |
| `scripts/servir.mjs`              | O servidor local do `pnpm servir`, só com o que o Node traz: atende só este computador, manda os cabeçalhos do `_headers` e é o mesmo dos testes nos navegadores.                                 |
| `public/_headers`                 | Os cabeçalhos de segurança de toda resposta, no formato da Cloudflare. O `scripts/hospedagem.mjs` os lê, e recusa a linha que não entende.                                                        |
| `wrangler.json`                   | A configuração da hospedagem, no formato da Cloudflare: a pasta, a página de erro e o endereço público. Os testes comparam com ele cada endereço completo escrito em `public/`.                   |
| `scripts/conferir-hospedagem.mjs` | A conferência do `pnpm hospedagem:conferir`, só com o que o Node traz: pede cada arquivo ao endereço público e compara com o de `public/`, byte a byte, e também o tipo, os cabeçalhos e o cache. |
| `scripts/conferir-versao.mjs`     | A conferência do `publicar.yml`, só com o que o Node traz: a versão do `package.json`, a tag e a seção do `CHANGELOG` têm de dizer a mesma coisa.                                                 |
| `.gitattributes`                  | Fim de linha `LF` em todo texto, menos nas planilhas de teste, em que ele faz parte do caso.                                                                                                      |
| `.claude/`                        | Os hooks do Claude Code: formatam o arquivo editado, protegem o lockfile e rodam ESLint e `tsc` no fim do turno.                                                                                  |

---

## O que deliberadamente não está na stack

- **Empacotador (Vite, esbuild, webpack):** o código que roda é o do repositório, e qualquer pessoa pode conferi-lo.
- **Dependência em `public/`:** nada que chega ao navegador vem de fora do repositório.
- **Framework de interface (React, Vue):** as telas são poucas e cabem em funções que criam elementos.
- **Service worker:** abrir a página sem internet pediria guardar os arquivos dela no navegador, e o projeto não guarda nada ali.
- **Plugin de segurança para o ESLint:** as guardas cabem nas regras do núcleo e numa regra local.
- **Biblioteca de validação de CPF e CNPJ:** o cálculo dos dígitos verificadores cabe em `public/js/motor/digitos.js`, com teste.
- **Vitest e Jest:** o `node:test` cobre os testes sem dependência.
- **Husky:** o `core.hooksPath` do Git liga o hook sem instalar nada.
- **OpenSSF Scorecard:** sem release, parte da nota não se aplica, e o ganho não paga o workflow.
