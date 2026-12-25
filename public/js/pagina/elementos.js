/**
 * @file Cria os elementos das telas, sempre com `createElement` e texto.
 *
 * O que vem da planilha entra como texto e nunca vira marcação. Nenhum elemento sai daqui com um
 * endereço, um estilo ou um evento escrito num atributo: os links da página ficam todos no HTML
 * (ADR-6 da spec 004).
 */

// @ts-check

import { prepararNome } from "./nomes-de-fora.js";

/** @import { Trecho } from "./frases.js" */

// Uma lista do que pode, e não do que não pode: `href`, `src`, `style` e os `on…` ficam de fora, e
// também o que ninguém lembrou de proibir.
const ATRIBUTOS = new Set(["aria-label", "class", "role", "scope", "type"]);

// Um trecho sem espaço a partir daqui não cabe na coluna mais estreita da tabela.
const TRECHO_LONGO = /\S{20}/;

/**
 * O que um elemento leva dentro. O `null` é o que não há para mostrar, e é pulado.
 *
 * @typedef {string | Node | null} Filho
 */

/**
 * Cria um elemento.
 *
 * @template {keyof HTMLElementTagNameMap} Etiqueta
 * @param {Etiqueta} etiqueta O nome dele.
 * @param {Record<string, string>} atributos Os atributos; só os da lista acima.
 * @param {Filho[]} filhos O que vai dentro, na ordem.
 * @returns {HTMLElementTagNameMap[Etiqueta]} O elemento, ainda fora da página.
 * @throws {TypeError} Se um atributo não está na lista.
 */
export const criar = (etiqueta, atributos, ...filhos) => {
  const elemento = document.createElement(etiqueta);
  for (const [nome, valor] of Object.entries(atributos)) {
    if (!ATRIBUTOS.has(nome)) throw new TypeError(`atributo fora da lista: ${nome}`);
    elemento.setAttribute(nome, valor);
  }
  elemento.append(...filhos.filter((filho) => filho !== null));
  return elemento;
};

/**
 * Cria um botão.
 *
 * @param {string} texto O que ele diz.
 * @param {(() => void) | null} aoAcionar O que ele faz; `null` se ainda não faz nada.
 * @param {string} [classe=""] A forma; vazia para a do botão principal.
 * @returns {HTMLButtonElement} O botão.
 */
export const criarBotao = (texto, aoAcionar, classe = "") => {
  const botao = criar("button", { type: "button", class: classe }, texto);
  if (aoAcionar) botao.addEventListener("click", () => aoAcionar());
  return botao;
};

/**
 * Mostra um nome que vem de fora, sem deixar que a direção dele mude a do texto em volta.
 *
 * @param {string} nome O nome, como veio.
 * @returns {HTMLElement} O nome, pronto para entrar numa frase.
 */
export const criarNome = (nome) => {
  const pronto = prepararNome(nome);
  return criar("bdi", TRECHO_LONGO.test(pronto) ? { class: "longo" } : {}, pronto);
};

/**
 * Põe na tela uma frase em pedaços.
 *
 * @param {Trecho[]} trechos A frase.
 * @returns {(string | HTMLElement)[]} Os pedaços, com os nomes isolados.
 */
export const criarFrase = (trechos) =>
  trechos.map((trecho) => (typeof trecho === "string" ? trecho : criarNome(trecho.nome)));
