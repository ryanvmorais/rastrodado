/**
 * @file Ajuda dos testes do leitor: escreve um texto em cada codificação que um CSV pode ter.
 */

// @ts-check

export const BOM_UTF8 = [0xef, 0xbb, 0xbf];
export const BOM_LE = [0xff, 0xfe];
export const BOM_BE = [0xfe, 0xff];

/**
 * Junta números e listas de bytes num arquivo só.
 *
 * @param {...(number | Iterable<number>)} partes Os bytes, na ordem.
 * @returns {Uint8Array<ArrayBuffer>} O arquivo.
 */
export const montar = (...partes) =>
  Uint8Array.from(partes.flatMap((parte) => (typeof parte === "number" ? [parte] : [...parte])));

/**
 * @param {string} texto O texto.
 * @returns {Uint8Array} Ele em UTF-8.
 */
export const utf8 = (texto) => new TextEncoder().encode(texto);

/**
 * @param {string} texto O texto.
 * @returns {Uint8Array} Ele em UTF-16, com o byte menor antes.
 */
export const utf16le = (texto) => Buffer.from(texto, "utf16le");

/**
 * @param {string} texto O texto.
 * @returns {Uint8Array} Ele em UTF-16, com o byte maior antes.
 */
export const utf16be = (texto) => Buffer.from(texto, "utf16le").swap16();

// Os caracteres fora do Latin-1 que o Windows-1252 põe entre 0x80 e 0x9F.
const DO_WINDOWS = new Map([
  ["€", 0x80],
  ["\u201c", 0x93],
  ["\u201d", 0x94],
  ["\u2013", 0x96],
]);

/**
 * @param {string} texto O texto.
 * @returns {Uint8Array} Ele em Windows-1252.
 */
export const windows1252 = (texto) =>
  Uint8Array.from(texto, (letra) => DO_WINDOWS.get(letra) ?? letra.charCodeAt(0));
