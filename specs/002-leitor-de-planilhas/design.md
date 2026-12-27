---
feature: Leitor de planilhas, de CSV e XLSX para tabelas, com aviso de tudo o que não foi lido
status: concluído
date: 2026-12-22
related:
  - 002-leitor-de-planilhas/requirements.md
  - 001-fundacao/design.md
origin: concepção
---

# 002 — Leitor de planilhas — Design

## Visão geral da abordagem

O leitor é uma função só, `lerPlanilha(blob)`, que devolve um gerador assíncrono de eventos: o formato do arquivo, cada tabela, as linhas dela em lotes, o fim de cada tabela com os avisos e o fim do arquivo. Quem usa o motor percorre os eventos sem saber de qual formato vieram, e a memória não cresce com o número de linhas.

O caminho tem três partes. A primeira olha os bytes e decide o formato, ou recusa. A segunda é própria de cada formato e transforma bytes em linhas: a do CSV descobre codificação e separador e trata as aspas; a do XLSX abre o ZIP, descompacta com o `DecompressionStream` e percorre o XML aos poucos. A terceira é comum: recebe linhas, acha o cabeçalho, monta os lotes e junta os avisos. Assim, CSV e XLSX só diferem até virarem linhas (RF-03).

Tudo é escrito em `public/js/motor/planilha/`, sem dependência, com o que existe no navegador e no Node.

## Layout de módulos / componentes

```text
public/js/motor/planilha/
  ler-planilha.js               lerPlanilha(blob): a entrada, e a única função para quem usa o motor
  formato.js                    decide o formato pelos bytes, ou o motivo da recusa
  tabela.js                     de linhas para eventos: lotes, larguras e fim da tabela
  cabecalho.js                  acha o cabeçalho na amostra do começo
  avisos.js                     os códigos de aviso e de recusa, e a contagem deles
  limites.js                    os valores dos limites, com o motivo de cada um
  csv/
    codificacao.js              UTF-8, UTF-16 ou Windows-1252
    separador.js                sep=, ou o separador que melhor divide a amostra
    linhas.js                   aspas, células e linhas
  xlsx/
    zip.js                      diretório do ZIP, descompactação com limite e CRC-32
    xml.js                      leitor de XML aos poucos
    pasta.js                    abas, relações e conteúdo fora das células
    textos.js                   lista de textos do arquivo
    folha.js                    células e linhas de uma aba
test/
  ajudas/
    montar-xlsx.js              monta os bytes de um XLSX, certo ou defeituoso
    juntar-eventos.js           junta os eventos de uma leitura num resultado só, para comparar
  planilha/
    *.test.js                   um arquivo por tema dos requisitos
    segundo-leitor.test.js      compara com o @xlsxflow/core
  navegadores/
    leitor.navegador.js         as mesmas planilhas no Chromium, no Firefox e no WebKit
```

Mudam também `package.json`, `pnpm-lock.yaml`, `tsconfig.json`, `.github/workflows/ci.yml`, `docs/stack.md`, os dois README, o `CONTRIBUTING.md` e o `CLAUDE.md`.

## Modelo de dados

### Eventos

Todo evento traz em `tipo` o nome da primeira coluna.

| Evento          | Campos                                                                                                              | Quando                                 |
| --------------- | ------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| `arquivo`       | `formato` (`"csv"` ou `"xlsx"`), `codificacao` e `separador` (`null` no XLSX; `separador` também com uma coluna só) | primeiro, se o formato é aceito        |
| `tabela`        | `aba`, `nome`, `oculta`, `cabecalho`, `linhaDoCabecalho`, `colunas`, `anteriores`                                   | uma por aba com células; uma no CSV    |
| `linhas`        | `linhas`                                                                                                            | zero ou mais, depois da `tabela` delas |
| `fim-da-tabela` | `completa`, `totalDeLinhas`, `totalDeColunas`, `ultimaLinha`, `avisos`                                              | um por `tabela`                        |
| `fim`           | `avisos` que não pertencem a uma tabela                                                                             | último, na leitura aceita              |
| `recusa`        | `motivo`                                                                                                            | último, no lugar de tudo o que falta   |

Uma recusa nunca vem depois de uma `tabela`. O `formato` do XLSM é `"xlsx"`. No CSV, `aba` é 1 e `nome` é `null`.

### Tipos

```js
/** @typedef {string | number | boolean | { erro: string }} Valor */

/**
 * @typedef {object} Linha
 * @property {number} numero A linha no arquivo, a partir de 1.
 * @property {number[]} posicoes As colunas preenchidas, a partir de 1, em ordem crescente.
 * @property {Valor[]} valores O valor de cada posição, na mesma ordem.
 */

/**
 * @typedef {object} Coluna
 * @property {number} posicao A partir de 1.
 * @property {string | null} nome O texto do cabeçalho; `null` se não há cabeçalho ou ele é vazio.
 * @property {boolean} oculta Sempre `false` no CSV.
 */
```

O tipo do valor é o próprio tipo do JavaScript (ADR-5). No CSV, todo valor é texto. Célula vazia não aparece na linha (ADR-4), e linha sem célula preenchida não é entregue.

`cabecalho` é `"achado"`, `"ausente"` ou `"incerto"` (ADR-6). Com `"incerto"`, as colunas trazem o nome, e quem mostra decide se confia nele.

### Motivos de recusa

`vazio`, `tipo-desconhecido`, `xls-antigo`, `xlsb`, `ods`, `com-senha`, `html`, `corrompido` e `leitura-interrompida` (o sistema deixou de entregar os bytes, como num arquivo apagado durante a leitura).

### Avisos

Cada aviso é `{ codigo, aba, ... }`, com contagens e posições e nunca um texto da planilha (RF-17). Os que marcam a tabela como incompleta:

| Código                 | Campos       | O que houve                                                      |
| ---------------------- | ------------ | ---------------------------------------------------------------- |
| `limite`               | `limite`     | a leitura parou num dos limites abaixo; o campo traz o nome dele |
| `parte-corrompida`     |              | os bytes, o XML ou o CRC-32 não conferem                         |
| `leitura-interrompida` |              | o sistema deixou de entregar os bytes                            |
| `texto-ausente`        | `quantidade` | células apontam para um texto que não pôde ser lido              |
| `celula-cortada`       | `quantidade` | células passaram do limite de caracteres e foram cortadas        |
| `falha-interna`        |              | um erro do próprio leitor; a mensagem original não sai           |

A última linha lida está em `ultimaLinha`, no `fim-da-tabela`. Os que não tiram a tabela de completa:

| Código                     | Campos                                 | O que houve                                                                        |
| -------------------------- | -------------------------------------- | ---------------------------------------------------------------------------------- |
| `aspa-sem-par`             | `quantidade`, `linhas` (100 primeiras) | a aspa foi tratada como texto                                                      |
| `aspas-ignoradas`          | `linha`                                | dali em diante, toda aspa é texto (ADR-7)                                          |
| `linhas-tortas`            | `quantidade`                           | linhas com largura diferente da do cabeçalho                                       |
| `caracteres-ilegiveis`     | `quantidade`                           | bytes que a codificação declarada pelo BOM não explica                             |
| `formula-sem-resultado`    | `quantidade`                           | fórmulas sem resultado salvo                                                       |
| `conteudo-nao-lido`        | `conteudos`                            | a aba tem `"comentarios"`, `"caixas-de-texto"`, `"imagens"` ou `"graficos"`        |
| `aba-nao-lida`, no `fim`   | `motivo`                               | a aba é só um gráfico, é de macro ou de diálogo, ou está corrompida desde o começo |
| `copia-de-dados`, no `fim` | `origens`                              | o arquivo guarda dados de `"tabela-dinamica"` ou de `"outra-planilha"`             |

### Limites

| Limite                                                      | Valor                    | Motivo                                                                                       |
| ----------------------------------------------------------- | ------------------------ | -------------------------------------------------------------------------------------------- |
| XLSX descompactado, no total                                | 2 GB                     | 5 vezes a planilha de 1 milhão de linhas e 7 colunas, que tem 390 MB                         |
| Texto entregue por XLSX                                     | 2 bilhões de caracteres  | uma célula repetida aponta para o mesmo texto: poucos bytes poderiam render trabalho sem fim |
| Lista de textos do XLSX, descompactada                      | 256 MB                   | fica inteira na memória; a mesma planilha usa 100 MB                                         |
| Diretório do ZIP e cada parte de estrutura (abas, relações) | 16 MB                    | ficam inteiros na memória e, numa planilha comum, têm poucos KB                              |
| Abas por XLSX                                               | 10 mil                   | muitas podem apontar para a mesma parte: poucos KB poderiam render trabalho sem fim          |
| Colunas por tabela                                          | 16.384                   | o máximo do Excel                                                                            |
| Colunas por XLSX, na soma das abas                          | 1 milhão                 | o resultado da análise guarda todas: são 61 abas com a largura máxima do Excel               |
| Caracteres por célula                                       | 1 milhão                 | o Excel para em 32.767; a folga é para o CSV                                                 |
| Caracteres por linha                                        | 16 milhões               | a linha fica inteira na memória                                                              |
| Releitura por causa de aspas no CSV                         | 64 milhões de caracteres | sem ele, um arquivo só de aspas faria o leitor reler o mesmo trecho sem fim                  |

Os valores e os motivos moram em `limites.js` (RNF-05). O CSV não tem limite de tamanho nem de linhas. Passar do limite de caracteres por célula corta a célula, e a leitura segue; passar do de releitura gera `aspas-ignoradas`; passar do de abas recusa o arquivo; nos outros, a leitura da tabela para e ela fica incompleta.

## Componentes

### Entrada (`ler-planilha.js`)

Recebe um `Blob` (ou `File`, que é um `Blob`), pede o formato e chama o leitor certo. É a única fronteira de erro: uma falha prevista já chega como código, e qualquer outra vira `falha-interna`, sem a mensagem original (RF-17). Se nenhuma tabela saiu, a falha vira recusa. Quem para de percorrer os eventos no meio cancela a leitura e libera o arquivo.

### Formato (`formato.js`)

Decide nesta ordem (RF-01, RF-02):

1. **Sem bytes:** `vazio`.
2. **ZIP** (`PK`): lê o diretório. Com a parte principal de uma planilha do Office, é XLSX; com `workbook.bin`, `xlsb`; com o `mimetype` do OpenDocument de planilha, `ods`; com uma entrada cifrada, `com-senha`; com outra coisa, como um DOCX, `tipo-desconhecido`. Sem diretório legível, `corrompido`.
3. **Contêiner OLE** (`D0 CF 11 E0`): percorre a lista de nomes internos. `EncryptedPackage` é `com-senha`; `Workbook` ou `Book`, `xls-antigo`; o resto, `tipo-desconhecido`.
4. **Texto:** descoberta a codificação, um começo de documento HTML ou uma `<table>` é `html`; `%PDF-`, `{\rtf` e `<?xml` são `tipo-desconhecido`. Bytes de controle que um texto não tem também são.
5. **O que sobra** é CSV.

### CSV (`csv/`)

**Codificação** (RF-06). O BOM decide, quando existe. Sem ele, bytes zero alternados no começo indicam UTF-16 e a ordem dos bytes. Senão, o arquivo inteiro é conferido como UTF-8 estrito antes da primeira linha; se falhar, é Windows-1252 (ADR-8).

**Separador** (RF-07). Uma primeira linha `sep=X` decide e é descartada. Senão, os quatro candidatos leem as primeiras 300 linhas, até 1 MB, e vence o que dá a mesma largura, maior que 1, à maior parte delas; no empate, o que dá mais colunas. Se nenhum divide, a tabela tem uma coluna.

**Linhas** (RF-08, RF-09). Uma máquina de estados percorre o texto aos poucos. A aspa só abre célula no começo dela. O trecho desde a aspa aberta fica guardado, para a releitura do ADR-7. O número da linha é o da linha do texto em que ela começa.

### XLSX (`xlsx/`)

**ZIP** (`zip.js`). Lê o diretório central, no fim do arquivo, inclusive no formato ZIP64, e cada parte com `Blob.slice`, sem carregar o arquivo. Aceita os métodos 0 e 8. O limite conta os bytes que saem da descompactação, nunca o tamanho declarado (RF-16). No fim de cada parte, o tamanho e o CRC-32 têm de conferir, porque o `DecompressionStream` não os verifica em `deflate-raw` (ADR-10).

**XML** (`xml.js`). Percorre o texto e avisa a abertura, o texto e o fechamento de cada elemento, com o nome sem o prefixo. Respeita aspas simples e duplas nos atributos, CDATA, comentários e referências numéricas (RF-14). Não aceita `DOCTYPE`: planilha não usa, e é por ele que se declaram entidades que se multiplicam ou apontam para fora.

**Pasta** (`pasta.js`). Chega às abas pelas relações, nunca por nome de arquivo presumido, e aceita os tipos de relação das duas variantes do padrão, a comum e a estrita. O estado `hidden` ou `veryHidden` marca a aba (RF-10). As relações de cada aba dizem se há comentário e desenho; o desenho é aberto só para distinguir imagem, caixa de texto e gráfico (RF-13). As relações da pasta dizem se há registros guardados de tabela dinâmica ou valores de outra planilha; eles não são abertos.

**Textos** (`textos.js`). Lê a lista de textos inteira antes das abas, juntando os trechos de formatação diferente e deixando de fora a anotação fonética. Desfaz o escape `_xHHHH_`, com que o Excel grava caracteres de controle. Se a leitura parar no meio, vale o que foi lido (RF-15).

**Folha** (`folha.js`). Lê as colunas ocultas, que vêm antes dos dados, e depois as linhas. Célula ou linha sem endereço fica na posição seguinte à anterior. O tipo gravado decide o valor (RF-11, RF-12); um número que não se lê como número, ou um inteiro que perderia algarismos, sai como texto.

### Tabela e cabeçalho (`tabela.js`, `cabecalho.js`)

Guarda as primeiras 30 linhas com células, ou menos se passarem de 1 milhão de caracteres, acha o cabeçalho e emite a `tabela`. Depois repassa as linhas em lotes de até 1.000, fechados antes se chegarem a 1 milhão de caracteres.

O cabeçalho sai em três passos (RF-04, RF-05):

1. **Candidata:** a primeira linha com pelo menos metade das células preenchidas da linha mais cheia da amostra. As anteriores vão para `anteriores`.
2. **Ausente:** a candidata tem, sozinho numa célula, um número, uma data, um e-mail, um telefone, um CPF ou um CNPJ. Ela passa a contar como dado.
3. **Achado ou incerto:** é `"achado"` se, em pelo menos uma coluna, a maioria das células de baixo é de um desses tipos, que a candidata não tem. Senão, é `"incerto"`.

Os padrões de data, e-mail e telefone daqui só respondem "isto parece dado?". Eles não reconhecem dado pessoal nas colunas.

## Interfaces

```js
import { lerPlanilha } from "./motor/planilha/ler-planilha.js";

for await (const evento of lerPlanilha(blob)) {
  if (evento.tipo === "linhas") for (const linha of evento.linhas) contar(linha);
}
```

| Interface               | Contrato                                                                                 |
| ----------------------- | ---------------------------------------------------------------------------------------- |
| `lerPlanilha(blob)`     | gerador assíncrono dos eventos acima; não lança exceção por causa do conteúdo do arquivo |
| `pnpm test:navegadores` | `node --test test/navegadores/leitor.navegador.js`; pede os navegadores do Playwright    |
| Job `navegadores` do CI | instala os três navegadores e roda o comando acima; informa, sem ser exigido na `main`   |

Uma linha nova não espera quem lê: o gerador só avança quando o próximo evento é pedido.

## ADRs

### ADR-1 — Leitor de CSV próprio

**Decisão.** O CSV é lido por código do repositório.
**Alternativas.** Uma biblioteca copiada para `public/`, já que o RNF-04 proíbe dependência na página.
**Porquê.** O que dá trabalho num CSV real é a codificação, o cabeçalho fora do lugar e a aspa perdida, e isso teria de ser escrito de qualquer jeito. Uma cópia de biblioteca não recebe correção pelo Dependabot.
**Trade-off.** As regras das aspas são nossas para manter e testar.

### ADR-2 — Leitor de XLSX próprio, comparado com outro nos testes

**Decisão.** O XLSX é lido por código do repositório, sobre o `DecompressionStream`. O `@xlsxflow/core` entra em `devDependencies`, e um teste compara os valores dos dois.
**Alternativas.** `@xlsxflow/core`, `read-excel-file`, `hucre` ou SheetJS copiado para `public/`.
**Porquê.** Medido em 2026-12-22, no Chrome, num notebook com 8 GB de memória, com planilha sintética de 7 colunas:

| Leitor                   | 100 mil linhas | 1 milhão de linhas           |
| ------------------------ | -------------- | ---------------------------- |
| protótipo próprio        | 0,8 s, 170 MB  | 6,6 s, 767 MB                |
| `@xlsxflow/core` 1.2.1   | 2,0 s, 290 MB  | 23,7 s, 1.088 MB             |
| `read-excel-file` 9.3.28 | 1,4 s, 204 MB  | 17,1 s, 1.242 MB             |
| `hucre` 1.4.0            | 1,3 s, 314 MB  | interrompido acima de 1,8 GB |
| SheetJS 0.20.3           | 2,2 s, 345 MB  | interrompido acima de 1,8 GB |

Só o protótipo ficou dentro do RNF-02.
**Trade-off.** O protótipo errou 2 de 8 variações do formato, uma delas em silêncio. Por isso o RF-14 e o segundo leitor nos testes. Os tempos acima são de antes desse tratamento, e as metas são medidas de novo no leitor final.

### ADR-3 — O resultado sai em lotes, por um gerador assíncrono

**Decisão.** `lerPlanilha` devolve eventos à medida que lê.
**Alternativas.** (a) A planilha inteira num objeto; (b) funções de retorno, uma por tipo de evento.
**Porquê.** Um milhão de linhas em objetos não cabe na meta de memória. O gerador dá a quem consome o controle do ritmo e o cancelamento, o que as funções de retorno não dão.
**Trade-off.** Só no fim da tabela se sabe se ela está completa: quem mostra um resultado precisa esperar o `fim-da-tabela`.

### ADR-4 — A linha traz só as células preenchidas

**Decisão.** Posições e valores em duas listas paralelas, sem as vazias.
**Alternativas.** Uma lista com um lugar para cada coluna.
**Porquê.** Num XLSX, uma linha pode ter só a célula da coluna 16.384, em poucos bytes. Com um lugar por coluna, um arquivo pequeno renderia bilhões de posições vazias.
**Trade-off.** Achar uma coluna numa linha pede uma busca, em vez de um índice direto.

### ADR-5 — O tipo do valor é o tipo do JavaScript

**Decisão.** Texto é `string`, número é `number`, lógico é `boolean` e erro é `{ erro }`.
**Alternativas.** Um objeto `{ tipo, valor }` por célula.
**Porquê.** São milhões de células, e o objeto só repetiria o que o `typeof` já diz. `String(12345678901)` sai por extenso, como pede o RF-11, e todo inteiro de até 15 dígitos é exato em `number`. O inteiro mais longo, que perderia algarismos, sai como `string`.
**Trade-off.** A forma como o número foi escrito no arquivo (`1.50` ou `1.5`) se perde; o valor, não.

### ADR-6 — O cabeçalho tem três respostas

**Decisão.** `"achado"`, `"ausente"` ou `"incerto"`, pela regra descrita em "Tabela e cabeçalho".
**Alternativas.** (a) Só achado ou ausente; (b) uma lista de nomes comuns de coluna, como "nome" e "cpf".
**Porquê.** Uma lista de nomes de pessoas sem cabeçalho é igual a uma tabela de textos com cabeçalho. Responder "achado" poria o nome de alguém como título de coluna sem que ninguém soubesse da dúvida. A lista de nomes comuns só acertaria o que está nela.
**Trade-off.** Uma tabela só de textos, como nome, cidade e situação, sai como incerta mesmo com cabeçalho. Um cabeçalho com um ano sozinho ("2025") é tomado por dado. Numa tabela de até duas colunas, um título acima do cabeçalho pode ser tomado por ele. Nos três casos, nenhuma linha se perde.

### ADR-7 — A aspa fora de lugar volta a leitura

**Decisão.** Dentro de uma célula entre aspas, a aspa que não é dupla nem termina a célula é tratada assim: se a célula ainda está na linha em que começou, a aspa é texto; se já passou de uma linha, a leitura volta à linha de abertura e trata aquela primeira aspa como texto. O mesmo vale se o arquivo acaba, ou se a célula chega ao limite de caracteres, com a aspa aberta. As releituras têm um limite somado; depois dele, toda aspa é texto.
**Alternativas.** (a) Voltar só quando a aspa nunca fecha; (b) nunca voltar e avisar.
**Porquê.** A aspa perdida quase sempre encontra outra adiante. Em (a), as linhas entre as duas virariam uma célula só, em silêncio.
**Trade-off.** Uma célula de várias linhas que tenha aspas soltas no meio, sem duplicá-las, é separada em linhas. O aviso `aspa-sem-par` diz onde.

### ADR-8 — O CSV é conferido inteiro como UTF-8 antes da primeira linha

**Decisão.** Uma passada só para a codificação, e outra para ler.
**Alternativas.** Decidir por uma amostra do começo.
**Porquê.** O primeiro acento pode estar na última linha, depois de as outras já terem sido entregues. A conferência de 110 MB levou 0,2 s.
**Trade-off.** O arquivo é lido duas vezes do disco.

### ADR-9 — Limites altos, com aviso, em vez de recusa pelo tamanho

**Decisão.** Os valores da tabela "Limites", num módulo só.
**Alternativas.** (a) Sem limite; (b) um limite pelo tamanho do arquivo.
**Porquê.** O tamanho do arquivo não diz quanto trabalho ele dá: num teste, 1,2 MB viraram 198 MB. Na velocidade do protótipo, os 2 GB seriam lidos em cerca de 35 s, o que ainda termina.
**Trade-off.** Perto dos 256 MB de textos, a memória pode passar de 1 GB. O valor é medido na implementação, e baixa se for preciso.

### ADR-10 — O CRC-32 de cada parte é conferido

**Decisão.** O leitor calcula o CRC-32 do que descompacta e o compara com o do ZIP.
**Alternativas.** Confiar no formato: um erro de compressão costuma interromper a leitura.
**Porquê.** Nem todo byte trocado interrompe. O valor de uma célula mudaria sem aviso. O cálculo passou de 1 GB/s no teste, menos de meio segundo para a planilha de 1 milhão de linhas.
**Trade-off.** A diferença só aparece no fim da parte, quando as linhas já foram entregues; a tabela sai como incompleta.

### ADR-11 — Um job do CI lê as planilhas nos três motores de navegador

**Decisão.** O job `navegadores` usa a biblioteca `playwright` com o `node:test`. Os módulos do motor são entregues à página por interceptação, sem servidor nem rede, e o resultado é comparado com o do Node. Não é check exigido nem parte do pre-commit.
**Alternativas.** (a) Testar só no Node; (b) o `@playwright/test`, com o executor dele.
**Porquê.** A descompactação, os decodificadores de texto e o `Blob` são de cada navegador, e o RNF-03 promete o mesmo resultado em todos. Um executor só mantém os testes de um jeito.
**Trade-off.** O Playwright traz versões atuais, não as mínimas do RNF-03. Para essas, a barreira é o ADR-12.

### ADR-12 — O `tsc` confere contra o ES2022

**Decisão.** O `lib` do `tsconfig.json` desce de ES2024 para ES2022.
**Alternativas.** (a) Um `tsconfig` só para o motor; (b) um plugin de compatibilidade no ESLint.
**Porquê.** O Chrome 103, o mínimo do RNF-03, não tem `toSorted`, `Object.groupBy` nem `Promise.withResolvers`. Com ES2022, o portão recusa os três, e o código que existe hoje passa sem mudança.
**Trade-off.** Os testes e os scripts, que rodam no Node 26, também ficam sem esses métodos. O `lib` não vigia as APIs do navegador, como o `ReadableStream`.

## Impacto no código existente

- **`tsconfig.json`:** `lib` e `target` passam a ES2022.
- **`package.json`:** `@xlsxflow/core` e `playwright` em `devDependencies`, e o script `test:navegadores`. O `pnpm test` não muda: o arquivo dos navegadores não termina em `.test.js`.
- **`ci.yml`:** o job `navegadores`. Os nomes `qualidade` e `seguranca` ficam.
- **Guarda de dado pessoal:** não muda. Os testes montam os bytes, e nenhuma planilha é versionada (RNF-06).
- **`digitos.js`:** não muda; o cabeçalho o usa.
- **Documentação:** `docs/stack.md`, `CLAUDE.md` e os dois README passam a citar o leitor, e o `CONTRIBUTING.md`, o teste nos navegadores.

## Riscos

| Risco                                                                        | Mitigação                                                                                                    |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| O tratamento dos casos difíceis deixar o leitor lento demais                 | medir as metas logo que a leitura do XLSX estiver de pé, antes dos casos restantes                           |
| Um erro igual no leitor e no montador de XLSX dos testes passar despercebido | o segundo leitor lê os mesmos bytes, e os arquivos do Excel, do LibreOffice e do Google são conferidos à mão |
| O WebKit ou o Firefox entregarem a descompactação de outro jeito             | o job `navegadores` lê planilhas grandes o bastante para virem em vários pedaços                             |
| A regra do cabeçalho errar em planilhas reais                                | os 50 CSVs inéditos do aceite; o ajuste da regra é feito com outros arquivos, nunca com esses                |

## Estratégia de testes

### Pontos de encaixe

| Onde o teste observa                      | O que pega                                                  | O que deixa passar                                                    |
| ----------------------------------------- | ----------------------------------------------------------- | --------------------------------------------------------------------- |
| `lerPlanilha(blob)`, no Node              | todo o comportamento dos RF-01 a RF-17                      | diferença entre navegadores; arquivo real com uma forma não imaginada |
| `lerPlanilha(blob)`, nos três navegadores | diferença de descompactação, de decodificação e de `Blob`   | as versões mínimas do RNF-03                                          |
| Valores do `@xlsxflow/core`               | célula lida errado, ou perdida em silêncio, num XLSX válido | cabeçalho, avisos e limites, que ele não tem                          |

Nenhum teste chama os módulos internos. As partes podem mudar de lugar sem mudar um teste.

### Como os testes são montados

- **Bytes:** o CSV é escrito no próprio teste, em cada codificação. O XLSX sai do `montar-xlsx.js`, que usa o `node:zlib` e aceita trocar qualquer parte, para montar o defeituoso.
- **Limites:** `lerPlanilha` aceita um segundo argumento, só para os testes, que reduz os limites: nenhum teste precisa de 2 GB. Um teste à parte confere os valores padrão.
- **Pedaços:** os casos de aspas, de codificação e de XML são lidos também de um `Blob` que entrega um byte por vez (no XLSX, com as partes sem compressão), para pegar o erro que só aparece quando um caractere ou uma marcação fica dividido.
- **Avisos sem conteúdo:** cada caso hostil planta um texto único na célula, no cabeçalho, no nome da aba e no do arquivo, e confere que ele não aparece em nenhum aviso nem recusa. O controle positivo é o mesmo texto aparecer nas linhas da planilha íntegra.
- **Testes de "não acontece":** o teste do aviso que não deve sair tem ao lado o caso em que sai.
- **Sabotagem:** cada teste é visto falhando uma vez, com a linha que ele guarda alterada; nas guardas de limite, a condição é retirada.

### Conferência à mão

As metas do RNF-01 e do RNF-02, os 50 CSVs inéditos e os XLSX salvos pelo Excel, pelo LibreOffice e pelo Google Planilhas são conferidos fora da suíte. As notas de implementação registram só números.

## Desvios

1. **`falha-interna` também é motivo de recusa (RF-17).** A lista "Motivos de recusa" não a trazia, mas "Entrada" manda que a falha sem nenhuma tabela vire recusa. Dizer `corrompido` poria no arquivo a culpa de um erro do leitor.
2. **A leitura interrompida ainda no começo entrega as linhas que chegaram (RF-15).** Se os bytes param durante a amostra do separador, antes de a tabela sair, as linhas já completas viram uma tabela incompleta. A recusa fica para quando não há nenhuma. A linha cortada pela interrupção não é entregue, porque um valor pela metade não é o do arquivo.
3. **O separador só vale se a largura mais comum da amostra é maior que 1 (RF-07).** Sem isso, uma lista de um valor por linha com vírgula em alguns deles seria dividida. No empate com a largura 1, vale a maior: um título acima do cabeçalho não esconde a tabela.
4. **O `limites.js` traz também o tamanho da amostra do separador e o dos lotes.** Eles não tiram nada do resultado, e por isso não têm aviso (RNF-05). Ficam ali para os testes os reduzirem pelo mesmo argumento.
5. **O `csv/codificacao.js` existe desde a Etapa 1,** com a leitura do fluxo em UTF-8. A descoberta das outras codificações continua na Etapa 3.
6. **Uma coluna sem nome não prova o cabeçalho (RF-05, ADR-6).** Se a primeira linha tem a célula vazia e as de baixo têm dado, a resposta continua incerta: um campo não preenchido é comum também em dado. A maioria se conta sobre as células preenchidas da coluna, porque a vazia não aparece na linha (ADR-4).
7. **O CPF e o CNPJ com toda a pontuação contam como dado pela forma (RF-05).** Os verificadores só são conferidos sem a pontuação completa, quando um código qualquer teria a mesma forma. Um documento digitado errado também não é nome de coluna.
8. **Mês e ano ("01/2025") e dois anos ("2024-2025") são nome, e não dado (RF-04).** São títulos comuns de coluna, e o segundo tem a forma de um telefone sem DDD.
9. **Uma célula com mais de 254 caracteres não é comparada com os padrões (RF-17).** É o tamanho máximo de um e-mail, o mais longo dos tipos. Numa célula de milhões de caracteres, a repetição dos padrões estoura a pilha, e a leitura acabaria em `falha-interna`.
10. **O HTML é procurado antes do XML, e a `<table>` só conta se o arquivo começa por um elemento (RF-02).** Um HTML pode começar pela declaração de XML, e o motivo próprio dele ajuda mais. Uma `<table>` dentro de uma célula é conteúdo de um CSV.
11. **Uma imagem SVG sem a declaração de XML é `tipo-desconhecido` (RF-02).** Ela é só texto, e sem isso viraria uma tabela.
12. **O byte de controle é procurado nos primeiros 1.024 caracteres (RF-02).** Um arquivo binário o tem logo no começo. Mais adiante, um deles é sujeira da exportação, e recusar a planilha inteira seria pior do que entregá-lo dentro da célula. A quebra de página, o fim de arquivo do DOS e o ESC são aceitos, porque aparecem em texto de sistemas antigos.
13. **`caracteres-ilegiveis` conta caracteres, e vale também para o UTF-16 sem BOM (RF-06).** O sinal de substituição que o arquivo já traz escrito, de uma conversão anterior, não conta: ele foi lido como está.
14. **A leitura interrompida durante a conferência da codificação não é recusada (RF-15, ADR-8).** Vale o que se viu até ali, e a segunda passada entrega as linhas e o aviso `leitura-interrompida`.
15. **A aspa solta na linha em que a célula abriu também gera `aspa-sem-par` (RF-08, ADR-7).** Ela é lida como texto, e a célula pode ter engolido a vizinha. A `quantidade` conta linhas, e não aspas, para casar com a lista `linhas`; o número é o da linha do texto em que a aspa está.
16. **Na célula que já tem uma aspa solta, a duplicada não vale uma (RF-08, ADR-7).** Quem gravou `"Loja "Um""` não duplica as aspas de dentro, e a última fecha a célula. Lida como duplicada, ela juntava a célula à vizinha e deslocava as colunas; o ensaio achou o caso num arquivo real.
17. **A volta que passa do limite de releitura ainda acontece (RF-08, ADR-7).** Só dali em diante toda aspa é texto. Sem ela, as linhas presas pela última aspa virariam uma célula. A linha dela sai em `aspas-ignoradas`, e não também em `aspa-sem-par`.
18. **O separador mais votado perde para um que dá mais colunas e já divide a primeira linha preenchida, se este tem pelo menos 80% das linhas dele (RF-07).** Numa coluna de valores como "1,50", a vírgula divide toda linha de dados, e bastavam poucas linhas estragadas para ela vencer o ponto e vírgula.
19. **O byte de controle não é procurado no UTF-16 (RF-01, RF-02).** O BOM ou os zeros alternados já mostraram que é texto. O ensaio achou um CSV em UTF-16 com caracteres nulos dentro das células, que era recusado; eles saem no valor, como estão no arquivo.
20. **O `limites.js` traz também as 100 linhas que o `aspa-sem-par` cita.** A `quantidade` conta todas, e por isso o corte da lista não é escondido (RNF-05).
21. **`limite` também é motivo de recusa (RF-02, RNF-05).** Se o diretório do arquivo passa dos 16 MB, ainda não há tabela para marcar como incompleta, e "Entrada" manda que a falha vire recusa. Dizer `corrompido` esconderia que o limite é do leitor. No contêiner OLE, vale o mesmo valor.
22. **O contêiner OLE ficou no `ole.js`, e a leitura de trechos do arquivo, no `bytes.js`.** O `formato.js` só decide o motivo. Nos testes, o contêiner sai do `montar-ole.js`.
23. **A entrada cifrada é procurada antes do tipo do ZIP (RF-02).** Sem a senha, nem um XLSX se abre, e o conteúdo da parte que diz o tipo não pode ser lido.
24. **O XLS gravado sem o contêiner OLE também é `xls-antigo` (RF-02).** É a forma dos Excel 2 a 4 e a de sistemas que montam o arquivo por conta própria. Os bytes de controle já o recusavam, mas como `tipo-desconhecido`.
25. **No contêiner OLE, só contam os nomes da raiz, e o diretório que não se lê até o fim é `corrompido` (RF-02).** Um documento do Word guarda numa pasta interna as planilhas inseridas nele, com os mesmos nomes de um XLS.
26. **O ZIP é de uma planilha se a parte principal, achada pelas relações, tem `workbook` na raiz do XML (RF-01).** O nome da parte não é presumido, e um DOCX tem as mesmas relações. O tipo do ODS é lido também se a parte dele veio compactada, contra o padrão.
27. **Dois limites novos, `caracteresPorMarcacao` (1 milhão) e `elementosAbertos` (1.000) (RNF-05).** Uma marcação que nunca fecha e elementos abertos sem fim levariam a memória inteira. As marcações de uma planilha têm centenas de caracteres, e os elementos não passam de uma dúzia de níveis.
28. **O `limites.js` traz também o tamanho da fatia que se descompacta por vez, 16 KB (RF-16).** O navegador descompacta de uma vez cada pedaço que recebe, e um byte pode virar mil. O tamanho do pedaço é de cada navegador, e o do Chrome, de 64 KB, já poria 64 MB na memória antes de o limite ser conferido.
29. **A célula ou a linha que volta a uma posição anterior é `parte-corrompida` (RF-14, RF-15).** O Excel recusa o arquivo assim, e o ADR-4 promete as posições em ordem crescente. A linha dividida em dois elementos com o mesmo número o Excel aceita, e ela sai em duas partes.
30. **A referência que o XML não define, como `&nbsp;`, e o `&` sozinho ficam no texto como estão (RF-14).** O Excel recusa o arquivo. Parar ali perderia as linhas seguintes, e nada do que está escrito se perde.
31. **O `linhas-tortas` não sai no XLSX (RF-09).** A célula vazia no fim da linha não é gravada, e quase toda planilha teria o aviso.
32. **A aba sem linhas vira tabela se falta alguma coisa nela (RF-15).** Sem a tabela, o `texto-ausente` de uma aba só de textos perdidos não teria onde sair.
33. **O motivo do `aba-nao-lida` de uma aba que falhou desde o começo é o código da falha, e a recusa por nenhuma tabela traz o da primeira (RF-15).** Ela vem depois do evento `arquivo`, porque só então se sabe que nada pôde ser lido.
34. **O CRC-32 ficou no `crc32.js`.** O `zip.js` já tem o diretório e a descompactação.
35. **O `fim-da-tabela` traz também `ocultasAlemDoCabecalho`, as posições das colunas ocultas com dados que passam do cabeçalho (RF-10).** O evento `tabela` só descreve as colunas do cabeçalho e sai antes das linhas. Sem o campo, o dado de uma coluna oculta e sem nome sairia nas linhas sem marca nenhuma.
36. **A coluna de largura zero também é oculta (RF-10).** O Excel a trata assim, mesmo sem a marca no arquivo. As faixas de colunas podem vir fora de ordem ou sobrepostas, como ele aceita.
37. **Se a lista de textos falhou, toda tabela que usa um texto dela sai incompleta, com o aviso da falha (RF-15, ADR-10).** O CRC-32 só é conferido no fim da lista. Se ele não confere, qualquer texto pode ter mudado, também os que foram achados.
38. **O resultado que é um texto vazio não conta como `formula-sem-resultado` (RF-12).** O Excel grava o de `=""` como texto, com o valor vazio. Sem o elemento do valor, ou com ele vazio numa célula que não é de texto, falta o resultado.
39. **A aba sem células vira tabela se há qualquer aviso sobre ela (RF-12).** É o desvio 32 estendido ao aviso que não a deixa incompleta: uma aba só de fórmulas sem resultado sumiria calada.
40. **O escape `_xHHHH_` é desfeito também no texto escrito na célula, no resultado das fórmulas e no nome da aba, um trecho de formatação por vez (RF-11).** É o que o Excel faz ao abrir. O `X` maiúsculo não forma um escape.
41. **O valor lógico que não é uma das quatro formas do padrão sai como texto (RF-11).** O Excel recusa o arquivo. O valor escrito nele não se perde.
42. **Nos navegadores, cada planilha é lida de dois jeitos: do disco e cortada pelo teste em pedaços de 4.099 bytes (ADR-11).** O design contava com uma planilha grande o bastante para vir em vários pedaços, mas o tamanho deles é de cada navegador e muda de uma leitura para a outra. Para o corte, a página recebe também o `blob-controlado.js`, das ajudas dos testes.
43. **A comparação com o segundo leitor é feita pelo `lerPartes`, das ajudas, em todo XLSX que um teste lê por inteiro (RF-14, ADR-2).** Uma lista à parte ficaria para trás a cada teste novo. O `segundo-leitor.test.js` prova que a comparação roda e que acusa a célula perdida ou trocada. A diferença esperada é declarada no caso, e a que deixa de existir também reprova.
44. **As quebras de linha do XML, `\r\n` e `\r`, saem como `\n` (RF-11, RF-14).** É o que o padrão do XML manda e o que o Excel mostra. A que o arquivo traz pelo número, `&#13;`, é conteúdo e fica.
45. **A barra invertida vale como a comum nos caminhos do ZIP e nas relações (RF-14).** Alguns programas do Windows gravam assim, e o Excel abre.
46. **As partes em UTF-16 são lidas, pelo BOM (RF-14).** O padrão aceita essa codificação, e o Excel a abre. A descoberta pelo BOM saiu do `csv/codificacao.js` para o `bytes.js`, que os dois formatos usam.
47. **Na variante estrita, a data sai por extenso, como `2025-01-02T12:00:00.000` (RF-11, RF-14).** É assim que o Excel a grava nela, e não há número no arquivo. Os outros valores são iguais aos da variante comum.
48. **O espaço no começo e no fim de um texto fica, mesmo sem o `xml:space="preserve"` (RF-11).** O Excel o descarta ao abrir. Ele está gravado, e o leitor não corrige valores.
49. **`"caixas-de-texto"` quer dizer que há texto numa forma, seja ela qual for (RF-13).** A caixa e a forma vazias têm os mesmos elementos das preenchidas, e não há nada nelas que tenha deixado de ser lido. O SmartArt e o botão com texto contam.
50. **O substituto que o Excel grava para os programas antigos não conta (RF-13).** Um gráfico novo, como o de cascata, traz ao lado uma caixa com o texto "Este gráfico não está disponível", que não é da planilha.
51. **A imagem de fundo, a do cabeçalho de impressão e a que está dentro de uma célula também são `"imagens"` (RF-13).** As duas primeiras são achadas pelas relações, sem abrir o desenho. No lugar da última, o Excel grava na célula o erro `#VALUE!`, que sai como está. O mesmo erro aparece em outros objetos, como uma cotação: só vale como imagem se a pasta aponta as imagens das células.
52. **O modelo de dados conta como `"tabela-dinamica"`, e o cache salvo sem os registros também (RF-13).** O modelo é a origem de tabelas dinâmicas. O cache sem registros ainda pode listar os valores de cada campo.
53. **A falha ao procurar o que está fora das células deixa a tabela incompleta, com todas as linhas (RF-13, RF-15).** Sem abrir o desenho, não se sabe o que há nele. A procura vem antes das linhas, para o aviso não se perder se a leitura delas parar no meio.
54. **O `motivo` do `aba-nao-lida` é `"grafico"`, `"macro"` ou `"dialogo"` na aba que não é uma planilha (RF-13).** Ela não é aberta nem conta como falha: um arquivo só com um gráfico é aceito, sem tabelas. A de macro tem células, mas são os comandos dela.
55. **No XLSX, os caracteres de uma célula são contados como estão no arquivo, e a cortada sai como texto, seja qual for o tipo (RF-11, RF-15, ADR-9).** O escape `_xHHHH_` conta sete, porque só é desfeito depois do corte. Um número sem os últimos algarismos seria outro número.
56. **O texto cortado da lista conta uma `celula-cortada` em cada célula que o aponta (RF-15).** A tabela que não o usa continua completa.
57. **A linha que passa do limite de caracteres ou de colunas não é entregue, e a célula vazia conta como coluna no CSV (RF-15, ADR-9).** Cada separador vira uma coluna, se a linha é a do cabeçalho. Se já a primeira linha passa, a recusa é `limite`.
58. **O separador é procurado sem os limites de colunas e de caracteres por linha (RF-07, RNF-05).** Com eles, o certo perderia os votos das linhas largas demais, e o arquivo sairia numa coluna só, sem aviso.
59. **O texto que não cabe no limite do texto entregue não é descontado dele (RF-15, ADR-9).** Assim, as abas seguintes que só têm números ainda são lidas inteiras.
60. **O texto de um erro conta nos limites e no tamanho dos lotes (RNF-05).** Num arquivo estragado, ele pode ter qualquer tamanho.
61. **A parte sem nenhum elemento é `parte-corrompida` (RF-15).** Com um trecho do diretório do ZIP zerado, ela pode constar com zero bytes, e o tamanho e o CRC-32 conferem. A aba sumia sem aviso.
62. **No XLSX, as `colunas` da tabela vão até a última com dados na amostra do cabeçalho (RF-03, RF-04).** A célula vazia no fim do cabeçalho não é gravada, e a coluna sem nome ficava fora da lista, ao contrário do que o CSV dá. A que só aparece depois da amostra continua contada no `totalDeColunas`, e o desvio 35 vale para ela.
63. **A tabela com mais de uma falha traz o aviso de cada uma, sem repetir (RF-15, RNF-05).** Só a primeira saía, e o limite da lista de textos ficava calado se a aba também parasse no meio.
64. **Todos os desenhos que a aba aponta são vistos (RF-13, RNF-05).** O padrão aceita um, e o Excel grava até dois no formato antigo. Os que passavam disso eram ignorados sem aviso.
65. **O inteiro longo que perderia algarismos sai como texto (RF-11, ADR-5).** Ele era arredondado sem aviso. O cenário foi acrescentado ao RF-11 na Etapa 11, e a decisão 9, que só contava com o Excel, foi ajustada. O critério é o número, escrito de volta, dar os mesmos algarismos: `12345678901234500000` continua número. O que já vem em notação científica ou com casas decimais também continua.
66. **Numa parte cortada, a última linha lida pode mudar de uma leitura para a outra (RF-15, ADR-11).** Quando a descompactação falha, a plataforma descarta o que já saiu dela e ainda não foi lido. Com o mesmo arquivo e o mesmo Node, a leitura parou entre as linhas 9.873 e 9.994, conforme o ritmo. As linhas entregues são as do arquivo, e a tabela sai sempre incompleta, com o aviso. Para esse caso, o teste dos navegadores compara as linhas que os dois lados leram, e não quantas foram.
67. **Dois limites novos, `abas` (10 mil) e `colunasNoTotal` (1 milhão) (RNF-05, 2026-12-27).** A quantidade de abas só parava nos 16 MB da parte que as lista, e muitas podem apontar para a mesma parte do ZIP. O resultado guarda cada coluna de cada aba, e poucos KB levavam a memória inteira. Com abas demais, ainda não há tabela para marcar como incompleta, e o arquivo é recusado com o motivo `limite`, como no desvio 21; com colunas demais, as abas que ainda cabem são lidas, e as outras saem com o aviso.
68. **O custo da estrutura do XLSX cresce com o tamanho dela (2026-12-27).** A relação de cada aba e o fim de cada marcação eram procurados de novo a cada passo, e dobrar o tamanho custava quatro vezes mais. A relação passa a ser achada pelo `id`, e o `>` só é procurado de novo se o anterior estava dentro de um valor.

## Notas de implementação

- **CSV em UTF-8, no Node (Etapa 1):** um arquivo inventado de 91 MB, com 1 milhão de linhas, 7 colunas e uma célula de duas linhas em cada uma, foi lido em 1,6 s, com pico de 185 MB no processo.
- **Pedaços pequenos nos testes:** com a amostra de tamanho normal, um arquivo pequeno entregue byte a byte chegaria inteiro ao leitor de linhas. Por isso esses casos reduzem a amostra à primeira linha.
- **Sabotagens da Etapa 1:** 57, uma por vez e desfeitas, todas vermelhas, e cada um dos 48 testes ficou vermelho em pelo menos uma. Na entrada (10), nos avisos (4), na leitura do fluxo (6), no separador (14), nas aspas e linhas (12) e na tabela (11). Uma guarda que nenhuma sabotagem derrubava, a do arquivo que acaba em quebra de linha, era redundante e saiu.
- **Cabeçalho (Etapa 2):** a amostra adia o evento `tabela` até 30 linhas preenchidas ou o fim do arquivo. Uma leitura interrompida antes disso ainda entrega a tabela, se já chegou alguma linha. Num arquivo inventado de 76 MB e 1 milhão de linhas, a leitura passou de 0,86 s para 0,89 s.
- **Testes da Etapa 1 com o cabeçalho:** os que tratam de texto e linhas passaram a conferir todas as linhas do arquivo, seja qual for o papel de cada uma. Assim eles também provam que nenhuma se perde.
- **Sabotagens da Etapa 2:** 76, uma por vez e desfeitas, todas vermelhas: nos padrões de dado (32), na regra do cabeçalho (11), na tabela (26) e, para os testes de CSV que mudaram, na entrada e no separador (7). Todo teste novo ou mudado ficou vermelho em pelo menos uma.
- **Codificação e recusas (Etapa 3a), no Node:** um arquivo inventado de 1 milhão de linhas e 7 colunas, lido do disco, levou 1,3 s em UTF-8 (79 MB), 1,2 s em Windows-1252 (77 MB) e 1,2 s em UTF-16 (153 MB), já com a passada de conferência.
- **O `Blob` do Node entrega num pedaço só o que está na memória.** Um teste que dependa de vários pedaços precisa cortá-los; com um arquivo de 240 KB, o byte inválido da última linha chegava junto com o começo, e a conferência do resto não era exercitada.
- **Sabotagens da Etapa 3a:** 63, uma por vez e desfeitas, todas vermelhas: na codificação (16), na contagem dos ilegíveis (9) e no formato (38). Todo teste novo ficou vermelho em pelo menos uma. Três sobreviveram à primeira rodada: duas pediram um caso de teste melhor, e a outra mostrou uma condição redundante, que saiu.
- **Aspas (Etapa 3b), no Node:** em arquivos inventados de 16 MB, a leitura sem aspas não mudou (0,51 s), e com aspas em toda linha passou de 0,49 s para 0,55 s, na mediana de três rodadas. Com uma aspa perdida em cada linha, 280 mil no total, levou 0,87 s.
- **Ensaio (Etapa 3b):** 175 CSVs de 13 portais de dados abertos, os maiores cortados numa quebra de linha perto dos 6 MB. Um era binário e foi recusado. Nos outros 174, o total de linhas e o de células preenchidas são iguais aos do módulo `csv` do Python com o mesmo separador. Só um arquivo tinha aspas fora de lugar, em 6 linhas.
- **Regra do separador, no ensaio:** nenhum erro nos 173 arquivos com separador. Com 1 linha em 10 estragada de propósito, a regra anterior trocava o separador em 8 deles, e a do desvio 18, em 2, que acabam lidos com uma coluna só.
- **Cabeçalho, no ensaio:** a regra não mudou. Dos 174 arquivos, 165 saíram com o cabeçalho achado, 6 com incerto e 3 com ausente. Estes três têm números sozinhos entre os nomes das colunas, caso previsto no trade-off do ADR-6.
- **Sabotagens da Etapa 3b:** 58, uma por vez e desfeitas: nas aspas e linhas (35), nos avisos e no limite da lista (6), no separador (13), no formato (2) e na tabela e na entrada (2). Vermelhas, 57, uma delas por laço sem fim; a outra só guarda texto a mais na memória, sem mudar o resultado. Todo teste novo ou mudado ficou vermelho em pelo menos uma.
- **Recusas conferidas com arquivos dos próprios programas (Etapa 4):** 20 arquivos inventados, salvos pelo Excel, pelo Word e pelo LibreOffice, saíram com o motivo esperado; os XLSX, como `tipo-desconhecido`, porque a leitura deles é da Etapa 5. Entre eles, um XLS de 40 MB, em que o endereço do diretório está na extensão da tabela de setores, reconhecido em 5 ms, e um documento do Word com uma planilha inserida.
- **Sabotagens da Etapa 4:** 82, uma por vez e desfeitas, todas vermelhas, duas delas por laço sem fim: na entrada e na leitura de trechos (2), no formato (24), no ZIP (32) e no contêiner OLE (24). Todo teste novo ficou vermelho em pelo menos uma. Nas primeiras rodadas, dez sobreviveram: oito pediram um caso de teste melhor, e as outras duas mostraram condições redundantes, que saíram.
- **Primeiro XLSX (Etapa 5):** um arquivo inventado de 100 mil linhas e 7 colunas foi lido em 1,2 s no Node e em 1,5 s no Chrome 159, com os mesmos eventos nos dois. A medida do RNF-01 e do RNF-02 é a da Etapa 6, com a lista de textos.
- **Expansão exagerada (Etapa 5), no Chrome:** uma parte de 1 GB, com o limite reduzido a 20 MB, parou em 59 ms, com a tabela incompleta e o aviso `limite`.
- **Conferência com o Excel (Etapa 5):** um arquivo salvo por ele, com duas abas, saiu com os números certos e os quatro textos da lista em `texto-ausente`. O Excel também abriu os arquivos montados à mão com linha repetida, linha e célula sem endereço, endereço em minúsculas e texto vazio, e recusou célula repetida ou que volta, linha que volta, `&nbsp;` e número inválido.
- **Quem para de ler no meio (Etapa 5):** no Node, o cancelamento do descompactador chega tarde ao arquivo. Por isso o leitor também encerra a origem dos bytes.
- **O Node adianta mais ou menos do arquivo conforme o sistema (Etapa 5):** antes do primeiro pedaço descompactado, pede cerca de 32 KB no Windows e 128 KB nos outros, porque a fila padrão dos fluxos dele é de 16 KB num e de 64 KB nos outros. Um teste que dependa de parar no meio precisa de um arquivo maior que isso: com um de 50 KB, três passavam no Windows e falhavam no CI.
- **Sabotagens da Etapa 5:** 187, uma por vez e desfeitas: no leitor de XML (54), na folha (54), no ZIP e no CRC-32 (30), na pasta (18), na entrada (19) e no formato, nos avisos, na tabela e nos bytes (12). Vermelhas, 181. Nas primeiras rodadas, doze sobreviveram: seis pediram um caso de teste melhor, duas mostraram condições redundantes, que saíram, e quatro não mudam o resultado. Todo teste novo ficou vermelho em pelo menos uma.
- **Metas no Chrome 159 (Etapa 6), num notebook com 8 GB de memória:** planilhas sintéticas de 7 colunas, 4 delas com texto da lista, lidas num worker. A de 100 mil linhas (5,5 MB) levou 1,14 s, 1,08 s e 1,18 s, com pico de 142 MB no processo da aba. A de 1 milhão (55,6 MB, 392 MB descompactada) levou 9,5 s, com pico de 706 MB, numa rodada; a tabela saiu aos 2 s, depois da lista. Em todas as linhas, o CPF inventado gravado como texto e como número conferiu.
- **Conferência com o Excel (Etapa 6):** um arquivo salvo por ele, com três abas (uma oculta e uma que só um programa reexibe), texto com formatação em parte, caracteres de controle, fórmulas de cada tipo e colunas ocultas, saiu com os valores e as marcas certos. O Excel também abriu os arquivos montados à mão com o escape em minúsculas, dividido entre dois trechos e no nome da aba, com largura zero, com faixas de colunas sobrepostas e com `true` no valor lógico, e o leitor deu o mesmo que ele. Ele recusou posição que não está na lista, erro que não existe e valor lógico `2`.
- **Uma linha sozinha é tomada por cabeçalho nos testes de valores:** o nome da coluna é sempre texto, e o tipo do valor se perderia. Por isso esses casos têm um número na célula ao lado.
- **Sabotagens da Etapa 6:** 79, uma por vez e desfeitas, todas vermelhas: na folha (36), nos textos (17), na pasta (5), na entrada (9) e na tabela (12). Todo teste novo ou mudado ficou vermelho em pelo menos uma.
- **Três navegadores (Etapa 7):** Chromium 160, Firefox 162 e WebKit 27.2 deram os mesmos eventos do Node em 7 CSVs de 14 mil linhas e num XLSX de 20 mil, lidos dos dois jeitos. Os 51 testes levam cerca de 35 s.
- **Pedaços do arquivo nos navegadores (Etapa 7):** um arquivo em memória chega inteiro no Firefox e no WebKit, mesmo com 3 MB. Do disco, os pedaços vão até 64 KB no Firefox e 512 KB no WebKit. No Chromium, um CSV de 1,1 MB veio em 1 a 18 pedaços, conforme a página demorou a pedi-los. A primeira versão do teste contava os pedaços, e falhou em 5 de 8 rodadas.
- **Sabotagens da Etapa 7:** 10, uma por vez e desfeitas, todas vermelhas: cinco que estragam o motor só dentro da página, três no resultado esperado e duas na recusa das requisições. Todo teste novo ficou vermelho em pelo menos uma. Com o caractere dividido entre dois pedaços estragado, caíram os 18 casos cortados pelo teste e só 12 dos 18 lidos do disco.
- **Segundo leitor (Etapa 8):** na primeira comparação, 143 XLSX montados pelos testes foram lidos por inteiro, e em 133 os dois deram o mesmo. Nos outros 10, o erro não era deste leitor: em 6 o arquivo é inválido, em 3 o Excel dá o mesmo que ele, e no último o segundo leitor acrescenta a hora a uma data.
- **Variações do formato (Etapa 8):** as 16 do `variacoes.test.js` foram abertas no Excel, que mostrou em todas os valores do arquivo de partida. O leitor errava em 7 delas. As da barra invertida e do UTF-16 eram recusadas, e as das quebras de linha mudavam o texto sem aviso.
- **Tempo das correções (Etapa 8), no Node:** 100 mil linhas e 7 colunas, 15 rodadas alternadas de cada versão, com a máquina ocupada: mediana de 3,25 s antes e de 3,23 s depois.
- **Sabotagens da Etapa 8:** 43, uma por vez e desfeitas: no ZIP e no BOM (10), na pasta (6), no XML (10), na folha e nos textos (9) e nas ajudas dos testes (8). Vermelhas, 42. A outra muda só o que o montador grava num campo que o leitor não usa. Todo teste novo ou mudado ficou vermelho em pelo menos uma.
- **Conferência com o Excel (Etapa 9):** cinco arquivos salvos por ele, com 22 abas no total, saíram com o aviso certo em cada uma: nota, conversa, caixa de texto, formas vazias, imagem na aba, no fundo, no cabeçalho de impressão e dentro da célula, gráfico comum e de cascata, SmartArt, botão, abas de gráfico, de macro e de diálogo, fórmula para outra planilha, tabela dinâmica com a origem apagada, com e sem os registros, e modelo de dados. Um arquivo simples não gerou nenhum. Dois deles, regravados pelo LibreOffice, também saíram certos.
- **Tempo (Etapa 9), no Node:** 100 mil linhas e 7 colunas, 11 rodadas alternadas de cada versão: mediana de 764 ms antes e de 726 ms depois.
- **Sabotagens da Etapa 9:** 57, uma por vez e desfeitas, todas vermelhas: na pasta (35), na entrada (14), nos avisos (5) e na folha (3). Todo teste novo ficou vermelho em pelo menos uma.
- **Arquivos estragados ao acaso (Etapa 10):** o `hostil.test.js` faz 750 estragos em cada forma de arquivo. Fora da suíte, com 90 mil em XLSX, ele achou cinco perdas sem aviso, todas do desvio 61. Depois da correção, 180 mil estragos com duas sementes não deram nenhuma. Em 90 mil CSVs estragados, todo o texto que restou saiu nas células.
- **Um texto longo quase numérico (Etapa 10):** o padrão que reconhece o número tentava cada divisão dos algarismos. Com 40 mil deles e uma letra no fim, levava 0,9 s, e o tempo crescia com o quadrado do tamanho. Agora leva 0,1 ms.
- **Memória com uma célula de 600 MB (Etapa 10), no Node:** o processo do XLSX ia a 675 MB e a leitura acabava em `falha-interna`; com o corte, vai a 61 MB. O do CSV vai a 53 MB.
- **Texto repetido (Etapa 10), no Node:** um XLSX em que 5 mil células apontam um texto de 1 milhão de caracteres parou no limite depois de 2.000 linhas, em 35 ms, com 55 MB no processo.
- **Tempo (Etapa 10), no Node:** 100 mil linhas e 7 colunas, 7 rodadas alternadas de cada versão: no XLSX, mediana de 888 ms antes e de 919 ms depois; no CSV, de 721 ms e de 726 ms.
- **Um teste vermelho pode levar a memória inteira (Etapa 10):** ao falhar, o `deepEqual` escreve a diferença, e a de uma tabela de 20 mil linhas não coube na máquina. As ajudas comparam a quantidade de tabelas, e os testes com arquivos grandes, só o começo delas.
- **Sabotagens da Etapa 10:** 64, uma por vez e desfeitas: no CSV e no separador (18), na folha (11), nos textos (8), na entrada (10), no ZIP e no XML (8), nos avisos (5) e na tabela, no cabeçalho e nos limites (4). Vermelhas, 61. Das outras, uma só guarda texto a mais na memória, uma não muda o resultado, e a última é vista pelo `valores.test.js`, que não estava na rodada. Todo teste novo ou mudado ficou vermelho em pelo menos uma.
- **Aceite dos CSVs (Etapa 11):** 50 arquivos sorteados em 16 portais de dados abertos que o desenvolvimento não tinha usado, os maiores cortados numa quebra de linha perto dos 6 MB. O separador e a linha do cabeçalho de cada um foram anotados pelo texto cru, antes da leitura. Separador e codificação saíram certos nos 50, e o cabeçalho, em 49: num de dois níveis, abaixo de um título, saiu a segunda linha dele. As 324.261 linhas e todas as células são iguais às do módulo `csv` do Python, e nenhum arquivo gerou aviso. O cabeçalho saiu como achado em 46 e como incerto em 4. Outros dois arquivos sorteados, compactados com rótulo de CSV, foram recusados.
- **Aceite dos XLSX (Etapa 11):** a mesma pasta inventada, com quatro abas e 17.533 células preenchidas, foi salva pelo Excel, pelo LibreOffice e pelo Google Planilhas, este a partir da importação do arquivo do Excel. Do Excel, todos os valores são iguais aos digitados. Do LibreOffice, menos um: ele grava como número o resultado lógico de uma fórmula. Do Google, menos três: ele grava como texto os dois erros de fórmula, e não protege o texto `_x0041_`, que no formato quer dizer "A". Nos quatro casos, o leitor entrega o que está no arquivo (RF-11). O segundo leitor deu o mesmo que ele em todas as células dos três.
- **Metas no leitor final (Etapa 11), no Chrome 159, no mesmo notebook e com as mesmas planilhas da Etapa 6:** a de 100 mil linhas levou 1,11 s, 1,12 s e 1,08 s, com pico de 144 MB no processo da aba. A de 1 milhão levou 9,5 s, com pico de 747 MB, numa rodada.
- **Perto do limite da lista de textos (Etapa 11):** com 1 milhão de linhas e uma lista de 235 MB, o pico foi de 1.039 MB, e de 1.167 MB com um caractere fora do Latin-1 em cada texto longo, que faz o navegador usar dois bytes por letra. Com 12 milhões de textos de três letras, 227 MB, foi de 693 MB. As três leituras foram até o fim, com pelo menos 2 GB livres na máquina, e o limite continua em 256 MB (ADR-9).
- **Conferência dos requisitos (Etapa 11):** feita sobre o código e os testes por quem não os escreveu. Dela saíram os desvios 62 a 65, o teste que estraga as cópias de dados para provar que não são abertas e, nos navegadores, uma aba que não confere, uma cortada no meio e um PDF. Os três navegadores dão o mesmo que o Node também nesses, em 69 testes; na cortada, com a ressalva do desvio 66.
- **Sabotagens da Etapa 11:** 24, uma por vez e desfeitas, todas vermelhas: na folha (7), na pasta (3), nos avisos (1), na tabela (3), na entrada (4) e, só dentro da página, no motor que o navegador recebe (3) e no resultado da aba cortada (3). Todo teste novo ou mudado ficou vermelho em pelo menos uma.
