/**
 * @file O arquivo cuja leitura pode ser interrompida no meio.
 *
 * O motor não sabe o que é cancelar (ADR-2 da spec 004): para ele, a leitura interrompida é a de um
 * arquivo que foi apagado, e ele para por conta própria.
 */

// @ts-check

// Enquanto o motor trabalha, o worker não ouve a página: a cada tanto, a leitura cede a vez.
const MS_ENTRE_PAUSAS = 50;

/**
 * Um `Blob` que confere, antes de cada leitura, se ela ainda interessa. Cobre só o que o motor usa:
 * `size`, `slice`, `stream` e `arrayBuffer`.
 */
class ArquivoInterrompivel extends Blob {
  #arquivo;
  #conferir;

  /**
   * @param {Blob} arquivo O arquivo ou um trecho dele.
   * @param {() => Promise<void>} conferir Falha se a leitura foi interrompida.
   */
  constructor(arquivo, conferir) {
    // Só pelo `size`: os bytes não são copiados, e quem lê os recebe do original.
    super([arquivo]);
    this.#arquivo = arquivo;
    this.#conferir = conferir;
  }

  /**
   * @param {number} [inicio] O primeiro byte.
   * @param {number} [fim] O que vem depois do último.
   * @returns {ArquivoInterrompivel} O trecho.
   */
  slice(inicio, fim) {
    return new ArquivoInterrompivel(this.#arquivo.slice(inicio, fim), this.#conferir);
  }

  /** @returns {Promise<ArrayBuffer>} Os bytes. */
  async arrayBuffer() {
    await this.#conferir();
    return this.#arquivo.arrayBuffer();
  }

  /** @returns {ReadableStream<Uint8Array<ArrayBuffer>>} O fluxo dos bytes. */
  stream() {
    const leitor = this.#arquivo.stream().getReader();
    return new ReadableStream(
      {
        pull: async (controle) => {
          try {
            await this.#conferir();
            const { done, value } = await leitor.read();
            if (done) controle.close();
            else controle.enqueue(value);
          } catch (erro) {
            // Um fluxo que falha não avisa a origem, e o arquivo ficaria preso.
            await leitor.cancel().catch(() => {});
            throw erro;
          }
        },
        cancel: () => leitor.cancel(),
      },
      // Sem fila: nenhum pedaço é adiantado.
      { highWaterMark: 0 },
    );
  }
}

/**
 * @typedef {object} Interruptor
 * @property {(arquivo: Blob) => Blob} embrulhar Devolve o arquivo com a leitura presa a este
 *   interruptor.
 * @property {() => void} interromper Faz falhar toda leitura que ainda venha.
 */

/**
 * Cria o interruptor de uma análise, um só para todos os arquivos dela.
 *
 * @returns {Interruptor} O interruptor.
 */
export const criarInterruptor = () => {
  let interrompida = false;
  let ultimaPausa = performance.now();

  /**
   * Cede a vez, se já faz tempo, e confere se a leitura ainda interessa.
   *
   * @returns {Promise<void>} Quando a leitura pode seguir.
   * @throws {Error} Se ela foi interrompida.
   */
  const conferir = async () => {
    if (performance.now() - ultimaPausa >= MS_ENTRE_PAUSAS) {
      // Uma promessa já resolvida não bastaria: a mensagem da página só entra entre duas tarefas.
      await new Promise((seguir) => setTimeout(seguir));
      ultimaPausa = performance.now();
    }
    if (interrompida) throw new Error("a leitura foi interrompida");
  };

  return {
    embrulhar: (arquivo) => new ArquivoInterrompivel(arquivo, conferir),
    interromper: () => {
      interrompida = true;
    },
  };
};
