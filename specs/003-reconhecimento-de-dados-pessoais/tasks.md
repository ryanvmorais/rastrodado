---
feature: Reconhecimento de dados pessoais nas colunas de uma planilha, com a contagem de pessoas
status: concluído
date: 2026-12-23
related:
  - 003-reconhecimento-de-dados-pessoais/requirements.md
  - 003-reconhecimento-de-dados-pessoais/design.md
origin: concepção
---

# 003 — Reconhecimento de dados pessoais — Tasks

"Portão", nas etapas abaixo, é `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test`, com o resultado anotado ao executar.

Os caminhos sem pasta são de `public/js/motor/analise/`. Toda tarefa de teste só fecha com cada teste visto falhando uma vez, com a linha que ele guarda sabotada, e o PR diz o que foi sabotado.

Os cinco tipos que o design põe em `procurados` só saem juntos no fim da Etapa 5. Até lá, a lista traz os que já são reconhecidos: o resultado nunca diz que procurou o que ainda não procura.

## Etapa 1 — Quais colunas são de CPF ou de CNPJ

Bloqueada por: nenhuma.
PR: 1 de 1 (#18).

Entrega: `analisarPlanilhas` lê cada arquivo uma vez e diz quais colunas são de CPF ou de CNPJ, sem contar distintos nem pessoas.

- [x] `formas.js`: CPF e CNPJ na célula inteira, marcados e soltos, em texto e em número. — RF-01, RF-02
- [x] `coluna.js`: os contadores e os passos 1 e 2 do veredito, com todas as colunas no resultado, também as ocultas e as além do cabeçalho. — RF-08, ADR-2, ADR-8
- [x] `nomes.js`: o nome da coluna e o da aba omitidos quando trazem um dado ou quando o cabeçalho é incerto. — RF-18
- [x] `analisar-planilhas.js`: um item por arquivo, a recusa com o motivo do leitor, os avisos dele repassados, `procurados`, a fronteira de erro com `falha-interna` e o segundo argumento que reduz os limites nos testes. — RF-07, RF-17, RF-19, ADR-6
- [x] `test/ajudas/montar-documentos.js` e `test/ajudas/juntar-analise.js`: colunas de documentos com os verificadores calculados ao rodar, e o resultado num objeto só. — RNF-06
- [x] `test/analise/documentos.test.js`: cada forma dos dois tipos, verificador errado, algarismo repetido, coluna mista, exatamente a metade e uma célula a mais, coluna e aba ocultas, e a mesma tabela em CSV e em XLSX. — RF-01, RF-02, RF-08
- [x] `test/analise/privacidade.test.js`: valores plantados na célula, no cabeçalho, no nome da aba e no título não aparecem no resultado, com o controle positivo no que o leitor entrega; o nome comum aparece. — RF-17, RF-18
- [x] `test/analise/entrada.test.js`: um item por arquivo, na ordem e só quando pedido, a recusa entre outros arquivos, os avisos do leitor e `procurados`. — RF-07, RF-19, ADR-6
- [x] `CLAUDE.md` e os dois README: a frase sobre o que existe no repositório passa a citar o reconhecimento de colunas de CPF e de CNPJ. — RF-07
- [x] Portão: verde, com 1005 testes, 57 deles da análise.

## Etapa 2 — De quantas pessoas

Bloqueada por: Etapa 1.
PR: 1 de 1 (#19).

Entrega: cada arquivo sai com os CPFs e CNPJs distintos e com o total de pessoas, na base CPF.

- [x] `distintos.js`: a tabela de números, exata para CPF e CNPJ numérico e com código de 53 bits para CNPJ com letras. — RF-13, ADR-4
- [x] `analisar-planilhas.js`: a segunda leitura, que não acontece se a primeira não achou nada; os distintos por coluna e por arquivo. — RF-13, ADR-1
- [x] `pessoas.js`: a base CPF, e `null` em vez de zero quando não há base. — RF-14
- [x] `test/analise/contagem.test.js`: o mesmo CPF em linhas, colunas e abas diferentes, com e sem pontuação; planilha só com CNPJ; uma tabela que cresce várias vezes sem perder nem repetir valor. — RF-13, RF-14
- [x] Medida no Chrome com 100 mil e com 1 milhão de linhas, com o resultado nas notas do `design.md`. Se passar de 5 s ou de 1 GB, o ADR-1 e o ADR-5 são revistos antes da Etapa 3. — RNF-01, RNF-02
- [x] Portão: verde, com 1016 testes, 68 deles da análise.

## Etapa 3 — No meio dos valores

Bloqueada por: Etapa 2.
PR: 1 de 1 (#20).

Entrega: o CPF e o CNPJ avulsos são achados, com as linhas, e a coincidência sai separada.

- [x] `formas.js`: CPF e CNPJ no meio de um texto, com as fronteiras do número e mais de um por célula. — RF-09
- [x] `coluna.js`: os passos 4 e 5 do veredito para os dois tipos, as 100 primeiras linhas e as coincidências. — RF-09, RF-10, ADR-3
- [x] `coluna.js` e `analisar-planilhas.js`: `foraDosDados`, com as linhas acima do cabeçalho e o próprio cabeçalho. — RF-12
- [x] `test/analise/no-meio.test.js`: observações com um e com dois documentos na frase, número colado a letra ou a outro número, coluna de códigos, 60% de "não informado", a maioria nos dois lados, mais de 100 linhas, título e nome de coluna com documento. — RF-09, RF-10, RF-12
- [x] Portão: verde, com 1058 testes, 110 deles da análise.

## Etapa 4 — O CPF estragado

Bloqueada por: Etapa 3.
PR: 1 de 1 (#21).

Entrega: o documento sem o zero à esquerda é recuperado, e o CPF mascarado é listado.

- [x] `coluna.js` e `formas.js`: até 3 zeros de volta no CPF e até 2 no CNPJ, só na coluna do tipo, com a contagem de recuperados. — RF-05
- [x] `formas.js` e `coluna.js`: o CPF mascarado, na célula inteira e no meio de um texto, também somado aos outros documentos na coluna mista. — RF-06, RF-08, RF-09
- [x] `pessoas.js`: as linhas fora da base, com o CPF mascarado como primeiro caso. — RF-14, RF-15
- [x] `test/analise/zero-a-esquerda.test.js` e `test/analise/mascarado.test.js`: cada quantidade de zeros e uma a mais, número e texto, o mesmo documento com e sem o zero, número curto numa coluna que não é do tipo; cada máscara, planilha só com mascarados e linhas sem CPF inteiro. — RF-05, RF-06, RF-14, RF-15
- [x] Portão: verde, com 1117 testes, 169 deles da análise.

## Etapa 5 — E-mail e telefone

Bloqueada por: Etapa 4.
PR: 2 (5a: e-mail e as três bases, #22; 5b: telefone e o nome que os valores desmentem, #23).

Entrega: os cinco tipos são procurados, e a base passa para o e-mail ou para o telefone quando não há CPF.

- [x] `formas.js`, `coluna.js` e `distintos.js`: o e-mail, na célula inteira e no meio de um texto, com o código de 53 bits. — RF-03, RF-09, ADR-4
- [x] `pessoas.js`: a ordem das bases e as linhas fora de cada uma. — RF-14, RF-15
- [x] `test/analise/email.test.js` e `test/analise/bases.test.js`: maiúsculas e minúsculas, dois por célula, endereço malformado; cada base, e as linhas que ficam fora dela. — RF-03, RF-14, RF-15
- [x] `formas.js`, `coluna.js` e `nomes.js`: o telefone marcado, o solto e o sem DDD, com a ajuda do nome. — RF-04, RF-09, ADR-7
- [x] `nomes.js`: o aviso `nome-contradito`. — RF-11, ADR-7
- [x] `test/analise/telefone.test.js` e `test/analise/nome-da-coluna.test.js`: fixo, celular, celular antigo, com e sem o 55, DDD que não existe, celulares que passam no cálculo do CPF, sem DDD com cada nome, telefone em frase com e sem pontuação; cada nome desmentido e o nome qualquer com CPF dentro. — RF-04, RF-09, RF-11
- [x] Portão, em cada PR: verde, com 1170 testes no 5a e 1351 no 5b, 403 deles da análise.

## Etapa 6 — Vários arquivos e contagem parcial

Bloqueada por: Etapa 5.
PR: 1 de 1 (#24).

Entrega: o item `conjunto` soma os arquivos, e toda contagem que pode estar incompleta diz isso.

- [x] `analisar-planilhas.js` e `soma.js`: o item `conjunto`, com os distintos, a base própria e os recusados. — RF-16, ADR-6
- [x] `analisar-planilhas.js`: a tabela completa só com as duas leituras completas, e `parcial` no arquivo e no conjunto. — RF-16, RF-19, ADR-1
- [x] `limites.js` e `distintos.js`: o limite de distintos, o aviso `limite-de-distintos` e as contagens abertas como parciais. — RNF-05, ADR-5
- [x] `test/analise/conjunto.test.js` e `test/analise/parcial.test.js`: pessoas em comum, bases diferentes, um arquivo recusado entre outros, tabela incompleta, arquivo que falha só na segunda leitura, o limite logo abaixo e logo acima, e os valores padrão. — RF-16, RF-19, RNF-05
- [x] `test/analise/hostil.test.js`: células enormes de cada forma difícil e arquivos com bytes trocados, com semente fixa: nenhuma exceção escapa e nenhuma saída repete o texto plantado. — RF-17, RNF-05
- [x] Portão: verde, com 1404 testes, 456 deles da análise.

## Etapa 7 — Os três navegadores

Bloqueada por: Etapa 6.
PR: 1 de 1 (#25).

Entrega: o mesmo resultado no Node, no Chromium, no Firefox e no WebKit.

- [x] `test/navegadores/analise.navegador.js`: um CSV e um XLSX com os cinco tipos, analisados juntos, com o resultado do Node. — RNF-04
- [x] `package.json`: o `test:navegadores` roda os dois arquivos, um por vez; `CONTRIBUTING.md` e `docs/stack.md` passam a citar os dois. — RNF-04
- [x] Portão: verde, com 1404 testes, e `pnpm test:navegadores`, com 81, 12 deles da análise.

## Etapa 8 — Ensaio com planilhas reais

Bloqueada por: Etapa 5.
PR: 1 de 1 (#26).

Entrega: as regras ajustadas em arquivos que não entram no aceite.

- [x] Ensaio com os CSVs públicos já usados no desenvolvimento, fora do repositório: cada coluna listada e cada coluna não listada com nome ou formato suspeito é conferida, e só as contagens vão para as notas do `design.md`. — RNF-03, RNF-06
- [x] `formas.js`, `coluna.js` e `nomes.js`: os ajustes que o ensaio pedir, cada um com um teste que reproduz o caso com dados inventados. Mudança de comportamento de um requisito volta antes à aprovação. — RNF-03
- [x] Portão: verde, com 1447 testes, 499 deles da análise, e a análise nos três navegadores.

## Etapa 9 — Aceite e fechamento

Bloqueada por: Etapa 6, Etapa 7, Etapa 8.
PR: 1 de 1 (#27).

- [x] Aceite: 50 CSVs públicos que o desenvolvimento não usou, com no máximo 1 coluna errada em cada 20 listadas, e cada dado que escapou registrado; só as contagens nas notas. — RNF-03, RNF-06
- [x] Medida final no Chrome, com 100 mil e 1 milhão de linhas, e da memória com a tabela de distintos no limite, na pior ocupação; o limite baixa se passar do que o notebook aguenta. — RNF-01, RNF-02, ADR-5
- [x] `docs/stack.md`, `CLAUDE.md`, `README.md` e `README.en.md`: o reconhecimento como existe, com os tipos procurados e os que não são. — RF-07
- [x] `design.md`: desvios e notas de implementação; cada requisito conferido contra o código e os testes por quem não os escreveu. — RF-01 a RF-19, RNF-01 a RNF-06
- [x] `status: concluído` nos três arquivos e no roadmap do `specs/README.md`.
- [x] Portão: verde, com 1492 testes, e os 81 dos três navegadores.
