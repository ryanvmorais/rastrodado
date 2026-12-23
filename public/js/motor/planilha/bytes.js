/**
 * @file A leitura dos bytes do arquivo: do começo ao fim, aos poucos, ou só de um trecho.
 *
 * O trecho é para os formatos que se leem fora de ordem: o ZIP tem o índice no fim, e o contêiner
 * OLE, em qualquer lugar. Dos dois jeitos, o arquivo nunca é carregado inteiro.
 */

// @ts-check

import { FalhaDeLeitura } from "./avisos.js";

/** @typedef {"utf-8" | "utf-16le" | "utf-16be"} CodificacaoComBom */

// A marca que alguns programas gravam no começo de um texto para dizer a codificação dele.
/** @type {{ codificacao: CodificacaoComBom, bytes: number[] }[]} */
const BOMS = [
  { codificacao: "utf-8", bytes: [0xef, 0xbb, 0xbf] },
  { codificacao: "utf-16le", bytes: [0xff, 0xfe] },
  { codificacao: "utf-16be", bytes: [0xfe, 0xff] },
];

/**
 * Entrega os bytes do arquivo, pedaço por pedaço.
 *
 * Quem para no meio cancela a leitura, e o sistema libera o arquivo.
 *
 * @param {Blob} blob O arquivo.
 * @returns {AsyncGenerator<Uint8Array, void, undefined>} Os pedaços.
 * @throws {FalhaDeLeitura} `leitura-interrompida`, se o sistema deixa de entregar os bytes.
 */
export async function* lerBytes(blob) {
  // Pelo `getReader`, e não por `for await`: nem todo navegador atendido percorre um fluxo assim.
  const leitor = blob.stream().getReader();
  try {
    for (;;) {
      const { done, value } = await leitor.read().catch(() => {
        throw new FalhaDeLeitura("leitura-interrompida");
      });
      if (done) return;
      yield value;
    }
  } finally {
    // Num fluxo que já falhou, o cancelamento repete o erro, que a leitura acima já tratou.
    await leitor.cancel().catch(() => {});
  }
}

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

/**
 * Junta pedaços de bytes num só.
 *
 * @param {Uint8Array[]} pedacos Os pedaços, na ordem.
 * @returns {Uint8Array} Os bytes de todos.
 */
export const juntar = (pedacos) => {
  const junto = new Uint8Array(pedacos.reduce((total, { length }) => total + length, 0));
  let posicao = 0;
  for (const pedaco of pedacos) {
    junto.set(pedaco, posicao);
    posicao += pedaco.length;
  }
  return junto;
};

/**
 * Descobre a codificação de um texto pelo BOM.
 *
 * @param {Uint8Array} comeco Os primeiros bytes.
 * @returns {CodificacaoComBom | undefined} A codificação; `undefined` se ele não tem um.
 */
export const descobrirPeloBom = (comeco) =>
  BOMS.find(({ bytes }) => temEm(comeco, 0, bytes))?.codificacao;
