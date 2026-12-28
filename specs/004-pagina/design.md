---
feature: Página que analisa planilhas no navegador e mostra onde há dado pessoal e de quantas pessoas
status: concluído
date: 2026-12-24
related:
  - 004-pagina/requirements.md
  - 003-reconhecimento-de-dados-pessoais/design.md
  - 002-leitor-de-planilhas/design.md
  - 001-fundacao/design.md
origin: concepção
---

# 004 — Página — Design

## Visão geral da abordagem

O começo da página é HTML pronto: os textos, o campo de escolha e a explicação do que ela faz existem antes de qualquer script. As outras telas (analisando, resultado, recusa, falha) são montadas pelo código, no mesmo lugar, quando há o que mostrar.

A planilha é lida num worker, para a tela não travar. O worker nasce de um jeito que o faz seguir a CSP da página (ADR-1): sem isso, a proibição de envio não valeria justamente onde os dados estão. O motor não muda. A página lhe entrega os arquivos, recebe códigos e contagens e os traduz em frases, num módulo só, que não toca na tela e roda também no Node.

## Layout de módulos / componentes

```text
public/
  index.html                    o começo da página, a CSP e os dados do link compartilhado
  404.html                      a página de erro, sem nenhum script
  site.webmanifest              o nome e os ícones para a tela inicial do celular
  favicon.ico  favicon.svg  apple-touch-icon.png
  css/
    oat.css                     recorte do Oat 1.1.0, sem alteração, com a licença ao lado
    site.css                    as cores, a escala de fontes e o desenho da página
  fontes/                       Literata e Source Sans 3, em WOFF2, cada uma com a licença
  img/                          a imagem social, os ícones de app e os dois desenhos usados no CSS
  js/
    conferir-navegador.js       script comum, sem módulos: diz se o navegador serve
    pagina/
      pagina.js                 a entrada: liga os botões, o arrastar e as telas
      escolha.js                separa os arquivos do que não é arquivo no que foi solto
      leitura.js                cria os workers, manda analisar e cancela
      trabalhador.js            roda dentro do worker e chama o motor
      interrompivel.js          o arquivo cuja leitura pode ser interrompida
      frases.js                 cada código do motor em português
      resumo.js                 o texto de "Copiar resumo"
      nomes-de-fora.js          prepara o nome de arquivo, aba ou coluna para ser mostrado
      telas.js                  monta cada tela
      elementos.js              cria elementos com `createElement` e `textContent`
      exemplo.js                monta a planilha de exemplo na memória
scripts/
  servir.mjs                    serve `public/` neste computador, para usar e para testar
test/
  pagina/*.test.js              frases, resumo, nomes, exemplo, HTML e CSP, no Node
  navegadores/pagina.navegador.js   a página inteira nos três navegadores
```

A [spec 007](../007-linha-de-comando/design.md) levou o `frases.js`, o `resumo.js` e o `nomes-de-fora.js` para `public/js/textos/`, e os testes deles para `test/textos/`. Só mudou um texto, o da recusa `tipo-desconhecido`: "Se ele abre" passou a "Se o arquivo abre".

Mudam também `eslint.config.mjs`, `package.json`, `pnpm-lock.yaml`, `.prettierignore`, `test/guardas-lint.test.js`, `test/readmes.test.js`, os dois README, `docs/stack.md`, `CLAUDE.md`, `CONTRIBUTING.md`, `.github/workflows/ci.yml` e `specs/README.md`.

## Modelo de dados

O resultado do motor é o da spec 003 e chega à tela como veio. A página guarda, só na memória e só até a próxima análise, a lista de arquivos escolhidos, os itens já recebidos, se é o exemplo e o número da análise em curso.

### Mensagens entre a página e o worker

| De → para       | Mensagem   | Campos            | Quando                                         |
| --------------- | ---------- | ----------------- | ---------------------------------------------- |
| página → worker | `analisar` | `vez`, `arquivos` | a pessoa escolheu ou soltou arquivos           |
| página → worker | `cancelar` | `vez`             | a pessoa cancelou                              |
| worker → página | `pronto`   |                   | os módulos carregaram                          |
| worker → página | `item`     | `vez`, `item`     | cada item do motor, também o do conjunto       |
| worker → página | `fim`      | `vez`             | a análise acabou, inteira ou interrompida      |
| worker → página | `falha`    | `vez`             | uma exceção escapou; a mensagem dela não viaja |

`vez` é o número da análise. A página ignora toda mensagem de uma vez que não é a atual: um item atrasado de uma análise cancelada nunca chega à tela.

## Componentes

### Começo (`index.html`)

Traz tudo o que se lê antes de escolher um arquivo (RF-01, RF-02), na ordem da seção "Desenho". O trecho de resultado também é HTML fixo, e um teste compara os números dele com os que o motor dá para a planilha de exemplo.

Com o JavaScript desligado, um `<noscript>` troca o começo pela mensagem do RF-16. Num navegador antigo, quem faz a troca é o `conferir-navegador.js`: um script comum, de sintaxe antiga, que procura `light-dark()`, worker de módulo e `DecompressionStream`. As cores dessa mensagem não usam `light-dark()`.

### Escolha (`escolha.js`, `pagina.js`)

O botão abre, pelo `showPicker()`, um `<input type="file" multiple>` sem filtro de tipo (ADR-8). Arrastar vale na janela inteira: enquanto um arquivo passa por cima, o cartão ganha um contorno. Uma pasta é reconhecida pelo `webkitGetAsEntry`, fica de fora e gera a frase do RF-04; os arquivos soltos junto seguem. Durante uma análise, soltar outros arquivos não faz nada, e o cursor o mostra: antes, é preciso cancelar.

### Leitura (`leitura.js`, `trabalhador.js`, `interrompivel.js`)

Ao abrir, a página cria dois workers, com os módulos do motor já carregados: um trabalha, e o outro fica de reserva (ADR-2). Nada mais é pedido ao servidor depois disso.

"Cancelar" devolve a tela ao começo na hora e manda a mensagem ao worker (RF-06). O `interrompivel.js` embrulha cada arquivo num `Blob` cuja leitura falha depois do cancelamento; o motor trata essa falha como trata a de um arquivo apagado e para. Se o worker não confirmar o fim em 1 segundo, a página o encerra e passa a usar o de reserva. Uma análise pedida antes disso espera por ele.

Um erro do worker leva à tela de falha, e o de reserva assume. "Tentar de novo" repete a análise com os mesmos arquivos. Se os dois workers já foram encerrados, a tela pede para recarregar a página, com um link que já está no HTML, escondido.

Com um resultado na tela, soltar ou escolher outros arquivos começa uma análise nova, sem somar com a anterior (RF-07).

### Frases (`frases.js`)

Cada motivo de recusa e cada aviso tem uma frase, e o `tsc` reprova um código sem ela: a tabela é tipada pelos códigos do motor. Nenhum código chega à tela nem ao resumo (RNF-10). As frases sabem o singular e o plural. A do aviso em que falta uma parte diz de qual aba fala ou, no CSV, que é da planilha. O nome da aba, que vem de fora, sai separado do resto da frase, para a tela o pôr num `<bdi>`. Os textos estão em "Textos".

### Telas (`telas.js`, `elementos.js`)

Cada tela é uma função que recebe o resultado e devolve elementos. Com vários arquivos, o total do conjunto fica na faixa, e cada arquivo tem a sua seção abaixo (RF-13). O `elementos.js` não aceita `href`, `src`, `style` nem atributo de evento: nenhum link nasce no código (ADR-6).

Uma tabela com muitas colunas entra em blocos de 200 linhas, um por quadro de animação, e a lista das colunas sem achado só é montada quando a pessoa a abre (RNF-05). Uma tela trocada no meio interrompe os blocos que faltam. Com mais de um bloco, a tabela vira uma grade com as mesmas proporções, em que cada bloco é medido à parte (desvio 26).

Durante a análise, a faixa diz o arquivo em leitura e a posição dele, como "2 de 3", e o resultado dos já lidos aparece abaixo (RF-05). Com um arquivo só, a barra apenas se move, sem medida. As colunas sem achado ficam recolhidas, com a quantidade à vista e, ao abrir, as coincidências de cada uma (RF-11).

### Resumo (`resumo.js`)

Escreve o texto do RF-17 a partir dos mesmos itens e das mesmas frases da tela. A cópia usa a área de transferência do navegador; se ele a recusa, o texto aparece num campo, pronto para ser selecionado.

### Nomes (`nomes-de-fora.js`)

Um nome de arquivo, de aba ou de coluna vem de fora (RF-18). Na tela, vai num `<bdi>`, que isola a direção do texto, e quebra em qualquer ponto. Na tela e no resumo, perde os caracteres de controle e os que invertem a ordem, troca quebras de linha e tabulações por espaço e é cortado em 120 caracteres, com reticências.

No resumo, o nome do arquivo passa antes pela mesma função do motor que decide se o nome de uma aba pode sair (`nomeDaAba`, no `nomes.js`). Se ele contém um dos dados procurados, vira "arquivo 1 (nome omitido, porque contém um dos dados procurados)".

### Exemplo (`exemplo.js`)

Monta na memória (RF-03, RNF-12) um XLSX com duas abas, uma delas oculta, uma coluna oculta e comentários: a mesma planilha do trecho da página inicial (ADR-5). O arquivo entra na análise como qualquer outro, e a tela e o resumo o marcam como exemplo. Os verificadores e a soma de cada parte do ZIP vêm do motor.

### Página de erro (`404.html`)

Tem o cabeçalho, o rodapé e a faixa das outras telas, a mensagem e um link para a análise (RF-21). Não usa script. Os caminhos dela começam pela raiz do site, porque o servidor a mostra em qualquer endereço.

### Leitor de tela e foco (RNF-06)

- **Começo da análise, falha, recusa e resultado:** o foco vai para o título da tela nova, que é lido em seguida. No fim da análise, só se o foco ainda estiver no que saiu da tela: quem já está lendo o primeiro arquivo não é levado de volta ao alto.
- **Andamento, cancelamento, fim e cópia:** uma região `role="status"`, presente desde o começo, recebe a frase curta, como "Análise cancelada".
- **Depois de cancelar ou recomeçar:** o foco volta ao botão "Escolher planilhas".

### Ícones e imagem social (RF-19)

O desenho do ícone é um só, o `favicon.svg`, e os outros arquivos saem dele:

| Arquivo                                  | Tamanho     | Para quê                                                   |
| ---------------------------------------- | ----------- | ---------------------------------------------------------- |
| `favicon.svg`                            | vetor       | a aba do navegador                                         |
| `favicon.ico`                            | 16, 32 e 48 | navegador que não lê ícone em SVG, como o Safari 17        |
| `apple-touch-icon.png`                   | 180 × 180   | tela inicial do iPhone e do iPad                           |
| `img/icone-192.png`, `img/icone-512.png` | 192 e 512   | tela inicial do Android e a lista de aplicativos           |
| `img/icone-recortavel-512.png`           | 512 × 512   | o Android que recorta o ícone em círculo ou em outra forma |
| `img/social.png`                         | 1280 × 640  | o link compartilhado                                       |

O do iPhone e o recortável não têm cantos arredondados nem transparência: o sistema faz o recorte. No do iPhone, as colunas são reduzidas a 85%; no recortável, a 80%, para caberem no círculo que nunca é cortado. O manifesto usa `"display": "browser"`: a página não se oferece como aplicativo instalado, porque não abre sem internet.

## Desenho

Este é o desenho de referência do RNF-11. As comparações das notas de implementação usaram um protótipo dele em HTML e CSS, que não faz parte do repositório: o que vale é o que está escrito aqui e em "Textos". A ideia: uma faixa violeta de ponta a ponta é o lugar da resposta. Antes da análise, ela diz o que a página faz; depois, traz o total de pessoas.

### Cores

O tema é o do sistema, sem botão (RNF-07).

| Papel                        | Claro     | Escuro    | Na faixa violeta            |
| ---------------------------- | --------- | --------- | --------------------------- |
| Fundo                        | `#ffffff` | `#13101c` | `#4b2e91`; escuro `#33206a` |
| Texto                        | `#1d1830` | `#f0edf8` | `#ffffff`                   |
| Texto de apoio               | `#5f5876` | `#b5aeca` | `#e2daf8`                   |
| Destaque (botão, foco)       | `#4b2e91` | `#c2b0f5` | `#ffffff`, texto `#3a2175`  |
| Cartão                       | `#ffffff` | `#1e1a2b` |                             |
| Fundo suave (avisos, seções) | `#f6f4fb` | `#1e1a2b` | branco a 12%                |
| Linha                        | `#d9d4e8` | `#373049` | branco a 30%                |
| Contorno de campo e de botão | `#877fa0` | `#827a9b` | branco a 60%                |

O violeta não é usado para dizer se algo é bom ou ruim, e nenhuma cor diz que a planilha está segura (RF-12).

### Letras e medidas

- **Fontes:** Literata, peso 600, nos títulos; Source Sans 3 no texto. As duas são servidas pela página.
- **Escala:** um tamanho por papel.

  | Papel               | Computador | Celular |
  | ------------------- | ---------- | ------- |
  | Título e total      | 50 px      | 30 px   |
  | Seção               | 30 px      | 24 px   |
  | Bloco               | 22 px      | 20 px   |
  | Abertura e destaque | 18 px      | 18 px   |
  | Texto, menu e botão | 16 px      | 16 px   |
  | Apoio               | 14 px      | 14 px   |

- **Largura:** o conteúdo vai até 1.056 px (66 rem), com 24 px de margem, 20 px no celular. O cartão de envio vai até 736 px e passa da borda de baixo da faixa.
- **Botões:** 44 px de altura no mínimo, 52 px no principal, cantos totalmente redondos; no celular, largura total. Cartões, painéis e avisos têm cantos de 14 px.
- **Linhas:** uma linha fina de ponta a ponta separa a página do cabeçalho e do rodapé, em todas as telas.
- **Quebras:** até 899 px, as seções de duas e três colunas viram uma. Até 719 px, valem os tamanhos do celular, e cada linha da tabela vira um bloco: a coluna, "CPF, 489 encontrados", onde está e o que fazer.
- **Alto contraste e movimento:** com `forced-colors`, letras, etiquetas, cartão e barra de andamento ganham borda. Com `prefers-reduced-motion`, nada se move.

### A ordem do começo

1. Faixa: "Encontre CPFs, e-mails e telefones na sua planilha e saiba de quantas pessoas são". Abaixo: "O Rastrodado mostra em quais colunas estão esses dados e também os CNPJs. A planilha é lida no seu próprio aparelho e não é enviada a ninguém. É grátis e não pede cadastro."
2. Cartão de envio, com "Escolher planilhas", os formatos aceitos e "Ver com uma planilha de exemplo".
3. "Como funciona", em três passos.
4. "Quando usar", com três situações.
5. "Veja um resultado", com o total e um trecho da tabela do exemplo.
6. "O que a página procura" e "O que ela não procura".
7. "Confira você mesmo que nada é enviado".
8. "Para quem usa o terminal", com três usos da linha de comando, cada um com o seu comando (desvio 33).

O título da aba é "Rastrodado: encontre CPF, e-mail e telefone em planilhas" e nunca muda (RF-18). O da página de erro é "Página não encontrada | Rastrodado".

A imagem social mostra uma planilha com duas colunas marcadas, sem nenhum valor, a pergunta "Sua planilha tem dados de quantas pessoas?", a frase "Descubra sem enviar o arquivo. É grátis." e a etiqueta "391 pessoas". O ícone são três colunas brancas sobre o violeta, com a do meio em destaque.

## Textos

### Recusas (RF-14)

Cada uma é o que houve, seguido do que fazer.

| Motivo                 | Frase                                                                                                                                                                         |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `vazio`                | O arquivo está vazio. Confira se é o arquivo certo.                                                                                                                           |
| `tipo-desconhecido`    | Este arquivo não é uma planilha que a página leia. Ela lê XLSX, XLSM, CSV, TSV e TXT. Se o arquivo abre no Excel ou no LibreOffice, salve como XLSX e analise o arquivo novo. |
| `xls-antigo`           | Este é o formato antigo do Excel, que a página não lê. Abra o arquivo no Excel ou no LibreOffice, salve como XLSX e analise o arquivo novo.                                   |
| `xlsb`                 | Este é o formato XLSB do Excel, que a página não lê. Abra o arquivo no Excel ou no LibreOffice, salve como XLSX e analise o arquivo novo.                                     |
| `ods`                  | Este é o formato ODS, do LibreOffice, que a página não lê. Abra o arquivo no Excel ou no LibreOffice, salve como XLSX e analise o arquivo novo.                               |
| `com-senha`            | O arquivo está protegido por senha. Abra-o com a senha, salve uma cópia sem ela e analise a cópia. Depois, apague a cópia.                                                    |
| `html`                 | Este arquivo é uma página da internet com nome de planilha. Abra o arquivo no Excel ou no LibreOffice, salve como XLSX e analise o arquivo novo.                              |
| `corrompido`           | O arquivo está danificado ou incompleto. Baixe ou copie o arquivo de novo. Se ele abre no Excel, salve uma cópia e analise a cópia.                                           |
| `limite`               | O arquivo passa do tamanho que a página consegue ler. Divida a planilha em arquivos menores e analise todos juntos.                                                           |
| `leitura-interrompida` | O navegador não conseguiu ler o arquivo até o fim. Veja se ele foi movido, apagado ou alterado e tente de novo.                                                               |
| `falha-interna`        | A página teve um erro ao ler este arquivo. Tente de novo. Se o erro continuar, avise pelo código-fonte, sem anexar a planilha.                                                |

### Avisos em que falta uma parte (RF-15)

Ficam numa caixa junto do total, que passa a ser "Pelo menos 391 pessoas". O título dela é "Faltou ler uma parte do arquivo" ou, no CSV, "da planilha". Longe da aba, cada frase diz o nome dela. No fim, a caixa diz "Por isso, pode haver mais gente." e, se há parte danificada, "Abra o arquivo no Excel ou no LibreOffice, salve uma cópia e analise a cópia." Com vários arquivos, a faixa diz em quais faltou uma parte, e a caixa fica no resultado de cada um.

| Aviso                     | Frase                                                                                                                                                                                                              |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `limite`                  | A aba Vendas não foi lida até o fim, porque passa do tamanho que a página consegue ler.                                                                                                                            |
| `parte-corrompida`        | Uma parte da aba Vendas está danificada e não foi lida.                                                                                                                                                            |
| `leitura-interrompida`    | O navegador parou de ler a aba Vendas antes do fim. Veja se o arquivo foi movido, apagado ou alterado e tente de novo.                                                                                             |
| `texto-ausente`           | 12 células da aba Vendas não foram lidas, porque o texto falta no arquivo.                                                                                                                                         |
| `celula-cortada`          | 2 células da aba Vendas têm texto longo demais, e só o começo foi lido.                                                                                                                                            |
| `falha-interna`           | A página teve um erro e não leu a aba Vendas até o fim. Tente de novo.                                                                                                                                             |
| `aba-nao-lida`, com falha | A aba 3 não foi lida, seguido da causa: "porque está danificada", "porque passa do tamanho que a página consegue ler", "porque o navegador parou de ler o arquivo antes do fim" ou "porque a página teve um erro". |
| `limite-de-distintos`     | Há mais valores diferentes do que a página consegue guardar.                                                                                                                                                       |

### Avisos em que nada se perdeu (RF-15)

| Aviso                            | Frase                                                                                                                                                                                          |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `conteudo-nao-lido`              | Esta aba tem comentários e imagens, que não são lidos. Só as células são. A frase cita o que há: comentários, caixas de texto, imagens ou gráficos.                                            |
| `copia-de-dados`                 | O arquivo guarda, fora das abas, uma cópia dos dados de uma tabela dinâmica. Essa cópia não foi lida e pode ter dados que não aparecem nas abas. A origem também pode ser "de outra planilha". |
| `aba-nao-lida`, gráfico          | A aba 3 é só um gráfico e não tem células para ler.                                                                                                                                            |
| `aba-nao-lida`, macro ou diálogo | A aba 3 guarda comandos do Excel, e não dados. Ela não foi lida.                                                                                                                               |
| `nome-contradito`                | O nome da coluna B indica CPF, mas nenhum valor dela foi reconhecido assim. Confira essa coluna.                                                                                               |
| `linhas-tortas`                  | 8 linhas têm mais ou menos colunas do que o cabeçalho. Nelas, um dado pode aparecer na coluna ao lado.                                                                                         |
| `aspa-sem-par`                   | 2 linhas têm uma aspa sem par: 17 e 233. Confira se o texto de uma célula se juntou ao da vizinha.                                                                                             |
| `aspas-ignoradas`                | Da linha 17 em diante, as aspas foram lidas como texto. Confira se as colunas dessas linhas estão certas.                                                                                      |
| `caracteres-ilegiveis`           | 5 caracteres não puderam ser lidos.                                                                                                                                                            |
| `formula-sem-resultado`          | 40 fórmulas estão sem o resultado salvo. Abra a planilha no programa em que ela foi feita, salve e analise de novo.                                                                            |

### Outras situações

| Situação                                        | Texto                                                                                                                                                               |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sem base, só CNPJ (RF-08)                       | Título: "Não há como contar as pessoas". "Só foram encontrados CNPJs, que identificam empresas."                                                                    |
| Sem base, CPF mascarado (RF-08)                 | Mesmo título. "Os CPFs estão com uma parte escondida, e a parte visível não basta para saber se dois são da mesma pessoa."                                          |
| Nada encontrado, com parte não lida (RF-12)     | Título: "Nenhum CPF, CNPJ, e-mail ou telefone na parte lida". Na caixa do que faltou ler: "Pode haver dados nela."                                                  |
| Dado acima da tabela ou no cabeçalho (RF-09)    | "Fora das linhas da tabela: E-mail, nas linhas 1 e 2. Revise essas linhas."                                                                                         |
| Mais de 10 linhas citadas (RF-09)               | "No meio de outros valores, em 17 linhas", com "Ver as linhas" para abrir a lista; cortada, "em 100 linhas ou mais", e a lista começa por "As 100 primeiras linhas" |
| Coluna do tipo, com a aba lida em parte (RF-09) | "Em toda a parte lida da coluna", no lugar de "Na coluna inteira"                                                                                                   |
| Linhas de um CSV (RF-09)                        | "Os números são das linhas do arquivo. No Excel, podem ser outros se alguma célula tiver quebra de linha."                                                          |
| Nome omitido, com dado (RF-09)                  | "nome omitido", com "O nome contém um dos dados procurados."                                                                                                        |
| Cabeçalho incerto (RF-09)                       | Uma vez por aba: "Não dá para saber se a primeira linha é um cabeçalho. Os nomes das colunas foram omitidos, porque podem ser os dados de alguém."                  |
| Pasta solta (RF-04)                             | "A página só analisa arquivos. Abra a pasta e escolha as planilhas."                                                                                                |
| Todos recusados (RF-14)                         | "Nenhum dos 3 arquivos foi lido", com "O motivo e o que fazer estão abaixo, em cada um."                                                                            |
| Workers esgotados (RF-16)                       | "Recarregue a página para analisar outra planilha.", com "Recarregar a página", um link com a forma de botão                                                        |

### Onde está e o que fazer (RF-09, RF-10)

| Achado                                    | Onde                                                     | O que fazer                                                      |
| ----------------------------------------- | -------------------------------------------------------- | ---------------------------------------------------------------- |
| CPF, e-mail ou telefone, a coluna inteira | "Na coluna inteira"                                      | "Veja se precisa ir junto"                                       |
| Os mesmos, em parte da coluna             | "Em 480 das 500 células preenchidas"                     | "Veja se precisa ir junto"                                       |
| CNPJ, na coluna                           | uma das duas acima                                       | "É de empresa e não conta como pessoa. Veja se precisa ir junto" |
| CPF mascarado, na coluna                  | uma das duas acima, com "Parte do número está escondida" | "Não conta como pessoa, mas pode ajudar a identificar alguém"    |
| Qualquer um, no meio do texto             | "No meio de outros valores, nas linhas 4 e 9"            | "Revise essas linhas"                                            |

Com zeros recuperados: "23 tinham perdido os zeros do começo". Com coincidências: "4 números passam no cálculo do CPF ou do CNPJ por acaso e não foram contados". A lista recolhida se chama "6 colunas sem os dados procurados".

Com uma linha só, "Revise essa linha". Se a segunda leitura do arquivo parou antes de chegar ao achado, não há linha para citar: "Revise essa coluna".

### O que cada tela diz

| Tela                  | Textos                                                                                                                                                                                                                                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Analisando um arquivo | "Analisando 1 arquivo", "Lendo clientes-2025.xlsx", "Cancelar"                                                                                                                                                                                                                                   |
| Analisando vários     | "Analisando 3 arquivos", "Lendo alunos-2025.csv, 2 de 3", "O total dos arquivos juntos aparece no fim.", "Cancelar"                                                                                                                                                                              |
| Resultado             | O nome do arquivo, "391 pessoas", "Contadas pelos CPFs diferentes.", "Outras 59 linhas têm dado pessoal, mas nenhum CPF. Pode haver mais gente nelas.", "Copiar resumo", "Analisar outros"                                                                                                       |
| Resultado do exemplo  | O mesmo, com "Planilha de exemplo, com dados fictícios" no lugar do nome                                                                                                                                                                                                                         |
| Resultado de vários   | "3 arquivos, juntos", "Quem aparece em mais de um arquivo conta uma vez.", "folha-antiga.xls não foi lido e não entra na conta.", "Faltou ler uma parte de vendas-2025.xlsx. O motivo está abaixo, no resultado dele." No arquivo sem achados: "Nenhum dos dados procurados foi encontrado."     |
| Nada encontrado       | "Nenhum CPF, CNPJ, e-mail ou telefone encontrado", "São os quatro dados que a página procura.", e o texto de "O que ela não procura"                                                                                                                                                             |
| Arquivo recusado      | "folha-antiga.xls não foi lido", a frase da recusa, "Escolher outra planilha"                                                                                                                                                                                                                    |
| Todos recusados       | O da tabela acima, "Escolher outras planilhas"                                                                                                                                                                                                                                                   |
| Falha                 | "A análise não terminou", "O navegador parou a leitura de clientes-2025.xlsx antes do fim. O que já tinha sido lido não é mostrado, porque estaria incompleto.", "Feche outras abas e tente de novo. Numa planilha muito grande, use o computador.", "Tentar de novo", "Escolher outra planilha" |
| Resumo copiado        | "Resumo copiado" ou, se o navegador recusa, "O navegador não deixou copiar. Selecione o texto e copie:"                                                                                                                                                                                          |
| Navegador sem suporte | "A página não funciona neste navegador", "A planilha é analisada aqui mesmo, no seu aparelho, e para isso a página precisa do JavaScript ligado e de um navegador recente.", "Funciona no Chrome 123, Firefox 120 e Safari 17.5, ou mais novos."                                                 |
| Página de erro        | "Página não encontrada", "O endereço pode ter mudado ou ter sido digitado com um erro.", "Ir para a análise de planilhas"                                                                                                                                                                        |

### O começo (RF-01, RF-02)

- **Cartão:** "Solte a planilha aqui", no celular "Escolha a planilha"; "Escolher planilhas"; "Planilha do Excel (XLSX ou XLSM) ou arquivo CSV, TSV ou TXT. Pode escolher várias."; "Sem planilha à mão? Teste com dados fictícios."; "Ver com uma planilha de exemplo".
- **Como funciona:** "1. Escolha a planilha": "Arraste o arquivo para a página ou use o botão." "2. O navegador lê o arquivo": "Tudo acontece no seu aparelho, inclusive a leitura de abas e colunas ocultas." "3. Veja o resultado": "Você recebe o total de pessoas, as colunas com dados e um resumo para copiar, sem os valores das células."
- **Quando usar:** "Antes de enviar uma planilha a um colega ou fornecedor." "Antes de publicar ou guardar uma planilha." "Depois de um envio errado, para saber quantas pessoas estavam nele." A [spec 006](../006-comunicacao-de-incidente/design.md) acrescentou à última o que responder no formulário da ANPD.
- **Veja um resultado:** "Cada CPF diferente conta como uma pessoa, mesmo que se repita. Sem CPF, a conta usa os e-mails; sem e-mails, os telefones." "Este é um trecho do resultado da planilha de exemplo, com dados fictícios."
- **O que a página procura:** CPF, "Completo, com parte escondida ou sem os zeros do começo."; CNPJ, "Também o novo, com letras. Identifica empresas e não entra na conta de pessoas."; E-mail, "Numa coluna própria ou no meio de um texto."; Telefone, "Fixo ou celular, com o DDD."
- **O que ela não procura:** "Nome, endereço, data de nascimento, RG, cartão, dado de saúde e outros não são procurados. Uma planilha sem achados ainda pode ter dado pessoal."
- **Confira você mesmo que nada é enviado:** "Com esta página aberta, desligue o Wi-Fi e os dados móveis." "Analise a planilha. Funciona do mesmo jeito, porque a leitura não usa a internet." "Se você programa, leia o código, que é aberto."
- **Para quem usa o terminal:** "O Rastrodado também é um comando, com a mesma análise desta página. Ele lê as planilhas no seu computador e não as envia a ninguém." "Precisa do Node 24 ou mais novo. Só baixar o comando usa a internet; a análise, não." "Guia da linha de comando". "Uma pasta inteira": "Analisa as planilhas dela e das subpastas. Quem se repete em outra planilha é contado uma vez só." "O histórico do Git": "Acha os dados também na planilha que foi apagada, mas continua nos commits." "Um script ou um hook": "O código de saída diz se há esses dados e, num hook, barra o commit da planilha. Em JSON, o resultado serve a outro programa." Os comandos são `npx rastrodado planilhas/`, `npx rastrodado --historico .` e `npx rastrodado planilhas/ --json`.
- **Cabeçalho e rodapé:** "Código-fonte"; "Rastrodado, software de código aberto" e "Licença Apache 2.0".
- **Link compartilhado:** o título da aba e "Veja em quais colunas estão e de quantas pessoas são. Grátis, sem cadastro e sem enviar o arquivo."

## Interfaces

### CSP

Vai num `<meta>` logo depois do `charset`, igual nas duas páginas:

```text
default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self';
manifest-src 'self'; worker-src 'self' blob:; connect-src 'none'; form-action 'none'; base-uri 'none'
```

O `blob:` só vale para criar o worker. O `'self'` ao lado é preciso: sem ele, os três navegadores recusam os módulos que o worker importa.

### Funções

| Interface                                         | Contrato                                                                                       |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `criarLeitura()`                                  | `analisar(arquivos, ouvinte)` e `cancelar()`; o ouvinte recebe `item`, `fim` ou `falha`        |
| `fraseDaRecusa(motivo)`                           | o que houve e o que fazer                                                                      |
| `fraseDoAviso(aviso, tabela)`                     | a frase, em pedaços, e se falta uma parte da planilha                                          |
| `escreverResumo(nomes, itens, conjunto, exemplo)` | o texto inteiro do resumo, sem tocar na tela                                                   |
| `montarExemplo()`                                 | um `File` com a planilha de exemplo                                                            |
| `pnpm servir`                                     | serve `public/` em `http://127.0.0.1:8000`, com a página de erro nos endereços que não existem |

## ADRs

### ADR-1 — O worker nasce de um `blob:` para seguir a CSP da página

**Decisão.** O worker é criado a partir de um texto fixo de uma linha, que importa o `trabalhador.js`. O lint proíbe `Worker` e `SharedWorker` em `public/**`, menos no `leitura.js`.
**Alternativas.** (a) `new Worker("trabalhador.js")`; (b) contar só com o lint; (c) contar com um cabeçalho HTTP na resposta do arquivo.
**Porquê.** Um worker carregado por endereço segue a CSP da resposta dele, e não a do `<meta>` da página. Medido em 2026-12-24, com uma tentativa de envio feita de dentro do worker e a CSP acima na página:

| Navegador    | Worker por endereço | Worker por `blob:` |
| ------------ | ------------------- | ------------------ |
| Chromium 160 | o envio saiu        | barrado            |
| Firefox 162  | o envio saiu        | barrado            |
| WebKit 27.2  | o envio saiu        | barrado            |

Sem a CSP, os dois enviam nos três: o teste enxerga a saída. A alternativa (c) depende de quem hospeda, e uma cópia da página noutro servidor perderia a proibição.
**Trade-off.** A CSP aceita `blob:` em `worker-src`. Um worker assim segue a mesma CSP e não abre uma saída.

### ADR-2 — Cancelar interrompe a leitura, com um worker de reserva

**Decisão.** O cancelamento faz a leitura do arquivo falhar. A cada 50 ms, a leitura cede a vez, para o worker ouvir as mensagens. O encerramento fica para quando ela não para em 1 segundo, e um segundo worker, carregado ao abrir a página, assume.
**Alternativas.** (a) Encerrar sempre o worker e criar outro; (b) um sinal de cancelamento dentro do motor.
**Porquê.** Criar um worker depois de a página abrir pede os módulos de novo, o que o RNF-01 proíbe e que sem internet pode falhar (RF-02). Em (b), o motor ganharia uma interface que só a página usa. Medido com um CSV de 20 MB e um XLSX de 150 mil linhas, cancelados no meio: sem ceder a vez, o Chromium levou até 0,64 s para parar; cedendo, até 0,24 s, e o WebKit, até 0,08 s. O Firefox parou em até 0,03 s mesmo sem isso. No Chromium, a análise inteira levou o mesmo tempo com e sem a pausa.
**Trade-off.** Os módulos são carregados duas vezes ao abrir. Quem esgotar os dois workers precisa recarregar a página.

### ADR-3 — O começo é HTML; o resto é montado pelo código

**Decisão.** Uma página só, sem endereço para cada tela. O começo fica no HTML e é escondido durante a análise.
**Alternativas.** (a) Tudo montado pelo código; (b) uma página por tela.
**Porquê.** O texto que explica a página aparece antes dos scripts e existe para quem procura por ela. Em (b), o resultado teria de passar de uma página à outra, pelo armazenamento ou pelo endereço, e os dois são proibidos.
**Trade-off.** Recarregar a página perde o resultado, e o botão de voltar do navegador sai dela.

### ADR-4 — As frases moram num módulo sem tela

**Decisão.** O `frases.js` e o `resumo.js` recebem dados e devolvem texto. Uma tabela por código, tipada pelos códigos do motor.
**Alternativas.** Escrever cada frase dentro da tela que a mostra.
**Porquê.** A mesma frase vale na tela e no resumo, e todo código se testa no Node, em milissegundos. Um código novo no motor sem frase reprova no `tsc`.
**Trade-off.** Quem muda uma tela às vezes abre dois arquivos.

### ADR-5 — O exemplo é montado na memória

**Decisão.** O `exemplo.js` monta um XLSX sem compactação, com os verificadores dos CPFs e CNPJs calculados na hora.
**Alternativas.** (a) Um arquivo de exemplo em `public/`; (b) um resultado pronto; (c) um CSV.
**Porquê.** Em (a), buscar o arquivo pede rede, que o lint e a CSP proíbem, e a guarda da fundação recusa documentos válidos no repositório. A alternativa (b) foi recusada nos requisitos (decisão 8). Em (c), o exemplo não mostraria abas, partes ocultas nem comentários.
**Trade-off.** A página ganha um gravador de XLSX mínimo. Ele só serve ao exemplo e não aceita dado de fora.

### ADR-6 — Nenhum link e nenhuma navegação saem do código

**Decisão.** Para o RNF-02, o lint recusa, em `public/**`, `location`, `history`, `navigation`, `open` e `document.location`, também pelo objeto global, além de `click()` e `submit()`. O `elementos.js` não cria link. A marca, no cabeçalho, volta ao começo sem recarregar.
**Alternativas.** Confiar na CSP.
**Porquê.** Nenhuma diretiva da CSP impede a página de ir a outro endereço, e um endereço pode levar um dado.
**Trade-off.** O lint vê o uso direto, não o disfarçado. O teste nos navegadores confere que a página não saiu do lugar nem pediu nada.

### ADR-7 — Oat para as peças básicas e `light-dark()` para os temas

**Decisão.** O CSS parte de um recorte do Oat 1.1.0, copiado sem alteração para o repositório, com a licença MIT. O `site.css` dá as cores com `light-dark()`.
**Alternativas.** (a) Todo o CSS à mão; (b) uma biblioteca com build.
**Porquê.** Botões, tabelas, foco e alto contraste já vêm resolvidos em 4 KB compactados, sem JavaScript. O `light-dark()` guarda as duas cores na mesma linha, e um tema não fica para trás quando o outro muda.
**Trade-off.** Os navegadores mínimos sobem para os do RNF-08. A seta do Oat é um `data:`, que a CSP recusa, e o `site.css` a troca por um arquivo.

### ADR-8 — O campo de arquivos aceita qualquer tipo

**Decisão.** Sem o atributo `accept`.
**Alternativas.** Mostrar só as extensões lidas.
**Porquê.** Com o filtro, quem tem um XLS antigo não o encontra na janela e não descobre o motivo. Sem ele, escolhe o arquivo e lê o que fazer (RF-14).
**Trade-off.** A janela mostra também arquivos que a página não lê.

### ADR-9 — Um servidor local próprio, de poucas linhas

**Decisão.** `scripts/servir.mjs`, só com o que o Node traz, preso a `127.0.0.1`. Os testes nos navegadores usam o mesmo.
**Alternativas.** (a) Uma dependência de desenvolvimento; (b) abrir o `index.html` pelo disco.
**Porquê.** Os navegadores não carregam módulos de um arquivo aberto pelo disco. A dependência traria dezenas de pacotes para servir uma pasta.
**Trade-off.** É mais um arquivo a manter, e ele não serve para publicar a página.

### ADR-10 — O link compartilhado usa caminhos da própria página

**Substituído** pelo ADR-4 da [spec 005](../005-hospedagem/design.md): a página passou a ter um endereço público.

**Decisão.** O `og:image` aponta para `/img/social.png`, sem domínio, e não há `og:url`.
**Alternativas.** Escrever um endereço completo.
**Porquê.** A página não tem endereço público, e um endereço que não responde seria pior do que nenhum.
**Trade-off.** Vários serviços só mostram a imagem com o endereço completo. Até a página ter um, a prévia pode sair sem ela.

### ADR-11 — O `axe-core` confere a acessibilidade

**Decisão.** Entra em `devDependencies` e roda em cada tela, nos dois temas.
**Alternativas.** Conferir só à mão.
**Porquê.** Contraste, rótulos e papéis errados aparecem a cada mudança, sem depender de alguém lembrar.
**Trade-off.** Ele acha só uma parte dos problemas. O teclado e o leitor de tela continuam a ser conferidos à mão.

## Impacto no código existente

- **O motor não muda.**
- **`eslint.config.mjs`:** ganha as proibições do ADR-1 e do ADR-6. As globais entram na lista do site, que o bloco do motor repete.
- **`package.json`:** `axe-core` em `devDependencies` e o script `servir`. `dependencies` continua sem existir (RNF-09).
- **`.prettierignore`:** o `oat.css`, que fica como veio.
- **`ci.yml`:** o job `navegadores` já roda tudo o que está em `test/navegadores/`. No fim da spec, se estiver estável, ele passa a ser exigido na `main`, porque é o único que prova que nada sai da página.
- **Os dois README (RF-20):** ganham a seção de uso, a demonstração com dados fictícios, o ícone no título e o texto sobre o que as guardas não veem, que hoje cita a navegação. A lista de seções do `test/readmes.test.js` muda junto.

## Riscos

| Risco                                                                                               | Mitigação                                                                                                |
| --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Um navegador deixar de aplicar a CSP ao worker de `blob:`                                           | o teste tenta um envio de dentro do worker nos três navegadores e espera a recusa                        |
| A página somar memória ao motor e passar de 1 GB com 1 milhão de linhas (só ele já chegou a 933 MB) | medir na primeira etapa que liga a página ao motor, antes das outras telas; se passar, o ADR-2 é revisto |
| O navegador encerrar a aba inteira por falta de memória, e nenhuma tela poder dizer isso            | os limites do motor já param antes; a medida do RNF-04 confere a planilha grande                         |
| Um pedaço grande de XLSX atrasar o cancelamento além de 1 segundo                                   | a tela volta ao começo na hora, e o worker de reserva assume                                             |
| O texto do trecho inicial e o resultado do exemplo se desencontrarem                                | um teste compara os dois                                                                                 |
| O job `navegadores` ser instável e travar o merge depois de exigido                                 | só passa a ser exigido depois de ficar estável nos PRs desta spec                                        |

## Estratégia de testes

### Pontos de encaixe

| Onde o teste observa                                  | O que pega                                                                                   | O que deixa passar                                      |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| `frases.js`, `resumo.js` e `montarExemplo()`, no Node | código sem frase, plural errado, valor ou nome no resumo, exemplo diferente do trecho        | se o texto chega à tela                                 |
| A página inteira, nos três navegadores                | envio, cancelamento, cópia, teclado, foco, telas e acessibilidade                            | as versões mínimas do RNF-08 e a leitura por uma pessoa |
| `eslint.config.mjs`, `index.html` e `404.html`        | uma proibição afrouxada, um recurso de outra origem, um ícone que falta ou tem outro tamanho | o efeito no navegador, que fica com o ponto anterior    |

Nenhum teste chama as funções que montam as telas nem as mensagens do worker.

### Como os testes são montados

- **Nenhuma requisição (RNF-01):** o teste espera a página ficar pronta, passa a anotar os pedidos e faz uma análise, um cancelamento e outra análise, com a rede ligada e depois desligada. Espera nenhum pedido. Controle positivo: a mesma anotação vê os pedidos da abertura.
- **A CSP no worker (ADR-1):** dentro do worker da página, uma tentativa de envio a um segundo servidor local, que anota o que recebe. Controle positivo: numa página de teste sem a CSP, ela chega.
- **Cancelamento e falha:** o arquivo grande é montado na memória do teste. A falha é provocada encerrando o worker, e a leitura que não para, com um arquivo que nunca entrega o pedaço seguinte.
- **Cópia:** o teste cola o texto num campo e o compara, porque só o Chromium deixa ler a área de transferência. No WebKit, compara o texto que o navegador aceitou (nota da Etapa 6). A recusa é simulada.
- **Nenhum valor na tela (RF-18):** valores plantados na célula, no cabeçalho, na aba e no nome do arquivo são procurados no texto da página, nos atributos, no título, no endereço e no resumo. A mesma busca os acha no que o leitor entrega.
- **Texto hostil:** nomes com marcação, com 5 mil caracteres e com inversão de texto, conferidos também pela largura da página.
- **Guardas:** cada forma proibida pelo lint tem um caso recusado e um parecido aceito. O teste dos ícones lê o tamanho de cada imagem no próprio arquivo.
- **Sabotagem:** cada teste é visto falhando uma vez, com a linha que ele guarda alterada.

### Conferência à mão

As medidas do RNF-03 ao RNF-05 no Chrome, o teclado, um leitor de tela, o alto contraste, a internet desligada e a comparação de cada tela com o desenho de referência, a 390 e 1280 px, nos dois temas. As notas de implementação registram os resultados.

## Desvios

1. **Sem o `<noscript>`, uma regra só decide entre o começo e a mensagem (RF-16).** O texto aprovado previa duas trocas: um `<noscript>` com o JavaScript desligado e o `conferir-navegador.js` num navegador antigo. O HTML traz os dois blocos, e o `site.css` mostra a mensagem enquanto o `<html>` não tem a classe `serve`, que o script põe quando o navegador tem tudo. A mesma regra atende os dois casos, e também o script que não carregou. O que a pessoa vê é o que foi aprovado.
2. **O worker de módulo não é conferido à parte (RF-16).** Não há como saber se o navegador o aceita sem criar um worker, e a página não cria um só para isso. O `light-dark()` é mais novo do que ele nos três navegadores: quem tem um tem o outro.
3. **O botão da página de erro mantém a cor do texto com o mouse em cima (RNF-06).** No desenho de referência, a regra que faz o link herdar a cor alcançava também o botão, que ficava com texto branco sobre lavanda, com contraste de 1,4:1. O `site.css` deixa o botão fora dela, e o contraste é de 8,9:1 no tema claro e de 8,6:1 no escuro.
4. **O `fraseDoAviso` recebe a tabela, e não só se ela é de um CSV (RF-15).** A frase do que faltou ler cita a aba pelo nome ou, se ele foi omitido, pela posição. Num aviso do arquivo, que não é de uma tabela, recebe `null`.
5. **As frases concordam com o que citam (RNF-10).** O desenho de referência só tinha o plural e o masculino em casos que nenhuma tela dele mostra: "1 pessoa, contada pelos CPFs diferentes", "Outra linha tem dado pessoal" e "imagens, que não são lidas". O número de uma linha não leva o ponto do milhar, como no Excel. No celular, "1 encontrado".
6. **A seta das listas é recortada no CSS, sem arquivo (RNF-01, ADR-7).** Como arquivo, o navegador só a pedia quando a primeira lista aparecia, com a planilha já lida: era um pedido depois de a página abrir, e sem internet ela faltaria. O contorno é o mesmo do desenho de referência; a maior diferença num ponto da tela é de 7 em 255.
7. **O `leitura.js` pode usar o `Worker`, e não o `SharedWorker` (ADR-1).** Ele não precisa do segundo. O lint também recusa o `requestSubmit()`, que é outra forma do `submit()`.
8. **Só o nome com 20 caracteres ou mais sem espaço se parte em qualquer ponto (RF-18).** Com todos assim, a tabela contava com a quebra e encolhia a coluna dos nomes entre 720 e 1279 px, diferente do desenho de referência.
9. **A aba de nome omitido tem título, com a posição, como "Aba 2", e o motivo da omissão (RF-09).** No desenho de referência, ela ficava sem nenhum. O motivo é a mesma frase da coluna: "O nome contém um dos dados procurados."
10. **A mensagem `cancelar` não leva `vez` (RF-06).** A página só pede outra análise depois de a cancelada parar: a mensagem é sempre sobre a que está em curso.
11. **O prazo de 1 segundo só começa com o worker já carregado (ADR-2).** Numa conexão lenta, quem cancela antes disso faria a página encerrar um worker que ainda nem ouviu o pedido e, na segunda vez, ficar sem nenhum.
12. **O título que recebe o foco não ganha contorno (RNF-06).** Ele o recebe só para o leitor de tela o ler, não há o que acionar nele, e o Tab passa direto por ele. Os botões e os links mantêm o contorno.
13. **A região `role="status"` é uma só, invisível, e já está no HTML (RNF-06).** No desenho de referência, ela era o texto da espera e nascia junto com ele, e uma região assim nem sempre é lida. As frases dela são "Lendo clientes-2025.xlsx", "Análise terminada", "Análise interrompida", na falha, e "Análise cancelada".
14. **Nada encontrado em mais de uma aba mantém o quadro de cada uma (RF-09, RF-11).** O desenho de referência só mostra um arquivo com uma aba, e ali a lista das colunas fica solta, sem quadro nem título. Com várias, ou com uma oculta, o título do quadro diz de qual aba é cada lista.
15. **O dado fora da tabela diz quando há mais linhas do que as citadas (RF-09).** Fora da tabela pode haver até 29 linhas, contando a do cabeçalho. O desenho de referência mostrava as 10 primeiras sem dizer que havia outras; a frase agora termina em "entre outras", como a da aspa sem par. "Revise essa linha" só aparece quando tudo está na mesma linha, e não há orientação se nenhuma linha foi citada.
16. **Vários arquivos em que nada foi achado têm a mesma resposta de um só (RF-12, RF-13).** O desenho de referência só mostra vários com um total. Sem achados, a faixa traz "Nenhum CPF, CNPJ, e-mail ou telefone encontrado", os quatro dados e o texto de "O que ela não procura". Se um arquivo não foi lido ou faltou uma parte de algum, o título termina em "na parte lida". Sem um total, saem a frase de quem se repete e o "não entra na conta".
17. **Com mais de 10 arquivos recusados, ou lidos em parte, a faixa diz só quantos são (RF-14).** Todos os nomes a encheriam. O nome e o motivo estão na seção de cada um.
18. **O arquivo sem achados que não foi lido inteiro diz "na parte lida" também entre outros (RF-12).** O texto aprovado, "Nenhum dos dados procurados foi encontrado.", valeria para o arquivo inteiro. A caixa do que faltou ler traz "Pode haver dados nela.".
19. **O recado da pasta aparece também fora do começo (RF-04).** O desenho de referência só o mostra no cartão de envio. Com arquivos soltos junto, ele fica na faixa, acima dos botões, da espera ao resultado: a pasta não entrou na conta. Uma pasta solta sozinha com um resultado na tela não o tira dali.
20. **O fim da análise de vários só leva o foco ao total se a página ainda está no alto (RNF-06).** Quem rolou até um resultado já o lê, mesmo com o foco no título. A faixa é trocada sozinha, e as seções dos arquivos ficam como estão, com as listas que a pessoa abriu.
21. **A espera de vários vai até o rodapé enquanto nenhum arquivo foi lido (RF-05).** O desenho de referência só a mostra com o primeiro resultado abaixo. Sem isto, sobraria um vazio entre a faixa e o rodapé.
22. **O `escreverResumo` recebe também o total do conjunto, `(nomes, itens, conjunto, exemplo)` (RF-17).** A tabela de "Funções" previa os itens numa lista só. A página já guarda os dois separados, e as telas os recebem assim.
23. **O resumo usa as frases da tela também onde o desenho de referência era mais curto (RF-17).** Ele traz o aviso do cabeçalho incerto, que explica os nomes omitidos, e "na parte lida", no arquivo sem achados que não foi lido inteiro. A aba de nome omitido aparece pela posição.
24. **O nome com um caractere invisível no meio de um dado também é omitido (RF-18).** O motor procurava o dado no nome como ele veio, e a página tira depois os caracteres de controle e de inversão: um CPF dividido por um deles aparecia inteiro. O `nomes.js` do motor passou a procurar também no nome sem esses caracteres, nem os outros que não se veem, como o espaço sem largura. Vale para o arquivo, a aba e a coluna, na tela e no resumo.
25. **O resumo diz também o total de cada arquivo e o que está oculto (RF-17).** O texto do desenho de referência só tinha o total do conjunto, e não marcava a aba nem a coluna oculta, que é o que mais passa despercebido a quem envia a planilha. Com vários arquivos, cada um traz a sua conta, e a frase "Quem aparece em mais de um arquivo conta uma vez." explica por que elas não somam o total.
26. **A tabela com mais de 200 linhas é uma grade (RNF-05).** Só com os blocos, o navegador refazia a conta da tabela inteira a cada um: com 16.384 colunas, a montagem levava 12,7 s, com pausas de até 486 ms. Em grade, com cada bloco num `<tbody>` isolado do resto (`contain: content`), só o novo é medido. A partir de 1280 px, as colunas têm a mesma largura da tabela curta. Entre 720 e 1279 px, a curta ajusta a largura ao conteúdo, e a longa mantém as proporções das telas maiores: ajustadas, as colunas mudariam de lugar a cada bloco. O desenho de referência não tem nenhuma tabela desse tamanho.
27. **As linhas fora da vista não usam o `content-visibility` (RNF-05, RNF-06).** Ele deixaria a montagem mais rápida, mas o Chrome tira essas linhas da árvore de acessibilidade: para o leitor de tela, a tabela acabaria na linha 200.
28. **O contorno do foco nas listas que abrem fica dentro da caixa (RNF-06).** O Oat esconde o que sai da caixa da lista, e o contorno, desenhado por fora, não aparecia, também no desenho de referência. "Ver as linhas", que não tem caixa, deixou de esconder, e o contorno dela fica por fora, como nos botões. Sem o foco, as telas continuam iguais.
29. **Os textos vizinhos têm um sinal entre eles, fora da vista (RNF-06).** Na tela, o que separa a letra da coluna, o nome, o "oculta" e a frase de apoio é o espaço entre as caixas. O leitor de tela os lia colados, como "ColunaC" e "inteira23 tinham perdido os zeros". Agora ele lê "Coluna C, Documento". O espaço é sem quebra, como nos links que abrem em nova aba, porque o navegador descarta um comum na ponta do texto. À vista, nada muda.
30. **O trilho da barra de andamento é pintado uma vez só (RF-05, RNF-06).** A cor dele é transparente, e no Chrome e no Safari ela se somava duas vezes, também no desenho de referência: com nenhum arquivo lido, a barra parecia cheia. Com um arquivo só, o trilho passou a ter a mesma cor.
31. **Abaixo de 360 px, a letra da coluna fica acima do nome na tabela do começo (RNF-08).** Com 320 px, que é também o que sobra de uma tela de 1280 px com zoom de 400%, a tabela passava 30 px do quadro. De 360 px em diante, nada muda.
32. **O título de quando nada foi achado tem as linhas equilibradas (RF-12).** No desenho de referência, "encontrado" ficava sozinho na última linha.
33. **O começo termina com uma seção sobre a linha de comando (RF-01, RNF-10).** O desenho de referência é anterior a ela, que nasceu na [spec 007](../007-linha-de-comando/design.md). A seção usa termos que só quem programa conhece, como "hook" e "JSON": por isso vem por último e diz no título para quem é. Mostra o que só o comando faz, com um comando para cada uso; o resto fica no guia. No computador, os comandos ficam à direita do título; até 899 px, embaixo dele. Os comandos usam a fonte de largura fixa do sistema, no tamanho do texto de apoio: a página não carrega nada a mais.

## Notas de implementação

- **Etapa 1, a fonte dos títulos:** o arquivo da Literata é o variável, de 400 a 700, com 86 KB, embora a página só use o peso 600. O arquivo só com esse peso tem 50 KB, mas as larguras das letras mudam 0,1%, e o título deixa de ser igual ao desenho de referência.
- **Etapa 1, a CSP nos testes:** o Firefox não entrega ao teste, pelo console, o que a CSP recusou. Os testes contam as recusas pelo evento `securitypolicyviolation`.
- **PR 1a, a comparação com o desenho:** o começo e a mensagem de navegador sem suporte não têm nenhuma diferença em 20 comparações, com 390, 720, 900, 1024 e 1280 px, nos dois temas.
- **PR 1b, a comparação com o desenho:** a página de erro não tem nenhuma diferença em 10 comparações, nas mesmas larguras e temas. Os ícones e a imagem social foram comparados ponto a ponto com o desenho e são iguais.
- **PR 1b, a página de erro nos testes:** o Chromium escreve no console, como erro, todo endereço que responde 404. O teste que não aceita nenhum erro abre a página pelo arquivo, `/404.html`, que responde 200; os outros a abrem num endereço que não existe.
- **PR 2a, as frases:** comparadas com as do desenho de referência em 565 comparações, só diferem nos casos do desvio 5.
- **PR 2b, a comparação com o desenho:** a espera de um arquivo e o resultado, com as listas fechadas e abertas, não têm nenhuma diferença em 30 comparações, com 390, 720, 900, 1024 e 1280 px, nos dois temas.
- **PR 2b, as medidas (RNF-03, RNF-04):** da escolha ao resultado na tela, com a planilha sintética de 7 colunas da spec 003, no Chrome 159 e num notebook com 8 GB de memória. O pico é o do processo da aba, com os dois workers. O ADR-2 fica como está.

  | Linhas   | Medidas | Tempo         | Pico de memória | Maior pausa da tela |
  | -------- | ------- | ------------- | --------------- | ------------------- |
  | 100 mil  | 3       | 3,7 s         | 226 a 231 MB    | 20 ms               |
  | 1 milhão | 2       | 28,9 e 31,9 s | 726 e 868 MB    | 20 ms               |

- **PR 2b, a janela de escolha nos testes:** o Playwright não vê a janela que o `showPicker()` abre no WebKit. Ali, o teste confere que o botão o chamou e entrega o arquivo direto ao campo. O código do WebKit abre a mesma janela pelos dois caminhos, também no Safari 17.5.
- **PR 2b, o controle da CSP nos testes:** a página sem a CSP vem de um servidor local. Vinda de uma interceptação, o Chromium barrava o pedido dela à própria máquina, e o controle não provava nada.
- **PR 2b, os testes da análise na página** ficam no `test/navegadores/pagina-analise.navegador.js`, separados dos do começo e da página de erro.
- **Etapa 3, a comparação com o desenho:** a falha, o pedido para recarregar e a espera, que mudou por dentro, não têm nenhuma diferença em 32 comparações. As duas primeiras, com 360, 390, 720, 900, 1024, 1280 e 1440 px, nos dois temas; a espera, com 390 e 1280 px.
- **Etapa 3, a leitura presa nos testes:** quem não acaba é o fluxo do arquivo, trocado dentro do worker. Um entrega uma linha atrás da outra sem nenhuma pausa, e o cancelamento só chega se a leitura ceder a vez; o outro nunca entrega nada, e só o encerramento resolve. O prazo de 1 segundo passa no relógio do teste, sem espera.
- **Etapa 3, os workers no Firefox:** o Playwright não os lista na ordem em que a página os criou. O teste descobre qual trabalha com uma análise antes.
- **PR 4a, a comparação com o desenho:** o arquivo recusado, nada encontrado, só CNPJ e só CPF mascarado, também com as listas abertas, não têm nenhuma diferença em 68 comparações, com 360, 390, 720, 900, 1024, 1280 e 1440 px, nos dois temas. As listas abertas, com 390 e 1280 px.
- **PR 4b, a comparação com o desenho:** nada encontrado com uma parte não lida, o total parcial, muitas linhas citadas e o cabeçalho incerto, também com as listas abertas, não têm nenhuma diferença em 72 comparações, nas mesmas larguras e temas da 4a.
- **PR 4b, a aba cortada nos testes:** quantas linhas saem dela antes da falha pode mudar de um navegador para o outro. O teste repete as mesmas três pessoas na aba inteira, e o total não muda com isso.
- **Etapa 5, a comparação com o desenho:** analisando vários, vários arquivos, o total parcial do conjunto, todos recusados e a pasta solta, também com as listas abertas, não têm nenhuma diferença em 82 comparações, com 360, 390, 720, 900, 1024, 1280 e 1440 px, nos dois temas. As listas abertas, com 390 e 1280 px.
- **Etapa 5, a rolagem quando o total chega:** a faixa do total é mais alta do que a da espera. Quem mantém no lugar o que a pessoa lê é o próprio navegador, com a ancoragem da rolagem. Medido nos três navegadores dos testes: num que não a tenha, a lista desceria uns 100 px no celular. A [spec 006](../006-comunicacao-de-incidente/design.md) passou a compensar também nesses.
- **Etapa 5, a pasta nos testes:** só o mouse de verdade solta uma. O teste entrega um arquivo e faz o navegador responder, no `webkitGetAsEntry`, que ele é uma pasta.
- **PR 6a, a comparação com o desenho:** a cópia recusada, com 360, 390, 720, 900, 1024, 1280 e 1440 px, e a confirmação da cópia, com 390 e 1280 px, não têm nenhuma diferença em 18 comparações, nos dois temas. O texto do resumo é igual ao do desenho de referência em 8 das 10 telas que o oferecem, e as outras duas são as do desvio 23.
- **PR 6a, a cópia nos testes:** o Chromium do Playwright só copia com a permissão dada pelo teste. O WebKit dele, no Windows, aceita a cópia, mas cola o que está na área de transferência do computador: ali, o teste compara o texto que o navegador aceitou, sem colar.
- **PR 6b, a comparação com o desenho:** o resultado do exemplo não tem nenhuma diferença em 18 comparações, com 360, 390, 720, 900, 1024, 1280 e 1440 px, nos dois temas. As listas abertas, com 390 e 1280 px. O que o motor diz da planilha e o texto do resumo também são iguais aos do desenho de referência.
- **PR 7a, as medidas (RNF-03, RNF-04, RNF-05):** repetidas com a página completa, no mesmo notebook e no Chrome 159. A de 100 mil linhas foi medida 3 vezes, a de 1 milhão, uma, e o cancelamento, 2, aos 10 segundos de leitura.

  | O que                               | Resultado       | Pico de memória | Maior pausa da tela |
  | ----------------------------------- | --------------- | --------------- | ------------------- |
  | 100 mil linhas, até o resultado     | 3,1 s           | 233 MB          | 19 ms               |
  | 1 milhão de linhas, até o resultado | 29,7 s          | 777 MB          | 20 ms               |
  | Cancelar no meio de 1 milhão        | começo em 16 ms | 704 MB          | 20 ms               |

- **PR 7a, 16.384 colunas (RNF-05):** da tela do resultado até a última linha entrar, no Chrome 159, a 1280 px. A pausa é o maior tempo entre dois quadros. Em blocos, são 3 medidas; antes, uma.

  | O que                              | Antes: tudo de uma vez | Agora: em blocos                      |
  | ---------------------------------- | ---------------------- | ------------------------------------- |
  | Todas com achado                   | uma pausa de 2,1 s     | 2,2 a 2,5 s, com pausas de até 112 ms |
  | Nenhuma com achado, a lista aberta | uma pausa de 0,7 s     | 4 a 4,3 s, com pausas de até 130 ms   |

- **PR 7a, a comparação com o desenho:** todas as telas, com 390 e 1280 px, nos dois temas, também com as listas abertas, não têm nenhuma diferença em 140 comparações. Ela achou um defeito que vinha da Etapa 3: sem JavaScript ou num navegador sem suporte, o link "Recarregar a página", que é da tela da falha, aparecia acima da mensagem. A regra do Oat para botões vencia o `hidden`; agora o `site.css` o garante, e um teste o confere.
- **PR 7a, os testes:** os blocos são contados quadro a quadro, e não pelo relógio, que falharia num computador lento. Um teste que olha as colunas sem achado abre a lista antes: fechada, ela está vazia. Todos ficam no `pagina-analise.navegador.js`.
- **PR 7b, o teclado, o alto contraste e a internet desligada:** o fluxo, menos a tela da falha, foi feito no Chromium só com o Tab, o Enter e o Espaço, com a internet desligada depois de a página abrir: a escolha, o cancelamento, o resultado, as listas, a cópia recusada, a recusa, vários arquivos e o exemplo. Nenhum pedido saiu. Em alto contraste, claro e escuro, essas telas e a página de erro continuam legíveis. A captura de página inteira do Playwright perde o alto contraste: a janela alta o mantém. O percurso achou o defeito do desvio 28, que o estilo calculado do contorno não mostrava: só a imagem mostrou.
- **PR 7b, o leitor de tela:** com o NVDA 2026.3.2 e o Chrome, foram ouvidos o começo, a espera, o cancelamento, o fim, a tabela, as listas que abrem, a cópia feita e a recusada, e vários arquivos com um recusado. Ele achou o defeito do desvio 29. Os nomes que o Chrome calcula já vinham separados: só a fala mostrou os textos colados.
- **Desvios 30 a 32, a medida e a comparação:** o contraste entre a parte cheia da barra e o trilho, na cor que a tela mostra, foi de 2,61 para 4,41 no tema claro e de 2,92 para 5,34 no escuro, com vários arquivos; com um só, de 2,15 e 2,35 para os mesmos valores. O desenho de referência mudou junto: a espera, o resultado sem achados e a recusa não têm nenhuma diferença em 32 comparações, a 390 e 1280 px, nos dois temas. No começo, também a 320 px, a única é a frase acrescentada pela spec 006.
- **Etapa 8, a conferência de aderência:** o que prova cada requisito. Os testes ficam em `test/pagina/`, em `test/navegadores/` e na raiz de `test/`.

  | Requisito      | Onde está a prova                                                                                                                                                                          |
  | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
  | RF-01          | `pagina.navegador.js`: o começo. O trecho de resultado: `exemplo.test.js`.                                                                                                                 |
  | RF-02          | `pagina-analise.navegador.js`: nenhum pedido depois de abrir e o cancelamento com e sem internet. À mão, o fluxo inteiro com a internet desligada.                                         |
  | RF-03          | `exemplo.test.js` e, na tela e no resumo, `pagina-analise.navegador.js`.                                                                                                                   |
  | RF-04          | `pagina-analise.navegador.js`: o botão, o arquivo solto em qualquer ponto e a pasta.                                                                                                       |
  | RF-05          | `pagina-analise.navegador.js`: a espera e o primeiro resultado antes do fim. As frases: `frases.test.js`.                                                                                  |
  | RF-06          | `pagina-analise.navegador.js`: os três casos de cancelamento.                                                                                                                              |
  | RF-07          | `pagina-analise.navegador.js`: a mesma planilha duas vezes e outra solta sobre o resultado.                                                                                                |
  | RF-08          | `frases.test.js`: o total, a base, as linhas fora e a falta de base. Na tela, `pagina-analise.navegador.js`.                                                                               |
  | RF-09, RF-10   | `frases.test.js`: onde está e o que fazer. Na tela, `pagina-analise.navegador.js`: as linhas citadas, o nome omitido, a parte oculta e os zeros.                                           |
  | RF-11          | `pagina-analise.navegador.js`: a lista recolhida, que só é montada ao abrir, e as coincidências.                                                                                           |
  | RF-12          | `pagina-analise.navegador.js`: nada encontrado, inteiro e em parte, sem nenhuma palavra que chame a planilha de segura.                                                                    |
  | RF-13          | `pagina-analise.navegador.js`: a soma, o que ficou fora dela e todos recusados.                                                                                                            |
  | RF-14, RF-15   | `frases.test.js`: cada motivo e cada aviso do motor. O `tsc` reprova um código sem frase.                                                                                                  |
  | RF-16          | `pagina-analise.navegador.js`: a falha e os dois workers perdidos. `pagina.navegador.js`: sem JavaScript e sem um recurso.                                                                 |
  | RF-17          | `resumo.test.js` e, na página, `pagina-analise.navegador.js`: a cópia, a recusa e o texto para copiar à mão.                                                                               |
  | RF-18          | `resumo.test.js`, `nomes.test.js` e `pagina-analise.navegador.js`: os valores plantados e os nomes hostis.                                                                                 |
  | RF-19          | `html.test.js`: os ícones, o manifesto e os dados do link.                                                                                                                                 |
  | RF-20          | `readmes.test.js`: as seções dos dois README.                                                                                                                                              |
  | RF-21          | `pagina.navegador.js`: a página de erro, com e sem JavaScript. `servir.test.js`: a resposta do servidor local.                                                                             |
  | RNF-01         | `html.test.js`: a CSP, diretiva por diretiva. `pagina-analise.navegador.js`: nenhum pedido, e o envio de dentro do worker barrado. `guardas-lint.test.js`: rede e armazenamento.           |
  | RNF-02         | `guardas-lint.test.js`: cada forma de navegação. `html.test.js`: os links fixos.                                                                                                           |
  | RNF-03, RNF-04 | As medidas dos PRs 2b e 7a, acima.                                                                                                                                                         |
  | RNF-05         | A medida do cancelamento e a das 16.384 colunas, do PR 7a. `pagina-analise.navegador.js`: um bloco por quadro.                                                                             |
  | RNF-06         | O `axe-core` em cada tela, o foco e os anúncios nos dois `pagina*.navegador.js`. À mão, o teclado, o alto contraste e o leitor de tela, no PR 7b.                                          |
  | RNF-07         | O `axe-core` e a comparação com o desenho, nos dois temas.                                                                                                                                 |
  | RNF-08         | `pagina.navegador.js` e `pagina-analise.navegador.js`: Chromium, Firefox e WebKit, de 360 a 1440 px, sem rolagem para o lado. Um navegador sem um dos recursos recebe a mensagem do RF-16. |
  | RNF-09         | `html.test.js`: o `package.json` sem `dependencies` e nenhum recurso de fora.                                                                                                              |
  | RNF-10         | `frases.test.js`: nenhum código interno numa frase.                                                                                                                                        |
  | RNF-11         | As comparações com o desenho de cada etapa e a do PR 7a, com todas as telas.                                                                                                               |
  | RNF-12         | `dados-pessoais.test.js` e `exemplo.test.js`. A demonstração do README é a planilha de exemplo.                                                                                            |
