---
feature: Procurar dado pessoal nas planilhas que estão no histórico do Git
status: concluído
date: 2026-12-26
related:
  - 008-historico-do-git/requirements.md
  - 008-historico-do-git/design.md
origin: concepção
---

# 008 — Planilhas no histórico do Git — Tasks

"Portão", nas etapas abaixo, é `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test`, com o resultado anotado ao executar.

Toda tarefa de teste só fecha com cada teste visto falhando uma vez, com a linha que ele guarda sabotada, e o PR diz o que foi sabotado.

A opção já nasce com as travas do Git e com o código `2` para tudo o que faltou: nenhuma etapa deixa na `main` uma versão que use a rede, que rode um programa do repositório ou que passe por limpo um histórico que não leu. A ajuda e a documentação só a apresentam na última etapa, quando ela está completa.

## Etapa 0 — As regras de uma pasta, prontas para outra origem

Bloqueada por: nenhuma.
PR: 1 de 1 (#71).

Entrega: nada muda para quem usa o comando. As regras do que entra na análise ficam prontas para servir também a caminhos que não estão no disco.

- [x] `cli/nomes-de-planilha.js`: as extensões, os TXT, os temporários do Excel e as pastas que ficam de fora saem do `escolher.js`. — RF-03
- [x] `cli/padroes.js`: recebe do `escolher.js` a conferência que anota os padrões sem uso, que passa a receber o caminho já relativo, com `/`. — RF-03
- [x] `cli/escolher.js`: usa os dois. `test/cli/pastas.test.js` e `test/cli/padroes.test.js` passam sem mudar o que esperam. — RF-03
- [x] Portão. — 2026-12-26: 2428 passaram e 7 foram pulados no Windows; Prettier, ESLint e `tsc` limpos.

## Etapa 1 — A planilha apagada aparece

Bloqueada por: Etapa 0.
PR: 2 (1a: da opção ao código de saída, com todo o alcance e todas as travas, #72; 1b: cada falta com a sua frase, o andamento e a parada, #73).

Entrega: `node cli/rastrodado.js --historico .` analisa todas as versões que o repositório entrega e devolve o código certo. Até a Etapa 2, cada versão com algo a dizer sai completa, com o caminho, a data e o commit. Até a Etapa 3, `--json` junto com `--historico` é um erro de uso. A etapa conta com um motor que já recusa a referência do Git LFS (#69).

Parte 1a:

- [x] `eslint.config.mjs` e `test/guardas-lint.test.js`: só `cli/git.js` importa o `node:child_process`, e dele só o `spawn`, com o texto `"git"` e sem `shell`. Um caso recusado e um aceito de cada proibição; as outras guardas de `cli/` continuam a valer no `git.js`. — RNF-01, RF-12
- [x] `cli/git.js`: a versão mínima, o ambiente limpo e travado, a pasta de trabalho do Node, o repositório em `-C`, a saída aos poucos e o processo que entrega conteúdos. — RF-05, RF-12, RNF-01, ADR-1, ADR-2, ADR-3, ADR-6
- [x] `cli/opcoes.js` e `cli/repositorio.js`: `--historico` com um caminho só, e o erro de cada caso da tabela do design. — RF-01, RF-05
- [x] `cli/historico.js`: os commits com a pilha do `stash`, o `lerMudancas`, o commit atual, os conteúdos que faltam, os tamanhos e a lista de versões, com as regras de uma pasta e o `--ignorar`. — RF-02, RF-03, ADR-4
- [x] `cli/versao-do-git.js`: os quatro membros de `Blob`, uma versão na memória por vez e a conferência do tamanho e do identificador. — RNF-02, RNF-06, ADR-5, ADR-6
- [x] `cli/executar.js`, `cli/rastrodado.js` e `cli/relatorio-do-historico.js`: a origem escolhida pela opção, as variáveis de ambiente e o sinal de parada entregues pelo processo, cada versão com a linha da data e do commit, e qualquer falta em `2`, com a frase de histórico incompleto. — RF-01, RF-04, RF-06, RF-09, RF-10
- [x] `test/ajudas/montar-historico.js`: repositórios temporários com datas e autores fixos, sem a configuração da máquina. — RNF-07
- [x] `test/cli/mudancas.test.js`: nomes com aspas, espaços, quebras de linha e hífen no começo; a saída cortada em cada byte dá o mesmo resultado que inteira; um submódulo e um link. — RF-12, RF-03
- [x] `test/cli/historico.test.js`, o alcance: a planilha apagada, a movida, a alterada, a só numa branch, numa branch remota, numa tag, no `stash` mais recente, num mais antigo e a nascida num merge; o mesmo conteúdo em dois caminhos, uma vez só. O controle é a que só o reflog alcança. — RF-02
- [x] `test/cli/historico.test.js`, o uso: a pasta _bare_, a `.git`, a subpasta, a pasta que não é repositório, o arquivo, o caminho que não existe, nenhum e dois caminhos, `--historico=x`, o computador sem o Git, o Git antigo e o repositório que ele se recusa a abrir. Sem a opção, o comando funciona sem o Git. — RF-01, RF-05
- [x] `test/cli/historico.test.js`, a escolha: cada regra de uma pasta, `node_modules`, o `--ignorar` a partir da raiz, o conteúdo com um dos caminhos ignorado e o padrão sem uso. — RF-03
- [x] `test/cli/historico-hostil.test.js`: nenhuma rede num clone parcial cuja origem está ao alcance; nenhum programa da configuração, nem o `git.exe` plantado na raiz; `git replace`, enxerto e `log.showRoot` não escondem nada; e o repositório fica igual. Cada um com o seu controle positivo. No teste do `git.exe`, a variável `NoDefaultCurrentDirectoryInExePath` sai do ambiente: com ela, o Windows já não o procuraria ali. — RF-12, RNF-01, ADR-1, ADR-2, ADR-3
- [x] `test/cli/historico-hostil.test.js`: valores plantados nas células, nos caminhos, no autor, na mensagem e nos nomes de branch, de tag e de `stash` não aparecem em nenhuma das duas saídas, nem nos erros; o identificador do conteúdo também não. — RF-11, ADR-7
- [x] Portão da parte 1a.

Parte 1b:

- [x] `cli/historico.js`, `cli/repositorio.js` e `cli/relatorio-do-historico.js`: o clone raso, o clone parcial, o Git que para na listagem, o conteúdo que falta, o limite de 256 MB, o conteúdo danificado e o Git LFS, cada um com a sua frase. O total vira um "pelo menos". — RF-04, RF-07, ADR-5, ADR-8
- [x] `cli/git.js`: a conferência do conteúdo pelo identificador, que o Git não faz, e um processo novo depois de um conteúdo danificado, para as versões seguintes serem lidas. — RF-04, ADR-6
- [x] `cli/executar.js`: o andamento, com a procura e depois a contagem das versões. — RF-10
- [x] `test/cli/historico.test.js`: cada falta termina em `2`, com a frase dela, também com um achado; as outras versões são analisadas. O conteúdo é trocado, cortado e apagado, e o tamanho da versão acima do limite é o que um Git de teste responde. O controle é o mesmo repositório inteiro. — RF-04, RF-09
- [x] `test/cli/historico.test.js`: o repositório sem commits e o sem planilhas, cada um com a sua frase e `0`; o sem planilhas num clone raso, com `2`. — RF-03, RF-04
- [x] `test/cli/processo.test.js`: o Ctrl+C e a saída fechada no meio de uma análise do histórico, com o código certo e nenhum `git` do comando ainda a rodar. O que não vale no Windows é pulado, com o motivo escrito. — RF-10
- [x] Portão da parte 1b. — 2026-12-26: 2626 passaram e 8 foram pulados no Windows; Prettier, ESLint e `tsc` limpos. O Ctrl+C e a saída fechada, vistos também no Linux.

## Etapa 2 — O resultado por planilha

Bloqueada por: Etapa 1.
PR: 1 de 1 (#74).

Entrega: uma planilha com cinquenta versões ocupa um trecho da saída, e não cinquenta, e o fim diz de quantas pessoas são os dados no histórico inteiro.

- [x] `cli/relatorio-do-historico.js`: em cada caminho, a versão mais recente com achado completa, as lidas em parte, as outras em uma linha e as não lidas juntas por motivo. — RF-06, ADR-4, ADR-8
- [x] `cli/relatorio-do-historico.js` e `cli/relatorio.js`: o total, a contagem de planilhas e de versões, o que ficou de fora, o que não foi olhado e a linha sobre apagar um arquivo, com as linhas comuns saindo do `relatorio.js`. — RF-02, RF-07, RF-13
- [x] `test/cli/historico.test.js`: o texto inteiro do exemplo do design; a versão que voltou a um conteúdo antigo; os outros caminhos citados; "ainda no commit atual" e "só no histórico"; a versão sem data; o achado em que não há como contar pessoas; e a mesma saída em duas execuções. — RF-06
- [x] `test/cli/historico.test.js`: a pessoa que está em três versões conta uma vez; com uma versão não lida, o "pelo menos"; `--tipos` com o mesmo efeito de uma pasta; e a linha sobre apagar um arquivo só com um achado que está só no histórico. — RF-07, RF-09, RF-13
- [x] `test/cli/historico.test.js`: um caminho com um dado procurado sai como `[nome omitido]`, sem a posição ao lado, também entre os outros caminhos. — RF-11
- [x] Portão. — 2026-12-26: 2642 passaram e 8 foram pulados no Windows; Prettier, ESLint e `tsc` limpos.

## Etapa 3 — O JSON

Bloqueada por: Etapa 2.
PR: 1 de 1 (#75).

Entrega: outro programa lê todas as versões, com o commit e a data de cada uma, e sabe se o histórico estava completo.

- [x] `cli/documento.js`: `versao` em cada item e em cada não aberto, e `historico` no documento, os dois `null` numa pasta. `cli/opcoes.js` deixa de recusar as duas opções juntas. — RF-08
- [x] `test/cli/json.test.js`: a lista de campos, com os novos; um documento só, também com o histórico incompleto; o código igual ao da saída em texto; todas as versões, também as sem achado. — RF-08, RF-09
- [x] `test/cli/json.test.js`: o item de uma versão, sem os campos do histórico, igual ao do mesmo arquivo numa pasta, em CSV e em XLSX. — RNF-02
- [x] `test/cli/historico-hostil.test.js`: os mesmos valores plantados e o identificador do conteúdo, no JSON. — RF-11, ADR-7
- [x] Portão. — 2026-12-26: 2652 passaram e 8 foram pulados no Windows; Prettier, ESLint e `tsc` limpos.

## Etapa 4 — Documentação e fechamento

Bloqueada por: Etapa 3.
PR: 1 de 1 (#76).

Entrega: quem nunca viu a opção a acha na ajuda, entende o que ela alcança e sabe o que fazer com um achado.

- [x] `cli/ajuda.js` e `test/cli/executar.test.js`: a opção, o que ela alcança e o que fica de fora, também os submódulos. — RF-13
- [x] `docs/linha-de-comando.md`: a seção da opção, a versão mínima do Git, o uso num CI, os campos e os motivos do JSON, como copiar uma versão para um arquivo, a versão que não pode ser lida e o `--ignorar`, e o que fazer com um achado, com o link para o guia do GitHub. — RF-13, RNF-04
- [x] `README.md`, `README.en.md`, `CLAUDE.md` e `docs/stack.md`: a opção, os módulos novos, as armadilhas que não podem regredir e o Git como requisito só dela. — RF-13, RNF-03
- [x] À mão, com o resultado nas notas de implementação: os testes de `test/cli/` com o Git 2.39; o tempo do repositório sintético; o pico de memória da planilha de 1 milhão de linhas; o repositório de outro usuário do sistema; e, no terminal do Windows, os nomes acentuados e o Ctrl+C. — RNF-04, RNF-05, RNF-06, RF-05, RF-10
- [x] Conferência de aderência: cada cenário dos requisitos com o teste ou a verificação que o prova, e o resultado nas notas do `design.md`. — RF-01 a RF-13, RNF-01 a RNF-07
- [x] `status: concluído` nos três arquivos e em `specs/README.md`. — RF-13
- [x] Portão, com `pnpm test:pacote`. — 2026-12-26: 2655 passaram e 8 foram pulados no Windows; Prettier, ESLint e `tsc` limpos; os 4 do pacote passaram.
