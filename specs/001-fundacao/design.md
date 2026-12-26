---
feature: Fundação, com página sem build, guardas de privacidade, portão de qualidade e CI
status: concluído
date: 2026-12-22
related:
  - 001-fundacao/requirements.md
  - 001-fundacao/tasks.md
origin: concepção
---

# 001 — Fundação — Design

## Visão geral da abordagem

O repositório é um site estático em JavaScript puro: o navegador carrega os módulos ES de `public/` como estão, sem build. Node e pnpm existem só para as ferramentas de desenvolvimento, declaradas como `devDependencies`. A sequência de qualidade vive nos scripts do `package.json`; o hook de pre-commit, o CI e os hooks do assistente de código chamam esses scripts, e por isso concordam.

As guardas se dividem em dois grupos. As do **código** são regras do ESLint: valem em `public/**` (rede, armazenamento, console, HTML a partir de texto) e, com mais rigor, em `public/js/motor/**` (nada de tela nem de Node). As do **conteúdo do repositório** são testes que leem o que o Git vai versionar: planilha fora do lugar, CPF ou CNPJ válido desconhecido e texto pessoal.

O primeiro módulo do motor nasce aqui, `digitos.js`, com o cálculo dos dígitos verificadores, porque a guarda contra dado pessoal precisa dele.

## Layout de módulos / componentes

```text
.claude/
  settings.json                 hooks do assistente de código
  hooks/
    ferramentas.mjs             utilitários comuns aos hooks
    formatar.mjs                PostToolUse: Prettier no arquivo editado
    proteger-gerados.mjs        PreToolUse: recusa editar o pnpm-lock.yaml
    validar.mjs                 Stop: ESLint e tsc quando há .js ou .mjs alterado
.githooks/pre-commit            o portão, na ordem do RF-01
.github/
  ISSUE_TEMPLATE/               erro, sugestão, pergunta e config.yml
  dependabot.yml
  pull_request_template.md
  workflows/
    ci.yml                      jobs qualidade e seguranca
    codeql.yml
    dependency-review.yml
docs/stack.md
eslint/
  importar-so-de.mjs            regra local: os imports ficam dentro de uma pasta
public/js/motor/
  digitos.js                    dígitos verificadores de CPF e de CNPJ
specs/
  README.md
  001-fundacao/
test/
  ajudas/
    arquivos-versionados.js     lista e conteúdo do que está no índice do Git
    ficticios.js                os números fictícios que o repositório aceita
  dados-pessoais.test.js
  digitos.test.js
  guardas-lint.test.js
  hooks.test.js
  impessoalidade.test.js
  readmes.test.js
.gitattributes  .gitignore  .prettierignore  .prettierrc.json
eslint.config.mjs  package.json  pnpm-lock.yaml  pnpm-workspace.yaml  tsconfig.json
CLAUDE.md  CODE_OF_CONDUCT.md  CONTRIBUTING.md  LICENSE  README.md  README.en.md  SECURITY.md
```

## Modelo de dados

Não há dado de domínio nesta spec. Os valores fixos que outras peças conferem são:

| Valor                                                                   | Onde mora                                    | Quem confere                  |
| ----------------------------------------------------------------------- | -------------------------------------------- | ----------------------------- |
| Números fictícios aceitos no repositório                                | `test/ajudas/ficticios.js`                   | `test/dados-pessoais.test.js` |
| Extensões de planilha: `.csv`, `.tsv`, `.xls`, `.xlsx`, `.xlsm`, `.ods` | `.gitignore` e `test/dados-pessoais.test.js` | o próprio teste, nos dois     |
| Nomes dos checks exigidos: `qualidade` e `seguranca`                    | `ci.yml`                                     | o ruleset `proteger-main`     |
| `minimumReleaseAge: 10080` (7 dias, em minutos)                         | `pnpm-workspace.yaml`                        | o pnpm                        |
| Node `>=26` e `pnpm@12.29.0`                                            | `package.json` (`engines`, `packageManager`) | o pnpm e o `setup-node` do CI |

A lista de fictícios começa com quatro números usados como exemplo em documentação: os CPFs `123.456.789-09` e `111.444.777-35`, o CNPJ numérico `11.222.333/0001-81` e o CNPJ alfanumérico `12.ABC.345/01DE-35`.

## Componentes

### Portão de qualidade (`package.json`, `.githooks/pre-commit`, job `qualidade`)

Os scripts `format:check`, `lint`, `typecheck` e `test` formam o portão. O hook roda os quatro nessa ordem com `set -e`, e o job `qualidade` faz o mesmo depois de `pnpm install --frozen-lockfile` (RF-02, RF-10). O script `prepare`, que o `pnpm install` executa, liga o hook no clone (ADR-9).

### Guardas do código (`eslint.config.mjs`, `eslint/importar-so-de.mjs`)

Um bloco para `public/**/*.js`:

- **Rede** (RF-03): `no-restricted-globals`, com `checkGlobalObject`, para `fetch`, `XMLHttpRequest`, `WebSocket`, `WebTransport`, `EventSource`, `RTCPeerConnection` e `importScripts`; `no-restricted-properties` para `navigator.sendBeacon`; e a regra local `importar-so-de`, com a raiz `public/js`.
- **Armazenamento** (RF-04): `no-restricted-globals` para `localStorage`, `sessionStorage`, `indexedDB`, `caches` e `cookieStore`; `no-restricted-properties` para `document.cookie`.
- **Console** (RF-05): `no-console`.
- **HTML a partir de texto** (RF-06): `no-restricted-properties` para `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `setHTMLUnsafe`, `parseHTMLUnsafe`, `createContextualFragment`, `srcdoc`, `document.write` e `document.writeln`.
- **Código montado de texto**: `no-eval`, `no-new-func` e `no-implied-eval`.

Um segundo bloco, para `public/js/motor/**/*.js` (RF-07), troca os globais do navegador pelos comuns ao navegador e ao Node (`globals["shared-node-browser"]`): `document`, `window`, `process` e `Buffer` passam a ser nomes desconhecidos, que o `no-undef` recusa. `navigator` existe nos dois lados e entra na lista proibida pelo nome. A `importar-so-de` recebe a raiz `public/js/motor`.

A regra `importar-so-de` resolve o caminho de cada `import`, `import()` e reexport a partir do arquivo e recusa o que sai da pasta: pacote, `node:`, URL, caminho que sobe demais e origem que não é um texto fixo.

No ESLint, o bloco mais específico **substitui** as opções de uma regra, não as soma. Por isso as listas de nomes proibidos são constantes, e o bloco do motor usa a lista do site mais a dele.

### Dígitos verificadores (`public/js/motor/digitos.js`)

Duas funções puras, `cpfValido(texto)` e `cnpjValido(texto)`, que recebem o documento sem pontuação e devolvem se os dígitos verificadores conferem. O CNPJ aceita letras maiúsculas nas 12 primeiras posições; cada caractere vale o código ASCII menos 48, o que dá o mesmo resultado do cálculo antigo quando só há dígitos. Sequência de um caractere só (`00000000000`) é inválida. Nenhuma das duas lê planilha nem procura documento em texto.

### Guarda de dado pessoal (`test/dados-pessoais.test.js`)

Lê os arquivos **do índice do Git**, isto é, exatamente o que o commit vai levar (ADR-7). Três conferências:

1. **Lugar** (RF-08): planilha fora de `test/planilhas/` reprova.
2. **Leitura** (RF-08): o texto é decodificado como UTF-8 ou, com a marca de ordem de bytes, como UTF-16. Planilha que não se decodifica assim reprova. Fora de `test/planilhas/`, um arquivo binário só passa se for de um tipo de imagem ou de fonte conhecido.
3. **Conteúdo** (RF-09): procura CPF e CNPJ, com e sem pontuação, sem letra nem dígito colado, e reprova o válido que não está em `ficticios.js`. A mensagem traz `arquivo:linha` e o tipo do documento, nunca o número. O `pnpm-lock.yaml` fica de fora.

A busca e as três conferências são funções que recebem caminho e conteúdo; o teste as exercita com entradas montadas na hora e depois as aplica ao repositório. Um número válido de que um caso precise e que não esteja na lista é montado em pedaços, para não aparecer inteiro no arquivo.

### Guarda de impessoalidade (`test/impessoalidade.test.js`)

Usa a mesma lista de arquivos do índice e procura os padrões do RF-15. As exceções são os arquivos de autoria, licença e contato.

### Cadeia de suprimentos (`pnpm-workspace.yaml`, `dependabot.yml`, workflows)

O `pnpm-workspace.yaml` traz `minimumReleaseAge: 10080`; um aviso do `pnpm audit` aceito de propósito entra em `auditConfig.ignoreGhsas`, com o motivo e a condição de saída. O Dependabot cobre `npm` e `github-actions`, uma vez por semana, com `cooldown` de 7 dias e minor e patch agrupados por ecossistema (RF-12). O job `seguranca` roda `pnpm audit --audit-level high`. O `codeql.yml` analisa `javascript-typescript` e `actions` em push e PR na `main` e numa agenda semanal. O `dependency-review.yml` roda em PR com `fail-on-severity: high` (RF-11).

Todos os workflows usam `ubuntu-26.04`, `permissions: contents: read` no topo (o CodeQL acrescenta `security-events: write` no job) e `uses:` fixado por SHA com a versão em comentário (RF-10).

### Proteção da `main` (configuração do repositório)

O ruleset `proteger-main`, com alvo na branch padrão, exige PR com 0 aprovações, histórico linear e os checks `qualidade` e `seguranca`, e bloqueia deleção e force-push (RF-13). As configurações do repositório deixam só o squash ligado e apagam a branch depois do merge.

### Hooks do assistente de código (`.claude/`)

`PreToolUse` recusa a edição do `pnpm-lock.yaml`; `PostToolUse` roda o Prettier no arquivo editado; `Stop` roda ESLint e `tsc` quando há `.js` ou `.mjs` alterado (RF-16).

### Documentação

`README.md` (português) e `README.en.md` (inglês) têm as mesmas seções, na mesma ordem, e a linha de idioma logo abaixo do título. `CONTRIBUTING.md` traz o portão e a regra das planilhas; `SECURITY.md`, o relato privado de vulnerabilidade do GitHub; `docs/stack.md`, o mapa de cada tecnologia; `CLAUDE.md`, o projeto e os comandos; `specs/README.md`, as convenções e o roadmap. O modelo de issue de erro pede uma planilha inventada e tem uma caixa obrigatória: "não anexei dado de pessoa real" (RF-14).

## Interfaces

| Interface           | Contrato                                                                                                                          |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm format:check` | `prettier --check .`                                                                                                              |
| `pnpm format`       | `prettier --write .`; fora do portão                                                                                              |
| `pnpm lint`         | `eslint`                                                                                                                          |
| `pnpm typecheck`    | `tsc --noEmit`                                                                                                                    |
| `pnpm test`         | `node --test` sobre `test/**/*.test.js`                                                                                           |
| `cpfValido(texto)`  | `true` se são 11 dígitos com verificadores corretos                                                                               |
| `cnpjValido(texto)` | `true` se são 12 dígitos ou letras maiúsculas mais 2 dígitos, com verificadores corretos                                          |
| Checks do PR        | `qualidade` e `seguranca` (exigidos); `Analyze (javascript-typescript)`, `Analyze (actions)` e `dependency-review` (informativos) |

O `tsconfig.json` usa `target` e `lib` ES2024 mais DOM, `module: NodeNext`, `types: ["node"]`, `allowJs`, `checkJs`, `noEmit`, `strict`, `noUncheckedIndexedAccess` e `skipLibCheck`. O Prettier usa `printWidth: 100`, `trailingComma: "all"` e aspas duplas.

## ADRs

### ADR-1 — JavaScript puro com módulos ES, sem build

**Decisão.** O código do navegador é `.js` em `public/js/`, carregado por `<script type="module">`, sem empacotador nem transpilador.
**Alternativas.** (a) Vite ou outro empacotador; (b) TypeScript compilado.
**Porquê.** A página promete que a planilha não sai do computador. Quem quiser conferir abre o código no navegador e lê o mesmo arquivo do repositório.
**Trade-off.** Sem minificação; cada módulo é uma requisição.

### ADR-2 — Um motor só, em `public/js/motor/`, para a página e a linha de comando

**Decisão.** O motor mora dentro do que o site serve e usa apenas o que existe no navegador e no Node. A linha de comando importa os mesmos arquivos.
**Alternativas.** (a) O motor num pacote à parte, copiado para `public/` por um script; (b) um motor em cada linguagem.
**Porquê.** Dois motores dariam duas respostas para a mesma planilha, e uma cópia pede um passo de build e pode ficar velha.
**Trade-off.** O motor não usa os atalhos de cada ambiente, como o `fs` do Node: quem o chama entrega os bytes.

### ADR-3 — TypeScript só como verificador de JSDoc

**Decisão.** `tsc --noEmit` com `allowJs` e `checkJs`, em `strict` e `noUncheckedIndexedAccess`; os tipos moram no JSDoc.
**Alternativas.** (a) Sem verificação de tipos; (b) arquivos `.ts` com build.
**Porquê.** Dá a verificação de tipos sem quebrar o ADR-1.
**Trade-off.** JSDoc é mais verboso que a anotação em `.ts`.

### ADR-4 — Guardas no lint, com o núcleo do ESLint e uma regra local

**Decisão.** As proibições usam regras do núcleo do ESLint. Só o limite de pasta dos imports tem regra própria, `importar-so-de`, no repositório.
**Alternativas.** (a) Plugins de terceiros de segurança e de imports; (b) `no-restricted-syntax` com expressão regular sobre o texto do import; (c) só revisão de código.
**Porquê.** O núcleo não acrescenta dependência. Para os imports, a expressão regular não sabe onde o arquivo está: `../a.js` é certo numa subpasta do motor e errado na raiz dele. A regra resolve o caminho de verdade.
**Trade-off.** Uma regra a manter. O lint pega o uso direto, não o disfarçado; a barreira que vale no navegador é a CSP, que fica fora desta spec.

### ADR-5 — O cálculo dos dígitos verificadores nasce no motor

**Decisão.** `digitos.js` é o primeiro módulo do motor, e a guarda de dado pessoal o importa.
**Alternativas.** (a) Um cálculo só para o teste, em `test/ajudas/`; (b) uma biblioteca de validação.
**Porquê.** O motor vai precisar do mesmo cálculo, e duas cópias podem divergir. O módulo também dá ao isolamento do motor um arquivo real para proteger.
**Trade-off.** Um erro no cálculo afeta o motor e a guarda ao mesmo tempo. Por isso `digitos.test.js` confere exemplos com o resultado escrito à mão, e a guarda tem de achar um número válido plantado no próprio teste.

### ADR-6 — Só documento com dígito verificador válido reprova

**Decisão.** A guarda recusa CPF e CNPJ válidos fora da lista e deixa passar a sequência com verificador errado.
**Alternativas.** (a) Recusar toda sequência de 11 ou 14 dígitos; (b) procurar também nome, e-mail e telefone.
**Porquê.** Medido em 2026-12-22 sobre 3.956 arquivos de texto de 16 repositórios: nenhum alarme falso. Os 36 achados estavam todos num validador de CPF, onde são exemplos de verdade. A busca ampla de (a) teria apontado mais 68 sequências, todas com dígito verificador errado.
**Trade-off.** Um CPF que perdeu o zero à esquerda, com 10 dígitos, ou um nome de pessoa não são pegos pelo teste. A revisão do PR e o aviso do `CONTRIBUTING.md` cobrem esses casos.

### ADR-7 — As guardas de conteúdo leem o índice do Git, não a pasta

**Decisão.** A lista e o conteúdo vêm do índice (`git ls-files` e `git cat-file --batch`).
**Alternativas.** Ler os arquivos da pasta de trabalho.
**Porquê.** Num commit parcial, o que está na pasta e o que vai para o histórico são diferentes. Ler a pasta deixaria passar um número já corrigido no editor, mas ainda presente no que foi adicionado.
**Trade-off.** Rodado à mão, o teste só vê o que já passou por `git add`. No hook e no CI, isso é justamente o que importa.

### ADR-8 — A saída do teste nunca traz o número

**Decisão.** A mensagem de falha diz o arquivo, a linha e o tipo do documento.
**Alternativas.** Mostrar o número inteiro ou mascarado.
**Porquê.** O log do CI de um repositório público é público: mostrar o número o publicaria de novo.
**Trade-off.** Quem corrige precisa abrir a linha indicada.

### ADR-9 — O `pnpm install` liga o hook de pre-commit

> **Mudou na spec 007 (2026-12-26):** o script passou a se chamar `pnpm:devPreinstall`. O motivo está nos desvios do [design dela](../007-linha-de-comando/design.md).

**Decisão.** O script `prepare` roda `git config core.hooksPath .githooks` no clone. Fora de um clone do Git, ele não faz nada e não falha.
**Alternativas.** (a) Só documentar o comando no `CONTRIBUTING.md`; (b) uma dependência como o Husky.
**Porquê.** O CI só acusa um dado pessoal depois do push, quando ele já está público. A barreira que evita o dano é a local, e ela não pode depender de alguém lembrar de um comando.
**Trade-off.** A instalação muda uma configuração do clone, só dele. O `CONTRIBUTING.md` diz isso e mostra como desligar.

### ADR-10 — CodeQL e `dependency-review` informam, não bloqueiam

**Decisão.** Só `qualidade` e `seguranca` são checks exigidos no ruleset.
**Alternativas.** Exigir também o CodeQL e o `dependency-review`.
**Porquê.** Um alerta novo, de uma regra nova ou de um CVE recém-publicado, travaria até o PR que o conserta.
**Trade-off.** Um alerta pode ser ignorado no merge; a aba de segurança o mantém à vista.

### ADR-11 — `pnpm audit` falha só a partir de `high`

**Decisão.** O job `seguranca` roda `pnpm audit --audit-level high`.
**Alternativas.** (a) O nível padrão, que falha em qualquer aviso; (b) `critical`.
**Porquê.** Todas as dependências são de desenvolvimento e nenhuma chega ao navegador.
**Trade-off.** Um aviso `moderate` passa sem bloquear; o Dependabot ainda o propõe.

### ADR-12 — Repositório público desde o primeiro commit

**Decisão.** O repositório nasce público, com as guardas de conteúdo no primeiro PR.
**Alternativas.** Nascer privado e abrir depois.
**Porquê.** Abrir depois exige revisar o histórico inteiro; nascer público põe as salvaguardas no lugar antes do primeiro push.
**Trade-off.** Nada do histórico se desfaz: o cuidado vem antes de cada push.

## Impacto no código existente

Não há código existente: esta spec cria o repositório.

## Riscos

- **Um commit pode pular o hook**, com `--no-verify` ou sem ter rodado o `pnpm install`. O CI acusa, mas depois do push. O `CONTRIBUTING.md` explica o motivo da guarda, e a pasta `test/planilhas/` é o único lugar em que o Git aceita planilha sem `--force`.
- **As guardas de conteúdo dependem do Git.** Numa pasta sem `.git` (um zip baixado) elas são puladas, com o motivo na saída. No CI, a falta do Git reprova em vez de pular.
- **Uma regra de lint mal escrita pode recusar tudo ou nada.** Cada regra tem um caso que deve falhar e um que deve passar, e o teste confere o nome da regra que disparou.
- **O bloco do motor pode perder as proibições do site**, porque o ESLint substitui as opções. O teste repete os casos do RF-03 ao RF-06 com um arquivo de dentro do motor.
- **Versão recém-publicada nas Actions.** O pin por SHA não tem espera automática; a versão escolhida tem pelo menos 7 dias.

## Estratégia de testes

Pontos de encaixe:

| Ponto                                                                                  | O que pega                                                                                   | O que deixa passar                                       |
| -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| API `ESLint` com `lintText`, a configuração real e caminhos em `public/js/` e no motor | regra removida, enfraquecida ou aplicada à pasta errada; regra que recusa o código permitido | uso disfarçado (ADR-4)                                   |
| `cpfValido` e `cnpjValido`                                                             | peso errado, resto mal tratado, letra mal convertida, sequência repetida aceita              | nada além do cálculo: não sabe se o documento existe     |
| Conferências de lugar, leitura e conteúdo, com caminho e bytes montados no teste       | planilha fora do lugar, formato ilegível, documento desconhecido, número vazado na mensagem  | documento sem 11 ou 14 posições, nome, e-mail e telefone |
| As mesmas conferências sobre o índice do Git                                           | o que está prestes a ser versionado                                                          | o que ainda não passou por `git add`                     |
| `git check-ignore` com um caminho de cada extensão                                     | extensão que falta no `.gitignore`, ou `test/planilhas/` ignorada por engano                 | arquivo adicionado com `--force` (pego pelo teste acima) |
| Os scripts de `.claude/hooks/` com o evento pelo stdin                                 | lock editado à mão, arquivo sem formatação, comando que aponta para script que não existe    | mudança no formato do evento do assistente               |
| Títulos de `README.md` e `README.en.md`                                                | seção que falta, sobra ou troca de ordem em um dos dois; linha de idioma ausente             | tradução errada                                          |

- **Tudo é teste de unidade**, sem rede nem relógio.
- **Controle positivo de cada teste negativo:**
  - no lint, o trecho permitido passa sem mensagem, e o recusado dispara a regra esperada, não outra;
  - na guarda de dado pessoal, o teste confirma que a lista do índice não está vazia e contém o `README.md`, e que um número válido montado na hora é encontrado;
  - na mensagem sem o número, o teste confere antes que a falha aconteceu e que a mensagem traz o arquivo e a linha.
- **Visto falhando:** cada guarda é sabotada uma vez antes de entrar (a regra retirada da configuração, a extensão apagada do `.gitignore`, o peso trocado no cálculo, um número plantado num arquivo adicionado). O PR registra a sabotagem e o resultado.

## Desvios

1. **`scripts/ligar-hook.mjs` no lugar de um comando no `prepare`** (ADR-9): o `git config` sozinho, rodado num zip baixado para dentro de outro repositório, mudaria a configuração desse outro. O script só age quando há `.git` na própria pasta do projeto e, sem o Git na máquina, avisa e deixa a instalação seguir.
2. **Testes do que sustenta as guardas** (RF-01, RF-09): `test/ligar-hook.test.js` e `test/arquivos-versionados.test.js`, com `test/ajudas/repositorio-temporario.js`, que cria um repositório descartável sem as variáveis nem a configuração do Git da máquina. Só acrescenta.
3. **Extensões de planilha nas duas caixas** (RF-08): o `.gitignore` escreve `*.[cC][sS][vV]`, porque no Linux `*.csv` não casa com `CLIENTES.CSV`. O `.gitattributes` tira `test/planilhas/` da conversão de fim de linha, que faz parte do caso de teste.
4. **Teste de impessoalidade fora da própria varredura** (RF-15): o `test/impessoalidade.test.js` cita os padrões nos casos e não confere a si mesmo. A pasta de usuário é acusada com qualquer nome, no Windows, no macOS e no Linux; só o `voce` dos exemplos passa.
5. **Raiz dos imports do site em `public/`, não em `public/js/`** (RF-03): o requisito aceita o import de qualquer módulo de `public/`. A do motor continua `public/js/motor/`.
6. **Console na `no-restricted-globals`, não na `no-console`** (RF-05): a `no-console` não vê `window.console.log()` nem `const { log } = console`, e não aceita mensagem própria.
7. **Globais da página num bloco que exclui o motor** (RF-07): no ESLint, os `globals` de dois blocos se somam, ao contrário das opções das regras. Dados ao site inteiro, eles deixariam `document` conhecido no motor.
8. **Lista do motor com os cinco nomes do RF-07** (`document`, `window`, `navigator`, `process` e `Buffer`): o `no-undef` só vê o nome solto, e `globalThis.document` passaria. O nome solto de quatro deles rende duas mensagens, a do `no-undef` e a que diz o motivo.
9. **Comentário não desliga guarda** (RF-03 a RF-07): `noInlineConfig` em `public/**` ignora o `eslint-disable` e a declaração de global feita no arquivo. É o que a decisão resolvida 3 pede: liberar uma guarda exige mudar a configuração.
10. **Alcance `public/**`, sem extensão** (RF-03 a RF-07): um `.mjs` em `public/` também leva as guardas. O `sendBeacon` é recusado em qualquer objeto, e não só no `navigator` escrito direto.
11. **O nome do arquivo também é conferido** (RF-09, ADR-8): um documento válido desconhecido no caminho reprova, e a mensagem o troca pelo tipo entre colchetes (`docs/[CPF].md`). Sem isso, a própria indicação do arquivo mostraria o número.
12. **O escape de quebra de linha não conta como letra colada** (RF-09): num teste, um CSV costuma ser escrito como texto entre aspas, com `\n` antes do número. A busca aceita `\n`, `\r` e `\t` como começo; qualquer outra letra ou dígito colado continua fora.
13. **Byte zero reprova a leitura** (RF-08): UTF-16 sem a marca de ordem de bytes se decodifica como UTF-8 sem erro, com um byte zero entre as letras, e o número passaria sem ser visto.
14. **`no-restricted-syntax` para o `document` que vem do objeto global** (RF-04, RF-06): a `no-restricted-properties` compara só o nome solto, e `window.document.cookie` e `window.document.write()` passariam. Dois seletores do núcleo do ESLint cobrem as três propriedades, sem recusar um campo `cookie` ou um `write` de outro objeto.
15. **`dependency-review` nos três escopos** (RF-11): o padrão da Action olha só as dependências de produção, e aqui todas são de desenvolvimento. O `fail-on-scopes` inclui `development` e `unknown`.

## Notas de implementação

- **Etapa 1 (2026-12-22).** Versões resolvidas com a espera de 7 dias: `eslint` 10.17.0, `@eslint/js` 10.0.1, `globals` 17.15.0, `prettier` 3.10.3, `typescript` 7.0.2 e `@types/node` 26.6.12. A `globals` 17.15.1, publicada na véspera, e a `typescript` 7.1.2, de cinco dias antes, ficaram de fora como o RNF-04 pede.
- O script `test` passa o padrão `test/**/*.test.js` ao `node --test`: sem ele, o Node toma por teste todo `.js` de `test/`, inclusive os de `test/ajudas/`.
- O `pnpm install` só roda o `prepare` quando tem o que instalar. Num clone com as dependências já em dia, `pnpm run prepare` liga o hook.
- **Clone novo, ensaiado:** `pnpm install --frozen-lockfile` ligou o hook e não mudou nenhum arquivo; um `.js` mal formatado teve o commit recusado no Prettier; um nome adicionado e depois apagado só na pasta teve o commit recusado no teste; `git commit <arquivo>`, que usa um índice temporário, passou com o arquivo limpo; e um `package.json` fora de sincronia com o lock parou a instalação.
- **Sabotagens:** 43, uma por vez e desfeitas, todas vermelhas, e cada um dos 34 testes ficou vermelho em pelo menos uma. Na leitura do índice (8): conteúdo trocado, posição errada entre objetos, caminho escapado, teto de saída do Node, lista errada, lista vazia, pulo sem motivo e pulo no CI. No hook (3): outra pasta, sem conferir o `.git` e sem o aviso. Na impessoalidade (32): cada comando, cada tipo de pasta e cada padrão retirado ou alargado, o número da linha e as exceções de autoria. À parte, um arquivo com uma linha por padrão, adicionado e já limpo na pasta, foi acusado nas seis linhas.
- Sem `.git`, os testes que leem o repositório são pulados com o motivo; com `CI` definida, a falta do `.git` derruba o teste.
- **Etapa 2 (2026-12-22).** `test/guardas-lint.test.js` tem 149 testes e roda em menos de um segundo: cada trecho recusado é conferido na página e no motor. A `importar-so-de` resolve a origem com a classe `URL`, como o navegador, e por isso vê o `%2e%2e` que faz o papel de `..`; caminho a partir da raiz (`/js/a.js`) é recusado, porque o Node o procuraria na raiz do disco.
- **Sabotagens da Etapa 2:** 74, uma por vez e desfeitas, todas vermelhas, e cada um dos 149 testes ficou vermelho em pelo menos uma. Na configuração (60): cada nome e cada propriedade retirados, cada regra retirada ou rebaixada a aviso, o objeto global sem conferir, a lista do site esquecida no motor e a do motor aplicada ao site, os globais e as raízes trocados, as pastas alargadas ou encolhidas e o comentário aceito. Na regra dos imports (14): cada tipo de nó, o caminho relativo, a resolução do endereço, a barra no fim da pasta, o texto fixo e a recusa de tudo.
- **Etapa 3 (2026-12-22).** `test/digitos.test.js` tem 23 testes e `test/dados-pessoais.test.js`, 54. Os verificadores esperados saíram de uma conta à parte, e os exemplos vêm partidos em base e verificadores: nenhum documento válido fora dos fictícios aparece inteiro. O `.gitignore` é testado numa cópia, num repositório temporário com `core.ignorecase` desligado, para o resultado ser o do Linux em qualquer máquina.
- **Sabotagens da Etapa 3:** 126, uma por vez e desfeitas, todas vermelhas, e cada um dos 77 testes ficou vermelho em pelo menos uma. No cálculo (42): cada peso, o tratamento do resto, o valor da letra, cada verificador sem conferir, o formato e a sequência repetida. Nos fictícios (4), no `.gitignore` (9) e na leitura do índice (1). Na guarda (70): cada extensão, cada codificação, cada parte dos dois padrões, a lista de fictícios, a linha, o lockfile, o nome do arquivo e o número na mensagem. Duas passaram na primeira rodada, as que aceitavam um dígito a mais, porque o caso escolhido já era recusado pelos verificadores; o caso foi trocado.
- **Ensaio num clone:** o `git add .` não levou a planilha; adicionada à força, ela reprovou pelo lugar e pelo CPF; um número adicionado e corrigido só na pasta reprovou, e passou depois de adicionada a correção; um `.xlsx` em `test/planilhas/` reprovou. O número não apareceu em nenhuma saída.
- **Etapa 4 (2026-12-22).** Os comandos do `settings.json` usam `command` com `args`, sem shell: o mesmo comando vale no Windows, no macOS e no Linux, sem aspas em volta do caminho. O `validar.mjs` responde em JSON, e não pela saída 2, porque no evento `Stop` um relatório com "No such file" faria a saída 2 ser tomada por script ausente. Se o erro continua depois de uma volta, ele avisa e deixa o turno terminar.
- O `validar.mjs` lê o `git status` com `-z`: sem ele, o nome com espaço ou acento vem entre aspas e não termina na extensão.
- `test/hooks.test.js` tem 36 testes e leva cerca de sete segundos. Os scripts rodam numa cópia, num repositório temporário, com o Prettier de verdade e o ESLint e o `tsc` falsos; à parte, um teste confere que os três binários instalados estão onde os hooks os procuram.
- **Sabotagens da Etapa 4:** 55, uma por vez e desfeitas, todas vermelhas, e cada um dos 36 testes ficou vermelho em pelo menos uma. No `settings.json` (5), nas ferramentas comuns (19), no `proteger-gerados.mjs` (9), no `formatar.mjs` (4) e no `validar.mjs` (18).
- **Ensaio com o assistente:** a edição do `pnpm-lock.yaml` foi recusada com a orientação, e um `.js` gravado sem formatação saiu formatado. À parte, o `validar.mjs`, chamado à mão com um erro de lint e um de tipo no projeto, devolveu os dois no pedido de correção.
- **Etapa 5 (2026-12-22).** Actions fixadas, cada SHA igual ao da tag e com a idade da versão no dia: `actions/checkout` 7.0.1 (155 dias), `actions/setup-node` 7.2.0 (20), `pnpm/action-setup` 6.1.1 (49), `github/codeql-action` 4.39.7 (8) e `actions/dependency-review-action` 5.0.1 (34).
- O job `seguranca` não instala as dependências: o `pnpm audit` lê só o lockfile, e assim nenhum código de pacote roda nele. Conferido numa pasta só com o `package.json`, o lockfile e o `pnpm-workspace.yaml`. Como controle, um projeto descartável com o `lodash` 4.17.15 fez o mesmo comando sair com erro.
- **Workflows conferidos na máquina:** os quatro arquivos passam no schema publicado, o `zizmor` não tem achado no modo `pedantic`, e o `actionlint` só estranha o rótulo `ubuntu-26.04`, que falta na lista da versão usada (1.7.12).
- **Etapa 6 (2026-12-22).** O `test/readmes.test.js` traz a lista de seções em pares, português e inglês: comparar só os níveis dos títulos deixaria passar duas seções trocadas de lugar. Ele lê o índice do Git, como as guardas de conteúdo, e por isso um README adicionado sem o outro também reprova.
- O título dos README leva um emoji no lugar do ícone, que sai com o desenho da página (decisão resolvida 6). O README não tem seção de uso, de comparação nem de limites, porque ainda não há produto a descrever (RF-14).
- **Sabotagens da Etapa 6:** 10, uma por vez, num clone descartável, todas vermelhas, e cada um dos 4 testes ficou vermelho em pelo menos uma: seção retirada de cada README, seção a mais, duas trocadas, nível trocado, linha de idioma ausente, com o destino errado e fora do lugar, comentário de bloco de código tomado por título e README fora do índice.
- **Documentos conferidos na máquina:** os formulários de issue e o `config.yml` passam nos schemas publicados, e os 39 links internos da documentação, âncoras inclusive, levam a algo que existe.
- **Etapa 7 (2026-12-22).** Antes do primeiro push, as guardas de dado pessoal e de impessoalidade rodaram sobre o índice de cada commit da branch, e não só do último; como controle, um CPF válido plantado reprovou. A busca de segredos no histórico, a análise estática, a dos workflows e o `pnpm audit` não acharam nada, e todo commit usa o endereço noreply do GitHub.
- **Conferência de cada RF e RNF:** achou os desvios 14 e 15 e o link de sessão na forma `session_`, que o teste de impessoalidade deixava passar (RF-15). Os casos novos falharam com o código anterior.
- **Sabotagens da Etapa 7:** 10, uma por vez, em clones descartáveis, todas vermelhas: cada propriedade retirada dos seletores, os seletores alargados, a regra retirada e rebaixada a aviso, e cada separador do link de sessão.
- **Checks exigidos:** `qualidade` e `seguranca` entram no ruleset presos ao app do GitHub Actions, e não só ao nome: um status com o mesmo nome publicado por outro app não vale (RF-13).
