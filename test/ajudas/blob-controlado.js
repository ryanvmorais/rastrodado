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

/**
 * @typedef {object} Acompanhamento
 * @property {number} entregues Quantos bytes os fluxos já entregaram, somados.
 * @property {number} abertos Quantos fluxos não acabaram nem foram cancelados.
 */

/**
 * Um arquivo que pode ser lido fora de ordem, como um ZIP, e cujos fluxos saem em pedaços pequenos.
 *
 * Cada trecho dele é do mesmo tipo, e o acompanhamento é um só para todos.
 */
export class ArquivoAosPoucos extends Blob {
  #bytes;
  #opcoes;

  /** @type {Acompanhamento} */
  acompanhamento;

  /**
   * @param {Uint8Array<ArrayBuffer>} bytes O conteúdo.
   * @param {object} [opcoes={}] O que foge do comum.
   * @param {number} [opcoes.porPedaco=1] Os bytes de cada pedaço.
   * @param {number} [opcoes.falhaEm=Infinity] A posição em que o sistema deixa de entregar os
   *   bytes. Só vale para os fluxos.
   * @param {number} [opcoes.inicio=0] A posição do primeiro byte no arquivo de que este é um
   *   trecho.
   * @param {Acompanhamento} [opcoes.acompanhamento] O do arquivo de que este é um trecho.
   */
  constructor(bytes, opcoes = {}) {
    super([bytes]);
    const { porPedaco = 1, falhaEm = Infinity, inicio = 0 } = opcoes;
    this.#bytes = bytes;
    this.#opcoes = { porPedaco, falhaEm, inicio };
    this.acompanhamento = opcoes.acompanhamento ?? { entregues: 0, abertos: 0 };
  }

  /**
   * @param {number} [inicio=0] O primeiro byte.
   * @param {number} [fim] O que vem depois do último.
   * @returns {ArquivoAosPoucos} O trecho.
   */
  slice(inicio = 0, fim = this.size) {
    return new ArquivoAosPoucos(this.#bytes.slice(inicio, fim), {
      ...this.#opcoes,
      inicio: this.#opcoes.inicio + inicio,
      acompanhamento: this.acompanhamento,
    });
  }

  /** @returns {ReadableStream<any>} O fluxo, que só entrega um pedaço quando ele é pedido. */
  stream() {
    const { porPedaco, falhaEm, inicio } = this.#opcoes;
    const { acompanhamento } = this;
    let posicao = 0;
    acompanhamento.abertos += 1;
    return new ReadableStream(
      {
        pull: (controle) => {
          if (inicio + posicao >= falhaEm) {
            acompanhamento.abertos -= 1;
            controle.error(new Error("o arquivo sumiu"));
            return;
          }
          const pedaco = this.#bytes.slice(posicao, posicao + porPedaco);
          if (pedaco.length === 0) {
            acompanhamento.abertos -= 1;
            controle.close();
            return;
          }
          posicao += pedaco.length;
          acompanhamento.entregues += pedaco.length;
          controle.enqueue(pedaco);
        },
        cancel: () => {
          acompanhamento.abertos -= 1;
        },
      },
      { highWaterMark: 0 },
    );
  }
}

/**
 * Um arquivo que muda depois de algumas leituras, como o que é apagado no meio da análise.
 *
 * Quem lê pede bytes por `slice` e por `stream`, e os dois contam como pedido.
 */
export class ArquivoQueMuda extends Blob {
  #antes;
  #depois;
  #mudaApos;

  /** Quantas vezes já pediram bytes ao arquivo. */
  pedidos = 0;

  /**
   * @param {Blob} antes O arquivo.
   * @param {Blob} [depois=antes] O que ele passa a ser.
   * @param {number} [mudaApos=Infinity] Quantos pedidos ainda são do primeiro.
   */
  constructor(antes, depois = antes, mudaApos = Infinity) {
    super([antes]);
    this.#antes = antes;
    this.#depois = depois;
    this.#mudaApos = mudaApos;
  }

  /** @returns {Blob} O arquivo que atende o próximo pedido. */
  #atender() {
    this.pedidos += 1;
    return this.pedidos > this.#mudaApos ? this.#depois : this.#antes;
  }

  /**
   * @param {number} [inicio] O primeiro byte.
   * @param {number} [fim] O que vem depois do último.
   * @returns {Blob} O trecho.
   */
  slice(inicio, fim) {
    return this.#atender().slice(inicio, fim);
  }

  /** @returns {ReadableStream<any>} O fluxo. */
  stream() {
    return this.#atender().stream();
  }
}
