---
feature: Fundação, com página sem build, guardas de privacidade, portão de qualidade e CI
status: concluído
date: 2026-12-22
related:
  - 001-fundacao/requirements.md
  - 001-fundacao/design.md
origin: concepção
---

# 001 — Fundação — Tasks

"Portão", nas etapas abaixo, é `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test`, com o resultado anotado ao executar.

## Etapa 0 — Repositório no GitHub

Bloqueada por: nenhuma.

- [x] GitHub: repositório público `rastrodado` criado com a licença Apache-2.0 e o README gerados pelo próprio GitHub; esse commit é a base do primeiro PR. — RNF-07, RNF-09, ADR-12
- [x] Configurações do repositório: só o squash ligado, branch apagada depois do merge, relato privado de vulnerabilidade, secret scanning com push protection, alertas e atualizações de segurança do Dependabot, e Actions com SHA obrigatório e permissão de leitura por padrão. — RF-13, RNF-08
- [x] Ruleset `proteger-main` na branch padrão: PR obrigatório com 0 aprovações, histórico linear, sem deleção nem force-push, ainda sem checks exigidos (eles entram na Etapa 7). — RF-13
- [x] Portão da etapa: cada configuração conferida pela API do GitHub. — 2026-12-22: público, Apache-2.0, só squash, branch apagada no merge, relato privado, secret scanning e push protection, alertas e correções do Dependabot, SHA obrigatório nas Actions e token só de leitura; ruleset `proteger-main` ativo com `deletion`, `non_fast_forward`, `required_linear_history` e `pull_request`.

## Etapa 1 — Portão local e impessoalidade

Bloqueada por: Etapa 0.

- [x] `package.json`: `type: module`, `private`, `license`, `author`, `engines.node >=26` (hoje `>=24`, PR #62), `packageManager pnpm@12.29.0`, os scripts da seção Interfaces do design e as `devDependencies` (`eslint`, `@eslint/js`, `globals`, `prettier`, `typescript`, `@types/node`), sem `dependencies`. — RF-01, RNF-01, RNF-05, RNF-06, ADR-1
- [x] `pnpm-workspace.yaml` com `minimumReleaseAge: 10080`, e o `pnpm-lock.yaml` gerado por `pnpm install`. — RF-02, RNF-04
- [x] `.gitignore`: dependências, caches, cobertura, `.env`, `.env.*` e as extensões de planilha do RF-08, com a exceção de `test/planilhas/`; `.gitattributes`. — RF-08, RNF-07
- [x] `.prettierrc.json`, `.prettierignore`, `tsconfig.json` e `eslint.config.mjs` com o bloco geral (`@eslint/js` recomendado e `globals.node` fora de `public/`). — RF-01, RNF-02, ADR-3
- [x] `.githooks/pre-commit` com os quatro comandos do portão, executável no Git, e o script `prepare` (hoje `pnpm:devPreinstall`, PR #66) que o liga no `pnpm install` e não falha fora de um clone. — RF-01, ADR-9
- [x] `test/ajudas/arquivos-versionados.js`: lista e conteúdo do índice do Git, com o pulo justificado sem `.git` e a falha no CI. — RF-09, ADR-7
- [x] `test/impessoalidade.test.js`: os padrões do RF-15 sobre o índice, as exceções de autoria e o controle positivo de cada padrão; visto falhando com um padrão proibido num arquivo adicionado e depois retirado. — RF-15, RNF-03
- [x] Portão; um clone novo com `pnpm install --frozen-lockfile` sai com o hook ligado e o lock inalterado; um commit com erro de formatação é abortado pelo hook. — RF-01, RF-02 — 2026-12-22: 34 passaram, nenhum pulado; Prettier, ESLint e `tsc` limpos; hook ligado, lock inalterado e commit recusado no clone.

## Etapa 2 — Guardas do código

Bloqueada por: Etapa 1.

- [x] `eslint/importar-so-de.mjs`: a regra que resolve cada `import`, `import()` e reexport e recusa o que sai da pasta dada. — RF-03, RF-07, ADR-4
- [x] `eslint.config.mjs`: bloco `public/**/*.js` com as proibições de rede, armazenamento, console, HTML a partir de texto e código montado de texto, cada uma com a mensagem que diz o motivo ou o que usar no lugar. — RF-03, RF-04, RF-05, RF-06
- [x] `eslint.config.mjs`: bloco `public/js/motor/**/*.js` com os globais comuns ao navegador e ao Node, `navigator` proibido, a raiz do motor nos imports e as listas do site repetidas por constante. — RF-07, ADR-2
- [x] `test/guardas-lint.test.js`: para cada regra, um trecho que falha (conferindo o `ruleId` e a linha) e um que passa; os casos do RF-03 ao RF-06 rodam também com um arquivo do motor; `console` e rede em `test/` não disparam; visto falhando com cada regra retirada. — RF-03, RF-04, RF-05, RF-06, RF-07, RNF-03
- [x] Portão. — 2026-12-22: 183 passaram, nenhum pulado; Prettier, ESLint e `tsc` limpos; um arquivo de verdade em `public/js/motor/` com rede e `document` fez o `pnpm lint` falhar.

## Etapa 3 — Repositório sem dado pessoal

Bloqueada por: Etapa 2.

- [x] `public/js/motor/digitos.js`: `cpfValido` e `cnpjValido`, com o CNPJ alfanumérico e a recusa de sequência repetida. — RF-09, ADR-5
- [x] `test/digitos.test.js`: exemplos com o resultado escrito à mão, nos dois formatos de CNPJ, cada dígito verificador errado por vez, letra minúscula, tamanho errado e sequência repetida; visto falhando com um peso trocado e com a regra do resto alterada. — RF-09, RNF-03
- [x] `test/ajudas/ficticios.js`: os quatro números do design, com um teste que confere que cada um é válido. — RF-09
- [x] `test/dados-pessoais.test.js`: as conferências de lugar, leitura e conteúdo, primeiro com entradas montadas no teste (UTF-8, UTF-16, binário, com e sem pontuação, número colado a outros dígitos) e depois sobre o índice; a mensagem sem o número; `git check-ignore` para cada extensão, dentro e fora de `test/planilhas/`. — RF-08, RF-09, ADR-6, ADR-7, ADR-8
- [x] Visto falhando: uma extensão apagada do `.gitignore`, uma planilha adicionada à força, um número válido plantado num arquivo adicionado e depois corrigido só na pasta, e a mensagem alterada para trazer o número. Nada disso chega a um commit. — RF-08, RF-09
- [x] Portão. — 2026-12-22: 260 passaram, nenhum pulado; Prettier, ESLint e `tsc` limpos.

## Etapa 4 — Hooks do assistente de código

Bloqueada por: Etapa 1.

- [x] `.claude/hooks/ferramentas.mjs`, `proteger-gerados.mjs`, `formatar.mjs` e `validar.mjs`, criados antes do `settings.json`. — RF-16
- [x] `.claude/settings.json`: `PreToolUse` e `PostToolUse` com o matcher `Edit|Write`, e `Stop`, com os comandos a partir de `$CLAUDE_PROJECT_DIR`. — RF-16
- [x] `test/hooks.test.js`: os scripts com o evento pelo stdin e os comandos do `settings.json` apontando para arquivos que existem; visto falhando com cada proteção retirada. — RF-16, RNF-03
- [x] Portão. — 2026-12-22: 296 passaram, nenhum pulado; Prettier, ESLint e `tsc` limpos.

## Etapa 5 — CI e cadeia de suprimentos

Bloqueada por: Etapa 1.

- [x] `.github/workflows/ci.yml`: jobs `qualidade` (o portão depois de `pnpm install --frozen-lockfile`) e `seguranca` (`pnpm audit --audit-level high`), em PR, push na `main` e disparo manual. — RF-02, RF-10, ADR-11
- [x] `.github/workflows/codeql.yml` (`javascript-typescript` e `actions`; push, PR e agenda semanal) e `.github/workflows/dependency-review.yml` (PR, `fail-on-severity: high`). — RF-11, ADR-10
- [x] `.github/dependabot.yml`: `npm` e `github-actions`, semanal, `cooldown` de 7 dias, minor e patch agrupados. — RF-12, RNF-04
- [x] Cada SHA das Actions conferido contra a tag e com pelo menos 7 dias de publicação; `ubuntu-26.04`, `contents: read` e `timeout-minutes` em todo workflow. — RF-10, RNF-04
- [x] Portão, e `pnpm audit --audit-level high` rodado na máquina. — RF-10 — 2026-12-22: 296 passaram, nenhum pulado, com `CI` definida; Prettier, ESLint e `tsc` limpos; auditoria sem vulnerabilidade conhecida.

## Etapa 6 — Documentação

Bloqueada por: Etapa 2, Etapa 3, Etapa 4, Etapa 5.

- [x] `README.md` e `README.en.md`: as mesmas seções na mesma ordem, a linha de idioma abaixo do título e só o que já existe descrito como pronto. — RF-14
- [x] `test/readmes.test.js`: títulos dos dois READMEs em paralelo e a linha de idioma; visto falhando com uma seção retirada de um deles. — RF-14, RNF-03
- [x] `CONTRIBUTING.md`: o portão, o hook ligado pelo `pnpm install` e como desligá-lo, a regra das planilhas e dos números fictícios com o motivo, e os testes vistos falhando. — RF-14, ADR-9
- [x] `SECURITY.md` (relato privado de vulnerabilidade) e `CODE_OF_CONDUCT.md`. — RF-14
- [x] `.github/ISSUE_TEMPLATE/` (erro, sugestão, pergunta e `config.yml`) e `.github/pull_request_template.md`; o modelo de erro pede planilha inventada e traz a caixa obrigatória sobre dado de pessoa real. — RF-14
- [x] `docs/stack.md`, `CLAUDE.md` e `specs/README.md` (convenções, fluxo e roadmap com a 001). — RF-14
- [x] Portão, com as guardas de conteúdo passando sobre a documentação nova. — RF-09, RF-15 — 2026-12-22: 300 passaram, nenhum pulado; Prettier, ESLint e `tsc` limpos.

## Etapa 7 — Revisão de segurança, primeiro push e checks exigidos

Bloqueada por: Etapa 6.

- [x] Revisão de segurança na máquina, antes do primeiro push: nenhum segredo, dado real ou arquivo privado em nenhum commit da branch, e commits com o endereço noreply do GitHub. — RNF-07, ADR-12
- [x] Branch enviada e PR aberto contra a `main`; `qualidade`, `seguranca`, CodeQL e `dependency-review` rodam no PR. — RF-10, RF-11
- [x] Ruleset `proteger-main`: `qualidade` e `seguranca` exigidos, com os nomes lidos dos checks do PR. — RF-13, ADR-10
- [x] Conferência de cada RF e RNF contra o que foi entregue; desvios e notas de implementação no `design.md`; `status: concluído` nos três arquivos e no roadmap. — RF-14
- [x] Portão num clone limpo e CI verde no último commit do PR. — RF-01, RF-02, RF-10 — 2026-12-22: 310 passaram, nenhum pulado; Prettier, ESLint e `tsc` limpos; no CI, 309 passaram e um foi pulado, o da letra de unidade, que só existe no Windows.
