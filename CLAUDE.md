# CLAUDE.md

Este arquivo orienta o Claude Code (claude.ai/code) ao trabalhar neste repositório.

## Visão geral do projeto

O propósito do **Rastrodado** é dizer em quais colunas de uma planilha (CSV ou XLSX) há dado pessoal brasileiro e de quantas pessoas, sem que a planilha saia do computador. O motor é um só, em JavaScript, feito para servir a uma página e a uma linha de comando.

Stack: JavaScript puro (módulos ES, sem build e sem dependência em `public/`); Node 26 e pnpm 12 só para as ferramentas de desenvolvimento. Público, Apache-2.0. Só o comando tem versão numerada; a página, não.

O que existe hoje, sobre a fundação ([specs/001-fundacao/](specs/001-fundacao/)), que tem o portão de qualidade, as guardas de privacidade e o CI:

- **O motor**, em `public/js/motor/`. `digitos.js` confere os dígitos verificadores de CPF e de CNPJ. `planilha/` lê CSV, TSV, TXT, XLSX e XLSM e entrega tabelas ([specs/002-leitor-de-planilhas/](specs/002-leitor-de-planilhas/)). `analise/` diz quais colunas são de CPF, de CNPJ, de e-mail ou de telefone, quais só os trazem no meio de outros valores e de quantas pessoas são os dados: pelos CPFs distintos ou, sem nenhum, pelos e-mails e, sem eles, pelos telefones ([specs/003-reconhecimento-de-dados-pessoais/](specs/003-reconhecimento-de-dados-pessoais/)). O que não é lido é recusado ou avisado, cada caso com o seu motivo.
- **A página** ([specs/004-pagina/](specs/004-pagina/)), no ar em [rastrodado.ryanmorais.com.br](https://rastrodado.ryanmorais.com.br/), servida pela Cloudflare ([specs/005-hospedagem/](specs/005-hospedagem/)). `public/index.html` tem o começo dela, e `public/js/pagina/` recebe os arquivos, manda o motor analisá-los num worker e monta a espera, o resultado, a recusa e a falha. Tem também o resumo para copiar, a planilha de exemplo e o apoio à comunicação de incidente à ANPD ([specs/006-comunicacao-de-incidente/](specs/006-comunicacao-de-incidente/)). `public/404.html` responde nos endereços que não existem.
- **A linha de comando** ([specs/007-linha-de-comando/](specs/007-linha-de-comando/)): `node cli/rastrodado.js planilhas/` analisa arquivos e pastas, com as frases da página, e termina em `0`, `1` ou `2`, ou em `130` com o Ctrl+C. Com `--historico`, analisa cada versão de planilha que está nos commits de um repositório do Git ([specs/008-historico-do-git/](specs/008-historico-do-git/)). As opções, os hooks de commit e o formato do JSON estão em [docs/linha-de-comando.md](docs/linha-de-comando.md).

## Comandos comuns

```bash
# Instala as ferramentas de desenvolvimento e liga o hook de pre-commit
pnpm install

# O portão de qualidade, na ordem do hook e do CI
pnpm format:check && pnpm lint && pnpm typecheck && pnpm test

# Corrige a formatação
pnpm format

# Roda um arquivo de teste
node --test test/digitos.test.js

# Roda só os testes cujo nome casa com o padrão
node --test --test-name-pattern="CNPJ" test/digitos.test.js

# Abre a página em http://127.0.0.1:8000, só neste computador
pnpm servir

# Confere a página e lê as mesmas planilhas no Chromium, no Firefox e no WebKit; na primeira vez,
# baixe-os antes
pnpm exec playwright install chromium firefox webkit
pnpm test:navegadores

# Monta o pacote da linha de comando e o instala, sem rede, numa pasta vazia
pnpm test:pacote

# Compara o endereço público com a `public/` deste clone (usa a rede), para rodar na `main` depois de
# um deploy; numa branch que muda `public/`, falha
pnpm hospedagem:conferir

# Procura vulnerabilidade conhecida nas dependências, como o job `seguranca` (usa a rede)
pnpm audit --audit-level high
```

## Arquitetura

O navegador carrega os arquivos de `public/` como estão no repositório. O motor mora em `public/js/motor/` e usa só o que existe no navegador e no Node: quem o chama cuida da tela e dos arquivos e lhe entrega os bytes. Os testes (`node:test`) importam os mesmos módulos que o navegador carregaria.

Os cabeçalhos da hospedagem estão em `public/_headers`, no formato do Workers Static Assets, da Cloudflare. O `pnpm servir` manda os mesmos, e com eles rodam os testes da página nos navegadores. Cada merge na `main` vai ao ar sozinho, depois do CI verde.

As guardas são de dois tipos. As do **código** são regras do ESLint sobre `public/**`. As do **conteúdo do repositório** são testes que leem o índice do Git, isto é, o que o próximo commit vai levar.

A stack está em [docs/stack.md](docs/stack.md), e o porquê de cada decisão, nos ADRs do [design da fundação](specs/001-fundacao/design.md).

| Vai mexer em…                                       | Leia antes                                                                                                                                                  |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| o que `public/**` pode usar (rede, console, HTML)   | `eslint.config.mjs`, `test/guardas-lint.test.js` e o ADR-4                                                                                                  |
| o motor (`public/js/motor/`)                        | o bloco do motor em `eslint.config.mjs` e os ADR-2 e 5                                                                                                      |
| a página (`public/*.html`, `public/css/`)           | o [design da spec 004](specs/004-pagina/design.md): o desenho, os textos, a CSP e os ADRs; `test/pagina/html.test.js`                                       |
| uma tela (`public/js/pagina/telas.js`)              | as seções "Desenho" e "Textos" do mesmo design; `test/navegadores/pagina-analise.navegador.js`                                                              |
| o worker (`leitura.js`, `trabalhador.js`)           | as mensagens, no mesmo design, e os ADR-1 e 2 dele; o `interrompivel.js`, para o cancelamento                                                               |
| a planilha de exemplo (`exemplo.js`)                | o ADR-5 do mesmo design: o trecho de resultado do `index.html` muda junto, e o `test/pagina/exemplo.test.js` compara                                        |
| uma frase do resultado (`public/js/textos/`)        | a seção "Textos" do mesmo design e o `test/textos/frases.test.js`: a frase muda nos três, e a que cita a página recebe o `Leitor`                           |
| o apoio à ANPD (`public/js/pagina/comunicacao.js`)  | o ADR-5 do [design da spec 006](specs/006-comunicacao-de-incidente/design.md): rótulo novo pede conferir o formulário e mudar a data                        |
| os cabeçalhos (`public/_headers`)                   | o [design da spec 005](specs/005-hospedagem/design.md): os ADR-2 e 3; `scripts/hospedagem.mjs` e `test/hospedagem.test.js`                                  |
| a conferência (`scripts/conferir-hospedagem.mjs`)   | os ADR-6 e 9 do mesmo design; um arquivo de extensão nova em `public/` pede o tipo dela no `TIPOS`, que o script não adivinha                               |
| o endereço público (`wrangler.json`)                | o ADR-4 do mesmo design: `index.html`, `robots.txt`, `sitemap.xml` e `.github/lighthouse/` o repetem, e os testes comparam; os dois README, sem teste       |
| o leitor de planilhas (`public/js/motor/planilha/`) | o [design da spec 002](specs/002-leitor-de-planilhas/design.md): os eventos, os limites e os ADRs                                                           |
| o reconhecimento (`public/js/motor/analise/`)       | o [design da spec 003](specs/003-reconhecimento-de-dados-pessoais/design.md): as formas, o veredito e os ADRs                                               |
| um teste de XLSX                                    | `test/ajudas/ler-xlsx.js`: o `lerPartes` compara a leitura com a de um segundo leitor                                                                       |
| planilha de teste, CPF ou CNPJ em qualquer arquivo  | `test/ajudas/ficticios.js`, `test/dados-pessoais.test.js` e os ADR-6, 7 e 8                                                                                 |
| texto versionado (documentação, comentário, spec)   | `test/impessoalidade.test.js`: o que ele recusa                                                                                                             |
| um dos dois README                                  | `test/readmes.test.js`: as seções dos dois mudam juntas. Sem teste: as imagens de `docs/imagens/` acompanham as telas                                       |
| o comando (`cli/`)                                  | o [design da spec 007](specs/007-linha-de-comando/design.md); o que ele mostra muda também em `docs/linha-de-comando.md` e nos README                       |
| o histórico do Git (`--historico`)                  | o [design da spec 008](specs/008-historico-do-git/design.md): as travas do `cli/git.js`, as perguntas ao Git e os ADRs; `test/cli/historico-hostil.test.js` |
| um campo do resultado do motor                      | `test/cli/json.test.js` e `docs/linha-de-comando.md`: ele é também um campo do `--json`, e tirá-lo pede outra `versaoDoFormato`                             |
| um hook do Claude Code                              | `.claude/hooks/ferramentas.mjs` e `test/hooks.test.js`                                                                                                      |
| o CI                                                | `.github/workflows/ci.yml`, os ADR-10 e 11 e a armadilha do nome do job em "Qualidade e automação"                                                          |
| o deploy ou os limites do Lighthouse                | `.github/workflows/deploy.yml`, `test/deploy.test.js` e os ADR-5, 7 e 8 do design da spec 005                                                               |
| uma spec                                            | [specs/README.md](specs/README.md): numeração, status, fases e como uma spec é testada                                                                      |

## Armadilhas que não podem regredir

- ⚠️ **Nada sai do computador, nada fica guardado, nada vai ao console.** Em `public/**`, o lint recusa rede, armazenamento e `console`. Liberar uma delas é mudar a configuração numa spec, com o motivo: o `eslint-disable` no arquivo é ignorado de propósito.
- ⚠️ **O worker nasce de um `blob:`, no `leitura.js`, e só ali.** Carregado por endereço, ele não segue a CSP da página, e um envio sairia.
- ⚠️ **São só dois workers, e nenhum outro nasce depois.** Um que falha, ou que não para 1 segundo depois do cancelamento, é encerrado, e o de reserva assume. Sem nenhum, a página só pode pedir para ser recarregada.
- ⚠️ **Depois de aberta, a página não pede mais nada ao servidor.** Uma imagem ou um módulo que só entra com o resultado quebra isso, e sem internet não chega: o que as telas usam é carregado ao abrir ou desenhado no CSS.
- ⚠️ **Nenhum link e nenhuma ida a outro endereço saem do código.** O `criar()`, do `elementos.js`, recusa `href`, `src`, `style` e eventos.
- ⚠️ **Texto da planilha é dado, não marcação.** A interface se monta com `createElement` e `textContent`; o lint recusa `innerHTML` e os parecidos.
- ⚠️ **O resultado da análise não traz nenhum valor da planilha.** O único texto que sai é o nome da coluna ou da aba, e só depois de passar pelo `nomes.js`. O `test/analise/privacidade.test.js` procura no resultado inteiro.
- ⚠️ **O motor e os textos não conhecem a tela nem o Node.** Em `public/js/motor/**` e `public/js/textos/**`, nada de `document`, `window`, `navigator`, `process`, `Buffer` ou pacote. O motor só importa dele mesmo; os textos, de `public/js/`.
- ⚠️ **O comando só lê do disco e só escreve pelas duas saídas que o `executar` recebe.** Em `cli/**`, o lint recusa rede, gravação, `console`, `import()` e módulo do Node fora da lista. Função nova do `node:fs` entra na `FUNCOES_DO_DISCO` do `eslint.config.mjs`, só se ela não grava.
- ⚠️ **O que o comando não leu termina em `2`, também com um achado.** E todo caminho ou argumento que ele cita passa pelo `escreverCaminho`, do `cli/caminhos.js`: o nome pode trazer um dado.
- ⚠️ **Só o `cli/git.js` abre um processo, e só o `git`.** O ambiente dele trava a rede e os programas da configuração do repositório. A pasta de trabalho nunca é a do repositório, onde o Windows rodaria um `git.exe` plantado, e o `git log` não serve: obedece a essa configuração.
- ⚠️ **O histórico não mostra o autor, a mensagem, o nome de uma branch nem o identificador do conteúdo,** que permitiria testar palpites sobre a planilha. A mensagem de erro do Git também não é repetida.
- ⚠️ **No ESLint, o bloco mais específico substitui as opções de uma regra, não as soma.** Um global proibido no site entra na lista `GLOBAIS_DA_LEITURA`, de que saem a do site e a do motor e dos textos, e não direto num bloco, senão os outros perdem a proibição.
- ⚠️ **Nenhum dado de pessoa real no repositório.** Planilha só em `test/planilhas/`, inventada, em UTF-8 ou UTF-16 com BOM; CPF e CNPJ válidos, só os de `test/ajudas/ficticios.js`.
- ⚠️ **A falha da guarda de dado pessoal nunca mostra o número:** o log do CI é público.
- ⚠️ **A CSP está no `index.html`, na `404.html`, no `public/_headers` e no `test/pagina/html.test.js`, de propósito.** Afrouxar uma diretiva exige mudar os quatro. O navegador aplica a da `<meta>` e a do cabeçalho juntas, e avisa duas vezes de cada recusa. Por causa delas, nada de `style=`, de script escrito no HTML nem de `data:` no CSS.
- ⚠️ **O `public/_headers` só aceita comentários e uma regra `/*`.** A plataforma ignora a linha que não entende; aqui, o `lerCabecalhos` a recusa, e o servidor local para. Desligar o `clipboard-write` ali quebra "Copiar resumo".
- ⚠️ **Sem a classe `serve` no `<html>`, a página só mostra a mensagem de navegador sem suporte.** Quem a põe é o `conferir-navegador.js`, em sintaxe antiga. As cores dessa mensagem estão repetidas no `site.css`, sem `light-dark()`: quem muda uma cor da página muda também ali. A `404.html`, que não tem script, usa as mesmas regras.
- ⚠️ **Os caminhos da `404.html` começam pela raiz (`/css/site.css`):** ela aparece em qualquer endereço, e um caminho relativo não acharia nada.
- ⚠️ **O desenho do ícone é um só, o `favicon.svg`.** Mudou nele, os PNG, o `favicon.ico` e a imagem social mudam juntos; os tamanhos e o recorte de cada um estão no [design da spec 004](specs/004-pagina/design.md).
- ⚠️ **O `public/css/oat.css` fica como veio.** O que a página muda nele vai no `site.css`.
- ⚠️ **O `pnpm-lock.yaml` é gerado:** muda só pelo `pnpm`, nunca à mão.

> Cuidado: as guardas de conteúdo leem o índice do Git. Um arquivo novo só é conferido depois do `git add`; antes disso, o teste verde não diz nada sobre ele.

> Cuidado: um número válido de que um caso de teste precise, e que não seja dos fictícios, é montado em pedaços (`["529982247", "25"].join("")`), para não aparecer inteiro no arquivo.

## Convenções

- **Idioma do código, dos comentários, dos commits e das specs: português.** O README tem versão em inglês (`README.en.md`), e as duas mudam no mesmo commit.
- **Estilo dos arquivos:** o do restante do repositório: cabeçalho `@file`, JSDoc completo nas funções, `// @ts-check`, comentários que explicam o porquê e a formatação do Prettier.
- **Texto para quem clona:** sem nome de pessoa fora de autoria e contatos, sem caminho de máquina e sem comando que só existe fora do repositório.
- **Documentação descreve como pronto só o que existe** no repositório.
- **Mudança que quem usa o comando nota** entra no `[Unreleased]` do `CHANGELOG.md`, no mesmo PR; a só da página, não. O contrato está em [docs/estabilidade.md](docs/estabilidade.md).
- **Teste novo ou mudado é visto falhando uma vez** antes do commit, com a linha que ele guarda sabotada; o PR diz o que foi sabotado.

## Qualidade e automação

- **Pre-commit** (`.githooks/pre-commit`): o portão inteiro, em modo de verificação. O script `pnpm:devPreinstall` o liga no `pnpm install`. Não o chame de `prepare`: com ele, o npm baixaria as ferramentas de desenvolvimento na máquina de quem só instala o comando.
- **CI** (`ci.yml`): o job `qualidade` roda o mesmo portão, e o job `seguranca`, o `pnpm audit`, que reprova só a partir de severidade alta. O job `navegadores` roda o `pnpm test:navegadores`, o único que prova que nada sai da página. O job `cli` roda `test/cli/` e `test/pacote/` no Linux com o Node 24 e o 26 e no Windows e no macOS com o 26. Todos são exigidos na `main`, menos o do macOS. O `cli` não instala as dependências: um teste dali só importa o Node e arquivos do repositório.

  > Cuidado: o check exigido na `main` é preso ao nome do job. Renomear um deles trava todo PR até o ruleset ser atualizado.

- **Teste nos navegadores** (`test/navegadores/`): fica fora do `pnpm test` e do pre-commit, porque pede os navegadores do Playwright. Rode-o depois de mudar a página, como o motor lê os bytes, o texto ou a compactação, ou uma expressão do `formas.js`.

  > Cuidado: o tamanho dos pedaços em que um navegador entrega um arquivo muda de uma leitura para a outra. Um teste que precise de um corte o faz com o `ArquivoAosPoucos`, de `test/ajudas/blob-controlado.js`.

  > Cuidado: o Firefox não lista os workers na ordem em que a página os criou. Quem precisa do que trabalha o acha com o `separarWorkers`, do `pagina-analise.navegador.js`.

  > Cuidado: no Windows, o WebKit do Playwright cola o que está na área de transferência do computador. O teste da cópia só cola nos outros dois.

- **CodeQL e `dependency-review`** (`codeql.yml`, `dependency-review.yml`): informam, sem bloquear o merge.
- **Deploy** (`deploy.yml`): depois do CI verde na `main`, ou à mão, publica `public/` na Cloudflare, roda a conferência e mede a página com o Lighthouse, que reprova só pela acessibilidade e pelo peso. Os segredos ficam no ambiente `producao`, restrito à `main`. A conferência e a medição ficam num job à parte, sem ambiente: nada mais pode rodar no job que recebe os segredos. Uma falha depois de publicar não desfaz o deploy.

  > Cuidado: o deploy exige o run do CI inteiro verde, também um job que não seja exigido no merge. E o `workflow_run` usa o `deploy.yml` da `main`: uma mudança nele só se prova depois do merge.

- **Publicação no npm** (`publicar.yml`): uma tag `vX.Y.Z` envia o comando, retido até a aprovação no npm. À mão, é só o ensaio. O job `enviar`, o único com o OIDC, não roda mais nada.

- **Hooks do Claude Code** (`.claude/`): `proteger-gerados` recusa a edição do `pnpm-lock.yaml`, `formatar` passa o Prettier no arquivo editado, e `validar` roda o ESLint e o `tsc` no fim do turno, se há `.js` ou `.mjs` alterado. Os testes ficam com o pre-commit, porque podem estar vermelhos de propósito no meio de uma mudança.

## Fluxo de trabalho

Issue, PR ou spec, conforme o tamanho da mudança:

- **Simples** (escopo evidente pelo diff, sem decisão a discutir): direto num PR.
- **Complexa** (pede contexto, tem mais de uma solução ou muda comportamento visível): uma issue antes, e o PR a fecha com `Closes #N`.
- **Grande** (funcionalidade nova, arquitetura, tela nova): uma spec em `specs/`, com uma issue. Cada fase é aprovada antes da seguinte.

Na dúvida, o nível de cima. Commits em Conventional Commits, numa branch por PR; a `main` só recebe PR, com squash.

## Gestão de dependências

`package.json` e `pnpm-lock.yaml` vão sempre juntos no commit. Tudo é `devDependencies`: uma entrada em `dependencies` quebraria a promessa de que a página serve só arquivos do repositório.

> Cuidado: a configuração do pnpm mora no `pnpm-workspace.yaml` (o campo `pnpm` do `package.json` é ignorado). O `minimumReleaseAge` recusa versão publicada há menos de 7 dias, e o Dependabot espera o mesmo prazo. Uma Action fixada à mão não tem essa espera: escolha uma versão com pelo menos 7 dias e fixe pelo SHA do commit da tag. O Dependabot não vê o `wrangler` e o `@lhci/cli`, que o `deploy.yml` baixa por `npx`: as versões deles são revisadas à mão, com o mesmo prazo.
