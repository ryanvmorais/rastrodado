---
feature: Texto de apoio que leva o resultado da análise aos campos da comunicação de incidente à ANPD
status: concluído
date: 2026-12-25
related:
  - 006-comunicacao-de-incidente/requirements.md
  - 004-pagina/design.md
  - 003-reconhecimento-de-dados-pessoais/design.md
origin: concepção
---

# 006 — Comunicação de incidente — Design

## Visão geral da abordagem

O motor não muda. Um módulo novo, sem tela, recebe o resultado que a página já tem e o transforma num conteúdo: o que marcar, a descrição, o total de titulares, o que não foi lido e o que falta responder. Nenhum código interno do motor chega ao texto (RNF-04). Desse mesmo conteúdo saem a tela e o texto copiado, para que um nunca diga o que o outro não diz.

Na tela, o apoio é uma lista que abre, logo depois da faixa violeta e antes das tabelas. Fechada, é uma pergunta e um convite. Aberta, mostra lado a lado o que a planilha responde e o que falta a pessoa responder, com o botão de copiar no alto.

## Layout de módulos / componentes

```text
public/
  index.html                    o link da ANPD, à espera no HTML, e a frase nova de "Quando usar"
  css/site.css                  o desenho da lista que abre
  js/pagina/
    comunicacao.js              novo: o conteúdo do apoio e o texto copiado, sem tocar na tela
    telas.js                    monta a lista a partir do conteúdo
    pagina.js                   põe a lista no resultado e copia o texto
    nomes-de-fora.js            passa a escrever também o nome do arquivo, que o resumo já escrevia
    resumo.js                   usa o nome do arquivo de lá; o texto dele não muda
test/
  pagina/comunicacao.test.js    novo: o conteúdo e o texto, no Node
  pagina/html.test.js           o link da ANPD entre os que podem sair da página
  navegadores/pagina.navegador.js   o link da ANPD escondido, sem JavaScript
  navegadores/pagina-analise.navegador.js   a lista na página inteira, nos três navegadores
```

A [spec 007](../007-linha-de-comando/design.md) levou o `nomes-de-fora.js` e o `resumo.js` para `public/js/textos/`, e os testes deles para `test/textos/`. Os textos não mudaram.

Mudam também os dois README, as imagens de `docs/imagens/`, `CLAUDE.md`, `specs/README.md` e, com uma anotação, os requisitos e o design da spec 004.

## Modelo de dados

O conteúdo é um objeto simples, montado de uma vez no fim da análise:

| Campo       | Tipo                                                      | O que traz                                                                                      |
| ----------- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `titulo`    | `string`                                                  | o título do texto copiado, que diz se a planilha é a de exemplo                                 |
| `ressalva`  | `string`                                                  | que é um apoio, e a condição para valer                                                         |
| `arquivos`  | `string[]`                                                | os nomes, já preparados, com a posição no lugar do que foi omitido                              |
| `opcoes`    | `{ rotulo: string, tipos: Tipo[] }[]`                     | as opções do formulário a marcar, e os tipos que levam a cada uma                               |
| `descricao` | `{ tipo: Tipo, quantos: number, lugares: Trecho[][] }[]`  | cada tipo achado, com o total e os lugares; o nome que vem de fora fica separado do resto       |
| `titulares` | `{ total: string, contagem: string, linhasFora: string }` | a resposta de "Total de titulares afetados" e como ela foi contada, ou por que não há um número |
| `naoLidos`  | `Trecho[][]`                                              | os arquivos recusados e as partes que não foram lidas; vazio se tudo foi lido                   |
| `falta`     | `{ pergunta: string, ajuda: string }[]`                   | as perguntas que ficam com a pessoa, na ordem do formulário                                     |

`Tipo` e `Trecho` são os que a página já usa. `linhasFora` é `null` quando nenhuma linha ficou fora da conta. Sem nenhum achado, não há conteúdo: a função devolve `null`, e a lista não é montada (RF-01).

## Componentes

### Conteúdo (`comunicacao.js`)

Percorre os achados de cada arquivo, aba e coluna, também os de fora das linhas da tabela, e os junta por tipo (RF-05). Uma tabela diz, para cada tipo do motor, a opção do formulário ou que não há nenhuma, como no CNPJ (RF-04). Ela é tipada pelos tipos do motor: um tipo novo sem lugar nela reprova no `tsc`.

O total, a base da contagem, as linhas fora dela e o motivo de não haver um número são as frases que o `frases.js` já tem (RF-06). O que não foi lido vem das frases das recusas e das partes que faltaram (RF-07).

Os rótulos do formulário, a data em que ele foi conferido e o endereço da ANPD ficam juntos no alto do módulo (RNF-03).

### Texto copiado (`comunicacao.js`)

Escreve o conteúdo em texto simples, com os títulos das partes em maiúsculas e listas com hífen, para continuar legível num e-mail ou num editor (RF-02). O título diz quando a planilha é a de exemplo (RF-11), e as duas últimas linhas falam do registro interno (RF-10) e da página da ANPD (RF-09).

### Lista que abre (`telas.js`)

Um `details`, a mesma peça da lista das colunas sem achado. O título é um `h2` dentro do `summary`. O miolo só é montado na primeira vez que a pessoa a abre, e os lugares de cada tipo entram em blocos, como as linhas das tabelas: uma planilha pode ter 16.384 colunas com achado (RNF-05 da spec 004).

Com um arquivo só, a lista entra com o resultado. Com vários, entra no começo do corpo quando o total substitui o andamento (RF-01).

### Cópia (`pagina.js`)

A função que copia o resumo passa a receber o texto, a fileira de botões que responde e as frases da resposta. Assim, as duas cópias se comportam igual: a confirmação aparece ao lado do botão acionado, o leitor de tela a ouve e, se o navegador recusa, o texto surge num campo (RF-02). Os dois campos têm `id` próprios e podem estar abertos ao mesmo tempo.

### Link da ANPD (`index.html`)

Espera escondido no HTML, como o de recarregar a página, e o `pagina.js` o põe dentro da lista (RF-09, RNF-02). Abre em outra aba, com o aviso para leitor de tela.

### Nomes (`nomes-de-fora.js`)

A regra que troca pela posição o nome de arquivo que contém um dos dados procurados sai do `resumo.js` e passa a valer para os dois textos (RNF-01). Na tela, cada nome que vem de fora vai num `<bdi>`, como nas tabelas.

## Desenho

Este é o desenho de referência do RNF-06. As comparações das notas de implementação usaram um protótipo dele em HTML e CSS, que não faz parte do repositório: o que vale é o que está escrito aqui e em "Textos". A lista usa só cores, fontes e tamanhos que a página já tem.

### A lista

- **Lugar:** o primeiro item do corpo, logo depois da faixa, com a mesma largura dos quadros das abas.
- **Fechada:** o título no tamanho de bloco (22 px, 20 no celular), o convite em 16 px com 4 px entre os dois, e a seta à direita. Respiro de 20 px em cima e embaixo e 28 px dos lados; no celular, 16 e 20 px. O contorno é o de campo e de botão, mais escuro que o dos quadros: é a única da página que convida a uma ação.
- **Aberta:** a ressalva; o botão "Copiar texto de apoio" e, ao lado, o link da ANPD; as duas colunas; e, depois de uma linha fina, as duas notas finais. São 24 px entre as partes, com 28 px de margem dos lados e 20 px no celular.

### As duas colunas

- **Proporção:** 1,15 para 1, com 64 px entre elas. Até 899 px, uma embaixo da outra, separadas por uma linha no tom do contorno.
- **Títulos:** 18 px, na fonte dos títulos, um degrau abaixo do da lista.
- **O que a planilha responde:** três campos, separados por uma linha fina, na ordem do formulário. A pergunta vem em 14 px, peso 600, na cor do texto de apoio; a resposta, em 16 px.
  - **Opções a marcar:** um quadrado de 18 px, já marcado, desenhado só com bordas para continuar visível no alto contraste, e o rótulo em negrito. O leitor de tela ouve "Marque:" antes dele.
  - **Descrição:** o tipo em negrito e o total; abaixo, os lugares em 14 px, com marcador.
  - **Total de titulares:** o número no tamanho de seção (30 px, 24 no celular), na fonte dos títulos.
  - **O que não foi lido:** um quarto campo, só quando houver.
- **O que falta você responder:** a pergunta do formulário em peso 600 e, abaixo, a ajuda na cor do texto de apoio.

### Por que neste lugar

O risco do apoio é parecer completo. Logo depois da faixa, ele é visto mesmo num resultado longo, e aberto mostra o que falta antes da cópia. Em troca, empurra as tabelas para baixo: cerca de 130 px no computador e 200 px no celular, contando o espaço entre os quadros.

## Textos

O que está entre colchetes muda com o resultado. Com vários arquivos, as frases vão para o plural.

### A lista e a cópia

| Onde                  | Texto                                                                                                                                               |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Título                | "Houve um incidente com este arquivo?"                                                                                                              |
| Convite               | "Se ele vazou ou foi para a pessoa errada, veja o que responder no formulário da ANPD."                                                             |
| Ressalva              | "Ajuda a preencher uma parte do formulário da ANPD e não é a comunicação. Só vale se este arquivo for o que o incidente afetou."                    |
| Botão e confirmação   | "Copiar texto de apoio", "Texto de apoio copiado"                                                                                                   |
| Cópia recusada        | "O navegador não deixou copiar. Selecione o texto e copie:"                                                                                         |
| Link                  | "Página da ANPD sobre incidentes"                                                                                                                   |
| Título do texto       | "Rastrodado: apoio à comunicação de incidente à ANPD", com ", com uma planilha de exemplo" no exemplo                                               |
| Arquivos, só no texto | "Arquivo analisado: [clientes-2025.xlsx]"                                                                                                           |
| Registro interno      | "Os tipos de dados e o número de titulares também servem ao registro interno do incidente, que o regulamento pede mesmo quando não há comunicação." |
| Fonte                 | "Os prazos e os casos em que é preciso comunicar estão na página da ANPD. O formulário foi conferido em 25/12/2026 e pode ter mudado."              |
| "Quando usar" (RF-13) | "Depois de um envio errado, para saber quantas pessoas estavam nele e o que responder no formulário da ANPD sobre os dados."                        |

### O que a planilha responde

| Pergunta do formulário                                       | Resposta                                                                                                                                                                                                                        |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "Quais os demais tipos de dados pessoais violados?"          | "Número de documentos de identificação oficial ([CPF e CPF mascarado])", "Dados de contato ([e-mail e telefone])" e "Pode haver outras opções a marcar: veja o que falta responder."                                            |
| A mesma, sem nenhuma opção                                   | "Nenhuma opção do formulário corresponde ao que foi encontrado. Pode haver outras a marcar: veja o que falta responder."                                                                                                        |
| "Descreva os tipos de dados pessoais não sensíveis violados" | "[CPF], [494] no total" e cada lugar, como "aba Clientes, coluna C (Documento): 489". Com CPF mascarado: "O CPF mascarado está com uma parte do número escondida."                                                              |
| A mesma, com CNPJ                                            | "O CNPJ identifica empresas e não entra na conta de pessoas. O de um MEI ou de um empresário individual está ligado a uma pessoa."                                                                                              |
| "Total de titulares afetados"                                | "[391 pessoas]", "[Contadas pelos CPFs diferentes.]", "Titulares são as pessoas a quem os dados se referem." e, se houver, as linhas fora da conta. Sem como contar, "Não há como contar as pessoas" e o motivo, como na faixa. |
| "O que não foi lido", só quando houver                       | Cada arquivo recusado ou parte que faltou, e "No que não foi lido, pode haver outros tipos de dados e outros titulares."                                                                                                        |

### O que falta você responder

| Pergunta do formulário                                                                              | Ajuda                                                                                                                                      |
| --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| "Se aplicável, quais os tipos de dados pessoais sensíveis foram violados?"                          | "Saúde, religião, opinião política, origem racial ou étnica, biometria e outros."                                                          |
| "Quais os demais tipos de dados pessoais violados?"                                                 | "O Rastrodado só procura CPF, CNPJ, e-mail e telefone. Confira se há outros, como nome, endereço, data de nascimento, RG, cartão e senha." |
| "Os dados violados estavam protegidos de forma a impossibilitar a identificação de seus titulares?" | Só com CPF mascarado: "Há CPFs com uma parte escondida, mas outros dados da planilha podem identificar as pessoas."                        |
| "Qual o número total de titulares cujos dados são tratados nas atividades afetadas pelo incidente?" | "Todas as pessoas cujos dados a atividade usa, e não só as da planilha."                                                                   |
| "Crianças e/ou adolescentes"                                                                        | "Quantos dos titulares afetados são crianças ou adolescentes."                                                                             |
| "Outros titulares vulneráveis"                                                                      | "Quantos são. O regulamento pede também o número de idosos."                                                                               |
| "Informe o quantitativo de titulares afetados, por categoria"                                       | "Clientes, funcionários, alunos, pacientes e outras."                                                                                      |
| Depois da lista                                                                                     | "As outras partes do formulário, como datas, causa, riscos e medidas de segurança, também dependem de você."                               |

## Interfaces

| Interface                                            | Contrato                                                                                                                                                                         |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `montarConteudo(nomes, itens, conjunto, exemplo)`    | o conteúdo, ou `null` se nada foi encontrado; os mesmos argumentos do `escreverResumo`                                                                                           |
| `escreverComunicacao(conteudo)`                      | o texto inteiro que vai para a área de transferência                                                                                                                             |
| `montarListaDaComunicacao(conteudo, link, aoCopiar)` | o `details` pronto, fechado; `aoCopiar` recebe a fileira de botões em que a resposta aparece                                                                                     |
| `escreverArquivo(nome, posicao)`                     | sai do `resumo.js` para o `nomes-de-fora.js`, sem mudar o que devolve                                                                                                            |
| `ENDERECO_DA_ANPD`                                   | `https://www.gov.br/anpd/pt-br/canais_atendimento/agente-de-tratamento/comunicado-de-incidente-de-seguranca-cis/comunicacao-de-incidentes-de-seguranca`, o mesmo do link no HTML |

## ADRs

### ADR-1 — Um conteúdo só, do qual saem a tela e o texto

**Decisão.** O `comunicacao.js` monta um objeto com tudo o que o apoio diz. A tela e o texto copiado só o apresentam. Atende: RF-03 a RF-08.
**Alternativas.** (a) Escrever o texto e, à parte, a tela, como no resumo. (b) Mostrar na tela o próprio texto copiado, num bloco só.
**Porquê.** Na (a), uma ressalva poderia estar num e faltar no outro, e aqui a ressalva é o que impede o engano. A (b) garante a igualdade, mas uma lista longa sem hierarquia não mostra, lado a lado, o que há e o que falta.
**Trade-off.** Mais um formato intermediário para manter.

### ADR-2 — Uma lista que abre, logo depois da faixa

**Decisão.** O apoio fica num `details` no começo do corpo, fechado, com o conteúdo à vista antes da cópia. Atende: RF-01, RF-08.
**Alternativas.** (a) Uma seção no fim do resultado, só com o botão. (b) Um botão na faixa que leva a uma tela própria.
**Porquê.** Na (a), o apoio some embaixo de um resultado longo, e a pessoa só descobre o que falta depois de colar o texto. A (b) põe um terceiro botão ao lado de "Copiar resumo", tira o resultado da vista e pede um caminho de volta.
**Trade-off.** As tabelas descem um pouco para todos, também para quem não teve incidente. Com vários arquivos, a lista entra quando o total sai: quem está no alto da página, lendo o começo do primeiro resultado, o vê descer. Quem já rolou até ele continua no mesmo ponto, como hoje.

### ADR-3 — A tela só é montada ao abrir, e os lugares entram em blocos

**Decisão.** O conteúdo é calculado no fim da análise; os elementos, na primeira abertura, com os lugares em blocos de 200 por quadro. Atende: RF-05 e o RNF-05 da spec 004.
**Alternativas.** (a) Montar tudo com o resultado. (b) Cortar a lista de lugares na tela e deixar o resto só no texto copiado.
**Porquê.** A maioria não vai abrir a lista e não deve pagar por ela. Cortar faria a tela dizer menos que o texto, contra o ADR-1. A página já enche tabelas e listas desse jeito.
**Trade-off.** Com milhares de colunas, a descrição na tela fica muito longa.

### ADR-4 — O link é fixo no HTML, e o endereço se repete no texto

**Decisão.** O link espera escondido no `index.html`, e o texto copiado traz o mesmo endereço por extenso. Um teste compara os dois. Atende: RF-09, RNF-02.
**Alternativas.** (a) Criar o link pelo código. (b) Pôr o link só no texto copiado.
**Porquê.** O ADR-6 da spec 004 não deixa nenhum link nascer no código, porque um endereço montado pode levar um dado. Só no texto, quem lê na tela não teria como conferir.
**Trade-off.** O endereço está em dois lugares, e só o teste os mantém iguais.

### ADR-5 — Os rótulos e a data moram juntos, e nada confere o formulário sozinho

**Decisão.** Os rótulos do formulário e a data da conferência são constantes vizinhas no `comunicacao.js`. Quem mexe num rótulo confere o formulário inteiro e muda a data. Atende: RF-09, RNF-03.
**Alternativas.** (a) Um script que baixa o formulário e compara os rótulos. (b) Não citar data.
**Porquê.** O formulário é um DOCX num endereço que muda, e uma conferência automática falharia por motivos que não são o rótulo. Sem a data, quem lê não teria como saber se o texto envelheceu.
**Trade-off.** Se a ANPD mudar o formulário, a página continua com o antigo até alguém conferir. Por isso o texto diz que ele pode ter mudado e leva à página oficial.

### ADR-6 — A regra do nome de arquivo passa a ser uma só

**Decisão.** A função que omite o nome de arquivo com um dado procurado sai do `resumo.js` para o `nomes-de-fora.js`, e os dois textos a usam. Atende: RF-03, RNF-01.
**Alternativas.** (a) Repetir a regra no módulo novo. (b) O `comunicacao.js` importar do `resumo.js`.
**Porquê.** Repetida, uma correção de privacidade poderia chegar a um texto só. Importar do resumo ligaria dois textos que não dependem um do outro.
**Trade-off.** O `nomes-de-fora.js` passa a importar do motor.

## Impacto no código existente

- **O motor, o worker, a CSP e o lint não mudam.** Também não há dependência nova.
- **O texto do resumo não muda:** os testes dele passam como estão.
- **`html.test.js`:** a lista de endereços para fora do `index.html` ganha o da ANPD, e a contagem de links sobe de quatro para cinco.
- **Testes nos navegadores:** o do contorno do foco e os de leitor de tela ganham a lista nova entre os controles. O que prova que o total não tira do lugar quem já lê passa a valer com ela na página.
- **Peso da página:** o módulo, o desenho e o trecho novo do `telas.js` somam uns 7 kB compactados. A página tem de 312 a 315 kB, e o limite do ADR-7 da spec 005 é de 350: cabe sem mudá-lo. Se a medida depois do deploy passar dele, o limite sobe, com a medida registrada nas notas; nada do apoio é cortado por isso.
- **Spec 004:** o texto de "Quando usar" e a decisão resolvida 2, que deixava fora o texto para a ANPD, ganham uma anotação que aponta para esta spec. O motivo daquela decisão continua valendo e virou o RF-08: o que a planilha não responde aparece como pergunta.
- **`CLAUDE.md`:** a tabela "Vai mexer em…" ganha o `comunicacao.js`, com o cuidado do ADR-5, e a visão geral cita o apoio.
- **Os dois README e as imagens (RF-12):** a seção do que a página faz e a do que ela não faz ganham o apoio, e as imagens do resultado passam a mostrar a lista.

## Riscos

| Risco                                                                                   | Mitigação                                                                                                       |
| --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| O texto ser enviado como se fosse a comunicação                                         | a ressalva abre o texto, e o que falta vem com as perguntas do formulário                                       |
| A ANPD mudar o formulário ou o endereço                                                 | a data e o aviso no texto (ADR-5); os rótulos e o endereço num lugar só                                         |
| O total ser lido como o número oficial de afetados                                      | a forma de contar e a condição vêm junto; o "pelo menos" fica dentro do número                                  |
| A lista que entra depois tirar do lugar quem lê, num navegador que não ajusta a rolagem | o teste que já existe roda nos três navegadores com a lista na página; se um falhar, a página corrige a rolagem |
| Uma planilha com milhares de colunas travar a abertura da lista                         | os blocos do ADR-3, com o mesmo teste das 16.384 colunas                                                        |

## Estratégia de testes

### Pontos de encaixe

| Onde o teste observa                                           | O que pega                                                                                                                       | O que deixa passar                       |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| `montarConteudo()` seguido de `escreverComunicacao()`, no Node | opção errada, total sem ressalva, pergunta que some, plural errado, valor ou nome no texto                                       | se a tela mostra o mesmo                 |
| A página inteira, nos três navegadores                         | a lista ausente ou fora de hora, a tela diferente do texto, a cópia, o foco, o teclado, a acessibilidade e um pedido ao servidor | a leitura por uma pessoa                 |
| `index.html`                                                   | o link diferente do texto, sem nova aba ou sem aviso, e a frase de "Quando usar"                                                 | se a página da ANPD continua no endereço |

Nenhum teste chama a função que monta a lista. Nenhum fala com a rede: o endereço da ANPD é comparado, nunca aberto.

### Como os testes são montados

- **O texto (RF-03 a RF-08):** planilhas montadas no próprio teste passam pelo motor, e o texto inteiro é comparado em cinco casos: um arquivo com todos os tipos, vários com recusa, total parcial, só CNPJ e só CPF mascarado.
- **O que falta nunca some (RF-08):** em cada um desses casos, todas as perguntas da lista são procuradas. Controle positivo: a do CPF mascarado só aparece quando há um.
- **Os rótulos (RNF-03):** o teste os traz escritos por extenso, iguais aos do formulário conferido, e os procura no texto. Mudar um sem mudar o outro reprova.
- **Nenhum valor (RNF-01):** valores plantados na célula, no cabeçalho, no nome da aba e no do arquivo não aparecem no texto nem na lista aberta. A mesma busca os acha no que o leitor entrega.
- **Tela e texto iguais (ADR-1):** no navegador, cada resposta e cada pergunta do texto copiado é procurada na lista aberta.
- **Quando a lista não aparece (RF-01):** sem achado, com todos recusados e enquanto o total não sai. Controle positivo: o mesmo arquivo com um CPF a mostra.
- **Nenhum pedido (RNF-02):** a anotação de pedidos que já existe cobre abrir a lista e copiar, também sem internet.
- **Cópia (RF-02):** aceita e recusada, com os mesmos meios dos testes do resumo; com as duas recusadas, os dois campos convivem.
- **O exemplo e o começo (RF-11, RF-13):** o título do texto com e sem a planilha de exemplo, e a frase de "Quando usar" no `index.html`.
- **Muitas colunas (ADR-3):** 16.384 colunas com achado, com a lista aberta sem parar a página.
- **Sabotagem:** cada teste é visto falhando uma vez, com a linha que ele guarda alterada.

### Conferência à mão

Os rótulos comparados com o formulário da ANPD, o teclado, um leitor de tela, o alto contraste e cada situação comparada com o desenho de referência, a 390 e 1280 px, nos dois temas.

## Desvios

1. **O conteúdo tem mais três campos, `notaDasOpcoes`, `notasDaDescricao` e `tituloDasRespostas` (ADR-1).** A tabela do modelo de dados não previa lugar para "Pode haver outras opções a marcar", para as frases do CPF mascarado e do CNPJ nem para o título da parte com as respostas, que vai para o plural com vários arquivos. Todos mudam com o resultado e saem na tela e no texto.
2. **A função que junta os pedaços de uma frase também saiu do `resumo.js`, para o `frases.js` (ADR-6).** Os dois textos a usam. O `resumo.js` devolve o mesmo.
3. **Os casos sem total entraram na parte 1a da Etapa 1, e não na 1b (RF-06).** O motor diz que o total pode não existir, e o módulo não teria como ser escrito sem tratar disso. O texto de só CNPJ e o de só CPF mascarado têm o teste no mesmo PR.
4. **As frases que não mudam com o resultado são constantes do `comunicacao.js`, fora do conteúdo (ADR-1).** São as perguntas, os títulos das partes e as notas finais. A tela e o texto usam as mesmas, e o conteúdo traz só o que o resultado decide.
5. **Numa lista com mais de um bloco, os lugares não usam o mesmo isolamento das outras (ADR-3).** O `contain: content` cortaria o marcador, que fica fora da linha. Eles usam `layout style`.

## Notas de implementação

- **PR 1a, o texto comparado com o do desenho de referência:** igual, letra por letra, nos três casos de um arquivo lido inteiro: a planilha de exemplo, só CNPJ e só CPF mascarado.
- **PR 1b, a mesma comparação:** igual, letra por letra, nas oito situações do desenho em que há algum achado, agora também com vários arquivos, com um recusado e com partes não lidas.
- **Etapa 2, a tela comparada com o desenho de referência:** igual, elemento por elemento, em 42 comparações: as oito situações de um arquivo, a 390 e 1280 px, nos dois temas, e a lista aberta também a 360, 720, 899, 900 e 1440 px. Três mudanças feitas de propósito foram acusadas.
- **Etapa 2, 16.384 lugares:** a lista se enche em 4,1 s no Chromium, 1,4 s no Firefox e 10,4 s no WebKit, e o quadro mais longo leva 126, 23 e 157 ms. A tabela das mesmas colunas leva 2,0, 2,1 e 12,9 s, com quadros de até 52, 42 e 211 ms.
- **Etapa 3, a tela comparada com o desenho de referência:** igual, elemento por elemento, em 12 comparações: vários arquivos com um recusado, vários com partes não lidas e o começo da página, a 390 e 1280 px, nos dois temas. Três mudanças feitas de propósito foram acusadas.
- **Etapa 3, a rolagem quando o total chega:** no celular, o total e a lista empurram os resultados 358 px para baixo. Para quem já rolou até um deles, a ancoragem da rolagem do navegador compensa. O Safari só a tem a partir do 27, e a página atende desde o 17.5: onde ela falta, o `pagina.js` mede o deslocamento e rola o mesmo tanto. Com e sem ela, o ponto que a pessoa lê muda menos de 1 px nos três navegadores dos testes.
- **Etapa 4, o formulário conferido de novo, em 2026-12-26:** a ANPD publica o mesmo DOCX, salvo em 26 de setembro de 2025, e as 11 perguntas e opções que o texto cita estão nele, letra por letra. A data no texto continua a de 25/12/2026. O endereço da ANPD leva à página oficial por um redirecionamento do próprio site, como o link da página inicial dela.
- **Etapa 4, o peso depois do deploy da Etapa 3:** o Lighthouse contou de 323 a 325 kB nas seis medições, com 100 em acessibilidade. O limite continua em 350 kB.
- **Etapa 4, o uso no endereço público:** no Chromium, com a internet desligada depois de abrir, só com o teclado, com um e com vários arquivos e nos dois temas: abrir a lista, copiar, a cópia recusada e chegar ao link. O foco ficou à vista em cada parada, a resposta da cópia foi anunciada, nenhum pedido saiu e nenhum valor apareceu no texto. Com a internet de volta, o link abriu a página da ANPD em outra aba, e o resultado continuou na dele. No alto contraste, claro e escuro, a lista, as opções marcadas, o campo da cópia e o foco continuam visíveis.
- **Etapa 4, o leitor de tela:** com o NVDA 2026.3.2 e o Chrome, no endereço público, com a planilha de exemplo e a cópia simulada, para não mudar a área de transferência de quem testa. Ele lê a lista como um botão, com o título e o convite, e diz que ela se expandiu; anuncia a cópia; e, pelas setas, lê as duas colunas na ordem da tela, com os níveis dos títulos, "Marque:" antes de cada opção e as sete perguntas que faltam. Nenhum texto saiu colado.
- **Etapa 4, a conferência de aderência:** o que prova cada requisito. O `comunicacao.test.js`, o `html.test.js` e o `resumo.test.js` ficam em `test/pagina/`, e os `*.navegador.js`, em `test/navegadores/`.

  | Requisito | Onde está a prova                                                                                                                                            |
  | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
  | RF-01     | `pagina-analise.navegador.js`: a lista só com achado, fechada, e com vários só depois do total. `resumo.test.js`: o resumo é o mesmo de antes.               |
  | RF-02     | `pagina-analise.navegador.js`: a cópia aceita e a recusada, também com a do resumo recusada.                                                                 |
  | RF-03     | `comunicacao.test.js`: o texto inteiro, com a ressalva no alto, os arquivos e o nome omitido.                                                                |
  | RF-04     | `comunicacao.test.js`: as opções em cada caso e a pergunta que só o CPF mascarado traz. O `tsc`: um tipo sem lugar na tabela reprova.                        |
  | RF-05     | `comunicacao.test.js`: cada tipo, com o total e os lugares, e a frase do CNPJ.                                                                               |
  | RF-06     | `comunicacao.test.js`: o total exato, o parcial, as linhas fora da conta e o motivo de não haver um número.                                                  |
  | RF-07     | `comunicacao.test.js`: o arquivo recusado e a parte que faltou. `pagina-analise.navegador.js`: os dois também na tela.                                       |
  | RF-08     | `comunicacao.test.js`: todas as perguntas em cada caso. `pagina-analise.navegador.js`: quantas há na tela.                                                   |
  | RF-09     | `comunicacao.test.js`: a data e o endereço. `html.test.js`: o mesmo endereço no link. À mão, o link aberto. Por leitura: nem a página nem o texto dão prazo. |
  | RF-10     | `comunicacao.test.js`: a linha do registro interno, no texto inteiro.                                                                                        |
  | RF-11     | `comunicacao.test.js`: o título com e sem a planilha de exemplo.                                                                                             |
  | RF-12     | `readmes.test.js`: as seções dos dois README. O texto deles, por leitura.                                                                                    |
  | RF-13     | `html.test.js`: a frase de "Quando usar".                                                                                                                    |
  | RNF-01    | `comunicacao.test.js` e `pagina-analise.navegador.js`: os valores plantados não aparecem, e a mesma busca os acha na entrada.                                |
  | RNF-02    | `pagina-analise.navegador.js`: nenhum pedido ao abrir a lista e copiar, também sem internet. `html.test.js`: o link fixo.                                    |
  | RNF-03    | `comunicacao.test.js`: os rótulos por extenso. À mão, a comparação com o formulário, acima.                                                                  |
  | RNF-04    | `comunicacao.test.js`: o texto inteiro, que explica "titular" e não traz código do motor.                                                                    |
  | RNF-05    | `pagina-analise.navegador.js`: o teclado, o contorno do foco, a confirmação anunciada e o axe. À mão, o teclado, o alto contraste e o leitor de tela.        |
  | RNF-06    | As comparações com o desenho de referência das Etapas 2 e 3, acima.                                                                                          |
