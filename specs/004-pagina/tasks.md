---
feature: Página que analisa planilhas no navegador e mostra onde há dado pessoal e de quantas pessoas
status: concluído
date: 2026-12-24
related:
  - 004-pagina/requirements.md
  - 004-pagina/design.md
origin: concepção
---

# 004 — Página — Tasks

"Portão", nas etapas abaixo, é `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm test:navegadores`, com o resultado anotado ao executar.

Os caminhos sem pasta são de `public/js/pagina/`. Toda tarefa de teste só fecha com cada teste visto falhando uma vez, com a linha que ele guarda sabotada, e o PR diz o que foi sabotado.

"Igual ao desenho de referência" é a comparação com as seções "Desenho" e "Textos" do `design.md`, a 390 e 1280 px, nos dois temas, elemento por elemento, sem nenhuma diferença. A mesma tarefa confere a tela com o `axe-core`, o teclado e as larguras de 360 a 1440 px.

## Etapa 1 — O começo da página

Bloqueada por: nenhuma.
PR: 2 (1a: o servidor local e a página inicial, #30; 1b: a página de erro, os ícones e a imagem social, #31).

Entrega: quem abre a página entende o que ela faz, com ou sem JavaScript. Ela ainda não analisa, e os README dizem isso.

- [x] `scripts/servir.mjs` e o script `servir` do `package.json`: `public/` em `127.0.0.1`, com a página de erro nos endereços que não existem e sem sair da pasta. — RNF-09, ADR-9
- [x] `public/css/oat.css`, com a licença ao lado, `public/css/site.css` e `public/fontes/`: as cores, a escala, as duas fontes com as licenças e a seta como arquivo. O `oat.css` entra no `.prettierignore`. — RNF-07, RNF-11, ADR-7
- [x] `public/index.html`: a CSP, os textos na ordem do design, o cartão de envio e a mensagem para quem está sem JavaScript. — RF-01, RF-02, RF-16, RNF-01, RNF-10, ADR-3
- [x] `public/js/conferir-navegador.js`: a mesma mensagem no navegador que não tem o que a página precisa. — RF-16, RNF-08
- [x] `public/404.html`: a página de erro, sem script e com os caminhos a partir da raiz. — RF-21
- [x] `public/favicon.svg`, `favicon.ico`, `apple-touch-icon.png`, `site.webmanifest` e `public/img/`: os ícones, a imagem social e os dados do link compartilhado. — RF-19, ADR-10
- [x] `test/pagina/html.test.js`: a CSP diretiva por diretiva nas duas páginas, nenhum recurso de outra origem, nenhum script ou estilo no HTML, e cada ícone citado, com o tamanho lido no próprio arquivo. — RF-19, RNF-01
- [x] `test/navegadores/pagina.navegador.js`: as duas páginas nos três navegadores, com e sem JavaScript, sem nenhum erro da CSP. O `axe-core` entra em `devDependencies`. — RF-01, RF-16, RF-21, ADR-11
- [x] Começo, navegador sem suporte e página de erro iguais ao desenho de referência. — RNF-06, RNF-08, RNF-11
- [x] `CLAUDE.md` e os dois README: a página existe e ainda não analisa. — RF-20
- [x] Portão: verde em 2026-12-24, com 1538 testes no Node e 135 nos três navegadores.

## Etapa 2 — Uma planilha, do arquivo ao total

Bloqueada por: Etapa 1.
PR: 2 (2a: as frases e os nomes, no Node, #32; 2b: a leitura e o primeiro resultado na tela, #33).

Entrega: a pessoa escolhe ou solta uma planilha e lê de quantas pessoas são os dados e em quais colunas, sem que nada saia do computador.

- [x] `frases.js`: todas as recusas, todos os avisos, as orientações e as bases da contagem, em tabelas tipadas pelos códigos do motor. — RF-08, RF-10, RF-14, RF-15, RNF-10, ADR-4
- [x] `nomes-de-fora.js`: o nome sem caracteres de controle nem de inversão, cortado em 120. — RF-18
- [x] `test/pagina/frases.test.js` e `test/pagina/nomes.test.js`: cada código, o singular e o plural, o CSV e a aba, e os nomes hostis; nenhum código interno sai numa frase. — RF-14, RF-15, RF-18
- [x] `eslint.config.mjs` e `test/guardas-lint.test.js`: a navegação e o `Worker` proibidos em `public/**`, com o `leitura.js` como exceção do segundo. — RNF-02, ADR-1, ADR-6
- [x] `leitura.js` e `trabalhador.js`: o worker que segue a CSP da página, as mensagens numeradas e o worker de reserva. — RNF-01, RNF-05, ADR-1, ADR-2
- [x] `escolha.js` e `pagina.js`: o botão e o arrastar na janela inteira, sem que o navegador abra o arquivo solto. — RF-04, ADR-8
- [x] `elementos.js` e `telas.js`: a espera de um arquivo e o resultado, com as colunas por aba, as partes ocultas e as colunas sem achado recolhidas. — RF-05, RF-08, RF-09, RF-11
- [x] `test/navegadores/pagina-analise.navegador.js`: da escolha ao total; nenhum pedido depois de a página abrir; o envio tentado de dentro do worker, barrado, com o controle sem a CSP; nenhum valor plantado na tela, no título nem no endereço. — RF-18, RNF-01, ADR-1
- [x] Medida no Chrome com 100 mil e com 1 milhão de linhas, com o resultado nas notas do `design.md`. Se passar de 5 s ou de 1 GB, o ADR-2 é revisto antes da Etapa 3. — RNF-03, RNF-04
- [x] Espera de um arquivo e resultado iguais ao desenho de referência. — RNF-06, RNF-11
- [x] `CLAUDE.md` e os dois README: a página analisa uma planilha. — RF-20
- [x] Portão: verde em 2026-12-25, com 1760 testes no Node e 183 nos três navegadores.

## Etapa 3 — Cancelar, falhar e recomeçar

Bloqueada por: Etapa 2.
PR: 1 de 1 (#34).

Entrega: a pessoa interrompe uma análise na hora, e uma falha nunca parece um resultado, também sem internet.

- [x] `interrompivel.js` e `trabalhador.js`: a leitura que falha depois do cancelamento e cede a vez a cada 50 ms. — RF-06, ADR-2
- [x] `leitura.js`: o encerramento depois de 1 segundo, a troca pelo worker de reserva e os itens atrasados ignorados. — RF-06, RNF-05, ADR-2
- [x] `pagina.js` e `telas.js`: a tela de falha, "Tentar de novo", o pedido para recarregar, "Analisar outros" e o arquivo solto durante uma análise, que não faz nada. — RF-07, RF-16
- [x] `pagina.js`: o foco e os anúncios do começo, do fim, do cancelamento e da falha. — RNF-06
- [x] `test/navegadores/pagina-analise.navegador.js`: cancelar no meio, a leitura que não para, a falha do worker de trabalho e a dos dois, a análise seguinte sem somar com a anterior, e tudo com a rede desligada, sem nenhum pedido. — RF-02, RF-06, RF-07, RF-16
- [x] Falha e pedido para recarregar iguais ao desenho de referência. — RNF-06, RNF-11
- [x] Portão: verde em 2026-12-25, com 1760 testes no Node e 213 nos três navegadores.

## Etapa 4 — Recusas, avisos e casos raros

Bloqueada por: Etapa 2.
PR: 2 (4a: recusa, nada encontrado e sem como contar, #35; 4b: total parcial, avisos e linhas citadas, #36).

Entrega: qualquer resultado do motor para um arquivo aparece explicado.

- [x] `telas.js`: o arquivo recusado, nada encontrado e a planilha sem base para contar. — RF-08, RF-12, RF-14
- [x] `telas.js`: o total parcial com a caixa do que faltou ler, os avisos em que nada se perdeu e nada encontrado com uma parte não lida. — RF-08, RF-12, RF-15
- [x] `telas.js`: as linhas citadas e "Ver as linhas", o dado fora da tabela, o nome omitido, o cabeçalho incerto, as coincidências e os zeros recuperados. — RF-09, RF-11
- [x] `test/navegadores/pagina-analise.navegador.js`: um caso para cada tela da 4a; nomes com marcação, com 5 mil caracteres e com inversão de texto; nenhuma frase chama a planilha de segura. — RF-12, RF-18
- [x] `test/navegadores/pagina-analise.navegador.js`: um caso para cada tela da 4b, com a mesma conferência das frases. — RF-12, RF-15
- [x] Arquivo recusado, nada encontrado, só CNPJ e só CPF mascarado iguais ao desenho de referência. — RNF-06, RNF-11
- [x] Nada encontrado com parte não lida, total parcial, muitas linhas citadas e cabeçalho incerto iguais ao desenho de referência. — RNF-06, RNF-11
- [x] Portão: verde em 2026-12-25, com 1780 testes no Node e 288 nos três navegadores.

## Etapa 5 — Vários arquivos

Bloqueada por: Etapa 3, Etapa 4.
PR: 1 de 1 (#37).

Entrega: a pessoa solta várias planilhas e lê o total do conjunto e o resultado de cada uma.

- [x] `telas.js`: a espera com a posição, o resultado de cada arquivo assim que sai, o total do conjunto, os arquivos fora dele e todos recusados. — RF-05, RF-13, RF-14
- [x] `escolha.js`: a pasta solta, sozinha ou junto com arquivos. — RF-04
- [x] `pagina.js`: o fim da análise não tira o foco de quem já lê o primeiro arquivo. — RNF-06
- [x] `test/navegadores/pagina-analise.navegador.js`: a mesma pessoa em dois arquivos conta uma vez, o primeiro resultado antes do fim, uma recusa entre outros, todos recusados, a pasta e o cancelamento no segundo arquivo. — RF-04, RF-05, RF-06, RF-13, RF-14
- [x] Analisando, vários arquivos, o total parcial do conjunto, todos recusados e pasta solta iguais ao desenho de referência. — RNF-06, RNF-11
- [x] Portão: verde em 2026-12-25, com 1798 testes no Node e 336 nos três navegadores.

## Etapa 6 — O resumo e o exemplo

Bloqueada por: Etapa 5.
PR: 2 (6a: o resumo, #38; 6b: a planilha de exemplo, #39).

Entrega: o resultado sai em texto, sem nenhum valor, e quem não tem planilha à mão vê um exemplo de verdade.

- [x] `resumo.js`: o texto com o total, a base, as colunas, os avisos, as recusas e a ressalva, e o nome de arquivo com dado trocado pela posição. — RF-17
- [x] `pagina.js` e `telas.js`: "Copiar resumo", a confirmação e o campo de texto quando o navegador recusa a cópia. — RF-17, RNF-06
- [x] `test/pagina/resumo.test.js`: cada situação das etapas anteriores, e nenhum valor plantado, com o controle positivo. — RF-17, RF-18
- [x] `exemplo.js`: a planilha montada na memória, com os documentos calculados. — RF-03, RNF-12, ADR-5
- [x] `test/pagina/exemplo.test.js`: o resultado do exemplo é o do trecho da página inicial, e o segundo leitor de XLSX dos testes também o abre. — RF-01, RF-03
- [x] `test/navegadores/pagina-analise.navegador.js`: a cópia conferida pela colagem e a cópia recusada. — RF-17
- [x] `test/navegadores/pagina-analise.navegador.js`: o exemplo marcado na tela e no resumo. — RF-03, RF-17
- [x] Cópia recusada igual ao desenho de referência. — RNF-06, RNF-11
- [x] Resultado do exemplo igual ao desenho de referência. — RNF-06, RNF-11
- [x] Portão: verde em 2026-12-25, com 1829 testes no Node e 366 nos três navegadores.

## Etapa 7 — Planilha enorme e conferência à mão

Bloqueada por: Etapa 6.
PR: 2 (7a: os blocos, as medidas e a comparação com o desenho, #40; 7b: a conferência à mão, #41).

Entrega: a página aguenta o máximo que o motor lê e foi conferida com o teclado, o leitor de tela e o alto contraste.

- [x] `telas.js` e `site.css`: as tabelas em blocos de 200 linhas e as colunas sem achado montadas só ao abrir. — RNF-05
- [x] `test/navegadores/pagina-analise.navegador.js`: 16.384 colunas com achado, com a página respondendo durante a montagem, e a tela trocada no meio dela. — RNF-05
- [x] Medidas no Chrome: 100 mil linhas até o resultado, a memória com 1 milhão e o cancelamento no meio dela, nas notas do `design.md`. — RNF-03, RNF-04, RNF-05
- [x] À mão, no computador: o fluxo só com o teclado, com um leitor de tela, com alto contraste e com a internet desligada. O que falhar é corrigido aqui. — RF-02, RNF-06
- [x] Todas as telas iguais ao desenho de referência, de novo, no fim. — RNF-11
- [x] Portão: verde em 2026-12-25, com 1829 testes no Node e 384 nos três navegadores.

## Etapa 8 — Documentação e fechamento

Bloqueada por: Etapa 7.
PR: 1 de 1 (#42).

Entrega: quem abre o repositório sabe usar a página, e a spec é fechada.

- [x] Os dois README: como usar a página, como abri-la a partir de um clone, a demonstração com dados fictícios, o que ela não faz e o ícone no título. O texto sobre as guardas passa a citar a CSP e a navegação. — RF-20, RNF-12
- [x] `test/readmes.test.js`: a lista nova de seções. — RF-20
- [x] `docs/stack.md`, `CLAUDE.md` e `CONTRIBUTING.md`: a página, o Oat, as fontes, o `axe-core`, o `pnpm servir` e as armadilhas novas, como a do worker que não segue a CSP. — RF-20, ADR-1
- [x] `.github/workflows/ci.yml`, com o job `navegadores` descrito como exigido, se ele ficou estável nos PRs desta spec; o check passa a ser exigido na `main`. — RNF-01
- [x] Conferência de aderência: cada requisito com o teste ou a medida que o prova, e as diferenças em "Desvios" do `design.md`. — todos os RF e RNF
- [x] `status: concluído` nos três documentos e no roadmap de `specs/README.md`. — RF-20
- [x] Portão: verde em 2026-12-25, com 1830 testes no Node e 384 nos três navegadores.
