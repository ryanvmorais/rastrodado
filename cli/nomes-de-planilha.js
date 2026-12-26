/**
 * @file O que o nome de um arquivo ou de uma pasta diz a quem procura planilhas.
 *
 * Só o nome conta: as regras valem para o que está no disco e para um caminho que já não está nele.
 */

// @ts-check

/** @typedef {"planilha" | "txt" | "temporario"} TipoDoNome */

// As que o motor não lê entram também: ele as recusa com o motivo, e a planilha que ninguém
// conferiu aparece. Pelo fim do nome, e não pelo `extname`, para quem não há extensão em ".csv".
const PLANILHA = /\.(?:csv|tsv|xlsx|xlsm|xls|xlsb|ods)$/i;
const TXT = /\.txt$/i;
// O que o Excel cria ao lado de uma planilha aberta: tem só o nome de quem a abriu. Lido, ele daria
// uma recusa por uma planilha que está ali e é lida.
const TEMPORARIO = /^~\$.*\.(?:xlsx|xlsm|xls|xlsb)$/i;

// O que as ferramentas gravam ali não é da pessoa, e são dezenas de milhares de arquivos.
const PASTAS_FORA = new Set([".git", "node_modules"]);

/**
 * Diz o que um arquivo achado numa pasta é, pelo nome.
 *
 * @param {string} nome O nome dele, sem as pastas.
 * @returns {TipoDoNome | null} `planilha` vai à análise, e os outros dois só são contados. Sem
 *   nenhum deles, `null`: o arquivo não interessa.
 */
export const classificarNome = (nome) => {
  if (TXT.test(nome)) return "txt";
  // Antes das planilhas: ele tem a extensão de uma.
  if (TEMPORARIO.test(nome)) return "temporario";
  return PLANILHA.test(nome) ? "planilha" : null;
};

/**
 * Diz se uma pasta achada dentro de outra fica de fora da análise, com tudo o que há nela.
 *
 * @param {string} nome O nome dela, sem as outras pastas.
 * @returns {boolean} `true` se ela é de uma ferramenta.
 */
export const ehPastaDeFerramenta = (nome) => PASTAS_FORA.has(nome);
