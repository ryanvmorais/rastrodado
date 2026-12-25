/**
 * @file O lado de dentro do worker: recebe os arquivos, chama o motor e devolve cada item.
 *
 * Quem o carrega é o `leitura.js`, e é lá que estão as mensagens que os dois trocam.
 */

// @ts-check

import { analisarPlanilhas } from "../motor/analise/analisar-planilhas.js";

/** @import { Pedido, Resposta } from "./leitura.js" */

/**
 * Manda uma mensagem à página.
 *
 * @param {Resposta} resposta A mensagem.
 * @returns {void}
 */
const responder = (resposta) => postMessage(resposta);

addEventListener("message", async (evento) => {
  const { vez, arquivos } = /** @type {Pedido} */ (evento.data);
  try {
    for await (const item of analisarPlanilhas(arquivos)) responder({ tipo: "item", vez, item });
    responder({ tipo: "fim", vez });
  } catch {
    // Sem a mensagem do erro, que pode trazer um pedaço da planilha. Solto, ele também iria ao
    // console.
    responder({ tipo: "falha", vez });
  }
});

responder({ tipo: "pronto" });
