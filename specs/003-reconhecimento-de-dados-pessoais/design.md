---
feature: Reconhecimento de dados pessoais nas colunas de uma planilha, com a contagem de pessoas
status: concluído
date: 2026-12-23
related:
  - 003-reconhecimento-de-dados-pessoais/requirements.md
  - 002-leitor-de-planilhas/design.md
  - 001-fundacao/design.md
origin: concepção
---

# 003 — Reconhecimento de dados pessoais — Design

## Visão geral da abordagem

A análise é uma função só, `analisarPlanilhas(arquivos)`, que recebe uma lista de `Blob` e devolve um gerador assíncrono: o resultado de cada arquivo assim que ele termina e, por último, o do conjunto. Ela lê cada arquivo pelo `lerPlanilha`, da spec 002, sem saber se é CSV ou XLSX.

Cada arquivo é lido duas vezes (ADR-1). A primeira leitura só conta, por coluna, quantos valores têm a forma de cada tipo, e no fim dá o veredito. A segunda já sabe o que cada coluna é: guarda os valores distintos, anota as linhas e conta as que ficam fora da base. Entre as duas leituras, a memória guarda só contadores.

Nenhum valor entra no resultado. Os distintos são guardados como números numa tabela que só responde "já vi este?" (ADR-4), e ela é descartada depois da contagem.

## Layout de módulos / componentes

```text
public/js/motor/analise/
  analisar-planilhas.js         analisarPlanilhas(arquivos): a entrada, e a única função para quem usa o motor
  formas.js                     as formas de cada tipo, numa célula inteira e no meio de um texto
  sinais.js                     os espaços, os hífens e as barras tipográficos trocados pelos do teclado
  coluna.js                     os contadores de uma coluna e o veredito
  nomes.js                      o que o nome anuncia, e quando ele é omitido
  distintos.js                  a tabela de valores distintos e a reserva de lugares que todas dividem
  soma.js                       os distintos e as linhas de um arquivo, e os do conjunto
  pessoas.js                    a base, o total e as linhas fora dela
  limites.js                    os valores dos limites, com o motivo de cada um
test/
  ajudas/
    montar-documentos.js        calcula, ao rodar, CPFs e CNPJs de verificador certo
    juntar-analise.js           junta o que o gerador entrega num objeto só, para comparar
    estragar.js                 estraga um arquivo em pontos sorteados, para os testes hostis
    formas-dificeis.js          os trechos que, repetidos, mais dão trabalho às expressões
    abrir-navegador.js          a página com o motor, para os dois testes nos navegadores
  analise/
    *.test.js                   um arquivo por tema dos requisitos
  navegadores/
    analise.navegador.js        as mesmas planilhas no Chromium, no Firefox e no WebKit
```

Mudam também `package.json`, `specs/README.md`, `docs/stack.md`, os dois README, o `CONTRIBUTING.md` e o `CLAUDE.md`.

## Modelo de dados

### O que o gerador entrega

| Item       | Campos                                                                             | Quando                                        |
| ---------- | ---------------------------------------------------------------------------------- | --------------------------------------------- |
| `planilha` | `arquivo`, `procurados`, `tabelas`, `distintos`, `pessoas`, `avisos`               | um por arquivo lido, na ordem da lista        |
| `recusa`   | `arquivo`, `motivo`                                                                | no lugar da `planilha`, se o leitor o recusou |
| `conjunto` | `arquivos` e `recusados` (quantos), `procurados`, `distintos`, `pessoas`, `avisos` | último, também com um arquivo só ou nenhum    |

`arquivo` é a posição na lista, a partir de 1. O nome do arquivo não entra no resultado: quem chamou já o tem. `procurados` traz sempre os cinco tipos, também quando nada foi achado (RF-07). Os motivos de recusa são os da spec 002.

### Tipos

```js
/** @typedef {"cpf" | "cpf-mascarado" | "cnpj" | "email" | "telefone"} Tipo */

/**
 * @typedef {object} Contagem
 * @property {number} total Quantos.
 * @property {boolean} parcial `true` se pode haver mais: os avisos dizem o porquê.
 */

/**
 * @typedef {object} Achado
 * @property {Tipo} tipo O que foi achado.
 * @property {"coluna" | "no-meio"} veredito Se a coluna é do tipo, ou só o traz entre outros valores.
 * @property {number} celulas As células que são, inteiras, do tipo.
 * @property {number} emTexto Os achados no meio de um texto maior.
 * @property {number} recuperados Quantas das `celulas` tiveram o zero à esquerda de volta.
 * @property {Contagem | null} distintos `null` no CPF mascarado.
 * @property {number[]} linhas As 100 primeiras, só no `"no-meio"`; vazia na coluna do tipo.
 */

/**
 * @typedef {object} ColunaAnalisada
 * @property {number} posicao A partir de 1.
 * @property {string | null} nome `null` se não há nome ou se ele foi omitido.
 * @property {"contem-dado" | "cabecalho-incerto" | null} nomeOmitido Por que o nome não veio.
 * @property {boolean} oculta Como no leitor.
 * @property {number} preenchidas As células com algum valor.
 * @property {Achado[]} achados Vazia se a coluna não tem dado pessoal reconhecido.
 * @property {number} coincidencias Os números que conferem, mas não foram tomados por documento.
 */

/**
 * @typedef {object} TabelaAnalisada
 * @property {number} aba A posição da aba no arquivo, a partir de 1.
 * @property {string | null} nome `null` no CSV ou se ele foi omitido.
 * @property {"contem-dado" | null} nomeOmitido Por que o nome não veio.
 * @property {boolean} oculta Se a aba está oculta.
 * @property {"achado" | "ausente" | "incerto"} cabecalho Como no leitor.
 * @property {boolean} completa `false` se faltou algo em qualquer uma das duas leituras.
 * @property {number} totalDeLinhas As linhas de dados.
 * @property {ColunaAnalisada[]} colunas Todas, também as sem achado e as além do cabeçalho.
 * @property {Achado[]} foraDosDados O que há nas linhas acima do cabeçalho e no próprio cabeçalho.
 * @property {AvisoDaAnalise[]} avisos Os do leitor e os da análise.
 */

/**
 * @typedef {object} Pessoas
 * @property {"cpf" | "email" | "telefone" | null} base `null` se não há como contar pessoas.
 * @property {Contagem | null} total `null` sem base: não é zero.
 * @property {number} linhasForaDaBase As que têm dado pessoal e nenhum valor da base.
 */
```

`distintos`, na `planilha` e no `conjunto`, traz uma `Contagem` para `cpf`, `cnpj`, `email` e `telefone`. Uma coluna está "listada", no sentido dos requisitos, quando `achados` não é vazia.

### Avisos

Os do leitor passam como vieram (RF-19), e o que só a segunda leitura deu entra depois deles. A análise acrescenta dois, também só com códigos e posições:

| Código                | Campos                  | O que houve                                                                      |
| --------------------- | ----------------------- | -------------------------------------------------------------------------------- |
| `nome-contradito`     | `aba`, `coluna`, `tipo` | o nome anuncia o tipo, e nenhum valor da coluna foi reconhecido como tal         |
| `limite-de-distintos` |                         | faltou lugar para guardar um valor, e as contagens em que ele falta são parciais |

### Limites

| Limite                      | Valor         | Motivo                                                                                                                                              |
| --------------------------- | ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Valores distintos guardados | 15 milhões    | cerca de 255 MB na ocupação medida (ADR-4), sobre os 706 MB a que o leitor chegou com 1 milhão de linhas; a pior ocupação está nas notas da Etapa 9 |
| Linhas citadas por achado   | 100           | serve para começar a revisão; `celulas` e `emTexto` contam todas                                                                                    |
| Zeros à esquerda devolvidos | CPF 3, CNPJ 2 | com 3 zeros a menos, um CNPJ tem os 11 dígitos de um CPF                                                                                            |

O limite de distintos vale para a soma do que está guardado no momento: colunas da tabela aberta, arquivo e conjunto. O aviso sai no item do arquivo e, se o total de todos também é parcial por causa dele, no do conjunto. Os da leitura são os da spec 002. Os valores e os motivos moram em `limites.js` (RNF-05).

## Componentes

### Entrada (`analisar-planilhas.js`)

Percorre os arquivos em ordem, um por vez, e faz as duas leituras de cada um. A segunda não acontece se a primeira não achou nada para contar. É também a fronteira de erro da análise: uma falha dela vira `recusa` com `falha-interna`, sem a mensagem original (RF-17).

Uma tabela só está completa se saiu completa das duas leituras. Se a segunda parar antes da primeira, como num arquivo apagado no meio, as tabelas que faltaram ficam incompletas. A tabela incompleta torna parciais as contagens dela, do arquivo e do conjunto; um arquivo recusado torna parcial a do conjunto (RF-16, RF-19). A aba que o leitor não conseguiu ler nem em parte não vira tabela, e também torna parciais as do arquivo; a de gráfico, de diálogo ou de macro, não, porque não guarda dados.

### Formas (`formas.js`)

Recebe o valor de uma célula, como texto e sem espaços nas pontas, e diz o que ele pode ser. Um valor pode ter mais de uma leitura: um celular de 11 dígitos pode passar no cálculo do CPF. Quem escolhe é a coluna.

Cada achado é **marcado**, quando a escrita já diz o que ele é, ou **solto**, quando são só os algarismos:

| Tipo          | Marcado                                                                                                   | Solto                                                         |
| ------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| CPF           | com o hífen antes dos verificadores, com ou sem pontos                                                    | 11 dígitos                                                    |
| CNPJ          | com a barra ou com o hífen antes dos verificadores, com ou sem pontos                                     | 14 posições, numérico ou com letras maiúsculas                |
| CPF mascarado | os quatro grupos do CPF, com `*`, `x`, `X` ou `•` em pelo menos 3 posições e pelo menos 3 dígitos à vista | as mesmas 11 posições sem pontuação, só na célula inteira     |
| E-mail        | sempre                                                                                                    |                                                               |
| Telefone      | DDD existente e parênteses, hífen ou `+55`                                                                | 10 ou 11 dígitos com DDD existente, com ou sem o 55 na frente |

CPF e CNPJ só contam com os verificadores certos, conferidos pelo `digitos.js`. O telefone fixo solto começa por 2 a 5, e o celular, por 9; o marcado aceita também o celular antigo, de 8 dígitos. O telefone sem DDD, de 8 ou 9 dígitos, com ou sem hífen, ponto ou espaço entre as partes, é uma terceira forma, que só vale com a ajuda do nome (RF-04).

No meio de um texto, o achado não pode estar colado a letra ou algarismo, nem ser pedaço de um número com ponto ou vírgula. Telefone, ali, só o marcado e com o DDD separado do número, entre parênteses ou depois do `+55`; CNPJ com letras e pontuação, só com a barra (RF-09).

As formas só conhecem os sinais do teclado. A célula com espaços, hífens ou barras tipográficos é procurada duas vezes, depois de tirados os e-mails: como veio e com eles trocados pelos do teclado (`sinais.js`, desvio 21). O CPF com o hífen entre espaços tem uma procura própria (desvio 22). Cada trecho da célula fica com uma leitura só: a do dado que confere e, entre dois assim, a do que tem pontuação, porque o outro a coluna ainda pode recusar. O telefone que começa dentro de um documento com pontuação perde para ele, porque o DDD são os verificadores. No que ainda empata, fica o mais longo. O CPF mascarado, que não tem o que conferir, vale como o que confere.

### Coluna e veredito (`coluna.js`)

Na primeira leitura, cada coluna conta as células preenchidas e, por tipo, as inteiras e as em texto, marcadas e soltas. Conta também quantos números soltos de 11 e de 14 posições existem, conferindo ou não, e quantos números soltos, de qualquer tamanho, ocupam a célula inteira.

O veredito sai nesta ordem. "Maioria" é sempre mais da metade.

1. **Coluna de um documento** (RF-01, RF-02, RF-06): um só entre CPF, CNPJ e CPF mascarado é a maioria das células preenchidas.
2. **Coluna de documentos misturados** (RF-08): nenhum deles é a maioria sozinho, mas a soma é. Todos os presentes saem com o veredito `"coluna"`.
3. **Coluna de e-mail ou de telefone** (RF-03, RF-04): o tipo é a maioria das células preenchidas. O telefone sem DDD só entra nessa conta se o nome indica telefone.
4. **No meio dos valores** (RF-09), para cada tipo que não levou `"coluna"`:
   - o achado marcado entra sempre;
   - o CPF ou o CNPJ solto entra se a maioria dos números soltos do tamanho dele, na coluna, confere (ADR-3);
   - o telefone solto ou sem DDD entra se o nome indica telefone e a maioria dos números soltos que ocupam a célula inteira tem forma de telefone.
5. **Coincidência** (RF-10): o CPF ou o CNPJ solto que não entrou em nenhum dos casos acima.

Com o veredito dado, cada célula tem uma leitura só: a do tipo da coluna, se ela a admite; senão, documento antes de telefone. Numa coluna de telefones, o celular que passa no cálculo do CPF conta como telefone e não é coincidência.

O zero à esquerda volta só na coluna com veredito `"coluna"` para CPF ou CNPJ, e só para a célula que é, inteira, um número curto que confere depois de completado (RF-05). A recuperação não entra na conta da maioria.

### Fora dos dados

As linhas acima do cabeçalho e o próprio cabeçalho passam pelas mesmas formas, juntos, como uma coluna que só pode ter achados `"no-meio"` (RF-12). O CPF e o CNPJ soltos entram sempre que conferem. Eles saem em `foraDosDados`, com as linhas, e entram na contagem de pessoas. Um dado no nome da aba faz o nome ser omitido, mas não entra na contagem.

### Nomes (`nomes.js`)

O nome é comparado sem acento e em minúsculas. Anuncia um tipo se contém `cpf`, `cnpj`, `email`, `e-mail`, `telefone`, `celular` ou `whats`, ou se uma das palavras dele é `mail`, `fone`, `tel` ou `cel`. "Contato" não está na lista, porque também é nome de pessoa. Um nome que anuncia CPF e CNPJ é atendido por qualquer um dos dois, e o CPF mascarado atende o de CPF.

O nome é omitido se tem um achado marcado, ou um CPF ou CNPJ solto que confere, ou um telefone sem DDD num nome que anuncia telefone, ou se o cabeçalho é incerto (RF-18). A procura é feita também no nome sem os caracteres que não se veem, que poderiam dividir um dado ao meio, e com os espaços, os hífens e as barras tipográficos trocados pelos comuns, e sem os espaços em volta do hífen e da barra. Só a procura usa essas formas: o nome que sai é o da planilha. Antes de normalizar o nome, a procura corta em 30 as marcas seguidas, como os acentos: é o limite do formato Stream-Safe do Unicode, e sem ele o tempo cresce com o quadrado da sequência. O nome omitido ainda ajuda a reconhecer telefone e a apontar a contradição: isso não o revela.

### Distintos (`distintos.js`)

Cada tabela guarda um número por valor, num `Float64Array` com endereçamento aberto. Começa com 16 lugares, porque uma aba pode ter 16.384 colunas, e dobra quando passa de 70% de ocupação.

| Tipo            | O número guardado                                                  |
| --------------- | ------------------------------------------------------------------ |
| CPF             | os 11 dígitos, exato                                               |
| CNPJ numérico   | os 14 dígitos, exato                                               |
| Telefone        | DDD e número, sem o 55, exato; sem DDD, os 8 ou 9 dígitos, à parte |
| CNPJ com letras | um código de 53 bits do texto em maiúsculas                        |
| E-mail          | um código de 53 bits do texto em minúsculas                        |

Há uma tabela por coluna e tipo, descartada no fim da tabela da planilha; uma por tipo para o arquivo; e uma por tipo para o conjunto. O valor é distinto em cada nível (RF-13, RF-16).

A do arquivo é juntada à do conjunto no fim dele (`soma.js`), a menor na maior. Assim, o que foi contado num arquivo que falhou no meio não chega ao total, e com um arquivo só nada é copiado: a tabela dele passa a ser a do conjunto.

O primeiro valor de cada tabela entra mesmo com o limite atingido. Sem isso, um CPF que só aparece depois dele deixaria o total em zero, e a base passaria a ser o e-mail.

### Pessoas (`pessoas.js`)

Cada linha com dado pessoal cai numa de 15 combinações: quais entre CPF, e-mail, telefone e CPF mascarado ela tem. O arquivo guarda só quantas linhas há em cada combinação, e o conjunto soma as dos arquivos. No fim, a base é o primeiro tipo com algum distinto, na ordem CPF, e-mail e telefone, e as linhas fora dela saem das combinações que não a têm (RF-14, RF-15). O CNPJ não participa.

A base do conjunto é escolhida do mesmo jeito, sobre a soma. Por isso ela pode ser diferente da base de um arquivo.

## Interfaces

```js
import { analisarPlanilhas } from "./motor/analise/analisar-planilhas.js";

for await (const item of analisarPlanilhas([clientes, fornecedores])) {
  if (item.tipo === "conjunto") mostrarTotal(item.pessoas);
}
```

O item de uma planilha inventada, com uma coluna de CPF e outra de observações:

```js
{
  tipo: "planilha",
  arquivo: 1,
  procurados: ["cpf", "cpf-mascarado", "cnpj", "email", "telefone"],
  tabelas: [{
    aba: 1, nome: "Clientes", nomeOmitido: null, oculta: false,
    cabecalho: "achado", completa: true, totalDeLinhas: 500,
    colunas: [
      { posicao: 1, nome: "documento", nomeOmitido: null, oculta: false, preenchidas: 500,
        achados: [{ tipo: "cpf", veredito: "coluna", celulas: 498, emTexto: 0, recuperados: 41,
                    distintos: { total: 312, parcial: false }, linhas: [] }],
        coincidencias: 0 },
      { posicao: 2, nome: "observações", nomeOmitido: null, oculta: true, preenchidas: 120,
        achados: [{ tipo: "email", veredito: "no-meio", celulas: 0, emTexto: 2, recuperados: 0,
                    distintos: { total: 2, parcial: false }, linhas: [17, 233] }],
        coincidencias: 0 },
    ],
    foraDosDados: [],
    avisos: [],
  }],
  distintos: {
    cpf: { total: 312, parcial: false }, cnpj: { total: 0, parcial: false },
    email: { total: 2, parcial: false }, telefone: { total: 0, parcial: false },
  },
  pessoas: { base: "cpf", total: { total: 312, parcial: false }, linhasForaDaBase: 0 },
  avisos: [],
}
```

| Interface                     | Contrato                                                                                                  |
| ----------------------------- | --------------------------------------------------------------------------------------------------------- |
| `analisarPlanilhas(arquivos)` | gerador assíncrono dos itens acima; não lança exceção por causa do conteúdo de um arquivo                 |
| `pnpm test:navegadores`       | passa a rodar os dois arquivos de `test/navegadores/`, um por vez, para não abrir dois navegadores juntos |

O próximo arquivo só é lido quando o próximo item é pedido.

## ADRs

### ADR-1 — O arquivo é lido duas vezes

**Decisão.** Uma leitura para julgar as colunas e outra para contar.
**Alternativas.** Uma leitura só, guardando o que ainda é dúvida: os distintos de cada leitura possível de cada célula e, por linha, a combinação de colunas com candidato.
**Porquê.** Só no fim da coluna se sabe se um número era CPF, telefone ou coincidência, e disso dependem os distintos, as coincidências e as linhas fora da base. Guardar a dúvida gastaria memória com valores que serão descartados, e o número de combinações por linha cresce com o de colunas, sem teto num arquivo hostil.
**Trade-off.** O tempo de leitura dobra. A estimativa é de cerca de 3 s para a planilha de 100 mil linhas do RNF-01 e de 25 s para a de 1 milhão, contra uns 13 s com uma leitura só. Ela soma o tempo do leitor no Chrome (1,1 s e 9,5 s) ao do reconhecimento, medido num protótipo no Node (0,2 s por 100 mil linhas).

### ADR-2 — A maioria é das células preenchidas

**Decisão.** A coluna é de um tipo quando mais da metade das células preenchidas é dele.
**Alternativas.** (a) A proporção entre os valores distintos; (b) um corte mais alto, como 80%.
**Porquê.** Contar células dispensa guardar valores na primeira leitura. Uma sequência qualquer passa no cálculo do CPF cerca de 1 vez em 100, e metade já está muito longe disso. Um corte mais alto deixaria de fora a coluna mal preenchida, que é comum.
**Trade-off.** Um valor repetido muitas vezes, como "não informado", pesa por cada célula, e a coluna pode sair como `"no-meio"`. Ela continua listada.

### ADR-3 — O número solto é julgado entre os do mesmo tamanho

**Decisão.** O CPF ou o CNPJ sem pontuação, fora de uma coluna do tipo, só é listado se a maioria dos números soltos do mesmo tamanho, naquela coluna, confere.
**Alternativas.** (a) Listar todo número que confere; (b) nunca listar o solto fora da coluna do tipo.
**Porquê.** Em (a), uma coluna de códigos de 11 dígitos teria um "CPF" a cada 100 linhas. Em (b), uma coluna com 60% de "não informado" e 40% de CPFs sem pontuação passaria por limpa. Comparar com os do mesmo tamanho separa os dois casos.
**Trade-off.** Um número solto, sozinho na coluna, que confere por acaso é listado, 1 vez em cada 100. E poucos CPFs soltos no meio de muitos celulares sem pontuação saem como coincidência: não são listados, mas a contagem aparece.

### ADR-4 — Os distintos são números, não textos

**Decisão.** Cada valor vira um número num `Float64Array`; e-mail e CNPJ com letras, um código de 53 bits. O código parte de uma semente sorteada em cada análise.
**Alternativas.** (a) Um `Set` com os textos; (b) uma estimativa estatística, que gasta poucos KB.
**Porquê.** Três milhões de valores ocuparam 51 MB na tabela e 175 MB no `Set`, medidos no Node, e o mesmo valor entra em até três níveis. Em (b), a contagem de pessoas sairia aproximada, e ela é a resposta principal. A semente impede que um arquivo montado de propósito force colisões.
**Trade-off.** Dois e-mails podem ter o mesmo código: com 1 milhão deles, a chance de a contagem sair errada em um é de cerca de 1 em 18 mil. CPF, telefone e CNPJ numérico são exatos.

### ADR-5 — No limite, a contagem vira "pelo menos"

**Decisão.** Com 15 milhões de valores guardados, nenhum novo entra, as contagens abertas ficam `parcial` e sai o aviso `limite-de-distintos`. O veredito e a leitura seguem.
**Alternativas.** (a) Sem limite; (b) parar a análise.
**Porquê.** Sem limite, a aba do navegador fecha por falta de memória e a pessoa perde tudo. Parar esconderia o que já se sabe.
**Trade-off.** Num conjunto muito grande, o total é um piso, não o número.

### ADR-6 — Um item por arquivo, sem andamento

**Decisão.** O gerador entrega um item por arquivo e um do conjunto. Não há item de andamento.
**Alternativas.** (a) Um resultado só, no fim; (b) itens a cada lote de linhas.
**Porquê.** Com vários arquivos, quem chama já mostra os primeiros enquanto os outros são lidos. O andamento dentro de um arquivo só interessa a uma tela, e o formato dele depende dela.
**Trade-off.** Quem para de percorrer o gerador no meio de um arquivo espera ele terminar. Para interromper na hora, é preciso encerrar o worker em que a análise roda.

### ADR-7 — O nome da coluna confirma, nunca decide

**Decisão.** O nome serve a duas coisas: aceitar a forma fraca do telefone e apontar a contradição do RF-11.
**Alternativas.** (a) Ignorar o nome; (b) listar a coluna pelo nome.
**Porquê.** Em 8 ou 9 dígitos sem DDD, só o nome distingue telefone de código. Em (b), uma coluna "CPF" com outra coisa dentro seria afirmada como dado pessoal, e a lista de nomes nunca estaria completa.
**Trade-off.** Uma coluna de telefones sem DDD e com um nome incomum não é listada.

### ADR-8 — Todas as colunas saem no resultado

**Decisão.** A coluna sem achado também sai, com `achados` vazia e as coincidências dela.
**Alternativas.** Só as colunas com achado.
**Porquê.** Quem lê o resultado precisa ver que a coluna foi olhada, e as coincidências do RF-10 estão justamente nas que não são listadas.
**Trade-off.** O resultado cresce com o número de colunas, que o leitor limita a 16.384 por aba.

## Impacto no código existente

- **O leitor e o `digitos.js` não mudam.** Os padrões do `cabecalho.js` continuam à parte: eles respondem "isto parece dado?", e juntá-los às formas mudaria o cabeçalho a cada ajuste do reconhecimento.
- **`package.json`:** o `test:navegadores` roda os dois arquivos, com `--test-concurrency=1`. Nenhuma dependência nova.
- **`ci.yml`:** não muda; o job `navegadores` já chama o script.
- **Guarda de dado pessoal:** não muda. Os testes que precisam de muitos documentos calculam os verificadores ao rodar, e nenhum fica escrito num arquivo (RNF-06).
- **Documentação:** `docs/stack.md`, `CLAUDE.md`, `CONTRIBUTING.md` e os dois README passam a citar a análise, e o roadmap de `specs/README.md` ganha a linha da spec.

## Riscos

| Risco                                                                                              | Mitigação                                                                                      |
| -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| As duas leituras passarem dos 5 s ou do 1 GB no Chrome                                             | medir na primeira etapa que lê e conta de ponta a ponta, antes dos outros tipos                |
| Uma tabela de distintos que acabou de dobrar ocupar mais do que a média (até uns 340 MB no limite) | a medida no Chrome é feita com a ocupação do pior caso, e o limite baixa se for preciso        |
| Uma coluna de códigos de 10 ou 11 dígitos ter forma de telefone na maioria das linhas              | os 50 CSVs inéditos do aceite; o ajuste é feito com os arquivos já usados, nunca com esses     |
| Uma expressão regular ficar lenta numa célula de 1 milhão de caracteres                            | repetições com tamanho máximo, e uma célula enorme de cada forma difícil entre os casos hostis |
| Um valor escapar para o resultado por um campo novo                                                | o teste do valor plantado percorre o resultado inteiro, sem lista de campos                    |

## Estratégia de testes

### Pontos de encaixe

| Onde o teste observa                                | O que pega                                            | O que deixa passar                        |
| --------------------------------------------------- | ----------------------------------------------------- | ----------------------------------------- |
| `analisarPlanilhas(arquivos)`, no Node              | todo o comportamento dos RF-01 a RF-19                | planilha real com uma forma não imaginada |
| `analisarPlanilhas(arquivos)`, nos três navegadores | diferença de expressão regular, de texto e de leitura | as versões mínimas do RNF-04              |

Nenhum teste chama os módulos internos. As partes podem mudar de lugar sem mudar um teste.

### Como os testes são montados

- **Entrada:** quase todos usam um CSV escrito no próprio teste. Os que dependem do tipo da célula, de aba ou de coluna oculta usam o `montar-xlsx.js`.
- **Documentos:** um ou dois vêm do `ficticios.js`. Uma coluna inteira vem do `montar-documentos.js`, com números em sequência e os verificadores calculados. As asserções comparam contagens, e a falha não mostra o documento (ADR-8 da fundação).
- **Fronteiras:** a maioria é testada nos dois lados, com exatamente a metade e com uma célula a mais.
- **Limites:** `analisarPlanilhas` aceita um segundo argumento, só para os testes, que reduz os limites da análise e os da leitura. Um teste à parte confere os valores padrão.
- **Nenhum valor na saída:** um valor é plantado na célula, no cabeçalho, no nome da aba e no título, e o teste procura no resultado inteiro o valor, os algarismos dele e pedaços de 5 caracteres. O controle positivo é a mesma busca achá-lo no que o leitor entrega.
- **Testes de "não acontece":** cada coluna que não deve ser listada tem ao lado a que deve, mudando só o que decide.
- **Segunda leitura interrompida:** um `Blob` de teste que falha só na segunda vez confere que o resultado sai incompleto, e não com as contagens da primeira.
- **Sabotagem:** cada teste é visto falhando uma vez, com a linha que ele guarda alterada.

### Conferência à mão

As metas do RNF-01 e do RNF-02 são medidas no Chrome, e os 50 CSVs inéditos do RNF-03 são conferidos coluna a coluna, fora da suíte. As notas de implementação registram só números.

## Desvios

1. **O nome é procurado com mais largueza do que a célula (RF-18).** No nome de uma coluna ou de uma aba, o CPF e o CNPJ são achados também colados a uma letra (`CPF123...`) e com espaço, ponto, barra ou hífen no lugar de qualquer pontuação. O Excel não aceita a barra no nome de uma aba, e omitir um nome à toa custa menos do que mostrar um documento. Pela mesma razão, o telefone com DDD vale ali também sem pontuação e colado a uma palavra.
2. **A célula só com espaços não conta como preenchida (RF-08, ADR-2).** Ela parece vazia para quem olha a planilha, e contá-la tiraria a maioria de uma coluna de documentos.
3. **A vírgula também separa documentos (RF-09).** O achado não pode ser pedaço de um número com vírgula, mas uma lista escrita sem espaço, com um CPF colado à vírgula do outro, não é um número. Junto de um documento com pontuação, a vírgula nunca é a das casas decimais. Junto de um solto, ela separa uma lista só se tem 11 algarismos ou mais de cada lado.
4. **O CPF só com os verificadores escondidos também é mascarado (RF-06, RF-18).** Em `123.456.789-**` há duas posições escondidas, menos do que as três da tabela das formas. Os verificadores se calculam com os outros nove dígitos, e por isso essa é a máscara que menos protege. O mínimo de três segue valendo para as outras: com dois, uma medida como `100x100x100` seria tomada por um CPF.
5. **O número que faz parte de um e-mail não é documento (RF-03, RF-09).** Em `12345678909@example.com`, só o e-mail é achado. Um celular usado como endereço passa no cálculo do CPF 1 vez em 100, e um só bastaria para a base das pessoas deixar de ser o e-mail.
6. **O telefone só com espaços ou pontos entre as partes conta como solto (RF-04).** `11 98765 4321` não tem nenhuma das marcas da tabela das formas, nem é só algarismos. Ele vale na célula inteira, e não no meio de um texto, onde pode ser uma sequência de números quaisquer.
7. **A maiúscula também separa as palavras de um nome (RF-04, RF-11).** Em `foneCliente` e `nrCel`, comuns em exportação de sistema, `fone` e `cel` são palavras. Sem isso, uma coluna de telefones sem DDD com um nome desses passaria por limpa.
8. **No limite, só fica parcial a contagem que perdeu um valor (ADR-5).** O ADR fala em todas as contagens abertas. A que já tinha os valores que chegaram depois dele está completa, e dizer o contrário tiraria a certeza de um número certo.
9. **O documento emendado a uma palavra é achado (RF-09).** A fronteira das formas recusa qualquer letra colada, e planilhas reais trazem `CNPJ` sem o espaço e o CPF no fim de um nome que o sistema de origem cortou. Com todos os pontos, a barra e o hífen, ele vale colado a qualquer letra. Sem pontuação, só a três letras ou mais, e como solto: uma ou duas são o prefixo de um código.
10. **O CPF e o CNPJ digitados à mão também são achados (RF-01, RF-02, RF-09).** Em `99,999,999/9999-99` e `999 999 999-99`, a vírgula ou o espaço está no lugar do ponto, e a barra ou o hífen ainda marca o documento. Só com espaços, ele conta como solto. O nome de uma coluna ou de uma aba com essas escritas também é omitido (RF-18).
11. **O nome que anuncia CPF ou CNPJ faz o número curto contar para a maioria (RF-05).** O design a contava sem os recuperados, e uma coluna em que todos os documentos perderam os zeros passava por limpa. O requisito mudou junto, com o nome e os valores exigidos ao mesmo tempo.
12. **`fax` também anuncia telefone, e o nome com `ddd` não gera o aviso de telefone (RF-04, RF-11).** Quem separa o DDD numa coluna não errou o nome dela. O nome continua ajudando a reconhecer o telefone.
13. **O ramal e o final de outro número não tiram a célula da conta dos telefones (RF-04, RF-08).** Em `3333-4444/5555`, dois números do mesmo lugar dividem o começo; em `(11) 3333-4444 (ramal 55)`, o que segue não é outra linha. Se o nome da coluna anuncia telefone, a célula conta como um telefone inteiro, o primeiro, e uma coluna só deles é listada como coluna de telefone. Com outro nome, `3333-4444/2026` pode ser o número de um processo.
14. **No meio de um texto, o hífen só marca o telefone que tem o DDD separado do número (RF-09).** Um número de convênio como `113333-4444` tem a mesma escrita de um telefone com o DDD colado. Com parênteses, com o `+55` ou sozinho na célula, o DDD colado continua a valer. O requisito mudou junto.
15. **No meio de um texto, o hífen não marca o CNPJ com letras (RF-09).** O número de uma nota de empenho com o hífen tem a mesma escrita, e um em cada 100 passa no cálculo. Ali, o CNPJ com letras e pontuação só vale com a barra; sozinho na célula, o hífen basta. Sem pontuação nenhuma, continua a depender da maioria. O requisito mudou junto.
16. **As linhas citadas não têm aviso próprio (RNF-05).** Passar de 100 linhas num achado se vê no próprio achado: `celulas` e `emTexto` contam todas. Um aviso repetiria isso em quase toda coluna de observações.
17. **A marca de parcial fica nos distintos e no total de pessoas (RF-19).** `celulas`, `emTexto`, `coincidencias` e `linhasForaDaBase` são números simples: a tabela a que falta algo já diz isso em `completa`. Sem nenhuma base, a marca está nos `distintos`.
18. **Os avisos que só a segunda leitura deu vêm por último (RF-19).** Eles entram depois dos `nome-contradito`, que já estavam na lista.
19. **Fora dos dados, todo CPF ou CNPJ solto que confere é listado (RF-12, ADR-3).** A comparação com os do mesmo tamanho serve a uma coluna longa. Num título, um celular ao lado bastava para o CPF sumir, sem achado nem coincidência. O custo é um código de 11 dígitos ali sair como CPF 1 vez em cada 100.
20. **O telefone sem DDD também faz omitir o nome que anuncia telefone (RF-17, RF-18).** Em `fone do plantão 98765-4321`, o nome levaria um telefone para o resultado. `telefone 2024-2025` também é omitido: dois anos têm a mesma forma.
21. **Os sinais tipográficos valem o mesmo que os do teclado (RF-01, RF-02, RF-04, RF-06, RF-09).** Um editor de texto troca o hífen por uma meia-risca, e uma página da web traz espaços não separáveis: o CPF escrito assim escapava, e uma planilha só com eles passava por limpa. O e-mail fica de fora da troca, porque um travessão colado a um endereço viraria um hífen dele. A leitura do texto como veio continua valendo: um traço também separa duas coisas sem espaços, e em `Sala 10—(11) 99999-9999` a troca emendaria o telefone ao número da sala. O requisito mudou junto.
22. **O CPF com o hífen entre espaços só é achado com os dois pontos (RF-01, RF-09).** Em `999.999.999 - 99`, os pontos dizem que os dois lados são um número só. Sem eles, `999999999 - 99` pode ser um código e, depois do traço, outro número. E só vale se confere e se não há, no lugar, outro dado com pontuação que confere: os dois algarismos depois do traço também podem ser o DDD de um telefone ou o começo de um CNPJ.

## Notas de implementação

- **Etapa 1:** o resultado só tem os campos que já são calculados. `emTexto`, `recuperados`, `distintos`, `linhas`, `coincidencias`, `foraDosDados`, `pessoas` e o item `conjunto` entram nas etapas que os calculam. Até a Etapa 3, uma coluna com a maioria de CPF e alguns CNPJs sai só como CPF.
- **Etapa 2:** a `Contagem` só tem o `total`. O `parcial` entra na Etapa 6, com os limites e a tabela que sai incompleta de uma das leituras. O código de um CNPJ com letras é guardado como número negativo, e assim nunca coincide com um CNPJ numérico.
- **Etapa 3:** numa coluna do tipo, os documentos no meio de um texto também contam, em `emTexto` e nos distintos, sem as linhas. Uma linha com dois achados é citada uma vez. As coincidências de `foraDosDados` não saem no resultado: elas são contadas por coluna.
- **Etapa 4:** `celulas` inclui os `recuperados`. O CPF mascarado sem pontuação, sozinho na célula, é listado também fora da coluna do tipo: a máscara já diz o que ele é, e não há o que conferir para chamá-lo de coincidência. No meio de um texto, um sinal da máscara a mais é fronteira, como um algarismo. As combinações de tipos por linha são quatro, com o CPF e o CPF mascarado; o e-mail e o telefone completam as do design na Etapa 5.
- **Etapa 5, e-mail:** o endereço aceita letras com acento, que um domínio `.br` pode ter, e segue os tamanhos máximos do padrão: 64 caracteres antes do arroba e 63 em cada nível do domínio, com até oito níveis antes do último. Esses máximos também limitam o tempo de uma célula enorme: com 1 milhão de caracteres, cerca de 0,1 s no Node. O e-mail não entra na soma da coluna de documentos misturados. A base passa para ele só quando não há nenhum CPF inteiro.
- **Etapa 5, telefone:** o número sem DDD aceita também o celular antigo, porque o nome da coluna já é exigido. O hífen junto de outro algarismo é fronteira: sem ela, os dois verificadores de um CPF seriam o DDD do número ao lado. O telefone com pontuação é retirado do texto antes da procura dos documentos, como o e-mail; em `+55 11987654321`, os 11 algarismos do fim não são outro número. Na conta que aceita os poucos telefones soltos, um CPF sem pontuação é um número que não é telefone.
- **Etapa 5, nome desmentido:** sai um aviso por tipo anunciado que a coluna não tem, e a coluna sem nenhum valor não gera aviso.
- **Etapa 6:** com uma leitura interrompida só na segunda vez, `celulas` é da primeira leitura, inteira, e os distintos são os que a segunda alcançou, como parciais. O arquivo que não pode mais ser lido na segunda sai como recusado. Nos casos hostis, 200 mil caracteres de cada forma difícil levam até 0,2 s no Node.
- **Etapa 7:** Chromium 160, Firefox 162 e WebKit 27.2 deram o mesmo resultado do Node, lendo os arquivos do disco e em pedaços de 4.099 bytes. São um CSV e um XLSX de 3 mil pessoas cada, com mil em comum escritas de outro jeito, e 17 CSVs com uma célula e um nome de coluna de 100 mil caracteres, um de cada forma difícil. Neles, o dado vem só no fim, e um navegador que desistisse da busca no meio não o acharia. Os 12 testes levam cerca de 17 s. A página que recebe o motor é a mesma do teste do leitor.
- **Etapa 8, ensaio:** 220 CSVs públicos diferentes, já usados no desenvolvimento do leitor e cortados perto dos 6 MB; 3 não são planilhas e foram recusados. Os outros têm 3.553 colunas. Cada coluna listada foi conferida pelo formato dos valores, e as não listadas, pelo nome e por formas mais largas do que as do motor.

  |                                          | Antes | Depois |
  | ---------------------------------------- | ----- | ------ |
  | Colunas listadas                         | 134   | 141    |
  | Listadas por engano                      | 1     | 0      |
  | Com dado do tipo procurado, não listadas | 13    | 5      |

  O engano era uma lista de coordenadas, em que o parêntese de abertura fazia do número um telefone; o do código do país agora só vale com o par. As cinco que ainda escapam saem com o aviso do nome: quatro têm telefones, mas a maioria é de números antigos, de 7 algarismos, e uma tem uma máscara de CPF em grupos que não são os dele. Uma das listadas tem um CPF só, sem pontuação, que não há como confirmar. As duas leituras dos arquivos levaram o mesmo tempo antes e depois dos ajustes.

- **Medida da Etapa 2 (RNF-01, RNF-02):** planilhas sintéticas de 7 colunas, duas delas de CPF, no Chrome 159 e num notebook com 8 GB de memória. O pico é o do processo da aba.

  | Linhas   | Medidas | Tempo         | Pico de memória | Meta     |
  | -------- | ------- | ------------- | --------------- | -------- |
  | 100 mil  | 3       | 2,3 s         | 212 a 226 MB    | até 5 s  |
  | 1 milhão | 2       | 20,5 e 21,2 s | 837 e 933 MB    | até 1 GB |

  O ADR-1 e o ADR-5 ficam como estão. Com 1 milhão de linhas, a folga de memória é pequena, e a medida se repete na Etapa 9, com os cinco tipos.

- **Etapa 9, aceite (RNF-03):** quatro rodadas de CSVs públicos que o desenvolvimento não usou, sorteados em 27 a 30 portais e cortados perto dos 6 MB. As regras do julgamento foram fixadas antes de cada sorteio, e a dúvida que o formato não resolve conta como erro. As três primeiras foram contadas por par de coluna e tipo e recontadas por coluna, que é a unidade do requisito; por par, a terceira ficaria no limite. A cada reprovação, a regra que muda é escrita antes de sortear outros arquivos. A rodada segue a ordem do sorteio até ter 20 colunas listadas, e por isso a quarta tem 64 arquivos.

  | Rodada | Arquivos | Colunas listadas | Erradas | Com dado que escapou | Resultado |
  | ------ | -------- | ---------------- | ------- | -------------------- | --------- |
  | 1      | 50       | 23               | 2       | 1                    | reprovada |
  | 2      | 50       | 20               | 2       | 0                    | reprovada |
  | 3      | 50       | 27               | 2       | 1                    | reprovada |
  | 4      | 64       | 23               | 0       | 0                    | aprovada  |

  Dos seis erros, quatro viraram regra (desvios 13 a 15). Os outros dois são um texto com a forma de um e-mail e um número solto com a de um telefone, que o formato não separa. Os dois dados que escaparam são e-mails sem o fim do domínio e CPFs mascarados sem o hífen.

- **Etapa 9, medidas (RNF-01, RNF-02, ADR-5):** as mesmas planilhas sintéticas, agora com os cinco tipos procurados, no Chrome 159 e no mesmo notebook.

  | O que                                 | Medidas | Tempo         | Pico de memória |
  | ------------------------------------- | ------- | ------------- | --------------- |
  | 100 mil linhas                        | 3       | 3,1 e 3,2 s   | 212 a 218 MB    |
  | 1 milhão de linhas                    | 2       | 28,3 e 29,1 s | 864 e 872 MB    |
  | 15 milhões de distintos, sem planilha | 3       | 2,5 e 2,6 s   | 549 MB          |

  Na última linha, a ocupação é a pior: três tabelas que acabaram de dobrar, com a maior por último. As metas são cumpridas, e o limite de distintos fica como está.

- **Etapa 9, conferência dos requisitos:** cada cenário foi conferido contra o código e os testes por quem não os escreveu. Dois achados mudaram o comportamento (desvios 19 e 20), e os outros acertaram textos ou viraram os desvios 16 a 18. Os 214 arquivos do aceite deram o mesmo resultado antes e depois dos desvios 19 e 20.
- **Desvios 21 e 22, depois da Etapa 9:** a procura antiga e a nova foram comparadas célula a célula em 404 CSVs públicos, com 24,6 milhões de células com algarismo ou arroba. A única diferença foi um CPF com um espaço antes do hífen, que passou a ser achado. Procurar os sinais tipográficos e comparar as leituras deixa a procura 25% mais lenta, ou 0,2 µs por célula (mediana de 21 rodadas, com 438 mil células desses arquivos).
- **Desvios 21 e 22, segunda conferência:** na primeira versão, a leitura com os sinais trocados substituía a do texto como veio, e alguns dados ao lado de um traço deixavam de ser achados. Nenhum dos CSVs tinha um caso desses. As duas leituras foram então comparadas com a procura antiga em 2 milhões de células montadas ao acaso com dados, números e sinais, e em 499 mil colunas feitas com elas. Entre elas, nenhuma célula nem coluna que tinha um achado ficou sem nenhum, e nenhum trecho deu dois dados. O achado pode ser outro: o telefone tirado dos verificadores de um documento dá lugar ao documento, e o documento sem pontuação, ao telefone marcado que ocupa parte dele, como já era com os sinais do teclado. Um documento sem pontuação ainda pode virar coincidência, se a outra leitura mostra, na mesma coluna, números que não conferem: um deles, com espaços não separáveis, passa a contar como com os espaços comuns.
