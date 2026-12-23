---
feature: Leitor de planilhas, de CSV e XLSX para tabelas, com aviso de tudo o que não foi lido
status: em andamento
date: 2026-12-22
related:
  - 001-fundacao/requirements.md
origin: concepção
---

# 002 — Leitor de planilhas — Requisitos

## Contexto e problema

O Rastrodado responde em quais colunas de uma planilha há dado pessoal brasileiro e de quantas pessoas. Antes de reconhecer um CPF, o motor precisa transformar os bytes do arquivo em tabelas: que abas existem, onde começam os dados, como se chama cada coluna e o que há em cada célula. Hoje o motor só confere dígitos verificadores; nada nele abre um arquivo.

Ler a planilha é onde a resposta mais facilmente fica errada. Num ensaio com 112 CSVs de portais de dados abertos, uma das três rodadas reprovou por má leitura do arquivo, não por mau reconhecimento. As planilhas de verdade trazem título antes do cabeçalho, quebra de linha dentro de aspas, linhas de largura diferente e codificações variadas. No XLSX, o dado esquecido costuma estar onde ninguém olha: uma aba oculta, uma coluna escondida, um comentário.

O erro mais caro é o silencioso. Uma linha descartada ou uma aba pulada sem aviso faz a pessoa concluir que não há dado pessoal onde há. Por isso o leitor diz tudo o que não leu, e nunca apresenta uma leitura parcial como completa.

## Objetivos

- **Um resultado só para os dois formatos:** CSV e XLSX viram tabelas com a mesma forma, e quem usa o motor não precisa saber de qual vieram.
- **Leitura de arquivos reais:** separador, codificação e cabeçalho descobertos sem perguntar nada à pessoa.
- **Nenhuma perda silenciosa:** o que não foi lido vira aviso, e a leitura interrompida é marcada como incompleta.
- **Recusa explicada:** formato que o leitor não abre é recusado com o motivo.
- **Resistência a arquivo hostil:** um arquivo corrompido ou feito para esgotar a memória não trava quem o abre.
- **Avisos sem dado pessoal:** nenhum aviso ou erro repete o conteúdo da planilha.

## Não-objetivos

- Reconhecer CPF, CNPJ ou qualquer outro dado pessoal nas colunas, e contar pessoas.
- Corrigir valores, como devolver o zero à esquerda que uma planilha apagou.
- A tela, a escolha do arquivo pela pessoa, o andamento da leitura e a linha de comando.
- Somar vários arquivos: cada leitura trata de um.
- Ler XLS antigo, XLSB, ODS e arquivo protegido por senha.
- Ler o texto de comentários, caixas de texto e imagens.
- Separar duas ou mais tabelas postas lado a lado, ou uma abaixo da outra, na mesma aba.
- Escrever ou alterar planilhas.

## Personas

- Como **pessoa que cuida de uma planilha e não programa**, quero abrir o arquivo como ele está, sem informar separador nem codificação, para não precisar entender de formatos.
- Como **encarregado de dados (DPO)**, quero saber o que não foi lido, inclusive o que estava oculto, para não afirmar que um arquivo não tem dado pessoal sem ter como.
- Como **quem programa sobre o motor**, quero a mesma tabela e os mesmos avisos no navegador e no Node, para tratar qualquer planilha de um jeito só.

## Requisitos funcionais

### Formatos e resultado

### RF-01 — Reconhecer o formato pelo conteúdo

- **Given** um arquivo CSV, TSV ou TXT com colunas separadas, ou um XLSX ou XLSM
  **When** ele é lido
  **Then** o formato é decidido pelos bytes, e o resultado diz qual foi.
- **Given** um XLSX renomeado para `.csv`, ou um CSV renomeado para `.xls`
  **When** ele é lido
  **Then** o resultado é o mesmo do arquivo com a extensão certa.

### RF-02 — Recusar com o motivo o que não sabe ler

- **Given** um XLS antigo, um XLSB, um ODS, um arquivo protegido por senha ou um HTML salvo com extensão de planilha
  **When** ele é lido
  **Then** a leitura é recusada, com um código de motivo próprio para cada um dos cinco casos.
- **Given** um arquivo vazio, ou de um tipo que não é planilha, como um PDF ou uma imagem
  **When** ele é lido
  **Then** a leitura é recusada, com um motivo para o vazio e outro para o tipo desconhecido, e nenhuma tabela é devolvida.

### RF-03 — Devolver a mesma forma de tabela para CSV e XLSX

- **Given** a mesma tabela de textos salva em CSV e em XLSX
  **When** os dois arquivos são lidos
  **Then** as colunas, as linhas e os valores devolvidos são iguais.
- **Given** uma tabela com linhas em branco no meio
  **When** ela é lida
  **Then** as linhas em branco não contam como dados, e cada linha devolvida traz o número que tem no arquivo: no XLSX, o da linha da aba; no CSV, o da linha do texto em que ela começa.

### Cabeçalho

### RF-04 — Achar o cabeçalho

- **Given** uma tabela com o cabeçalho na primeira linha
  **When** ela é lida
  **Then** cada coluna traz o nome e a posição, e os dados começam na linha seguinte.
- **Given** uma tabela com título, data de emissão ou linhas soltas antes do cabeçalho
  **When** ela é lida
  **Then** o cabeçalho é encontrado abaixo delas, e as linhas anteriores são devolvidas à parte, sem se perderem.
- **Given** um cabeçalho com nome vazio ou repetido
  **When** a tabela é lida
  **Then** todas as colunas são devolvidas, cada uma distinguida pela posição.

### RF-05 — Não tomar dado por cabeçalho

- **Given** uma tabela cuja primeira linha já traz dados, como um CPF ou um CNPJ válido
  **When** ela é lida
  **Then** o resultado diz que não há cabeçalho, as colunas ficam só com a posição, e a primeira linha conta como dado.
- **Given** uma tabela só de textos, em que nada distingue a primeira linha das outras, como uma lista de nomes
  **When** ela é lida
  **Then** o resultado diz que o cabeçalho é incerto, e as colunas trazem o nome para quem usa o motor decidir se o mostra.

### CSV

### RF-06 — Descobrir a codificação

- **Given** um CSV em UTF-8, com ou sem BOM, em UTF-16, com ou sem BOM e nas duas ordens de bytes, ou em Windows-1252
  **When** ele é lido
  **Then** as letras acentuadas saem corretas, e o resultado diz a codificação usada.

### RF-07 — Descobrir o separador

- **Given** um CSV separado por ponto e vírgula, vírgula, tabulação ou barra vertical
  **When** ele é lido
  **Then** as colunas saem separadas, e o resultado diz o separador usado, mesmo que os outros três apareçam dentro das células.
- **Given** um CSV cuja primeira linha é a indicação `sep=;`, que o Excel reconhece
  **When** ele é lido
  **Then** o separador indicado é usado, e essa linha não entra nos dados nem no cabeçalho.
- **Given** um arquivo de texto com um valor por linha, sem separador
  **When** ele é lido
  **Then** o resultado é uma tabela de uma coluna.

### RF-08 — Respeitar as aspas

- **Given** uma célula entre aspas com separador, quebra de linha ou aspas duplicadas dentro
  **When** o CSV é lido
  **Then** ela sai como uma célula só, com o conteúdo original.
- **Given** uma aspa que abre uma célula e nunca fecha
  **When** o CSV é lido
  **Then** a leitura volta à linha em que ela abriu e a trata como texto comum, as linhas seguintes são lidas normalmente, e um aviso traz o número da linha.
- **Given** uma aspa perdida que só encontra outra aspa em uma linha adiante, no meio de outra célula
  **When** o CSV é lido
  **Then** vale o mesmo: as linhas entre as duas não são juntadas numa célula, e um aviso traz o número da linha.

### RF-09 — Manter a linha de largura diferente

- **Given** uma linha com mais ou com menos células que o cabeçalho
  **When** o CSV é lido
  **Then** a linha entra inteira nos dados, as células que sobram ficam em colunas sem nome, e um aviso traz quantas linhas estão assim.

### XLSX

### RF-10 — Ler todas as abas, inclusive o que está oculto

- **Given** um XLSX com várias abas
  **When** ele é lido
  **Then** cada aba com células vira uma tabela, com o nome da aba e na ordem do arquivo.
- **Given** uma aba oculta, também a que só um programa consegue reexibir, ou uma coluna oculta
  **When** o arquivo é lido
  **Then** ela é lida como as outras, e o resultado a marca como oculta.
- **Given** linhas ocultas, à mão ou por um filtro
  **When** o arquivo é lido
  **Then** elas entram nos dados como as outras.

### RF-11 — Entregar o valor gravado, sem corrigir

- **Given** uma célula com número, texto, valor lógico ou erro
  **When** o XLSX é lido
  **Then** o valor sai como foi gravado, com o tipo ao lado, e um número que perdeu o zero à esquerda continua sem ele.
- **Given** um número inteiro de até 15 dígitos gravado em notação científica, como `1.2345678901E10`
  **When** o XLSX é lido
  **Then** ele sai por extenso, `12345678901`.
- **Given** um número inteiro gravado por extenso, com mais algarismos do que um número guarda, como `12345678901234567890`
  **When** o XLSX é lido
  **Then** ele sai como texto, com todos os algarismos.
- **Given** uma célula com data
  **When** o XLSX é lido
  **Then** sai o número gravado, sem conversão para data.
- **Given** um texto com formatação em só uma parte, ou escrito direto na célula em vez de na lista de textos do arquivo
  **When** o XLSX é lido
  **Then** ele sai inteiro, como texto.

### RF-12 — Ler o resultado das fórmulas

- **Given** uma célula com fórmula e o último resultado salvo
  **When** o XLSX é lido
  **Then** sai o resultado, com o tipo dele, e a fórmula não é calculada.
- **Given** uma célula com fórmula sem resultado salvo
  **When** o XLSX é lido
  **Then** ela sai vazia, e um aviso traz a aba e quantas células estão assim.

### RF-13 — Avisar do conteúdo que não está em células

- **Given** uma aba com comentários, caixas de texto ou imagens
  **When** o XLSX é lido
  **Then** as células são lidas, e um aviso diz a aba e quais desses conteúdos existem nela.
- **Given** uma aba que só tem um gráfico
  **When** o XLSX é lido
  **Then** ela não vira tabela, e um aviso diz que não foi lida.
- **Given** um arquivo que guarda cópia dos dados de origem de uma tabela dinâmica, ou valores copiados de outra planilha por uma fórmula, mesmo que a aba de origem já tenha sido apagada
  **When** o XLSX é lido
  **Then** as cópias não são lidas, e um aviso diz quais das duas existem no arquivo.

### RF-14 — Aceitar as variações válidas do formato

- **Given** um XLSX de outro programa que o Excel também abre, com prefixo nos elementos, atributos entre aspas simples, trechos CDATA, células sem endereço ou abas em arquivos internos de nome incomum
  **When** ele é lido
  **Then** os valores são os mesmos do arquivo equivalente gravado pelo Excel.

### Limites, avisos e erros

### RF-15 — Marcar a leitura incompleta

- **Given** um arquivo que passa de um limite do leitor, ou que tem uma parte corrompida depois de linhas já lidas
  **When** ele é lido
  **Then** o que foi lido é devolvido, a tabela atingida é marcada como incompleta, e um aviso traz o motivo e a última linha lida.
- **Given** um XLSX com uma aba corrompida e outras íntegras
  **When** ele é lido
  **Then** as íntegras são devolvidas completas, e só a corrompida é marcada.
- **Given** um XLSX em que a lista de textos do arquivo não pôde ser lida por inteiro
  **When** ele é lido
  **Then** cada tabela com célula que dependia do trecho perdido é marcada como incompleta, e um aviso traz quantas células ficaram sem valor.
- **Given** um arquivo tão danificado que nenhuma tabela pode ser lida
  **When** ele é lido
  **Then** a leitura é recusada, com o motivo de arquivo corrompido.

### RF-16 — Conter a expansão exagerada

- **Given** um XLSX pequeno cujo conteúdo, descompactado, passa do limite
  **When** ele é lido
  **Then** a descompactação para no limite, e vale o RF-15.
- **Given** um XLSX que declara um tamanho interno menor que o verdadeiro
  **When** ele é lido
  **Then** o limite vale para os bytes que de fato saem da descompactação, não para o tamanho declarado.

### RF-17 — Avisar sem repetir o conteúdo

- **Given** qualquer aviso, recusa ou erro do leitor
  **When** ele é devolvido
  **Then** traz um código e a posição (a aba pela ordem, a linha, a coluna ou a contagem), e nenhum trecho de célula, de cabeçalho, de nome de aba ou de nome de arquivo.
- **Given** um arquivo malformado de qualquer jeito
  **When** ele é lido
  **Then** o leitor responde com o resultado ou com a recusa, e não deixa escapar uma exceção com pedaços do arquivo.

## Requisitos não-funcionais

### RNF-01 — Velocidade

Uma planilha XLSX sintética de 100 mil linhas e 7 colunas é lida em até 3 segundos, no Chrome, num notebook com 8 GB de memória.

### RNF-02 — Memória

Uma planilha XLSX sintética de 1 milhão de linhas e 7 colunas é lida até o fim com pico de até 1 GB no processo da aba, no mesmo notebook.

### RNF-03 — O mesmo resultado no navegador e no Node

O leitor mora em `public/js/motor/` e segue o isolamento da fundação: sem tela, sem API do Node, sem pacote. Funciona no Chrome 103, no Firefox 113 e no Safari 16.4 em diante, e no Node declarado em `engines`.

### RNF-04 — Nenhuma dependência na página

O leitor não acrescenta `dependencies` ao `package.json`. Outro leitor de XLSX só entra em `devDependencies`, para os testes compararem os resultados.

### RNF-05 — Nenhum limite escondido

Todo limite do leitor tem o valor e o motivo na documentação da spec, e passar dele sempre produz um aviso.

### RNF-06 — Nenhuma planilha real no repositório

Os testes montam os bytes das planilhas com dados inventados. Um arquivo real usado para conferir a leitura fica fora do repositório, e as notas da spec registram só contagens, sem nome de arquivo, de órgão nem conteúdo.

## Perguntas em aberto

Nenhuma.

## Decisões resolvidas

1. CSV e XLSX ficam na mesma spec, porque devolvem o mesmo resultado. O reconhecimento de dado pessoal fica fora: assim, cada um é testado sozinho.
2. O formato é decidido pelo conteúdo, porque é comum um sistema exportar HTML ou CSV com extensão `.xls`.
3. Cada formato recusado tem o seu motivo, para quem usa o motor poder dizer à pessoa como resolver.
4. Abas, linhas e colunas ocultas são lidas, porque o dado esquecido costuma estar nelas. A marca de oculta vale para aba e coluna.
5. Comentários, caixas de texto e imagens não são lidos, mas são avisados: ignorá-los calado daria uma resposta tranquilizadora e falsa.
6. O leitor é quem acha o cabeçalho, para a página e a linha de comando não divergirem. As linhas anteriores a ele são devolvidas, porque um título também pode ter dado pessoal.
7. Sem cabeçalho reconhecível, a coluna fica só com a posição: tomar a primeira linha como nome poria o dado de alguém no título da coluna.
8. O leitor não corrige valores. Ele informa se era número ou texto, e decidir se faltou um zero cabe a quem reconhece o documento.
9. O corte de 15 dígitos do RF-11 é a precisão do Excel: além dela, o arquivo que ele grava já perdeu dígitos. Outros programas gravam o inteiro longo por extenso, e ele sai como texto: um identificador arredondado seria outro.
10. Linha torta e aspa sem fechamento não descartam nada, porque uma aspa perdida poderia engolir o resto do arquivo.
11. A leitura interrompida devolve o que leu, com a marca de incompleta: recusar tudo esconderia o que já se sabe.
12. Separador e codificação são sempre automáticos, e o resultado diz quais foram usados. Não há opção para informá-los à mão.
13. Os avisos são códigos com posição, e não frases: o texto cabe à página e à linha de comando, e o código não tem como levar dado pessoal.
14. As metas de velocidade e de memória são medidas à mão e registradas nas notas da spec. No CI, a máquina varia demais para reprovar um PR por tempo.
15. A cópia que o arquivo guarda dos dados de uma tabela dinâmica ou de outra planilha é avisada, porque quem apaga a aba de origem não a vê e concluiria que o arquivo está limpo.

## Testes

- **Unidade:** cada cenário dos RF-01 a RF-17 com os bytes montados no próprio teste, e cada teste visto falhando uma vez.
- **Entrada hostil:** arquivo cortado em vários pontos, tamanho interno falso, expansão exagerada e XML malformado. Cada caso confere também que a saída não traz um valor plantado na planilha.
- **Segundo leitor:** as planilhas XLSX válidas dos testes são lidas também por um leitor independente, e os valores das células têm de ser iguais.
- **CSV reais, à mão:** 50 arquivos de portais de dados abertos que não foram usados no desenvolvimento. O aceite é de no máximo 2 com separador ou cabeçalho errado, e nenhum com linha perdida sem aviso.
- **XLSX reais, à mão:** arquivos com dados inventados, salvos pelo Excel, pelo LibreOffice e pelo Google Planilhas, com todos os valores iguais aos digitados.
- **Desempenho, à mão:** as medidas do RNF-01 e do RNF-02, com o resultado nas notas de implementação.
