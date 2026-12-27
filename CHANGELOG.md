# Changelog

As mudanças do comando `rastrodado` que quem o usa pode notar ficam registradas aqui. O formato segue o [Keep a Changelog](https://keepachangelog.com/en/2.0.0/), e as versões seguem o [Versionamento Semântico](https://semver.org/lang/pt-BR/). O que conta como quebra de compatibilidade está em [docs/estabilidade.md](docs/estabilidade.md).

A [página](https://rastrodado.ryanmorais.com.br/) não tem versão numerada, e o que muda só nela não entra neste arquivo.

## [Unreleased]

## [1.0.0] - 2026-12-27

### Adicionado

- **Instalação pelo npm.** O `npx rastrodado` baixa o comando e o roda, e o `npm install --global rastrodado` o deixa instalado. É preciso o Node 24 ou mais novo.
- **Análise de arquivos e de pastas inteiras.** O comando diz em quais colunas de cada planilha há CPF, CNPJ, e-mail ou telefone, e de quantas pessoas são os dados. Um CPF, um CNPJ ou um telefone é achado também com os hífens, os espaços e as barras tipográficos que um editor de texto põe no lugar dos do teclado. Lê CSV, TSV, TXT, XLSX e XLSM; numa pasta, os TXT são só contados. Quem aparece em mais de um arquivo conta uma vez no total do conjunto.
- **Nenhum valor da planilha no resultado.** Ele traz posições e contagens. O nome de uma coluna, de uma aba, de um arquivo ou de uma pasta que contém um dos dados procurados é omitido, também se há espaços em volta do hífen ou da barra do documento, sinais tipográficos no lugar deles, ou caracteres invisíveis no meio dele. O comando não usa a rede, não grava nenhum arquivo e não altera as planilhas.
- **Nomes que um CI não confunde com instruções.** O nome de uma coluna, de uma aba ou de um arquivo sai no log sempre como texto, também se traz as marcas que o GitHub Actions e outros serviços interpretam.
- **Um limite para o tamanho da estrutura de um XLSX.** Um arquivo com mais de 10 mil abas não é lido. Um com mais de 1 milhão de colunas, na soma das abas, é lido até onde cabe, com um aviso. Nos dois casos, o comando termina em `2`.
- **Um código de saída para cada resposta.** O `0` diz que não há nenhum achado, o `1` que há, e o `2` que algo não foi lido por inteiro ou que o comando foi usado errado ou falhou. Com o `--tipos`, só os tipos escolhidos contam para o `0` e o `1`. O que gera só um aviso, como uma imagem ou uma fórmula sem o resultado salvo, não muda o código. O Ctrl+C termina em `130`.
- **O que ficar de fora, por escrito.** O `--ignorar` recebe padrões de arquivo e de pasta, e o resultado conta o que foi ignorado e avisa do padrão que não casou com nada.
- **O resultado em JSON.** O `--json` escreve um documento só, com a `versaoDoFormato` em `1`.
- **O histórico do Git.** O `--historico` analisa as versões de planilha que estão nos commits de um repositório, também as que foram apagadas ou alteradas, e diz em que commit cada uma entrou. É para um repositório que você clonou ou criou. Um histórico incompleto, como o de um clone raso, termina em `2`.
- **Um hook para o [pre-commit](https://pre-commit.com/).** O `rastrodado` barra o commit de uma planilha com um dos dados procurados ou que não pôde ser lida.

[Unreleased]: https://github.com/ryanvmorais/rastrodado/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/ryanvmorais/rastrodado/releases/tag/v1.0.0
