/**
 * @file Ajuda dos testes do leitor: um arquivo que entrega os bytes em pedaços escolhidos.
 *
 * Um `Blob` de verdade entrega um arquivo pequeno num pedaço só, e o erro de um caractere ou de uma
 * célula dividida entre dois pedaços nunca apareceria.
 */

// @ts-check

/**
 * Um `Blob` cujo fluxo sai pedaço por pedaço, e que pode falhar depois do último.
 *
 * Como um arquivo, pode ser lido mais de uma vez: cada leitura recomeça do primeiro pedaço.
 */
export class BlobControlado extends Blob {
  #pedacos;
  #falha;

  /** Quantos pedaços a última leitura já pediu. */
  entregues = 0;
  /** `true` se quem fez a última leitura desistiu do fluxo antes do fim. */
  cancelado = false;
  /** Quantas leituras não acabaram nem foram canceladas: cada uma mantém o arquivo preso. */
  abertas = 0;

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
    this.entregues = 0;
    this.cancelado = false;
    this.abertas += 1;
    return new ReadableStream(
      {
        pull: (controle) => {
          if (this.entregues < this.#pedacos.length) {
            controle.enqueue(this.#pedacos[this.entregues]);
            this.entregues += 1;
          } else if (this.#falha) {
            controle.error(this.#falha);
            this.abertas -= 1;
          } else {
            controle.close();
            this.abertas -= 1;
          }
        },
        cancel: () => {
          this.cancelado = true;
          this.abertas -= 1;
        },
      },
      // Sem fila: nenhum pedaço é adiantado, e `entregues` conta só o que foi pedido.
      { highWaterMark: 0 },
    );
  }
}

/**
 * Divide um arquivo em pedaços de um byte.
 *
 * @param {Uint8Array} bytes O conteúdo.
 * @returns {BlobControlado} O arquivo.
 */
export const byteAByte = (bytes) =>
  new BlobControlado(Array.from(bytes, (byte) => Uint8Array.of(byte)));
