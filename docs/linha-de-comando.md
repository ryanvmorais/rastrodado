# Linha de comando

O `rastrodado` analisa planilhas e pastas inteiras no terminal, com o mesmo motor da página: a mesma planilha dá as mesmas colunas, os mesmos avisos e o mesmo número de pessoas. Ele lê do disco e escreve o resultado na tela. Não usa a rede, não grava nenhum arquivo e não altera as planilhas.

Esta é a referência das opções, dos códigos de saída, do uso num hook de commit, da análise do [histórico do Git](#no-histórico-do-git) e do formato do JSON. Se o comando achou um dado que só está no histórico, vá direto a [O que fazer com um achado](#o-que-fazer-com-um-achado). O que um script pode esperar de uma versão para a outra está em [Estabilidade e versões](estabilidade.md).

## Como rodar

É preciso o [Node](https://nodejs.org/pt/download) 24 ou mais novo. O `npx`, que vem com ele, baixa o comando do npm e o roda:

```bash
# Analise um arquivo, vários ou uma pasta
npx rastrodado clientes.xlsx
npx rastrodado clientes.xlsx fornecedores.csv
npx rastrodado planilhas/
```

Na primeira vez, o `npx` pergunta se pode baixar o comando. Só ele usa a rede; a análise, não. Num script, dispense a pergunta e fixe a versão, como em `npx --yes rastrodado@1.0.0 planilhas/`.

Para chamar direto `rastrodado`, como nos exemplos da ajuda, instale o comando:

```bash
npm install --global rastrodado
```

Num clone do repositório, ele é o `node cli/rastrodado.js`, sem nada para instalar.

Os caminhos indicados e os padrões do `--ignorar` valem a partir da pasta em que você está.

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

Num repositório do Git, uma pasta mostra só os arquivos de agora. O que já foi apagado ou alterado continua nos commits, e quem o analisa é o [`--historico`](#no-histórico-do-git).

## Opções

| Opção                   | O que faz                                                                                                                        |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `--ignorar <padrão>`    | Não lê o que casa com o [padrão](#padrões-do---ignorar), nem o que foi indicado pelo nome. Pode se repetir.                      |
| `--tipos <tipos>`       | Só os achados destes tipos levam ao código `1`. São `cpf`, `cpf-mascarado`, `cnpj`, `email` e `telefone`, separados por vírgula. |
| `--json`                | Escreve o resultado em [JSON](#o-json), num documento só, no fim da análise.                                                     |
| `--historico`           | Analisa os commits de um repositório do Git, e não os arquivos da pasta. Veja [No histórico do Git](#no-histórico-do-git).       |
| `--ajuda`, `--help`     | Mostra a ajuda.                                                                                                                  |
| `--versao`, `--version` | Mostra a versão. Num clone, ela pode ser a mesma em vários commits: o que identifica o código é o commit.                        |
| `--`                    | O que vem depois é um arquivo ou uma pasta, mesmo que comece com hífen.                                                          |

O `--tipos` muda só o código de saída. Os achados dos outros tipos continuam no resultado, e uma frase diz que eles não contam para o código.

No PowerShell, com o comando instalado pelo npm, escreva a lista entre aspas, como em `--tipos "cpf,cpf-mascarado"`. Para um nome que começa com hífen, use `./-clientes.csv`: o `--` não chega ao comando.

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

Com o `--historico`, os padrões valem a partir da raiz do repositório, e não da pasta atual.

## Códigos de saída

| Código | Quando                                                                            |
| ------ | --------------------------------------------------------------------------------- |
| `0`    | Tudo foi lido, e não há nenhum achado, dos tipos do `--tipos` se ele foi usado    |
| `1`    | Tudo foi lido, e há pelo menos um achado, dos tipos do `--tipos` se ele foi usado |
| `2`    | Algo não foi lido por inteiro, ou o comando foi usado errado ou falhou            |
| `130`  | A análise foi interrompida com Ctrl+C                                             |

O `2` vale mais que o `1`: com um achado e um arquivo não lido, o código é `2`, porque ninguém sabe o que há no que faltou. Só as células são lidas: um comentário, uma imagem ou a cópia de dados de uma tabela dinâmica gera um aviso e não muda o código. Uma fórmula sem o resultado salvo e uma aba de macros também não. Uma pasta sem nenhuma planilha termina em `0`, e a saída diz que nada foi analisado.

O código só vale se o comando rodou: o `npx` também termina em `1` quando não consegue baixá-lo. Num script que trata o `1` como um achado, instale o comando antes.

> ⚠️ O `0` não quer dizer que a planilha pode circular. O comando não procura nome, endereço, data de nascimento e outros dados.

## Num hook de commit

O código de saída basta para barrar um commit. Uma planilha com um achado, ou que não pôde ser lida, o impede.

### Com o `pre-commit`

Se o repositório usa o [pre-commit](https://pre-commit.com/), acrescente isto ao `.pre-commit-config.yaml` dele:

```yaml
repos:
  - repo: https://github.com/ryanvmorais/rastrodado
    rev: v1.0.0
    hooks:
      - id: rastrodado
```

O `rev` é a versão do Rastrodado. `pre-commit autoupdate` a troca pela mais nova.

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

Este `.git/hooks/pre-commit` faz o mesmo com o comando [instalado pelo npm](#como-rodar):

```sh
#!/bin/sh
# Só as planilhas que entram no commit, sem as apagadas. Sem nenhuma, o comando nem roda.
git diff --cached --name-only --diff-filter=d -z -- \
  ':(icase)*.csv' ':(icase)*.tsv' ':(icase)*.xlsx' ':(icase)*.xlsm' \
  ':(icase)*.xls' ':(icase)*.xlsb' ':(icase)*.ods' |
  xargs -0 -r rastrodado --
```

> ⚠️ O comando lê o arquivo que está na pasta, e não o que vai no commit. Se você mudou a planilha depois do `git add`, os dois são diferentes, e um hook escrito à mão confere o errado. O `pre-commit` não tem esse problema: ele guarda à parte o que não entrou no commit antes de rodar.

### Listas longas

O `pre-commit` e o `xargs` dividem uma lista de arquivos longa demais em várias chamadas. O bloqueio continua certo, porque basta uma delas falhar. O total de pessoas passa a ser o de cada parte: para o total de todas as planilhas, rode o comando na pasta.

## No histórico do Git

Apagar uma planilha de um repositório não a tira dos commits em que ela esteve, e quem clona o repositório a recebe. Com `--historico`, o comando analisa as versões que estão nos commits, e não os arquivos da pasta:

```bash
# Analise o repositório da pasta atual
npx rastrodado --historico .
```

É preciso ter o [Git](https://git-scm.com/) 2.39 ou mais novo, que nenhuma outra opção usa. Indique a raiz do repositório, e só uma: uma subpasta é recusada, porque o histórico é analisado inteiro. Um repositório _bare_ também serve. O comando não busca nada na rede, não roda os hooks nem os filtros do repositório e não muda nada nele.

> **Cuidado:** use o `--historico` num repositório que você clonou ou criou. Uma pasta que já chega com o `.git` dentro, como a de um ZIP, traz os arquivos internos de quem a montou, e eles podem citar pastas fora dela. O próprio Git as abre, e, no Windows, uma delas pode ser de rede. Isso não é próprio do Rastrodado: outros comandos do Git também as abrem. Nesse caso, peça o endereço do repositório, para o clonar, ou um arquivo feito com o `git bundle`, que só leva os commits e o conteúdo deles.

Este é o resultado de um repositório em que uma planilha foi corrigida e depois apagada:

```text
dados/clientes.csv
Versão de 12/03/2026, commit 05cb3ec, só no histórico.
- 2 pessoas, contadas pelos CPFs diferentes.
- coluna B (CPF): 2 de CPF. Na coluna inteira.
Outras versões com algum dos dados procurados:
- 10/02/2026, commit 76c190c, só no histórico: CPF e e-mail, 3 pessoas.

3 pessoas, contadas pelos CPFs diferentes.
Quem aparece em mais de uma versão conta uma vez.

2 planilhas no histórico, em 3 versões: 2 com algum dos dados procurados, 1 sem nenhum deles.
O que nenhuma branch, tag ou stash alcança não foi olhado, como o que só está no reflog.
Procurados: CPF, CNPJ, e-mail e telefone.
Nomes, endereços, datas de nascimento e outros dados não são procurados.
Apagar um arquivo não o tira do histórico. Veja o que fazer em https://github.com/ryanvmorais/rastrodado/blob/main/docs/linha-de-comando.md
```

Uma versão é um conteúdo diferente, e não um commit: a planilha que ficou igual por cem commits é uma versão só. O commit e a data são os do primeiro em que ela entrou num caminho analisado: um conteúdo que antes esteve num TXT ou num caminho ignorado pode ser mais antigo do que a data mostra. Em cada planilha, a versão mais recente com achado sai completa, como também as que não foram lidas por inteiro. As outras com achado saem em uma linha. Todas as colunas de todas as versões estão no [JSON](#o-json).

### O que o histórico alcança

São analisadas:

- as versões que estão nos commits das branches, também as remotas já baixadas, das tags, de toda a pilha do `stash` e de qualquer outra referência que o clone tenha;
- as planilhas apagadas, movidas, renomeadas ou alteradas, e as que nasceram num merge;
- os formatos de uma [pasta](#o-que-é-lido): CSV, TSV, XLSX e XLSM. Os XLS, XLSB e ODS saem como não lidos.

Ficam de fora:

- o que só o reflog alcança e os objetos soltos;
- os arquivos da pasta que não entraram em nenhum commit, mesmo depois do `git add`;
- os TXT, que são só contados: para analisar um, [copie-o para um arquivo](#copiar-uma-versão-para-um-arquivo);
- os links simbólicos, também só contados, e o que está em `node_modules`;
- os submódulos: analise o repositório de cada um;
- o que está só no servidor, como os commits de um pull request do GitHub que o clone não traz.

Nenhuma saída traz o autor ou a mensagem de um commit, nem o nome de uma branch, de uma tag ou de um `stash`. Com o hash curto, dá para chegar a eles no próprio repositório.

### Quando falta uma parte

Um histórico incompleto nunca passa por limpo. O que existe é analisado, o total vira um "pelo menos", e o código é `2`, também quando há um achado:

| O que falta                            | O que fazer                                                                                                                   |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Os commits antigos, num clone raso     | `git fetch --unshallow` e analise de novo                                                                                     |
| Conteúdos, num clone parcial           | Clone de novo, sem `--filter`: o comando não os busca na rede                                                                 |
| A planilha que está no Git LFS         | O histórico só tem a referência dela. Num clone à parte, vá ao commit, baixe os arquivos com `git lfs pull` e analise a pasta |
| Uma versão com mais de 256 MB          | [Copie-a para um arquivo](#copiar-uma-versão-para-um-arquivo) e analise o arquivo                                             |
| Um conteúdo que o Git não consegue ler | Confira o repositório com `git fsck`. Outro clone pode ter o conteúdo inteiro                                                 |

### Num CI

Um CI costuma baixar só os últimos commits. O clone é raso, e o comando termina em `2` até o histórico vir inteiro. No GitHub Actions, isso é o `fetch-depth: 0`:

```yaml
jobs:
  historico:
    runs-on: ubuntu-26.04
    steps:
      - uses: actions/checkout@v7
        with:
          fetch-depth: 0
      - uses: actions/setup-node@v7
        with:
          node-version: 24
      - run: npx --yes rastrodado@1.0.0 --historico .
```

O `--yes` dispensa a pergunta do `npx`, e o `@1.0.0` fixa a versão do comando. No GitLab, o que traz o histórico inteiro é a variável `GIT_DEPTH` com `0`.

O histórico inteiro é analisado a cada vez. Para barrar só as planilhas novas, use o [hook de commit](#num-hook-de-commit).

### Uma versão que nunca vai ser lida

Um commit antigo não muda. Se há nele um XLS ou uma planilha com senha, o comando termina em `2` para sempre, a não ser que você a tire da análise por escrito:

```bash
# Deixe de fora todas as versões que estiveram neste caminho
npx rastrodado --historico . --ignorar "dados/antiga.xls"
```

Antes, [copie a versão para um arquivo](#copiar-uma-versão-para-um-arquivo), salve-a como XLSX e analise a cópia: ignorada, ela pode ter qualquer coisa. O padrão tira todas as versões daquele caminho, também as que podiam ser lidas. Uma que esteve em outro caminho continua a ser analisada por ele, até que os dois sejam ignorados.

### Copiar uma versão para um arquivo

O `git show` escreve o arquivo como estava num commit. Use o hash e o caminho que estão no resultado, e guarde a cópia fora do repositório, para ela não entrar em outro commit:

```bash
git show 05cb3ec:dados/clientes.csv > ../clientes-antiga.csv
```

- **O caminho não existe nesse commit.** A planilha foi movida depois, e o resultado mostra o caminho mais recente. Use um dos que vêm em "Também esteve em".
- **O nome foi omitido.** `git ls-tree -r --name-only 05cb3ec` lista os arquivos do commit, com os nomes inteiros.
- **No Windows,** use o Git Bash ou o Prompt de Comando. No PowerShell anterior ao 7.4, o `>` trata o conteúdo como texto e estraga um XLSX.

A cópia tem os dados da planilha. Apague-a quando terminar.

### O que fazer com um achado

O comando só mostra onde os dados estão. O que fazer depende de quem já teve acesso ao repositório:

1. **Se ele já foi público ou compartilhado, conte com uma cópia fora do seu alcance.** Tirar os dados do histórico não os tira dos clones e dos forks de outras pessoas. Fale com o encarregado de dados. Se for o caso de comunicar um incidente, a [página](https://rastrodado.ryanmorais.com.br/) monta um texto de apoio a partir da [cópia de cada versão](#copiar-uma-versão-para-um-arquivo).
2. **Se ele ainda vai ser aberto ao público,** publique um repositório novo, com os arquivos de agora e sem os commits antigos. Analise antes também a pasta: o `--historico` não a olha.
3. **Se o histórico precisa continuar, reescreva-o.** O guia do GitHub, [Remover dados confidenciais de um repositório](https://docs.github.com/pt/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository), mostra como, com o `git filter-repo`. Isso troca o hash dos commits e não tem volta: todos os que têm um clone precisam participar. No GitHub, os commits antigos ainda podem ser abertos por um pull request ou pelo hash, e o guia diz quando pedir a remoção ao suporte.

Depois de reescrever, faça um clone novo e analise-o. O clone antigo ainda tem os commits de antes e, se alguém o enviar de novo, eles voltam.

## O que sai na tela

Nenhum valor de célula aparece no resultado, no JSON ou numa mensagem de erro. O log de um CI pode ser público, e por isso valem também estas regras:

- O nome de uma coluna ou de uma aba que contém um dos dados procurados é omitido, e o resultado dá a posição dela.
- O nome de um arquivo ou de uma pasta que contém um deles vira `[nome omitido]`. Se há mais de um arquivo, a posição na lista vem ao lado: `clientes/[nome omitido] (arquivo 3 de 40)`. Com o `--historico`, não vem: o commit já diz onde a versão está.
- Os caracteres que mexem com a cor, o cursor ou a ordem do texto num terminal são retirados dos nomes. No JSON, os dos nomes de coluna e de aba saem escapados.
- Um CI trata como instrução um texto do log que começa por `::` ou que tem `##` antes de um colchete. Num nome assim, a saída põe um espaço no meio dos dois sinais: `##[` aparece como `# #[`. No JSON, um dos sinais sai escapado, e quem lê o documento recebe o nome sem mudança.

Os outros nomes aparecem como são. Um nome de pessoa num arquivo, numa aba ou numa coluna não é reconhecido como dado.

## O JSON

Com `--json`, a saída padrão traz um documento só, e nada além dele. As mensagens sobre o que não pôde ser aberto vão também para a saída de erro, menos com o `--historico`: ali, o que falta está só no documento. Num erro de uso, como uma opção desconhecida, não há documento.

Este é o resultado de um CSV com duas colunas de dados. Para caber aqui, a lista `colunas` traz só uma, e o `conjunto`, só o começo:

```json
{
  "versaoDoFormato": 1,
  "historico": null,
  "tiposQueMudamOCodigo": ["cpf", "cpf-mascarado", "cnpj", "email", "telefone"],
  "arquivos": [
    {
      "caminho": "planilhas/clientes.csv",
      "caminhoOmitido": false,
      "versao": null,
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

| Campo                  | O que traz                                                                                                                           |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `versaoDoFormato`      | A versão deste formato.                                                                                                              |
| `historico`            | `null`, a não ser com o `--historico`. Com ele, se o [histórico](#o-histórico-e-as-versões) estava completo.                         |
| `tiposQueMudamOCodigo` | Os tipos que levam ao código `1`: os do `--tipos` ou, sem ele, os cinco.                                                             |
| `arquivos`             | Um item por arquivo analisado, também os sem achado e os recusados. Com o `--historico`, um por versão. Vazia se nada foi analisado. |
| `conjunto`             | O total de todos. `null` se nada foi analisado.                                                                                      |
| `foraDaAnalise`        | O que não foi analisado, e por quê.                                                                                                  |

### Cada arquivo

| Campo            | O que traz                                                                                                       |
| ---------------- | ---------------------------------------------------------------------------------------------------------------- |
| `caminho`        | O caminho, sempre com `/`.                                                                                       |
| `caminhoOmitido` | `true` se um nome do caminho foi trocado por `[nome omitido]`.                                                   |
| `versao`         | A [versão do histórico](#o-histórico-e-as-versões). `null` sem o `--historico`.                                  |
| `tipo`           | `planilha` ou, se o arquivo não foi lido, `recusa`.                                                              |
| `arquivo`        | A posição entre os arquivos analisados, a partir de 1.                                                           |
| `motivo`         | Só na recusa, e então os campos abaixo não existem. É um dos [motivos](#motivos-de-recusa).                      |
| `procurados`     | Os tipos procurados.                                                                                             |
| `tabelas`        | As [tabelas](#cada-tabela): uma por aba ou, num CSV, uma só.                                                     |
| `distintos`      | Para `cpf`, `cnpj`, `email` e `telefone`, a [contagem](#as-contagens) dos valores diferentes do arquivo inteiro. |
| `pessoas`        | [De quantas pessoas](#as-contagens) são os dados.                                                                |
| `avisos`         | Os [avisos](#avisos) que não são de uma aba.                                                                     |

O `conjunto` tem `tipo`, que é sempre `conjunto`; `arquivos`, com quantos foram analisados; `recusados`, com quantos deles não foram lidos; e `procurados`, `distintos`, `pessoas` e `avisos`, como os de um arquivo.

### O histórico e as versões

Só com o `--historico`. Ali, os números do `conjunto` contam versões, e não arquivos.

| Campo de `historico` | O que traz                                                                                                                        |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `completo`           | `false` se falta algo no clone. O código é, então, `2`                                                                            |
| `faltas`             | O que falta: `clone-raso`, `clone-parcial` ou `leitura-interrompida`, se o Git parou antes do fim. Vazia com o histórico completo |

O `completo` fala do que o clone traz, e não do que foi lido. Uma versão recusada, danificada ou grande demais não o muda, mas também leva ao código `2`: ela é um item de tipo `recusa` ou está no `naoAbertos`.

| Campo de `versao` | O que traz                                                                                    |
| ----------------- | --------------------------------------------------------------------------------------------- |
| `commit`          | O hash inteiro do commit mais antigo em que ela entrou                                        |
| `data`            | A data desse commit, no fuso dele, como `2026-03-12T10:24:51-03:00`. `null` se ela é inválida |
| `noCommitAtual`   | Se o conteúdo está no commit atual, também num TXT ou num caminho ignorado                    |
| `outrosCaminhos`  | Os outros caminhos em que ela esteve, cada um com `caminho` e `caminhoOmitido`                |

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

| Campo de `foraDaAnalise` | O que traz                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ignorados`              | Quantos `arquivos` e quantas `pastas` casaram com um padrão. Os arquivos de uma pasta ignorada não são contados.                                                                                                                                                                                                                                                                                    |
| `padroesSemUso`          | Os padrões que não casaram com nada.                                                                                                                                                                                                                                                                                                                                                                |
| `txt`                    | Quantos TXT havia nas pastas ou, com o `--historico`, em quantos caminhos dos commits.                                                                                                                                                                                                                                                                                                              |
| `temporarios`            | Quantos arquivos `~$`, que o Excel cria com uma planilha aberta, havia, contados do mesmo jeito.                                                                                                                                                                                                                                                                                                    |
| `links`                  | Quantos links simbólicos havia, contados do mesmo jeito.                                                                                                                                                                                                                                                                                                                                            |
| `naoAbertos`             | O `caminho` e o `motivo` do que não pôde ser aberto: `nao-existe`, `sem-acesso` ou `nao-e-arquivo`, com a `versao` em `null`. Com o `--historico`, as versões que não puderam ser entregues, com a `versao` e o `motivo`: `conteudo-ausente`, num clone parcial, `grande-demais`, acima de 256 MB, ou `leitura-interrompida`. Com algum, o código é `2`, e as contagens do `conjunto` são parciais. |
