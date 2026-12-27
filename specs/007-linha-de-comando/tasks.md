---
feature: Linha de comando que analisa planilhas e pastas inteiras com o mesmo motor da página
status: concluído
date: 2026-12-26
related:
  - 007-linha-de-comando/requirements.md
  - 007-linha-de-comando/design.md
origin: concepção
---

# 007 — Linha de comando — Tasks

"Portão", nas etapas abaixo, é `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test`, com o resultado anotado ao executar. A Etapa 0, que mexe em arquivos da página, roda também `pnpm test:navegadores`.

Toda tarefa de teste só fecha com cada teste visto falhando uma vez, com a linha que ele guarda sabotada, e o PR diz o que foi sabotado.

O comando já nasce sem mostrar valores, sem rede e com o código `2` para o que não foi lido: nenhuma etapa deixa na `main` uma versão que passe por limpo algo que não leu. A documentação só o apresenta na última, quando ele está completo.

## Etapa 0 — As frases em comum

Bloqueada por: nenhuma.
PR: 1 de 1 (#61).

Entrega: nada muda para quem usa a página. As frases ficam prontas para servir também ao comando.

- [x] `public/js/textos/`: `frases.js`, `resumo.js` e `nomes-de-fora.js` vêm de `public/js/pagina/`, com os imports da página e dos testes no endereço novo. Os testes dos três vão para `test/textos/` sem mudar o que esperam. — RF-05, ADR-2
- [x] `textos/frases.js`: o `Leitor`, com a página por padrão, nas frases que citam a página ou o navegador. — RF-05, RNF-07, ADR-2
- [x] `textos/resumo.js` e `nomes-de-fora.js`: exportam as partes do texto, que recebem o `Leitor`, e a limpeza do nome sem o corte. — RF-05, RF-11
- [x] `test/textos/frases.test.js`: com o `Leitor` do comando, nenhuma frase de recusa ou de aviso diz "a página" ou "o navegador"; com o da página, a mesma busca as acha. — RNF-07, ADR-2
- [x] `eslint.config.mjs` e `test/guardas-lint.test.js`: o bloco de `public/js/textos/**`, com as proibições do motor; um caso recusado e um aceito de cada tipo. — ADR-2
- [x] `specs/004-pagina/design.md` e `specs/006-comunicacao-de-incidente/design.md`: a anotação com o endereço novo dos módulos. `CLAUDE.md` e `docs/stack.md`: o endereço novo. — ADR-2
- [x] Portão, com os navegadores. — 2026-12-26: 2106 passaram, nenhum pulado; Prettier, ESLint e `tsc` limpos; os 426 dos navegadores também.

## Etapa 1 — Arquivos indicados pelo nome

Bloqueada por: Etapa 0.
PR: 2 (1a: um arquivo, do comando ao código de saída, sem nenhum dado num nome, #62; 1b: vários arquivos, andamento e interrupção, #63).

Entrega: `node cli/rastrodado.js clientes.xlsx` diz o que há na planilha, com as frases da página, e devolve o código certo.

- [x] `package.json`: `version`, `bin`, `engines` e `devEngines`. — RF-13, RNF-04, ADR-7, ADR-8
- [x] `eslint.config.mjs` e `test/guardas-lint.test.js`: as guardas de `cli/**`, com um caso recusado e um aceito de cada proibição: rede, gravação, `console`, módulo fora da lista, `import()` e comentário que tenta desligar a regra. — RNF-01
- [x] `cli/opcoes.js` e `cli/ajuda.js`: os caminhos, `--ajuda`, `--help`, `--versao`, `--version`, `--` e os erros de uso. — RF-13, RNF-07
- [x] `cli/arquivo-do-disco.js`: os quatro membros que o motor usa, a leitura só na vez do arquivo, o fechamento depois dela e a conferência de tamanho e data. — RF-03, RNF-06, ADR-3
- [x] `cli/codigo.js`: `0`, `1` ou `2`, a partir dos itens e do que não foi aberto. — RF-08
- [x] `cli/relatorio.js`, `cli/executar.js` e `cli/rastrodado.js`: um arquivo, das opções ao texto e ao código, com a versão do Node conferida antes e a frase fixa do erro inesperado. — RF-01, RF-05, RF-08, RF-11
- [x] `test/cli/executar.test.js`: o texto inteiro de um CSV e de um XLSX com achados, de um sem nenhum, de um lido em parte e de um com aviso em que nada se perdeu; cada motivo de recusa em `2`; o caminho que não existe e a chamada sem caminhos; a ajuda e a versão; o erro inesperado sem a mensagem dele. — RF-01, RF-03, RF-05, RF-08, RF-13
- [x] `test/cli/arquivo-do-disco.test.js`, pelo `executar`: um arquivo alterado entre as duas leituras sai como não lido; depois da análise, nenhum arquivo continua aberto. — RF-03, RNF-06, ADR-3
- [x] `test/cli/processo.test.js`: o comando num processo à parte, com a saída padrão, a de erro e o código; e a saída fechada antes do fim. — RF-08, RF-10
- [x] `.github/workflows/ci.yml`: o job `cli`, no Linux com o Node 24 e o 26 e no Windows e no macOS com o 26, com um nome fixo para cada execução. — RNF-04
- [x] `cli/caminhos.js`: o nome com um dado omitido e os caracteres de controle fora, em toda mensagem que cita um caminho ou um argumento. — RF-11
- [x] `test/cli/privacidade.test.js`: valores plantados na célula, no cabeçalho, no nome da aba, no do arquivo, no da pasta e numa opção errada não aparecem em nenhuma das duas saídas, e a mesma busca os acha na entrada; um nome com sequências de controle sai sem elas. — RF-11
- [x] Portão da parte 1a. — 2026-12-26: 2265 passaram e 1 foi pulado, o do dispositivo em `/dev`, que o Windows não tem; Prettier, ESLint e `tsc` limpos.
- [x] `cli/executar.js` e `relatorio.js`: vários arquivos, cada um escrito quando fica pronto, os limpos só na contagem, o total do conjunto no fim e o arquivo repetido uma vez só. — RF-01, RF-05, RF-06, ADR-5
- [x] `cli/caminhos.js`: a posição do arquivo na lista ao lado do nome omitido. — RF-11
- [x] `executar.js` e `rastrodado.js`: o andamento na saída de erro, só num terminal, e o Ctrl+C. — RF-10
- [x] `test/cli/executar.test.js`: vários arquivos com um recusado, o total que não o inclui e o "pelo menos"; o mesmo arquivo por dois caminhos; o andamento só quando a saída de erro é um terminal. — RF-01, RF-05, RF-06, RF-10
- [x] `test/cli/processo.test.js`: o Ctrl+C no meio da análise, com o código `130`, a frase e nenhum total; pulado no Windows, com o motivo escrito. — RF-10
- [x] Portão da parte 1b. — 2026-12-26: 2288 passaram e 2 foram pulados no Windows, o do dispositivo em `/dev` e o do Ctrl+C, que passaram no Linux; Prettier, ESLint e `tsc` limpos.

## Etapa 2 — Pastas

Bloqueada por: Etapa 1.
PR: 1 de 1 (#64).

Entrega: `node cli/rastrodado.js planilhas/` analisa a pasta inteira e diz o que ficou de fora.

- [x] `cli/escolher.js`: a pasta e as subpastas em ordem fixa, as sete extensões, a contagem dos TXT e dos links, `.git` e `node_modules` de fora, e o que não pôde ser aberto ou não é um arquivo. — RF-02, RF-03
- [x] `cli/padroes.js` e a opção `--ignorar`: as regras da tabela do design, a pasta ignorada que não é percorrida e o padrão que não casou com nada. — RF-04, ADR-4
- [x] `cli/relatorio.js`: a linha do que ficou fora da análise e a de nenhuma planilha encontrada. — RF-02, RF-03, RF-04
- [x] `test/cli/padroes.test.js`: cada linha da tabela, com um caminho que casa e um que não; pasta oculta, colchetes no nome, caixa das letras e caminho fora da pasta atual. — RF-04, ADR-4
- [x] `test/cli/pastas.test.js`: cada regra da escolha, com a pasta igual sem o problema como controle: a pasta sem permissão, o link simbólico, o XLS antigo, a pasta vazia, a toda ignorada e a ordem que se repete. O que não vale num sistema é pulado, com o motivo. — RF-02, RF-03, RF-04, RF-08
- [x] `test/cli/privacidade.test.js`: um dado no nome de uma subpasta e num padrão do `--ignorar` sem uso. — RF-11
- [x] Portão. — 2026-12-26: 2356 passaram e 7 foram pulados no Windows, os de permissão, link para arquivo, canal, dispositivo e Ctrl+C, que passaram no Linux; Prettier, ESLint e `tsc` limpos.

## Etapa 3 — JSON e tipos

Bloqueada por: Etapa 2.
PR: 1 de 1 (#65).

Entrega: outro programa lê o resultado sem interpretar frases, e um hook pode barrar só alguns tipos.

- [x] `cli/documento.js` e a opção `--json`: o documento da versão 1, escrito de uma vez, com os caracteres de controle escapados. — RF-07, RF-11, ADR-5, ADR-6
- [x] A opção `--tipos`, em `opcoes.js`, `codigo.js` e `relatorio.js`: os tipos que mudam o código, a frase sobre os outros e o erro que lista os aceitos. — RF-09
- [x] `test/cli/json.test.js`: a saída padrão é um documento só, com todos os arquivos; o código é igual ao da saída em texto; um erro de uso vai para a saída de erro; sem nenhuma planilha, a lista vazia. — RF-07, RF-08
- [x] `test/cli/json.test.js`: o item de um CSV e o de um XLSX, sem o caminho, iguais aos do motor para os mesmos bytes; os nomes dos campos comparados com os documentados. — RNF-02, ADR-6
- [x] `test/cli/executar.test.js`: cada tipo, sozinho e repetido; só CNPJ sem a opção devolve `1` e, com `--tipos cpf`, `0`, com o achado ainda na saída; com um arquivo não lido, `2`. — RF-08, RF-09
- [x] `test/cli/privacidade.test.js`: os mesmos valores plantados, no JSON. — RF-11
- [x] Portão. — 2026-12-26: 2393 passaram e 7 foram pulados no Windows, os mesmos da Etapa 2, que passaram no Linux; Prettier, ESLint e `tsc` limpos.

## Etapa 4 — Pacote e hook

Bloqueada por: Etapa 1.
PR: 1 de 1 (#66).

Entrega: o comando se instala fora do repositório e barra um commit.

- [x] `package.json`: `files`, a descrição e o script `test:pacote`. — RF-14, RNF-03, ADR-1
- [x] `test/pacote/instalar.pacote.js`: o pacote montado, instalado sem rede numa pasta vazia e usado numa planilha; a lista do conteúdo igual à esperada; nenhuma dependência. O job `cli` passa a rodá-lo. — RF-14, RNF-03, ADR-10
- [x] `.pre-commit-hooks.yaml`: o hook `rastrodado`, com o filtro pelas sete extensões. — RF-12, ADR-9
- [x] `test/cli/hook.test.js`: num repositório temporário, o commit de uma planilha com dado é recusado, e o de uma sem é aceito; o filtro do `.pre-commit-hooks.yaml` casa com as sete extensões, também em maiúsculas, e não com as outras. — RF-12
- [x] À mão: a instalação, o bloqueio e a liberação pelo framework `pre-commit`, a partir de um clone. — RF-12, ADR-9. 2026-12-26, com a versão 4.7.0: no Windows, com o Node que ele baixa e com a versão 24 escolhida na configuração; no Linux, com o Node 24 da máquina e com o 22, que barra o commit e diz qual versão é preciso.
- [x] `package.json`, `scripts/ligar-hook.mjs` e os documentos que o citam: o `devEngines` só avisa, e o script que liga o hook deste repositório deixa de se chamar `prepare`. — RF-12, ADR-7, ADR-9
- [x] Portão. — 2026-12-26: 2410 passaram e 7 foram pulados no Windows, os mesmos da Etapa 2; o teste do pacote também passou; Prettier, ESLint e `tsc` limpos.

## Etapa 5 — Medidas, documentação e fechamento

Bloqueada por: Etapas 2, 3 e 4.
PR: 1 de 1 (#67).

Entrega: as metas foram medidas, os documentos descrevem o comando, e a spec é fechada.

- [x] O tempo com 100 mil linhas e o pico de memória com 1 milhão, no Node 24 e no 26, e a memória de uma pasta com milhares de planilhas, nas notas do `design.md`. Uma meta que não for cumprida é corrigida aqui. — RNF-05, RNF-06
- [x] À mão, no terminal do Windows: o Ctrl+C, os nomes acentuados, uma janela estreita e um leitor de tela. — RF-10, RNF-04, RNF-08
- [x] `docs/linha-de-comando.md`: as opções, os padrões, os códigos de saída, os hooks, com o aviso sobre o arquivo da pasta, as listas divididas e o `language_version` para quem tem um Node anterior ao 24, e o formato do JSON. — RF-12, RF-15
- [x] Os dois README: o uso a partir de um clone, os códigos de saída, um exemplo de hook e o que o comando não faz. — RF-15, RNF-09
- [x] `CLAUDE.md`, `docs/stack.md` e `specs/README.md`: a pasta `cli/`, as guardas, o job `cli` e as armadilhas novas. — RF-15
- [x] As quatro execuções do job `cli` entre as verificações exigidas na `main`. — RNF-04. Ficaram três: a do macOS não é exigida (desvio 17).
- [x] `cli/escolher.js`, `relatorio.js` e `documento.js`: os arquivos `~$` do Excel só contados numa pasta (desvio 16). `test/cli/pastas.test.js` e `json.test.js`: cada extensão, o indicado pelo nome, o ignorado e os nomes parecidos que são lidos. — RF-02, RF-07, RF-08
- [x] Conferência de aderência: cada RF e cada RNF contra o código, com o resultado nas notas do `design.md`, e o status `concluído` nos três documentos. — RF-01 a RF-15, RNF-01 a RNF-09
- [x] Portão. — 2026-12-26: 2420 passaram e 7 foram pulados no Windows, os mesmos da Etapa 2; o teste do pacote também passou; Prettier, ESLint e `tsc` limpos.
