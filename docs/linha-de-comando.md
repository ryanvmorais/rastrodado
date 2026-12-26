# Linha de comando

O `rastrodado` analisa planilhas e pastas inteiras no terminal, com o mesmo motor da página: a mesma planilha dá as mesmas colunas, os mesmos avisos e o mesmo número de pessoas. Ele lê do disco e escreve o resultado na tela. Não usa a rede, não grava nenhum arquivo e não altera as planilhas.

Esta é a referência das opções, dos códigos de saída, do uso num hook de commit e do formato do JSON.

## Como rodar

É preciso o [Node](https://nodejs.org/pt/download) 24 ou mais novo e um clone do repositório. Não há nada para instalar depois disso:

```bash
# Baixe o repositório
git clone https://github.com/ryanvmorais/rastrodado.git
cd rastrodado

# Analise um arquivo, vários ou uma pasta
node cli/rastrodado.js clientes.xlsx
node cli/rastrodado.js clientes.xlsx fornecedores.csv
node cli/rastrodado.js planilhas/
```

O comando pode ser chamado de qualquer pasta, com o caminho até o `cli/rastrodado.js`. Os caminhos indicados e os padrões do `--ignorar` valem a partir da pasta em que você está.

Uma pasta com três planilhas e um TXT dá este resultado:

```text
planilhas/clientes.csv
- 2 pessoas, contadas pelos CPFs diferentes.
- coluna B (CPF): 2 de CPF. Na coluna inteira.
- coluna C (Contato): 2 de E-mail. Na coluna inteira.

planilhas/metas.ods
Não foi lido. Este é o formato ODS, do LibreOffice, que o comando não lê. Abra o arquivo no Excel ou no LibreOffice, salve como XLSX e analise o arquivo novo.

Pelo menos 2 pessoas, contadas pelos CPFs diferentes.
Quem aparece em mais de um arquivo conta uma vez.
O total não inclui o arquivo que não foi lido.

3 planilhas: 1 com algum dos dados procurados, 1 sem nenhum deles, 1 não lida.
Fora da análise: 1 arquivo TXT (indique-o pelo nome para lê-lo).
Procurados: CPF, CNPJ, e-mail e telefone.
Nomes, endereços, datas de nascimento e outros dados não são procurados.
```

Uma planilha lida por inteiro e sem nenhum achado só entra na contagem do fim. Num terminal, uma linha mostra o andamento enquanto a análise corre. Ela vai para a saída de erro e não se mistura ao resultado.

## O que é lido

| Você indica | O que acontece                                                                                                                                                                                                                                                                           |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Um arquivo  | É analisado, seja qual for a extensão: quem decide o formato é o conteúdo. Um link simbólico é seguido.                                                                                                                                                                                  |
| Uma pasta   | São analisados os CSV, TSV, XLSX e XLSM dela e das subpastas. Os XLS, XLSB e ODS saem como não lidos, com o motivo. Os TXT, os links simbólicos e os arquivos `~$` que o Excel cria com uma planilha aberta são só contados. O que está em `.git` e em `node_modules` não é nem contado. |

O mesmo arquivo, indicado duas vezes ou junto com a pasta dele, conta uma vez.

## Opções

| Opção                   | O que faz                                                                                                                        |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `--ignorar <padrão>`    | Não lê o que casa com o [padrão](#padrões-do---ignorar), nem o que foi indicado pelo nome. Pode se repetir.                      |
| `--tipos <tipos>`       | Só os achados destes tipos levam ao código `1`. São `cpf`, `cpf-mascarado`, `cnpj`, `email` e `telefone`, separados por vírgula. |
| `--json`                | Escreve o resultado em [JSON](#o-json), num documento só, no fim da análise.                                                     |
| `--ajuda`, `--help`     | Mostra a ajuda.                                                                                                                  |
| `--versao`, `--version` | Mostra a versão. Ela é `0.0.0` em todo clone: o que identifica o código é o commit.                                              |
| `--`                    | O que vem depois é um arquivo ou uma pasta, mesmo que comece com hífen.                                                          |

O `--tipos` muda só o código de saída. Os achados dos outros tipos continuam no resultado, e uma frase diz que eles não contam para o código.

### Padrões do `--ignorar`

Escreva o padrão entre aspas, para o terminal não o trocar por nomes de arquivo, e com a barra `/`, também no Windows:

| Padrão          | O que ignora                                                             |
| --------------- | ------------------------------------------------------------------------ |
| `*.csv`         | Sem barra, os arquivos com esse nome em qualquer pasta                   |
| `testes/`       | Terminado em barra, a pasta inteira, em qualquer lugar                   |
| `modelos/**`    | Tudo dentro de `modelos`, na pasta atual                                 |
| `dados/*.xlsx`  | Os XLSX que estão direto em `dados`, e não os das subpastas dela         |
| `dados/testes/` | Com uma barra no meio, só a pasta desse caminho, a partir da pasta atual |

`*` vale por qualquer trecho de um nome, `?` por um caractere e `**` por qualquer número de pastas. Os outros caracteres valem por eles mesmos, e maiúsculas e minúsculas são diferentes.

O resultado diz quantos arquivos e quantas pastas foram ignorados. Um padrão que não casou com nada gera um aviso, porque pode estar escrito errado, e não muda o código de saída.

## Códigos de saída

| Código | Quando                                                                            |
| ------ | --------------------------------------------------------------------------------- |
| `0`    | Tudo foi lido, e nada do que foi procurado apareceu                               |
| `1`    | Tudo foi lido, e há pelo menos um achado, dos tipos do `--tipos` se ele foi usado |
| `2`    | Algo não foi lido por inteiro, ou o comando foi usado errado ou falhou            |
| `130`  | A análise foi interrompida com Ctrl+C                                             |

O `2` vale mais que o `1`: com um achado e um arquivo não lido, o código é `2`, porque ninguém sabe o que há no que faltou. Um aviso em que nada se perdeu, como o de uma imagem, não muda o código. Uma pasta sem nenhuma planilha termina em `0`, e a saída diz que nada foi analisado.

> ⚠️ O `0` não quer dizer que a planilha pode circular. O comando não procura nome, endereço, data de nascimento e outros dados.

## Num hook de commit

O código de saída basta para barrar um commit. Uma planilha com um achado, ou que não pôde ser lida, o impede.

### Com o `pre-commit`

Se o repositório usa o [pre-commit](https://pre-commit.com/), acrescente isto ao `.pre-commit-config.yaml` dele:

```yaml
repos:
  - repo: https://github.com/ryanvmorais/rastrodado
    rev: c0738e32b3bbe9881ce86f80cf67166fba175f4a
    hooks:
      - id: rastrodado
```

O `rev` é um commit do Rastrodado. `pre-commit autoupdate` o troca pelo mais novo.

O `pre-commit` instala o comando à parte e lhe entrega só as planilhas do commit: CSV, TSV, XLSX, XLSM, XLS, XLSB e ODS. O primeiro commit com uma planilha espera a instalação. As opções do comando vão em `args`, e o que ignorar, no `exclude` do próprio `pre-commit`, que é uma expressão regular:

```yaml
hooks:
  - id: rastrodado
    args: [--tipos, "cpf,cpf-mascarado"]
    exclude: ^modelos/
```

No Linux e no macOS, o `pre-commit` usa o Node da máquina, se há um. Com um anterior ao 24, o commit é barrado, e a mensagem diz qual versão é preciso. Para não depender do Node da máquina, escolha a versão que o `pre-commit` deve baixar:

```yaml
hooks:
  - id: rastrodado
    language_version: 24.24.0
```

### Com um hook escrito à mão

Este `.git/hooks/pre-commit` faz o mesmo a partir de um clone. Troque o caminho pelo do seu:

```sh
#!/bin/sh
# Só as planilhas que entram no commit, sem as apagadas. Sem nenhuma, o comando nem roda.
git diff --cached --name-only --diff-filter=d -z -- \
  ':(icase)*.csv' ':(icase)*.tsv' ':(icase)*.xlsx' ':(icase)*.xlsm' \
  ':(icase)*.xls' ':(icase)*.xlsb' ':(icase)*.ods' |
  xargs -0 -r node /caminho/do/rastrodado/cli/rastrodado.js --
```

> ⚠️ O comando lê o arquivo que está na pasta, e não o que vai no commit. Se você mudou a planilha depois do `git add`, os dois são diferentes, e um hook escrito à mão confere o errado. O `pre-commit` não tem esse problema: ele guarda à parte o que não entrou no commit antes de rodar.

### Listas longas

O `pre-commit` e o `xargs` dividem uma lista de arquivos longa demais em várias chamadas. O bloqueio continua certo, porque basta uma delas falhar. O total de pessoas passa a ser o de cada parte: para o total de todas as planilhas, rode o comando na pasta.

## O que sai na tela

Nenhum valor de célula aparece no resultado, no JSON ou numa mensagem de erro. O log de um CI pode ser público, e por isso valem também estas regras:

- O nome de uma coluna ou de uma aba que contém um dos dados procurados é omitido, e o resultado dá a posição dela.
- O nome de um arquivo ou de uma pasta que contém um deles vira `[nome omitido]`. Se há mais de um arquivo, a posição na lista vem ao lado: `clientes/[nome omitido] (arquivo 3 de 40)`.
- Os caracteres que mexem com a cor, o cursor ou a ordem do texto num terminal são retirados dos nomes. No JSON, os dos nomes de coluna e de aba saem escapados.

Os outros nomes aparecem como são. Um nome de pessoa num arquivo, numa aba ou numa coluna não é reconhecido como dado.

## O JSON

Com `--json`, a saída padrão traz um documento só, e nada além dele. As mensagens sobre o que não pôde ser aberto vão também para a saída de erro. Num erro de uso, como uma opção desconhecida, não há documento.

Este é o resultado de um CSV com duas colunas de dados. Para caber aqui, a lista `colunas` traz só uma, e o `conjunto`, só o começo:

```json
{
  "versaoDoFormato": 1,
  "tiposQueMudamOCodigo": ["cpf", "cpf-mascarado", "cnpj", "email", "telefone"],
  "arquivos": [
    {
      "caminho": "planilhas/clientes.csv",
      "caminhoOmitido": false,
      "tipo": "planilha",
      "arquivo": 1,
      "procurados": ["cpf", "cpf-mascarado", "cnpj", "email", "telefone"],
      "tabelas": [
        {
          "aba": 1,
          "nome": null,
          "nomeOmitido": null,
          "oculta": false,
          "cabecalho": "achado",
          "completa": true,
          "totalDeLinhas": 2,
          "colunas": [
            {
              "posicao": 2,
              "nome": "CPF",
              "nomeOmitido": null,
              "oculta": false,
              "preenchidas": 2,
              "achados": [
                {
                  "tipo": "cpf",
                  "veredito": "coluna",
                  "celulas": 2,
                  "emTexto": 0,
                  "recuperados": 0,
                  "distintos": { "total": 2, "parcial": false },
                  "linhas": []
                }
              ],
              "coincidencias": 0
            }
          ],
          "foraDosDados": [],
          "avisos": []
        }
      ],
      "distintos": {
        "cpf": { "total": 2, "parcial": false },
        "cnpj": { "total": 0, "parcial": false },
        "email": { "total": 2, "parcial": false },
        "telefone": { "total": 0, "parcial": false }
      },
      "pessoas": {
        "base": "cpf",
        "total": { "total": 2, "parcial": false },
        "linhasForaDaBase": 0
      },
      "avisos": []
    }
  ],
  "conjunto": { "tipo": "conjunto", "arquivos": 1, "recusados": 0 },
  "foraDaAnalise": {
    "ignorados": { "arquivos": 0, "pastas": 0 },
    "padroesSemUso": [],
    "txt": 0,
    "temporarios": 0,
    "links": 0,
    "naoAbertos": []
  }
}
```

### A versão do formato

A `versaoDoFormato` é `1`. Ela sobe quando um campo sai ou quando muda o nome ou o significado de um deles. Um campo novo, ou um valor novo numa das listas abaixo, não a muda: quem lê o documento deve aceitar o que não conhece.

### O documento

| Campo                  | O que traz                                                                                       |
| ---------------------- | ------------------------------------------------------------------------------------------------ |
| `versaoDoFormato`      | A versão deste formato.                                                                          |
| `tiposQueMudamOCodigo` | Os tipos que levam ao código `1`: os do `--tipos` ou, sem ele, os cinco.                         |
| `arquivos`             | Um item por arquivo analisado, também os sem achado e os recusados. Vazia se nada foi analisado. |
| `conjunto`             | O total de todos. `null` se nada foi analisado.                                                  |
| `foraDaAnalise`        | O que não foi analisado, e por quê.                                                              |

### Cada arquivo

| Campo            | O que traz                                                                                                       |
| ---------------- | ---------------------------------------------------------------------------------------------------------------- |
| `caminho`        | O caminho, sempre com `/`.                                                                                       |
| `caminhoOmitido` | `true` se um nome do caminho foi trocado por `[nome omitido]`.                                                   |
| `tipo`           | `planilha` ou, se o arquivo não foi lido, `recusa`.                                                              |
| `arquivo`        | A posição entre os arquivos analisados, a partir de 1.                                                           |
| `motivo`         | Só na recusa, e então os campos abaixo não existem. É um dos [motivos](#motivos-de-recusa).                      |
| `procurados`     | Os tipos procurados.                                                                                             |
| `tabelas`        | As [tabelas](#cada-tabela): uma por aba ou, num CSV, uma só.                                                     |
| `distintos`      | Para `cpf`, `cnpj`, `email` e `telefone`, a [contagem](#as-contagens) dos valores diferentes do arquivo inteiro. |
| `pessoas`        | [De quantas pessoas](#as-contagens) são os dados.                                                                |
| `avisos`         | Os [avisos](#avisos) que não são de uma aba.                                                                     |

O `conjunto` tem `tipo`, que é sempre `conjunto`; `arquivos`, com quantos foram analisados; `recusados`, com quantos deles não foram lidos; e `procurados`, `distintos`, `pessoas` e `avisos`, como os de um arquivo.

### As contagens

Uma contagem é um par: `total` e `parcial`. Com `parcial` em `true`, pode haver mais, e o total é um "pelo menos".

| Campo de `pessoas` | O que traz                                                                                    |
| ------------------ | --------------------------------------------------------------------------------------------- |
| `base`             | O dado usado para contar: `cpf`, `email` ou `telefone`. `null` se não há como contar pessoas. |
| `total`            | A contagem. `null` se não há base, o que não é o mesmo que zero.                              |
| `linhasForaDaBase` | As linhas que têm dado pessoal e nenhum valor da base. Elas não entram no total.              |

### Cada tabela

| Campo           | O que traz                                                                                            |
| --------------- | ----------------------------------------------------------------------------------------------------- |
| `aba`           | A posição da aba, a partir de 1.                                                                      |
| `nome`          | O nome da aba. `null` num CSV ou se ele foi omitido.                                                  |
| `nomeOmitido`   | `contem-dado` se o nome tinha um dos dados procurados; `null` nos outros casos.                       |
| `oculta`        | Se a aba está oculta.                                                                                 |
| `cabecalho`     | `achado`, `ausente`, se a primeira linha já é de dados, ou `incerto`, se nada a distingue das outras. |
| `completa`      | `false` se faltou ler algo.                                                                           |
| `totalDeLinhas` | As linhas de dados.                                                                                   |
| `colunas`       | Todas as [colunas](#cada-coluna), também as sem achado.                                               |
| `foraDosDados`  | Os [achados](#cada-achado) no cabeçalho e acima dele.                                                 |
| `avisos`        | Os [avisos](#avisos) da aba.                                                                          |

### Cada coluna

| Campo           | O que traz                                                                                                                            |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `posicao`       | A posição, a partir de 1: a coluna A é a 1.                                                                                           |
| `nome`          | O nome. `null` se não há um ou se ele foi omitido.                                                                                    |
| `nomeOmitido`   | `contem-dado`, se o nome tinha um dos dados procurados, ou `cabecalho-incerto`, se ele podia ser um dado. `null` se nada foi omitido. |
| `oculta`        | Se a coluna está oculta.                                                                                                              |
| `preenchidas`   | As células com algum valor.                                                                                                           |
| `achados`       | Os [achados](#cada-achado), um por tipo. Vazia se não há nenhum.                                                                      |
| `coincidencias` | Os números que passam na conta dos dígitos verificadores e não foram tomados por documento.                                           |

### Cada achado

| Campo         | O que traz                                                                                  |
| ------------- | ------------------------------------------------------------------------------------------- |
| `tipo`        | `cpf`, `cpf-mascarado`, `cnpj`, `email` ou `telefone`.                                      |
| `veredito`    | `coluna`, se a coluna é desse tipo, ou `no-meio`, se ela só o traz entre outros valores.    |
| `celulas`     | As células que são, inteiras, desse tipo.                                                   |
| `emTexto`     | Os que estão no meio de um texto maior.                                                     |
| `recuperados` | Quantas das `celulas` tinham perdido os zeros à esquerda.                                   |
| `distintos`   | A contagem dos valores diferentes. `null` no CPF mascarado, que não tem como ser comparado. |
| `linhas`      | Os números das primeiras linhas em que há um, só com o veredito `no-meio`.                  |

### Motivos de recusa

| Motivo                 | Por que o arquivo não foi lido                           |
| ---------------------- | -------------------------------------------------------- |
| `vazio`                | Não tem nada dentro                                      |
| `tipo-desconhecido`    | Não é uma planilha que o comando leia                    |
| `xls-antigo`           | É o formato antigo do Excel                              |
| `xlsb`                 | É o formato binário do Excel                             |
| `ods`                  | É o formato do LibreOffice                               |
| `com-senha`            | Tem senha                                                |
| `html`                 | É uma página da internet com nome de planilha            |
| `git-lfs`              | É a referência do Git LFS, e a planilha não foi baixada  |
| `corrompido`           | Está danificado ou incompleto                            |
| `limite`               | Passa do tamanho que o leitor aceita                     |
| `leitura-interrompida` | O sistema parou de o ler, ou ele mudou durante a análise |
| `falha-interna`        | O comando teve um erro                                   |

### Avisos

Todo aviso tem um `codigo`. O que fala de uma aba tem também a posição dela, em `aba`. A maioria está na lista `avisos` da tabela. Os de código `aba-nao-lida`, `copia-de-dados` e `limite-de-distintos` estão na do arquivo, e o último, também na do conjunto.

| Código                  | O que houve                                                                               | Falta uma parte | Outros campos                                                                                   |
| ----------------------- | ----------------------------------------------------------------------------------------- | --------------- | ----------------------------------------------------------------------------------------------- |
| `limite`                | A leitura parou num limite do leitor                                                      | Sim             | `limite`, o [nome dele](../public/js/motor/planilha/limites.js)                                 |
| `parte-corrompida`      | Uma parte está danificada                                                                 | Sim             |                                                                                                 |
| `leitura-interrompida`  | O sistema parou de ler antes do fim                                                       | Sim             |                                                                                                 |
| `falha-interna`         | O comando teve um erro na aba                                                             | Sim             |                                                                                                 |
| `texto-ausente`         | O texto de algumas células falta no arquivo                                               | Sim             | `quantidade`                                                                                    |
| `celula-cortada`        | Só o começo de um texto longo demais foi lido                                             | Sim             | `quantidade`                                                                                    |
| `aba-nao-lida`          | A aba não foi lida                                                                        | Depende         | `motivo`: `grafico`, `macro` e `dialogo`, em que nada falta, ou um dos quatro primeiros códigos |
| `limite-de-distintos`   | Há mais valores diferentes do que o comando guarda. Tudo foi lido, e a contagem é parcial | Não             |                                                                                                 |
| `conteudo-nao-lido`     | A aba tem algo além das células                                                           | Não             | `conteudos`: `comentarios`, `caixas-de-texto`, `imagens` e `graficos`                           |
| `copia-de-dados`        | O arquivo guarda uma cópia de dados fora das abas. É um aviso do arquivo                  | Não             | `origens`: `tabela-dinamica` e `outra-planilha`                                                 |
| `nome-contradito`       | O nome da coluna indica um tipo, e nenhum valor dela é dele                               | Não             | `coluna` e `tipo`                                                                               |
| `linhas-tortas`         | Há linhas com mais ou menos colunas do que o cabeçalho                                    | Não             | `quantidade`                                                                                    |
| `aspa-sem-par`          | Há linhas com uma aspa sem par                                                            | Não             | `quantidade` e `linhas`, com as primeiras                                                       |
| `aspas-ignoradas`       | De uma linha em diante, as aspas foram lidas como texto                                   | Não             | `linha`                                                                                         |
| `caracteres-ilegiveis`  | Há caracteres que não puderam ser lidos                                                   | Não             | `quantidade`                                                                                    |
| `formula-sem-resultado` | Há fórmulas sem o resultado salvo                                                         | Não             | `quantidade`                                                                                    |

Um aviso em que falta uma parte leva ao código de saída `2`.

### O que ficou de fora

| Campo de `foraDaAnalise` | O que traz                                                                                                                                                                |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ignorados`              | Quantos `arquivos` e quantas `pastas` casaram com um padrão. Os arquivos de uma pasta ignorada não são contados.                                                          |
| `padroesSemUso`          | Os padrões que não casaram com nada.                                                                                                                                      |
| `txt`                    | Quantos TXT havia nas pastas.                                                                                                                                             |
| `temporarios`            | Quantos arquivos `~$`, que o Excel cria com uma planilha aberta, havia nas pastas.                                                                                        |
| `links`                  | Quantos links simbólicos havia nas pastas.                                                                                                                                |
| `naoAbertos`             | O `caminho` e o `motivo` do que não pôde ser aberto: `nao-existe`, `sem-acesso` ou `nao-e-arquivo`. Com algum, o código é `2`, e as contagens do `conjunto` são parciais. |
