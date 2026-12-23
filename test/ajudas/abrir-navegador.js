/**
 * @file Ajuda dos testes nos navegadores: abre uma página que tem os módulos do motor e entrega a
 * ela os arquivos de teste.
 *
 * A página os recebe por interceptação, sem servidor nem rede, e qualquer outro pedido é recusado e
 * anotado.
 */

// @ts-check

import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { chromium, firefox, webkit } from "playwright";

/** @import { BrowserType, JSHandle, Page } from "playwright" */

const PUBLIC = fileURLToPath(new URL("../../public", import.meta.url));
const AJUDAS = fileURLToPath(new URL(".", import.meta.url));

/** O endereço da página. Ele não existe: todo pedido é respondido aqui ou recusado. */
export const PAGINA = "http://rastrodado.test/";

/** O caminho do motor, para a página importar os módulos dele. */
export const MOTOR = "/js/motor/";

// A única ajuda dos testes que a página recebe: corta o arquivo.
const CORTE = "/blob-controlado.js";

// Ímpar, para dividir também os pares de bytes do UTF-16.
const BYTES_POR_PEDACO = 4_099;

/** Os três motores de navegador. */
export const NAVEGADORES = [
  { nome: "Chromium", motor: chromium },
  { nome: "Firefox", motor: firefox },
  { nome: "WebKit", motor: webkit },
];

/**
 * Os dois jeitos de ler um arquivo. Do disco, o tamanho dos pedaços é de cada navegador e muda de
 * uma leitura para a outra: nenhum teste pode depender dele.
 */
export const JEITOS_DE_LER = [
  { jeito: "do disco", porPedaco: null },
  { jeito: "em pedaços pequenos", porPedaco: BYTES_POR_PEDACO },
];

/**
 * @typedef {object} PaginaAberta
 * @property {Page} pagina A página, com um campo de arquivos.
 * @property {string[]} recusadas Os endereços pedidos e recusados. Quem testa a esvazia.
 * @property {() => Promise<void>} fechar Fecha o navegador.
 */

/**
 * Abre um navegador na página do motor.
 *
 * @param {BrowserType} motor O navegador.
 * @returns {Promise<PaginaAberta>} A página.
 */
export const abrirPagina = async (motor) => {
  const navegador = await motor.launch();
  /** @type {string[]} */
  const recusadas = [];
  const pagina = await navegador.newPage();
  await pagina.route("**/*", async (rota) => {
    const endereco = rota.request().url();
    const { origin, pathname } = new URL(endereco);
    if (endereco === PAGINA) {
      await rota.fulfill({ contentType: "text/html", body: '<input type="file" multiple>' });
    } else if (`${origin}/` === PAGINA && pathname.startsWith(MOTOR)) {
      await rota.fulfill({ path: join(PUBLIC, pathname) });
    } else if (endereco === new URL(CORTE, PAGINA).href) {
      await rota.fulfill({ path: join(AJUDAS, CORTE) });
    } else {
      recusadas.push(endereco);
      await rota.abort();
    }
  });
  await pagina.goto(PAGINA);
  return { pagina, recusadas, fechar: () => navegador.close() };
};

/**
 * Escolhe arquivos do disco no campo da página.
 *
 * @param {Page} pagina A página aberta.
 * @param {string[]} caminhos Os arquivos, na ordem.
 * @param {number | null} porPedaco Os bytes de cada pedaço; `null` para o navegador entregar o
 *   arquivo como quiser.
 * @returns {Promise<JSHandle<Blob[]>>} Os arquivos, que só existem dentro da página. Quem os pede
 *   os solta com `dispose`.
 */
export const escolherArquivos = async (pagina, caminhos, porPedaco) => {
  const campo = pagina.locator("input");
  await campo.setInputFiles(caminhos);
  // A função roda dentro da página, e não enxerga nada deste arquivo.
  return campo.evaluateHandle(
    async (elemento, { corte, tamanho, quantos }) => {
      const escolhidos = Array.from(/** @type {HTMLInputElement} */ (elemento).files ?? []);
      if (escolhidos.length !== quantos) throw new Error("a página não recebeu os arquivos");
      if (tamanho === null) return escolhidos;

      const { ArquivoAosPoucos } = await import(corte);
      return Promise.all(
        escolhidos.map(async (escolhido) => {
          const bytes = new Uint8Array(await escolhido.arrayBuffer());
          return new ArquivoAosPoucos(bytes, { porPedaco: tamanho });
        }),
      );
    },
    { corte: CORTE, tamanho: porPedaco, quantos: caminhos.length },
  );
};
