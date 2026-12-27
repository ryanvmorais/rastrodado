# Estabilidade e versões

A partir da `1.0.0`, o comando `rastrodado` segue o [Versionamento Semântico](https://semver.org/lang/pt-BR/), e o [CHANGELOG](../CHANGELOG.md) traz o que mudou em cada versão. Este arquivo diz em que um script, um hook de commit ou um CI pode confiar de uma versão para a outra, e o que pode mudar sem aviso.

A [página](https://rastrodado.ryanmorais.com.br/) não tem versão numerada e está fora deste contrato: a branch `main` é a versão atual dela.

## O contrato

Os itens desta tabela só mudam de forma incompatível numa versão major.

| Parte                  | O que fica garantido                                                                                                                                                                                          | Onde está descrito                                                                  |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Linha de comando       | O nome `rastrodado`, os nomes das opções e o que cada uma faz. Arquivos e pastas são os argumentos sem hífen e tudo o que vem depois de `--`, e o `--historico` recebe a raiz de um repositório               | [Opções](linha-de-comando.md#opções)                                                |
| Padrões do `--ignorar` | O que cada forma de padrão ignora e a pasta a partir da qual ela vale                                                                                                                                         | [Padrões do `--ignorar`](linha-de-comando.md#padrões-do---ignorar)                  |
| Códigos de saída       | O significado do `0`, do `1`, do `2` e do `130`. Um arquivo recusado, ou com um aviso em que falta uma parte, nunca termina em `0` nem em `1`. Um código novo nunca reaproveita um antigo                     | [Códigos de saída](linha-de-comando.md#códigos-de-saída)                            |
| Saídas do processo     | O resultado vai para a saída padrão. O andamento e as mensagens de erro vão para a saída de erro. Com `--json`, a saída padrão traz só o documento                                                            | [Como rodar](linha-de-comando.md#como-rodar) e [O JSON](linha-de-comando.md#o-json) |
| JSON                   | Os nomes e o significado dos campos e dos valores. Quando um deles sai ou muda, a `versaoDoFormato` sobe na mesma versão major                                                                                | [O JSON](linha-de-comando.md#o-json)                                                |
| O que é lido           | Os formatos CSV, TSV, TXT, XLSX e XLSM, e os que são procurados numa pasta                                                                                                                                    | [O que é lido](linha-de-comando.md#o-que-é-lido)                                    |
| Hook do `pre-commit`   | O identificador `rastrodado`                                                                                                                                                                                  | [Com o `pre-commit`](linha-de-comando.md#com-o-pre-commit)                          |
| O que ele exige        | O Node 24 ou mais novo e, só no `--historico`, o Git 2.39 ou mais novo                                                                                                                                        | [Como rodar](linha-de-comando.md#como-rodar)                                        |
| Garantias              | O comando não usa a rede, não grava nenhum arquivo e não muda as planilhas nem o repositório analisado. Nenhuma saída traz um valor da planilha, o autor ou a mensagem de um commit, nem o nome de uma branch | [SECURITY.md](../SECURITY.md) e [linha de comando](linha-de-comando.md)             |

No `--historico`, quem lê o repositório é o Git. A garantia de não usar a rede vale para um que você clonou ou criou: o motivo está em [No histórico do Git](linha-de-comando.md#no-histórico-do-git).

## O que cada versão pode mudar

O número que sobe diz o tamanho da mudança:

- **Major:** quebra um item do contrato, como tirar ou renomear uma opção, mudar o significado de um código de saída, tirar um campo do JSON ou passar a exigir um Node ou um Git mais novo.
- **Minor:** acrescenta sem quebrar, como uma opção, um campo ou um valor novo no JSON, um formato de planilha ou um tipo de dado procurado.
- **Patch:** corrige, sem acrescentar nada ao contrato.

## O que fica fora do contrato

Estes podem mudar em qualquer versão. Quando um deles muda de um jeito que quem usa nota, o CHANGELOG diz isso.

- **O que é reconhecido em cada planilha.** Uma correção no leitor ou no reconhecimento pode achar um dado que a versão anterior não via, ou deixar de tomar por dado o que não era. A mesma planilha pode, então, mudar de contagem e de código de saída. Um tipo de dado novo também leva ao código `1`, menos para quem usa o `--tipos`, que só olha os tipos escritos nele. Para um resultado que se repete, fixe a versão.
- **O texto do resultado, da ajuda, dos avisos e dos erros.** As frases podem ser reescritas. Um script lê o código de saída ou o JSON, nunca o texto.
- **Os limites e o tempo.** O tamanho a partir do qual uma planilha não é lida por inteiro e quanto a análise demora. A planilha que não foi lida inteira por causa de um limite termina sempre em `2`.
- **Os módulos JavaScript.** O Rastrodado é um programa, não uma biblioteca: nenhum arquivo do pacote é uma API para outro código importar.
- **O resto do repositório.** A página, os scripts, os workflows e os testes.

## Depreciação

Quando um item do contrato precisa sair ou mudar:

1. Uma versão minor o lista em "Obsoleto" no CHANGELOG, com o que usar no lugar, e ele continua funcionando.
2. Ele sai ou muda só na major seguinte, listado em "Removido" ou "Alterado" com o prefixo **Quebra de compatibilidade:**.

Uma correção de segurança pode pular o primeiro passo quando manter o comportamento antigo deixaria a falha aberta. O CHANGELOG diz isso em "Segurança".

## Quando uma versão sai

Uma versão leva o que chegou à `main`, num de dois ritmos:

- **Assim que a correção fica pronta:** uma vulnerabilidade numa versão publicada, relatada pelo canal privado do [SECURITY.md](../SECURITY.md), e uma versão que não instala, não roda ou trouxe uma regressão.
- **Num ciclo de quatro semanas:** as correções sem urgência e as melhorias esperam no `[Unreleased]` do CHANGELOG e saem juntas, no máximo quatro semanas depois de a mais antiga chegar à `main`. Uma versão minor com funcionalidade nova pode sair antes e leva o que estava esperando.

Uma mudança só da página, de ferramenta de desenvolvimento, de CI ou de documentação não gera versão do comando.
