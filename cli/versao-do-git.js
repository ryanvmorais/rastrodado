/**
 * @file Uma versão de planilha, guardada num commit, na forma em que o motor lê.
 *
 * O motor recebe a lista inteira de uma vez. Aqui, o conteúdo só é pedido ao Git quando alguém quer
 * os bytes, e quem o guarda é o `git.js`, um por vez: a lista não segura nenhum na memória.
 */

// @ts-check

/** @import { Git } from "./git.js" */

// O mesmo tamanho dos pedaços que o `Blob` do Node entrega.
const BYTES_POR_PEDACO = 64 * 1024;

/**
 * O que o motor usa de um `Blob`, com os bytes vindos do Git: `size`, `slice`, `stream` e
 * `arrayBuffer`.
 *
 * Não herda de `Blob`, pelo mesmo motivo do arquivo do disco: um membro esquecido responderia como
 * um arquivo vazio, e a planilha passaria por limpa.
 */
class VersaoDoGit {
  #ler;
  #inicio;

  /**
   * @param {() => Promise<Uint8Array>} ler Entrega o conteúdo inteiro.
   * @param {number} inicio O primeiro byte deste trecho.
   * @param {number} tamanho Quantos bytes ele tem.
   */
  constructor(ler, inicio, tamanho) {
    this.#ler = ler;
    this.#inicio = inicio;
    this.size = tamanho;
  }

  /**
   * @param {number} inicio O primeiro byte, a partir deste trecho.
   * @param {number} fim O que vem depois do último. Pode passar do fim do trecho.
   * @returns {VersaoDoGit} O trecho.
   */
  slice(inicio, fim) {
    const de = Math.min(inicio, this.size);
    const ate = Math.max(de, Math.min(fim, this.size));
    return new VersaoDoGit(this.#ler, this.#inicio + de, ate - de);
  }

  /** @returns {Promise<ArrayBuffer>} Os bytes, numa cópia. */
  async arrayBuffer() {
    return (await this.#copiar(0, this.size)).buffer;
  }

  /** @returns {ReadableStream<Uint8Array<ArrayBuffer>>} O fluxo dos bytes. */
  stream() {
    let entregues = 0;
    return new ReadableStream(
      {
        pull: async (controle) => {
          if (entregues === this.size) {
            controle.close();
            return;
          }
          const pedaco = await this.#copiar(entregues, entregues + BYTES_POR_PEDACO);
          entregues += pedaco.length;
          controle.enqueue(pedaco);
        },
      },
      // Sem fila: nenhum pedaço é adiantado.
      { highWaterMark: 0 },
    );
  }

  /**
   * Copia uma parte do trecho.
   *
   * @param {number} de O primeiro byte, a partir deste trecho.
   * @param {number} ate O que vem depois do último. Pode passar do fim do trecho.
   * @returns {Promise<Uint8Array<ArrayBuffer>>} Os bytes, que ninguém mais usa: quem os recebe pode
   *   mudá-los.
   * @throws {Error} Se o Git não entregou o conteúdo.
   */
  async #copiar(de, ate) {
    const conteudo = await this.#ler();
    return new Uint8Array(
      conteudo.subarray(this.#inicio + de, this.#inicio + Math.min(ate, this.size)),
    );
  }
}

/**
 * Prepara uma versão para o motor, sem pedi-la ao Git.
 *
 * @param {Git} git O Git, preso ao repositório.
 * @param {string} conteudo O identificador do conteúdo.
 * @param {number} tamanho Quantos bytes ele tem.
 * @returns {Blob} A versão, com os quatro membros de `Blob` que o motor usa e mais nenhum.
 */
export const criarVersaoDoGit = (git, conteudo, tamanho) =>
  /** @type {Blob} */ (
    /** @type {unknown} */ (new VersaoDoGit(() => git.lerConteudo(conteudo, tamanho), 0, tamanho))
  );
