---
feature: Reconhecimento de dados pessoais nas colunas de uma planilha, com a contagem de pessoas
status: concluído
date: 2026-12-23
related:
  - 001-fundacao/requirements.md
  - 002-leitor-de-planilhas/requirements.md
origin: concepção
---

# 003 — Reconhecimento de dados pessoais — Requisitos

## Contexto e problema

O Rastrodado responde em quais colunas de uma planilha há dado pessoal brasileiro e de quantas pessoas. O motor já abre a planilha e entrega as tabelas dela, e já confere os dígitos verificadores de um CPF ou de um CNPJ. Falta ligar as duas partes: nada nele olha os valores de uma coluna e diz o que ela guarda.

Julgar número a número não resolve. De cada 100 números quaisquer de 11 dígitos, cerca de 1 passa no cálculo do CPF, e uma coluna longa de códigos de pedido teria centenas de "CPFs". A coluna inteira dá a resposta que o valor sozinho não dá: se a maioria confere, não é coincidência.

O erro contrário também é caro. O CPF aparece onde o nome da coluna não o anuncia: no meio das observações, na razão social de um microempreendedor, no título acima da tabela. Aparece também estragado, sem o zero à esquerda que a planilha apagou, ou mascarado em parte.

E "de quantas pessoas" não é a soma do que foi achado. A mesma pessoa tem CPF, e-mail e telefone na mesma linha, repete-se em várias linhas e volta em outro arquivo.

## Objetivos

- **Um veredito por coluna:** que tipo de dado pessoal ela tem, em quantos valores, e se ela é daquele tipo ou só o traz no meio de outros valores.
- **Uma contagem de pessoas que se explica:** o total vem com a base usada para contar, sem somar a mesma pessoa duas vezes.
- **Vários arquivos, uma resposta:** quem está em mais de um arquivo conta uma vez.
- **Nenhuma tranquilidade falsa:** o resultado diz quais tipos procurou e o que não pôde ler.
- **Nenhum valor no resultado:** nem na contagem, nem no nome de uma coluna que seja, ela mesma, um dado.

## Não-objetivos

- A tela, a linha de comando e qualquer texto ou relatório para a pessoa ler.
- Reconhecer PIS, CNH, título de eleitor e cartão.
- Reconhecer nomes, endereços, datas de nascimento e dados sensíveis, como saúde e religião.
- Dizer se um documento existe, se está ativo ou de quem é.
- Descobrir que um CPF numa planilha e um e-mail em outra são da mesma pessoa.
- Mudar a leitura da planilha: o que o leitor entrega é a entrada desta spec.
- Trocar, mascarar ou apagar valores da planilha.

## Personas

- Como **pessoa que cuida de uma planilha e não programa**, quero saber quais colunas têm dado pessoal, inclusive as que não parecem ter, para decidir o que tirar antes de enviar o arquivo.
- Como **encarregado de dados (DPO)**, quero o número de pessoas e saber como ele foi contado, para informá-lo sem inflar nem esconder.
- Como **quem programa sobre o motor**, quero um resultado sem nenhum valor da planilha, para mostrá-lo ou gravá-lo sem criar outra cópia do dado.

## Requisitos funcionais

### Tipos

### RF-01 — Reconhecer CPF

- **Given** uma coluna de CPFs, com ou sem pontuação, gravados como texto ou como número
  **When** a planilha é analisada
  **Then** a coluna é listada como CPF, com quantos valores conferem.
- **Given** CPFs, CNPJs ou telefones em que um hífen, um espaço ou uma barra tipográficos estão no lugar dos do teclado
  **When** a planilha é analisada
  **Then** eles contam como os escritos com os do teclado.
- **Given** valores com formato de CPF e dígito verificador errado, ou com um algarismo só repetido
  **When** a planilha é analisada
  **Then** eles não contam como CPF.

### RF-02 — Reconhecer CNPJ, sem contá-lo como pessoa

- **Given** uma coluna de CNPJs, numéricos ou com letras, com ou sem pontuação
  **When** a planilha é analisada
  **Then** a coluna é listada como CNPJ, com a contagem própria, e nenhum CNPJ entra no total de pessoas.

### RF-03 — Reconhecer e-mail

- **Given** uma coluna de endereços de e-mail
  **When** a planilha é analisada
  **Then** a coluna é listada como e-mail, e o mesmo endereço em maiúsculas e em minúsculas conta como um.

### RF-04 — Reconhecer telefone

- **Given** uma coluna de telefones brasileiros com DDD, fixos ou celulares, com ou sem pontuação e com ou sem o código do país
  **When** a planilha é analisada
  **Then** a coluna é listada como telefone, e o mesmo número escrito de duas formas conta como um.
- **Given** uma coluna de celulares só com os 11 dígitos, dos quais alguns passam por acaso no cálculo do CPF
  **When** a planilha é analisada
  **Then** a coluna é listada como telefone, e não como CPF.
- **Given** uma coluna em que a maioria dos valores tem formato de telefone sem DDD
  **When** a planilha é analisada
  **Then** ela é listada como telefone só se o nome dela também indica telefone.
- **Given** uma coluna cujo nome indica telefone, com o ramal ou o final de outro número depois de cada um, como `3333-4444/5555`
  **When** a planilha é analisada
  **Then** ela é listada como telefone.
- **Given** uma coluna cujo nome indica telefone, com a maioria das células em "não informado" e as outras só com os algarismos de um telefone
  **When** a planilha é analisada
  **Then** ela é listada como tendo telefone no meio dos valores.

### RF-05 — Reconhecer o CPF e o CNPJ que perderam o zero à esquerda

- **Given** uma coluna em que a maioria dos valores é CPF, e outros só conferem com os zeros à esquerda de volta
  **When** a planilha é analisada
  **Then** esses também contam como CPF, e o resultado diz quantos foram recuperados.
- **Given** uma coluna em que a maioria dos valores é CNPJ, e outros só conferem com os zeros à esquerda de volta
  **When** a planilha é analisada
  **Then** vale o mesmo, com a contagem de CNPJ.
- **Given** uma coluna cujo nome anuncia CPF ou CNPJ, e em que a maioria dos valores só confere com os zeros à esquerda de volta
  **When** a planilha é analisada
  **Then** ela é listada como coluna daquele tipo, com todos eles contados como recuperados.
- **Given** um número curto que só conferiria com zeros à esquerda, numa coluna que não é de CPF nem de CNPJ, ou no meio de um texto
  **When** a planilha é analisada
  **Then** ele não conta como nenhum dos dois.
- **Given** o mesmo documento com o zero numa linha e sem ele em outra
  **When** os distintos são contados
  **Then** ele conta uma vez.

### RF-06 — Reconhecer o CPF mascarado

- **Given** uma coluna de CPFs com parte dos dígitos escondida, como `***.999.999-**` ou `999.***.***-99`
  **When** a planilha é analisada
  **Then** a coluna é listada como CPF mascarado, um tipo próprio, que não entra no total de pessoas.

### RF-07 — Dizer o que foi procurado

- **Given** qualquer planilha, com ou sem dado pessoal reconhecido
  **When** ela é analisada
  **Then** o resultado traz a lista dos tipos procurados, para que "nada encontrado" não seja lido como "não há dado pessoal".

### Veredito da coluna

### RF-08 — Julgar a coluna inteira

- **Given** uma coluna em que a maioria dos valores preenchidos é de um tipo, e os outros estão errados ou são de outra coisa
  **When** a planilha é analisada
  **Then** ela é listada como coluna daquele tipo, com quantos valores são do tipo e quantos estão preenchidos.
- **Given** uma coluna que mistura CPF e CNPJ, em que os dois juntos são a maioria
  **When** a planilha é analisada
  **Then** ela é listada com os dois tipos, cada um com a sua contagem.
- **Given** uma coluna oculta ou de uma aba oculta com dado pessoal
  **When** a planilha é analisada
  **Then** ela é listada como as outras, com a marca de oculta.
- **Given** uma célula além da última coluna do cabeçalho
  **When** a planilha é analisada
  **Then** a coluna dela é julgada do mesmo jeito, identificada pela posição.

### RF-09 — Achar o dado no meio dos valores

- **Given** uma coluna de texto livre em que poucas células trazem um CPF, um CNPJ ou um e-mail, sozinho ou no meio de uma frase
  **When** a planilha é analisada
  **Then** a coluna é listada como tendo aquele tipo no meio dos valores, um veredito diferente do de coluna daquele tipo, com quantos foram achados e os números das 100 primeiras linhas em que estão.
- **Given** um telefone no meio de uma frase
  **When** a planilha é analisada
  **Then** ele é achado se tem DDD e pontuação de telefone; sem um dos dois, não é.
- **Given** um telefone no meio de uma frase, com o DDD colado ao número e sem o `+55`, como `113333-4444`
  **When** a planilha é analisada
  **Then** ele não é achado, porque um código tem a mesma escrita; com o DDD separado ou entre parênteses, é.
- **Given** um número com letras e só com o hífen no meio de uma frase, como o de uma nota de empenho
  **When** a planilha é analisada
  **Then** ele não é achado como CNPJ; com a barra, é.
- **Given** um CPF mascarado, com a pontuação, no meio de uma frase
  **When** a planilha é analisada
  **Then** ele é achado do mesmo jeito, como CPF mascarado.
- **Given** uma coluna com 60% das células em "não informado" e 40% em CPFs sem pontuação
  **When** a planilha é analisada
  **Then** ela é listada como tendo CPF no meio dos valores, porque a maioria dos números de 11 dígitos dela confere.
- **Given** uma célula com dois CPFs na mesma frase
  **When** a planilha é analisada
  **Then** os dois são achados.

### RF-10 — Separar a coincidência

- **Given** uma coluna de códigos sem pontuação, em que poucos passam por acaso no cálculo do CPF ou do CNPJ
  **When** a planilha é analisada
  **Then** ela não é listada como tendo dado pessoal, nenhum desses números entra no total de pessoas, e o resultado traz quantas são as possíveis coincidências da coluna.

### RF-11 — Apontar o nome que os valores desmentem

- **Given** uma coluna cujo nome anuncia um dos tipos procurados, e cujos valores não são dele
  **When** a planilha é analisada
  **Then** ela não é listada como daquele tipo, e um aviso aponta a contradição, com a posição da coluna.
- **Given** uma coluna cujo nome cita o DDD, como `DDD_TEL`, e que só guarda o DDD
  **When** a planilha é analisada
  **Then** nenhum aviso aponta contradição com telefone.
- **Given** uma coluna de CPFs com um nome qualquer, ou sem nome
  **When** a planilha é analisada
  **Then** ela é listada como CPF: o nome não é condição.

### RF-12 — Procurar acima da tabela

- **Given** um título ou uma linha solta acima do cabeçalho, com um CPF, um CNPJ, um e-mail ou um telefone
  **When** a planilha é analisada
  **Then** o achado sai à parte das colunas, com o tipo, a quantidade e as linhas, e entra na contagem de pessoas pelas regras do RF-14.
- **Given** um cabeçalho em que o nome de uma coluna traz um desses dados
  **When** a planilha é analisada
  **Then** o achado sai do mesmo jeito, com a linha do cabeçalho, e o nome é omitido pelo RF-18.

### Contagem

### RF-13 — Contar valores distintos

- **Given** o mesmo CPF em várias linhas, em duas colunas ou em duas abas, com e sem pontuação
  **When** a planilha é analisada
  **Then** ele conta uma vez entre os CPFs distintos do arquivo, e cada coluna traz também os distintos dela.

### RF-14 — Contar pessoas por uma base declarada

- **Given** uma planilha com CPF, e-mail e telefone
  **When** as pessoas são contadas
  **Then** o total é o de CPFs distintos, e o resultado diz que a base foi o CPF.
- **Given** uma planilha sem CPF, com e-mail e telefone
  **When** as pessoas são contadas
  **Then** o total é o de e-mails distintos, com a base e-mail; sem e-mail, vale o telefone.
- **Given** uma planilha que só tem CPF mascarado ou CNPJ
  **When** as pessoas são contadas
  **Then** o resultado diz que não há base para contar pessoas, em vez de dizer zero.

### RF-15 — Contar as linhas que ficam fora da base

- **Given** uma planilha com a base CPF, em que algumas linhas trazem e-mail, telefone ou CPF mascarado, e nenhum CPF
  **When** as pessoas são contadas
  **Then** o resultado traz, ao lado do total, quantas linhas têm dado pessoal e não entraram nele.

### RF-16 — Somar vários arquivos

- **Given** dois ou mais arquivos com pessoas em comum
  **When** eles são analisados juntos
  **Then** cada arquivo tem o seu resultado, e o total do conjunto conta uma vez quem se repete.
- **Given** um arquivo com CPF e outro só com e-mail
  **When** eles são analisados juntos
  **Then** a base do conjunto é o CPF, e as linhas do segundo saem na contagem do RF-15.
- **Given** um arquivo recusado pelo leitor entre outros que ele lê
  **When** eles são analisados juntos
  **Then** os outros são analisados, e o resultado traz o motivo da recusa e diz que o total do conjunto não inclui o arquivo.

### Privacidade e avisos

### RF-17 — Nunca devolver um valor

- **Given** qualquer planilha, inclusive malformada
  **When** ela é analisada
  **Then** o resultado, os avisos e os erros trazem tipos, contagens e posições, e nenhum trecho de célula nem parte de um documento, de um e-mail ou de um telefone.

### RF-18 — Devolver o nome da coluna só quando é seguro

- **Given** uma coluna ou uma aba cujo nome contém um dado dos tipos procurados
  **When** a planilha é analisada
  **Then** o resultado traz só a posição dela, e diz que o nome foi omitido.
- **Given** uma tabela em que o leitor marcou o cabeçalho como incerto
  **When** ela é analisada
  **Then** nenhuma coluna traz o nome, só a posição, e o resultado diz o motivo.
- **Given** uma tabela com o cabeçalho achado e nomes comuns
  **When** ela é analisada
  **Then** cada coluna traz o nome e a posição.

### RF-19 — Levar adiante o que o leitor avisou

- **Given** uma planilha com avisos do leitor, ou com uma tabela incompleta
  **When** ela é analisada
  **Then** o resultado traz os mesmos avisos, e as contagens de uma tabela incompleta saem marcadas como parciais, também no total do arquivo e no do conjunto.

## Requisitos não-funcionais

### RNF-01 — Velocidade

Uma planilha XLSX sintética de 100 mil linhas e 7 colunas é lida e analisada em até 5 segundos, no Chrome, num notebook com 8 GB de memória.

### RNF-02 — Memória

Uma planilha XLSX sintética de 1 milhão de linhas e 7 colunas é lida e analisada até o fim com pico de até 1 GB no processo da aba, no mesmo notebook.

### RNF-03 — Acerto em planilhas reais

Em 50 CSVs públicos que o desenvolvimento não usou, no máximo 1 coluna em cada 20 listadas está errada. As colunas não listadas também são conferidas, pelo nome e pelo formato dos valores, e cada dado dos tipos procurados que tenha escapado é registrado como erro nas notas da spec.

### RNF-04 — O mesmo resultado no navegador e no Node

O reconhecimento mora em `public/js/motor/` e segue o isolamento da fundação: sem tela, sem API do Node, sem pacote. Funciona no Chrome 103, no Firefox 113 e no Safari 16.4 em diante, e no Node declarado em `engines`.

### RNF-05 — Nenhum limite escondido

Todo limite do reconhecimento tem o valor e o motivo na documentação da spec, e passar dele sempre produz um aviso.

### RNF-06 — Nenhum dado de pessoa real no repositório

Os testes usam dados inventados, e os CPFs e CNPJs válidos seguem as regras da fundação. Uma planilha real usada na conferência fica fora do repositório, e as notas da spec registram só contagens, sem nome de arquivo, de órgão nem conteúdo.

## Perguntas em aberto

Nenhuma.

## Decisões resolvidas

1. A spec entrega só o motor. A tela se desenha melhor sobre um resultado já definido.
2. PIS, CNH, título de eleitor e cartão ficam fora. PIS e CNH têm 11 dígitos, como o CPF, e o PIS e o cartão têm um só dígito verificador, que cerca de 1 em cada 10 números quaisquer acerta.
3. Nomes e endereços ficam fora, porque reconhecê-los pelo valor dá muito alarme falso.
4. O CNPJ é listado, porque quem cuida da planilha quer saber que ele está lá, mas identifica uma empresa e não conta como pessoa.
5. Os tipos não se somam no total de pessoas: a mesma pessoa contaria uma vez por tipo. O CPF vem primeiro na base porque é um por pessoa; e-mail e telefone podem ser compartilhados ou mais de um.
6. No conjunto de arquivos vale uma base só, pela mesma razão: somar CPFs de um arquivo com e-mails de outro contaria duas vezes quem está nos dois.
7. O zero à esquerda só volta quando a coluna confirma que é de CPF, porque completar qualquer número curto multiplicaria as coincidências. Se nenhum valor chegou inteiro, como numa lista de bancos, cujos CNPJs começam por zero, a confirmação vem do nome e da maioria que confere com os zeros, juntos.
8. O CPF mascarado fica fora do total, porque os dígitos visíveis podem ser os mesmos em mais de uma pessoa.
9. Há dois vereditos, coluna do tipo e tipo no meio dos valores, porque pedem ações diferentes: apagar a coluna ou revisar células.
10. A coincidência é contada em vez de calada, para o resultado não esconder uma escolha que o motor fez.
11. O nome da coluna nunca decide sozinho: ele pode estar errado, e a coluna mais perigosa é a que não se anuncia. No telefone sem DDD e no documento sem os zeros, ele e os valores são exigidos juntos.
12. Com o cabeçalho incerto, o nome é omitido, porque a primeira linha pode ser a de uma pessoa. O custo aceito é que algumas tabelas só de texto mostram a posição no lugar do nome.
13. O limite de 1 erro em 20 colunas listadas vale para arquivos inéditos, porque o acerto nos arquivos usados para ajustar as regras não diz nada sobre os outros.
14. O telefone no meio de uma frase precisa de DDD e de pontuação, porque 8 a 11 dígitos soltos podem ser qualquer código.
15. O CNPJ perde o zero à esquerda do mesmo jeito que o CPF, e é recuperado pela mesma regra.
16. O dado avulso vem com os números das linhas, porque sem eles a pessoa teria de procurar um CPF entre milhares de observações. O número da linha não expõe o valor.

## Testes

- **Unidade:** cada cenário dos RF-01 a RF-19, com valores montados no próprio teste, e cada teste visto falhando uma vez.
- **Ponta a ponta:** a mesma tabela em CSV e em XLSX, da leitura ao resultado, com o mesmo veredito e as mesmas contagens.
- **Nenhum valor na saída:** valores plantados na célula, no cabeçalho, no nome da aba e no título não aparecem no resultado. O controle positivo confere que a mesma busca os acha na entrada.
- **Navegadores:** as mesmas planilhas analisadas no Chromium, no Firefox e no WebKit, com o resultado do Node.
- **CSV reais, à mão:** a conferência do RNF-03.
- **Desempenho, à mão:** as medidas do RNF-01 e do RNF-02, com o resultado nas notas de implementação.
