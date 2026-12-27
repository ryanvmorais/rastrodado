/**
 * @file Os sinais tipográficos: os espaços, os hífens e as barras que um editor de texto e uma
 * página da web escrevem no lugar dos do teclado.
 *
 * As formas dos dados só conhecem os do teclado, e por isso a procura troca uns pelos outros. O
 * texto trocado serve só a ela, e nunca vai para o resultado.
 */

// @ts-check

const ESPACOS = /\p{Z}/gu;
// O sinal de menos e o marcador em forma de hífen não são hífens para o Unicode.
const HIFENS = /[\p{Pd}\u{2212}\u{2043}]/gu;
// As barras de fração e de divisão.
const BARRAS = /[\u{2044}\u{2215}]/gu;

// O espaço não separável e tudo o que vem depois das letras com acento. Quase nenhuma célula tem um
// desses, e procurá-los custa muito menos do que as trocas, repetidas em cada célula.
const TALVEZ_TIPOGRAFICO = /[\u{A0}\u{250}-\u{10FFFF}]/u;

/**
 * Troca os sinais tipográficos de um texto pelos do teclado.
 *
 * @param {string} texto O texto.
 * @returns {string} O texto com os sinais do teclado.
 */
export const comSinaisDoTeclado = (texto) =>
  TALVEZ_TIPOGRAFICO.test(texto)
    ? texto.replace(ESPACOS, " ").replace(HIFENS, "-").replace(BARRAS, "/")
    : texto;
