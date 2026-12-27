---
feature: Texto de apoio que leva o resultado da análise aos campos da comunicação de incidente à ANPD
status: concluído
date: 2026-12-25
related:
  - 006-comunicacao-de-incidente/requirements.md
  - 006-comunicacao-de-incidente/design.md
origin: concepção
---

# 006 — Comunicação de incidente — Tasks

"Portão", nas etapas abaixo, é `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm test:navegadores`, com o resultado anotado ao executar.

Toda tarefa de teste só fecha com cada teste visto falhando uma vez, com a linha que ele guarda sabotada, e o PR diz o que foi sabotado.

Cada merge na `main` vai ao ar. Por isso, o texto fica completo, com todas as ressalvas, antes de a página ter um botão que o copie, e o começo da página só fala do apoio quando ele serve a um e a vários arquivos.

## Etapa 0 — Preparação

Bloqueada por: nenhuma.
PR: junto com a primeira parte da Etapa 1 (#54).

Entrega: nada muda para quem usa a página. O nome do arquivo e a cópia ficam prontos para servir a dois textos.

- [x] `public/js/pagina/nomes-de-fora.js` e `resumo.js`: o `escreverArquivo` muda de lugar, sem mudar o que devolve. O `test/pagina/resumo.test.js` passa sem alteração. — RF-03, RNF-01, ADR-6
- [x] `public/js/pagina/pagina.js` e `telas.js`: a cópia recebe o texto, a fileira de botões que responde e as frases da resposta, e o campo da cópia recusada, o `id` dele. Os testes da cópia do resumo passam sem alteração. — RF-02, RNF-05
- [x] Portão. — 2026-12-25: 1957 passaram, já com os da parte 1a, nenhum pulado; Prettier, ESLint e `tsc` limpos; os 387 dos navegadores também.

## Etapa 1 — O texto de apoio

Bloqueada por: Etapa 0.
PR: 2 (1a: a preparação e o texto de um arquivo, #54; 1b: vários arquivos e o que não foi lido, #55).

Entrega: de qualquer resultado do motor sai o texto inteiro, conferido no Node. A página ainda não o mostra.

- [x] `public/js/pagina/comunicacao.js`: os rótulos do formulário, a data da conferência e o endereço da ANPD, juntos no alto, e a tabela que liga cada tipo do motor a uma opção do formulário ou a nenhuma. Um tipo tirado da tabela reprova no `pnpm typecheck`. — RF-04, RF-09, RNF-03, ADR-5
- [x] `comunicacao.js`: `montarConteudo`, para um arquivo, com as opções a marcar, a descrição por tipo e lugar, também fora das linhas da tabela, o total com a forma de contar e o que falta responder; `null` sem nenhum achado. — RF-01, RF-03, RF-04, RF-05, RF-06, RF-08, ADR-1
- [x] `comunicacao.js`: `escreverComunicacao`, com a ressalva no alto, o registro interno e a página da ANPD no fim, e o título do exemplo. — RF-02, RF-03, RF-09, RF-10, RF-11, RNF-04
- [x] `test/pagina/comunicacao.test.js`: o texto inteiro de um arquivo com todos os tipos; os rótulos escritos por extenso; o título com e sem o exemplo; `null` sem achado e, com um CPF no mesmo arquivo, o conteúdo. — RF-01 a RF-06, RF-08 a RF-11, RNF-03
- [x] `comunicacao.js`: vários arquivos, com o total do conjunto e o arquivo em cada lugar; os recusados e as partes não lidas, com o aviso do que pode haver nelas; "pelo menos" no total parcial; e o motivo, quando não há como contar. — RF-03, RF-05, RF-06, RF-07
- [x] `test/pagina/comunicacao.test.js`: o texto inteiro de vários com recusa, do total parcial, de só CNPJ e de só CPF mascarado; em todos, cada pergunta que fica com a pessoa, e a do CPF mascarado só quando há um. — RF-04, RF-06, RF-07, RF-08
- [x] `test/pagina/comunicacao.test.js`: valores plantados na célula, no cabeçalho, no nome da aba e no do arquivo não aparecem no texto, e a mesma busca os acha na entrada. — RNF-01, ADR-6
- [x] Portão. — 2026-12-25: 1962 passaram, nenhum pulado; Prettier, ESLint e `tsc` limpos; os 387 dos navegadores também.

## Etapa 2 — O apoio no resultado de um arquivo

Bloqueada por: Etapa 1.
PR: 1 de 1 (#56).

Entrega: quem analisa uma planilha abre a lista, lê o que responder e o que falta e copia o texto.

- [x] `public/index.html` e `pagina.js`: o link da ANPD, escondido no HTML e levado para a lista, com o aviso de nova aba. — RF-09, RNF-02, ADR-4
- [x] `test/pagina/html.test.js` e `test/navegadores/pagina.navegador.js`: o endereço do link igual ao do texto, a nova aba e o aviso; sem JavaScript, o link não aparece. — RF-09, RNF-02, ADR-4
- [x] `public/js/pagina/telas.js`: `montarListaDaComunicacao`, fechada, montada na primeira abertura e com os lugares em blocos. — RF-01, RF-08, RNF-05, ADR-2, ADR-3
- [x] `public/css/site.css`: a lista, as duas colunas, as opções marcadas e as larguras do design. — RNF-06
- [x] `pagina.js`: a lista entre a faixa e as tabelas, e "Copiar texto de apoio" com a confirmação ao lado do botão dela. — RF-01, RF-02, RF-11
- [x] `test/navegadores/pagina-analise.navegador.js`, o que a pessoa vê: a lista só com achado; cada resposta e cada pergunta do texto copiado também na tela; nenhum valor plantado nela; o exemplo marcado no texto. — RF-01, RF-03 a RF-11, RNF-01, ADR-1
- [x] `test/navegadores/pagina-analise.navegador.js`, a cópia: aceita e recusada; com a do resumo também recusada, os dois campos ficam abertos, cada um com o seu texto; nenhum pedido ao abrir a lista e copiar, também sem internet. — RF-02, RNF-02
- [x] `test/navegadores/pagina-analise.navegador.js`, o acesso: abrir, copiar e chegar ao link só com o teclado, o contorno do foco inteiro, a confirmação anunciada e o axe com a lista fechada e aberta, nos dois temas. — RNF-05
- [x] `test/navegadores/pagina-analise.navegador.js`, os extremos: 16.384 colunas com achado, com a página respondendo enquanto a lista se enche; um nome hostil sem rolagem para o lado. — RF-05, RNF-05, ADR-3
- [x] Igual ao desenho de referência, a 390 e 1280 px, nos dois temas, elemento por elemento: a lista fechada, aberta, com partes não lidas, só com CNPJ, só com CPF mascarado, com o texto copiado, com a cópia recusada e no exemplo. — RNF-06
- [x] Portão. — 2026-12-25: 1962 passaram, nenhum pulado; Prettier, ESLint e `tsc` limpos; os 420 dos navegadores também.

## Etapa 3 — Vários arquivos e o começo da página

Bloqueada por: Etapa 2.
PR: 1 de 1 (#57).

Entrega: o apoio vale para o conjunto, e quem chega depois de um envio errado descobre que ele existe.

- [x] `public/js/pagina/pagina.js`: com vários arquivos, a lista entra no começo do corpo quando o total substitui o andamento, com as frases no plural. — RF-01, RF-03, RF-07, ADR-2
- [x] `test/navegadores/pagina-analise.navegador.js`: a lista não existe durante o andamento nem com todos recusados e aparece com o total; quem já lê o primeiro arquivo, com o foco ou só com a rolagem, continua no mesmo ponto da janela nos três navegadores. — RF-01, ADR-2
- [x] `public/index.html` e `test/pagina/html.test.js`: a frase nova em "Quando usar". — RF-13
- [x] `specs/004-pagina/requirements.md` e `design.md`: a anotação na decisão resolvida 2 e no texto de "Quando usar", que apontam para esta spec. — RF-13
- [x] Igual ao desenho de referência, a 390 e 1280 px, nos dois temas, elemento por elemento: vários arquivos com um recusado, vários com partes não lidas e o começo da página. — RNF-06
- [x] Portão. — 2026-12-26: 1963 passaram, nenhum pulado; Prettier, ESLint e `tsc` limpos; os 426 dos navegadores também.

## Etapa 4 — Conferência à mão, documentação e fechamento

Bloqueada por: Etapa 3.
PR: 1 de 1 (#58).

Entrega: o apoio foi conferido por uma pessoa, os documentos o descrevem, e a spec é fechada.

- [x] Os rótulos comparados de novo com o formulário publicado pela ANPD, e o link aberto. Se algo mudou, os rótulos, a data e o teste mudam juntos. — RF-09, RNF-03, ADR-5
- [x] À mão, no endereço público: o fluxo só com o teclado, com um leitor de tela, no alto contraste e com a internet desligada. O que falhar é corrigido aqui. — RF-01, RF-02, RNF-02, RNF-05
- [x] O peso medido pelo deploy da Etapa 3, nas notas do `design.md`. Se passou de 350 kB, o limite de `.github/lighthouse/` sobe, com um desvio registrado. — ADR-7 da spec 005
- [x] Os dois README: o apoio entre o que a página faz, e que ele não é a comunicação nem um parecer entre o que ela não faz. — RF-12
- [x] `docs/imagens/`: as três imagens da página com a lista à vista, e a descrição delas nos dois README. — RF-12
- [x] `CLAUDE.md`: o `comunicacao.js` na visão geral e em "Vai mexer em…", com o cuidado dos rótulos e da data. — RF-12, ADR-5
- [x] Conferência de aderência: cada requisito com o teste ou a medida que o prova, e as diferenças em "Desvios" do `design.md`. — todos os RF e RNF
- [x] `status: concluído` nos três documentos e no roadmap de `specs/README.md`. — RF-12
- [x] Portão. — 2026-12-26: 1963 passaram, nenhum pulado; Prettier, ESLint e `tsc` limpos; os 426 dos navegadores também.
