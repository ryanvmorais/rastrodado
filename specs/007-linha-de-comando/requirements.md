---
feature: Linha de comando que analisa planilhas e pastas inteiras com o mesmo motor da página
status: concluído
date: 2026-12-26
related:
  - 001-fundacao/requirements.md
  - 002-leitor-de-planilhas/requirements.md
  - 003-reconhecimento-de-dados-pessoais/requirements.md
  - 004-pagina/requirements.md
origin: concepção
---

# 007 — Linha de comando — Requisitos

## Contexto e problema

A página responde bem a quem tem uma planilha na mão. Ela não serve a quem precisa olhar uma pasta com centenas delas, repetir a análise toda semana ou impedir que uma planilha com CPF entre num repositório: a página não abre pastas, e cada análise depende de alguém escolher os arquivos e ler a tela.

O motor já está pronto para isso. Ele foi escrito para rodar também no Node, recebe uma lista de arquivos e devolve o resultado de cada um e o total do conjunto. Falta o que fica em volta: achar as planilhas, escrever o resultado no terminal ou em JSON e devolver um código de saída que outro programa entenda.

O risco maior é o silêncio. Num hook de commit ou num CI, ninguém lê a saída de um comando que passou. Uma planilha com senha, uma pasta sem permissão ou um caminho digitado errado não podem terminar como se não houvesse dado pessoal ali.

## Objetivos

- **A mesma resposta da página:** a mesma planilha dá as mesmas colunas, os mesmos avisos e o mesmo número de pessoas nas duas.
- **Uma pasta inteira de uma vez:** a pessoa indica a pasta e recebe o que há em cada planilha e de quantas pessoas são os dados do conjunto.
- **Uma saída para gente e outra para programas:** frases no terminal, JSON para quem automatiza.
- **Barrar uma planilha antes do commit:** o código de saída basta para um hook ou um CI decidir.
- **Nada passa por limpo sem ter sido lido:** o que ficou de fora, foi recusado ou foi lido pela metade aparece na saída.
- **Nenhum dado a mais em circulação:** nem o terminal, nem o JSON, nem o log de um CI recebem um valor da planilha.

## Não-objetivos

- Procurar planilhas no histórico do Git ou ler a versão preparada para o commit. O comando lê os arquivos que estão na pasta.
- Publicar o pacote no npm. Esta spec termina com o pacote montado e testado.
- O texto de apoio à comunicação de incidente à ANPD, que fica na página.
- SARIF, uma GitHub Action própria e outros formatos além do texto e do JSON.
- Ler a planilha pela entrada padrão.
- Mascarar, trocar por pseudônimo ou alterar uma planilha.
- Um arquivo de configuração e a comparação entre duas análises.
- Procurar dado pessoal em arquivos que não são planilhas, como código e log.
- Mudar o que o motor reconhece ou como ele conta.

## Personas

- Como **pessoa que programa e guarda planilhas num repositório**, quero que o commit pare quando uma delas tiver dado pessoal, para que ele não chegue ao histórico.
- Como **pessoa que cuida dos arquivos de uma equipe**, quero saber quais planilhas de uma pasta têm dado pessoal e de quantas pessoas, para decidir quais apagar ou proteger.
- Como **pessoa que automatiza rotinas**, quero o resultado em JSON e um código de saída previsível, para juntá-lo a outro programa sem interpretar frases.

## Requisitos funcionais

### O que analisar

### RF-01 — Analisar os arquivos indicados

- **Given** um ou mais arquivos indicados no comando
  **When** a pessoa o roda
  **Then** todos são analisados, seja qual for a extensão: é o conteúdo que decide o formato, como na página.
- **Given** um arquivo indicado que o motor recusa, como um XLS antigo, um arquivo com senha ou uma imagem
  **When** a análise termina
  **Then** ele aparece como não lido, com o motivo e o que fazer, e os outros são analisados.
- **Given** o mesmo arquivo indicado duas vezes, ou indicado junto com a pasta em que está
  **When** a análise termina
  **Then** ele aparece e conta uma vez só.

### RF-02 — Analisar uma pasta

- **Given** uma pasta indicada no comando
  **When** a pessoa o roda
  **Then** são analisados os CSV, TSV, XLSX e XLSM dela e de todas as subpastas, com a extensão em maiúsculas ou minúsculas.
- **Given** arquivos XLS, XLSB ou ODS na pasta
  **When** a análise termina
  **Then** cada um aparece como não lido, com o motivo, porque é uma planilha que ninguém conferiu.
- **Given** arquivos TXT na pasta
  **When** a análise termina
  **Then** eles não são lidos, e a saída diz quantos são e que cada um pode ser indicado pelo nome.
- **Given** pastas `.git` ou `node_modules` abaixo da indicada
  **When** a pasta é percorrida
  **Then** nada dentro delas é lido, e a ajuda e a documentação dizem isso.
- **Given** um link simbólico dentro da pasta
  **When** ela é percorrida
  **Then** ele não é seguido, e a saída diz quantos links ficaram de fora.
- **Given** a mesma pasta, sem mudanças
  **When** o comando roda de novo
  **Then** os arquivos saem na mesma ordem.

### RF-03 — Dizer o que não pôde ser aberto

- **Given** um caminho indicado que não existe
  **When** a pessoa roda o comando
  **Then** ela recebe um erro que o cita, e o código de saída é `2`.
- **Given** uma subpasta ou um arquivo sem permissão de leitura
  **When** a pasta é percorrida
  **Then** ele aparece como não lido, e a análise continua com o resto.
- **Given** uma pasta sem nenhuma planilha
  **When** a análise termina
  **Then** a saída diz que nenhuma planilha foi encontrada, e não que não há dado pessoal.

### RF-04 — Ignorar alguns arquivos

- **Given** a opção `--ignorar` com um padrão de caminho, uma ou mais vezes
  **When** a pessoa roda o comando
  **Then** os arquivos que casam com um dos padrões não são lidos, também quando foram indicados pelo nome.
- **Given** arquivos ignorados
  **When** a análise termina
  **Then** a saída diz quantos foram.
- **Given** um padrão que não casa com nenhum arquivo
  **When** a análise termina
  **Then** a saída avisa, porque o padrão pode estar escrito errado; o código de saída não muda.

### O resultado

### RF-05 — Escrever o resultado no terminal

- **Given** planilhas com algum achado
  **When** a análise termina
  **Then** cada uma aparece com o caminho e, por aba e coluna, o tipo do dado, quantos são e os avisos, com as mesmas frases do "Copiar resumo" da página.
- **Given** planilhas em que nada foi achado e que foram lidas por inteiro
  **When** a análise termina
  **Then** a saída traz só quantas são. As que têm um aviso em que nada se perdeu, como uma imagem que não foi lida, aparecem com ele.
- **Given** planilhas não lidas, ou lidas só em parte
  **When** a análise termina
  **Then** cada uma aparece com o que faltou, também sem nenhum achado.
- **Given** qualquer resultado
  **When** a pessoa lê o fim da saída
  **Then** encontra o que foi procurado e que nomes, endereços e outros dados não são procurados; e nada chama uma planilha de segura.

### RF-06 — Dizer de quantas pessoas são os dados

- **Given** mais de um arquivo analisado
  **When** a análise termina
  **Then** a saída traz o total do conjunto, em que a pessoa que está em dois arquivos conta uma vez, e a base da contagem: CPF, e-mail ou telefone.
- **Given** um total a que pode faltar algo
  **When** a análise termina
  **Then** ele vem como "pelo menos".
- **Given** arquivos não lidos entre os analisados
  **When** a análise termina
  **Then** o total diz que não os inclui.

### RF-07 — Entregar o resultado em JSON

- **Given** a opção `--json`
  **When** a análise termina
  **Then** a saída padrão traz um único documento JSON válido, e nada além dele, com todos os arquivos, também aqueles em que nada foi achado.
- **Given** esse documento
  **When** um programa o lê
  **Then** encontra, para cada arquivo, o caminho e o resultado do motor ou o motivo da recusa; o total do conjunto; o que ficou de fora e por quê; e a versão do formato.
- **Given** um erro que impede a análise, como uma opção desconhecida
  **When** o comando roda com `--json`
  **Then** a mensagem vai para a saída de erro.

### RF-08 — Devolver um código de saída

- **Given** todas as planilhas lidas por inteiro e nenhum achado
  **When** o comando termina
  **Then** o código é `0`.
- **Given** todas lidas por inteiro e algum achado
  **When** o comando termina
  **Then** o código é `1`.
- **Given** uma planilha não lida ou lida só em parte, um caminho que não existe, uma opção errada ou uma falha
  **When** o comando termina
  **Then** o código é `2`, mesmo que também haja um achado.
- **Given** uma pasta sem nenhuma planilha, ou com todas ignoradas
  **When** o comando termina
  **Then** o código é `0`, com a mensagem do RF-03 ou a contagem do RF-04.
- **Given** o mesmo resultado
  **When** ele sai em texto ou em JSON
  **Then** o código é o mesmo.

### RF-09 — Escolher os tipos que barram

- **Given** o comando sem a opção `--tipos`
  **When** há um achado de qualquer tipo, também de CNPJ
  **Then** o código é o de achado.
- **Given** a opção `--tipos` com um ou mais dos tipos `cpf`, `cpf-mascarado`, `cnpj`, `email` e `telefone`
  **When** só há achados de outros tipos
  **Then** o código é `0`, e a saída continua a mostrar os achados e diz que eles não mudam o código.
- **Given** um tipo que não existe
  **When** a pessoa roda o comando
  **Then** ela recebe um erro que lista os tipos aceitos, e nada é analisado.

### RF-10 — Mostrar o andamento

- **Given** uma análise demorada num terminal
  **When** a pessoa espera
  **Then** vê quantos arquivos já foram analisados e de quantos.
- **Given** a saída levada a um arquivo, a outro programa ou ao log de um CI
  **When** a análise roda
  **Then** o andamento não se mistura ao resultado.
- **Given** uma análise em curso
  **When** a pessoa a interrompe com Ctrl+C
  **Then** o comando para, sem escrever um resultado que pareça completo, e o código não é `0` nem `1`.

### Privacidade

### RF-11 — Nunca mostrar um valor

- **Given** qualquer planilha
  **When** o comando roda, em texto, em JSON ou com falha
  **Then** nenhum valor de célula aparece na saída nem na mensagem de erro.
- **Given** um nome de coluna ou de aba que contém um dos dados procurados
  **When** o resultado é escrito
  **Then** ele é omitido, como na página.
- **Given** um arquivo ou uma pasta cujo nome contém um dos dados procurados
  **When** ele é citado em qualquer parte da saída
  **Then** esse nome é omitido, e a saída diz o resto do caminho e a posição do arquivo na lista, o bastante para a pessoa o achar.
- **Given** um nome com caracteres de controle ou que invertem a ordem do texto
  **When** ele é escrito no terminal
  **Then** sai sem eles, e não muda a cor, o cursor nem o que já foi escrito.
- **Given** um nome com uma marca que um CI interpreta no log
  **When** ele é escrito, em texto ou em JSON
  **Then** o CI o mostra como texto, e quem lê o JSON recebe o nome sem mudança.

### Uso e integração

### RF-12 — Barrar um commit

- **Given** um repositório que usa o framework `pre-commit`
  **When** a pessoa aponta para o Rastrodado na configuração dela
  **Then** cada commit com planilha passa pela análise, e um achado ou uma planilha não lida o impede.
- **Given** um hook feito com outra ferramenta, que entrega ao comando a lista dos arquivos
  **When** o commit é feito
  **Then** o comportamento é o mesmo.
- **Given** a documentação dos hooks
  **When** a pessoa a lê
  **Then** encontra que o comando lê o arquivo da pasta, e que num hook escrito à mão ele pode ser diferente do que vai no commit.

### RF-13 — Explicar-se no terminal

- **Given** a opção `--ajuda` ou `--help`
  **When** a pessoa a usa
  **Then** lê o que o comando faz, o que ele não lê, as opções, os códigos de saída e exemplos, e o código de saída é `0`.
- **Given** a opção `--versao` ou `--version`
  **When** a pessoa a usa
  **Then** recebe só a versão.
- **Given** o comando sem nenhum caminho
  **When** a pessoa o roda
  **Then** recebe a ajuda curta na saída de erro, e o código é `2`: uma lista vazia por engano não passa por análise limpa.
- **Given** uma opção desconhecida ou sem o valor que ela pede
  **When** a pessoa roda o comando
  **Then** a mensagem diz qual é e como ver a ajuda, e nada é analisado.

### RF-14 — Instalar como pacote

- **Given** o pacote montado a partir do repositório
  **When** ele é instalado numa pasta vazia, sem o repositório por perto
  **Then** o comando `rastrodado` funciona.
- **Given** o conteúdo do pacote
  **When** alguém o lista
  **Then** encontra só o que o comando usa, a licença e a documentação: nenhum teste, nenhuma planilha e nada da página.

### RF-15 — Documentar a linha de comando

- **Given** alguém que abre o repositório
  **When** lê um dos dois README
  **Then** encontra como rodar o comando a partir de um clone, as opções, os códigos de saída, o uso num hook e o que ele não faz.
- **Given** um programa que lê o JSON
  **When** quem o escreve procura o formato
  **Then** encontra os campos documentados e o que uma mudança na versão do formato significa.

## Requisitos não-funcionais

### RNF-01 — Nada sai do computador e nada fica guardado

O comando não faz nenhuma requisição, não procura versão nova, não grava arquivo nem altera as planilhas. O lint recusa o acesso à rede e a gravação no código dele, como já faz com a rede no da página.

### RNF-02 — Um motor só

O comando usa o motor de `public/js/motor/` sem cópia e sem adaptação. Para a mesma planilha, o resultado dele é igual ao que a página recebe.

### RNF-03 — Nenhuma dependência

O pacote não tem `dependencies`: só o Node e os arquivos do repositório.

### RNF-04 — Versões do Node e sistemas

O comando funciona no Node 24 em diante, no Windows, no Linux e no macOS. O CI o testa no Node 24 e no 26. As ferramentas de desenvolvimento continuam a exigir a 26.

### RNF-05 — Velocidade

Uma planilha XLSX sintética de 100 mil linhas e 7 colunas vai do comando ao resultado em até 5 segundos, num notebook com 8 GB de memória, a mesma meta da página.

### RNF-06 — Memória

Uma planilha XLSX sintética de 1 milhão de linhas e 7 colunas é analisada até o fim com pico de até 1 GB, no mesmo notebook e sem ajuste do Node. Numa pasta, a memória não cresce com o tamanho somado dos arquivos, só com os valores distintos guardados, que já têm limite.

### RNF-07 — Linguagem

Opções, mensagens e ajuda são em português do Brasil; `--help` e `--version` também são aceitas, por serem as que se tentam primeiro. Nenhum código interno do motor aparece no texto do terminal; no JSON, eles são o formato.

### RNF-08 — Legível em qualquer terminal

Nenhuma informação depende só da cor, e o texto continua inteiro num terminal estreito, num leitor de tela ou num arquivo.

### RNF-09 — Nenhum dado de pessoa real

Os testes e os exemplos da documentação usam dados inventados, e os CPFs e CNPJs válidos seguem as regras da fundação.

## Perguntas em aberto

Nenhuma.

## Decisões resolvidas

1. O histórico do Git fica fora. Ele lê de outra fonte e responde a outra pergunta: em qual commit a planilha está.
2. Um achado devolve `1` sem nenhuma opção, como fazem as ferramentas de verificação. Quem só quer olhar lê a saída; quem automatiza não precisa lembrar de ligar nada.
3. O que não foi lido vale mais do que o que foi achado: com os dois, o código é `2`. Quem trata o `1` como "há dado pessoal" saberia só de uma parte.
4. Falta de leitura é um arquivo recusado ou uma parte que se perdeu. Um aviso em que nada se perdeu, como o das imagens, não muda o código: sem isso, toda planilha com um logotipo barraria o commit. O total que é "pelo menos" só porque há valores distintos demais também não muda, porque tudo foi lido.
5. O TXT de uma pasta não é lido, porque num repositório quase nenhum é uma planilha. A contagem na saída evita que a falta passe despercebida.
6. O CNPJ conta como achado, embora não seja contado como pessoa. O de um MEI está ligado a uma, e a página também o mostra.
7. `--tipos` muda só o código de saída, e não a análise. Esconder um achado que o motor viu seria um silêncio.
8. `cpf` e `cpf-mascarado` são tipos separados na opção. Uma planilha mascarada pode ser justamente a que a pessoa preparou para guardar no repositório.
9. Não há arquivo de configuração. O padrão a ignorar fica no comando ou no hook, onde quem revisa o vê.
10. O nome de arquivo que contém um dado é omitido também no terminal de quem o digitou, porque a mesma saída vai para o log de um CI, que pode ser público.
11. O comando recebe a lista de arquivos, e não pergunta ao Git o que vai no commit. As ferramentas de hook já fazem isso, e cada uma do seu jeito.

## Testes

- **Unidade:** a leitura das opções, a escolha dos arquivos de uma pasta, os padrões ignorados, o código de saída de cada combinação e o texto de cada resultado.
- **O comando de verdade:** os testes também rodam o comando num processo à parte, numa pasta temporária, e conferem a saída padrão, a de erro e o código.
- **A mesma resposta:** uma planilha analisada pelo comando e pelo caminho que a página usa dá o mesmo resultado.
- **Nada passa por limpo:** cada motivo de recusa, a leitura parcial, a pasta sem permissão, o caminho que não existe e a lista vazia terminam em `2`. O controle positivo é a mesma pasta sem o problema, que termina em `0`.
- **Nenhum valor:** valores plantados na célula, no cabeçalho, no nome da aba, no do arquivo e no da pasta são procurados na saída em texto, em JSON e nas mensagens de erro. O controle positivo confere que a mesma busca os acha na entrada.
- **Terminal:** um nome com sequências de controle sai sem elas.
- **Pacote:** o pacote montado é instalado numa pasta vazia e analisa uma planilha; a lista do conteúdo é comparada com a esperada.
- **Hook:** um repositório temporário recusa o commit de uma planilha com dado e aceita o de uma sem.
- **À mão:** as medições de tempo e de memória, e o comando no Windows com nomes acentuados.
