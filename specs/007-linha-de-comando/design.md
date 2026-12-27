---
feature: Linha de comando que analisa planilhas e pastas inteiras com o mesmo motor da página
status: concluído
date: 2026-12-26
related:
  - 007-linha-de-comando/requirements.md
  - 001-fundacao/design.md
  - 003-reconhecimento-de-dados-pessoais/design.md
  - 004-pagina/design.md
  - 006-comunicacao-de-incidente/design.md
origin: concepção
---

# 007 — Linha de comando — Design

## Visão geral da abordagem

O motor não muda. Uma pasta nova, `cli/`, faz o que a página faz em volta dele: acha os arquivos, entrega cada um ao `analisarPlanilhas`, escreve o resultado e decide o código de saída. Tudo passa por uma função, `executar`, que recebe os argumentos e as duas saídas e devolve o código. O arquivo que o sistema chama só a liga ao processo.

As frases do resultado são as da página. Os módulos que as escrevem saem da pasta dela para uma pasta comum, e as poucas que dizem "a página" passam a receber quem está falando. O pacote é o próprio repositório, com uma lista do que entra nele.

## Layout de módulos / componentes

```text
cli/                            novo
  rastrodado.js                 o que o sistema chama: liga o processo ao `executar` e trata o Ctrl+C
  executar.js                   a sequência inteira, sem tocar no processo
  opcoes.js                     lê os argumentos
  ajuda.js                      os textos de `--ajuda` e do uso errado
  escolher.js                   dos caminhos indicados à lista de arquivos, e o que ficou de fora
  padroes.js                    os padrões do `--ignorar`
  arquivo-do-disco.js           um arquivo do disco na forma que o motor lê
  caminhos.js                   o caminho pronto para ser escrito, sem o nome que traz um dado
  marcas-de-ci.js               desfaz as marcas que um CI leria no log como instrução
  relatorio.js                  o resultado em texto
  documento.js                  o resultado em JSON
  codigo.js                     o código de saída
public/js/
  textos/                       novo: o que a página e o comando escrevem igual
    frases.js                   vem de `pagina/`; as frases que citam a página recebem quem fala
    resumo.js                   vem de `pagina/`; as partes do texto passam a ser exportadas
    nomes-de-fora.js            vem de `pagina/`; exporta também a limpeza do nome sem o corte
  pagina/                       os imports mudam de endereço; os textos, não
test/
  cli/                          novo: a função, o processo e o hook, no portão
  pacote/                       novo: o pacote montado e instalado, fora do portão
  textos/                       os testes das frases, do resumo e dos nomes, que vêm de `pagina/`
.pre-commit-hooks.yaml          novo: o hook para o framework `pre-commit`
docs/linha-de-comando.md        novo: opções, códigos de saída, hooks e o formato do JSON
package.json                    `version`, `bin`, `files`, `engines`, `devEngines` e `test:pacote`
eslint.config.mjs               as guardas de `cli/` e de `public/js/textos/`
.github/workflows/ci.yml        o job `cli`
```

Mudam também os dois README, que mostram o uso a partir de um clone e levam ao documento novo (RF-15), `CLAUDE.md`, `docs/stack.md` e `specs/README.md`.

## Modelo de dados

### As opções

| Campo      | Tipo                                | O que traz                                   |
| ---------- | ----------------------------------- | -------------------------------------------- |
| `acao`     | `"analisar" \| "ajuda" \| "versao"` | o que fazer                                  |
| `caminhos` | `string[]`                          | os arquivos e as pastas, como foram escritos |
| `json`     | `boolean`                           | a forma do resultado                         |
| `ignorar`  | `string[]`                          | os padrões                                   |
| `tipos`    | `Set<Tipo> \| null`                 | os que mudam o código; `null` são todos      |

### A escolha

| Campo       | Tipo                                                                                              | O que traz                              |
| ----------- | ------------------------------------------------------------------------------------------------- | --------------------------------------- |
| `arquivos`  | `{ caminho: string, posicao: number, arquivo: ArquivoDoDisco }[]`                                 | os que vão ao motor, na ordem da saída  |
| `ignorados` | `number`                                                                                          | os que casaram com um padrão            |
| `semUso`    | `string[]`                                                                                        | os padrões que não casaram com nada     |
| `txt`       | `number`                                                                                          | os TXT achados em pastas                |
| `links`     | `number`                                                                                          | os links simbólicos não seguidos        |
| `fechados`  | `{ caminho: string, posicao: number, motivo: "nao-existe" \| "sem-acesso" \| "nao-e-arquivo" }[]` | o que não pôde ser aberto ou percorrido |

## Componentes

### Opções (`opcoes.js`)

Usa o `util.parseArgs` do Node só para separar os argumentos. A conferência e as mensagens são do comando, porque as do Node são em inglês (RNF-07). As opções são `--json`, `--ignorar <padrão>`, `--tipos <lista>`, `--ajuda` ou `--help` e `--versao` ou `--version`. `--ignorar` e `--tipos` podem se repetir e se somam. Depois de `--`, tudo é caminho, para o arquivo cujo nome começa com hífen.

Uma opção desconhecida, sem valor ou com um tipo que não existe para o comando antes de abrir qualquer arquivo (RF-09, RF-13).

### Escolha (`escolher.js`)

Para cada caminho indicado, na ordem do comando:

- **Arquivo:** entra sempre, seja qual for a extensão (RF-01). Um link simbólico indicado pelo nome é seguido, porque a pessoa o escolheu.
- **Pasta:** é percorrida com as subpastas, menos `.git` e `node_modules` (RF-02). As entradas de cada pasta são ordenadas pelo código dos caracteres, e não pelo idioma do sistema, para a ordem ser a mesma em qualquer máquina.
- **O resto**, como um dispositivo ou um canal entre processos, não é aberto: esperaria para sempre. Sai como não lido.

Extensões que entram: `.csv`, `.tsv`, `.xlsx` e `.xlsm`. As `.xls`, `.xlsb` e `.ods` entram também, e é o motor que as recusa com o motivo. As `.txt` só são contadas. Maiúsculas não importam.

O mesmo arquivo conta uma vez, comparado pelo endereço real no disco. Fica o primeiro caminho que apareceu.

### Padrões (`padroes.js`)

O padrão é comparado com o caminho a partir da pasta atual, sempre com `/`, também no Windows (RF-04):

| Padrão         | O que ignora                                                  |
| -------------- | ------------------------------------------------------------- |
| `modelos/**`   | tudo dentro de `modelos`, na pasta atual                      |
| `*.csv`        | sem barra, vale em qualquer pasta                             |
| `testes/`      | terminado em barra, a pasta inteira, em qualquer lugar        |
| `dados/*.xlsx` | os XLSX que estão direto em `dados`, e não nas subpastas dela |

`*` vale por qualquer trecho de um nome, `?` por um caractere e `**` por qualquer número de pastas. Os outros caracteres valem por eles mesmos, e a caixa das letras conta. Pastas e arquivos ocultos casam como os outros. Um arquivo fora da pasta atual casa pelo caminho com `../`.

Uma pasta ignorada inteira não é percorrida, e os arquivos dela não entram na contagem dos ignorados: a saída diz quantos arquivos e quantas pastas ficaram de fora.

### Arquivo do disco (`arquivo-do-disco.js`)

Uma classe com o que o motor usa de um `Blob`: `size`, `slice`, `stream` e `arrayBuffer`, como a página já faz com o arquivo que pode ser interrompido. O arquivo só é aberto na vez dele e é fechado no fim de cada leitura, e nada dele fica na memória depois (RNF-06).

O tamanho e a data de alteração são anotados na escolha e conferidos a cada abertura. O motor lê cada planilha duas vezes: se ela mudou no meio, a leitura falha, e o arquivo sai como não lido. A falta de permissão também aparece assim.

### Caminhos (`caminhos.js`)

Todo caminho que o comando escreve passa por aqui: no resultado, no JSON, num erro e no aviso de um padrão sem uso (RF-11). Cada pedaço do caminho passa pela regra de nomes do motor. O que contém um dos dados procurados vira `[nome omitido]`, e a posição do arquivo na lista vem ao lado: `clientes/[nome omitido] (arquivo 3 de 40)`. Os caracteres de controle e os que invertem o texto saem. O nome não é cortado, porque a pessoa precisa dele para achar o arquivo.

O separador é sempre `/`, para a mesma pasta dar a mesma saída nos três sistemas.

### Marcas de CI (`marcas-de-ci.js`)

Um CI interpreta certas marcas no log do comando, e o nome de uma coluna, de uma aba ou de um arquivo pode trazer uma (RF-11). O `executar` passa por aqui tudo o que vai às duas saídas, para nenhum texto novo ficar de fora: um espaço no meio da marca a desfaz. No JSON, quem trata delas é o `documento.js`, que escapa um dos sinais, e o nome lido do documento não muda.

### Relatório (`relatorio.js`)

Escreve cada planilha assim que o motor a entrega, com as partes do `resumo.js`, e o total do conjunto no fim (RF-05, RF-06). As limpas só entram na contagem. É texto puro, sem cor e sem quebrar as linhas por conta própria: o terminal as ajusta à largura dele (RNF-08).

### Documento (`documento.js`)

Guarda os itens e escreve o JSON de uma vez, no fim: interrompido, o comando não deixa um documento pela metade que pareça inteiro. Os caracteres de controle e os que invertem o texto saem escapados, e o documento continua válido e não mexe no terminal que o mostrar.

### Código de saída (`codigo.js`)

Uma função só, usada pelas duas formas de saída (RF-08):

1. `2`, se algo não foi aberto, foi recusado ou foi lido em parte.
2. `1`, se há um achado de um dos tipos escolhidos, numa coluna, no meio de outros valores ou fora das linhas da tabela.
3. `0`, no resto.

"Lido em parte" é o que o `frases.js` já trata como falta, menos o limite de valores distintos: nele, tudo foi lido, e só a conta é parcial (decisão resolvida 4).

### Andamento e interrupção (`rastrodado.js`, `executar.js`)

O andamento vai para a saída de erro, numa linha que se reescreve, e só se ela for um terminal (RF-10). Ela é apagada antes de cada trecho do resultado.

No Ctrl+C, o comando escreve na saída de erro que a análise foi interrompida e que o resultado está incompleto, e termina com o código `130`. O total não sai.

Um erro inesperado termina em `2`, com uma frase fixa. A mensagem do erro não é mostrada: ela pode trazer um pedaço da planilha. Se quem lê a saída a fecha antes do fim, como o `head`, o comando para, também com `2`.

### Versão do Node

O `executar` confere a versão antes de tudo. Numa anterior à 24, diz qual é a mínima e termina em `2`, em vez de falhar no meio.

### Frases com quem fala (`textos/frases.js`)

As frases que citam a página ou o navegador recebem um `Leitor`: o nome, o pronome e quem lê o disco. O padrão é o da página, e nenhum texto dela muda. O do comando é "o comando", "ele" e "o sistema".

### Hook do `pre-commit` (`.pre-commit-hooks.yaml`)

Um hook, `rastrodado`, com `language: node`: o framework instala o comando à parte, uma vez. O filtro é pela extensão, das sete de planilha, porque a lista de tipos dele não conhece o XLSX. `require_serial` evita rodar várias análises ao mesmo tempo.

### Guardas do lint

- **`cli/**`:** só importa arquivos do repositório e os módulos `node:fs`, `node:path`, `node:url` e `node:util`. Do `node:fs`, só as funções que leem. Recusa os globais de rede, o `console`, o `import()` e as formas indiretas de carregar um módulo. Como em `public/`, um comentário no arquivo não desliga a guarda (RNF-01).
- **`public/js/textos/**`:** as mesmas do motor, porque roda nos dois lugares, com imports dentro de `public/js/`.

### CI

O job `cli` roda `test/cli/` e `test/pacote/` no Linux com o Node 24 e o 26, e no Windows e no macOS com o 26 (RNF-04). Ele não instala as dependências: os dois conjuntos usam só o Node e o Git, e as ferramentas de desenvolvimento exigem o 26.

## Textos

O que está entre colchetes muda com o resultado.

### O resultado

```text
planilhas/clientes.csv
- 2 pessoas, contadas pelos CPFs diferentes.
- coluna B (CPF): 2 de CPF. Na coluna inteira.
- coluna C (Contato): 2 de E-mail. Na coluna inteira.

planilhas/antiga.xls
Não foi lido. Este é o formato antigo do Excel, que o comando não lê. Abra o arquivo no Excel ou no LibreOffice, salve como XLSX e analise o arquivo novo.

Pelo menos 2 pessoas, contadas pelos CPFs diferentes.
Quem aparece em mais de um arquivo conta uma vez.
O total não inclui o arquivo que não foi lido.

14 planilhas: 1 com algum dos dados procurados, 12 sem nenhum deles, 1 não lida.
Fora da análise: 3 arquivos ignorados, 2 arquivos TXT (indique cada um pelo nome para lê-lo).
Procurados: CPF, CNPJ, e-mail e telefone.
Nomes, endereços, datas de nascimento e outros dados não são procurados.
```

As linhas de um arquivo, as do total e as duas últimas são as do "Copiar resumo". Com um arquivo só, a linha de pessoas dele não se repete no total. Uma planilha lida em parte e sem achado tem a sua própria contagem: "1 lida só em parte". O que é zero não aparece.

### As outras mensagens

| Quando                           | Saída  | Texto                                                                                                        |
| -------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------ |
| Nenhuma planilha                 | padrão | "Nenhuma planilha encontrada em [caminhos]. Nada foi analisado."                                             |
| `--tipos` deixou achados de fora | padrão | "[E-mail e telefone] foram encontrados, mas não mudam o código de saída, por causa de --tipos."              |
| Caminho que não existe           | erro   | "Não encontrei [caminho]."                                                                                   |
| Sem acesso                       | erro   | "Não consegui abrir [caminho]. Confira se você tem permissão para lê-lo."                                    |
| Não é arquivo nem pasta          | erro   | "[caminho] não é um arquivo nem uma pasta."                                                                  |
| Padrão sem uso                   | erro   | "Nenhum arquivo casou com --ignorar [padrão]. Confira se ele está escrito certo."                            |
| Opção desconhecida               | erro   | "Não conheço a opção [--x]. Veja as opções com: rastrodado --ajuda"                                          |
| Opção sem valor                  | erro   | "A opção [--ignorar] precisa de um valor. Veja como usá-la com: rastrodado --ajuda"                          |
| Tipo que não existe              | erro   | "Não conheço o tipo [x]. Os tipos são: cpf, cpf-mascarado, cnpj, email e telefone."                          |
| Sem nenhum caminho               | erro   | "Indique um arquivo ou uma pasta. Exemplo: rastrodado planilhas/" e "Veja as opções com: rastrodado --ajuda" |
| Andamento                        | erro   | "Analisando [37] de [400]…"                                                                                  |
| Interrupção                      | erro   | "Análise interrompida: o resultado acima está incompleto."                                                   |
| Erro inesperado                  | erro   | "O comando teve um erro e parou. O resultado está incompleto."                                               |
| Node antigo                      | erro   | "O Rastrodado precisa do Node 24 ou mais novo. Este é o [22.1.0]."                                           |

Com `--json`, o que não pôde ser aberto e os padrões sem uso também estão no documento.

## Interfaces

### O comando

```text
rastrodado [opções] <arquivo ou pasta>...
```

| Código | Significado                                                            |
| ------ | ---------------------------------------------------------------------- |
| `0`    | tudo foi lido, e nada do que foi procurado apareceu                    |
| `1`    | tudo foi lido, e há pelo menos um achado dos tipos escolhidos          |
| `2`    | algo não foi lido por inteiro, ou o comando foi usado errado ou falhou |
| `130`  | interrompido com Ctrl+C                                                |

### O JSON, versão 1

```json
{
  "versaoDoFormato": 1,
  "tiposQueMudamOCodigo": ["cpf", "cpf-mascarado", "cnpj", "email", "telefone"],
  "arquivos": [
    {
      "caminho": "planilhas/clientes.csv",
      "caminhoOmitido": false,
      "tipo": "planilha",
      "arquivo": 1
    }
  ],
  "conjunto": { "tipo": "conjunto", "arquivos": 14, "recusados": 1 },
  "foraDaAnalise": {
    "ignorados": { "arquivos": 3, "pastas": 0 },
    "padroesSemUso": [],
    "txt": 2,
    "links": 0,
    "naoAbertos": [{ "caminho": "planilhas/fechada", "motivo": "sem-acesso" }]
  }
}
```

Cada item de `arquivos` e o `conjunto` trazem, além do que está acima, todos os campos do item do motor, com os mesmos nomes. Sem nenhuma planilha, `arquivos` é uma lista vazia, e `conjunto`, `null`. Um campo novo não muda a `versaoDoFormato`; tirar um, trocar o nome ou o significado dele, sim. Por isso, um campo do motor que mude passa a ser também uma mudança deste formato. A lista de todos os campos está no `test/cli/json.test.js`, que a compara com o documento.

### Dentro do repositório

| Interface                                                      | Contrato                                                                                                                                                       |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `executar(argumentos, { saida, erro, pasta, node, terminal })` | faz tudo e devolve o código; `saida` e `erro` recebem texto, `pasta` é a pasta atual, `node`, a versão dele, e `terminal` diz se a saída de erro é um terminal |
| `lerOpcoes(argumentos)`                                        | as opções, ou o erro de uso com a mensagem                                                                                                                     |
| `escolherArquivos(caminhos, { ignorar, pasta })`               | a escolha                                                                                                                                                      |
| `criarPadrao(texto)`                                           | uma função que diz se um caminho casa com ele                                                                                                                  |
| `escreverCaminho(caminho, posicao, total)`                     | o caminho pronto para a saída                                                                                                                                  |
| `decidirCodigo(itens, fechados, tipos)`                        | `0`, `1` ou `2`                                                                                                                                                |
| `fraseDaRecusa(motivo, leitor)` e as outras                    | as de hoje, com `leitor` opcional; sem ele, fala a página                                                                                                      |

## ADRs

### ADR-1 — O pacote é o próprio repositório

**Decisão.** O `package.json` da raiz ganha `bin` e `files`, com `cli/`, `public/js/motor/` e `public/js/textos/`. Atende: RF-14, RNF-02, RNF-03.
**Alternativas.** (a) Um pacote numa subpasta, com o motor copiado na montagem. (b) Dividir o repositório em pacotes que se importam.
**Porquê.** Um pacote não alcança arquivos fora da pasta dele, e o motor precisa continuar onde o site o serve. A (a) cria uma segunda cópia que pode envelhecer. A (b) obrigaria a página a ter um passo de build. Do jeito escolhido, o pacote não tem nenhuma dependência e é pequeno: num ensaio só com o motor, ficou com 78 KB.
**Trade-off.** O `package.json` passa a servir a dois públicos, e a lista `files` precisa acompanhar os imports do comando. O teste do pacote acusa o que faltar.

### ADR-2 — As frases vão para uma pasta comum e recebem quem fala

**Decisão.** `frases.js`, `resumo.js` e `nomes-de-fora.js` mudam para `public/js/textos/`. As frases que citam a página recebem um `Leitor`, com a página por padrão. Atende: RF-05, RNF-07.
**Alternativas.** (a) O comando importar de `public/js/pagina/`. (b) Frases próprias no `cli/`. (c) Trocar "a página" por um texto neutro nos dois.
**Porquê.** A (a) leva para o pacote uma pasta que é da tela, contra o RF-14. Na (b), o mesmo aviso acabaria explicado de dois jeitos. A (c) muda textos já aprovados da página sem ganho para quem a usa.
**Trade-off.** Uma mudança que toca muitos imports da página, sem efeito na tela. Os testes atuais das frases e do resumo passam sem mudar o que esperam, e isso prova que nada mudou.

### ADR-3 — Um arquivo do disco lido na vez dele, sem o `openAsBlob`

**Decisão.** Uma classe própria entrega ao motor o arquivo do disco, com os quatro membros de `Blob` que ele usa. Atende: RF-03, RNF-05, RNF-06.
**Alternativas.** (a) O `fs.openAsBlob` do Node. (b) Ler cada arquivo inteiro para a memória.
**Porquê.** O `openAsBlob` funciona, mas custa caro por arquivo: 300 planilhas pequenas levaram 3,2 s no Node 24 e 1,2 s no 26, contra 0,06 s com os bytes já lidos. A (b) é rápida, mas o motor recebe a lista inteira de uma vez, e uma pasta grande ficaria toda na memória.
**Trade-off.** Uma classe a mais para manter. Se o motor passar a usar outro membro do `Blob`, ela precisa acompanhar, e os testes acusam.

### ADR-4 — Padrões próprios, e não os do Node

**Decisão.** O `padroes.js` traduz `*`, `?` e `**` para uma expressão regular. Atende: RF-04, RNF-04.
**Alternativas.** (a) O `path.matchesGlob` do Node. (b) Um pacote do npm. (c) A sintaxe inteira do `.gitignore`.
**Porquê.** Na (a), `*` e `**` não casam com o que está em pasta oculta, e colchetes no nome de um arquivo viram sintaxe: `*.csv` não valeria "em qualquer pasta", como a ajuda promete. Ele também só é estável desde o Node 24.8. A (b) quebra o RNF-03. A (c) traz negação e regras de ordem que ninguém pediu.
**Trade-off.** Uma sintaxe pequena, que precisa ser explicada na ajuda. O erro dela cai para o lado seguro: um padrão que casa de menos deixa o arquivo ser lido.

### ADR-5 — O texto sai aos poucos, e o JSON, de uma vez

**Decisão.** No texto, cada planilha é escrita quando fica pronta, e o total vem no fim. O JSON só é escrito no fim. Atende: RF-05, RF-07, RF-10.
**Alternativas.** (a) Tudo no fim, nas duas formas. (b) Um objeto JSON por linha.
**Porquê.** Numa pasta grande, a pessoa já lê os primeiros achados enquanto o resto é analisado, e o total fica onde o terminal para. A (b) serve a fluxos, mas o RF-07 pede um documento, mais simples para quem só quer abri-lo.
**Trade-off.** Interrompido, o texto deixa resultados na tela: por isso a frase de que está incompleto. O JSON guarda os resultados na memória até o fim, que são pequenos e não crescem com o tamanho das planilhas.

### ADR-6 — O JSON repassa o resultado do motor

**Decisão.** Os itens do motor entram no documento como são, com o caminho ao lado. Atende: RF-07, RNF-02.
**Alternativas.** (a) Um formato próprio, traduzido campo a campo.
**Porquê.** O resultado do motor já não traz valores e já é conferido por um teste que procura nele inteiro. Uma tradução poderia perder um aviso.
**Trade-off.** Os nomes dos campos do motor viram contrato. Um teste compara os nomes com os documentados, e mudar um deles passa a pedir uma versão nova do formato.

### ADR-7 — Node 24 para usar, Node 26 para desenvolver

**Decisão.** `engines.node` passa a `>=24`, que é o que vale para quem instala, e o `devEngines` exige o 26 de quem desenvolve. Atende: RNF-04.
**Alternativas.** (a) Exigir o 26 dos dois. (b) Aceitar o 22.
**Porquê.** O Node 24 tem suporte até abril de 2028, e os testes do motor passam nele. O 22 perde o suporte em abril de 2027. O pnpm e o npm entendem o `devEngines`, e ele não atrapalha quem instala o pacote, desde que só avise (desvio 13).
**Trade-off.** O CI precisa provar as duas versões.

### ADR-8 — Versão `0.0.0` e pacote privado

**Decisão.** O `package.json` ganha `"version": "0.0.0"`, exigida para montar o pacote, e mantém `"private": true`. Atende: RF-13, RF-14.
**Alternativas.** (a) Já usar um número de versão. (b) Tirar o `private`.
**Porquê.** Um número sugeriria uma versão publicada. O `private` faz o npm recusar a publicação por engano, e não impede montar nem instalar o pacote.
**Trade-off.** `--versao` responde `0.0.0`, que só diz que o comando veio do repositório.

### ADR-9 — Hook com instalação isolada

**Decisão.** O hook usa `language: node`. Atende: RF-12.
**Alternativas.** (a) `language: script`, que roda o arquivo com o Node da máquina. (b) Só documentar o comando.
**Porquê.** Quem usa o `pre-commit` num projeto Python pode não ter o Node, ou ter um antigo. A instalação isolada resolve o primeiro. O segundo depende do sistema e da configuração (desvio 15).
**Trade-off.** O primeiro commit espera a instalação, de alguns segundos, e mais o download do Node se a máquina não o tiver.

### ADR-10 — O teste do pacote fica fora do portão

**Decisão.** `test/pacote/` roda no job `cli` e com `pnpm test:pacote`, e não no pre-commit. Atende: RF-14.
**Alternativas.** (a) Dentro do `pnpm test`.
**Porquê.** Montar e instalar um pacote leva segundos e depende do npm, e quase nenhum commit muda o que ele prova.
**Trade-off.** Um arquivo esquecido na lista só aparece no CI, antes do merge.

## Impacto no código existente

- **Página:** os imports dos três módulos mudam de endereço. Nenhum texto, estilo ou comportamento muda, e o número de arquivos que ela carrega é o mesmo.
- **Testes das frases, do resumo e dos nomes:** mudam de pasta e de import, e não do que esperam.
- **Lint:** as listas de globais proibidos ganham mais dois usos. O bloco mais específico substitui o anterior, e cada um precisa receber a lista inteira.
- **`package.json`:** a descrição deixa de falar só do navegador.
- **CI:** um job novo, com quatro execuções. Os três de hoje não mudam.
- **Specs anteriores:** a 004 e a 006 citam os endereços antigos dos módulos e ganham uma anotação ao lado.

## Riscos

- **Código de saída errado por um aviso novo do motor.** Um aviso que represente falta e não seja tratado assim faria uma leitura parcial passar por limpa. O código sai da mesma classificação das frases, que é tipada pelos avisos: um novo sem lugar reprova no `tsc`.
- **Pasta enorme indicada por engano**, como a raiz do disco. O andamento mostra quantos arquivos há, e o Ctrl+C para na hora.
- **Lista de arquivos longa demais para uma linha de comando.** O `pre-commit` a divide em várias chamadas. O bloqueio continua certo, e o total de pessoas passa a ser o de cada parte; a documentação diz isso.
- **Nomes de caminho no Windows**, com barra invertida, letra de unidade e caixa das letras. O job no Windows roda os mesmos testes.

## Estratégia de testes

### Pontos de encaixe

| Ponto                                               | O que pega                                                        | O que deixa passar                                |
| --------------------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------- |
| `executar`, chamada no teste, numa pasta temporária | opções, escolha, textos, JSON, códigos e privacidade              | a ligação com o processo                          |
| `cli/rastrodado.js`, num processo à parte           | as duas saídas, o código, o Ctrl+C e a saída fechada antes do fim | um arquivo que falta no pacote                    |
| o pacote montado e instalado numa pasta vazia       | a lista `files`, o `bin` e a ausência de dependências             | nada do comando em si, só que ele roda            |
| um commit num repositório temporário                | o hook barrando e liberando                                       | a instalação feita pelo `pre-commit`              |
| `criarPadrao`                                       | cada regra da tabela de padrões, sem montar pastas                | o uso dela na escolha, que o primeiro ponto cobre |

As frases, o resumo e o motor continuam testados onde já são.

### O que cada parte cobre

- **Nada passa por limpo:** cada motivo de recusa, a leitura parcial, o arquivo que muda no meio, a pasta sem permissão, o caminho que não existe e a chamada sem caminhos. O controle positivo é a mesma pasta sem o problema, que termina em `0`.
- **Nenhum valor:** documentos fictícios plantados na célula, no cabeçalho, no nome da aba, no do arquivo, no da pasta, num padrão e numa opção errada são procurados nas duas saídas, em texto e em JSON. O controle positivo procura do mesmo jeito na entrada e os acha.
- **A mesma resposta:** o item do JSON, sem o caminho, é igual ao que o motor devolve para um `Blob` com os mesmos bytes, em CSV e em XLSX.
- **Terminal:** um nome com sequências de controle sai sem elas, no texto e no JSON.
- **Guardas do lint:** cada proibição de `cli/` e de `textos/` tem um caso que ela recusa e um parecido que ela aceita.
- **Sistemas:** links simbólicos, permissões e Ctrl+C se comportam diferente no Windows. O teste que não vale num sistema é pulado com o motivo escrito, e nunca passa em silêncio.

Todos os arquivos dos testes são montados na hora, numa pasta temporária, com dados inventados e os documentos fictícios do projeto (RNF-09), e nenhum fala com a rede. A instalação do pacote roda sem rede, a partir do arquivo local. Cada teste é visto falhando com a linha que ele guarda sabotada.

### À mão

- Tempo e memória com 100 mil e com 1 milhão de linhas, no Node 24 e no 26.
- O Ctrl+C e os nomes acentuados no terminal do Windows.
- A instalação e o bloqueio pelo framework `pre-commit`.

## Desvios

1. **Um texto da página mudou: o da recusa `tipo-desconhecido` (ADR-2).** Dito pelo comando, ele ficaria "Ele lê XLSX, XLSM, CSV, TSV e TXT. Se ele abre no Excel", com dois "ele" para coisas diferentes. "Se ele abre" passou a "Se o arquivo abre", nos dois lugares. Nos testes que já existiam, só o caso dessa frase mudou.
2. **Um caminho em que só o conjunto é um dado (RF-11).** A barra de um CNPJ pode separar duas pastas, e nenhuma das duas metades é um dado sozinha. O `caminhos.js` confere também cada nome com o vizinho e omite os dois.
3. **O cabeçalho incerto não tira uma planilha limpa da contagem (RF-05).** A frase dele explica por que os nomes das colunas foram omitidos, e numa planilha sem achados nenhum nome apareceria. Ela continua a sair quando a planilha aparece por outro motivo.
4. **O caminho que não pôde ser aberto também entra na conta do conjunto (RF-06, RF-11).** O motor não sabe dele. O relatório o soma aos não lidos, e o total de pessoas vira um "pelo menos". Ele tem também uma posição na lista, a que aparece ao lado de um nome omitido, e por isso ela pode ser maior que a do motor.
5. **Sem nenhum achado, o total do conjunto não aparece (RF-05).** A contagem das planilhas já diz que não há nada, e a frase do "Copiar resumo" a repetiria.
6. **O que os padrões não diziam (RF-04, ADR-4).** Com uma barra no meio, o padrão vale a partir da pasta atual, também o que termina em barra: `dados/testes/` não casa com `lojas/dados/testes/`. Sem nenhuma barra, ele vale só para arquivos: `testes` não ignora a pasta `testes`, e o aviso de que o padrão não casou com nada aparece. As duas escolhas erram para o lado de ler. O `./` do começo é aceito, e, no Windows, a barra invertida vale como a outra, porque não cabe num nome.
7. **Os ignorados são duas contas (RF-04).** A escolha guarda os arquivos e as pastas em separado, junto com os TXT e os links, e a saída escreve "3 arquivos ignorados, 1 pasta ignorada". Só entra na conta o arquivo que seria lido ou citado; um padrão que casa só com outros, como `*.md`, não gera o aviso de padrão sem uso.
8. **Textos que faltavam (RF-02, RF-03, RF-06).** Os links saem na linha "Fora da análise", como "2 links simbólicos (o comando não os segue)". Com tudo ignorado, a saída diz "Nada foi analisado.", e não que nenhuma planilha foi encontrada. Com uma pasta que não pôde ser aberta, a frase do total é "O total não inclui o que não foi lido.", porque ninguém sabe quantos arquivos há nela.
9. **Só o que tem nome de planilha conta como não lido numa pasta (RF-03).** Um canal ou um dispositivo com outro nome é como qualquer arquivo que não seria lido. Indicado no comando, ele continua a sair como não lido.
10. **O JSON diz quais tipos mudam o código (RF-09).** No texto, uma frase explica o código `0` ao lado de um achado. No documento, quem explica é o campo `tiposQueMudamOCodigo`, com os cinco tipos quando a opção `--tipos` não é usada.
11. **O conjunto do JSON é parcial quando algo não pôde ser aberto (RF-06, ADR-6).** É o único ponto em que o documento não repete o motor, que não sabe desse arquivo: as contas do `conjunto` saem com `parcial` verdadeiro, como já saem com um arquivo recusado. O texto e o JSON recebem o mesmo conjunto.
12. **Um tipo vazio em `--tipos` é um erro (RF-09).** Em `cpf,`, ou numa lista que termina numa variável sem valor, seguir só com os outros deixaria passar o que a pessoa quis barrar.
13. **O `devEngines` avisa, e não recusa (ADR-7).** O npm o confere também ao montar o pacote e ao instalar dentro de um clone. Com a recusa, nenhum dos dois funcionava no Node 24, que o comando aceita.
14. **O script que liga o hook deste repositório mudou de nome (ADR-9).** Era `prepare`. Quando ele existe, o npm instala as ferramentas de desenvolvimento antes de instalar o comando a partir de um endereço do Git, que é como o `pre-commit` faz. O `pnpm:devPreinstall` é só do pnpm e roda na mesma hora para quem desenvolve.
15. **A instalação isolada não troca o Node antigo no Linux e no macOS (ADR-9).** Neles, o `pre-commit` usa o Node da máquina, se há um. Com um anterior ao 24, o commit é barrado com a frase da versão, e a saída é escolher outra com o `language_version`. No Windows, ele sempre baixa um Node à parte.
16. **Os temporários do Excel são só contados numa pasta (RF-02, RF-08).** Com uma planilha aberta, o Excel cria ao lado dela um arquivo `~$`, com extensão de planilha e só o nome de quem a abriu. Pela regra das extensões, ele saía como não lido, e a pasta inteira terminava em `2` por uma planilha que estava ali e tinha sido lida. Ele agora entra na linha "Fora da análise" e no campo `temporarios` do JSON. A regra vale só para as extensões do Excel, e indicado pelo nome ele continua a ser lido.
17. **A execução no macOS não é exigida na `main` (RNF-04).** O GitHub às vezes não tem uma máquina livre em 15 minutos, e a execução é cancelada sem ter rodado: exigida, ela travaria um merge sem haver falha. Ela continua a rodar em todo PR. As duas do Linux e a do Windows são exigidas.
18. **As marcas que um CI interpreta são desfeitas na saída (RF-11, 2026-12-27).** O design só tratava do terminal. Há executor que ignora os caracteres invisíveis ao comparar, e por isso uma marca com um deles no meio também é desfeita.
19. **O pacote deixou de ser privado e ganhou um número (ADR-8, 2026-12-27).** A decisão valia enquanto nada era publicado. A `1.0.0-rc.1` é a prévia que cria o pacote no npm, e sem ele o npm não aceita ligar o workflow que envia as versões estáveis.

## Notas de implementação

Medidas de 2026-12-26, no Windows, num notebook com 8 GB de memória, com o Node 24.24.0 e o 26.15.1. O tempo é o do processo inteiro, e a memória, o pico do conjunto de trabalho. As planilhas são sintéticas, com 7 colunas, e todas têm CPF, e-mail e telefone.

| Medida                                | Node 24       | Node 26       | Meta          |
| ------------------------------------- | ------------- | ------------- | ------------- |
| 100 mil linhas, em três rodadas       | 3,4 a 3,6 s   | 3,2 s         | 5 s (RNF-05)  |
| 1 milhão de linhas, tempo             | 32,9 s        | 31,3 s        | sem meta      |
| 1 milhão de linhas, memória           | 783 MiB       | 720 MiB       | 1 GB (RNF-06) |
| Pasta com 500 planilhas de 100 linhas | 172 MiB       | 125 MiB       | não crescer   |
| Pasta com 2.000 das mesmas            | 186 MiB       | 135 MiB       | não crescer   |
| 1 planilha de 100 mil linhas          | 251 a 260 MiB | 210 a 213 MiB | referência    |
| Pasta com 6 das mesmas                | 329 MiB       | 270 MiB       | não crescer   |

- **A memória de uma pasta (RNF-06):** com quatro vezes mais planilhas, o pico subiu 14 e 10 MiB. Com seis planilhas grandes no lugar de uma, subiu cerca de um quarto, e não seis vezes.
- **O terminal do Windows:** num console de verdade, com 40 colunas, os nomes acentuados do arquivo e da pasta saíram certos, e nenhuma parte do texto se perdeu: é o terminal que quebra as linhas. O Ctrl+C no meio de uma pasta, em texto e com `--json`, escreveu a frase da interrupção, sem nenhum total nem documento, e terminou em `130`.
- **O leitor de tela:** o NVDA 2026.3.2 leu o resultado inteiro, na ordem e uma linha por vez, com os acentos. No andamento, ele diz a frase na primeira vez e, depois, só o número que mudou.
- **Os hooks da documentação:** o do `pre-commit`, com o repositório público, instalou o comando, barrou uma planilha com e-mail e respeitou o `exclude`; o `pre-commit autoupdate` pôs no `rev` o commit mais novo, sem haver tags. O escrito à mão aceitou um commit sem planilha, com uma limpa e com uma apagada, e barrou uma com e-mail, também com a extensão em maiúsculas e com o nome começado por hífen.
- **A conferência de aderência:** o que prova cada requisito. Sem outra pasta, o arquivo fica em `test/cli/`.

  | Requisito | Onde está a prova                                                                                                                                  |
  | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
  | RF-01     | `executar.test.js`: uma e várias planilhas, cada recusa e o mesmo arquivo por dois caminhos.                                                       |
  | RF-02     | `pastas.test.js`: as extensões, os formatos recusados, os TXT, os temporários, os links, `.git`, `node_modules` e a ordem.                         |
  | RF-03     | `executar.test.js`: o que não existe. `pastas.test.js`: sem permissão, com a pasta aberta como controle, e sem nenhuma planilha.                   |
  | RF-04     | `padroes.test.js`: cada regra. `pastas.test.js`: a contagem, o indicado pelo nome e o padrão sem uso.                                              |
  | RF-05     | `executar.test.js`: o texto inteiro de cada caso. As frases, em `test/textos/`.                                                                    |
  | RF-06     | `executar.test.js`: o total do conjunto, o "pelo menos" e o que ele não inclui.                                                                    |
  | RF-07     | `json.test.js`: o documento inteiro, os campos e o erro de uso fora dele.                                                                          |
  | RF-08     | `codigo.test.js`: cada combinação. `json.test.js`: o mesmo código nas duas formas. `processo.test.js`: o do processo.                              |
  | RF-09     | `executar.test.js`: cada tipo com e sem a opção, e o que não existe.                                                                               |
  | RF-10     | `executar.test.js`: o andamento, só num terminal. `processo.test.js`: o Ctrl+C, no Linux e no macOS. À mão, no Windows, acima.                     |
  | RF-11     | `privacidade.test.js`: os valores plantados não aparecem, e a mesma busca os acha na entrada; os caracteres de controle. `marcas-de-ci.test.js`.   |
  | RF-12     | `hook.test.js`: o commit barrado, o aceito e o filtro. À mão, os dois hooks da documentação, acima. O aviso sobre o arquivo da pasta, por leitura. |
  | RF-13     | `executar.test.js`: a ajuda, a versão, a chamada sem caminhos e a opção errada.                                                                    |
  | RF-14     | `test/pacote/instalar.pacote.js`: o pacote instalado sem rede e a lista do conteúdo.                                                               |
  | RF-15     | `test/readmes.test.js`: as seções dos dois README. O texto deles e o do `docs/linha-de-comando.md`, por leitura.                                   |
  | RNF-01    | `test/guardas-lint.test.js`: a rede, a gravação e os módulos recusados em `cli/`.                                                                  |
  | RNF-02    | `json.test.js`: o item do comando igual ao do motor, em CSV e em XLSX.                                                                             |
  | RNF-03    | `test/pacote/instalar.pacote.js`: nenhuma dependência.                                                                                             |
  | RNF-04    | O job `cli`: Linux com o Node 24 e o 26, Windows e macOS com o 26.                                                                                 |
  | RNF-05    | A medida acima.                                                                                                                                    |
  | RNF-06    | As medidas acima. `arquivo-do-disco.test.js`: nenhum arquivo continua aberto.                                                                      |
  | RNF-07    | `test/textos/frases.test.js`: as frases com quem fala. `executar.test.js`: as mensagens de uso.                                                    |
  | RNF-08    | O texto não tem cor. À mão, a janela estreita e o leitor de tela, acima.                                                                           |
  | RNF-09    | `test/dados-pessoais.test.js`: os CPFs e os CNPJs de todo arquivo do repositório.                                                                  |
