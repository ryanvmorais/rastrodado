/**
 * @file A leitura de trechos do arquivo, para os formatos que se leem fora de ordem.
 *
 * O ZIP tem o índice no fim, e o contêiner OLE, em qualquer lugar. Cada leitura pede só o trecho de
 * que precisa, e o arquivo nunca é carregado inteiro.
 */

// @ts-check

import { FalhaDeLeitura } from "./avisos.js";

/**
 * Lê um trecho do arquivo.
 *
 * @param {Blob} blob O arquivo.
 * @param {number} inicio A posição do primeiro byte.
 * @param {number} tamanho Quantos bytes ler.
 * @returns {Promise<DataView<ArrayBuffer>>} Os bytes: menos do que se pediu, se o arquivo acaba
 *   antes.
 * @throws {FalhaDeLeitura} `leitura-interrompida`, se o sistema deixa de entregar os bytes.
 */
export const lerTrecho = async (blob, inicio, tamanho) => {
  try {
    return new DataView(await blob.slice(inicio, inicio + tamanho).arrayBuffer());
  } catch {
    throw new FalhaDeLeitura("leitura-interrompida");
  }
};

/**
 * Diz se os bytes de uma posição são os esperados.
 *
 * @param {Uint8Array} bytes Onde procurar.
 * @param {number} inicio A posição do primeiro.
 * @param {number[]} esperados Os bytes, na ordem.
 * @returns {boolean} `false` também se eles acabam antes.
 */
export const temEm = (bytes, inicio, esperados) =>
  esperados.every((byte, indice) => bytes[inicio + indice] === byte);
