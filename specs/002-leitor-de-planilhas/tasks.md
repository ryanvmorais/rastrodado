---
feature: Leitor de planilhas, de CSV e XLSX para tabelas, com aviso de tudo o que não foi lido
status: concluído
date: 2026-12-22
related:
  - 002-leitor-de-planilhas/requirements.md
  - 002-leitor-de-planilhas/design.md
origin: concepção
---

# 002 — Leitor de planilhas — Tasks

"Portão", nas etapas abaixo, é `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test`, com o resultado anotado ao executar.

Os caminhos sem pasta são de `public/js/motor/planilha/`. Toda tarefa de teste só fecha com cada teste visto falhando uma vez, com a linha que ele guarda sabotada, e o PR diz o que foi sabotado.

## Etapa 1 — Um CSV de ponta a ponta

Bloqueada por: nenhuma.
PR: 1 de 1 (#4).

Entrega: `lerPlanilha` lê um CSV em UTF-8 e devolve os eventos. Até a Etapa 2, toda tabela sai com o cabeçalho `"ausente"`.

- [x] `tsconfig.json`: `lib` e `target` em ES2022. — RNF-03, ADR-12
- [x] `limites.js`: os valores da tabela "Limites" do design, com o motivo de cada um; `avisos.js`: os códigos de aviso e de recusa e a contagem deles. — RF-17, RNF-05, ADR-9
- [x] `ler-planilha.js`: o gerador de eventos, a fronteira de erro com `falha-interna` e `leitura-interrompida`, o cancelamento e o segundo argumento que reduz os limites nos testes; recusa `vazio`. — RF-02, RF-17, ADR-3
- [x] `csv/separador.js`: os quatro separadores, a linha `sep=` e a tabela de uma coluna. — RF-07, ADR-1
- [x] `csv/linhas.js`: células entre aspas com separador, quebra de linha e aspas duplicadas; o número da linha no arquivo. — RF-03, RF-08
- [x] `tabela.js`: lotes, linhas em branco, linhas tortas, colunas além do cabeçalho e o `fim-da-tabela`. — RF-03, RF-09, ADR-4, ADR-5
- [x] `test/ajudas/juntar-eventos.js` e `test/planilha/csv.test.js`: os cenários acima, também com um `Blob` que entrega um byte por vez; quem para no meio libera a leitura; nenhum aviso repete o texto plantado. — RF-02, RF-03, RF-07, RF-08, RF-09, RF-17
- [x] `CLAUDE.md` e os dois README: a frase sobre o que existe no repositório passa a citar a leitura de CSV. — RNF-03
- [x] Portão. — 2026-12-22: 358 passaram, nenhum pulado; Prettier, ESLint e `tsc` limpos.

## Etapa 2 — Cabeçalho

Bloqueada por: Etapa 1.
PR: 1 de 1 (#5).

Entrega: cada coluna sai com o nome, e a dúvida é declarada.

- [x] `cabecalho.js`: a linha candidata, os padrões de dado e as três respostas; `tabela.js` guarda a amostra e devolve as linhas anteriores. — RF-04, RF-05, ADR-6
- [x] `test/planilha/cabecalho.test.js`: cabeçalho na primeira linha, título e data antes dele, nomes vazios e repetidos, primeira linha com cada tipo de dado, lista só de nomes, tabela de uma linha e tabela menor que a amostra. — RF-04, RF-05
- [x] Portão. — 2026-12-22: 424 passaram, nenhum pulado; Prettier, ESLint e `tsc` limpos.

## Etapa 3 — CSV como ele vem

Bloqueada por: Etapa 2.
PR: 2 (3a: codificação e recusa de texto que não é planilha, #6; 3b: aspa perdida, #7).

Entrega: o CSV exportado por sistemas antigos ou com aspas quebradas é lido sem perda silenciosa.

- [x] `csv/codificacao.js`: BOM, UTF-16 sem BOM, UTF-8 conferido por inteiro e Windows-1252; o aviso `caracteres-ilegiveis`. — RF-06, ADR-8
- [x] `formato.js`: recusa `html` e `tipo-desconhecido` para PDF, RTF, XML e bytes que um texto não tem. — RF-01, RF-02
- [x] `test/planilha/codificacao.test.js` e `test/planilha/formato.test.js`: cada codificação, o acento só na última linha, cada recusa e o CSV que quase parece HTML e é aceito. — RF-01, RF-02, RF-06
- [x] `csv/linhas.js`: a volta à linha de abertura, no fim do arquivo, no limite da célula e na aspa fora de lugar, com o limite de releitura e os avisos `aspa-sem-par` e `aspas-ignoradas`. — RF-08, ADR-7
- [x] `test/planilha/aspas.test.js`: aspa que nunca fecha, que encontra outra adiante, aspas soltas na mesma linha, arquivo só de aspas e a célula de várias linhas que não gera aviso. — RF-08, ADR-7
- [x] Ensaio com CSVs de portais de dados abertos, fora do repositório, para ajustar separador, cabeçalho e aspas; esses arquivos não entram no aceite da Etapa 11. — RF-04, RF-07, RF-08, RNF-06
- [x] Portão, em cada PR. — 3a, 2026-12-22: 515 passaram; 3b, 2026-12-22: 549 passaram; nenhum pulado; Prettier, ESLint e `tsc` limpos nos dois.

## Etapa 4 — Recusa explicada dos binários

Bloqueada por: Etapa 1.
PR: 1 de 1 (#8).

Entrega: XLS antigo, XLSB, ODS e arquivo com senha são recusados, cada um com o seu motivo. Até a Etapa 5, o XLSX sai como `tipo-desconhecido`.

- [x] `xlsx/zip.js`: o diretório central, com ZIP64, partes cifradas e o limite de 16 MB. — RF-02, RF-16
- [x] `formato.js`: ZIP que é XLSB, ODS, documento de outro tipo ou ilegível; contêiner OLE com senha, com XLS ou com outra coisa. — RF-01, RF-02
- [x] `test/ajudas/montar-xlsx.js`: monta o ZIP com qualquer parte trocada; `test/planilha/formato.test.js`: cada recusa, com a extensão certa e com a errada, e arquivos cortados em vários pontos. — RF-01, RF-02, RF-17, RNF-06
- [x] Portão. — 2026-12-23: 612 passaram, nenhum pulado; Prettier, ESLint e `tsc` limpos.

## Etapa 5 — O primeiro XLSX

Bloqueada por: Etapa 2, Etapa 4.
PR: 1 de 1 (#9).

Entrega: um XLSX com números e textos escritos na célula vira as mesmas tabelas do CSV, com todas as abas. Até a Etapa 6, a célula que aponta para a lista de textos do arquivo sai no aviso `texto-ausente`.

- [x] `xlsx/zip.js`: a descompactação de cada parte, com o limite de 2 GB sobre os bytes que saem, o tamanho e o CRC-32 conferidos. — RF-16, ADR-2, ADR-10
- [x] `xlsx/xml.js`: o leitor aos poucos, com os dois tipos de aspas, prefixos, CDATA, comentários e referências numéricas, e a recusa do `DOCTYPE`. — RF-14, RF-17
- [x] `xlsx/pasta.js`: as abas pelas relações, na ordem do arquivo; `xlsx/folha.js`: linhas e células, com e sem endereço, numéricas e com texto na própria célula. — RF-03, RF-10, RF-11
- [x] `test/planilha/xlsx.test.js`: várias abas, linhas em branco, a mesma tabela em CSV e em XLSX, XLSX com extensão `.csv`, expansão exagerada, tamanho interno falso e CRC-32 errado; tudo também com partes sem compressão entregues um byte por vez. — RF-01, RF-03, RF-10, RF-14, RF-16
- [x] Portão. — 2026-12-23: 745 passaram, nenhum pulado; Prettier, ESLint e `tsc` limpos.

## Etapa 6 — Textos, tipos e partes ocultas

Bloqueada por: Etapa 5.
PR: 1 de 1 (#10).

Entrega: a planilha comum do Excel é lida por inteiro, dentro das metas.

- [x] `xlsx/textos.js`: a lista de textos, com formatação parcial, anotação fonética e o escape `_xHHHH_`. — RF-11
- [x] `xlsx/folha.js`: textos da lista, lógicos, erros, notação científica, datas, fórmulas com e sem resultado e colunas ocultas; `xlsx/pasta.js`: abas `hidden` e `veryHidden`. — RF-10, RF-11, RF-12, ADR-5
- [x] `test/planilha/valores.test.js` e `test/planilha/ocultos.test.js`: cada cenário, com o CPF fictício sem o zero à esquerda que continua sem ele e as linhas ocultas entre os dados. — RF-10, RF-11, RF-12
- [x] Medida no Chrome com 100 mil e 1 milhão de linhas, comparada com o RNF-01 e o RNF-02, com o resultado anotado aqui. Fora da meta, a etapa não fecha. — RNF-01, RNF-02 — 2026-12-23: 100 mil linhas em 1,1 a 1,2 s, com pico de 142 MB (meta: 3 s); 1 milhão em 9,5 s, com pico de 706 MB (meta: 1 GB).
- [x] Portão. — 2026-12-23: 804 passaram, nenhum pulado; Prettier, ESLint e `tsc` limpos.

## Etapa 7 — Os três navegadores

Bloqueada por: Etapa 3, Etapa 6.
PR: 1 de 1 (#11).

Entrega: o CI confere que Chromium, Firefox e WebKit dão o mesmo resultado do Node.

- [x] `package.json` e `pnpm-lock.yaml`: `playwright` em `devDependencies` e o script `test:navegadores`; `docs/stack.md`: o Playwright. — RNF-03, RNF-04, ADR-11
- [x] `test/navegadores/leitor.navegador.js`: um CSV de cada codificação e um XLSX grande o bastante para vir em vários pedaços, com os módulos entregues por interceptação e qualquer outra requisição recusada; visto falhando com um resultado esperado trocado. — RNF-03, ADR-11
- [x] `.github/workflows/ci.yml`: o job `navegadores`, sem ser exigido na `main`; `CLAUDE.md` e `CONTRIBUTING.md`: o comando e o que ele pede. — RNF-03, ADR-11
- [x] Portão e o job `navegadores` verde no PR. — 2026-12-23: 804 passaram, nenhum pulado; Prettier, ESLint e `tsc` limpos; no CI, os 51 dos navegadores passaram.

## Etapa 8 — Variações do formato e segundo leitor

Bloqueada por: Etapa 6.
PR: 1 de 1 (#12).

Entrega: o XLSX gravado por outros programas dá o mesmo resultado do gravado pelo Excel.

- [x] `package.json` e `pnpm-lock.yaml`: `@xlsxflow/core` em `devDependencies`; `docs/stack.md`: para que ele serve. — RNF-04, ADR-2
- [x] `test/planilha/variacoes.test.js`: prefixo, aspas simples, CDATA, células sem endereço, abas de nome incomum, caminhos absolutos nas relações, a variante estrita do padrão e ZIP64; as correções que os casos pedirem no leitor. — RF-14
- [x] `test/planilha/segundo-leitor.test.js`: todos os XLSX válidos dos testes, com os valores dos dois leitores iguais; visto falhando com uma célula descartada pelo leitor. — RF-14, ADR-2
- [x] Portão. — 2026-12-23: 842 passaram, nenhum pulado; Prettier, ESLint e `tsc` limpos; os 51 dos navegadores também.

## Etapa 9 — O que não é lido

Bloqueada por: Etapa 6.
PR: 1 de 1 (#13).

Entrega: comentário, imagem, gráfico e cópia escondida de dados viram aviso.

- [x] `xlsx/pasta.js`: `conteudo-nao-lido` por aba, `aba-nao-lida` para gráfico, macro e diálogo, e `copia-de-dados` para tabela dinâmica e outra planilha. — RF-13
- [x] `test/planilha/nao-lido.test.js`: cada conteúdo com o seu aviso, a aba sem células que só tem uma imagem, a tabela dinâmica cuja aba de origem foi apagada e a planilha simples que não gera aviso. — RF-13, RF-17
- [x] Portão. — 2026-12-23: 885 passaram, nenhum pulado; Prettier, ESLint e `tsc` limpos.

## Etapa 10 — Arquivo danificado e limites

Bloqueada por: Etapa 3, Etapa 6.
PR: 1 de 1 (#14).

Entrega: a leitura interrompida devolve o que leu, marcada como incompleta.

- [x] `xlsx/textos.js`, `xlsx/folha.js` e `tabela.js`: aba corrompida entre íntegras, lista de textos lida em parte e arquivo sem nenhuma tabela legível. — RF-15
- [x] `limites.js` ligado a todos os pontos que faltam: textos, texto entregue, colunas, célula e linha. — RF-15, RF-16, RNF-05, ADR-9
- [x] `test/planilha/incompleta.test.js` e `test/planilha/limites.test.js`: cada cenário, cada limite com o valor logo abaixo e logo acima, e os valores padrão. — RF-15, RF-16, RNF-05
- [x] `test/planilha/hostil.test.js`: arquivos cortados e com bytes trocados em muitos pontos, sorteados com semente fixa: nenhuma exceção escapa, nenhuma saída repete o texto plantado e nenhuma perda fica sem aviso. — RF-17, RNF-05
- [x] Portão. — 2026-12-23: 933 passaram, nenhum pulado; Prettier, ESLint e `tsc` limpos; os 51 dos navegadores também.

## Etapa 11 — Aceite e fechamento

Bloqueada por: Etapa 7, Etapa 8, Etapa 9, Etapa 10.
PR: 1 de 1 (#15).

- [x] Aceite dos CSVs: 50 arquivos inéditos, com no máximo 2 erros de separador ou cabeçalho e nenhuma linha perdida sem aviso; só as contagens nas notas. — RF-04, RF-07, RF-09, RNF-06
- [x] Aceite dos XLSX: arquivos inventados, salvos pelo Excel, pelo LibreOffice e pelo Google Planilhas, com todos os valores iguais aos digitados. — RF-11, RF-14, RNF-06
- [x] Medida final das metas e da memória perto dos 256 MB de textos; o limite baixa se passar do que o notebook aguenta. — RNF-01, RNF-02, ADR-9
- [x] `docs/stack.md`, `CLAUDE.md`, `README.md` e `README.en.md`: o leitor como existe, com os formatos aceitos e os recusados. — RF-01, RF-02
- [x] `design.md`: desvios e notas de implementação; cada requisito conferido contra o código e os testes por quem não os escreveu. — RF-01 a RF-17, RNF-01 a RNF-06
- [x] `status: concluído` nos três arquivos e no roadmap do `specs/README.md`.
- [x] Portão. — 2026-12-23: 948 passaram, nenhum pulado; Prettier, ESLint e `tsc` limpos; os 69 dos navegadores também.
