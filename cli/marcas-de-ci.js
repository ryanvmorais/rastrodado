/**
 * @file As marcas que um serviço de CI lê no log como instrução, e não como texto.
 *
 * O nome de uma coluna, de uma aba ou de um arquivo vem de fora e vai para a saída. Num CI, uma
 * marca nele criaria um aviso falso ou esconderia um trecho do log. Quem escreve na saída não
 * precisa se lembrar disto: tudo passa por aqui no `executar`.
 */

// @ts-check

// Um caractere invisível no meio não protege: há executor que os ignora ao comparar.
const INVISIVEL = String.raw`\p{Cf}\p{Default_Ignorable_Code_Point}`;

// `##`, um nome opcional e o colchete, em qualquer ponto da linha.
const NO_MEIO = new RegExp(String.raw`#(?=[${INVISIVEL}]*#[\w${INVISIVEL}]*\[)`, "gu");

// `::` no começo da linha, também depois de espaços.
const NO_COMECO = new RegExp(String.raw`^([\t\p{Zs}${INVISIVEL}]*:)(?=[${INVISIVEL}]*:)`, "gmu");

/**
 * Desfaz as marcas de um texto, com um espaço no meio de cada uma.
 *
 * @param {string} texto Uma ou mais linhas inteiras.
 * @returns {string} O texto, que um CI mostra como está. Sem nenhuma marca, é o mesmo.
 */
export const desfazerMarcas = (texto) => texto.replace(NO_MEIO, "# ").replace(NO_COMECO, "$1 ");

/**
 * Escapa as marcas de um documento JSON.
 *
 * @param {string} documento O documento. Nenhuma linha dele começa por um nome: só há a tratar a
 *   marca que vale em qualquer ponto.
 * @returns {string} O documento, em que um leitor de JSON acha os mesmos nomes.
 */
export const escaparMarcas = (documento) => documento.replace(NO_MEIO, String.raw`\u0023`);
