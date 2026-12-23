/**
 * @file Ajuda dos testes do leitor: um arquivo que entrega os bytes em pedaços escolhidos.
 *
 * Um `Blob` de verdade entrega um arquivo pequeno num pedaço só, e o erro de um caractere ou de uma
 * célula dividida entre dois pedaços nunca apareceria.
 */

// @ts-check

/** Um `Blob` cujo fluxo sai pedaço por pedaço, e que pode falhar depois do último. */
export class BlobControlado extends Blob {
  #pedacos;
  #falha;

  /** Quantos pedaços já foram pedidos. */
  entregues = 0;
  /** `true` se quem lia desistiu do fluxo antes do fim. */
  cancelado = false;

  /**
   * @param {unknown[]} pedacos O que cada leitura entrega: bytes, ou outra coisa para provocar um
   *   erro no leitor.
   * @param {Error | null} [falha=null] O erro do sistema depois do último pedaço; `null` se o
   *   arquivo é lido até o fim.
   */
  constructor(pedacos, falha = null) {
    // O conteúdo só serve para o tamanho não ser zero: quem lê recebe os pedaços.
    super(["x"]);
    this.#pedacos = pedacos;
    this.#falha = falha;
  }

  /** @returns {ReadableStream<any>} O fluxo, que só entrega um pedaço quando ele é pedido. */
  stream() {
    return new ReadableStream(
      {
        pull: (controle) => {
          if (this.entregues < this.#pedacos.length) {
            controle.enqueue(this.#pedacos[this.entregues]);
            this.entregues += 1;
          } else if (this.#falha) {
            controle.error(this.#falha);
          } else {
            controle.close();
          }
        },
        cancel: () => {
          this.cancelado = true;
        },
      },
      // Sem fila: nenhum pedaço é adiantado, e `entregues` conta só o que foi pedido.
      { highWaterMark: 0 },
    );
  }
}

/**
 * Divide um texto em pedaços de um byte.
 *
 * @param {string} texto O conteúdo do arquivo.
 * @returns {BlobControlado} O arquivo, em UTF-8.
 */
export const byteAByte = (texto) =>
  new BlobControlado(Array.from(new TextEncoder().encode(texto), (byte) => Uint8Array.of(byte)));
