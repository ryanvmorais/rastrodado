/**
 * @file Manda analisar os arquivos num worker, para a tela não travar.
 *
 * O worker nasce de um `blob:`, e não do endereço do arquivo dele: carregado por endereço, ele não
 * segue a CSP que está no HTML, e a proibição de envio não valeria justo onde os dados estão
 * (ADR-1 da spec 004). Por isso o lint só deixa este arquivo usar o `Worker`.
 *
 * São dois workers, os dois carregados ao abrir a página: um trabalha, e o outro assume se ele
 * falhar ou não parar quando a pessoa cancela. Criar um depois pediria os módulos de novo ao
 * servidor (ADR-2).
 */

// @ts-check

/** @import { Item } from "../motor/analise/analisar-planilhas.js" */

/**
 * O pedido de uma análise.
 *
 * @typedef {object} PedidoDeAnalise
 * @property {"analisar"} tipo O nome da mensagem.
 * @property {number} vez O número da análise, que volta em cada resposta.
 * @property {File[]} arquivos Os arquivos, na ordem.
 */

/**
 * O que a página manda ao worker. O cancelamento não diz de qual análise é: a seguinte só é pedida
 * depois que a cancelada para.
 *
 * @typedef {PedidoDeAnalise | { tipo: "cancelar" }} Pedido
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
 * @property {(daParaRepetir: boolean) => void} falha A análise parou no meio: o que já chegou está
 *   incompleto. Recebe `false` se não sobrou nenhum worker, e só recarregar a página resolve.
 */

/**
 * @typedef {object} Leitura
 * @property {(arquivos: File[], ouvinte: Ouvinte) => void} analisar Começa uma análise. Se a
 *   cancelada ainda não parou, espera por ela.
 * @property {() => void} cancelar Para a análise em curso. O ouvinte dela não recebe mais nada.
 */

// O que trabalha e o de reserva.
const WORKERS = 2;

// Quanto a leitura cancelada tem para parar sozinha antes de o worker ser encerrado.
const MS_PARA_PARAR = 1_000;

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

  // --- O cancelamento: de quando a pessoa cancela até o worker parar ou ser encerrado ---
  let parando = false;
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let prazo;
  // A análise pedida nesse meio-tempo.
  /** @type {PedidoDeAnalise | null} */
  let naFila = null;
  /** @type {Set<Worker>} */
  const prontos = new Set();

  /**
   * Manda uma análise ao worker que trabalha.
   *
   * @param {PedidoDeAnalise} pedido O pedido.
   * @returns {void}
   */
  const enviar = (pedido) => {
    const [worker] = workers;
    if (worker) worker.postMessage(pedido);
    else falhar();
  };

  /**
   * Avisa que a análise em curso não vai acabar.
   *
   * @returns {void}
   */
  const falhar = () => {
    const quem = ouvinte;
    ouvinte = null;
    quem?.falha(workers.length > 0);
  };

  /**
   * Segue adiante: ninguém mais lê os arquivos da análise em curso.
   *
   * @returns {void}
   */
  const terminar = () => {
    if (parando) {
      clearTimeout(prazo);
      parando = false;
      const pedido = naFila;
      naFila = null;
      if (pedido) enviar(pedido);
      return;
    }
    const quem = ouvinte;
    ouvinte = null;
    quem?.fim();
  };

  /**
   * Descarta um worker que falhou ou não parou. Se era o que trabalhava, o próximo assume.
   *
   * @param {Worker} worker O worker.
   * @returns {void}
   */
  const descartar = (worker) => {
    const posicao = workers.indexOf(worker);
    // O mesmo worker pode avisar mais de uma vez, e o segundo aviso levaria embora o de reserva.
    if (posicao === -1) return;
    worker.terminate();
    workers.splice(posicao, 1);
    if (posicao > 0) return;
    // A falha da análise que a pessoa já cancelou não interessa a ela.
    if (parando) terminar();
    else falhar();
  };

  /**
   * Dá ao worker o prazo para parar. Só a quem já carregou: numa conexão lenta, ele nem ouviu o
   * pedido, e o prazo levaria embora um worker que está bom.
   *
   * @returns {void}
   */
  const cobrar = () => {
    const [worker] = workers;
    if (parando && worker && prontos.has(worker)) {
      prazo = setTimeout(() => descartar(worker), MS_PARA_PARAR);
    }
  };

  const workers = Array.from({ length: WORKERS }, () => {
    const worker = criarWorker();
    worker.addEventListener("message", (evento) => {
      const resposta = /** @type {Resposta} */ (evento.data);
      if (resposta.tipo === "pronto") {
        prontos.add(worker);
        if (worker === workers[0]) cobrar();
      } else if (resposta.tipo === "item") {
        // O número da análise barra o item atrasado de uma que já não interessa.
        if (resposta.vez === vez) ouvinte?.item(resposta.item);
      } else if (resposta.tipo === "fim") {
        terminar();
      } else {
        descartar(worker);
      }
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
      /** @type {PedidoDeAnalise} */
      const pedido = { tipo: "analisar", vez, arquivos };
      if (parando) naFila = pedido;
      else enviar(pedido);
    },
    cancelar: () => {
      ouvinte = null;
      // A que esperava a vez nem chegou ao worker: basta esquecê-la.
      naFila = null;
      if (parando) return;
      parando = true;
      /** @type {Pedido} */
      const pedido = { tipo: "cancelar" };
      workers[0]?.postMessage(pedido);
      cobrar();
    },
  };
};
