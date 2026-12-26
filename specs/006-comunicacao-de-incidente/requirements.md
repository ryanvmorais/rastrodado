---
feature: Texto de apoio que leva o resultado da análise aos campos da comunicação de incidente à ANPD
status: em andamento
date: 2026-12-25
related:
  - 003-reconhecimento-de-dados-pessoais/requirements.md
  - 004-pagina/requirements.md
origin: concepção
---

# 006 — Comunicação de incidente — Requisitos

## Contexto e problema

Quando uma planilha com dados de pessoas vaza, é perdida ou vai para o destinatário errado, quem responde por ela pode ter de comunicar o incidente à Agência Nacional de Proteção de Dados (ANPD). O formulário pergunta quais tipos de dados foram afetados e quantos são os titulares, isto é, as pessoas a quem os dados se referem.

A página já sabe uma parte disso, mas a entrega com outras palavras. "Copiar resumo" fala em colunas, CPF e telefone; o formulário fala em "Número de documentos de identificação oficial", "Dados de contato" e "Total de titulares afetados". Quem preenche precisa traduzir um no outro, com pressa.

A tradução também tem um risco. A planilha responde a poucas perguntas do formulário, e um texto parcial que parecesse pronto enganaria. Foi por isso que a spec 004 o deixou de fora. Ele só ajuda se disser, no próprio texto, o que a planilha não responde.

### O que o formulário pergunta e a análise responde

O formulário conferido é o Formulário de Comunicação de Incidente de Segurança com Dados Pessoais, publicado pela ANPD em DOCX, na versão salva em 26 de setembro de 2025 e lida em 25 de dezembro de 2026. As exigências vêm do art. 6º do regulamento aprovado pela Resolução CD/ANPD nº 15, de 24 de abril de 2024.

| Pergunta do formulário                                                                      | O que a análise sabe                                                               |
| ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Quais os demais tipos de dados pessoais violados?                                           | CPF está em "documentos de identificação oficial"; e-mail e telefone, em "contato" |
| Descreva os tipos de dados pessoais não sensíveis violados                                  | Os tipos achados, em que colunas e quantos                                         |
| Qual a quantidade aproximada de titulares afetados pelo incidente? (total)                  | As pessoas distintas, se os arquivos analisados forem os afetados                  |
| Crianças e/ou adolescentes; outros titulares vulneráveis                                    | Nada                                                                               |
| Tipos de dados sensíveis; categorias de titulares                                           | Nada                                                                               |
| Número total de titulares cujos dados são tratados nas atividades afetadas                  | Nada: a planilha pode ser só uma parte da atividade                                |
| Controlador, encarregado, datas, causa, consequências, medidas de segurança e outros blocos | Nada                                                                               |

## Objetivos

- **Do resultado ao campo certo:** a pessoa recebe as respostas que a planilha dá, com as palavras e na ordem do formulário.
- **Nada parece pronto sem estar:** o texto se apresenta como apoio ao preenchimento e lista as perguntas sobre dados e titulares que ficam com a pessoa.
- **Um número que se explica:** o total de titulares vem com a forma de contar, a condição para valer e o que pode faltar nele.
- **Nenhum dado a mais em circulação:** o texto não traz nenhum valor da planilha, como o resumo.

## Não-objetivos

- Uma comunicação pronta, o preenchimento do formulário da ANPD ou o envio dele.
- Pedir à pessoa dados do incidente, do controlador ou do encarregado.
- Dizer se o incidente deve ser comunicado, em que prazo ou qual é o risco, e qualquer conselho jurídico.
- O aviso aos titulares e o registro interno do incidente.
- Escolher, dentro do resultado, quais arquivos ou colunas foram afetados.
- Reconhecer outros dados, como nome, endereço ou dado de saúde.
- Baixar o texto em arquivo.
- Mudar o "Copiar resumo".

## Personas

- Como **encarregado de dados (DPO)**, quero levar o que a planilha responde para os campos do formulário da ANPD, para não errar na tradução nem copiar um dado de pessoa.
- Como **pessoa que cuida de uma planilha que vazou e nunca fez uma comunicação**, quero saber quais perguntas sobre os dados eu ainda preciso responder, para não achar que a planilha já respondeu a todas.

## Requisitos funcionais

### Obter o texto

### RF-01 — Oferecer o apoio a partir do resultado

- **Given** um resultado na tela com pelo menos um dado encontrado
  **When** a pessoa procura o que fazer com ele
  **Then** encontra uma opção de apoio à comunicação de incidente à ANPD, separada de "Copiar resumo", com um nome que não promete uma comunicação pronta.
- **Given** vários arquivos em análise
  **When** o total do conjunto ainda não saiu
  **Then** a opção não aparece, porque o número ainda pode mudar.
- **Given** um resultado em que nenhum dos dados procurados foi encontrado
  **When** a pessoa olha a página
  **Then** a opção não aparece.
- **Given** uma pessoa que só quer o resumo
  **When** aciona "Copiar resumo"
  **Then** recebe o mesmo texto de antes, sem nada sobre a ANPD.

### RF-02 — Copiar o texto

- **Given** um resultado com a opção
  **When** a pessoa copia o texto de apoio
  **Then** a área de transferência o recebe em texto simples, e a página confirma a cópia.
- **Given** um navegador que recusa a cópia
  **When** a pessoa tenta copiar
  **Then** a página mostra o mesmo texto, pronto para ser selecionado e copiado à mão.

### O que o texto responde

### RF-03 — Apresentar-se como apoio

- **Given** qualquer texto de apoio
  **When** alguém o lê, mesmo longe da página
  **Then** o começo diz que ele ajuda a preencher uma parte do formulário e não é a comunicação, e que só vale se os arquivos analisados forem os que o incidente afetou.
- **Given** um texto sobre um ou mais arquivos
  **When** a pessoa o lê
  **Then** ele diz quais foram, com a mesma regra do resumo para o nome que contém um dos dados procurados.

### RF-04 — Dizer quais tipos de dados marcar

- **Given** CPF, e-mail ou telefone no resultado, em coluna própria, no meio de outros valores ou fora das linhas da tabela
  **When** o texto é montado
  **Then** ele traz a pergunta sobre os demais tipos de dados e as opções que correspondem ao que foi achado, com o rótulo do formulário: "Número de documentos de identificação oficial" para CPF e "Dados de contato" para e-mail e telefone.
- **Given** CPF mascarado, isto é, com uma parte escondida, no resultado
  **When** o texto é montado
  **Then** ele corresponde à mesma opção do CPF completo, a descrição diz que ele está mascarado, e o texto deixa com a pessoa a pergunta do formulário sobre a proteção que impossibilitaria identificar os titulares.
- **Given** uma opção do formulário que a análise não procura
  **When** o texto é montado
  **Then** ele não a dá como ausente: diz que ela não foi procurada e que a pessoa precisa conferir.

### RF-05 — Descrever os dados encontrados

- **Given** dados encontrados em uma ou mais colunas
  **When** o texto é montado
  **Then** ele traz uma descrição para o campo dos dados não sensíveis, com cada tipo, quantos são e em que arquivo, aba e coluna estão.
- **Given** CNPJ no resultado
  **When** o texto é montado
  **Then** ele aparece na descrição, não corresponde a nenhuma opção e não entra no total de titulares; e o texto avisa que o CNPJ de um MEI ou de um empresário individual está ligado a uma pessoa.

### RF-06 — Dizer quantos são os titulares

- **Given** um resultado com total de pessoas
  **When** o texto é montado
  **Then** ele traz o total para o campo "Total de titulares afetados" e diz por qual dado as pessoas foram contadas: CPF, e-mail ou telefone.
- **Given** um total a que pode faltar algo
  **When** o texto é montado
  **Then** o número vem como "pelo menos".
- **Given** linhas com dado pessoal que ficaram fora da contagem
  **When** o texto é montado
  **Then** ele diz quantas são e que pode haver mais gente nelas.
- **Given** dados encontrados, mas nenhum que sirva para contar pessoas
  **When** o texto é montado
  **Then** o campo fica sem número, e o texto diz por quê.

### RF-07 — Dizer o que não foi lido

- **Given** um arquivo recusado, ou uma parte de um arquivo que não foi lida
  **When** o texto é montado
  **Then** ele diz o que faltou ler e que ali pode haver outros tipos de dados e outros titulares.

### O que o texto não responde

### RF-08 — Listar o que falta responder

- **Given** qualquer texto de apoio
  **When** a pessoa chega ao fim das respostas
  **Then** encontra as perguntas sobre dados e titulares que a planilha não responde: os dados sensíveis, os outros tipos de dados, o total de titulares das atividades afetadas, as crianças e os adolescentes, os idosos e outros titulares vulneráveis, e as categorias de titulares com a quantidade de cada uma.
- **Given** o mesmo texto
  **When** a pessoa procura o resto do formulário
  **Then** uma linha diz que as outras partes, como datas, causa, riscos e medidas, também dependem dela.

### RF-09 — Levar à fonte oficial

- **Given** o texto de apoio
  **When** a pessoa quer conferir o formulário ou as regras
  **Then** o texto traz o endereço da página da ANPD sobre a comunicação de incidentes e a data em que o formulário foi conferido, e avisa que ele pode ter mudado.
- **Given** a página com a opção de apoio
  **When** a pessoa quer ir à ANPD
  **Then** encontra o link para a mesma página oficial.
- **Given** a página ou o texto
  **When** a pessoa procura o prazo ou se precisa comunicar
  **Then** nenhum dos dois responde: os dois a mandam à página oficial.

### RF-10 — Servir também ao registro interno

- **Given** o texto de apoio
  **When** a pessoa o lê até o fim
  **Then** uma linha diz que os tipos de dados e o número de titulares também servem ao registro interno do incidente, que o regulamento pede mesmo quando não há comunicação.

### Exemplo, começo da página e documentação

### RF-11 — Marcar o texto do exemplo

- **Given** o resultado da planilha de exemplo
  **When** a pessoa copia o texto de apoio
  **Then** o título dele diz que a planilha é de exemplo.

### RF-12 — Documentar o apoio

- **Given** alguém que abre o repositório
  **When** lê um dos dois README
  **Then** encontra o que o texto de apoio responde, o que ele não responde e que não substitui a comunicação nem orientação jurídica.

### RF-13 — Dizer no começo que o apoio existe

- **Given** uma pessoa que chega à página depois de um envio errado, sem ter analisado nada
  **When** lê "Quando usar"
  **Then** descobre que a página também mostra o que responder no formulário da ANPD sobre os dados.

## Requisitos não-funcionais

### RNF-01 — Nenhum valor da planilha

O texto de apoio segue a regra do resumo: nenhum valor de célula aparece nele, e um nome de coluna, de aba ou de arquivo que contenha um dos dados procurados é omitido.

### RNF-02 — Nada sai do computador e nada fica guardado

Montar e copiar o texto não faz nenhuma requisição e não grava nada, também sem internet. O link para a ANPD é fixo no HTML e não leva nenhum dado do resultado no endereço.

### RNF-03 — Os rótulos são os do formulário

Cada pergunta e cada opção citadas no texto estão escritas como no formulário conferido, para a pessoa as achar pela busca. A data da conferência muda junto com os rótulos.

### RNF-04 — Linguagem para quem não programa nem é da área jurídica

O texto é em português do Brasil e explica "titular" na primeira vez em que usa a palavra. Nenhum código interno do motor aparece nele.

### RNF-05 — Acessível

A opção, o texto e a confirmação da cópia atendem à WCAG 2.2 nível AA e se usam por inteiro pelo teclado. O leitor de tela anuncia a confirmação.

### RNF-06 — Igual ao desenho de referência

O que a página ganha segue o desenho de referência registrado no `design.md` desta spec, a 390 e 1280 px, nos dois temas, elemento por elemento.

## Perguntas em aberto

Nenhuma.

## Decisões resolvidas

1. O texto é um apoio ao preenchimento, e não uma comunicação pronta. Isso responde ao motivo pelo qual a spec 004 o deixou de fora: o que a planilha não responde aparece no próprio texto.
2. A lista do que falta traz só as perguntas sobre dados e titulares, porque são essas que a pessoa poderia julgar respondidas pela planilha. O resto do formulário cabe numa linha.
3. O total de titulares vem sempre com a forma de contar e com a condição de os arquivos serem os afetados. A página conta quem está na planilha, e só a pessoa sabe o que foi exposto.
4. Não há como desmarcar arquivos ou colunas. Quem quer outro recorte analisa só os arquivos afetados; desmarcar exigiria contar as pessoas de novo e mais uma tela.
5. O CNPJ fica na descrição, sem opção marcada e fora do total. O formulário não tem opção para ele, e a contagem de pessoas já não o usa.
6. O prazo e a obrigação de comunicar ficam fora. Os dois dependem do caso e podem mudar, e uma regra vencida na página prejudicaria quem confiasse nela.
7. O aviso aos titulares e o registro interno ficam fora. O registro ganha só uma linha, porque pede os mesmos tipos de dados e o mesmo número de titulares.
8. Os idosos entram na lista do que falta, embora o formulário não tenha um campo só para eles: o art. 6º do regulamento pede que sejam discriminados, quando for o caso.
9. O CPF mascarado leva à mesma opção do completo, porque continua a ser parte do número de um documento. Se a máscara impossibilitava identificar as pessoas é outra pergunta do formulário, que depende do que mais havia na planilha.
10. Sem nenhum dado encontrado, a opção não aparece. O texto sairia sem nenhuma resposta e poderia ser lido como prova de que não há dado pessoal.
11. O texto é copiado inteiro, e não campo a campo. Uma resposta copiada sozinha perderia as ressalvas, como "pelo menos" e a condição de os arquivos serem os afetados.
12. O começo da página menciona o apoio em "Quando usar", porque a opção só aparece depois de uma análise, e quem mais precisa dela é quem acabou de ter um incidente.

## Testes

- **Unidade:** o texto de cada combinação de tipos achados, com e sem total, com total parcial, com linhas fora da conta, com CNPJ, com arquivo recusado e com vários arquivos. Um tipo novo no motor sem lugar no texto reprova.
- **O que falta responder:** o teste confere que nenhuma pergunta do RF-08 some do texto, qualquer que seja o resultado.
- **Nenhum valor:** valores plantados na célula, no cabeçalho, no nome da aba e no do arquivo são procurados no texto. O controle positivo confere que a mesma busca os acha na entrada.
- **O resumo não muda:** os testes do "Copiar resumo" continuam passando sem alteração.
- **Navegadores:** no Chromium, no Firefox e no WebKit, do resultado ao texto copiado, com a cópia recusada, com o exemplo e sem nenhuma requisição.
- **Acessibilidade:** a varredura automática nos dois temas, com a opção na tela; à mão, o teclado e um leitor de tela.
- **À mão:** os rótulos comparados com o formulário da ANPD e a página com o desenho de referência.
