/**
 * @file O lado de dentro do worker: recebe os arquivos, chama o motor e devolve cada item.
 *
 * Quem o carrega é o `leitura.js`, e é lá que estão as mensagens que os dois trocam.
 */

// @ts-check

import { analisarPlanilhas } from "../motor/analise/analisar-planilhas.js";
import { criarInterruptor } from "./interrompivel.js";

/** @import { Pedido, Resposta } from "./leitura.js" */

/**
 * Manda uma mensagem à página.
 *
 * @param {Resposta} resposta A mensagem.
 * @returns {void}
 */
const responder = (resposta) => postMessage(resposta);

// O da análise em curso.
let interruptor = criarInterruptor();

addEventListener("message", async (evento) => {
  const pedido = /** @type {Pedido} */ (evento.data);
  if (pedido.tipo === "cancelar") {
    interruptor.interromper();
    return;
  }
  const { vez, arquivos } = pedido;
  interruptor = criarInterruptor();
  try {
    for await (const item of analisarPlanilhas(arquivos.map(interruptor.embrulhar))) {
      responder({ tipo: "item", vez, item });
    }
    responder({ tipo: "fim", vez });
  } catch {
    // Sem a mensagem do erro, que pode trazer um pedaço da planilha. Solto, ele também iria ao
    // console.
    responder({ tipo: "falha", vez });
  }
});

responder({ tipo: "pronto" });
