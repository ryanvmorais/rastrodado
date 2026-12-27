---
feature: Procurar dado pessoal nas planilhas que estão no histórico do Git
status: concluído
date: 2026-12-26
related:
  - 008-historico-do-git/requirements.md
  - 001-fundacao/design.md
  - 002-leitor-de-planilhas/design.md
  - 003-reconhecimento-de-dados-pessoais/design.md
  - 007-linha-de-comando/design.md
origin: concepção
---

# 008 — Planilhas no histórico do Git — Design

## Visão geral da abordagem

O motor não muda. Com `--historico`, a lista que ele recebe deixa de vir do disco e passa a vir do Git: cada item é uma versão de planilha, isto é, um conteúdo diferente, lido só na vez dele. A escolha do que entra, as frases, o total e o código de saída são os de uma pasta.

O trabalho novo tem três partes: perguntar ao Git quais versões existem e em que commits entraram, entregar o conteúdo de cada uma ao motor e escrever o resultado por planilha. O Git roda como um programa à parte, sempre pelo mesmo módulo, que o impede de usar a rede e de rodar outros programas.

## Layout de módulos / componentes

```text
cli/
  git.js                        novo: o único que abre um processo, e só o `git`
  repositorio.js                novo: confere o caminho indicado e o que falta no clone
  historico.js                  novo: das mudanças de cada commit à lista de versões
  versao-do-git.js              novo: uma versão na forma que o motor lê
  relatorio-do-historico.js     novo: o resultado em texto, por planilha
  nomes-de-planilha.js          novo: as regras de nomes de uma pasta, que saem do `escolher.js`
  padroes.js                    recebe do `escolher.js` a conferência que anota o padrão sem uso
  escolher.js                   passa a usar os dois acima
  opcoes.js                     a opção `--historico`
  executar.js                   escolhe a origem, a pasta ou o histórico
  relatorio.js                  exporta as linhas do fim que os dois relatórios têm em comum
  documento.js                  os campos `versao` e `historico`
  ajuda.js                      a opção, o que ela alcança e o que fica de fora
  rastrodado.js                 entrega as variáveis de ambiente e o sinal de parada
test/
  cli/historico.test.js         novo: o comando sobre repositórios temporários
  cli/historico-hostil.test.js  novo: rede, programas da configuração, nomes e valores
  cli/mudancas.test.js          novo: a leitura da saída do Git
  ajudas/montar-historico.js    novo: monta os repositórios dos testes
eslint.config.mjs               o `git.js` pode abrir processos; o resto de `cli/`, não
docs/linha-de-comando.md        a opção, o uso num CI, os campos do JSON e o que fazer com um achado
```

Mudam também os dois README, `CLAUDE.md`, `docs/stack.md`, que passa a citar o Git, e `specs/README.md`.

## Modelo de dados

### As opções

`Opcoes` ganha `historico: boolean`. Com ele, `caminhos` tem exatamente um item.

### A versão

| Campo            | Tipo               | O que traz                                                                         |
| ---------------- | ------------------ | ---------------------------------------------------------------------------------- |
| `conteudo`       | `string`           | o identificador do conteúdo no Git; não sai em nenhuma saída (ADR-7)               |
| `tamanho`        | `number`           | os bytes                                                                           |
| `caminho`        | `string`           | o do commit atual, se a versão está nele; senão, o último em que ela entrou        |
| `outrosCaminhos` | `string[]`         | os outros em que ela esteve, sem os ignorados, na ordem do código dos caracteres   |
| `commit`         | `{ hash, curto }`  | o mais antigo em que ela entrou, em qualquer dos caminhos; `curto` vem do Git      |
| `data`           | `string` ou `null` | a data do commit, no fuso em que foi gravada; `null` se o commit traz uma inválida |
| `noCommitAtual`  | `boolean`          | se ela está no commit atual                                                        |

No JSON, `commit` é só o hash inteiro, e cada um dos outros caminhos vira um objeto, com a marca de nome omitido ao lado.

### A escolha do histórico

A forma da `Escolha` de uma pasta, para o resto do comando a receber igual, com dois campos a mais:

| Campo      | O que muda no histórico                                                                           |
| ---------- | ------------------------------------------------------------------------------------------------- |
| `arquivos` | um item por versão, com a `versao` ao lado do `caminho`                                           |
| `fechados` | as versões que não chegam ao motor: `conteudo-ausente`, `grande-demais` ou `leitura-interrompida` |
| `fora`     | conta caminhos diferentes, e não versões                                                          |
| `faltas`   | novo: `clone-raso`, `clone-parcial` e `leitura-interrompida`; vazia com o histórico completo      |
| `commits`  | novo: quantos há, para distinguir o repositório vazio do que não tem planilha                     |

Os formatos que o motor não lê e a referência do Git LFS não estão em `fechados`: chegam ao motor, que os recusa com o motivo, como numa pasta.

A ordem é a da saída: os caminhos pelo código dos caracteres e, em cada um, da versão mais recente para a mais antiga. A mais recente é a do commit atual ou, sem ela, a última que entrou.

## Componentes

### Git (`git.js`)

O único módulo que abre um processo, e só o `git` (RNF-01, RF-12). Ele oferece três coisas: conferir a versão, rodar uma pergunta e receber a saída aos poucos, e manter aberto o processo que entrega conteúdos.

Todo processo nasce do mesmo jeito:

- **Sem interpretador de comandos.** Os argumentos vão numa lista, e o caminho do repositório, completo, depois de `-C`. Nenhum nome vindo do repositório vira argumento: só identificadores do Git, pela entrada padrão.
- **A pasta de trabalho é a do Node, e nunca a do repositório** (ADR-3).
- **O ambiente é limpo.** As variáveis `GIT_*` de quem chamou saem, porque um hook as deixa apontadas para outro repositório. Ficam só as `GIT_CONFIG_*`, que são a configuração de quem roda o comando.
- **O monitor de arquivos é desligado,** com `-c core.fsmonitor=false`. O `diff-tree` lê o índice, e a leitura dele roda o programa que o repositório indica como monitor. O que vem na linha de comando vence a configuração do repositório.
- **O ambiente trava o resto:**

| Variável                 | Valor       | Para quê                                                                    |
| ------------------------ | ----------- | --------------------------------------------------------------------------- |
| `GIT_ALLOW_PROTOCOL`     | `nenhum`    | nenhum protocolo é aceito, e o Git não usa a rede (ADR-2)                   |
| `GIT_NO_LAZY_FETCH`      | `1`         | a mesma trava nas versões que a conhecem                                    |
| `GIT_NO_REPLACE_OBJECTS` | `1`         | um `git replace` não troca um conteúdo por outro                            |
| `GIT_GRAFT_FILE`         | `/dev/null` | um enxerto local não esconde commits; o Git entende este caminho no Windows |
| `GIT_OPTIONAL_LOCKS`     | `0`         | nada é gravado no repositório                                               |
| `LC_ALL`                 | `C`         | as mensagens de erro vêm em inglês, para serem reconhecidas                 |

A saída de erro do Git é lida só para reconhecer duas situações, a pasta que não é um repositório e a recusa de abri-lo. Ela nunca é mostrada (RF-11).

O processo termina com o sinal que o `rastrodado.js` entrega, e nenhum outro é aberto depois dele. No Ctrl+C, e quando quem lia a saída a fecha, ele é encerrado antes de o comando sair, com os códigos de hoje, `130` e `2` (RF-10).

### Repositório (`repositorio.js`)

Só roda com `--historico`: sem a opção, o Git não é nem procurado. Na ordem, parando no primeiro erro (RF-01, RF-05):

1. O caminho existe e é uma pasta.
2. O Git existe e é o 2.39 ou mais novo.
3. O `rev-parse` diz se é um repositório, se a pasta indicada é a raiz e se o clone é raso. Valem como raiz a da pasta de trabalho, a de um repositório _bare_ e a própria `.git`.
4. O `config` diz se o clone é parcial, pela marca que o `--filter` deixa (`remote.*.partialclonefilter` ou `extensions.partialclone`).

### Histórico (`historico.js`)

Quatro perguntas ao Git:

| Pergunta                                                         | O que se tira dela                                             |
| ---------------------------------------------------------------- | -------------------------------------------------------------- |
| `rev-list --all --date-order --reverse`, mais a pilha do `stash` | os commits, do mais antigo ao mais novo, com a data            |
| `diff-tree --stdin -r -m --root --raw --no-renames -z`           | o que cada commit pôs em cada caminho, contra cada um dos pais |
| `ls-tree -r -z` do commit atual                                  | o que está nele                                                |
| `rev-list --objects --missing=print` e `cat-file --batch-check`  | os conteúdos que faltam no clone e o tamanho dos outros        |

- **Todo conteúdo aparece.** O que está num commit entrou nele ou veio de um dos pais, até o primeiro commit, que é comparado com o vazio. O `-m` compara o merge com cada pai e acha o que nasceu na resolução de um conflito (RF-02).
- **A pilha do `stash` é pedida à parte.** O `--all` só alcança o mais recente; os anteriores estão na lista do próprio `stash` (RF-02).
- **O commit mais antigo é o primeiro da lista.** A ordem é por data, mas um commit nunca vem antes do pai dele, mesmo com o relógio errado.
- **As regras são as de uma pasta** (RF-03), aplicadas ao caminho a partir da raiz: primeiro a cada pasta dele e depois ao nome. Uma pasta ignorada conta uma vez, e os arquivos dela não são contados. Um link simbólico é reconhecido pelo tipo que o Git dá, e um submódulo é pulado.
- **Um conteúdo que falta não é pedido.** Num clone parcial, ele sai como `conteudo-ausente`, e o clone, como parcial (RF-04). Em outro repositório, o que foi apagado ou não abre é um dano: a versão sai como `leitura-interrompida`, porque clonar de novo sem `--filter` não mudaria nada.
- **Se faltam as listas de arquivos, o Git para no meio.** É o clone feito com `--filter=tree:0`. O que já foi listado é analisado, e o histórico sai como incompleto, com a frase do clone parcial. Sem nada a faltar no clone, a frase é a do Git que parou.

### Versão do Git (`versao-do-git.js`)

Uma classe com os quatro membros de `Blob` que o motor usa, como a do disco. O Git não entrega um trecho do meio de um conteúdo, e o XLSX pede um: por isso a versão fica inteira na memória enquanto é analisada, e sai quando a seguinte é pedida (RNF-06, ADR-5).

O `cat-file --batch` entrega os conteúdos, um por pedido, no mesmo processo. O tamanho e o identificador da resposta são conferidos com os pedidos. O comando também recalcula o identificador a partir dos bytes: num ensaio, com o conteúdo trocado no disco, o Git entregou o novo sem reclamar, e a versão passaria por limpa. Se o Git para no meio de um conteúdo danificado, a leitura daquela versão falha, o motor a dá como `leitura-interrompida`, e a seguinte abre um processo novo (RF-04).

### Relatório do histórico (`relatorio-do-historico.js`)

Escreve cada planilha quando a última versão dela fica pronta (RF-06). Em cada caminho, nesta ordem:

1. A versão mais recente com achado, completa, com as linhas de um arquivo.
2. Cada versão lida só em parte, também completa: a falta precisa ser dita.
3. As outras com achado, uma linha cada.
4. As não lidas, juntas por motivo: o motivo uma vez, e as versões abaixo dele.

As lidas por inteiro e sem achado só entram na contagem do fim, mesmo com um aviso. Um nome omitido sai sem a posição ao lado, porque o commit já localiza a versão.

### Documento (`documento.js`)

O item de cada versão ganha o campo `versao`, e o documento, o campo `historico`. Numa pasta, os dois são `null` (RF-08). Como no texto, um nome omitido sai sem a posição ao lado, e o que falta no histórico não vai para a saída de erro: está no `historico` e no `naoAbertos`.

### Código de saída (`codigo.js`)

A função não muda. Uma falta do histórico entra nela como um caminho que não pôde ser aberto: o código é `2`, e o total, um "pelo menos" (RF-07, RF-09).

### Ajuda e documentação (`ajuda.js`, `docs/linha-de-comando.md`)

A ajuda ganha a opção, o que ela alcança e o que fica de fora: o reflog, os submódulos e os arquivos da pasta (RF-13). A documentação ganha uma seção com o uso num CI, que precisa baixar o histórico inteiro, os campos novos do JSON, como copiar uma versão para um arquivo e o que fazer com um achado, com o link para o guia do GitHub. O Git aparece como requisito só desta opção, e o pacote continua sem dependências (RNF-03).

### Guardas do lint

- `cli/git.js` pode importar o `node:child_process`, e dele só o `spawn`, e o `node:crypto`, e dele só o `createHash`. O primeiro argumento de cada chamada tem de ser o texto `"git"`, a opção `shell` é recusada, e o `spawn` não pode ser entregue a outra função.
- O resto de `cli/` continua sem o módulo. O bloco do `git.js` repete a lista inteira de proibições, porque o mais específico substitui o anterior.

## Textos

O que está entre colchetes muda com o resultado.

### O resultado

```text
dados/clientes.csv
Versão de 12/03/2026, commit 8272546, só no histórico. Também esteve em clientes.csv.
- 2 pessoas, contadas pelos CPFs diferentes.
- coluna B (CPF): 2 de CPF. Na coluna inteira.
Outras versões com algum dos dados procurados:
- 10/02/2026, commit 1a2b3c4, só no histórico: CPF e e-mail, 3 pessoas.

metas.ods
Não foi lida. Este é o formato ODS, do LibreOffice, que o comando não lê. Abra o arquivo no Excel ou no LibreOffice, salve como XLSX e analise o arquivo novo.
- 05/01/2026, commit 99aa0b1, ainda no commit atual.

Pelo menos 4 pessoas, contadas pelos CPFs diferentes.
Quem aparece em mais de uma versão conta uma vez.
O total não inclui a versão que não foi lida.

2 planilhas no histórico, em 4 versões: 2 com algum dos dados procurados, 1 sem nenhum deles, 1 não lida.
Fora da análise: 1 arquivo ignorado.
O que nenhuma branch, tag ou stash alcança não foi olhado, como o que só está no reflog.
Procurados: CPF, CNPJ, e-mail e telefone.
Nomes, endereços, datas de nascimento e outros dados não são procurados.
Apagar um arquivo não o tira do histórico. Veja o que fazer em https://github.com/ryanvmorais/rastrodado/blob/main/docs/linha-de-comando.md
```

A última linha só aparece com um achado que está só no histórico. Uma versão com achado em que não há como contar pessoas traz os tipos e mais nada depois deles.

Com mais de uma versão não lida pelo mesmo motivo, a frase começa por "Não foram lidas.", e o motivo é o mesmo. Os outros caminhos de uma versão em uma linha vêm no fim dela, como na completa.

Com uma versão só, o total repetiria a conta dela e não aparece, a não ser que falte algo no histórico: aí ele é um "pelo menos", e a conta da versão, não.

A linha sobre o que não foi olhado fecha também a saída em que nada foi analisado. É o caso em que ela mais importa: um repositório pode ter perdido todas as branches e ainda guardar os commits.

### As outras mensagens

| Quando                              | Saída  | Texto                                                                                                                                                                 |
| ----------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Clone raso                          | padrão | "O histórico está incompleto: este clone é raso, e faltam os commits mais antigos. Baixe-os com git fetch --unshallow e analise de novo."                             |
| Clone parcial                       | padrão | "O histórico está incompleto: este clone é parcial, e falta o conteúdo de alguns arquivos. Clone o repositório de novo, sem --filter, e analise o clone novo."        |
| O Git parou na listagem             | padrão | "O histórico está incompleto: o Git parou antes do fim. Confira o repositório com git fsck."                                                                          |
| Versão cujo conteúdo falta          | padrão | "Não foi lida. O conteúdo não está neste clone."                                                                                                                      |
| Versão acima do limite              | padrão | "Não foi lida. Uma versão do histórico pode ter até 256 MB. Uma maior precisa ser copiada para um arquivo, com git show, e analisada ali."                            |
| Versão danificada                   | padrão | "Não foi lida. O Git não conseguiu entregar o conteúdo até o fim. Confira o repositório com git fsck."                                                                |
| Git LFS                             | padrão | "Não foi lida. O histórico só tem a referência do Git LFS, e não a planilha."                                                                                         |
| Commit com data inválida            | padrão | "Versão sem data, commit [8272546], …" ou, em uma linha, "- Sem data, commit [8272546], …"                                                                            |
| Repositório sem commits             | padrão | "O repositório não tem nenhum commit. Nada foi analisado."                                                                                                            |
| Nenhuma planilha                    | padrão | "Nenhuma planilha encontrada no histórico. Nada foi analisado."                                                                                                       |
| Sem caminho, ou com mais de um      | erro   | "Com --historico, indique a pasta de um repositório, e só uma. Exemplo: rastrodado --historico ."                                                                     |
| `--historico=[caminho]`             | erro   | "A opção --historico não recebe um valor. Escreva a pasta à parte: rastrodado --historico ."                                                                          |
| Um arquivo no lugar da pasta        | erro   | "[caminho] não é uma pasta. Indique a de um repositório do Git."                                                                                                      |
| Não é um repositório                | erro   | "[caminho] não é um repositório do Git."                                                                                                                              |
| Subpasta                            | erro   | "[caminho] está dentro de um repositório, mas não é a raiz dele. Indique a raiz: o histórico é analisado inteiro."                                                    |
| Sem o Git                           | erro   | "A opção --historico precisa do Git 2.39 ou mais novo, e ele não foi encontrado."                                                                                     |
| Git antigo                          | erro   | "A opção --historico precisa do Git 2.39 ou mais novo. Este é o [2.34.1]."                                                                                            |
| O Git se recusa a abrir             | erro   | "O Git se recusou a abrir [caminho], porque ele pode ser de outro usuário deste computador. Se você confia nele, veja a opção safe.directory na documentação do Git." |
| Outra falha do Git                  | erro   | "O Git não conseguiu ler [caminho]. Confira o repositório com git fsck."                                                                                              |
| Andamento, antes de haver uma lista | erro   | "Procurando as planilhas no histórico…"                                                                                                                               |
| Andamento, depois                   | erro   | "Analisando a versão [37] de [400]…"                                                                                                                                  |

O caminho que não existe, a interrupção, o erro inesperado e o padrão sem uso têm os textos de hoje.

## Interfaces

### O comando

```text
rastrodado --historico [opções] <repositório>
```

Os códigos de saída são os de hoje. `--json`, `--tipos` e `--ignorar` valem como numa pasta, e os padrões partem da raiz do repositório.

### O JSON

A `versaoDoFormato` continua `1`: só entram campos novos.

```json
{
  "versaoDoFormato": 1,
  "historico": { "completo": false, "faltas": ["clone-parcial"] },
  "arquivos": [
    {
      "caminho": "dados/clientes.csv",
      "caminhoOmitido": false,
      "versao": {
        "commit": "8272546c1e5f0a9d3b7c2e4f6a8b0d1c3e5f7a9b",
        "data": "2026-03-12T10:24:51-03:00",
        "noCommitAtual": false,
        "outrosCaminhos": [{ "caminho": "clientes.csv", "caminhoOmitido": false }]
      },
      "tipo": "planilha",
      "arquivo": 1
    }
  ],
  "foraDaAnalise": {
    "naoAbertos": [
      {
        "caminho": "antiga.csv",
        "motivo": "conteudo-ausente",
        "versao": {
          "commit": "7d8e9f0a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e",
          "data": "2026-01-20T09:12:00-03:00",
          "noCommitAtual": false,
          "outrosCaminhos": []
        }
      }
    ]
  }
}
```

Os outros campos são os de hoje. Uma versão que não chega ao motor está em `naoAbertos`, também com a `versao`. Os números do `conjunto` contam versões. O histórico só é `completo` sem nenhuma falta; uma versão do Git LFS não o torna incompleto, mas leva ao código `2`, como toda recusa.

### Dentro do repositório

| Interface                                          | Contrato                                                                                                                                               |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `executar(argumentos, ambiente)`                   | o `ambiente` ganha `variaveis`, as do processo, e `sinal`, que manda parar                                                                             |
| `criarGit(repositorio, { variaveis, sinal })`      | `perguntar(argumentos, entrada)`, que devolve a saída aos poucos; `lerConteudo(conteudo, tamanho)`; e `encerrar()`, que fecha o processo dos conteúdos |
| `conferirRepositorio(caminho, ambiente)`           | o repositório aberto e se o clone é raso ou parcial, ou a mensagem do erro                                                                             |
| `escolherVersoes(git, { ignorar, raso, parcial })` | a escolha do histórico                                                                                                                                 |
| `lerMudancas(saida)`                               | da saída do `diff-tree`, em pedaços de qualquer tamanho, a cada mudança: commit, tipo, conteúdo e caminho                                              |
| `criarVersaoDoGit(git, conteudo, tamanho)`         | a versão, com os quatro membros de `Blob`                                                                                                              |

## ADRs

### ADR-1 — O Git instalado, pelos comandos feitos para programas

**Decisão.** As perguntas usam `rev-parse`, `rev-list`, `diff-tree`, `ls-tree` e `cat-file`, e nunca o `git log`. Atende: RF-02, RF-12, RNF-01.
**Alternativas.** (a) `git log --all --raw`, que traz commits e mudanças numa pergunta só. (b) `git fast-export`, que entrega tudo num fluxo.
**Porquê.** O `log` é feito para pessoas e obedece à configuração do repositório. Num ensaio, `log.showRoot` desligado escondeu os arquivos do primeiro commit, e `log.showSignature` ligado rodou o programa de assinatura indicado ali. O `rev-list` e o `diff-tree`, no mesmo repositório, viram tudo e não rodaram o programa de assinatura. O `diff-tree` só roda o monitor de arquivos, que é desligado em todo processo. A (b) entrega também os conteúdos que não são planilhas.
**Trade-off.** Mais de uma pergunta. Em 10 mil commits, as três maiores somam 0,7 s.

### ADR-2 — A rede é travada pelos protocolos, a partir do Git 2.39

**Decisão.** `GIT_ALLOW_PROTOCOL` recebe um nome que não existe, e a versão mínima é a 2.39. Atende: RF-04, RNF-01, RNF-04.
**Alternativas.** (a) Só `GIT_NO_LAZY_FETCH`, com o mínimo na 2.45. (b) Recusar todo clone parcial.
**Porquê.** Num clone parcial, o Git busca na rede, sem avisar, o conteúdo que falta. A (a) deixaria de fora o Git do Debian 12 e o do Ubuntu 24.04. A trava pelos protocolos existe há muito mais tempo e vence a configuração do repositório. No ensaio, com a 2.39.2 e a 2.56.1, o conteúdo continuou a faltar; sem a trava, foi baixado. A (b) impediria a análise do que está ali.
**Trade-off.** O Git termina com erro quando esbarra na trava. Por isso o que falta é listado antes e nunca é pedido: a trava é a segunda barreira.

### ADR-3 — O Git nunca começa na pasta do repositório

**Decisão.** A pasta de trabalho do processo é a do executável do Node, e o repositório vai depois de `-C`. Atende: RF-12.
**Alternativas.** (a) Rodar na pasta do repositório. (b) Procurar o `git` no `PATH` e chamá-lo pelo endereço completo.
**Porquê.** No Windows, um programa é procurado primeiro na pasta de trabalho. Num ensaio, o Node rodou um `git.exe` que estava na raiz do repositório, também quando o comando foi só chamado de dentro dela. Com a pasta do Node, rodou o verdadeiro. A (b) resolve igual, mas repete no comando uma busca que o sistema já faz, com as regras de cada um.
**Trade-off.** O caminho do repositório precisa ser sempre completo.

### ADR-4 — A versão é o conteúdo, e o commit mostrado é o primeiro dela

**Decisão.** Cada conteúdo é analisado uma vez, sob um caminho só, com o commit mais antigo em que entrou. Atende: RF-02, RF-06, RF-07.
**Alternativas.** (a) Um item por commit. (b) Um item por par de caminho e conteúdo.
**Porquê.** A (a) analisaria de novo a planilha que não mudou. A (b) a contaria duas vezes ao ser movida. O commit mais antigo diz desde quando o dado está exposto, que é a pergunta de quem vai comunicar um incidente ou limpar o histórico.
**Trade-off.** Uma planilha que voltou a um conteúdo antigo mostra a data antiga. A frase "ainda no commit atual" evita que ela pareça passada.

### ADR-5 — Uma versão inteira na memória, até 256 MB

**Decisão.** O conteúdo da versão em análise fica na memória, um por vez. Acima de 256 MB, ela não é lida, e o código é `2`. Atende: RF-04, RNF-06.
**Alternativas.** (a) Gravar cada versão num arquivo temporário. (b) Sem limite. (c) Pedir o conteúdo de novo a cada trecho.
**Porquê.** A (a) grava no disco o dado que a pessoa quer apagar, contra o RNF-01. A (b) poderia derrubar o comando no meio. Na (c), um XLSX pediria o arquivo inteiro várias vezes. O GitHub recusa arquivos acima de 100 MB, e o limite fica bem além disso.
**Trade-off.** Uma versão enorme não é analisada, mesmo que o motor a aguentasse no disco. A mensagem diz como copiá-la para um arquivo.

### ADR-6 — Um conteúdo por vez, no mesmo processo

**Decisão.** Um só `cat-file --batch` atende todas as versões, e cada pedido espera o anterior. Atende: RNF-05, RNF-06, RF-04.
**Alternativas.** (a) Um processo por versão. (b) Pedir a lista inteira de uma vez.
**Porquê.** Abrir 500 processos custaria mais do que a leitura, sobretudo no Windows. A (b) enche a memória se o motor for mais lento que o Git. No ensaio, 500 versões pedidas uma a uma levaram 0,2 s.
**Trade-off.** Um conteúdo danificado encerra o processo, e o módulo precisa abrir outro para a versão seguinte.

### ADR-7 — O identificador do conteúdo não aparece

**Decisão.** O texto e o JSON trazem o commit e o caminho, e não o identificador que o Git dá ao conteúdo. Atende: RF-11.
**Alternativas.** (a) Um campo com ele no JSON, que ajudaria a achar a versão.
**Porquê.** Ele é calculado só a partir do conteúdo. Numa planilha pequena, quem o lê no log público de um CI poderia testar palpites até acertar o que está nela. O commit depende também da data, do autor e do resto dos arquivos.
**Trade-off.** Para achar uma versão de nome omitido, a pessoa olha os arquivos do commit.

### ADR-8 — As frases do histórico ficam no comando

**Decisão.** As frases novas moram em `cli/`, e as de um arquivo continuam a vir de `public/js/textos/`. Atende: RF-06, RNF-02.
**Alternativas.** (a) Todas em `public/js/textos/`.
**Porquê.** A pasta comum é do que a página e o comando escrevem igual, e a página não analisa histórico. Ela carregaria textos que nunca mostra.
**Trade-off.** Os motivos em que o conselho de um arquivo não serve ao histórico, o do Git LFS e o da leitura interrompida, têm um texto em cada lugar.

## Impacto no código existente

- **`escolher.js`:** as regras de nomes e a conferência dos padrões mudam de arquivo, sem mudar o que fazem. Os testes de pastas passam sem alteração.
- **`requirements.md`:** o RNF-04 passa a dizer a versão mínima, a 2.39 (ADR-2).
- **JSON:** os documentos de uma pasta ganham `historico` e `versao`, com `null`. A lista de campos do `test/cli/json.test.js` acompanha.
- **`executar`:** quem o chama passa a entregar `variaveis` e `sinal`. São os testes e o `rastrodado.js`.
- **Página, motor e hook do `pre-commit`:** nada muda.

## Riscos

- **Uma versão que não pode ser lida leva ao código `2` para sempre**, porque o histórico não muda. A documentação mostra como tirá-la da análise com `--ignorar`, por uma escolha escrita.
- **Uma configuração do Git que rode um programa num destes comandos.** O monitor de arquivos só apareceu ao montar o teste do repositório hostil, porque depende de um índice que já o conheça. Esse teste roda com o Git de cada máquina do CI e acusa as configurações que ele cobre.
- **Um repositório que não veio de um clone (RNF-01).** Os arquivos internos dele podem citar outra pasta, e o Git a abre como parte do repositório. No Windows, ela pode ser de rede, e a trava dos protocolos não vale para um caminho do sistema. Um clone não traz esses arquivos. O Git não tem uma opção que recuse a pasta, e a documentação diz de onde o repositório deve vir.
- **Um repositório enorme.** A lista de caminhos e versões cresce com o número de planilhas diferentes, e não com o de commits. O andamento mostra que o comando está vivo, e o Ctrl+C o para.
- **Uma mensagem do Git que mude de texto.** O reconhecimento falha para o lado seguro: a frase genérica e o código `2`.
- **Nomes que não são UTF-8.** Dois caminhos podem ficar iguais na saída. Cada versão é achada pelo conteúdo, e nenhuma deixa de ser lida.

## Estratégia de testes

### Pontos de encaixe

| Ponto                                                                | O que pega                                                                                                | O que deixa passar                                                 |
| -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| o comando inteiro, sobre repositórios temporários montados com o Git | o alcance, as faltas, os textos, o JSON, os códigos, a rede, os programas da configuração e a privacidade | a versão do Git que não está na máquina                            |
| `lerMudancas`, com a saída do Git montada no teste                   | nomes com aspas, espaços, quebras de linha e hífen, e o corte dos pedaços em qualquer byte                | se o Git escreve mesmo daquele jeito, que o primeiro ponto confere |

O comando é chamado pelo `executar`. Só o Ctrl+C e a saída fechada antes do fim usam um processo à parte. As guardas do lint são testadas onde as outras já são.

### O que cada parte cobre

- **O alcance:** uma planilha apagada, movida, alterada, só numa branch, só numa branch remota, só numa tag, no `stash` mais recente, num mais antigo e nascida num merge. O controle positivo é uma que só o reflog alcança: ela existe no repositório e não aparece.
- **Nada passa por limpo:** o clone raso, os clones parciais sem conteúdos e sem listas de arquivos, o Git LFS, a versão acima do limite, com o tamanho aumentado na resposta do Git, e o conteúdo trocado, cortado e apagado terminam em `2`. O controle é o mesmo repositório inteiro.
- **O que esconderia uma versão:** um `git replace`, um enxerto e `log.showRoot` desligado não mudam o resultado. O controle confere que cada um a esconde do Git sem as travas.
- **Nenhuma rede:** a origem do clone parcial é uma pasta local, e o repositório libera o protocolo dela. O que falta continua a faltar depois da análise. O controle o baixa sem a trava.
- **Nenhum programa:** filtro, conversor, monitor de arquivos, hook, programa de assinatura e comando de rede apontam para um que deixa uma marca, e, no Windows, um `git.exe` plantado na raiz. O controle confere que cada um deixa a marca quando é chamado.
- **Nada muda:** a lista dos arquivos do repositório, com tamanho, data e conteúdo, é a mesma antes e depois.
- **Nenhum valor:** documentos fictícios nas células, nos caminhos, no autor, na mensagem e nos nomes de branch, de tag e de `stash` são procurados nas duas saídas, em texto, em JSON e em cada erro. O controle os acha no repositório. O identificador do conteúdo também é procurado.
- **A mesma resposta:** o item do JSON de uma versão, sem os campos do histórico, é igual ao do mesmo arquivo numa pasta, em CSV e em XLSX.
- **Nenhum processo fica:** depois do Ctrl+C no meio de uma análise, não sobra um `git` do comando.

Os repositórios são montados com datas e autores fixos e inventados, sem a configuração da máquina (RNF-07), e nenhum teste usa a rede. Cada teste é visto falhando com a linha que ele guarda sabotada.

### À mão

- Os mesmos testes com o Git 2.39, a versão mínima.
- O tempo do repositório sintético do RNF-05 e a memória da planilha do RNF-06.
- O repositório de outro usuário do sistema, que só um administrador consegue montar.
- Os nomes acentuados e o Ctrl+C no terminal do Windows.

## Desvios

1. **O TXT de um histórico (RF-03).** A linha do que ficou de fora mandava indicar o TXT pelo nome, o que não se pode fazer com `--historico`. Ali, ela diz "não lido num histórico", e a documentação mostra como copiar um para um arquivo.
2. **O commit mais antigo (RF-06, ADR-4).** Ele é o primeiro em que o conteúdo entrou num caminho analisado. O que antes esteve num TXT ou num caminho ignorado pode ser mais antigo do que a data mostra. Contar também esses caminhos obrigaria a guardar todos os arquivos do repositório, e não só as planilhas, contra o RNF-06. A documentação diz isso.
3. **O commit atual (RF-06).** O `noCommitAtual` olha todos os caminhos, também os TXT e os ignorados: sem isso, a saída diria "só no histórico" de um conteúdo que ainda está ali. O caminho que não é analisado não é citado.
4. **O `completo` do JSON (RF-04, RF-08).** Ele fala do que o clone traz. Uma versão danificada não o muda: ela sai no `naoAbertos` ou como recusa, o total é um "pelo menos", e o código é `2`. As três faltas pedem que a pessoa refaça o clone ou confira o repositório inteiro, e aqui o problema é de uma versão.
5. **As outras referências (RF-02).** O `rev-list --all` alcança também o que não é branch, tag nem `stash`, como o `refs/original` de quem reescreveu o histórico, e um `HEAD` solto. O comando olha mais do que o pedido, e nunca menos.

## Notas de implementação

Medidas de 2026-12-26, no Windows, num notebook com 8 GB de memória, com o Node 26.15.1 e o Git 2.56.1. O tempo é o do processo inteiro, e a memória, o pico do conjunto de trabalho.

| Medida                                                                | Resultado                              | Meta          |
| --------------------------------------------------------------------- | -------------------------------------- | ------------- |
| 10 mil commits, com 500 versões de CSV de mil linhas, em três rodadas | 9,7 s, com 143 a 149 MiB               | 30 s (RNF-05) |
| Planilha XLSX de 1 milhão de linhas, já apagada, memória              | 783 MiB do comando, mais 35 MiB do Git | 1 GB (RNF-06) |
| A mesma planilha, tempo                                               | 34,3 s                                 | sem meta      |

- **A versão mínima (RNF-04):** os testes de `test/cli/` com o Git 2.39.2, no Windows: nenhum falhou, e 8 foram pulados, porque dependem do que o Windows não oferece.
- **O repositório de outro usuário (RF-05):** no Linux, um repositório do administrador, analisado por um usuário comum, dá a frase da recusa e `2`. O dono recebe `1`, e o outro usuário também, depois de o pôr no `safe.directory`.
- **O terminal do Windows (RF-10):** num console de verdade, os nomes acentuados da pasta e da planilha saíram certos. O Ctrl+C no meio da análise, em texto e com `--json`, escreveu a frase da interrupção, sem total nem documento, terminou em `130` e não deixou nenhum `git` rodando.
- **As receitas da documentação (RF-13):** o roteiro do CI dá `2` num clone raso e `1` no inteiro. O `git show` copia um XLSX byte a byte no Git Bash e no Prompt de Comando. O Windows PowerShell 5.1 o estraga, e numa planilha movida o caminho mostrado pode não existir no commit: as duas coisas estão escritas ali.
- **A conferência de aderência:** o que prova cada requisito. Sem outra pasta, o arquivo fica em `test/cli/`.

  | Requisito | Onde está a prova                                                                                                                                                                                                           |
  | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | RF-01     | `historico.test.js`: a raiz, a `.git`, a pasta _bare_ e cada erro de uso.                                                                                                                                                   |
  | RF-02     | `historico.test.js`: a apagada, a movida, a alterada, cada referência, o `stash`, o merge e a que só o reflog alcança.                                                                                                      |
  | RF-03     | `historico.test.js`: as regras de uma pasta, o `--ignorar`, o repositório vazio e o sem planilhas.                                                                                                                          |
  | RF-04     | `historico.test.js`: o clone raso, os parciais, a referência do Git LFS e o conteúdo trocado, cortado e apagado. O arquivo do LFS já baixado não muda nada: nenhum filtro roda, o que o `historico-hostil.test.js` confere. |
  | RF-05     | `historico.test.js`: sem o Git, com um antigo, com a recusa e sem a opção. À mão, o outro usuário, acima.                                                                                                                   |
  | RF-06     | `historico.test.js`: o texto inteiro, igual em duas execuções, as lidas em parte, as não lidas e o conteúdo que ainda está no commit atual.                                                                                 |
  | RF-07     | `historico.test.js`: quem está em várias versões, o "pelo menos" e a contagem de planilhas e versões.                                                                                                                       |
  | RF-08     | `json.test.js`: a lista de campos, todas as versões e o histórico incompleto.                                                                                                                                               |
  | RF-09     | `json.test.js`: o mesmo código nas duas formas. `historico.test.js`: cada falta com um achado e o `--tipos`.                                                                                                                |
  | RF-10     | `historico.test.js`: o andamento. `processo.test.js`: o Ctrl+C e a saída fechada, no Linux e no macOS. À mão, no Windows, acima.                                                                                            |
  | RF-11     | `historico-hostil.test.js`: os valores plantados, o autor, a mensagem, as referências, o identificador do conteúdo e as mensagens do Git.                                                                                   |
  | RF-12     | `historico-hostil.test.js`: cada programa da configuração, o `git.exe` plantado e os nomes de arquivo e de branch estranhos. `mudancas.test.js`: a saída cortada em cada byte.                                              |
  | RF-13     | `executar.test.js`: a ajuda. `historico.test.js`: a linha sobre apagar um arquivo. A documentação, por leitura e pelas receitas, acima.                                                                                     |
  | RNF-01    | `historico-hostil.test.js`: a rede e o repositório igual. `test/guardas-lint.test.js`: só o `git.js` abre um processo.                                                                                                      |
  | RNF-02    | `json.test.js`: o item igual ao do mesmo arquivo numa pasta.                                                                                                                                                                |
  | RNF-03    | `test/pacote/instalar.pacote.js`: nenhuma dependência.                                                                                                                                                                      |
  | RNF-04    | `historico.test.js`: a versão aceita e a recusada. O job `cli` do CI: os sistemas e as versões do Node. À mão, acima.                                                                                                       |
  | RNF-05    | A medida acima.                                                                                                                                                                                                             |
  | RNF-06    | A medida acima. `versao-do-git.test.js`: só uma versão na memória.                                                                                                                                                          |
  | RNF-07    | `test/ajudas/montar-historico.js`: datas e autores inventados. `test/dados-pessoais.test.js`: todo arquivo do repositório.                                                                                                  |
