---
feature: Fundação, com página sem build, guardas de privacidade, portão de qualidade e CI
status: em andamento
date: 2026-12-22
related: []
origin: concepção
---

# 001 — Fundação — Requisitos

## Contexto e problema

O Rastrodado será uma página em que a pessoa abre uma planilha (CSV ou XLSX) e vê em quais colunas há dado pessoal brasileiro e de quantas pessoas. A planilha é lida no navegador e não sai do computador. O mesmo motor de leitura e reconhecimento servirá a uma ferramenta de linha de comando.

Antes da primeira funcionalidade, o projeto precisa de um chão: código que o navegador carrega sem build, uma sequência de qualidade que significa o mesmo no computador e no CI, e uma cadeia de suprimentos que não aceita versão recém-publicada.

Três erros custariam mais caro aqui do que em outros sites, e a fundação existe para barrá-los desde o primeiro arquivo:

- **O conteúdo da planilha sair da página**, por uma conexão de rede, por um valor guardado no navegador ou por um registro no console.
- **O dado de alguém entrar no repositório.** O projeto é testado com planilhas o tempo todo, e o histórico de um repositório público não se desfaz.
- **A página e a linha de comando darem respostas diferentes** para a mesma planilha, porque o motor se misturou à tela.

## Objetivos

- Um **site sem build**: o `.js` do repositório é o que o navegador executa.
- **Uma sequência de qualidade** (Prettier, ESLint, `tsc` em modo `strict` e `node --test`) igual no hook de pre-commit e no CI.
- **Guardas de privacidade no lint**: em `public/**`, nada de rede, de armazenamento no navegador, de console nem de HTML montado a partir de texto.
- **Motor isolado**: `public/js/motor/` roda igual no navegador e no Node.
- **Repositório sem dado pessoal**: planilha fora do lugar e documento válido desconhecido reprovam o portão.
- **Higiene de cadeia de suprimentos**: lockfile, espera de 7 dias para versão nova, Dependabot, `pnpm audit`, CodeQL, `dependency-review` e Actions fixadas por SHA.
- **Proteção da `main`**: PR obrigatório, só squash, histórico linear e os checks de qualidade exigidos.
- **Documentação para quem clona**, em português e em inglês, com a impessoalidade guardada por teste.

## Não-objetivos

- A página, os leitores de CSV e de XLSX, o reconhecimento de documentos e a linha de comando.
- Testes em navegador: não há tela nesta spec.
- Hospedagem, domínio, política de segurança de conteúdo (CSP), cabeçalhos HTTP e Lighthouse.
- Ícone e imagem de social preview.
- OpenSSF Scorecard.
- Versão numerada e `CHANGELOG`: nada é publicado como pacote nesta spec.

## Personas

- Como **mantenedor**, quero um portão local e um CI que concordem, para que um check verde signifique o mesmo que um clone limpo.
- Como **contribuidor**, quero saber pelos comandos documentados se a minha mudança passa, e ser avisado antes do commit se eu deixar uma planilha de verdade no meio dos arquivos.
- Como **pessoa que cuida de uma planilha com dados de clientes**, quero que o código não tenha como enviar nem guardar o que eu abrir, para poder usar a página sem depender de promessa.

## Requisitos funcionais

### Portão e ambiente

### RF-01 — Rodar o portão de qualidade antes de cada commit

- **Given** um clone com as dependências instaladas
  **When** se roda `pnpm format:check`, `pnpm lint`, `pnpm typecheck` e `pnpm test`, nessa ordem
  **Then** cada etapa sai com código 0, e é exatamente a sequência do hook `.githooks/pre-commit` e do job `qualidade` do CI.
- **Given** o hook ligado com `git config core.hooksPath .githooks`
  **When** uma etapa falha
  **Then** o commit é abortado e a etapa que falhou aparece na saída.

### RF-02 — Reproduzir o ambiente a partir do lock

- **Given** um clone novo com o Node e o pnpm das versões declaradas
  **When** se roda `pnpm install --frozen-lockfile`
  **Then** o ambiente sai do `pnpm-lock.yaml`, sem alterá-lo.
- **Given** um `pnpm-lock.yaml` que não bate com o `package.json`
  **When** o CI instala as dependências
  **Then** o job falha antes de rodar qualquer verificação.

### Guardas de privacidade

### RF-03 — Recusar conexão de rede no código da página

- **Given** um arquivo em `public/**` que usa `fetch`, `XMLHttpRequest`, `WebSocket`, `WebTransport`, `EventSource`, `RTCPeerConnection` ou `navigator.sendBeacon`, ou que importa um módulo de outro endereço
  **When** se roda `pnpm lint`
  **Then** o lint falha, apontando o arquivo, a linha e a regra.
- **Given** um arquivo em `public/**` que importa outro módulo de `public/` por caminho relativo
  **When** se roda `pnpm lint`
  **Then** o lint passa.

### RF-04 — Recusar armazenamento no navegador

- **Given** um arquivo em `public/**` que usa `localStorage`, `sessionStorage`, `indexedDB`, `caches`, `document.cookie` ou `cookieStore`
  **When** se roda `pnpm lint`
  **Then** o lint falha, apontando o arquivo, a linha e a regra.

### RF-05 — Recusar registro no console

- **Given** um arquivo em `public/**` que chama qualquer método de `console`
  **When** se roda `pnpm lint`
  **Then** o lint falha, apontando o arquivo, a linha e a regra.
- **Given** um arquivo de `scripts/` ou de `test/` que chama `console.log`
  **When** se roda `pnpm lint`
  **Then** o lint passa.

### RF-06 — Recusar HTML montado a partir de texto

- **Given** um arquivo em `public/**` que usa `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `setHTMLUnsafe`, `parseHTMLUnsafe`, `createContextualFragment`, `srcdoc`, `document.write` ou `document.writeln`
  **When** se roda `pnpm lint`
  **Then** o lint falha, apontando o arquivo, a linha e a regra.
- **Given** um arquivo em `public/**` que monta a interface com `createElement` e `textContent`
  **When** se roda `pnpm lint`
  **Then** o lint passa.

### RF-07 — Manter o motor isolado da tela e do Node

- **Given** um arquivo em `public/js/motor/**` que usa `document`, `window` ou `navigator`, que usa `process` ou `Buffer`, ou que importa um módulo do Node, um pacote ou um arquivo de fora de `public/js/motor/`
  **When** se roda `pnpm lint`
  **Then** o lint falha, apontando o arquivo, a linha e a regra.
- **Given** um arquivo em `public/js/motor/**` que usa `Blob`, `TextDecoder` ou `DecompressionStream`, que existem no navegador e no Node
  **When** se roda `pnpm lint`
  **Then** o lint passa.

### Repositório sem dado pessoal

### RF-08 — Recusar planilha fora da pasta de teste

- **Given** um arquivo `.csv`, `.tsv`, `.xls`, `.xlsx`, `.xlsm` ou `.ods` fora de `test/planilhas/`
  **When** se roda `git add .`
  **Then** o Git ignora o arquivo.
- **Given** uma dessas planilhas adicionada à força
  **When** se roda `pnpm test`
  **Then** o teste falha, apontando o caminho.
- **Given** uma planilha versionada em `test/planilhas/` num formato cujo conteúdo o teste do RF-09 não sabe ler
  **When** se roda `pnpm test`
  **Then** o teste falha, apontando o caminho: nenhuma planilha entra sem ter o conteúdo conferido.

### RF-09 — Recusar documento válido que não seja fictício conhecido

- **Given** um arquivo de texto versionado com um CPF ou um CNPJ de dígitos verificadores corretos, com ou sem pontuação, que não está na lista de números fictícios do projeto
  **When** se roda `pnpm test`
  **Then** o teste falha, apontando o arquivo e a linha, **sem escrever o número** na saída.
- **Given** um número da lista de fictícios, ou uma sequência de 11 ou 14 dígitos com dígito verificador errado
  **When** se roda `pnpm test`
  **Then** o teste passa.
- **Given** o `pnpm-lock.yaml`, que é gerado e só traz versões e resumos criptográficos
  **When** o teste escolhe os arquivos
  **Then** ele fica de fora.

### CI e cadeia de suprimentos

### RF-10 — Rodar o portão no CI

- **Given** um PR aberto contra a `main`, um push na `main` ou um disparo manual
  **When** o CI roda
  **Then** o job `qualidade` executa o portão do RF-01, e o job `seguranca` executa `pnpm audit` sobre o lockfile.
- **Given** os workflows em `.github/workflows/`
  **When** são lidos
  **Then** toda `uses:` está fixada por SHA de commit com a versão em comentário, o runner é `ubuntu-26.04` e as permissões são somente leitura por padrão.

### RF-11 — Analisar o código e as dependências novas sem travar o PR

- **Given** um PR que altera código ou workflows
  **When** o CodeQL roda (JavaScript e GitHub Actions)
  **Then** os alertas aparecem na aba de segurança, sem ser check exigido pelo ruleset.
- **Given** um PR que acrescenta ou atualiza uma dependência
  **When** o `dependency-review` roda
  **Then** ele aponta a vulnerabilidade conhecida da versão nova, sem ser check exigido pelo ruleset.

### RF-12 — Manter dependências e Actions em dia

- **Given** o `dependabot.yml`
  **When** a agenda semanal dispara
  **Then** abre um PR por ecossistema (npm e GitHub Actions), com minor e patch agrupados, major em PR separado, e propõe uma versão só depois de 7 dias.
- **Given** um aviso do `pnpm audit` aceito de propósito
  **When** ele é registrado no `pnpm-workspace.yaml`
  **Then** vale só para dependência de desenvolvimento e traz ao lado o motivo e a condição de saída.

### RF-13 — Proteger a `main`

- **Given** o ruleset `proteger-main`
  **When** alguém tenta alterar a `main`
  **Then** só um PR passa: squash, histórico linear, sem deleção nem force-push, e com `qualidade` e `seguranca` aprovados.

### Documentação e contribuição

### RF-14 — Documentar o projeto para quem clona

- **Given** o repositório
  **When** alguém o abre
  **Then** encontra `README.md` em português e `README.en.md` em inglês, com as mesmas seções na mesma ordem e o link para o outro idioma na primeira linha abaixo do título, além de `CONTRIBUTING.md` com o portão, `SECURITY.md` com o relato privado de vulnerabilidade, `CODE_OF_CONDUCT.md`, `docs/stack.md`, `CLAUDE.md` e `specs/README.md` com o roadmap.
- **Given** o `README.md`, o `CONTRIBUTING.md` e os modelos de issue
  **When** alguém vai relatar um erro de leitura
  **Then** o texto pede uma planilha inventada que reproduza o erro e avisa para nunca anexar a planilha real.
- **Given** um documento desta spec que cita algo do produto
  **When** é lido
  **Then** descreve como pronto só o que existe no repositório.

### RF-15 — Guardar a impessoalidade

- **Given** um arquivo versionado que traz o nome do mantenedor fora de autoria, licença e contatos, um comando de ferramenta que só existe fora do repositório, um caminho de máquina, um link de sessão de assistente ou um link para nota de memória de assistente
  **When** se roda `pnpm test`
  **Then** o teste falha, apontando o arquivo, a linha e o padrão.
- **Given** o nome do mantenedor no `LICENSE`, no campo `author` do `package.json` ou nos contatos do `SECURITY.md` e do `CODE_OF_CONDUCT.md`
  **When** se roda `pnpm test`
  **Then** o teste passa.

### RF-16 — Dar ao assistente de código o mesmo portão

- **Given** o `.claude/settings.json` do repositório
  **When** o assistente edita um arquivo
  **Then** o arquivo é formatado pelo Prettier, e a edição à mão de arquivo gerado (como o `pnpm-lock.yaml`) é recusada.

## Requisitos não-funcionais

### RNF-01 — Sem build

Nenhum passo transforma o código antes de ele chegar ao navegador: o `package.json` não tem script de build nem empacotador, e todo `.js` de `public/js/` é um módulo ES que o Node também importa sem transformação.

### RNF-02 — Tipos sem compilar

O `tsc --noEmit` confere o JSDoc em modo `strict` com `noUncheckedIndexedAccess`, e nada é emitido.

### RNF-03 — Testes offline e determinísticos

A suíte não usa rede, relógio nem dado real, e não espera tempo de verdade: as entradas são montadas no próprio teste.

### RNF-04 — Espera de 7 dias para versão nova

Uma versão publicada há menos de 7 dias não entra no lock (`minimumReleaseAge` do pnpm), não é proposta pelo Dependabot (`cooldown`) e não é fixada nas Actions.

### RNF-05 — Versões declaradas

O `package.json` declara o pnpm em `packageManager` e o piso do Node em `engines` (Node 26, a linha LTS mais nova).

### RNF-06 — Nenhuma dependência na página

O `package.json` não tem `dependencies`: tudo o que ele instala é ferramenta de desenvolvimento, e a página serve só arquivos do próprio repositório.

### RNF-07 — Repositório público desde o primeiro commit

Nenhum segredo, dado real ou arquivo privado no histórico. O `.gitignore` cobre `.env`, `.env.*` e as planilhas do RF-08, e os commits usam o endereço noreply do GitHub.

### RNF-08 — Custo zero

Tudo o que a fundação usa é gratuito para repositório público: GitHub Actions, CodeQL, `dependency-review`, Dependabot e ruleset.

### RNF-09 — Licença permissiva

O código é distribuído sob a Apache-2.0.

## Perguntas em aberto

Nenhuma.

## Decisões resolvidas

1. O projeto é JavaScript puro, sem build, e o TypeScript serve só para conferir o JSDoc.
2. Página e linha de comando usam o mesmo motor. Dois motores dariam duas respostas para a mesma planilha.
3. As guardas de rede, de armazenamento e de console valem desde o primeiro commit. Liberar uma delas exige mudar a regra de lint numa spec, com o motivo.
4. A guarda contra dado pessoal tem duas camadas: o `.gitignore` evita o descuido, e o teste pega o que foi adicionado à força ou colado num texto.
5. O teste do RF-09 não escreve o número que achou: a saída do CI de um repositório público também é pública.
6. O ícone e a imagem social ficam com a spec da página, porque saem do mesmo desenho.
7. A hospedagem fica fora desta spec, porque a CSP e os cabeçalhos dependem do que a página usa.
8. CodeQL e `dependency-review` não são checks exigidos: um alerta novo não trava o PR que o conserta.
9. O OpenSSF Scorecard fica de fora: sem release, parte da nota não se aplica, e o ganho não paga o workflow.
10. A licença é a Apache-2.0, que traz concessão expressa de patentes.
11. Node 26 LTS e pnpm 12 são as ferramentas de desenvolvimento; a página não roda em Node.

## Testes

- `test/guardas-lint.test.js`: cada regra dos RF-03 a RF-07 contra um trecho que deve falhar e um que deve passar.
- `test/dados-pessoais.test.js`: os casos dos RF-08 e RF-09, com os que reprovam, os que passam e a saída sem o número.
- `test/impessoalidade.test.js`: os padrões do RF-15, com os casos que casam e os que não casam.
- Cada teste é visto falhando uma vez, com a guarda sabotada, antes de entrar.
- O CI roda o portão completo em todo PR.
