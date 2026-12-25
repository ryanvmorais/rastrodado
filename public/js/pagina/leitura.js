/**
 * @file Manda analisar os arquivos num worker, para a tela não travar.
 *
 * O worker nasce de um `blob:`, e não do endereço do arquivo dele: carregado por endereço, ele não
 * segue a CSP que está no HTML, e a proibição de envio não valeria justo onde os dados estão
 * (ADR-1 da spec 004). Por isso o lint só deixa este arquivo usar o `Worker`.
 *
 * São dois workers, os dois carregados ao abrir a página: um trabalha, e o outro assume se ele
 * falhar. Criar um depois pediria os módulos de novo ao servidor (ADR-2).
 */

// @ts-check

/** @import { Item } from "../motor/analise/analisar-planilhas.js" */

/**
 * O que a página manda ao worker.
 *
 * @typedef {object} Pedido
 * @property {"analisar"} tipo O nome da mensagem.
 * @property {number} vez O número da análise, que volta em cada resposta.
 * @property {File[]} arquivos Os arquivos, na ordem.
 */

/**
 * O que o worker devolve. A falha não leva a mensagem do erro.
 *
 * @typedef {{ tipo: "pronto" }
 *   | { tipo: "item", vez: number, item: Item }
 *   | { tipo: "fim" | "falha", vez: number }} Resposta
 */

/**
 * Quem acompanha uma análise. Depois do `fim` ou da `falha`, nada mais chega.
 *
 * @typedef {object} Ouvinte
 * @property {(item: Item) => void} item Recebe cada item do motor.
 * @property {() => void} fim A análise acabou.
 * @property {() => void} falha A análise parou no meio: o que já chegou está incompleto.
 */

/**
 * @typedef {object} Leitura
 * @property {(arquivos: File[], ouvinte: Ouvinte) => void} analisar Começa uma análise. O que ainda
 *   chegar da anterior é ignorado.
 */

// O que trabalha e o de reserva.
const WORKERS = 2;

/**
 * Cria um worker que segue a CSP da página.
 *
 * @returns {Worker} O worker, que ainda vai carregar os módulos.
 */
const criarWorker = () => {
  const modulo = new URL("./trabalhador.js", import.meta.url).href;
  const programa = new Blob([`import ${JSON.stringify(modulo)};`], { type: "text/javascript" });
  const endereco = URL.createObjectURL(programa);
  const worker = new Worker(endereco, { type: "module" });
  // Só depois de ele carregar: antes, o navegador ainda pode precisar do endereço.
  worker.addEventListener("message", () => URL.revokeObjectURL(endereco), { once: true });
  return worker;
};

/**
 * Prepara a leitura, com os workers já carregando.
 *
 * @returns {Leitura} A leitura.
 */
export const criarLeitura = () => {
  let vez = 0;
  /** @type {Ouvinte | null} */
  let ouvinte = null;

  /**
   * Encerra a análise em curso e avisa quem a acompanha.
   *
   * @param {"fim" | "falha"} desfecho Como ela acabou.
   * @returns {void}
   */
  const encerrar = (desfecho) => {
    const quem = ouvinte;
    ouvinte = null;
    quem?.[desfecho]();
  };

  /**
   * Descarta um worker que falhou. Se era o que trabalhava, o próximo assume.
   *
   * @param {Worker} worker O worker.
   * @returns {void}
   */
  const descartar = (worker) => {
    const posicao = workers.indexOf(worker);
    // O mesmo worker pode avisar mais de uma vez, e o segundo aviso levaria embora o de reserva.
    if (posicao === -1) return;
    const trabalhava = posicao === 0;
    worker.terminate();
    workers.splice(posicao, 1);
    if (trabalhava) encerrar("falha");
  };

  const workers = Array.from({ length: WORKERS }, () => {
    const worker = criarWorker();
    worker.addEventListener("message", (evento) => {
      const resposta = /** @type {Resposta} */ (evento.data);
      // O número da análise barra o item atrasado de uma que já não interessa.
      if (resposta.tipo === "pronto" || resposta.vez !== vez) return;
      if (resposta.tipo === "item") ouvinte?.item(resposta.item);
      else if (resposta.tipo === "fim") encerrar("fim");
      else descartar(worker);
    });
    worker.addEventListener("error", (evento) => {
      // Sem isto, o navegador escreveria o erro no console.
      evento.preventDefault();
      descartar(worker);
    });
    return worker;
  });

  return {
    analisar: (arquivos, novo) => {
      vez += 1;
      ouvinte = novo;
      const [worker] = workers;
      if (!worker) return encerrar("falha");
      /** @type {Pedido} */
      const pedido = { tipo: "analisar", vez, arquivos };
      worker.postMessage(pedido);
    },
  };
};
