---
feature: Página que analisa planilhas no navegador e mostra onde há dado pessoal e de quantas pessoas
status: concluído
date: 2026-12-23
related:
  - 001-fundacao/requirements.md
  - 002-leitor-de-planilhas/requirements.md
  - 003-reconhecimento-de-dados-pessoais/requirements.md
origin: concepção
---

# 004 — Página — Requisitos

## Contexto e problema

O motor já lê CSV e XLSX, diz quais colunas têm CPF, CNPJ, e-mail ou telefone e conta as pessoas. Só que ele é um módulo: para usá-lo, é preciso escrever código. Quem mais precisa da resposta, a pessoa que cuida da planilha e o encarregado de dados, não programa.

O resultado do motor também não se explica sozinho. Ele traz códigos, como `cabecalho-incerto` e `nome-contradito`, e posições. Falta a frase que diz o que aconteceu, o que isso muda na contagem e o que fazer a seguir.

E há a desconfiança, que é justa. Uma página que pede uma planilha cheia de dados de gente parece com as que a enviam a um servidor. Dizer que nada é enviado não basta: a pessoa precisa poder conferir.

## Objetivos

- **Da planilha à resposta sem instalar nada:** a pessoa abre a página, solta o arquivo e lê o resultado.
- **A resposta principal primeiro:** quantas pessoas, como elas foram contadas e em quais colunas está o dado.
- **Privacidade que se confere:** a página proíbe o envio pelo navegador e continua funcionando com a internet desligada.
- **Nenhum código sem tradução:** toda recusa e todo aviso do motor viram uma frase com o próximo passo.
- **Um resumo para levar:** o resultado sai em texto, sem nenhum valor da planilha.

## Não-objetivos

- Hospedagem, endereço público e cabeçalhos HTTP.
- Um texto pronto para a comunicação de incidente à ANPD, e qualquer conselho jurídico.
- A linha de comando e a análise de uma pasta inteira.
- Trocar, mascarar ou apagar valores da planilha.
- Mostrar o conteúdo da planilha, mesmo em parte.
- Baixar o resultado em arquivo ou em PDF.
- Abrir a página sem internet, do zero.
- Uma versão da página em outro idioma.
- Mudar o que o motor lê ou reconhece.

## Personas

- Como **pessoa que cuida de uma planilha e não programa**, quero soltar o arquivo e ver quais colunas têm dado pessoal, para decidir o que tirar antes de enviá-lo.
- Como **encarregado de dados (DPO)**, quero copiar um resumo com o total de pessoas, a forma de contar e o que não foi lido, para usá-lo no meu relatório sem copiar nenhum dado.
- Como **pessoa que desconfia da página**, quero ver um exemplo e conferir que nada é enviado antes de abrir um arquivo meu.

## Requisitos funcionais

### Antes de escolher o arquivo

### RF-01 — Dizer o que a página faz e que nada é enviado

- **Given** uma pessoa que chega à página
  **When** ela abre
  **Then** a página diz, antes do campo de escolha do arquivo, o que responde e que a planilha não sai do computador.
- **Given** a mesma pessoa, antes de qualquer análise
  **When** ela procura o que a página reconhece
  **Then** encontra os formatos lidos, os dados procurados e exemplos dos que não são procurados.
- **Given** uma pessoa que nunca ouviu falar da página
  **When** ela a percorre, antes de escolher um arquivo
  **Then** encontra como ela funciona, em três passos, em que situações usá-la, um trecho de resultado com dados fictícios e que é grátis e sem cadastro.

### RF-02 — Convidar a conferir

- **Given** a página aberta
  **When** a pessoa quer conferir que nada é enviado
  **Then** a página explica, sem termo técnico, como testar: desligar a internet e analisar a planilha assim mesmo; e traz o link do código-fonte.
- **Given** a página aberta e a internet desligada em seguida
  **When** a pessoa analisa uma planilha, cancela uma análise ou começa outra
  **Then** tudo funciona como antes.

### RF-03 — Ver um exemplo

- **Given** uma pessoa sem arquivo à mão
  **When** ela aciona "Ver com uma planilha de exemplo"
  **Then** uma planilha com dados fictícios passa pelo mesmo motor, e o resultado sai marcado como exemplo, também no resumo copiado.

### Escolher e analisar

### RF-04 — Escolher os arquivos

- **Given** a página aberta
  **When** a pessoa solta um ou mais arquivos nela, ou os escolhe pelo botão
  **Then** a análise de todos começa, sem outro passo.
- **Given** um arquivo solto fora da área indicada
  **When** a pessoa o larga em qualquer ponto da página
  **Then** ele é analisado do mesmo jeito, e o navegador não sai da página para abri-lo.
- **Given** uma pasta, ou algo que não é arquivo
  **When** a pessoa o solta na página
  **Then** ela diz que só analisa arquivos, e os arquivos soltos junto são analisados.

### RF-05 — Mostrar a espera

- **Given** uma análise em andamento
  **When** a pessoa olha a página
  **Then** vê qual arquivo está sendo lido e quantos são, como "2 de 3", sem porcentagem, e um botão "Cancelar".
- **Given** vários arquivos, com o primeiro já analisado
  **When** os outros ainda estão sendo lidos
  **Then** o resultado do primeiro já aparece, e o total do conjunto só aparece no fim.

### RF-06 — Cancelar

- **Given** uma análise em andamento
  **When** a pessoa aciona "Cancelar"
  **Then** a leitura para, nenhum resultado parcial fica na tela e a página volta ao começo, pronta para outro arquivo.

### RF-07 — Recomeçar

- **Given** um resultado na tela
  **When** a pessoa aciona "Analisar outros" ou solta outros arquivos
  **Then** o resultado anterior sai e a análise nova começa do zero, sem somar com a anterior.

### Resultado

### RF-08 — Dizer primeiro de quantas pessoas são os dados

- **Given** uma planilha com base para contar
  **When** o resultado aparece
  **Then** a primeira informação é o total de pessoas, seguida de como ele foi contado, como "pelos CPFs diferentes".
- **Given** um total parcial
  **When** o resultado aparece
  **Then** ele é escrito como "pelo menos" aquele número, com o motivo ao lado.
- **Given** linhas com dado pessoal que ficaram fora da base
  **When** o resultado aparece
  **Then** o número delas vem junto do total, com a explicação.
- **Given** uma planilha com dado reconhecido e sem base para contar, como a que só tem CNPJ ou CPF mascarado
  **When** o resultado aparece
  **Then** a página diz que não há como contar pessoas e por quê, e não mostra zero.

### RF-09 — Mostrar as colunas com dado pessoal

- **Given** colunas com dado reconhecido
  **When** o resultado aparece
  **Then** cada uma traz a letra que tem na planilha (A, B, C), o nome, o tipo de dado, quantos valores foram achados e se a coluna é do tipo ou só o traz no meio de outros valores.
- **Given** um dado no meio dos valores
  **When** a pessoa olha a coluna
  **Then** vê os números das linhas em que ele está; se a lista foi cortada nas 100 primeiras, a página diz.
- **Given** um CSV com números de linha no resultado
  **When** a pessoa os lê
  **Then** a página diz que são as linhas do arquivo, que podem diferir das do programa de planilhas quando uma célula tem quebra de linha.
- **Given** uma coluna com zeros à esquerda recuperados
  **When** a pessoa a olha
  **Then** a página diz quantos são e o que isso significa.
- **Given** um nome omitido pelo motor
  **When** a coluna ou a aba aparece
  **Then** ela é identificada pela posição, com o motivo da omissão.
- **Given** uma pasta de trabalho com várias abas, ou com partes ocultas
  **When** o resultado aparece
  **Then** as colunas vêm agrupadas por aba, e a coluna ou a aba oculta é marcada como oculta.
- **Given** um dado acima da tabela ou no próprio cabeçalho
  **When** o resultado aparece
  **Then** ele é mostrado à parte das colunas, com o tipo e as linhas.

### RF-10 — Dizer o próximo passo

- **Given** uma coluna inteira de um tipo
  **When** a pessoa a olha
  **Then** encontra uma orientação curta, como ver se a coluna precisa ir junto com o arquivo.
- **Given** um dado no meio dos valores
  **When** a pessoa olha a coluna
  **Then** a orientação é revisar as linhas citadas.
- **Given** qualquer orientação
  **When** ela é lida
  **Then** não afirma obrigação legal nem que o arquivo pode ser enviado.

### RF-11 — Mostrar o que foi olhado e não listado

- **Given** colunas sem dado reconhecido
  **When** o resultado aparece
  **Then** elas ficam recolhidas, com a quantidade à vista, e a pessoa pode abri-las.
- **Given** uma coluna com possíveis coincidências
  **When** a pessoa abre essa parte
  **Then** vê quantas são e por que não foram tomadas por documento.

### RF-12 — Nunca chamar a planilha de segura

- **Given** uma planilha em que nada foi reconhecido
  **When** o resultado aparece
  **Then** a página diz que não achou os dados que procura, lista quais são e avisa que nomes, endereços e outros dados não são procurados.
- **Given** qualquer resultado
  **When** ele é mostrado
  **Then** nenhum texto, cor ou ícone diz que a planilha está limpa, segura ou livre de dado pessoal.
- **Given** uma planilha em que nada foi reconhecido e que não foi lida inteira
  **When** o resultado aparece
  **Then** a página diz, junto da resposta, que faltou ler uma parte.

### RF-13 — Mostrar vários arquivos e o conjunto

- **Given** dois ou mais arquivos
  **When** a análise termina
  **Then** o total do conjunto vem primeiro, com a explicação de que quem se repete conta uma vez, e cada arquivo tem o seu resultado, com o nome dele.
- **Given** um arquivo só
  **When** a análise termina
  **Then** o total aparece uma vez, sem um conjunto à parte.

### Recusas e avisos

### RF-14 — Explicar a recusa

- **Given** um arquivo recusado pelo motor, por qualquer um dos motivos dele
  **When** o resultado aparece
  **Then** a página diz em uma frase por que não o leu e o que a pessoa pode fazer, como salvar o XLS antigo em XLSX ou tirar a senha.
- **Given** um arquivo recusado entre outros que foram lidos
  **When** o resultado aparece
  **Then** o total do conjunto diz que não o inclui.
- **Given** só arquivos recusados
  **When** a análise termina
  **Then** a página mostra os motivos e nenhum total.

### RF-15 — Explicar os avisos

- **Given** qualquer aviso do motor
  **When** o resultado aparece
  **Then** ele vira uma frase em português, com a aba, a coluna ou as linhas a que se refere, sem código interno.
- **Given** um aviso de que falta parte da planilha
  **When** o resultado aparece
  **Then** ele fica junto do total que afeta, separado dos avisos em que nada se perdeu.

### RF-16 — Falhar às claras

- **Given** um erro inesperado durante a análise, ou uma análise encerrada pelo navegador
  **When** ele acontece
  **Then** a página diz que a análise não terminou, não mostra um resultado pela metade como se fosse inteiro e permite tentar de novo.
- **Given** um navegador sem o que a página precisa, ou com JavaScript desligado
  **When** ela abre
  **Then** diz que não funciona ali e em quais navegadores funciona.

### Levar o resultado

### RF-17 — Copiar o resumo

- **Given** um resultado na tela
  **When** a pessoa aciona "Copiar resumo"
  **Then** a área de transferência recebe um texto com os arquivos, o total de pessoas e a base da contagem, as linhas fora dela, as colunas com dado e o tipo de cada uma, os avisos, as recusas, os dados procurados e a ressalva de que outros não são procurados; e a página confirma a cópia.
- **Given** um arquivo cujo nome contém um dos dados procurados
  **When** o resumo é copiado
  **Then** o nome é trocado pela posição, como "arquivo 1", e o texto diz que ele foi omitido.
- **Given** um navegador que recusa a cópia
  **When** a pessoa aciona o botão
  **Then** a página mostra o mesmo texto, pronto para ser selecionado e copiado à mão.

### RF-18 — Nunca mostrar um valor

- **Given** qualquer planilha, inclusive malformada
  **When** ela é analisada
  **Then** nenhum valor de célula aparece na página, no resumo, no título da aba do navegador nem no endereço.
- **Given** um nome de coluna, de aba ou de arquivo com marcação HTML, muito longo ou com caracteres que invertem a ordem do texto
  **When** ele é mostrado
  **Then** aparece como texto comum, sem executar nada, sem quebrar o leiaute e sem trocar de lugar o texto em volta.

### Marca e documentação

### RF-19 — Ter ícone e imagem social

- **Given** a página aberta, ou o link dela colado numa rede social ou num mensageiro
  **When** o navegador ou o serviço procura a identidade dela
  **Then** encontra o ícone do projeto, o título, a descrição e a imagem social, todos servidos pela própria página.
- **Given** a página guardada na tela inicial de um celular ou aberta num navegador que não lê ícone em SVG
  **When** o sistema procura o ícone
  **Then** encontra uma imagem do tamanho que ele pede, legível também quando o sistema a recorta em círculo.
- **Given** uma pessoa que recebe o link numa conversa
  **When** olha a imagem social
  **Then** entende o que a página responde e que o arquivo não é enviado, sem precisar abri-la.

### RF-20 — Documentar a página

- **Given** alguém que abre o repositório
  **When** lê um dos dois README
  **Then** encontra como usar a página, como abri-la a partir de um clone, uma demonstração com dados inventados e o que ela não faz.

### RF-21 — Dizer que um endereço não existe

- **Given** um endereço da página que não existe
  **When** o servidor responde com a página de erro
  **Then** ela diz que o endereço não foi encontrado e leva de volta à análise, com o mesmo desenho e também sem JavaScript.

## Requisitos não-funcionais

### RNF-01 — Nada sai do computador e nada fica guardado

A página só carrega arquivos da própria origem e, depois de aberta, não faz nenhuma requisição. A CSP dela, na própria página, proíbe conexão, envio de formulário e recurso de outra origem. A mesma proibição vale para a parte que lê a planilha, fora da tela. Nada é gravado no navegador, e não há medição de visitas. A única saída do resultado é a cópia que a pessoa aciona.

### RNF-02 — Nenhuma navegação montada pelo código

O lint recusa, em `public/**`, a navegação feita pelo código (`location`, `window.open` e os parecidos), porque a CSP não a barra e um endereço pode levar um dado. Os links para fora são fixos no HTML.

### RNF-03 — Velocidade

Uma planilha XLSX sintética de 100 mil linhas e 7 colunas vai da escolha ao resultado na tela em até 5 segundos, no Chrome, num notebook com 8 GB de memória.

### RNF-04 — Memória

Uma planilha XLSX sintética de 1 milhão de linhas e 7 colunas é analisada na página até o fim com pico de até 1 GB no processo da aba, no mesmo notebook.

### RNF-05 — A página não trava

Durante a análise dessa planilha de 1 milhão de linhas, a página continua respondendo, e "Cancelar" a devolve ao começo em até 1 segundo. Um resultado com 16.384 colunas numa aba, o máximo do leitor, também é mostrado sem travar.

### RNF-06 — Acessível

A página atende à WCAG 2.2 nível AA e se usa por inteiro pelo teclado, com foco visível. O leitor de tela anuncia o começo, o fim, o cancelamento e a falha da análise, e a confirmação da cópia. Nenhuma informação depende só da cor. A página respeita `prefers-reduced-motion` e continua legível com `forced-colors`.

### RNF-07 — Temas pelo sistema

A página segue o tema claro ou escuro do sistema, sem botão nem preferência guardada.

### RNF-08 — Navegadores e larguras

A página funciona no Chrome 123, no Firefox 120 e no Safari 17.5 em diante, no celular e no computador, de 360 px de largura em diante, sem rolagem horizontal.

### RNF-09 — Sem build e sem dependência

O navegador executa os arquivos de `public/` como estão no repositório, em qualquer servidor estático. Nenhum pacote entra em `dependencies`.

### RNF-10 — Linguagem para quem não programa

Os textos são em português do Brasil e não usam termo técnico sem explicá-lo. Nenhum código interno do motor chega à tela nem ao resumo.

### RNF-11 — Igual ao desenho de referência

A página segue o desenho de referência registrado no `design.md` desta spec, a 390 e 1280 px, nos dois temas, elemento por elemento.

### RNF-12 — Nenhum dado de pessoa real

O exemplo e a demonstração do README usam dados inventados, e os CPFs e CNPJs válidos seguem as regras da fundação.

## Perguntas em aberto

Nenhuma.

## Decisões resolvidas

1. A hospedagem fica fora. A página funciona em qualquer servidor estático, e a CSP vai nela mesma.
2. O texto para a ANPD fica fora. A comunicação pede informações que uma planilha não dá, como quantos dos titulares são crianças, adolescentes ou idosos, e um resumo parcial apresentado como pronto enganaria. A [spec 006](../006-comunicacao-de-incidente/requirements.md) criou depois um texto de apoio ao preenchimento, e não a comunicação pronta: o que a planilha não responde aparece nele como pergunta.
3. O resultado sai por cópia de texto, sem arquivo para baixar: o texto serve a um e-mail, a um relatório ou a um chamado, e não deixa outro arquivo no computador.
4. O nome do arquivo entra no resumo, porque sem ele o encarregado não sabe de qual planilha se trata. Ele só é omitido quando contém um dos dados procurados. Na tela, aparece como é: foi a própria pessoa que acabou de escolher o arquivo.
5. Os arquivos são analisados todos de uma vez, sem acrescentar um ao resultado pronto. O total do conjunto conta uma vez quem se repete, e para isso o motor precisa ler todos na mesma análise.
6. A espera não mostra porcentagem. A planilha comum termina em poucos segundos, e o motor não informa o andamento dentro de um arquivo.
7. O cancelamento descarta tudo, também os arquivos já analisados: um total a que faltam arquivos por escolha da pessoa se confundiria com o parcial por falha de leitura.
8. O exemplo passa pelo mesmo motor, em vez de mostrar um resultado pronto, para que ele nunca diga algo que a página não faria.
9. A página não abre sem internet do zero. Isso exigiria guardar os arquivos dela no navegador e liberar rede no código, e as duas coisas são proibidas pela fundação.
10. A coluna é identificada pela letra, porque é assim que ela aparece no programa de planilhas.
11. A orientação sobre cada achado é prática e curta. O que a lei exige depende de quem usa o dado e para quê, e a planilha não mostra isso.
12. Os navegadores mínimos da página são mais novos que os do motor: Chrome 123, Firefox 120 e Safari 17.5, as primeiras versões com `light-dark()`, que dá a cada cor o par do tema claro e do escuro sem repetir a folha de estilo. São de novembro de 2023 a maio de 2024. O motor continua a funcionar no Chrome 103, no Firefox 113 e no Safari 16.4.
13. A proibição de envio vale também onde a planilha é lida, e não só na página: a leitura roda fora da tela, num lugar que não segue a CSP da página por conta própria.

## Testes

- **Unidade:** a tradução do resultado em frases e o texto do resumo, com um caso para cada motivo de recusa e cada aviso do motor. Um código novo no motor sem frase na página reprova.
- **Guardas:** o lint recusa cada forma de navegação do RNF-02, com um caso aceito como controle. A CSP da página é conferida diretiva por diretiva, e o navegador tem de barrar uma tentativa de envio feita de onde a planilha é lida.
- **Navegadores:** no Chromium, no Firefox e no WebKit, da escolha do arquivo ao resumo copiado: um e vários arquivos, recusa, cancelamento, recomeço, falha, exemplo e página de erro. O teste registra as requisições e espera nenhuma depois de a página abrir, também com a rede desligada.
- **Nenhum valor na tela:** valores plantados na célula, no cabeçalho e no nome da aba são procurados na página e no resumo, e o plantado no nome do arquivo, só no resumo. O controle positivo confere que a mesma busca os acha na entrada.
- **Texto hostil:** nomes com marcação, muito longos e com inversão de texto, na tela e no resumo.
- **Acessibilidade:** uma varredura automática nos dois temas e em cada estado da página; à mão, o teclado e um leitor de tela.
- **À mão:** as medidas do RNF-03 ao RNF-05, um celular real e a comparação com o desenho de referência.
