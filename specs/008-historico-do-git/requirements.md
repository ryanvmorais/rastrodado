---
feature: Procurar dado pessoal nas planilhas que estão no histórico do Git
status: em andamento
date: 2026-12-26
related:
  - 001-fundacao/requirements.md
  - 002-leitor-de-planilhas/requirements.md
  - 003-reconhecimento-de-dados-pessoais/requirements.md
  - 007-linha-de-comando/requirements.md
origin: concepção
---

# 008 — Planilhas no histórico do Git — Requisitos

## Contexto e problema

Apagar uma planilha de um repositório não a tira dele. Todo commit em que ela esteve continua com o conteúdo inteiro, e quem clona o repositório o recebe. O mesmo vale para a planilha que teve os CPFs retirados num commit: a versão anterior está a um comando de distância.

O comando analisa os arquivos que estão na pasta e não entra em `.git`. Num repositório em que a planilha já foi apagada, ele termina em `0`, e a pessoa pode concluir que o dado não está mais ali. Quem precisa decidir se um repositório pode ser aberto ao público, ou quantas pessoas um vazamento alcançou, precisa também do que foi apagado.

O risco maior continua a ser o silêncio, e o Git traz formas próprias dele. Um clone raso não tem os commits antigos e não avisa que eles faltam. Um clone parcial tem os commits sem o conteúdo e, quando alguém o pede, vai buscá-lo na rede. No lugar de uma planilha guardada no Git LFS, o repositório tem só um texto curto, em que não há dado nenhum.

## Objetivos

- **Achar o que foi apagado:** toda versão de planilha que o repositório ainda entrega a quem o clona é analisada, também a que foi apagada, movida ou corrigida.
- **Dizer onde ela está:** cada versão com achado vem com o caminho e o commit, o bastante para a pessoa a localizar.
- **Dizer de quantas pessoas:** um total só para o histórico inteiro, em que ninguém conta duas vezes por estar em várias versões.
- **Nada passa por limpo sem ter sido lido:** um histórico incompleto nunca termina como se não houvesse achado.
- **Nada muda e nada sai:** o repositório fica como estava, e a rede não é usada.

## Não-objetivos

- Remover uma planilha do histórico ou reescrever commits. O comando só lê.
- Analisar só uma parte do histórico, como os commits a partir de um ponto. Os commits novos são o caso do hook.
- Procurar no reflog e nos objetos que nenhuma branch, tag ou `stash` alcança.
- Analisar mais de um repositório por vez, ou o histórico dos submódulos.
- Baixar o que falta: completar um clone raso ou parcial ou buscar um arquivo do Git LFS.
- Ler o que está preparado para o commit e ainda não entrou em nenhum.
- Mostrar quem fez o commit ou a mensagem dele.
- Procurar dado pessoal em arquivos que não são planilhas.
- Levar esta análise à página, que não abre pastas.

## Personas

- Como **pessoa que vai abrir um repositório ao público**, quero saber se alguma planilha antiga tem dado pessoal, para resolver isso antes de o histórico ficar à vista.
- Como **pessoa que apagou uma planilha que não devia estar no repositório**, quero saber em que commits ela ficou e de quantas pessoas são os dados, para decidir o que fazer.
- Como **pessoa que cuida dos repositórios de uma equipe**, quero um código de saída em que eu possa confiar, para saber que "nada foi achado" quer dizer que tudo foi lido.

## Requisitos funcionais

### O que analisar

### RF-01 — Analisar o histórico de um repositório

- **Given** a opção `--historico` e o caminho de um repositório
  **When** a pessoa roda o comando
  **Then** são analisadas as planilhas dos commits, e não os arquivos que estão na pasta.
- **Given** um repositório sem pasta de trabalho (_bare_)
  **When** ele é indicado
  **Then** a análise é a mesma.
- **Given** `--historico` sem caminho, com mais de um ou com um que não existe
  **When** a pessoa roda o comando
  **Then** ela recebe um erro que diz o que falta, nada é analisado, e o código é `2`.
- **Given** uma pasta que não é um repositório
  **When** ela é indicada
  **Then** o erro diz isso, e o código é `2`.
- **Given** uma subpasta de um repositório
  **When** ela é indicada
  **Then** o erro diz que é preciso indicar a raiz, e o código é `2`: a pessoa poderia achar que só a subpasta foi analisada, ou que só ela tem algo.

### RF-02 — Alcançar todas as versões que o repositório entrega

- **Given** uma planilha que foi apagada, movida, renomeada ou alterada
  **When** a análise termina
  **Then** cada versão dela foi analisada, também a que só existe numa branch, numa branch remota já baixada, numa tag ou num `stash`.
- **Given** uma versão que nasceu na resolução de um conflito, num commit de merge
  **When** a análise termina
  **Then** ela também foi analisada.
- **Given** o mesmo conteúdo em vários commits ou em vários caminhos
  **When** a análise termina
  **Then** ele foi analisado e contado uma vez só.
- **Given** qualquer resultado
  **When** a pessoa lê o fim da saída
  **Then** encontra que o reflog e os objetos soltos não foram olhados.

### RF-03 — Escolher os arquivos como numa pasta

- **Given** os arquivos do histórico
  **When** eles são escolhidos
  **Then** valem as regras de uma pasta: CSV, TSV, XLSX e XLSM são analisados; XLS, XLSB e ODS aparecem como não lidos; TXT e links simbólicos são só contados; `node_modules` fica de fora.
- **Given** a opção `--ignorar`
  **When** um padrão casa com o caminho que a planilha tinha no commit
  **Then** aquela versão não é lida. Os padrões valem a partir da raiz do repositório.
- **Given** um conteúdo que esteve em dois caminhos, um deles ignorado
  **When** a análise termina
  **Then** ele é analisado pelo outro.
- **Given** um repositório sem commits, ou sem nenhuma planilha no histórico
  **When** a análise termina
  **Then** a saída diz qual dos dois é o caso, e não que não há dado pessoal, e o código é `0`.

### O que falta

### RF-04 — Não dar por completo um histórico incompleto

- **Given** um clone raso
  **When** a análise termina
  **Then** o que existe foi analisado, a saída diz que faltam os commits antigos e como baixá-los, e o código é `2`.
- **Given** um clone parcial, em que falta o conteúdo de uma planilha
  **When** a análise termina
  **Then** aquela versão aparece como não lida, com o motivo e o que fazer, o conteúdo não é buscado na rede, e o código é `2`.
- **Given** uma planilha guardada no Git LFS
  **When** a análise termina
  **Then** ela aparece como não lida, com o motivo, e o código é `2`, também quando o arquivo dela já foi baixado.
- **Given** um objeto danificado, ou um Git que para no meio
  **When** a análise termina
  **Then** a saída diz que o resultado está incompleto, e o código é `2`.

### RF-05 — Dizer quando o Git não pode ser usado

- **Given** um computador sem o Git, ou com uma versão mais antiga do que a aceita
  **When** a pessoa usa `--historico`
  **Then** o erro diz o que falta e qual versão é preciso, e o código é `2`.
- **Given** um repositório que o Git se recusa a abrir, por ser de outro usuário do sistema
  **When** ele é indicado
  **Then** o erro diz isso, o comando não contorna a recusa, e o código é `2`.
- **Given** o comando sem `--historico`
  **When** ele roda num computador sem o Git
  **Then** funciona como antes.

### O resultado

### RF-06 — Escrever o resultado por planilha

- **Given** um caminho com várias versões que têm achado
  **When** a análise termina
  **Then** elas aparecem juntas: a mais recente com achado sai completa, com as mesmas frases da análise de um arquivo, e cada uma das outras, em uma linha, com os tipos achados e de quantas pessoas são os dados.
- **Given** uma versão com achado
  **When** ela aparece na saída
  **Then** traz o commit mais antigo em que entrou, com o hash curto e a data, e se ela ainda está no commit atual ou só no histórico.
- **Given** um conteúdo que esteve em mais de um caminho
  **When** ele aparece na saída
  **Then** está sob o caminho mais recente, e os outros são citados.
- **Given** versões não lidas, ou lidas só em parte
  **When** a análise termina
  **Then** cada uma aparece com o commit e o que faltou.
- **Given** versões lidas por inteiro e sem nenhum achado
  **When** a análise termina
  **Then** a saída traz só quantas são.
- **Given** o mesmo repositório, sem mudanças
  **When** o comando roda de novo
  **Then** a saída é a mesma, na mesma ordem.

### RF-07 — Dizer de quantas pessoas são os dados

- **Given** achados em mais de uma versão ou em mais de um caminho
  **When** a análise termina
  **Then** a saída traz o total do histórico inteiro, em que quem está em várias versões conta uma vez, com a base da contagem.
- **Given** um histórico incompleto ou uma versão não lida
  **When** a análise termina
  **Then** o total vem como "pelo menos".
- **Given** qualquer resultado
  **When** a pessoa lê o fim da saída
  **Then** encontra quantas planilhas e quantas versões foram analisadas.

### RF-08 — Entregar o resultado em JSON

- **Given** as opções `--historico` e `--json`
  **When** a análise termina
  **Then** a saída padrão traz um único documento, com todas as versões, também as sem achado, e, em cada uma, os caminhos, o commit inteiro, a data e se ela está no commit atual.
- **Given** um programa que já lê o JSON do comando
  **When** ele recebe esse documento
  **Then** os campos que já existiam têm o mesmo significado, e outro campo diz que a origem é o histórico e se ele estava completo.

### RF-09 — Manter o código de saída e os tipos

- **Given** o histórico lido por inteiro
  **When** o comando termina
  **Then** o código é `0` sem nenhum achado e `1` com algum, também se ele só estiver numa versão apagada.
- **Given** qualquer falta do RF-04
  **When** o comando termina
  **Then** o código é `2`, mesmo que também haja um achado.
- **Given** a opção `--tipos`
  **When** ela é usada com `--historico`
  **Then** o efeito é o mesmo de uma pasta.

### RF-10 — Mostrar o andamento e parar

- **Given** um histórico grande num terminal
  **When** a pessoa espera
  **Then** vê que as versões estão sendo procuradas e, depois, quantas já foram analisadas e de quantas.
- **Given** uma análise em curso
  **When** a pessoa a interrompe com Ctrl+C
  **Then** o comando para com o código `130`, e nenhum processo do Git continua a rodar.

### Privacidade e segurança

### RF-11 — Nunca mostrar um valor nem quem fez o commit

- **Given** qualquer repositório
  **When** o comando roda, em texto, em JSON ou com falha
  **Then** nenhum valor de célula aparece, e tampouco o nome e o e-mail de quem fez o commit, a mensagem dele ou o nome de uma branch, de uma tag ou de um `stash`.
- **Given** um caminho do histórico com um dos dados procurados ou com caracteres de controle
  **When** ele é citado
  **Then** valem as regras dos caminhos de uma pasta.
- **Given** uma mensagem de erro do próprio Git
  **When** ele falha
  **Then** ela não é repetida, porque pode citar um caminho ou um endereço: a saída traz uma frase do comando.

### RF-12 — Não confiar no repositório

- **Given** um repositório cuja configuração manda rodar outro programa, como um filtro, um conversor de texto, um monitor de arquivos ou um hook
  **When** ele é analisado
  **Then** nenhum deles roda.
- **Given** um caminho ou um nome de branch que começa com hífen ou tem aspas, espaços ou quebras de linha
  **When** o repositório é analisado
  **Then** ele é tratado como nome, nunca como opção ou comando.

### Uso

### RF-13 — Explicar o que o resultado quer dizer

- **Given** a ajuda do comando
  **When** a pessoa a lê
  **Then** encontra a opção, o que ela alcança e o que fica de fora, também os submódulos.
- **Given** um achado que só está no histórico
  **When** a pessoa lê o fim da saída
  **Then** encontra que apagar o arquivo não o tira do repositório e onde ler o que fazer.
- **Given** a documentação da linha de comando
  **When** a pessoa a lê
  **Then** encontra como usar a opção, também num CI, que costuma fazer um clone raso; os campos novos do JSON; e um link para o guia do GitHub sobre a remoção de dados sensíveis de um repositório.

## Requisitos não-funcionais

### RNF-01 — Nada sai do computador e nada muda no repositório

A análise não usa a rede, nem pelo Git, e não grava nada: nem no repositório, nem num arquivo temporário. O comando só executa um programa, o `git`, e só para ler. O lint recusa qualquer outra execução no código de `cli/`.

### RNF-02 — Um motor só

As versões passam pelo mesmo motor, sem cópia e sem adaptação. O conteúdo de um commit dá o mesmo resultado que o mesmo arquivo numa pasta.

### RNF-03 — Nenhuma dependência

O pacote continua sem `dependencies`. O Git é o que está instalado no computador, e só esta opção precisa dele.

### RNF-04 — Versões e sistemas

A opção funciona nos mesmos sistemas e versões do Node que o resto do comando. A versão mínima do Git é a 2.39, e é documentada. Também nela o comando garante que ele não busca nada na rede.

### RNF-05 — Velocidade

Um repositório sintético de 10 mil commits, com 500 versões de CSV de mil linhas, é analisado em até 30 segundos, num notebook com 8 GB de memória.

### RNF-06 — Memória

A memória não cresce com o tamanho somado das versões, só com a lista delas e com os valores distintos guardados, que já têm limite. No histórico, a planilha XLSX sintética de 1 milhão de linhas é analisada com pico de até 1 GB, a mesma meta de uma pasta.

### RNF-07 — Nenhum dado de pessoa real

Os repositórios dos testes são montados na hora, numa pasta temporária, com dados inventados e as regras de CPF e CNPJ da fundação.

## Perguntas em aberto

Nenhuma.

## Decisões resolvidas

1. É uma opção, e não um subcomando: o comando não tem nenhum, e uma pasta chamada `historico` continua a poder ser indicada.
2. O comando usa o Git instalado. Ler o formato interno do repositório seria manter um segundo leitor inteiro, com os mesmos riscos de deixar algo passar.
3. O alcance são as branches, as tags e o `stash`. O que só o reflog alcança existe apenas naquele clone, e o Git acaba por apagá-lo.
4. O que conta é o conteúdo, e não o commit. Uma planilha que ficou igual por cem commits é uma versão só.
5. Só a versão mais recente com achado sai completa. Uma planilha atualizada toda semana encheria a tela com o mesmo resultado; quem precisa de todas as colunas de todas as versões usa o JSON.
6. A localização é o commit e a data. O autor e a mensagem são dados de alguém, e o hash basta para chegar a eles.
7. Um clone raso termina em `2`, embora seja o que muitos CIs fazem. Com `0`, o comando diria que o histórico está limpo sem o ter visto.
8. Não há intervalo de commits. Um resultado parcial pedido de propósito pode ser lido depois como se fosse do histórico inteiro.
9. O comando não remove nada. Reescrever o histórico afeta todos os clones e é irreversível: ele aponta para um guia, e a decisão é da pessoa.
10. A planilha do Git LFS não é lida nem quando já foi baixada. O conteúdo dela não está no histórico do Git, e um clone costuma ter só o das versões mais recentes.
11. Uma subpasta é recusada, em vez de valer pelo repositório inteiro ou só por ela. As duas leituras são razoáveis, e o comando não tem como saber qual a pessoa fez.

## Testes

- **O comando de verdade:** cada teste monta um repositório temporário com o Git, roda o comando num processo à parte e confere a saída padrão, a de erro e o código.
- **O alcance:** uma planilha apagada, uma movida, uma alterada, uma só numa branch, uma só numa tag, uma no `stash` e uma nascida num merge são achadas. Uma que só o reflog alcança não é, e a saída diz isso.
- **Nada passa por limpo:** o clone raso, o clone parcial, o ponteiro do Git LFS e o objeto danificado terminam em `2`. O controle positivo é o mesmo repositório inteiro, que termina em `0` ou `1`.
- **Nenhuma rede:** num clone parcial cuja origem está ao alcance, o conteúdo que falta continua a faltar depois da análise. O controle positivo confere que o Git, sem a trava, o buscaria.
- **Nada muda:** os arquivos do repositório são os mesmos, com o mesmo conteúdo, antes e depois.
- **Repositório hostil:** cada configuração que roda um programa aponta para um que deixa uma marca, e a marca não aparece. O controle positivo confere que ele a deixa quando o Git o chama.
- **Nenhum valor:** valores plantados nas células, nos caminhos, no autor, na mensagem e nos nomes de branch e de tag são procurados na saída em texto, em JSON e nas mensagens de erro. O controle positivo os acha no repositório.
- **A mesma resposta:** o mesmo arquivo, num commit e numa pasta, dá o mesmo resultado do motor.
- **À mão:** as medições de tempo e de memória, e o comando no Windows com nomes acentuados.
