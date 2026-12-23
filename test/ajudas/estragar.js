/**
 * @file Ajuda dos testes hostis: estraga um arquivo em muitos pontos, sorteados.
 *
 * O sorteio parte sempre da mesma semente: a falha de hoje se repete amanhã, com a mesma mensagem.
 */

// @ts-check

/**
 * Cria um sorteio que dá sempre a mesma sequência (o algoritmo é o mulberry32).
 *
 * @param {number} semente De onde ela parte.
 * @returns {(ate: number) => number} Sorteia um inteiro, de 0 até antes do número dado.
 */
export const criarSorteio = (semente) => {
  let estado = semente;
  return (ate) => {
    estado = (estado + 0x6d2b79f5) | 0;
    let t = Math.imul(estado ^ (estado >>> 15), 1 | estado);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 2 ** 32) * ate);
  };
};

/**
 * @callback Dano
 * @param {Buffer} bytes O conteúdo certo, que não muda.
 * @param {number} ponto Onde o dano acontece.
 * @param {(ate: number) => number} sortear O sorteio, para o tamanho dele.
 * @returns {Buffer} O conteúdo estragado.
 */

/** @type {Record<string, Dano>} */
const DANOS = {
  cortado: (bytes, ponto) => bytes.subarray(0, ponto),
  "com um byte trocado": (bytes, ponto, sortear) => {
    const trocados = Buffer.from(bytes);
    // Nunca pelo mesmo: somar de 1 a 255 sempre muda o byte.
    trocados[ponto] = ((bytes[ponto] ?? 0) + 1 + sortear(255)) % 256;
    return trocados;
  },
  "com um trecho zerado": (bytes, ponto, sortear) =>
    Buffer.from(bytes).fill(0, ponto, Math.min(ponto + 1 + sortear(40), bytes.length)),
  "com um trecho a menos": (bytes, ponto, sortear) =>
    Buffer.concat([bytes.subarray(0, ponto), bytes.subarray(ponto + 1 + sortear(40))]),
  "com um trecho repetido": (bytes, ponto, sortear) =>
    Buffer.concat([bytes.subarray(0, ponto + 1 + sortear(40)), bytes.subarray(ponto)]),
};

/**
 * @typedef {object} Estragado
 * @property {Uint8Array<ArrayBuffer>} bytes O conteúdo.
 * @property {string} onde O que foi feito com ele, para a mensagem de falha.
 */

/**
 * Estraga um conteúdo com cada dano, em pontos sorteados.
 *
 * @param {Uint8Array} inteiro O conteúdo certo.
 * @param {number} quantos Quantos pontos em cada dano.
 * @param {(ate: number) => number} sortear O sorteio.
 * @param {number} [inicio=0] O primeiro byte que pode ser estragado.
 * @returns {Generator<Estragado, void, undefined>} Os conteúdos, um por ponto.
 */
export function* estragar(inteiro, quantos, sortear, inicio = 0) {
  const certos = Buffer.from(inteiro);
  for (const [dano, aplicar] of Object.entries(DANOS)) {
    for (let i = 0; i < quantos; i += 1) {
      const ponto = inicio + sortear(inteiro.length - inicio);
      yield {
        bytes: Uint8Array.from(aplicar(certos, ponto, sortear)),
        onde: `${dano}, no byte ${ponto} de ${inteiro.length}`,
      };
    }
  }
}
