/**
 * @file Dos bytes de um CSV para texto, aos poucos.
 *
 * Lê o arquivo como UTF-8, com ou sem BOM. O texto sai em pedaços do tamanho em que o sistema
 * entrega os bytes; um caractere dividido entre dois pedaços sai inteiro no segundo.
 */

// @ts-check

import { FalhaDeLeitura } from "../avisos.js";

/**
 * Entrega o texto do arquivo, pedaço por pedaço.
 *
 * Quem para no meio cancela a leitura, e o sistema libera o arquivo.
 *
 * @param {Blob} blob O arquivo.
 * @returns {AsyncGenerator<string, void, undefined>} Os pedaços, nenhum deles vazio.
 * @throws {FalhaDeLeitura} `leitura-interrompida`, se o sistema deixa de entregar os bytes.
 */
export async function* lerTexto(blob) {
  const decodificador = new TextDecoder("utf-8");
  // Pelo `getReader`, e não por `for await`: nem todo navegador atendido percorre um fluxo assim.
  const leitor = blob.stream().getReader();
  try {
    for (;;) {
      const { done, value } = await leitor.read().catch(() => {
        throw new FalhaDeLeitura("leitura-interrompida");
      });
      // Sem o `stream`, a última chamada entrega o que restou de um caractere cortado no fim.
      const texto = done ? decodificador.decode() : decodificador.decode(value, { stream: true });
      if (texto !== "") yield texto;
      if (done) return;
    }
  } finally {
    // Num fluxo que já falhou, o cancelamento repete o erro, que a leitura acima já tratou.
    await leitor.cancel().catch(() => {});
  }
}
