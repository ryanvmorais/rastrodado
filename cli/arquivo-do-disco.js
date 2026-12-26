/**
 * @file Um arquivo do disco na forma em que o motor lê.
 *
 * O motor recebe a lista inteira de uma vez. Aqui, cada arquivo só é aberto quando alguém pede os
 * bytes dele, e é fechado no fim de cada leitura: nada fica na memória nem preso no disco.
 */

// @ts-check

import { close, fstat, open, read } from "node:fs";
import { promisify } from "node:util";

const descrever = promisify(fstat);
const ler = promisify(read);
const fechar = promisify(close);

// O mesmo tamanho dos pedaços que o `Blob` do Node entrega.
const BYTES_POR_PEDACO = 64 * 1024;

/**
 * O que é comparado para saber se o arquivo mudou.
 *
 * @typedef {object} Estado
 * @property {number} size O tamanho, em bytes.
 * @property {number} mtimeMs A data da última alteração.
 */

/**
 * Abre um arquivo só para leitura.
 *
 * @param {string} endereco O endereço dele no disco.
 * @returns {Promise<number>} O descritor.
 */
const abrir = (endereco) =>
  // Sem o `promisify`: o lint confere, em cada chamada, que o arquivo é aberto só para leitura.
  new Promise((entregar, falhar) => {
    open(endereco, "r", (erro, descritor) => (erro ? falhar(erro) : entregar(descritor)));
  });

/**
 * O que o motor usa de um `Blob`, com os bytes vindos do disco: `size`, `slice`, `stream` e
 * `arrayBuffer`.
 *
 * Não herda de `Blob`: um membro esquecido responderia como um arquivo vazio, e a planilha passaria
 * por limpa. Sem a herança, a leitura falha.
 */
class ArquivoDoDisco {
  #endereco;
  #estado;
  #inicio;

  /**
   * @param {string} endereco O endereço do arquivo no disco.
   * @param {Estado} estado Como ele estava quando foi escolhido.
   * @param {number} inicio O primeiro byte deste trecho.
   * @param {number} tamanho Quantos bytes ele tem.
   */
  constructor(endereco, estado, inicio, tamanho) {
    this.#endereco = endereco;
    this.#estado = estado;
    this.#inicio = inicio;
    this.size = tamanho;
  }

  /**
   * @param {number} inicio O primeiro byte, a partir deste trecho.
   * @param {number} fim O que vem depois do último. Pode passar do fim do trecho.
   * @returns {ArquivoDoDisco} O trecho.
   */
  slice(inicio, fim) {
    const de = Math.min(inicio, this.size);
    const ate = Math.max(de, Math.min(fim, this.size));
    return new ArquivoDoDisco(this.#endereco, this.#estado, this.#inicio + de, ate - de);
  }

  /** @returns {Promise<ArrayBuffer>} Os bytes. */
  async arrayBuffer() {
    const junto = new Uint8Array(this.size);
    let posicao = 0;
    for await (const pedaco of this.#lerPedacos()) {
      junto.set(pedaco, posicao);
      posicao += pedaco.length;
    }
    return junto.buffer;
  }

  /** @returns {ReadableStream<Uint8Array<ArrayBuffer>>} O fluxo dos bytes. */
  stream() {
    const pedacos = this.#lerPedacos();
    return new ReadableStream(
      {
        pull: async (controle) => {
          const { done, value } = await pedacos.next();
          if (done) controle.close();
          else controle.enqueue(value);
        },
        // Espera a leitura em curso, e só então o arquivo é fechado.
        cancel: async () => void (await pedacos.return()),
      },
      // Sem fila: nenhum pedaço é adiantado.
      { highWaterMark: 0 },
    );
  }

  /**
   * Lê o trecho do começo ao fim. O arquivo fica aberto só enquanto isso.
   *
   * @returns {AsyncGenerator<Uint8Array<ArrayBuffer>, void, undefined>} Os pedaços.
   * @throws {Error} Se o arquivo não abre, se mudou desde que foi escolhido ou se acaba antes. Quem
   *   chama a troca por um código: a mensagem do sistema cita o caminho.
   */
  async *#lerPedacos() {
    const descritor = await abrir(this.#endereco);
    try {
      const { size, mtimeMs } = await descrever(descritor);
      // O motor lê a planilha mais de uma vez: a que mudou no meio daria uma conta errada.
      if (size !== this.#estado.size || mtimeMs !== this.#estado.mtimeMs) {
        throw new Error("o arquivo mudou");
      }
      let lidos = 0;
      while (lidos < this.size) {
        const pedaco = new Uint8Array(Math.min(BYTES_POR_PEDACO, this.size - lidos));
        const { bytesRead } = await ler(descritor, pedaco, 0, pedaco.length, this.#inicio + lidos);
        if (bytesRead === 0) throw new Error("o arquivo acabou antes");
        lidos += bytesRead;
        yield pedaco.subarray(0, bytesRead);
      }
    } finally {
      await fechar(descritor);
    }
  }
}

/**
 * Prepara um arquivo do disco para o motor, sem abri-lo.
 *
 * @param {string} endereco O endereço dele no disco.
 * @param {Estado} estado Como ele está agora.
 * @returns {Blob} O arquivo, com os quatro membros de `Blob` que o motor usa e mais nenhum.
 */
export const criarArquivoDoDisco = (endereco, estado) =>
  /** @type {Blob} */ (
    /** @type {unknown} */ (new ArquivoDoDisco(endereco, estado, 0, estado.size))
  );
